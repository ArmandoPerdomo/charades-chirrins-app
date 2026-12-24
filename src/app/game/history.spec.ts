import { championRanking, clearHistory, HISTORY_MAX, loadHistory, recordGame, GameRecord } from './history';

const fakeStorage = () => {
  const data = new Map<string, string>();
  return {
    data,
    storage: {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => { data.set(k, v); },
      removeItem: (k: string) => { data.delete(k); }
    } as unknown as Storage
  };
};
const game = (winner: string | null): GameRecord => ({ date: '2026-12-24T20:00:00Z', winner, teams: [] });

describe('Salón de la fama', () => {
  it('guarda la más reciente primero, recorta a 50 y tolera datos rotos', () => {
    const { data, storage } = fakeStorage();
    recordGame(game('A'), storage);
    recordGame(game('B'), storage);
    expect(loadHistory(storage).map(g => g.winner)).toEqual(['B', 'A']);
    for (let i = 0; i < 60; i++) recordGame(game('X'), storage);
    expect(loadHistory(storage).length).toBe(HISTORY_MAX);
    data.set('chirrins-history', 'roto');
    expect(loadHistory(storage)).toEqual([]);
    clearHistory(storage);
    expect(data.has('chirrins-history')).toBeFalse();
  });

  it('ranking: más victorias primero; empates por la victoria más reciente; los empates de partida no cuentan', () => {
    const history = [game('B'), game(null), game('A'), game('A'), game('C'), game('B')];
    expect(championRanking(history)).toEqual([
      { name: 'B', wins: 2 }, { name: 'A', wins: 2 }, { name: 'C', wins: 1 }
    ]);
    expect(championRanking([])).toEqual([]);
  });
});
