import { InstancedMesh, Mesh, Object3D, Vector3 } from 'three';
import { WORKSHOPS, ZONES, type BonusId, type ContinentId, type Stage as Step, type StationId, type StorageId, type WorkshopId, type ZoneId } from '../config/balance';
import { sawmillStage } from '../core/economy';
import type { Game } from '../core/game';
import { continentDef } from '../core/state';
import { biome } from './biome';
import { BonusView } from './bonus';
import { Forest, LEAVES, type TreeView } from './forest';
import { CAMP, KILN, LINE, LINE_Z, SHOPS, useContinent, ZONE_CENTER } from './layout';
import { Line } from './line';
import { shared, solid } from './material';
import { Operators } from './operators';
import { C, uv } from './palette';
import { Particles } from './particles';
import { Snow } from './snow';
import { Stage } from './stage';
import { cloudModel, Terrain } from './terrain';
import { Vehicles } from './vehicles';
import { blockers, forgetGeometry, streetsOf, Village } from './village';
import { Workers } from './workers';
import { Workshops } from './workshops';

/** Ce que le joueur peut toucher en dehors des arbres : les postes de travail, les stocks et les ateliers. */
export type BuildingId = StorageId | StationId | WorkshopId;
export const BUILDINGS: readonly BuildingId[] = ['scierie', 'etuve', 'camion', 'bois', 'humides', 'planches', ...WORKSHOPS.map((w) => w.id)];
/** Où fêter l'arrivée ou le coup de collier d'un contremaître. */
const FOREMAN_AT: Record<Step, string> = { bois: 'stock-bois', planches: 'scierie', sechage: 'etuve', vente: 'stock-planches' };
/** Secondes entre deux petits gains affichés au-dessus des ateliers. */
const TIP_EVERY = 4;

export interface WorldEvents {
  /** Texte flottant demandé par la scène, en pixels écran. */
  floater: (x: number, y: number, kind: 'bois' | 'parfait' | 'plein' | 'planches' | 'pieces' | 'atelier', value: number) => void;
  land: () => void;
}
const v = new Vector3();

/** Assemble la scène et traduit les événements du jeu en animations. */
export class World {
  readonly stage: Stage;
  readonly particles = new Particles();
  // Reconstruits à chaque changement de continent.
  forest!: Forest;
  village!: Village;
  private terrain!: Terrain;
  private line!: Line;
  private workers!: Workers;
  private vehicles!: Vehicles;
  private workshops!: Workshops;
  private operators!: Operators;
  /** Continent affiché. */
  private continent: ContinentId | null = null;
  private land = new Object3D();
  private snow = new Snow();
  readonly bonus: BonusView;
  private clouds = new Object3D();
  private time = 0;
  private ambientLeaf = 0;
  private tip = { left: TIP_EVERY, next: 0, owed: 0 };

  constructor(canvas: HTMLCanvasElement, private game: Game, private events: WorldEvents) {
    this.stage = new Stage(canvas);
    this.bonus = new BonusView(this.particles);
    this.makeClouds();
    this.stage.scene.add(this.land, this.bonus.root, this.particles.root, this.clouds, this.snow.points);
    this.build();
    this.listen();
    this.resync(false);
    this.focusZone(game.state.zone, true);
  }

  /** Construit le continent de la partie : sol, forêt, village et tout ce qui y vit. */
  private build(): void {
    const id = this.game.state.continent, P = this.particles;
    if (this.continent !== null) this.demolish();
    this.continent = id;
    useContinent(id);
    this.terrain = new Terrain();
    this.forest = new Forest(P, continentDef(id).zones, blockers());
    this.village = new Village(P);
    this.line = new Line(P, id === 'enneige');
    this.workers = new Workers(this.forest, P);
    this.vehicles = new Vehicles(this.forest, P);
    this.workshops = new Workshops(P);
    this.operators = new Operators(P);
    this.forest.onLand = (t) => this.landed(t);
    this.land.add(...[this.terrain, this.forest, this.village, this.line, this.workshops, this.operators, this.workers, this.vehicles].map((x) => x.root));
    this.painted = '';
    this.snow.points.visible = biome.snow;
    Object.assign(this.stage.air, { color: biome.sky, part: biome.tint });
  }
  private demolish(): void {
    // Rend la mémoire graphique. Les modèles gardés en réserve par le village se rechargent seuls au besoin.
    this.land.traverse((o) => { if (o instanceof InstancedMesh) o.dispose(); if (o instanceof Mesh) o.geometry.dispose(); });
    this.land.clear();
    this.village.dispose();
    forgetGeometry();
  }

