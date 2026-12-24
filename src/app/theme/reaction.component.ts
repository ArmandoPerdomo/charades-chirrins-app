import { ChangeDetectionStrategy, Component, Input, ViewEncapsulation } from '@angular/core';
import { Moment } from './moment';

/**
 * Reacciones cortas a lo que pasa en la ronda, en los huecos a los lados del reloj: la bomba con su mecha,
 * que se desactiva o explota, y avisos como tomar la punta o perder la racha.
 * No detienen el juego, no reciben clics y se borran solas al terminar su animación.
 */
@Component({
  selector: 'app-reaction',
  template: `
    @for (m of [moment]; track m?.id) {
      @if (m?.bomb) {
        @if (m!.kind === 'hit') {
          <div class="g-blast is-defused">
            <i class="g-sprite"></i>
            <div class="g-burst">@for (n of PARTS; track n) {<i class="g-p"></i>}</div>
          </div>
        } @else {
          <div class="g-blast is-boom">
            @for (n of PUFFS; track n) {<i class="g-puff"></i>}
            <i class="g-flash"></i>
          </div>
        }
      }
      @if (bomb) {
        <div class="g-bomb"><i class="g-sprite"></i><i class="g-spark"></i></div>
      }
      @if (m?.note; as note) {
        <div [class]="'g-note is-' + note.kind">
          @if (note.kind === 'lead') {<i class="g-crown"></i>}
          <b>{{ note.text }}</b>
          @if (note.kind === 'lost') {<b>{{ note.text }}</b>}
        </div>
      }
    }`,
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.Eager,
  host: { 'aria-hidden': 'true' }
})
export class ReactionComponent {
  @Input() moment: Moment | null = null;
  /** La palabra en pantalla es bomba. */
  @Input() bomb = false;

  readonly PARTS = Array.from({ length: 12 }, (_, i) => i);
  readonly PUFFS = [0, 1, 2, 3, 4];
}
