/** Competición: rankings, desafíos, carreras multijugador y récords históricos. */
import { RANKED_DURATIONS, levelFromXp, type LanguageCode } from '@manitype/core';
import { guestChallenge, guestNickname, setGuestNickname } from '../../app/guestData';
import { navigate, type PageFactory } from '../../app/router';
import { getState } from '../../app/store';
import { icon } from '../../components/icons';
import { emptyState, field, loadInto, pageHeader, segmented, toast, toastError, toggle } from '../../components/ui';
import { h, replace } from '../../lib/dom';
import { date, flag, num, percent, relative } from '../../lib/format';
import { errorMessage, t, type MessageKey } from '../../lib/i18n';
import { competeApi, racesApi } from '../../services/api';
import type { BoardEntry, Challenge, Leaderboard } from '../../services/types';

type Tab = 'rankings' | 'challenges' | 'races' | 'records';
const TABS: { id: Tab; icon: string }[] = [
  { id: 'rankings', icon: 'trophy' },
  { id: 'challenges', icon: 'medal' },
  { id: 'races', icon: 'flag' },
  { id: 'records', icon: 'star' },
];

function userCell(entry: { username: string; profilePublic?: boolean; country: string | null }): HTMLElement {
  return h(
    'span',
    { class: 'user-cell' },
    entry.profilePublic === false ? h('span', null, entry.username) : h('a', { href: `/u/${entry.username}` }, entry.username),
    entry.country ? h('span', { title: entry.country }, flag(entry.country)) : null,
  );
}

// ---------------------------------------------------------------- Rankings
function rankingsTab(): HTMLElement {
  const state: { type: Leaderboard['type']; language: LanguageCode; duration: number; period: Leaderboard['period'] } = {
    type: 'speed',
    language: getState().prefs.exerciseLanguage,
    duration: 60,
    period: 'all',
  };
  const filters = h('div', { class: 'filters' });
  const body = h('div');
  const me = getState().user?.username;

  const renderTable = (board: Leaderboard) => {
    if (board.entries.length === 0) return emptyState(t('compete.empty'), h('a', { class: 'btn btn-sm', href: `/test?duration=${state.duration}` }, t('home.ctaTest')));
    const valueLabel = board.type === 'speed' ? t('common.wpm') : board.type === 'accuracy' ? t('common.accuracy') : board.type === 'score' ? t('common.score') : t('common.xp');
    const rows = board.entries.map((entry: BoardEntry) =>
      h(
        'tr',
        { class: entry.username === me ? 'is-me' : '' },
        h('td', { class: 'num' }, entry.rank <= 3 ? h('span', { class: `medal medal-${entry.rank}` }, String(entry.rank)) : String(entry.rank)),
        h('td', null, userCell(entry)),
        h('td', { class: 'num' }, `${t('common.level')} ${levelFromXp(entry.xp)}`),
        h('td', { class: 'num strong' }, board.type === 'accuracy' ? percent(entry.value, 2) : num(entry.value, board.type === 'speed' ? 2 : 0)),
        h('td', { class: 'num' }, entry.wpm !== null ? num(entry.wpm, 1) : '—'),
        h('td', { class: 'num' }, entry.accuracy !== null ? percent(entry.accuracy) : '—'),
        h('td', { class: 'num' }, entry.tests !== null ? String(entry.tests) : entry.achievedAt ? date(entry.achievedAt) : '—'),
      ),
    );
    return h(
      'div',
      null,
      board.me ? h('p', { class: 'badge badge-accent' }, t('compete.yourPosition', { rank: board.me.rank })) : me ? h('p', { class: 'muted' }, t('compete.notRanked')) : null,
      h(
        'div',
        { class: 'table-wrap' },
        h(
          'table',
          { class: 'table' },
          h('thead', null, h('tr', null, h('th', null, '#'), h('th', null, t('common.user')), h('th', null, t('common.level')), h('th', null, valueLabel), h('th', null, t('common.wpm')), h('th', null, t('common.accuracy')), h('th', null, board.type === 'speed' ? t('common.date') : t('common.tests')))),
          h('tbody', null, rows),
        ),
      ),
      h('p', { class: 'faint small' }, t('compete.updated', { time: relative(board.computedAt) })),
    );
  };

  const load = () => loadInto(body, () => competeApi.leaderboard(state), ({ leaderboard }) => renderTable(leaderboard));
  const renderFilters = () => {
    replace(
      filters,
      segmented('type', (['speed', 'accuracy', 'score', 'xp'] as const).map((v) => ({ value: v, label: t(`compete.type.${v}`) })), state.type, (v) => {
        state.type = v;
        renderFilters();
        void load();
      }, t('common.mode')),
      state.type === 'xp'
        ? null
        : [
            segmented('lang', [{ value: 'es', label: t('langs.es') }, { value: 'en', label: t('langs.en') }], state.language, (v) => ((state.language = v as LanguageCode), void load()), t('common.language')),
            segmented('dur', RANKED_DURATIONS.map((d) => ({ value: d, label: `${d}s` })), state.duration, (v) => ((state.duration = v), void load()), t('common.duration')),
            segmented('period', (['all', 'weekly', 'monthly'] as const).map((v) => ({ value: v, label: t(`compete.period.${v}`) })), state.period, (v) => ((state.period = v), void load())),
          ],
    );
    if (state.type === 'accuracy') filters.append(h('p', { class: 'hint' }, t('compete.accuracyRule', { n: 5 })));
    if (state.type === 'score') filters.append(h('p', { class: 'hint' }, t('compete.scoreRule')));
  };
  renderFilters();
  void load();
  return h('div', null, filters, body);
}

