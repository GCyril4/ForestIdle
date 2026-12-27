import { Color, DynamicDrawUsage, Euler, InstancedMesh, Matrix4, Object3D, Quaternion, Vector3 } from 'three';
import { SPECIES, type SpeciesId, type ZoneDef, type ZoneId } from '../config/balance';
import type { GameState } from '../core/state';
import { biome, snowCap } from './biome';
import { seeded } from './geo';
import { distanceTo, edgeOf, groundHeight, HALF, RIVER, STREETS, streetDistance, TREE_SPOTS, WORK_SPOTS, zoneAt, ZONE_CENTER, type Spot, type StreetId } from './layout';
import { solid } from './material';
import { bareTreeModel, driftModel, flowerModel, rockModel, snowyFirModel, sproutModel, stumpModel, TREE_HEIGHT, TREE_MODELS, tuftModel, wildFirModel, wildLeafModel } from './models/trees';
import { C } from './palette';
import type { Particles } from './particles';

export const LEAVES: Record<SpeciesId, readonly number[]> = {
  bouleau: [C.birch, C.birch2, 0xe0d25c], sapin: [C.fir, C.fir2], chene: [C.oak, C.oak2, 0x8fb84a], erable: [C.maple, C.maple2, C.maple3], sequoia: [C.sequoia, C.sequoia2],
  epicea: [0x4a9a84, 0xf2f6f8], meleze: [0xf0b343, 0xe39a35, 0xf6cf6e], pin: [0x74b3a0, 0xe3eef0], argente: [0x9db4e0, 0xb7c8ee], cedre: [0x5d93ba, 0xf2f6f8],
};
/** Souche plus large pour les géants. */
const GIRTH: Partial<Record<SpeciesId, number>> = { sequoia: 1.9, chene: 1.35, cedre: 1.7 };
const m = new Matrix4(), q = new Quaternion(), q2 = new Quaternion(), e = new Euler(), p = new Vector3(), s = new Vector3(), axis = new Vector3(), col = new Color();
const HIDDEN = new Matrix4().makeScale(0, 0, 0);

/** Un arbre à l'écran : l'état vient du jeu, l'animation est purement visuelle. */
export class TreeView {
  /** Croissance affichée : 0 souche, 1 adulte. */
  growth = 1;
  private size = 0;
  private speed = 0;
  private shake = 0;
  private shakeDir = 0;
  private fall = -1;
  private fallDir = 0;
  private landed = false;
  awake = true;
  visible = true;
  delay = 0;
  readonly y: number;

  constructor(readonly species: SpeciesId, readonly x: number, readonly z: number, readonly index: number, readonly stump: number, private readonly rot: number, readonly scale: number) {
    this.y = groundHeight(x, z);
  }
  get height(): number { return TREE_HEIGHT[this.species] * this.scale * Math.max(0.16, this.size); }
  get falling(): boolean { return this.fall >= 0; }

  hit(dir: number, strength = 1): void { this.shake = Math.min(1.4, 0.7 * strength + this.shake * 0.4); this.shakeDir = dir; this.awake = true; }
  fell(dir: number): void { this.fall = 0; this.fallDir = dir; this.landed = false; this.awake = true; }
  setGrowth(g: number): void { if (g !== this.growth) { this.growth = g; this.awake = true; } }
  pop(delay = 0): void { this.size = 0; this.speed = 0; this.delay = delay; this.awake = true; }

