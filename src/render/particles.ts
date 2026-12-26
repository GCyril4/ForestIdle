import { BufferGeometry, Color, DynamicDrawUsage, InstancedMesh, Matrix4, Object3D, Quaternion, Vector3, Euler } from 'three';
import { Model } from './geo';
import { solid } from './material';
import { C } from './palette';

interface Particle {
  alive: boolean; x: number; y: number; z: number; vx: number; vy: number; vz: number;
  rx: number; ry: number; spin: number; size: number; life: number; age: number;
  gravity: number; drag: number; floor: number; grow: number;
}

const m = new Matrix4(), q = new Quaternion(), e = new Euler(), p = new Vector3(), s = new Vector3(), c = new Color();
const HIDDEN = new Matrix4().makeScale(0, 0, 0);

class Pool {
  readonly mesh: InstancedMesh;
  private list: Particle[];
  private next = 0;
  private live = 0;
  constructor(geometry: BufferGeometry, size: number, shadow: boolean) {
    this.mesh = new InstancedMesh(geometry, solid, size);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = shadow;
    this.list = Array.from({ length: size }, () => ({ alive: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, spin: 0, size: 0, life: 1, age: 0, gravity: 0, drag: 0, floor: 0, grow: 0 }));
    for (let i = 0; i < size; i++) { this.mesh.setMatrixAt(i, HIDDEN); this.mesh.setColorAt(i, c.set(0xffffff)); }
  }
  spawn(o: Omit<Particle, 'alive' | 'age'>, color: number): void {
    const i = this.next;
    this.next = (this.next + 1) % this.list.length;
    const t = this.list[i]!;
    if (!t.alive) this.live++;
    Object.assign(t, o, { alive: true, age: 0 });
    this.mesh.setColorAt(i, c.set(color));
    this.mesh.instanceColor!.needsUpdate = true;
  }
  update(dt: number): void {
    this.mesh.visible = this.live > 0;
    if (!this.live) return;
    this.list.forEach((t, i) => {
      if (!t.alive) return;
      t.age += dt;
      if (t.age >= t.life) { t.alive = false; this.live--; this.mesh.setMatrixAt(i, HIDDEN); return; }
      const k = Math.exp(-t.drag * dt);
      t.vx *= k; t.vz *= k; t.vy = t.vy * k - t.gravity * dt;
      t.x += t.vx * dt; t.y += t.vy * dt; t.z += t.vz * dt;
      if (t.gravity > 0 && t.y < t.floor) { t.y = t.floor; t.vy *= -0.35; t.vx *= 0.6; t.vz *= 0.6; t.spin *= 0.5; }
      t.rx += t.spin * dt; t.ry += t.spin * 0.7 * dt;
      const u = t.age / t.life;
      // Croissance négative : la bouffée se dissipe dès le départ.
      const fade = t.grow < 0 ? 1 - u * u : u > 0.65 ? (1 - u) / 0.35 : 1;
      const size = t.size * (1 + t.grow * u) * Math.min(1, u * 12) * fade;
      m.compose(p.set(t.x, t.y, t.z), q.setFromEuler(e.set(t.rx, t.ry, 0)), s.set(size, size, size));
      this.mesh.setMatrixAt(i, m);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

const r = (a: number, b: number) => a + Math.random() * (b - a);

export class Particles {
  readonly root = new Object3D();
  private bits = new Pool(new Model().box(1, 0.35, 0.7, 0xffffff, { y: -0.17, vary: 0 }).build(), 260, false);
  private puffs = new Pool(new Model().ico(1, 0xffffff, { vary: 0.02 }).build(), 90, false);
  private logs = new Pool(new Model().log(0.13, 0.7, C.bark, C.woodCut).build(), 24, true);

  constructor() { this.root.add(this.bits.mesh, this.puffs.mesh, this.logs.mesh); }

  update(dt: number): void { this.bits.update(dt); this.puffs.update(dt); this.logs.update(dt); }

  /** Copeaux projetés par la hache. */
  chips(x: number, y: number, z: number, n: number, big = false): void {
    for (let i = 0; i < n; i++) {
      const a = r(0, Math.PI * 2), v = r(1.2, big ? 4.2 : 3);
      this.bits.spawn({ x, y: y + r(0.4, 0.8), z, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: r(2, big ? 5.5 : 4), rx: r(0, 6), ry: r(0, 6), spin: r(6, 16), size: r(0.08, big ? 0.2 : 0.15), life: r(0.6, 1.1), gravity: 13, drag: 0.6, floor: y + 0.04, grow: 0 },
        Math.random() < 0.6 ? C.woodCut : C.wood);
    }
  }
  leaves(x: number, y: number, z: number, n: number, colors: readonly number[], spread = 1): void {
    for (let i = 0; i < n; i++) {
      const a = r(0, Math.PI * 2), v = r(0.2, 1.6) * spread;
      this.bits.spawn({ x: x + Math.cos(a) * r(0, 0.9) * spread, y: y + r(-0.4, 0.8), z: z + Math.sin(a) * r(0, 0.9) * spread, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: r(0, 1.6), rx: r(0, 6), ry: r(0, 6), spin: r(2, 7), size: r(0.1, 0.19), life: r(1, 2), gravity: 2.4, drag: 1.4, floor: 0.04, grow: 0 },
        colors[Math.floor(Math.random() * colors.length)]!);
    }
  }
  dust(x: number, y: number, z: number, n: number, radius = 0.6, color = 0xf4ecd2): void {
    for (let i = 0; i < n; i++) {
      const a = r(0, Math.PI * 2);
      this.puffs.spawn({ x: x + Math.cos(a) * radius * 0.5, y: y + 0.12, z: z + Math.sin(a) * radius * 0.5, vx: Math.cos(a) * r(0.8, 2) * radius, vz: Math.sin(a) * r(0.8, 2) * radius, vy: r(0.3, 1), rx: r(0, 6), ry: r(0, 6), spin: r(-1, 1), size: r(0.09, 0.2) * Math.min(1.3, 0.6 + radius * 0.5), life: r(0.45, 0.85), gravity: 0, drag: 2.2, floor: 0, grow: -0.35 }, color);
    }
  }
  smoke(x: number, y: number, z: number, dark = false): void {
    this.puffs.spawn({ x, y, z, vx: r(0.15, 0.4), vz: r(-0.35, -0.1), vy: r(0.8, 1.15), rx: r(0, 6), ry: r(0, 6), spin: r(-0.6, 0.6), size: r(0.13, 0.2), life: r(2, 3.1), gravity: 0, drag: 0.12, floor: 0, grow: 1.6 }, dark ? 0xc9c2bb : 0xf7f2ea);
  }
  spark(x: number, y: number, z: number, n: number, colors: readonly number[] = [C.gold, C.yellow, C.white], power = 1): void {
    for (let i = 0; i < n; i++) {
      const a = r(0, Math.PI * 2), v = r(1, 3.4) * power;
      this.bits.spawn({ x, y, z, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: r(2, 6) * power, rx: r(0, 6), ry: r(0, 6), spin: r(8, 18), size: r(0.1, 0.18), life: r(0.7, 1.4), gravity: 8, drag: 0.9, floor: 0.04, grow: 0 }, colors[i % colors.length]!);
    }
  }
  dropLogs(x: number, y: number, z: number, n: number): void {
    for (let i = 0; i < n; i++) {
      const a = r(0, Math.PI * 2), v = r(0.6, 1.6);
      this.logs.spawn({ x, y: y + 0.3, z, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: r(3, 4.6), rx: 0, ry: r(0, 6), spin: r(-3, 3), size: 1, life: r(1.1, 1.5), gravity: 12, drag: 0.4, floor: y + 0.13, grow: 0 }, 0xffffff);
    }
  }
}
