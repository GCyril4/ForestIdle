import { Mesh, Object3D } from 'three';
import type { BonusId } from '../config/balance';
import { groundHeight } from './layout';
import { solid } from './material';
import { balloon, goldenMushroom, goldenSquirrel } from './models/props';
import type { Particles } from './particles';

/** Bonus à attraper. Il apparaît toujours près de ce que le joueur regarde. */
export class BonusView {
  readonly root = new Object3D();
  private meshes: Record<BonusId, Mesh>;
  active: BonusId | null = null;
  private t = 0; private cx = 0; private cz = 0; private leaving = 0; private sparkle = 0;
  x = 0; y = 0; z = 0;

  constructor(private particles: Particles) {
    const make = (g: ReturnType<typeof balloon>) => { const o = new Mesh(g, solid); o.castShadow = true; o.visible = false; this.root.add(o); return o; };
    this.meshes = { ecureuil: make(goldenSquirrel()), champignon: make(goldenMushroom()), montgolfiere: make(balloon()) };
  }
  spawn(id: BonusId, x: number, z: number): void {
    for (const o of Object.values(this.meshes)) o.visible = false;
    this.active = id; this.t = 0; this.leaving = 0; this.cx = x; this.cz = z;
    this.meshes[id].visible = true;
  }
  end(): void { if (this.active) this.leaving = Math.max(this.leaving, 0.001); }
  clear(): void { if (this.active) this.meshes[this.active].visible = false; this.active = null; }

  update(dt: number): void {
    if (!this.active) return;
    this.t += dt;
    if (this.leaving > 0) { this.leaving += dt * 3; if (this.leaving >= 1) { this.clear(); return; } }
    const mesh = this.meshes[this.active], t = this.t;
    const appear = Math.min(1, 1 - Math.exp(-t * 7) * Math.cos(t * 14)) * (1 - this.leaving);
    const D = Math.SQRT1_2;
    let u = 0, v = 0, lift = 0, scale = 1.35;
    if (this.active === 'ecureuil') {
      // Traverse la vue en petits bonds, avec des arrêts.
      const run = t * 0.85 - Math.sin(t * 1.7) * 0.42;
      u = Math.sin(run * 0.8) * 5.2; v = 1.4 + Math.sin(run * 1.3) * 2.2;
      const du = Math.cos(run * 0.8), dv = Math.cos(run * 1.3) * 0.9;
      const fast = 0.85 - Math.cos(t * 1.7) * 0.71;
      lift = Math.abs(Math.sin(t * 11)) * 0.32 * Math.min(1, Math.max(0, fast));
      mesh.rotation.y = Math.atan2((du + dv) * D, (dv - du) * D);
    } else if (this.active === 'champignon') {
      u = 2.4; v = 2.6; scale = 1.5 + Math.sin(t * 5) * 0.06;
      mesh.rotation.y = Math.sin(t * 2) * 0.2;
    } else {
      u = -6 + t * 0.85; v = -1.5; lift = 5.2 + Math.sin(t * 1.2) * 0.35; scale = 1.1;
      mesh.rotation.y = t * 0.25;
      if (this.leaving > 0) lift += this.leaving * 4;
    }
    this.x = this.cx + (u + v) * D; this.z = this.cz + (v - u) * D;
    this.y = groundHeight(this.x, this.z) + lift;
    mesh.position.set(this.x, this.y, this.z);
    mesh.scale.setScalar(Math.max(0.001, scale * appear));
    this.sparkle -= dt;
    if (this.sparkle <= 0 && !this.leaving) { this.sparkle = 0.28; this.particles.spark(this.x, this.y + 0.5, this.z, 1, undefined, 0.45); }
  }
}
