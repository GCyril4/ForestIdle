import { BufferAttribute, BufferGeometry, Color, DoubleSide, Mesh, MeshBasicMaterial, Object3D, Vector3 } from 'three';
import type { ZoneId } from '../config/balance';
import { biome } from './biome';
import { Model, seeded } from './geo';
import { CORNER, distanceTo, edgeOf, groundHeight, HALF, RIVER, zoneAt, type StreetId } from './layout';
import { shared, solid } from './material';
import { C } from './palette';

const CELLS = 60;

/** Ramène un point du carré dans un carré aux coins arrondis. */
function round(x: number, z: number): [number, number] {
  const k = HALF - CORNER;
  const ax = Math.abs(x) - k, az = Math.abs(z) - k;
  if (ax > 0 && az > 0) {
    const d = Math.hypot(ax, az);
    // Étire le coin carré vers l'arc de cercle.
    const scale = Math.max(ax, az) / d;
    return [Math.sign(x) * (k + ax * scale), Math.sign(z) * (k + az * scale)];
  }
  return [x, z];
}

export class Terrain {
  readonly root = new Object3D();
  private geometry: BufferGeometry;
  private centers: { x: number; z: number; y: number; slope: number }[] = [];

  constructor() {
    const rnd = seeded(5);
    const n = CELLS + 1;
    const grid: Vector3[] = [];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const border = i === 0 || j === 0 || i === CELLS || j === CELLS;
      const step = (HALF * 2) / CELLS;
      let x = -HALF + i * step, z = -HALF + j * step;
      if (!border) { x += (rnd() - 0.5) * step * 0.55; z += (rnd() - 0.5) * step * 0.55; }
      [x, z] = round(x, z);
      grid.push(new Vector3(x, groundHeight(x, z), z));
    }
    const pos: number[] = [];
    const push = (...v: Vector3[]) => {
      for (const p of v) pos.push(p.x, p.y, p.z);
      const [a, b, c] = v as [Vector3, Vector3, Vector3];
      const nrm = new Vector3().subVectors(b, a).cross(new Vector3().subVectors(c, a)).normalize();
      this.centers.push({ x: (a.x + b.x + c.x) / 3, y: (a.y + b.y + c.y) / 3, z: (a.z + b.z + c.z) / 3, slope: nrm.y });
    };
    for (let j = 0; j < CELLS; j++) for (let i = 0; i < CELLS; i++) {
      const a = grid[j * n + i]!, b = grid[j * n + i + 1]!, c = grid[(j + 1) * n + i]!, d = grid[(j + 1) * n + i + 1]!;
      if ((i + j) % 2) { push(a, c, b); push(b, c, d); } else { push(a, c, d); push(a, d, b); }
    }
    this.geometry = new BufferGeometry();
    this.geometry.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    this.geometry.setAttribute('color', new BufferAttribute(new Float32Array(pos.length), 3));
    this.geometry.setAttribute('fx', new BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
    this.geometry.computeVertexNormals();
    const ground = new Mesh(this.geometry, solid);
    ground.receiveShadow = true;
    this.root.add(ground);

    // Tranche de terre du diorama.
    const edge: Vector3[] = [];
    for (let i = 0; i < CELLS; i++) edge.push(grid[i]!);
    for (let j = 0; j < CELLS; j++) edge.push(grid[j * n + CELLS]!);
    for (let i = CELLS; i > 0; i--) edge.push(grid[CELLS * n + i]!);
    for (let j = CELLS; j > 0; j--) edge.push(grid[j * n]!);
    this.root.add(new Mesh(this.skirt(edge), solid));
    this.root.add(this.water());
  }

