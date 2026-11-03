-- Heladería de Palabras sustituye a Escapa de la Lava (2026-11-02): la lava,
-- la altura y el encierro del volcán podían incomodar a personas con
-- pirofobia, acrofobia o claustrofobia. Igual que en 002–004: se desactivan
-- el juego y su logro conservando el historial; el seed inserta los nuevos.
UPDATE games SET is_enabled = false WHERE slug = 'lava-escape';
UPDATE achievements SET is_active = false WHERE code = 'lava_2000';
