import { fakeAsync, tick } from '@angular/core/testing';
import { NARRATION, NarratorService, pickVoice } from './narrator.service';
import { SoundService } from './sound.service';

describe('NarratorService', () => {
  let spoken: SpeechSynthesisUtterance[];
  let sound: { voice: boolean; ducked: boolean };

  beforeEach(() => {
    spoken = [];
    sound = { voice: true, ducked: false };
    spyOn(speechSynthesis, 'speak').and.callFake(u => { spoken.push(u); });
    spyOn(speechSynthesis, 'cancel');
  });

  it('habla en español e interrumpe lo anterior', () => {
    new NarratorService(sound as SoundService).say(NARRATION.turn('Los Chigüires', () => 0));
    expect(speechSynthesis.cancel).toHaveBeenCalled();
    expect(spoken.map(u => u.text)).toEqual(['¡Turno de Los Chigüires!']);
    expect(spoken[0].lang).toMatch(/^es/);
  });

  it('apagado en Ajustes no dice nada', () => {
    sound.voice = false;
    new NarratorService(sound as SoundService).say('hola');
    expect(spoken).toEqual([]);
  });

  it('textos', () => {
    expect(NARRATION.winner('Pedro y Ana', 12)).toBe('¡Ganan Pedro y Ana con 12 puntos!');
    expect(NARRATION.winner('Pedro y Ana', 1)).toBe('¡Ganan Pedro y Ana con un punto!');
    expect([0, 1, 4].map(NARRATION.timeUp)).toEqual(['¡Tiempo! Ningún acierto.', '¡Tiempo! Un acierto.', '¡Tiempo! 4 aciertos.']);
    expect([2, 3].map(n => NARRATION.lap(n, 3))).toEqual(['Vuelta 2.', '¡Última vuelta!']);
    expect(NARRATION.bomb(() => .99)).toBe('¡Llegó la bomba!');
    expect(NARRATION.tenSeconds()).toBe('¡Quedan diez segundos!');
  });

  it('elige la voz: venezolana, latina y luego española; a igual región, la natural', () => {
    const voice = (name: string, lang: string, localService = true) => ({ name, lang, localService }) as SpeechSynthesisVoice;
    const helena = voice('Helena', 'es-ES'), alvaro = voice('Alvaro (Natural)', 'es-ES', false);
    const android = voice('México', 'es_MX'), paola = voice('Paola (Natural)', 'es-VE', false), english = voice('Zira', 'en-US');
    expect(pickVoice([english, helena, alvaro, android, paola])).toBe(paola);
    expect(pickVoice([helena, alvaro, android])).toBe(android);
    expect(pickVoice([helena, alvaro])).toBe(alvaro);
    expect(pickVoice([alvaro, paola, helena], true)).toBe(helena);
    expect(pickVoice([english])).toBeUndefined();
  });

  it('con espera, lo agregado se dice junto; callar lo cancela', fakeAsync(() => {
    const narrator = new NarratorService(sound as SoundService);
    narrator.say('Turno', 1000);
    narrator.add('Reto');
    expect(spoken).toEqual([]);
    tick(1000);
    narrator.add('Otro');
    expect(spoken.map(u => u.text)).toEqual(['Turno Reto', 'Otro']);
    narrator.say('Nunca', 1000);
    narrator.stop();
    tick(1000);
    expect(spoken.length).toBe(2);
  }));

  it('baja la música mientras habla; el fin de una frase interrumpida no la sube', () => {
    const narrator = new NarratorService(sound as SoundService);
    narrator.say('una');
    narrator.say('dos');
    spoken[0].onend!({} as SpeechSynthesisEvent);
    expect(sound.ducked).toBeTrue();
    spoken[1].onend!({} as SpeechSynthesisEvent);
    expect(sound.ducked).toBeFalse();
  });

  it('un error sin voz en línea no se repite y devuelve la música', () => {
    spyOn(speechSynthesis, 'getVoices').and.returnValue([]);
    const narrator = new NarratorService(sound as SoundService);
    narrator.say('hola');
    spoken[0].onerror!({ error: 'network' } as SpeechSynthesisErrorEvent);
    expect(spoken.length).toBe(1);
    expect(sound.ducked).toBeFalse();
  });
});
