/**
 * Teclado en pantalla generado a partir de la distribución del núcleo:
 * colores por dedo, siguiente tecla resaltada (incluida Mayús de la mano
 * contraria y teclas muertas) y modo mapa de calor de errores.
 */
import { FINGERS, getLayout, shiftKeyFor, strokesFor, type LayoutId } from '@manitype/core';
import { h } from '../../lib/dom';
import { t } from '../../lib/i18n';

export interface KeyboardOptions {
  heatmap?: Map<string, number>;
  showHint?: boolean;
}

export class Keyboard {
  readonly el: HTMLElement;
  private readonly keys = new Map<string, HTMLElement>();
  private readonly hint: HTMLElement;
  private highlighted: HTMLElement[] = [];

  constructor(private readonly layoutId: LayoutId, options: KeyboardOptions = {}) {
    const layout = getLayout(layoutId);
    this.hint = h('div', { class: 'kb-hint', attrs: { 'aria-live': 'off' } });
    const rows = layout.rows.map((row, index) =>
      h(
        'div',
        { class: `kb-row${index === layout.rows.length - 1 ? ' space-row' : ''}` },
        row.map((key) => {
          const label = key.modifier ? this.modifierLabel(key.modifier) : null;
          const el = h(
            'div',
            {
              class: `key f-${key.finger}${key.modifier && key.modifier !== 'space' ? ' mod' : ''}${key.homing ? ' homing' : ''}`,
              style: key.modifier === 'space' ? { flex: '0 0 45%' } : { '--w': String(key.width ?? 1) },
              dataset: { key: key.id },
            },
            label ?? [key.shift && key.shift.toLowerCase() !== key.base ? h('span', { class: 'k-shift' }, key.shift) : null, h('span', { class: 'k-base' }, key.base.toUpperCase())],
          );
          this.keys.set(key.id, el);
          return el;
        }),
      ),
    );
    this.el = h('div', { class: 'kb', attrs: { 'aria-hidden': 'true' } }, rows, options.showHint === false ? null : this.hint);
    if (options.heatmap) this.setHeatmap(options.heatmap);
  }

  private modifierLabel(modifier: string): string {
    const labels: Record<string, string> = {
      tab: 'Tab', caps: 'Caps', 'shift-left': '⇧', 'shift-right': '⇧', enter: '⏎', backspace: '⌫', space: '',
    };
    return labels[modifier] ?? '';
  }

  /** Resalta las teclas necesarias para escribir `char`. */
  highlight(char: string | null): void {
    for (const el of this.highlighted) el.classList.remove('next');
    this.highlighted = [];
    if (char === null) {
      this.hint.textContent = '';
      return;
    }
    const strokes = strokesFor(this.layoutId, char);
    const parts: string[] = [];
    for (const stroke of strokes) {
      const keyEl = this.keys.get(stroke.keyId);
      if (keyEl) this.highlighted.push(keyEl);
      if (stroke.shift) {
        const shiftEl = this.keys.get(shiftKeyFor(this.layoutId, stroke.keyId));
        if (shiftEl) this.highlighted.push(shiftEl);
      }
      parts.push([stroke.altGr ? 'AltGr' : null, stroke.shift ? '⇧' : null, keyEl?.textContent?.slice(-1) || (char === ' ' ? '␣' : char)].filter(Boolean).join(' + '));
    }
    for (const el of this.highlighted) el.classList.add('next');
    this.hint.textContent = strokes.length > 1 || strokes.some((s) => s.altGr) ? parts.join('  →  ') : '';
  }

  /** Efecto visual de pulsación (por código físico de tecla). */
  press(code: string): void {
    const el = this.keys.get(code);
    if (!el) return;
    el.classList.add('pressed');
    setTimeout(() => el.classList.remove('pressed'), 90);
  }

  /** Colorea las teclas según su tasa de error (0–1). */
  setHeatmap(rates: Map<string, number>): void {
    const max = Math.max(0.05, ...rates.values());
    for (const [char, rate] of rates) {
      const stroke = strokesFor(this.layoutId, char).at(-1);
      const el = stroke ? this.keys.get(stroke.keyId) : undefined;
      if (!el) continue;
      el.classList.add('heat');
      el.style.setProperty('--heat', `${Math.round((rate / max) * 70)}%`);
      el.title = `${char}: ${Math.round(rate * 1000) / 10} %`;
    }
  }
}

export function fingerLegend(): HTMLElement {
  return h(
    'div',
    { class: 'finger-legend', attrs: { 'aria-label': t('learn.keyboardLegend') } },
    FINGERS.map((finger) => h('span', { class: `f-${finger}` }, h('i'), t(`learn.fingers.${finger}`))),
  );
}
