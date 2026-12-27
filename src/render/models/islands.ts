import { type BufferGeometry, Euler, Matrix4, Quaternion, Vector3 } from 'three';
import type { ContinentId } from '../../config/balance';
import { snowCap } from '../biome';
import { Model, seeded } from '../geo';
import { C } from '../palette';
import { cabin } from './buildings';
import { TREE_MODELS } from './trees';

/** Les continents en miniature, pour la carte du monde. */
interface Look { top: number; rim: number; soil: number; rock: number; shore?: number }
const LOOKS: Record<ContinentId, Look> = {
  tempere: { top: 0x97c65f, rim: C.grassDark, soil: C.soil, rock: C.rock },
  enneige: { top: 0xeff4f5, rim: 0xd5e4ea, soil: 0x8f9fb0, rock: 0x6f7c8c },
  tropical: { top: 0x7cc25a, rim: 0xf0d9a0, soil: 0xd9b577, rock: 0xa08763, shore: 0xf3dfab },
  bambou: { top: 0xb9cf62, rim: 0x8aa848, soil: 0x9a6a4a, rock: 0x7a6a62 },
};
const at = (x: number, y: number, z: number, k = 1, ry = 0) => new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromEuler(new Euler(0, ry, 0)), new Vector3(k, k, k));

function palm(): BufferGeometry {
  const m = new Model();
  for (let i = 0; i < 5; i++) m.cyl(0.11 - i * 0.012, 0.15 - i * 0.012, 0.55, i % 2 ? 0xa67848 : 0xb98a56, { n: 6, x: 0.03 * i * i, y: i * 0.5, rz: -0.06 * i });
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    m.box(1.15, 0.05, 0.34, i % 2 ? 0x3f9a55 : 0x58b362, { x: 0.45 + Math.cos(a) * 0.55, y: 2.5, z: Math.sin(a) * 0.55, ry: -a, rz: -0.42, vary: 0.08 });
  }
  for (const [x, z] of [[0.55, 0.16], [0.4, -0.14], [0.3, 0.14]] as const) m.ico(0.13, 0x8a5a34, { x, y: 2.4, z });
  return m.build();
}
function bamboo(seed: number): BufferGeometry {
  const m = new Model(), rnd = seeded(seed);
  for (let i = 0; i < 6; i++) {
    const x = (rnd() - 0.5) * 0.9, z = (rnd() - 0.5) * 0.9, h = 2.2 + rnd() * 1.3, lean = (rnd() - 0.5) * 0.12;
    for (let y = 0; y < h; y += 0.5) m.cyl(0.055, 0.065, 0.47, i % 2 ? 0x8fbf4a : 0xa9cf5a, { n: 6, x: x - y * lean, y, z, rz: lean });
    for (let k = 0; k < 4; k++) m.tetra(0.34, k % 2 ? 0x6fae48 : 0x8cc458, { x: x - h * lean + (rnd() - 0.5) * 0.6, y: h - k * 0.32, z: z + (rnd() - 0.5) * 0.6, s: [1.3, 0.35, 0.8], ry: rnd() * 6 });
  }
  return m.build();
}
/** Pavillon à deux toits, aux bords relevés. */
function pavilion(): BufferGeometry {
  const m = new Model().box(1.7, 0.14, 1.5, C.stone, {}).box(1.25, 0.8, 1.05, C.cream, { y: 0.14 });
  for (const x of [-0.62, 0.62]) for (const z of [-0.52, 0.52]) m.box(0.12, 0.85, 0.12, C.red, { x, y: 0.12, z });
  m.roof(2.1, 0.5, 1.9, 0x3f6f6a, { y: 0.95 }).box(0.8, 0.4, 0.7, C.cream, { y: 1.3 }).roof(1.4, 0.45, 1.25, 0x3f6f6a, { y: 1.68 });
  return m.box(0.3, 0.5, 0.05, C.woodDark, { y: 0.14, z: 0.54 }).build();
}
function hut(): BufferGeometry {
  const m = new Model();
  for (const x of [-0.55, 0.55]) for (const z of [-0.45, 0.45]) m.box(0.1, 0.5, 0.1, C.woodDark, { x, z });
  return m.box(1.4, 0.1, 1.2, C.wood, { y: 0.42 }).box(1.05, 0.62, 0.9, C.woodLight, { y: 0.5 }).box(0.3, 0.44, 0.05, C.woodDark, { y: 0.5, z: 0.46 }).roof(1.75, 0.85, 1.6, 0xe0bd6a, { y: 1.05, vary: 0.12 }).build();
}

