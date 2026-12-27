import type { BufferAttribute, BufferGeometry } from 'three';
import type { ContinentId, ZoneId } from '../config/balance';
import { C } from './palette';

/** Tout ce qui change dans le décor d'un continent à l'autre. Le plan du village, lui, reste le même. */
export interface Biome {
  /** La neige se pose sur les toits et tombe doucement. */
  snow: boolean;
  /** Sol des sous-bois, bord des chemins et rives. */
  wild: number; wildDark: number; verge: number; bank: number; edge: number;
  zones: Record<ZoneId, readonly [number, number]>;
  /** Teinte des chemins de terre. */
  path: { edge: number; top: number; alt: number; line: number };
  water: number; ice: number;
  /** Teinte ajoutée au ciel et part de cette teinte. */
  sky: number; tint: number;
  /** Montagnes : position à l'écran, rayon, hauteur. Au-dessus de `white`, neiges éternelles. */
  peaks: readonly (readonly [u: number, v: number, r: number, top: number])[];
  white: number;
}

const TEMPERATE: Biome = {
  snow: false, wild: C.wild, wildDark: C.grassDark, verge: C.grassLight, bank: C.sand, edge: C.grassDark,
  zones: { clairiere: [0x97c65f, 0x9fcb64], sapiniere: [0x74ae6b, 0x86bd74], chenaie: [0x9dbb50, 0xb1c95c], erabliere: [0xd6a14c, 0xe3b65b], sequoias: [0xa88a57, 0x93994f] },
  path: { edge: 0xa97d4d, top: 0xd9b27a, alt: 0xd2a96f, line: 0xb98e58 },
  water: C.water, ice: 0, sky: 0xffffff, tint: 0,
  peaks: [[3.6, -29.5, 8.2, 7.4], [-6.4, -28.4, 6, 4.6], [10.5, -26.6, 5.2, 3]], white: 4.4,
};
const SNOWY: Biome = {
  snow: true, wild: 0xa9c2cf, wildDark: 0xb9ced8, verge: 0xcfdde4, bank: 0xc6d8e1, edge: 0xc9d9e1,
  zones: { clairiere: [0xcddce3, 0xd8e4e8], sapiniere: [0xddd3bf, 0xe4dac6], chenaie: [0xc3d8d5, 0xd0e0db], erabliere: [0xc9d0e4, 0xd4d9ea], sequoias: [0xb9cfe0, 0xc6d8e6] },
  path: { edge: 0xa08a78, top: 0xcdbba6, alt: 0xc5b19a, line: 0xa89480 },
  water: 0x7fc3da, ice: 1, sky: 0xd9e8f7, tint: 0.55,
  peaks: [[2.4, -29.8, 9.6, 10.2], [-7.2, -28.2, 7.4, 7], [10.8, -26.8, 6.6, 5.4], [-14, -23.6, 5, 3.2]], white: 2.1,
};
const BIOMES: Record<ContinentId, Biome> = { tempere: TEMPERATE, enneige: SNOWY, tropical: TEMPERATE, bambou: TEMPERATE };

/** Décor affiché. Change seulement quand toute la scène est reconstruite. */
export let biome: Biome = TEMPERATE;
export function useBiome(id: ContinentId): void { biome = BIOMES[id]; }

/** Copie d'un modèle dont les faces tournées vers le ciel sont couvertes de neige. */
export function snowCap(source: BufferGeometry, steep = 0.62): BufferGeometry {
  const g = source.clone(), normal = g.getAttribute('normal'), color = g.getAttribute('color') as BufferAttribute, fx = g.getAttribute('fx'), pos = g.getAttribute('position');
  for (let i = 0; i < pos.count; i += 3) {
    if (normal.getY(i) < steep || fx.getY(i) > 0) continue;
    // Un peu de bleu dans la neige, différent d'une face à l'autre, pour garder les facettes.
    const n = Math.sin(pos.getX(i) * 91.7 + pos.getZ(i + 1) * 47.3 + pos.getY(i + 2) * 13.1) * 0.5 + 0.5, k = 0.76 + n * 0.09;
    for (let v = i; v < i + 3; v++) color.setXYZ(v, k * 0.96, k * 0.99, k * 1.03);
  }
  return g;
}
