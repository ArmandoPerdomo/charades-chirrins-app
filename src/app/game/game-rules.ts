/** Configuración de partida y reglas de puntaje. Funciones puras para poder probarlas sin la UI. */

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
  roundModes: boolean;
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
  roundModes: false,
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
/** Retos para la ruleta. `voice`: el reto necesita hablar (se omite cuando la ronda es solo mímica). */
export const CHALLENGES: { text: string; voice?: boolean }[] = [
  { text: 'Solo con una mano' },
  { text: 'En cámara lenta' },
  { text: 'Sin levantarte de la silla' },
  { text: 'Con acento maracucho', voice: true },
  { text: 'Con acento gocho', voice: true },
  { text: 'Todo cantado', voice: true },
  { text: 'De rodillas' },
  { text: 'Con los ojos cerrados' },
  { text: 'Como un robot' },
  { text: 'Susurrando', voice: true },
  { text: 'Como narrador de béisbol', voice: true },
  { text: 'Bailando todo el tiempo' },
  { text: 'En un solo pie' },
  { text: 'Con voz de abuelita', voice: true },
  { text: 'Como en telenovela' },
  { text: 'Sin mover los pies' }
];

/** Elige un reto al azar, distinto del anterior. Devuelve su índice en `CHALLENGES`. */
export function pickChallenge(previous: number | null, allowVoice = true, random: () => number = Math.random): number {
  const options = CHALLENGES.map((c, i) => i).filter(i => i !== previous && (allowVoice || !CHALLENGES[i].voice));
  return options[Math.floor(random() * options.length)];
}

export interface RoundMode {
  name: string;
  hint: string;
  /** Se puede hablar (decide si la ruleta ofrece retos de voz). */
  voice: boolean;
}

/** Modos de ronda progresivos: uno por vuelta; desde la 4.ª se repite el último. */
export const ROUND_MODES: RoundMode[] = [
  { name: 'Descripción', hint: 'Se puede hablar, sin decir la palabra', voice: true },
  { name: 'Solo mímica', hint: 'Sin hablar ni hacer sonidos', voice: false },
  { name: 'Una sola palabra', hint: 'Quien actúa solo puede decir una palabra', voice: true },
  { name: 'Solo sonidos', hint: 'Nada de palabras: ruidos, tarareos y sonidos', voice: true }
];

/** Modo de la vuelta, o null si la regla está apagada o la partida tiene una sola vuelta. */
export function roundMode(config: GameConfig, lap: number): RoundMode | null {
  if (!config.roundModes || config.laps < 2) {
    return null;
  }
  return ROUND_MODES[Math.min(lap, ROUND_MODES.length) - 1];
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
    return { ...DEFAULT_CONFIG, ...JSON.parse(storage.getItem(STORAGE_KEY) ?? '{}') };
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
    config.roundModes && config.laps > 1 && 'Modos por vuelta',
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

export type RuleInfoKey = 'challenges' | 'roundModes' | 'suddenDeath' | 'streaks' | 'bomb' | 'steal' | 'lightning' | 'comeback';

// Los textos usan las mismas constantes que el juego, así no se desactualizan.
export const RULE_INFO: Record<RuleInfoKey, RuleInfo> = {
  challenges: {
    title: 'Ruleta de retos',
    paragraphs: [
      'Antes de cada turno gira una ruleta y sale un reto para quien actúa. El reto dura todo el turno.',
      'No cambia el puntaje: solo lo hace más difícil y más cómico. El botón Comenzar se habilita cuando la ruleta se detiene.',
      'Nunca sale el mismo reto dos turnos seguidos. En las vueltas de solo mímica no salen los retos que necesitan hablar.'
    ],
    listTitle: `Los ${CHALLENGES.length} retos`,
    items: CHALLENGES.map(c => ({ text: c.text, note: c.voice ? 'con voz' : undefined }))
  },
  roundModes: {
    title: 'Modos por vuelta',
    paragraphs: [
      'Cada vuelta tiene su propia forma de actuar: las categorías son las mismas, pero cada vuelta es más difícil.',
      `Necesita 2 vueltas o más. Desde la vuelta ${ROUND_MODES.length + 1} se repite el último modo.`
    ],
    listTitle: 'Vuelta por vuelta',
    items: ROUND_MODES.map(m => ({ text: m.name, note: m.hint }))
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
      'Pasar resta lo mismo de siempre.'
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
