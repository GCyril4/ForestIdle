import { BufferAttribute, BufferGeometry } from 'three';
import type { WorkshopId } from '../../config/balance';
import { Model } from '../geo';
import { C } from '../palette';

/**
 * Ateliers, vus de trois quarts : leurs faces visibles sont +z et +x.
 * Emprise d'environ 1,8 x 1,6. Taille 0 (niveaux 1 à 4), 1 (5 à 9), 2 (niveau 10).
 */
export const workshopTier = (level: number): number => (level >= 10 ? 2 : level >= 5 ? 1 : 0);

/** Rayon de la voie du petit train, autour de l'atelier de jouets. */
export const TRAIN_RADIUS = 1.12;
const MULCH = 0x9a5f38;
const sack = (m: Model, x: number, y: number, z: number, label: number, ry = 0) => {
  m.box(0.34, 0.17, 0.24, C.cream, { x, y, z, ry, vary: 0.06 });
  m.box(0.2, 0.175, 0.12, label, { x, y, z, ry, vary: 0.02 });
};
/** Tas de sacs, du bas vers le haut. */
const sacks = (m: Model, n: number, x: number, z: number, label: number) => { for (let i = 0; i < n; i++) sack(m, x + (i % 2) * 0.36, 0.02 + Math.floor(i / 2) * 0.17, z + (Math.floor(i / 2) % 2) * 0.04, label, (i % 3) * 0.08 - 0.06); };
const pallet = (m: Model, x: number, y: number, z: number, ry = 0) => {
  const c = Math.cos(ry), s = Math.sin(ry);
  for (let i = 0; i < 4; i++) { const d = -0.27 + i * 0.18; m.box(0.62, 0.03, 0.12, i % 2 ? C.plank : C.plankDark, { x: x + s * d, y: y + 0.07, z: z + c * d, ry }); }
  for (const d of [-0.24, 0.24]) m.box(0.07, 0.07, 0.64, C.wood, { x: x + c * d, y, z: z - s * d, ry });
};
/** Petite maison d'oiseau, trou rond sur +z. */
const birdhouse = (m: Model, x: number, y: number, z: number, wall: number, roof: number, k = 1) => {
  m.box(0.26 * k, 0.26 * k, 0.24 * k, wall, { x, y, z });
  m.roof(0.36 * k, 0.17 * k, 0.4 * k, roof, { x, y: y + 0.25 * k, z, ry: Math.PI / 2 });
  m.cyl(0.055 * k, 0.055 * k, 0.03, C.black, { x, y: y + 0.15 * k, z: z + 0.11 * k, rx: Math.PI / 2, n: 8, vary: 0 });
  m.cyl(0.015 * k, 0.015 * k, 0.1 * k, C.woodDark, { x, y: y + 0.06 * k, z: z + 0.11 * k, rx: Math.PI / 2, n: 4 });
};
const flag = (m: Model, x: number, y: number, z: number) => m.cyl(0.025, 0.025, 0.7, C.woodDark, { x, y, z, n: 5 }).box(0.36, 0.2, 0.02, C.gold, { x: x + 0.2, y: y + 0.46, z, sway: 0.25 }).ico(0.05, C.gold, { x, y: y + 0.72, z });

