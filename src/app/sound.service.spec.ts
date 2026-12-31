import { BEATS, musicTempo, SFX, SoundService } from './sound.service';
import { fakeAsync, tick } from '@angular/core/testing';

describe('SoundService', () => {
  afterEach(() => { localStorage.removeItem('chirrins-muted'); localStorage.removeItem('chirrins-music'); localStorage.removeItem('chirrins-voice'); });

  it('narrador: encendido por defecto, aparte de los efectos, y M lo devuelve como estaba', () => {
    const s = new SoundService();
    expect(s.voice).toBeTrue();
    s.setEffects(false);
    expect(s.voice).toBeTrue();
    s.toggle();
    expect(s.silent).toBeTrue();
    s.toggle();
    expect(s.voice).toBeTrue();
    s.setVoice(false);
    s.toggle();
    s.toggle();
    expect(s.voice).toBeFalse();
    expect(new SoundService().voice).toBeFalse();
    localStorage.removeItem('chirrins-voice');
    localStorage.setItem('chirrins-muted', '1');
    expect(new SoundService().voice).toBeFalse(); // quien ya tenía el juego en silencio
  });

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
    for (const sfx of SFX) {
      expect(() => sound.play(sfx, 5)).not.toThrow();
    }
  });

  describe('sonidos de cada tema', () => {
    /** Un WAV mínimo válido: 100 muestras en silencio. */
    const wav = () => {
      const bytes = new DataView(new ArrayBuffer(244));
      const text = (at: number, s: string) => [...s].forEach((c, i) => bytes.setUint8(at + i, c.charCodeAt(0)));
      text(0, 'RIFF'); bytes.setUint32(4, 236, true); text(8, 'WAVEfmt '); bytes.setUint32(16, 16, true);
      bytes.setUint16(20, 1, true); bytes.setUint16(22, 1, true); bytes.setUint32(24, 44100, true);
      bytes.setUint32(28, 88200, true); bytes.setUint16(32, 2, true); bytes.setUint16(34, 16, true);
      text(36, 'data'); bytes.setUint32(40, 200, true);
      return bytes.buffer;
    };

    it('pide todos los archivos del tema una sola vez y los toca en lugar de sintetizar', async () => {
      const fetched = spyOn(window, 'fetch').and.callFake(async () => new Response(wav()));
      const s = new SoundService();
      await s.useTheme('domino');
      await s.useTheme('domino');
      expect(fetched.calls.allArgs().map(a => a[0])).toEqual([...SFX, ...BEATS].map(n => `assets/sounds/domino/${n}.mp3`));
      const synth = spyOn(AudioContext.prototype, 'createOscillator').and.callThrough();
      for (const sfx of SFX) s.play(sfx);
      expect(synth).not.toHaveBeenCalled();
    });

    it('si los archivos fallan, suena la versión sintetizada', async () => {
      spyOn(window, 'fetch').and.rejectWith(new Error('sin conexión'));
      const s = new SoundService();
      await s.useTheme('domino');
      const synth = spyOn(AudioContext.prototype, 'createOscillator').and.callThrough();
      s.play('hit');
      expect(synth).toHaveBeenCalled();
    });
  });

  describe('música de fondo', () => {
    beforeEach(() => { localStorage.removeItem('chirrins-music'); localStorage.removeItem('chirrins-muted'); });

    it('tempo: acelera en los últimos 10 s', () => {
      expect(musicTempo(60000)).toBe(108);
      expect(musicTempo(10001)).toBe(108);
      expect(musicTempo(10000)).toBe(150);
      expect(musicTempo(1000)).toBe(150);
    });

    it('encendida por defecto, salvo para quien ya había silenciado el juego', () => {
      expect(new SoundService().music).toBeTrue();
      localStorage.setItem('chirrins-muted', '1');
      expect(new SoundService().music).toBeFalse();
    });

    it('apagada: playMusic no arranca nada', () => {
      const s = new SoundService();
      s.setMusic(false);
      s.playMusic(108);
      expect(s.musicPlaying).toBeFalse();
    });

    it('encendida: suena en bucle, cambia de tempo y se detiene; se recuerda', fakeAsync(() => {
      const s = new SoundService();
      s.setMusic(true);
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
      s.playMusic(108);
      s.toggle();
      expect(s.musicPlaying).toBeFalse();
      s.playMusic(108);
      expect(s.musicPlaying).toBeFalse();
      s.toggle();
      expect([s.music, s.muted]).toEqual([true, false]);
    });

    it('música y efectos se apagan por separado; al quitar el silencio vuelven como estaban', () => {
      const s = new SoundService();
      s.setEffects(false);
      s.playMusic(108);
      expect(s.musicPlaying).toBeTrue();
      s.setEffects(true);
      s.setMusic(false);
      s.toggle();
      s.toggle();
      expect([s.music, s.muted]).toEqual([false, false]);
    });
  });
});
