/**
 * Caja de escritura en tiempo real sobre el motor del núcleo (TypingSession).
 *
 * Rendimiento: el texto se pinta una vez (por bloques) y cada pulsación solo
 * modifica la clase del carácter afectado y la posición del cursor.
 * Entrada: <textarea> oculto + eventos input/composition, compatible con teclas
 * muertas (´ ¨), teclados móviles e IME. Tab reinicia, Esc pausa (si procede).
 */
import {
  BACKSPACE, CHAR_CORRECT, CHAR_CORRECTED, CHAR_INCORRECT, DELETE_WORD, TypingSession, accuracyOf, wordsPerMinute,
  type InputEffect, type Keystroke,
} from '@manitype/core';
import { h } from '../../lib/dom';
import { t } from '../../lib/i18n';
import { num } from '../../lib/format';
import { icon } from '../icons';
import { createInputCapture, type InputCapture } from './inputCapture';
import type { Keyboard } from './Keyboard';
import { playKeySound } from './sound';

export interface LiveStats {
  elapsedMs: number;
  wpm: number;
  accuracy: number;
  errors: number;
  position: number;
  /** Caracteres correctos en la entrada (no incluye errores sin corregir). */
  correctChars: number;
  total: number;
  remainingMs: number | null;
}

export interface TypingFinish {
  session: TypingSession;
  log: Keystroke[];
  elapsedMs: number;
}

export interface TypingBoxOptions {
  text: string;
  stopOnError?: boolean;
  timeLimitMs?: number;
  pausable?: boolean;
  caretStyle?: 'line' | 'block' | 'underline';
  lines?: number;
  sound?: boolean;
  keyboard?: Keyboard | null;
  autofocus?: boolean;
  onStart?: () => void;
  onProgress?: (live: LiveStats) => void;
  onFinish: (finish: TypingFinish) => void;
  onRestart?: () => void;
}

const CHUNK = 400;
const TICK_MS = 100;

export class TypingBox {
  readonly el: HTMLElement;
  private options: TypingBoxOptions;
  private session!: TypingSession;
  private chars: HTMLSpanElement[] = [];
  private wordOfChar!: Int32Array;
  private totalWords = 0;
  private rendered = 0;
  private startAt = 0;
  private pausedTotal = 0;
  private pausedAt = 0;
  private running = false;
  private finished = false;
  private paused = false;
  private scrollLine = 0;
  private timer: number | null = null;
  private readonly textEl: HTMLDivElement;
  private readonly caret: HTMLDivElement;
  private readonly capture: InputCapture;
  private readonly box: HTMLDivElement;
  private readonly overlay: HTMLDivElement;
  private readonly hudMain: HTMLSpanElement;
  private readonly hudWpm: HTMLElement;
  private readonly hudAcc: HTMLElement;
  private readonly progressBar: HTMLSpanElement;
  private readonly capsWarning: HTMLSpanElement;
  private readonly status: HTMLDivElement;
  private resizeObserver: ResizeObserver | null = null;

