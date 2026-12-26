import type { BufferGeometry } from 'three';
import { Model } from '../geo';
import { C } from '../palette';

/** Les véhicules avancent vers +z. Chaque roue : [x, z, rayon, largeur]. */
export type Wheel = readonly [x: number, z: number, r: number, w: number];
export interface VehicleModel { body: () => BufferGeometry; wheels: readonly Wheel[] }

export const truck: VehicleModel = {
  body: () => {
    const m = new Model();
    m.box(0.8, 0.16, 3, C.metalDark, { y: 0.34 });
    m.box(1.06, 0.62, 0.95, C.red, { y: 0.4, z: 1.18 });
    m.box(1.0, 0.5, 0.66, C.red, { y: 1, z: 1.06 });
    m.box(0.88, 0.34, 0.04, C.glass, { y: 1.07, z: 1.4, glow: 0.25 });
    for (const s of [-1, 1]) {
      m.box(0.04, 0.32, 0.42, C.glass, { x: s * 0.5, y: 1.08, z: 1.08, glow: 0.25 });
      m.box(0.18, 0.14, 0.05, C.lamp, { x: s * 0.36, y: 0.62, z: 1.67, glow: 1 });
    }
    m.box(1.08, 0.12, 0.1, C.cream, { y: 0.42, z: 1.68 });
    m.box(0.5, 0.18, 0.04, C.metalDark, { y: 0.6, z: 1.66 });
    m.cyl(0.05, 0.05, 0.6, C.metal, { x: 0.46, y: 1, z: 0.64, n: 6 });
    m.box(1.14, 0.1, 2.0, C.woodDark, { y: 0.5, z: -0.52 });
    for (const s of [-1, 1]) for (const z of [-1.4, -0.5, 0.4]) m.box(0.07, 0.62, 0.07, C.wood, { x: s * 0.53, y: 0.56, z });
    return m.build();
  },
  wheels: [[-0.48, 1.1, 0.29, 0.2], [0.48, 1.1, 0.29, 0.2], [-0.48, -0.35, 0.29, 0.22], [0.48, -0.35, 0.29, 0.22], [-0.48, -1.05, 0.29, 0.22], [0.48, -1.05, 0.29, 0.22]],
};

/** Chargement de planches, posé sur le plateau du camion. */
export function plankLoad(): BufferGeometry {
  const m = new Model();
  for (let y = 0; y < 4; y++) for (let x = 0; x < 3; x++) {
    m.box(0.29, 0.13, 1.82, (x + y) % 2 ? C.plank : C.plankDark, { x: (x - 1) * 0.31, y: 0.6 + y * 0.145, z: -0.52 });
  }
  return m.build();
}

export const tractor: VehicleModel = {
  body: () => {
    const m = new Model();
    m.box(0.52, 0.44, 1.1, C.green, { y: 0.5, z: 0.5 });
    m.box(0.54, 0.3, 0.04, C.cream, { y: 0.56, z: 1.06 });
    m.box(0.8, 0.3, 0.7, C.green, { y: 0.5, z: -0.34 });
    m.box(0.3, 0.12, 0.3, C.black, { y: 0.8, z: -0.4 });
    for (const x of [-0.32, 0.32]) for (const z of [-0.64, 0.02]) m.box(0.05, 0.78, 0.05, C.metalDark, { x, y: 0.75, z });
    m.box(0.86, 0.08, 0.9, C.yellow, { y: 1.52, z: -0.3 });
    m.cyl(0.04, 0.05, 0.5, C.metalDark, { x: 0.18, y: 0.92, z: 0.72, n: 6 });
    for (const s of [-1, 1]) {
      m.box(0.1, 0.1, 0.04, C.lamp, { x: s * 0.17, y: 0.78, z: 1.07, glow: 1 });
      m.box(0.2, 0.08, 0.8, C.green, { x: s * 0.46, y: 0.98, z: -0.36 });
    }
    // Remorque à grumes.
    m.box(0.07, 0.07, 0.7, C.metalDark, { y: 0.42, z: -1.0 });
    m.box(0.7, 0.1, 1.9, C.woodDark, { y: 0.44, z: -2.1 });
    for (const s of [-1, 1]) for (const z of [-2.85, -1.4]) m.box(0.06, 0.6, 0.06, C.metalDark, { x: s * 0.36, y: 0.5, z });
    return m.build();
  },
  wheels: [[-0.44, -0.36, 0.46, 0.22], [0.44, -0.36, 0.46, 0.22], [-0.34, 0.76, 0.27, 0.16], [0.34, 0.76, 0.27, 0.16], [-0.42, -2.35, 0.27, 0.16], [0.42, -2.35, 0.27, 0.16]],
};

