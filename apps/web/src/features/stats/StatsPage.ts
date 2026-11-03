/** Panel de estadísticas y entrenamiento inteligente (datos reales: nube o navegador). */
import { TEST_KINDS, type LanguageCode, type TestKind, type TestMode, type TrainingReport } from '@manitype/core';
import type { PageFactory } from '../../app/router';
import { getState } from '../../app/store';
import { cssVar, lineChart } from '../../components/Chart';
import { icon } from '../../components/icons';
import { Keyboard } from '../../components/typing/Keyboard';
import { emptyState, labelled, loadInto, pageHeader, segmented, select, statTile } from '../../components/ui';
import { h, replace } from '../../lib/dom';
import { date, duration, num, percent } from '../../lib/format';
import { pick, t, tDynamic, type MessageKey } from '../../lib/i18n';
import { competeApi, statsApi, testsApi, type StatsFilter } from '../../services/api';
import type { AchievementInfo, EvolutionPoint, KeyStatRow, ResultRow, StatsSummary } from '../../services/types';
import { localEvolution, localKeys, localRecent, localSummary, localTraining } from './localStats';

type Granularity = 'day' | 'week' | 'month' | 'history';
const MODES: TestMode[] = ['words', 'phrases', 'texts', 'numbers', 'punctuation', 'symbols', 'custom', 'letters', 'combos', 'weak'];

function sinceFor(granularity: Granularity): string | undefined {
  const now = Date.now();
  const days = granularity === 'day' ? 30 : granularity === 'week' ? 26 * 7 : granularity === 'month' ? 365 : null;
  return days === null ? undefined : new Date(now - days * 86400000).toISOString();
}

function recommendationAction(rec: TrainingReport['recommendations'][number]): HTMLElement | null {
  const action = rec.action;
  if (!action) return null;
  let href: string;
  if (action.type === 'practice' && action.mode === 'weak') href = `/practice?mode=weak&keys=${encodeURIComponent(action.keys.join(','))}&autostart=1`;
  else if (action.type === 'practice' && action.mode === 'custom') href = `/practice?mode=custom&words=${encodeURIComponent(action.words.join(','))}&autostart=1`;
  else if (action.type === 'practice') href = '/practice?mode=combos';
  else if (action.type === 'lesson') href = '/learn';
  else href = `/test?duration=${action.duration}`;
  return h('a', { class: 'btn btn-sm btn-soft', href }, t('stats.doIt'), icon('arrowRight', 14));
}

function trainingCard(report: TrainingReport): HTMLElement {
  const trendKey = `stats.trend.${report.trend}` as MessageKey;
  return h(
    'div',
    { class: 'card training' },
    h('div', { class: 'card-title' }, h('h2', null, icon('target', 20), t('stats.training'))),
    h(
      'div',
      { class: 'row' },
      h('span', { class: 'badge badge-accent' }, t('stats.tierNow', { tier: t(`tiers.${report.tier}` as MessageKey) })),
      h('span', { class: `badge ${report.trend === 'up' ? 'badge-success' : report.trend === 'down' ? 'badge-danger' : ''}` }, t(trendKey, { d: num(report.trendDelta, 1) })),
      h('span', { class: 'badge' }, t('stats.goals', { wpm: report.goals.wpm, acc: report.goals.accuracy })),
    ),
    report.recommendations.length
      ? h(
          'ul',
          { class: 'recs' },
          report.recommendations.map((rec) =>
            h(
              'li',
              { class: 'rec' },
              h('span', { class: 'rec-icon' }, icon(rec.code === 'advance_level' ? 'rocket' : rec.code.startsWith('practice') ? 'target' : rec.code === 'more_data' ? 'bolt' : 'sparkle', 18)),
              h('p', null, tDynamic(`recs.${rec.code}`, { ...rec.params, next: rec.params.next ? t(`tiers.${rec.params.next}` as MessageKey) : '' })),
              recommendationAction(rec),
            ),
          ),
        )
      : h('p', { class: 'muted' }, t('stats.noRecs')),
    h(
      'div',
      { class: 'grid-3 weak-lists' },
      [
        [t('stats.weakKeys'), report.weakKeys],
        [t('stats.weakBigrams'), report.weakBigrams],
        [t('stats.problemWords'), report.problemWords],
      ].map(([title, items]) =>
        h(
          'div',
          null,
          h('h3', null, title as string),
          (items as TrainingReport['weakKeys']).length
            ? h('ul', { class: 'weak-list' }, (items as TrainingReport['weakKeys']).slice(0, 6).map((item) => h('li', null, h('kbd', null, item.item), h('span', { class: 'faint' }, t('stats.errorRate', { rate: num(item.errorRate * 100, 1) })))))
            : h('p', { class: 'faint' }, '—'),
        ),
      ),
    ),
  );
}

