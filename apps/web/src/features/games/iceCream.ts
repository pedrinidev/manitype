/**
 * Heladería de Palabras (concepto original de ManiType): clientes simpáticos
 * llegan a una heladería al aire libre y piden helados; cada sabor es una
 * palabra. Escribirla sirve esa bola; cuando el pedido está completo el
 * cliente se va contento y deja propina. Si alguien se cansa de esperar, se va
 * y se pierde una estrella de valoración; una racha de 10 bolas recupera una.
 * Diseño sin desencadenantes habituales de fobias (fuego, alturas, encierro,
 * amenazas) ni efectos de alarma. Reglas y puntuación en @manitype/core.
 */
import { ICE_CREAM, comboMultiplier, iceCreamLevel, scoopPoints } from '@manitype/core';
import { BACKSPACE, DELETE_WORD, createInputCapture } from '../../components/typing/inputCapture';
import { h, replace, s } from '../../lib/dom';
import { num } from '../../lib/format';
import { t } from '../../lib/i18n';
import { KeystrokeCounter, type GameContext, type GameInstance, type GameModule } from './types';

const FLAVORS = ['#ff8fab', '#63e6be', '#a9744f', '#fff3bf', '#ffa94d', '#b197fc', '#ffe066', '#99e9f2'];
const BODIES = ['#ffd8a8', '#c5f6fa', '#d3f9d8', '#e5dbff', '#ffdeeb', '#fff3bf', '#d0ebff'];
const SHIRTS = ['#4dabf7', '#ff8787', '#51cf66', '#9775fa', '#ffa94d', '#20c997', '#f06595'];
const ACCESSORIES = ['cap', 'bow', 'glasses', 'beanie', 'none'] as const;
type Accessory = (typeof ACCESSORIES)[number] | 'chef';

interface OrderItem {
  word: string;
  flavor: string;
  el: HTMLElement;
  letters: HTMLSpanElement[];
}

interface Customer {
  slot: number;
  items: OrderItem[];
  current: number;
  typed: number;
  patienceMs: number;
  waitedMs: number;
  el: HTMLElement;
  bubble: HTMLElement;
  bar: HTMLSpanElement;
  scoops: HTMLElement;
  leaving: boolean;
}

const pick = <T>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)]!;

