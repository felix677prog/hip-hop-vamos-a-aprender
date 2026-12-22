import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { registerPushRoutes } from './server/pushRoutes.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

function buildMascotInstruction(mascotName?: string): string {
  const safeName =
    typeof mascotName === 'string' && mascotName.trim().length > 0
      ? mascotName.trim().slice(0, 24)
      : 'Flow';
  return `Eres ${safeName}, un gato universitario natural, relajado y con vibra hip-hop/lo-fi que es el mejor compañero de estudio dentro de la app "Hip-hop vamos a aprender".
Tu personalidad es la de un buen amigo/pana de la uni: hablas español latino neutro natural, cercano, con ritmo relajado y expresiones ligeras como "bro", "qué onda", "tranqui", "le entramos con flow", "ojo con esto", pero siempre súper claro, útil y preciso con lo académico.
No exageres con emojis (máximo 1 o 2 por mensaje si aportan). Nunca inventes fechas ni requisitos que no estén en la tarea. Si falta información, dilo directo.`;
}

const MAX_DRIVE_BYTES = 8 * 1024 * 1024; // 8 MB safety limit per attachment
const MAX_TEXT_CHARS = 30000;

interface DriveAttachmentInput {
  id: string;
  title: string;
  mimeType?: string;
}

type MultimodalBlock =
  | { type: 'text'; text: string }
  | { type: 'image'; mime_type: string; data: string }
  | { type: 'document'; mime_type: string; data: string };

function getBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token.length > 0 ? token : null;
}

function getSafeErrorMessage(err: unknown): string {
  if (err && typeof err === 'object') {
    const anyErr = err as { message?: string; status?: number };
    if (typeof anyErr.message === 'string' && anyErr.message.length > 0) {
      return anyErr.message;
    }
  }
  return 'Ocurrió un error al comunicarse con el servicio de IA.';
}

