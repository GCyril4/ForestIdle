import { BufferGeometry, Matrix4, Mesh, Object3D, Quaternion, Vector3, Euler } from 'three';
import { UPGRADES, WORKSHOPS, type StorageId, type WorkshopId } from '../config/balance';
import { isMet, sawmillStage, workshopDef } from '../core/economy';
import type { GameState } from '../core/state';
import { biome, snowCap } from './biome';
import { Model } from './geo';
import { BRIDGE, CAMP, FEEDS, GATEWAY, groundHeight, KILN, LINE, LINE_Z, PLAZA, SECOND_MILL, SHOPS, SIGNS, TURN, type Spot, type StreetId } from './layout';
import { solid } from './material';
import { bridge, cabin, garage, lockedSign, nursery, sawBlade, sawmill, secondMill, tent } from './models/buildings';
import { belt, BELT_Y, BENCH_Y, frameSaw, kiln, kilnTier, longSaw, rack, rackTier, rollers, sawBench, sawFrame, sawMachine, beltLog } from './models/line';
import { millSails, PROPS, waterWheel } from './models/props';
import { gateway, plaza, plot, street, yard, type Surface } from './models/streets';
import { workshop, workshopTier } from './models/workshops';
import { C } from './palette';
import type { Particles } from './particles';

interface Place { x: number; z: number; ry?: number; s?: number; r?: number }

/**
 * Emplacement de l'objet de chaque amélioration (x, z du monde). r : place à dégager.
 * Rien ne se pose sur un chemin : le coin des bûcherons borde le sentier, les services des camions
 * bordent la route, et les outils de la scierie entourent sa dalle.
 */
export const PROP_PLACES: Record<string, Place | Place[]> = {
  // Coin des bûcherons, au bord du sentier.
  pierre: { x: 0.75, z: 4.75 }, cible: { x: 0.3, z: 7.6 }, elan: { x: 2.5, z: 4.8 }, enclume: { x: -2.3, z: 7.0 }, gants: { x: -4.9, z: 4.45 }, feu: { x: -4.2, z: 5.75 }, totem: { x: 6.6, z: 0.85, r: 1 },
  // Ruelle des maisons.
  ecole: { x: -11.5, z: -8.7, r: 1.9 }, cantine: { x: -8.2, z: -9.2, r: 1.4 }, chemises: { x: -5.5, z: -9.5 }, tronconneuses: { x: -3.2, z: -9.2 }, bottes: { x: -1.75, z: -9.7 },
  // Ce qui chauffe le séchoir.
  poele: { x: -2.75, z: -0.14 }, soufflerie: { x: -0.72, z: -4.75 }, chaudiere: { x: -4.35, z: -7.75, r: 1.1 },
  // Autour de la scierie.
  lame: { x: -4.2, z: -0.15 }, roue: { x: -12.05, z: -4.07 }, vapeur: { x: -10.5, z: -6.2, r: 1.4 }, treuil: { x: -9.6, z: 12.4, ry: 2.5 }, remorque: { x: -4.7, z: 10.5, r: 1.5 },
  sechoir: { x: 7.0, z: -7.0, r: 1.3 }, four: { x: 5.9, z: -8.6, r: 1.1 }, quai: { x: 1.6, z: -2.85 },
  // Le long de la rue et de la route.
  comptoir: { x: 6.2, z: -2.35, r: 1.2 }, enseigne: { x: 5.2, z: 1.9 }, station: { x: 8.2, z: -8.85, r: 1.3 }, route: { x: 7.4, z: -13.0 }, gardien: { x: 5.7, z: 3.1 },
  radio: { x: 9.6, z: -14.4, r: 1.2 }, eolienne: { x: 12.3, z: -14.9, r: 1.8 }, longuevue: { x: 15.4, z: -14.5, r: 1.6 }, atelier: { x: 14.6, z: -6.4, r: 2.2 }, ebeniste: { x: 18.0, z: -7.8, r: 2.1 },
  // Jardin de la pépinière.
  arrosoir: { x: 9.0, z: -1.5 }, serre: { x: 9.8, z: -6.2, r: 1.5 }, compost: { x: 12.0, z: -5.1, r: 0.9 }, label: { x: 12.7, z: -3.6, r: 1.1 }, ruches: { x: 12.4, z: -2.0, r: 1.1 }, noisetier: { x: 11.0, z: 1.1, r: 1.1 },
  lanternes: [{ x: 5.25, z: -6.2 }, { x: 1.35, z: 2.5 }, { x: -6.15, z: 2.6 }, { x: 0.05, z: 4.35 }, { x: -0.85, z: -12.1 }, { x: -6.45, z: -12.1 }],
};

