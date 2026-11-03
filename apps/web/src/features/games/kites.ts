/**
 * Cometas de Palabras (concepto original de ManiType; antes Globos de Palabras,
 * adaptado para personas con globofobia): cometas de colores suben por el cielo
 * con una palabra cada una. Escribir la palabra la atrapa con un giro suave y
 * unos destellos, sin estallidos ni sacudidas. Si una cometa se aleja por
 * arriba se pierde una vida. Cada oleada trae más cometas, más rápidas y con
 * palabras más largas; las cometas doradas con corazón devuelven una vida.
 * Puntuación compartida en @manitype/core.
 */
import { KITES, comboMultiplier, kiteWordPoints, kitesInWave } from '@manitype/core';
import { BACKSPACE, DELETE_WORD, createInputCapture } from '../../components/typing/inputCapture';
import { h, replace, s } from '../../lib/dom';
import { num } from '../../lib/format';
import { t } from '../../lib/i18n';
import { KeystrokeCounter, type GameContext, type GameInstance, type GameModule } from './types';

const COLORS = ['#ff6b6b', '#fcc419', '#51cf66', '#4dabf7', '#cc5de8', '#ff922b', '#f06595', '#20c997'];
const HEART_COLOR = '#ffc94d';
const SPARKLES = 7;
/** Una cometa corazón cada tantas cometas, si falta alguna vida. */
const HEART_EVERY = 11;
/** Proporción alto/ancho del dibujo (viewBox 100 × 170). */
const KITE_RATIO = 1.7;

interface Kite {
  word: string;
  el: HTMLElement;
  wordEl: HTMLElement;
  letters: HTMLSpanElement[];
  width: number;
  height: number;
  x: number;
  y: number;
  speed: number;
  phase: number;
  typed: number;
  heart: boolean;
  color: string;
}

