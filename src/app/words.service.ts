import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, forkJoin, of } from 'rxjs';
import { map, shareReplay, switchMap } from 'rxjs/operators';
import { shuffle } from './array.utils';
import { CUSTOM_PREFIX, loadCustom } from './custom-categories';

interface LigaditoConfig {
  type: string;
  categories: string[];
}

@Injectable({
  providedIn: 'root'
})
export class WordsService {
  private cache = new Map<string, Observable<unknown>>();
  private categories: string[] = [
    'animales',
    'profesiones',
    'acciones',
    'emociones',
    'partes-del-cuerpo',
    'casa',
    'deportes',
    'comida',
    'objetos',
    'venezolanismos',
    'famosos',
    'lugares',
    'capitales',
    'ligadito'
  ];

  constructor(private http: HttpClient) {}

  getCategories(): string[] {
    return this.categories;
  }

  /** Ids de las categorías personalizadas (`custom:<nombre>`). */
  getCustomCategories(): string[] {
    return loadCustom().map(c => CUSTOM_PREFIX + c.name);
  }

  /**
   * Palabras de la categoría, barajadas. Ligadito combina las categorías de su config,
   * menos las de `exclude` (las que no encajan con cómo se actúa), sin repetir las que están en varias.
   */
  getWords(category: string, exclude: string[] = []): Observable<string[]> {
    if (category.startsWith(CUSTOM_PREFIX)) {
      const custom = loadCustom().find(c => CUSTOM_PREFIX + c.name === category);
      return of(shuffle([...(custom?.words ?? [])]));
    }
    const words$ = category === 'ligadito'
      ? this.load<LigaditoConfig>('ligadito').pipe(
          switchMap(config => forkJoin(config.categories.filter(c => !exclude.includes(c)).map(c => this.load<string[]>(c)))),
          map(lists => [...new Set(lists.flat())])
        )
      : this.load<string[]>(category);
    return words$.pipe(map(words => shuffle([...words])));
  }

  /** Un JSON de assets/words, pedido una sola vez. */
  private load<T>(name: string): Observable<T> {
    if (!this.cache.has(name)) {
      this.cache.set(name, this.http.get<T>(`assets/words/${name}.json`).pipe(shareReplay(1)));
    }
    return this.cache.get(name) as Observable<T>;
  }
}
