import { buildCustom, loadCustom, saveCustom } from './custom-categories';

describe('Categorías personalizadas', () => {
  it('valida nombre, unicidad y mínimo de palabras; descarta vacías y repetidas', () => {
    expect(buildCustom('  ', 'a\nb\nc\nd\ne', []).error).toContain('nombre');
    expect(buildCustom('Animales', 'a\nb\nc\nd\ne', ['animales']).error).toContain('Ya existe');
    expect(buildCustom('Familia', 'Tía Rosa\ntía rosa\n\nAbuelo\nPrimo', []).error).toContain('llevas 3');
    expect(buildCustom(' Familia ', 'Tía Rosa\n Abuelo \nPrimo\nTío Pepe\ntía rosa\nMadrina', [])).toEqual({
      category: { name: 'Familia', words: ['Tía Rosa', 'Abuelo', 'Primo', 'Tío Pepe', 'Madrina'] }
    });
  });

  it('guarda y carga, tolerando datos rotos', () => {
    const data = new Map<string, string>();
    const fake = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { data.set(k, v); } } as unknown as Storage;
    expect(loadCustom(fake)).toEqual([]);
    saveCustom([{ name: 'X', words: ['a'] }], fake);
    expect(loadCustom(fake)).toEqual([{ name: 'X', words: ['a'] }]);
    data.set('chirrins-custom-categories', 'nope');
    expect(loadCustom(fake)).toEqual([]);
  });
});
