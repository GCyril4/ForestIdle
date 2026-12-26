import {
  BoxGeometry, BufferAttribute, BufferGeometry, Color, ConeGeometry, CylinderGeometry, DodecahedronGeometry,
  Euler, IcosahedronGeometry, Matrix4, Quaternion, TetrahedronGeometry, Vector3,
} from 'three';

/** Hasard reproductible, pour que le décor soit toujours le même. */
export function seeded(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const hash3 = (x: number, y: number, z: number, k: number): number => {
  const n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + k * 19.19) * 43758.5453;
  return n - Math.floor(n);
};

export interface PartOptions {
  x?: number; y?: number; z?: number;
  rx?: number; ry?: number; rz?: number;
  s?: number | [number, number, number];
  /** Variation de teinte par facette (0 à 1). */
  vary?: number;
  /** Déformation aléatoire des sommets, en unités. */
  rough?: number;
  /** Prise au vent (0 à 1), multipliée par la hauteur dans la pièce. */
  sway?: number;
  /** Lueur nocturne (0 à 1), ou permanente au-delà de 1. */
  glow?: number;
}

const tmpColor = new Color();
const e = new Euler(), q = new Quaternion(), p = new Vector3(), sc = new Vector3(), m = new Matrix4();

/**
 * Assemble des formes simples en une seule géométrie à facettes, avec couleurs par sommet.
 * Attributs : position, normal, color, fx (x = vent, y = lueur).
 */
export class Model {
  private position: number[] = [];
  private normal: number[] = [];
  private color: number[] = [];
  private fx: number[] = [];