  /** Renvoie vrai si l'arbre vient de toucher le sol. */
  update(dt: number, mesh: InstancedMesh, stumps: InstancedMesh, sprouts: InstancedMesh, time: number): boolean {
    let touched = false;
    if (this.delay > 0) { this.delay -= dt; if (this.delay > 0) { this.hide(mesh, stumps, sprouts); return false; } }
    if (!this.visible) { this.hide(mesh, stumps, sprouts); this.awake = false; return false; }

    // Chute : accélère, rebondit un peu, puis disparaît.
    if (this.fall >= 0) {
      this.fall += dt;
      const t = Math.min(1, this.fall / 0.85);
      let angle = t ** 2.6 * 1.5;
      if (t >= 1) {
        const b = this.fall - 0.85;
        angle = 1.5 - Math.abs(Math.sin(b * 11)) * 0.09 * Math.max(0, 1 - b * 3);
        if (!this.landed) { this.landed = true; touched = true; }
      }
      const gone = Math.max(0, Math.min(1, (this.fall - 1.15) / 0.3));
      const k = this.scale * (1 - gone);
      q.setFromAxisAngle(axis.set(Math.cos(this.fallDir), 0, -Math.sin(this.fallDir)), angle).multiply(q2.setFromEuler(e.set(0, this.rot, 0)));
      m.compose(p.set(this.x, this.y + 0.1, this.z), q, s.set(k, k, k));
      mesh.setMatrixAt(this.index, m);
      if (this.fall > 1.45) { this.fall = -1; this.size = 0; this.speed = 0; }
      this.placeStump(stumps, 1);
      sprouts.setMatrixAt(this.stump, HIDDEN);
      return touched;
    }

    const adult = this.growth >= 1;
    const wanted = adult ? 1 : this.growth < 0.4 ? 0 : 0.28 + (this.growth - 0.4) * 0.85;
    // Ressort : la pousse « saute » à chaque étape.
    this.speed += (wanted - this.size) * 130 * dt;
    this.speed *= Math.exp(-dt * 11);
    this.size += this.speed * dt;
    this.shake *= Math.exp(-dt * 6.5);
    const lean = Math.sin(time * 34) * this.shake * 0.1 + this.shake * 0.05;
    const k = Math.max(0, this.size) * this.scale;
    if (k > 0.01) {
      q.setFromAxisAngle(axis.set(Math.cos(this.shakeDir), 0, -Math.sin(this.shakeDir)), lean).multiply(q2.setFromEuler(e.set(0, this.rot, 0)));
      m.compose(p.set(this.x, this.y, this.z), q, s.set(k, k * (1 + this.shake * 0.04), k));
      mesh.setMatrixAt(this.index, m);
    } else mesh.setMatrixAt(this.index, HIDDEN);

    this.placeStump(stumps, adult ? 0 : this.growth < 0.45 ? 1 : Math.max(0, 1 - (this.growth - 0.45) * 5));
    const sprout = !adult && this.growth > 0.03 && this.growth < 0.44 ? 0.7 + this.growth * 2.2 : 0;
    if (sprout > 0) {
      const wobble = 1 + this.shake * 0.35 * Math.sin(time * 30);
      m.compose(p.set(this.x + 0.3, this.y + 0.02, this.z + 0.3), q.setFromEuler(e.set(0, this.rot, 0)), s.set(sprout, sprout * wobble, sprout));
      sprouts.setMatrixAt(this.stump, m);
    } else sprouts.setMatrixAt(this.stump, HIDDEN);

    if (this.shake < 0.004 && Math.abs(this.speed) < 0.002 && Math.abs(wanted - this.size) < 0.002) this.awake = false;
    return false;
  }
  private placeStump(stumps: InstancedMesh, k: number): void {
    if (k <= 0) { stumps.setMatrixAt(this.stump, HIDDEN); return; }
    const w = k * this.scale * (GIRTH[this.species] ?? 1);
    m.compose(p.set(this.x, this.y - (1 - k) * 0.3, this.z), q.setFromEuler(e.set(0, this.rot, 0)), s.set(w, k, w));
    stumps.setMatrixAt(this.stump, m);
  }
  private hide(mesh: InstancedMesh, stumps: InstancedMesh, sprouts: InstancedMesh): void {
    mesh.setMatrixAt(this.index, HIDDEN); stumps.setMatrixAt(this.stump, HIDDEN); sprouts.setMatrixAt(this.stump, HIDDEN);
  }
}

interface Wild { x: number; y: number; z: number; rot: number; size: number; zone: ZoneId | null; kind: 0 | 1; index: number; k: number; gone: boolean; delay: number }

export class Forest {
  readonly root = new Object3D();
  readonly trees = {} as Record<ZoneId, TreeView[]>;
  readonly work = {} as Record<ZoneId, TreeView[]>;
  /** Un arbre par zone réservé à l'abatteuse. */
  readonly harvest = {} as Record<ZoneId, TreeView>;
  private all: TreeView[] = [];
  private meshes = {} as Record<SpeciesId, InstancedMesh>;
  private stumps: InstancedMesh;
  private sprouts: InstancedMesh;
  private wild: Wild[] = [];
  private wildMeshes: InstancedMesh[] = [];
  private wildAwake = true;
  private unlocked = new Set<ZoneId>();
  onLand: (tree: TreeView) => void = () => {};

