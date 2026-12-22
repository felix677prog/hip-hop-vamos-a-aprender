import React, { useState } from 'react';
import { BookOpenCheck, BellRing, FileScan, Users, Moon, Sun } from 'lucide-react';
import { HERO_STUDY_DESK } from '../assets/mascot';
import { usePersonalization } from '../context/PersonalizationContext';
import { MascotAvatar } from './MascotCard';
import { PWAInstallButton } from './PWAInstallButton';

interface SignedOutLandingProps {
  onSignIn: () => void;
  isSigningIn: boolean;
  notice: string | null;
}

export const SignedOutLanding: React.FC<SignedOutLandingProps> = ({
  onSignIn,
  isSigningIn,
  notice,
}) => {
  const [deskFailed, setDeskFailed] = useState(false);
  const { pet, appearance, toggleTheme } = usePersonalization();

  return (
    <div className="min-h-screen flex flex-col relative z-10">
      {/* Clean 3-zone Top Bar Contract */}
      <header className="w-full border-b border-hairline bg-surface/90 backdrop-blur-md sticky top-0 z-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-2 sm:gap-4">
          <span className="font-display text-sm sm:text-lg font-bold tracking-tight text-ink whitespace-nowrap truncate min-w-0">
            Hip-hop vamos a aprender
          </span>
          <nav className="hidden lg:flex items-center gap-6 text-sm font-medium text-muted">
            <a href="#funciones" className="hover:text-ink transition-colors whitespace-nowrap shrink-0">
              Funciones
            </a>
            <a href="#classroom" className="hover:text-ink transition-colors whitespace-nowrap shrink-0">
              Classroom
            </a>
            <a href="#equipos" className="hover:text-ink transition-colors whitespace-nowrap shrink-0">
              Equipos
            </a>
          </nav>
          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton compact className="hidden sm:inline-flex" />
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={appearance.theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
              title={appearance.theme === 'dark' ? 'Modo claro' : 'Modo oscuro'}
              className="p-2 rounded-lg border border-hairline bg-canvas text-ink hover:bg-surface transition-colors shrink-0"
            >
              {appearance.theme === 'dark' ? (
                <Sun className="w-4 h-4 text-alert" />
              ) : (
                <Moon className="w-4 h-4 text-brand" />
              )}
            </button>
            <button
              type="button"
              onClick={onSignIn}
              disabled={isSigningIn}
              className="px-3.5 py-2 text-xs sm:text-sm font-semibold text-white bg-brand rounded-lg hover:bg-brand-hover transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              {isSigningIn ? 'Conectando...' : 'Conectar'}
            </button>
          </div>
        </div>
      </header>

      {/* Main split hero */}
      <main className="flex-1 flex flex-col justify-between">
        <section className="max-w-6xl w-full mx-auto px-6 py-10 lg:py-16 grid lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <div className="flex items-center gap-4 mb-6">
              <MascotAvatar mood="wave" size="md" float className="sm:w-20 sm:h-20" />
              <div className="bg-surface/92 backdrop-blur-md border border-hairline rounded-2xl px-4 py-3 text-sm text-ink leading-snug">
                <span className="font-semibold text-brand">{pet.name}:</span> ¿Qué tal, bro? Conecta tu Classroom y le entramos juntos con flow a cada entrega.
              </div>
            </div>

            <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-ink leading-[1.08] [text-wrap:balance] mb-5">
              Tus tareas de Classroom, más claras y con flow
            </h1>

            <p className="text-base text-muted leading-relaxed max-w-xl mb-8">
              Entra con tu cuenta de Google para leer tus materias, tareas y archivos adjuntos de{' '}
              <strong className="font-semibold text-ink">Google Classroom</strong> y{' '}
              <strong className="font-semibold text-ink">Google Drive</strong>. {pet.name}, tu gato IA personalizable, te los explica punto por punto,
              te recuerda entregas al instante, escanea tus trabajos a PDF y junta a tu equipo en un solo chat.
            </p>

            <div className="flex flex-wrap items-center gap-4 mb-4">
              <button
                type="button"
                onClick={onSignIn}
                disabled={isSigningIn}
                className="gsi-material-button"
              >
                <div className="gsi-material-button-content-wrapper">
                  <div className="gsi-material-button-icon">
                    <svg version="1.1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" style={{ display: 'block' }}>
                      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                      <path fill="none" d="M0 0h48v48H0z" />
                    </svg>
                  </div>
                  <span>{isSigningIn ? 'Conectando con Google...' : 'Sign in with Google'}</span>
                </div>
              </button>
              <PWAInstallButton className="inline-flex sm:hidden" />
              <span className="text-xs text-muted">Solo lectura en Classroom y Drive</span>
            </div>

            {notice && (
              <div
                role="alert"
                className="mt-2 text-sm text-danger bg-danger-soft border border-danger/20 rounded-xl px-4 py-3 max-w-md"
              >
                {notice}
              </div>
            )}
          </div>

          <div className="lg:col-span-6 flex">
            <div className="w-full rounded-2xl overflow-hidden border border-hairline bg-surface flex flex-col">
              {!deskFailed ? (
                <img
                  src={HERO_STUDY_DESK}
                  alt="Estudio universitario con gato compañero en Hip-hop vamos a aprender"
                  referrerPolicy="no-referrer"
                  onError={() => setDeskFailed(true)}
                  className="w-full h-64 sm:h-80 lg:h-full object-cover"
                />
              ) : (
                <div className="w-full h-64 lg:h-full bg-brand-soft flex items-center justify-center p-8 text-center">
                  <p className="font-display text-lg font-semibold text-brand">
                    Organiza tus clases, archivos adjuntos y entregas en un solo lugar.
                  </p>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Full-width 4-column feature strip below the hero split */}
        <section id="funciones" className="border-t border-hairline bg-surface/90 backdrop-blur-md">
          <div className="max-w-6xl mx-auto px-6 py-10 grid sm:grid-cols-2 lg:grid-cols-4 gap-8">
            <div id="classroom">
              <BellRing className="w-5 h-5 text-brand mb-3" />
              <h2 className="font-display text-base font-semibold text-ink mb-1.5">
                Recordatorios directos
              </h2>
              <p className="text-sm text-muted leading-relaxed">
                Detecta tareas nuevas al sincronizar y te avisa directo en la app y en tu navegador antes de que venzan.
              </p>
            </div>
            <div>
              <BookOpenCheck className="w-5 h-5 text-brand mb-3" />
              <h2 className="font-display text-base font-semibold text-ink mb-1.5">
                Análisis punto por punto
              </h2>
              <p className="text-sm text-muted leading-relaxed">
                Lee los PDFs y documentos adjuntos de Drive sin abrirlos y los ordena en apartados con checklist.
              </p>
            </div>
            <div>
              <FileScan className="w-5 h-5 text-brand mb-3" />
              <h2 className="font-display text-base font-semibold text-ink mb-1.5">
                Escáner y PDF listo
              </h2>
              <p className="text-sm text-muted leading-relaxed">
                Escanea con cámara o sube tus hojas, revísalas con IA frente a la tarea y descarga un PDF limpio.
              </p>
            </div>
            <div id="equipos">
              <Users className="w-5 h-5 text-brand mb-3" />
              <h2 className="font-display text-base font-semibold text-ink mb-1.5">
                Chat y equipos reales
              </h2>
              <p className="text-sm text-muted leading-relaxed">
                Crea salas reutilizables con código, cámbiales el nombre, reparte subtareas, vota acuerdos y llama a @{pet.name.toLowerCase()}.
              </p>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-hairline bg-surface/80 py-5 px-6 text-center text-xs text-muted">
        Hip-hop vamos a aprender · Beta instalable conectada a tu Google Classroom y Google Drive
      </footer>
    </div>
  );
};
