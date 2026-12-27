import type { BufferGeometry } from 'three';
import { Model } from '../geo';
import { C } from '../palette';

function windowPane(m: Model, x: number, y: number, z: number, side: 'x' | 'z', w = 0.42, h = 0.42): void {
  const t = 0.06;
  if (side === 'z') {
    m.box(w + 0.12, h + 0.12, t, C.woodDark, { x, y: y - 0.06, z });
    m.box(w, h, t + 0.03, C.lamp, { x, y, z, glow: 0.9, vary: 0 });
    m.box(0.05, h, t + 0.05, C.woodDark, { x, y, z });
  } else {
    m.box(t, h + 0.12, w + 0.12, C.woodDark, { x, y: y - 0.06, z });
    m.box(t + 0.03, h, w, C.lamp, { x, y, z, glow: 0.9, vary: 0 });
    m.box(t + 0.05, h, 0.05, C.woodDark, { x, y, z });
  }
}

/** Mur de rondins empilés, le long de x ou de z. */
function logWalls(m: Model, w: number, d: number, rows: number, color: number): number {
  const r = 0.13;
  for (let i = 0; i < rows; i++) {
    const y = r + i * r * 1.82;
    for (const s of [-1, 1]) {
      m.log(r, w + 0.3, color, C.woodCut, { y, z: (s * d) / 2, vary: 0.08 });
      m.log(r, d + 0.3, color, C.woodCut, { y: y + r * 0.4, x: (s * w) / 2, ry: Math.PI / 2, vary: 0.08 });
    }
  }
  return r + rows * r * 1.82;
}

export function cabin(roof: number, w = 2.2, d = 1.8, rows = 5): BufferGeometry {
  const m = new Model();
  m.box(w + 0.1, 0.12, d + 0.1, C.stoneDark, { y: -0.04 });
  const h = logWalls(m, w, d, rows, C.wood);
  m.gable(w, 0.92, d, C.woodLight, { y: h - 0.05 });
  m.roof(w + 0.62, 1.05, d + 0.72, roof, { y: h - 0.12, vary: 0.05 });
  m.box(0.52, 0.84, 0.08, C.woodDark, { x: -w * 0.2, z: d / 2 + 0.12 });
  m.box(0.06, 0.06, 0.05, C.gold, { x: -w * 0.2 + 0.17, y: 0.42, z: d / 2 + 0.18 });
  windowPane(m, w * 0.24, 0.55, d / 2 + 0.11, 'z');
  windowPane(m, w / 2 + 0.12, 0.55, 0, 'x');
  m.box(0.34, 1.1, 0.34, C.stone, { x: w * 0.27, y: h + 0.1, z: -d * 0.22 });
  m.box(0.42, 0.1, 0.42, C.stoneDark, { x: w * 0.27, y: h + 1.18, z: -d * 0.22 });
  return m.build();
}

export function tent(color: number): BufferGeometry {
  const m = new Model();
  m.roof(1.7, 1.15, 1.6, color, { y: 0.1 });
  m.gable(1.5, 1.05, 1.42, C.cream, { y: 0.02 });
  m.add(new Model().gable(1.52, 0.8, 0.5, C.black).build(), C.black, { x: 0.01, y: 0.02, vary: 0 });
  m.cyl(0.03, 0.03, 1.4, C.wood, { x: 0.78, n: 4 });
  return m.build();
}

