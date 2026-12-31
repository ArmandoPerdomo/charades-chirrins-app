/** Lo que pasó en un turno, para el resumen final. */
export interface TurnRecord {
  team: string;
  guessed: string[];
  passed: string[];
  bestStreak: number;
}

export interface Achievement {
  title: string;
  teams: string[];
  detail: string;
}

/** Logros de la partida. Solo aparecen los que alguien consiguió de verdad. */
export function achievements(turns: TurnRecord[]): Achievement[] {
  const out: Achievement[] = [];

  const best = Math.max(0, ...turns.map(t => t.guessed.length));
  if (best > 0) {
    out.push({ title: 'Turno de oro', teams: teamsWhere(turns, t => t.guessed.length === best), detail: `${best} ${best === 1 ? 'acierto' : 'aciertos'} en un turno` });
  }

  const streak = Math.max(0, ...turns.map(t => t.bestStreak));
  if (streak >= 3) {
    out.push({ title: 'Mejor racha', teams: teamsWhere(turns, t => t.bestStreak === streak), detail: `${streak} seguidas sin fallar` });
  }

  const byTeam = new Map<string, TurnRecord[]>();
  turns.forEach(t => byTeam.set(t.team, [...(byTeam.get(t.team) ?? []), t]));
  const clean = [...byTeam].filter(([, ts]) => ts.every(t => !t.passed.length) && ts.some(t => t.guessed.length)).map(([team]) => team);
  if (clean.length) {
    out.push({ title: 'Sin pasar ni una', teams: clean, detail: 'No pasaron ninguna palabra' });
  }
  return out;
}

/** Palabras que alguien pasó y nadie adivinó en toda la partida (sin repetir). */
export function impossibleWords(turns: TurnRecord[], max = 8): string[] {
  const guessed = new Set(turns.flatMap(t => t.guessed));
  return [...new Set(turns.flatMap(t => t.passed))].filter(w => !guessed.has(w)).slice(0, max);
}

function teamsWhere(turns: TurnRecord[], test: (t: TurnRecord) => boolean): string[] {
  return [...new Set(turns.filter(test).map(t => t.team))];
}