function summaryTiles(s: StatsSummary): HTMLElement {
  return h(
    'div',
    { class: 'stat-grid' },
    statTile(t('stats.summary.tests'), num(s.tests)),
    statTile(t('stats.summary.avgWpm'), num(s.avgWpm, 1), null, true),
    statTile(t('stats.summary.bestWpm'), num(s.bestWpm, 1)),
    statTile(t('stats.summary.avgAccuracy'), percent(s.avgAccuracy)),
    statTile(t('stats.summary.bestAccuracy'), percent(s.bestAccuracy)),
    statTile(t('stats.summary.consistency'), s.avgConsistency === null ? '—' : percent(s.avgConsistency, 0)),
    statTile(t('stats.summary.words'), num(s.words)),
    statTile(t('stats.summary.keystrokes'), num(s.keystrokes)),
    statTile(t('stats.summary.errors'), num(s.errors)),
    statTile(t('stats.summary.practiceTime'), duration(s.practiceSeconds)),
  );
}

function evolutionChart(points: EvolutionPoint[], granularity: Granularity): HTMLElement {
  if (points.length === 0) return emptyState(t('common.empty'), h('a', { class: 'btn btn-sm', href: '/test' }, t('home.ctaTest')));
  const label = (bucket: string) => (granularity === 'month' || granularity === 'history' ? bucket.slice(0, 7) : bucket.slice(5));
  return lineChart({
    ariaLabel: t('stats.evolution'),
    labels: points.map((p) => label(p.bucket)),
    series: [
      { name: t('stats.summary.avgWpm'), color: cssVar('--accent'), values: points.map((p) => Math.round(p.avg_wpm * 10) / 10), area: true },
      { name: t('stats.summary.bestWpm'), color: cssVar('--accent-2'), values: points.map((p) => p.best_wpm) },
    ],
    tooltip: (i) => {
      const p = points[i]!;
      return `${p.bucket} · ${num(p.avg_wpm, 1)} ${t('common.wpm')} · ${percent(p.avg_accuracy)} · ${p.tests} ${t('common.tests').toLowerCase()}`;
    },
  });
}

function breakdownTable(title: string, rows: StatsSummary['byMode'], labelFor: (key: string) => string): HTMLElement {
  return h(
    'div',
    { class: 'card' },
    h('h3', null, title),
    rows.length
      ? h('div', { class: 'table-wrap' }, h('table', { class: 'table' }, h('thead', null, h('tr', null, h('th', null, ''), h('th', { class: 'num' }, t('common.tests')), h('th', { class: 'num' }, t('stats.summary.avgWpm')), h('th', { class: 'num' }, t('stats.summary.bestWpm')), h('th', { class: 'num' }, t('common.accuracy')))), h('tbody', null, rows.map((r) => h('tr', null, h('td', null, labelFor(r.key)), h('td', { class: 'num' }, String(r.tests)), h('td', { class: 'num' }, num(r.avg_wpm, 1)), h('td', { class: 'num' }, num(r.best_wpm, 1)), h('td', { class: 'num' }, percent(r.avg_accuracy)))))))
      : h('p', { class: 'muted' }, t('common.empty')),
  );
}

