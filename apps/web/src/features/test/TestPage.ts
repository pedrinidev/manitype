/** Speed Test: la pantalla prioriza la escritura y oculta lo accesorio mientras se escribe. */
import { MAX_CUSTOM_DURATION, MIN_CUSTOM_DURATION, RANKED_DURATIONS, WORD_COUNT_OPTIONS, type LanguageCode, type TestMode } from '@manitype/core';
import type { PageFactory } from '../../app/router';
import { getState } from '../../app/store';
import { icon } from '../../components/icons';
import { Keyboard } from '../../components/typing/Keyboard';
import { TypingBox } from '../../components/typing/TypingBox';
import { errorState, field, openModal, segmented, spinner, toggle } from '../../components/ui';
import { h, replace } from '../../lib/dom';
import { t } from '../../lib/i18n';
import { readJson, writeJson } from '../../lib/storage';
import { completeRun, prepareRun, type PreparedRun } from '../shared/runner';
import { resultView } from '../shared/ResultView';

interface TestConfig {
  timed: boolean;
  duration: number;
  words: number;
  mode: TestMode;
  language: LanguageCode;
  customText: string;
  customAsWordList: boolean;
}

const CONFIG_KEY = 'mt.test.config.v1';
const CONTENT_MODES: TestMode[] = ['words', 'phrases', 'texts', 'numbers', 'punctuation', 'symbols', 'custom'];

