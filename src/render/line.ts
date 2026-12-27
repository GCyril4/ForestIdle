import { DynamicDrawUsage, Euler, InstancedMesh, Matrix4, Mesh, Object3D, Quaternion, Vector3, type BufferGeometry } from 'three';
import { CRAFT, type StorageId } from '../config/balance';
import { CAMP, KILN, LINE, LINE_Z } from './layout';
import { solid } from './material';
import { sawBlade } from './models/buildings';
import { beltLog, beltPlank, BELT_Y, BENCH_Y, bladesFor, fit, KILN_Y, LOG_LENGTH, LOG_R, longSaw, MACHINE_LENGTH, pileLog, pilePlank, pileTop, RACK_TIERS, rackTier, sawFrame, slat, slots, wetPlank } from './models/line';
import { sawyer } from './models/people';
import type { Particles } from './particles';

/** Ce que la chaîne doit montrer, lu dans la partie à chaque image. */
export interface LineStatus {
  /** Remplissage des stocks, de 0 à 1. Jamais tout à fait 0 si des marchandises ne font qu'y passer. */
  wood: number; wet: number; planks: number;
  /** La scierie travaille. */
  sawing: boolean;
  /** Part de la capacité de sciage réellement utilisée, de 0 à 1. */
  work: number;
  /** Le stock d'après est plein : plus rien ne peut sortir de la machine. */
  blocked: boolean;
  /** Le séchoir travaille. */
  drying: boolean;
}

interface Item { d: number }
/** Objet qui passe d'un point à un autre, en cloche. */
interface Hop { log: boolean; t: number; time: number; from: Vector3; to: Vector3; high: number; then?: () => void }
/** Une ligne de sciage : ce qui entre dans la machine et ce qui en sort. */
interface Track { z: number; entering: Item[]; leaving: Item[]; sinceLog: number }

const HIDDEN = new Matrix4().makeScale(0, 0, 0);
const m = new Matrix4(), q = new Quaternion(), e = new Euler(), p = new Vector3(), s = new Vector3();
const put = (mesh: InstancedMesh, i: number, x: number, y: number, z: number, ry = 0, rz = 0, k = 1) => mesh.setMatrixAt(i, m.compose(p.set(x, y, z), q.setFromEuler(e.set(0, ry, rz)), s.set(k, k, k)));

/* Tout ce qui règle l'allure est ici : la scène doit rester reposante, même en fin de partie. */
/** Vitesse des rondins, en unités par seconde, selon l'allure de la scierie (0 à 5). */
const SPEED = [0, 0, 0.3, 0.38, 0.45, 0.45];
/** Écart entre deux rondins. */
const GAP = 1.55;
/** Durée des trajets en cloche : rondin posé, planches rangées, planches vendues. */
const LOAD_TIME = 0.95, STACK_TIME = 0.85, SELL_TIME = 0.95;
/** Séchoir : secondes entre deux fournées et temps passé au chaud. */
const BAKE_EVERY = 2.6, BAKE_TIME = 1.3;
/** Scie à bras : secondes par bûche et allers-retours par seconde. */
const BENCH_SECONDS = 7, STROKES = 0.5;
/** Tours par seconde des lames circulaires, et battements par seconde du cadre. */
const BLADE_TURNS = 0.45, FRAME_BEATS = 0.7;

const SLAT_GAP = 0.22;
const LOGS = 24, PLANKS = 72;
const STOCKS = ['bois', 'humides', 'planches'] as const;
const ease = (k: number) => k * k * (3 - 2 * k);