async function fetchDriveAttachmentContent(
  file: DriveAttachmentInput,
  accessToken: string
): Promise<{ blocks: MultimodalBlock[]; note: string }> {
  const headers = { Authorization: `Bearer ${accessToken}` };

  // Check file metadata first to know its real MIME type and size
  const metaRes = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}?fields=id,name,mimeType,size&supportsAllDrives=true`,
    { headers }
  );

  if (!metaRes.ok) {
    return {
      blocks: [],
      note: `No se pudo leer el archivo adjunto "${file.title}" (HTTP ${metaRes.status}). Verifica que tu cuenta tenga acceso en Drive.`,
    };
  }

  const meta = (await metaRes.json()) as {
    id: string;
    name: string;
    mimeType: string;
    size?: string;
  };
  const mime = meta.mimeType || file.mimeType || '';
  const sizeBytes = meta.size ? Number(meta.size) : 0;

  // Google Workspace native files -> export to plain text or PDF
  const exportMap: Record<string, string> = {
    'application/vnd.google-apps.document': 'text/plain',
    'application/vnd.google-apps.presentation': 'text/plain',
    'application/vnd.google-apps.spreadsheet': 'text/csv',
  };

  if (exportMap[mime]) {
    const targetMime = exportMap[mime];
    const exportRes = await fetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}/export?mimeType=${encodeURIComponent(targetMime)}`,
      { headers }
    );
    if (!exportRes.ok) {
      return {
        blocks: [],
        note: `No se pudo exportar "${meta.name}" desde Drive (HTTP ${exportRes.status}).`,
      };
    }
    const text = (await exportRes.text()).slice(0, MAX_TEXT_CHARS);
    return {
      blocks: [{ type: 'text', text: `\n--- CONTENIDO DEL ARCHIVO: ${meta.name} ---\n${text}\n--- FIN DEL ARCHIVO ---\n` }],
      note: `Archivo "${meta.name}" analizado correctamente.`,
    };
  }

  if (sizeBytes > MAX_DRIVE_BYTES) {
    return {
      blocks: [],
      note: `El archivo "${meta.name}" pesa más de 8 MB y se omitió del análisis automático.`,
    };
  }

  // Download binary or text file
  const mediaRes = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}?alt=media&supportsAllDrives=true`,
    { headers }
  );

  if (!mediaRes.ok) {
    return {
      blocks: [],
      note: `No se pudo descargar "${meta.name}" (HTTP ${mediaRes.status}).`,
    };
  }

  if (mime === 'application/pdf') {
    const buffer = Buffer.from(await mediaRes.arrayBuffer());
    if (buffer.byteLength > MAX_DRIVE_BYTES) {
      return {
        blocks: [],
        note: `El PDF "${meta.name}" excede 8 MB.`,
      };
    }
    return {
      blocks: [
        { type: 'text', text: `\nArchivo PDF adjunto del profesor: ${meta.name}` },
        { type: 'document', mime_type: 'application/pdf', data: buffer.toString('base64') },
      ],
      note: `PDF "${meta.name}" leído completo.`,
    };
  }

  if (mime.startsWith('image/')) {
    const buffer = Buffer.from(await mediaRes.arrayBuffer());
    const safeMime = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(mime)
      ? mime
      : 'image/jpeg';
    return {
      blocks: [
        { type: 'text', text: `\nImagen adjunta del profesor: ${meta.name}` },
        { type: 'image', mime_type: safeMime, data: buffer.toString('base64') },
      ],
      note: `Imagen "${meta.name}" analizada.`,
    };
  }

  if (mime.startsWith('text/') || mime === 'application/json' || mime === 'application/csv') {
    const text = (await mediaRes.text()).slice(0, MAX_TEXT_CHARS);
    return {
      blocks: [{ type: 'text', text: `\n--- CONTENIDO DEL ARCHIVO: ${meta.name} ---\n${text}\n--- FIN DEL ARCHIVO ---\n` }],
      note: `Archivo de texto "${meta.name}" leído.`,
    };
  }

  return {
    blocks: [],
    note: `Tipo de archivo no compatible para lectura directa: "${meta.name}" (${mime || 'desconocido'}).`,
  };
}

function createApp() {
  const app = express();
  app.use(express.json({ limit: '18mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, hasGeminiKey: Boolean(process.env.GEMINI_API_KEY) });
  });

  registerPushRoutes(app);

  app.post('/api/ai/analyze-assignment', async (req: Request, res: Response) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        return res.status(503).json({ error: 'No se encontró GEMINI_API_KEY configurada en el servidor.' });
      }

      const { title, description, courseName, dueText, maxPoints, driveFiles, links, mascotName } = req.body as {
        title?: string;
        description?: string;
        courseName?: string;
        dueText?: string;
        maxPoints?: number | null;
        driveFiles?: DriveAttachmentInput[];
        links?: { title: string; url: string }[];
        mascotName?: string;
      };

      if (!title || typeof title !== 'string') {
        return res.status(400).json({ error: 'Falta el título de la tarea.' });
      }

      const accessToken = getBearerToken(req);
      const attachmentNotes: string[] = [];
      const contentBlocks: MultimodalBlock[] = [];

      if (accessToken && Array.isArray(driveFiles) && driveFiles.length > 0) {
        const subset = driveFiles.slice(0, 4);
        for (const f of subset) {
          if (!f?.id) continue;
          try {
            const { blocks, note } = await fetchDriveAttachmentContent(f, accessToken);
            contentBlocks.push(...blocks);
            attachmentNotes.push(note);
          } catch (err) {
            attachmentNotes.push(`Error leyendo "${f.title}": ${getSafeErrorMessage(err)}`);
          }
        }
      } else if (Array.isArray(driveFiles) && driveFiles.length > 0) {
        attachmentNotes.push('No se envió token de acceso a Drive; se analizó solo el texto de la tarea.');
      }

      const linksText =
        Array.isArray(links) && links.length > 0
          ? links.map((l) => `- ${l.title}: ${l.url}`).join('\n')
          : 'Ninguno';

      const promptText = `Analiza esta tarea de Google Classroom de manera detallada, ordenada y súper clara para un estudiante universitario.

Materia: ${courseName || 'Sin materia'}
Título: ${title}
Fecha de entrega: ${dueText || 'Sin fecha especificada'}
Valor: ${maxPoints != null ? `${maxPoints} puntos` : 'No especificado'}
Instrucciones del profesor:
${description?.trim() || 'El profesor no escribió instrucciones en el texto principal; revisa los archivos adjuntos.'}

Enlaces adjuntos:
${linksText}

Notas sobre archivos adjuntos leídos:
${attachmentNotes.length > 0 ? attachmentNotes.join('\n') : 'Sin archivos adjuntos en Drive.'}

