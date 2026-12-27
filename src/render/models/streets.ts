import { BufferAttribute, BufferGeometry } from 'three';
import { Model } from '../geo';
import { distanceTo, groundHeight, RIVER, STREETS, YARD, type Spot, type StreetId } from '../layout';
import { C } from '../palette';

/** Terre battue, ou pavés une fois la route empierrée. */
export type Surface = 'terre' | 'pave';
const COLORS: Record<Surface, { edge: number; top: number; alt: number }> = {
  terre: { edge: 0xa97d4d, top: 0xd9b27a, alt: 0xd2a96f },
  pave: { edge: 0x7d7a78, top: 0xb4aea6, alt: 0xaaa49c },
};
/** Longueur d'un tronçon : assez court pour suivre les virages, assez long pour rester à facettes. */
const STEP = 0.62;

/** Ligne brisée aux angles arrondis, découpée en tronçons réguliers. */
function smoothLine(points: readonly Spot[], turn: number): Spot[] {
  const raw: Spot[] = [points[0]!];
  for (let i = 1; i < points.length - 1; i++) {
    const a = points[i - 1]!, b = points[i]!, c = points[i + 1]!;
    const la = Math.hypot(a.x - b.x, a.z - b.z), lc = Math.hypot(c.x - b.x, c.z - b.z), r = Math.min(turn, la * 0.49, lc * 0.49);
    const from = { x: b.x + ((a.x - b.x) / la) * r, z: b.z + ((a.z - b.z) / la) * r }, to = { x: b.x + ((c.x - b.x) / lc) * r, z: b.z + ((c.z - b.z) / lc) * r };
    for (let k = 0; k <= 6; k++) {
      const t = k / 6, i1 = (1 - t) * (1 - t), i2 = 2 * t * (1 - t), i3 = t * t;
      raw.push({ x: from.x * i1 + b.x * i2 + to.x * i3, z: from.z * i1 + b.z * i2 + to.z * i3 });
    }
  }
  raw.push(points.at(-1)!);
  const out: Spot[] = [raw[0]!];
  let left = STEP;
  for (let i = 1; i < raw.length; i++) {
    let a = raw[i - 1]!;
    const b = raw[i]!;
    for (;;) {
      const d = Math.hypot(b.x - a.x, b.z - a.z);
      if (d < left) { left -= d; break; }
      a = { x: a.x + ((b.x - a.x) / d) * left, z: a.z + ((b.z - a.z) / d) * left };
      out.push(a);
      left = STEP;
    }
  }
  if (left < STEP * 0.9) out.push(raw.at(-1)!);
  return out;
}

const triangles = (data: number[]) => { const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(data), 3)); return g; };

/** Bande posée au sol, de la largeur voulue. `keep` choisit les tronçons dessinés. */
function band(m: Model, line: readonly Spot[], from: number, to: number, lift: number, color: number, keep: (i: number) => boolean = () => true, vary = 0.05): void {
  const side = (i: number, w: number) => {
    const a = line[Math.max(0, i - 1)]!, b = line[Math.min(line.length - 1, i + 1)]!, l = Math.hypot(b.x - a.x, b.z - a.z) || 1, s = line[i]!;
    const x = s.x - ((b.z - a.z) / l) * w, z = s.z + ((b.x - a.x) / l) * w;
    return [x, Math.max(0, groundHeight(x, z)) + lift, z];
  };
  const data: number[] = [];
  for (let i = 0; i < line.length - 1; i++) {
    if (!keep(i)) continue;
    const a = side(i, from), b = side(i, to), c = side(i + 1, from), d = side(i + 1, to);
    data.push(...a, ...b, ...c, ...b, ...d, ...c);
  }
  if (data.length) m.add(triangles(data), color, { vary });
}