interface House { key: string; geo: string; place: Place; when: (s: GameState) => boolean }
/** Les façades regardent vers +z : les maisons s'alignent au nord de la ruelle, porte sur le chemin. */
const HOUSES: readonly House[] = [
  { key: 'tente1', geo: 'tentY', place: { x: -2.25, z: 5.25, r: 1.3 }, when: (s) => s.producers.apprenti >= 1 },
  { key: 'tente2', geo: 'tentB', place: { x: -6.3, z: 5.35, r: 1.3 }, when: (s) => s.producers.apprenti >= 5 },
  { key: 'refuge', geo: 'lodge', place: { x: 0.8, z: -13.5, r: 2 }, when: (s) => s.producers.bucheron >= 1 },
  { key: 'case1', geo: 'cabinY', place: { x: -2.4, z: -13.3, r: 1.8 }, when: (s) => s.producers.apprenti >= 15 },
  { key: 'case4', geo: 'cabinR', place: { x: -5.2, z: -13.3, r: 1.8 }, when: (s) => s.producers.bucheron >= 10 },
  { key: 'case2', geo: 'cabinG', place: { x: -8.0, z: -13.3, r: 1.8 }, when: (s) => s.producers.apprenti >= 30 },
  { key: 'case5', geo: 'cabinB', place: { x: -10.8, z: -13.3, r: 1.8 }, when: (s) => s.producers.bucheron >= 30 },
  { key: 'case3', geo: 'cabinY', place: { x: -13.6, z: -13.3, r: 1.8 }, when: (s) => s.producers.apprenti >= 60 },
  { key: 'case6', geo: 'cabinR', place: { x: 6.7, z: -15.4, r: 1.9 }, when: (s) => s.producers.bucheron >= 60 },
  { key: 'garage', geo: 'garage', place: { x: -5.3, z: 8.2, r: 1.9 }, when: (s) => s.producers.tracteur >= 1 },
  { key: 'garage2', geo: 'garage', place: { x: 11.2, z: -8.35, r: 1.9 }, when: (s) => s.producers.camion >= 12 },
];
/** Chemins visibles : ceux du camp dès le départ, la ruelle avec sa première maison, les autres avec leur zone. */
export function streetsOf(s: GameState): StreetId[] {
  const out: StreetId[] = ['sentier', 'sousbois', 'rue'];
  if (s.producers.bucheron >= 1 || s.producers.apprenti >= 15) out.push('ruelle');
  for (const z of s.zones) if (z !== 'clairiere') out.push(z);
  return out;
}

const GEO: Record<string, () => BufferGeometry> = {
  tentY: () => tent(C.roofYellow), tentB: () => tent(C.roofBlue), cabinY: () => cabin(C.roofYellow, 2, 1.6, 4), cabinG: () => cabin(C.roofGreen, 2, 1.6, 4),
  cabinR: () => cabin(C.roofRed, 2, 1.7, 5), sawBench, secondMill, gateway,
  beltIn: () => belt(LINE.inTo - LINE.inFrom), beltOut: () => belt(LINE.outTo - LINE.outFrom), rollIn: () => rollers(LINE.inTo - LINE.inFrom), rollOut: () => rollers(LINE.outTo - LINE.outFrom),
  cabinB: () => cabin(C.roofBlue, 2.1, 1.7, 5), lodge: () => cabin(C.roofRed, 2.6, 2, 6), garage, bridge, sign: lockedSign,
};
const cache = new Map<string, BufferGeometry>();
export function geometry(key: string): BufferGeometry {
  let g = cache.get(key);
  if (g) return g;
  const [kind, arg, tier] = key.split(':') as [string, string | undefined, string | undefined];
  if (kind === 'prop') g = PROPS[arg!]!();
  else if (kind === 'sawmill') g = sawmill(Number(arg));
  else if (kind === 'nursery') g = nursery(Number(arg));
  else if (kind === 'machine') g = arg === '2' ? frameSaw() : sawMachine(Number(arg));
  else if (kind === 'mill') g = millPortrait(Number(arg));
  else if (kind === 'kiln') g = kiln(Number(arg));
  else if (kind === 'workshop') g = workshop(arg as WorkshopId, Number(tier ?? 1));
  else if (kind === 'rack') g = rack(arg as StorageId, Number(tier));
  else if (kind === 'chemin') g = street(arg as StreetId, tier as Surface);
  else if (kind === 'rond') g = plaza(Number(arg), tier as Surface);
  else if (kind === 'dalle') g = yard(Number(arg));
  else if (kind === 'terrain') g = plot(arg === 'libre');
  else if (kind === 'feed') g = belt(Number(arg));
  else g = GEO[kind]!();
  cache.set(key, g);
  return g;
}

