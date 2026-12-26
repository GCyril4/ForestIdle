import { CatmullRomCurve3, DynamicDrawUsage, Euler, InstancedMesh, Matrix4, Mesh, Object3D, Quaternion, Vector3 } from 'three';
import type { ZoneId } from '../config/balance';
import type { GameState } from '../core/state';
import type { Forest } from './forest';
import { groundHeight, TRACTOR_LOOP, TRUCK_LOOP, ZONE_CENTER, type Spot } from './layout';
import { solid } from './material';
import { harvester, harvesterArm, logLoad, plankLoad, tractor, truck, wheelModel, type Wheel } from './models/vehicles';
import type { Particles } from './particles';

const curve = (pts: readonly Spot[], closed: boolean) => {
  const c = new CatmullRomCurve3(pts.map((p) => new Vector3(p.x, 0, p.z)), closed, 'centripetal');
  c.arcLengthDivisions = 400;
  return c;
};
const visible = (n: number, steps: readonly number[]): number => steps.filter((x) => n >= x).length;
const HIDDEN = new Matrix4().makeScale(0, 0, 0);
const m = new Matrix4(), part = new Matrix4(), q = new Quaternion(), e = new Euler(), p = new Vector3(), s = new Vector3(), a = new Vector3(), b = new Vector3();

interface Rig { body: Mesh; load?: Mesh; arm?: Mesh; wheels: readonly Wheel[]; x: number; z: number; angle: number; roll: number; size: number; phase: number; zone?: ZoneId; cut?: number }

/** Camions, tracteurs et abatteuses, posés sur des trajets fermés. */
export class Vehicles {
  readonly root = new Object3D();
  private trucks: Rig[] = []; private tractors: Rig[] = []; private harvesters: Rig[] = [];
  private wheels: InstancedMesh;
  private road = curve(TRUCK_LOOP, false);
  private track = curve(TRACTOR_LOOP, true);
  private time = 0;
  private dust = 0;

  constructor(private forest: Forest, private particles: Particles) {
    this.wheels = new InstancedMesh(wheelModel(), solid, 80);
    this.wheels.instanceMatrix.setUsage(DynamicDrawUsage);
    this.wheels.castShadow = true; this.wheels.frustumCulled = false;
    this.root.add(this.wheels);
    const mesh = (g: ReturnType<typeof wheelModel>, parent: Object3D) => { const o = new Mesh(g, solid); o.castShadow = o.receiveShadow = true; o.visible = false; parent.add(o); return o; };
    const geo = { t: truck.body(), tl: plankLoad(), r: tractor.body(), rl: logLoad(), h: harvester.body(), ha: harvesterArm() };
    const rig = (body: Mesh, wheels: readonly Wheel[], phase: number): Rig => ({ body, wheels, x: 0, z: 0, angle: 0, roll: 0, size: 0, phase });
    for (let i = 0; i < 4; i++) { const r = rig(mesh(geo.t, this.root), truck.wheels, i / 4); r.load = mesh(geo.tl, r.body); this.trucks.push(r); }
    for (let i = 0; i < 3; i++) { const r = rig(mesh(geo.r, this.root), tractor.wheels, i / 3); r.load = mesh(geo.rl, r.body); this.tractors.push(r); }
    for (let i = 0; i < 4; i++) { const r = rig(mesh(geo.h, this.root), harvester.wheels, i * 0.37); r.arm = mesh(geo.ha, r.body); r.arm.visible = true; r.arm.position.set(0, 1.1, 1.05); this.harvesters.push(r); }
  }

  sync(state: GameState): void {
    const n = visible(state.producers.camion, [1, 4, 10, 25]);
    this.trucks.forEach((r, i) => { r.body.visible = i < n; r.phase = i / Math.max(1, n); });
    const t = visible(state.producers.tracteur, [1, 5, 20]);
    this.tractors.forEach((r, i) => { r.body.visible = i < t; r.phase = i / Math.max(1, t); });
    const h = visible(state.producers.abatteuse, [1, 5, 12, 25]);
    const order = (['chenaie', 'erabliere', 'sapiniere', 'sequoias'] as const).filter((z) => state.zones.includes(z));
    for (const z of Object.keys(this.forest.harvest) as ZoneId[]) this.forest.harvest[z].visible = false;
    this.harvesters.forEach((r, i) => { r.zone = order[i]; r.body.visible = i < h && !!r.zone; });
  }