export function street(id: StreetId, surface: Surface): BufferGeometry {
  const m = new Model(), def = STREETS[id], c = COLORS[surface], line = smoothLine(def.points, def.turn ?? 0), w = def.width / 2;
  // Les grandes voies passent par-dessus les sentiers qui les rejoignent.
  const lift = id === 'rue' ? 0.03 : id === 'sapiniere' ? 0.015 : 0;
  // Sur la rivière, le pont prend le relais.
  const dry = line.map((s) => distanceTo(s, RIVER) > 1.5);
  band(m, line, -w - 0.13, w + 0.13, 0.014 + lift, c.edge, (i) => dry[i]!);
  band(m, line, -w, w, 0.026 + lift, c.top, (i) => dry[i]! && i % 2 === 0, 0.04);
  band(m, line, -w, w, 0.026 + lift, c.alt, (i) => dry[i]! && i % 2 === 1, 0.04);
  // Bouts arrondis : un chemin ne s'arrête jamais net.
  if (id !== 'rue') for (const s of [line[0]!, line.at(-1)!]) {
    m.cyl(w + 0.13, w + 0.13, 0.012, c.edge, { x: s.x, z: s.z, y: 0.001 + lift, n: 14, vary: 0.02 }).cyl(w, w, 0.022, c.top, { x: s.x, z: s.z, y: 0.001 + lift, n: 14, vary: 0.02 });
  }
  if (id === 'rue') {
    // Deux voies : une ligne pointillée sur les pavés, un ruban d'herbe usée sur la terre.
    band(m, line, -0.055, 0.055, 0.04 + lift, surface === 'pave' ? C.cream : 0xb98e58, (i) => i > 3 && (surface === 'pave' ? i % 3 !== 0 : i % 4 !== 1), 0.03);
    if (surface === 'pave') for (const s of [-1, 1]) band(m, line, s * (w - 0.02) - 0.07, s * (w - 0.02) + 0.07, 0.075 + lift, C.stone, (i) => i > 2, 0.1);
  } else if (def.width > 1) {
    // Bordure de pierres espacées : on lit le trajet de loin.
    line.forEach((s, i) => {
      if (i % 3 !== 1 || i >= line.length - 2 || !dry[i]) return;
      const n = line[i + 1]!, l = Math.hypot(n.x - s.x, n.z - s.z) || 1, k = i % 2 ? 1 : -1, off = w + 0.1;
      const x = s.x - ((n.z - s.z) / l) * off * k, z = s.z + ((n.x - s.x) / l) * off * k;
      m.rock(0.1 + (i % 4) * 0.018, i % 4 ? C.stone : C.stoneDark, { x, y: Math.max(0, groundHeight(x, z)) + 0.03, z, ry: i });
    });
  }
  return m.build();
}

/** Rond-point : placette de la rue ou demi-tour des tracteurs. */
export function plaza(radius: number, surface: Surface): BufferGeometry {
  const m = new Model(), c = COLORS[surface], n = 20;
  const disc = (r0: number, r1: number, y: number, color: number, keep: (i: number) => boolean) => {
    const data: number[] = [];
    for (let i = 0; i < n; i++) {
      if (!keep(i)) continue;
      const a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2;
      const at = (r: number, t: number) => [Math.cos(t) * r, y, Math.sin(t) * r];
      data.push(...at(r0, a), ...at(r1, b), ...at(r1, a));
      if (r0 > 0) data.push(...at(r0, a), ...at(r0, b), ...at(r1, b));
    }
    m.add(triangles(data), color, { vary: 0.05 });
  };
  disc(0, radius + 0.13, 0.047, c.edge, () => true);
  disc(0, radius, 0.062, c.top, (i) => i % 2 === 0);
  disc(0, radius, 0.062, c.alt, (i) => i % 2 === 1);
  if (surface === 'pave') {
    disc(0.62, 0.74, 0.07, C.cream, () => true);
    disc(radius - 0.12, radius + 0.04, 0.1, C.stone, (i) => i > 0 && i < 9);
  }
  return m.build();
}

/** Dalle de la chaîne : dallage clair, liseré de madriers. Elle s'embellit avec la scierie. */
export function yard(stage: number): BufferGeometry {
  const m = new Model(), w = YARD.x1 - YARD.x0, d = YARD.z1 - YARD.z0, cx = (YARD.x0 + YARD.x1) / 2, cz = (YARD.z0 + YARD.z1) / 2;
  const rich = stage >= 3, nx = 13, nz = 4;
  m.box(w + 0.22, 0.06, d + 0.22, rich ? C.stoneDark : C.woodDark, { x: cx, z: cz, y: 0 });
  for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) {
    m.box(w / nx - 0.03, 0.03, d / nz - 0.03, rich ? ((i + k) % 2 ? 0xd9d2c4 : 0xcfc7b8) : (i + k) % 2 ? 0xdfbd88 : 0xd6b27b, { x: YARD.x0 + (i + 0.5) * (w / nx), y: 0.055, z: YARD.z0 + (k + 0.5) * (d / nz), vary: 0.04 });
  }
  return m.build();
}

