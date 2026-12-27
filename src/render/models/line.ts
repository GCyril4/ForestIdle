import { type BufferGeometry, Euler, Matrix4, Quaternion, Vector3 } from 'three';
import type { StorageId } from '../../config/balance';
import { Model } from '../geo';
import { C } from '../palette';

/** Hauteur du dessus des tapis. */
export const BELT_Y = 0.52;
export const LOG_R = 0.17;
export const LOG_LENGTH = 1.1;

const place = (x: number, y: number, z: number, ry = 0) => new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromEuler(new Euler(0, ry, 0)), new Vector3(1, 1, 1));

/* -------------------------------------------------------- Tas et rangements */

/** Rangs de bûches d'un parc, selon sa taille : la largeur du rang du bas et le nombre de rangs. */
const LOG_RACKS = [[3, 3], [4, 4], [5, 5], [6, 5]] as const;
/** Couches de quatre planches d'un dépôt, selon sa taille. */
const PLANK_LAYERS = [4, 6, 9, 12] as const;
export const RACK_TIERS = 4;

/** Où poser chaque bûche ou planche, du bas vers le haut : en montrer n suffit à remplir le tas. */
export function slots(kind: StorageId, tier: number): Matrix4[] {
  const out: Matrix4[] = [];
  if (kind === 'bois') {
    const [base, rows] = LOG_RACKS[tier]!;
    for (let row = 0; row < rows; row++) {
      const n = base - (row % 2);
      for (let i = 0; i < n; i++) out.push(place(((i * 7 + row * 3) % 5) * 0.03 - 0.06, 0.07 + LOG_R + row * LOG_R * 1.74, (i - (n - 1) / 2) * LOG_R * 2.02));
    }
  } else {
    for (let y = 0; y < PLANK_LAYERS[tier]!; y++) for (let i = 0; i < 4; i++) {
      out.push(y % 2 ? place((i - 1.5) * 0.44, 0.09 + y * 0.112, 0, Math.PI / 2) : place(0, 0.09 + y * 0.112, (i - 1.5) * 0.28));
    }
  }
  return out;
}
/** Hauteur du tas quand n pièces sont posées. */
export function pileTop(kind: StorageId, tier: number, n: number): number {
  if (n < 1) return 0.1;
  const all = slots(kind, tier), y = all[Math.min(n, all.length) - 1]!.elements[13]!;
  return y + (kind === 'bois' ? LOG_R : 0.1);
}

export const pileLog = (): BufferGeometry => new Model().log(LOG_R, 1.7, C.bark, C.woodCut, { vary: 0.08 }).build();
/** Une planche couvre la longueur (1,8) ou, tournée, la largeur du tas : même pièce dans les deux sens. */
export const pilePlank = (): BufferGeometry => new Model().box(1.72, 0.095, 0.25, C.plank, { vary: 0.07 }).build();
/** Planche encore gelée : plus sombre, givrée sur le dessus. */
export const wetPlank = (): BufferGeometry => new Model().box(1.72, 0.08, 0.25, WET, { vary: 0.08 }).box(1.72, 0.015, 0.25, 0xd3e3ea, { y: 0.08, vary: 0.05 }).build();
const WET = 0xb08a63;

/** Taille des rangements selon l'allure de la scierie. */
export const rackTier = (stage: number): number => Math.min(RACK_TIERS - 1, Math.max(0, stage - 1));

/** Socle et montants : leur hauteur montre la place disponible, même quand le tas est vide. */
export function rack(kind: StorageId, tier: number): BufferGeometry {
  const m = new Model();
  if (kind === 'bois') {
    const [base, rows] = LOG_RACKS[tier]!;
    const half = base * LOG_R * 1.01, top = 0.12 + rows * LOG_R * 1.76;
    for (const x of [-0.55, 0.55]) {
      m.box(0.14, 0.08, half * 2 + 0.34, C.woodDark, { x });
      for (const s of [-1, 1]) {
        m.box(0.1, top + 0.12, 0.1, C.woodDark, { x, z: s * (half + 0.08) });
        if (tier >= 2) m.box(0.13, 0.07, 0.13, C.yellow, { x, y: top + 0.12, z: s * (half + 0.08) });
      }
    }
  } else {
    const top = 0.12 + PLANK_LAYERS[tier]! * 0.112;
    m.box(1.96, 0.08, 1.24, C.woodDark, {});
    for (const x of [-0.98, 0.98]) for (const z of [-0.62, 0.62]) {
      m.box(0.09, top + 0.12, 0.09, C.woodDark, { x, z });
      if (tier >= 2) m.box(0.12, 0.07, 0.12, C.yellow, { x, y: top + 0.12, z });
    }
    if (tier >= 1) for (const x of [-0.98, 0.98]) m.box(0.05, 0.06, 1.2, C.wood, { x, y: top * 0.55 });
  }
  return m.build();
}
/** Raccourcit les planches posées en travers à la largeur du tas. */
export function fit(at: Matrix4): Matrix4 {
  return Math.abs(at.elements[0]!) > 0.5 ? at : at.clone().scale(new Vector3(0.68, 1, 1.6));
}

