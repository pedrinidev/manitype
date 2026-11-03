/** Perfil público: respeta la privacidad elegida por el usuario. */
import type { PageFactory } from '../../app/router';
import { icon } from '../../components/icons';
import { avatar, emptyState, errorState, statTile } from '../../components/ui';
import { ApiError } from '../../lib/api';
import { h } from '../../lib/dom';
import { countryName, date, duration, flag, num, percent } from '../../lib/format';
import { pick, t, tDynamic } from '../../lib/i18n';
import { usersApi } from '../../services/api';

const ProfilePage: PageFactory = async ({ params }) => {
  const root = h('section', { class: 'container profile-page' });
  let profile;
  try {
    profile = (await usersApi.profile(params.username ?? '')).profile;
  } catch (error) {
    root.append(error instanceof ApiError && error.status === 404 ? emptyState(t('profile.notFound')) : errorState(error));
    return { el: root, title: t('profile.title') };
  }
  if (profile.private) {
    root.append(h('div', { class: 'center-page' }, h('div', { class: 'big-icon' }, icon('lock', 40)), h('h1', null, profile.username), h('p', { class: 'muted' }, t('profile.privateProfile'))));
    return { el: root, title: profile.username };
  }
  const level = profile.level!;
  root.append(
    h(
      'header',
      { class: 'profile-hero card' },
      avatar(profile.avatar ?? 'keycap', profile.avatarColor ?? '#ff6b4a', 88, profile.username),
      h(
        'div',
        { class: 'profile-id' },
        h('h1', null, profile.displayName),
        h('p', { class: 'muted' }, `@${profile.username}`, profile.country ? ` · ${flag(profile.country)} ${countryName(profile.country)}` : '', ` · ${t('profile.joined', { date: date(profile.joinedAt, 'long') })}`),
        profile.bio ? h('p', null, profile.bio) : null,
        h('div', { class: 'row' }, h('span', { class: 'badge badge-accent' }, `${t('common.level')} ${level.level}`), h('span', { class: 'badge' }, `${num(level.xp)} ${t('common.xp')}`), h('span', { class: 'badge badge-warning' }, icon('flame', 14), `${profile.currentStreak} · ${t('profile.longestStreak')}: ${profile.longestStreak}`)),
        h('div', { class: 'progress', style: { 'max-width': '360px' } }, h('span', { style: { width: `${Math.round(level.progress * 100)}%` } })),
      ),
      profile.isOwner ? h('a', { class: 'btn btn-ghost btn-sm', href: '/settings' }, icon('edit', 16), t('profile.edit')) : null,
    ),
  );

  const stats = profile.stats;
  root.append(
    h(
      'div',
      { class: 'section' },
      h('h2', null, t('profile.stats')),
      stats
        ? h('div', { class: 'stat-grid' }, statTile(t('stats.summary.tests'), num(stats.tests)), statTile(t('stats.summary.avgWpm'), num(stats.avg_wpm, 1), null, true), statTile(t('stats.summary.bestWpm'), num(stats.best_wpm, 1)), statTile(t('stats.summary.avgAccuracy'), percent(stats.avg_accuracy)), statTile(t('stats.summary.practiceTime'), duration(stats.practice_ms / 1000)))
        : h('p', { class: 'muted' }, t('profile.statsHidden')),
    ),
  );
  if (profile.records?.length) {
    root.append(
      h(
        'div',
        { class: 'section' },
        h('h2', null, t('profile.records')),
        h('div', { class: 'table-wrap' }, h('table', { class: 'table' }, h('thead', null, h('tr', null, h('th', null, t('common.language')), h('th', null, t('common.mode')), h('th', null, t('common.duration')), h('th', { class: 'num' }, t('common.wpm')), h('th', { class: 'num' }, t('common.accuracy')), h('th', null, t('common.date')))), h('tbody', null, profile.records.map((r) => {
          const [type, value] = r.category.split(':');
          return h('tr', null, h('td', null, tDynamic(`langs.${r.language}`)), h('td', null, tDynamic(`modes.${r.mode}`)), h('td', null, type === 'time' ? `${value} s` : `${value === '0' ? '—' : value} ${t('common.words')}`), h('td', { class: 'num strong' }, num(r.wpm, 2)), h('td', { class: 'num' }, percent(r.accuracy)), h('td', null, date(r.achieved_at)));
        })))),
      ),
    );
  }
  root.append(
    h(
      'div',
      { class: 'section' },
      h('h2', null, t('profile.achievements')),
      profile.achievements?.length
        ? h('div', { class: 'achievements-grid' }, profile.achievements.map((a) => h('div', { class: 'achievement unlocked', title: pick(a.description) }, h('span', { class: 'achievement-icon' }, icon(a.icon, 22)), h('strong', null, pick(a.name)), h('span', { class: 'faint small' }, date(a.unlocked_at, 'long')))))
        : h('p', { class: 'muted' }, t('profile.noAchievements')),
    ),
  );
  return { el: root, title: profile.displayName ?? profile.username };
};

export default ProfilePage;
