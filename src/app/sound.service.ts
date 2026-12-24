import { Injectable } from '@angular/core';

export type Sfx =
  'count' | 'start' | 'spin' | 'reveal' | 'tick' | 'tickUrgent' | 'timeUp' | 'hit' | 'pass' | 'streak' |
  'bombAppear' | 'bombHit' | 'bombPass' | 'stolen' | 'alarm' | 'win' | 'tie';

const MUTE_KEY = 'chirrins-muted';
const MUSIC_KEY = 'chirrins-music';

/** Tempo de la música de fondo: acelera en los últimos 10 s del turno. */
export function musicTempo(remainingMs: number): number {
  return remainingMs <= 10000 ? 150 : 108;
}

/** Efectos de sonido sintetizados con Web Audio: sin archivos que cargar. */
@Injectable({ providedIn: 'root' })
export class SoundService {
  muted = localStorage.getItem(MUTE_KEY) === '1';
  /** Música de fondo durante la ronda (opcional, apagada por defecto). */
  music = localStorage.getItem(MUSIC_KEY) === '1';
  private ctx?: AudioContext;
  private beatTimer?: ReturnType<typeof setInterval>;
  private tempo = 0;
  private step = 0;

  get musicPlaying(): boolean {
    return this.beatTimer !== undefined;
  }

  toggle(): void {
    this.muted = !this.muted;
    localStorage.setItem(MUTE_KEY, this.muted ? '1' : '0');
    if (this.muted) this.stopMusic();
    this.play('hit');
  }

  toggleMusic(): void {
    this.music = !this.music;
    localStorage.setItem(MUSIC_KEY, this.music ? '1' : '0');
    if (!this.music) this.stopMusic();
  }

  /** Arranca la base rítmica (o cambia su tempo). No hace nada con la música o el sonido apagados. */
  playMusic(bpm: number): void {
    if (!this.music || this.muted) {
      this.stopMusic();
      return;
    }
    if (this.musicPlaying && bpm === this.tempo) return;
    this.stopMusic();
    this.tempo = bpm;
    this.beatTimer = setInterval(() => this.beat(), 30000 / bpm); // corcheas
  }

  stopMusic(): void {
    clearInterval(this.beatTimer);
    this.beatTimer = undefined;
    this.tempo = 0;
    this.step = 0;
  }

  /** Bombo en los tiempos, platillo en los contratiempos y un bajo cada compás. */
  private beat(): void {
    try {
      this.ctx ??= new AudioContext();
      const t = this.ctx.currentTime;
      if (this.step % 2 === 0) {
        this.tone(140, t, .14, { gain: .3, slideTo: 45 });
      } else {
        this.noise(t, .04, .05);
      }
      if (this.step % 8 === 0) {
        this.tone([110, 98, 131, 123][(this.step / 8) % 4], t, .35, { type: 'triangle', gain: .12 });
      }
      this.step++;
    } catch {
      this.stopMusic();
    }
  }

  /** `level` sube el tono (p. ej. la racha actual). */
  play(sfx: Sfx, level = 0): void {
    if (this.muted) return;
    try {
      this.ctx ??= new AudioContext();
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      this.render(sfx, level, this.ctx.currentTime);
    } catch {
      // Sin audio disponible: el juego sigue en silencio.
    }
  }

  private render(sfx: Sfx, level: number, t: number): void {
    const up = (f: number) => f * Math.pow(2, Math.min(level, 12) / 12);
    switch (sfx) {
      case 'count':
        this.tone(440, t, .18, { type: 'square', gain: .12 });
        break;
      case 'spin': {
        // Clics de ruleta que se van espaciando, como si frenara
        let at = 0;
        for (let i = 0; i < 22 && at < 2.3; i++) {
          this.tone(1800, t + at, .02, { type: 'square', gain: .05 });
          at += .035 * Math.pow(1.17, i);
        }
        break;
      }
      case 'reveal':
        this.tone(784, t, .12, { type: 'triangle', gain: .2 });
        this.tone(1175, t + .1, .3, { type: 'triangle', gain: .2 });
        break;
      case 'alarm':
        for (let i = 0; i < 4; i++) {
          this.tone(i % 2 ? 620 : 880, t + i * .22, .2, { type: 'sawtooth', gain: .14 });
        }
        break;
      case 'start':
        this.tone(660, t, .1, { type: 'square', gain: .12 });
        this.tone(990, t + .12, .22, { type: 'square', gain: .14 });
        break;
      case 'tick':
        this.tone(1000, t, .03, { type: 'square', gain: .06 });
        break;
      case 'tickUrgent':
        this.tone(1500, t, .06, { type: 'square', gain: .12 });
        break;
      case 'timeUp':
        this.tone(240, t, .7, { type: 'sawtooth', gain: .22, slideTo: 120 });
        this.tone(180, t, .7, { type: 'sawtooth', gain: .15, slideTo: 90 });
        break;
      case 'hit':
        this.tone(up(880), t, .08, { type: 'triangle' });
        this.tone(up(1320), t + .07, .16, { type: 'triangle' });
        break;
      case 'pass':
        this.tone(320, t, .2, { type: 'triangle', gain: .22, slideTo: 170 });
        break;
      case 'streak':
        [523, 659, 784, 1046].forEach((f, i) => this.tone(f, t + i * .06, .12, { type: 'square', gain: .1 }));
        break;
      case 'bombAppear':
        [0, 1, 2].forEach(i => {
          this.tone(620, t + i * .16, .08, { type: 'square', gain: .1 });
          this.tone(930, t + i * .16 + .08, .08, { type: 'square', gain: .1 });
        });
        break;
      case 'bombHit':
        [523, 659, 784, 1046].forEach(f => this.tone(f, t, .45, { type: 'triangle', gain: .14 }));
        break;
      case 'bombPass':
        this.noise(t, .5, .35);
        this.tone(90, t, .5, { gain: .4, slideTo: 40 });
        break;
      case 'stolen':
        this.tone(740, t, .1, { type: 'triangle', gain: .18 });
        this.tone(554, t + .1, .1, { type: 'triangle', gain: .18 });
        this.tone(740, t + .2, .18, { type: 'triangle', gain: .18 });
        break;
      case 'win':
        [523.25, 659.25, 783.99].forEach((f, i) => this.tone(f, t + i * .15, .15, { gain: .3 }));
        this.tone(1046.5, t + .5, .4, { gain: .3 });
        [0, 1, 2].forEach(i => this.noise(t + .9 + i * .3, .1, .2));
        break;
      case 'tie':
        this.tone(587, t, .25, { type: 'triangle' });
        this.tone(587, t + .3, .35, { type: 'triangle' });
        break;
    }
  }

  private tone(freq: number, start: number, dur: number,
               { type = 'sine', gain = .25, slideTo }: { type?: OscillatorType; gain?: number; slideTo?: number } = {}): void {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + dur);
    amp.gain.setValueAtTime(gain, start);
    amp.gain.exponentialRampToValueAtTime(.001, start + dur);
    osc.connect(amp).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + dur);
  }

  private noise(start: number, dur: number, gain: number): void {
    const ctx = this.ctx!;
    const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * dur), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    const amp = ctx.createGain();
    src.buffer = buffer;
    amp.gain.setValueAtTime(gain, start);
    amp.gain.exponentialRampToValueAtTime(.001, start + dur);
    src.connect(amp).connect(ctx.destination);
    src.start(start);
  }
}
