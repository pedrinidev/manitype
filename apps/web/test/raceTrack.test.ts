import { describe, expect, it } from 'vitest';
import { RaceTrack } from '../src/components/race/RaceTrack';

describe('RaceTrack', () => {
  it('crea un carril por corredor y conserva el estado al repintar', () => {
    const track = new RaceTrack('Pista');
    document.body.append(track.el);
    track.setRacers([
      { id: 'a', name: 'Turbo', color: '#3b82f6' },
      { id: 'me', name: 'Ana', color: 'var(--accent)', isMe: true, badge: 'invitado' },
    ]);
    expect(track.el.querySelectorAll('.rt-lane')).toHaveLength(2);
    expect(track.el.querySelectorAll('svg.car')).toHaveLength(2);
    const mine = track.el.querySelector('.rt-lane.is-me')!;
    expect(mine.querySelector('.rt-tag')?.textContent).toBe('Túinvitado');

    track.update('me', { position: 1, stat: '80 WPM' });
    const lanes = track.el.querySelectorAll('.rt-lane');
    // Mismos corredores: no se recrean los carriles.
    track.setRacers([
      { id: 'a', name: 'Turbo', color: '#3b82f6' },
      { id: 'me', name: 'Ana', color: 'var(--accent)', isMe: true },
    ]);
    expect(track.el.querySelectorAll('.rt-lane')[1]).toBe(lanes[1]);
    expect(mine.querySelector('.rt-place')?.textContent).toBe('1');
    expect(mine.querySelector('.rt-place')?.classList.contains('medal-1')).toBe(true);
    expect(mine.querySelector('.rt-stat')?.textContent).toBe('80 WPM');
    expect(track.el.querySelector('[aria-live]')?.textContent).toContain('1');
    track.destroy();
  });

  it('nunca hace retroceder un coche', () => {
    const track = new RaceTrack('Pista');
    track.setRacers([{ id: 'a', name: 'Turbo', color: '#3b82f6' }]);
    const target = () => (track as unknown as { runners: Map<string, { target: number }> }).runners.get('a')!.target;
    track.update('a', { progress: 0.4 });
    track.update('a', { progress: 0.35 });
    expect(target()).toBe(0.4);
    track.update('a', { progress: 0.5 });
    expect(target()).toBe(0.5);
    track.destroy();
  });

  it('enciende el semáforo y lo oculta', () => {
    const track = new RaceTrack('Pista');
    const lights = track.el.querySelector<HTMLElement>('.rt-lights')!;
    expect(lights.hidden).toBe(true);
    track.setLights(2);
    expect(lights.hidden).toBe(false);
    expect(lights.dataset.step).toBe('2');
    expect(lights.textContent).toBe('2');
    track.setLights(4);
    expect(lights.textContent).toBe('¡Ya!');
    track.setLights(null);
    expect(lights.hidden).toBe(true);
    track.destroy();
  });
});
