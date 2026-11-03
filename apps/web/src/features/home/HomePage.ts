/** Página principal: presentación, prueba rápida integrada y accesos a cada módulo. */
import { generateText, randomSeed, replay } from '@manitype/core';
import type { PageFactory } from '../../app/router';
import { getState } from '../../app/store';
import { icon } from '../../components/icons';
import { Keyboard, fingerLegend } from '../../components/typing/Keyboard';
import { TypingBox } from '../../components/typing/TypingBox';
import { avatar, emptyState, loadInto } from '../../components/ui';
import { h, replace } from '../../lib/dom';
import { compact, flag, num, percent } from '../../lib/format';
import { pick, t, type MessageKey } from '../../lib/i18n';
import { competeApi, gamesApi, statsApi } from '../../services/api';
import { GAME_ICONS } from '../games/registry';

const FEATURES: { icon: string; title: MessageKey; text: MessageKey; href: string }[] = [
  { icon: 'book', title: 'home.features.learnTitle', text: 'home.features.learnText', href: '/learn' },
  { icon: 'gauge', title: 'home.features.testTitle', text: 'home.features.testText', href: '/test' },
  { icon: 'target', title: 'home.features.smartTitle', text: 'home.features.smartText', href: '/stats' },
  { icon: 'gamepad', title: 'home.features.gamesTitle', text: 'home.features.gamesText', href: '/games' },
  { icon: 'trophy', title: 'home.features.competeTitle', text: 'home.features.competeText', href: '/compete' },
  { icon: 'award', title: 'home.features.certTitle', text: 'home.features.certText', href: '/certificates' },
];


