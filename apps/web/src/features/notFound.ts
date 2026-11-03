import type { PageFactory } from '../app/router';
import { icon } from '../components/icons';
import { h } from '../lib/dom';
import { t } from '../lib/i18n';

const NotFoundPage: PageFactory = ({ params }) => {
  const forbidden = params.reason === 'forbidden';
  return {
    el: h(
      'section',
      { class: 'container narrow center-page' },
      h('div', { class: 'big-icon' }, icon(forbidden ? 'lock' : 'search', 48)),
      h('h1', null, forbidden ? t('admin.noPermission') : t('notFound.title')),
      forbidden ? null : h('p', { class: 'lead' }, t('notFound.text')),
      h('a', { href: '/', class: 'btn' }, t('notFound.home')),
    ),
  };
};

export default NotFoundPage;
