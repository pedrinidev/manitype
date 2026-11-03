/**
 * Gestor de carreras multijugador en tiempo real (ADR-007).
 *
 * Ciclo: waiting → countdown (5 s, el servidor fija la hora de salida) → running
 * → finished. Cada participante recibe una sesión de prueba (kind 'race') y su
 * resultado se valida con el mismo replay que las pruebas individuales. La
 * posición la decide la hora de llegada medida por el servidor.
 *
 * Invitados (ADR-010): corren con un apodo y su llegada se valida con el
 * mismo replay y antitrampas, pero en memoria: no se guardan en la base de
 * datos, no reciben XP y no cuentan para rankings ni logros.
 *
 * Estado en memoria (una instancia). Para escalar horizontalmente, sustituir
 * `rooms` por un almacén compartido (p. ej. Redis pub/sub) tras esta interfaz.
 */
import { DEFAULT_LAYOUT, checkLogShape, generateText, replay, validateResult, type Keystroke, type LanguageCode, type TestMetrics } from '@manitype/core';
import type { Db } from '../../db/adapter.js';
import { randomSeedInt, randomToken, readableCode } from '../../lib/crypto.js';
import { AppError, badRequest, conflict, forbidden, notFound, unprocessable } from '../../lib/errors.js';
import { insertSecurityEvent } from '../audit/repository.js';
import { pickTexts } from '../texts/repository.js';
import type { TestsService } from '../tests/service.js';
import { insertTest } from '../tests/repository.js';
import * as repo from './repository.js';

export const RACE_LIMITS = {
  maxParticipants: 5,
  minParticipants: 2,
  maxRooms: 200,
  /** Salas en espera que puede tener abiertas una misma IP (frena el abuso sin cuenta). */
  maxWaitingRoomsPerIp: 10,
  countdownMs: 5000,
  maxRaceMs: 3 * 60 * 1000,
  idleRoomMs: 10 * 60 * 1000,
  broadcastIntervalMs: 200,
  cleanupAfterMs: 60 * 1000,
} as const;

export type RaceStatus = 'waiting' | 'countdown' | 'running' | 'finished';

export interface RaceSocket {
  send(data: string): void;
  close(code?: number, reason?: string): void;
}

interface Participant {
  /** Clave interna: id de usuario o `guest:<hash>`. Nunca se envía a los clientes. */
  userId: string;
  /** Identificador público dentro de la sala (el cliente se reconoce con él). */
  pid: string;
  username: string;
  guest: boolean;
  sockets: Set<RaceSocket>;
  ready: boolean;
  connected: boolean;
  progress: number;
  liveWpm: number;
  testId: string | null;
  finished: boolean;
  disqualified: boolean;
  position: number | null;
  finishMs: number | null;
  wpm: number | null;
  accuracy: number | null;
}

interface Room {
  code: string;
  language: LanguageCode;
  isPrivate: boolean;
  hostId: string;
  hostIp: string | null;
  status: RaceStatus;
  text: string | null;
  raceId: string | null;
  startAt: number | null;
  createdAt: number;
  lastActivity: number;
  participants: Map<string, Participant>;
  finishedCount: number;
  queue: Promise<unknown>;
  broadcastTimer: NodeJS.Timeout | null;
  timers: NodeJS.Timeout[];
}

export interface RaceUser {
  id: string;
  username: string;
  guest: boolean;
}

/** Resultado de un invitado: validado en el servidor, no se guarda. */
export type GuestRaceResult = TestMetrics & { status: 'valid' | 'flagged'; flags: string[] };

export interface RaceManagerOptions {
  countdownMs?: number;
  /** Proveedor de texto alternativo (pruebas automatizadas). */
  textProvider?: (language: LanguageCode) => Promise<string>;
}

export class RaceManager {
  private readonly rooms = new Map<string, Room>();
  private readonly sweeper: NodeJS.Timeout;
  private readonly countdownMs: number;

  constructor(
    private readonly db: Db,
    private readonly tests: TestsService,
    private readonly log: { error: (obj: unknown, msg?: string) => void } = console,
    private readonly options: RaceManagerOptions = {},
  ) {
    this.countdownMs = options.countdownMs ?? RACE_LIMITS.countdownMs;
    this.sweeper = setInterval(() => this.sweep(), 30_000);
    this.sweeper.unref();
  }

