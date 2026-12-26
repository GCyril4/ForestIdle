import type { BufferGeometry } from 'three';
import type { SpeciesId } from '../../config/balance';
import { Model, seeded } from '../geo';
import { C } from '../palette';

/** Hauteur approximative de chaque essence, pour placer textes et effets. */
export const TREE_HEIGHT: Record<SpeciesId, number> = { bouleau: 3.7, sapin: 4.3, chene: 3.9, erable: 3.8, sequoia: 7.2 };

function blobs(m: Model, seed: number, list: [x: number, y: number, z: number, r: number][], colors: number[]): void {
  const rnd = seeded(seed);
  list.forEach(([x, y, z, r], i) => {
    m.ico(r, colors[i % colors.length]!, { x, y, z, ry: rnd() * 6, rx: rnd() * 6, detail: 1, rough: r * 0.34, vary: 0.13, sway: 0.42, s: [1, 0.9, 1] });
  });
}

function bouleau(): BufferGeometry {
  const m = new Model();
  m.cyl(0.13, 0.19, 2.3, C.barkWhite, { n: 6, sway: 0.16, vary: 0.03 });
  for (const [y, a, w] of [[0.35, 0.4, 0.2], [0.75, 2.4, 0.16], [1.15, 4.4, 0.18], [1.5, 1.1, 0.14], [0.55, 5.4, 0.13], [1.75, 3.2, 0.12]] as const) {
    m.box(w, 0.06, 0.05, C.barkMark, { x: Math.sin(a) * 0.16, y, z: Math.cos(a) * 0.16, ry: a, sway: 0.16 });
  }
  blobs(m, 3, [[0, 2.35, 0, 0.92], [0.45, 2.0, 0.35, 0.6], [-0.5, 1.95, 0.15, 0.62], [0.08, 3.08, -0.05, 0.64], [-0.15, 2.0, -0.5, 0.58]], [C.birch, C.birch2]);
  return m.build();
}

function sapin(): BufferGeometry {
  const m = new Model();
  m.cyl(0.15, 0.24, 1.2, C.bark, { n: 6 });
  for (let i = 0; i < 4; i++) {
    m.cone(1.18 - i * 0.24, 1.3 - i * 0.12, i === 3 ? 0x8fd29a : i % 2 ? C.fir2 : C.fir, { n: 8, y: 0.85 + i * 0.74, ry: i * 0.7, rough: 0.13, vary: 0.1, sway: 0.3 });
  }
  return m.build();
}

function chene(): BufferGeometry {
  const m = new Model();
  m.cyl(0.25, 0.4, 1.6, C.barkDark, { n: 7, rough: 0.07 });
  m.cyl(0.1, 0.17, 1, C.barkDark, { n: 5, x: 0.15, y: 1.2, rz: -0.75 });
  m.cyl(0.1, 0.17, 1, C.barkDark, { n: 5, x: -0.15, y: 1.15, rz: 0.8, ry: 0.5 });
  blobs(m, 8, [[0, 2.7, 0, 1.12], [0.92, 2.15, 0.2, 0.8], [-0.9, 2.1, 0.32, 0.84], [0.1, 2.05, 0.92, 0.72], [0.1, 2.2, -0.9, 0.78], [0.3, 3.3, 0.1, 0.62]], [C.oak, C.oak2]);
  return m.build();
}

function erable(): BufferGeometry {
  const m = new Model();
  m.cyl(0.15, 0.25, 1.7, C.bark, { n: 6 });
  m.cyl(0.07, 0.11, 0.8, C.bark, { n: 5, x: 0.08, y: 1.2, rz: -0.7 });
  m.cyl(0.07, 0.11, 0.8, C.bark, { n: 5, x: -0.08, y: 1.1, rz: 0.7 });
  blobs(m, 12, [[0, 2.5, 0, 1.02], [0.72, 2.0, 0.25, 0.7], [-0.72, 2.05, 0.2, 0.7], [0, 3.22, 0, 0.66], [0, 1.95, -0.7, 0.66], [0.05, 1.9, 0.75, 0.56]], [C.maple, C.maple3, C.maple2]);
  return m.build();
}