// ---------------------------------------------------------------- Desafíos
function challengeCard(c: Challenge): HTMLElement {
  // Los invitados ven su mejor marca local (no entra en el ranking del desafío).
  const local = getState().user ? null : guestChallenge(c.id);
  const mine = c.myResult ?? (local && local.attempts > 0 ? { best_score: local.bestScore, best_wpm: local.bestWpm, completed: local.completed } : null);
  return h(
    'article',
    { class: `card challenge-card period-${c.period}` },
    h('div', { class: 'row-between' }, h('span', { class: 'badge badge-accent' }, t(`compete.period_${c.period}` as MessageKey)), h('span', { class: 'faint' }, icon('clock', 14), ' ', t('compete.endsIn', { time: relative(c.endsAt).replace(/^(in|dentro de)\s/, '') }))),
    h('h3', null, c.title),
    h('p', { class: 'muted' }, `${t(`modes.${c.mode}` as MessageKey)} · ${c.durationSeconds}s · +${c.xpReward} ${t('common.xp')}`),
    h('p', null, icon('target', 14), ' ', t('compete.goal', { wpm: c.goalWpm, acc: c.goalAccuracy })),
    mine
      ? h('p', { class: mine.completed ? 'success-text' : 'muted' }, mine.completed ? [icon('check', 14), ' ', t('compete.completed'), ' · '] : null, t('compete.yourBest', { score: mine.best_score, wpm: num(mine.best_wpm, 1) }))
      : null,
    c.leaderboard.length
      ? h('ol', { class: 'podium-list compact' }, c.leaderboard.slice(0, 3).map((e, i) => h('li', null, h('span', { class: 'podium-rank' }, String(i + 1)), userCell(e), h('strong', { class: 'podium-value' }, num(e.best_score)))))
      : null,
    h('div', { class: 'row-between' }, h('span', { class: 'faint' }, t('compete.participants', { n: c.participants })), h('a', { class: 'btn btn-sm', href: `/compete/challenge/${c.id}` }, icon('play', 14), t('compete.accept'))),
  );
}

