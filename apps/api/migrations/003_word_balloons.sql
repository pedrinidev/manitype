-- Globos de Palabras sustituye a Word Challenge (2026-11-02).
-- Igual que en 002: se desactivan el juego y su logro conservando el
-- historial; el nuevo juego y su logro los inserta el seed (npm run db:seed).
UPDATE games SET is_enabled = false WHERE slug = 'word-challenge';
UPDATE achievements SET is_active = false WHERE code = 'challenge_1500';
