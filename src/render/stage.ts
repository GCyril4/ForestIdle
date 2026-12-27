import {
  Color, DirectionalLight, HemisphereLight, MathUtils, OrthographicCamera, PCFShadowMap, Scene, SRGBColorSpace, Vector3, WebGLRenderer,
} from 'three';
import { shared } from './material';

const ELEVATION = MathUtils.degToRad(39);
const VIEW_DIR = new Vector3(Math.cos(ELEVATION) * Math.SQRT1_2, Math.sin(ELEVATION), Math.cos(ELEVATION) * Math.SQRT1_2);

/** Taille minimale des arbres à l'écran, pour rester faciles à toucher. */
const MAX_UNITS_PER_PIXEL = 0.058;

export interface Insets { top: number; right: number; bottom: number; left: number }
export type Quality = 'auto' | 'haute' | 'basse';

interface Sky { t: number; sky: number; sun: number; power: number; top: number; ground: number; fill: number; night: number }
/** Cycle jour/nuit : volontairement léger, la nuit reste lisible. */
const SKY: readonly Sky[] = [
  { t: 0.0, sky: 0xcdeaf0, sun: 0xfff0d2, power: 3.0, top: 0xe4f4ff, ground: 0xb9a884, fill: 1.7, night: 0 },
  { t: 0.42, sky: 0xc4e6ee, sun: 0xfff4dc, power: 3.15, top: 0xe9f6ff, ground: 0xb9a884, fill: 1.75, night: 0 },
  { t: 0.58, sky: 0xf7d3a4, sun: 0xffc27c, power: 2.9, top: 0xffe6cc, ground: 0xb08f78, fill: 1.55, night: 0.15 },
  { t: 0.66, sky: 0xc98f9c, sun: 0xff9a6b, power: 1.9, top: 0xd9b9d6, ground: 0x8a7590, fill: 1.55, night: 0.6 },
  { t: 0.74, sky: 0x3d4f7e, sun: 0x9db8ff, power: 1.25, top: 0x8ea6e6, ground: 0x4c5684, fill: 1.55, night: 1 },
  { t: 0.88, sky: 0x43578a, sun: 0xa9c1ff, power: 1.3, top: 0x93abe8, ground: 0x505a88, fill: 1.55, night: 1 },
  { t: 0.95, sky: 0xeebfa6, sun: 0xffc9a0, power: 2.1, top: 0xf6dcd8, ground: 0xa58f88, fill: 1.6, night: 0.35 },
  { t: 1.0, sky: 0xcdeaf0, sun: 0xfff0d2, power: 3.0, top: 0xe4f4ff, ground: 0xb9a884, fill: 1.7, night: 0 },
];
/** Un soir de neige tire sur le rose et le mauve ; le sol y renvoie du bleu. */
const COLD = { sun: 0xf3c9d8, top: 0xdcd6f2, ground: 0xa4b0c4 };
export const DAY_SECONDS = 260;

/** Rendu, caméra isométrique, lumière et qualité adaptative. */
export class Stage {
  readonly renderer: WebGLRenderer;
  readonly scene = new Scene();
  readonly camera = new OrthographicCamera(-1, 1, 1, -1, 1, 220);
  readonly sun = new DirectionalLight(0xffffff, 3);
  private readonly hemi = new HemisphereLight(0xffffff, 0x888888, 1.6);
  private readonly background = new Color();
  readonly target = new Vector3(0, 0, 0);
  private readonly goal = new Vector3(0, 0, 0);
  private zoomGoal = 1;
  zoom = 1;
  insets: Insets = { top: 0, right: 0, bottom: 0, left: 0 };
  private insetNow: Insets = { top: 0, right: 0, bottom: 0, left: 0 };
  width = 1; height = 1;
  /** Heure du jour, de 0 à 1. */
  day = 0.08;
  frozenDay: number | null = null;
  quality: Quality = 'auto';
  private ratioLimit = 2;
  private shadowEvery = 2;
  private frame = 0;
  private slowTime = 0;
  private sampled = 0;
  private samples = 0;
  private shake = 0;
  /** Teinte ajoutée au ciel et à la lumière, et sa part : le froid rend l'air plus clair, et la neige ne doit pas virer au brun le soir. */
  readonly air = { color: 0xffffff, part: 0 };