/** Le sciage vu de près : deux tas qui montrent les stocks, puis la scie à bras, le cadre ou les tapis. */
export class Line {
  readonly root = new Object3D();
  private piles: Record<StorageId, { mesh: InstancedMesh; tier: number; shown: number; pop: number }>;
  /** Longueur des deux tapis. */
  private readonly entry = LINE.inTo - LINE.inFrom; private readonly exit = LINE.outTo - LINE.outFrom;
  private baking = 0; private bakeFor = 0;
  /** Fournées en cours : secondes avant que chacune ressorte. */
  private oven: number[] = [];
  private slats: InstancedMesh; private logs: InstancedMesh; private planks: InstancedMesh; private blades: InstancedMesh;
  private frameMesh: Mesh; private longSaw: Mesh; private sawyers: Mesh[];
  private tracks: Track[] = LINE_Z.map((z) => ({ z, entering: [], leaving: [], sinceLog: GAP }));
  private hops: Hop[] = [];
  private stage = 0;
  private crew = false;
  private speed = 0; private travel = 0; private burst = 0; private turn = 0; private puff = 0;
  /** Bûche sur le banc : état, avancement de 0 à 1 et phase du va-et-vient. */
  private bench = { state: 'vide' as 'vide' | 'arrive' | 'scie', cut: 0, stroke: 0, effort: 0, dust: 0, quick: false };

  /** kiln : les planches sortent humides de la scie et passent par un séchoir. */
  constructor(private particles: Particles, private kiln: boolean) {
    const make = (g: BufferGeometry, n: number) => {
      const o = new InstancedMesh(g, solid, n);
      o.instanceMatrix.setUsage(DynamicDrawUsage);
      o.castShadow = o.receiveShadow = true; o.frustumCulled = false;
      for (let i = 0; i < n; i++) o.setMatrixAt(i, HIDDEN);
      this.root.add(o);
      return o;
    };
    const single = (g: BufferGeometry) => { const o = new Mesh(g, solid); o.castShadow = o.receiveShadow = true; o.visible = false; this.root.add(o); return o; };
    const most = (k: StorageId) => slots(k, RACK_TIERS - 1).length;
    const pile = (k: StorageId, g: BufferGeometry, at: { x: number; z: number }) => { const mesh = make(g, most(k)); mesh.position.set(at.x, 0, at.z); return { mesh, tier: -1, shown: 0, pop: 0 }; };
    this.piles = { bois: pile('bois', pileLog(), CAMP.logPile), humides: pile('humides', wetPlank(), KILN.wet), planches: pile('planches', pilePlank(), CAMP.plankPile) };
    this.slats = make(slat(), (Math.ceil((this.entry + this.exit) / SLAT_GAP) + 2) * 2);
    this.slats.castShadow = false;
    this.logs = make(beltLog(), LOGS);
    this.planks = make(beltPlank(), PLANKS);
    this.blades = make(sawBlade(), 6);
    this.frameMesh = single(sawFrame());
    this.longSaw = single(longSaw());
    this.sawyers = [single(sawyer(0)), single(sawyer(1))];
  }

  /** stage : allure de la scierie, de 1 à 5. crew : elle a son opérateur. */
  sync(stage: number, crew: boolean): void {
    this.crew = crew;
    if (stage !== this.stage) {
      // Nouvelle allure : la ligne repart vide, les objets en vol finissent leur trajet.
      for (const t of this.tracks) { t.entering = []; t.leaving = []; t.sinceLog = GAP; }
      this.bench.state = 'vide';
      this.hops = this.hops.filter((h) => !h.log);
    }
    this.stage = stage;
    for (const k of STOCKS) {
      const pile = this.piles[k], tier = rackTier(stage);
      if (tier === pile.tier) continue;
      pile.tier = tier;
      slots(k, tier).forEach((at, i) => pile.mesh.setMatrixAt(i, k === 'bois' ? at : fit(at)));
      pile.mesh.instanceMatrix.needsUpdate = true;
    }
    this.frameMesh.visible = stage === 2;
    this.longSaw.visible = stage === 1;
  }

