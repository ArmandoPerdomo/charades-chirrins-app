import { ChangeDetectionStrategy, Component, Input, ViewEncapsulation } from '@angular/core';
import { PipsComponent } from './pips.component';
import { ThemeId } from './themes';

export interface Tile { id: number; a: number; b: number; double: boolean; }

/** Cadena de dominó del turno: cada ficha empata con la anterior; un acierto que vale más de 1 entra como doble. */
export function dominoChain(hits: readonly number[]): Tile[] {
  let end = 6;
  return hits.map((points, id) => {
    const a = end;
    const double = points > 1;
    if (!double) end = (a + 1 + id * 3 % 6) % 7; // nunca repite: solo los dobles tienen dos lados iguales
    return { id, a, b: end, double };
  });
}

/** Corredores en base (4 = llegando a home): uno por acierto seguido, el más viejo adelante. */
export function runners(hits: number, streak: number): { id: number; base: number }[] {
  return Array.from({ length: Math.min(4, streak, hits) }, (_, k) => ({ id: hits - 1 - k, base: k + 1 }));
}

/** Rastro de aciertos y pases del turno, con los objetos de cada tema. Decorativo: el puntaje va aparte. */
@Component({
  selector: 'app-tally',
  imports: [PipsComponent],
  template: `
    @switch (theme) {
      @case ('beisbol') {
        <div class="t-diamond" [style.--team]="color">
          @for (b of [0, 1, 2, 3]; track b) {<i [class]="'t-base b' + b"></i>}
          @for (r of runners; track r.id) {<i [class]="'t-runner b' + r.base"></i>}
        </div>
      }
      @case ('domino') {
        <div class="t-pile">@for (p of pile; track p) {<i [style.--n]="p"></i>}</div>
        <div class="t-chain">
          @for (tile of chain; track tile.id) {
            <div class="t-tile" [class.is-double]="tile.double"><app-pips [n]="tile.a" /><app-pips [n]="tile.b" /></div>
          }
        </div>
      }
      @case ('cinetico') {
        <div class="t-bars">@for (id of last(12); track id) {<i [class]="'k' + id % 4" [class.is-double]="hits[id] > 1"></i>}</div>
      }
      @case ('navidad') {
        <div class="t-food">@for (id of last(8); track id) {<i [class.is-double]="hits[id] > 1"></i>}</div>
      }
      @case ('nevera') {
        <div class="t-fruits">@for (id of last(8); track id) {<i [class]="'t-fruit f' + id % 4"></i>}</div>
      }
    }`,
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.Eager,
  host: { 'aria-hidden': 'true' }
})
export class TallyComponent {
  @Input({ required: true }) theme!: ThemeId;
  /** Puntos de cada acierto del turno, en orden. */
  @Input({ required: true }) hits: readonly number[] = [];
  @Input() streak = 0;
  @Input() passes = 0;
  @Input() color = '';

  get runners() {
    return runners(this.hits.length, this.streak);
  }

  get chain(): Tile[] {
    return dominoChain(this.hits).slice(-7);
  }

  get pile(): number[] {
    return Array.from({ length: Math.min(4, this.passes) }, (_, i) => i);
  }

  /** Índices de los últimos n aciertos. */
  last(n: number): number[] {
    return this.hits.map((_, i) => i).slice(-n);
  }
}
