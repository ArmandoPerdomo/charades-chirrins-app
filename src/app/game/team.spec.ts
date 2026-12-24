import { initials, nextColor, racePosition, TEAM_COLORS } from './team';

describe('Identidad de equipo', () => {
  it('colores sin repetir hasta agotar la paleta, luego vuelve a empezar', () => {
    const used: string[] = [];
    for (let i = 0; i < TEAM_COLORS.length; i++) used.push(nextColor(used));
    expect(new Set(used).size).toBe(TEAM_COLORS.length);
    expect(nextColor(used)).toBe(TEAM_COLORS[0]);
    expect(nextColor([TEAM_COLORS[0], TEAM_COLORS[2]])).toBe(TEAM_COLORS[1]);
  });

  it('carrera: posición proporcional al líder, sin salirse de la pista', () => {
    expect(racePosition(10, 10)).toBe(100);
    expect(racePosition(5, 10)).toBe(50);
    expect(racePosition(0, 10)).toBe(0);
    expect(racePosition(0, 0)).toBe(0);
    expect(racePosition(-2, 10)).toBe(0);
  });

  it('monograma con las iniciales, sin artículos ni conectores', () => {
    expect(initials('Pedro y Ana')).toBe('PA');
    expect(initials('Los Chigüires')).toBe('CH');
    expect(initials('Las Cachapas Locas')).toBe('CL');
    expect(initials('  luis   y carla ')).toBe('LC');
    expect(initials('Los')).toBe('LO');
  });
});
