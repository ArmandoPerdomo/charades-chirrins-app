import {
  activeRules, canPass, comebackSeconds, DEFAULT_CONFIG, GameConfig, hitPoints, loadConfig, passPoints, rollBomb,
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
