import { describe, expect, it } from 'vitest';
import { gameCover } from '../src/features/games/covers';

describe('portadas de los juegos', () => {
  it('dibuja una escena propia para cada juego, decorativa para los lectores de pantalla', () => {
    for (const [slug, scene] of [['typing-rally', '.cv-rally'], ['word-kites', '.cv-kites'], ['ice-cream-shop', '.cv-icecream']]) {
      const cover = gameCover(slug!);
      expect(cover.getAttribute('aria-hidden')).toBe('true');
      expect(cover.querySelector(scene!)).not.toBeNull();
      expect(cover.querySelectorAll('svg').length).toBeGreaterThan(0);
      // La mecánica se ve de un vistazo: una palabra con letras ya escritas.
      expect(cover.querySelector('.cv-done')?.textContent).not.toBe('');
    }
  });

  it('usa el mismo arte que el juego y se adapta al tamaño', () => {
    expect(gameCover('typing-rally').querySelectorAll('svg.car')).toHaveLength(2);
    expect(gameCover('word-kites').querySelectorAll('svg.kt-shape')).toHaveLength(3);
    expect(gameCover('ice-cream-shop').querySelectorAll('svg.ic-person-svg')).toHaveLength(2);
    expect(gameCover('word-kites', 'hero').classList.contains('game-cover-hero')).toBe(true);
    expect(gameCover('word-kites', 'mini').classList.contains('game-cover-mini')).toBe(true);
  });

  it('un juego sin ilustración muestra su icono', () => {
    const cover = gameCover('juego-nuevo');
    expect(cover.querySelector('.cv-fallback svg')).not.toBeNull();
  });
});
