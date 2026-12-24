import { initials, nextColor, TEAM_COLORS } from './team';

describe('Identidad de equipo', () => {
  it('colores sin repetir hasta agotar la paleta, luego vuelve a empezar', () => {
    const used: string[] = [];
    for (let i = 0; i < TEAM_COLORS.length; i++) used.push(nextColor(used));
    expect(new Set(used).size).toBe(TEAM_COLORS.length);
    expect(nextColor(used)).toBe(TEAM_COLORS[0]);
    expect(nextColor([TEAM_COLORS[0], TEAM_COLORS[2]])).toBe(TEAM_COLORS[1]);
  });

  it('monograma con las iniciales, sin artículos ni conectores', () => {
    expect(initials('Pedro y Ana')).toBe('PA');
    expect(initials('Los Chigüires')).toBe('CH');
    expect(initials('Las Cachapas Locas')).toBe('CL');
    expect(initials('  luis   y carla ')).toBe('LC');
    expect(initials('Los')).toBe('LO');
  });
});
