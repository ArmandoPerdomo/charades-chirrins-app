import { initials, loadRoster, nextColor, racePosition, saveRoster, TEAM_COLORS } from './team';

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

  it('recordar parejas: guarda sin puntajes y tolera datos rotos', () => {
    const data = new Map<string, string>();
    const fake = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { data.set(k, v); } } as unknown as Storage;
    expect(loadRoster(fake)).toEqual([]);
    saveRoster([{ id: '1', name: 'Los Panas', members: 'A y B', color: '#fff', score: 9 } as any], fake);
    expect(JSON.parse(data.get('chirrins-couples')!)[0].score).toBeUndefined();
    expect(loadRoster(fake)).toEqual([{ id: '1', name: 'Los Panas', members: 'A y B', color: '#fff' }]);
    data.set('chirrins-couples', '{roto');
    expect(loadRoster(fake)).toEqual([]);
    data.set('chirrins-couples', '[{"id":"2","name":"  "},{"id":"3","name":"Ok"}]');
    expect(loadRoster(fake).map(t => t.name)).toEqual(['Ok']);
  });

  it('monograma con las iniciales, sin artículos ni conectores', () => {
    expect(initials('Pedro y Ana')).toBe('PA');
    expect(initials('Los Chigüires')).toBe('CH');
    expect(initials('Las Cachapas Locas')).toBe('CL');
    expect(initials('  luis   y carla ')).toBe('LC');
    expect(initials('Los')).toBe('LO');
  });
});