const HomePage: PageFactory = () => {
  const { prefs } = getState();
  const language = prefs.exerciseLanguage;

  // ---------------------------------------------------------- Prueba rápida en el hero
  const playground = h('div', { class: 'hero-play card' });
  let box: TypingBox | null = null;
  const startPlayground = () => {
    box?.destroy();
    const text = generateText({ mode: 'words', language, wordCount: 12, difficulty: 'easy' }, randomSeed());
    box = new TypingBox({
      text,
      lines: 2,
      autofocus: false,
      caretStyle: prefs.caretStyle,
      onRestart: startPlayground,
      onFinish: ({ log }) => {
        const { metrics } = replay(text, log);
        replace(
          playground,
          h('p', { class: 'eyebrow' }, t('home.tryNow')),
          h(
            'div',
            { class: 'mini-result' },
            h('div', null, h('strong', null, num(metrics.wpm)), h('span', null, t('common.wpm'))),
            h('div', null, h('strong', null, percent(metrics.accuracy, 0)), h('span', null, t('common.accuracy'))),
          ),
          h('div', { class: 'row' }, h('button', { class: 'btn btn-ghost btn-sm', onClick: startPlayground }, icon('restart', 16), t('results.tryAgain')), h('a', { class: 'btn btn-sm', href: '/test' }, t('home.ctaTest'))),
        );
      },
    });
    replace(playground, h('p', { class: 'eyebrow' }, icon('keyboard', 14), t('home.tryNow')), box.el);
  };
  startPlayground();

  const hero = h(
    'section',
    { class: 'hero container' },
    h(
      'div',
      { class: 'hero-copy' },
      h('p', { class: 'eyebrow' }, icon('sparkle', 14), t('home.eyebrow')),
      h('h1', { class: 'hero-title' }, t('home.title1'), h('br'), h('span', { class: 'gradient-text' }, t('home.title2'))),
      h('p', { class: 'lead' }, t('home.lead')),
      h('div', { class: 'row hero-cta' }, h('a', { href: '/test', class: 'btn btn-lg' }, icon('bolt', 18), t('home.ctaTest')), h('a', { href: '/learn', class: 'btn btn-ghost btn-lg' }, icon('book', 18), t('home.ctaLearn'))),
    ),
    playground,
  );

  // ---------------------------------------------------------- Cifras reales
  const statsStrip = h('section', { class: 'container section stats-strip', attrs: { 'aria-label': t('home.statsTitle') } });
  void loadInto(statsStrip, () => statsApi.global(), ({ stats }) =>
    stats.tests === 0
      ? h('p', { class: 'muted center' }, t('home.statsEmpty'))
      : h(
          'div',
          { class: 'strip' },
          [
            [compact(stats.users), t('home.statUsers')],
            [compact(stats.tests), t('home.statTests')],
            [compact(stats.keystrokes), t('home.statKeystrokes')],
            [compact(stats.tests_today), t('home.statToday')],
          ].map(([value, label]) => h('div', { class: 'strip-item' }, h('strong', null, value), h('span', null, label))),
        ),
  );

  const features = h(
    'section',
    { class: 'container section' },
    h('div', { class: 'section-title' }, h('h2', null, t('home.featuresTitle'))),
    h(
      'div',
      { class: 'grid-3 features' },
      FEATURES.map((f) => h('a', { href: f.href, class: 'card card-link feature' }, h('span', { class: 'feature-icon' }, icon(f.icon, 22)), h('h3', null, t(f.title)), h('p', { class: 'muted' }, t(f.text)))),
    ),
  );

  // ---------------------------------------------------------- Ranking destacado
  const rankingBody = h('div');
  void loadInto(rankingBody, () => competeApi.leaderboard({ type: 'speed', language, duration: 60, period: 'all' }), ({ leaderboard }) =>
    leaderboard.entries.length === 0
      ? emptyState(t('home.rankingEmpty'), h('a', { class: 'btn btn-sm', href: '/test?duration=60' }, t('home.ctaTest')))
      : h(
          'ol',
          { class: 'podium-list' },
          leaderboard.entries.slice(0, 5).map((entry) =>
            h(
              'li',
              null,
              h('span', { class: 'podium-rank' }, String(entry.rank)),
              entry.profilePublic ? h('a', { href: `/u/${entry.username}` }, entry.username) : h('span', null, entry.username),
              h('span', { class: 'faint' }, flag(entry.country)),
              h('strong', { class: 'podium-value' }, `${num(entry.value, 1)} ${t('common.wpm')}`),
            ),
          ),
        ),
  );
  const ranking = h('div', { class: 'card' }, h('div', { class: 'card-title' }, h('h2', null, t('home.rankingTitle')), h('a', { href: '/compete', class: 'btn btn-ghost btn-sm' }, t('common.seeAll'))), rankingBody);

  const keyboard = new Keyboard(prefs.keyboardLayout, { showHint: false });
  keyboard.highlight('f');
  const academy = h(
    'div',
    { class: 'card academy-card' },
    h('h2', null, t('home.academyTitle')),
    h('p', { class: 'muted' }, t('home.academyText')),
    keyboard.el,
    fingerLegend(),
    h('a', { href: '/learn', class: 'btn' }, t('home.ctaLearn'), icon('arrowRight', 18)),
  );

  const gamesGrid = h('div', { class: 'grid-3' });
  void loadInto(gamesGrid, () => gamesApi.list(), ({ games }) =>
    games.map((game) =>
      h('a', { href: `/games/${game.slug}`, class: 'card card-link game-card' }, h('span', { class: 'feature-icon' }, icon(GAME_ICONS[game.slug] ?? 'gamepad', 22)), h('h3', null, pick(game.name)), h('p', { class: 'muted' }, pick(game.description))),
    ),
  );

  const user = getState().user;
  const compete = h(
    'section',
    { class: 'container section' },
    h(
      'div',
      { class: 'cta-band' },
      h('div', null, h('h2', null, t('home.competeTitle')), h('p', { class: 'muted' }, t('home.competeText'))),
      h(
        'div',
        { class: 'row' },
        user ? h('a', { href: `/u/${user.username}`, class: 'row' }, avatar(user.profile.avatar, user.profile.avatarColor, 36)) : null,
        h('a', { href: '/compete', class: 'btn' }, icon('trophy', 18), t('nav.compete')),
        user ? null : h('a', { href: '/register', class: 'btn btn-ghost' }, t('common.signUp')),
      ),
    ),
  );

  return {
    el: h(
      'div',
      { class: 'home' },
      hero,
      statsStrip,
      features,
      h('section', { class: 'container section grid-2 home-split' }, academy, ranking),
      h('section', { class: 'container section' }, h('div', { class: 'section-title' }, h('h2', null, t('home.gamesTitle')), h('a', { href: '/games', class: 'btn btn-ghost btn-sm' }, t('common.seeAll'))), gamesGrid),
      compete,
    ),
    destroy: () => box?.destroy(),
  };
};

export default HomePage;
