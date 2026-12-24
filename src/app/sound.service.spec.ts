import { musicTempo, SoundService } from './sound.service';
import { fakeAsync, tick } from '@angular/core/testing';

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

  describe('música de fondo', () => {
    beforeEach(() => { localStorage.removeItem('chirrins-music'); localStorage.removeItem('chirrins-muted'); });

    it('tempo: acelera en los últimos 10 s', () => {
      expect(musicTempo(60000)).toBe(108);
      expect(musicTempo(10001)).toBe(108);
      expect(musicTempo(10000)).toBe(150);
      expect(musicTempo(1000)).toBe(150);
    });

    it('apagada por defecto: playMusic no arranca nada', () => {
      const s = new SoundService();
      s.playMusic(108);
      expect(s.musicPlaying).toBeFalse();
    });

    it('encendida: suena en bucle, cambia de tempo y se detiene; se recuerda', fakeAsync(() => {
      const s = new SoundService();
      s.toggleMusic();
      expect(localStorage.getItem('chirrins-music')).toBe('1');
      s.playMusic(108);
      expect(s.musicPlaying).toBeTrue();
      tick(2000);
      s.playMusic(150);
      tick(1000);
      s.stopMusic();
      expect(s.musicPlaying).toBeFalse();
      expect(new SoundService().music).toBeTrue();
    }));

    it('silenciar el juego corta la música', () => {
      const s = new SoundService();
      s.toggleMusic();
      s.playMusic(108);
      s.toggle();
      expect(s.musicPlaying).toBeFalse();
      s.playMusic(108);
      expect(s.musicPlaying).toBeFalse();
    });
  });
});
