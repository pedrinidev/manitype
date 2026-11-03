/**
 * Coche de carreras de perfil, mirando a la derecha (sentido de la marcha),
 * dibujado en SVG propio. La dirección se lee sin ambigüedad: capó largo y
 * morro con faro delante, parabrisas inclinado hacia delante, alerón y escape
 * detrás, y una franja lateral en forma de flecha. El color llega por la
 * variable CSS --car; las ruedas giran desde RaceTrack.
 */
import { s } from '../../lib/dom';

/** Ancho del viewBox y radio de rueda, para calcular el giro según la distancia. */
export const CAR_VIEWBOX_WIDTH = 128;
export const CAR_WHEEL_RADIUS = 10;

export interface CarElement {
  el: SVGSVGElement;
  /** Grupos que giran (uno por rueda). */
  wheels: SVGGElement[];
}

function wheel(cx: number): { group: SVGGElement; spin: SVGGElement } {
  const spin = s(
    'g',
    { class: 'car-spin' },
    s('circle', { class: 'car-tire', r: CAR_WHEEL_RADIUS }),
    s('circle', { class: 'car-rim', r: 5.6 }),
    // Cinco radios: sin simetría de 45° que produzca el efecto de giro inverso.
    s('path', { class: 'car-spokes', d: 'M0 -5.4V0M0 0L5.1 -1.7M0 0L3.2 4.4M0 0L-3.2 4.4M0 0L-5.1 -1.7' }),
    s('circle', { class: 'car-hub', r: 1.8 }),
  );
  return { group: s('g', { transform: `translate(${cx} 47)` }, spin), spin };
}

export function createCar(number: number): CarElement {
  const rear = wheel(30);
  const front = wheel(100);
  const chassis = s(
    'g',
    { class: 'car-chassis' },
    // Alerón trasero
    s('rect', { class: 'car-trim', x: 14, y: 22, width: 3, height: 7, rx: 1 }),
    s('path', { class: 'car-trim', d: 'M5 19h20l-2 4.5H8z' }),
    // Carrocería: maletero corto detrás, cabina retrasada y capó largo delante
    s('path', {
      class: 'car-body',
      d: 'M10 47L9 33c0-3 2-4 5-4l12-.5c4-7.5 10-13.5 20-14.5h16c6 0 10 3 15 8l7 6.5 28 3c8 1 13 4.5 13 9.5v4c0 2-1 3-3 3H12c-2 0-2-.5-2-1z',
    }),
    s('path', { class: 'car-shade', d: 'M10 42h115v3c0 2-1 3-3 3H12c-2 0-2-.5-2-1z' }),
    // Pasos de rueda
    s('path', { class: 'car-arch', d: 'M17 48a13 13 0 0 1 26 0z' }),
    s('path', { class: 'car-arch', d: 'M87 48a13 13 0 0 1 26 0z' }),
    // Franja lateral con forma de flecha hacia delante
    s('path', { class: 'car-stripe', d: 'M15 35h88l7 2.5-7 2.5H15z' }),
    // Ventanas y piloto (sentado delante, con la visera hacia la marcha)
    s('path', { class: 'car-glass', d: 'M31 28c3-6 8-10 15-10.5h6V28z' }),
    s('path', { class: 'car-glass', d: 'M55 17.5h6c5 0 8 2 12 6l4 4.5H55z' }),
    s('path', { class: 'car-shine', d: 'M34 27c2.4-4 5.6-6.6 9.6-7.4l-1 2c-3 .8-5 2.6-6.6 5.4z' }),
    s('circle', { class: 'car-helmet', cx: 63, cy: 23, r: 4.6 }),
    s('rect', { class: 'car-visor', x: 63.6, y: 20.9, width: 4, height: 3.4, rx: 1.2 }),
    // Dorsal, faro, piloto trasero, escape y alerón delantero
    s('circle', { class: 'car-roundel', cx: 44, cy: 37.5, r: 6.5 }),
    s('text', { class: 'car-number', x: 44, y: 40.6 }, String(number)),
    s('path', { class: 'car-light', d: 'M115 33l8.5 2.6v3.2L115 37.4z' }),
    s('rect', { class: 'car-tail', x: 8.5, y: 31, width: 3.5, height: 5, rx: 1 }),
    s('rect', { class: 'car-trim', x: 2, y: 43, width: 9, height: 3, rx: 1.5 }),
    s('path', { class: 'car-trim', d: 'M104 47.5h21v2h-21z' }),
  );
  const el = s(
    'svg',
    { class: 'car', viewBox: `0 0 ${CAR_VIEWBOX_WIDTH} 62`, 'aria-hidden': 'true', focusable: 'false' },
    s('ellipse', { class: 'car-shadow', cx: 67, cy: 57, rx: 56, ry: 4.5 }),
    chassis,
    rear.group,
    front.group,
  );
  return { el, wheels: [rear.spin, front.spin] };
}
