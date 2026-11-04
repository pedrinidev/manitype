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
        // La cabecera de la lección se pliega durante TODO el intento: desde
        // la primera tecla hasta la evaluación. No se ata a `is-typing`
        // porque esa clase se apaga al pausar (Esc) y al reiniciar (Tab), y
        // la página entera saltaba ~400 px en cada pausa.
        onStart: () => root.classList.add('is-practicing'),
        onRestart: () => void startExercise(),
        onFinish: async (finish) => {
          root.classList.remove('is-practicing');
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
      revealKeyboard();
    } catch (error) {
      // Con la cabecera plegada no habría migas para volver a las lecciones.
      root.classList.remove('is-practicing');
      replace(stage, errorState(error, () => void startExercise()));
    }
  }

  /* Objetivo e instrucciones, PLEGADOS al entrar.
     Abiertos, las dos tarjetas ocupaban cerca de 300 px por encima del
     ejercicio y el teclado guía caía bajo la línea de flotación — también
     dentro del portafolio, donde ManiType se ve a pantalla completa. Se
     despliegan con un botón; la meta sigue a la vista junto a las insignias.
     Se usa `hidden` y no un pliegue animado: plegado, el contenido sale
     también del árbol de accesibilidad. */
  const infoId = `lesson-info-${lesson.id}`;
  const info = h(
    'div',
    { class: 'grid-2 lesson-info-grid', hidden: true, attrs: { id: infoId } },
    h('div', { class: 'card' }, h('h2', null, icon('target', 18), t('learn.objective')), h('p', null, lesson.objective), h('p', { class: 'muted' }, t('learn.targets', { wpm: lesson.targetWpm, acc: lesson.minAccuracy }))),
    h('div', { class: 'card' }, h('h2', null, icon('book', 18), t('learn.instructions')), h('p', null, lesson.instructions), lesson.newKeys ? [h('h3', null, t('learn.newKeys')), keyChips(lesson.newKeys, layout)] : null),
  );
  const infoToggle = h(
    'button',
    {
      class: 'lesson-info-toggle',
      attrs: { type: 'button', 'aria-expanded': 'false', 'aria-controls': infoId },
      onClick: () => {
        info.hidden = !info.hidden;
        infoToggle.setAttribute('aria-expanded', String(!info.hidden));
      },
    },
    icon('book', 16),
    t('learn.aboutLesson'),
    icon('arrowRight', 14),
  );
  const practice = h('div', { class: 'lesson-practice section' }, stepper, stage);

  /** Si el teclado guía no cabe, sube el ejercicio hasta debajo de la cabecera.
   *  Solo cuando hace falta: en una pantalla alta no se mueve nada. Sin
   *  animación, porque coincide con el momento en que el ejercicio sustituye
   *  al indicador de carga y un desplazamiento suave ahí parece un tirón. */
  function revealKeyboard(): void {
    requestAnimationFrame(() => {
      if (keyboardWrap.hidden) return;
      if (keyboardWrap.getBoundingClientRect().bottom > window.innerHeight) practice.scrollIntoView({ block: 'start', behavior: 'instant' });
    });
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
      h(
        'div',
        { class: 'row lesson-meta' },
        h('span', { class: `badge tier-badge tier-${lesson.level}` }, t(`tiers.${lesson.level}` as MessageKey)),
        h('span', { class: 'badge' }, t(`categories.${lesson.category}` as MessageKey)),
        // La meta queda a la vista aunque las tarjetas estén plegadas: es lo
        // único de ellas que se consulta mientras se practica.
        h('span', { class: 'muted lesson-target' }, t('learn.targets', { wpm: lesson.targetWpm, acc: lesson.minAccuracy })),
        infoToggle,
      ),
      h('h1', null, lesson.title),
    ),
    info,
    practice,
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
