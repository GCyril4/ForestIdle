import { Mesh, Object3D } from 'three';
import type { StationId } from '../config/balance';
import { CAMP } from './layout';
import { solid } from './material';
import { consoleModel, operatorBody } from './models/people';
import type { Particles } from './particles';

const IDS = ['scierie', 'camion'] as const;

/** Les deux opérateurs, debout à leur poste : ils font face à leur machine et la surveillent. */
export class Operators {
  readonly root = new Object3D();
  private list = {} as Record<StationId, { body: Mesh; desk?: Mesh; size: number; hired: boolean }>;
  private time = 0;

  constructor(private particles: Particles) {
    const mesh = (g: ReturnType<typeof consoleModel>) => { const o = new Mesh(g, solid); o.castShadow = o.receiveShadow = true; o.visible = false; this.root.add(o); return o; };
    for (const id of IDS) this.list[id] = { body: mesh(operatorBody(id)), desk: id === 'scierie' ? mesh(consoleModel()) : undefined, size: 0, hired: false };
  }

  /** `mechanical` : la scierie a dépassé la scie à bras, où ce sont deux scieurs qui travaillent. */
  sync(hired: Record<StationId, boolean>, sawmill: number, animate: boolean): void {
    for (const id of IDS) {
      const o = this.list[id], shown = hired[id] && (id === 'camion' || sawmill >= 2);
      const at = id === 'camion' ? CAMP.dockOperator : CAMP.sawOperator[sawmill >= 5 ? 1 : 0];
      o.body.position.set(at.x, 0.09, at.z);
      o.desk?.position.set(at.x, 0.08, at.z - 0.55);
      if (shown && !o.hired) {
        o.size = animate ? 0 : 1;
        if (animate) this.particles.spark(at.x, 1, at.z, 14);
      }
      o.hired = shown;
      o.body.visible = shown;
      if (o.desk) o.desk.visible = shown;
    }
  }

  update(dt: number, busy: Record<StationId, boolean>): void {
    this.time += dt;
    for (const id of IDS) {
      const o = this.list[id];
      if (!o.hired) continue;
      o.size += (1 - o.size) * Math.min(1, dt * 7);
      // Au travail, il hoche la tête et bouge un peu ; sinon il respire.
      const pace = busy[id] ? 2.6 : 1.3, breath = Math.sin(this.time * pace + (id === 'camion' ? 1.7 : 0));
      const k = o.size * 1.12;
      o.body.scale.set(k, k * (1 + breath * (busy[id] ? 0.022 : 0.012)), k);
      // Le scieur fait face à sa machine (-z), le logisticien se tourne vers le camion (+x).
      o.body.rotation.y = (id === 'camion' ? Math.PI * 0.42 : Math.PI + 0.35) + Math.sin(this.time * 0.55) * 0.22;
      o.desk?.scale.setScalar(o.size);
    }
  }
}
