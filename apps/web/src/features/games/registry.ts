import type { GameModule } from './types';

/** Registro de juegos con carga diferida (cada juego es un fragmento JS independiente). */
export const GAME_REGISTRY: Record<string, () => Promise<{ default: GameModule }>> = {
  'typing-rally': () => import('./rally'),
  'word-kites': () => import('./kites'),
  'ice-cream-shop': () => import('./iceCream'),
};

export const GAME_ICONS: Record<string, string> = {
  'typing-rally': 'car',
  'word-kites': 'kite',
  'ice-cream-shop': 'icecream',
};
