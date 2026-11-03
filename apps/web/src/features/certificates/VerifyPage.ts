/** Verificación pública de certificados y versión imprimible. */
import { navigate, type PageFactory } from '../../app/router';
import { icon, logo } from '../../components/icons';
import { errorState, field, pageHeader, spinner } from '../../components/ui';
import { ApiError } from '../../lib/api';
import { h, replace } from '../../lib/dom';
import { date, num, percent } from '../../lib/format';
import { t, tDynamic } from '../../lib/i18n';
import { certificatesApi } from '../../services/api';
import type { Certificate } from '../../services/types';

function certificateView(c: Certificate): HTMLElement {
  return h(
    'article',
    { class: `certificate${c.revoked ? ' revoked' : ''}` },
    h('div', { class: 'cert-top' }, h('div', { class: 'brand' }, logo(36), h('span', { class: 'brand-name' }, 'Mani', h('b', null, 'Type'))), h('span', { class: `badge ${c.revoked ? 'badge-danger' : 'badge-success'}` }, icon(c.revoked ? 'close' : 'check', 14), c.revoked ? t('certs.revoked') : t('certs.valid'))),
    h('p', { class: 'cert-kicker' }, t('certs.certTitle')),
    h('p', { class: 'muted' }, t('certs.certifies')),
    h('h2', { class: 'cert-name' }, c.holderName),
    h('p', { class: 'muted' }, t('certs.achieved')),
    h('p', { class: 'cert-speed' }, h('strong', null, num(c.wpm, 1)), ` ${t('common.wpm')}`),
    h('p', { class: 'muted' }, t('certs.withAccuracy'), ' ', h('strong', null, percent(c.accuracy)), ' ', t('certs.inTest', { duration: c.durationSeconds, language: tDynamic(`langs.${c.language}`).toLowerCase() })),
    h('div', { class: 'cert-meta' }, h('div', null, h('span', { class: 'stat-label' }, t('certs.category')), h('strong', null, tDynamic(`certs.categories.${c.category}`))), h('div', null, h('span', { class: 'stat-label' }, t('common.date')), h('strong', null, date(c.issuedAt, 'long'))), h('div', null, h('span', { class: 'stat-label' }, t('certs.verifyCode')), h('strong', { class: 'mono' }, c.code))),
    h('p', { class: 'faint small' }, t('certs.verifyAt', { url: `${location.origin}/verify/${c.code}` })),
    c.revokeReason ? h('p', { class: 'danger-text' }, c.revokeReason) : null,
    h('p', { class: 'faint small cert-disclaimer' }, t('certs.disclaimer')),
  );
}

const VerifyPage: PageFactory = ({ params }) => {
  const code = params.code?.toUpperCase();
  const result = h('div', { class: 'section' });
  const input = h('input', { value: code ?? '', placeholder: 'MT-XXXX-XXXX', maxLength: 12, class: 'mono' });
  const form = h(
    'form',
    { class: 'verify-form card', onSubmit: (e: SubmitEvent) => (e.preventDefault(), input.value.trim() && navigate(`/verify/${input.value.trim().toUpperCase()}`)) },
    field(t('certs.verifyCode'), input),
    h('button', { class: 'btn', type: 'submit' }, icon('search', 16), t('certs.verifyLookup')),
  );
  if (code) {
    replace(result, spinner());
    certificatesApi
      .verify(code)
      .then(({ certificate }) => replace(result, certificateView(certificate), h('button', { class: 'btn btn-ghost no-print', onClick: () => window.print() }, icon('copy', 16), t('common.print'))))
      .catch((error: unknown) => replace(result, error instanceof ApiError && (error.status === 404 || error.status === 400) ? h('p', { class: 'notice notice-danger' }, t('certs.notFound')) : errorState(error)));
  }
  return { el: h('section', { class: 'narrow verify-page' }, h('div', { class: 'no-print' }, pageHeader(t('certs.verifyTitle')), form), result) };
};

export default VerifyPage;
