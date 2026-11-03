/** Página pública que explica cómo se miden los resultados (transparencia). */
import { LIMITS } from '@manitype/core';
import type { PageFactory } from '../../app/router';
import { pageHeader } from '../../components/ui';
import { h } from '../../lib/dom';
import { getLocale, t } from '../../lib/i18n';

const CONTENT = {
  es: {
    intro: 'Todas las métricas de ManiType se calculan con las mismas fórmulas en tu navegador y en el servidor, a partir del registro de pulsaciones. Estas son las reglas:',
    rows: [
      ['WPM neto', 'Caracteres correctos del texto final ÷ 5 ÷ minutos.'],
      ['WPM bruto', 'Todas las pulsaciones de carácter ÷ 5 ÷ minutos (antes de penalizar errores).'],
      ['CPM', 'Caracteres correctos por minuto (y bruto: todas las pulsaciones por minuto).'],
      ['Precisión', 'Pulsaciones correctas ÷ pulsaciones totales × 100. Un error corregido sigue contando.'],
      ['Errores', 'Pulsaciones distintas del carácter esperado en ese momento.'],
      ['Correcciones', 'Posiciones con error que se borraron y se escribieron bien.'],
      ['Consistencia', '100 × (1 − coeficiente de variación del WPM bruto por segundo).'],
      ['Puntuación', 'WPM neto × (precisión ÷ 100)².'],
      ['Duración', 'Modo tiempo: la duración elegida. Modo palabras: desde la primera hasta la última pulsación.'],
    ],
    integrity: 'Integridad: en pruebas de usuarios registrados el servidor emite el texto, reproduce tus pulsaciones y rechaza resultados imposibles (más de {reject} WPM, intervalos de menos de {interval} ms de mediana o más rápidos que el tiempo real transcurrido). Los resultados superiores a {flag} WPM se revisan manualmente antes de entrar en los rankings.',
  },
  en: {
    intro: 'Every ManiType metric is calculated with the same formulas in your browser and on the server, from the keystroke log. These are the rules:',
    rows: [
      ['Net WPM', 'Correct characters of the final text ÷ 5 ÷ minutes.'],
      ['Raw WPM', 'All character keystrokes ÷ 5 ÷ minutes (before penalising errors).'],
      ['CPM', 'Correct characters per minute (and raw: all keystrokes per minute).'],
      ['Accuracy', 'Correct keystrokes ÷ total keystrokes × 100. A corrected error still counts.'],
      ['Errors', 'Keystrokes that differ from the expected character at that moment.'],
      ['Corrections', 'Positions with an error that were deleted and typed correctly.'],
      ['Consistency', '100 × (1 − coefficient of variation of raw WPM per second).'],
      ['Score', 'Net WPM × (accuracy ÷ 100)².'],
      ['Duration', 'Time mode: the chosen duration. Word mode: from the first to the last keystroke.'],
    ],
    integrity: 'Integrity: for registered users the server issues the text, replays your keystrokes and rejects impossible results (above {reject} WPM, median intervals below {interval} ms, or faster than the real elapsed time). Results above {flag} WPM are reviewed manually before entering the leaderboards.',
  },
};

const MetricsPage: PageFactory = () => {
  const c = CONTENT[getLocale()];
  return {
    el: h(
      'section',
      { class: 'narrow' },
      pageHeader(t('footer.formulas')),
      h('p', { class: 'lead' }, c.intro),
      h('div', { class: 'table-wrap section' }, h('table', { class: 'table' }, h('tbody', null, c.rows.map(([name, rule]) => h('tr', null, h('th', null, name), h('td', { style: { 'white-space': 'normal' } }, rule)))))),
      h('p', { class: 'notice section' }, c.integrity.replace('{reject}', String(LIMITS.rejectWpm)).replace('{interval}', String(LIMITS.minMedianIntervalMs)).replace('{flag}', String(LIMITS.flagWpm))),
    ),
  };
};

export default MetricsPage;
