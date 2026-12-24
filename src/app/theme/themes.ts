import { TEAM_COLORS } from '../game/team';

export type ThemeId = 'nevera' | 'beisbol' | 'domino' | 'cinetico' | 'navidad';

export interface Theme {
  id: ThemeId;
  name: string;
  hint: string;
  /** Color de la barra del navegador. */
  bar: string;
  /** Los textos van sobre fondo claro: los colores de equipo se oscurecen para que se lean. */
  light: boolean;
  /** Avisos de la ronda con el vocabulario del tema. */
  streak: string;
  bomb: string;
  /** Medidas de la letra de las palabras, en em: ancho por carácter y alto de línea. */
  charWidth: number;
  lineHeight: number;
}

export const THEMES: readonly Theme[] = [
  {
    id: 'nevera', name: 'Imanes en la nevera', hint: 'Letras de colores que se pegan y se caen', bar: '#c5e7dc', light: true,
    streak: 'Racha', bomb: 'Palabra bomba', charWidth: .63, lineHeight: 1.08
  },
  {
    id: 'beisbol', name: 'Cartel de béisbol', hint: 'Pizarra de estadio, bases y público', bar: '#0f4a34', light: false,
    streak: 'Bases llenas', bomb: 'Cuenta llena', charWidth: .97, lineHeight: 1.24
  },
  {
    id: 'domino', name: 'Dominó en el patio', hint: 'Fichas que golpean la mesa', bar: '#fbf5e0', light: true,
    streak: 'Puros dobles', bomb: 'La cochina', charWidth: .64, lineHeight: 1.1
  },
  {
    id: 'cinetico', name: 'Arte cinético', hint: 'Franjas de color que marcan el tiempo', bar: '#ffffff', light: true,
    streak: 'Racha', bomb: 'Palabra bomba', charWidth: .9, lineHeight: 1.06
  },
  {
    id: 'navidad', name: 'Navidad en Caracas', hint: 'Luces, cohetes y hallacas al pie del Ávila', bar: '#14213d', light: false,
    streak: 'Parranda prendida', bomb: 'El tumbarrancho', charWidth: .78, lineHeight: 1.2
  }
];

const KEY = 'chirrins-theme';

export const findTheme = (id: string | null): Theme => THEMES.find(t => t.id === id) ?? THEMES[0];

/** Tema guardado; nevera si no hay ninguno, no existe o el navegador no deja leer. */
export function loadTheme(storage: Storage = localStorage): Theme {
  try {
    return findTheme(storage.getItem(KEY));
  } catch {
    return THEMES[0];
  }
}

export function saveTheme(id: ThemeId, storage: Storage = localStorage): void {
  try {
    storage.setItem(KEY, id);
  } catch { /* sin almacenamiento, el tema dura hasta recargar */ }
}

/** Mismo orden que TEAM_COLORS, en versión oscura para fondos claros. */
export const TEAM_COLORS_ON_LIGHT = ['#7a4a00', '#0a5f57', '#a32d14', '#6236a8', '#28610f', '#a01860', '#0b5196', '#5c4334'];

/** Color del equipo que se lee sobre el fondo del tema. */
export function teamColor(color: string, theme: Theme): string {
  const i = TEAM_COLORS.indexOf(color);
  return theme.light && i >= 0 ? TEAM_COLORS_ON_LIGHT[i] : color;
}

/** Corta la lista en k líneas dejando la más larga lo más corta posible. */
function split(words: string[], k: number): string[] {
  if (k === 1) return [words.join(' ')];
  let best: string[] = [];
  let bestLength = Infinity;
  for (let i = 1; i <= words.length - k + 1; i++) {
    const lines = [words.slice(0, i).join(' '), ...split(words.slice(i), k - 1)];
    const longest = Math.max(...lines.map(l => l.length));
    if (longest < bestLength) {
      bestLength = longest;
      best = lines;
    }
  }
  return best;
}

const MAX_LINES = 4;

/** Reparte la palabra o frase en 1 a 4 líneas y da la letra más grande (px) que cabe en el espacio. */
export function layoutWord(text: string, width: number, height: number, theme: Pick<Theme, 'charWidth' | 'lineHeight'>): { lines: string[]; size: number } {
  const words = text.trim().split(/\s+/);
  let best = { lines: [text], size: 0 };
  for (let k = 1; k <= Math.min(MAX_LINES, words.length); k++) {
    const lines = split(words, k);
    const size = Math.min(
      height * .7,
      width / (Math.max(1, ...lines.map(l => l.length)) * theme.charWidth),
      height / (k * theme.lineHeight)
    );
    // Una línea más solo si de verdad agranda la letra
    if (size > best.size * 1.04) best = { lines, size };
  }
  return best;
}