  /** Hauteur du tas affiché. */
  top(k: StorageId): number { const pile = this.piles[k]; return pileTop(k, pile.tier, pile.shown); }
  private hop(log: boolean, from: Vector3, to: Vector3, time: number, high: number, then?: () => void): void {
    if (this.hops.length < 30) this.hops.push({ log, from, to, t: 0, time, high, then });
    else then?.();
  }
  /** Des planches côte à côte rejoignent leur tas : celui des planches humides s'il y a un séchoir. */
  private stack(x: number, y: number, z: number, high: number, dry = !this.kiln): void {
    const id = dry ? 'planches' : 'humides', to = dry ? CAMP.plankPile : KILN.wet;
    for (const side of this.sides()) this.hop(false, new Vector3(x, y, z + side), new Vector3(to.x, this.top(id), to.z + side), STACK_TIME, high, () => { this.piles[id].pop = 1; });
  }
  /** Le joueur lance une fournée : le séchoir chauffe le temps qu'elle dure. */
  bake(): void { this.bakeFor = CRAFT.drySeconds; this.baking = 0; }
  /** Les planches humides entrent d'un côté du séchoir et ressortent sèches de l'autre. */
  private runKiln(dt: number, now: LineStatus): void {
    this.bakeFor -= dt;
    this.baking -= dt;
    this.oven = this.oven.map((t) => t - dt);
    if (this.oven[0]! <= 0) { this.oven.shift(); this.stack(KILN.at.x + KILN.length / 4, KILN_Y, KILN.at.z, 0.35, true); }
    if (!(now.drying || this.bakeFor > BAKE_TIME) || this.baking > 0) return;
    this.baking = BAKE_EVERY;
    for (const side of this.sides()) this.hop(false, new Vector3(KILN.wet.x, this.top('humides'), KILN.wet.z + side), new Vector3(KILN.at.x - KILN.length / 4, KILN_Y, KILN.at.z + side), LOAD_TIME, 0.4);
    this.oven.push(LOAD_TIME + BAKE_TIME);
  }

  /** Le joueur lance un passage à la scie : elle tourne le temps qu'il dure. */
  start(): void {
    this.burst = CRAFT.sawSeconds + 0.2;
    if (this.stage !== 1) return;
    this.bench.state = 'vide';
    this.bench.quick = true;
  }
  /** Le joueur vend : des planches quittent le tas vers la route. */
  sell(): void {
    for (const side of [-1, 0, 1]) this.hop(false, new Vector3(CAMP.plankPile.x, this.top('planches'), LINE.z + side * 0.26), new Vector3(CAMP.truckStop.x, 0.5, CAMP.truckStop.z + side * 0.26), SELL_TIME + side * 0.07, 0.9);
  }

  update(dt: number, now: LineStatus): void {
    this.fillPiles(dt, now);
    this.burst -= dt;
    if (this.kiln) this.runKiln(dt, now);
    if (this.stage === 1) this.runBench(dt, now);
    else if (this.stage >= 2) this.runTracks(dt, now);
    this.moveHops(dt);
    this.draw();
  }

  private fillPiles(dt: number, now: LineStatus): void {
    for (const k of STOCKS) {
      const pile = this.piles[k], total = slotCount(k, pile.tier), fill = k === 'bois' ? now.wood : k === 'humides' ? now.wet : now.planks;
      const want = fill <= 0 ? 0 : Math.max(1, Math.min(total, Math.round(fill * total)));
      // Un peu d'inertie : le tas ne clignote pas quand le stock oscille autour d'une pièce.
      if (want === 0 || want === total || Math.abs(fill * total - pile.shown) > 0.8) { if (want > pile.shown) pile.pop = Math.max(pile.pop, 0.6); pile.shown = want; }
      pile.mesh.count = pile.shown;
      pile.mesh.visible = pile.shown > 0;
      pile.pop *= Math.exp(-dt * 4);
      pile.mesh.scale.y = 1 + pile.pop * 0.08;
    }
  }

