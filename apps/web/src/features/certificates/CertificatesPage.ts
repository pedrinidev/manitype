/** Certificados propios: requisitos, resultados que se pueden certificar y emisión. */
import { CERTIFICATE_RULES } from '@manitype/core';
import type { PageFactory } from '../../app/router';
import { icon } from '../../components/icons';
import { emptyState, loadInto, pageHeader, toast, toastError } from '../../components/ui';
import { h } from '../../lib/dom';
import { date, num, percent } from '../../lib/format';
import { t, tDynamic } from '../../lib/i18n';
import { certificatesApi } from '../../services/api';

const CertificatesPage: PageFactory = () => {
  const body = h('div', { class: 'stack' });
  const load = () =>
    loadInto(body, () => certificatesApi.mine(), ({ certificates, eligible }) => [
      h(
        'div',
        { class: 'card' },
        h('h2', null, icon('award', 20), t('certs.eligible')),
        eligible.length
          ? h(
              'ul',
              { class: 'cert-eligible' },
              eligible.map((r) =>
                h(
                  'li',
                  null,
                  h('span', { class: `badge cert-cat cert-${r.category}` }, tDynamic(`certs.categories.${r.category}`)),
                  h('span', null, `${num(r.wpm, 2)} ${t('common.wpm')} · ${percent(r.accuracy)} · ${r.durationSeconds} s · ${tDynamic(`langs.${r.language}`)}`),
                  h('span', { class: 'faint' }, date(r.createdAt)),
                  h('button', {
                    class: 'btn btn-sm',
                    onClick: async () => {
                      try {
                        const { certificate } = await certificatesApi.issue(r.resultId);
                        toast(certificate.code, 'success');
                        void load();
                      } catch (error) {
                        toastError(error);
                      }
                    },
                  }, t('certs.issue')),
                ),
              ),
            )
          : emptyState(t('certs.noEligible'), h('a', { class: 'btn btn-sm', href: '/test?duration=60' }, t('home.ctaTest'))),
      ),
      h(
        'div',
        { class: 'card' },
        h('h2', null, icon('medal', 20), t('certs.mine')),
        certificates.length
          ? h('ul', { class: 'cert-list' }, certificates.map((c) => h('li', { class: c.revoked ? 'revoked' : '' }, h('strong', { class: 'mono' }, c.code), h('span', null, `${tDynamic(`certs.categories.${c.category}`)} · ${num(c.wpm, 2)} ${t('common.wpm')} · ${percent(c.accuracy)}`), c.revoked ? h('span', { class: 'badge badge-danger' }, t('certs.revoked')) : null, h('a', { class: 'btn btn-ghost btn-sm', href: `/verify/${c.code}` }, t('certs.view')))))
          : h('p', { class: 'muted' }, t('certs.none')),
      ),
    ]);
  void load();
  return {
    el: h(
      'section',
      { class: 'container' },
      pageHeader(t('certs.title'), t('certs.subtitle')),
      h('p', { class: 'notice notice-warning' }, icon('shield', 16), t('certs.disclaimer')),
      h('div', { class: 'card section' }, h('h2', null, t('certs.requirements')), h('ul', { class: 'requirements' }, CERTIFICATE_RULES.slice().reverse().map((rule) => h('li', null, t('certs.requirementRow', { category: tDynamic(`certs.categories.${rule.category}`), wpm: rule.minWpm, acc: rule.minAccuracy }))))),
      h('div', { class: 'section' }, body),
    ),
  };
};

export default CertificatesPage;
