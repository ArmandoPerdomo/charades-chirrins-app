import { SoundService } from './sound.service';

describe('SoundService', () => {
  afterEach(() => localStorage.removeItem('chirrins-muted'));

  it('silenciar se recuerda entre visitas', () => {
    localStorage.removeItem('chirrins-muted');
    const sound = new SoundService();
    expect(sound.muted).toBeFalse();
    sound.toggle();
    expect(sound.muted).toBeTrue();
    expect(new SoundService().muted).toBeTrue();
  });

  it('en silencio no crea audio; con sonido, sí', () => {
    const created = spyOn(window, 'AudioContext').and.callThrough();
    localStorage.setItem('chirrins-muted', '1');
    new SoundService().play('hit');
    expect(created).not.toHaveBeenCalled();

    localStorage.removeItem('chirrins-muted');
    new SoundService().play('hit');
    expect(created).toHaveBeenCalled();
  });

  it('todos los efectos se pueden reproducir sin errores', () => {
    const sound = new SoundService();
    for (const sfx of ['start', 'tick', 'tickUrgent', 'timeUp', 'hit', 'pass', 'streak', 'bombAppear', 'bombHit',
      'bombPass', 'stolen', 'win', 'tie'] as const) {
      expect(() => sound.play(sfx, 5)).not.toThrow();
    }
  });
});