  create(user: RaceUser, language: LanguageCode, isPrivate: boolean, ip: string | null = null): { code: string } {
    if (this.rooms.size >= RACE_LIMITS.maxRooms) throw new AppError(503, 'too_many_rooms');
    let waitingFromIp = 0;
    for (const room of this.rooms.values()) {
      if (room.status !== 'waiting') continue;
      if (room.hostId === user.id) return { code: room.code };
      if (ip && room.hostIp === ip) waitingFromIp++;
    }
    if (waitingFromIp >= RACE_LIMITS.maxWaitingRoomsPerIp) throw new AppError(429, 'too_many_rooms');
    let code = readableCode('R', 1, 5).slice(2);
    while (this.rooms.has(code)) code = readableCode('R', 1, 5).slice(2);
    const now = Date.now();
    this.rooms.set(code, {
      code,
      language,
      isPrivate,
      hostId: user.id,
      hostIp: ip,
      status: 'waiting',
      text: null,
      raceId: null,
      startAt: null,
      createdAt: now,
      lastActivity: now,
      participants: new Map(),
      finishedCount: 0,
      queue: Promise.resolve(),
      broadcastTimer: null,
      timers: [],
    });
    return { code };
  }

  listPublic() {
    return [...this.rooms.values()]
      .filter((r) => !r.isPrivate && r.status === 'waiting')
      .map((r) => ({
        code: r.code,
        language: r.language,
        participants: r.participants.size,
        maxParticipants: RACE_LIMITS.maxParticipants,
        host: r.participants.get(r.hostId)?.username ?? null,
        hostGuest: r.participants.get(r.hostId)?.guest ?? false,
        createdAt: new Date(r.createdAt).toISOString(),
      }));
  }

  exists(code: string): boolean {
    return this.rooms.has(code);
  }

  join(code: string, user: RaceUser, socket: RaceSocket): void {
    const room = this.rooms.get(code);
    if (!room) throw notFound('room_not_found');
    let participant = room.participants.get(user.id);
    if (!participant) {
      if (room.status !== 'waiting') throw conflict('race_in_progress');
      if (room.participants.size >= RACE_LIMITS.maxParticipants) throw conflict('room_full');
      participant = {
        userId: user.id,
        pid: this.newPid(room),
        username: user.guest ? this.uniqueName(room, user.username) : user.username,
        guest: user.guest,
        sockets: new Set(),
        ready: false,
        connected: true,
        progress: 0,
        liveWpm: 0,
        testId: null,
        finished: false,
        disqualified: false,
        position: null,
        finishMs: null,
        wpm: null,
        accuracy: null,
      };
      room.participants.set(user.id, participant);
    }
    participant.sockets.add(socket);
    participant.connected = true;
    room.lastActivity = Date.now();
    socket.send(JSON.stringify({ type: 'welcome', pid: participant.pid, name: participant.username, guest: participant.guest }));
    this.broadcast(room);
  }

  private newPid(room: Room): string {
    const taken = new Set([...room.participants.values()].map((p) => p.pid));
    let pid = randomToken(6);
    while (taken.has(pid)) pid = randomToken(6);
    return pid;
  }

  /** Evita que dos personas de la misma sala se vean con el mismo nombre. */
  private uniqueName(room: Room, name: string): string {
    const taken = new Set([...room.participants.values()].map((p) => p.username.toLowerCase()));
    if (!taken.has(name.toLowerCase())) return name;
    for (let n = 2; ; n++) {
      const candidate = `${name.slice(0, 17)} ${n}`;
      if (!taken.has(candidate.toLowerCase())) return candidate;
    }
  }

  /** Mensajes del cliente (ya validados con zod en la ruta). */
  async handle(code: string, userId: string, message: ClientMessage): Promise<void> {
    const room = this.rooms.get(code);
    const participant = room?.participants.get(userId);
    if (!room || !participant) return;
    room.lastActivity = Date.now();
    switch (message.type) {
      case 'ready':
        if (room.status !== 'waiting') return;
        participant.ready = message.ready;
        this.broadcast(room);
        if (this.allReady(room)) await this.startCountdown(room);
        return;
      case 'start':
        if (room.status !== 'waiting') return;
        if (room.hostId !== userId) throw forbidden('not_host');
        if (room.participants.size < RACE_LIMITS.minParticipants) throw conflict('not_enough_players');
        await this.startCountdown(room);
        return;
      case 'progress':
        if (room.status !== 'running' || participant.finished || !room.text) return;
        participant.progress = Math.max(0, Math.min(1, message.position / room.text.length));
        participant.liveWpm = Math.max(0, Math.min(400, message.wpm));
        this.scheduleBroadcast(room);
        return;
      case 'finish':
        if (room.status !== 'running' || participant.finished || participant.disqualified) return;
        room.queue = room.queue.then(() => this.finish(room, participant, message.log));
        await room.queue;
        return;
    }
  }

