import { NARRATION, NarratorService } from './narrator.service';
import { SoundService } from './sound.service';

describe('NarratorService', () => {
  let spoken: SpeechSynthesisUtterance[];
  let sound: { muted: boolean };

  beforeEach(() => {
    spoken = [];
    sound = { muted: false };
    spyOn(speechSynthesis, 'speak').and.callFake(u => { spoken.push(u); });
    spyOn(speechSynthesis, 'cancel');
  });

  it('habla en español e interrumpe lo anterior', () => {
    new NarratorService(sound as SoundService).say(NARRATION.turn('Los Chigüires'));
    expect(speechSynthesis.cancel).toHaveBeenCalled();
    expect(spoken.map(u => u.text)).toEqual(['¡Turno de Los Chigüires!']);
    expect(spoken[0].lang).toBe('es-ES');
  });

  it('con el juego silenciado no dice nada', () => {
    sound.muted = true;
    new NarratorService(sound as SoundService).say('hola');
    expect(spoken).toEqual([]);
  });

  it('textos', () => {
    expect(NARRATION.winner('Pedro y Ana')).toBe('¡Ganan Pedro y Ana!');
    expect(NARRATION.tenSeconds()).toBe('¡Quedan diez segundos!');
  });
});