  add(source: BufferGeometry, color: number, o: PartOptions = {}): this {
    const geo = source.index ? source.toNonIndexed() : source;
    const s = o.s ?? 1;
    m.compose(p.set(o.x ?? 0, o.y ?? 0, o.z ?? 0), q.setFromEuler(e.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0)),
      typeof s === 'number' ? sc.set(s, s, s) : sc.set(...s));
    const pos = geo.getAttribute('position');
    const a = [new Vector3(), new Vector3(), new Vector3()] as const;
    const ab = new Vector3(), ac = new Vector3();
    const flip = m.determinant() < 0;
    tmpColor.set(color);
    const base = { h: 0, s: 0, l: 0 };
    tmpColor.getHSL(base);
    for (let i = 0; i < pos.count; i += 3) {
      for (let k = 0; k < 3; k++) {
        const v = a[k]!;
        v.fromBufferAttribute(pos, i + (flip ? 2 - k : k));
        if (o.rough) {
          const { x, y, z } = v;
          v.x += (hash3(x, y, z, 1) - 0.5) * o.rough;
          v.y += (hash3(x, y, z, 2) - 0.5) * o.rough;
          v.z += (hash3(x, y, z, 3) - 0.5) * o.rough;
        }
        v.applyMatrix4(m);
      }
      const n = ab.subVectors(a[1], a[0]).cross(ac.subVectors(a[2], a[0]));
      if (n.lengthSq() < 1e-14) continue;
      n.normalize();
      const vary = o.vary ?? 0.05;
      const r = hash3(a[0].x + a[1].x, a[0].y + a[1].y, a[0].z + a[2].z, 7) - 0.5;
      tmpColor.setHSL(base.h + r * vary * 0.12, base.s, Math.min(1, Math.max(0, base.l + r * vary)));
      for (let k = 0; k < 3; k++) {
        const v = a[k]!;
        this.position.push(v.x, v.y, v.z);
        this.normal.push(n.x, n.y, n.z);
        this.color.push(tmpColor.r, tmpColor.g, tmpColor.b);
        this.fx.push((o.sway ?? 0) * Math.max(0, v.y), o.glow ?? 0);
      }
    }
    return this;
  }

  /** Ajoute un modèle déjà construit. */
  merge(geo: BufferGeometry, matrix?: Matrix4): this {
    const pos = geo.getAttribute('position'), nor = geo.getAttribute('normal'), col = geo.getAttribute('color'), fx = geo.getAttribute('fx');
    const v = new Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i); if (matrix) v.applyMatrix4(matrix);
      this.position.push(v.x, v.y, v.z);
      v.fromBufferAttribute(nor, i); if (matrix) v.transformDirection(matrix);
      this.normal.push(v.x, v.y, v.z);
      this.color.push(col.getX(i), col.getY(i), col.getZ(i));
      this.fx.push(fx.getX(i), fx.getY(i));
    }
    return this;
  }

  box(w: number, h: number, d: number, color: number, o: PartOptions = {}): this {
    // Posé sur sa base : y désigne le dessous.
    const g = new BoxGeometry(w, h, d);
    g.translate(0, h / 2, 0);
    return this.add(g, color, o);
  }
  cyl(rTop: number, rBottom: number, h: number, color: number, o: PartOptions & { n?: number } = {}): this {
    const g = new CylinderGeometry(rTop, rBottom, h, o.n ?? 7, 1);
    g.translate(0, h / 2, 0);
    return this.add(g, color, o);
  }
  cone(r: number, h: number, color: number, o: PartOptions & { n?: number } = {}): this {
    const g = new ConeGeometry(r, h, o.n ?? 7, 1);
    g.translate(0, h / 2, 0);
    return this.add(g, color, o);
  }
  ico(r: number, color: number, o: PartOptions & { detail?: number } = {}): this {
    return this.add(new IcosahedronGeometry(r, o.detail ?? 0), color, o);
  }
  rock(r: number, color: number, o: PartOptions = {}): this {
    return this.add(new DodecahedronGeometry(r, 0), color, { rough: r * 0.35, vary: 0.1, ...o });
  }
  tetra(r: number, color: number, o: PartOptions = {}): this {
    return this.add(new TetrahedronGeometry(r, 0), color, o);
  }
  /** Bûche couchée le long de x, bouts clairs. */
  log(r: number, length: number, color: number, cut: number, o: PartOptions = {}): this {
    const g = new CylinderGeometry(r, r, length, 7, 1, true);
    g.rotateZ(Math.PI / 2);
    this.add(g, color, o);
    for (const side of [-1, 1]) {
      const cap = new CylinderGeometry(r * 0.98, r * 0.98, 0.02, 7, 1);
      cap.rotateZ(Math.PI / 2);
      cap.translate((side * length) / 2, 0, 0);
      this.add(cap, cut, o);
    }
    return this;
  }
  /** Toit à deux pans, faîtage le long de x. y : bas du toit. */
  roof(w: number, h: number, d: number, color: number, o: PartOptions = {}): this {
    const x = w / 2, z = d / 2;
    const t = 0.1;
    const quad = (pts: number[][]) => [pts[0]!, pts[1]!, pts[2]!, pts[0]!, pts[2]!, pts[3]!].flat();
    const g = new BufferGeometry();
    const top = [[-x, 0, z], [x, 0, z], [x, h, 0], [-x, h, 0]];
    const back = [[x, 0, -z], [-x, 0, -z], [-x, h, 0], [x, h, 0]];
    const under = (a: number[][]) => [...a].reverse().map(([px, py, pz]) => [px!, py! - t, pz!]);
    const rim = (a: number[], b: number[]) => quad([[a[0]!, a[1]! - t, a[2]!], [b[0]!, b[1]! - t, b[2]!], b, a]);
    const data = [
      ...quad(top), ...quad(back), ...quad(under(top)), ...quad(under(back)),
      ...rim([-x, 0, z], [x, 0, z]), ...rim([x, 0, -z], [-x, 0, -z]),
      ...rim([x, 0, z], [x, h, 0]), ...rim([x, h, 0], [x, 0, -z]),
      ...rim([-x, h, 0], [-x, 0, z]), ...rim([-x, 0, -z], [-x, h, 0]),
    ];
    g.setAttribute('position', new BufferAttribute(new Float32Array(data), 3));
    return this.add(g, color, o);
  }
  /** Pignon triangulaire plein sous un toit, faîtage le long de x. */
  gable(w: number, h: number, d: number, color: number, o: PartOptions = {}): this {
    const x = w / 2, z = d / 2;
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array([
      x, 0, z, x, 0, -z, x, h, 0, -x, 0, -z, -x, 0, z, -x, h, 0,
    ]), 3));
    return this.add(g, color, o);
  }

  build(): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.position), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(this.normal), 3));
    g.setAttribute('color', new BufferAttribute(new Float32Array(this.color), 3));
    g.setAttribute('fx', new BufferAttribute(new Float32Array(this.fx), 2));
    g.computeBoundingSphere();
    return g;
  }
}
