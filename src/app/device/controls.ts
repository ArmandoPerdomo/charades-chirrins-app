/** Lógica pura de los controles que no son teclado ni ratón: control remoto, dedo e inclinación. */

export type Direction = 'up' | 'down' | 'left' | 'right';
export type Answer = 'hit' | 'pass';
export interface Box { left: number; right: number; top: number; bottom: number; }

export const ARROWS: Record<string, Direction> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };

/** Índice de la caja a la que salta el foco desde `from` con una flecha, o -1 si no hay nada hacia allá. */
export function nextBox(from: Box, boxes: Box[], direction: Direction): number {
  const vertical = direction === 'up' || direction === 'down';
  const sign = direction === 'down' || direction === 'right' ? 1 : -1;
  // Cada caja como [inicio, fin] en el eje de la flecha y en el otro, creciendo hacia donde apunta
  const main = (b: Box) => {
    const [a, z] = vertical ? [b.top, b.bottom] : [b.left, b.right];
    return sign === 1 ? [a, z] : [-z, -a];
  };
  const cross = (b: Box) => vertical ? [b.left, b.right] : [b.top, b.bottom];
  const center = ([a, z]: number[]) => (a + z) / 2;

  let best = -1;
  let bestScore = Infinity;
  boxes.forEach((box, i) => {
    if (center(main(box)) <= main(from)[1]) return;
    const ahead = Math.max(0, main(box)[0] - main(from)[1]);
    const aside = Math.max(0, cross(box)[0] - cross(from)[1], cross(from)[0] - cross(box)[1]);
    // De lado se sigue la fila; hacia arriba o abajo se va a la fila más cercana, aunque no esté alineada
    const score = ahead + (vertical ? 1 : 3) * aside + .1 * Math.abs(center(cross(box)) - center(cross(from)));
    if (score < bestScore) {
      best = i;
      bestScore = score;
    }
  });
  return best;
}

/** Recorrido mínimo del dedo, en px. */
const SWIPE_MIN = 40;

/** Deslizar hacia arriba acierta y hacia abajo pasa. Lo corto o de lado no cuenta. */
export function swipeAnswer(dx: number, dy: number): Answer | null {
  if (Math.abs(dy) < SWIPE_MIN || Math.abs(dy) < 1.5 * Math.abs(dx)) return null;
  return dy < 0 ? 'hit' : 'pass';
}

/** Hacia dónde queda «arriba» visto desde el teléfono: x a la derecha, y al borde de arriba, z saliendo de la pantalla. */
export interface Up { x: number; y: number; z: number; }

const DEG = Math.PI / 180;

/** `beta` y `gamma` son los de `deviceorientation`, en grados. */
export function upVector(beta: number, gamma: number): Up {
  const [b, g] = [beta * DEG, gamma * DEG];
  return { x: -Math.cos(b) * Math.sin(g), y: Math.sin(b), z: Math.cos(b) * Math.cos(g) };
}

const angleBetween = (a: Up, b: Up) => Math.acos(Math.max(-1, Math.min(1, a.x * b.x + a.y * b.y + a.z * b.z))) / DEG;

// Perillas de la inclinación, en grados y ms: cada teléfono y cada mano son distintos
/** Cuánto hay que inclinar desde la postura de reposo para responder. */
export const TILT_ANSWER = 30;
/** Hay que volver así de cerca del reposo para responder otra vez. */
export const TILT_REST = 15;
/** Reposo: el teléfono casi sin moverse durante este tiempo… */
const STILL_DEGREES = 8;
const STILL_MS = 400;
/** …y sin estar acostado (90 es sobre la mesa). Leer recostado ronda los 60. */
const HELD_MAX = 75;
/** Si cambia de postura se aprende la nueva; tras responder se espera más, por si solo tarda en volver. */
const RECENTER_MS = 1000;
const RECENTER_AFTER_ANSWER_MS = 3000;

/**
 * Convierte la inclinación en respuestas: pantalla hacia el techo, acertó; hacia el piso, pasar.
 * Todo se mide desde la postura de reposo de quien lo sostiene, así da igual el lado al que se gire el teléfono.
 */
export class TiltReader {
  private rest: Up | null = null;
  private still: { up: Up; at: number } | null = null;
  private armed = false;

  read(up: Up, now: number): Answer | null {
    if (!this.still || angleBetween(up, this.still.up) > STILL_DEGREES) this.still = { up, at: now };
    const stillFor = now - this.still.at;
    const wait = !this.rest ? STILL_MS : this.armed ? RECENTER_MS : RECENTER_AFTER_ANSWER_MS;
    if (stillFor >= wait && Math.abs(up.z) <= Math.sin(HELD_MAX * DEG)) {
      this.rest = up;
      this.armed = true;
      return null;
    }
    if (!this.rest) return null;

    const delta = this.pitch(up) - this.pitch(this.rest);
    if (Math.abs(delta) <= TILT_REST) this.armed = true;
    if (!this.armed || Math.abs(delta) < TILT_ANSWER) return null;
    this.armed = false;
    return delta > 0 ? 'hit' : 'pass';
  }

  /** Grados hacia el techo, respecto al borde que en reposo queda arriba: 0 al frente, 90 acostado, más de 90 si se pasa. */
  private pitch(up: Up): number {
    const { x, y } = this.rest!;
    return Math.atan2(up.z, (up.x * x + up.y * y) / Math.hypot(x, y)) / DEG;
  }
}
