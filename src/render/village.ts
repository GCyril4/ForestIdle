import { BufferGeometry, Matrix4, Mesh, Object3D, Quaternion, Vector3, Euler } from 'three';
import { UPGRADES } from '../config/balance';
import type { GameState } from '../core/state';
import { Model } from './geo';
import { CAMP, groundHeight, ZONE_CENTER, type Spot } from './layout';
import { solid } from './material';
import { bridge, cabin, garage, lockedSign, logPile, nursery, plankPile, sawBlade, sawmill, tent } from './models/buildings';
import { millSails, PROPS, waterWheel } from './models/props';
import { C, uv } from './palette';
import type { Particles } from './particles';

interface Place { u: number; v: number; ry?: number; s?: number; r?: number }
const Q = Math.PI / 4;

/** Emplacement de l'objet de chaque amélioration (repère écran). r : place à dégager. */
export const PROP_PLACES: Record<string, Place | Place[]> = {
  pierre: { u: -2.3, v: -1.3 }, gants: { u: 1.4, v: -7.9, ry: Q }, cible: { u: -4.1, v: 0.7, ry: Q }, elan: { u: -1.3, v: -3.1 }, enclume: { u: 2.3, v: 1.5 },
  totem: { u: 0.5, v: -12.3, r: 1.6 }, bottes: { u: 2.7, v: -7.5, ry: 0.4 }, ecole: { u: 7.1, v: -8.2, r: 2.2 }, chemises: { u: 2.0, v: -10.9, ry: Q }, tronconneuses: { u: -0.7, v: -11.0 },
  lame: { u: -4.9, v: -6.9 }, roue: { u: -5.15, v: -10.9 }, vapeur: { u: -1.9, v: -12.7, r: 1.8 }, route: { u: 8.6, v: -4.75, ry: Q }, quai: { u: 1.45, v: -4.3 }, station: { u: 11.3, v: -5.1, r: 2, ry: 0 },
  remorque: { u: -6.2, v: -3.5, r: 1.8 }, treuil: { u: -2.3, v: -6.05, ry: 2.5 }, radio: { u: -2.6, v: -14.6, r: 1.6 }, atelier: { u: 12.4, v: 0.4, r: 2.8 }, sechoir: { u: 2.7, v: -6.0 }, four: { u: 4.7, v: -6.7 },
  enseigne: { u: 4.4, v: -0.9 }, comptoir: { u: 6.6, v: -5.5 }, label: { u: -0.7, v: -14.4, r: 1.4, ry: Q }, ebeniste: { u: 15.2, v: -5.6, r: 2.6 }, feu: { u: -0.3, v: -0.5 }, cantine: { u: 0.6, v: -9.4 },
  ruches: { u: 8.9, v: 1.5, r: 1.6 }, eolienne: { u: 2.7, v: -17.6, r: 2.4 }, arrosoir: { u: 6.6, v: 4.1 }, compost: { u: 8.5, v: 4.2, r: 1.3 }, serre: { u: 10.4, v: 3.4, r: 2.2 },
  noisetier: { u: -7.6, v: -4.6, r: 1.4 }, longuevue: { u: -2.0, v: -17.2, r: 2 }, gardien: { u: 3.0, v: -13.2 },
  lanternes: [{ u: -1.4, v: 1.1 }, { u: 4.2, v: 0.4 }, { u: -5.4, v: -2.4 }, { u: 3.9, v: -7.9 }, { u: 8.0, v: -1.3 }, { u: 0.1, v: -7.4 }],
};

