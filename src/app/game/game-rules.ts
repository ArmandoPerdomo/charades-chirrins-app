/** Configuración de partida y reglas de puntaje. Funciones puras para poder probarlas sin la UI. */
import { ACTING_MODES, ActingMode, ActingStyle, PER_LAP } from './acting';

export type PassMode = 'free' | 'limit' | 'penalty';

export interface GameConfig {
  roundSeconds: number;
  laps: number;
  categoryPerTurn: boolean;
  streaks: boolean;
  bomb: boolean;
  passMode: PassMode;
  steal: boolean;
  comeback: boolean;
  challenges: boolean;
  acting: ActingStyle;
  lightning: boolean;
  suddenDeath: boolean;
  narrator: boolean;
}

export const DEFAULT_CONFIG: GameConfig = {
  roundSeconds: 60,
  laps: 1,
  categoryPerTurn: false,
  streaks: false,
  bomb: false,
  passMode: 'free',
  steal: false,
  comeback: false,
  challenges: false,
  acting: 'mimeVoice',
  lightning: false,
  suddenDeath: false,
  narrator: false
};

export const ROUND_OPTIONS = [30, 45, 60, 90];
export const LAP_OPTIONS = [1, 2, 3, 4, 5];
export const PASS_LIMIT = 3;
/** Aciertos seguidos necesarios para que el siguiente valga doble. */
export const STREAK_FROM = 3;
export const BOMB_CHANCE = 0.15;
export const BOMB_HIT = 3;
export const BOMB_PASS = -2;
export const COMEBACK_SECONDS = 15;
/** Cuándo se juega un reto: solo en los modos donde de verdad estorba. `note` es lo que dice el panel de retos. */
const WHEN = {
  always: { modes: [ACTING_MODES.mimeVoice, ACTING_MODES.voice, ACTING_MODES.mimeSounds, ACTING_MODES.mime], note: undefined },
  speech: { modes: [ACTING_MODES.mimeVoice, ACTING_MODES.voice], note: 'con voz' },
  gestures: { modes: [ACTING_MODES.mimeVoice, ACTING_MODES.mimeSounds, ACTING_MODES.mime], note: 'con mímica' },
  // Si se puede hablar, estos se compensan hablando y no se notan
  noSpeech: { modes: [ACTING_MODES.mimeSounds, ACTING_MODES.mime], note: 'sin hablar' },
  // Sin voz sería imposible adivinar; sin gestos daría igual
  speechAndGestures: { modes: [ACTING_MODES.mimeVoice], note: 'voz y mímica' }
} satisfies Record<string, { modes: ActingMode[]; note?: string }>;

export interface Challenge {
  text: string;
  when: { modes: ActingMode[]; note?: string };
  accent?: boolean;
}

const accent = (name: string): Challenge => ({ text: `Con acento ${name}`, when: WHEN.speech, accent: true });

/** Retos para la ruleta. Son para quien actúa, salvo que el texto diga otra cosa: quien actúa tiene que poder leer la pantalla. */
export const CHALLENGES: Challenge[] = [
  { text: 'Solo con una mano', when: WHEN.noSpeech },
  { text: 'Sin usar las manos', when: WHEN.noSpeech },
  { text: 'En cámara lenta', when: WHEN.noSpeech },
  { text: 'Sin levantarte de la silla', when: WHEN.noSpeech },
  { text: 'De rodillas', when: WHEN.noSpeech },
  { text: 'En un solo pie', when: WHEN.noSpeech },
  ...['maracucho', 'gocho', 'llanero', 'margariteño', 'guaro', 'caraqueño sifrino', 'francés', 'portugués', 'gringo', 'italiano'].map(accent),
  { text: 'Todo cantado', when: WHEN.speech },
  { text: 'Todo gritado', when: WHEN.speech },
  { text: 'Pasito, casi susurrando', when: WHEN.speech },
  { text: 'Una sola palabra por pista', when: WHEN.speech },
  { text: 'Como narrador de béisbol', when: WHEN.speech },
  { text: 'Con voz de abuelita', when: WHEN.speech },
  { text: 'Quien adivina cierra los ojos', when: WHEN.speechAndGestures },
  ...['salsa', 'reggaetón', 'merengue', 'raspacanilla'].map((dance): Challenge => ({ text: `Bailando ${dance}`, when: WHEN.gestures })),
  { text: 'Como un robot', when: WHEN.always },
  { text: 'Como en telenovela', when: WHEN.always }
];

/** Con qué frecuencia sale un acento cuando se puede hablar. Son muchos: sin este tope saldrían más de la mitad de las veces. */
export const ACCENT_CHANCE = 1 / 3;

