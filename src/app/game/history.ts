/** Salón de la fama: partidas terminadas guardadas en el navegador. */
export interface GameRecord {
  date: string;
  winner: string | null;
  teams: { name: string; score: number }[];
}

const KEY = 'chirrins-history';
export const HISTORY_MAX = 50;

export function loadHistory(storage: Storage = localStorage): GameRecord[] {
  try {
    const list = JSON.parse(storage.getItem(KEY) ?? '[]');
    return Array.isArray(list) ? list.filter(g => g && typeof g.date === 'string' && Array.isArray(g.teams)) : [];
  } catch {
    return [];
  }
}

/** Guarda la partida al principio de la lista (la más reciente primero) y recorta las más viejas. */
export function recordGame(record: GameRecord, storage: Storage = localStorage): GameRecord[] {
  const list = [record, ...loadHistory(storage)].slice(0, HISTORY_MAX);
  storage.setItem(KEY, JSON.stringify(list));
  return list;
}

export function clearHistory(storage: Storage = localStorage): void {
  storage.removeItem(KEY);
}

/** Ranking de campeones: victorias por equipo; a igualdad, quien ganó más recientemente va primero. */
export function championRanking(history: GameRecord[]): { name: string; wins: number }[] {
  const wins = new Map<string, number>();
  for (const g of history) {
    if (g.winner) wins.set(g.winner, (wins.get(g.winner) ?? 0) + 1);
  }
  const lastWin = (name: string) => history.findIndex(g => g.winner === name);
  return [...wins].map(([name, w]) => ({ name, wins: w }))
    .sort((a, b) => b.wins - a.wins || lastWin(a.name) - lastWin(b.name));
}
