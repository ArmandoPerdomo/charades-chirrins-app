/** Cómo se actúa: qué se permite en cada turno y qué categorías encajan con eso. Funciones puras. */

export type ActingStyle = 'mimeVoice' | 'voice' | 'mime' | 'perLap';

export interface ActingMode {
  name: string;
  hint: string;
  /** Se pueden decir palabras (sin decir la palabra a adivinar). */
  speech: boolean;
  /** Se puede gesticular. */
  gestures: boolean;
}

export const ACTING_MODES = {
  mimeVoice: { name: 'Mímica y voz', hint: 'Se puede hablar y gesticular, pero nunca decir la palabra', speech: true, gestures: true },
  voice: { name: 'Solo voz', hint: 'Se describe con palabras y las manos quietas', speech: true, gestures: false },
  mimeSounds: { name: 'Mímica y sonidos', hint: 'Gestos, ruidos y tarareos, pero ni una palabra', speech: false, gestures: true },
  mime: { name: 'Solo mímica', hint: 'Sin hablar ni hacer sonidos', speech: false, gestures: true }
} satisfies Record<string, ActingMode>;

/** «Cambia cada vuelta»: de la más fácil a la más difícil; desde la 5.ª se repite la última. */
export const PER_LAP: ActingMode[] = [ACTING_MODES.mimeVoice, ACTING_MODES.voice, ACTING_MODES.mimeSounds, ACTING_MODES.mime];

export const ACTING_STYLES: { id: ActingStyle; label: string }[] = [
  { id: 'mimeVoice', label: 'Mímica y voz' },
  { id: 'voice', label: 'Solo voz' },
  { id: 'mime', label: 'Solo mímica' },
  { id: 'perLap', label: 'Cambia cada vuelta' }
];

export function actingMode(style: ActingStyle, lap: number): ActingMode {
  return style === 'perLap' ? PER_LAP[Math.min(lap, PER_LAP.length) - 1] : ACTING_MODES[style];
}

/** Modos que se usarán en toda la partida (para elegir una categoría que sirva en todas las vueltas). */
export function modesInGame(style: ActingStyle, laps: number): ActingMode[] {
  return [...new Set(Array.from({ length: laps }, (_, i) => actingMode(style, i + 1)))];
}

/** Categorías que no encajan con algún modo, y por qué. */
const CATEGORY_LIMITS: Record<string, { blocked: (m: ActingMode) => boolean; reason: string }> = {
  capitales: { blocked: m => !m.speech, reason: 'Sin palabras, una ciudad casi no se puede actuar' },
  famosos: { blocked: m => !m.speech, reason: 'Casi todos son nombre y apellido: sin palabras no salen' },
  'partes-del-cuerpo': { blocked: m => m.gestures, reason: 'Con gestos basta con señalar: se adivina al instante' }
};

/** Por qué la categoría no se puede jugar con estos modos (null = sí se puede). */
export function categoryBlock(category: string, modes: ActingMode[]): string | null {
  const limit = CATEGORY_LIMITS[category];
  const mode = limit && modes.find(limit.blocked);
  if (!mode) return null;
  return modes.length > 1 ? `${mode.name}: ${limit.reason.charAt(0).toLowerCase()}${limit.reason.slice(1)}` : limit.reason;
}

/** Categorías que Ligadito deja fuera con estos modos. */
export function ligaditoExclusions(modes: ActingMode[]): string[] {
  return Object.keys(CATEGORY_LIMITS).filter(c => categoryBlock(c, modes));
}