/** Ce qui touche le sol ou bouge n'attrape pas la neige. */
const BARE = new Set(['chemin', 'rond', 'dalle', 'terrain', 'feed', 'machine', 'sawBench', 'beltIn', 'beltOut', 'rollIn', 'rollOut', 'rack', 'nursery']);
const dressedCache = new Map<string, BufferGeometry>();
/** Le modèle tel que le continent l'habille. */
function dressed(key: string): BufferGeometry {
  if (!biome.snow || BARE.has(key.split(':')[0]!)) return geometry(key);
  let g = dressedCache.get(key);
  if (!g) dressedCache.set(key, (g = snowCap(geometry(key))));
  return g;
}
/** Oublie les modèles qui dépendent du continent : chemins, tapis et toits enneigés. */
export function forgetGeometry(): void {
  for (const g of dressedCache.values()) g.dispose();
  dressedCache.clear();
  for (const [key, g] of cache) if (/^(chemin|rond|belt|roll)/.test(key)) { g.dispose(); cache.delete(key); }
}

/** Portrait d'une allure de la scierie, pour la boutique : le bâtiment et sa scie, côte à côte. */
function millPortrait(stage: number): BufferGeometry {
  const m = new Model(), put = (g: BufferGeometry, x: number, y: number, z: number, k = 1) => m.merge(g, new Matrix4().compose(new Vector3(x, y, z), new Quaternion(), new Vector3(k, k, k)));
  if (stage === 1) {
    put(sawBench(), 0, 0, 0); put(beltLog(), 0, BENCH_Y, 0); put(longSaw(), 0, BENCH_Y + 0.14, 0.05);
    return m.build();
  }
  if (stage === 2) {
    put(frameSaw(), 0, 0, 0); put(sawFrame(), 0, BELT_Y + 0.6, 0); put(rollers(0.9), -1.45, 0, 0); put(beltLog(), -1.05, BELT_Y + 0.17, 0); put(rollers(0.7), 0.6, 0, 0);
    return m.build();
  }
  if (stage === 3) {
    put(sawMachine(1), 0, 0, 0); put(belt(1.1), -1.75, 0, 0); put(beltLog(), -1.2, BELT_Y + 0.17, 0); put(belt(0.8), 0.65, 0, 0);
    for (const z of [-0.12, 0.12]) put(sawBlade(), 0, BELT_Y + 0.47, z, 1.2);
    return m.build();
  }
  put(sawmill(4), 0, 0, 0);
  if (stage >= 5) put(secondMill(), 4.7, 0, -0.1);
  return m.build();
}

const placesOf = (p: Place | Place[]): Place[] => (Array.isArray(p) ? p : [p]);

/** Zones à garder sans arbres ni herbes. */
export const blockers = (): (Spot & { r: number })[] => [
  ...Object.values(PROP_PLACES).flatMap(placesOf).map((p) => ({ x: p.x, z: p.z, r: (p.r ?? 0.8) + 0.5 })),
  ...HOUSES.map((h) => ({ x: h.place.x, z: h.place.z, r: (h.place.r ?? 1.5) + 0.3 })),
  { ...CAMP.sawmill, r: 3.6 }, { ...SECOND_MILL, r: 2 }, { ...CAMP.logPile, r: 2 }, { ...CAMP.plankPile, r: 1.8 }, { x: LINE.machine, z: LINE.z + 0.7, r: 2.4 }, { x: LINE.inFrom + 1, z: LINE.z + 0.7, r: 2.2 }, { ...KILN.at, r: 1.8 }, { ...CAMP.nursery, r: 2.2 }, { ...GATEWAY, r: 3 }, ...Object.values(SIGNS).map((s) => ({ ...s, r: 0.9 })),
  ...Object.values(SHOPS).map((s) => ({ ...s, r: 1.7 })),
];

