import { DynamicDrawUsage, Euler, InstancedMesh, Matrix4, Object3D, Quaternion, Vector3, type BufferGeometry } from 'three';
import type { StorageId } from '../config/balance';
import type { GameState } from '../core/state';
import { CAMP, LINE } from './layout';
import { solid } from './material';
import { sawBlade } from './models/buildings';
import { beltLog, beltPlank, BELT_Y, bladesFor, fit, LOG_LENGTH, LOG_R, MACHINE_LENGTH, pileLog, pilePlank, pileTop, RACK_TIERS, rackTier, slat, slots } from './models/line';
import type { Particles } from './particles';

/** Ce que la chaîne doit montrer, lu dans la partie à chaque image. */
export interface LineStatus {
  /** Remplissage des deux stocks, de 0 à 1. Jamais tout à fait 0 si des marchandises ne font qu'y passer. */
  wood: number; planks: number;
  /** La scierie travaille. */
  sawing: boolean;
  /** Part de la capacité de sciage réellement utilisée, de 0 à 1. */
  work: number;
  /** Le dépôt est plein : plus rien ne peut sortir de la machine. */
  blocked: boolean;
}

interface Item { d: number }
/** Objet qui saute d'un point à un autre, en cloche. */
interface Hop { log: boolean; t: number; time: number; from: Vector3; to: Vector3; z: number; high: number; then?: () => void }

const HIDDEN = new Matrix4().makeScale(0, 0, 0);
const m = new Matrix4(), q = new Quaternion(), e = new Euler(), p = new Vector3(), s = new Vector3();
const put = (mesh: InstancedMesh, i: number, x: number, y: number, z: number, ry = 0, rz = 0, k = 1) => mesh.setMatrixAt(i, m.compose(p.set(x, y, z), q.setFromEuler(e.set(0, ry, rz)), s.set(k, k, k)));

/** Vitesse du tapis selon le stade de la scierie. */
const SPEED = [0.75, 0.95, 1.2, 1.45, 1.75];
const GAP = 1.5;
const SLAT_GAP = 0.22;
const IN = LINE.inTo - LINE.inFrom, OUT = LINE.outTo - LINE.outFrom;
const LOGS = 14, PLANKS = 40;

/** La chaîne de sciage : deux tas qui montrent les stocks, deux tapis et une machine. */
export class Line {
  readonly root = new Object3D();
  private piles: Record<StorageId, { mesh: InstancedMesh; tier: number; shown: number; pop: number }>;
  private slats: InstancedMesh; private logs: InstancedMesh; private planks: InstancedMesh; private blades: InstancedMesh;
  private entering: Item[] = []; private leaving: Item[] = []; private hops: Hop[] = [];
  private stage = -1;
  private speed = 0; private travel = 0; private sinceLog = GAP; private burst = 0; private spin = 0; private puff = 0;

  constructor(private particles: Particles) {
    const make = (g: BufferGeometry, n: number) => {
      const o = new InstancedMesh(g, solid, n);
      o.instanceMatrix.setUsage(DynamicDrawUsage);
      o.castShadow = o.receiveShadow = true; o.frustumCulled = false;
      for (let i = 0; i < n; i++) o.setMatrixAt(i, HIDDEN);
      this.root.add(o);
      return o;
    };
    const most = (k: StorageId) => slots(k, RACK_TIERS - 1).length;
    const pile = (k: StorageId, g: BufferGeometry, at: { x: number; z: number }) => { const mesh = make(g, most(k)); mesh.position.set(at.x, 0, at.z); return { mesh, tier: -1, shown: 0, pop: 0 }; };
    this.piles = { bois: pile('bois', pileLog(), CAMP.logPile), planches: pile('planches', pilePlank(), CAMP.plankPile) };
    this.slats = make(slat(), Math.ceil((IN + OUT) / SLAT_GAP) + 2);
    this.slats.castShadow = false;
    this.logs = make(beltLog(), LOGS);
    this.planks = make(beltPlank(), PLANKS);
    this.blades = make(sawBlade(), 3);
  }

