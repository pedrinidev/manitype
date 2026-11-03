/** Ajustes: apariencia, escritura, idioma/teclado, perfil, privacidad y seguridad. */
import { LAYOUT_IDS, THEMES, type LanguageCode, type LayoutId } from '@manitype/core';
import { navigate, type PageFactory } from '../../app/router';
import { getState, setUser, unlockedThemes, updatePrefs } from '../../app/store';
import { icon } from '../../components/icons';
import { AVATAR_IDS, avatar, confirmDialog, field, pageHeader, segmented, select, toast, toastError, toggle, radioKeys } from '../../components/ui';
import { h, replace } from '../../lib/dom';
import { countryList } from '../../lib/format';
import { pick, t, type MessageKey } from '../../lib/i18n';
import { authApi, competeApi, usersApi } from '../../services/api';
import type { UserSettings } from '../../services/types';

const THEME_PREVIEW: Record<string, [string, string, string]> = {
  midnight: ['#0d0e13', '#ff6b4a', '#8b7cff'],
  paper: ['#f7f4ee', '#e0472a', '#6a5ae0'],
  ocean: ['#08131f', '#3ec5ff', '#7af0c6'],
  forest: ['#0d1411', '#7bd389', '#e0c36b'],
  sand: ['#f2e9d8', '#b9551f', '#3f7d6e'],
  mono: ['#0f0f10', '#f2f2f2', '#9a9a9e'],
  sunset: ['#170d1c', '#ff8a3d', '#ff4f8b'],
  neon: ['#06060b', '#39ff88', '#ff2fd5'],
  sakura: ['#fbf0f2', '#d6456f', '#7a5cf0'],
};
const AVATAR_COLORS = ['#ff6b4a', '#8b7cff', '#2ec4b6', '#ffb020', '#4cc9f0', '#f15bb5', '#7bd389', '#e2e8f0'];

async function save(patch: Partial<UserSettings>): Promise<void> {
  try {
    await updatePrefs(patch);
    toast(t('common.saved'), 'success', 1500);
  } catch (error) {
    toastError(error);
  }
}

function section(title: string, iconName: string, ...children: (HTMLElement | null)[]): HTMLElement {
  return h('section', { class: 'card settings-section' }, h('h2', null, icon(iconName, 20), title), ...children);
}