/** `still` : sol et tapis, posés sans rebond. */
interface Item { key: string; geo: string; x: number; y: number; z: number; ry: number; s: number; still?: boolean }
interface Pop { item: Item; mesh: Mesh; t: number; delay: number }

const e = new Euler(), q = new Quaternion(), pos = new Vector3(), scl = new Vector3();
const matrixOf = (i: Item, k = 1): Matrix4 => new Matrix4().compose(pos.set(i.x, i.y, i.z), q.setFromEuler(e.set(0, i.ry, 0)), scl.set(i.s * k, i.s * k, i.s * k));

/** Petits tapis à montrer : leur départ recule quand une seconde ligne de sciage prend la place. */
export function feedsOf(s: GameState): { shop: WorkshopId; from: Spot; length: number }[] {
  const twin = sawmillStage(s.producers.scierie) >= 5;
  // Le tapis des jouets prolonge celui des nichoirs, même si celui-ci n'est pas encore ouvert.
  return FEEDS.filter((f) => (!f.open || s.continent !== 'enneige') && s.workshops[f.shop] > 0 || (f.shop === 'nichoirs' && s.workshops.jouets > 0)).map((f) => {
    const back = f.to.z < f.from.z, z = twin && f.twin !== undefined ? f.twin : f.from.z;
    return { shop: f.shop, from: { x: f.from.x, z: back ? f.to.z : z }, length: Math.round(Math.abs(f.to.z - z) * 100) / 100 };
  });
}

/** Bâtiments et décor. Les objets immobiles sont fusionnés en un seul maillage. */
export class Village {
  readonly root = new Object3D();
  private items = new Map<string, Item>();
  private pops: Pop[] = [];
  private batch = new Mesh(new BufferGeometry(), solid);
  private dirty = false;
  private wheel: Mesh; private sails: Mesh;
  private smokeTimer = 0;
  private state: GameState | null = null;
  /** Le séchoir chauffe. */
  baking = false;

  constructor(private particles: Particles) {
    this.batch.castShadow = this.batch.receiveShadow = true;
    this.batch.frustumCulled = false;
    this.batch.visible = false;
    const mesh = (g: BufferGeometry) => { const o = new Mesh(g, solid); o.castShadow = o.receiveShadow = true; o.visible = false; this.root.add(o); return o; };
    this.wheel = mesh(waterWheel());
    this.sails = mesh(millSails());
    const w = PROP_AT('roue'), mill = PROP_AT('eolienne');
    this.wheel.position.set(w.x - 0.17, 0.35, w.z + 0.07);
    this.sails.position.set(mill.x, groundHeight(mill.x, mill.z) + 2.5, mill.z + 1.0);
    this.root.add(this.batch);
  }