function sequoia(): BufferGeometry {
  const m = new Model();
  m.cyl(0.42, 0.8, 1.1, C.barkRed, { n: 8, rough: 0.1, vary: 0.1 });
  m.cyl(0.22, 0.44, 4.6, C.barkRed, { n: 8, y: 1.05, rough: 0.05, vary: 0.1 });
  const rnd = seeded(4);
  for (let i = 0; i < 6; i++) {
    m.cone(1.22 - i * 0.13, 1.05, i % 2 ? C.sequoia2 : C.sequoia, { n: 8, y: 2.6 + i * 0.68, ry: rnd() * 3, rough: 0.2, vary: 0.12, sway: 0.2 });
  }
  m.cyl(0.05, 0.09, 0.8, C.barkRed, { n: 5, x: 0.35, y: 2.1, rz: -1.1 });
  return m.build();
}

export const TREE_MODELS: Record<SpeciesId, () => BufferGeometry> = { bouleau, sapin, chene, erable, sequoia };

export function stumpModel(): BufferGeometry {
  const m = new Model();
  m.cyl(0.24, 0.32, 0.3, C.bark, { n: 8 });
  m.cyl(0.235, 0.235, 0.03, C.woodCut, { n: 8, y: 0.3 });
  m.cyl(0.13, 0.13, 0.02, C.woodLight, { n: 8, y: 0.325 });
  for (const a of [0.4, 2.3, 4.1]) m.cone(0.13, 0.3, C.bark, { n: 4, x: Math.cos(a) * 0.3, z: Math.sin(a) * 0.3, y: -0.05 });
  return m.build();
}

export function sproutModel(): BufferGeometry {
  const m = new Model();
  m.cyl(0.03, 0.045, 0.5, 0x7faa3f, { n: 5, sway: 0.5 });
  for (let i = 0; i < 4; i++) {
    const a = i * 1.7;
    m.tetra(0.2, i % 2 ? 0x9bd04a : 0xb6e05e, { x: Math.cos(a) * 0.16, z: Math.sin(a) * 0.16, y: 0.28 + i * 0.1, s: [1.3, 0.35, 0.8], ry: -a, rz: 0.4, sway: 0.5 });
  }
  return m.build();
}

export function wildFirModel(): BufferGeometry {
  const m = new Model();
  m.cyl(0.13, 0.18, 0.7, C.barkDark, { n: 5 });
  m.cone(1.15, 1.7, C.wildFir, { n: 7, y: 0.5, vary: 0.09, sway: 0.18, rough: 0.12 });
  m.cone(0.88, 1.5, C.wildFir2, { n: 7, y: 1.45, ry: 0.5, vary: 0.09, sway: 0.18, rough: 0.12 });
  m.cone(0.55, 1.2, C.wildFir, { n: 6, y: 2.4, ry: 1, vary: 0.09, sway: 0.18, rough: 0.1 });
  return m.build();
}

export function wildLeafModel(): BufferGeometry {
  const m = new Model();
  m.cyl(0.12, 0.17, 1, C.barkDark, { n: 5 });
  m.ico(0.95, C.wildLeaf, { y: 1.65, rough: 0.3, vary: 0.12, sway: 0.25, detail: 1 });
  m.ico(0.62, 0x7ab552, { y: 2.45, x: 0.2, rough: 0.2, vary: 0.12, sway: 0.25 });
  return m.build();
}

export function tuftModel(): BufferGeometry {
  const m = new Model();
  for (let i = 0; i < 5; i++) {
    const a = i * 1.26;
    m.cone(0.05, 0.3 + (i % 2) * 0.14, i % 2 ? C.grassLight : C.grassDark, { n: 3, x: Math.cos(a) * 0.1, z: Math.sin(a) * 0.1, rx: Math.sin(a) * 0.35, rz: -Math.cos(a) * 0.35, sway: 0.7 });
  }
  return m.build();
}

export function flowerModel(): BufferGeometry {
  const m = new Model();
  m.cyl(0.015, 0.02, 0.28, C.grassDark, { n: 3, sway: 0.6 });
  // Pétales blancs : la teinte vient de la couleur d'instance.
  m.cyl(0.1, 0.05, 0.06, 0xffffff, { n: 5, y: 0.26, sway: 0.6, vary: 0 });
  m.cyl(0.04, 0.04, 0.04, 0xffe27a, { n: 5, y: 0.31, sway: 0.6 });
  return m.build();
}

export function rockModel(): BufferGeometry {
  return new Model().rock(0.4, C.stone, { y: 0.14, s: [1.2, 0.75, 1] }).rock(0.22, C.stoneDark, { x: 0.42, y: 0.08, z: 0.16 }).build();
}
