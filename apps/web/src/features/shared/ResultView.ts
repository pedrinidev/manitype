/** Vista de resultados detallados (compartida por pruebas, práctica, lecciones y desafíos). */
import { getState } from '../../app/store';
import { lineChart, cssVar } from '../../components/Chart';
import { icon } from '../../components/icons';
import { statTile } from '../../components/ui';
import { h, type Child } from '../../lib/dom';
import { duration, num, percent } from '../../lib/format';
import { errorMessage, pick, t } from '../../lib/i18n';
import type { RunOutcome } from './runner';

export interface ResultViewOptions {
  onRetry?: () => void;
  onNext?: () => void;
  nextLabel?: string;
  extra?: Child;
}

export function resultView(outcome: RunOutcome, options: ResultViewOptions = {}): HTMLElement {
  const m = outcome.metrics;
  const server = outcome.server;
  const record = server?.personalRecord ?? outcome.guestRecord;
  const progress = server?.progress;

  const badges = h(
    'div',
    { class: 'row result-badges' },
    h('span', { class: `badge ${outcome.official ? 'badge-success' : ''}` }, icon(outcome.official ? 'shield' : 'keyboard', 14), outcome.official ? t('results.official') : t('results.local')),
    server?.result.isRanked ? h('span', { class: 'badge badge-accent' }, icon('trophy', 14), t('results.ranked')) : null,
    record?.isNew && m.wpm > 0 ? h('span', { class: 'badge badge-warning' }, icon('star', 14), t('results.newRecord')) : null,
    record && !record.isNew && record.previousWpm !== null ? h('span', { class: 'badge' }, t('results.previousRecord', { wpm: num(record.previousWpm, 1) })) : null,
  );

  const notices: Child[] = [];
  if (outcome.error) notices.push(h('div', { class: 'notice notice-danger', role: 'alert' }, icon('shield', 18), t('results.rejected', { reason: errorMessage(outcome.error.code) })));
  if (server?.result.status === 'flagged') notices.push(h('div', { class: 'notice notice-warning' }, icon('shield', 18), t('results.flagged')));
  if (!getState().user) notices.push(h('div', { class: 'notice' }, icon('sparkle', 18), h('span', null, t('results.saveCta'), ' ', h('a', { href: '/register' }, t('common.signUp')))));

  const main = h(
    'div',
    { class: 'result-hero' },
    h('div', { class: 'result-primary' }, h('span', { class: 'stat-label' }, t('results.net')), h('strong', { class: 'result-wpm' }, num(m.wpm, 0)), h('span', { class: 'result-sub' }, `${t('results.accuracy')} ${percent(m.accuracy)}`)),
    h(
      'div',
      { class: 'stat-grid result-grid' },
      statTile(t('results.raw'), num(m.rawWpm, 0)),
      statTile(t('results.cpm'), num(m.cpm, 0)),
      statTile(t('results.consistency'), m.consistency === null ? '—' : percent(m.consistency, 0)),
      statTile(t('results.errors'), num(m.errors)),
      statTile(t('results.corrections'), num(m.corrections)),
      statTile(t('results.uncorrected'), num(m.uncorrectedErrors)),
      statTile(t('results.time'), duration(m.elapsedMs / 1000)),
      statTile(t('results.chars'), `${num(m.correctChars)}/${num(m.typedKeystrokes)}`),
      statTile(t('results.score'), num(m.score)),
    ),
  );

  const chart =
    outcome.timeline.length > 1
      ? h(
          'div',
          { class: 'card result-chart' },
          h('h3', null, t('results.timeline')),
          lineChart({
            ariaLabel: t('results.timeline'),
            labels: outcome.timeline.map((p) => `${p.second}s`),
            series: [
              { name: t('results.net'), color: cssVar('--accent'), values: outcome.timeline.map((p) => p.wpm), area: true },
              { name: t('results.raw'), color: cssVar('--accent-2'), values: outcome.timeline.map((p) => p.raw) },
            ],
            markers: outcome.timeline.flatMap((p, i) => (p.errors > 0 ? [i] : [])),
            tooltip: (i) => {
              const p = outcome.timeline[i]!;
              return t('results.tooltip', { s: p.second, wpm: num(p.wpm), raw: num(p.raw), errors: p.errors });
            },
          }),
        )
      : null;

  const rewards =
    progress && (progress.xpAwarded > 0 || progress.achievements.length > 0)
      ? h(
          'div',
          { class: 'card rewards' },
          h(
            'div',
            { class: 'row' },
            h('span', { class: 'badge badge-accent' }, icon('sparkle', 14), `+${progress.xpAwarded} ${t('common.xp')}`),
            progress.levelAfter > progress.levelBefore ? h('span', { class: 'badge badge-warning' }, icon('star', 14), t('results.levelUp', { level: progress.levelAfter })) : null,
            progress.streak > 0 ? h('span', { class: 'badge' }, icon('flame', 14), t('results.streak', { days: progress.streak })) : null,
          ),
          progress.achievements.length
            ? h(
                'div',
                { class: 'achievement-unlocks' },
                h('h3', null, t('results.achievements')),
                progress.achievements.map((a) =>
                  h('div', { class: 'unlock' }, h('span', { class: 'unlock-icon' }, icon(a.icon, 22)), h('div', null, h('strong', null, pick(a.name)), h('p', { class: 'muted' }, pick(a.description)))),
                ),
              )
            : null,
        )
      : null;

  const actions = h(
    'div',
    { class: 'row result-actions' },
    options.onRetry ? h('button', { class: 'btn btn-ghost', onClick: options.onRetry }, icon('restart', 18), t('results.tryAgain')) : null,
    options.onNext ? h('button', { class: 'btn', onClick: options.onNext, attrs: { 'data-autofocus': '' } }, options.nextLabel ?? t('results.next'), icon('arrowRight', 18)) : null,
  );

  const el = h(
    'section',
    { class: 'result', attrs: { 'aria-label': t('results.title') } },
    badges,
    notices,
    main,
    options.extra ?? null,
    rewards,
    chart,
    h('details', { class: 'formula' }, h('summary', null, t('results.formulas')), h('p', { class: 'muted' }, t('results.formulaText'))),
    actions,
  );
  requestAnimationFrame(() => el.querySelector<HTMLElement>('[data-autofocus]')?.focus());
  return el;
}