  constructor(private particles: Particles, private zones: readonly ZoneDef[], blockers: readonly (Spot & { r: number })[]) {
    const rnd = seeded(21);
    const counters = {} as Record<SpeciesId, number>;
    let stump = 0;
    const make = (species: SpeciesId, spot: Spot): TreeView => {
      const index = (counters[species] = (counters[species] ?? -1) + 1);
      const t = new TreeView(species, spot.x, spot.z, index, stump++, rnd() * 6.28, 0.88 + rnd() * 0.24);
      this.all.push(t);
      return t;
    };
    for (const z of zones) {
      this.trees[z.id] = TREE_SPOTS[z.id].slice(0, z.trees).map((sp) => make(z.species, sp));
      this.work[z.id] = WORK_SPOTS[z.id].map((sp) => make(z.species, sp));
      this.harvest[z.id] = make(z.species, { x: ZONE_CENTER[z.id].x, z: ZONE_CENTER[z.id].z });
    }
    for (const id of Object.keys(SPECIES) as SpeciesId[]) {
      if (counters[id] === undefined) continue;
      const mesh = new InstancedMesh(TREE_MODELS[id](), solid, counters[id] + 1);
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      for (let i = 0; i < mesh.count; i++) { mesh.setMatrixAt(i, HIDDEN); mesh.setColorAt(i, col.setHSL(0.13, 0.25, 0.9 + rnd() * 0.1)); }
      this.meshes[id] = mesh;
      this.root.add(mesh);
    }
    this.stumps = new InstancedMesh(biome.snow ? snowCap(stumpModel()) : stumpModel(), solid, stump);
    this.sprouts = new InstancedMesh(sproutModel(), solid, stump);
    for (const mesh of [this.stumps, this.sprouts]) {
      mesh.instanceMatrix.setUsage(DynamicDrawUsage); mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true; this.root.add(mesh);
      for (let i = 0; i < stump; i++) mesh.setMatrixAt(i, HIDDEN);
    }
    this.growWild(rnd, blockers);
    this.scatter(rnd, blockers);
  }

  /** Forêt sauvage : dense partout où il n'y a pas de clairière. */
  private growWild(rnd: () => number, blockers: readonly (Spot & { r: number })[]): void {
    const lists: Wild[][] = [[], []];
    const taken: Wild[] = [];
    for (let i = 0; i < 9000 && taken.length < 430; i++) {
      const x = (rnd() * 2 - 1) * (HALF - 1), z = (rnd() * 2 - 1) * (HALF - 1);
      const k = HALF - 7;
      if (Math.abs(x) > k && Math.abs(z) > k && Math.hypot(Math.abs(x) - k, Math.abs(z) - k) > 5.8) continue;
      const { id, d } = zoneAt(x, z);
      if (id === 'clairiere' && d < 0.5) continue;
      const y = groundHeight(x, z);
      if (y > 3.4 || distanceTo({ x, z }, RIVER) < 2.1) continue;
      // Les chemins des zones s'ouvrent avec elles ; les autres sont dégagés dès le départ.
      const path = (Object.keys(STREETS) as StreetId[]).find((s) => edgeOf({ x, z }, s) < 0.95);
      if (path && !(path in ZONE_CENTER)) continue;
      if (blockers.some((b) => Math.hypot(b.x - x, b.z - z) < b.r)) continue;
      const gap = d < 0 ? 1.75 : 1.5;
      if (taken.some((o) => (o.x - x) ** 2 + (o.z - z) ** 2 < gap * gap)) continue;
      let zone: ZoneId | null = id !== 'clairiere' && d < 1.5 ? id : null;
      if (path) zone = path as ZoneId;
      const kind = rnd() < (biome.snow ? 0.14 : id === 'chenaie' || id === 'erabliere' ? 0.6 : 0.2) ? 1 : 0;
      const w: Wild = { x, y: y - 0.05, z, rot: rnd() * 6.28, size: 0.72 + rnd() * 0.62, zone, kind, index: lists[kind]!.length, k: 1, gone: false, delay: 0 };
      lists[kind]!.push(w); taken.push(w);
    }
    this.wild = taken;
    (biome.snow ? [snowyFirModel(), bareTreeModel()] : [wildFirModel(), wildLeafModel()]).forEach((g, i) => {
      const mesh = new InstancedMesh(g, solid, Math.max(1, lists[i]!.length));
      mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;
      lists[i]!.forEach((_, n) => mesh.setColorAt(n, col.setHSL(0.2 + rnd() * 0.08, 0.35, 0.8 + rnd() * 0.18)));
      this.wildMeshes.push(mesh); this.root.add(mesh);
    });
  }