/** Elige un reto al azar que encaje con este modo, distinto de los de `avoid`. Devuelve su índice en `CHALLENGES`. */
export function pickChallenge(avoid: (number | null)[], mode: ActingMode = ACTING_MODES.mimeVoice, random: () => number = Math.random): number {
  const fits = CHALLENGES.map((_, i) => i).filter(i => !avoid.includes(i) && CHALLENGES[i].when.modes.includes(mode));
  const accents = fits.filter(i => CHALLENGES[i].accent);
  const wantsAccent = random() < ACCENT_CHANCE;
  const options = accents.length && wantsAccent ? accents : fits.filter(i => !CHALLENGES[i].accent);
  return options[Math.floor(random() * options.length)];
}

/** Ronda relámpago: la última vuelta (con 2+ vueltas) dura la mitad y cada acierto vale doble. */
export function isLightning(config: GameConfig, lap: number): boolean {
  return config.lightning && config.laps > 1 && lap === config.laps;
}

/** Segundos base del turno (sin la ventaja al último). */
export function baseSeconds(config: GameConfig, lap: number): number {
  return isLightning(config, lap) ? Math.ceil(config.roundSeconds / 2) : config.roundSeconds;
}

/** Tiempo máximo de cada turno de la muerte súbita. */
export const DUEL_SECONDS = 30;

/**
 * Muerte súbita: ids de quienes adivinaron más rápido (ms, null = no adivinó).
 * Un solo id = ganador; varios = vuelven a jugar. Si nadie adivinó, vuelven todos.
 */
export function duelWinners(times: Map<string, number | null>): string[] {
  const guessed = [...times].filter((e): e is [string, number] => e[1] !== null);
  if (!guessed.length) {
    return [...times.keys()];
  }
  const best = Math.min(...guessed.map(([, t]) => t));
  return guessed.filter(([, t]) => t === best).map(([id]) => id);
}

/** Segundos de la cuenta regresiva antes de cada ronda. */
export const COUNTDOWN_SECONDS = 3;

const STORAGE_KEY = 'chirrins-config';