  private skirt(edge: Vector3[]): BufferGeometry {
    const layers = [
      { y: -0.35, out: 1.004, color: biome.edge }, { y: -1.5, out: 0.992, color: C.soil }, { y: -2.9, out: 0.978, color: C.soilDark },
      { y: -4.6, out: 0.93, color: C.rock }, { y: -6.4, out: 0.8, color: 0x655c55 },
    ];
    const rnd = seeded(9);
    const rows: Vector3[][] = [edge.map((p) => p.clone())];
    for (const l of layers) {
      rows.push(edge.map((p) => new Vector3(p.x * l.out * (1 + (rnd() - 0.5) * 0.012), (l.y > -1 ? p.y : p.y * 0.3) + l.y + (rnd() - 0.5) * 0.45, p.z * l.out * (1 + (rnd() - 0.5) * 0.012))));
    }
    const pos: number[] = [], col: number[] = [];
    const color = new Color();
    for (let r = 0; r < layers.length; r++) for (let i = 0; i < edge.length; i++) {
      const j = (i + 1) % edge.length;
      const a = rows[r]![i]!, b = rows[r]![j]!, c = rows[r + 1]![i]!, d = rows[r + 1]![j]!;
      for (const t of [[a, b, c], [b, d, c]] as const) {
        color.set(layers[r]!.color).offsetHSL(0, 0, (rnd() - 0.5) * 0.05);
        for (const p of t) { pos.push(p.x, p.y, p.z); col.push(color.r, color.g, color.b); }
      }
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute('color', new BufferAttribute(new Float32Array(col), 3));
    g.setAttribute('fx', new BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
    g.computeVertexNormals();
    return g;
  }

  private water(): Object3D {
    const left: Vector3[] = [], right: Vector3[] = [];
    const inside = (p: { x: number; z: number }) => { const [rx, rz] = round(Math.max(-HALF, Math.min(HALF, p.x)), Math.max(-HALF, Math.min(HALF, p.z))); return Math.hypot(rx - p.x, rz - p.z) < 0.05; };
    const pts: { x: number; z: number }[] = [];
    for (let i = 0; i < RIVER.length - 1; i++) {
      const a = RIVER[i]!, b = RIVER[i + 1]!;
      const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.9);
      for (let k = 0; k < steps; k++) {
        const p = { x: a.x + ((b.x - a.x) * k) / steps, z: a.z + ((b.z - a.z) * k) / steps };
        if (inside(p)) pts.push(p);
      }
    }
    pts.forEach((p, i) => {
      const a = pts[Math.max(0, i - 1)]!, b = pts[Math.min(pts.length - 1, i + 1)]!;
      const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      const nx = -(b.z - a.z) / len, nz = (b.x - a.x) / len;
      const w = 1.25;
      left.push(new Vector3(p.x + nx * w, -0.3, p.z + nz * w));
      right.push(new Vector3(p.x - nx * w, -0.3, p.z - nz * w));
    });
    const pos: number[] = [], along: number[] = [];
    const add = (a: Vector3, b: Vector3, c: Vector3, ta: number[], tb: number[], tc: number[]) => {
      pos.push(...a.toArray(), ...b.toArray(), ...c.toArray()); along.push(...ta, ...tb, ...tc);
    };
    for (let i = 0; i < pts.length - 1; i++) {
      add(left[i]!, right[i]!, left[i + 1]!, [i, 0], [i, 1], [i + 1, 0]);
      add(right[i]!, right[i + 1]!, left[i + 1]!, [i, 1], [i + 1, 1], [i + 1, 0]);
    }
    // Cascade au bord du bloc.
    const l = left.at(-1)!, r = right.at(-1)!, k = pts.length;
    const out = new Vector3(pts.at(-1)!.x, 0, pts.at(-1)!.z).normalize().multiplyScalar(0.5);
    const down = (v: Vector3, y: number, o: number) => new Vector3(v.x + out.x * o, y, v.z + out.z * o);
    const steps = [[-0.3, 0], [-0.8, 1.4], [-3, 2], [-7.5, 2.3]] as const;
    for (let i = 0; i < steps.length - 1; i++) {
      const [y0, o0] = steps[i]!, [y1, o1] = steps[i + 1]!;
      add(down(l, y0, o0), down(r, y0, o0), down(l, y1, o1), [k + i * 2, 0], [k + i * 2, 1], [k + i * 2 + 2, 0]);
      add(down(r, y0, o0), down(r, y1, o1), down(l, y1, o1), [k + i * 2, 1], [k + i * 2 + 2, 1], [k + i * 2 + 2, 0]);
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute('uv', new BufferAttribute(new Float32Array(along), 2));
    const material = new MeshBasicMaterial({ color: biome.water, side: DoubleSide });
    // Deux rivières, deux programmes : la couleur et la glace viennent du continent.
    material.customProgramCacheKey = () => `eau${biome.ice}`;
    material.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, shared);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vFlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFlow = uv;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vFlow;\nuniform float uTime;\nuniform float uNight;')
        .replace('#include <color_fragment>', `#include <color_fragment>
float side = abs(vFlow.y - 0.5) * 2.0;
float f = vFlow.x - uTime * ${biome.ice ? '0.5' : '1.1'};
float ripple = sin(f * 2.6 + sin(vFlow.y * 9.0 + uTime) * 0.9);
float streak = step(0.86, ripple) * step(side, 0.72);
float bank = smoothstep(0.7, 0.98, side + 0.05 * sin(f * 3.0));
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78, 0.94, 0.9), max(streak * 0.45, bank * 0.35));
${biome.ice ? ICE : ''}
diffuseColor.rgb *= mix(vec3(1.0), vec3(0.26, 0.36, 0.55), uNight);`);
    };
    return new Mesh(g, material);
  }