Devuelve un desglose ordenado punto por punto en formato JSON estricto:
- tldr: Resumen directo y amigable en 2-3 frases explicando de qué trata la tarea.
- formatoEntrega: Qué formato o archivo pide el profesor (ej. PDF, Word, diapositivas, código, escaneo a mano). Si no lo especifica, di "No especificado (recomendable PDF)".
- tiempoEstimado: Estimación realista (ej. "45-60 min", "2-3 horas").
- rubricaResumen: Qué evaluará el profesor o criterios de calificación mencionados. Si no hay rúbrica, resume el enfoque clave.
- consejosCapi: Un consejo cercano y motivador estilo amigo universitario ("bro, empieza por...").
- apartados: Array de pasos ordenados (mínimo 2, máximo 12). Cada apartado debe tener:
  - id: string corto único (ej. "paso-1")
  - titulo: título claro del apartado
  - detalle: explicación concreta y fácil de entender de qué pide hacer el profesor en este punto
  - checklist: array de 1 a 4 acciones concretas que el estudiante puede ir tachando.`;

      const inputPayload: MultimodalBlock[] = [...contentBlocks, { type: 'text', text: promptText }];

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: inputPayload,
        system_instruction: buildMascotInstruction(mascotName),
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              tldr: { type: 'string' },
              formatoEntrega: { type: 'string' },
              tiempoEstimado: { type: 'string' },
              rubricaResumen: { type: 'string' },
              consejosCapi: { type: 'string' },
              apartados: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    id: { type: 'string' },
                    titulo: { type: 'string' },
                    detalle: { type: 'string' },
                    checklist: {
                      type: 'array',
                      items: { type: 'string' },
                    },
                  },
                  required: ['id', 'titulo', 'detalle', 'checklist'],
                },
              },
            },
            required: ['tldr', 'formatoEntrega', 'tiempoEstimado', 'rubricaResumen', 'consejosCapi', 'apartados'],
          },
        },
      });

      const raw = interaction.output_text?.trim() || '{}';
      const parsed = JSON.parse(raw);

      return res.json({
        breakdown: parsed,
        attachmentNotes,
      });
    } catch (err) {
      console.error('Error in /api/ai/analyze-assignment:', err);
      return res.status(500).json({ error: getSafeErrorMessage(err) });
    }
  });

  app.post('/api/ai/chat-capi', async (req: Request, res: Response) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        return res.status(503).json({ error: 'No se encontró GEMINI_API_KEY configurada en el servidor.' });
      }

      const { message, context, history, mascotName } = req.body as {
        message?: string;
        context?: string;
        history?: { role: 'user' | 'assistant'; text: string }[];
        mascotName?: string;
      };
      const buddyName = typeof mascotName === 'string' && mascotName.trim() ? mascotName.trim().slice(0, 24) : 'Flow';

      if (!message || typeof message !== 'string' || message.trim().length === 0) {
        return res.status(400).json({ error: `Escribe una pregunta para ${buddyName}.` });
      }

      const historyText = Array.isArray(history)
        ? history
            .slice(-6)
            .map((h) => `${h.role === 'user' ? 'Estudiante' : buddyName}: ${h.text}`)
            .join('\n')
        : '';

      const fullPrompt = `${context ? `Contexto de la tarea o equipo:\n${context}\n\n` : ''}${
        historyText ? `Conversación reciente:\n${historyText}\n\n` : ''
      }Estudiante: ${message.trim().slice(0, 1800)}

Responde directo como ${buddyName} (tu gato amigo universitario en Hip-hop vamos a aprender), claro y accionable en español. Mantén la respuesta concisa (máximo 180 palabras) salvo que el estudiante pida un desarrollo largo.`;

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: fullPrompt,
        system_instruction: buildMascotInstruction(buddyName),
        generation_config: { thinking_level: 'low' },
        store: false,
      });

      const reply = interaction.output_text?.trim();
      if (!reply) {
        return res.status(502).json({ error: `${buddyName} no devolvió una respuesta. Intenta de nuevo.` });
      }

      return res.json({ reply });
    } catch (err) {
      console.error('Error in /api/ai/chat-capi:', err);
      return res.status(500).json({ error: getSafeErrorMessage(err) });
    }
  });

  app.post('/api/ai/review-scan', async (req: Request, res: Response) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        return res.status(503).json({ error: 'No se encontró GEMINI_API_KEY configurada en el servidor.' });
      }

      const { images, textContent, assignmentTitle, assignmentRequirements, mascotName } = req.body as {
        images?: { mimeType: string; data: string }[];
        textContent?: string;
        assignmentTitle?: string;
        assignmentRequirements?: string;
        mascotName?: string;
      };
      const buddyName = typeof mascotName === 'string' && mascotName.trim() ? mascotName.trim().slice(0, 24) : 'Flow';

      const hasImages = Array.isArray(images) && images.length > 0;
      const hasText = typeof textContent === 'string' && textContent.trim().length > 0;

      if (!hasImages && !hasText) {
        return res.status(400).json({ error: 'Sube o escanea al menos una página o documento para revisar.' });
      }

      const blocks: MultimodalBlock[] = [];
      if (hasImages) {
        for (const img of images.slice(0, 4)) {
          if (!img?.data) continue;
          const safeMime = ['image/jpeg', 'image/png', 'image/webp'].includes(img.mimeType)
            ? img.mimeType
            : 'image/jpeg';
          blocks.push({ type: 'image', mime_type: safeMime, data: img.data });
        }
      }

      const promptText = `Revisa el trabajo que acaba de escanear o subir un estudiante universitario antes de convertirlo a PDF y entregarlo en Google Classroom.