/** Abri de la scie à bras : quatre poteaux, un toit de planches, de quoi affûter. */
function sawShelter(): BufferGeometry {
  const m = new Model(), w = 2.5, d = 1.7;
  m.box(w + 0.1, 0.07, d + 0.1, C.plankDark, { y: -0.01 });
  for (const x of [-w / 2, w / 2]) { m.box(0.13, 1.75, 0.13, C.woodDark, { x, z: -d / 2 }); m.box(0.13, 1.35, 0.13, C.woodDark, { x, z: d / 2 }); }
  for (let i = 0; i < 8; i++) m.box((w + 0.5) / 8 - 0.02, 0.07, d + 0.75, i % 2 ? C.wood : C.woodLight, { x: -(w + 0.5) / 2 + (i + 0.5) * ((w + 0.5) / 8), y: 1.52, rx: 0.23 });
  m.box(w + 0.5, 0.06, 0.1, C.woodDark, { y: 1.33, z: d / 2 + 0.24 });
  // Quelques planches déjà sciées, une meule et une scie accrochée.
  for (let i = 0; i < 4; i++) m.box(1.25, 0.08, 0.7, i % 2 ? C.plank : C.plankDark, { x: -0.45, y: 0.07 + i * 0.1, z: -0.25 });
  m.cyl(0.26, 0.26, 0.12, C.stone, { x: 0.72, y: 0.52, z: 0.1, rx: Math.PI / 2, n: 12 });
  for (const s of [-1, 1]) m.box(0.07, 0.6, 0.07, C.woodDark, { x: 0.72 + s * 0.2, z: 0.16 });
  m.box(1.0, 0.16, 0.03, C.metal, { x: 0.35, y: 1.0, z: -d / 2 + 0.09 });
  return m.build();
}

/** Scierie, de l'abri (1) au grand bâtiment (4). */
export function sawmill(stage: number): BufferGeometry {
  if (stage <= 1) return sawShelter();
  const m = new Model();
  const w = 3.1, d = 2.3;
  m.box(w + 0.3, 0.14, d + 0.3, C.stoneDark, { y: -0.03 });
  m.box(w + 0.1, 0.1, d + 0.1, C.plankDark, { y: 0.08 });
  for (const x of [-w / 2, 0, w / 2]) for (const z of [-d / 2, d / 2]) m.box(0.16, 1.75, 0.16, C.woodDark, { x, y: 0.1, z });
  // Mur du fond en planches.
  for (let i = 0; i < 10; i++) m.box(w / 10 - 0.02, 1.7, 0.08, i % 2 ? C.wood : C.woodLight, { x: -w / 2 + (i + 0.5) * (w / 10), y: 0.14, z: -d / 2 });
  for (let i = 0; i < 7; i++) m.box(0.08, stage > 2 ? 1.7 : 0.8, d / 7 - 0.02, i % 2 ? C.wood : C.woodLight, { x: -w / 2, y: 0.14, z: -d / 2 + (i + 0.5) * (d / 7) });
  m.roof(w + 0.8, 0.95, d + 0.9, stage > 2 ? C.roofRed : C.woodDark, { y: 1.85, vary: 0.05 });
  m.gable(w + 0.05, 0.85, d, C.woodLight, { y: 1.85 });
  // Bois débité à l'abri : le sciage se passe dehors, sur la chaîne.
  for (const [x, n] of [[-0.75, 7], [0.75, 5]] as const) for (let i = 0; i < n; i++) m.box(1.2, 0.1, 0.8, i % 2 ? C.plank : C.plankDark, { x, y: 0.18 + i * 0.12, z: -0.45 });
  if (stage >= 3) {
    // Aile latérale et lanterneau vitré.
    m.box(1.5, 1.35, 1.7, C.wood, { x: w / 2 + 0.85, y: 0, z: -0.2, vary: 0.05 });
    m.roof(1.95, 0.7, 2.2, C.roofRedDark, { x: w / 2 + 0.85, y: 1.32, z: -0.2 });
    m.gable(1.5, 0.62, 1.7, C.woodLight, { x: w / 2 + 0.85, y: 1.33, z: -0.2 });
    windowPane(m, w / 2 + 0.6, 0.55, 0.68, 'z');
    windowPane(m, w / 2 + 1.62, 0.55, -0.2, 'x');
    m.box(1.5, 0.55, 0.9, C.cream, { y: 2.45 });
    for (const x of [-0.45, 0.05, 0.55]) m.box(0.3, 0.3, 0.94, C.lamp, { x: x - 0.05, y: 2.58, glow: 0.8 });
    m.roof(1.8, 0.42, 1.25, C.roofRed, { y: 3 });
  }
  if (stage >= 4) {
    // Cheminée de brique et étage sur l'aile.
    m.cyl(0.24, 0.34, 3.6, 0xb5654a, { x: -w / 2 - 0.25, z: -0.75, n: 8, vary: 0.09 });
    m.cyl(0.3, 0.3, 0.16, C.stoneDark, { x: -w / 2 - 0.25, y: 3.55, z: -0.75, n: 8 });
    m.box(1.3, 0.8, 1.4, C.wood, { x: w / 2 + 0.85, y: 1.35, z: -0.2 });
    m.roof(1.8, 0.75, 2.05, C.roofRed, { x: w / 2 + 0.85, y: 2.12, z: -0.2 });
    m.gable(1.3, 0.6, 1.4, C.woodLight, { x: w / 2 + 0.85, y: 2.14, z: -0.2 });
    windowPane(m, w / 2 + 0.85, 1.55, 0.53, 'z');
  }
  return m.build();
}

