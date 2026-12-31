import {
  activeRules, canPass, CHALLENGES, pickChallenge, RULE_INFO, baseSeconds, isLightning, duelWinners, comebackSeconds, DEFAULT_CONFIG, GameConfig, hitPoints, loadConfig, passPoints, rollBomb,
  saveConfig
} from './game-rules';
import { ACTING_MODES, ActingMode } from './acting';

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
      for (const r of [0, 0.5, 0.999]) expect(pickChallenge([previous], ACTING_MODES.mimeVoice, () => r)).not.toBe(previous);
    }
    expect(pickChallenge([null], ACTING_MODES.mimeVoice, () => 0)).toBe(0);
    expect(pickChallenge([0, 1], ACTING_MODES.mimeVoice, () => 0)).toBe(2);
    const sample = (m: ActingMode) => Array.from({ length: 60 }, (_, i) => CHALLENGES[pickChallenge([], m, () => i / 60)]);
    expect(sample(ACTING_MODES.mime).some(c => c.needs === 'speech')).toBeFalse();
    expect(sample(ACTING_MODES.mime).some(c => c.needs === 'gestures')).toBeTrue();
    expect(sample(ACTING_MODES.voice).some(c => c.needs === 'gestures')).toBeFalse();
    expect(sample(ACTING_MODES.voice).some(c => c.needs === 'speech')).toBeTrue();
    expect(sample(ACTING_MODES.voice).some(c => !c.needs)).toBeTrue(); // posturas: sirven siempre
    expect(activeRules(config({ challenges: true }))).toEqual(['Retos']);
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

  it('detalles de reglas: la ruleta lista todos los retos (marca los de voz) y los modos van vuelta por vuelta', () => {
    expect(RULE_INFO.challenges.items!.map(i => i.text)).toEqual(CHALLENGES.map(c => c.text));
    expect(RULE_INFO.challenges.items!.filter(i => i.note === 'con voz').length).toBe(CHALLENGES.filter(c => c.needs === 'speech').length);
    expect(RULE_INFO.challenges.items!.filter(i => i.note === 'con mímica').length).toBe(CHALLENGES.filter(c => c.needs === 'gestures').length);
    expect(RULE_INFO.challenges.listTitle).toBe(`Los ${CHALLENGES.length} retos`);
    expect(RULE_INFO.acting.items!.map(i => i.text)).toEqual(['Mímica y voz', 'Solo voz', 'Mímica y sonidos', 'Solo mímica']);
    for (const info of Object.values(RULE_INFO)) expect(info.paragraphs.length).toBeGreaterThan(0);
  });

  it('«Modos por vuelta» guardado de antes pasa a «Cambia cada vuelta»; por defecto, mímica y voz', () => {
    const data = new Map([['chirrins-config', JSON.stringify({ roundModes: true })]]);
    const fake = { getItem: (k: string) => data.get(k) ?? null } as unknown as Storage;
    expect(loadConfig(fake).acting).toBe('perLap');
    expect('roundModes' in loadConfig(fake)).toBeFalse();
    expect(DEFAULT_CONFIG.acting).toBe('mimeVoice');
  });

  it('la configuración guardada de versiones anteriores sigue cargando', () => {
    const data = new Map([['chirrins-config', JSON.stringify({ surprises: true, punishment: true, streaks: true })]]);
    const fake = { getItem: (k: string) => data.get(k) ?? null } as unknown as Storage;
    expect(loadConfig(fake).streaks).toBeTrue();
    expect(activeRules(loadConfig(fake))).toEqual(['Rachas ×2']);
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