function recentTable(rows: ResultRow[]): HTMLElement {
  if (rows.length === 0) return h('p', { class: 'muted' }, t('common.empty'));
  return h(
    'div',
    { class: 'table-wrap' },
    h(
      'table',
      { class: 'table' },
      h('thead', null, h('tr', null, h('th', null, t('common.date')), h('th', null, t('common.mode')), h('th', { class: 'num' }, t('common.wpm')), h('th', { class: 'num' }, t('common.raw')), h('th', { class: 'num' }, t('common.accuracy')), h('th', { class: 'num' }, t('common.errors')), h('th', { class: 'num' }, t('common.time')))),
      h(
        'tbody',
        null,
        rows.map((r) =>
          h(
            'tr',
            null,
            h('td', null, date(r.created_at)),
            h('td', null, `${t(`kinds.${r.kind}` as MessageKey)} · ${t(`modes.${r.mode}` as MessageKey)}`, r.is_ranked ? h('span', { class: 'badge badge-accent', style: { 'margin-left': '6px' } }, icon('trophy', 12)) : null, r.status === 'flagged' ? h('span', { class: 'badge badge-warning' }, '!') : null),
            h('td', { class: 'num' }, num(r.wpm, 1)),
            h('td', { class: 'num' }, num(r.raw_wpm, 1)),
            h('td', { class: 'num' }, percent(r.accuracy)),
            h('td', { class: 'num' }, String(r.errors)),
            h('td', { class: 'num' }, duration(r.elapsed_ms / 1000)),
          ),
        ),
      ),
    ),
  );
}

function heatmap(keys: KeyStatRow[]): HTMLElement {
  const rates = new Map(keys.filter((k) => k.attempts >= 5 && k.item !== ' ').map((k) => [k.item, k.errorRate]));
  const keyboard = new Keyboard(getState().prefs.keyboardLayout, { heatmap: rates, showHint: false });
  return h('div', { class: 'card' }, h('h2', null, icon('keyboard', 20), t('stats.heatmap')), h('p', { class: 'hint' }, t('stats.heatmapHint')), rates.size ? keyboard.el : h('p', { class: 'muted' }, t('common.empty')));
}

function achievementsGrid(list: AchievementInfo[]): HTMLElement {
  const unlocked = list.filter((a) => a.unlockedAt).length;
  return h(
    'div',
    { class: 'card' },
    h('div', { class: 'card-title' }, h('h2', null, icon('medal', 20), t('stats.achievements')), h('span', { class: 'badge' }, t('stats.unlockedCount', { n: unlocked, total: list.length }))),
    h(
      'div',
      { class: 'achievements-grid' },
      list.map((a) =>
        h(
          'div',
          { class: `achievement${a.unlockedAt ? ' unlocked' : ''}`, title: pick(a.description) },
          h('span', { class: 'achievement-icon' }, icon(a.unlockedAt ? a.icon : 'lock', 22)),
          h('strong', null, pick(a.name)),
          h('span', { class: 'faint small' }, a.unlockedAt ? t('achievements.unlockedOn', { date: date(a.unlockedAt, 'long') }) : pick(a.description)),
          !a.unlockedAt && a.progress !== null ? h('div', { class: 'progress' }, h('span', { style: { width: `${Math.round(a.progress * 100)}%` } })) : null,
          a.rewardTheme ? h('span', { class: 'badge' }, t('achievements.reward', { theme: t(`themes.${a.rewardTheme}` as MessageKey) })) : null,
        ),
      ),
    ),
  );
}

