import { DynamicDrawUsage, Euler, InstancedMesh, Matrix4, Object3D, Quaternion, Vector3 } from 'three';
import type { ZoneId } from '../config/balance';
import type { GameState } from '../core/state';
import type { Forest, TreeView } from './forest';
import { uv } from './palette';
import { CAMP, groundHeight, ZONE_CENTER, type Spot } from './layout';
import { solid } from './material';
import { apprenticeBody, armsModel, carriedLogModel, HIP, legModel, lumberjackBody, SHOULDER } from './models/people';
import type { Particles } from './particles';

const MAX_EACH = 9;
const CAP = MAX_EACH * 2;
const HIDDEN = new Matrix4().makeScale(0, 0, 0);

interface Worker {
  kind: 0 | 1; slot: number; zone: ZoneId; tree: TreeView | null;
  x: number; z: number; angle: number;
  mode: 'walk' | 'chop' | 'carry' | 'wait'; t: number; hits: number; step: number; size: number; speed: number;
}

/** Dans la clairière, on passe à gauche des ateliers, pas au travers. v : ligne qui sépare les arbres du camp. */
const GATE = { u: -5.3, v: 0.9 };
const vOf = (s: Spot) => (s.x + s.z) * Math.SQRT1_2;

/** Nombre d'ouvriers visibles pour un effectif donné. */
export const visibleWorkers = (n: number): number => (n <= 4 ? n : Math.min(MAX_EACH, 4 + Math.floor((n - 2) / 6)));

const root = new Matrix4(), part = new Matrix4(), out = new Matrix4(), q = new Quaternion(), e = new Euler(), p = new Vector3(), s = new Vector3();

export class Workers {
  readonly root = new Object3D();
  private list: Worker[] = [];
  private bodies: [InstancedMesh, InstancedMesh];
  private legs: InstancedMesh; private arms: InstancedMesh; private logs: InstancedMesh;
  private used = new Set<TreeView>();

  constructor(private forest: Forest, private particles: Particles) {
    const make = (g: ReturnType<typeof legModel>, n: number) => {
      const o = new InstancedMesh(g, solid, n);
      o.instanceMatrix.setUsage(DynamicDrawUsage); o.castShadow = true; o.frustumCulled = false;
      for (let i = 0; i < n; i++) o.setMatrixAt(i, HIDDEN);
      this.root.add(o);
      return o;
    };
    this.bodies = [make(apprenticeBody(), MAX_EACH), make(lumberjackBody(), MAX_EACH)];
    this.legs = make(legModel(), CAP * 2);
    this.arms = make(armsModel(), CAP);
    this.logs = make(carriedLogModel(), CAP);
  }

  sync(state: GameState): void {
    ([['apprenti', 0], ['bucheron', 1]] as const).forEach(([id, kind]) => {
      const want = visibleWorkers(state.producers[id]);
      const mine = this.list.filter((w) => w.kind === kind);
      for (const w of mine.slice(want)) { if (w.tree) this.used.delete(w.tree); this.list.splice(this.list.indexOf(w), 1); }
      for (let i = mine.length; i < want; i++) {
        // Ils arrivent devant la chaîne de sciage : personne ne traverse les tapis.
        const spawn = { x: CAMP.logPile.x + 0.8, z: CAMP.logPile.z + 1.2 };
        this.list.push({ kind, slot: i, zone: 'clairiere', tree: null, x: spawn.x + 1 + Math.random(), z: spawn.z + 1.5 + Math.random(), angle: 0, mode: 'wait', t: 0.4 + i * 0.1, hits: 0, step: Math.random() * 6, size: 0, speed: 0.9 + Math.random() * 0.25 });
      }
      // Les apprentis restent surtout au camp, les bûcherons se répartissent dans les zones.
      this.list.filter((w) => w.kind === kind).forEach((w, i) => {
        w.slot = i;
        const zone = state.zones[(kind ? i : Math.max(0, i - 2)) % state.zones.length]!;
        if (zone !== w.zone) { w.zone = zone; if (w.tree) this.used.delete(w.tree); w.tree = null; w.mode = 'wait'; w.t = 0.6 + i * 0.12; w.size = 0; const d = this.dropPoint(w); w.x = d.x; w.z = d.z; }
      });
    });
  }

  private pick(w: Worker): TreeView | null {
    const options = this.forest.work[w.zone].filter((t) => !this.used.has(t) && t.visible && t.growth >= 1 && !t.falling);
    if (!options.length) return null;
    return options[Math.floor(Math.random() * options.length)]!;
  }
  private dropPoint(w: Worker): Spot {
    if (w.zone === 'clairiere') return { x: CAMP.logPile.x + 1.7 + (w.slot % 3) * 0.5, z: CAMP.logPile.z + 2.7 + (w.slot % 2) * 0.4 };
    const c = ZONE_CENTER[w.zone], d = Math.hypot(c.x, c.z);
    return { x: c.x - (c.x / d) * (3.6 + (w.slot % 3) * 0.4), z: c.z - (c.z / d) * (3.6 + (w.slot % 2) * 0.5) };
  }
  private walk(w: Worker, goal: Spot, stop: number, dt: number): boolean {
    let to = goal;
    const up = vOf(goal) < GATE.v;
    if (w.zone === 'clairiere' && vOf(w) < GATE.v !== up) { const [x, z] = uv(GATE.u + (w.slot % 4) * 0.2, GATE.v + (up ? -0.5 : 0.5)); to = { x, z }; }
    const dx = to.x - w.x, dz = to.z - w.z, d = Math.hypot(dx, dz);
    if (to === goal && d <= stop) return true;
    if (d < 0.01) return false;
    const v = Math.min(to === goal ? d - stop + 0.01 : d, dt * 1.75 * w.speed * (w.mode === 'carry' ? 0.82 : 1));
    w.x += (dx / d) * v; w.z += (dz / d) * v;
    w.step += dt * 10 * w.speed;
    this.turn(w, Math.atan2(dx, dz), dt);
    return false;
  }
  private turn(w: Worker, to: number, dt: number): void {
    const diff = Math.atan2(Math.sin(to - w.angle), Math.cos(to - w.angle));
    w.angle += diff * Math.min(1, dt * 9);
  }