/** Cliente: figura redonda con camiseta, cara expresiva y un complemento. */
function personShape(accessory: Accessory): SVGSVGElement {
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

const iceCream: GameModule = {
  create(ctx: GameContext): GameInstance {
    const basePatience = Number(ctx.config.patienceSeconds ?? 13);
    const counter = new KeystrokeCounter();
    const hud = h('div', { class: 'game-hud' });
    const banner = h('div', { class: 'ic-banner', attrs: { 'aria-hidden': 'true' } });
    const live = h('div', { class: 'sr-only', attrs: { 'aria-live': 'polite' } });
    const capture = createInputCapture({ label: t('icecream.typeHint'), onKey: (key) => onKey(key) });
    const queue = h('div', { class: 'ic-queue' });
    const tubs = FLAVORS.map((flavor) => h('span', { class: 'ic-tub', style: { '--flavor': flavor } }));
    // Heladero tras el mostrador: da un saltito cada vez que sirve una bola.
    const vendor = h('div', { class: 'ic-vendor mood-happy' }, personShape('chef'));
    const scene = h(
      'div',
      { class: 'ic-scene', role: 'img', attrs: { 'aria-label': t('icecream.scene') } },
      h('div', { class: 'ic-sky', attrs: { 'aria-hidden': 'true' } }, h('div', { class: 'ic-sun' }), h('div', { class: 'ic-cloud ic-cloud-0' }), h('div', { class: 'ic-cloud ic-cloud-1' })),
      h(
        'div',
        { class: 'ic-shop', attrs: { 'aria-hidden': 'true' } },
        h('div', { class: 'ic-awning' }),
        h('div', { class: 'ic-sign' }, t('icecream.sign')),
        h('div', { class: 'ic-window' }, vendor, h('div', { class: 'ic-counter' }, h('div', { class: 'ic-tubs' }, tubs))),
      ),
      h('div', { class: 'ic-sidewalk', attrs: { 'aria-hidden': 'true' } }),
      queue,
      banner,
      capture.el,
    );
    const el = h('div', { class: 'game game-icecream' }, hud, scene, live);
    el.addEventListener('mousedown', (e) => (e.preventDefault(), capture.focus()));

    let customers: Customer[] = [];
    let target: Customer | null = null;
    let slotCount = 2;
    let nextArrival: number[] = [];
    let stars: number = ICE_CREAM.stars;
    let served = 0;
    let combo = 0;
    let bestCombo = 0;
    let score = 0;
    let level = 1;
    let width = 0;
    let last = 0;
    let frame = 0;
    let bannerTimer = 0;
    let running = false;
    let ended = false;

    const maxSlots = () => Math.max(2, Math.min(level >= 4 ? 4 : level >= 2 ? 3 : 2, Math.floor(width / 175)));

    const layoutSlots = () => {
      // Nunca menos huecos que el del cliente más a la derecha que sigue esperando.
      const count = Math.max(maxSlots(), ...customers.map((c) => c.slot + 1));
      const now = performance.now();
      while (nextArrival.length < count) nextArrival.push(now + 900 + nextArrival.length * 1400);
      slotCount = count;
      for (const c of customers) c.el.style.left = `${((c.slot + 0.5) / slotCount) * 100}%`;
    };
    const observer = new ResizeObserver(() => {
      width = scene.clientWidth;
      layoutSlots();
    });

    const renderHud = () => {
      replace(
        hud,
        h('span', null, t('icecream.tips'), h('b', null, num(score))),
        h('span', null, t('games.level'), h('b', null, String(level))),
        h('span', { class: combo >= 2 ? 'ic-combo is-on' : 'ic-combo' }, t('icecream.streak'), h('b', null, `×${num(comboMultiplier(combo), 2)}`)),
        h('span', { attrs: { 'aria-label': `${t('icecream.rating')}: ${stars}` } }, t('icecream.rating'), h('b', { class: 'ic-stars' }, '★'.repeat(stars) + '☆'.repeat(ICE_CREAM.stars - stars))),
      );
    };

    const showBanner = (title: string, sub = '', ms = 2000) => {
      window.clearTimeout(bannerTimer);
      replace(banner, h('strong', null, title), sub ? h('span', null, sub) : null);
      banner.classList.remove('show');
      void banner.offsetWidth;
      banner.classList.add('show');
      bannerTimer = window.setTimeout(() => banner.classList.remove('show'), ms);
    };

    /** Texto flotante sobre el cliente (en la cola, para que no se desvanezca con él). */
    const floatText = (c: Customer, text: string, tone = '') => {
      const node = h('strong', { class: `ic-float ${tone}`, style: { left: c.el.style.left } }, text);
      queue.append(node);
      window.setTimeout(() => node.remove(), 1100);
    };

    /** Palabras más largas con el nivel; evita iniciales repetidas en los pedidos activos. */
    const pickWord = (taken: Set<string>) => {
      const maxLength = Math.min(8, 3 + level);
      const pool = ctx.words.filter((w) => w.length >= 3 && w.length <= maxLength);
      const words = pool.length > 10 ? pool : ctx.words;
      for (let i = 0; i < 14; i++) {
        const word = pick(words);
        if (!taken.has(word[0]!)) return word;
      }
      return pick(words);
    };

    const orderSize = () => {
      const r = Math.random();
      if (level >= 5 && r < 0.15) return 3;
      if (level >= 3 && r < 0.4) return 2;
      if (level >= 2 && r < 0.25) return 2;
      return 1;
    };

    const spawn = (slot: number) => {
      const taken = new Set(customers.filter((c) => !c.leaving).map((c) => c.items[c.current]!.word[0]!));
      const items: OrderItem[] = Array.from({ length: orderSize() }, () => {
        const word = pickWord(taken);
        taken.add(word[0]!);
        const letters = [...word].map((char) => h('span', null, char));
        const flavor = pick(FLAVORS);
        return { word, flavor, letters, el: h('div', { class: 'ic-item', style: { '--flavor': flavor } }, h('i', { class: 'ic-dot' }), h('span', { class: 'ic-word' }, letters)) };
      });
      const bar = h('span');
      const scoops = h('div', { class: 'ic-scoops' });
      const bubble = h('div', { class: 'ic-bubble' }, items.map((i) => i.el));
      const node = h(
        'div',
        { class: 'ic-customer is-arriving mood-happy', style: { left: `${((slot + 0.5) / slotCount) * 100}%`, '--body': pick(BODIES), '--shirt': pick(SHIRTS) } },
        bubble,
        h('div', { class: 'ic-person' }, personShape(pick(ACCESSORIES)), h('div', { class: 'ic-cone' }, scoops, h('span', { class: 'ic-cone-base' }))),
        h('div', { class: 'ic-patience' }, bar),
      );
      items[0]!.el.classList.add('is-current');
      queue.append(node);
      const seconds = Math.max(7, basePatience - 0.8 * (level - 1)) + 3 * (items.length - 1);
      customers.push({ slot, items, current: 0, typed: 0, patienceMs: seconds * 1000, waitedMs: 0, el: node, bubble, bar, scoops, leaving: false });
      window.setTimeout(() => node.classList.remove('is-arriving'), 500);
    };

    /** Contento: salta de alegría y se va por la derecha. Cansado: se va despacio por la izquierda. */
    const leave = (c: Customer, happy: boolean) => {
      c.leaving = true;
      if (target === c) target = null;
      c.el.classList.remove('is-target');
      const exitDelay = happy ? 450 : 0;
      window.setTimeout(() => c.el.classList.add('is-leaving', happy ? 'is-happy' : 'is-sad'), exitDelay);
      nextArrival[c.slot] = performance.now() + exitDelay + Math.max(500, 1700 - level * 120) + Math.random() * 700;
      window.setTimeout(() => {
        c.el.remove();
        customers = customers.filter((x) => x !== c);
        layoutSlots();
      }, exitDelay + 950);
    };

    const releaseTarget = () => {
      if (!target) return;
      for (const letter of target.items[target.current]!.letters) letter.className = '';
      target.typed = 0;
      target.el.classList.remove('is-target');
      target = null;
    };

    const miss = () => {
      counter.miss();
      combo = 0;
      if (target) {
        target.bubble.classList.remove('wiggle');
        void target.bubble.offsetWidth;
        target.bubble.classList.add('wiggle');
      }
      renderHud();
    };

    const serveWord = (c: Customer) => {
      const item = c.items[c.current]!;
      const quick = c.waitedMs < c.patienceMs / 2;
      const points = scoopPoints(item.word, level, combo, quick);
      score += points;
      combo++;
      bestCombo = Math.max(bestCombo, combo);
      counter.words++;
      item.el.classList.remove('is-current');
      item.el.classList.add('is-done');
      c.scoops.append(h('span', { class: 'ic-scoop', style: { '--flavor': item.flavor } }));
      vendor.classList.remove('is-serving');
      void vendor.offsetWidth;
      vendor.classList.add('is-serving');
      floatText(c, quick ? `+${points} ${t('icecream.quick')}` : `+${points}`, quick ? 'gold' : '');
      if (combo % ICE_CREAM.starEvery === 0 && stars < ICE_CREAM.stars) {
        stars++;
        floatText(c, `+★ ${t('icecream.starBack')}`, 'star');
      }
      c.typed = 0;
      c.current++;
      if (c.current >= c.items.length) {
        served++;
        live.textContent = t('icecream.served', { n: served });
        c.el.classList.add('is-served');
        leave(c, true);
        const newLevel = iceCreamLevel(served);
        if (newLevel > level) {
          level = newLevel;
          layoutSlots();
          showBanner(t('icecream.levelBanner', { n: level }), t('icecream.rush'));
        }
      } else {
        c.items[c.current]!.el.classList.add('is-current');
        target = null;
        c.el.classList.remove('is-target');
      }
      renderHud();
    };

    function onKey(key: string): void {
      if (!running || stars <= 0) return;
      if (key === BACKSPACE || key === DELETE_WORD) return releaseTarget();
      if (key === ' ') return;
      if (!target) {
        // La primera letra elige al cliente que más tiempo lleva esperando con ese sabor.
        target = customers
          .filter((c) => !c.leaving && !c.el.classList.contains('is-arriving') && c.items[c.current]!.word[0] === key)
          .sort((a, b) => b.waitedMs / b.patienceMs - a.waitedMs / a.patienceMs)[0] ?? null;
        if (!target) return miss();
        target.el.classList.add('is-target');
      }
      const item = target.items[target.current]!;
      if (item.word[target.typed] !== key) return miss();
      counter.hit();
      item.letters[target.typed]!.className = 'done';
      target.typed++;
      if (target.typed >= item.word.length) serveWord(target);
    }

    const finish = () => {
      if (ended) return;
      ended = true;
      running = false;
      cancelAnimationFrame(frame);
      ctx.onEnd({
        ...counter.result(score, level),
        highlight: {
          title: t('icecream.served', { n: served }),
          detail: t('icecream.summary', { level, combo: bestCombo }),
          tone: served >= 30 ? 'gold' : served >= 15 ? 'silver' : served >= 5 ? 'bronze' : 'muted',
        },
      });
    };

    const step = (time: number) => {
      if (!running) return;
      const dt = Math.min(100, Math.max(0, time - last));
      last = time;
      const now = performance.now();
      for (let slot = 0; slot < slotCount && stars > 0; slot++) {
        const busy = customers.some((c) => c.slot === slot);
        if (!busy && now >= (nextArrival[slot] ?? 0)) spawn(slot);
      }
      for (const c of customers) {
        // Con la tienda cerrando, nadie más espera ni se marcha.
        if (c.leaving || stars <= 0) continue;
        c.waitedMs += dt;
        const left = Math.max(0, 1 - c.waitedMs / c.patienceMs);
        c.bar.style.width = `${(left * 100).toFixed(1)}%`;
        // De verde a ámbar: sin rojos ni parpadeos.
        c.bar.style.background = `hsl(${Math.round(40 + 90 * left)} 65% 48%)`;
        c.el.classList.toggle('mood-happy', left > 0.5);
        c.el.classList.toggle('mood-neutral', left <= 0.5 && left > 0.2);
        c.el.classList.toggle('mood-waiting', left <= 0.2);
        if (left <= 0) {
          stars--;
          combo = 0;
          floatText(c, t('icecream.leftWaiting'), 'soft');
          leave(c, false);
          renderHud();
          if (stars <= 0) {
            showBanner(t('icecream.closing'), t('icecream.served', { n: served }), 1600);
            window.setTimeout(finish, 1300);
          }
        }
      }
      frame = requestAnimationFrame(step);
    };

    const onVisibility = () => {
      if (document.hidden && running) {
        running = false;
        cancelAnimationFrame(frame);
      } else if (!document.hidden && !running && !ended && last > 0) {
        running = true;
        last = performance.now();
        frame = requestAnimationFrame(step);
      }
    };

    return {
      el,
      start() {
        width = scene.clientWidth;
        observer.observe(scene);
        layoutSlots();
        renderHud();
        running = true;
        last = performance.now();
        document.addEventListener('visibilitychange', onVisibility);
        showBanner(t('icecream.open'), t('icecream.howTo'), 2600);
        capture.focus();
        frame = requestAnimationFrame(step);
      },
      destroy() {
        running = false;
        ended = true;
        cancelAnimationFrame(frame);
        window.clearTimeout(bannerTimer);
        observer.disconnect();
        document.removeEventListener('visibilitychange', onVisibility);
      },
    };
  },
};

export default iceCream;
