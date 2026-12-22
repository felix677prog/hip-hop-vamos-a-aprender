import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
  className?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  compact = false,
  className = '',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  const hasCustomDisplay = /\b(hidden|block|flex|inline-flex|inline-block|grid)\b/.test(className);

  const handleClick = async () => {
    if (isInstallable) {
      await install();
    } else {
      setShowGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        className={`${
          hasCustomDisplay ? '' : 'inline-flex'
        } items-center justify-center gap-2 rounded-lg border border-hairline bg-surface text-ink hover:bg-canvas transition-colors font-semibold whitespace-nowrap shrink-0 ${
          compact ? 'px-3 py-1.5 text-xs' : 'px-4 py-2 text-xs'
        } ${className}`}
        aria-label="Instalar app beta en el celular"
      >
        {isInstallable ? (
          <Download className="w-3.5 h-3.5 text-brand shrink-0" />
        ) : (
          <Smartphone className="w-3.5 h-3.5 text-brand shrink-0" />
        )}
        <span>{compact ? 'Instalar' : 'Instalar Beta'}</span>
      </button>

      {showGuide &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-black/55 backdrop-blur-xs p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="pwa-guide-title"
          >
            <div className="w-full max-w-sm rounded-2xl bg-surface border border-hairline shadow-2xl p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 id="pwa-guide-title" className="font-display text-lg font-bold text-ink">
                    Instala Hip-hop vamos a aprender
                  </h3>
                  <p className="text-xs text-muted mt-0.5">
                    Versión beta lista para tu pantalla de inicio
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  aria-label="Cerrar instrucciones"
                  className="p-1 text-muted hover:text-ink rounded-lg"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {isIOS ? (
                <ol className="text-sm text-ink space-y-2 list-decimal pl-5 leading-relaxed">
                  <li>
                    Abre esta página en <strong>Safari</strong>.
                  </li>
                  <li>
                    Toca el botón <strong>Compartir</strong> en la barra inferior.
                  </li>
                  <li>
                    Baja y elige <strong>Agregar a pantalla de inicio</strong>.
                  </li>
                  <li>
                    Confirma con <strong>Agregar</strong> y listo.
                  </li>
                </ol>
              ) : (
                <ol className="text-sm text-ink space-y-2 list-decimal pl-5 leading-relaxed">
                  <li>
                    Abre esta página en <strong>Chrome</strong> o <strong>Edge</strong> desde tu celular.
                  </li>
                  <li>
                    Toca el menú de tres puntos (<strong>⋮</strong>).
                  </li>
                  <li>
                    Elige <strong>Instalar aplicación</strong> o{' '}
                    <strong>Agregar a la pantalla principal</strong>.
                  </li>
                  <li>Se instalará como app independiente sin barras de navegador.</li>
                </ol>
              )}

              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="w-full py-2.5 bg-brand text-white text-sm font-semibold rounded-lg hover:bg-brand-hover transition-colors"
              >
                Entendido
              </button>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