  constructor(options: TypingBoxOptions) {
    this.options = options;
    this.textEl = h('div', { class: 'typing-text', attrs: { 'aria-hidden': 'true' } });
    this.caret = h('div', { class: 'caret', attrs: { 'aria-hidden': 'true' } });
    this.capture = createInputCapture({
      label: t('typing.area'),
      onKey: (key) => {
        if (!this.finished && !this.paused) this.handle(key);
      },
      onKeydown: (e) => this.onKeydown(e),
      onFocusChange: (focused) => {
        if (!focused && this.options.pausable) this.pause();
        this.updateFocusState();
      },
    });
    this.overlay = h('div', { class: 'typing-overlay' });
    this.box = h('div', { class: 'typing-box', style: { '--lines': String(options.lines ?? 3) } }, h('div', { class: 'typing-viewport' }, this.textEl, this.caret), this.capture.el, this.overlay);
    this.hudMain = h('span', { class: 'hud-main' });
    this.hudWpm = h('b', null, '—');
    this.hudAcc = h('b', null, '—');
    this.progressBar = h('span');
    this.capsWarning = h('span', { class: 'caps', hidden: true }, t('typing.capsLock'));
    this.status = h('div', { class: 'sr-only', attrs: { 'aria-live': 'polite' } });
    this.el = h(
      'div',
      { class: 'typing', dataset: { caret: options.caretStyle ?? 'line' } },
      h('div', { class: 'typing-hud' }, this.hudMain, h('div', { class: 'hud-live' }, h('span', { class: 'hud-item' }, this.hudWpm, ` ${t('common.wpm')}`), h('span', { class: 'hud-item' }, this.hudAcc, ' %'))),
      this.box,
      h('div', { class: 'typing-progress' }, this.progressBar),
      h(
        'div',
        { class: 'typing-foot' },
        h('span', null, h('kbd', null, 'Tab'), ` ${t('typing.restartHint').split('·')[1]?.trim() ?? ''}`, options.pausable ? [' · ', h('kbd', null, 'Esc'), ` ${t('typing.pauseHint').split('·')[1]?.trim() ?? ''}`] : null),
        this.capsWarning,
      ),
      this.status,
    );
    this.bindEvents();
    this.load(options.text);
  }

  // ---------------------------------------------------------------- API pública
  focus(): void {
    this.capture.focus();
    this.updateFocusState();
  }

  /** Sustituye el texto y reinicia el estado. */
  reset(text = this.options.text, overrides: Partial<TypingBoxOptions> = {}): void {
    this.options = { ...this.options, ...overrides, text };
    this.stopTimer();
    this.setTypingClass(false);
    this.load(text);
    this.focus();
  }

  pause(): void {
    if (!this.running || this.paused || !this.options.pausable) return;
    this.paused = true;
    this.pausedAt = performance.now();
    this.box.classList.add('paused');
    this.overlay.replaceChildren(h('span', null, icon('pause', 16), `${t('typing.paused')} · ${t('typing.pausedHint')}`));
    this.setTypingClass(false);
  }

  resume(): void {
    if (!this.paused) return;
    this.pausedTotal += performance.now() - this.pausedAt;
    this.paused = false;
    this.box.classList.remove('paused');
    this.setTypingClass(true);
    this.focus();
  }

  get isRunning(): boolean {
    return this.running && !this.finished;
  }

  /** Posición actual en el texto (para animaciones como el coche de Typing Rally). */
  get position(): number {
    return this.session.position;
  }

  get length(): number {
    return this.session.target.length;
  }

  /** Termina ya: onFinish recibe lo escrito hasta ahora (p. ej. al cerrarse la meta). */
  stop(): void {
    this.finish();
  }

  destroy(): void {
    this.stopTimer();
    this.resizeObserver?.disconnect();
    this.setTypingClass(false);
  }

  // ---------------------------------------------------------------- Renderizado
  private load(text: string): void {
    this.session = new TypingSession(text, { stopOnError: this.options.stopOnError });
    this.running = false;
    this.finished = false;
    this.paused = false;
    this.pausedTotal = 0;
    this.scrollLine = 0;
    this.chars = new Array(text.length);
    this.wordOfChar = new Int32Array(text.length);
    let word = 0;
    for (let i = 0; i < text.length; i++) {
      this.wordOfChar[i] = word;
      if (text[i] === ' ') word++;
    }
    this.totalWords = text.length ? word + 1 : 0;
    this.textEl.replaceChildren();
    this.textEl.style.transform = '';
    this.rendered = 0;
    this.renderUntil(Math.min(text.length, CHUNK));
    this.box.classList.remove('paused');
    this.el.classList.remove('is-running', 'is-finished');
    this.hudWpm.textContent = '—';
    this.hudAcc.textContent = '—';
    this.progressBar.style.width = '0%';
    this.updateHud(0);
    this.highlightNext();
    requestAnimationFrame(() => this.moveCaret());
  }

