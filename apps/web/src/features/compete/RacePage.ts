/**
 * Carrera multijugador en tiempo real (WebSocket). El servidor fija la hora de
 * salida, valida cada llegada con el replay del núcleo y decide las posiciones.
 * Abierta a invitados: entran con su apodo y una cookie de invitado (ADR-010).
 */
import { guestNickname } from '../../app/guestData';
import type { PageFactory } from '../../app/router';
import { getState, refreshUser } from '../../app/store';
import { icon } from '../../components/icons';
import { RACER_COLORS, RaceTrack, type Racer } from '../../components/race/RaceTrack';
import { TypingBox } from '../../components/typing/TypingBox';
import { emptyState, spinner, toast } from '../../components/ui';
import { h, replace } from '../../lib/dom';
import { errorMessage, t } from '../../lib/i18n';
import { duration, num, percent } from '../../lib/format';
import { racesApi } from '../../services/api';
import type { RaceParticipant, RaceState, SubmitOutcome } from '../../services/types';

/** Errores tras los que la sala deja de ser utilizable. */
const FATAL_ERRORS = ['room_not_found', 'race_in_progress', 'room_full', 'guest_required', 'invalid_guest_name', 'bad_origin'];

const RacePage: PageFactory = ({ params }) => {
  const code = (params.code ?? '').toUpperCase();
  const isGuest = !getState().user;
  const root = h('section', { class: 'container race-page' });
  const track = new RaceTrack(t('compete.tabs.races'));
  const controls = h('div', { class: 'race-controls' });
  const stage = h('div', { class: 'race-stage' });
  let state: RaceState | null = null;
  let myPid: string | null = null;
  let offset = 0;
  let box: TypingBox | null = null;
  let countdownTimer = 0;
  let lastProgressSent = 0;
  let closed = false;
  let socket: WebSocket | null = null;
  let finishedResult: HTMLElement | null = null;
  let achievements: SubmitOutcome['progress']['achievements'] = [];

  const send = (message: unknown) => socket?.readyState === WebSocket.OPEN && socket.send(JSON.stringify(message));
  const isMe = (p: RaceParticipant) => p.pid === myPid;

  const statusText = (p: RaceParticipant): string =>
    p.disqualified
      ? t('races.disqualified')
      : !p.connected && !p.finished
        ? t('races.left')
        : state?.status === 'waiting'
          ? p.ready
            ? t('races.isReady')
            : '…'
          : `${num(p.wpm ?? 0)} ${t('common.wpm')}`;

  const renderTrack = () => {
    if (!state) return;
    const racers: Racer[] = state.participants.map((p, i) => ({
      id: p.pid,
      name: p.username,
      color: isMe(p) ? 'var(--accent)' : RACER_COLORS[i % RACER_COLORS.length]!,
      isMe: isMe(p),
      badge: [p.pid === state!.hostPid ? t('races.host') : null, p.guest ? t('races.guest') : null].filter(Boolean).join(' · ') || null,
    }));
    track.setRacers(racers);
    for (const p of state.participants) {
      track.update(p.pid, { progress: p.progress, position: p.position, stat: statusText(p), out: p.disqualified || (!p.connected && !p.finished) });
    }
  };

  const renderControls = () => {
    if (!state) return;
    const mine = state.participants.find(isMe);
    if (state.status === 'waiting') {
      replace(
        controls,
        h('p', { class: 'muted' }, state.participants.length < 2 ? t('races.needPlayers') : t('races.waiting')),
        h('p', null, t('races.shareCode', { code: state.code })),
        h(
          'div',
          { class: 'row' },
          h('button', { class: `btn ${mine?.ready ? 'btn-ghost' : ''}`, onClick: () => send({ type: 'ready', ready: !mine?.ready }) }, mine?.ready ? t('races.notReady') : t('races.ready')),
          state.hostPid === myPid ? h('button', { class: 'btn btn-soft', disabled: state.participants.length < 2, onClick: () => send({ type: 'start' }) }, icon('flag', 16), t('races.start')) : null,
          h('a', { class: 'btn btn-ghost', href: '/compete?tab=races' }, t('races.leave')),
        ),
      );
    } else if (state.status === 'finished') {
      const standings = [...state.participants].sort((a, b) => (a.position ?? 99) - (b.position ?? 99));
      replace(
        controls,
        h('h2', null, icon('trophy', 20), ' ', t('races.finished')),
        h(
          'ol',
          { class: 'podium-list' },
          standings.map((p) =>
            h(
              'li',
              { class: isMe(p) ? 'is-me' : '' },
              h('span', { class: `podium-rank${p.position && p.position <= 3 ? ` medal-${p.position}` : ''}` }, p.position ? String(p.position) : '—'),
              h('span', null, p.username, p.guest ? h('small', { class: 'faint' }, ` (${t('races.guest')})`) : null),
              h('span', { class: 'faint' }, p.finishMs ? duration(p.finishMs / 1000) : p.disqualified ? t('races.disqualified') : t('races.left')),
              h('strong', { class: 'podium-value' }, p.wpm !== null && p.finished ? `${num(p.wpm, 1)} ${t('common.wpm')} · ${percent(p.accuracy)}` : '—'),
            ),
          ),
        ),
        achievements.length ? h('p', { class: 'badge badge-accent' }, achievements.map((a) => a.code).join(', ')) : null,
        h('a', { class: 'btn', href: '/compete?tab=races' }, t('races.lobby')),
      );
    } else {
      replace(controls);
    }
  };

  const startTyping = () => {
    if (box || !state?.text) return;
    box = new TypingBox({
      text: state.text,
      caretStyle: getState().prefs.caretStyle,
      sound: getState().prefs.soundEnabled,
      onProgress: (live) => {
        const now = Date.now();
        if (now - lastProgressSent > 250) {
          lastProgressSent = now;
          // Solo cuentan las letras correctas: un error no adelanta el coche.
          send({ type: 'progress', position: live.correctChars, wpm: Math.round(live.wpm) });
        }
      },
      onFinish: (finish) => {
        send({ type: 'progress', position: finish.session.position, wpm: 0 });
        send({ type: 'finish', log: finish.log });
        replace(stage, spinner(t('results.saving')));
      },
    });
    replace(stage, box.el);
  };

  /** Semáforo sincronizado con la hora de salida del servidor (3 luces + verde). */
  const renderCountdown = () => {
    window.clearInterval(countdownTimer);
    if (state?.text) replace(stage, h('p', { class: 'race-preview' }, state.text));
    const tick = () => {
      if (!state?.startAt) return;
      const remaining = state.startAt - (Date.now() + offset);
      if (remaining <= 0) {
        window.clearInterval(countdownTimer);
        track.setLights(4);
        startTyping();
        return;
      }
      track.setLights(Math.max(1, 4 - Math.ceil(remaining / 1000)));
    };
    tick();
    countdownTimer = window.setInterval(tick, 100);
  };

  const render = () => {
    if (!state) return;
    renderTrack();
    renderControls();
    if (state.status === 'countdown' && !box) renderCountdown();
    if (state.status === 'running' && !box && !finishedResult) startTyping();
    if (state.status === 'waiting') replace(stage);
  };

  const showResult = (wpm: number, accuracy: number, extra: HTMLElement | null) => {
    finishedResult = h('div', { class: 'card race-result' }, h('strong', { class: 'result-wpm' }, num(wpm)), h('span', null, `${t('common.wpm')} · ${percent(accuracy)}`), extra);
    replace(stage, finishedResult);
    renderControls();
  };

  const onMessage = (event: MessageEvent) => {
    let message: { type: string; [k: string]: unknown };
    try {
      message = JSON.parse(String(event.data));
    } catch {
      return;
    }
    if (message.type === 'welcome') {
      myPid = String(message.pid);
    } else if (message.type === 'state') {
      offset = Number(message.serverTime) - Date.now();
      state = message.room as RaceState;
      render();
    } else if (message.type === 'result') {
      if (message.guest) {
        const r = message.result as { wpm: number; accuracy: number };
        showResult(r.wpm, r.accuracy, h('span', { class: 'muted' }, t('races.guestResult'), ' ', h('a', { href: '/register' }, t('common.signUp'))));
      } else {
        const outcome = message.outcome as SubmitOutcome;
        achievements = outcome.progress.achievements;
        showResult(outcome.result.wpm, outcome.result.accuracy, h('span', { class: 'badge badge-accent' }, `+${outcome.progress.xpAwarded} ${t('common.xp')}`));
        void refreshUser();
      }
    } else if (message.type === 'error') {
      const errorCode = String(message.code);
      if (FATAL_ERRORS.includes(errorCode)) {
        closed = true;
        replace(root, emptyState(errorMessage(errorCode), h('a', { class: 'btn', href: '/compete?tab=races' }, t('races.lobby'))));
      } else {
        toast(errorMessage(errorCode), 'error');
        if (box && errorCode !== 'invalid_message') replace(stage, h('p', { class: 'notice notice-danger' }, errorMessage(errorCode)));
      }
    }
  };

  const connect = async () => {
    try {
      // Los invitados necesitan su cookie de invitado antes de abrir el WebSocket.
      if (isGuest) await racesApi.guest();
    } catch {
      /* el servidor responderá guest_required */
    }
    if (closed) return;
    const protocol = location.protocol === 'https:' ? 'wss' : 'ws';
    const query = isGuest ? `?name=${encodeURIComponent(guestNickname(t('races.guestDefault')))}` : '';
    socket = new WebSocket(`${protocol}://${location.host}/ws/races/${encodeURIComponent(code)}${query}`);
    socket.addEventListener('message', onMessage);
    socket.addEventListener('close', () => {
      if (!closed && state?.status !== 'finished') toast(t('races.connectionLost'), 'error');
    });
  };

  root.append(
    h('nav', { class: 'breadcrumb' }, h('a', { href: '/compete?tab=races' }, icon('arrowLeft', 16), t('compete.tabs.races'))),
    h('h1', null, `${t('compete.tabs.races')} · `, h('span', { class: 'mono accent-text' }, code)),
    track.el,
    stage,
    controls,
  );
  replace(stage, spinner());
  void connect();

  return {
    el: root,
    destroy: () => {
      closed = true;
      window.clearInterval(countdownTimer);
      box?.destroy();
      track.destroy();
      socket?.close();
    },
  };
};

export default RacePage;
