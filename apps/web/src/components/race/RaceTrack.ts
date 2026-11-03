/**
 * Pista de carreras compartida por Typing Rally y las carreras multijugador.
 *
 * Cada corredor tiene un carril; su coche se desplaza según el progreso
 * (0–1) con un suavizado por fotograma, y las ruedas giran en proporción a la
 * distancia recorrida. Incluye semáforo de salida y medallas de llegada.
 * Solo presenta datos: la lógica de la carrera vive en quien la usa.
 */
import { h, replace } from '../../lib/dom';
import { t } from '../../lib/i18n';
import { CAR_VIEWBOX_WIDTH, CAR_WHEEL_RADIUS, createCar } from './car';

export interface Racer {
  id: string;
  name: string;
  /** Color CSS de la carrocería. */
  color: string;
  isMe?: boolean;
  badge?: string | null;
}

export interface RacerUpdate {
  progress?: number;
  position?: number | null;
  /** Texto corto junto al nombre (p. ej. "42 WPM"). */
  stat?: string | null;
  /** Descalificado o desconectado: el coche se atenúa. */
  out?: boolean;
}

/** Colores de los rivales (el jugador usa el acento del tema). */
export const RACER_COLORS = ['#3b82f6', '#f59f00', '#12b886', '#9b5de5', '#e64980'];

/** Hueco (px) para el número de carril antes del coche y para la medalla tras la meta. */
const LANE_LEAD = 30;
const FINISH_OFFSET = 36;
/** Constante del suavizado exponencial (1/s). */
const EASING = 9;

interface Runner {
  racer: Racer;
  lane: HTMLElement;
  runner: HTMLElement;
  tag: HTMLElement;
  stat: HTMLElement;
  place: HTMLElement;
  wheels: SVGGElement[];
  target: number;
  shown: number;
  angle: number;
  position: number | null;
}

export class RaceTrack {
  readonly el: HTMLElement;
  private readonly road: HTMLElement;
  private readonly lights: HTMLElement;
  private readonly live: HTMLElement;
  private runners = new Map<string, Runner>();
  private laneWidth = 0;
  private carWidth = 0;
  private startX = 0;
  private frame = 0;
  private last = 0;
  private lightsTimer = 0;
  private readonly observer: ResizeObserver;

  constructor(label: string) {
    this.road = h('div', { class: 'rt-road' }, h('div', { class: 'rt-start' }), h('div', { class: 'rt-finish' }));
    this.lights = h('div', { class: 'rt-lights', hidden: true, attrs: { 'aria-hidden': 'true' } }, h('i'), h('i'), h('i'), h('strong'));
    this.live = h('div', { class: 'sr-only', attrs: { 'aria-live': 'polite' } });
    this.el = h(
      'div',
      { class: 'rt', role: 'group', attrs: { 'aria-label': label } },
      h('div', { class: 'rt-stands', attrs: { 'aria-hidden': 'true' } }, h('div', { class: 'rt-bunting' }, Array.from({ length: 64 }, () => h('i')))),
      this.road,
      h('div', { class: 'rt-verge', attrs: { 'aria-hidden': 'true' } }),
      this.lights,
      this.live,
    );
    this.observer = new ResizeObserver(() => this.measure());
    this.observer.observe(this.road);
    this.last = performance.now();
    this.frame = requestAnimationFrame(this.step);
  }

  /** Crea los carriles. Si los corredores no cambian, conserva el estado. */
  setRacers(racers: Racer[]): void {
    const same = racers.length === this.runners.size && racers.every((r) => this.runners.has(r.id));
    if (same) {
      for (const racer of racers) this.applyRacer(this.runners.get(racer.id)!, racer);
      return;
    }
    const previous = this.runners;
    this.runners = new Map();
    for (const lane of this.road.querySelectorAll('.rt-lane')) lane.remove();
    racers.forEach((racer, index) => {
      const car = createCar(index + 1);
      const tag = h('span', { class: 'rt-tag' });
      const stat = h('span', { class: 'rt-stat' });
      const runner = h('div', { class: 'rt-runner' }, h('span', { class: 'rt-label' }, tag, stat), h('span', { class: 'rt-puffs', attrs: { 'aria-hidden': 'true' } }, h('i'), h('i'), h('i')), car.el);
      const place = h('span', { class: 'rt-place', hidden: true });
      const lane = h('div', { class: 'rt-lane' }, h('span', { class: 'rt-lane-num', attrs: { 'aria-hidden': 'true' } }, String(index + 1)), runner, place);
      const old = previous.get(racer.id);
      const state: Runner = { racer, lane, runner, tag, stat, place, wheels: car.wheels, target: old?.target ?? 0, shown: old?.shown ?? 0, angle: 0, position: null };
      this.applyRacer(state, racer);
      this.runners.set(racer.id, state);
      this.road.append(lane);
      if (old?.position) this.setPosition(state, old.position);
    });
    this.measure();
  }