/* ------------------------------------------------------- Tapis et machine */

/** Tapis roulant le long de x, à partir de l'origine. */
export function belt(length: number): BufferGeometry {
  const m = new Model();
  m.box(length, 0.05, 0.6, 0x4b4541, { x: length / 2, y: BELT_Y - 0.05, vary: 0.02 });
  for (const s of [-1, 1]) m.box(length + 0.08, 0.13, 0.07, C.yellow, { x: length / 2, y: BELT_Y - 0.11, z: s * 0.33, vary: 0.03 });
  const legs = Math.max(2, Math.round(length / 0.9) + 1);
  for (let i = 0; i < legs; i++) for (const s of [-1, 1]) m.box(0.08, BELT_Y - 0.1, 0.08, C.metalDark, { x: 0.08 + (i / (legs - 1)) * (length - 0.16), z: s * 0.3 });
  for (const x of [0, length]) m.cyl(0.085, 0.085, 0.58, C.metal, { x, y: BELT_Y - 0.085, z: -0.29, rx: Math.PI / 2, n: 8 });
  return m.build();
}
/** Lit de rouleaux en bois : le tapis d'avant le tapis. */
export function rollers(length: number): BufferGeometry {
  const m = new Model();
  for (const s of [-1, 1]) m.box(length + 0.06, 0.12, 0.09, C.wood, { x: length / 2, y: BELT_Y - 0.13, z: s * 0.31 });
  const n = Math.round(length / 0.26);
  for (let i = 0; i <= n; i++) m.cyl(0.06, 0.06, 0.56, C.woodLight, { x: (i / n) * length, y: BELT_Y - 0.06, z: -0.28, rx: Math.PI / 2, n: 7 });
  for (const x of [0.1, length - 0.1]) for (const s of [-1, 1]) m.box(0.1, BELT_Y - 0.1, 0.1, C.woodDark, { x, z: s * 0.31 });
  return m.build();
}
export const slat = (): BufferGeometry => new Model().box(0.07, 0.03, 0.56, 0x857a70, { vary: 0.02 }).build();
export const beltLog = (): BufferGeometry => new Model().log(LOG_R, LOG_LENGTH, C.bark, C.woodCut, { vary: 0.08 }).build();
export const beltPlank = (): BufferGeometry => new Model().box(LOG_LENGTH, 0.085, 0.22, C.plank, { vary: 0.06 }).build();

export const MACHINE_LENGTH = 1.24;
/** Scie battante : un caisson de bois et un portique où la lame monte et descend. */
export function frameSaw(): BufferGeometry {
  const m = new Model(), w = MACHINE_LENGTH * 0.86;
  m.box(w, BELT_Y - 0.06, 0.86, C.woodDark, {});
  for (let i = 0; i < 5; i++) m.box(w / 5 - 0.015, 0.44, 0.84, i % 2 ? C.wood : C.woodLight, { x: -w / 2 + (i + 0.5) * (w / 5), y: BELT_Y - 0.06 });
  for (const s of [-1, 1]) m.box(0.04, 0.36, 0.56, C.black, { x: s * (w / 2 + 0.005), y: BELT_Y, vary: 0 });
  for (const s of [-1, 1]) {
    m.box(0.14, 1.95, 0.14, C.woodDark, { z: s * 0.5 });
    m.box(0.1, 0.62, 0.1, C.woodDark, { x: 0.26, y: 0.1, z: s * 0.5, rz: 0.5 });
  }
  m.box(0.2, 0.15, 1.26, C.woodDark, { y: 1.88 });
  m.roof(0.62, 0.3, 1.5, C.roofRed, { y: 2.04, ry: Math.PI / 2 });
  m.cone(0.26, 0.18, C.woodCut, { x: 0.15, z: 0.72, n: 8, rough: 0.05, vary: 0.08 });
  return m.build();
}
/** Cadre mobile de la scie battante, posé sur sa position moyenne. */
export function sawFrame(): BufferGeometry {
  const m = new Model();
  for (const y of [0, 0.62]) m.box(0.09, 0.08, 0.84, C.wood, { y });
  for (const s of [-1, 1]) m.box(0.08, 0.7, 0.07, C.wood, { z: s * 0.4 });
  for (const z of [-0.13, 0.13]) { m.box(0.03, 0.6, 0.12, C.metal, { y: 0.05, z, vary: 0.02 }); for (let i = 0; i < 6; i++) m.box(0.035, 0.05, 0.05, C.white, { y: 0.08 + i * 0.095, z: z + 0.07 }); }
  return m.build();
}

