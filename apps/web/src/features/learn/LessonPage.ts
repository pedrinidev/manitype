/** Lección: objetivo, instrucciones, teclado con dedos, ejercicios, evaluación y recomendación. */
import { evaluateLesson, fingerFor, type LayoutId } from '@manitype/core';
import { guestLessons, saveGuestLesson } from '../../app/guestData';
import { navigate, type PageFactory } from '../../app/router';
import { getState } from '../../app/store';
import { icon } from '../../components/icons';
import { Keyboard, fingerLegend } from '../../components/typing/Keyboard';
import { TypingBox } from '../../components/typing/TypingBox';
import { errorState, spinner, stars } from '../../components/ui';
import { h, replace } from '../../lib/dom';
import { t, type MessageKey } from '../../lib/i18n';
import { academyApi } from '../../services/api';
import type { LessonDetail, LessonOutcome } from '../../services/types';
import { completeRun, prepareRun } from '../shared/runner';
import { resultView } from '../shared/ResultView';

function exerciseStars(lesson: LessonDetail): Record<string, number> {
  return getState().user ? (lesson.progress?.exerciseStars ?? {}) : (guestLessons()[lesson.id]?.exerciseStars ?? {});
}

function keyChips(keys: string, layout: LayoutId): HTMLElement {
  return h(
    'div',
    { class: 'key-chips' },
    [...new Set([...keys])].map((key) => {
      const finger = fingerFor(layout, key);
      return h('span', { class: `key-chip f-${finger ?? 'th'}` }, h('kbd', null, key === ' ' ? '␣' : key.toUpperCase()), finger ? t(`learn.fingers.${finger}` as MessageKey) : '');
    }),
  );
}