interface House { key: string; geo: string; place: Place; when: (s: GameState) => boolean }
const HOUSES: readonly House[] = [
  { key: 'tente1', geo: 'tentY', place: { u: 8.3, v: -0.5, r: 1.6 }, when: (s) => s.producers.apprenti >= 1 },
  { key: 'tente2', geo: 'tentB', place: { u: -8.8, v: -1.5, r: 1.6, ry: 0.5 }, when: (s) => s.producers.apprenti >= 5 },
  { key: 'case1', geo: 'cabinY', place: { u: 5.0, v: -12.6, r: 2.2 }, when: (s) => s.producers.apprenti >= 15 },
  { key: 'case2', geo: 'cabinG', place: { u: 6.1, v: -16.2, r: 2.2 }, when: (s) => s.producers.apprenti >= 30 },
  { key: 'case3', geo: 'cabinY', place: { u: -0.4, v: -20.2, r: 2.2 }, when: (s) => s.producers.apprenti >= 60 },
  { key: 'refuge', geo: 'lodge', place: { u: 4.4, v: -9.6, r: 2.4 }, when: (s) => s.producers.bucheron >= 1 },
  { key: 'case4', geo: 'cabinR', place: { u: 1.6, v: -14.7, r: 2.2 }, when: (s) => s.producers.bucheron >= 10 },
  { key: 'case5', geo: 'cabinB', place: { u: 5.4, v: -19.6, r: 2.2 }, when: (s) => s.producers.bucheron >= 30 },
  { key: 'case6', geo: 'cabinR', place: { u: 2.4, v: -21.8, r: 2.2 }, when: (s) => s.producers.bucheron >= 60 },
  { key: 'garage', geo: 'garage', place: { u: -10.6, v: 0.9, r: 2.6 }, when: (s) => s.producers.tracteur >= 1 },
  { key: 'garage2', geo: 'garage', place: { u: 14.6, v: -0.4, r: 2.6 }, when: (s) => s.producers.camion >= 12 },
];

const GEO: Record<string, () => BufferGeometry> = {
  tentY: () => tent(C.roofYellow), tentB: () => tent(C.roofBlue), cabinY: () => cabin(C.roofYellow, 2, 1.6, 4), cabinG: () => cabin(C.roofGreen, 2, 1.6, 4),
  cabinR: () => cabin(C.roofRed, 2, 1.7, 5), cabinB: () => cabin(C.roofBlue, 2.1, 1.7, 5), lodge: () => cabin(C.roofRed, 2.6, 2, 6), garage, bridge, sign: lockedSign,
};
const cache = new Map<string, BufferGeometry>();
export function geometry(key: string): BufferGeometry {
  let g = cache.get(key);
  if (g) return g;
  const [kind, arg] = key.split(':') as [string, string | undefined];
  if (kind === 'prop') g = PROPS[arg!]!();
  else if (kind === 'sawmill') g = sawmill(Number(arg));
  else if (kind === 'nursery') g = nursery(Number(arg));
  else if (kind === 'logPile') g = logPile(Number(arg));
  else if (kind === 'plankPile') g = plankPile(Number(arg));
  else g = GEO[kind]!();
  cache.set(key, g);
  return g;
}

export const sawmillStage = (n: number): number => (n >= 50 ? 4 : n >= 25 ? 3 : n >= 10 ? 2 : n >= 4 ? 1 : 0);

const placesOf = (p: Place | Place[]): Place[] => (Array.isArray(p) ? p : [p]);
const spot = (p: Place): Spot => { const [x, z] = uv(p.u, p.v); return { x, z }; };

/** Zones à garder sans arbres ni herbes. */
export const BLOCKERS: (Spot & { r: number })[] = [
  ...Object.values(PROP_PLACES).flatMap(placesOf).map((p) => ({ ...spot(p), r: (p.r ?? 0.8) + 0.5 })),
  ...HOUSES.map((h) => ({ ...spot(h.place), r: (h.place.r ?? 1.5) + 0.3 })),
  { ...CAMP.sawmill, r: 3.6 }, { ...CAMP.logPile, r: 1.6 }, { ...CAMP.plankPile, r: 1.5 }, { ...CAMP.nursery, r: 2.4 },
];

interface Item { key: string; geo: string; x: number; y: number; z: number; ry: number; s: number }
interface Pop { item: Item; mesh: Mesh; t: number; delay: number }

const e = new Euler(), q = new Quaternion(), pos = new Vector3(), scl = new Vector3();
const matrixOf = (i: Item, k = 1): Matrix4 => new Matrix4().compose(pos.set(i.x, i.y, i.z), q.setFromEuler(e.set(0, i.ry, 0)), scl.set(i.s * k, i.s * k, i.s * k));

/** Bâtiments et décor. Les objets immobiles sont fusionnés en un seul maillage. */
export class Village {
  readonly root = new Object3D();
  private items = new Map<string, Item>();
  private pops: Pop[] = [];
  private batch = new Mesh(new BufferGeometry(), solid);
  private dirty = false;
  private blade: Mesh; private wheel: Mesh; private sails: Mesh;
  private logs: Mesh; private planks: Mesh;
  private pile = { logs: -1, planks: -1, logPop: 0, plankPop: 0 };
  private smokeTimer = 0;
  private state: GameState | null = null;
  working = 0;