  update(id: string, update: RacerUpdate): void {
    const runner = this.runners.get(id);
    if (!runner) return;
    // Un coche nunca retrocede: al corregir un error se queda quieto hasta volver a avanzar.
    if (update.progress !== undefined) runner.target = Math.max(runner.target, Math.min(1, update.progress));
    if (update.stat !== undefined) runner.stat.textContent = update.stat ?? '';
    if (update.out !== undefined) runner.lane.classList.toggle('is-out', update.out);
    if (update.position !== undefined && update.position !== runner.position) this.setPosition(runner, update.position);
  }

  /**
   * Semáforo de salida: 1–3 enciende luces rojas, 4 las pone en verde
   * ("¡Ya!") y se oculta solo; null lo oculta.
   */
  setLights(step: number | null): void {
    window.clearTimeout(this.lightsTimer);
    this.lights.hidden = step === null;
    if (step === null) return;
    this.lights.dataset.step = String(step);
    this.lights.querySelector('strong')!.textContent = step >= 4 ? t('races.go') : String(4 - step);
    if (step >= 4) this.lightsTimer = window.setTimeout(() => (this.lights.hidden = true), 900);
  }

  destroy(): void {
    cancelAnimationFrame(this.frame);
    window.clearTimeout(this.lightsTimer);
    this.observer.disconnect();
  }

  private applyRacer(runner: Runner, racer: Racer): void {
    runner.racer = racer;
    runner.lane.classList.toggle('is-me', Boolean(racer.isMe));
    runner.lane.style.setProperty('--car', racer.color);
    replace(runner.tag, racer.isMe ? t('races.you') : racer.name, racer.badge ? h('small', null, racer.badge) : null);
    runner.tag.title = racer.name;
  }

  private setPosition(runner: Runner, position: number | null): void {
    runner.position = position;
    runner.place.hidden = position === null;
    runner.lane.classList.toggle('is-finished', position !== null);
    if (position === null) return;
    runner.target = 1;
    runner.place.textContent = String(position);
    runner.place.className = `rt-place${position <= 3 ? ` medal-${position}` : ''}`;
    this.live.textContent = t('races.arrived', { name: runner.racer.isMe ? t('races.you') : runner.racer.name, n: position });
  }

  private measure(): void {
    this.laneWidth = this.road.clientWidth;
    const car = this.road.querySelector<SVGSVGElement>('.car');
    this.carWidth = car?.getBoundingClientRect().width ?? 0;
    // La línea de salida queda justo delante del morro de los coches parados.
    this.startX = LANE_LEAD + this.carWidth;
    this.road.style.setProperty('--rt-start', `${this.startX}px`);
    this.road.style.setProperty('--rt-finish', `${FINISH_OFFSET}px`);
  }

  private readonly step = (time: number): void => {
    const dt = Math.min(0.1, Math.max(0, (time - this.last) / 1000));
    this.last = time;
    const travel = Math.max(0, this.laneWidth - this.startX - FINISH_OFFSET);
    const blend = 1 - Math.exp(-EASING * dt);
    const wheelPx = (CAR_WHEEL_RADIUS * this.carWidth) / CAR_VIEWBOX_WIDTH || 1;
    for (const r of this.runners.values()) {
      const before = r.shown;
      r.shown += (r.target - r.shown) * blend;
      if (Math.abs(r.target - r.shown) < 0.0004) r.shown = r.target;
      const dx = (r.shown - before) * travel;
      const speed = dt > 0 ? dx / dt : 0;
      // El morro del coche toca la línea de salida en 0 y la meta en 1.
      const x = LANE_LEAD + r.shown * travel;
      r.runner.style.transform = `translate3d(${x.toFixed(1)}px, 0, 0)`;
      r.runner.classList.toggle('is-moving', speed > 4);
      r.runner.classList.toggle('is-fast', speed > 30);
      if (dx !== 0) {
        r.angle = (r.angle + (dx / wheelPx) * (180 / Math.PI)) % 360;
        for (const w of r.wheels) w.setAttribute('transform', `rotate(${r.angle.toFixed(1)})`);
      }
    }
    this.frame = requestAnimationFrame(this.step);
  };
}
