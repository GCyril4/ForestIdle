import { Box3, type BufferGeometry, Color, DirectionalLight, HemisphereLight, MathUtils, Mesh, OrthographicCamera, Scene, SRGBColorSpace, Vector3, WebGLRenderTarget, type WebGLRenderer } from 'three';
import type { ContinentId, ProducerId, SpeciesId, StationId } from '../config/balance';
import { Model } from './geo';
import { shared, solid } from './material';
import { island } from './models/islands';
import { armsModel, apprenticeBody, HIP, legModel, lumberjackBody, operatorBody, SHOULDER } from './models/people';
import { axeModel, balloon, goldenMushroom, goldenSquirrel, millSails, seedModel, waterWheel } from './models/props';
import { TREE_MODELS } from './models/trees';
import { harvester, harvesterArm, logLoad, plankLoad, tractor, truck, wheelModel, type VehicleModel } from './models/vehicles';
import { geometry } from './village';
import { Euler, Matrix4, Quaternion } from 'three';

const at = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, s: [number, number, number] = [1, 1, 1]) =>
  new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromEuler(new Euler(rx, ry, rz)), new Vector3(...s));

function person(body: BufferGeometry): BufferGeometry {
  return new Model().merge(body).merge(legModel(), at(-0.1, HIP, 0)).merge(legModel(), at(0.1, HIP, 0)).merge(armsModel(), at(0, SHOULDER, 0.02, 0.1)).build();
}
function vehicle(v: VehicleModel, ...extra: [BufferGeometry, Matrix4?][]): BufferGeometry {
  const m = new Model().merge(v.body());
  const wheel = wheelModel();
  for (const [x, z, r, w] of v.wheels) m.merge(wheel, at(x, r, z, 0, 0, 0, [w, r, r]));
  for (const [g, mat] of extra) m.merge(g, mat);
  return m.build();
}

const PRODUCER: Record<ProducerId, () => BufferGeometry> = {
  apprenti: () => person(apprenticeBody()),
  bucheron: () => person(lumberjackBody()),
  scierie: () => geometry('mill:1'),
  etuve: () => geometry('kiln:1'),
  tracteur: () => vehicle(tractor, [logLoad()]),
  camion: () => vehicle(truck, [plankLoad()]),
  abatteuse: () => vehicle(harvester, [harvesterArm(), at(0, 1.1, 1.05)]),
};

function build(key: string): BufferGeometry {
  const [kind, id] = key.split(':') as [string, string];
  if (kind === 'producer') return PRODUCER[id as ProducerId]();
  if (kind === 'operator') return operatorBody(id as StationId);
  if (kind === 'axe') return axeModel(Number(id));
  if (kind === 'tree') return TREE_MODELS[id as SpeciesId]();
  if (kind === 'island') return island(id as ContinentId);
  if (kind === 'seed') return seedModel();
  if (kind === 'bonus') return id === 'ecureuil' ? goldenSquirrel() : id === 'champignon' ? goldenMushroom() : balloon();
  if (key === 'prop:eolienne') return new Model().merge(geometry(key)).merge(millSails(), at(0, 2.5, 1)).build();
  if (key === 'prop:roue') return waterWheel();
  return geometry(key);
}
const ANGLE: Record<string, number> = { producer: 0.5, operator: 0.5, axe: 0.55, tree: 0.7, 'producer:tracteur': 0.95, 'producer:camion': 0.35, 'producer:abatteuse': 0.3, workshop: 0, mill: 0.1, kiln: 0.1, 'producer:etuve': 0.1, island: 0, 'prop:roue': 0.35 };

/**
 * Vignettes de la boutique : rendues à partir des vrais modèles du jeu,
 * une par image, puis gardées en mémoire.
 */
export class Thumbs {
  private done = new Map<string, string>();
  private queue: string[] = [];
  private waiting = new Map<string, Set<HTMLImageElement>>();
  private scene = new Scene();
  private camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
  private target: WebGLRenderTarget | null = null;
  private mesh: Mesh | null = null;
  constructor(private renderer: WebGLRenderer, private size = 160) {
    const sun = new DirectionalLight(0xfff0d8, 3.1);
    sun.position.set(-2, 6, 5);
    this.scene.add(sun, new HemisphereLight(0xffffff, 0xc7a987, 1.9));
  }

