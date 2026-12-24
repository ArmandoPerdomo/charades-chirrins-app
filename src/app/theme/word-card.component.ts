import { ChangeDetectionStrategy, ChangeDetectorRef, Component, ElementRef, inject, Input, NgZone, OnChanges, OnDestroy, OnInit, SimpleChanges, ViewEncapsulation } from '@angular/core';
import { Moment } from './moment';
import { layoutWord, Theme } from './themes';

type State = 'in' | 'hit' | 'pass' | 'swap';
interface Letter { text: string; index: number; space: boolean; }
interface Card { id: number; text: string; bomb: boolean; state: State; delay: number; lines: Letter[][]; size: number; }

/** Lo que tarda en irse la palabra anterior (la animación más larga de los temas). */
export const CARD_EXIT_MS = 750;
/** Espera de la palabra nueva para no taparse con la que se va. Corta: el reloj sigue corriendo. */
const ENTER_DELAY: Record<Moment['kind'], number> = { hit: 280, pass: 220 };

/**
 * Palabra en pantalla, letra por letra y ajustada a su espacio. Al acertar o pasar deja la anterior
 * un momento con `is-hit` / `is-pass` para que el tema la anime al salir.
 * Es decorativa: el texto accesible lo pone el padre.
 */
@Component({
  selector: 'app-word-card',
  template: `
    @for (card of cards; track card.id) {
      <div [class]="'w-card is-' + card.state" [class.is-bomb]="card.bomb" [style.font-size.px]="card.size" [style.--dl]="card.delay + 'ms'">
        <div class="w-face">
          @for (line of card.lines; track $index) {
            <span class="w-line">@for (l of line; track l.index) {<i [class]="l.space ? 'w-sp' : 'w-ch k' + l.index % 5" [style.--i]="l.index" [style.--q]="l.index * 37 % 100 / 100">{{ l.text }}</i>}</span>
          }
        </div>
        <div class="w-back"></div>
      </div>
    }`,
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.Eager,
  host: { 'aria-hidden': 'true' }
})
export class WordCardComponent implements OnInit, OnChanges, OnDestroy {
  @Input({ required: true }) word = '';
  @Input({ required: true }) theme!: Theme;
  @Input() bomb = false;
  @Input() moment: Moment | null = null;

  cards: Card[] = [];
  private nextId = 0;
  private timers = new Set<ReturnType<typeof setTimeout>>();
  private host: HTMLElement = inject(ElementRef).nativeElement;
  private detector = inject(ChangeDetectorRef);
  private zone = inject(NgZone);
  private observer?: ResizeObserver;

  ngOnInit(): void {
    this.observer = new ResizeObserver(() => this.zone.run(() => {
      this.fitAll();
      this.detector.markForCheck();
    }));
    this.observer.observe(this.host);
  }

  ngOnChanges(changes: SimpleChanges): void {
    const current = this.cards.find(c => c.state === 'in');
    const acted = changes['moment'] && this.moment && !changes['moment'].firstChange;
    if (!current) {
      this.deal(0);
    } else if (acted) {
      this.retire(current, this.moment!.kind);
      this.deal(ENTER_DELAY[this.moment!.kind]);
    } else if (current.text !== this.word) {
      this.retire(current, 'swap');
      this.deal(0);
    } else {
      current.bomb = this.bomb;
    }
    if (changes['theme']) this.fitAll();
  }

  ngOnDestroy(): void {
    this.observer?.disconnect();
    this.timers.forEach(clearTimeout);
  }

  private deal(delay: number): void {
    const card: Card = { id: this.nextId++, text: this.word, bomb: this.bomb, state: 'in', delay, lines: [], size: 0 };
    this.fit(card);
    this.cards = [...this.cards, card];
  }

  private retire(card: Card, state: State): void {
    card.state = state;
    const timer = setTimeout(() => {
      this.timers.delete(timer);
      this.cards = this.cards.filter(c => c !== card);
    }, CARD_EXIT_MS);
    this.timers.add(timer);
  }

  private fitAll(): void {
    this.cards.forEach(c => this.fit(c));
  }

  private fit(card: Card): void {
    const { lines, size } = layoutWord(card.text, this.host.clientWidth, this.host.clientHeight, this.theme);
    let index = 0;
    card.lines = lines.map(line => [...line].map(text => ({ text, index: index++, space: text === ' ' })));
    card.size = size;
  }
}
