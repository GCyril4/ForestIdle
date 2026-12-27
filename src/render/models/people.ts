import type { BufferGeometry } from 'three';
import type { StationId } from '../../config/balance';
import { Model } from '../geo';
import { C } from '../palette';

/** Les personnages regardent vers +z. Hanches à y = 0,36, épaules à y = 0,82. */
export const HIP = 0.36;
export const SHOULDER = 0.8;

function head(m: Model, skin: number, y: number): void {
  m.box(0.3, 0.28, 0.28, skin, { y, vary: 0.02 });
  m.box(0.045, 0.06, 0.02, C.black, { x: -0.07, y: y + 0.12, z: 0.145 });
  m.box(0.045, 0.06, 0.02, C.black, { x: 0.07, y: y + 0.12, z: 0.145 });
  m.box(0.07, 0.06, 0.06, skin, { y: y + 0.07, z: 0.16, vary: 0 });
}

export function apprenticeBody(): BufferGeometry {
  const m = new Model();
  m.box(0.4, 0.46, 0.26, C.green, { y: HIP });
  m.box(0.3, 0.26, 0.02, 0x3f78b5, { y: HIP, z: 0.135 });
  m.box(0.42, 0.14, 0.28, 0x3f78b5, { y: HIP - 0.02 });
  head(m, C.skin, 0.84);
  m.cyl(0.17, 0.2, 0.1, C.yellow, { y: 1.1, n: 8 });
  m.cyl(0.29, 0.29, 0.03, C.yellow, { y: 1.09, n: 8 });
  m.cyl(0.2, 0.2, 0.03, C.orange, { y: 1.12, n: 8 });
  return m.build();
}

export function lumberjackBody(): BufferGeometry {
  const m = new Model();
  m.box(0.5, 0.5, 0.32, C.red, { y: HIP });
  for (const x of [-0.13, 0.13]) m.box(0.05, 0.5, 0.335, 0x7d2a22, { x, y: HIP });
  for (const y of [HIP + 0.12, HIP + 0.32]) m.box(0.51, 0.04, 0.33, 0x7d2a22, { y });
  m.box(0.52, 0.1, 0.34, C.blueDark, { y: HIP - 0.03 });
  head(m, C.skin2, 0.88);
  m.box(0.32, 0.18, 0.12, C.beard, { y: 0.8, z: 0.11 });
  m.box(0.2, 0.1, 0.1, C.beard, { y: 0.72, z: 0.13 });
  m.box(0.34, 0.12, 0.32, C.blueDark, { y: 1.12 });
  m.box(0.22, 0.1, 0.22, C.blueDark, { y: 1.23 });
  return m.build();
}

/** Jambe : pivot à la hanche. */
export function legModel(): BufferGeometry {
  return new Model().box(0.14, 0.3, 0.16, C.blueDark, { y: -0.3 }).box(0.16, 0.1, 0.24, C.barkDark, { y: -0.36, z: 0.03 }).build();
}

/** Bras et hache : pivot aux épaules, l'outil pointe vers +z. */
export function armsModel(): BufferGeometry {
  const m = new Model();
  for (const s of [-1, 1]) m.box(0.11, 0.42, 0.12, C.cream, { x: s * 0.2, y: 0, z: 0.02, rx: Math.PI / 2, ry: 0, rz: s * 0.35 });
  m.box(0.045, 0.62, 0.045, C.woodLight, { y: 0, z: 0.38, rx: 0.15 });
  m.box(0.05, 0.16, 0.24, C.metal, { y: 0.5, z: 0.52 });
  return m.build();
}

/** Bûche portée sur l'épaule. */
export function carriedLogModel(): BufferGeometry {
  return new Model().log(0.11, 0.85, C.bark, C.woodCut, { ry: Math.PI / 2 }).build();
}