  constructor(private particles: Particles) {
    this.batch.castShadow = this.batch.receiveShadow = true;
    this.batch.frustumCulled = false;
    this.batch.visible = false;
    const mesh = (g: BufferGeometry) => { const o = new Mesh(g, solid); o.castShadow = o.receiveShadow = true; o.visible = false; this.root.add(o); return o; };
    this.blade = mesh(sawBlade());
    this.wheel = mesh(waterWheel());
    this.sails = mesh(millSails());
    this.logs = mesh(geometry('logPile:0'));
    this.planks = mesh(geometry('plankPile:0'));
    this.logs.visible = this.planks.visible = true;
    this.logs.position.set(CAMP.logPile.x, 0, CAMP.logPile.z);
    this.planks.position.set(CAMP.plankPile.x, 0, CAMP.plankPile.z);
    this.blade.position.set(CAMP.sawmill.x + 0.45, 0.78, CAMP.sawmill.z + 0.35);
    const w = uv(-5.3, -10.96);
    this.wheel.position.set(w[0], 0.35, w[1]);
    const mill = uv(PROP_AT('eolienne').u, PROP_AT('eolienne').v);
    this.sails.position.set(mill[0], groundHeight(mill[0], mill[1]) + 2.5, mill[1] + 1.0);
    this.root.add(this.batch);
  }

  private wanted(s: GameState): Item[] {
    const out: Item[] = [];
    const add = (key: string, geo: string, x: number, z: number, ry = 0, scale = 1, y = groundHeight(x, z)) => out.push({ key, geo, x, y, z, ry, s: scale });
    const [bx, bz] = uv(-8.4, -6.4);
    if (s.zones.includes('sequoias')) add('pont', 'bridge', bx, bz, 0.12, 1, 0);
    if (s.producers.scierie > 0) add('scierie', `sawmill:${sawmillStage(s.producers.scierie)}`, CAMP.sawmill.x, CAMP.sawmill.z);
    if (s.nursery > 0) add('pepiniere', `nursery:${Math.min(16, s.nursery)}`, CAMP.nursery.x, CAMP.nursery.z);
    for (const h of HOUSES) if (h.when(s)) { const p = spot(h.place); add(h.key, h.geo, p.x, p.z, h.place.ry ?? 0, h.place.s ?? 1); }
    for (const u of UPGRADES) {
      if (!s.upgrades.includes(u.id)) continue;
      placesOf(PROP_PLACES[u.id]!).forEach((pl, i) => { const p = spot(pl); add(`${u.id}${i}`, `prop:${u.id}`, p.x, p.z, pl.ry ?? 0, pl.s ?? 1); });
    }
    // Panneau devant la prochaine zone.
    const next = (['sapiniere', 'chenaie', 'erabliere', 'sequoias'] as const).find((z) => !s.zones.includes(z));
    if (next) {
      const c = ZONE_CENTER[next], d = Math.hypot(c.x, c.z);
      const k = next === 'erabliere' || next === 'sequoias' ? 9.4 : 9.7;
      add(`panneau-${next}`, 'sign', (c.x / d) * k, (c.z / d) * k, Q);
    }
    return out;
  }

  sync(state: GameState, animate: boolean): void {
    this.state = state;
    const wanted = this.wanted(state);
    const keys = new Set(wanted.map((i) => i.key));
    for (const key of [...this.items.keys()]) if (!keys.has(key)) { this.items.delete(key); this.dirty = true; }
    this.pops = this.pops.filter((p) => { if (keys.has(p.item.key)) return true; this.root.remove(p.mesh); return false; });
    let n = 0;
    for (const item of wanted) {
      const old = this.items.get(item.key);
      if (old && old.geo === item.geo) continue;
      this.items.set(item.key, item);
      this.dirty = true;
      if (animate) this.pop(item, old ? 0.72 : 0, n++ * 0.05);
    }
    this.blade.visible = state.producers.scierie > 0;
    this.wheel.visible = state.upgrades.includes('roue');
    this.sails.visible = state.upgrades.includes('eolienne');
  }

  /** Petit rebond d'un objet déjà en place, à chaque achat lié. */
  bounce(key: string): void {
    const item = this.items.get(key);
    if (item && !this.pops.some((p) => p.item.key === key)) { this.pop(item, 0.88, 0); this.dirty = true; }
  }
  positionOf(key: string): Item | undefined { return this.items.get(key); }

