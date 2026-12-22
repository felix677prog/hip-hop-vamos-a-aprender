import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  RotateCw,
  Sparkles,
  Trash2,
  Upload,
  CheckCircle2,
  AlertTriangle,
  X,
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import type {
  ClassroomAssignment,
  ScannedPage,
  ScanFilter,
  ScanReviewResult,
} from '../types';
import { fitImageToPage, moveItem, parseDataUrl, sanitizePdfFilename } from '../utils/scanner';
import { reviewScanWithAI } from '../services/aiService';
import { usePersonalization } from '../context/PersonalizationContext';
import { MascotAvatar } from './MascotCard';

interface ScannerViewProps {
  assignments: ClassroomAssignment[];
  linkedAssignment: ClassroomAssignment | null;
  onSelectLinkedAssignment: (assignment: ClassroomAssignment | null) => void;
}

async function renderProcessedCanvas(page: ScannedPage): Promise<{
  dataUrl: string;
  width: number;
  height: number;
}> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const rotated = page.rotation === 90 || page.rotation === 270;
      const srcW = img.naturalWidth || page.width || 1200;
      const srcH = img.naturalHeight || page.height || 1600;
      // Cap max dimension so PDF stays crisp yet fast
      const maxDim = 1600;
      const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
      const drawW = Math.round(srcW * scale);
      const drawH = Math.round(srcH * scale);

      const canvas = document.createElement('canvas');
      canvas.width = rotated ? drawH : drawW;
      canvas.height = rotated ? drawW : drawH;
      const ctx = canvas.getContext('2d');
      if (!ctx) return reject(new Error('No se pudo inicializar el lienzo de escaneo.'));

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.save();
      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.rotate((page.rotation * Math.PI) / 180);
      if (page.filter === 'clean') {
        ctx.filter = 'contrast(1.22) brightness(1.06) saturate(0.85)';
      } else if (page.filter === 'bw') {
        ctx.filter = 'grayscale(1) contrast(1.48) brightness(1.08)';
      }
      ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
      ctx.restore();

      resolve({
        dataUrl: canvas.toDataURL('image/jpeg', 0.88),
        width: canvas.width,
        height: canvas.height,
      });
    };
    img.onerror = () => reject(new Error(`No se pudo procesar la página "${page.name}".`));
    img.src = page.sourceUrl;
  });
}