function challengesTab(): HTMLElement {
  const body = h('div', { class: 'grid-3' });
  void loadInto(body, () => competeApi.challenges(getState().prefs.exerciseLanguage), ({ challenges }) => challenges.map(challengeCard));
  return h(
    'div',
    null,
    h('p', { class: 'muted' }, t('compete.challengesIntro')),
    getState().user ? null : h('p', { class: 'notice' }, t('compete.guestChallenges'), ' ', h('a', { href: '/register' }, t('compete.joinRanking'))),
    body,
  );
}

// ---------------------------------------------------------------- Carreras
function racesTab(): { el: HTMLElement; destroy: () => void } {
  if (getState().publicSettings && !getState().publicSettings!.racesEnabled) return { el: emptyState(t('races.disabled')), destroy: () => undefined };
  const isGuest = !getState().user;
  let language = getState().prefs.exerciseLanguage;
  let isPrivate = false;
  // Invitados: compiten con un apodo (se valida igual en el servidor).
  const nameInput = h('input', { class: 'input', value: isGuest ? guestNickname(t('races.guestDefault')) : '', maxLength: 20, attrs: { autocomplete: 'nickname' } });
  const nameField = isGuest ? field(t('races.guestName'), nameInput, t('races.guestNameHint')) : null;
  const nameReady = (): boolean => {
    if (!isGuest) return true;
    const name = setGuestNickname(nameInput.value);
    nameInput.setAttribute('aria-invalid', String(!name));
    if (!name) {
      toast(errorMessage('invalid_guest_name'), 'error');
      nameInput.focus();
      return false;
    }
    nameInput.value = name;
    return true;
  };
  const enter = (code: string) => nameReady() && navigate(`/compete/race/${code}`);
  const rooms = h('div');
  const history = h('div');
  const codeInput = h('input', { class: 'input', placeholder: 'ABCDE', maxLength: 5, attrs: { 'aria-label': t('races.joinCode') } });
  const create = async () => {
    if (!nameReady()) return;
    try {
      const { code } = await racesApi.create(language, isPrivate);
      navigate(`/compete/race/${code}`);
    } catch (error) {
      toastError(error);
    }
  };
  const loadRooms = () =>
    loadInto(rooms, () => racesApi.rooms(), ({ rooms: list }) =>
      list.length === 0
        ? h('p', { class: 'muted' }, t('races.noRooms'))
        : h('ul', { class: 'room-list' }, list.map((room) => h('li', { class: 'room' }, h('strong', { class: 'mono' }, room.code), h('span', null, `${t(`langs.${room.language}`)} · ${room.participants}/${room.maxParticipants} · ${t('races.host')}: ${room.host ?? '—'}${room.hostGuest ? ` (${t('races.guest')})` : ''}`), h('button', { class: 'btn btn-sm', onClick: () => enter(room.code) }, t('races.join'))))),
    );
  void loadRooms();
  const interval = window.setInterval(() => void loadRooms(), 5000);
  if (!isGuest) void loadInto(history, () => racesApi.history(), ({ races }) =>
    races.length === 0
      ? null
      : h('div', null, h('h3', null, t('races.history')), h('ul', { class: 'room-list' }, races.map((r) => h('li', { class: 'room' }, h('strong', null, r.position ? t('races.position', { n: r.position }) : '—'), h('span', null, `${r.participants} ${t('races.players').toLowerCase()} · ${r.wpm !== null ? `${num(r.wpm, 1)} ${t('common.wpm')}` : ''}`), h('span', { class: 'faint' }, date(r.started_at)))))),
  );
  const el = h(
    'div',
    { class: 'grid-2' },
    h(
      'div',
      { class: 'card' },
      h('h2', null, t('races.create')),
      h('div', { class: 'stack' }, nameField, segmented('lang', [{ value: 'es', label: t('langs.es') }, { value: 'en', label: t('langs.en') }], language, (v) => (language = v as LanguageCode)), toggle(t('races.private'), false, (v) => (isPrivate = v)), h('button', { class: 'btn', onClick: () => void create() }, icon('plus', 16), t('races.create'))),
      h('hr', { class: 'divider' }),
      field(t('races.joinCode'), codeInput),
      h('button', { class: 'btn btn-ghost', onClick: () => codeInput.value.trim() && enter(codeInput.value.trim().toUpperCase()) }, t('races.join')),
    ),
    h('div', { class: 'card' }, h('h2', null, t('races.lobby')), rooms, history),
  );
  return { el, destroy: () => window.clearInterval(interval) };
}

