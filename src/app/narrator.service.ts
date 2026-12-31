import { Injectable } from '@angular/core';
import { SoundService } from './sound.service';

const pick = (options: string[], random: () => number) => options[Math.floor(random() * options.length)];

/** Lo que dice el narrador en cada momento. Nunca la palabra en juego: quien adivina la oiría. */
export const NARRATION = {
  turn: (team: string, random = Math.random) => pick([`¡Turno de ${team}!`, `¡Le toca a ${team}!`, `¡Prepárense, ${team}!`], random),
  category: (name: string) => `¡${name}!`,
  challenge: (text: string) => `Reto: ${text}.`,
  bomb: (random = Math.random) => pick(['¡Palabra bomba!', '¡Cuidado, bomba!', '¡Llegó la bomba!'], random),
  lead: () => '¡Al frente!',
  tenSeconds: () => '¡Quedan diez segundos!',
  timeUp: (hits: number) => `¡Tiempo! ${hits === 0 ? 'Ningún acierto' : hits === 1 ? 'Un acierto' : `${hits} aciertos`}.`,
  duelTimeUp: () => '¡Tiempo!',
  lap: (lap: number, laps: number) => lap === laps ? '¡Última vuelta!' : `Vuelta ${lap}.`,
  mode: (name: string) => `Ahora, ${name.toLowerCase()}.`,
  duel: () => '¡Muerte súbita!',
  winner: (team: string, points: number) => `¡Ganan ${team} con ${points === 1 ? 'un punto' : `${points} puntos`}!`,
  duelWinner: (team: string) => `¡Ganan ${team}!`,
  tie: () => '¡Empate en el primer lugar!'
};

/** La mejor voz en español: venezolana, luego latina, luego cualquiera; a igual región, primero las naturales. */
export function pickVoice(voices: SpeechSynthesisVoice[], localOnly = false): SpeechSynthesisVoice | undefined {
  const rank = (v: SpeechSynthesisVoice) => {
    const lang = v.lang.toLowerCase().replace('_', '-'); // Android escribe es_MX
    const region = lang === 'es-ve' ? 0 : lang === 'es' || lang === 'es-es' ? 2 : 1;
    return region * 2 + (/natural/i.test(v.name) ? 0 : 1);
  };
  return voices
    .filter(v => /^es([-_]|$)/i.test(v.lang) && (v.localService || !localOnly))
    .sort((a, b) => rank(a) - rank(b))[0];
}

/** Narrador con la voz del navegador (speechSynthesis), en español. Se enciende y apaga en Ajustes. */
@Injectable({ providedIn: 'root' })
export class NarratorService {
  private readonly synth = typeof speechSynthesis === 'undefined' ? null : speechSynthesis;
  private current?: SpeechSynthesisUtterance;
  private waiting?: { text: string; timer: ReturnType<typeof setTimeout> };
  /** Una voz en línea falló: en adelante, solo las instaladas. */
  private localOnly = false;

  constructor(private sound: SoundService) {
    this.synth?.getVoices(); // Chrome las carga aparte: así ya están en la primera frase
  }

  /** Interrumpe lo anterior: el narrador nunca va atrasado. `delay` (ms) deja sonar antes el efecto del momento. */
  say(text: string, delay = 0): void {
    this.stop();
    if (delay) {
      this.waiting = { text, timer: setTimeout(() => this.say(this.waiting!.text), delay) };
    } else {
      this.speak(text);
    }
  }

  /** Lo dice al terminar lo que esté diciendo o por decir. */
  add(text: string): void {
    if (this.waiting) {
      this.waiting.text += ' ' + text;
    } else {
      this.speak(text);
    }
  }

  stop(): void {
    clearTimeout(this.waiting?.timer);
    this.waiting = undefined;
    this.current = undefined;
    this.sound.ducked = false;
    this.synth?.cancel();
  }

  private speak(text: string): void {
    if (!this.synth || !this.sound.voice) return;
    const utterance = new SpeechSynthesisUtterance(text);
    const voice = pickVoice(this.synth.getVoices(), this.localOnly || !navigator.onLine);
    if (voice) utterance.voice = voice;
    utterance.lang = voice?.lang ?? 'es-ES';
    utterance.rate = 1.05;
    utterance.onend = () => this.finished(utterance);
    utterance.onerror = e => {
      const retry = this.current === utterance && voice && !voice.localService && /network|synthesis/.test(e.error);
      this.finished(utterance);
      if (retry) {
        this.localOnly = true;
        this.speak(text);
      }
    };
    this.current = utterance;
    this.sound.ducked = true;
    this.synth.speak(utterance);
  }

  /** Los avisos de una frase ya interrumpida llegan tarde: no cuentan. */
  private finished(utterance: SpeechSynthesisUtterance): void {
    if (this.current === utterance) {
      this.current = undefined;
      this.sound.ducked = false;
    }
  }
}