/** Cometa de rombo con cuatro paños, varillas y cola con lacitos; el color llega por --kite. */
function kiteShape(heart: boolean): SVGSVGElement {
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

const kites: GameModule = {
  create(ctx: GameContext): GameInstance {
    const maxLives = KITES.maxLives;
    let lives = Math.min(maxLives, Number(ctx.config.lives ?? KITES.lives));
    const counter = new KeystrokeCounter();
    const hud = h('div', { class: 'game-hud' });
    const banner = h('div', { class: 'kt-banner', attrs: { 'aria-hidden': 'true' } });
    const live = h('div', { class: 'sr-only', attrs: { 'aria-live': 'polite' } });
    const capture = createInputCapture({ label: t('kites.typeHint'), onKey: (key) => onKey(key) });
    const sky = h(
      'div',
      { class: 'kt-sky', role: 'img', attrs: { 'aria-label': t('kites.sky') } },
      h('div', { class: 'kt-sun', attrs: { 'aria-hidden': 'true' } }),
      ...[0, 1, 2, 3].map((i) => h('div', { class: `kt-cloud kt-cloud-${i}`, attrs: { 'aria-hidden': 'true' } })),
      h('div', { class: 'kt-hills', attrs: { 'aria-hidden': 'true' } }),
      banner,
      capture.el,
    );
    const el = h('div', { class: 'game game-kites' }, hud, sky, live);
    el.addEventListener('mousedown', (e) => (e.preventDefault(), capture.focus()));

    let active: Kite[] = [];
    let target: Kite | null = null;
    let score = 0;
    let wave = 1;
    let spawned = 0;
    let spawnedTotal = 0;
    let caught = 0;
    let combo = 0;
    let spawnTimer = 1.2;
    let width = 0;
    let height = 0;
    let last = 0;
    let frame = 0;
    let bannerTimer = 0;
    let running = false;
    let ended = false;

    const measure = () => {
      width = sky.clientWidth;
      height = sky.clientHeight;
    };
    const observer = new ResizeObserver(measure);

    const renderHud = () => {
      replace(
        hud,
        h('span', null, t('games.score'), h('b', null, num(score))),
        h('span', null, t('games.wave'), h('b', null, String(wave))),
        h('span', { attrs: { 'aria-label': `${t('games.lives')}: ${lives}` } }, t('games.lives'), h('b', { class: 'hearts' }, '♥'.repeat(lives) + '♡'.repeat(Math.max(0, KITES.lives - lives)))),
        h('span', { class: combo >= 2 ? 'kt-combo is-on' : 'kt-combo' }, t('kites.combo'), h('b', null, `×${num(comboMultiplier(combo), 2)}`)),
      );
    };

    const showBanner = (text: string, sub = '') => {
      window.clearTimeout(bannerTimer);
      replace(banner, h('strong', null, text), sub ? h('span', null, sub) : null);
      banner.classList.remove('show');
      void banner.offsetWidth;
      banner.classList.add('show');
      bannerTimer = window.setTimeout(() => banner.classList.remove('show'), 1700);
    };

    /** Palabras más largas en oleadas altas; evita iniciales repetidas en pantalla. */
    const pickWord = () => {
      const maxLength = Math.min(10, 4 + wave);
      const minLength = wave >= 4 ? 4 : 3;
      const pool = ctx.words.filter((w) => w.length >= minLength && w.length <= maxLength);
      const words = pool.length > 10 ? pool : ctx.words;
      const used = new Set(active.map((k) => k.word[0]));
      for (let i = 0; i < 12; i++) {
        const word = words[Math.floor(Math.random() * words.length)]!;
        if (!used.has(word[0])) return word;
      }
      return words[Math.floor(Math.random() * words.length)]!;
    };

    /** Elige la x más alejada de las cometas que aún están abajo. */
    const pickX = (w: number) => {
      const low = active.filter((k) => k.y > height * 0.5);
      let best = width / 2;
      let bestGap = -1;
      for (let i = 0; i < 8; i++) {
        const x = w / 2 + 8 + Math.random() * Math.max(1, width - w - 16);
        const gap = low.length ? Math.min(...low.map((k) => Math.abs(k.x - x) - (k.width + w) / 2)) : width;
        if (gap > bestGap) {
          bestGap = gap;
          best = x;
        }
      }
      return best;
    };

    const spawn = () => {
      const heart = lives < KITES.lives && spawnedTotal > 0 && spawnedTotal % HEART_EVERY === 0;
      const word = pickWord();
      const w = Math.min(150, Math.max(104, word.length * 11.5 + 44));
      const color = heart ? HEART_COLOR : COLORS[spawnedTotal % COLORS.length]!;
      const letters = [...word].map((char) => h('span', null, char));
      const wordEl = h('div', { class: 'kt-word' }, letters);
      const node = h('div', { class: `kt-kite${heart ? ' is-heart' : ''}`, style: { '--kite': color, width: `${w}px` } }, kiteShape(heart), wordEl);
      sky.insertBefore(node, banner);
      active.push({
        word,
        el: node,
        wordEl,
        letters,
        width: w,
        height: w * KITE_RATIO,
        x: pickX(w),
        y: height + 10,
        speed: (34 + wave * 7) * (0.85 + Math.random() * 0.3),
        phase: Math.random() * Math.PI * 2,
        typed: 0,
        heart,
        color,
      });
      spawned++;
      spawnedTotal++;
    };

    const releaseTarget = () => {
      if (!target) return;
      target.typed = 0;
      for (const letter of target.letters) letter.className = '';
      target.el.classList.remove('is-target');
      target = null;
    };

    /** Error: la palabra se balancea con suavidad (sin sacudidas) y se pierde el combo. */
    const miss = () => {
      counter.miss();
      combo = 0;
      if (target) {
        target.wordEl.classList.remove('wiggle');
        void target.wordEl.offsetWidth;
        target.wordEl.classList.add('wiggle');
      }
      renderHud();
    };

    /** Destellos suaves que se alejan despacio y puntos flotantes (sin estallido). */
    const sparkle = (k: Kite, label: string) => {
      const pieces = Array.from({ length: SPARKLES }, (_, i) => {
        const angle = (i / SPARKLES) * Math.PI * 2;
        return h('i', { style: { '--dx': `${Math.cos(angle) * 34}px`, '--dy': `${Math.sin(angle) * 34}px`, color: i % 2 ? '#fff' : k.color } }, '✦');
      });
      const fx = h('div', { class: 'kt-sparkles', style: { left: `${k.x}px`, top: `${k.y + k.width * 0.46}px` }, attrs: { 'aria-hidden': 'true' } }, pieces, h('strong', { class: 'kt-points' }, label));
      sky.insertBefore(fx, banner);
      window.setTimeout(() => fx.remove(), 1100);
    };

    const catchKite = (k: Kite) => {
      const points = kiteWordPoints(k.word, wave, combo);
      score += points;
      combo++;
      caught++;
      counter.words++;
      if (k.heart) lives = Math.min(maxLives, lives + 1);
      sparkle(k, k.heart ? `+${points} ♥` : `+${points}`);
      // Deja de subir y da un giro suave mientras se desvanece en su sitio.
      k.el.classList.add('is-caught');
      window.setTimeout(() => k.el.remove(), 650);
      active = active.filter((x) => x !== k);
      target = null;
      live.textContent = t('kites.caught', { n: caught });
      renderHud();
    };

    function onKey(key: string): void {
      if (!running) return;
      if (key === BACKSPACE || key === DELETE_WORD) return releaseTarget();
      if (key === ' ') return;
      if (!target) {
        // La primera letra fija la cometa visible más alta (la que antes se alejaría) que empieza así.
        target = active.filter((k) => k.word[0] === key && k.y < height - k.width * 0.4).sort((a, b) => a.y - b.y)[0] ?? null;
        if (!target) return miss();
        target.el.classList.add('is-target');
      }
      if (target.word[target.typed] !== key) return miss();
      counter.hit();
      target.letters[target.typed]!.className = 'done';
      target.typed++;
      if (target.typed >= target.word.length) catchKite(target);
    }

    const drift = (k: Kite) => {
      k.el.remove();
      active = active.filter((x) => x !== k);
      if (target === k) target = null;
      lives--;
      combo = 0;
      live.textContent = `${t('games.lives')}: ${lives}`;
      renderHud();
    };

    const step = (time: number) => {
      if (!running) return;
      const dt = Math.min(0.05, Math.max(0, (time - last) / 1000));
      last = time;
      spawnTimer -= dt;
      const waveSize = kitesInWave(wave);
      if (spawned < waveSize && spawnTimer <= 0 && width > 0) {
        spawn();
        spawnTimer = Math.max(0.75, 2.3 - wave * 0.17) * (0.8 + Math.random() * 0.4);
      }
      for (const k of [...active]) {
        k.y -= k.speed * dt;
        // Vuelo de cometa: vaivén amplio y algo de inclinación al viento.
        const sway = Math.sin(time / 900 + k.phase) * 14;
        const tilt = Math.sin(time / 1100 + k.phase) * 7;
        k.el.style.transform = `translate3d(${(k.x - k.width / 2 + sway).toFixed(1)}px, ${k.y.toFixed(1)}px, 0) rotate(${tilt.toFixed(1)}deg)`;
        if (k.y < -k.height) drift(k);
      }
      if (lives <= 0) return end();
      if (spawned >= waveSize && active.length === 0) {
        wave++;
        spawned = 0;
        spawnTimer = 1.6;
        showBanner(t('kites.waveBanner', { n: wave }), t('kites.faster'));
        renderHud();
      }
      frame = requestAnimationFrame(step);
    };

    const end = () => {
      if (ended) return;
      ended = true;
      running = false;
      cancelAnimationFrame(frame);
      ctx.onEnd({
        ...counter.result(score, wave),
        highlight: {
          title: t('kites.caught', { n: caught }),
          detail: t('kites.reachedWave', { n: wave }),
          tone: wave >= 5 ? 'gold' : wave >= 3 ? 'silver' : caught > 0 ? 'bronze' : 'muted',
        },
      });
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
        observer.observe(sky);
        measure();
        renderHud();
        running = true;
        last = performance.now();
        document.addEventListener('visibilitychange', onVisibility);
        showBanner(t('kites.waveBanner', { n: 1 }), t('kites.howTo'));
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

export default kites;
