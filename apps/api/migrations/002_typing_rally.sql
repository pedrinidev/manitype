-- Typing Rally sustituye a Typing Invaders (2026-11-02).
-- No se borra nada: el juego y su logro se desactivan y el historial de
-- partidas se conserva. El nuevo juego y su logro los inserta el seed
-- (npm run db:seed), igual que en una base de datos nueva.
UPDATE games SET is_enabled = false WHERE slug = 'typing-invaders';
UPDATE achievements SET is_active = false WHERE code = 'invaders_2000';
