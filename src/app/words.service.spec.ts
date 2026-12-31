import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';

import { WordsService } from './words.service';

describe('WordsService', () => {
  let service: WordsService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });
    service = TestBed.inject(WordsService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('carga las palabras de una categoría desde su JSON', () => {
    let result: string[] = [];
    service.getWords('animales').subscribe(w => result = w);
    http.expectOne('assets/words/animales.json').flush(['León', 'Tigre', 'Oso']);
    expect(result.sort()).toEqual(['León', 'Oso', 'Tigre']);
  });

  it('cachea la categoría: el segundo pedido no vuelve a la red', () => {
    service.getWords('comida').subscribe();
    http.expectOne('assets/words/comida.json').flush(['Arepa']);

    let second: string[] = [];
    service.getWords('comida').subscribe(w => second = w);
    http.expectNone('assets/words/comida.json');
    expect(second).toEqual(['Arepa']);
  });

  it('categorías personalizadas: salen del navegador, sin red', () => {
    localStorage.setItem('chirrins-custom-categories', JSON.stringify([{ name: 'Familia', words: ['Tía', 'Tío'] }]));
    expect(service.getCustomCategories()).toEqual(['custom:Familia']);
    let words: string[] = [];
    service.getWords('custom:Familia').subscribe(w => words = w);
    expect(words.sort()).toEqual(['Tía', 'Tío']);
    localStorage.removeItem('chirrins-custom-categories');
  });

  it('ligadito deja fuera las categorías excluidas (ni siquiera las pide)', () => {
    let result: string[] = [];
    service.getWords('ligadito', ['comida']).subscribe(w => result = w);
    http.expectOne('assets/words/ligadito.json').flush({ type: 'combined', categories: ['animales', 'comida'] });
    http.expectOne('assets/words/animales.json').flush(['Perro', 'Gato']);
    expect(result.sort()).toEqual(['Gato', 'Perro']);
  });

  it('ligadito combina las categorías que lista su config', () => {
    let result: string[] = [];
    service.getWords('ligadito').subscribe(w => result = w);

    http.expectOne('assets/words/ligadito.json')
      .flush({ type: 'combined', categories: ['animales', 'comida'] });
    http.expectOne('assets/words/animales.json').flush(['León']);
    http.expectOne('assets/words/comida.json').flush(['Arepa', 'Pizza']);

    expect(result.sort()).toEqual(['Arepa', 'León', 'Pizza']);
  });

  it('ligadito no repite una palabra que está en varias categorías', () => {
    let result: string[] = [];
    service.getWords('ligadito').subscribe(w => result = w);

    http.expectOne('assets/words/ligadito.json')
      .flush({ type: 'combined', categories: ['animales', 'comida'] });
    http.expectOne('assets/words/animales.json').flush(['León', 'Pulpo']);
    http.expectOne('assets/words/comida.json').flush(['Pulpo', 'Arepa']);

    expect(result.sort()).toEqual(['Arepa', 'León', 'Pulpo']);
  });

});

// Valida los JSON reales servidos por Karma: atrapa errores al editar las listas de palabras.
describe('Archivos de palabras', () => {
  const categories = new WordsService(null as any).getCategories().filter(c => c !== 'ligadito');

  for (const category of categories) {
    it(`${category}.json es una lista no vacía, sin vacíos ni duplicados`, async () => {
      const res = await fetch(`/assets/words/${category}.json`);
      expect(res.ok).withContext('el archivo existe').toBeTrue();
      const words: string[] = await res.json();

      expect(words.length).toBeGreaterThan(0);
      expect(words.every(w => typeof w === 'string' && w.trim() !== '')).toBeTrue();
      const lower = words.map(w => w.trim().toLowerCase());
      const dups = lower.filter((w, i) => lower.indexOf(w) !== i);
      expect(dups).withContext('duplicados').toEqual([]);
    });
  }

  it('ligadito.json combina solo categorías existentes', async () => {
    const config = await (await fetch('/assets/words/ligadito.json')).json();
    expect(config.type).toBe('combined');
    for (const c of config.categories) expect(categories).toContain(c);
  });
});
