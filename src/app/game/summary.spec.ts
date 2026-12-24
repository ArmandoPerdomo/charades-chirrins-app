import { achievements, impossibleWords, TurnRecord } from './summary';

const turn = (team: string, guessed: string[], passed: string[] = [], bestStreak = guessed.length): TurnRecord =>
  ({ team, guessed, passed, bestStreak });

describe('Resumen final', () => {
  it('logros: turno de oro, mejor racha (desde 3) y sin pasar ni una', () => {
    const turns = [
      turn('A', ['a', 'b', 'c', 'd'], ['x'], 3),
      turn('B', ['e', 'f'], [], 2),
      turn('C', ['g', 'h', 'i', 'j'], ['y'], 4),
      turn('B', ['k'])
    ];
    expect(achievements(turns)).toEqual([
      { title: 'Turno de oro', teams: ['A', 'C'], detail: '4 aciertos en un turno' },
      { title: 'Mejor racha', teams: ['C'], detail: '4 seguidas sin fallar' },
      { title: 'Sin pasar ni una', teams: ['B'], detail: 'No pasaron ninguna palabra' }
    ]);
  });

  it('sin aciertos ni rachas no hay logros inventados', () => {
    expect(achievements([turn('A', [], ['x']), turn('B', [], [])])).toEqual([]);
    expect(achievements([turn('A', ['a', 'b'], ['x'])]).map(a => a.title)).toEqual(['Turno de oro']);
  });

  it('palabras imposibles: pasadas y nunca adivinadas, sin repetir', () => {
    const turns = [turn('A', ['a'], ['x', 'y']), turn('B', ['y'], ['x', 'z'])];
    expect(impossibleWords(turns)).toEqual(['x', 'z']);
    expect(impossibleWords([turn('A', [], ['1', '2', '3'])], 2)).toEqual(['1', '2']);
  });
});