const StatsPage: PageFactory = () => {
  const user = getState().user;
  const filter: StatsFilter = {};
  let granularity: Granularity = 'day';
  let trainingLanguage: LanguageCode = getState().prefs.exerciseLanguage;

  const summaryBox = h('div');
  const evolutionBox = h('div');
  const trainingBox = h('div');
  const heatmapBox = h('div');
  const breakdownBox = h('div', { class: 'grid-2' });
  const recentBox = h('div');
  const achievementsBox = h('div');

  const loadSummary = () =>
    loadInto(summaryBox, async () => (user ? (await statsApi.summary(filter)).summary : localSummary(filter)), (s) => {
      replace(
        breakdownBox,
        breakdownTable(t('stats.byLanguage'), s.byLanguage, (k) => tDynamic(`langs.${k}`)),
        breakdownTable(t('stats.byMode'), s.byMode, (k) => tDynamic(`modes.${k}`)),
      );
      return summaryTiles(s);
    });
  const loadEvolution = () => {
    const g = granularity === 'history' ? 'month' : granularity;
    const range = { ...filter, from: filter.from ?? sinceFor(granularity) };
    return loadInto(evolutionBox, async () => (user ? (await statsApi.evolution(range, g)).points : localEvolution(range, g)), (points) => evolutionChart(points, granularity));
  };
  const loadTraining = () => {
    void loadInto(trainingBox, async () => (user ? (await statsApi.training(trainingLanguage)).report : localTraining(trainingLanguage)), trainingCard);
    void loadInto(heatmapBox, async () => (user ? (await statsApi.keys(trainingLanguage)).keys : localKeys(trainingLanguage)), heatmap);
  };
  const loadRecent = () => loadInto(recentBox, async () => (user ? (await testsApi.results({ ...filter, limit: 20 })).results : localRecent(filter)), recentTable);
  const reloadFiltered = () => {
    void loadSummary();
    void loadEvolution();
    void loadRecent();
  };

  const filters = h(
    'div',
    { class: 'filters card card-tight' },
    h('strong', null, icon('search', 16), ' ', t('stats.filters')),
    labelled(t('common.language'), select([{ value: '', label: t('stats.allLanguages') }, { value: 'es', label: t('langs.es') }, { value: 'en', label: t('langs.en') }], '', (v) => {
      filter.language = (v || undefined) as LanguageCode | undefined;
      if (v) trainingLanguage = v as LanguageCode;
      reloadFiltered();
      loadTraining();
    })),
    labelled(t('common.mode'), select([{ value: '', label: t('stats.allModes') }, ...MODES.map((m) => ({ value: m, label: t(`modes.${m}` as MessageKey) }))], '', (v) => {
      filter.mode = (v || undefined) as TestMode | undefined;
      reloadFiltered();
    })),
    labelled(t('stats.kindFilter'), select([{ value: '', label: t('stats.allKinds') }, ...TEST_KINDS.map((k) => ({ value: k, label: t(`kinds.${k}` as MessageKey) }))], '', (v) => {
      filter.kind = (v || undefined) as TestKind | undefined;
      reloadFiltered();
    })),
  );

  const levelCard = user
    ? h(
        'div',
        { class: 'card level-card' },
        h('div', { class: 'row-between' }, h('h2', null, `${t('common.level')} ${user.profile.level.level}`), h('span', { class: 'badge badge-warning' }, icon('flame', 14), `${user.profile.currentStreak} · ${t('profile.longestStreak')} ${user.profile.longestStreak}`)),
        h('div', { class: 'progress' }, h('span', { style: { width: `${Math.round(user.profile.level.progress * 100)}%` } })),
        h('p', { class: 'muted small' }, t('stats.xpToNext', { xp: user.profile.level.nextLevelXp - user.profile.xp, level: user.profile.level.level + 1 })),
      )
    : null;

  if (user) void loadInto(achievementsBox, () => competeApi.achievements(), ({ achievements }) => achievementsGrid(achievements));
  reloadFiltered();
  loadTraining();

  return {
    el: h(
      'section',
      { class: 'container stats-page' },
      pageHeader(t('stats.title'), t('stats.subtitle')),
      user ? null : h('p', { class: 'notice' }, icon('sparkle', 16), t('stats.guestNotice'), ' ', h('a', { href: '/register' }, t('common.signUp'))),
      filters,
      h('div', { class: 'section' }, summaryBox),
      levelCard ? h('div', { class: 'section' }, levelCard) : null,
      h(
        'div',
        { class: 'card section' },
        h('div', { class: 'card-title' }, h('h2', null, icon('chart', 20), t('stats.evolution')), segmented('granularity', (['day', 'week', 'month', 'history'] as const).map((g) => ({ value: g, label: t(`stats.granularity.${g}`) })), granularity, (v) => ((granularity = v), void loadEvolution()))),
        evolutionBox,
      ),
      h('div', { class: 'section' }, trainingBox),
      h('div', { class: 'section' }, heatmapBox),
      h('div', { class: 'section' }, breakdownBox),
      h('div', { class: 'card section' }, h('h2', null, icon('clock', 20), t('stats.recent')), recentBox),
      user ? h('div', { class: 'section' }, achievementsBox) : null,
    ),
  };
};

export default StatsPage;
