import { Box, Direction, nextBox } from './controls';

const FOCUSABLE = 'button:not(:disabled), input:not(:disabled), textarea:not(:disabled), a[href]';
/** Por dónde empieza el control remoto si no hay nada enfocado. */
const START = '.pick-tile:not(:disabled), .btn-primary:not(:disabled)';

/** El input de un interruptor es invisible y cubre toda la fila: de lado cuenta solo la palanca, para poder llegar a «Detalles». */
function boxOf(el: Element, vertical: boolean): Box {
  const visible = !vertical && el.matches('.toggle input') ? el.nextElementSibling! : el;
  return visible.getBoundingClientRect();
}

/** El elemento enfocado, o null si el foco está en la página. */
export function focused(): HTMLElement | null {
  const el = document.activeElement;
  return el instanceof HTMLElement && el !== document.body && el.tagName !== 'DIALOG' ? el : null;
}

/** Mueve el foco con una flecha, dentro del panel abierto si hay uno. Si no hay a dónde ir, desplaza la vista. */
export function moveFocus(direction: Direction): void {
  const dialog = document.querySelector<HTMLElement>('dialog[open]');
  const root = dialog ?? document.body;
  const vertical = direction === 'up' || direction === 'down';
  const items = [...root.querySelectorAll<HTMLElement>(FOCUSABLE)]
    .filter(el => el.getClientRects().length && (dialog || !el.closest('dialog')))
    .filter(el => !vertical || !el.matches('.toggle .info-btn')); // arriba y abajo van de interruptor en interruptor
  const current = focused();
  const target = current && root.contains(current)
    ? items[nextBox(boxOf(current, vertical), items.map(el => boxOf(el, vertical)), direction)]
    : root.querySelector<HTMLElement>(START) ?? items[0];
  if (target) {
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: 'center' });
  } else if (vertical) {
    (dialog ?? window).scrollBy({ top: (direction === 'up' ? -.5 : .5) * innerHeight });
  }
}

/** Campo que todavía necesita esta flecha: el cursor no ha llegado al borde, o es un radio que cambia de lado a lado. */
export function keepsArrow(el: EventTarget | null, direction: Direction): boolean {
  const back = direction === 'up' || direction === 'left';
  if (el instanceof HTMLTextAreaElement) {
    return back ? el.selectionEnd > 0 : el.selectionStart < el.value.length;
  }
  if (!(el instanceof HTMLInputElement) || direction === 'up' || direction === 'down') return false;
  if (el.type === 'radio') return true;
  if (el.type === 'checkbox') return false;
  return back ? el.selectionEnd! > 0 : el.selectionStart! < el.value.length;
}