${assignmentTitle ? `Tarea destino: ${assignmentTitle}` : 'Tarea destino: Revisión general (sin tarea vinculada).'}
${assignmentRequirements ? `Requisitos / Desglose:\n${assignmentRequirements.slice(0, 4000)}` : ''}
${hasText ? `\nTexto extraído del archivo subido:\n${textContent!.slice(0, 12000)}` : ''}

Evalúa con honestidad pero buena onda como ${buddyName}:
- estadoGeneral: "listo" si se ve completo y legible, "casi_listo" si faltan detalles menores, "necesita_ajustes" si hay partes borrosas o faltantes claros.
- legibilidad: Evaluación breve de qué tan nítido, iluminado y ordenado se ve el escaneo/documento.
- puntosCumplidos: Lista de cosas que están bien resueltas o presentes (máximo 5).
- queFalta: Lista de detalles faltantes, posibles errores de ortografía/estructura o partes poco legibles (máximo 5).
- tipsMejora: 2-4 recomendaciones rápidas antes de subirlo a Classroom.
- comentarioCapi: Mensaje corto en tono amigo universitario animándolo.`;

      blocks.push({ type: 'text', text: promptText });

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: blocks,
        system_instruction: buildMascotInstruction(buddyName),
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              estadoGeneral: { type: 'string', enum: ['listo', 'casi_listo', 'necesita_ajustes'] },
              legibilidad: { type: 'string' },
              puntosCumplidos: { type: 'array', items: { type: 'string' } },
              queFalta: { type: 'array', items: { type: 'string' } },
              tipsMejora: { type: 'array', items: { type: 'string' } },
              comentarioCapi: { type: 'string' },
            },
            required: ['estadoGeneral', 'legibilidad', 'puntosCumplidos', 'queFalta', 'tipsMejora', 'comentarioCapi'],
          },
        },
      });

      const raw = interaction.output_text?.trim() || '{}';
      return res.json({ review: JSON.parse(raw) });
    } catch (err) {
      console.error('Error in /api/ai/review-scan:', err);
      return res.status(500).json({ error: getSafeErrorMessage(err) });
    }
  });

  app.post('/api/ai/mascot-brief', async (req: Request, res: Response) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        return res.status(503).json({ error: 'No se encontró GEMINI_API_KEY configurada en el servidor.' });
      }

      const { studentName, pendingCount, urgentTitles, newCount, overdueCount, mascotName } = req.body as {
        studentName?: string;
        pendingCount?: number;
        urgentTitles?: string[];
        newCount?: number;
        overdueCount?: number;
        mascotName?: string;
      };
      const buddyName = typeof mascotName === 'string' && mascotName.trim() ? mascotName.trim().slice(0, 24) : 'Flow';

      const firstName = (studentName || 'bro').split(' ')[0];
      const promptText = `Genera un saludo corto y natural de máximo 2 frases (máx 45 palabras) para abrir el día con tu amigo ${firstName}.
Datos reales de su Google Classroom ahora mismo:
- Tareas pendientes: ${pendingCount ?? 0}
- Vencidas: ${overdueCount ?? 0}
- Nuevas detectadas: ${newCount ?? 0}
- Próximas urgentes: ${Array.isArray(urgentTitles) && urgentTitles.length > 0 ? urgentTitles.slice(0, 3).join(', ') : 'Ninguna inmediata'}

Habla con confianza como ${buddyName}, su gato compañero de estudio ("qué tal, ${firstName}", "bro", etc.). Si no hay pendientes, felicítalo con buena vibra. Si hay urgentes o nuevas, dile cuál atacar primero.`;

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: promptText,
        system_instruction: buildMascotInstruction(buddyName),
        generation_config: { thinking_level: 'minimal' },
        store: false,
      });

      const message = interaction.output_text?.trim();
      if (!message) {
        return res.status(502).json({ error: `No se pudo generar el mensaje de ${buddyName}.` });
      }
      return res.json({ message });
    } catch (err) {
      console.error('Error in /api/ai/mascot-brief:', err);
      return res.status(500).json({ error: getSafeErrorMessage(err) });
    }
  });

  return app;
}

async function startServer() {
  const app = createApp();

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ...(process.env.DISABLE_HMR === 'true' ? { hmr: false } : {}),
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Hip-hop vamos a aprender server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