const TestPage: PageFactory = ({ query }) => {
  const prefs = getState().prefs;
  const saved = readJson<Partial<TestConfig>>(CONFIG_KEY, {});
  const config: TestConfig = {
    timed: true,
    duration: prefs.testDuration,
    words: 25,
    mode: 'words',
    language: prefs.exerciseLanguage,
    customText: '',
    customAsWordList: false,
    ...saved,
  };
  if (query.get('duration')) config.duration = Number(query.get('duration')) || config.duration;
  if (query.get('mode')) config.mode = query.get('mode') as TestMode;

  let box: TypingBox | null = null;
  let prepared: PreparedRun | null = null;
  let runId = 0;

  const configBar = h('div', { class: 'test-config' });
  const stage = h('div', { class: 'test-stage' });
  const keyboardSlot = h('div', { class: 'keyboard-slot' });
  const notice = getState().user ? null : h('p', { class: 'guest-hint' }, icon('sparkle', 14), t('test.guestNotice'), ' ', h('a', { href: '/register' }, t('common.signUp')));

  const persist = () => writeJson(CONFIG_KEY, config);

  const isRanked = () => config.timed && config.mode === 'words' && (RANKED_DURATIONS as readonly number[]).includes(config.duration);

  const openCustomDuration = () => {
    const input = h('input', { type: 'number', min: MIN_CUSTOM_DURATION, max: MAX_CUSTOM_DURATION, value: String(config.duration), class: 'input' });
    const apply = h('button', {
      class: 'btn',
      onClick: () => {
        const value = Math.round(Number(input.value));
        if (value >= MIN_CUSTOM_DURATION && value <= MAX_CUSTOM_DURATION) {
          config.duration = value;
          modal.close();
          restart();
        } else input.setAttribute('aria-invalid', 'true');
      },
    }, t('test.apply'));
    const modal = openModal({ title: t('test.customDuration'), body: field(t('test.customDuration'), input, `${MIN_CUSTOM_DURATION}–${MAX_CUSTOM_DURATION} s`), actions: [apply] });
  };

  const openCustomText = () => {
    const textarea = h('textarea', { placeholder: t('test.customTextPlaceholder'), maxLength: 5000 });
    textarea.value = config.customText;
    let asList = config.customAsWordList;
    const apply = h('button', {
      class: 'btn',
      onClick: () => {
        if (!textarea.value.trim()) return textarea.setAttribute('aria-invalid', 'true');
        config.customText = textarea.value;
        config.customAsWordList = asList;
        config.mode = 'custom';
        modal.close();
        restart();
      },
    }, t('test.apply'));
    const modal = openModal({
      title: t('modes.custom'),
      wide: true,
      body: h('div', null, field(t('test.customText'), textarea), toggle(t('practice.customAsList'), asList, (v) => (asList = v))),
      actions: [apply],
    });
  };

  const renderConfig = () => {
    const durationOptions = [...RANKED_DURATIONS.map((d) => ({ value: String(d), label: String(d) })), { value: 'custom', label: '⚙', title: t('test.custom') }];
    const currentDuration = (RANKED_DURATIONS as readonly number[]).includes(config.duration) ? String(config.duration) : 'custom';
    replace(
      configBar,
      segmented(
        'type',
        [{ value: 'time', label: t('test.time') }, { value: 'words', label: t('test.wordsCount') }],
        config.timed ? 'time' : 'words',
        (v) => {
          config.timed = v === 'time';
          restart();
        },
        t('common.mode'),
      ),
      config.timed
        ? segmented('duration', durationOptions, currentDuration, (v) => {
            if (v === 'custom') return openCustomDuration();
            config.duration = Number(v);
            restart();
          }, t('common.duration'))
        : segmented('words', WORD_COUNT_OPTIONS.map((w) => ({ value: String(w), label: String(w) })), String(config.words), (v) => {
            config.words = Number(v);
            restart();
          }, t('test.wordsCount')),
      h(
        'select',
        {
          class: 'input input-compact',
          attrs: { 'aria-label': t('test.content') },
          onChange: (e: Event) => {
            const value = (e.target as HTMLSelectElement).value as TestMode;
            if (value === 'custom') return openCustomText();
            config.mode = value;
            restart();
          },
        },
        CONTENT_MODES.map((mode) => h('option', { value: mode, selected: mode === config.mode }, t(`modes.${mode}`))),
      ),
      segmented('lang', [{ value: 'es', label: 'ES' }, { value: 'en', label: 'EN' }], config.language, (v) => {
        config.language = v as LanguageCode;
        restart();
      }, t('test.exerciseLanguage')),
      h('span', { class: `badge ${isRanked() && getState().user ? 'badge-accent' : ''}`, title: t('test.rankedHint') }, icon(isRanked() ? 'trophy' : 'flag', 14), isRanked() ? t('test.rankedBadge') : t('test.unrankedBadge')),
    );
  };

  const showResult = async (finish: Parameters<typeof completeRun>[1], id: number) => {
    if (!prepared) return;
    replace(stage, spinner(t('results.saving')));
    keyboardSlot.hidden = true;
    const outcome = await completeRun(prepared, finish);
    if (id !== runId) return;
    replace(stage, resultView(outcome, { onRetry: restart, onNext: restart }));
  };

  async function restart(): Promise<void> {
    const id = ++runId;
    persist();
    renderConfig();
    box?.destroy();
    box = null;
    replace(stage, spinner(t('test.loadingText')));
    try {
      prepared = await prepareRun({
        kind: 'test',
        mode: config.mode,
        language: config.language,
        durationSeconds: config.timed ? config.duration : undefined,
        wordCount: config.timed ? undefined : config.words,
        customText: config.mode === 'custom' ? config.customText : undefined,
        customAsWordList: config.mode === 'custom' ? config.customAsWordList : undefined,
        stopOnError: getState().prefs.stopOnError,
      });
    } catch (error) {
      if (id === runId) replace(stage, errorState(error, () => void restart()));
      return;
    }
    if (id !== runId) return;
    const currentPrefs = getState().prefs;
    const keyboard = currentPrefs.showKeyboard ? new Keyboard(currentPrefs.keyboardLayout) : null;
    keyboardSlot.hidden = !keyboard;
    replace(keyboardSlot, keyboard?.el ?? null);
    box = new TypingBox({
      text: prepared.text,
      stopOnError: prepared.stopOnError,
      timeLimitMs: prepared.durationSeconds ? prepared.durationSeconds * 1000 : undefined,
      caretStyle: currentPrefs.caretStyle,
      sound: currentPrefs.soundEnabled,
      keyboard,
      onFinish: (finish) => void showResult(finish, id),
      onRestart: () => void restart(),
    });
    replace(stage, box.el);
  }

  // Tab reinicia también desde la pantalla de resultados.
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Tab' && !e.defaultPrevented && !box?.isRunning && document.activeElement?.closest('.test-config, .modal') === null) {
      e.preventDefault();
      void restart();
    }
  };
  document.addEventListener('keydown', onKey);

  if (config.mode === 'custom' && !config.customText) config.mode = 'words';
  void restart();

  return {
    el: h(
      'section',
      { class: 'container test-page' },
      h('h1', { class: 'sr-only' }, t('test.title')),
      configBar,
      stage,
      keyboardSlot,
      notice,
    ),
    destroy: () => {
      runId++;
      box?.destroy();
      document.removeEventListener('keydown', onKey);
    },
  };
};

export default TestPage;
