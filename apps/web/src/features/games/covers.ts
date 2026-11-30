/**
 * Portadas ilustradas de los juegos (tarjetas de Juegos, portada de inicio y
 * pantalla de inicio de cada juego). Usan el mismo arte que el juego, dibujado
 * en SVG y CSS: no hay archivos de imagen, así que se ven igual en cualquier
 * ruta o subcarpeta donde se publique, respetan el tema y no dependen de que
 * cargue nada. Cada una enseña la mecánica con una palabra a medio escribir.
 * Al pasar el ratón (o el foco) por la tarjeta, la escena se anima.
 */
import { createCar } from '../../components/race/car';
import { icon } from '../../components/icons';
import { h } from '../../lib/dom';
import { t } from '../../lib/i18n';
import { kiteShape, personShape, type Accessory } from './art';
import { GAME_ICONS } from './registry';

/** tile: tarjeta de Juegos · hero: pantalla de inicio del juego · mini: portada de inicio. */
export type CoverSize = 'tile' | 'hero' | 'mini';

const TUB_FLAVORS = ['#ff8fab', '#63e6be', '#a9744f', '#fff3bf', '#ffa94d', '#b197fc', '#ffe066'];

/** Palabra con las primeras letras ya escritas y el cursor detrás. */
function typedWord(word: string, typed: number, className: string): HTMLElement {
  return h('span', { class: className }, h('span', { class: 'cv-done' }, word.slice(0, typed)), h('i', { class: 'cv-caret' }), word.slice(typed));
}

function rallyCover(): HTMLElement {
  const car = (number: number, color: string, className: string) =>
    h('div', { class: `cv-car ${className}`, style: { '--car': color } }, h('span', { class: 'cv-speed' }), createCar(number).el);
  const phrase = t('covers.rally');
  return h(
    'div',
    { class: 'cv-scene cv-rally' },
    h('div', { class: 'cv-stands' }, h('div', { class: 'cv-bunting' }, Array.from({ length: 40 }, () => h('i')))),
    h(
      'div',
      { class: 'cv-road' },
      h('div', { class: 'cv-finish' }),
      h('div', { class: 'cv-lane' }, car(2, '#3b82f6', 'cv-car-rival')),
      h('div', { class: 'cv-lane' }, car(1, 'var(--accent)', 'cv-car-me')),
    ),
    h('div', { class: 'cv-strip' }, typedWord(phrase, Math.ceil(phrase.length * 0.55), 'cv-type')),
  );
}

function kitesCover(): HTMLElement {
  const kite = (word: string, color: string, className: string, typed = 0) =>
    h('div', { class: `cv-kite ${className}`, style: { '--kite': color } }, kiteShape(false), typedWord(word, typed, 'cv-kite-word'));
  return h(
    'div',
    { class: 'cv-scene cv-kites' },
    h('div', { class: 'cv-sun' }),
    h('div', { class: 'cv-cloud cv-cloud-a' }),
    h('div', { class: 'cv-cloud cv-cloud-b' }),
    h('div', { class: 'cv-hills' }),
    kite(t('covers.kite1'), '#ff6b6b', 'cv-kite-a', 2),
    kite(t('covers.kite2'), '#4dabf7', 'cv-kite-b'),
    kite(t('covers.kite3'), '#51cf66', 'cv-kite-c'),
    h('span', { class: 'cv-sparkle cv-sparkle-a' }, '✦'),
    h('span', { class: 'cv-sparkle cv-sparkle-b' }, '✦'),
  );
}

function iceCreamCover(): HTMLElement {
  const customer = (accessory: Accessory, body: string, shirt: string, flavor: string, word: string, typed: number, scoops: string[], className: string) =>
    h(
      'div',
      { class: `cv-customer mood-happy ${className}`, style: { '--body': body, '--shirt': shirt } },
      h('span', { class: 'cv-bubble' }, h('i', { class: 'cv-dot', style: { '--flavor': flavor } }), typedWord(word, typed, 'cv-order')),
      h(
        'div',
        { class: 'cv-person' },
        personShape(accessory),
        scoops.length
          ? h('div', { class: 'cv-cone' }, h('div', { class: 'cv-scoops' }, scoops.map((f) => h('span', { class: 'cv-scoop', style: { '--flavor': f } }))), h('span', { class: 'cv-cone-base' }))
          : null,
      ),
    );
  return h(
    'div',
    { class: 'cv-scene cv-icecream' },
    h('div', { class: 'cv-awning' }),
    h('div', { class: 'cv-sign' }, t('icecream.sign')),
    h('div', { class: 'cv-window' }, h('div', { class: 'cv-tubs' }, TUB_FLAVORS.map((flavor) => h('span', { class: 'cv-tub', style: { '--flavor': flavor } })))),
    h('div', { class: 'cv-sidewalk' }),
    customer('cap', '#ffd8a8', '#4dabf7', '#63e6be', t('covers.order1'), 2, ['#ff8fab', '#63e6be'], 'cv-customer-a'),
    customer('bow', '#ffdeeb', '#9775fa', '#ffe066', t('covers.order2'), 0, [], 'cv-customer-b'),
  );
}

const COVERS: Record<string, () => HTMLElement> = {
  'typing-rally': rallyCover,
  'word-kites': kitesCover,
  'ice-cream-shop': iceCreamCover,
};

/** Portada decorativa de un juego; un juego sin ilustración propia muestra su icono. */
export function gameCover(slug: string, size: CoverSize = 'tile'): HTMLElement {
  const scene = COVERS[slug]?.() ?? h('div', { class: 'cv-scene cv-fallback' }, icon(GAME_ICONS[slug] ?? 'gamepad', size === 'mini' ? 32 : 44));
  return h('div', { class: `game-cover game-cover-${size}`, attrs: { 'aria-hidden': 'true' } }, scene);
}