  leave(code: string, userId: string, socket: RaceSocket): void {
    const room = this.rooms.get(code);
    const participant = room?.participants.get(userId);
    if (!room || !participant) return;
    participant.sockets.delete(socket);
    if (participant.sockets.size > 0) return;
    participant.connected = false;
    if (room.status === 'waiting') {
      room.participants.delete(userId);
      if (room.participants.size === 0) return this.destroy(room);
      if (room.hostId === userId) room.hostId = room.participants.keys().next().value as string;
    }
    this.broadcast(room);
    if (room.status === 'running') this.maybeEnd(room);
  }

  private allReady(room: Room): boolean {
    return room.participants.size >= RACE_LIMITS.minParticipants && [...room.participants.values()].every((p) => p.ready);
  }

  private async raceText(language: LanguageCode): Promise<string> {
    if (this.options.textProvider) return this.options.textProvider(language);
    const seed = randomSeedInt();
    const texts = await pickTexts(this.db, { language, type: 'paragraph', difficulty: 'easy', seed, limit: 1 });
    if (texts[0]) return texts[0].content;
    return generateText({ mode: 'words', language, wordCount: 30 }, seed);
  }

  private async startCountdown(room: Room): Promise<void> {
    room.status = 'countdown';
    room.text = await this.raceText(room.language);
    room.startAt = Date.now() + this.countdownMs;
    const startedAt = new Date(room.startAt);
    const participants = [...room.participants.values()];
    room.raceId = await this.db.transaction(async (tx) => {
      const raceId = await repo.insertRace(tx, {
        code: room.code,
        language: room.language,
        text: room.text!,
        isPrivate: room.isPrivate,
        createdBy: room.participants.get(room.hostId)?.guest === false ? room.hostId : null,
        startedAt,
      });
      for (const p of participants) {
        if (p.guest) continue;
        await repo.insertParticipant(tx, raceId, p.userId);
        const test = await insertTest(tx, {
          userId: p.userId,
          kind: 'race',
          mode: 'texts',
          language: room.language,
          layout: DEFAULT_LAYOUT[room.language],
          durationSeconds: null,
          wordCount: null,
          seed: 0,
          targetText: room.text!,
          textId: null,
          lessonId: null,
          exerciseId: null,
          challengeId: null,
          raceId,
          stopOnError: false,
          isRanked: false,
          ttlSeconds: Math.ceil((this.countdownMs + RACE_LIMITS.maxRaceMs) / 1000) + 60,
          issuedAt: startedAt,
        });
        p.testId = test.id;
      }
      return raceId;
    });
    this.broadcast(room);
    room.timers.push(
      setTimeout(() => {
        room.status = 'running';
        this.broadcast(room);
      }, this.countdownMs),
      setTimeout(() => void this.end(room), this.countdownMs + RACE_LIMITS.maxRaceMs),
    );
  }

  private async finish(room: Room, participant: Participant, log: unknown[]): Promise<void> {
    if (!room.raceId || room.startAt === null || (!participant.guest && !participant.testId)) return;
    if (!checkLogShape(log)) {
      participant.disqualified = true;
      this.sendTo(participant, { type: 'error', code: 'invalid_log' });
      this.broadcast(room);
      return this.maybeEnd(room);
    }
    const now = new Date();
    const position = room.finishedCount + 1;
    try {
      if (participant.guest) {
        const result = this.validateGuest(room, log as Keystroke[], now);
        this.markArrival(room, participant, position, now, result.wpm, result.accuracy);
        this.sendTo(participant, { type: 'result', guest: true, result });
      } else {
        const outcome = await this.db.transaction(async (tx) => {
          await repo.markFinished(tx, room.raceId!, participant.userId, position);
          const result = await this.tests.finalize(tx, participant.userId, participant.testId!, log as Keystroke[], now);
          await repo.saveParticipantResult(tx, room.raceId!, participant.userId, {
            wpm: result.result.wpm,
            accuracy: result.result.accuracy,
            resultId: result.result.id,
          });
          return result;
        });
        this.markArrival(room, participant, position, now, outcome.result.wpm, outcome.result.accuracy);
        this.sendTo(participant, { type: 'result', outcome });
      }
    } catch (error) {
      participant.disqualified = true;
      if (!(error instanceof AppError)) this.log.error({ err: error }, 'Error al cerrar la carrera');
      if (error instanceof AppError && error.code === 'result_rejected') {
        await insertSecurityEvent(this.db, {
          userId: participant.guest ? null : participant.userId,
          eventType: 'race_result_rejected',
          severity: 'warning',
          details: { raceId: room.raceId, guest: participant.guest, flags: error.details },
        }).catch((err: unknown) => this.log.error({ err }, 'security_event'));
      }
      this.sendTo(participant, { type: 'error', code: error instanceof AppError ? error.code : 'internal_error' });
    }
    this.broadcast(room);
    this.maybeEnd(room);
  }

