/**
 * Contrato de los videojuegos. Para añadir un juego: implementar GameModule,
 * registrarlo en registry.ts y añadir su fila en la tabla `games`.
 */
import type { LanguageCode } from '@manitype/core';

export interface GameResult {
  score: number;
  durationMs: number;
  wordsTyped: number;
  charsTyped: number;
  wpm: number;
  accuracy: number;
  levelReached: number;
  /** Titular propio del juego en la pantalla final (no se envía a la API). */
  highlight?: GameHighlight;
}

export interface GameHighlight {
  title: string;
  detail?: string;
  tone?: 'gold' | 'silver' | 'bronze' | 'muted';
}

export interface GameContext {
  language: LanguageCode;
  words: readonly string[];
  config: Record<string, number | string | boolean>;
  onEnd: (result: GameResult) => void;
}

export interface GameInstance {
  el: HTMLElement;
  start(): void;
  destroy(): void;
}

/** Opciones que el jugador elige en la pantalla de inicio (p. ej. nivel de Typing Rally). */
export interface GameSetup {
  el: HTMLElement;
  /** Valores elegidos; se mezclan con la configuración del juego al empezar. */
  values(): Record<string, number | string | boolean>;
}

export interface GameModule {
  create(ctx: GameContext): GameInstance;
  setup?(config: GameContext['config']): GameSetup;
}

/** Contadores comunes de pulsaciones para calcular WPM y precisión. */
export class KeystrokeCounter {
  keystrokes = 0;
  correct = 0;
  correctChars = 0;
  words = 0;
  readonly startedAt = performance.now();

  hit(): void {
    this.keystrokes++;
    this.correct++;
    this.correctChars++;
  }

  miss(): void {
    this.keystrokes++;
  }

  result(score: number, levelReached: number): GameResult {
    const durationMs = Math.max(1000, Math.round(performance.now() - this.startedAt));
    return {
      score: Math.round(score),
      durationMs,
      wordsTyped: this.words,
      charsTyped: this.correctChars,
      wpm: Math.round((this.correctChars / 5 / (durationMs / 60000)) * 100) / 100,
      accuracy: this.keystrokes ? Math.round((this.correct / this.keystrokes) * 10000) / 100 : 0,
      levelReached,
    };
  }
}
