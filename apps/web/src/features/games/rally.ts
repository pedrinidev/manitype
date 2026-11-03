/**
 * Typing Rally (concepto original de ManiType): carrera de coches contra tres
 * rivales controlados por el juego. El coche del jugador solo avanza con
 * caracteres correctos (hay que corregir los errores para seguir). Los rivales
 * corren al ritmo del nivel con variaciones y pequeños tropiezos humanos.
 * El jugador elige nivel (1–10) y distancia antes de salir; al ganar se le
 * propone el nivel siguiente y al quedar último, el anterior (@manitype/core).
 */
import {
  RALLY, clampRallyLevel, generateText, isRallyDistance, levelMultiplier, nextRallyLevel, randomSeed, rallyRivalWpm, rallyScore, replay,
  type RallyDistance,
} from '@manitype/core';
import { RACER_COLORS, RaceTrack } from '../../components/race/RaceTrack';
import { TypingBox } from '../../components/typing/TypingBox';
import { radioKeys, segmented } from '../../components/ui';
import { h, replace } from '../../lib/dom';
import { num } from '../../lib/format';
import { t, type MessageKey } from '../../lib/i18n';
import { readJson, writeJson } from '../../lib/storage';
import { textsApi } from '../../services/api';
import { getState } from '../../app/store';
import type { GameContext, GameInstance, GameModule, GameResult, GameSetup } from './types';

const LEVEL_KEY = 'mt.rally.level';
const DISTANCE_KEY = 'mt.rally.distance';
const LIGHT_STEP_MS = 800;
const MAX_PHRASES = 8;
const DISTANCES: RallyDistance[] = ['short', 'medium', 'long'];

const savedLevel = () => clampRallyLevel(readJson<number>(LEVEL_KEY, 1));
const savedDistance = (): RallyDistance => {
  const value = readJson<string>(DISTANCE_KEY, 'medium');
  return isRallyDistance(value) ? value : 'medium';
};
const tierName = (level: number) => t(`rally.tier${level}` as MessageKey);
const paceRange = (level: number) => {
  const speeds = rallyRivalWpm(level);
  return `${Math.min(...speeds)}–${Math.max(...speeds)}`;
};

/** Selector de nivel (1–10, de verde a rojo) y distancia de la carrera. */
function rallySetup(): GameSetup {
  let level = savedLevel();
  let distance = savedDistance();
  const info = h('p', { class: 'rally-level-info' });
  const renderInfo = () =>
    replace(
      info,
      h('strong', null, `${t('games.level')} ${level} · ${tierName(level)}`),
      ` — ${t('rally.levelInfo', { pace: paceRange(level), mult: num(levelMultiplier(level), 2) })}`,
    );
  const buttons = Array.from({ length: RALLY.maxLevel }, (_, i) => {
    const n = i + 1;
    return h(
      'button',
      {
        type: 'button',
        class: 'rally-level',
        role: 'radio',
        style: { '--tier': String(i) },
        attrs: { 'aria-checked': String(n === level), 'aria-label': `${t('games.level')} ${n}: ${tierName(n)}, ${paceRange(n)} ${t('common.wpm')}` },
        onClick: () => {
          level = n;
          for (const [j, b] of buttons.entries()) b.setAttribute('aria-checked', String(j + 1 === level));
          renderInfo();
        },
      },
      h('strong', null, String(n)),
      h('small', null, paceRange(n)),
    );
  });
  renderInfo();
  const el = h(
    'div',
    { class: 'game-setup rally-setup' },
    h('span', { class: 'label' }, t('rally.chooseLevel')),
    radioKeys(h('div', { class: 'rally-levels', role: 'radiogroup', attrs: { 'aria-label': t('rally.chooseLevel') } }, buttons)),
    info,
    h('span', { class: 'label' }, t('rally.distance')),
    segmented('distance', DISTANCES.map((d) => ({ value: d, label: t(`rally.distances.${d}` as MessageKey) })), distance, (v) => (distance = v), t('rally.distance')),
  );
  return {
    el,
    values: () => {
      writeJson(LEVEL_KEY, level);
      writeJson(DISTANCE_KEY, distance);
      return { level, distance };
    },
  };
}