const LessonPage: PageFactory = async ({ params }) => {
  const id = Number(params.id);
  const root = h('section', { class: 'container lesson-page' });
  let box: TypingBox | null = null;
  let runId = 0;

  let lesson: LessonDetail;
  try {
    lesson = (await academyApi.lesson(id)).lesson;
  } catch (error) {
    root.append(errorState(error, () => navigate(location.pathname)));
    return { el: root };
  }

  const layout = lesson.course.layout;
  const stage = h('div', { class: 'lesson-stage' });
  const keyboard = new Keyboard(layout);
  const keyboardWrap = h('div', { class: 'lesson-keyboard' }, keyboard.el, fingerLegend());
  const stepper = h('div', { class: 'stepper', role: 'tablist', attrs: { 'aria-label': t('learn.exercise', { n: '', total: '' }) } });
  let currentIndex = Math.max(0, lesson.exercises.findIndex((e) => (exerciseStars(lesson)[e.id] ?? 0) < 1));

  const renderStepper = () => {
    const starsMap = exerciseStars(lesson);
    replace(
      stepper,
      lesson.exercises.map((exercise, index) =>
        h(
          'button',
          {
            class: `step${index === currentIndex ? ' active' : ''}${(starsMap[exercise.id] ?? 0) >= 1 ? ' done' : ''}`,
            role: 'tab',
            attrs: { 'aria-selected': String(index === currentIndex), 'aria-label': t('learn.exercise', { n: index + 1, total: lesson.exercises.length }) },
            onClick: () => {
              currentIndex = index;
              void startExercise();
            },
          },
          (starsMap[exercise.id] ?? 0) >= 1 ? icon('check', 14) : String(index + 1),
        ),
      ),
    );
  };

  const evaluationCard = (lessonOutcome: LessonOutcome | null, wpm: number, accuracy: number): HTMLElement => {
    const evaluation = lessonOutcome?.evaluation ?? evaluateLesson(wpm, accuracy, { targetWpm: lesson.targetWpm, minAccuracy: lesson.minAccuracy });
    let completed = lessonOutcome?.lessonCompleted ?? false;
    if (!getState().user) {
      const saved = saveGuestLesson(lesson.id, lesson.exercises[currentIndex]!.id, evaluation.stars, wpm, accuracy, lesson.exercises.map((e) => e.id));
      completed = saved.completed;
    }
    const hasNextExercise = currentIndex < lesson.exercises.length - 1;
    return h(
      'div',
      { class: `card evaluation ${evaluation.passed ? 'passed' : 'failed'}` },
      h('div', { class: 'row-between' }, h('h2', null, evaluation.passed ? t('learn.passed') : t('learn.evaluation')), stars(evaluation.stars, 22)),
      evaluation.passed ? null : h('p', { class: 'danger-text' }, t('learn.failed', { acc: lesson.minAccuracy })),
      h('p', null, t(`learn.recommendation.${evaluation.recommendation}` as MessageKey)),
      completed ? h('p', { class: 'badge badge-success' }, icon('graduation', 14), t('learn.lessonCompleted')) : null,
      h(
        'div',
        { class: 'row' },
        h('button', { class: 'btn btn-ghost', onClick: () => void startExercise() }, icon('restart', 16), t('learn.repeat')),
        evaluation.passed && hasNextExercise
          ? h('button', { class: 'btn', onClick: () => ((currentIndex += 1), void startExercise()) }, t('learn.nextExercise'), icon('arrowRight', 16))
          : null,
        evaluation.passed && !hasNextExercise && lesson.nextLessonId
          ? h('a', { class: 'btn', href: `/learn/lesson/${lesson.nextLessonId}` }, t('learn.nextLesson'), icon('arrowRight', 16))
          : null,
      ),
    );
  };

  async function startExercise(): Promise<void> {
    const run = ++runId;
    box?.destroy();
    renderStepper();
    const exercise = lesson.exercises[currentIndex];
    if (!exercise) return;
    keyboardWrap.hidden = false;
    replace(stage, spinner());
    const stopOnError = ['beginner', 'basic'].includes(lesson.level) ? true : getState().prefs.stopOnError;
    try {
      const prepared = await prepareRun({ kind: 'lesson', exerciseId: exercise.id, language: lesson.course.language, fixedText: exercise.content, stopOnError });
      if (run !== runId) return;
      box = new TypingBox({
        text: prepared.text,
        stopOnError: prepared.stopOnError,
        pausable: true,
        caretStyle: getState().prefs.caretStyle,
        sound: getState().prefs.soundEnabled,
        keyboard,
        onRestart: () => void startExercise(),
        onFinish: async (finish) => {
          keyboardWrap.hidden = true;
          replace(stage, spinner(t('results.saving')));
          const outcome = await completeRun(prepared, finish);
          if (run !== runId) return;
          if (outcome.server?.lesson) {
            lesson.progress = {
              status: outcome.server.lesson.lessonCompleted ? 'completed' : 'in_progress',
              bestWpm: Math.max(lesson.progress?.bestWpm ?? 0, outcome.metrics.wpm),
              bestAccuracy: Math.max(lesson.progress?.bestAccuracy ?? 0, outcome.metrics.accuracy),
              stars: outcome.server.lesson.lessonStars,
              attempts: (lesson.progress?.attempts ?? 0) + 1,
              exerciseStars: { ...exerciseStars(lesson), [exercise.id]: Math.max(exerciseStars(lesson)[exercise.id] ?? 0, outcome.server.lesson.evaluation.stars) },
              completedAt: null,
            };
          }
          const evaluation = evaluationCard(outcome.server?.lesson ?? null, outcome.metrics.wpm, outcome.metrics.accuracy);
          renderStepper();
          replace(stage, resultView(outcome, { extra: evaluation }));
        },
      });
      replace(stage, h('p', { class: 'muted' }, t('learn.exercise', { n: currentIndex + 1, total: lesson.exercises.length })), box.el);
    } catch (error) {
      replace(stage, errorState(error, () => void startExercise()));
    }
  }

  root.append(
    h(
      'nav',
      { class: 'breadcrumb', attrs: { 'aria-label': 'breadcrumb' } },
      h('a', { href: `/learn?lang=${lesson.course.language}` }, icon('arrowLeft', 16), t('learn.allLessons')),
    ),
    h(
      'header',
      { class: 'lesson-head' },
      h('div', { class: 'row' }, h('span', { class: `badge tier-badge tier-${lesson.level}` }, t(`tiers.${lesson.level}` as MessageKey)), h('span', { class: 'badge' }, t(`categories.${lesson.category}` as MessageKey))),
      h('h1', null, lesson.title),
    ),
    h(
      'div',
      { class: 'grid-2 lesson-info-grid' },
      h('div', { class: 'card' }, h('h2', null, icon('target', 18), t('learn.objective')), h('p', null, lesson.objective), h('p', { class: 'muted' }, t('learn.targets', { wpm: lesson.targetWpm, acc: lesson.minAccuracy }))),
      h('div', { class: 'card' }, h('h2', null, icon('book', 18), t('learn.instructions')), h('p', null, lesson.instructions), lesson.newKeys ? [h('h3', null, t('learn.newKeys')), keyChips(lesson.newKeys, layout)] : null),
    ),
    h('div', { class: 'lesson-practice section' }, stepper, stage),
    keyboardWrap,
  );
  void startExercise();

  return {
    el: root,
    title: lesson.title,
    destroy: () => {
      runId++;
      box?.destroy();
    },
  };
};

export default LessonPage;
