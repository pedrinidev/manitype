import { describe, expect, it } from 'vitest';
import { readableOn } from '../src/app/store';
import { radioKeys, segmented } from '../src/components/ui';

const press = (el: Element, key: string) => el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));

describe('accesibilidad de controles', () => {
  it('los grupos de radio se recorren con flechas, Inicio y Fin', () => {
    let value = 'b';
    const group = segmented('demo', [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }, { value: 'c', label: 'C' }], value, (v) => (value = v), 'Demo');
    document.body.append(group);
    const radios = [...group.querySelectorAll<HTMLButtonElement>('[role="radio"]')];
    // Solo la opción marcada está en el orden de tabulación.
    expect(radios.map((r) => r.tabIndex)).toEqual([-1, 0, -1]);
    radios[1]!.focus();
    press(radios[1]!, 'ArrowRight');
    expect(value).toBe('c');
    expect(document.activeElement).toBe(radios[2]);
    press(radios[2]!, 'ArrowRight');
    expect(value).toBe('a');
    press(radios[0]!, 'End');
    expect(value).toBe('c');
    press(radios[2]!, 'Home');
    expect(value).toBe('a');
    group.remove();
  });

  it('ignora opciones desactivadas', () => {
    const group = radioKeys(document.createElement('div'));
    group.setAttribute('role', 'radiogroup');
    for (const [i, disabled] of [false, true, false].entries()) {
      const b = document.createElement('button');
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', String(i === 0));
      b.disabled = disabled;
      b.addEventListener('click', () => group.querySelectorAll('[role="radio"]').forEach((r) => r.setAttribute('aria-checked', String(r === b))));
      group.append(b);
    }
    document.body.append(group);
    const [first, , third] = [...group.querySelectorAll<HTMLButtonElement>('button')];
    first!.focus();
    press(first!, 'ArrowDown');
    expect(document.activeElement).toBe(third);
    group.remove();
  });

  it('elige texto negro o blanco sobre un acento personalizado', () => {
    expect(readableOn('#ffe066')).toBe('#111111');
    expect(readableOn('#1d3557')).toBe('#ffffff');
    expect(readableOn('#e0472a')).toBe('#111111');
  });
});

describe('redirección tras iniciar sesión', () => {
  it('solo acepta rutas internas', async () => {
    const { safeNext } = await import('../src/features/auth/AuthPages');
    const next = (value: string) => safeNext(new URLSearchParams({ next: value }));
    expect(next('/stats?tab=1')).toBe('/stats?tab=1');
    expect(next('//evil.example')).toBe('/');
    expect(next('/\\evil.example')).toBe('/');
    expect(next('https://evil.example')).toBe('/');
    expect(next('/ruta con espacios')).toBe('/');
    expect(safeNext(new URLSearchParams())).toBe('/');
  });
});