  /** Repeint l'herbe selon les zones ouvertes. Les chemins sont posés par-dessus : ici, seule l'herbe s'éclaircit à leur bord. */
  paint(unlocked: ReadonlySet<ZoneId>, streets: readonly StreetId[]): void {
    const attr = this.geometry.getAttribute('color') as BufferAttribute;
    const c = new Color(), mix = new Color();
    this.centers.forEach((t, i) => {
      let { id, d } = zoneAt(t.x, t.z);
      const verge = Math.min(...streets.map((k) => edgeOf(t, k)));
      if (verge - 1.1 < d && (d > 0 || !unlocked.has(id))) { d = verge - 1.1; if (!unlocked.has(id)) id = 'clairiere'; }
      const r1 = noise(t.x, t.z, 1), r2 = noise(t.x, t.z, 2);
      const open = unlocked.has(id);
      const [g1, g2] = biome.zones[id];
      c.set(biome.wild).lerp(mix.set(biome.wildDark), r1 * 0.8);
      if (open && d < 1.6) {
        const k = 1 - Math.max(0, Math.min(1, (d + 0.3 + (r2 - 0.5) * 1.2) / 1.6));
        c.lerp(mix.set(r1 > 0.5 ? g1 : g2), k);
      }
      const river = distanceTo(t, RIVER);
      if (river < 1.9) c.lerp(mix.set(river < 1.45 ? biome.bank : biome.verge), 0.75);
      if (t.y > 1.9 || t.slope < 0.74) c.set(C.stone).lerp(mix.set(C.stoneDark), r1);
      if (t.y > biome.white + r2 && t.slope > (biome.snow ? 0.5 : 0)) c.set(C.snow);
      c.offsetHSL(0, 0, (r2 - 0.5) * 0.028);
      for (let k = 0; k < 3; k++) attr.setXYZ(i * 3 + k, c.r, c.g, c.b);
    });
    attr.needsUpdate = true;
  }
}

/** Rives prises par la glace, et quelques plaques qui descendent le courant. */
const ICE = `
float shore = smoothstep(0.5, 0.56, side + 0.13 * sin(vFlow.x * 1.7) + 0.07 * sin(vFlow.x * 4.3 + 1.0));
vec2 cell = vec2(f * 0.62, vFlow.y * 1.6), at = fract(cell) - 0.5;
float seed = fract(sin(dot(floor(cell), vec2(12.99, 78.23))) * 43758.5);
float plate = step(0.55, seed) * step(max(abs(at.x) * 1.1, abs(at.y) * 1.5) + 0.12 * sin(at.x * 9.0 + seed * 6.0), 0.3 + seed * 0.08);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 0.96, 0.99), max(shore, plate * 0.85));`;

function noise(x: number, z: number, k: number): number {
  const n = Math.sin(x * 12.9898 + z * 78.233 + k * 37.719) * 43758.5453;
  return n - Math.floor(n);
}

/** Quelques nuages bas autour du bloc, pour l'effet « posé dans le ciel ». */
export function cloudModel(seed: number): BufferGeometry {
  const rnd = seeded(seed), m = new Model();
  for (let i = 0; i < 5; i++) {
    m.ico(1 + rnd() * 1.3, C.white, { x: (i - 2) * 1.5 + rnd(), y: rnd() * 0.5, z: rnd() * 1.4, s: [1, 0.62, 1], detail: 1, vary: 0.03 });
  }
  return m.build();
}
