/** Catálogos iniciales: idiomas, juegos y logros (reglas verificables). */
import type { AchievementRule } from '@manitype/core';

export const LANGUAGE_ROWS = [
  { code: 'es', name: 'Spanish', nativeName: 'Español' },
  { code: 'en', name: 'English', nativeName: 'English' },
];

export const GAME_ROWS = [
  {
    slug: 'typing-rally',
    name: { es: 'Typing Rally', en: 'Typing Rally' },
    description: {
      es: 'Carrera de coches contra tres rivales: tu coche avanza con cada letra correcta. Gana para subir de nivel y enfrentarte a pilotos más rápidos.',
      en: 'A car race against three rivals: your car moves with every correct letter. Win to level up and face faster drivers.',
    },
    config: { finishGraceSeconds: 15 },
    sortOrder: 1,
  },
  {
    slug: 'word-kites',
    name: { es: 'Cometas de Palabras', en: 'Word Kites' },
    description: {
      es: 'Cometas de colores suben por el cielo con una palabra cada una: escríbela para atraparla antes de que se aleje. Encadena cometas para multiplicar los puntos.',
      en: 'Colourful kites rise into the sky with a word each: type it to catch the kite before it drifts away. Chain catches to multiply your points.',
    },
    config: { lives: 3 },
    sortOrder: 2,
  },
  {
    slug: 'ice-cream-shop',
    name: { es: 'Heladería de Palabras', en: 'Word Ice Cream Shop' },
    description: {
      es: 'Los clientes piden helados y cada sabor es una palabra: escríbela para servir la bola antes de que se cansen de esperar. Sirve rápido para ganar propinas y mantener tus estrellas.',
      en: 'Customers order ice cream and every flavour is a word: type it to serve the scoop before they get tired of waiting. Serve fast to earn tips and keep your stars.',
    },
    config: { patienceSeconds: 13 },
    sortOrder: 3,
  },
];

interface AchievementSeed {
  code: string;
  category: string;
  icon: string;
  name: { es: string; en: string };
  description: { es: string; en: string };
  rule: AchievementRule;
  xpReward: number;
  rewardTheme?: string;
}

const a = (
  code: string,
  category: string,
  icon: string,
  rule: AchievementRule,
  xpReward: number,
  es: [string, string],
  en: [string, string],
  rewardTheme?: string,
): AchievementSeed => ({ code, category, icon, rule, xpReward, name: { es: es[0], en: en[0] }, description: { es: es[1], en: en[1] }, rewardTheme });