  /** Première allure : deux scieurs, une bûche à la fois. */
  private runBench(dt: number, now: LineStatus): void {
    const b = this.bench, working = this.crew ? now.sawing : b.quick;
    if (b.state === 'vide' && working && (!now.blocked || b.quick)) {
      b.state = 'arrive';
      this.hop(true, new Vector3(CAMP.logPile.x + 0.2, this.top('bois'), LINE.z), new Vector3(LINE.machine, BENCH_Y, LINE.z), b.quick ? 0.5 : LOAD_TIME * 1.3, 0.7, () => { if (b.state === 'arrive') { b.state = 'scie'; b.cut = 0; } });
    }
    const pull = b.state === 'scie' && (!now.blocked || b.quick) ? 1 : 0;
    b.effort += (pull - b.effort) * Math.min(1, dt * 2.5);
    b.stroke += dt * b.effort * STROKES * (b.quick ? 1.8 : 1) * Math.PI * 2;
    if (b.state !== 'scie') return;
    b.cut += (dt * b.effort) / (b.quick ? CRAFT.sawSeconds - 0.9 : BENCH_SECONDS);
    b.dust -= dt * b.effort;
    if (b.dust <= 0) { b.dust = 1 / STROKES; this.particles.chips(LINE.machine, BENCH_Y - 0.15, LINE.z + 0.1, 2); }
    if (b.cut >= 1) { b.state = 'vide'; b.quick = false; this.stack(LINE.machine, BENCH_Y, LINE.z, 0.6); }
  }

  /** Allures suivantes : les rondins glissent jusqu'à la lame, les planches jusqu'à leur tas. */
  private runTracks(dt: number, now: LineStatus): void {
    const active = this.tracks.slice(0, this.stage >= 5 ? 2 : 1);
    const working = now.sawing || this.burst > 0, busy = active.some((t) => t.entering.length + t.leaving.length > 0);
    // Plein en aval : tout s'arrête, bûches comprises. Plus de bois : le tapis finit de se vider.
    const full = SPEED[this.stage]! * (0.7 + 0.3 * Math.min(1, now.work));
    const goal = now.blocked && !working ? 0 : working ? full : busy ? SPEED[2]! : 0;
    this.speed += (goal - this.speed) * Math.min(1, dt * 2);
    const step = this.speed * dt, pace = Math.min(1, this.speed / SPEED[2]!);
    this.travel += step;
    this.turn += dt * pace;

    const middle = this.entry + MACHINE_LENGTH / 2;
    active.forEach((t, i) => {
      t.sinceLog += step;
      if (working && t.sinceLog >= GAP) {
        // La seconde ligne part en décalé.
        t.sinceLog = i === 1 && !t.entering.length && !t.leaving.length ? GAP / 2 : 0;
        const item: Item = { d: 0 };
        this.hop(true, new Vector3(CAMP.logPile.x + 0.2, this.top('bois'), LINE.z), new Vector3(LINE.inFrom + LOG_LENGTH / 2, BELT_Y + LOG_R, t.z), LOAD_TIME, 0.4, () => { item.d = LOG_LENGTH / 2; t.entering.push(item); });
      }
      for (const it of t.entering) it.d += step;
      if (t.entering[0] && t.entering[0].d >= middle) {
        t.entering.shift();
        t.leaving.push({ d: -MACHINE_LENGTH / 2 });
        this.particles.chips(LINE.machine + 0.2, 0.05, t.z + 0.55, 2);
      }
      for (const it of t.leaving) it.d += step;
      if (t.leaving[0] && t.leaving[0].d >= this.exit - LOG_LENGTH * 0.4) this.stack(LINE.outFrom + t.leaving.shift()!.d, BELT_Y, t.z, 0.35);
    });
    this.puff -= dt * pace;
    if (this.puff <= 0 && this.stage >= 3) { this.puff = 1.1; this.particles.smoke(LINE.machine + 0.45, BELT_Y + 1.2, active[Math.floor(Math.random() * active.length)]!.z - 0.3); }
  }
  private moveHops(dt: number): void {
    const landed: Hop[] = [];
    this.hops = this.hops.filter((h) => { h.t += dt / h.time; if (h.t < 1) return true; landed.push(h); return false; });
    for (const h of landed) h.then?.();
  }
  /** Position des planches côte à côte : deux, puis trois quand la scierie a plusieurs lames. */
  private sides(): readonly number[] { return this.stage >= 3 ? [-0.24, 0, 0.24] : [-0.13, 0.13]; }