  image(key: string, cls = 'thumb'): HTMLImageElement {
    const img = new Image();
    img.className = cls; img.alt = ''; img.draggable = false; img.decoding = 'async';
    this.assign(img, key);
    return img;
  }
  assign(img: HTMLImageElement, key: string): void {
    if (img.dataset.thumb === key) return;
    img.dataset.thumb = key;
    const url = this.done.get(key);
    if (url) { img.src = url; return; }
    let set = this.waiting.get(key);
    if (!set) { this.waiting.set(key, (set = new Set())); this.queue.push(key); }
    set.add(img);
  }

  /** Rend au plus une vignette par image affichée, pour ne jamais saccader. */
  update(): void {
    if (!this.queue.length) return;
    // D'abord ce qui est à l'écran.
    const seen = this.queue.findIndex((k) => { for (const img of this.waiting.get(k) ?? []) if (img.offsetParent) return true; return false; });
    const key = this.queue.splice(Math.max(0, seen), 1)[0]!;
    const url = this.render(key);
    this.done.set(key, url);
    this.waiting.get(key)?.forEach((img) => { if (img.dataset.thumb === key) img.src = url; });
    this.waiting.delete(key);
  }

  private render(key: string): string {
    // Les îles de la carte s'affichent en grand.
    const r = this.renderer, size = key.startsWith('island') ? this.size * 2.5 : this.size;
    if (this.target?.width !== size) { this.target?.dispose(); this.target = new WebGLRenderTarget(size, size, { samples: 4 }); }
    this.target.texture.colorSpace = SRGBColorSpace;
    const g = build(key);
    if (this.mesh) this.scene.remove(this.mesh);
    this.mesh = new Mesh(g, solid);
    this.mesh.rotation.y = ANGLE[key] ?? ANGLE[key.split(':')[0]!] ?? 0.2;
    this.mesh.updateMatrixWorld();
    this.scene.add(this.mesh);
    // Cadre le modèle vu de trois quarts.
    const el = MathUtils.degToRad(key.startsWith('axe') ? 8 : 24);
    const dir = new Vector3(Math.sin(0.6) * Math.cos(el), Math.sin(el), Math.cos(0.6) * Math.cos(el));
    const box = new Box3().setFromObject(this.mesh, true), c = box.getCenter(new Vector3());
    this.camera.position.copy(c).addScaledVector(dir, 40);
    this.camera.lookAt(c);
    this.camera.updateMatrixWorld();
    const pos = g.getAttribute('position'), v = new Vector3(), inv = this.camera.matrixWorldInverse;
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(this.mesh.matrixWorld).applyMatrix4(inv);
      x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y);
    }
    const half = (Math.max(x1 - x0, y1 - y0) / 2) * 1.08, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    Object.assign(this.camera, { left: cx - half, right: cx + half, top: cy + half, bottom: cy - half });
    this.camera.updateProjectionMatrix();

    const clear = r.getClearColor(new Color()), alpha = r.getClearAlpha(), night = shared.uNight.value, wind = shared.uWind.value;
    shared.uNight.value = 0; shared.uWind.value = 0;
    r.setRenderTarget(this.target);
    r.setClearColor(0x000000, 0);
    r.clear();
    r.render(this.scene, this.camera);
    const data = new Uint8Array(size * size * 4);
    r.readRenderTargetPixels(this.target, 0, 0, size, size, data);
    r.setRenderTarget(null);
    r.setClearColor(clear, alpha);
    shared.uNight.value = night; shared.uWind.value = wind;

    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const image = ctx.createImageData(size, size);
    for (let y = 0; y < size; y++) image.data.set(data.subarray((size - 1 - y) * size * 4, (size - y) * size * 4), y * size * 4);
    // Le rendu est prémultiplié par l'alpha : on rétablit la couleur des bords.
    for (let i = 0; i < image.data.length; i += 4) {
      const a = image.data[i + 3]! / 255;
      if (a > 0 && a < 1) for (let k = 0; k < 3; k++) image.data[i + k] = Math.min(255, image.data[i + k]! / a);
    }
    ctx.putImageData(image, 0, 0);
    return canvas.toDataURL('image/png');
  }
}