/** Deuxième scierie : plus étroite, toit bleu, une grande baie vitrée et sa cheminée. */
export function secondMill(): BufferGeometry {
  const m = new Model(), w = 2, d = 2.2, h = 1.95;
  m.box(w + 0.2, 0.14, d + 0.2, C.stoneDark, { y: -0.03 });
  for (let i = 0; i < 8; i++) m.box(w / 8 - 0.015, h, d, i % 2 ? C.cream : 0xf3dfb6, { x: -w / 2 + (i + 0.5) * (w / 8), y: 0.08, vary: 0.03 });
  for (const x of [-w / 2, w / 2]) for (const z of [-d / 2, d / 2]) m.box(0.15, h + 0.05, 0.15, C.woodDark, { x, y: 0.06, z });
  m.gable(w + 0.04, 0.95, d, C.cream, { y: h });
  m.roof(w + 0.5, 1.05, d + 0.62, C.roofBlue, { y: h - 0.02, vary: 0.05 });
  // Porte d'atelier ouverte et vitrage au-dessus.
  m.box(1.1, 1.15, 0.07, C.black, { y: 0.1, z: d / 2 + 0.02, vary: 0 });
  m.box(1.26, 0.1, 0.12, C.woodDark, { y: 1.24, z: d / 2 + 0.03 });
  for (const x of [-0.42, 0, 0.42]) m.box(0.32, 0.32, 0.08, C.lamp, { x, y: 1.45, z: d / 2 + 0.03, glow: 0.9, vary: 0 });
  windowPane(m, w / 2 + 0.03, 0.85, 0.45, 'x');
  windowPane(m, w / 2 + 0.03, 0.85, -0.45, 'x');
  m.cyl(0.16, 0.22, 1.5, 0xb5654a, { x: -0.55, y: h + 0.35, z: -0.6, n: 8, vary: 0.09 });
  m.cyl(0.21, 0.21, 0.12, C.stoneDark, { x: -0.55, y: h + 1.82, z: -0.6, n: 8 });
  return m.build();
}

export function sawBlade(): BufferGeometry {
  const m = new Model();
  m.cyl(0.36, 0.36, 0.035, C.metal, { n: 14, rx: Math.PI / 2, z: -0.017, vary: 0.02 });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    m.box(0.09, 0.07, 0.035, C.white, { x: Math.cos(a) * 0.37, y: Math.sin(a) * 0.37 - 0.035, rz: a });
  }
  m.cyl(0.08, 0.08, 0.07, C.metalDark, { n: 8, rx: Math.PI / 2, z: -0.035 });
  return m.build();
}

