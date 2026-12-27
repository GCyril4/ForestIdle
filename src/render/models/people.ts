import type { BufferGeometry } from 'three';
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
