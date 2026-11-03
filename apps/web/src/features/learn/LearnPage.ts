/** Academia: mapa del curso agrupado por niveles, con progreso (nube o navegador). */
import { SKILL_TIERS, type LanguageCode } from '@manitype/core';
import { guestLessons } from '../../app/guestData';
import type { PageFactory } from '../../app/router';
import { getState } from '../../app/store';
import { icon } from '../../components/icons';
import { loadInto, pageHeader, segmented, stars } from '../../components/ui';
import { h } from '../../lib/dom';
import { t, type MessageKey } from '../../lib/i18n';
import { academyApi } from '../../services/api';
import type { CourseDetail, LessonSummary } from '../../services/types';

const COURSE_BY_LANGUAGE: Record<LanguageCode, string> = { es: 'mecanografia-es', en: 'touch-typing-en' };

function lessonProgress(lesson: LessonSummary): { stars: number; completed: boolean } {
  if (getState().user) return { stars: lesson.progress?.stars ?? 0, completed: lesson.progress?.status === 'completed' };
  const local = guestLessons()[lesson.id];
  return { stars: local?.stars ?? 0, completed: local?.completed ?? false };
}

function renderCourse(course: CourseDetail): HTMLElement {
  const done = course.lessons.filter((l) => lessonProgress(l).completed).length;
  const next = course.lessons.find((l) => !lessonProgress(l).completed) ?? course.lessons[0];
  const levels = SKILL_TIERS.map((tier) => ({ tier, lessons: course.lessons.filter((l) => l.level === tier) })).filter((g) => g.lessons.length);
  return h(
    'div',
    { class: 'course' },
    h(
      'div',
      { class: 'card course-head' },
      h('div', null, h('h2', null, course.title), h('p', { class: 'muted' }, course.description)),
      h(
        'div',
        { class: 'course-progress' },
        h('span', null, t('learn.courseProgress', { done, total: course.lessons.length })),
        h('div', { class: 'progress' }, h('span', { style: { width: `${(done / Math.max(1, course.lessons.length)) * 100}%` } })),
        next ? h('a', { class: 'btn', href: `/learn/lesson/${next.id}` }, icon('play', 16), t('learn.continue')) : null,
      ),
    ),
    getState().user ? null : h('p', { class: 'notice' }, icon('sparkle', 16), t('learn.guestProgress')),
    levels.map(({ tier, lessons }) =>
      h(
        'section',
        { class: 'section level-group' },
        h('div', { class: 'section-title' }, h('h2', null, h('span', { class: `tier-dot tier-${tier}` }), t(`tiers.${tier}` as MessageKey))),
        h(
          'ol',
          { class: 'lesson-list' },
          lessons.map((lesson) => {
            const progress = lessonProgress(lesson);
            return h(
              'li',
              null,
              h(
                'a',
                { href: `/learn/lesson/${lesson.id}`, class: `lesson-item${progress.completed ? ' done' : ''}` },
                h('span', { class: 'lesson-index' }, progress.completed ? icon('check', 16) : String(course.lessons.indexOf(lesson) + 1)),
                h(
                  'span',
                  { class: 'lesson-info' },
                  h('strong', null, lesson.title),
                  h('span', { class: 'muted' }, `${t(`categories.${lesson.category}` as MessageKey)}${lesson.newKeys ? ` · ${lesson.newKeys.toUpperCase().split('').join(' ')}` : ''}`),
                ),
                stars(progress.stars, 14),
              ),
            );
          }),
        ),
      ),
    ),
  );
}

const LearnPage: PageFactory = ({ query }) => {
  let language = (query.get('lang') as LanguageCode) || getState().prefs.exerciseLanguage;
  const body = h('div');
  const load = () => loadInto(body, () => academyApi.course(COURSE_BY_LANGUAGE[language]), ({ course }) => renderCourse(course));
  void load();
  return {
    el: h(
      'section',
      { class: 'container learn-page' },
      pageHeader(
        t('learn.title'),
        t('learn.subtitle'),
        segmented('lang', [{ value: 'es', label: t('langs.es') }, { value: 'en', label: t('langs.en') }], language, (v) => {
          language = v as LanguageCode;
          void load();
        }, t('test.exerciseLanguage')),
      ),
      body,
    ),
  };
};

export default LearnPage;
