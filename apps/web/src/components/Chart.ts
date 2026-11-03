/**
 * Gráfico de líneas SVG propio (sin dependencias): series múltiples, ejes,
 * marcas de error, tooltip accesible y tabla oculta para lectores de pantalla.
 */
import { h, s } from '../lib/dom';
import { num } from '../lib/format';

export interface Series {
  name: string;
  color: string;
  values: (number | null)[];
  area?: boolean;
}

export interface LineChartOptions {
  labels: string[];
  series: Series[];
  height?: number;
  markers?: number[];
  tooltip?: (index: number) => string;
  yLabel?: string;
  ariaLabel: string;
}

const W = 640;
const PAD = { top: 16, right: 16, bottom: 28, left: 42 };

function niceMax(value: number): number {
  if (value <= 0) return 10;
  const exp = 10 ** Math.floor(Math.log10(value));
  const step = [1, 2, 2.5, 5, 10].find((f) => f * exp >= value / 4) ?? 10;
  return Math.ceil(value / (step * exp)) * step * exp;
}

export function lineChart(options: LineChartOptions): HTMLElement {
  const height = options.height ?? 220;
  const n = options.labels.length;
  const all = options.series.flatMap((serie) => serie.values.filter((v): v is number => v !== null));
  const yMax = niceMax(Math.max(10, ...all));
  const innerW = W - PAD.left - PAD.right;
  const innerH = height - PAD.top - PAD.bottom;
  const x = (i: number) => PAD.left + (n <= 1 ? innerW / 2 : (i / (n - 1)) * innerW);
  const y = (v: number) => PAD.top + innerH - (v / yMax) * innerH;

  const svg = s('svg', { viewBox: `0 0 ${W} ${height}`, class: 'chart', role: 'img', 'aria-label': options.ariaLabel });
  for (let i = 0; i <= 4; i++) {
    const value = (yMax / 4) * i;
    const yy = y(value);
    svg.append(s('line', { x1: PAD.left, x2: W - PAD.right, y1: yy, y2: yy, class: 'grid-line' }), s('text', { x: PAD.left - 8, y: yy + 4, 'text-anchor': 'end', class: 'axis-label' }, num(value)));
  }
  const step = Math.max(1, Math.ceil(n / 8));
  options.labels.forEach((label, i) => {
    if (i % step === 0 || i === n - 1) svg.append(s('text', { x: x(i), y: height - 8, 'text-anchor': 'middle', class: 'axis-label' }, label));
  });

  for (const serie of options.series) {
    const points = serie.values.map((v, i) => (v === null ? null : ([x(i), y(v)] as const))).filter((p): p is readonly [number, number] => p !== null);
    if (points.length === 0) continue;
    const d = points.map(([px, py], i) => `${i ? 'L' : 'M'}${px.toFixed(1)},${py.toFixed(1)}`).join(' ');
    if (serie.area && points.length > 1) {
      const first = points[0]!;
      const last = points[points.length - 1]!;
      svg.append(s('path', { d: `${d} L${last[0]},${y(0)} L${first[0]},${y(0)} Z`, fill: serie.color, class: 'series-area' }));
    }
    svg.append(s('path', { d, stroke: serie.color, class: 'series-line' }));
    if (points.length <= 40) for (const [px, py] of points) svg.append(s('circle', { cx: px, cy: py, r: 3.5, fill: serie.color, class: 'dot' }));
  }
  for (const index of options.markers ?? []) {
    svg.append(s('path', { d: `M${x(index) - 4},${PAD.top + innerH - 2} l4,-7 l4,7z`, class: 'error-mark' }));
  }

  const tooltip = h('div', { class: 'chart-tooltip', hidden: true });
  const wrap = h('div', { class: 'chart-wrap' }, svg, tooltip);
  if (options.tooltip && n > 0) {
    const overlay = s('rect', { x: PAD.left, y: PAD.top, width: innerW, height: innerH, fill: 'transparent' });
    svg.append(overlay);
    svg.addEventListener('pointermove', (event) => {
      const rect = svg.getBoundingClientRect();
      const ratio = (event.clientX - rect.left) / rect.width;
      const svgX = ratio * W;
      const index = Math.max(0, Math.min(n - 1, Math.round(((svgX - PAD.left) / innerW) * (n - 1))));
      tooltip.hidden = false;
      tooltip.textContent = options.tooltip!(index);
      tooltip.style.left = `${(x(index) / W) * 100}%`;
      const firstValue = options.series[0]?.values[index];
      tooltip.style.top = `${((firstValue != null ? y(firstValue) : PAD.top) / height) * 100}%`;
    });
    svg.addEventListener('pointerleave', () => {
      tooltip.hidden = true;
    });
  }

  const legend = h('div', { class: 'chart-legend' }, options.series.map((serie) => h('span', null, h('i', { style: { background: serie.color } }), serie.name)));
  // La tabla va dentro de un contenedor sr-only: una tabla ignora height/overflow
  // y, posicionada en absoluto, alargaba la página con espacio vacío.
  const table = h(
    'div',
    { class: 'sr-only' },
    h(
      'table',
      null,
      h('thead', null, h('tr', null, h('th', null, ''), options.series.map((serie) => h('th', null, serie.name)))),
      h('tbody', null, options.labels.map((label, i) => h('tr', null, h('th', null, label), options.series.map((serie) => h('td', null, num(serie.values[i] ?? null, 1)))))),
    ),
  );
  return h('figure', { class: 'chart-figure', style: { margin: '0' } }, wrap, options.series.length > 1 ? legend : null, table);
}

/** Lee un color CSS del tema actual. */
export function cssVar(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || '#888';
}