export const ACHIEVEMENT_ROWS: AchievementSeed[] = [
  a('first_test', 'tests', 'flag', { type: 'tests_completed', value: 1 }, 20, ['Primera prueba', 'Completa tu primera prueba de velocidad.'], ['First test', 'Complete your first speed test.']),
  a('tests_25', 'tests', 'stack', { type: 'tests_completed', value: 25 }, 50, ['Constancia', 'Completa 25 pruebas.'], ['Consistency', 'Complete 25 tests.']),
  a('tests_100', 'tests', 'trophy', { type: 'tests_completed', value: 100 }, 150, ['Centenario', 'Completa 100 pruebas.'], ['Centurion', 'Complete 100 tests.']),
  a('wpm_30', 'speed', 'gauge', { type: 'wpm', value: 30 }, 30, ['30 WPM', 'Alcanza 30 palabras por minuto netas.'], ['30 WPM', 'Reach 30 net words per minute.']),
  a('wpm_50', 'speed', 'gauge', { type: 'wpm', value: 50 }, 60, ['50 WPM', 'Alcanza 50 palabras por minuto netas. Desbloquea el tema Sunset.'], ['50 WPM', 'Reach 50 net words per minute. Unlocks the Sunset theme.'], 'sunset'),
  a('wpm_80', 'speed', 'rocket', { type: 'wpm', value: 80 }, 120, ['80 WPM', 'Alcanza 80 palabras por minuto netas.'], ['80 WPM', 'Reach 80 net words per minute.']),
  a('wpm_100', 'speed', 'rocket', { type: 'wpm', value: 100 }, 250, ['100 WPM', 'Alcanza 100 palabras por minuto netas.'], ['100 WPM', 'Reach 100 net words per minute.']),
  a('accuracy_95', 'accuracy', 'target', { type: 'accuracy', value: 95 }, 30, ['Precisión 95 %', 'Termina una prueba de al menos 100 pulsaciones con un 95 % de precisión.'], ['95% accuracy', 'Finish a test of at least 100 keystrokes with 95% accuracy.']),
  a('accuracy_99', 'accuracy', 'target', { type: 'accuracy', value: 99 }, 100, ['Precisión 99 %', 'Termina una prueba de al menos 100 pulsaciones con un 99 % de precisión. Desbloquea el tema Sakura.'], ['99% accuracy', 'Finish a test of at least 100 keystrokes with 99% accuracy. Unlocks the Sakura theme.'], 'sakura'),
  a('streak_3', 'streak', 'flame', { type: 'streak', value: 3 }, 30, ['Racha de 3 días', 'Practica tres días seguidos.'], ['3-day streak', 'Practice three days in a row.']),
  a('streak_7', 'streak', 'flame', { type: 'streak', value: 7 }, 80, ['Siete días seguidos', 'Practica siete días consecutivos. Desbloquea el tema Neon.'], ['Seven days in a row', 'Practice seven consecutive days. Unlocks the Neon theme.'], 'neon'),
  a('streak_30', 'streak', 'flame', { type: 'streak', value: 30 }, 300, ['Racha de 30 días', 'Practica treinta días consecutivos.'], ['30-day streak', 'Practice thirty consecutive days.']),
  a('words_1000', 'volume', 'keyboard', { type: 'words_typed', value: 1000 }, 40, ['Mil palabras', 'Escribe 1.000 palabras correctas en total.'], ['A thousand words', 'Type 1,000 correct words in total.']),
  a('words_10000', 'volume', 'keyboard', { type: 'words_typed', value: 10000 }, 150, ['Diez mil palabras', 'Escribe 10.000 palabras correctas en total.'], ['Ten thousand words', 'Type 10,000 correct words in total.']),
  a('practice_60', 'volume', 'clock', { type: 'practice_minutes', value: 60 }, 50, ['Una hora de práctica', 'Acumula 60 minutos de práctica.'], ['One hour of practice', 'Accumulate 60 minutes of practice.']),
  a('lesson_first', 'academy', 'book', { type: 'lessons_completed', value: 1 }, 20, ['Primera lección', 'Completa tu primera lección de la academia.'], ['First lesson', 'Complete your first academy lesson.']),
  a('lessons_10', 'academy', 'book', { type: 'lessons_completed', value: 10 }, 80, ['Estudiante aplicado', 'Completa 10 lecciones.'], ['Dedicated student', 'Complete 10 lessons.']),
  a('lessons_25', 'academy', 'graduation', { type: 'lessons_completed', value: 25 }, 200, ['Graduado', 'Completa 25 lecciones.'], ['Graduate', 'Complete 25 lessons.']),
  a('game_first', 'games', 'gamepad', { type: 'games_played', value: 1 }, 15, ['A jugar', 'Termina tu primera partida.'], ["Let's play", 'Finish your first game.']),
  a('rally_2000', 'games', 'car', { type: 'game_score', game: 'typing-rally', value: 2000 }, 60, ['Piloto', 'Consigue 2.000 puntos en una carrera de Typing Rally.'], ['Racer', 'Score 2,000 points in a Typing Rally race.']),
  a('kites_1500', 'games', 'kite', { type: 'game_score', game: 'word-kites', value: 1500 }, 60, ['Atrapacometas', 'Consigue 1.500 puntos en Cometas de Palabras.'], ['Kite catcher', 'Score 1,500 points in Word Kites.']),
  a('icecream_2000', 'games', 'icecream', { type: 'game_score', game: 'ice-cream-shop', value: 2000 }, 60, ['Heladero estrella', 'Consigue 2.000 puntos de propinas en la Heladería de Palabras.'], ['Star scooper', 'Earn 2,000 tip points in the Word Ice Cream Shop.']),
  a('challenge_first', 'competition', 'medal', { type: 'challenges_completed', value: 1 }, 40, ['Reto superado', 'Cumple el objetivo de un desafío.'], ['Challenge accepted', 'Meet the goal of a challenge.']),
  a('race_first', 'competition', 'flag', { type: 'races_completed', value: 1 }, 30, ['En la parrilla', 'Termina tu primera carrera multijugador.'], ['On the grid', 'Finish your first multiplayer race.']),
  a('race_win', 'competition', 'crown', { type: 'races_won', value: 1 }, 80, ['Primera victoria', 'Gana una carrera multijugador.'], ['First victory', 'Win a multiplayer race.']),
  a('level_5', 'level', 'star', { type: 'level', value: 5 }, 0, ['Nivel 5', 'Alcanza el nivel 5.'], ['Level 5', 'Reach level 5.']),
  a('level_10', 'level', 'star', { type: 'level', value: 10 }, 0, ['Nivel 10', 'Alcanza el nivel 10.'], ['Level 10', 'Reach level 10.']),
  a('level_25', 'level', 'star', { type: 'level', value: 25 }, 0, ['Nivel 25', 'Alcanza el nivel 25.'], ['Level 25', 'Reach level 25.']),
];