interface Rival {
  id: string;
  name: string;
  cps: number;
  chars: number;
  phase: number;
  stumbleUntil: number;
  finishedAt: number | null;
}

/** Frases reales hasta cubrir la distancia; si no hay conexión, palabras generadas en local. */
async function raceText(ctx: GameContext, distance: RallyDistance): Promise<string> {
  const minLength = RALLY.distances[distance];
  try {
    const { texts } = await textsApi.random(ctx.language, 'phrase', MAX_PHRASES);
    let text = '';
    for (const phrase of texts) {
      text = text ? `${text} ${phrase.content}` : phrase.content;
      if (text.length >= minLength) break;
    }
    if (text.length >= 40) return text;
  } catch {
    /* sin conexión: texto local */
  }
  return generateText({ mode: 'words', language: ctx.language, wordCount: Math.round(minLength / 6) }, randomSeed());
}

/** Barajado de Fisher-Yates (los rivales cambian de carril en cada carrera). */
function shuffle<T>(items: T[]): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [items[i], items[j]] = [items[j]!, items[i]!];
  }
  return items;
}

const rally: GameModule = {
  setup: rallySetup,
  create(ctx: GameContext): GameInstance {
    const level = clampRallyLevel(Number(ctx.config.level ?? savedLevel()));
    const distance = isRallyDistance(ctx.config.distance) ? ctx.config.distance : savedDistance();
    const graceMs = Number(ctx.config.finishGraceSeconds ?? 15) * 1000;
    const names = [t('rally.rival1'), t('rally.rival2'), t('rally.rival3')];
    const speeds = shuffle(rallyRivalWpm(level));
    const rivals: Rival[] = speeds.map((wpm, i) => ({
      id: `rival-${i}`,
      name: names[i]!,
      // Compensa los tropiezos para que la media real se acerque al WPM del nivel.
      cps: ((wpm * 5) / 60) * 1.05,
      chars: 0,
      phase: Math.random() * Math.PI * 2,
      stumbleUntil: 0,
      finishedAt: null,
    }));

    const track = new RaceTrack(t('rally.track'));
    track.setRacers([
      ...rivals.map((r, i) => ({ id: r.id, name: r.name, color: RACER_COLORS[i]! })),
      { id: 'me', name: getState().user?.username ?? t('races.you'), color: 'var(--accent)', isMe: true },
    ]);
    const hud = h('div', { class: 'game-hud' });
    const stage = h('div', { class: 'rally-stage' }, h('p', { class: 'muted' }, t('test.loadingText')));
    const el = h('div', { class: 'game game-rally' }, hud, track.el, stage);

    let text = '';
    let box: TypingBox | null = null;
    let goAt = 0;
    let last = 0;
    let arrivals = 0;
    let myPlace: number | null = null;
    let hudAt = 0;
    let graceStart = 0;
    let frame = 0;
    let lightTimer = 0;
    let endTimer = 0;
    let finished = false;
    let destroyed = false;

    /** Puesto en vivo: rivales ya llegados o por delante de tu coche. */
    const livePlace = () => myPlace ?? 1 + rivals.filter((r) => r.finishedAt !== null || r.chars > (box?.position ?? 0)).length;
    const renderHud = () => {
      const graceLeft = graceStart && !finished ? Math.max(0, Math.ceil((graceMs - (performance.now() - graceStart)) / 1000)) : null;
      replace(
        hud,
        h('span', null, t('games.level'), h('b', null, String(level))),
        h('span', null, t('rally.place'), h('b', null, `${livePlace()}/${RALLY.rivals + 1}`)),
        h('span', null, t('rally.rivalsPace'), h('b', null, `${Math.min(...speeds)}–${Math.max(...speeds)} ${t('common.wpm')}`)),
        graceLeft !== null ? h('span', { class: 'danger-text' }, t('rally.closing'), h('b', null, `${graceLeft}s`)) : null,
      );
    };

    const step = (time: number) => {
      if (destroyed) return;
      const now = performance.now();
      const dt = Math.min(0.1, Math.max(0, (time - last) / 1000));
      last = time;
      for (const rival of rivals) {
        if (rival.finishedAt !== null) continue;
        // Ritmo ondulante (±12 %) y tropiezos ocasionales de medio segundo, como al corregir un error.
        if (now > rival.stumbleUntil && Math.random() < 0.08 * dt) rival.stumbleUntil = now + 350 + Math.random() * 450;
        if (now < rival.stumbleUntil) continue;
        const wave = 1 + 0.12 * Math.sin((now - goAt) / 900 + rival.phase);
        rival.chars = Math.min(text.length, rival.chars + rival.cps * wave * dt);
        track.update(rival.id, { progress: rival.chars / text.length });
        if (rival.chars >= text.length) {
          rival.finishedAt = now - goAt;
          track.update(rival.id, { position: ++arrivals });
        }
      }
      if (!finished) {
        if (box) track.update('me', { progress: box.position / Math.max(1, box.length) });
        if (!graceStart && rivals.every((r) => r.finishedAt !== null)) graceStart = now;
        if (graceStart && now - graceStart >= graceMs) box?.stop();
        if (now - hudAt > 250) {
          hudAt = now;
          renderHud();
        }
      }
      frame = requestAnimationFrame(step);
    };

    const end = (log: Parameters<typeof replay>[1], completed: boolean) => {
      if (finished) return;
      finished = true;
      const position = completed ? ++arrivals : RALLY.rivals + 1;
      myPlace = position;
      track.update('me', completed ? { position, progress: 1 } : { out: true });
      renderHud();
      const { metrics } = replay(text, log, { stopOnError: true });
      const next = nextRallyLevel(level, position);
      writeJson(LEVEL_KEY, next);
      const typedWords = text.slice(0, metrics.correctChars).split(' ').length;
      const result: GameResult = {
        score: rallyScore(metrics.correctChars, metrics.accuracy, position, level),
        durationMs: Math.max(1000, metrics.elapsedMs),
        wordsTyped: metrics.correctChars === 0 ? 0 : completed ? typedWords : typedWords - 1,
        charsTyped: metrics.correctChars,
        wpm: metrics.wpm,
        accuracy: metrics.accuracy,
        levelReached: level,
        highlight: {
          title: completed ? t('rally.finishedPlace', { n: position }) : t('rally.notFinished'),
          detail: next > level ? t('rally.levelUp', { n: next }) : next < level ? t('rally.levelDown', { n: next }) : t('rally.levelSame', { n: level }),
          tone: !completed ? 'muted' : position === 1 ? 'gold' : position === 2 ? 'silver' : position === 3 ? 'bronze' : 'muted',
        },
      };
      // Deja ver la llegada (los rivales siguen corriendo) antes de mostrar el resultado.
      endTimer = window.setTimeout(() => !destroyed && ctx.onEnd(result), 1600);
    };

    const go = () => {
      goAt = performance.now();
      last = 0;
      box = new TypingBox({
        text,
        stopOnError: true,
        lines: 2,
        caretStyle: getState().prefs.caretStyle,
        sound: getState().prefs.soundEnabled,
        onFinish: (finish) => end(finish.log, finish.session.finished),
      });
      replace(stage, box.el);
      renderHud();
      frame = requestAnimationFrame((time) => {
        last = time;
        step(time);
      });
    };

    const countdown = (light: number) => {
      track.setLights(light);
      if (light >= 4) return go();
      lightTimer = window.setTimeout(() => countdown(light + 1), LIGHT_STEP_MS);
    };

    return {
      el,
      start() {
        renderHud();
        void raceText(ctx, distance).then((loaded) => {
          if (destroyed) return;
          text = loaded;
          replace(stage, h('p', { class: 'race-preview' }, text), h('p', { class: 'muted center' }, t('rally.getReady')));
          countdown(1);
        });
      },
      destroy() {
        destroyed = true;
        cancelAnimationFrame(frame);
        window.clearTimeout(lightTimer);
        window.clearTimeout(endTimer);
        box?.destroy();
        track.destroy();
      },
    };
  },
};

export default rally;