  private makeClouds(): void {
    const spots = [[-34, -9, 1.5], [32, -12, 1.7], [-29, 24, 1.8], [31, 22, 1.4], [4, 37, 1.6], [-13, 36, 1.1], [18, 34, 1.2]] as const;
    [1, 2].forEach((seed) => {
      const mesh = new InstancedMesh(cloudModel(seed), solid, 4);
      const o = new Object3D();
      let n = 0;
      spots.forEach(([a, b, k], i) => { if (i % 2 !== seed - 1) return; const [x, z] = uv(a, b); o.position.set(x, -7.5 + (i % 3), z); o.scale.setScalar(k); o.rotation.y = i; o.updateMatrix(); mesh.setMatrixAt(n++, o.matrix); });
      mesh.count = n; mesh.frustumCulled = false;
      this.clouds.add(mesh);
    });
  }

  /** Remet toute la scène en accord avec l'état. */
  resync(animate: boolean): void {
    const s = this.game.state;
    if (s.continent !== this.continent) this.build();
    this.forest.sync(s, animate);
    this.village.sync(s, animate);
    this.syncChain(animate);
    this.workers.sync(s);
    this.paint();
    if (s.bonus) this.spawnBonus(s.bonus.id); else this.bonus.clear();
  }
  private syncChain(animate: boolean): void {
    const s = this.game.state, stage = sawmillStage(s.producers.scierie);
    this.line.sync(stage, s.operators.scierie);
    this.operators.sync(s.operators, stage, animate);
    this.workshops.sync(s);
    this.vehicles.sync(s);
  }
  private painted = '';
  private paint(): void {
    const s = this.game.state, streets = streetsOf(s), key = streets.join();
    if (key === this.painted) return;
    this.painted = key;
    this.terrain.paint(new Set(s.zones), streets);
  }

  focusZone(id: ZoneId, instant = false): void {
    if (id === 'clairiere') { const { width, height, visibleUnits } = this.stage, [x, z] = uv(0, width > height && visibleUnits < 17 ? -3 : -1.8); this.stage.focus(x, z, instant); return; }
    const c = ZONE_CENTER[id];
    this.stage.focus(c.x, c.z, instant);
  }

  private spawnBonus(id: BonusId): void {
    const t = this.stage.target;
    this.bonus.spawn(id, t.x, t.z);
  }