  /** Pinta palabras completas hasta cubrir `end` caracteres. */
  private renderUntil(end: number): void {
    const text = this.session.target;
    if (this.rendered >= text.length) return;
    let target = Math.min(text.length, end);
    while (target < text.length && text[target - 1] !== ' ') target++;
    const frag = document.createDocumentFragment();
    let wordEl: HTMLSpanElement | null = null;
    for (let i = this.rendered; i < target; i++) {
      if (!wordEl) wordEl = h('span', { class: 'w' });
      const char = text[i] ?? '';
      const span = document.createElement('span');
      span.className = char === ' ' ? 'ch sp' : 'ch';
      span.textContent = char;
      wordEl.appendChild(span);
      this.chars[i] = span;
      if (char === ' ' || i === target - 1) {
        frag.appendChild(wordEl);
        wordEl = null;
      }
    }
    this.textEl.appendChild(frag);
    this.rendered = target;
  }

  private paint(effect: InputEffect): void {
    if (effect.type === 'type') {
      const span = this.chars[effect.pos];
      if (!span) return;
      if (!effect.advanced) {
        span.classList.remove('shake');
        void span.offsetWidth;
        span.classList.add('shake');
        return;
      }
      span.classList.remove('c', 'x', 'f');
      const status = this.session.status[effect.pos];
      span.classList.add(status === CHAR_CORRECT ? 'c' : status === CHAR_CORRECTED ? 'f' : status === CHAR_INCORRECT ? 'x' : 'c');
    } else if (effect.type === 'delete') {
      for (let i = effect.to; i < effect.from; i++) this.chars[i]?.classList.remove('c', 'x', 'f');
    }
    if (this.session.position + CHUNK / 2 > this.rendered) this.renderUntil(this.rendered + CHUNK);
    this.moveCaret();
    this.highlightNext();
  }

  private lineHeight(): number {
    return parseFloat(getComputedStyle(this.textEl).lineHeight) || 40;
  }

  private moveCaret(): void {
    const pos = this.session.position;
    const atEnd = pos >= this.session.target.length;
    const span = this.chars[Math.min(pos, this.session.target.length - 1)];
    if (!span) return;
    const lh = this.lineHeight();
    const line = Math.round(span.offsetTop / lh);
    if (line > this.scrollLine + 1 || line < this.scrollLine) {
      this.scrollLine = Math.max(0, line - 1);
      this.textEl.style.transform = `translateY(${-this.scrollLine * lh}px)`;
    }
    const x = span.offsetLeft + (atEnd ? span.offsetWidth : 0);
    const y = span.offsetTop - this.scrollLine * lh;
    this.caret.style.transform = `translate(${x}px, ${y}px)`;
  }

  private highlightNext(): void {
    const next = this.session.target[this.session.position] ?? null;
    this.options.keyboard?.highlight(this.finished ? null : next);
  }

  // ---------------------------------------------------------------- Entrada
  private bindEvents(): void {
    this.box.addEventListener('mousedown', (e) => {
      e.preventDefault();
      if (this.paused) this.resume();
      this.focus();
    });
    this.resizeObserver = new ResizeObserver(() => this.moveCaret());
    this.resizeObserver.observe(this.box);
    if (this.options.autofocus !== false) requestAnimationFrame(() => this.focus());
  }

  private onKeydown(e: KeyboardEvent): void {
    this.capsWarning.hidden = !e.getModifierState?.('CapsLock');
    this.options.keyboard?.press(e.code);
    if (e.key === 'Tab') {
      e.preventDefault();
      this.options.onRestart?.();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      if (this.options.pausable && this.running && !this.finished) {
        if (this.paused) this.resume();
        else this.pause();
      } else {
        this.options.onRestart?.();
      }
    } else if (this.paused) {
      this.resume();
    }
  }

