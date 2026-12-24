import { Injectable } from '@angular/core';
import { SoundService } from './sound.service';

/** Lo que dice el narrador en cada momento. */
export const NARRATION = {
  turn: (team: string) => `¡Turno de ${team}!`,
  tenSeconds: () => '¡Quedan diez segundos!',
  duel: () => '¡Muerte súbita!',
  winner: (team: string) => `¡Ganan ${team}!`,
  tie: () => '¡Empate en el primer lugar!'
};

/** Narrador con la voz del navegador (speechSynthesis), en español. Respeta el silencio del juego. */
@Injectable({ providedIn: 'root' })
export class NarratorService {
  constructor(private sound: SoundService) {}

  say(text: string): void {
    const synth = typeof speechSynthesis === 'undefined' ? null : speechSynthesis;
    if (!synth || this.sound.muted) return;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'es-ES';
    const voice = synth.getVoices().find(v => v.lang.toLowerCase().startsWith('es'));
    if (voice) utterance.voice = voice;
    utterance.rate = 1.05;
    synth.cancel(); // lo nuevo interrumpe lo anterior: el narrador nunca va atrasado
    synth.speak(utterance);
  }
}
