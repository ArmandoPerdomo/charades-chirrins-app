import { Component, EventEmitter, Input, OnChanges, OnDestroy, Output, ChangeDetectionStrategy } from '@angular/core';

import { SoundService } from '../sound.service';

const LOOPS = 5;
/** Alto de cada opción del carrete, en em (debe coincidir con el CSS). */
const ITEM_EM = 1.25;

/**
 * Carrete tipo tragamonedas: gira y se detiene en `items[result]`.
 * Quién gana lo decide el padre; este componente solo lo anima y avisa con `finished`.
 */
@Component({
  selector: 'app-roulette',
  imports: [],
  template: `
    <div class="reel" [class.is-done]="done" [class.is-rolling]="spinning && !done" role="status" [attr.aria-label]="done ? items[result] : 'Girando'">
      <ul [class.is-spinning]="spinning" [style.transform]="'translateY(' + offset + 'em)'">
        @for (item of strip; track $index) {
          <li>{{ item }}</li>
        }
      </ul>
    </div>
    @if (done) {
      <p class="reel-result">{{ items[result] }}</p>
      <div class="g-burst" aria-hidden="true">@for (n of PARTS; track n) {<i class="g-p"></i>}</div>
    }
    `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrls: ['./roulette.component.scss']
})
export class RouletteComponent implements OnChanges, OnDestroy {
  @Input() items: string[] = [];
  @Input() result = 0;
  @Input() spinMs = 2400;
  @Output() finished = new EventEmitter<string>();

  readonly PARTS = Array.from({ length: 16 }, (_, i) => i);
  strip: string[] = [];
  offset = 0;
  spinning = false;
  done = false;
  private timers: ReturnType<typeof setTimeout>[] = [];

  constructor(private sound: SoundService) {}

  ngOnChanges(): void {
    this.clear();
    this.strip = Array.from({ length: LOOPS }, () => this.items).flat();
    this.offset = 0;
    this.spinning = false;
    this.done = false;
    this.sound.play('spin');
    this.timers.push(setTimeout(() => {
      this.spinning = true;
      this.offset = -((LOOPS - 1) * this.items.length + this.result) * ITEM_EM;
    }, 30));
    this.timers.push(setTimeout(() => {
      this.done = true;
      this.sound.play('reveal');
      this.finished.emit(this.items[this.result]);
    }, this.spinMs + 60));
  }

  ngOnDestroy(): void {
    this.clear();
  }

  private clear(): void {
    this.timers.forEach(clearTimeout);
    this.timers = [];
  }
}
