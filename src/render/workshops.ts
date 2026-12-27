import { type BufferGeometry, Mesh, Object3D } from 'three';
import { WORKSHOPS, type WorkshopId } from '../config/balance';
import type { GameState } from '../core/state';
import { groundHeight, SHOPS } from './layout';
import { solid } from './material';
import { bird, drum, hammer, piston, trainCar, TRAIN_RADIUS, wing } from './models/workshops';
import type { Particles } from './particles';

/** Tours, coups et battements par seconde : tout est volontairement lent. */
const DRUM_TURNS = 0.35, HAMMER_BEATS = 0.6, PRESS_BEATS = 0.28, BIRD_LAPS = 0.09, TRAIN_LAPS = 0.07;

interface Group { root: Object3D; parts: Mesh[]; time: number; pace: number; puff: number }

/** Pièces animées des ateliers. Les bâtiments eux-mêmes font partie du village. */
export class Workshops {
  readonly root = new Object3D();
  private groups = {} as Record<WorkshopId, Group>;

  constructor(private particles: Particles) {
    const group = (id: WorkshopId, ...geo: BufferGeometry[]) => {
      const root = new Object3D(), at = SHOPS[id];
      root.position.set(at.x, groundHeight(at.x, at.z), at.z);
      root.visible = false;
      const parts = geo.map((g) => { const o = new Mesh(g, solid); o.castShadow = o.receiveShadow = true; root.add(o); return o; });
      this.root.add(root);
      this.groups[id] = { root, parts, time: Math.random() * 10, pace: 0, puff: 0 };
    };
    const flyer = bird(), feather = wing();
    group('ecorce', drum());
    group('palettes', hammer());
    group('granules', piston());
    group('nichoirs', flyer, feather, feather, flyer, feather, feather);
    group('sirop');
    group('jouets', trainCar(0), trainCar(1), trainCar(2));
    const [d] = this.groups.ecorce.parts, [k] = this.groups.palettes.parts;
    d!.position.set(-0.3, 0.45, 0.16);
    k!.position.set(-0.72, 0.78, 0.3);
  }

  sync(s: GameState): void { for (const w of WORKSHOPS) this.groups[w.id].root.visible = s.workshops[w.id] > 0; }

  /** `sawing` et `selling` : la chaîne tourne. Sans matière, les machines ralentissent puis s'arrêtent. */
  update(dt: number, sawing: boolean, selling: boolean): void {
    for (const w of WORKSHOPS) {
      const g = this.groups[w.id];
      if (!g.root.visible) continue;
      const on = w.source === 'sciage' ? sawing : w.source === 'planches' ? selling : true;
      // Oiseaux et petit train ne s'arrêtent jamais tout à fait : c'est aussi du décor.
      const rest = w.id === 'nichoirs' ? 0.7 : w.id === 'jouets' ? 0.35 : 0;
      g.pace += ((on ? 1 : rest) - g.pace) * Math.min(1, dt * 1.5);
      g.time += dt * g.pace;
      g.puff -= dt * g.pace;
      this.animate(w.id, g);
    }
  }

  private animate(id: WorkshopId, g: Group): void {
    const t = g.time, { x, y, z } = g.root.position, [a, b, c] = g.parts;
    const every = (seconds: number) => { if (g.puff > 0) return false; g.puff = seconds; return true; };
    if (id === 'ecorce') {
      a!.rotation.z = -t * DRUM_TURNS * Math.PI * 2;
      if (every(1.6)) this.particles.chips(x + 0.45, y + 0.4, z - 0.15, 2);
    } else if (id === 'palettes') {
      // Lève doucement, tape, reste un instant.
      const f = (t * HAMMER_BEATS) % 1;
      a!.rotation.z = f < 0.6 ? 0.75 * Math.sin((f / 0.6) * Math.PI * 0.5) : f < 0.75 ? 0.75 * (1 - ((f - 0.6) / 0.15) ** 2) : 0;
    } else if (id === 'granules') {
      const f = 0.5 - 0.5 * Math.cos(t * PRESS_BEATS * Math.PI * 2);
      a!.position.set(0.38, 0.54 + f * 0.26, -0.25);
      if (every(2.4)) this.particles.smoke(x + 0.4, y + 1.4, z - 0.25);
    } else if (id === 'nichoirs') {
      for (const k of [0, 1]) {
        const [body, left, right] = g.parts.slice(k * 3) as [Mesh, Mesh, Mesh];
        const lap = t * BIRD_LAPS * Math.PI * 2 * (k ? -0.8 : 1) + k * 2.2, r = 1.0 + k * 0.25;
        body.position.set(Math.cos(lap) * r - 0.1, 1.95 + k * 0.35 + Math.sin(t * 0.9 + k * 2) * 0.16, Math.sin(lap) * r);
        body.rotation.set(0, -lap + (k ? Math.PI : 0), 0);
        const flap = Math.sin(t * 13 + k) * (0.35 + 0.3 * Math.sin(t * 0.8 + k));
        for (const [o, side] of [[left, 1], [right, -1]] as const) { o.position.copy(body.position); o.rotation.set(0, body.rotation.y + (side < 0 ? Math.PI : 0), flap, 'YXZ'); }
      }
    } else if (id === 'sirop') {
      if (every(0.75)) this.particles.smoke(x - 0.1, y + 2.15, z - 0.1);
    } else {
      [a!, b!, c!].forEach((car, i) => {
        const angle = t * TRAIN_LAPS * Math.PI * 2 - i * 0.31;
        car.position.set(Math.cos(angle) * TRAIN_RADIUS, 0.045, Math.sin(angle) * TRAIN_RADIUS);
        car.rotation.y = -angle;
      });
      if (every(1.4)) this.particles.smoke(x + a!.position.x, y + 0.45, z + a!.position.z);
    }
  }
}