  private scatter(rnd: () => number, blockers: readonly (Spot & { r: number })[]): void {
    const frost = biome.snow;
    const groups: { mesh: InstancedMesh; n: number; ok: (d: number, x: number, z: number) => boolean; min: number; max: number; tint: () => Color }[] = [
      { mesh: new InstancedMesh(tuftModel(), solid, frost ? 70 : 230), n: frost ? 70 : 230, ok: (d) => d < 1.2, min: 0.7, max: 1.35, tint: () => (frost ? col.setHSL(0.12, 0.35, 0.85 + rnd() * 0.12) : col.setHSL(0.22, 0.4, 0.75 + rnd() * 0.2)) },
      frost ? { mesh: new InstancedMesh(driftModel(), solid, 60), n: 60, ok: (d) => d < 2.5, min: 0.5, max: 1.25, tint: () => col.setScalar(0.94 + rnd() * 0.06) }
        : { mesh: new InstancedMesh(flowerModel(), solid, 120), n: 120, ok: (d) => d < 0.4, min: 0.8, max: 1.3, tint: () => col.set([0xffffff, 0xffd34d, 0xff9fb0, 0xb9a5ff, 0xffb26b][Math.floor(rnd() * 5)]!) },
      { mesh: new InstancedMesh(frost ? snowCap(rockModel()) : rockModel(), solid, 46), n: 46, ok: (d, x, z) => d > -1.5 && d < 3 || distanceTo({ x, z }, RIVER) < 2.1, min: 0.5, max: 1.25, tint: () => col.setScalar(0.85 + rnd() * 0.15) },
    ];
    for (const g of groups) {
      for (let i = 0; i < g.n; i++) {
        for (let t = 0; t < 80; t++) {
          const x = (rnd() * 2 - 1) * (HALF - 3), z = (rnd() * 2 - 1) * (HALF - 3), pt = { x, z };
          const { d } = zoneAt(x, z);
          if (!g.ok(d, x, z) || distanceTo(pt, RIVER) < 1.5 || streetDistance(pt) < 0.35 || blockers.some((b) => Math.hypot(b.x - x, b.z - z) < b.r * 0.8)) { if (t === 79) g.mesh.setMatrixAt(i, HIDDEN); continue; }
          const k = g.min + rnd() * (g.max - g.min);
          m.compose(p.set(x, groundHeight(x, z), z), q.setFromEuler(e.set(0, rnd() * 6.28, 0)), s.set(k, k, k));
          g.mesh.setMatrixAt(i, m);
          break;
        }
        g.mesh.setColorAt(i, g.tint());
      }
      g.mesh.receiveShadow = true; g.mesh.frustumCulled = false;
      this.root.add(g.mesh);
    }
  }

  /** Aligne la forêt sur l'état du jeu. */
  sync(state: GameState, animate: boolean): void {
    for (const z of this.zones) {
      const open = state.zones.includes(z.id), before = this.unlocked.has(z.id);
      if (open) this.unlocked.add(z.id); else this.unlocked.delete(z.id);
      const c = ZONE_CENTER[z.id];
      this.trees[z.id].forEach((t, i) => {
        t.visible = open;
        t.growth = state.trees[z.id][i]?.growth ?? 1;
        if (open && !before) t.pop(animate ? 0.55 + Math.random() * 0.7 : 0);
        t.awake = true;
      });
      this.work[z.id].forEach((t) => { t.visible = open; if (open && !before) t.pop(animate ? 0.6 + Math.random() * 0.7 : 0); t.awake = true; });
      const h = this.harvest[z.id];
      h.visible = false; h.awake = true;
      for (const w of this.wild) {
        if (w.zone !== z.id) continue;
        w.gone = open;
        w.delay = animate && open !== before ? Math.hypot(w.x - c.x, w.z - c.z) * 0.07 : 0;
        if (!animate) w.k = open ? 0 : 1;
      }
    }
    this.wildAwake = true;
  }

  update(dt: number, time: number): void {
    const dirty = new Set<SpeciesId>();
    for (const t of this.all) {
      if (!t.awake) continue;
      dirty.add(t.species);
      if (t.update(dt, this.meshes[t.species], this.stumps, this.sprouts, time)) this.onLand(t);
    }
    for (const id of dirty) this.meshes[id].instanceMatrix.needsUpdate = true;
    if (dirty.size) this.stumps.instanceMatrix.needsUpdate = this.sprouts.instanceMatrix.needsUpdate = true;

    if (!this.wildAwake) return;
    let moving = false;
    for (const w of this.wild) {
      const wanted = w.gone ? 0 : 1;
      if (w.k !== wanted) {
        if (w.delay > 0) { w.delay -= dt; moving = true; }
        else {
          if (w.gone && w.k === 1 && Math.random() < 0.3) this.particles.leaves(w.x, w.y + 1.4, w.z, 3, biome.snow ? [0xf2f6f8, 0x4c8088] : [C.wildFir, C.wildFir2]);
          w.k = w.gone ? Math.max(0, w.k - dt * 3.2) : Math.min(1, w.k + dt * 2);
          if (w.k !== wanted) moving = true;
        }
      }
      const k = w.size * w.k;
      if (k > 0.001) m.compose(p.set(w.x, w.y, w.z), q.setFromEuler(e.set(0, w.rot, 0)), s.set(k, k, k));
      this.wildMeshes[w.kind]!.setMatrixAt(w.index, k > 0.001 ? m : HIDDEN);
    }
    for (const mesh of this.wildMeshes) mesh.instanceMatrix.needsUpdate = true;
    this.wildAwake = moving;
  }
}
