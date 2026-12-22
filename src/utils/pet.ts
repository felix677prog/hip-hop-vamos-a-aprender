export type CatCoat = 'tuxedo' | 'negro' | 'blanco' | 'naranja' | 'gris' | 'calico';
export type CatEyeColor = 'ambar' | 'verde' | 'azul' | 'miel' | 'gris' | 'heterocromia';
export type CatOutfit = 'ninguna' | 'sudadera' | 'chaqueta' | 'camiseta' | 'bufanda';
export type CatAccessory = 'ninguno' | 'audifonos' | 'gorra' | 'lentes' | 'collar';
export type ThemeMode = 'light' | 'dark';

export interface PetConfig {
  name: string;
  coat: CatCoat;
  eyeColor: CatEyeColor;
  outfit: CatOutfit;
  outfitColor: string;
  accessory: CatAccessory;
}

export interface AppearanceConfig {
  theme: ThemeMode;
  wallpaperDataUrl: string | null;
  wallpaperBlur: number; // px (0-28)
  wallpaperOpacity: number; // 0.25 - 0.95 overlay opacity
}

export const DEFAULT_PET_CONFIG: PetConfig = {
  name: 'Flow',
  coat: 'tuxedo',
  eyeColor: 'ambar',
  outfit: 'sudadera',
  outfitColor: '#1d4ed8',
  accessory: 'audifonos',
};

export const DEFAULT_APPEARANCE_CONFIG: AppearanceConfig = {
  theme: 'light',
  wallpaperDataUrl: null,
  wallpaperBlur: 12,
  wallpaperOpacity: 0.78,
};

export const CAT_COATS: { id: CatCoat; label: string; swatch: string }[] = [
  { id: 'tuxedo', label: 'Negro y blanco', swatch: 'linear-gradient(135deg, #1f2329 50%, #f5f5f4 50%)' },
  { id: 'negro', label: 'Negro', swatch: '#1f2329' },
  { id: 'blanco', label: 'Blanco', swatch: '#f5f4f0' },
  { id: 'naranja', label: 'Naranja', swatch: '#d97736' },
  { id: 'gris', label: 'Gris', swatch: '#64748b' },
  { id: 'calico', label: 'Calicó', swatch: 'linear-gradient(135deg, #f5f4f0 35%, #d97736 35% 68%, #262930 68%)' },
];

export const CAT_EYE_COLORS: {
  id: CatEyeColor;
  label: string;
  left: string;
  right: string;
}[] = [
  { id: 'ambar', label: 'Ámbar', left: '#d97706', right: '#d97706' },
  { id: 'verde', label: 'Verde', left: '#16a34a', right: '#16a34a' },
  { id: 'azul', label: 'Azul', left: '#2563eb', right: '#2563eb' },
  { id: 'miel', label: 'Miel', left: '#ca8a04', right: '#ca8a04' },
  { id: 'gris', label: 'Gris', left: '#64748b', right: '#64748b' },
  { id: 'heterocromia', label: 'Heterocromía', left: '#2563eb', right: '#d97706' },
];

export const CAT_OUTFITS: { id: CatOutfit; label: string }[] = [
  { id: 'ninguna', label: 'Natural (sin ropa)' },
  { id: 'sudadera', label: 'Sudadera' },
  { id: 'chaqueta', label: 'Chaqueta bomber' },
  { id: 'camiseta', label: 'Camiseta' },
  { id: 'bufanda', label: 'Bufanda' },
];

export const OUTFIT_SWATCHES: { color: string; label: string }[] = [
  { color: '#1d4ed8', label: 'Azul cobalto' },
  { color: '#18181b', label: 'Negro carbón' },
  { color: '#b91c1c', label: 'Rojo ladrillo' },
  { color: '#15803d', label: 'Verde bosque' },
  { color: '#ca8a04', label: 'Mostaza' },
  { color: '#6d28d9', label: 'Uva' },
];

export const CAT_ACCESSORIES: { id: CatAccessory; label: string }[] = [
  { id: 'ninguno', label: 'Ninguno' },
  { id: 'audifonos', label: 'Audífonos' },
  { id: 'gorra', label: 'Gorra' },
  { id: 'lentes', label: 'Lentes' },
  { id: 'collar', label: 'Collar' },
];

