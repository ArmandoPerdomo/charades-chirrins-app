import { TEAM_COLORS } from '../game/team';
import { layoutWord, loadTheme, saveTheme, TEAM_COLORS_ON_LIGHT, teamColor, THEMES } from './themes';

/** Contraste WCAG entre dos colores #rrggbb. */
function contrast(a: string, b: string): number {
  const luminance = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(c => c <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4);
    return .2126 * r + .7152 * g + .0722 * bl;
  };
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + .05) / (lo + .05);
}

describe('temas', () => {
  beforeEach(() => localStorage.removeItem('chirrins-theme'));
  afterEach(() => localStorage.removeItem('chirrins-theme'));

  it('nevera es el tema por defecto, también si lo guardado no existe', () => {
    expect(loadTheme().id).toBe('nevera');
    localStorage.setItem('chirrins-theme', 'inventado');
    expect(loadTheme().id).toBe('nevera');
  });

  it('si el navegador no deja leer ni guardar, sigue con el tema por defecto', () => {
    const roto = { getItem() { throw new Error('bloqueado'); }, setItem() { throw new Error('bloqueado'); } } as unknown as Storage;
    expect(loadTheme(roto).id).toBe('nevera');
    expect(() => saveTheme('domino', roto)).not.toThrow();
  });

  for (const theme of THEMES) {
    it(`${theme.id}: se guarda y se recupera`, () => {
      saveTheme(theme.id);
      expect(loadTheme()).toBe(theme);
    });

    it(`${theme.id}: todos los colores de equipo se leen sobre su fondo y son distintos`, () => {
      const colors = TEAM_COLORS.map(c => teamColor(c, theme));
      expect(new Set(colors).size).toBe(TEAM_COLORS.length);
      // 3:1 es el mínimo para texto grande, que es como se usan los nombres de equipo
      for (const color of colors) expect(contrast(color, theme.bar)).withContext(color).toBeGreaterThan(theme.light ? 4.5 : 3);
    });
  }

  it('hay una versión oscura por cada color de equipo; un color desconocido se respeta', () => {
    expect(TEAM_COLORS_ON_LIGHT.length).toBe(TEAM_COLORS.length);
    expect(teamColor('#123456', THEMES[0])).toBe('#123456');
  });
});

describe('layoutWord', () => {
  const theme = { charWidth: .6, lineHeight: 1 };

  it('una palabra va en una línea y nunca se parte', () => {
    expect(layoutWord('Destornillador', 900, 400, theme).lines).toEqual(['Destornillador']);
  });

  it('una frase larga se reparte en líneas equilibradas que caben a lo ancho y a lo alto', () => {
    const frase = 'Camarón que se duerme se lo lleva la corriente';
    for (const [w, h] of [[1600, 400], [900, 300], [330, 500]]) {
      const { lines, size } = layoutWord(frase, w, h, theme);
      expect(lines.join(' ')).toBe(frase);
      expect(lines.length).toBeGreaterThan(1);
      expect(Math.max(...lines.map(l => l.length)) * theme.charWidth * size).toBeLessThanOrEqual(w + .01);
      expect(lines.length * theme.lineHeight * size).toBeLessThanOrEqual(h + .01);
    }
  });

  it('sin espacio medido todavía, no falla', () => {
    expect(layoutWord('Empanada', 0, 0, theme)).toEqual({ lines: ['Empanada'], size: 0 });
    expect(layoutWord('', 100, 100, theme).lines).toEqual(['']);
  });
});