/** Machine de sciage : la bûche entre d'un côté, les planches sortent de l'autre. Les lames dépassent du capot. */
export function sawMachine(stage: number): BufferGeometry {
  const m = new Model(), w = MACHINE_LENGTH, d = 0.94;
  m.box(w, BELT_Y - 0.06, d - 0.12, C.metalDark, {});
  m.box(w, 0.52, d, C.roofRed, { y: BELT_Y - 0.06, vary: 0.03 });
  m.box(w + 0.08, 0.07, d + 0.08, C.roofRedDark, { y: BELT_Y + 0.46 });
  // Passages sombres, à l'entrée et à la sortie.
  for (const s of [-1, 1]) m.box(0.04, 0.37, 0.6, C.black, { x: s * (w / 2 + 0.005), y: BELT_Y, vary: 0 });
  // Bande de sécurité.
  for (let i = 0; i < 8; i++) m.box(w / 8, 0.1, 0.03, i % 2 ? C.black : C.yellow, { x: -w / 2 + (i + 0.5) * (w / 8), y: BELT_Y + 0.02, z: d / 2 + 0.01, vary: 0.01 });
  // Moteur et évacuation de la sciure.
  m.cyl(0.15, 0.15, 0.4, C.metal, { x: -0.5, y: BELT_Y + 0.66, z: -0.28, rz: -Math.PI / 2, n: 8 });
  m.cyl(0.075, 0.075, 0.5 + stage * 0.08, C.metal, { x: 0.45, y: BELT_Y + 0.5, z: -0.3, n: 7 });
  m.cyl(0.12, 0.12, 0.06, C.metalDark, { x: 0.45, y: BELT_Y + 1 + stage * 0.08, z: -0.3, n: 7 });
  m.box(0.26, 0.05, 0.4, C.metal, { x: 0.2, y: 0.32, z: d / 2 + 0.1, rx: 0.7 });
  m.cone(0.3 + stage * 0.03, 0.22 + stage * 0.03, C.woodCut, { x: 0.2, z: d / 2 + 0.36, n: 8, rough: 0.05, vary: 0.08 });
  return m.build();
}
/** Nombre de lames sur l'axe, selon le stade de la scierie. */
export const bladesFor = (stage: number): number => (stage >= 4 ? 3 : 2);

/** Hauteur de la bûche posée sur le banc de la scie à bras. */
export const BENCH_Y = 0.74;
/** Banc de la scie à bras : deux chevalets, la bûche se pose entre les croix. */
export function sawBench(): BufferGeometry {
  const m = new Model();
  for (const x of [-0.42, 0.42]) {
    for (const s of [-1, 1]) m.box(0.1, 0.98, 0.1, C.woodDark, { x, z: s * 0.3, rx: -s * 0.62 });
    m.box(0.08, 0.08, 0.5, C.wood, { x, y: 0.24, z: -0.25 });
  }
  m.box(0.92, 0.08, 0.08, C.wood, { y: 0.3 });
  m.cone(0.36, 0.14, C.woodCut, { z: 0.04, n: 9, rough: 0.05, vary: 0.08 });
  return m.build();
}
/** Longue scie à deux poignées, le long de z. */
export function longSaw(): BufferGeometry {
  const m = new Model();
  m.box(0.028, 0.15, 1.5, C.metal, { vary: 0.02 });
  for (let i = 0; i < 13; i++) m.box(0.03, 0.05, 0.05, C.white, { y: -0.035, z: -0.66 + i * 0.11, rx: Math.PI / 4 });
  for (const s of [-1, 1]) m.box(0.06, 0.34, 0.06, C.wood, { y: 0.04, z: s * 0.78 });
  return m.build();
}