export function island(id: ContinentId): BufferGeometry {
  const m = new Model(), c = LOOKS[id], n = 11;
  if (c.shore) m.cyl(3.75, 3.6, 0.16, c.shore, { n, y: -0.16, rough: 0.1 });
  m.cyl(3.3, 3.42, 0.34, c.top, { n, y: -0.14, vary: 0.05 }).cyl(3.44, 3.3, 0.3, c.rim, { n, y: -0.42, ry: 0.05 }).cyl(3.3, 2.8, 0.7, c.soil, { n, y: -1.1, vary: 0.08 }).cyl(2.8, 1.6, 0.9, c.rock, { n, y: -1.98, ry: 0.1, vary: 0.1 });
  const y = 0.2, put = (g: BufferGeometry, x: number, z: number, k: number, ry = 0) => m.merge(g, at(x, y, z, k, ry));
  if (id === 'tempere') {
    put(cabin(C.roofRed, 2.2, 1.8, 5), 0.5, 0.5, 0.62);
    put(TREE_MODELS.sequoia(), -1.5, -1.5, 0.58); put(TREE_MODELS.sapin(), -0.2, -2.1, 0.62); put(TREE_MODELS.sapin(), 1.3, -1.7, 0.55, 1); put(TREE_MODELS.chene(), -2.0, 0.4, 0.6); put(TREE_MODELS.erable(), 2.3, -0.4, 0.55); put(TREE_MODELS.bouleau(), -0.9, 2.0, 0.52); put(TREE_MODELS.bouleau(), 1.9, 1.7, 0.5, 2);
  } else if (id === 'enneige') {
    m.cone(1.5, 3.1, 0x8794a4, { n: 6, x: -1.0, y: 0.1, z: -1.5, rough: 0.2, vary: 0.1 }).cone(0.86, 1.62, 0xf4f8fa, { n: 6, x: -1.0, y: 1.72, z: -1.5, rough: 0.12, vary: 0.04 }).cone(1.0, 2.0, 0x8794a4, { n: 6, x: 0.7, y: 0.1, z: -2.0, rough: 0.15, vary: 0.1 }).cone(0.56, 1.0, 0xf4f8fa, { n: 6, x: 0.7, y: 1.2, z: -2.0, vary: 0.04 });
    put(snowCap(cabin(C.roofBlue, 2.2, 1.8, 5)), 0.5, 0.6, 0.62);
    put(TREE_MODELS.epicea(), -2.2, 0.5, 0.56); put(TREE_MODELS.epicea(), 2.3, -0.7, 0.6, 1); put(TREE_MODELS.meleze(), -1.0, 1.8, 0.5); put(TREE_MODELS.cedre(), 1.7, -1.3, 0.42); put(TREE_MODELS.argente(), 1.9, 1.7, 0.5);
  } else if (id === 'tropical') {
    put(hut(), 0.4, 0.5, 0.85);
    const p = palm();
    put(p, -1.8, -0.9, 0.85); put(p, -0.4, -2.0, 0.95, 2.2); put(p, 1.8, -1.2, 0.85, 4); put(p, -1.5, 1.5, 0.66, 1); put(p, 2.2, 1.2, 0.62, 5);
  } else {
    put(pavilion(), 0.4, 0.5, 0.95);
    for (const [x, z, k, s] of [[-1.8, -0.8, 0.9, 1], [-0.5, -2.0, 1, 2], [1.4, -1.7, 0.92, 3], [-1.6, 1.4, 0.72, 4], [2.3, 0.4, 0.7, 5]] as const) put(bamboo(s), x, z, k);
  }
  return m.build();
}