  private handle(key: string): void {
    const now = performance.now();
    if (!this.running) {
      if (key === BACKSPACE || key === DELETE_WORD) return;
      this.running = true;
      this.startAt = now;
      this.el.classList.add('is-running');
      this.setTypingClass(true);
      this.startTimer();
      this.options.onStart?.();
    }
    const elapsed = Math.round(now - this.startAt - this.pausedTotal);
    if (this.options.timeLimitMs !== undefined && elapsed >= this.options.timeLimitMs) return this.finish();
    const effect = this.session.apply(key, Math.max(elapsed, this.session.lastTime));
    if (this.options.sound && effect.type === 'type') playKeySound(effect.correct);
    this.paint(effect);
    if (this.session.finished) this.finish();
  }

  // ---------------------------------------------------------------- Tiempo
  private elapsed(): number {
    if (!this.running) return 0;
    const reference = this.paused ? this.pausedAt : performance.now();
    return Math.max(0, reference - this.startAt - this.pausedTotal);
  }

  private startTimer(): void {
    this.stopTimer();
    this.timer = window.setInterval(() => {
      const elapsed = this.elapsed();
      if (this.options.timeLimitMs !== undefined && elapsed >= this.options.timeLimitMs) return this.finish();
      this.updateHud(elapsed);
    }, TICK_MS);
  }

  private stopTimer(): void {
    if (this.timer !== null) window.clearInterval(this.timer);
    this.timer = null;
  }

  private updateHud(elapsed: number): void {
    const limit = this.options.timeLimitMs;
    const s = this.session;
    if (limit !== undefined) {
      this.hudMain.textContent = String(Math.max(0, Math.ceil((limit - elapsed) / 1000)));
      this.progressBar.style.width = `${Math.min(100, (elapsed / limit) * 100)}%`;
    } else {
      const word = s.position >= s.target.length ? this.totalWords : (this.wordOfChar[s.position] ?? 0);
      this.hudMain.textContent = `${word}/${this.totalWords}`;
      this.progressBar.style.width = `${s.target.length ? (s.position / s.target.length) * 100 : 0}%`;
    }
    if (elapsed >= 1000) {
      const wpm = wordsPerMinute(s.correctChars, elapsed);
      this.hudWpm.textContent = num(wpm);
      this.hudAcc.textContent = num(accuracyOf(s.correctKeystrokes, s.typedKeystrokes));
      this.options.onProgress?.({
        elapsedMs: elapsed,
        wpm,
        accuracy: accuracyOf(s.correctKeystrokes, s.typedKeystrokes),
        errors: s.errors,
        position: s.position,
        correctChars: s.correctChars,
        total: s.target.length,
        remainingMs: limit !== undefined ? Math.max(0, limit - elapsed) : null,
      });
    }
  }

  private finish(): void {
    if (this.finished) return;
    this.finished = true;
    this.running = false;
    this.stopTimer();
    const elapsedMs = this.options.timeLimitMs !== undefined && !this.session.finished ? this.options.timeLimitMs : this.session.lastTime;
    this.updateHud(elapsedMs);
    this.el.classList.remove('is-running');
    this.el.classList.add('is-finished');
    this.setTypingClass(false);
    this.highlightNext();
    this.status.textContent = t('results.title');
    this.options.onFinish({ session: this.session, log: [...this.session.log], elapsedMs });
  }

  private updateFocusState(): void {
    const focused = this.capture.isFocused();
    this.box.classList.toggle('blurred', !focused && !this.finished && !this.paused);
    if (!focused && !this.paused) this.overlay.replaceChildren(h('span', null, icon('keyboard', 16), t('typing.clickToFocus')));
  }

  private setTypingClass(active: boolean): void {
    document.querySelector('.app-shell')?.classList.toggle('is-typing', active);
  }
}