  update(dt: number, boost: number): void {
    this.time += dt * boost;
    let w = 0;
    const put = (r: Rig, lift = 0) => {
      const y = groundHeight(r.x, r.z) + lift;
      r.body.position.set(r.x, y, r.z);
      r.body.rotation.y = r.angle;
      const k = Math.max(0.001, r.size);
      r.body.scale.setScalar(k);
      m.compose(p.set(r.x, y, r.z), q.setFromEuler(e.set(0, r.angle, 0)), s.set(k, k, k));
      const root = m.clone();
      for (const [x, z, radius, width] of r.wheels) {
        part.compose(p.set(x, radius, z), q.setFromEuler(e.set(r.roll / radius, 0, 0)), s.set(width, radius, radius));
        this.wheels.setMatrixAt(w++, part.premultiply(root));
      }
    };
    this.dust -= dt;
    const dusty = this.dust <= 0;
    if (dusty) this.dust = 0.22;

    // Camions : arrivent, chargent près des planches, repartent pleins.
    const length = this.road.getLength(), stopAt = 0.5, speed = 4.2, pause = 3.4;
    const cycle = length / speed + pause + 2.5;
    for (const r of this.trucks) {
      if (!r.body.visible) continue;
      let t = (this.time + r.phase * cycle) % cycle;
      const toStop = (length * stopAt) / speed;
      let d: number, moving = true;
      const ease = (k: number) => 1 - (1 - k) * (1 - k);
      if (t < toStop) { const k = t / toStop; d = length * stopAt * (k < 0.7 ? k * 1.12 : 0.784 + 0.216 * ease((k - 0.7) / 0.3)); }
      else if (t < toStop + pause) { d = length * stopAt; moving = false; }
      else { t -= toStop + pause; const k = Math.min(1, t / toStop); d = length * (stopAt + (1 - stopAt) * (k < 0.3 ? 0.9 * k * k / 0.3 * 0.8 : 0.216 + (k - 0.3) * 1.12)); }
      const u = Math.min(0.9999, d / length);
      this.place(r, this.road, u, dt);
      r.load!.visible = (this.time + r.phase * cycle) % cycle > toStop + pause * 0.45;
      const edge = Math.min(u, 1 - u) * length;
      r.size = Math.max(0, Math.min(1, (edge - 4.6) / 1.4));
      put(r, moving ? 0 : Math.sin(this.time * 30) * 0.008);
      if (dusty && moving && r.size > 0.9) this.particles.dust(r.x - Math.sin(r.angle) * 1.5, r.body.position.y, r.z - Math.cos(r.angle) * 1.5, 1, 0.45);
    }
    // Tracteurs : boucle entre la sapinière et le tas de bois.
    const loop = this.track.getLength();
    for (const r of this.tractors) {
      if (!r.body.visible) continue;
      const u = ((this.time * 2.1) / loop + r.phase) % 1;
      this.place(r, this.track, u, dt);
      r.load!.visible = u > 0.52;
      r.size += (1 - r.size) * Math.min(1, dt * 5);
      put(r, Math.abs(Math.sin(this.time * 9 + r.phase * 5)) * 0.02);
      if (dusty) this.particles.dust(r.x - Math.sin(r.angle) * 0.9, r.body.position.y, r.z - Math.cos(r.angle) * 0.9, 1, 0.4);
    }
    // Abatteuses : tournent autour de leur zone, s'arrêtent, saisissent un arbre.
    for (const r of this.harvesters) {
      if (!r.body.visible || !r.zone) continue;
      const c = ZONE_CENTER[r.zone], stops = 5, move = 3.2, work = 4.2, period = move + work;
      const T = this.time + r.phase * 20, step = Math.floor(T / period), f = T - step * period;
      const k = Math.min(1, f / move), smooth = k * k * (3 - 2 * k);
      // Va et vient sur l'arc extérieur de la zone, loin du village.
      const lap = step % (stops * 2), back = lap >= stops;
      const at = back ? stops * 2 - lap - smooth : lap + smooth;
      const angle = Math.atan2(c.z, c.x) + (at / stops - 0.5) * 3.3;
      const R = 5.9;
      const nx = c.x + Math.cos(angle) * R, nz = c.z + Math.sin(angle) * R;
      r.roll += Math.hypot(nx - r.x, nz - r.z) < 2 ? Math.hypot(nx - r.x, nz - r.z) : 0;
      r.x = nx; r.z = nz;
      const to = Math.atan2(-Math.sin(angle), Math.cos(angle)) + (back ? Math.PI : 0);
      r.angle += Math.atan2(Math.sin(to - r.angle), Math.cos(to - r.angle)) * Math.min(1, dt * 3.5);
      r.size += (1 - r.size) * Math.min(1, dt * 5);
      put(r);
      const g = Math.max(0, f - move) / work;
      const reach = g < 0.25 ? g / 0.25 : g > 0.8 ? 1 - (g - 0.8) / 0.2 : 1;
      r.arm!.rotation.set((1 - reach) * -0.5, reach * 0.55, 0);
      this.harvestTree(r, step, f, move, work);
    }
    for (let i = w; i < 80; i++) this.wheels.setMatrixAt(i, HIDDEN);
    this.wheels.visible = w > 0;
    this.wheels.instanceMatrix.needsUpdate = true;
  }

  private harvestTree(r: Rig, step: number, f: number, move: number, work: number): void {
    if (r.cut === step || f < move + work * 0.4) return;
    r.cut = step;
    const x = r.x + Math.sin(r.angle + 0.55) * 3.1, z = r.z + Math.cos(r.angle + 0.55) * 3.1;
    this.particles.chips(x, 0.2, z, 12, true);
    this.particles.dropLogs(x, 0.2, z, 3);
    this.particles.dust(x, 0, z, 4, 0.8);
  }

  private place(r: Rig, c: CatmullRomCurve3, u: number, dt: number): void {
    c.getPointAt(u, a);
    c.getTangentAt(u, b);
    const d = Math.hypot(a.x - r.x, a.z - r.z);
    if (d < 3) r.roll += d;
    r.x = a.x; r.z = a.z;
    const to = Math.atan2(b.x, b.z);
    const diff = Math.atan2(Math.sin(to - r.angle), Math.cos(to - r.angle));
    r.angle += Math.abs(diff) > 2 ? diff : diff * Math.min(1, dt * 7);
  }
}