const MODELS: Record<WorkshopId, (tier: number) => BufferGeometry> = {
  // Trémie jaune, tambour denté, tas de paillis et sacs.
  ecorce: (t) => {
    const m = new Model();
    m.box(1.7, 0.07, 1.4, C.plankDark, { y: -0.01 });
    m.box(0.72, 0.5, 0.62, C.yellow, { x: -0.3, y: 0.2, z: -0.2 }).box(0.8, 0.07, 0.7, C.metalDark, { x: -0.3, y: 0.7, z: -0.2 });
    for (const x of [-0.58, -0.02]) for (const z of [-0.42, 0.02]) m.box(0.09, 0.24, 0.09, C.metalDark, { x, z });
    m.cyl(0.52, 0.24, 0.42, C.metal, { x: -0.3, y: 0.76, z: -0.2, n: 4, ry: Math.PI / 4, vary: 0.04 });
    m.box(0.55, 0.05, 0.36, MULCH, { x: -0.3, y: 1.12, z: -0.2, rough: 0.03 });
    for (let i = 0; i < 4; i++) m.box(0.5, 0.045, 0.13, i % 2 ? C.bark : C.barkDark, { x: -0.34 + i * 0.05, y: 1.16 + i * 0.03, z: -0.34 + i * 0.09, ry: i * 0.5, rz: 0.12 });
    // Goulotte vers le tas.
    m.box(0.5, 0.05, 0.3, C.metal, { x: 0.24, y: 0.34, z: -0.2, rz: -0.55 });
    m.cone(0.4 + t * 0.09, 0.34 + t * 0.1, MULCH, { x: 0.5, z: -0.15, n: 9, rough: 0.06, vary: 0.12 });
    for (let i = 0; i < 3 + t * 2; i++) m.box(0.42, 0.05, 0.14, i % 2 ? C.bark : C.barkRed, { x: -0.5, y: 0.06 + i * 0.05, z: 0.46, ry: (i % 3) * 0.12 - 0.1, vary: 0.12 });
    sacks(m, 2 + t * 2, 0.24, 0.46, C.green);
    if (t >= 1) {
      for (const x of [-0.78, 0.2]) m.box(0.08, 1.75, 0.08, C.woodDark, { x, z: -0.62 });
      m.box(1.3, 0.06, 1.05, C.roofGreen, { x: -0.3, y: 1.72, z: -0.28, rx: 0.16 }).box(1.3, 0.09, 0.07, C.woodDark, { x: -0.3, y: 1.6, z: 0.24 });
      for (const x of [-0.78, 0.2]) m.box(0.07, 1.6, 0.07, C.woodDark, { x, z: 0.2 });
    }
    if (t >= 2) flag(m, 0.72, 0.05, -0.55);
    return m.build();
  },
  // Établi sous un auvent bleu, piles de palettes.
  palettes: (t) => {
    const m = new Model();
    m.box(1.9, 0.08, 1.5, C.plankDark, { y: -0.01 });
    for (const x of [-0.82, 0.3]) for (const z of [-0.62, 0.2]) m.box(0.1, 1.45, 0.1, C.woodDark, { x, z });
    m.roof(1.5, 0.5, 1.24, C.roofBlue, { x: -0.26, y: 1.45, z: -0.24, vary: 0.05 }).gable(1.12, 0.42, 0.9, C.woodLight, { x: -0.26, y: 1.45, z: -0.24 });
    for (let i = 0; i < 6; i++) m.box(0.18, 1.35, 0.06, i % 2 ? C.wood : C.woodLight, { x: -0.72 + i * 0.187, y: 0.07, z: -0.6 });
    // Établi, palette en cours, caisse de clous.
    m.box(0.82, 0.07, 0.5, C.wood, { x: -0.28, y: 0.46, z: 0.3 });
    for (const x of [-0.62, 0.06]) m.box(0.08, 0.46, 0.42, C.woodDark, { x, z: 0.3 });
    pallet(m, -0.3, 0.53, 0.3, Math.PI / 2);
    m.box(0.16, 0.1, 0.12, C.red, { x: 0.08, y: 0.53, z: 0.44 });
    const high = 3 + t * 2;
    for (let i = 0; i < high; i++) pallet(m, 0.63, 0.07 + i * 0.1, 0.36, (i % 3) * 0.05 - 0.04);
    if (t >= 1) for (let i = 0; i < 3 + t; i++) pallet(m, 0.66, 0.07 + i * 0.1, -0.38, 0.06 - (i % 2) * 0.1);
    if (t >= 2) { m.box(0.7, 0.34, 0.06, C.cream, { x: -0.26, y: 1.5, z: 0.36 }); for (let i = 0; i < 3; i++) m.box(0.5, 0.04, 0.03, C.wood, { x: -0.26, y: 1.56 + i * 0.08, z: 0.4 }); flag(m, -0.95, 1.4, 0.3); }
    return m.build();
  },
  // Silo, presse orange et sacs de granulés.
  granules: (t) => {
    const m = new Model(), h = 1.15 + t * 0.22;
    m.box(1.7, 0.08, 1.4, C.stone, { y: -0.01, vary: 0.08 });
    m.cyl(0.4, 0.4, h, C.cream, { x: -0.42, y: 0.28, z: -0.28, n: 10, vary: 0.03 }).cyl(0.42, 0.42, 0.08, C.red, { x: -0.42, y: 0.28 + h * 0.55, z: -0.28, n: 10 });
    m.cone(0.5, 0.42, C.roofRed, { x: -0.42, y: 0.28 + h, z: -0.28, n: 10 });
    m.cyl(0.38, 0.16, 0.24, C.metal, { x: -0.42, y: 0.06, z: -0.28, n: 10 });
    for (let i = 0; i < 5 + t; i++) m.box(0.2, 0.03, 0.03, C.metalDark, { x: -0.42, y: 0.4 + i * 0.2, z: 0.15 });
    for (const s of [-1, 1]) m.box(0.03, h, 0.03, C.metalDark, { x: -0.42 + s * 0.1, y: 0.28, z: 0.14 });
    // Presse : bâti orange, colonnes, tête fixe. Le piston est animé à part.
    m.box(0.62, 0.42, 0.56, C.orange, { x: 0.38, y: 0.06, z: -0.25 }).box(0.4, 0.04, 0.36, C.metalDark, { x: 0.38, y: 0.48, z: -0.25 });
    for (const x of [0.14, 0.62]) m.cyl(0.045, 0.045, 0.78, C.metal, { x, y: 0.48, z: -0.25, n: 7 });
    m.box(0.66, 0.16, 0.42, C.orange, { x: 0.38, y: 1.24, z: -0.25 });
    m.cyl(0.07, 0.07, 0.62, C.metal, { x: -0.02, y: 0.62, z: -0.25, rz: Math.PI / 2 + 0.5, n: 7 });
    m.box(0.3, 0.05, 0.3, C.metal, { x: 0.4, y: 0.2, z: 0.12, rx: 0.6 });
    m.cone(0.24, 0.15, C.wood, { x: 0.4, y: 0.06, z: 0.3, n: 8, rough: 0.04, vary: 0.1 });
    sacks(m, 2 + t * 2, -0.62, 0.42, C.orange);
    if (t >= 2) flag(m, 0.72, 0.06, 0.5);
    return m.build();
  },
  // Une boutique en forme de nichoir, entourée de ses petits.
  nichoirs: (t) => {
    const m = new Model();
    m.box(1.8, 0.07, 1.4, C.plankDark, { y: -0.01 });
    m.box(1.0, 1.15, 0.9, C.woodLight, { x: -0.3, y: 0.06, z: -0.2, vary: 0.04 });
    for (let i = 0; i < 4; i++) m.box(1.02, 0.02, 0.92, C.wood, { x: -0.3, y: 0.32 + i * 0.27, z: -0.2 });
    m.roof(1.45, 0.72, 1.4, C.roofRed, { x: -0.3, y: 1.18, z: -0.2, ry: Math.PI / 2 }).gable(0.88, 0.62, 1.0, C.woodLight, { x: -0.3, y: 1.18, z: -0.2, ry: Math.PI / 2 });
    m.cyl(0.21, 0.21, 0.04, C.woodDark, { x: -0.3, y: 1.0, z: 0.24, rx: Math.PI / 2, n: 14 }).cyl(0.165, 0.165, 0.05, C.black, { x: -0.3, y: 1.0, z: 0.245, rx: Math.PI / 2, n: 14, vary: 0 });
    m.cyl(0.04, 0.04, 0.3, C.woodDark, { x: -0.3, y: 0.7, z: 0.22, rx: Math.PI / 2, n: 6 });
    m.box(0.36, 0.5, 0.04, C.roofBlue, { x: -0.3, y: 0.06, z: 0.26 });
    // Nichoirs sur piquets, de plus en plus nombreux.
    const colors = [[C.blue, C.cream], [C.cream, C.roofGreen], [C.yellow, C.roofRed], [C.roofGreen, C.yellow], [C.purple, C.cream], [C.red, C.roofBlue]] as const;
    const spots = [[0.46, 0.42, 0.75], [0.72, -0.1, 1.05], [0.42, -0.5, 1.35], [0.8, 0.5, 0.5], [0.76, -0.56, 0.8], [-0.86, 0.44, 0.7]] as const;
    for (let i = 0; i < 2 + t * 2; i++) { const [x, z, y] = spots[i]!, [a, b] = colors[i]!; m.cyl(0.03, 0.035, y, C.woodDark, { x, z, n: 5 }); birdhouse(m, x, y, z, a, b); }
    if (t >= 2) flag(m, -0.3, 1.88, -0.2);
    return m.build();
  },
  // Cabane en rondins, lanterneau à vapeur, tonneaux et seaux.
  sirop: (t) => {
    const m = new Model();
    m.box(1.6, 0.08, 1.35, C.stoneDark, { y: -0.02 });
    for (let i = 0; i < 6; i++) for (const s of [-1, 1]) {
      m.log(0.1, 1.42, C.barkRed, C.woodCut, { x: -0.1, y: 0.14 + i * 0.18, z: s * 0.5 - 0.1, vary: 0.08 });
      m.log(0.1, 1.14, C.barkRed, C.woodCut, { x: s * 0.62 - 0.1, y: 0.2 + i * 0.18, z: -0.1, ry: Math.PI / 2, vary: 0.08 });
    }
    m.gable(1.24, 0.55, 1.0, C.cream, { x: -0.1, y: 1.16, z: -0.1 }).roof(1.72, 0.66, 1.62, C.roofYellow, { x: -0.1, y: 1.12, z: -0.1, vary: 0.05 });
    m.box(0.6, 0.3, 0.42, C.cream, { x: -0.1, y: 1.6, z: -0.1 }).roof(0.8, 0.22, 0.66, C.roofYellow, { x: -0.1, y: 1.92, z: -0.1 }).box(0.44, 0.18, 0.44, C.black, { x: -0.1, y: 1.66, z: -0.1, vary: 0 });
    m.box(0.36, 0.68, 0.06, C.woodDark, { x: -0.36, y: 0.04, z: 0.52 }).box(0.3, 0.28, 0.06, C.lamp, { x: 0.2, y: 0.5, z: 0.52, glow: 1 });
    // Feuille d'érable en enseigne.
    m.cyl(0.17, 0.17, 0.05, C.maple2, { x: 0.52, y: 1.44, z: -0.1, rz: -Math.PI / 2, n: 5 }).box(0.05, 0.16, 0.04, C.maple2, { x: 0.55, y: 1.2, z: -0.1 });
    const barrel = (x: number, y: number, z: number) => { m.cyl(0.15, 0.15, 0.36, C.wood, { x, y, z, n: 9 }); for (const k of [0.07, 0.25]) m.cyl(0.165, 0.165, 0.04, C.metalDark, { x, y: y + k, z, n: 9 }); m.cyl(0.12, 0.12, 0.02, C.maple3, { x, y: y + 0.355, z, n: 9 }); };
    const at = [[0.78, 0.02, 0.36], [0.8, 0.02, 0.0], [0.46, 0.02, 0.62], [0.79, 0.38, 0.18], [0.8, 0.02, -0.38]] as const;
    for (const [x, y, z] of at.slice(0, 1 + t * 2)) barrel(x, y, z);
    for (const [x, z] of [[-0.72, 0.66], [-0.46, 0.76]] as const) m.cyl(0.1, 0.075, 0.17, C.metal, { x, z, n: 8 }).cyl(0.085, 0.085, 0.02, C.maple3, { x, y: 0.15, z, n: 8 });
    if (t >= 2) flag(m, 0.5, 1.2, -0.62);
    return m.build();
  },
  // Boutique ronde au toit rayé ; un petit train en fait le tour.
  jouets: (t) => {
    const m = new Model();
    for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2; m.box(0.1, 0.03, 0.26, C.woodDark, { x: Math.cos(a) * TRAIN_RADIUS, z: Math.sin(a) * TRAIN_RADIUS, ry: -a + Math.PI / 2 }); }
    m.cyl(TRAIN_RADIUS + 0.05, TRAIN_RADIUS + 0.05, 0.025, C.metalDark, { y: 0.02, n: 28 }).cyl(TRAIN_RADIUS - 0.05, TRAIN_RADIUS - 0.05, 0.045, C.grassLight, { y: 0.01, n: 28, vary: 0.03 });
    m.cyl(0.62, 0.62, 1.0, C.cream, { n: 10, y: 0.03, vary: 0.02 }).cyl(0.65, 0.65, 0.14, C.red, { n: 10, y: 0.03 });
    // Toit conique à rayures : une facette sur deux.
    const peak = 0.95 + t * 0.12;
    for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2, b = ((i + 1) / 10) * Math.PI * 2, r = 0.86; m.merge(facet([Math.cos(a) * r, 1.0, Math.sin(a) * r], [0, 1.0 + peak, 0], [Math.cos(b) * r, 1.0, Math.sin(b) * r], i % 2 ? C.red : C.white)); }
    m.cyl(0.86, 0.86, 0.02, C.woodDark, { y: 0.98, n: 10 }).ico(0.11, C.gold, { y: 1.02 + peak, glow: 0.6 });
    m.box(0.3, 0.6, 0.06, C.roofBlue, { x: 0.18, y: 0.05, z: 0.58, ry: 0.3 }).cyl(0.13, 0.13, 0.06, C.lamp, { x: 0.52, y: 0.62, z: 0.3, rx: Math.PI / 2, rz: -1.05, n: 10, glow: 1 }).cyl(0.13, 0.13, 0.06, C.lamp, { x: -0.22, y: 0.62, z: 0.56, rx: Math.PI / 2, n: 10, glow: 1 });
    // Cubes et toupie devant la porte.
    const cube = (x: number, y: number, z: number, c: number, ry = 0.3) => m.box(0.17, 0.17, 0.17, c, { x, y, z, ry });
    cube(-0.44, 0.04, 0.66, C.yellow); cube(-0.28, 0.04, 0.72, C.blue, 0.7); cube(-0.36, 0.21, 0.69, C.red, 0.1);
    if (t >= 1) { m.cone(0.13, 0.17, C.purple, { x: 0.55, y: 0.21, z: 0.66, rx: Math.PI, n: 9 }).cyl(0.13, 0.13, 0.05, C.gold, { x: 0.55, y: 0.2, z: 0.66, n: 9 }).cyl(0.02, 0.02, 0.1, C.woodDark, { x: 0.55, y: 0.25, z: 0.66, n: 5 }); cube(0.72, 0.04, 0.42, C.green); }
    if (t >= 2) flag(m, 0, 1.05 + peak, 0);
    return m.build();
  },
};
export const workshop = (id: WorkshopId, tier: number): BufferGeometry => MODELS[id](tier);