/** Scieur, bras tendus vers la poignée de la longue scie (devant lui, à z = 0,38). */
export function sawyer(kind: 0 | 1): BufferGeometry {
  const m = new Model().merge(kind ? lumberjackBody() : apprenticeBody());
  for (const s of [-1, 1]) {
    m.box(0.14, HIP, 0.16, C.blueDark, { x: s * 0.11, z: s * 0.06 }).box(0.16, 0.1, 0.24, C.barkDark, { x: s * 0.11, z: s * 0.06 + 0.03 });
    m.box(0.11, 0.42, 0.11, C.cream, { x: s * 0.21, y: SHOULDER - 0.02, z: 0.04, rx: Math.PI / 2 - 0.1, rz: s * 0.42 });
    m.box(0.09, 0.09, 0.09, kind ? C.skin2 : C.skin, { x: s * 0.05, y: SHOULDER - 0.02, z: 0.38 });
  }
  return m.build();
}

/**
 * Opérateur d'un poste, en gilet : `scierie` tient une manette, `camion` un bloc-notes, `etuve` un bonnet et une écharpe.
 * Il regarde vers +z, comme les autres.
 */
export function operatorBody(station: StationId): BufferGeometry {
  const saw = station === 'scierie', warm = station === 'etuve', vest = saw ? C.orange : warm ? C.red : C.yellow, helmet = saw ? C.yellow : C.white;
  const m = new Model();
  for (const s of [-1, 1]) m.box(0.15, HIP, 0.17, C.blueDark, { x: s * 0.11 }).box(0.17, 0.1, 0.25, C.barkDark, { x: s * 0.11, z: 0.03 });
  m.box(0.46, 0.5, 0.3, C.blue, { y: HIP });
  m.box(0.49, 0.42, 0.33, vest, { y: HIP + 0.07 }).box(0.5, 0.06, 0.34, C.white, { y: HIP + 0.2, glow: 0.25 });
  head(m, saw ? C.skin2 : C.skin, 0.88);
  if (warm) m.cyl(0.18, 0.23, 0.2, C.blue, { y: 1.13, n: 8 }).cyl(0.24, 0.24, 0.08, C.white, { y: 1.1, n: 8 }).ico(0.08, C.white, { y: 1.38 }).cyl(0.2, 0.22, 0.1, C.gold, { y: 0.82, n: 8 }).box(0.1, 0.28, 0.05, C.gold, { x: 0.1, y: 0.58, z: 0.18 });
  else m.cyl(0.21, 0.24, 0.13, helmet, { y: 1.13, n: 9 }).cyl(0.12, 0.2, 0.07, helmet, { y: 1.26, n: 9 }).box(0.3, 0.04, 0.14, helmet, { y: 1.13, z: 0.24 });
  for (const s of [-1, 1]) {
    m.box(0.12, 0.36, 0.12, C.blue, { x: s * 0.25, y: SHOULDER - 0.05, z: 0.04, rx: Math.PI / 2 - 0.25, rz: s * 0.3 });
    m.box(0.09, 0.09, 0.09, saw ? C.skin2 : C.skin, { x: s * 0.14, y: SHOULDER - 0.13, z: 0.36 });
  }
  if (station === 'camion') m.box(0.34, 0.03, 0.4, C.wood, { y: SHOULDER - 0.12, z: 0.42, rx: -0.55 }).box(0.28, 0.03, 0.32, C.white, { y: SHOULDER - 0.1, z: 0.41, rx: -0.55, vary: 0 }).box(0.12, 0.05, 0.05, C.metal, { y: SHOULDER + 0.01, z: 0.56 });
  return m.build();
}
/** Pupitre de l'opérateur de scierie, devant lui. */
export function consoleModel(): BufferGeometry {
  const m = new Model();
  m.box(0.62, 0.62, 0.26, C.metalDark, {}).box(0.7, 0.07, 0.4, C.yellow, { y: 0.61, rx: 0.3, z: -0.02 });
  for (const [x, c] of [[-0.2, C.red], [0, C.green], [0.2, C.gold]] as const) m.cyl(0.05, 0.05, 0.05, c, { x, y: 0.68, z: -0.04, n: 8, glow: 0.5 });
  m.box(0.05, 0.24, 0.05, C.black, { x: 0.27, y: 0.62, z: 0.06, rx: 0.2 });
  return m.build();
}
