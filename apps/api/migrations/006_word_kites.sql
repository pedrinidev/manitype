-- Cometas de Palabras (2026-11-02): Globos de Palabras se adapta para personas
-- con globofobia (miedo a los globos y a sus estallidos). Las reglas y la
-- puntuación no cambian, así que se renombra el juego conservando su id,
-- su historial y su ranking. El logro se renombra y su regla apunta al nuevo
-- identificador (los logros de juego se evalúan por slug).
UPDATE games
   SET slug = 'word-kites',
       name = '{"es": "Cometas de Palabras", "en": "Word Kites"}'::jsonb,
       description = '{"es": "Cometas de colores suben por el cielo con una palabra cada una: escríbela para atraparla antes de que se aleje. Encadena cometas para multiplicar los puntos.", "en": "Colourful kites rise into the sky with a word each: type it to catch the kite before it drifts away. Chain catches to multiply your points."}'::jsonb
 WHERE slug = 'word-balloons';

UPDATE achievements
   SET code = 'kites_1500',
       icon = 'kite',
       name = '{"es": "Atrapacometas", "en": "Kite catcher"}'::jsonb,
       description = '{"es": "Consigue 1.500 puntos en Cometas de Palabras.", "en": "Score 1,500 points in Word Kites."}'::jsonb,
       rule = '{"type": "game_score", "game": "word-kites", "value": 1500}'::jsonb
 WHERE code = 'balloons_1500';
