import { guestGameRecord } from '../../app/guestData';
import type { PageFactory } from '../../app/router';
import { getState } from '../../app/store';
import { icon } from '../../components/icons';
import { loadInto, pageHeader } from '../../components/ui';
import { h } from '../../lib/dom';
import { num } from '../../lib/format';
import { pick, t } from '../../lib/i18n';
import { gamesApi } from '../../services/api';
import { GAME_ICONS } from './registry';

const GamesPage: PageFactory = () => {
  const grid = h('div', { class: 'grid-3 games-grid' });
  void loadInto(grid, () => gamesApi.list(), ({ games }) =>
    games.map((game) => {
      const best = getState().user ? game.myBest : guestGameRecord(game.slug).best || null;
      const plays = getState().user ? game.myPlays : guestGameRecord(game.slug).plays;
      return h(
        'a',
        { href: `/games/${game.slug}`, class: `card card-link game-tile game-${game.slug}` },
        h('div', { class: 'game-art', attrs: { 'aria-hidden': 'true' } }, icon(GAME_ICONS[game.slug] ?? 'gamepad', 44)),
        h('h2', null, pick(game.name)),
        h('p', { class: 'muted' }, pick(game.description)),
        h('div', { class: 'row-between' }, h('span', { class: 'badge' }, best !== null ? t('games.best', { score: num(best) }) : t('games.plays', { n: plays })), h('span', { class: 'btn btn-sm' }, icon('play', 14), t('games.play'))),
      );
    }),
  );
  return { el: h('section', { class: 'container' }, pageHeader(t('games.title'), t('games.subtitle')), grid) };
};

export default GamesPage;