  constructor(private canvas: HTMLCanvasElement) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', stencil: false });
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.sun.castShadow = true;
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.035;
    this.sun.shadow.radius = 3;
    this.sun.shadow.intensity = 0.72;
    this.scene.background = this.background;
    this.scene.add(this.sun, this.sun.target, this.hemi);
    this.setQuality('auto');
  }

  setQuality(q: Quality): void {
    this.quality = q;
    const small = Math.min(screen.width, screen.height) < 900;
    this.ratioLimit = q === 'basse' ? 1 : q === 'haute' ? 2 : small ? 1.75 : 1.5;
    this.shadowEvery = q === 'haute' ? 1 : q === 'basse' ? 4 : 2;
    const size = q === 'basse' ? 1024 : small && q === 'auto' ? 1536 : 2048;
    if (this.sun.shadow.mapSize.x !== size) {
      this.sun.shadow.mapSize.set(size, size);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    }
    this.samples = this.sampled = this.slowTime = 0;
    this.resize(true);
  }

  /** En mode auto, réduit la résolution si les images sont trop lentes. */
  private adapt(dt: number): void {
    if (this.quality !== 'auto' || dt > 0.2) return;
    this.sampled += dt;
    this.samples++;
    if (this.sampled < 2.5) return;
    const fps = this.samples / this.sampled;
    this.sampled = this.samples = 0;
    this.slowTime = fps < 48 ? this.slowTime + 1 : 0;
    if (this.slowTime < 2) return;
    this.slowTime = 0;
    if (this.ratioLimit > 1) this.ratioLimit = Math.max(1, this.ratioLimit - 0.25);
    else if (this.shadowEvery < 4) this.shadowEvery++;
    else return;
    this.resize(true);
  }

  resize(force = false): void {
    const w = Math.max(1, this.canvas.clientWidth), h = Math.max(1, this.canvas.clientHeight);
    if (!force && w === this.width && h === this.height) return;
    this.width = w; this.height = h;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.ratioLimit));
    this.renderer.setSize(w, h, false);
  }

  focus(x: number, z: number, instant = false): void {
    const m = 21;
    this.goal.set(MathUtils.clamp(x, -m, m), 0, MathUtils.clamp(z, -m, m));
    if (instant) this.target.copy(this.goal);
  }

  /** Déplace la vue d'un geste, en pixels. */
  pan(dx: number, dy: number): void {
    const k = this.unitsPerPixel;
    const u = -dx * k, v = (-dy * k) / Math.sin(ELEVATION);
    this.focus(this.goal.x + (u + v) * Math.SQRT1_2, this.goal.z + (v - u) * Math.SQRT1_2);
    this.target.copy(this.goal);
  }

  zoomBy(factor: number): void { this.zoomGoal = MathUtils.clamp(this.zoomGoal * factor, 0.5, 2); }
  snapInsets(): void { this.insetNow = { ...this.insets }; }
  setZoom(z: number, instant = false): void { this.zoomGoal = z; if (instant) this.zoom = z; }
  bump(strength: number): void { this.shake = Math.max(this.shake, strength); }

  /** Point visé et zoom demandé, pour y revenir plus tard. */
  get view(): { x: number; z: number; zoom: number } { return { x: this.goal.x, z: this.goal.z, zoom: this.zoomGoal }; }

  /** Hauteur de scène visible entre les barres, en unités à l'écran. */
  get visibleUnits(): number { return (this.height - this.insets.top - Math.min(this.insets.bottom, this.height * 0.24)) * this.unitsPerPixel; }

  get unitsPerPixel(): number {
    const w = this.width - this.insetNow.left - this.insetNow.right;
    // La hauteur utile ne tient pas compte des panneaux temporaires : la vue glisse sans changer d'échelle.
    const h = this.height - this.insetNow.top - Math.min(this.insetNow.bottom, this.height * 0.24);
    // Sur un téléphone couché, on montre moins de terrain plutôt que des arbres minuscules.
    return Math.min(MAX_UNITS_PER_PIXEL, Math.max(16.4 / Math.max(80, w), 21 / Math.max(80, h))) / this.zoom;
  }

  project(x: number, y: number, z: number, out: Vector3): Vector3 {
    out.set(x, y, z).project(this.camera);
    out.x = (out.x * 0.5 + 0.5) * this.width;
    out.y = (-out.y * 0.5 + 0.5) * this.height;
    return out;
  }

  private updateCamera(dt: number): void {
    const k = 1 - Math.exp(-dt * 5);
    this.target.lerp(this.goal, k);
    this.zoom += (this.zoomGoal - this.zoom) * k;
    for (const s of ['top', 'right', 'bottom', 'left'] as const) this.insetNow[s] += (this.insets[s] - this.insetNow[s]) * Math.min(1, k * 1.4);
    const upp = this.unitsPerPixel;
    const hw = (this.width * upp) / 2, hh = (this.height * upp) / 2;
    const cx = ((this.insetNow.right - this.insetNow.left) / 2) * upp, cy = ((this.insetNow.top - this.insetNow.bottom) / 2) * upp;
    this.shake *= Math.exp(-dt * 9);
    const sx = this.shake > 0.002 ? Math.sin(this.frame * 1.9) * this.shake : 0, sy = this.shake > 0.002 ? Math.cos(this.frame * 2.3) * this.shake : 0;
    this.camera.left = -hw + cx + sx; this.camera.right = hw + cx + sx;
    this.camera.top = hh + cy + sy; this.camera.bottom = -hh + cy + sy;
    this.camera.position.copy(this.target).addScaledVector(VIEW_DIR, 90);
    this.camera.lookAt(this.target);
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
  }

  private updateLight(dt: number): void {
    this.day = this.frozenDay ?? (this.day + dt / DAY_SECONDS) % 1;
    let i = 0;
    while (i < SKY.length - 2 && SKY[i + 1]!.t <= this.day) i++;
    const a = SKY[i]!, b = SKY[i + 1]!;
    const k = MathUtils.smoothstep(this.day, a.t, b.t);
    const mix = (from: number, to: number) => from + (to - from) * k;
    this.background.set(a.sky).lerp(tmp.set(b.sky), k);
    this.background.lerp(tmp.set(this.air.color), this.air.part * (1 - mix(a.night, b.night)));
    this.sun.color.set(a.sun).lerp(tmp.set(b.sun), k);
    this.sun.intensity = mix(a.power, b.power);
    this.hemi.color.set(a.top).lerp(tmp.set(b.top), k);
    this.hemi.groundColor.set(a.ground).lerp(tmp.set(b.ground), k);
    this.hemi.intensity = mix(a.fill, b.fill);
    const { part } = this.air, dusk = MathUtils.clamp(1 - Math.abs(this.day - 0.62) / 0.12, 0, 1);
    this.sun.color.lerp(tmp.set(COLD.sun), part * dusk);
    this.hemi.color.lerp(tmp.set(COLD.top), part * dusk);
    this.hemi.groundColor.lerp(tmp.set(COLD.ground), part);
    shared.uNight.value = mix(a.night, b.night);

    // Le soleil tourne un peu, toujours depuis la gauche de l'écran.
    const swing = Math.sin(this.day * Math.PI * 2) * 0.35;
    const angle = Math.PI * 0.75 + 0.35 + swing;
    const reach = Math.min(30, Math.max(this.width, this.height) * this.unitsPerPixel * 0.62);
    const cam = this.sun.shadow.camera;
    if (Math.abs(cam.right - reach) > 0.5) {
      cam.left = -reach; cam.right = reach; cam.top = reach; cam.bottom = -reach; cam.near = 1; cam.far = 120;
      cam.updateProjectionMatrix();
    }
    // Cale la carte d'ombre sur ses texels pour éviter le scintillement.
    const texel = (reach * 2) / this.sun.shadow.mapSize.x * 4;
    const tx = Math.round(this.target.x / texel) * texel, tz = Math.round(this.target.z / texel) * texel;
    this.sun.target.position.set(tx, 0, tz);
    this.sun.position.set(tx + Math.cos(angle) * 34, 42, tz + Math.sin(angle) * 34);
  }

  render(dt: number): void {
    this.resize();
    this.updateCamera(dt);
    this.updateLight(dt);
    if (this.frame++ % this.shadowEvery === 0) this.renderer.shadowMap.needsUpdate = true;
    this.renderer.render(this.scene, this.camera);
    this.adapt(dt);
  }
}
const tmp = new Color();
