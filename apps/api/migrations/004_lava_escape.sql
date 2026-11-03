-- Escapa de la Lava sustituye a Typing Survival (2026-11-02).
-- Igual que en 002 y 003: se desactivan el juego y su logro conservando el
-- historial; el nuevo juego y su logro los inserta el seed (npm run db:seed).
UPDATE games SET is_enabled = false WHERE slug = 'typing-survival';
UPDATE achievements SET is_active = false WHERE code = 'survival_2000';
