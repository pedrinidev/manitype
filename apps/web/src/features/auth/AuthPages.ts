/** Formularios de inicio de sesión y registro con validación en cliente (el servidor revalida). */
import { navigate, type PageContext } from '../../app/router';
import { getState, setUser } from '../../app/store';
import { icon, logo } from '../../components/icons';
import { describeError, field, toast } from '../../components/ui';
import { ApiError } from '../../lib/api';
import { h } from '../../lib/dom';
import { t } from '../../lib/i18n';
import { authApi } from '../../services/api';

export function safeNext(query: URLSearchParams): string {
  const next = query.get('next') ?? '/';
  // Solo rutas internas: «//» y «/\» los navegadores los tratan como otro dominio.
  return /^\/(?![/\\])[^\\\s]*$/.test(next) ? next : '/';
}

function passwordStrength(password: string): 'weak' | 'fair' | 'strong' {
  let score = 0;
  if (password.length >= 12) score++;
  if (password.length >= 16) score++;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score++;
  if (/\d/.test(password)) score++;
  if (/[^A-Za-z0-9]/.test(password)) score++;
  return password.length < 8 ? 'weak' : score >= 3 ? 'strong' : score >= 1 ? 'fair' : 'weak';
}

function authShell(title: string, subtitle: string, form: HTMLFormElement, footer: HTMLElement): HTMLElement {
  return h('section', { class: 'auth-page' }, h('div', { class: 'auth-card card' }, h('div', { class: 'auth-logo' }, logo(44)), h('h1', null, title), h('p', { class: 'muted' }, subtitle), form, footer));
}

function showFieldErrors(form: HTMLFormElement, error: unknown, errorBox: HTMLElement): void {
  for (const el of form.querySelectorAll('[aria-invalid]')) el.removeAttribute('aria-invalid');
  errorBox.textContent = describeError(error);
  errorBox.hidden = false;
  if (error instanceof ApiError && Array.isArray(error.details)) {
    for (const detail of error.details as { path: string }[]) form.querySelector(`[name="${detail.path}"]`)?.setAttribute('aria-invalid', 'true');
  }
}

export function loginPage({ query }: PageContext) {
  const identifier = h('input', { name: 'identifier', autocomplete: 'username', required: true, maxLength: 254 });
  const password = h('input', { name: 'password', type: 'password', autocomplete: 'current-password', required: true, maxLength: 128 });
  const errorBox = h('p', { class: 'notice notice-danger', hidden: true, role: 'alert' });
  const submit = h('button', { class: 'btn btn-block btn-lg', type: 'submit' }, t('auth.submitLogin'));
  const form = h(
    'form',
    {
      class: 'auth-form',
      noValidate: true,
      onSubmit: async (e: SubmitEvent) => {
        e.preventDefault();
        submit.disabled = true;
        try {
          const { user } = await authApi.login(identifier.value.trim(), password.value);
          setUser(user);
          toast(t('auth.welcome', { name: user.profile.displayName }), 'success');
          navigate(safeNext(query), { replace: true });
        } catch (error) {
          showFieldErrors(form, error, errorBox);
          password.value = '';
        } finally {
          submit.disabled = false;
        }
      },
    },
    errorBox,
    field(t('auth.identifier'), identifier),
    field(t('auth.password'), password),
    submit,
  );
  return { el: authShell(t('auth.loginTitle'), t('auth.loginSubtitle'), form, h('p', { class: 'auth-switch' }, t('auth.noAccount'), ' ', h('a', { href: `/register${location.search}` }, t('nav.register')))) };
}

export function registerPage({ query }: PageContext) {
  const prefs = getState().prefs;
  const username = h('input', { name: 'username', autocomplete: 'username', required: true, minLength: 3, maxLength: 24, pattern: '[A-Za-z0-9_]{3,24}' });
  const email = h('input', { name: 'email', type: 'email', autocomplete: 'email', required: true, maxLength: 254 });
  const password = h('input', { name: 'password', type: 'password', autocomplete: 'new-password', required: true, minLength: 8, maxLength: 128 });
  const strength = h('span', { class: 'strength', attrs: { 'aria-live': 'polite' } });
  password.addEventListener('input', () => {
    const level = passwordStrength(password.value);
    strength.dataset.level = level;
    strength.textContent = password.value ? t(`auth.passwordStrength.${level}`) : '';
  });
  const errorBox = h('p', { class: 'notice notice-danger', hidden: true, role: 'alert' });
  const submit = h('button', { class: 'btn btn-block btn-lg', type: 'submit' }, icon('sparkle', 18), t('auth.submitRegister'));
  const form = h(
    'form',
    {
      class: 'auth-form',
      noValidate: true,
      onSubmit: async (e: SubmitEvent) => {
        e.preventDefault();
        if (!form.checkValidity()) {
          for (const input of [username, email, password]) input.setAttribute('aria-invalid', String(!input.checkValidity()));
          errorBox.textContent = t('errors.validation_error');
          errorBox.hidden = false;
          return;
        }
        submit.disabled = true;
        try {
          const { user } = await authApi.register({ username: username.value.trim(), email: email.value.trim(), password: password.value, uiLanguage: prefs.uiLanguage, exerciseLanguage: prefs.exerciseLanguage });
          setUser(user);
          toast(t('auth.welcome', { name: user.username }), 'success');
          navigate(safeNext(query), { replace: true });
        } catch (error) {
          showFieldErrors(form, error, errorBox);
        } finally {
          submit.disabled = false;
        }
      },
    },
    errorBox,
    field(t('auth.username'), username, t('auth.usernameHint')),
    field(t('auth.email'), email, t('auth.emailHint')),
    field(t('auth.password'), password, t('auth.passwordHint')),
    strength,
    h('p', { class: 'hint' }, t('auth.privacy')),
    submit,
  );
  return { el: authShell(t('auth.registerTitle'), t('auth.registerSubtitle'), form, h('p', { class: 'auth-switch' }, t('auth.haveAccount'), ' ', h('a', { href: `/login${location.search}` }, t('nav.login')))) };
}
