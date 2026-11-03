/** Zona de práctica: ejercicios personalizables y pausables. */
import { analyzeTraining, type LanguageCode, type TestMode } from '@manitype/core';
import { guestItemStats, guestResults } from '../../app/guestData';
import type { PageFactory } from '../../app/router';
import { getState } from '../../app/store';
import { icon } from '../../components/icons';
import { Keyboard } from '../../components/typing/Keyboard';
import { TypingBox } from '../../components/typing/TypingBox';
import { errorState, field, pageHeader, radioKeys, segmented, spinner, toast, toggle } from '../../components/ui';
import { h, replace } from '../../lib/dom';
import { t, type MessageKey } from '../../lib/i18n';
import { statsApi } from '../../services/api';
import { completeRun, prepareRun, type PreparedRun } from '../shared/runner';
import { resultView } from '../shared/ResultView';

type PracticeOption = 'letters' | 'words' | 'phrases' | 'texts' | 'numbers' | 'symbols' | 'punctuation' | 'combos' | 'weak' | 'custom';

const OPTIONS: { id: PracticeOption; icon: string }[] = [
  { id: 'letters', icon: 'keyboard' },
  { id: 'words', icon: 'stack' },
  { id: 'phrases', icon: 'edit' },
  { id: 'texts', icon: 'book' },
  { id: 'numbers', icon: 'chart' },
  { id: 'symbols', icon: 'sparkle' },
  { id: 'punctuation', icon: 'flag' },
  { id: 'combos', icon: 'bolt' },
  { id: 'weak', icon: 'target' },
  { id: 'custom', icon: 'copy' },
];

const LENGTHS = [15, 30, 60];

/** Teclas débiles reales: del servidor (con sesión) o de las estadísticas locales. */
async function weakKeysFor(language: LanguageCode): Promise<string[]> {
  if (getState().user) {
    const { report } = await statsApi.training(language);
    return [...report.weakKeys, ...report.slowKeys].map((k) => k.item);
  }
  const stats = guestItemStats(language);
  const recent = guestResults().filter((r) => r.language === language).map((r) => ({ wpm: r.metrics.wpm, accuracy: r.metrics.accuracy, createdAt: r.createdAt }));
  const report = analyzeTraining({ ...stats, recent });
  return [...report.weakKeys, ...report.slowKeys].map((k) => k.item);
}

