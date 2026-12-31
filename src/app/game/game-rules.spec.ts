import {
  ACCENT_CHANCE, activeRules, canPass, CHALLENGES, pickChallenge, RULE_INFO, baseSeconds, isLightning, duelWinners, comebackSeconds, DEFAULT_CONFIG, GameConfig, hitPoints, loadConfig, passPoints, rollBomb,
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

  /** Todos los retos que pueden salir en un modo. */
  const pool = (mode: ActingMode) => {
    const grid = Array.from({ length: 40 }, (_, i) => i / 40);
    const picks = [0, 0.99].flatMap(group => grid.map(r => {
      const values = [group, r];
      return pickChallenge([], mode, () => values.shift()!);
    }));
    return [...new Set(picks)].map(i => CHALLENGES[i].text);
  };

  it('ruleta de retos: nunca repite los que se le piden evitar', () => {
    for (const mode of Object.values(ACTING_MODES)) {
      for (let a = 0; a < CHALLENGES.length; a++) {
        const b = (a + 1) % CHALLENGES.length;
        for (const r of [0, 0.5, 0.999]) expect([a, b]).not.toContain(pickChallenge([a, b], mode, () => r));
      }
    }
    expect(activeRules(config({ challenges: true }))).toEqual(['Retos']);
  });

  it('ruleta de retos: en cada modo salen solo los que estorban de verdad', () => {
    const styles = ['Como un robot', 'Como en telenovela'];
    const dances = ['Bailando salsa', 'Bailando reggaetón', 'Bailando merengue', 'Bailando raspacanilla'];
    const voice = [...CHALLENGES.filter(c => c.accent).map(c => c.text), 'Todo cantado', 'Todo gritado', 'Pasito, casi susurrando',
      'Una sola palabra por pista', 'Como narrador de béisbol', 'Con voz de abuelita'];
    const body = ['Solo con una mano', 'Sin usar las manos', 'En cámara lenta', 'Sin levantarte de la silla', 'De rodillas', 'En un solo pie'];
    const sameSet = (mode: ActingMode, expected: string[]) => expect(pool(mode).sort()).withContext(mode.name).toEqual([...expected].sort());

    sameSet(ACTING_MODES.mimeVoice, [...voice, ...styles, ...dances, 'Quien adivina cierra los ojos']);
    sameSet(ACTING_MODES.voice, [...voice, ...styles]);
    sameSet(ACTING_MODES.mimeSounds, [...body, ...styles, ...dances]);
    sameSet(ACTING_MODES.mime, [...body, ...styles, ...dances]);
  });

  it('ruleta de retos: un acento sale una de cada tres veces', () => {
    const steps = 300;
    const accents = Array.from({ length: steps }, (_, i) => CHALLENGES[pickChallenge([], ACTING_MODES.voice, () => i / steps)]).filter(c => c.accent);
    expect(accents.length).toBe(steps * ACCENT_CHANCE);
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

  it('detalles de reglas: la ruleta lista todos los retos (y cuándo sale cada uno) y los modos van vuelta por vuelta', () => {
    expect(RULE_INFO.challenges.items!.map(i => i.text)).toEqual(CHALLENGES.map(c => c.text));
    expect(RULE_INFO.challenges.items!.map(i => i.note)).toEqual(CHALLENGES.map(c => c.when.note));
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