export function logLoad(): BufferGeometry {
  const m = new Model();
  const rows: [number, number][] = [[-0.21, 0], [0.02, 0], [0.23, 0], [-0.1, 0.19], [0.12, 0.19], [0.01, 0.37]];
  rows.forEach(([x, y], i) => m.log(0.115, 1.95 - (i % 3) * 0.12, i % 2 ? C.bark : C.barkDark, C.woodCut, { x, y: 0.66 + y, z: -2.1, ry: Math.PI / 2 }));
  return m.build();
}

export const harvester: VehicleModel = {
  body: () => {
    const m = new Model();
    m.box(0.96, 0.42, 2.3, C.metalDark, { y: 0.44 });
    m.box(1.0, 0.55, 1.05, C.orange, { y: 0.84, z: -0.62 });
    m.box(0.9, 0.06, 0.6, C.black, { y: 1.12, z: -0.62 });
    m.box(0.94, 0.86, 0.84, C.orange, { y: 0.84, z: 0.42 });
    m.box(0.8, 0.52, 0.04, C.glass, { y: 1.08, z: 0.85, glow: 0.3 });
    for (const s of [-1, 1]) {
      m.box(0.04, 0.5, 0.6, C.glass, { x: s * 0.48, y: 1.1, z: 0.42, glow: 0.3 });
      m.box(0.16, 0.1, 0.06, C.lamp, { x: s * 0.3, y: 1.72, z: 0.8, glow: 1 });
    }
    m.box(1.0, 0.08, 0.92, C.cream, { y: 1.7, z: 0.42 });
    m.cyl(0.06, 0.06, 0.5, C.metal, { x: -0.36, y: 1.35, z: -0.9, n: 6 });
    m.cyl(0.24, 0.28, 0.3, C.metalDark, { x: 0, y: 0.86, z: 1.05, n: 8 });
    return m.build();
  },
  wheels: [[-0.56, 0.78, 0.44, 0.3], [0.56, 0.78, 0.44, 0.3], [-0.56, -0.2, 0.44, 0.3], [0.56, -0.2, 0.44, 0.3], [-0.56, -0.98, 0.44, 0.3], [0.56, -0.98, 0.44, 0.3]],
};

/** Bras de l'abatteuse : pivot à la tourelle, replié vers +z. */
export function harvesterArm(): BufferGeometry {
  const m = new Model();
  m.box(0.2, 1.7, 0.22, C.orange, { rx: 0.45 });
  m.box(0.16, 1.5, 0.18, C.orange, { y: 1.5, z: 0.72, rx: 2.0 });
  m.box(0.34, 0.6, 0.34, C.metalDark, { y: 0.35, z: 2.05 });
  for (const s of [-1, 1]) m.box(0.08, 0.12, 0.36, C.metal, { x: s * 0.2, y: 0.42, z: 2.32, ry: s * 0.4 });
  m.box(0.4, 0.05, 0.3, C.metal, { y: 0.34, z: 2.3 });
  return m.build();
}

export function wheelModel(): BufferGeometry {
  // Rayon 1, largeur 1, axe x.
  const m = new Model();
  m.cyl(1, 1, 1, C.black, { n: 10, x: 0.5, rz: Math.PI / 2, vary: 0.1 });
  m.cyl(0.52, 0.52, 1.08, C.yellow, { n: 6, x: 0.54, rz: Math.PI / 2 });
  return m.build();
}