const PracticePage: PageFactory = ({ query }) => {
  const prefs = getState().prefs;
  let selected: PracticeOption = (query.get('mode') as PracticeOption) || 'words';
  let length = 30;
  let letters = query.get('letters') ?? '';
  let customText = query.get('words')?.split(',').join(' ') ?? '';
  let customAsList = query.has('words');
  let stopOnError = prefs.stopOnError;
  let language: LanguageCode = prefs.exerciseLanguage;
  let presetKeys = query.get('keys')?.split(',').filter(Boolean) ?? [];
  let box: TypingBox | null = null;
  let prepared: PreparedRun | null = null;
  let runId = 0;

  const chooser = h('div', { class: 'practice-chooser' });
  const stage = h('div', { class: 'practice-stage' });
  const keyboardSlot = h('div', { class: 'keyboard-slot' });

  const renderChooser = () => {
    const options = radioKeys(h(
      'div',
      { class: 'practice-options', role: 'radiogroup', attrs: { 'aria-label': t('practice.title') } },
      OPTIONS.map((option) =>
        h(
          'button',
          {
            type: 'button',
            class: 'option-card',
            role: 'radio',
            attrs: { 'aria-checked': String(option.id === selected) },
            onClick: () => {
              selected = option.id;
              renderChooser();
            },
          },
          h('span', { class: 'feature-icon' }, icon(option.icon, 20)),
          h('strong', null, t(`practice.options.${option.id}` as MessageKey)),
          h('span', { class: 'muted' }, t(`practice.options.${option.id}Text` as MessageKey)),
        ),
      ),
    ));
    const settings = h('div', { class: 'card practice-settings' });
    if (selected === 'letters') {
      const input = h('input', { value: letters, placeholder: t('practice.lettersPlaceholder'), maxLength: 64, onInput: () => (letters = input.value) });
      settings.append(field(t('practice.lettersLabel'), input));
    }
    if (selected === 'custom') {
      const textarea = h('textarea', { maxLength: 5000, onInput: () => (customText = textarea.value) });
      textarea.value = customText;
      settings.append(field(t('test.customText'), textarea), toggle(t('practice.customAsList'), customAsList, (v) => (customAsList = v)));
    }
    if (selected === 'weak' && presetKeys.length) settings.append(h('p', { class: 'muted' }, t('practice.weakUsing', { keys: presetKeys.join(' ') })));
    if (selected !== 'texts' && !(selected === 'custom' && !customAsList)) {
      settings.append(h('div', { class: 'field' }, h('span', { class: 'label' }, t('practice.length')), segmented('length', LENGTHS.map((l) => ({ value: l, label: `${l} ${t('common.words')}` })), length, (v) => (length = v))));
    }
    settings.append(
      h('div', { class: 'row' }, segmented('lang', [{ value: 'es', label: 'ES' }, { value: 'en', label: 'EN' }], language, (v) => (language = v as LanguageCode), t('test.exerciseLanguage')), toggle(t('practice.stopOnError'), stopOnError, (v) => (stopOnError = v))),
      h('button', { class: 'btn btn-lg', onClick: () => void start() }, icon('play', 18), t('practice.start')),
    );
    replace(chooser, options, settings);
  };

  async function start(): Promise<void> {
    const id = ++runId;
    let weakKeys: string[] | undefined;
    if (selected === 'weak') {
      weakKeys = presetKeys.length ? presetKeys : await weakKeysFor(language).catch(() => []);
      if (weakKeys.length === 0) {
        toast(t('practice.weakNone'), 'info');
        return;
      }
    }
    if (selected === 'letters' && !letters.replace(/[\s,]/g, '')) return void toast(t('practice.lettersLabel'), 'info');
    if (selected === 'custom' && !customText.trim()) return void toast(t('test.customTextPlaceholder'), 'info');

    chooser.hidden = true;
    replace(stage, spinner(t('test.loadingText')));
    try {
      prepared = await prepareRun({
        kind: 'practice',
        mode: selected as TestMode,
        language,
        wordCount: selected === 'texts' ? undefined : length,
        letters: selected === 'letters' ? letters.replace(/[\s,]/g, '') : undefined,
        weakKeys,
        customText: selected === 'custom' ? customText : undefined,
        customAsWordList: selected === 'custom' ? customAsList : undefined,
        stopOnError,
      });
    } catch (error) {
      replace(stage, errorState(error, () => void start()));
      return;
    }
    if (id !== runId) return;
    const keyboard = getState().prefs.showKeyboard ? new Keyboard(getState().prefs.keyboardLayout) : null;
    replace(keyboardSlot, keyboard?.el ?? null);
    keyboardSlot.hidden = !keyboard;
    box = new TypingBox({
      text: prepared.text,
      stopOnError: prepared.stopOnError,
      pausable: true,
      caretStyle: getState().prefs.caretStyle,
      sound: getState().prefs.soundEnabled,
      keyboard,
      onRestart: () => void start(),
      onFinish: async (finish) => {
        keyboardSlot.hidden = true;
        replace(stage, spinner(t('results.saving')));
        const outcome = await completeRun(prepared!, finish);
        if (id !== runId) return;
        replace(stage, resultView(outcome, { onRetry: () => void start(), onNext: backToChooser, nextLabel: t('practice.change') }));
      },
    });
    replace(stage, h('div', { class: 'row-between practice-bar' }, h('span', { class: 'badge' }, t(`practice.options.${selected}` as MessageKey)), h('button', { class: 'btn btn-ghost btn-sm', onClick: backToChooser }, t('practice.change'))), box.el);
  }

  function backToChooser(): void {
    runId++;
    box?.destroy();
    box = null;
    presetKeys = [];
    replace(stage);
    replace(keyboardSlot);
    chooser.hidden = false;
    renderChooser();
  }

  renderChooser();
  if (query.get('autostart') === '1') void start();

  return {
    el: h('section', { class: 'container practice-page' }, pageHeader(t('practice.title'), t('practice.subtitle')), chooser, stage, keyboardSlot),
    destroy: () => {
      runId++;
      box?.destroy();
    },
  };
};

export default PracticePage;
