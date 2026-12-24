import { ChangeDetectionStrategy, Component, Input, ViewEncapsulation } from '@angular/core';
import { Moment } from './moment';
import { ThemeId } from './themes';

const range = (n: number) => Array.from({ length: n }, (_, i) => i);

/** Fondo de toda la app según el tema. En la ronda reacciona al tiempo, a los aciertos y a los pases. */
@Component({
  selector: 'app-scene',
  template: `
    @switch (theme) {
      @case ('nevera') {
        <div class="s-inside"><i class="t-fruit f0"></i><i class="t-fruit f3"></i><i class="t-fruit f1"></i><i class="t-fruit f2"></i><b>En pausa</b><span>Aprovechen y busquen algo frío</span></div>
        <div class="s-door"><i class="s-handle"></i></div>
      }
      @case ('beisbol') {
        <i class="s-cloud"></i><i class="s-cloud"></i>
        @for (row of [0, 1]; track row) {
          <div class="s-crowd" [class.ola-a]="cheer === 1" [class.ola-b]="cheer === 2">
            @for (i of CROWD; track i) {<i [style.--i]="i" [class]="'c' + (i * 7 + row * 3) % 5 + ' h' + (i * 3 + row) % 4"></i>}
          </div>
        }
        <div class="s-field"></div>
      }
      @case ('domino') {
        <div class="s-palm"></div>
      }
      @case ('cinetico') {
        <div class="s-bars">@for (i of BARS; track i) {<i [style.--i]="i" [class]="'k' + i % 4" [class.off]="i / BARS.length >= time"></i>}</div>
      }
      @case ('navidad') {
        <i class="s-star"></i>
        <i class="s-avila"></i><i class="s-cross"></i><i class="s-city"></i>
        <div class="s-lights" [class.luz-a]="cheer === 1" [class.luz-b]="cheer === 2">
          @for (i of SWAGS; track i) {<b [style.--i]="i"></b>}
          @for (l of BULBS; track l.i) {<i [style.--i]="l.i" [style.--y]="l.y" [class]="'k' + l.i % 4" [class.off]="l.i / BULBS.length >= time"></i>}
        </div>
        @if (party) {@for (n of SWAGS; track n) {<i [class]="'s-rocket is-loop k' + n % 4" [style.--n]="n"></i>}}
      }
    }
    @for (m of [moment]; track m?.id) {
      @if (m) {
        @if (theme === 'cinetico' && m.kind === 'hit') {
          @for (n of rings; track n) {<div class="s-ring" [class]="'s-ring k' + (m.id + n) % 4" [style.--n]="n"></div>}
        }
        @if (theme === 'navidad' && m.kind === 'hit') {
          @for (n of rings; track n) {<i [class]="'s-rocket k' + (m.id + n) % 4" [style.--n]="(m.id + n * 2) % 5"></i>}
        }
        @if (theme === 'navidad' && m.kind === 'pass') {<div class="s-blackout"></div>}
        @if (theme === 'cinetico' && m.kind === 'pass') {<div class="s-sweep"></div>}
      }
    }`,
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.Eager,
  host: {
    'aria-hidden': 'true',
    '[class.is-paused]': 'paused', '[class.is-bomb]': 'bomb', '[class.is-hot]': 'hot',
    '[class.is-critical]': 'critical', '[class.is-party]': 'party'
  }
})
export class SceneComponent {
  @Input({ required: true }) theme!: ThemeId;
  /** Tiempo que queda, de 0 a 1 (1 fuera de la ronda). */
  @Input() time = 1;
  @Input() moment: Moment | null = null;
  @Input() paused = false;
  @Input() bomb = false;
  @Input() hot = false;
  @Input() critical = false;
  @Input() party = false;

  readonly CROWD = range(34);
  readonly BARS = range(48);
  /** Guirnalda: 4 tramos de 8 bombillos; `y` (0 a 1) es cuánto cuelga cada uno en su tramo. */
  readonly SWAGS = range(4);
  readonly BULBS = range(32).map(i => ({ i, y: Math.sqrt(1 - ((i % 8 + .5) / 4 - 1) ** 2) }));

  /** Alterna 1 y 2 en cada acierto: cambiar de nombre de animación la reinicia. */
  get cheer(): number {
    return this.moment?.kind === 'hit' ? this.moment.id % 2 + 1 : 0;
  }

  /** Más ondas si el acierto vale más. */
  get rings(): number[] {
    return range(1 + Math.min(4, this.moment?.points ?? 0));
  }
}
