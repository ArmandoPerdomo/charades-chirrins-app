import { ACTING_MODES, actingMode, categoryBlock, ligaditoExclusions, modesInGame } from './acting';

describe('Cómo se actúa', () => {
  it('estilo fijo: el mismo en todas las vueltas; «cambia cada vuelta»: de fácil a difícil y repite la última', () => {
    expect([1, 2, 3].map(l => actingMode('mime', l).name)).toEqual(['Solo mímica', 'Solo mímica', 'Solo mímica']);
    expect([1, 2, 3, 4, 5].map(l => actingMode('perLap', l).name))
      .toEqual(['Mímica y voz', 'Solo voz', 'Mímica y sonidos', 'Solo mímica', 'Solo mímica']);
    expect(modesInGame('perLap', 2).map(m => m.name)).toEqual(['Mímica y voz', 'Solo voz']);
    expect(modesInGame('voice', 4).length).toBe(1);
  });

  it('categorías que no encajan: sin palabras no hay capitales ni famosos; con gestos no hay partes del cuerpo', () => {
    const { mime, mimeVoice, voice, mimeSounds } = ACTING_MODES;
    expect(categoryBlock('capitales', [mime])).toContain('ciudad');
    expect(categoryBlock('famosos', [mimeSounds])).toContain('nombre y apellido');
    expect(categoryBlock('capitales', [mimeVoice])).toBeNull();
    expect(categoryBlock('partes-del-cuerpo', [mimeVoice])).toContain('señalar');
    expect(categoryBlock('partes-del-cuerpo', [voice])).toBeNull();
    expect(categoryBlock('animales', [mime])).toBeNull();
  });

  it('con varias vueltas, dice en qué modo choca; Ligadito deja fuera las que no encajan', () => {
    expect(categoryBlock('capitales', modesInGame('perLap', 3))).toBe('Mímica y sonidos: sin palabras, una ciudad casi no se puede actuar');
    expect(categoryBlock('capitales', modesInGame('perLap', 2))).toBeNull();
    expect(ligaditoExclusions([ACTING_MODES.voice])).toEqual([]);
    expect(ligaditoExclusions([ACTING_MODES.mime]).sort()).toEqual(['capitales', 'famosos', 'partes-del-cuerpo']);
    expect(ligaditoExclusions([ACTING_MODES.mimeVoice])).toEqual(['partes-del-cuerpo']);
  });
});