/** Allures du séchoir : cabane au poêle, four de brique, grand séchoir à deux cheminées. */
export const kilnTier = (level: number): number => (level >= 50 ? 3 : level >= 10 ? 2 : 1);
/** Bouche du séchoir : hauteur de passage des planches. */
export const KILN_Y = 0.42;
/** Le séchoir, le long de x : les planches entrent à gauche et ressortent à droite. */
export function kiln(tier: number): BufferGeometry {
  const m = new Model(), w = 1.16, d = tier >= 3 ? 1.7 : 1.45, h = tier === 1 ? 1.05 : tier === 2 ? 1.25 : 1.55, brick = 0xb5654a;
  m.box(w + 0.14, 0.1, d + 0.14, C.stoneDark, {});
  if (tier === 1) for (let i = 0; i < 6; i++) m.box(w, h / 6 - 0.012, d, i % 2 ? C.wood : C.woodLight, { y: 0.1 + (i * h) / 6 });
  else {
    m.box(w, h, d, brick, { y: 0.1, vary: 0.05 });
    for (let i = 0; i < 5; i++) m.box(w + 0.02, 0.025, d + 0.02, 0xd79a7c, { y: 0.28 + (i * h) / 5.4 });
    for (const x of [-1, 1]) for (const z of [-1, 1]) m.box(0.14, h, 0.14, C.stone, { x: x * (w / 2 - 0.03), y: 0.1, z: z * (d / 2 - 0.03) });
  }
  // Les deux bouches, avec la lueur du feu.
  for (const s of [-1, 1]) m.box(0.05, 0.42, 0.84, C.black, { x: s * (w / 2 + 0.01), y: KILN_Y - 0.12, vary: 0 }).box(0.03, 0.2, 0.62, C.flame, { x: s * (w / 2 + 0.035), y: KILN_Y - 0.08, glow: 1.5, vary: 0 });
  // Porte du foyer, face au joueur.
  m.box(0.5, 0.5, 0.08, C.metalDark, { y: 0.2, z: d / 2 + 0.03 }).box(0.32, 0.26, 0.05, C.flame, { y: 0.31, z: d / 2 + 0.08, glow: 1.55, vary: 0.05 });
  for (const x of [-0.08, 0.08]) m.box(0.035, 0.3, 0.04, C.black, { x, y: 0.29, z: d / 2 + 0.11, vary: 0 });
  m.roof(w + 0.4, tier === 3 ? 0.62 : 0.5, d + 0.42, tier === 1 ? C.roofGreen : C.roofRed, { y: h + 0.08, vary: 0.05 }).gable(w, tier === 3 ? 0.52 : 0.42, d, tier === 1 ? C.woodLight : brick, { y: h + 0.08 });
  for (const x of tier === 3 ? [-0.28, 0.28] : [0.22]) {
    const top = h + (tier === 1 ? 0.95 : 1.25);
    m.cyl(0.11, 0.13, top - h + 0.1, tier === 1 ? C.metalDark : C.stone, { x, y: h, z: -0.28, n: 8 }).cyl(0.16, 0.16, 0.08, C.black, { x, y: top + 0.05, z: -0.28, n: 8 });
  }
  if (tier >= 2) m.cyl(0.1, 0.1, 0.05, C.white, { x: 0.38, y: 0.95, z: d / 2 + 0.02, rx: Math.PI / 2, n: 10 }).box(0.02, 0.09, 0.02, C.red, { x: 0.38, y: 0.95, z: d / 2 + 0.08, rz: -0.6 });
  for (let i = 0; i < 4; i++) m.log(0.07, 0.42, C.bark, C.woodCut, { x: -0.36, y: 0.08 + Math.floor(i / 2) * 0.13, z: d / 2 + 0.2 + (i % 2) * 0.15 });
  return m.build();
}

/** Avant la scierie : un chevalet et sa scie à main. */
export function sawhorse(): BufferGeometry {
  const m = new Model();
  for (const x of [-0.36, 0.36]) for (const s of [-1, 1]) m.box(0.08, 0.78, 0.08, C.woodDark, { x, z: s * 0.2, rx: s * 0.5 });
  m.box(0.86, 0.07, 0.07, C.wood, { y: 0.24 });
  m.log(LOG_R, 1.15, C.bark, C.woodCut, { y: 0.62, vary: 0.08 });
  m.box(0.02, 0.17, 0.72, C.metal, { x: 0.2, y: 0.72, z: 0.1, rx: 0.12 });
  m.box(0.06, 0.2, 0.14, C.red, { x: 0.2, y: 0.76, z: 0.5, rx: 0.12 });
  m.cone(0.24, 0.12, C.woodCut, { x: 0.2, z: 0.05, n: 7, rough: 0.05, vary: 0.08 });
  return m.build();
}