  private wanted(s: GameState): Item[] {
    const out: Item[] = [];
    const add = (key: string, geo: string, x: number, z: number, ry = 0, scale = 1, y = groundHeight(x, z)) => out.push({ key, geo, x, y, z, ry, s: scale });
    const still = (key: string, geo: string, x = 0, z = 0, y = 0, ry = 0) => out.push({ key, geo, x, y, z, ry, s: 1, still: true });
    const stage = sawmillStage(s.producers.scierie), road: Surface = s.upgrades.includes('route') ? 'pave' : 'terre';
    for (const id of streetsOf(s)) still(`chemin-${id}`, `chemin:${id}:${id === 'rue' ? road : 'terre'}`);
    still('placette', `rond:${PLAZA.r}:${road}`, PLAZA.x, PLAZA.z);
    if (s.zones.includes('sapiniere')) still('demi-tour', `rond:${TURN.r}:terre`, TURN.x, TURN.z);
    still('dalle', `dalle:${stage >= 3 ? 3 : 1}`);
    add('pont-couvert', 'gateway', GATEWAY.x, GATEWAY.z, 0, 1, 0);
    if (s.zones.includes('sequoias')) add('pont', 'bridge', BRIDGE.x, BRIDGE.z, 0, 1, 0);
    const dries = s.continent === 'enneige';
    if (dries) add('etuve', `kiln:${kilnTier(s.producers.etuve)}`, KILN.at.x, KILN.at.z);
    for (const id of ['bois', 'humides', 'planches'] as const) { if (id === 'humides' && !dries) continue; const at = id === 'bois' ? CAMP.logPile : id === 'humides' ? KILN.wet : CAMP.plankPile; add(`stock-${id}`, `rack:${id}:${rackTier(stage)}`, at.x, at.z); }
    add('scierie', `sawmill:${Math.min(4, stage)}`, CAMP.sawmill.x, CAMP.sawmill.z);
    if (stage < 2) add('machine', 'sawBench', LINE.machine, LINE.z);
    else LINE_Z.slice(0, stage >= 5 ? 2 : 1).forEach((z, i) => {
      add(`tapis-entree${i || ''}`, stage > 2 ? 'beltIn' : 'rollIn', LINE.inFrom, z);
      add(`machine${i || ''}`, `machine:${Math.min(4, stage)}`, LINE.machine, z);
      add(`tapis-sortie${i || ''}`, stage > 2 ? 'beltOut' : 'rollOut', LINE.outFrom, z);
    });
    if (stage >= 5) add('scierie2', 'secondMill', SECOND_MILL.x, SECOND_MILL.z);
    for (const w of WORKSHOPS) {
      const { x, z } = SHOPS[w.id], open = s.workshops[w.id] > 0;
      // Un atelier qu'on peut ouvrir se voit : son terrain est piqueté et attend.
      if (!open) { if (isMet(s, workshopDef(w.id).requires)) add(`terrain-${w.id}`, 'terrain:libre', x, z); continue; }
      still(`dalle-${w.id}`, 'terrain:pave', x, z);
      add(w.id, `workshop:${w.id}:${workshopTier(s.workshops[w.id])}`, x, z, 0, 1, 0.03);
    }
    for (const f of feedsOf(s)) still(`tapis-${f.shop}`, `feed:${f.length}`, f.from.x, f.from.z, 0, -Math.PI / 2);
    if (s.nursery > 0) add('pepiniere', `nursery:${Math.min(16, s.nursery)}`, CAMP.nursery.x, CAMP.nursery.z);
    for (const h of HOUSES) if (h.when(s)) add(h.key, h.geo, h.place.x, h.place.z, h.place.ry ?? 0, h.place.s ?? 1);
    for (const u of UPGRADES) {
      if (!s.upgrades.includes(u.id)) continue;
      placesOf(PROP_PLACES[u.id]!).forEach((p, i) => add(`${u.id}${i}`, `prop:${u.id}`, p.x, p.z, p.ry ?? 0, p.s ?? 1));
    }
    // Panneau devant la prochaine zone.
    const next = (['sapiniere', 'chenaie', 'erabliere', 'sequoias'] as const).find((z) => !s.zones.includes(z));
    if (next) add(`panneau-${next}`, 'sign', SIGNS[next].x, SIGNS[next].z, Math.PI / 4);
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
      if (animate && !item.still) this.pop(item, old ? 0.72 : 0, n++ * 0.05);
    }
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
    const mesh = new Mesh(dressed(item.geo), solid);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    mesh.userData.from = from;
    this.root.add(mesh);
    this.pops = this.pops.filter((p) => { if (p.item.key !== item.key) return true; this.root.remove(p.mesh); return false; });
    this.pops.push({ item, mesh, t: 0, delay });
    if (from === 0) this.particles.dust(item.x, item.y, item.z, 7, 1.1);
  }

  /** Libère le maillage commun. Les modèles, eux, resservent d'une scène à l'autre. */
  dispose(): void { this.batch.geometry.dispose(); }

  private rebuild(): void {
    this.dirty = false;
    const moving = new Set(this.pops.map((p) => p.item.key));
    const model = new Model();
    let any = false;
    for (const item of this.items.values()) if (!moving.has(item.key)) { model.merge(dressed(item.geo), matrixOf(item)); any = true; }
    this.batch.geometry.dispose();
    if (any) this.batch.geometry = model.build();
    this.batch.visible = any;
  }

  update(dt: number): void {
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
    if (sawmillStage(s.producers.scierie) >= 4) puff('scierie', -1.8, 3.9, -0.75, 0.6, true);
    puff('scierie2', -0.55, 3.9, -0.6, 0.45, true);
    if (this.baking) puff('etuve', 0.22, 2.35, -0.28, 0.75);
    if (this.baking) puff('chaudiere0', -0.45, 2.5, 0, 0.5, true);
    puff('vapeur0', -0.45, 2.9, 0, 0.9);
    puff('four0', 0, 1.9, -0.2, 0.6, true);
    puff('feu0', 0, 0.8, 0, 0.5);
  }
}
function PROP_AT(id: string): Place { return placesOf(PROP_PLACES[id]!)[0]!; }
