import { Box, nextBox, swipeAnswer, TiltReader, upVector } from './controls';

const box = (left: number, top: number, width = 100, height = 40): Box => ({ left, top, right: left + width, bottom: top + height });

describe('controles', () => {
  describe('flechas del control remoto', () => {
    // 0 1 2
    // 3 4
    const grid = [box(0, 0), box(120, 0), box(240, 0), box(0, 60), box(120, 60)];

    it('sigue la fila y la columna', () => {
      expect(nextBox(grid[0], grid, 'right')).toBe(1);
      expect(nextBox(grid[2], grid, 'left')).toBe(1);
      expect(nextBox(grid[1], grid, 'down')).toBe(4);
      expect(nextBox(grid[3], grid, 'up')).toBe(0);
    });

    it('sin nada enfrente baja a lo más cercano, y en el borde no se mueve', () => {
      expect(nextBox(grid[2], grid, 'down')).toBe(4);
      expect(nextBox(grid[0], grid, 'up')).toBe(-1);
      // Un botón cercano a la izquierda antes que uno lejano justo debajo
      expect(nextBox(box(300, 0), [box(0, 60, 260), box(300, 300)], 'down')).toBe(0);
      expect(nextBox(grid[2], grid, 'right')).toBe(-1);
    });
  });

  it('deslizar: arriba acierta, abajo pasa; un toque o un gesto de lado no cuentan', () => {
    expect(swipeAnswer(10, -80)).toBe('hit');
    expect(swipeAnswer(-10, 80)).toBe('pass');
    expect(swipeAnswer(0, -20)).toBeNull();
    expect(swipeAnswer(90, -80)).toBeNull();
  });

  describe('inclinar', () => {
    /** Posturas de medio segundo cada una: 0 al frente, 90 pantalla al techo. `side` es el lado al que se giró el teléfono. */
    const play = (pitches: number[], side = 1) => {
      const reader = new TiltReader();
      const up = (p: number) => upVector(p < 0 ? 180 : 0, side * (p < 0 ? 90 + p : p - 90));
      return pitches.flatMap((p, i) => [0, 250, 450].map(ms => reader.read(up(p), i * 500 + ms))).filter(Boolean);
    };

    for (const side of [1, -1]) {
      it(`arriba acierta y abajo pasa, una vez por gesto (girado al lado ${side})`, () => {
        expect(play([0, 50, 50, 0, -50, 0, 50], side)).toEqual(['hit', 'pass', 'hit']);
      });

      it(`leyendo recostado también responde a los dos lados (girado al lado ${side})`, () => {
        expect(play([65, 100, 65, 30, 65], side)).toEqual(['hit', 'pass']);
      });
    }

    it('sin volver al reposo no responde otra vez', () => {
      expect(play([0, 50, 25, 50])).toEqual(['hit']);
    });

    it('un movimiento chico no responde', () => {
      expect(play([40, 60, 40, 20, 40])).toEqual([]);
    });

    it('levantarlo de la mesa no responde', () => {
      expect(play([90, 90, 10])).toEqual([]);
      expect(play([90, 10, 60])).toEqual(['hit']);
    });

    it('si cambia de postura, mide desde la nueva', () => {
      expect(play([0, 25, 25, 25, 0, 25])).toEqual([]);
      expect(play([0, 25, 25, 25, 60])).toEqual(['hit']);
    });
  });
});