/** Pépinière : des planches de culture qui se remplissent. */
export function nursery(level: number): BufferGeometry {
  const m = new Model();
  const beds = Math.min(4, 1 + Math.floor(level / 3));
  for (let b = 0; b < beds; b++) {
    const x = (b % 2) * 1.25 - 0.62, z = Math.floor(b / 2) * 1.35 - 0.68;
    m.box(1.12, 0.16, 1.16, C.woodDark, { x, z });
    m.box(1.0, 0.18, 1.04, C.soilDark, { x, z });
    const filled = Math.min(9, 2 + (level - b * 3) * 2);
    for (let i = 0; i < filled; i++) {
      const px = x + ((i % 3) - 1) * 0.3, pz = z + (Math.floor(i / 3) - 1) * 0.32;
      const size = 0.75 + Math.min(1, level / 14) * 0.5;
      m.cone(0.13 * size, 0.38 * size, (i + b) % 2 ? 0x74c069 : 0x9bd05a, { n: 5, x: px, z: pz, y: 0.2, sway: 0.7 });
    }
  }
  m.box(0.05, 0.6, 0.05, C.wood, { x: -1.35, z: 1.4 });
  m.box(0.5, 0.28, 0.05, C.cream, { x: -1.35, y: 0.42, z: 1.43 });
  m.cone(0.09, 0.18, C.green, { x: -1.35, y: 0.47, z: 1.47, n: 4 });
  return m.build();
}

export function garage(): BufferGeometry {
  const m = new Model();
  m.box(2.6, 1.3, 2.2, C.roofBlue, { vary: 0.03 });
  m.box(2.0, 1.05, 0.08, C.cream, { z: 1.1 });
  for (const y of [0.25, 0.5, 0.75]) m.box(1.9, 0.03, 0.1, C.plankDark, { y, z: 1.11 });
  m.roof(3, 0.7, 2.7, C.metalDark, { y: 1.28 });
  m.gable(2.6, 0.6, 2.2, C.roofBlue, { y: 1.28 });
  windowPane(m, 1.31, 0.55, 0, 'x');
  return m.build();
}

export function bridge(): BufferGeometry {
  const m = new Model();
  for (let i = 0; i < 11; i++) m.box(0.3, 0.09, 1.5, i % 2 ? C.wood : C.woodLight, { x: (i - 5) * 0.33, y: 0.06 + 0.24 * Math.cos(((i - 5) / 5) * 1.3) });
  for (const s of [-1, 1]) {
    for (const x of [-1.5, 0, 1.5]) m.box(0.1, 0.62, 0.1, C.woodDark, { x, z: s * 0.72, y: x === 0 ? 0.26 : 0.08 });
    m.box(1.62, 0.07, 0.07, C.woodDark, { x: -0.75, z: s * 0.72, y: 0.7, rz: 0.11 });
    m.box(1.62, 0.07, 0.07, C.woodDark, { x: 0.75, z: s * 0.72, y: 0.7, rz: -0.11 });
  }
  return m.build();
}

/** Panneau planté devant une zone encore fermée. */
export function lockedSign(): BufferGeometry {
  const m = new Model();
  m.box(0.14, 1.5, 0.14, C.woodDark, {});
  m.box(1.3, 0.72, 0.12, C.woodLight, { y: 0.95, z: 0.09 });
  m.box(1.42, 0.08, 0.16, C.woodDark, { y: 1.66, z: 0.09 });
  m.box(0.34, 0.28, 0.08, C.gold, { y: 1.06, z: 0.18, glow: 0.4 });
  m.box(0.07, 0.2, 0.06, C.metalDark, { x: -0.1, y: 1.32, z: 0.17 });
  m.box(0.07, 0.2, 0.06, C.metalDark, { x: 0.1, y: 1.32, z: 0.17 });
  m.box(0.27, 0.06, 0.06, C.metalDark, { y: 1.5, z: 0.17 });
  return m.build();
}
