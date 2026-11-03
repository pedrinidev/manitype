/** Contenedor genérico de juegos: pantalla de inicio, partida, resultado y ranking. */
import { WORDLISTS } from '@manitype/core';
import { saveGuestGame } from '../../app/guestData';
import { navigate, type PageFactory } from '../../app/router';
import { getState, refreshUser } from '../../app/store';
import { icon } from '../../components/icons';
import { emptyState, errorState, loadInto, spinner } from '../../components/ui';
import { h, replace } from '../../lib/dom';
import { flag, num } from '../../lib/format';
import { describeError } from '../../components/ui';
import { pick, t } from '../../lib/i18n';
import { gamesApi } from '../../services/api';
import type { GameInfo, GameSubmitOutcome } from '../../services/types';
import { GAME_ICONS, GAME_REGISTRY } from './registry';
import type { GameInstance, GameResult, GameSetup } from './types';

const GamePage: PageFactory = async ({ params }) => {
  const slug = params.slug ?? '';
  const root = h('section', { class: 'container game-page' });
  const loader = GAME_REGISTRY[slug];
  let game: GameInfo | undefined;
  try {
    game = (await gamesApi.list()).games.find((g) => g.slug === slug);
  } catch (error) {
    root.append(errorState(error, () => navigate(location.pathname)));
    return { el: root };
  }
  if (!game || !loader) {
    root.append(emptyState(t('games.disabled'), h('a', { class: 'btn', href: '/games' }, t('common.back'))));
    return { el: root };
  }
  const module = (await loader()).default;
  const info = game;
  const stage = h('div', { class: 'game-stage' });
  const board = h('div', { class: 'card game-board' });
  let instance: GameInstance | null = null;
  let setup: GameSetup | null = null;
  let startListener: ((e: KeyboardEvent) => void) | null = null;
  const removeStartListener = () => {
    if (startListener) document.removeEventListener('keydown', startListener);
    startListener = null;
  };
  const language = getState().prefs.exerciseLanguage;
  const words = WORDLISTS[language].slice(0, 320);

  const loadBoard = () =>
    loadInto(board, () => gamesApi.leaderboard(slug), ({ leaderboard }) => [
      h('h2', null, icon('trophy', 18), t('games.leaderboard')),
      leaderboard.entries.length
        ? h('ol', { class: 'podium-list' }, leaderboard.entries.slice(0, 10).map((entry, i) => h('li', null, h('span', { class: 'podium-rank' }, String(i + 1)), h('span', null, entry.username), h('span', { class: 'faint' }, flag(entry.country)), h('strong', { class: 'podium-value' }, num(entry.score)))))
        : h('p', { class: 'muted' }, t('compete.empty')),
    ]);

  const showStart = () => {
    instance?.destroy();
    const startButton = h('button', { class: 'btn btn-lg', onClick: play, attrs: { 'data-autofocus': '' } }, icon('play', 18), t('games.play'));
    setup = module.setup?.(info.config) ?? null;
    replace(
      stage,
      h(
        'div',
        { class: 'game-start' },
        setup ? null : h('div', { class: 'game-art big', attrs: { 'aria-hidden': 'true' } }, icon(GAME_ICONS[slug] ?? 'gamepad', 64)),
        h('p', { class: 'muted' }, pick(info.description)),
        setup?.el ?? null,
        startButton,
        h('p', { class: 'faint' }, window.matchMedia?.('(pointer: coarse)').matches ? t('games.startHintTouch') : setup ? t('games.startHintEnter') : t('games.startHint')),
      ),
    );
    removeStartListener();
    startListener = (e: KeyboardEvent) => {
      // Con opciones en pantalla, solo Intro empieza (las teclas sirven para elegirlas).
      const starts = setup ? e.key === 'Enter' && !(e.target instanceof HTMLButtonElement) : e.key.length === 1 || e.key === 'Enter';
      if (starts) {
        e.preventDefault();
        play();
      }
    };
    document.addEventListener('keydown', startListener);
    requestAnimationFrame(() => startButton.focus());
  };

  const showEnd = async (result: GameResult) => {
    // La partida terminó: se detienen sus bucles de animación y observadores.
    instance?.destroy();
    instance = null;
    replace(stage, spinner(t('results.saving')));
    let outcome: GameSubmitOutcome | null = null;
    let isRecord: boolean;
    let previousBest: number | null;
    let error: string | null = null;
    const { highlight, ...payload } = result;
    if (getState().user) {
      try {
        outcome = await gamesApi.submit(slug, { language, ...payload });
        isRecord = outcome.isRecord;
        previousBest = outcome.previousBest;
        void refreshUser();
        void loadBoard();
      } catch (e) {
        error = describeError(e);
        isRecord = false;
        previousBest = null;
      }
    } else {
      ({ isRecord, previousBest } = saveGuestGame(slug, result.score));
    }
    replace(
      stage,
      h(
        'div',
        { class: 'game-over card' },
        h('h2', null, t('games.gameOver')),
        highlight
          ? h('div', { class: `game-highlight tone-${highlight.tone ?? 'muted'}` }, icon(highlight.tone === 'muted' ? 'flag' : 'trophy', 22), h('strong', null, highlight.title), highlight.detail ? h('span', null, highlight.detail) : null)
          : null,
        h('strong', { class: 'result-wpm' }, num(result.score)),
        h('span', { class: 'faint' }, t('games.points')),
        isRecord ? h('span', { class: 'badge badge-warning' }, icon('star', 14), t('games.newRecord')) : previousBest !== null ? h('span', { class: 'badge' }, t('games.best', { score: num(previousBest) })) : null,
        h('p', { class: 'muted' }, t('games.stats', { words: result.wordsTyped, wpm: num(result.wpm), acc: num(result.accuracy) })),
        error ? h('p', { class: 'notice notice-danger' }, error) : null,
        outcome && outcome.progress.xpAwarded > 0 ? h('span', { class: 'badge badge-accent' }, `+${outcome.progress.xpAwarded} ${t('common.xp')}`) : null,
        outcome?.progress.achievements.length ? h('div', { class: 'achievement-unlocks' }, outcome.progress.achievements.map((a) => h('div', { class: 'unlock' }, h('span', { class: 'unlock-icon' }, icon(a.icon, 22)), h('strong', null, pick(a.name))))) : null,
        getState().user ? null : h('p', { class: 'notice' }, t('results.saveCta')),
        h('div', { class: 'row' }, h('button', { class: 'btn', onClick: module.setup ? showStart : play, attrs: { 'data-autofocus': '' } }, icon('restart', 16), t('games.playAgain')), h('a', { class: 'btn btn-ghost', href: '/games' }, t('common.back'))),
      ),
    );
    stage.querySelector<HTMLElement>('[data-autofocus]')?.focus();
  };

  function play(): void {
    removeStartListener();
    instance?.destroy();
    const config = { ...info.config, ...(setup?.values() ?? {}) };
    instance = module.create({ language, words, config, onEnd: (result) => void showEnd(result) });
    replace(stage, instance.el);
    instance.start();
  }

  root.append(
    h('nav', { class: 'breadcrumb' }, h('a', { href: '/games' }, icon('arrowLeft', 16), t('games.title'))),
    h('h1', null, pick(info.name)),
    h('div', { class: 'game-layout' }, stage, board),
  );
  showStart();
  void loadBoard();
  return {
    el: root,
    title: pick(info.name),
    destroy: () => {
      removeStartListener();
      instance?.destroy();
    },
  };
};

export default GamePage;