  private draw(): void {
    let logs = 0, planks = 0;
    const log = (x: number, y: number, z: number, rz = 0) => { if (logs < LOGS) put(this.logs, logs++, x, y, z, 0, rz); };
    const plank = (x: number, y: number, z: number, rz = 0) => { if (planks < PLANKS) put(this.planks, planks++, x, y, z, 0, rz); };
    for (const t of this.tracks) {
      for (const i of t.entering) log(LINE.inFrom + i.d, BELT_Y + LOG_R, t.z);
      for (const i of t.leaving) for (const side of this.sides()) plank(LINE.outFrom + i.d, BELT_Y, t.z + side);
    }
    for (const h of this.hops) {
      const k = ease(Math.min(1, h.t)), x = h.from.x + (h.to.x - h.from.x) * k, z = h.from.z + (h.to.z - h.from.z) * k;
      const y = h.from.y + (h.to.y - h.from.y) * k + Math.sin(k * Math.PI) * h.high, tilt = Math.cos(k * Math.PI) * 0.22 * Math.sin(k * Math.PI);
      if (h.log) log(x, y, z, tilt); else plank(x, y, z, tilt);
    }
    if (this.stage === 1) this.drawBench(log); else for (const o of this.sawyers) o.visible = false;
    this.finish(this.logs, logs); this.finish(this.planks, planks);

    let n = 0, blades = 0;
    if (this.stage >= 3) for (const z of this.stage >= 5 ? LINE_Z : LINE_Z.slice(0, 1)) {
      for (const [from, length] of [[LINE.inFrom, this.entry], [LINE.outFrom, this.exit]] as const) for (let x = this.travel % SLAT_GAP; x < length; x += SLAT_GAP) put(this.slats, n++, from + x, BELT_Y - 0.012, z);
      const each = bladesFor(this.stage);
      for (let i = 0; i < each; i++) put(this.blades, blades++, LINE.machine - 0.02, BELT_Y + 0.47, z + (i - (each - 1) / 2) * 0.24, 0, -this.turn * BLADE_TURNS * Math.PI * 2, 1.2);
    }
    this.finish(this.slats, n);
    this.finish(this.blades, blades);
    if (this.stage === 2) this.frameMesh.position.set(LINE.machine, BELT_Y + 0.52 + Math.sin(this.turn * FRAME_BEATS * Math.PI * 2) * 0.15, LINE.z);
  }
  private drawBench(log: (x: number, y: number, z: number) => void): void {
    const b = this.bench, swing = Math.sin(b.stroke) * 0.2 * b.effort;
    if (b.state === 'scie') log(LINE.machine, BENCH_Y, LINE.z);
    // La lame repose sur la bûche et descend à mesure qu'elle coupe.
    this.longSaw.position.set(LINE.machine, BENCH_Y + (b.state === 'scie' ? LOG_R * (1 - b.cut * 1.7) : LOG_R), LINE.z + swing);
    this.sawyers.forEach((o, i) => {
      o.visible = this.crew || this.burst > 0;
      const side = i ? 1 : -1;
      o.position.set(LINE.machine, 0, LINE.z + side * 1.16 + swing * 0.55);
      o.rotation.set(swing * 0.55, i ? Math.PI : 0, 0, 'XYZ');
    });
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