  /** Mismas comprobaciones que TestsService.finalize, sin persistencia. */
  private validateGuest(room: Room, log: Keystroke[], now: Date): GuestRaceResult {
    const { metrics, session } = replay(room.text!, log, { stopOnError: false });
    if (!session.finished) throw badRequest('test_incomplete');
    const outcome = validateResult({ metrics, log, serverElapsedMs: now.getTime() - room.startAt! });
    if (outcome.status === 'rejected') throw unprocessable('result_rejected', outcome.flags);
    return { ...metrics, status: outcome.status, flags: outcome.flags };
  }

  private markArrival(room: Room, participant: Participant, position: number, now: Date, wpm: number, accuracy: number): void {
    room.finishedCount = position;
    participant.finished = true;
    participant.position = position;
    participant.finishMs = now.getTime() - room.startAt!;
    participant.progress = 1;
    participant.wpm = wpm;
    participant.accuracy = accuracy;
  }

  private maybeEnd(room: Room): void {
    const pending = [...room.participants.values()].some((p) => p.connected && !p.finished && !p.disqualified);
    if (!pending) void this.end(room);
  }

  private async end(room: Room): Promise<void> {
    if (room.status === 'finished' || !this.rooms.has(room.code)) return;
    room.status = 'finished';
    if (room.raceId) {
      await repo.closeRace(this.db, room.raceId, room.finishedCount > 0 ? 'finished' : 'cancelled').catch((err: unknown) => this.log.error({ err }, 'closeRace'));
    }
    this.broadcast(room);
    room.timers.push(setTimeout(() => this.destroy(room), RACE_LIMITS.cleanupAfterMs));
  }

  private destroy(room: Room): void {
    for (const timer of room.timers) clearTimeout(timer);
    if (room.broadcastTimer) clearTimeout(room.broadcastTimer);
    for (const p of room.participants.values()) for (const s of p.sockets) s.close(1000, 'room_closed');
    this.rooms.delete(room.code);
  }

  private sweep(): void {
    const now = Date.now();
    for (const room of this.rooms.values()) {
      if (room.status === 'waiting' && now - room.lastActivity > RACE_LIMITS.idleRoomMs) this.destroy(room);
    }
  }

  private scheduleBroadcast(room: Room): void {
    if (room.broadcastTimer) return;
    room.broadcastTimer = setTimeout(() => {
      room.broadcastTimer = null;
      this.broadcast(room);
    }, RACE_LIMITS.broadcastIntervalMs);
  }

  private snapshot(room: Room) {
    return {
      type: 'state' as const,
      serverTime: Date.now(),
      room: {
        code: room.code,
        language: room.language,
        isPrivate: room.isPrivate,
        status: room.status,
        host: room.participants.get(room.hostId)?.username ?? null,
        hostPid: room.participants.get(room.hostId)?.pid ?? null,
        text: room.status === 'waiting' ? null : room.text,
        startAt: room.startAt,
        participants: [...room.participants.values()].map((p) => ({
          pid: p.pid,
          username: p.username,
          guest: p.guest,
          ready: p.ready,
          connected: p.connected,
          progress: Math.round(p.progress * 1000) / 1000,
          wpm: p.finished ? p.wpm : Math.round(p.liveWpm),
          accuracy: p.accuracy,
          finished: p.finished,
          disqualified: p.disqualified,
          position: p.position,
          finishMs: p.finishMs,
        })),
      },
    };
  }

  private broadcast(room: Room): void {
    const payload = JSON.stringify(this.snapshot(room));
    for (const p of room.participants.values()) for (const s of p.sockets) s.send(payload);
  }

  private sendTo(participant: Participant, message: unknown): void {
    const payload = JSON.stringify(message);
    for (const s of participant.sockets) s.send(payload);
  }

  shutdown(): void {
    clearInterval(this.sweeper);
    for (const room of [...this.rooms.values()]) this.destroy(room);
  }
}

export type ClientMessage =
  | { type: 'ready'; ready: boolean }
  | { type: 'start' }
  | { type: 'progress'; position: number; wpm: number }
  | { type: 'finish'; log: unknown[] };
