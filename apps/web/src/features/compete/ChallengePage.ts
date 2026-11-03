/** Participación en un desafío: mismo texto para todos, objetivo y XP extra. */
import { saveGuestChallenge } from '../../app/guestData';
import { navigate, type PageFactory } from '../../app/router';
import { getState } from '../../app/store';
import { icon } from '../../components/icons';
import { Keyboard } from '../../components/typing/Keyboard';
import { TypingBox } from '../../components/typing/TypingBox';
import { emptyState, errorState, spinner } from '../../components/ui';
import { h, replace } from '../../lib/dom';
import { errorMessage, t, type MessageKey } from '../../lib/i18n';
import { competeApi } from '../../services/api';
import type { Challenge } from '../../services/types';
import { completeRun, prepareRun } from '../shared/runner';
import { resultView } from '../shared/ResultView';

const ChallengePage: PageFactory = async ({ params }) => {
  const root = h('section', { class: 'container challenge-page' });
  let challenge: Challenge;
  try {
    challenge = (await competeApi.challenge(params.id ?? '')).challenge;
  } catch (error) {
    root.append(errorState(error, () => navigate(location.pathname)));
    return { el: root };
  }
  if (new Date(challenge.endsAt).getTime() <= Date.now()) {
    root.append(emptyState(errorMessage('challenge_closed'), h('a', { class: 'btn', href: '/compete?tab=challenges' }, t('compete.tabs.challenges'))));
    return { el: root, title: challenge.title };
  }
  const stage = h('div');
  const keyboardSlot = h('div', { class: 'keyboard-slot' });
  let box: TypingBox | null = null;
  let runId = 0;

  async function start(): Promise<void> {
    const id = ++runId;
    box?.destroy();
    replace(stage, spinner(t('test.loadingText')));
    try {
      // Invitados: mismo texto, escrito y medido en el navegador (sin ranking ni XP).
      const guest = !getState().user;
      const prepared = await prepareRun({
        kind: 'challenge',
        challengeId: challenge.id,
        language: challenge.language,
        ...(guest ? { fixedText: challenge.text, durationSeconds: challenge.durationSeconds, mode: challenge.mode } : {}),
      });
      if (id !== runId) return;
      const prefs = getState().prefs;
      const keyboard = prefs.showKeyboard ? new Keyboard(prefs.keyboardLayout) : null;
      replace(keyboardSlot, keyboard?.el ?? null);
      keyboardSlot.hidden = !keyboard;
      box = new TypingBox({
        text: prepared.text,
        timeLimitMs: (prepared.durationSeconds ?? challenge.durationSeconds) * 1000,
        caretStyle: prefs.caretStyle,
        sound: prefs.soundEnabled,
        keyboard,
        onRestart: () => void start(),
        onFinish: async (finish) => {
          keyboardSlot.hidden = true;
          replace(stage, spinner(t('results.saving')));
          const outcome = await completeRun(prepared, finish);
          if (id !== runId) return;
          const c = outcome.server?.challenge;
          const extra = guest && !outcome.error
            ? guestOutcome(outcome.metrics.score, outcome.metrics.wpm, outcome.metrics.accuracy)
            : c
            ? h(
                'div',
                { class: `card challenge-outcome ${c.goalMet ? 'passed' : ''}` },
                h('h2', null, c.goalMet ? [icon('medal', 20), ' ', t('compete.completed')] : t('compete.goal', { wpm: challenge.goalWpm, acc: challenge.goalAccuracy })),
                h('p', null, t('compete.bestScore', { score: c.bestScore })),
                c.newlyCompleted ? h('span', { class: 'badge badge-accent' }, `+${c.xpReward} ${t('common.xp')}`) : null,
              )
            : null;
          replace(stage, resultView(outcome, { extra, onRetry: () => void start(), onNext: () => navigate('/compete?tab=challenges'), nextLabel: t('nav.compete') }));
        },
      });
      replace(stage, box.el);
    } catch (error) {
      replace(stage, errorState(error, () => void start()));
    }
  }

  function guestOutcome(score: number, wpm: number, accuracy: number): HTMLElement {
    const goalMet = wpm >= challenge.goalWpm && accuracy >= challenge.goalAccuracy;
    const record = saveGuestChallenge(challenge.id, score, wpm, goalMet);
    return h(
      'div',
      { class: `card challenge-outcome ${goalMet ? 'passed' : ''}` },
      h('h2', null, goalMet ? [icon('medal', 20), ' ', t('compete.completed')] : t('compete.goal', { wpm: challenge.goalWpm, acc: challenge.goalAccuracy })),
      h('p', null, t('compete.bestScore', { score: record.bestScore })),
      h('p', { class: 'muted' }, t('compete.guestOutcome'), ' ', h('a', { href: '/register' }, t('compete.joinRanking'))),
    );
  }

  root.append(
    h('nav', { class: 'breadcrumb' }, h('a', { href: '/compete?tab=challenges' }, icon('arrowLeft', 16), t('compete.tabs.challenges'))),
    h('header', { class: 'row-between' }, h('div', null, h('span', { class: 'badge badge-accent' }, t(`compete.period_${challenge.period}` as MessageKey)), h('h1', null, challenge.title)), h('p', { class: 'muted' }, icon('target', 14), ' ', t('compete.goal', { wpm: challenge.goalWpm, acc: challenge.goalAccuracy }))),
    stage,
    keyboardSlot,
  );
  void start();
  return {
    el: root,
    title: challenge.title,
    destroy: () => {
      runId++;
      box?.destroy();
    },
  };
};

export default ChallengePage;