const SettingsPage: PageFactory = async () => {
  const user = getState().user;
  const prefs = getState().prefs;
  const achievementNames = new Map<string, string>();
  if (user) {
    try {
      for (const a of (await competeApi.achievements()).achievements) achievementNames.set(a.code, pick(a.name));
    } catch {
      /* los nombres de logros son opcionales en esta vista */
    }
  }

  // ---------------------------------------------------------- Apariencia
  const themeGrid = radioKeys(h('div', { class: 'theme-grid', role: 'radiogroup', attrs: { 'aria-label': t('settings.theme') } }));
  const renderThemes = () => {
    const unlocked = unlockedThemes();
    replace(
      themeGrid,
      THEMES.map((theme) => {
        const locked = !unlocked.includes(theme.id);
        const requirement = theme.unlock.type === 'level' ? t('settings.unlockLevel', { level: theme.unlock.value }) : theme.unlock.type === 'achievement' ? t('settings.unlockAchievement', { name: achievementNames.get(theme.unlock.code) ?? theme.unlock.code }) : '';
        const [bg, a1, a2] = THEME_PREVIEW[theme.id] ?? ['#000', '#fff', '#888'];
        return h(
          'button',
          {
            type: 'button',
            class: `theme-option${locked ? ' locked' : ''}`,
            role: 'radio',
            disabled: locked,
            title: locked ? t('settings.themeLocked', { requirement }) : t(`themes.${theme.id}` as MessageKey),
            attrs: { 'aria-checked': String(getState().prefs.theme === theme.id) },
            onClick: async () => {
              await save({ theme: theme.id });
              renderThemes();
            },
          },
          h('span', { class: 'theme-swatch', style: { background: bg } }, h('i', { style: { background: a1 } }), h('i', { style: { background: a2 } })),
          h('span', null, t(`themes.${theme.id}` as MessageKey)),
          locked ? h('span', { class: 'faint small' }, icon('lock', 12), requirement) : null,
        );
      }),
    );
  };
  renderThemes();

  const accent = h('input', { type: 'color', value: prefs.accentColor ?? '#ff6b4a', attrs: { 'aria-label': t('settings.accent') }, onChange: () => void save({ accentColor: accent.value }) });
  const fontSize = h('input', { type: 'range', min: 16, max: 48, step: 2, value: String(prefs.fontSize), attrs: { 'aria-label': t('settings.fontSize') } });
  const fontValue = h('span', { class: 'mono' }, `${prefs.fontSize}px`);
  fontSize.addEventListener('input', () => {
    fontValue.textContent = `${fontSize.value}px`;
    document.documentElement.style.setProperty('--typing-size', `${fontSize.value}px`);
  });
  fontSize.addEventListener('change', () => void save({ fontSize: Number(fontSize.value) }));

  const appearance = section(
    t('settings.sections.appearance'),
    'sparkle',
    h('h3', null, t('settings.theme')),
    themeGrid,
    h('div', { class: 'form-row' }, h('div', { class: 'field' }, h('label', null, t('settings.accent')), h('div', { class: 'row' }, accent, h('button', { class: 'btn btn-ghost btn-sm', onClick: () => void save({ accentColor: null }) }, t('settings.accentReset')))), h('div', { class: 'field' }, h('label', null, t('settings.fontSize')), h('div', { class: 'row' }, fontSize, fontValue))),
    h('div', { class: 'field' }, h('label', null, t('settings.caret')), segmented('caret', (['line', 'block', 'underline'] as const).map((c) => ({ value: c, label: t(`settings.caretStyles.${c}`) })), prefs.caretStyle, (v) => void save({ caretStyle: v }))),
  );

  const typing = section(
    t('settings.sections.typing'),
    'keyboard',
    h('div', { class: 'stack' }, toggle(t('settings.stopOnError'), prefs.stopOnError, (v) => void save({ stopOnError: v })), toggle(t('settings.showKeyboard'), prefs.showKeyboard, (v) => void save({ showKeyboard: v })), toggle(t('settings.sound'), prefs.soundEnabled, (v) => void save({ soundEnabled: v }))),
  );

  const languages = [{ value: 'es', label: t('langs.es') }, { value: 'en', label: t('langs.en') }] as { value: LanguageCode; label: string }[];
  const language = section(
    t('settings.sections.language'),
    'globe',
    h(
      'div',
      { class: 'form-row' },
      field(t('settings.uiLanguage'), select(languages, prefs.uiLanguage, (v) => void save({ uiLanguage: v }))),
      field(t('settings.exerciseLanguage'), select(languages, prefs.exerciseLanguage, (v) => void save({ exerciseLanguage: v }))),
      field(t('settings.layout'), select(LAYOUT_IDS.map((id) => ({ value: id, label: t(`layouts.${id}` as MessageKey) })), prefs.keyboardLayout, (v: LayoutId) => void save({ keyboardLayout: v }))),
    ),
  );

  const sections: (HTMLElement | null)[] = [user ? null : h('p', { class: 'notice' }, icon('sparkle', 16), t('settings.guestNotice')), appearance, typing, language];

  if (user) {
    // ---------------------------------------------------------- Perfil y privacidad
    const profile = { ...user.profile };
    const displayName = h('input', { value: profile.displayName, maxLength: 40 });
    const bio = h('textarea', { maxLength: 160 });
    bio.value = profile.bio;
    const country = select([{ value: '', label: t('settings.noCountry') }, ...countryList().map((c) => ({ value: c.code, label: c.name }))], profile.country ?? '', (v) => (profile.country = v || null));
    const avatarPicker = radioKeys(h('div', { class: 'avatar-picker', role: 'radiogroup', attrs: { 'aria-label': t('settings.avatar') } }));
    const colorPicker = radioKeys(h('div', { class: 'color-picker', role: 'radiogroup', attrs: { 'aria-label': t('settings.avatarColor') } }));
    const renderPickers = () => {
      replace(avatarPicker, AVATAR_IDS.map((id, i) => h('button', { type: 'button', class: 'avatar-option', role: 'radio', attrs: { 'aria-checked': String(id === profile.avatar), 'aria-label': `${t('settings.avatar')} ${i + 1}` }, onClick: () => ((profile.avatar = id), renderPickers()) }, avatar(id, profile.avatarColor, 44))));
      replace(colorPicker, AVATAR_COLORS.map((color, i) => h('button', { type: 'button', class: 'color-option', role: 'radio', style: { background: color }, attrs: { 'aria-checked': String(color === profile.avatarColor), 'aria-label': `${t('settings.avatarColor')} ${i + 1}` }, onClick: () => ((profile.avatarColor = color), renderPickers()) })));
    };
    renderPickers();
    const saveProfile = async () => {
      try {
        const { user: updated } = await usersApi.updateProfile({ displayName: displayName.value.trim(), bio: bio.value.trim(), country: profile.country, avatar: profile.avatar, avatarColor: profile.avatarColor, visibility: profile.visibility, showStats: profile.showStats });
        setUser(updated);
        toast(t('common.saved'), 'success');
      } catch (error) {
        toastError(error);
      }
    };
    sections.push(
      section(
        t('settings.sections.profile'),
        'user',
        h('div', { class: 'form-row' }, field(t('settings.displayName'), displayName), field(t('settings.country'), country)),
        field(t('settings.bio'), bio),
        h('div', { class: 'field' }, h('label', null, t('settings.avatar')), avatarPicker),
        h('div', { class: 'field' }, h('label', null, t('settings.avatarColor')), colorPicker),
        h('button', { class: 'btn', onClick: () => void saveProfile() }, t('common.save')),
      ),
      section(
        t('settings.sections.privacy'),
        'shield',
        h('div', { class: 'field' }, h('label', null, t('settings.visibility')), segmented('visibility', [{ value: 'public', label: t('common.public') }, { value: 'private', label: t('common.private') }], profile.visibility, (v) => ((profile.visibility = v as 'public' | 'private'), void saveProfile())), h('p', { class: 'hint' }, t('settings.visibilityHint'))),
        toggle(t('settings.showStats'), profile.showStats, (v) => ((profile.showStats = v), void saveProfile())),
      ),
    );

    // ---------------------------------------------------------- Seguridad
    const current = h('input', { type: 'password', autocomplete: 'current-password', maxLength: 128 });
    const next = h('input', { type: 'password', autocomplete: 'new-password', minLength: 8, maxLength: 128 });
    const deletePassword = h('input', { type: 'password', autocomplete: 'current-password', maxLength: 128 });
    sections.push(
      section(
        t('settings.sections.security'),
        'lock',
        h('h3', null, t('settings.changePassword')),
        h('div', { class: 'form-row' }, field(t('settings.currentPassword'), current), field(t('settings.newPassword'), next, t('auth.passwordHint'))),
        h('button', {
          class: 'btn btn-ghost',
          onClick: async () => {
            try {
              await authApi.changePassword(current.value, next.value);
              current.value = '';
              next.value = '';
              toast(t('settings.passwordChanged'), 'success');
            } catch (error) {
              toastError(error);
            }
          },
        }, t('settings.changePassword')),
        h(
          'div',
          { class: 'danger-zone' },
          h('h3', null, t('settings.deleteAccount')),
          h('p', { class: 'muted' }, t('settings.deleteWarning')),
          field(t('settings.deleteConfirm'), deletePassword),
          h('button', {
            class: 'btn btn-danger',
            onClick: async () => {
              if (!deletePassword.value) return deletePassword.setAttribute('aria-invalid', 'true');
              if (!(await confirmDialog(t('settings.deleteWarning'), t('settings.deleteAccount')))) return;
              try {
                await authApi.deleteAccount(deletePassword.value);
                setUser(null);
                toast(t('settings.deleted'), 'success');
                navigate('/');
              } catch (error) {
                toastError(error);
              }
            },
          }, icon('trash', 16), t('settings.deleteAccount')),
        ),
      ),
    );
  }

  return { el: h('section', { class: 'container narrow-wide settings-page' }, pageHeader(t('settings.title')), h('div', { class: 'stack' }, sections)) };
};

export default SettingsPage;