export function loadConfig(storage: Storage = localStorage): GameConfig {
  try {
    const stored = JSON.parse(storage.getItem(STORAGE_KEY) ?? '{}');
    // Antes existía el interruptor «Modos por vuelta»: equivale a «Cambia cada vuelta»
    if (stored.roundModes && !stored.acting) stored.acting = 'perLap';
    delete stored.roundModes;
    return { ...DEFAULT_CONFIG, ...stored };
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

export function saveConfig(config: GameConfig, storage: Storage = localStorage): void {
  storage.setItem(STORAGE_KEY, JSON.stringify(config));
}

/** Puntos por acertar. `streak` = aciertos seguidos antes de este. */
export function hitPoints(config: GameConfig, streak: number, isBomb: boolean): number {
  if (isBomb) return BOMB_HIT;
  return config.streaks && streak >= STREAK_FROM ? 2 : 1;
}

/** Puntos por pasar (cero o negativos). */
export function passPoints(config: GameConfig, isBomb: boolean): number {
  return (config.passMode === 'penalty' ? -1 : 0) + (isBomb ? BOMB_PASS : 0);
}

export function canPass(config: GameConfig, passesUsed: number): boolean {
  return config.passMode !== 'limit' || passesUsed < PASS_LIMIT;
}

export function rollBomb(config: GameConfig, random: () => number = Math.random): boolean {
  return config.bomb && random() < BOMB_CHANCE;
}

/** Desde la vuelta 2, la pareja con menos puntos juega con tiempo extra (si no están todas empatadas). */
export function comebackSeconds(config: GameConfig, lap: number, couple: { score: number }, all: { score: number }[]): number {
  if (!config.comeback || lap < 2) return 0;
  const scores = all.map(c => c.score);
  const min = Math.min(...scores);
  return couple.score === min && Math.max(...scores) > min ? COMEBACK_SECONDS : 0;
}

/** Nombres cortos de las reglas activas, para mostrarlos antes de cada turno. */
export function activeRules(config: GameConfig): string[] {
  return [
    config.streaks && 'Rachas ×2',
    config.bomb && 'Palabra bomba',
    config.passMode === 'limit' && `Máx. ${PASS_LIMIT} pases`,
    config.passMode === 'penalty' && 'Pasar resta 1',
    config.steal && 'Robo',
    config.comeback && 'Ventaja al último',
    config.challenges && 'Retos',
    config.lightning && config.laps > 1 && 'Relámpago final',
    config.suddenDeath && 'Muerte súbita'
  ].filter((r): r is string => !!r);
}

/** Detalle de una regla para el panel «Detalles» de la pantalla de reglas. */
export interface RuleInfo {
  title: string;
  paragraphs: string[];
  listTitle?: string;
  items?: { text: string; note?: string }[];
}

export type RuleInfoKey = 'challenges' | 'acting' | 'suddenDeath' | 'streaks' | 'bomb' | 'steal' | 'lightning' | 'comeback';

// Los textos usan las mismas constantes que el juego, así no se desactualizan.
export const RULE_INFO: Record<RuleInfoKey, RuleInfo> = {
  challenges: {
    title: 'Ruleta de retos',
    paragraphs: [
      'Antes de cada turno gira una ruleta y sale un reto, casi siempre para quien actúa. El reto dura todo el turno.',
      'No cambia el puntaje: solo lo hace más difícil y más cómico. El botón Comenzar se habilita cuando la ruleta se detiene.',
      '¿No les gustó? Con «Otro reto» (o ← en el teclado o el clicker) la ruleta gira de nuevo, las veces que quieran.',
      'Nunca sale el mismo reto dos turnos seguidos. Solo salen retos que de verdad compliquen el turno: los de voz si se puede hablar y los de postura cuando no se puede.'
    ],
    listTitle: `Los ${CHALLENGES.length} retos`,
    items: CHALLENGES.map(c => ({ text: c.text, note: c.when.note }))
  },
  acting: {
    title: 'Cómo se actúa',
    paragraphs: [
      `${ACTING_MODES.mimeVoice.name}: ${ACTING_MODES.mimeVoice.hint.toLowerCase()}.`,
      `${ACTING_MODES.voice.name}: ${ACTING_MODES.voice.hint.toLowerCase()}.`,
      `${ACTING_MODES.mime.name}: charadas clásicas, ${ACTING_MODES.mime.hint.toLowerCase()}.`,
      'Cambia cada vuelta: cada vuelta tiene su forma de actuar, de la más fácil a la más difícil. Necesita 2 vueltas o más.',
      'Las categorías que no encajan se deshabilitan y dicen por qué (por ejemplo, capitales sin palabras), y la ruleta de retos solo ofrece retos que se puedan cumplir.'
    ],
    listTitle: 'Cambia cada vuelta',
    items: PER_LAP.map(m => ({ text: m.name, note: m.hint }))
  },
  suddenDeath: {
    title: 'Muerte súbita',
    paragraphs: [
      'Si al final hay empate en el primer lugar, los equipos empatados juegan un desempate. Los demás ya no juegan.',
      `Cada equipo tiene una sola palabra y hasta ${DUEL_SECONDS} segundos. Gana quien la adivine más rápido.`,
      'Si nadie la adivina, o empatan en tiempo, vuelven a jugar los mismos equipos.'
    ]
  },
  streaks: {
    title: 'Rachas',
    paragraphs: [
      `Cuenta los aciertos seguidos del turno. Desde el acierto número ${STREAK_FROM + 1} seguido, cada acierto vale 2 puntos.`,
      `Al llegar a ${STREAK_FROM} aciertos seguidos suena un aviso: el siguiente ya vale doble.`,
      'Pasar una palabra corta la racha y vuelve a empezar desde cero. Cada turno empieza sin racha.'
    ]
  },
  bomb: {
    title: 'Palabra bomba',
    paragraphs: [
      `Cada palabra tiene un ${Math.round(BOMB_CHANCE * 100)} % de probabilidad de salir como bomba: suena una sirena y se marca en pantalla.`,
      `Acertarla da ${BOMB_HIT} puntos en lugar de 1. Pasarla quita ${-BOMB_PASS}.`,
      'El puntaje nunca baja de 0. En el relámpago final la bomba también vale doble.'
    ]
  },
  steal: {
    title: 'Robo',
    paragraphs: [
      'Las palabras que un equipo pasa le salen primero al siguiente equipo, marcadas como «Robada».',
      'Si el siguiente equipo también la pasa, sigue al que viene después.',
      'Con «Cada pareja elige» categoría, solo se heredan si el siguiente equipo elige la misma categoría.',
      'Una palabra robada vale lo mismo que cualquier otra.'
    ]
  },
  lightning: {
    title: 'Relámpago final',
    paragraphs: [
      'Solo en la última vuelta, así que necesita 2 vueltas o más.',
      'Los turnos duran la mitad (por ejemplo, 30 s en vez de 60 s) y cada acierto vale el doble: 2 puntos, 4 con racha y 6 con bomba.',
      'Pasar resta lo mismo de siempre.',
      'Con «Cambia cada vuelta», la última vuelta ya es la más difícil: el relámpago la hace todavía más dura.'
    ]
  },
  comeback: {
    title: 'Ventaja al último',
    paragraphs: [
      `Desde la segunda vuelta, la pareja que va de última juega su turno con ${COMEBACK_SECONDS} segundos extra.`,
      'Si varias empatan en el último lugar, todas tienen la ventaja. Si todas van empatadas, nadie la tiene.',
      'Se calcula justo antes de cada turno, con el marcador de ese momento.'
    ]
  }
};
