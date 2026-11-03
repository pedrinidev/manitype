/**
 * Puntuación de videojuegos compartida por cliente y servidor.
 * Los juegos calculan los puntos con estas funciones; el servidor valida
 * la plausibilidad del resultado con validateGameResult().
 */

export const GAME_SLUGS = ['typing-rally', 'word-kites', 'ice-cream-shop'] as const;
export type GameSlug = (typeof GAME_SLUGS)[number];

export function isGameSlug(value: unknown): value is GameSlug {
  return typeof value === 'string' && (GAME_SLUGS as readonly string[]).includes(value);
}

/** Combo (palabras seguidas sin fallar): +5 % por palabra, hasta ×1,5. */
export const MAX_COMBO_MULTIPLIER = 1.5;

export function comboMultiplier(combo: number): number {
  return Math.min(MAX_COMBO_MULTIPLIER, 1 + Math.max(0, combo) * 0.05);
}

/** Multiplicador por nivel/oleada: 1 + 0,25 × (nivel − 1). */
export function levelMultiplier(level: number): number {
  return 1 + 0.25 * (Math.max(1, level) - 1);
}

/**
 * Typing Rally: carrera contra rivales controlados por el juego. El coche del
 * jugador solo avanza con caracteres correctos; los rivales corren a un ritmo
 * fijado por el nivel. Ganar sube de nivel y quedar último lo baja.
 */
export const RALLY = {
  rivals: 3,
  maxLevel: 10,
  /** WPM del rival central en el nivel 1 y aumento por nivel. */
  baseWpm: 15,
  wpmPerLevel: 8,
  /** Los rivales corren a estas fracciones del ritmo del nivel. */
  rivalSpread: [0.85, 1, 1.15],
  /** Multiplicador de puntos por puesto (1.º, 2.º, 3.º, 4.º). */
  positionBonus: [1.5, 1.25, 1.1, 1],
  /** Longitud mínima del texto (caracteres) según la distancia elegida. */
  distances: { short: 90, medium: 170, long: 280 },
} as const;

export type RallyDistance = keyof typeof RALLY.distances;

export function isRallyDistance(value: unknown): value is RallyDistance {
  return typeof value === 'string' && Object.hasOwn(RALLY.distances, value);
}

export function clampRallyLevel(level: number): number {
  return Math.min(RALLY.maxLevel, Math.max(1, Math.round(Number.isFinite(level) ? level : 1)));
}

/** WPM objetivo de cada rival en un nivel. */
export function rallyRivalWpm(level: number): number[] {
  const base = RALLY.baseWpm + RALLY.wpmPerLevel * (clampRallyLevel(level) - 1);
  return RALLY.rivalSpread.map((factor) => Math.round(base * factor));
}

/** 10 puntos por carácter correcto × nivel × bonificación por puesto × precisión². */
export function rallyScore(correctChars: number, accuracy: number, position: number, level: number): number {
  const bonus = RALLY.positionBonus[Math.min(RALLY.positionBonus.length, Math.max(1, position)) - 1]!;
  const precision = Math.min(100, Math.max(0, accuracy)) / 100;
  return Math.round(Math.max(0, correctChars) * 10 * levelMultiplier(clampRallyLevel(level)) * bonus * precision * precision);
}

/** Nivel de la siguiente carrera: ganar sube, quedar último (o no terminar) baja. */
export function nextRallyLevel(level: number, position: number, racers = RALLY.rivals + 1): number {
  if (position <= 1) return clampRallyLevel(level + 1);
  if (position >= racers) return clampRallyLevel(level - 1);
  return clampRallyLevel(level);
}

/**
 * Cometas de Palabras (antes Globos de Palabras, adaptado para personas con
 * globofobia): cada cometa sube con una palabra y escribirla la atrapa.
 * 10 puntos por letra × multiplicador de oleada × combo (cometas seguidas sin
 * fallar ni dejar escapar ninguna, hasta ×1,5).
 */
export const KITES = {
  lives: 3,
  maxLives: 5,
  /** Cometas por oleada: base + extra × (oleada − 1). */
  baseKites: 6,
  extraPerWave: 2,
} as const;

export function kitesInWave(wave: number): number {
  return KITES.baseKites + KITES.extraPerWave * (Math.max(1, wave) - 1);
}

export function kiteWordPoints(word: string, wave: number, combo: number): number {
  return Math.round(word.length * 10 * levelMultiplier(wave) * comboMultiplier(combo));
}

/**
 * Heladería de Palabras: los clientes piden helados cuyos sabores son palabras.
 * Cada palabra escrita es una bola; servir rápido (con más de media paciencia)
 * da propina extra. Sin amenazas: si un cliente se cansa de esperar, se va y se
 * pierde una estrella de valoración; una racha de 10 bolas recupera una.
 */
export const ICE_CREAM = {
  stars: 3,
  customersPerLevel: 8,
  /** Multiplicador por servir con más de la mitad de la paciencia. */
  quickBonus: 1.25,
  /** Bolas seguidas sin fallar para recuperar una estrella. */
  starEvery: 10,
} as const;

/** Nivel según los clientes servidos: sube cada 8. */
export function iceCreamLevel(served: number): number {
  return 1 + Math.floor(Math.max(0, served) / ICE_CREAM.customersPerLevel);
}

/** Propina por bola: 10 por letra × nivel × racha × bonificación por rapidez. */
export function scoopPoints(word: string, level: number, combo: number, quick: boolean): number {
  return Math.round(word.length * 10 * levelMultiplier(level) * comboMultiplier(combo) * (quick ? ICE_CREAM.quickBonus : 1));
}