  sync(state: GameState, stage: number): void {
    const next = state.producers.scierie > 0 ? stage : -1;
    if (next < 0) { this.entering = []; this.leaving = []; this.hops = []; this.speed = 0; }
    this.stage = next;
    for (const k of ['bois', 'planches'] as const) {
      const pile = this.piles[k], tier = rackTier(state.storage[k]);
      if (tier === pile.tier) continue;
      pile.tier = tier;
      slots(k, tier).forEach((at, i) => pile.mesh.setMatrixAt(i, k === 'planches' ? fit(at) : at));
      pile.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  private top(k: StorageId): number { const pile = this.piles[k]; return pileTop(k, pile.tier, pile.shown); }
  private hop(log: boolean, from: Vector3, to: Vector3, time: number, high: number, z = 0, then?: () => void): void {
    if (this.hops.length < 24) this.hops.push({ log, from, to, t: 0, time, high, z, then });
    else then?.();
  }

  /** Le joueur scie à la main : une bûche saute jusqu'à la lame, les planches filent vers leur tas. */
  saw(): void {
    this.burst = 1.2;
    const x = LINE.machine, y = this.stage < 0 ? 0.7 : BELT_Y + 0.9;
    this.hop(true, new Vector3(CAMP.logPile.x, this.top('bois'), LINE.z), new Vector3(x, y, LINE.z), 0.34, 0.9, 0, () => {
      this.particles.chips(x, BELT_Y, LINE.z + 0.2, 12, true);
      for (const side of [-1, 1]) this.hop(false, new Vector3(x + 0.3, y, LINE.z), new Vector3(CAMP.plankPile.x, this.top('planches'), LINE.z), 0.36, 0.8, side * 0.16, () => { this.piles.planches.pop = 1; });
    });
  }
  /** Le joueur vend : des planches quittent le tas vers la route. */
  sell(): void {
    for (const side of [-1, 0, 1]) this.hop(false, new Vector3(CAMP.plankPile.x, this.top('planches'), LINE.z), new Vector3(CAMP.truckStop.x, 0.5, CAMP.truckStop.z), 0.42 + side * 0.04, 1.1, side * 0.26);
  }

  update(dt: number, now: LineStatus): void {
    this.fillPiles(dt, now);
    this.runBelts(dt, now);
    this.moveHops(dt);
    this.draw();
  }

  private fillPiles(dt: number, now: LineStatus): void {
    for (const k of ['bois', 'planches'] as const) {
      const pile = this.piles[k], total = slotCount(k, pile.tier), fill = k === 'bois' ? now.wood : now.planks;
      const want = fill <= 0 ? 0 : Math.max(1, Math.min(total, Math.round(fill * total)));
      // Un peu d'inertie : le tas ne clignote pas quand le stock oscille autour d'une pièce.
      if (want === 0 || want === total || Math.abs(fill * total - pile.shown) > 0.8) { if (want > pile.shown) pile.pop = Math.max(pile.pop, 0.6); pile.shown = want; }
      pile.mesh.count = pile.shown;
      pile.mesh.visible = pile.shown > 0;
      pile.pop *= Math.exp(-dt * 7);
      pile.mesh.scale.y = 1 + pile.pop * 0.12;
    }
  }

  private runBelts(dt: number, now: LineStatus): void {
    this.burst -= dt;
    if (this.stage < 0) return;
    const working = now.sawing || this.burst > 0, busy = this.entering.length + this.leaving.length > 0;
    // Plein en aval : tout s'arrête, bûches comprises. Plus de bois : le tapis finit de se vider.
    const full = SPEED[this.stage]! * (0.45 + 0.55 * Math.min(1, now.work)) * (this.burst > 0 ? 2 : 1);
    const goal = now.blocked && !working ? 0 : working ? full : busy ? SPEED[0]! : 0;
    this.speed += (goal - this.speed) * Math.min(1, dt * 4);
    const step = this.speed * dt;
    this.travel += step;
    this.spin += dt * (4 + this.speed * 14) * Math.min(1, this.speed * 3);

    this.sinceLog += step;
    if (working && this.sinceLog >= GAP) {
      this.sinceLog = 0;
      const item: Item = { d: -1 };
      this.hop(true, new Vector3(CAMP.logPile.x + 0.2, this.top('bois'), LINE.z), new Vector3(LINE.inFrom + LOG_LENGTH / 2, BELT_Y + LOG_R, LINE.z), 0.4, 0.45, 0, () => { item.d = LOG_LENGTH / 2; this.entering.push(item); });
    }
    const middle = IN + MACHINE_LENGTH / 2;
    for (const i of this.entering) i.d += step;
    if (this.entering[0] && this.entering[0].d >= middle) {
      this.entering.shift();
      this.leaving.push({ d: -MACHINE_LENGTH / 2 });
      this.particles.chips(LINE.machine + 0.2, 0.05, LINE.z + 0.55, 4);
    }
    for (const i of this.leaving) i.d += step;
    if (this.leaving[0] && this.leaving[0].d >= OUT - LOG_LENGTH * 0.4) {
      const { d } = this.leaving.shift()!;
      for (const side of this.sides()) this.hop(false, new Vector3(LINE.outFrom + d, BELT_Y, LINE.z), new Vector3(CAMP.plankPile.x, this.top('planches'), LINE.z), 0.32, 0.35, side, () => { this.piles.planches.pop = 1; });
    }
    this.puff -= dt * this.speed;
    if (this.puff <= 0) { this.puff = 0.35; this.particles.smoke(LINE.machine + 0.45, BELT_Y + 1.1 + this.stage * 0.08, LINE.z - 0.3); }
  }
  private moveHops(dt: number): void {
    const landed: Hop[] = [];
    this.hops = this.hops.filter((h) => { h.t += dt / h.time; if (h.t < 1) return true; landed.push(h); return false; });
    for (const h of landed) h.then?.();
  }
  /** Position des planches côte à côte : deux, puis trois quand la scierie a plusieurs lames. */
  private sides(): readonly number[] { return this.stage >= 1 ? [-0.24, 0, 0.24] : [-0.13, 0.13]; }

  private draw(): void {
    let logs = 0, planks = 0;
    const log = (x: number, y: number, z: number, rz = 0) => { if (logs < LOGS) put(this.logs, logs++, x, y, z, 0, rz); };
    const plank = (x: number, y: number, z: number, ry = 0, rz = 0) => { if (planks < PLANKS) put(this.planks, planks++, x, y, z, ry, rz); };
    for (const i of this.entering) log(LINE.inFrom + i.d, BELT_Y + LOG_R, LINE.z);
    for (const i of this.leaving) for (const side of this.sides()) plank(LINE.outFrom + i.d, BELT_Y, LINE.z + side);
    for (const h of this.hops) {
      const k = Math.min(1, h.t), x = h.from.x + (h.to.x - h.from.x) * k, z = h.from.z + (h.to.z - h.from.z) * k;
      const y = h.from.y + (h.to.y - h.from.y) * k + Math.sin(k * Math.PI) * h.high, tilt = Math.cos(k * Math.PI) * 0.35;
      if (h.log) log(x, y, z + h.z, tilt); else plank(x, y, z + h.z, 0, tilt);
    }
    this.finish(this.logs, logs); this.finish(this.planks, planks);

    let n = 0;
    if (this.stage >= 0) for (const [from, length] of [[LINE.inFrom, IN], [LINE.outFrom, OUT]] as const) {
      for (let x = this.travel % SLAT_GAP; x < length; x += SLAT_GAP) put(this.slats, n++, from + x, BELT_Y - 0.012, LINE.z);
    }
    this.finish(this.slats, n);
    const blades = this.stage < 0 ? 0 : bladesFor(this.stage);
    for (let i = 0; i < blades; i++) put(this.blades, i, LINE.machine - 0.02, BELT_Y + 0.47, LINE.z + (i - (blades - 1) / 2) * 0.24, 0, -this.spin, 1.2);
    this.finish(this.blades, blades);
  }
  private finish(mesh: InstancedMesh, n: number): void { mesh.count = n; mesh.visible = n > 0; mesh.instanceMatrix.needsUpdate = true; }
}

const counts = new Map<string, number>();
function slotCount(k: StorageId, tier: number): number {
  const key = `${k}${tier}`;
  let n = counts.get(key);
  if (n === undefined) counts.set(key, (n = slots(k, tier).length));
  return n;
}
