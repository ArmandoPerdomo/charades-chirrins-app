/** Identidad visual de cada equipo: color (legible con texto oscuro sobre él) y monograma. */
export const TEAM_COLORS = ['#ffc531', '#3dd6c4', '#ff7a59', '#b392f0', '#7ddc5a', '#ff7eb6', '#5ab8ff', '#ffa63d'];

/** Primer color de la paleta que nadie usa; si se acaban, vuelve a empezar. */
export function nextColor(used: string[]): string {
  return TEAM_COLORS.find(c => !used.includes(c)) ?? TEAM_COLORS[used.length % TEAM_COLORS.length];
}

const SKIP = new Set(['y', 'e', '&', 'de', 'del', 'el', 'la', 'los', 'las']);

/** "Pedro y Ana" → "PA", "Los Chigüires" → "CH", "Las Cachapas Locas" → "CL". */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(w => !SKIP.has(w.toLowerCase()));
  const picked = words.length ? words : name.trim().split(/\s+/);
  const letters = picked.length > 1 ? picked[0][0] + picked[1][0] : picked[0].slice(0, 2);
  return letters.toUpperCase();
}