  private listen(): void {
    const g = this.game, P = this.particles;
    g.on('chop', (e) => {
      const t = this.forest.trees[e.zone][e.tree]!;
      const dir = (e.tree * 2.4 + g.state.stats.taps * 1.1) % 6.28;
      P.chips(t.x + Math.SQRT1_2 * 0.2, t.y, t.z + Math.SQRT1_2 * 0.2, e.crit ? 14 : 6, e.crit);
      P.leaves(t.x, t.y + t.height * 0.7, t.z, e.felled ? 5 : 2, LEAVES[t.species]);
      this.stage.project(t.x, t.y + Math.min(3, t.height * 0.62), t.z, v);
      this.events.floater(v.x, v.y, e.full && e.wood < 1 ? 'plein' : e.crit ? 'parfait' : 'bois', e.wood);
      if (e.felled) { t.fell(this.fallDirection(t)); t.setGrowth(0); if (e.crit) this.stage.bump(0.06); }
      else t.hit(dir, e.crit ? 1.6 : 1);
    });
    g.on('tend', (e) => {
      const t = this.forest.trees[e.zone][e.tree]!;
      t.hit(0, 0.8);
      P.spark(t.x + 0.2, t.y + 0.3, t.z + 0.2, 4, [C.waterLight, C.water, C.birch2], 0.45);
    });
    g.on('grown', (e) => {
      const t = this.forest.trees[e.zone][e.tree]!;
      t.setGrowth(1);
      P.leaves(t.x, t.y + 1.6, t.z, 4, LEAVES[t.species]);
    });
    g.on('start', (e) => { if (e.id === 'etuve') { this.line.bake(); this.village.bounce('etuve'); } else { this.line.start(); this.village.bounce('machine'); } });
    g.on('dry', (e) => {
      P.smoke(KILN.at.x, 1.4, KILN.at.z);
      this.stage.project(CAMP.plankPile.x, 1.2, CAMP.plankPile.z, v);
      this.events.floater(v.x, v.y, 'planches', e.planks);
    });
    g.on('saw', (e) => {
      P.chips(LINE.machine, 0.7, LINE.z + 0.4, 10, true);
      const pile = g.rates.drying ? KILN.wet : CAMP.plankPile;
      this.stage.project(pile.x, 1.2, pile.z, v);
      this.events.floater(v.x, v.y, 'planches', e.planks);
      this.tip.owed += e.coins;
    });
    g.on('sell', (e) => {
      const { x, z } = CAMP.truckStop;
      this.line.sell();
      this.vehicles.depart();
      P.spark(x, 1.4, z, 12);
      this.stage.project(x, 1.9, z, v);
      this.events.floater(v.x, v.y, 'pieces', e.coins);
    });
    g.on('buy', (e) => {
      const s = g.state;
      this.village.sync(s, true);
      this.syncChain(true);
      this.workers.sync(s);
      this.paint();
      if (e.kind === 'zone') { this.forest.sync(s, true); this.focusZone(e.id as ZoneId); this.stage.setZoom(1); }
      if (e.kind === 'nursery') this.celebrate('pepiniere');
      if (e.kind === 'workshop') this.celebrate(e.id);
      if (e.kind === 'upgrade') { if (e.id === 'route') this.village.bounce('pont-couvert'); this.celebrate(`${e.id}0`); }
      if (e.kind === 'foreman') this.celebrate(FOREMAN_AT[e.id as Step]);
      if (e.kind === 'producer') {
        const key = { apprenti: s.producers.apprenti >= 15 ? 'case1' : 'tente1', bucheron: 'refuge', scierie: 'scierie', etuve: 'etuve', tracteur: 'garage', camion: 'garage2', abatteuse: 'atelier0' }[e.id];
        if (key && this.village.positionOf(key)) { this.celebrate(key); if (e.id === 'scierie') for (const k of ['machine', 'machine1', 'stock-bois', 'stock-humides', 'stock-planches']) this.village.bounce(k); }
        else P.spark(CAMP.truckStop.x, 0.6, CAMP.truckStop.z, 10);
      }
      if (e.kind === 'axe') { const t = this.stage.target; P.spark(t.x + 1.4, 1, t.z + 1.4, 22, undefined, 1.3); }
    });
    g.on('rush', (e) => {
      const at = e.stage === 'bois' ? CAMP.logPile : e.stage === 'planches' ? { x: LINE.machine, z: LINE.z } : e.stage === 'sechage' ? KILN.at : CAMP.truckStop;
      P.spark(at.x, 1.5, at.z, 24, undefined, 1.2);
      this.village.bounce(FOREMAN_AT[e.stage]);
    });
    g.on('orderPaid', () => P.spark(CAMP.truckStop.x, 1.4, CAMP.truckStop.z, 30, undefined, 1.4));
    g.on('travel', () => { this.resync(false); this.stage.setZoom(1, true); this.focusZone(g.state.zone, true); });
    g.on('evolve', (e) => {
      const { x, z } = this.positionOf('scierie')!;
      P.spark(x, 1.6, z, 34, undefined, 1.5);
      P.dust(LINE.machine, 0, LINE.z, 16, 2.2);
      if (e.stage === 5) this.celebrate('scierie2');
    });
    g.on('bonusSpawn', (e) => this.spawnBonus(e.id));
    g.on('bonusEnd', () => this.bonus.end());
    g.on('bonusTaken', () => { P.spark(this.bonus.x, this.bonus.y + 0.6, this.bonus.z, 30, undefined, 1.3); this.bonus.clear(); });
    g.on('prestige', () => { this.resync(false); this.focusZone('clairiere', true); });
    g.on('reset', () => { this.resync(false); this.focusZone(g.state.zone, true); });
  }

  private celebrate(key: string): void {
    const i = this.village.positionOf(key);
    if (!i) return;
    this.village.bounce(key);
    this.particles.spark(i.x, i.y + 1.2, i.z, 14, undefined, 1.05);
    this.particles.dust(i.x, i.y, i.z, 9, 1.3);
  }

  /** Tombe vers la gauche ou la droite de l'écran, du côté le plus libre. */
  private fallDirection(t: TreeView): number {
    const c = this.stage.target;
    const side = (t.x - c.x) - (t.z - c.z) > 0 ? 1 : -1;
    const [x, z] = uv(side, 0.25 + Math.random() * 0.4);
    return Math.atan2(x, z);
  }
  private landed(t: TreeView): void {
    this.particles.dust(t.x, t.y, t.z, 13, 1.7);
    this.particles.leaves(t.x, t.y + 0.8, t.z, 14, LEAVES[t.species], 1.6);
    this.particles.dropLogs(t.x, t.y, t.z, 3);
    this.events.land();
  }

