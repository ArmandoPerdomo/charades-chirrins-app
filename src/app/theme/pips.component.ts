import { ChangeDetectionStrategy, Component, Input, ViewEncapsulation } from '@angular/core';

const PIPS = [[], [4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]];

/** Una mitad de ficha de dominó, de 0 a 6 pintas. */
@Component({
  selector: 'app-pips',
  template: `@for (cell of cells; track cell) {<i [class.on]="on(cell)"></i>}`,
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true' }
})
export class PipsComponent {
  @Input({ required: true }) n = 0;
  readonly cells = [0, 1, 2, 3, 4, 5, 6, 7, 8];

  on(cell: number): boolean {
    return PIPS[Math.max(0, Math.min(6, this.n))].includes(cell);
  }
}
