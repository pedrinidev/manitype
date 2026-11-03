import { BACKSPACE, DELETE_WORD, replay } from '@manitype/core';
import { describe, expect, it, vi } from 'vitest';
import { addGuestResult, guestChallenge, guestNickname, guestPersonalBest, guestResults, saveGuestChallenge, saveGuestGame, saveGuestLesson, setGuestNickname } from '../src/app/guestData';
import { createInputCapture } from '../src/components/typing/inputCapture';
import { TypingBox, type TypingFinish } from '../src/components/typing/TypingBox';

function fire(el: HTMLTextAreaElement, value: string, inputType: string): void {
  el.value = value;
  el.dispatchEvent(new InputEvent('input', { inputType, bubbles: true }));
}

describe('captura de entrada', () => {
  it('normaliza inserciones, retrocesos y borrar palabra', () => {
    const keys: string[] = [];
    const capture = createInputCapture({ label: 'x', onKey: (k) => keys.push(k) });
    fire(capture.el, '  a', 'insertText');
    fire(capture.el, '  bc', 'insertText');
    fire(capture.el, ' ', 'deleteContentBackward');
    fire(capture.el, '', 'deleteWordBackward');
    fire(capture.el, '  \n', 'insertLineBreak');
    expect(keys).toEqual(['a', 'b', 'c', BACKSPACE, DELETE_WORD]);
    expect(capture.el.value).toBe('  ');
  });

  it('compone teclas muertas (´ + a = á) en un único carácter', () => {
    const keys: string[] = [];
    const capture = createInputCapture({ label: 'x', onKey: (k) => keys.push(k) });
    capture.el.dispatchEvent(new CompositionEvent('compositionstart'));
    fire(capture.el, '  ´', 'insertCompositionText');
    capture.el.value = '  á';
    capture.el.dispatchEvent(new CompositionEvent('compositionend', { data: 'á' }));
    expect(keys).toEqual(['á']);
  });
});

describe('TypingBox', () => {
  it('registra pulsaciones, pinta estados y termina con un registro reproducible', () => {
    let finished: TypingFinish | null = null;
    const box = new TypingBox({ text: 'ab', autofocus: false, onFinish: (f) => (finished = f) });
    document.body.appendChild(box.el);
    const input = box.el.querySelector('textarea')!;
    fire(input, '  a', 'insertText');
    fire(input, '  x', 'insertText');
    expect(box.el.querySelectorAll('.ch.x')).toHaveLength(1);
    expect(finished).toBeNull();
    fire(input, ' ', 'deleteContentBackward');
    fire(input, '  b', 'insertText');
    expect(finished).not.toBeNull();
    const result = finished!;
    expect(result.session.corrections).toBe(1);
    expect(result.log[0]?.[0]).toBe(0);
    const { metrics } = replay('ab', result.log);
    expect(metrics.errors).toBe(1);
    expect(metrics.correctChars).toBe(2);
    box.destroy();
  });

  it('Tab solicita reiniciar', () => {
    const onRestart = vi.fn();
    const box = new TypingBox({ text: 'abc', autofocus: false, onFinish: () => undefined, onRestart });
    box.el.querySelector('textarea')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }));
    expect(onRestart).toHaveBeenCalledTimes(1);
    box.destroy();
  });
});

describe('datos de invitado', () => {
  it('guarda resultados, récords, lecciones y juegos en el navegador', () => {
    const { metrics, stats } = replay('hola', [[0, 'h'], [200, 'o'], [400, 'l'], [600, 'a']], { collectStats: true });
    addGuestResult({ kind: 'test', mode: 'words', language: 'es', durationSeconds: null, metrics }, stats);
    expect(guestResults()).toHaveLength(1);
    expect(guestPersonalBest('es', 'words', null)).toBe(metrics.wpm);
    expect(guestPersonalBest('en', 'words', null)).toBeNull();

    const progress = saveGuestLesson(1, 10, 2, 20, 95, [10, 11]);
    expect(progress.completed).toBe(false);
    expect(saveGuestLesson(1, 11, 3, 25, 97, [10, 11])).toMatchObject({ completed: true, stars: 2 });

    expect(saveGuestGame('typing-rally', 0)).toEqual({ isRecord: false, previousBest: null });
    expect(saveGuestGame('typing-rally', 500)).toEqual({ isRecord: true, previousBest: 0 });
    expect(saveGuestGame('typing-rally', 300)).toEqual({ isRecord: false, previousBest: 500 });

    expect(guestChallenge('c1')).toBeNull();
    expect(saveGuestChallenge('c1', 40, 42, true)).toMatchObject({ bestScore: 40, attempts: 1, completed: true, improved: true });
    expect(saveGuestChallenge('c1', 30, 35, false)).toMatchObject({ bestScore: 40, bestWpm: 42, attempts: 2, completed: true, improved: false });
  });

  it('genera y valida el apodo de invitado', () => {
    const generated = guestNickname('Piloto');
    expect(generated).toMatch(/^Piloto \d{4}$/);
    expect(guestNickname('Otro')).toBe(generated);
    expect(setGuestNickname('  Ana   Rayo ')).toBe('Ana Rayo');
    expect(guestNickname('Piloto')).toBe('Ana Rayo');
    expect(setGuestNickname('<x>')).toBeNull();
    expect(guestNickname('Piloto')).toBe('Ana Rayo');
  });
});