  /** Arbre le plus proche du doigt, avec une zone tactile généreuse. */
  pick(px: number, py: number): { zone: ZoneId; tree: number } | null {
    let best: { zone: ZoneId; tree: number } | null = null, score = Infinity;
    const scale = 1 / this.stage.unitsPerPixel;
    for (const z of ZONES) {
      if (!this.game.state.zones.includes(z.id)) continue;
      this.forest.trees[z.id].forEach((t, i) => {
        this.stage.project(t.x, t.y, t.z, v);
        const x = v.x, y = v.y;
        const top = Math.max(0.5, Math.min(t.height * 0.86, 6)) * scale * 0.777;
        const k = Math.max(0, Math.min(1, (y - py) / top));
        const d = Math.hypot(px - x, py - (y - k * top));
        const radius = Math.max(30, 1.05 * scale * (0.55 + 0.45 * Math.min(1, t.growth + 0.3)));
        // À distance égale, préfère un arbre adulte puis celui de devant.
        const value = d + (t.growth < 1 ? 14 : 0) - (y / this.stage.height) * 8;
        if (d < radius && value < score) { score = value; best = { zone: z.id, tree: i }; }
      });
    }
    return best;
  }

  /* ------------------------------------------------------------ Bâtiments */

  /** Centre d'un bâtiment, ou null s'il n'existe pas encore. Un terrain à bâtir compte : on peut le toucher. */
  positionOf(id: BuildingId): { x: number; z: number } | null {
    if (id === 'bois') return CAMP.logPile;
    if (id === 'planches') return CAMP.plankPile;
    if (id === 'humides' || id === 'etuve') return this.game.rates.drying ? (id === 'etuve' ? KILN.at : KILN.wet) : null;
    if (id === 'scierie') return { x: LINE.machine, z: LINE.z - 0.3 };
    if (id === 'camion') return CAMP.truckStop;
    return this.game.canOpen(id) ? SHOPS[id] : null;
  }
  private topOf(id: BuildingId): number {
    if (id === 'bois' || id === 'humides' || id === 'planches') return this.line.top(id) + 0.3;
    if (id === 'etuve') return 2.1;
    const s = this.game.state;
    if (id === 'scierie') return [0, 1.7, 2.6, 2.3, 2.4, 2.4][sawmillStage(s.producers.scierie)]!;
    return id === 'camion' ? 1.8 : s.workshops[id] ? 2.2 : 1.5;
  }
  /** Point d'accroche d'une bulle, en pixels : au-dessus du bâtiment, ou à son pied. */
  anchorScreen(id: BuildingId, foot = false): { x: number; y: number } | null {
    const at = this.positionOf(id);
    if (!at) return null;
    if (foot) {
      const twin = sawmillStage(this.game.state.producers.scierie) >= 5;
      if (id === 'scierie' || (id === 'humides' && twin)) this.stage.project(id === 'scierie' ? LINE.machine + 0.2 : at.x, 0, (twin ? LINE_Z[1] : LINE.z) + 0.95, v);
      else if (id === 'camion') this.stage.project(at.x + 0.75, 0, at.z + 0.75, v);
      else this.stage.project(at.x, 0, at.z + 0.75, v);
    } else this.stage.project(at.x, this.topOf(id), at.z, v);
    return { x: v.x, y: v.y };
  }
  /** Bâtiment sous le doigt. */
  buildingAt(px: number, py: number): BuildingId | null {
    let best: BuildingId | null = null, score = 1;
    const scale = 1 / this.stage.unitsPerPixel;
    for (const id of BUILDINGS) {
      const at = this.positionOf(id);
      if (!at) continue;
      this.stage.project(at.x, 0, at.z, v);
      const top = this.topOf(id) * 0.7 * scale * 0.777, k = Math.max(0, Math.min(1, (v.y - py) / top));
      const d = Math.hypot(px - v.x, py - (v.y - k * top)) / Math.max(28, (id === 'scierie' ? 1.7 : id === 'camion' ? 1.3 : 1.05) * scale);
      if (d < score) { score = d; best = id; }
    }
    return best;
  }
  private tipAt(id: WorkshopId, coins: number): void {
    const at = SHOPS[id], p = this.stage.project(at.x, 1.3, at.z, v);
    if (p.x > 20 && p.x < this.stage.width - 20 && p.y > this.stage.insets.top) this.events.floater(p.x, p.y, 'atelier', coins);
  }
  /** Chacun son tour, un atelier affiche ce qu'il vient de rapporter. */
  private showTips(dt: number): void {
    this.tip.left -= dt;
    if (this.tip.left > 0) return;
    // Restes vendus en sciant à la main : regroupés, pour ne pas couvrir la scène de chiffres.
    const mill = this.tip.owed >= 1 ? WORKSHOPS.find((w) => w.source === 'sciage' && this.game.state.workshops[w.id] > 0) : undefined;
    if (mill) { this.tipAt(mill.id, this.tip.owed); this.tip.owed = 0; this.tip.left = 1.2; return; }
    const open = WORKSHOPS.filter((w) => this.game.state.workshops[w.id] > 0);
    this.tip.left = TIP_EVERY / Math.max(1, open.length * 0.6);
    const w = open[this.tip.next++ % Math.max(1, open.length)];
    const coins = w ? this.game.workshopIncome(w.id) * this.tip.left * open.length : 0;
    if (w && coins >= 1) this.tipAt(w.id, coins);
  }

