import { describe, expect, it, beforeEach } from 'vitest';
import { h, replace } from '../src/lib/dom';
import { errorMessage, pick, setLocale, t, tDynamic } from '../src/lib/i18n';
import { duration, flag } from '../src/lib/format';
import { readJson, writeJson } from '../src/lib/storage';

describe('dom seguro', () => {
  it('inserta texto como texto, nunca como HTML (XSS)', () => {
    const payload = '<img src=x onerror="alert(1)">';
    const el = h('p', null, payload);
    expect(el.querySelector('img')).toBeNull();
    expect(el.textContent).toBe(payload);
    replace(el, h('b', null, '<script>evil()</script>'));
    expect(el.querySelector('script')).toBeNull();
  });

  it('asigna clases, atributos, estilos y eventos', () => {
    let clicks = 0;
    const el = h('button', { class: 'btn', attrs: { 'aria-label': 'x', hidden: false }, style: { color: 'red' }, onClick: () => clicks++ }, 'ok');
    el.click();
    expect(clicks).toBe(1);
    expect(el.className).toBe('btn');
    expect(el.getAttribute('aria-label')).toBe('x');
    expect(el.hasAttribute('hidden')).toBe(false);
    expect(el.style.color).toBe('red');
  });
});

describe('i18n', () => {
  beforeEach(() => setLocale('es'));

  it('traduce con parámetros y cambia de idioma', () => {
    expect(t('learn.targets', { wpm: 20, acc: 92 })).toBe('Meta: 20 WPM y 92 % de precisión');
    setLocale('en');
    expect(t('learn.targets', { wpm: 20, acc: 92 })).toBe('Target: 20 WPM and 92% accuracy');
    expect(document.documentElement.lang).toBe('en');
  });

  it('traduce códigos de error de la API con respaldo', () => {
    expect(errorMessage('username_taken')).toBe('Ese nombre de usuario ya existe.');
    expect(errorMessage('desconocido')).toContain('desconocido');
    expect(tDynamic('no.existe', undefined, 'fallback')).toBe('fallback');
  });

  it('elige el texto del idioma actual en objetos de la base de datos', () => {
    expect(pick({ es: 'Hola', en: 'Hello' })).toBe('Hola');
    setLocale('en');
    expect(pick({ es: 'Hola', en: 'Hello' })).toBe('Hello');
    expect(pick({ es: 'Solo español' })).toBe('Solo español');
  });
});

describe('formato y almacenamiento', () => {
  it('formatea duraciones y banderas', () => {
    expect(duration(45)).toBe('45 s');
    expect(duration(200)).toBe('3 min 20 s');
    expect(duration(7500)).toBe('2 h 5 min');
    expect(flag('ES')).toBe('🇪🇸');
    expect(flag('xx1')).toBe('');
  });

  it('lee y escribe JSON con respaldo ante datos corruptos', () => {
    writeJson('k', { a: 1 });
    expect(readJson('k', null)).toEqual({ a: 1 });
    localStorage.setItem('broken', '{no-json');
    expect(readJson('broken', 'fallback')).toBe('fallback');
  });
});