  update(dt: number, boost: number): void {
    dt *= boost;
    this.bodies.forEach((b) => { for (let i = 0; i < MAX_EACH; i++) b.setMatrixAt(i, HIDDEN); });
    this.list.forEach((w, i) => {
      w.size += (1 - w.size) * Math.min(1, dt * 7);
      let swing = 0.35, moving = false;
      if (w.mode === 'wait') {
        w.t -= dt;
        if (w.t <= 0) { w.tree = this.pick(w); if (w.tree) { this.used.add(w.tree); w.mode = 'walk'; } else w.t = 0.8; }
      } else if (w.mode === 'walk') {
        moving = true;
        if (this.walk(w, w.tree!, 0.95 * (w.tree!.species === 'sequoia' ? 1.35 : 1), dt)) { w.mode = 'chop'; w.t = 0; w.hits = w.kind ? 4 : 6; }
      } else if (w.mode === 'chop') {
        const tree = w.tree!;
        this.turn(w, Math.atan2(tree.x - w.x, tree.z - w.z), dt);
        const before = w.t;
        w.t += dt / 0.85;
        const f = w.t % 1;
        // Lève lentement, frappe vite.
        swing = f < 0.62 ? 0.35 - (f / 0.62) * 1.75 : -1.4 + ((f - 0.62) / 0.38) ** 2 * 1.95;
        if (Math.floor(w.t) > Math.floor(before)) {
          const dir = Math.atan2(tree.x - w.x, tree.z - w.z);
          this.particles.chips(tree.x - Math.sin(dir) * 0.25, tree.y, tree.z - Math.cos(dir) * 0.25, 3);
          if (--w.hits <= 0) {
            tree.fell(dir + (Math.random() - 0.5));
            tree.setGrowth(0);
            regrow.push({ tree, t: 9 + Math.random() * 5 });
            this.used.delete(tree);
            w.tree = null; w.mode = 'carry'; w.t = 0;
          } else tree.hit(dir, 0.8);
        }
      } else {
        w.t += dt;
        moving = w.t > 1;
        if (w.t > 1 && this.walk(w, this.dropPoint(w), 0.3, dt)) {
          w.mode = 'wait'; w.t = 0.35;
          this.particles.dust(w.x, 0, w.z, 2, 0.4);
        }
      }
      this.pose(w, i, swing, moving);
    });
    for (let i = this.list.length; i < CAP; i++) { this.arms.setMatrixAt(i, HIDDEN); this.logs.setMatrixAt(i, HIDDEN); this.legs.setMatrixAt(i * 2, HIDDEN); this.legs.setMatrixAt(i * 2 + 1, HIDDEN); }
    for (const o of [...this.bodies, this.legs, this.arms, this.logs]) { o.instanceMatrix.needsUpdate = true; o.visible = this.list.length > 0; }

    for (let i = regrow.length - 1; i >= 0; i--) {
      const r = regrow[i]!;
      r.t -= dt;
      r.tree.setGrowth(r.t <= 0 ? 1 : Math.max(0.05, Math.min(0.95, 1 - r.t / 11)));
      if (r.t <= 0) regrow.splice(i, 1);
    }
  }

  private pose(w: Worker, i: number, swing: number, moving: boolean): void {
    const bob = moving ? Math.abs(Math.sin(w.step)) * 0.05 : 0;
    const k = w.size * (w.kind ? 1.12 : 0.98);
    root.compose(p.set(w.x, groundHeight(w.x, w.z) + bob, w.z), q.setFromEuler(e.set(0, w.angle, moving ? Math.sin(w.step) * 0.05 : 0)), s.set(k, k, k));
    this.bodies[w.kind].setMatrixAt(w.slot, root);
    const at = (x: number, y: number, z: number, rx: number, rz = 0) => out.multiplyMatrices(root, part.compose(p.set(x, y, z), q.setFromEuler(e.set(rx, 0, rz)), s.set(1, 1, 1)));
    const stride = moving ? Math.sin(w.step) * 0.75 : 0;
    this.legs.setMatrixAt(i * 2, at(-0.1, HIP, 0, stride));
    this.legs.setMatrixAt(i * 2 + 1, at(0.1, HIP, 0, -stride));
    const carrying = w.mode === 'carry' && w.t > 0.9;
    this.arms.setMatrixAt(i, at(0, SHOULDER, 0.02, carrying ? -0.7 : w.mode === 'chop' ? swing : 0.45 + stride * 0.15));
    this.logs.setMatrixAt(i, carrying ? at(-0.25, SHOULDER + 0.17, -0.05, 0.08) : HIDDEN);
  }
}
/** Arbres de travail en train de repousser (animation seulement). */
const regrow: { tree: TreeView; t: number }[] = [];