  screenOf(zone: ZoneId, tree: number): { x: number; y: number } {
    const t = this.forest.trees[zone][tree]!;
    this.stage.project(t.x, t.y + 0.7, t.z, v);
    return { x: v.x, y: v.y };
  }
  bonusScreen(): { x: number; y: number } | null {
    if (!this.bonus.active) return null;
    this.stage.project(this.bonus.x, this.bonus.y + (this.bonus.active === 'montgolfiere' ? 0.9 : 0.5), this.bonus.z, v);
    return { x: v.x, y: v.y };
  }

  render(dt: number): void {
    const s = this.game.state;
    const d = Math.max(0, Math.min(dt, 0.1));
    this.time += d;
    shared.uTime.value = this.time;
    const boost = s.boosts.boost > 0 ? 1.8 : 1;
    shared.uWind.value += ((s.boosts.boost > 0 ? 1.7 : 1) - shared.uWind.value) * Math.min(1, d * 2);
    for (const zone of s.zones) {
      const list = this.forest.trees[zone];
      s.trees[zone].forEach((t, i) => { const view = list[i]!; if (!view.falling) view.setGrowth(t.growth >= 1 ? 1 : Math.floor(t.growth * 40) / 40); });
    }
    this.forest.update(d, this.time);
    this.village.update(d);
    const g = this.game, r = g.rates;
    const shown = (id: StorageId, amount: number) => (amount < 1 && !g.draining(id) ? 0 : Math.max(1e-6, g.fill(id)));
    const trip = s.operators.camion ? null : g.progress('camion');
    const sawing = g.draining('bois'), selling = g.draining('planches'), drying = r.drying && g.draining('humides');
    this.village.baking = drying || g.progress('etuve') !== null;
    this.line.update(d, {
      wood: shown('bois', s.wood), wet: r.drying ? shown('humides', s.wet) : 0, planks: shown('planches', s.planks), sawing, drying,
      work: r.saw > 0 ? g.flow.sawn / r.saw : 0.6, blocked: g.isFull(r.drying ? 'humides' : 'planches'),
    });
    if (biome.snow) this.snow.follow(this.stage.target);
    this.workshops.update(d, sawing, selling || trip !== null);
    this.operators.update(d, { scierie: sawing, etuve: drying, camion: selling });
    this.showTips(d);
    this.workers.update(d, boost);
    this.vehicles.update(d, boost, trip, selling);
    this.bonus.update(d);
    this.particles.update(d);
    this.clouds.position.set(Math.sin(this.time * 0.05) * 1.5, Math.sin(this.time * 0.2) * 0.3, 0);
    this.ambientLeaf -= d;
    if (this.ambientLeaf <= 0) {
      this.ambientLeaf = 0.7;
      const zone = s.zones[Math.floor(Math.random() * s.zones.length)]!;
      const list = this.forest.trees[zone], t = list[Math.floor(Math.random() * list.length)]!;
      if (t.growth >= 1) this.particles.leaves(t.x, t.y + t.height * 0.7, t.z, 1, LEAVES[t.species]);
    }
    this.stage.render(dt);
  }
}