/** Emplacement d'atelier : dallage seul, ou terrain à bâtir avec ses piquets et son panneau. */
export function plot(free: boolean): BufferGeometry {
  const m = new Model(), w = 2.36, d = 2.04;
  m.box(w, 0.035, d, C.stoneDark, {});
  for (let i = 0; i < 4; i++) for (let k = 0; k < 3; k++) m.box((w - 0.16) / 4 - 0.03, 0.03, (d - 0.16) / 3 - 0.03, free ? ((i + k) % 2 ? C.dirt : 0xd2a96f) : (i + k) % 2 ? 0xd9d2c4 : 0xcfc7b8, { x: -(w - 0.16) / 2 + (i + 0.5) * ((w - 0.16) / 4), y: 0.03, z: -(d - 0.16) / 2 + (k + 0.5) * ((d - 0.16) / 3), vary: 0.05 });
  if (!free) return m.build();
  const x = w / 2 - 0.12, z = d / 2 - 0.12;
  for (const a of [-1, 1]) for (const b of [-1, 1]) m.box(0.09, 0.5, 0.09, C.wood, { x: a * x, z: b * z }).box(0.12, 0.08, 0.12, C.red, { x: a * x, y: 0.46, z: b * z });
  for (const b of [-1, 1]) m.box(w - 0.24, 0.035, 0.03, C.cream, { y: 0.36, z: b * z });
  for (const a of [-1, 1]) m.box(0.03, 0.035, d - 0.24, C.cream, { x: a * x, y: 0.36 });
  // Panneau : une maison et un plus, sans texte.
  m.box(0.1, 0.95, 0.1, C.woodDark, { z: 0.1 }).box(0.92, 0.62, 0.08, C.cream, { y: 0.72, z: 0.17 }).box(1.02, 0.07, 0.12, C.woodDark, { y: 1.33, z: 0.17 });
  m.box(0.3, 0.2, 0.03, C.wood, { x: -0.2, y: 0.8, z: 0.22 }).box(0.34, 0.34, 0.028, C.roofRed, { x: -0.2, y: 0.83, z: 0.215, rz: Math.PI / 4, s: [0.86, 0.86, 1] });
  m.box(0.28, 0.08, 0.03, C.green, { x: 0.22, y: 0.98, z: 0.22 }).box(0.08, 0.28, 0.03, C.green, { x: 0.22, y: 0.88, z: 0.22 });
  for (let i = 0; i < 3; i++) m.box(0.8, 0.08, 0.16, i % 2 ? C.plank : C.plankDark, { x: -0.5, y: 0.06 + i * 0.08, z: -0.6, ry: 0.1 - i * 0.08 });
  return m.build();
}

/** Pont couvert : les camions y disparaissent. Son axe suit x. */
export function gateway(): BufferGeometry {
  const m = new Model(), l = 3.4, w = 3.3, h = 2.05;
  m.box(l + 0.5, 0.1, w + 0.4, C.stoneDark, { y: -0.02 });
  m.box(l + 0.3, 0.04, w - 0.3, C.wood, { y: 0.075, vary: 0.08 });
  for (const s of [-1, 1]) {
    for (let i = 0; i < 13; i++) m.box(l / 13 - 0.015, h - 0.62, 0.1, i % 2 ? C.roofRed : C.roofRedDark, { x: -l / 2 + (i + 0.5) * (l / 13), y: 0.08, z: s * (w / 2 - 0.08), vary: 0.05 });
    m.box(l + 0.1, 0.12, 0.18, C.cream, { y: h - 0.56, z: s * (w / 2 - 0.08) });
    for (const x of [-l / 2, -l / 6, l / 6, l / 2]) m.box(0.16, h, 0.18, C.woodDark, { x, y: 0.06, z: s * (w / 2 - 0.08) });
  }
  // Frontons clairs aux deux entrées, intérieur sombre.
  for (const s of [-1, 1]) {
    m.box(0.12, 0.42, w, C.cream, { x: s * (l / 2), y: h - 0.36 });
    for (const z of [-1, 1]) m.box(0.12, h, 0.3, C.cream, { x: s * (l / 2), y: 0.06, z: z * (w / 2 - 0.12) });
  }
  m.box(l - 0.5, h - 0.2, 0.06, 0x3b322c, { y: 0.1, z: -w / 2 + 0.2, vary: 0 });
  m.roof(l + 0.7, 1.15, w + 0.8, C.roofGreen, { y: h, vary: 0.06 }).gable(l + 0.04, 1.02, w - 0.05, C.cream, { y: h });
  return m.build();
}
