/**
 * Arte vectorial compartido por los juegos y sus portadas (covers.ts): la
 * cometa de Cometas de Palabras y los clientes de la Heladería de Palabras.
 * Los colores llegan por variables CSS (--kite, --body, --shirt) y los
 * estilos viven en kites.css e icecream.css.
 */
import { s } from '../../lib/dom';

export const ACCESSORIES = ['cap', 'bow', 'glasses', 'beanie', 'none'] as const;
export type Accessory = (typeof ACCESSORIES)[number] | 'chef';

/** Cometa de rombo con cuatro paños, varillas y cola con lacitos; el color llega por --kite. */
export function kiteShape(heart: boolean): SVGSVGElement {
  return s(
    'svg',
    { class: 'kt-shape', viewBox: '0 0 100 170', 'aria-hidden': 'true', focusable: 'false' },
    s(
      'g',
      { class: 'kt-tail' },
      s('path', { class: 'kt-string', d: 'M50 122c-7 9 7 15 0 24s7 13 0 22' }),
      s('path', { class: 'kt-bow kt-bow-a', d: 'M50 136l-9-5v10zM50 136l9-5v10z' }),
      s('path', { class: 'kt-bow kt-bow-b', d: 'M50 154l-8-4.5v9zM50 154l8-4.5v9z' }),
    ),
    s('path', { class: 'kt-panel kt-dark', d: 'M50 6L8 46h42z' }),
    s('path', { class: 'kt-panel kt-light', d: 'M50 6l42 40H50z' }),
    s('path', { class: 'kt-panel kt-light', d: 'M8 46l42 76V46z' }),
    s('path', { class: 'kt-panel kt-dark', d: 'M92 46l-42 76V46z' }),
    s('path', { class: 'kt-edge', d: 'M50 6l42 40-42 76L8 46z' }),
    s('path', { class: 'kt-spar', d: 'M50 6v116M8 46h84' }),
    heart ? s('path', { class: 'kt-heart', d: 'M50 33c-6-4-10-7-10-11 0-3 2-5 5-5 2 0 4 1 5 3 1-2 3-3 5-3 3 0 5 2 5 5 0 4-4 7-10 11z' }) : null,
  );
}

/** Cliente: figura redonda con camiseta, cara expresiva y un complemento. */
export function personShape(accessory: Accessory): SVGSVGElement {
  const extras: Record<Accessory, SVGElement[]> = {
    cap: [s('path', { class: 'ic-acc', d: 'M18 30c2-12 12-18 22-18s20 6 22 18z' }), s('path', { class: 'ic-acc', d: 'M50 28h20c2 0 2 4 0 4H50z' })],
    bow: [s('path', { class: 'ic-acc', d: 'M40 14l-12-7v14zM40 14l12-7v14z' }), s('circle', { class: 'ic-acc-dark', cx: 40, cy: 14, r: 3.2 })],
    glasses: [s('circle', { class: 'ic-glass', cx: 32, cy: 41, r: 7.5 }), s('circle', { class: 'ic-glass', cx: 48, cy: 41, r: 7.5 }), s('path', { class: 'ic-glass', d: 'M39.5 41h1' })],
    beanie: [s('path', { class: 'ic-acc', d: 'M17 32c0-14 10-22 23-22s23 8 23 22z' }), s('circle', { class: 'ic-acc-light', cx: 40, cy: 8, r: 5 })],
    none: [],
    chef: [s('path', { class: 'ic-hat', d: 'M23 26c-7-2-9-11-2-15 2-7 11-9 15-4 4-5 15-3 16 4 7 1 9 11 2 15z' }), s('rect', { class: 'ic-hat', x: 23, y: 22, width: 34, height: 8, rx: 2 })],
  };
  return s(
    'svg',
    { class: 'ic-person-svg', viewBox: '0 0 80 96', 'aria-hidden': 'true', focusable: 'false' },
    s('ellipse', { class: 'ic-shadow', cx: 40, cy: 92, rx: 24, ry: 4 }),
    s('ellipse', { class: 'ic-foot', cx: 30, cy: 88, rx: 8, ry: 5 }),
    s('ellipse', { class: 'ic-foot', cx: 50, cy: 88, rx: 8, ry: 5 }),
    s('path', { class: 'ic-body', d: 'M40 16c16 0 26 12 26 30v24c0 10-8 18-18 18H32c-10 0-18-8-18-18V46c0-18 10-30 26-30z' }),
    s('path', { class: 'ic-shirt', d: 'M14 62h52v8c0 10-8 18-18 18H32c-10 0-18-8-18-18z' }),
    s('ellipse', { class: 'ic-cheek', cx: 26, cy: 50, rx: 4, ry: 2.6 }),
    s('ellipse', { class: 'ic-cheek', cx: 54, cy: 50, rx: 4, ry: 2.6 }),
    s('circle', { class: 'ic-eye', cx: 32, cy: 41, r: 5.2 }),
    s('circle', { class: 'ic-eye', cx: 48, cy: 41, r: 5.2 }),
    s('circle', { class: 'ic-pupil', cx: 33, cy: 42, r: 2.6 }),
    s('circle', { class: 'ic-pupil', cx: 49, cy: 42, r: 2.6 }),
    s('path', { class: 'ic-mouth ic-mouth-happy', d: 'M33 53q7 7 14 0' }),
    s('path', { class: 'ic-mouth ic-mouth-neutral', d: 'M34 55h12' }),
    s('path', { class: 'ic-mouth ic-mouth-waiting', d: 'M34 57q6-4 12 0' }),
    ...extras[accessory],
  );
}
