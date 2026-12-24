import {
  activeRules, canPass, CHALLENGES, pickChallenge, roundMode, surpriseAt, baseSeconds, isLightning, duelWinners, lastPlace, comebackSeconds, DEFAULT_CONFIG, GameConfig, hitPoints, loadConfig, passPoints, rollBomb,
  saveConfig
} from './game-rules';

const config = (over: Partial<GameConfig> = {}): GameConfig => ({ ...DEFAULT_CONFIG, ...over });

describe('Reglas de partida', () => {
  it('por defecto: 60 s, 1 vuelta y todas las reglas de puntaje apagadas', () => {
    expect(DEFAULT_CONFIG).toEqual(jasmine.objectContaining({ roundSeconds: 60, laps: 1, passMode: 'free' }));
    expect(activeRules(DEFAULT_CONFIG)).toEqual([]);
  });

  it('guarda y carga la configuración, completando valores nuevos con los de por defecto', () => {
    const storage = new Map<string, string>();
    const fake = { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => storage.set(k, v) } as unknown as Storage;

    expect(loadConfig(fake)).toEqual(DEFAULT_CONFIG);
    saveConfig(config({ roundSeconds: 30, bomb: true }), fake);
    expect(loadConfig(fake)).toEqual(config({ roundSeconds: 30, bomb: true }));

    storage.set('chirrins-config', '{roto');
    expect(loadConfig(fake)).toEqual(DEFAULT_CONFIG);
  });

  it('ruleta de retos: nunca repite el reto anterior y respeta si se puede hablar', () => {
    for (let previous = 0; previous < CHALLENGES.length; previous++) {
      for (const r of [0, 0.5, 0.999]) expect(pickChallenge(previous, true, () => r)).not.toBe(previous);
    }
    expect(pickChallenge(null, true, () => 0)).toBe(0);
    const silent = Array.from({ length: 40 }, (_, i) => pickChallenge(null, false, () => i / 40));
    expect(silent.every(i => !CHALLENGES[i].voice)).toBeTrue();
    expect(activeRules(config({ challenges: true }))).toEqual(['Retos']);
  });

  it('modos por vuelta: uno por vuelta, el último se repite, y solo con 2+ vueltas', () => {
    const cfg = config({ roundModes: true, laps: 5 });
    expect([1, 2, 3, 4, 5].map(lap => roundMode(cfg, lap)!.name))
      .toEqual(['Descripción', 'Solo mímica', 'Una sola palabra', 'Solo sonidos', 'Solo sonidos']);
    expect(roundMode(config({ roundModes: true, laps: 1 }), 1)).toBeNull();
    expect(roundMode(config({ laps: 3 }), 2)).toBeNull();
    expect(activeRules(config({ roundModes: true, laps: 1 }))).toEqual([]);
    expect(activeRules(cfg)).toEqual(['Modos por vuelta']);
  });

  it('evento sorpresa: siempre cae en el tercio central del turno', () => {
    for (const secs of [30, 45, 60, 75, 90]) {
      for (const r of [0, 0.25, 0.5, 0.999]) {
        const at = surpriseAt(secs, () => r);
        expect(at).toBeGreaterThanOrEqual(secs / 3);
        expect(at).toBeLessThanOrEqual(secs * 2 / 3);
      }
    }
    expect(surpriseAt(60, () => 0)).toBe(20);
    expect(surpriseAt(60, () => 0.999)).toBe(40);
  });

  it('relámpago final: solo la última vuelta, con 2+ vueltas, a mitad de tiempo', () => {
    const cfg = config({ lightning: true, laps: 3, roundSeconds: 45 });
    expect([1, 2, 3].map(lap => isLightning(cfg, lap))).toEqual([false, false, true]);
    expect([1, 3].map(lap => baseSeconds(cfg, lap))).toEqual([45, 23]);
    expect(isLightning(config({ lightning: true, laps: 1 }), 1)).toBeFalse();
    expect(isLightning(config({ laps: 2 }), 2)).toBeFalse();
    expect(activeRules(config({ lightning: true, laps: 1 }))).toEqual([]);
  });

  it('muerte súbita: gana el más rápido; empate de tiempos o nadie acierta = otra ronda', () => {
    expect(duelWinners(new Map([['a', 4000], ['b', null], ['c', 2500]]))).toEqual(['c']);
    expect(duelWinners(new Map([['a', 3000], ['b', 3000], ['c', 9000]]))).toEqual(['a', 'b']);
    expect(duelWinners(new Map<string, number | null>([['a', null], ['b', null]]))).toEqual(['a', 'b']);
  });

  it('castigo al último: el de menor puntaje, los empatados abajo, nadie si todos empatan', () => {
    const c = (name: string, score: number) => ({ name, score });
    expect(lastPlace([c('a', 5), c('b', 3), c('c', 1)]).map(x => x.name)).toEqual(['c']);
    expect(lastPlace([c('a', 5), c('b', 1), c('c', 1)]).map(x => x.name)).toEqual(['b', 'c']);
    expect(lastPlace([c('a', 2), c('b', 2)])).toEqual([]);
  });

  it('acierto: 1 punto; con rachas, desde el 4.º seguido vale 2', () => {
    expect(hitPoints(config(), 10, false)).toBe(1);
    const rachas = config({ streaks: true });
    expect([0, 1, 2, 3, 4].map(streak => hitPoints(rachas, streak, false))).toEqual([1, 1, 1, 2, 2]);
  });

  it('palabra bomba: acertar da 3, pasar quita 2 (y se suma a la penalización)', () => {
    expect(hitPoints(config({ streaks: true }), 5, true)).toBe(3);
    expect(passPoints(config(), true)).toBe(-2);
    expect(passPoints(config({ passMode: 'penalty' }), true)).toBe(-3);
  });

  it('pases: libres no restan, con penalización restan 1, con límite se acaban en 3', () => {
    expect(passPoints(config(), false)).toBe(0);
    expect(passPoints(config({ passMode: 'penalty' }), false)).toBe(-1);
    expect(canPass(config(), 99)).toBeTrue();
    expect([0, 1, 2, 3].map(n => canPass(config({ passMode: 'limit' }), n))).toEqual([true, true, true, false]);
  });

  it('la bomba solo sale si está activada y según la probabilidad', () => {
    expect(rollBomb(config(), () => 0)).toBeFalse();
    expect(rollBomb(config({ bomb: true }), () => 0)).toBeTrue();
    expect(rollBomb(config({ bomb: true }), () => 0.99)).toBeFalse();
  });

  it('ventaja al último: solo desde la vuelta 2, para el de menos puntos y sin empate general', () => {
    const on = config({ comeback: true });
    const a = { score: 1 }, b = { score: 5 }, c = { score: 1 };
    expect(comebackSeconds(on, 1, a, [a, b])).toBe(0);
    expect(comebackSeconds(on, 2, a, [a, b])).toBe(15);
    expect(comebackSeconds(on, 2, b, [a, b])).toBe(0);
    expect(comebackSeconds(on, 2, a, [a, b, c])).toBe(15);
    expect(comebackSeconds(on, 2, a, [a, { score: 1 }])).toBe(0);
    expect(comebackSeconds(config(), 3, a, [a, b])).toBe(0);
  });
});
