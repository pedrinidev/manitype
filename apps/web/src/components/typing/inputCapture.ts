/**
 * Captura de escritura con un <textarea> oculto. Normaliza teclado físico,
 * teclas muertas (composition), teclados móviles e IME en una secuencia de
 * eventos: un carácter, BACKSPACE o DELETE_WORD.
 */
import { BACKSPACE, DELETE_WORD } from '@manitype/core';
import { h } from '../../lib/dom';

const SENTINEL = '  ';

export interface InputCaptureOptions {
  label: string;
  onKey: (key: string) => void;
  onKeydown?: (event: KeyboardEvent) => void;
  onFocusChange?: (focused: boolean) => void;
}

export interface InputCapture {
  el: HTMLTextAreaElement;
  focus(): void;
  isFocused(): boolean;
}

export function createInputCapture(options: InputCaptureOptions): InputCapture {
  let composing = false;
  const el = h('textarea', {
    class: 'typing-input',
    attrs: { 'aria-label': options.label, autocomplete: 'off', autocorrect: 'off', autocapitalize: 'off', spellcheck: 'false', 'data-autofocus': '' },
  });
  el.value = SENTINEL;

  const consume = (inputType: string) => {
    const value = el.value;
    el.value = SENTINEL;
    el.setSelectionRange(SENTINEL.length, SENTINEL.length);
    if (inputType === 'deleteWordBackward' || inputType === 'deleteSoftLineBackward' || inputType === 'deleteHardLineBackward') {
      options.onKey(DELETE_WORD);
    } else if (inputType.startsWith('delete')) {
      const removed = Math.max(1, SENTINEL.length - value.length);
      for (let i = 0; i < removed; i++) options.onKey(BACKSPACE);
    } else {
      const added = value.startsWith(SENTINEL) ? value.slice(SENTINEL.length) : value.replace(/^\s{0,2}/, '');
      for (const ch of added) {
        if (ch === '\n' || ch === '\r' || ch === '\t') continue;
        options.onKey(ch === ' ' ? ' ' : ch);
      }
    }
  };

  el.addEventListener('compositionstart', () => {
    composing = true;
  });
  el.addEventListener('compositionend', () => {
    composing = false;
    consume('insertText');
  });
  el.addEventListener('input', (e) => {
    if (composing || (e as InputEvent).isComposing) return;
    consume((e as InputEvent).inputType ?? 'insertText');
  });
  el.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') e.preventDefault();
    options.onKeydown?.(e);
  });
  el.addEventListener('focus', () => options.onFocusChange?.(true));
  el.addEventListener('blur', () => options.onFocusChange?.(false));

  return {
    el,
    focus: () => el.focus({ preventScroll: true }),
    isFocused: () => document.activeElement === el,
  };
}

export { BACKSPACE, DELETE_WORD };