/** Un triangle plein, visible des deux côtés. */
function facet(a: number[], b: number[], c: number[], color: number): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array([...a, ...b, ...c]), 3));
  return new Model().add(g, color, { vary: 0.02 }).build();
}

/* -------------------------------------------------- Pièces en mouvement */

/** Tambour denté du broyeur, axe le long de z. */
export function drum(): BufferGeometry {
  const m = new Model().cyl(0.17, 0.17, 0.1, C.metalDark, { rx: Math.PI / 2, z: -0.05, n: 10 });
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; m.box(0.09, 0.06, 0.09, C.metal, { x: Math.cos(a) * 0.19, y: Math.sin(a) * 0.19 - 0.03, rz: a }); }
  return m.cyl(0.05, 0.05, 0.14, C.yellow, { rx: Math.PI / 2, z: -0.05, n: 6 }).build();
}
/** Marteau : le manche part de l'origine vers +x. */
export const hammer = (): BufferGeometry => new Model().box(0.44, 0.045, 0.045, C.woodLight, { x: 0.22, y: -0.02 }).box(0.1, 0.22, 0.1, C.metalDark, { x: 0.44, y: -0.13 }).build();
/** Piston de la presse, posé sur sa position basse. */
export const piston = (): BufferGeometry => new Model().box(0.4, 0.09, 0.34, C.metalDark, {}).cyl(0.09, 0.09, 0.6, C.metal, { y: 0.08, n: 9 }).build();
/** Mésange qui vole vers +z. */
export function bird(): BufferGeometry {
  return new Model().ico(0.085, C.blue, { s: [0.85, 0.85, 1.25] }).ico(0.062, C.yellow, { y: -0.03, z: 0.02, s: [0.9, 0.8, 1.2] }).ico(0.055, C.white, { y: 0.045, z: 0.09 }).cone(0.02, 0.06, C.black, { y: 0.045, z: 0.13, rx: Math.PI / 2, n: 4 })
    .box(0.05, 0.015, 0.12, C.blueDark, { z: -0.15 }).build();
}
/** Aile, charnière à l'origine, étendue vers +x. */
export const wing = (): BufferGeometry => new Model().box(0.17, 0.014, 0.1, C.blueDark, { x: 0.085 }).build();
/** Petit train de bois : une locomotive ou un wagon, vers +z. */
export function trainCar(kind: number): BufferGeometry {
  const m = new Model();
  const color = [C.red, C.yellow, C.blue][kind % 3]!;
  for (const x of [-0.09, 0.09]) for (const z of [-0.09, 0.09]) m.cyl(0.05, 0.05, 0.03, C.black, { x: x - 0.015, y: 0.05, z, rz: -Math.PI / 2, n: 8 });
  m.box(0.17, 0.05, 0.3, C.woodDark, { y: 0.05 });
  if (kind === 0) m.cyl(0.07, 0.07, 0.17, color, { y: 0.17, z: -0.02, rx: Math.PI / 2, n: 8 }).box(0.17, 0.2, 0.11, C.green, { y: 0.1, z: -0.09 }).box(0.2, 0.03, 0.15, color, { y: 0.3, z: -0.09 }).cyl(0.035, 0.025, 0.12, C.gold, { y: 0.22, z: 0.1, n: 7 });
  else m.box(0.17, 0.11, 0.26, color, { y: 0.1 }).ico(0.07, kind === 1 ? C.woodCut : C.orange, { y: 0.22, z: -0.05 }).ico(0.06, kind === 1 ? C.green : C.purple, { y: 0.22, z: 0.06 });
  return m.build();
}

/** Caisse qui voyage sur les petits tapis. */
export function parcel(): BufferGeometry {
  const m = new Model();
  m.box(0.4, 0.2, 0.34, C.woodLight, {}).box(0.34, 0.06, 0.28, C.woodCut, { y: 0.18, rough: 0.02 });
  for (const s of [-1, 1]) m.box(0.42, 0.05, 0.03, C.woodDark, { y: 0.13, z: s * 0.17 }).box(0.42, 0.05, 0.03, C.woodDark, { y: 0.02, z: s * 0.17 });
  return m.build();
}