export const ScannerView: React.FC<ScannerViewProps> = ({
  assignments,
  linkedAssignment,
  onSelectLinkedAssignment,
}) => {
  const { pet } = usePersonalization();
  const [pages, setPages] = useState<ScannedPage[]>([]);
  const [textDraft, setTextDraft] = useState('');
  const [textFilename, setTextFilename] = useState('');
  const [pdfTitle, setPdfTitle] = useState(linkedAssignment?.title || 'Entrega_HipHop');
  const [isExporting, setIsExporting] = useState(false);

  // Camera capture
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // AI review
  const [reviewing, setReviewing] = useState(false);
  const [review, setReview] = useState<ScanReviewResult | null>(null);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  useEffect(() => {
    if (linkedAssignment) {
      setPdfTitle(linkedAssignment.title);
    }
  }, [linkedAssignment]);

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  };

  const openCamera = async () => {
    setCameraError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Tu navegador no permite abrir la cámara aquí. Sube fotos desde tu dispositivo.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOpen(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      }, 60);
    } catch {
      setCameraError('No se pudo acceder a la cámara. Verifica los permisos o sube una imagen.');
    }
  };

  const captureFromCamera = () => {
    const video = videoRef.current;
    if (!video) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 960;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
    setPages((prev) => [
      ...prev,
      {
        id: `scan_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        name: `Captura_${prev.length + 1}.jpg`,
        sourceUrl: dataUrl,
        mimeType: 'image/jpeg',
        rotation: 0,
        filter: 'clean',
        width: canvas.width,
        height: canvas.height,
      },
    ]);
    setReview(null);
    setStatusNotice('Página capturada con filtro de lectura clara.');
  };

  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;
    setStatusNotice(null);
    setReviewError(null);

    const newPages: ScannedPage[] = [];
    for (const file of Array.from(fileList)) {
      if (file.type.startsWith('image/')) {
        const dataUrl = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.readAsDataURL(file);
        });
        if (dataUrl) {
          newPages.push({
            id: `img_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            name: file.name,
            sourceUrl: dataUrl,
            mimeType: file.type,
            rotation: 0,
            filter: 'clean',
            width: 1200,
            height: 1600,
          });
        }
      } else if (
        file.type.startsWith('text/') ||
        /\.(txt|md|csv|json|html)$/i.test(file.name)
      ) {
        const content = await file.text();
        setTextDraft((prev) => (prev ? `${prev}\n\n${content}` : content));
        setTextFilename(file.name);
        if (!pdfTitle || pdfTitle === 'Entrega_HipHop') {
          setPdfTitle(file.name.replace(/\.[^.]+$/, ''));
        }
        setStatusNotice(`Archivo de texto "${file.name}" cargado para convertir a PDF.`);
      }
    }

    if (newPages.length > 0) {
      setPages((prev) => [...prev, ...newPages]);
      setReview(null);
    }
    e.target.value = '';
  };

  const updatePage = (id: string, patch: Partial<ScannedPage>) => {
    setPages((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  };

  const removePage = (id: string) => {
    setPages((prev) => prev.filter((p) => p.id !== id));
    setReview(null);
  };

  const handleReviewWithAI = async () => {
    if (pages.length === 0 && !textDraft.trim()) {
      setReviewError('Agrega al menos una foto, captura de cámara o texto para revisar.');
      return;
    }
    setReviewing(true);
    setReviewError(null);
    setReview(null);
    try {
      const processedImages: { mimeType: string; data: string }[] = [];
      for (const page of pages.slice(0, 4)) {
        const rendered = await renderProcessedCanvas(page);
        const parsed = parseDataUrl(rendered.dataUrl);
        if (parsed) processedImages.push({ mimeType: parsed.mimeType, data: parsed.base64 });
      }
      const result = await reviewScanWithAI({
        images: processedImages,
        textContent: textDraft.trim() || undefined,
        assignmentTitle: linkedAssignment?.title,
        assignmentRequirements: linkedAssignment?.description,
        mascotName: pet.name,
      });
      setReview(result);
    } catch (err) {
      setReviewError(err instanceof Error ? err.message : 'No se pudo completar la revisión.');
    } finally {
      setReviewing(false);
    }
  };

  const handleExportPdf = async () => {
    if (pages.length === 0 && !textDraft.trim()) {
      setReviewError('Agrega páginas o texto antes de convertir a PDF.');
      return;
    }
    setIsExporting(true);
    setStatusNotice(null);
    try {
      const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      const pageW = doc.internal.pageSize.getWidth();
      const pageH = doc.internal.pageSize.getHeight();
      let hasAddedPage = false;

      for (const p of pages) {
        if (hasAddedPage) doc.addPage();
        const processed = await renderProcessedCanvas(p);
        const box = fitImageToPage(processed.width, processed.height, pageW, pageH, 8);
        doc.addImage(processed.dataUrl, 'JPEG', box.x, box.y, box.width, box.height);
        hasAddedPage = true;
      }

      if (textDraft.trim()) {
        if (hasAddedPage) doc.addPage();
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(11);
        const lines = doc.splitTextToSize(textDraft.trim(), pageW - 30);
        let y = 22;
        for (const line of lines) {
          if (y > pageH - 18) {
            doc.addPage();
            y = 22;
          }
          doc.text(line, 15, y);
          y += 6;
        }
      }

      const filename = sanitizePdfFilename(pdfTitle);
      doc.save(filename);
      setStatusNotice(`PDF "${filename}" generado y descargado. Listo para subir a Classroom.`);
    } catch (err) {
      setReviewError(err instanceof Error ? err.message : 'Error al generar el PDF.');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-ink tracking-tight">
            Escáner y conversor a PDF
          </h1>
          <p className="text-sm text-muted mt-1">
            Escanea tus hojas o convierte archivos a PDF, con revisión inteligente de {pet.name} antes de entregar.
          </p>
        </div>
      </div>

      {/* Top controls card */}
      <section className="bg-surface border border-hairline rounded-2xl p-6 space-y-5">
        <div className="grid md:grid-cols-2 gap-4">
          <div>
            <label htmlFor="scanner-assignment" className="block text-xs font-semibold text-muted mb-1.5">
              Comparar contra tarea (opcional)
            </label>
            <select
              id="scanner-assignment"
              value={linkedAssignment?.assignmentKey || ''}
              onChange={(e) => {
                const found = assignments.find((a) => a.assignmentKey === e.target.value) || null;
                onSelectLinkedAssignment(found);
              }}
              className="w-full px-3.5 py-2.5 text-sm bg-canvas border border-hairline rounded-lg focus:outline-none focus:border-brand"
            >
              <option value="">Revisión general sin tarea</option>
              {assignments.map((a) => (
                <option key={a.assignmentKey} value={a.assignmentKey}>
                  {a.courseName} — {a.title}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="scanner-pdf-name" className="block text-xs font-semibold text-muted mb-1.5">
              Nombre del archivo PDF
            </label>
            <input
              id="scanner-pdf-name"
              type="text"
              value={pdfTitle}
              onChange={(e) => setPdfTitle(e.target.value)}
              placeholder="Ej: Practica_1_Algebra"
              className="w-full px-3.5 py-2.5 text-sm bg-canvas border border-hairline rounded-lg focus:outline-none focus:border-brand"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="button"
            onClick={cameraOpen ? stopCamera : openCamera}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold bg-canvas border border-hairline text-ink rounded-lg hover:bg-surface whitespace-nowrap"
          >
            <Camera className="w-4 h-4 text-brand" />
            {cameraOpen ? 'Cerrar cámara' : 'Escanear con cámara'}
          </button>

          <label className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold bg-canvas border border-hairline text-ink rounded-lg hover:bg-surface cursor-pointer whitespace-nowrap">
            <Upload className="w-4 h-4 text-brand" />
            Subir fotos o texto
            <input
              type="file"
              accept="image/*,.txt,.md,.csv,.html,.json"
              multiple
              onChange={handleFilesSelected}
              className="sr-only"
            />
          </label>

          <button
            type="button"
            onClick={handleReviewWithAI}
            disabled={reviewing || (pages.length === 0 && !textDraft.trim())}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold bg-brand-soft text-brand rounded-lg hover:bg-brand/15 transition-colors disabled:opacity-50 whitespace-nowrap"
          >
            <Sparkles className="w-4 h-4" />
            {reviewing ? 'Revisando...' : `Revisar con ${pet.name}`}
          </button>

          <button
            type="button"
            onClick={handleExportPdf}
            disabled={isExporting || (pages.length === 0 && !textDraft.trim())}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold bg-brand text-white rounded-lg hover:bg-brand-hover transition-colors disabled:opacity-50 whitespace-nowrap sm:ml-auto"
          >
            <Download className="w-4 h-4" />
            {isExporting ? 'Generando PDF...' : 'Descargar PDF'}
          </button>
        </div>

        {cameraError && (
          <p className="text-xs text-danger bg-danger-soft border border-danger/20 rounded-lg px-3.5 py-2.5">
            {cameraError}
          </p>
        )}
        {reviewError && (
          <p className="text-xs text-danger bg-danger-soft border border-danger/20 rounded-lg px-3.5 py-2.5">
            {reviewError}
          </p>
        )}
        {statusNotice && (
          <p className="text-xs text-done bg-done-soft border border-done/20 rounded-lg px-3.5 py-2.5">
            {statusNotice}
          </p>
        )}

        {/* Live camera preview */}
        {cameraOpen && (
          <div className="bg-ink rounded-2xl overflow-hidden relative">
            <video ref={videoRef} playsInline muted className="w-full max-h-[380px] object-contain" />
            <div className="p-3 bg-ink/90 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={captureFromCamera}
                className="px-5 py-2 bg-brand text-white text-sm font-semibold rounded-lg hover:bg-brand-hover"
              >
                Capturar página
              </button>
              <button
                type="button"
                onClick={stopCamera}
                className="px-4 py-2 bg-white/15 text-white text-sm font-medium rounded-lg hover:bg-white/25 inline-flex items-center gap-1"
              >
                <X className="w-4 h-4" />
                Listo
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Pages + Optional text block */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 space-y-4">
          {pages.length === 0 ? (
            <div className="bg-surface border border-hairline rounded-2xl p-10 text-center">
              <FileText className="w-8 h-8 text-muted mx-auto mb-3" />
              <p className="font-display font-semibold text-ink mb-1">
                Aún no hay páginas escaneadas
              </p>
              <p className="text-sm text-muted max-w-sm mx-auto">
                Sube fotos de tu cuaderno, abre la cámara o pega tu texto abajo para convertirlo a PDF limpio.
              </p>
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 gap-4">
              {pages.map((p, idx) => (
                <article
                  key={p.id}
                  className="bg-surface border border-hairline rounded-2xl overflow-hidden flex flex-col"
                >
                  <div className="bg-canvas aspect-[3/4] flex items-center justify-center overflow-hidden p-2">
                    <img
                      src={p.sourceUrl}
                      alt={p.name}
                      style={{
                        transform: `rotate(${p.rotation}deg)`,
                        filter:
                          p.filter === 'clean'
                            ? 'contrast(1.22) brightness(1.06) saturate(0.85)'
                            : p.filter === 'bw'
                            ? 'grayscale(1) contrast(1.48) brightness(1.08)'
                            : 'none',
                      }}
                      className="max-w-full max-h-full object-contain rounded transition-transform"
                    />
                  </div>
                  <div className="p-3.5 border-t border-hairline space-y-2.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-ink truncate">
                        Página {idx + 1} · {p.name}
                      </span>
                      <button
                        type="button"
                        onClick={() => removePage(p.id)}
                        aria-label={`Eliminar página ${idx + 1}`}
                        className="text-muted hover:text-danger p-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <select
                        value={p.filter}
                        onChange={(e) => updatePage(p.id, { filter: e.target.value as ScanFilter })}
                        aria-label={`Filtro de página ${idx + 1}`}
                        className="text-xs px-2 py-1 bg-canvas border border-hairline rounded"
                      >
                        <option value="original">Original</option>
                        <option value="clean">Nítido</option>
                        <option value="bw">Blanco y negro</option>
                      </select>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            updatePage(p.id, {
                              rotation: (((p.rotation + 90) % 360) as ScannedPage['rotation']),
                            })
                          }
                          aria-label={`Girar página ${idx + 1}`}
                          className="p-1.5 bg-canvas border border-hairline rounded hover:bg-surface"
                        >
                          <RotateCw className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => setPages((prev) => moveItem(prev, idx, idx - 1))}
                          aria-label={`Mover página ${idx + 1} antes`}
                          className="p-1.5 bg-canvas border border-hairline rounded hover:bg-surface disabled:opacity-40"
                        >
                          <ChevronLeft className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === pages.length - 1}
                          onClick={() => setPages((prev) => moveItem(prev, idx, idx + 1))}
                          aria-label={`Mover página ${idx + 1} después`}
                          className="p-1.5 bg-canvas border border-hairline rounded hover:bg-surface disabled:opacity-40"
                        >
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}

          {/* Text to PDF converter */}
          <div className="bg-surface border border-hairline rounded-2xl p-5">
            <div className="flex items-center justify-between gap-2 mb-2">
              <label htmlFor="scanner-text-draft" className="text-sm font-semibold text-ink">
                Convertir texto o apuntes a PDF (opcional)
              </label>
              {textFilename && <span className="text-xs text-muted">{textFilename}</span>}
            </div>
            <textarea
              id="scanner-text-draft"
              rows={5}
              value={textDraft}
              onChange={(e) => setTextDraft(e.target.value)}
              placeholder="Pega tu ensayo, reporte o archivo de texto aquí para incluirlo como páginas limpias en tu PDF..."
              className="w-full px-3.5 py-2.5 text-sm bg-canvas border border-hairline rounded-lg focus:outline-none focus:border-brand resize-y"
            />
          </div>
        </section>

        {/* AI Smart Review Panel */}
        <aside className="lg:col-span-5 bg-surface border border-hairline rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-3">
            <MascotAvatar
              mood={
                review?.estadoGeneral === 'listo'
                  ? 'celebrate'
                  : review?.estadoGeneral === 'necesita_ajustes'
                  ? 'alert'
                  : 'focus'
              }
              size="sm"
            />
            <div>
              <h2 className="font-display text-lg font-bold text-ink">Revisión inteligente</h2>
              <p className="text-xs text-muted">{pet.name} checa nitidez, ortografía y requisitos</p>
            </div>
          </div>

          {!review && (
            <p className="text-sm text-muted leading-relaxed bg-canvas border border-hairline rounded-xl p-4">
              Cuando subas tus hojas o texto, pulsa «Revisar con {pet.name}» para saber si se lee bien o si se te pasó algún punto antes de exportar el PDF.
            </p>
          )}

          {review && (
            <div className="space-y-4 text-sm">
              <div
                className={`rounded-xl px-4 py-3 flex items-center gap-2 font-semibold ${
                  review.estadoGeneral === 'listo'
                    ? 'bg-done-soft text-done'
                    : review.estadoGeneral === 'casi_listo'
                    ? 'bg-alert-soft text-alert'
                    : 'bg-danger-soft text-danger'
                }`}
              >
                {review.estadoGeneral === 'listo' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                )}
                <span>
                  {review.estadoGeneral === 'listo'
                    ? '¡Listo para entregar!'
                    : review.estadoGeneral === 'casi_listo'
                    ? 'Casi listo — revisa estos detalles'
                    : 'Conviene ajustar antes de subir'}
                </span>
              </div>

              <p className="text-ink leading-relaxed">{review.comentarioCapi}</p>

              <div className="pt-3 border-t border-hairline">
                <div className="text-xs font-semibold text-muted mb-1">Legibilidad del escaneo</div>
                <p className="text-ink">{review.legibilidad}</p>
              </div>

              {review.puntosCumplidos.length > 0 && (
                <div className="pt-3 border-t border-hairline">
                  <div className="text-xs font-semibold text-done mb-1.5">Lo que ya cumples</div>
                  <ul className="space-y-1 text-ink list-disc pl-4">
                    {review.puntosCumplidos.map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}

              {review.queFalta.length > 0 && (
                <div className="pt-3 border-t border-hairline">
                  <div className="text-xs font-semibold text-alert mb-1.5">Ojo con esto</div>
                  <ul className="space-y-1 text-ink list-disc pl-4">
                    {review.queFalta.map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}

              {review.tipsMejora.length > 0 && (
                <div className="pt-3 border-t border-hairline">
                  <div className="text-xs font-semibold text-muted mb-1.5">Tips rápidos</div>
                  <ul className="space-y-1 text-muted list-disc pl-4">
                    {review.tipsMejora.map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
};