  private pop(item: Item, from: number, delay: number): void {
    const mesh = new Mesh(geometry(item.geo), solid);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    mesh.userData.from = from;
    this.root.add(mesh);
    this.pops = this.pops.filter((p) => { if (p.item.key !== item.key) return true; this.root.remove(p.mesh); return false; });
    this.pops.push({ item, mesh, t: 0, delay });
    if (from === 0) this.particles.dust(item.x, item.y, item.z, 7, 1.1);
  }

  private rebuild(): void {
    this.dirty = false;
    const moving = new Set(this.pops.map((p) => p.item.key));
    const model = new Model();
    let any = false;
    for (const item of this.items.values()) if (!moving.has(item.key)) { model.merge(geometry(item.geo), matrixOf(item)); any = true; }
    this.batch.geometry.dispose();
    if (any) this.batch.geometry = model.build();
    this.batch.visible = any;
  }

  /** Taille des tas selon les stocks, avec un peu d'inertie. */
  private updatePiles(dt: number, perHit: number): void {
    const s = this.state!;
    const level = (n: number, now: number) => {
      const raw = n < 1 ? 0 : Math.max(1, Math.min(5, 1.2 + Math.log10(n / Math.max(5, perHit * 4)) * 1.6));
      return now >= 0 && Math.abs(raw - now - 0.5) < 0.72 && !(raw === 0 && now !== 0) ? now : Math.floor(raw);
    };
    const l = level(s.wood, this.pile.logs), k = level(s.planks, this.pile.planks);
    if (l !== this.pile.logs) { if (l > this.pile.logs) this.pile.logPop = 1; this.pile.logs = l; this.logs.geometry = geometry(`logPile:${l}`); }
    if (k !== this.pile.planks) { if (k > this.pile.planks) this.pile.plankPop = 1; this.pile.planks = k; this.planks.geometry = geometry(`plankPile:${k}`); }
    this.pile.logPop *= Math.exp(-dt * 7); this.pile.plankPop *= Math.exp(-dt * 7);
    this.logs.scale.set(1, 1 + this.pile.logPop * 0.25, 1);
    this.planks.scale.set(1, 1 + this.pile.plankPop * 0.25, 1);
  }

  update(dt: number, perHit: number): void {
    if (!this.state) return;
    for (const p of this.pops) {
      if (p.delay > 0) { p.delay -= dt; p.mesh.matrix.makeScale(0, 0, 0); p.mesh.matrixWorldNeedsUpdate = true; continue; }
      p.t += dt;
      const from = p.mesh.userData.from as number;
      // Ressort amorti.
      const k = 1 - (1 - from) * Math.exp(-p.t * 7.5) * Math.cos(p.t * 17);
      p.mesh.matrix.copy(matrixOf(p.item, Math.max(0.001, k)));
      p.mesh.matrixWorldNeedsUpdate = true;
    }
    const done = this.pops.filter((p) => p.t > 0.85);
    if (done.length) {
      this.pops = this.pops.filter((p) => p.t <= 0.85);
      this.rebuild();
      for (const p of done) this.root.remove(p.mesh);
    } else if (this.dirty) this.rebuild();

    this.updatePiles(dt, perHit);
    this.working += ((this.state.producers.scierie > 0 ? 1 : 0) - this.working) * dt * 2;
    this.blade.rotation.z -= dt * 16 * this.working;
    this.wheel.rotation.x += dt * 1.1;
    this.sails.rotation.z += dt * 0.9;
    this.smoke(dt);
  }

  private smoke(dt: number): void {
    this.smokeTimer -= dt;
    if (this.smokeTimer > 0) return;
    this.smokeTimer = 0.32;
    const s = this.state!;
    const puff = (key: string, x: number, y: number, z: number, chance: number, dark = false) => {
      const i = this.items.get(key);
      if (i && Math.random() < chance) this.particles.smoke(i.x + x, i.y + y, i.z + z, dark);
    };
    puff('refuge', 0.7, 2.9, -0.44, 0.7);
    for (const k of ['case1', 'case2', 'case3', 'case4', 'case5', 'case6']) puff(k, 0.55, 2.4, -0.38, 0.22);
    if (sawmillStage(s.producers.scierie) >= 3) puff('scierie', -1.8, 3.9, -0.75, 0.95, true);
    puff('vapeur0', -0.45, 2.9, 0, 0.9);
    puff('four0', 0, 1.9, -0.2, 0.6, true);
    puff('feu0', 0, 0.8, 0, 0.5);
  }
}
function PROP_AT(id: string): Place { return placesOf(PROP_PLACES[id]!)[0]!; }
