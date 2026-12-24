/** Categorías que crea el grupo (chistes internos, nombres de la familia…), guardadas en el navegador. */
export interface CustomCategory {
  name: string;
  words: string[];
}

export const CUSTOM_PREFIX = 'custom:';
export const CUSTOM_MIN_WORDS = 5;
const KEY = 'chirrins-custom-categories';

export function loadCustom(storage: Storage = localStorage): CustomCategory[] {
  try {
    const list = JSON.parse(storage.getItem(KEY) ?? '[]');
    return Array.isArray(list)
      ? list.filter(c => c && typeof c.name === 'string' && Array.isArray(c.words) && c.words.length)
      : [];
  } catch {
    return [];
  }
}

export function saveCustom(list: CustomCategory[], storage: Storage = localStorage): void {
  storage.setItem(KEY, JSON.stringify(list));
}

/**
 * Valida el formulario: nombre único (sin importar mayúsculas) y al menos 5 palabras, una por línea.
 * Las palabras repetidas o vacías se descartan sin quejarse.
 */
export function buildCustom(name: string, text: string, takenNames: string[]): { category?: CustomCategory; error?: string } {
  const clean = name.trim();
  if (!clean) {
    return { error: 'Ponle un nombre a la categoría.' };
  }
  if (takenNames.some(n => n.toLowerCase() === clean.toLowerCase())) {
    return { error: 'Ya existe una categoría con ese nombre.' };
  }
  const seen = new Set<string>();
  const words = text.split('\n').map(w => w.trim()).filter(w => {
    const k = w.toLowerCase();
    if (!w || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  if (words.length < CUSTOM_MIN_WORDS) {
    return { error: `Hacen falta al menos ${CUSTOM_MIN_WORDS} palabras distintas (llevas ${words.length}).` };
  }
  return { category: { name: clean, words } };
}
