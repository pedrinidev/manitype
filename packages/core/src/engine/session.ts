/**
 * Motor de escritura: máquina de estados por carácter.
 *
 * Reglas (ver docs/metrics.md):
 * - La posición `i` de la entrada se compara con `target[i]`.
 * - Una pulsación incorrecta cuenta como error aunque se corrija después.
 * - En modo `stopOnError` el cursor no avanza tras un error y los retrocesos se
 *   ignoran: el error nunca se escribe, así que borrar solo quitaría letras
 *   correctas (en Typing Rally hacía retroceder el coche).
 * - Cada carácter borrado (retroceso o borrar palabra) suma un retroceso.
 * - La prueba termina cuando la última posición está escrita correctamente;
 *   si es errónea, se ignoran caracteres extra hasta que se borre.
 * - Una corrección es una posición con error previo que termina escrita correctamente.
 */

export const BACKSPACE = '\b';
/** Ctrl/Alt + Retroceso: borra la palabra anterior. */
export const DELETE_WORD = '\u0017';

/** Evento del registro: [milisegundos desde la primera pulsación, tecla]. */
export type Keystroke = readonly [t: number, k: string];

export const CHAR_PENDING = 0;
export const CHAR_CORRECT = 1;
export const CHAR_INCORRECT = 2;
export const CHAR_CORRECTED = 3;
export type CharStatus = 0 | 1 | 2 | 3;

export interface SessionOptions {
  stopOnError?: boolean;
}

export type InputEffect =
  | { type: 'type'; pos: number; correct: boolean; advanced: boolean }
  /** Se eliminaron las posiciones [to, from). La nueva posición es `to`. */
  | { type: 'delete'; from: number; to: number }
  | { type: 'none' };

const NONE: InputEffect = { type: 'none' };

export class TypingSession {
  readonly target: string;
  readonly stopOnError: boolean;
  readonly log: Keystroke[] = [];
  /** Estado visual por posición del texto objetivo. */
  readonly status: Uint8Array;

  typedKeystrokes = 0;
  correctKeystrokes = 0;
  errors = 0;
  backspaces = 0;
  corrections = 0;
  /** Posiciones del texto actual que coinciden con el objetivo. */
  correctChars = 0;
  lastTime = 0;

  private readonly typed: string[] = [];
  private readonly hadError: Uint8Array;

  constructor(target: string, options: SessionOptions = {}) {
    this.target = target;
    this.stopOnError = options.stopOnError ?? false;
    this.status = new Uint8Array(target.length);
    this.hadError = new Uint8Array(target.length);
  }

  get position(): number {
    return this.typed.length;
  }

  /** Termina cuando la última posición está escrita y es correcta. */
  get finished(): boolean {
    const last = this.target.length - 1;
    return this.typed.length >= this.target.length && this.typed[last] === this.target[last];
  }

  get uncorrectedErrors(): number {
    return this.typed.length - this.correctChars;
  }

  get input(): string {
    return this.typed.join('');
  }

  /** Aplica un evento. `t` son milisegundos desde la primera pulsación. */
  apply(key: string, t: number): InputEffect {
    if (this.finished) return NONE;
    this.log.push([t, key]);
    this.lastTime = t;
    if (key === BACKSPACE || key === DELETE_WORD) {
      if (this.stopOnError) return NONE;
      return key === BACKSPACE ? this.deleteChars(1) : this.deleteChars(this.wordDeleteLength());
    }
    return this.typeChar(key);
  }

  private typeChar(key: string): InputEffect {
    const pos = this.typed.length;
    // Texto completo con el último carácter erróneo: hay que borrar antes de seguir.
    if (pos >= this.target.length) return NONE;
    const correct = key === this.target[pos];
    this.typedKeystrokes++;
    if (correct) this.correctKeystrokes++;
    else this.errors++;

    if (!correct && this.stopOnError) {
      this.hadError[pos] = 1;
      return { type: 'type', pos, correct: false, advanced: false };
    }

    this.typed.push(key);
    if (correct) {
      this.correctChars++;
      if (this.hadError[pos]) {
        this.corrections++;
        this.hadError[pos] = 0;
        this.status[pos] = CHAR_CORRECTED;
      } else {
        this.status[pos] = CHAR_CORRECT;
      }
    } else {
      this.hadError[pos] = 1;
      this.status[pos] = CHAR_INCORRECT;
    }
    return { type: 'type', pos, correct, advanced: true };
  }

  private deleteChars(count: number): InputEffect {
    const from = this.typed.length;
    const n = Math.min(count, from);
    if (n <= 0) return NONE;
    for (let i = 0; i < n; i++) {
      const pos = this.typed.length - 1;
      const char = this.typed.pop();
      if (char === this.target[pos]) this.correctChars--;
      this.status[pos] = CHAR_PENDING;
    }
    this.backspaces += n;
    return { type: 'delete', from, to: from - n };
  }

  /** Espacios finales + la palabra anterior de la entrada actual. */
  private wordDeleteLength(): number {
    let i = this.typed.length;
    while (i > 0 && this.typed[i - 1] === ' ') i--;
    while (i > 0 && this.typed[i - 1] !== ' ') i--;
    return this.typed.length - i;
  }
}