export const PET_STORAGE_KEY = 'hiphop_app_pet_config_v1';
export const APPEARANCE_STORAGE_KEY = 'hiphop_app_appearance_v1';

export function sanitizePetName(raw: string): string {
  const cleaned = raw.trim().replace(/\s+/g, ' ').slice(0, 24);
  return cleaned.length > 0 ? cleaned : DEFAULT_PET_CONFIG.name;
}

export function clampBlur(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_APPEARANCE_CONFIG.wallpaperBlur;
  return Math.max(0, Math.min(28, Math.round(value)));
}

export function clampOverlayOpacity(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_APPEARANCE_CONFIG.wallpaperOpacity;
  return Math.max(0.25, Math.min(0.95, Number(value.toFixed(2))));
}

export function resolveEyeHex(eyeColor: CatEyeColor): { left: string; right: string } {
  const found = CAT_EYE_COLORS.find((e) => e.id === eyeColor);
  return found ? { left: found.left, right: found.right } : { left: '#d97706', right: '#d97706' };
}

export function loadPetConfig(): PetConfig {
  try {
    const raw = localStorage.getItem(PET_STORAGE_KEY);
    if (!raw) return DEFAULT_PET_CONFIG;
    const parsed = JSON.parse(raw) as Partial<PetConfig>;
    return {
      name: sanitizePetName(String(parsed.name ?? DEFAULT_PET_CONFIG.name)),
      coat: CAT_COATS.some((c) => c.id === parsed.coat) ? (parsed.coat as CatCoat) : DEFAULT_PET_CONFIG.coat,
      eyeColor: CAT_EYE_COLORS.some((e) => e.id === parsed.eyeColor)
        ? (parsed.eyeColor as CatEyeColor)
        : DEFAULT_PET_CONFIG.eyeColor,
      outfit: CAT_OUTFITS.some((o) => o.id === parsed.outfit)
        ? (parsed.outfit as CatOutfit)
        : DEFAULT_PET_CONFIG.outfit,
      outfitColor:
        typeof parsed.outfitColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(parsed.outfitColor)
          ? parsed.outfitColor
          : DEFAULT_PET_CONFIG.outfitColor,
      accessory: CAT_ACCESSORIES.some((a) => a.id === parsed.accessory)
        ? (parsed.accessory as CatAccessory)
        : DEFAULT_PET_CONFIG.accessory,
    };
  } catch {
    return DEFAULT_PET_CONFIG;
  }
}

export function savePetConfig(config: PetConfig): void {
  try {
    localStorage.setItem(PET_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // ignore storage quota errors
  }
}

export function loadAppearanceConfig(): AppearanceConfig {
  try {
    const raw = localStorage.getItem(APPEARANCE_STORAGE_KEY);
    if (!raw) return DEFAULT_APPEARANCE_CONFIG;
    const parsed = JSON.parse(raw) as Partial<AppearanceConfig>;
    return {
      theme: parsed.theme === 'dark' ? 'dark' : 'light',
      wallpaperDataUrl:
        typeof parsed.wallpaperDataUrl === 'string' && parsed.wallpaperDataUrl.startsWith('data:image/')
          ? parsed.wallpaperDataUrl
          : null,
      wallpaperBlur: clampBlur(Number(parsed.wallpaperBlur ?? DEFAULT_APPEARANCE_CONFIG.wallpaperBlur)),
      wallpaperOpacity: clampOverlayOpacity(
        Number(parsed.wallpaperOpacity ?? DEFAULT_APPEARANCE_CONFIG.wallpaperOpacity)
      ),
    };
  } catch {
    return DEFAULT_APPEARANCE_CONFIG;
  }
}

export function saveAppearanceConfig(config: AppearanceConfig): void {
  try {
    localStorage.setItem(APPEARANCE_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // ignore storage quota errors
  }
}

export async function compressWallpaperFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer la imagen seleccionada.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('El archivo no es una imagen válida.'));
      img.onload = () => {
        const maxDim = 1280;
        const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
        const w = Math.max(1, Math.round(img.naturalWidth * scale));
        const h = Math.max(1, Math.round(img.naturalHeight * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return reject(new Error('No se pudo optimizar la imagen.'));
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.78));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}
