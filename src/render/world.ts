import { InstancedMesh, Object3D, Vector3 } from 'three';
import { ZONES, type BonusId, type StorageId, type ZoneId } from '../config/balance';
import type { Game } from '../core/game';
import { BonusView } from './bonus';
import { Forest, LEAVES, type TreeView } from './forest';
import { CAMP, ZONE_CENTER } from './layout';
import { Line } from './line';
import { shared, solid } from './material';
import { C, uv } from './palette';
import { Particles } from './particles';
import { Stage } from './stage';
import { cloudModel, Terrain } from './terrain';
import { Vehicles } from './vehicles';
import { BLOCKERS, sawmillStage, Village } from './village';
import { Workers } from './workers';

export interface WorldEvents {
  /** Texte flottant demandé par la scène, en pixels écran. */
  floater: (x: number, y: number, kind: 'bois' | 'parfait' | 'plein' | 'planches' | 'pieces', value: number) => void;
  land: () => void;
}
const v = new Vector3();

/** Assemble la scène et traduit les événements du jeu en animations. */
export class World {
  readonly stage: Stage;
  readonly particles = new Particles();
  readonly forest: Forest;
  readonly village: Village;
  private terrain = new Terrain();
  private line: Line;
  private workers: Workers;
  private vehicles: Vehicles;
  readonly bonus: BonusView;
  private clouds = new Object3D();
  private time = 0;
  private ambientLeaf = 0;

  constructor(canvas: HTMLCanvasElement, private game: Game, private events: WorldEvents) {
    this.stage = new Stage(canvas);
    this.forest = new Forest(this.particles, BLOCKERS);
    this.village = new Village(this.particles);
    this.line = new Line(this.particles);
    this.workers = new Workers(this.forest, this.particles);
    this.vehicles = new Vehicles(this.forest, this.particles);
    this.bonus = new BonusView(this.particles);
    this.makeClouds();
    this.stage.scene.add(this.terrain.root, this.forest.root, this.village.root, this.line.root, this.workers.root, this.vehicles.root, this.bonus.root, this.particles.root, this.clouds);
    this.forest.onLand = (t) => this.landed(t);
    this.listen();
    this.resync(false);
    this.focusZone(game.state.zone, true);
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
    this.forest.sync(s, animate);
    this.village.sync(s, animate);
    this.line.sync(s, sawmillStage(s.producers.scierie));
    this.workers.sync(s);
    this.vehicles.sync(s);
    this.paint();
    if (s.bonus) this.spawnBonus(s.bonus.id); else this.bonus.clear();
  }
  private paint(): void {
    const s = this.game.state;
    this.terrain.paint(new Set(s.zones), s.upgrades.includes('route'), s.producers.camion > 0);
  }

  focusZone(id: ZoneId, instant = false): void {
    if (id === 'clairiere') { const [x, z] = uv(0, this.stage.visibleUnits < 17 ? 3.4 : -0.6); this.stage.focus(x, z, instant); return; }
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
    g.on('saw', (e) => {
      this.line.saw();
      this.village.bounce(g.state.producers.scierie ? 'machine' : 'chevalet');
      this.stage.project(CAMP.plankPile.x, 1.2, CAMP.plankPile.z, v);
      this.events.floater(v.x, v.y, 'planches', e.planks);
    });
    g.on('sell', (e) => {
      const { x, z } = CAMP.plankPile;
      this.line.sell();
      P.spark(x, 0.8, z, 10);
      this.stage.project(x + 0.9, 1.3, z - 0.9, v);
      this.events.floater(v.x, v.y, 'pieces', e.coins);
    });
    g.on('buy', (e) => {
      const s = g.state;
      this.village.sync(s, true);
      this.line.sync(s, sawmillStage(s.producers.scierie));
      this.workers.sync(s);
      this.vehicles.sync(s);
      if (e.kind === 'zone') { this.forest.sync(s, true); this.paint(); this.focusZone(e.id as ZoneId); this.stage.setZoom(1); }
      if (e.kind === 'nursery') this.celebrate('pepiniere');
      if (e.kind === 'storage') this.celebrate(`stock-${e.id}`);
      if (e.kind === 'upgrade') { if (e.id === 'route') this.paint(); this.celebrate(`${e.id}0`); }
      if (e.kind === 'producer') {
        if (e.id === 'camion') this.paint();
        const key = { apprenti: s.producers.apprenti >= 15 ? 'case1' : 'tente1', bucheron: 'refuge', scierie: 'scierie', tracteur: 'garage', camion: 'garage2', abatteuse: 'atelier0' }[e.id];
        if (key && this.village.positionOf(key)) { this.celebrate(key); if (e.id === 'scierie') this.village.bounce('machine'); }
        else P.spark(CAMP.truckStop.x, 0.6, CAMP.truckStop.z, 10);
      }
      if (e.kind === 'axe') { const t = this.stage.target; P.spark(t.x + 1.4, 1, t.z + 1.4, 22, undefined, 1.3); }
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
    this.line.update(d, { wood: shown('bois', s.wood), planks: shown('planches', s.planks), sawing: g.draining('bois'), work: r.saw > 0 ? g.flow.sawn / r.saw : 0, blocked: g.isFull('planches') });
    this.workers.update(d, boost);
    this.vehicles.update(d, boost);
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
