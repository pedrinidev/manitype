/** Tabla de rutas: cada página se carga bajo demanda (code splitting). */
import type { RouteDef } from './router';

export const routes: RouteDef[] = [
  { path: '/', title: 'nav.home', load: () => import('../features/home/HomePage') },
  { path: '/test', title: 'nav.test', focus: true, load: () => import('../features/test/TestPage') },
  { path: '/practice', title: 'nav.practice', focus: true, load: () => import('../features/practice/PracticePage') },
  { path: '/learn', title: 'nav.learn', load: () => import('../features/learn/LearnPage') },
  { path: '/learn/lesson/:id', title: 'learn.lesson', focus: true, load: () => import('../features/learn/LessonPage') },
  { path: '/games', title: 'nav.games', load: () => import('../features/games/GamesPage') },
  { path: '/games/:slug', title: 'nav.games', focus: true, load: () => import('../features/games/GamePage') },
  { path: '/compete', title: 'nav.compete', load: () => import('../features/compete/CompetePage') },
  { path: '/compete/challenge/:id', title: 'nav.compete', focus: true, load: () => import('../features/compete/ChallengePage') },
  { path: '/compete/race/:code', title: 'nav.compete', focus: true, load: () => import('../features/compete/RacePage') },
  { path: '/stats', title: 'nav.stats', load: () => import('../features/stats/StatsPage') },
  { path: '/profile', title: 'nav.profile', load: () => import('../features/profile/MyProfileRedirect') },
  { path: '/u/:username', title: 'nav.profile', load: () => import('../features/profile/ProfilePage') },
  { path: '/settings', title: 'nav.settings', load: () => import('../features/settings/SettingsPage') },
  { path: '/login', title: 'nav.login', load: () => import('../features/auth/LoginPage') },
  { path: '/register', title: 'nav.register', load: () => import('../features/auth/RegisterPage') },
  { path: '/certificates', title: 'nav.certificates', auth: true, load: () => import('../features/certificates/CertificatesPage') },
  { path: '/verify', title: 'certs.verifyTitle', load: () => import('../features/certificates/VerifyPage') },
  { path: '/verify/:code', title: 'certs.verifyTitle', load: () => import('../features/certificates/VerifyPage') },
  { path: '/about/metrics', title: 'footer.formulas', load: () => import('../features/home/MetricsPage') },
  { path: '/admin', title: 'nav.admin', role: 'editor', load: () => import('../features/admin/AdminPage') },
];