// ---------------------------------------------------------------- Récords
function recordsTab(): HTMLElement {
  let language = getState().prefs.exerciseLanguage;
  const body = h('div', { class: 'grid-2' });
  const load = () =>
    loadInto(body, () => competeApi.records(language), ({ records }) =>
      Object.entries(records).map(([duration, entries]) =>
        h(
          'div',
          { class: 'card' },
          h('h3', null, icon('clock', 16), ` ${duration} s`),
          entries.length ? h('ol', { class: 'podium-list' }, entries.map((e) => h('li', null, h('span', { class: `podium-rank medal-${e.rank}` }, String(e.rank)), userCell(e), h('strong', { class: 'podium-value' }, `${num(e.value, 2)} ${t('common.wpm')}`)))) : h('p', { class: 'muted' }, t('compete.empty')),
        ),
      ),
    );
  void load();
  return h('div', null, h('div', { class: 'row-between' }, h('p', { class: 'muted' }, t('compete.recordsIntro')), segmented('lang', [{ value: 'es', label: t('langs.es') }, { value: 'en', label: t('langs.en') }], language, (v) => ((language = v as LanguageCode), void load()))), body);
}

const CompetePage: PageFactory = ({ query }) => {
  let active: Tab = (TABS.find((tab) => tab.id === query.get('tab'))?.id ?? 'rankings') as Tab;
  let cleanup: (() => void) | null = null;
  const tabBar = h('div', { class: 'tabs', role: 'tablist', attrs: { 'aria-label': t('compete.title') } });
  const panel = h('div', { role: 'tabpanel', id: 'compete-panel', tabIndex: 0 });
  const select = (id: Tab, focus = false) => {
    active = id;
    history.replaceState(null, '', `/compete?tab=${id}`);
    render();
    if (focus) tabBar.querySelector<HTMLElement>('[aria-selected="true"]')?.focus();
  };
  // Patrón ARIA de pestañas: flechas, Inicio y Fin cambian de pestaña.
  tabBar.addEventListener('keydown', (e) => {
    const index = TABS.findIndex((tab) => tab.id === active);
    const next = e.key === 'ArrowRight' ? (index + 1) % TABS.length : e.key === 'ArrowLeft' ? (index - 1 + TABS.length) % TABS.length : e.key === 'Home' ? 0 : e.key === 'End' ? TABS.length - 1 : -1;
    if (next < 0) return;
    e.preventDefault();
    select(TABS[next]!.id, true);
  });

  const render = () => {
    cleanup?.();
    cleanup = null;
    replace(
      tabBar,
      TABS.map((tab) =>
        h(
          'button',
          {
            class: 'tab',
            role: 'tab',
            id: `tab-${tab.id}`,
            tabIndex: tab.id === active ? 0 : -1,
            attrs: { 'aria-selected': String(tab.id === active), 'aria-controls': 'compete-panel' },
            onClick: () => select(tab.id),
          },
          icon(tab.icon, 16),
          t(`compete.tabs.${tab.id}`),
        ),
      ),
    );
    panel.setAttribute('aria-labelledby', `tab-${active}`);
    if (active === 'races') {
      const races = racesTab();
      cleanup = races.destroy;
      replace(panel, races.el);
    } else {
      replace(panel, active === 'rankings' ? rankingsTab() : active === 'challenges' ? challengesTab() : recordsTab());
    }
  };
  render();
  return { el: h('section', { class: 'container' }, pageHeader(t('compete.title'), t('compete.subtitle')), tabBar, panel), destroy: () => cleanup?.() };
};

export default CompetePage;
