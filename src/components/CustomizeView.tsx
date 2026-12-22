import React, { useState } from 'react';
import {
  ImagePlus,
  LogOut,
  Moon,
  RefreshCw,
  RotateCcw,
  Sun,
  Trash2,
} from 'lucide-react';
import type { MascotMood } from '../types';
import {
  CAT_ACCESSORIES,
  CAT_COATS,
  CAT_EYE_COLORS,
  CAT_OUTFITS,
  DEFAULT_PET_CONFIG,
  OUTFIT_SWATCHES,
  clampBlur,
  clampOverlayOpacity,
  compressWallpaperFile,
  sanitizePetName,
} from '../utils/pet';
import { usePersonalization } from '../context/PersonalizationContext';
import { CatMascot } from './CatMascot';
import { PWAInstallButton } from './PWAInstallButton';

interface CustomizeViewProps {
  userName: string;
  userEmail: string;
  userPhoto?: string;
  onSwitchAccount: () => void;
  onLogout?: () => void;
  isSwitchingAccount: boolean;
}

export const CustomizeView: React.FC<CustomizeViewProps> = ({
  userName,
  userEmail,
  userPhoto,
  onSwitchAccount,
  onLogout,
  isSwitchingAccount,
}) => {
  const { pet, setPet, updatePet, appearance, updateAppearance, toggleTheme } =
    usePersonalization();
  const [nameInput, setNameInput] = useState(pet.name);
  const [previewMood, setPreviewMood] = useState<MascotMood>('wave');
  const [wallpaperNotice, setWallpaperNotice] = useState<string | null>(null);

  const handleSaveName = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = sanitizePetName(nameInput);
    setNameInput(clean);
    updatePet({ name: clean });
    setWallpaperNotice(`Tu gato ahora se llama "${clean}".`);
  };

  const handlePickWallpaper = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setWallpaperNotice(null);
    try {
      const compressed = await compressWallpaperFile(file);
      updateAppearance({ wallpaperDataUrl: compressed });
      setWallpaperNotice('Fondo de galería aplicado. Ajusta el difuminado a tu gusto.');
    } catch (err) {
      setWallpaperNotice(err instanceof Error ? err.message : 'No se pudo cargar la imagen.');
    }
    e.target.value = '';
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-ink tracking-tight">
            Perfil y estilo
          </h1>
          <p className="text-sm text-muted mt-1">
            Tu cuenta, tu gato compañero, tema y fondo de galería en un solo lugar.
          </p>
        </div>
        <PWAInstallButton />
      </div>

      {/* Clean iOS-style Profile Card */}
      <section className="bg-surface/92 backdrop-blur-md border border-hairline rounded-3xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          {userPhoto ? (
            <img
              src={userPhoto}
              alt={userName}
              referrerPolicy="no-referrer"
              className="w-14 h-14 rounded-full object-cover border border-hairline shrink-0"
            />
          ) : (
            <div className="w-14 h-14 rounded-full bg-brand-soft text-brand font-display text-xl font-bold flex items-center justify-center shrink-0">
              {userName.slice(0, 1).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <h2 className="font-display text-lg font-bold text-ink truncate">{userName}</h2>
            <p className="text-xs sm:text-sm text-muted truncate">
              {userEmail || 'Cuenta de Google conectada'}
            </p>
            <p className="text-xs text-done font-medium mt-0.5">
              Sesión guardada en este dispositivo
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onSwitchAccount}
            disabled={isSwitchingAccount}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-canvas border border-hairline text-ink text-xs font-semibold rounded-2xl hover:bg-surface active:scale-[0.98] transition-all whitespace-nowrap min-h-[42px] disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSwitchingAccount ? 'animate-spin' : ''}`} />
            {isSwitchingAccount ? 'Cambiando...' : 'Cambiar de cuenta'}
          </button>
          {onLogout && (
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-canvas border border-hairline text-muted hover:text-danger hover:border-danger/40 text-xs font-semibold rounded-2xl active:scale-[0.98] transition-all whitespace-nowrap min-h-[42px]"
            >
              <LogOut className="w-3.5 h-3.5" />
              Cerrar sesión
            </button>
          )}
        </div>
      </section>

      {wallpaperNotice && (
        <p className="text-xs font-medium text-brand bg-brand-soft border border-brand/20 rounded-xl px-4 py-2.5">
          {wallpaperNotice}
        </p>
      )}

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Left: Live Cat Preview */}
        <section className="lg:col-span-5 bg-surface/92 backdrop-blur-md border border-hairline rounded-2xl p-6 space-y-5 lg:sticky lg:top-6">
          <div className="aspect-square max-w-[280px] mx-auto bg-canvas rounded-3xl border border-hairline p-4 flex items-center justify-center">
            <CatMascot config={pet} mood={previewMood} className="w-full h-full animate-capi-float" />
          </div>

          <div className="text-center">
            <h2 className="font-display text-2xl font-bold text-ink">{pet.name}</h2>
            <p className="text-xs text-muted mt-0.5">
              {CAT_COATS.find((c) => c.id === pet.coat)?.label} · Ojos{' '}
              {CAT_EYE_COLORS.find((e) => e.id === pet.eyeColor)?.label.toLowerCase()}
            </p>
          </div>

          <div className="flex flex-wrap justify-center gap-1.5">
            {(
              [
                { id: 'wave', label: 'Saludo' },
                { id: 'focus', label: 'Estudio' },
                { id: 'celebrate', label: 'Logro' },
                { id: 'alert', label: 'Alerta' },
              ] as { id: MascotMood; label: string }[]
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setPreviewMood(m.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                  previewMood === m.id
                    ? 'bg-brand text-white'
                    : 'bg-canvas border border-hairline text-muted hover:text-ink'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <form onSubmit={handleSaveName} className="flex items-center gap-2 pt-2 border-t border-hairline">
            <label htmlFor="pet-name-input" className="sr-only">
              Nombre de tu mascota
            </label>
            <input
              id="pet-name-input"
              type="text"
              maxLength={24}
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              placeholder="Ponle nombre a tu gato..."
              className="flex-1 min-w-0 px-3.5 py-2 text-sm bg-canvas border border-hairline rounded-lg text-ink focus:outline-none focus:border-brand"
            />
            <button
              type="submit"
              className="px-4 py-2 bg-brand text-white text-xs font-semibold rounded-lg hover:bg-brand-hover whitespace-nowrap"
            >
              Guardar nombre
            </button>
          </form>

          <button
            type="button"
            onClick={() => {
              setPet(DEFAULT_PET_CONFIG);
              setNameInput(DEFAULT_PET_CONFIG.name);
            }}
            className="w-full inline-flex items-center justify-center gap-2 py-2 text-xs font-medium text-muted hover:text-ink"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Restaurar diseño original
          </button>
        </section>

        {/* Right: Wardrobe + Theme + Wallpaper + Account Switch */}
        <div className="lg:col-span-7 space-y-6">
          {/* Cat Wardrobe */}
          <section className="bg-surface/92 backdrop-blur-md border border-hairline rounded-2xl p-6 space-y-5">
            <h2 className="font-display text-lg font-bold text-ink">
              Diseño y ropa de tu gato
            </h2>

            {/* Coat */}
            <div>
              <span className="block text-xs font-semibold text-muted mb-2.5">Pelaje natural</span>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {CAT_COATS.map((coat) => (
                  <button
                    key={coat.id}
                    type="button"
                    onClick={() => updatePet({ coat: coat.id })}
                    className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl border text-xs font-semibold transition-colors ${
                      pet.coat === coat.id
                        ? 'border-brand bg-brand-soft text-brand'
                        : 'border-hairline bg-canvas text-ink hover:border-brand/40'
                    }`}
                  >
                    <span
                      className="w-5 h-5 rounded-full border border-black/15 shrink-0"
                      style={{ background: coat.swatch }}
                    />
                    <span className="truncate">{coat.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Eye color */}
            <div>
              <span className="block text-xs font-semibold text-muted mb-2.5">Color de ojos</span>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {CAT_EYE_COLORS.map((eye) => (
                  <button
                    key={eye.id}
                    type="button"
                    onClick={() => updatePet({ eyeColor: eye.id })}
                    className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl border text-xs font-semibold transition-colors ${
                      pet.eyeColor === eye.id
                        ? 'border-brand bg-brand-soft text-brand'
                        : 'border-hairline bg-canvas text-ink hover:border-brand/40'
                    }`}
                  >
                    <span className="flex items-center -space-x-1 shrink-0">
                      <span
                        className="w-3.5 h-3.5 rounded-full border border-black/15"
                        style={{ backgroundColor: eye.left }}
                      />
                      <span
                        className="w-3.5 h-3.5 rounded-full border border-black/15"
                        style={{ backgroundColor: eye.right }}
                      />
                    </span>
                    <span className="truncate">{eye.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Outfit */}
            <div>
              <span className="block text-xs font-semibold text-muted mb-2.5">Ropa</span>
              <div className="flex flex-wrap gap-2">
                {CAT_OUTFITS.map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => updatePet({ outfit: o.id })}
                    className={`px-3.5 py-2 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap ${
                      pet.outfit === o.id
                        ? 'border-brand bg-brand-soft text-brand'
                        : 'border-hairline bg-canvas text-ink hover:border-brand/40'
                    }`}
                  >
                    {o.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Outfit color */}
            {pet.outfit !== 'ninguna' && (
              <div>
                <span className="block text-xs font-semibold text-muted mb-2.5">Color de prenda</span>
                <div className="flex flex-wrap items-center gap-2.5">
                  {OUTFIT_SWATCHES.map((s) => (
                    <button
                      key={s.color}
                      type="button"
                      onClick={() => updatePet({ outfitColor: s.color })}
                      aria-label={s.label}
                      title={s.label}
                      className={`w-8 h-8 rounded-full border-2 transition-transform ${
                        pet.outfitColor === s.color
                          ? 'border-ink scale-110'
                          : 'border-white/70 hover:scale-105'
                      }`}
                      style={{ backgroundColor: s.color }}
                    />
                  ))}
                  <label className="inline-flex items-center gap-2 text-xs text-muted cursor-pointer ml-1">
                    <input
                      type="color"
                      value={pet.outfitColor}
                      onChange={(e) => updatePet({ outfitColor: e.target.value })}
                      className="w-8 h-8 rounded cursor-pointer border-0 bg-transparent"
                    />
                    <span>Otro</span>
                  </label>
                </div>
              </div>
            )}

            {/* Accessory */}
            <div>
              <span className="block text-xs font-semibold text-muted mb-2.5">Accesorio</span>
              <div className="flex flex-wrap gap-2">
                {CAT_ACCESSORIES.map((acc) => (
                  <button
                    key={acc.id}
                    type="button"
                    onClick={() => updatePet({ accessory: acc.id })}
                    className={`px-3.5 py-2 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap ${
                      pet.accessory === acc.id
                        ? 'border-brand bg-brand-soft text-brand'
                        : 'border-hairline bg-canvas text-ink hover:border-brand/40'
                    }`}
                  >
                    {acc.label}
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* Theme & Blurred Gallery Wallpaper */}
          <section className="bg-surface/92 backdrop-blur-md border border-hairline rounded-2xl p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-lg font-bold text-ink">
                  Tema y fondo de galería
                </h2>
                <p className="text-xs text-muted">
                  Cambia entre modo claro y oscuro, o sube tu propia foto difuminada.
                </p>
              </div>
              <button
                type="button"
                onClick={toggleTheme}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-hairline bg-canvas text-ink text-xs font-semibold hover:bg-surface whitespace-nowrap"
              >
                {appearance.theme === 'dark' ? (
                  <>
                    <Sun className="w-4 h-4 text-alert" />
                    Cambiar a modo claro
                  </>
                ) : (
                  <>
                    <Moon className="w-4 h-4 text-brand" />
                    Cambiar a modo oscuro
                  </>
                )}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-hairline">
              <label className="inline-flex items-center gap-2 px-4 py-2.5 bg-brand text-white text-xs font-semibold rounded-lg hover:bg-brand-hover cursor-pointer whitespace-nowrap">
                <ImagePlus className="w-4 h-4" />
                Elegir imagen de galería
                <input
                  type="file"
                  accept="image/*"
                  onChange={handlePickWallpaper}
                  className="sr-only"
                />
              </label>

              {appearance.wallpaperDataUrl && (
                <button
                  type="button"
                  onClick={() => updateAppearance({ wallpaperDataUrl: null })}
                  className="inline-flex items-center gap-2 px-4 py-2.5 bg-canvas border border-hairline text-danger text-xs font-semibold rounded-lg hover:bg-danger-soft whitespace-nowrap"
                >
                  <Trash2 className="w-4 h-4" />
                  Quitar fondo
                </button>
              )}
            </div>

            {appearance.wallpaperDataUrl && (
              <div className="grid sm:grid-cols-2 gap-4 pt-2">
                <div>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <label htmlFor="blur-slider" className="font-semibold text-ink">
                      Difuminado (blur)
                    </label>
                    <span className="font-mono tabular-nums text-muted">
                      {appearance.wallpaperBlur}px
                    </span>
                  </div>
                  <input
                    id="blur-slider"
                    type="range"
                    min={0}
                    max={28}
                    step={1}
                    value={appearance.wallpaperBlur}
                    onChange={(e) =>
                      updateAppearance({ wallpaperBlur: clampBlur(Number(e.target.value)) })
                    }
                    className="w-full accent-brand"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <label htmlFor="opacity-slider" className="font-semibold text-ink">
                      Contraste de lectura
                    </label>
                    <span className="font-mono tabular-nums text-muted">
                      {Math.round(appearance.wallpaperOpacity * 100)}%
                    </span>
                  </div>
                  <input
                    id="opacity-slider"
                    type="range"
                    min={0.25}
                    max={0.95}
                    step={0.05}
                    value={appearance.wallpaperOpacity}
                    onChange={(e) =>
                      updateAppearance({
                        wallpaperOpacity: clampOverlayOpacity(Number(e.target.value)),
                      })
                    }
                    className="w-full accent-brand"
                  />
                </div>
              </div>
            )}
          </section>

        </div>
      </div>
    </div>
  );
};
