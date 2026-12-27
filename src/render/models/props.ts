import { BufferAttribute, BufferGeometry } from 'three';
import { Model } from '../geo';
import { C } from '../palette';

/** Un objet de décor par amélioration : ce que le joueur achète, il le voit. */
export const PROPS: Record<string, () => BufferGeometry> = {
  pierre: () => new Model()
    .box(0.1, 0.55, 0.1, C.woodDark, { x: -0.22, z: -0.2 }).box(0.1, 0.55, 0.1, C.woodDark, { x: 0.22, z: -0.2 })
    .box(0.1, 0.55, 0.1, C.woodDark, { x: -0.22, z: 0.2 }).box(0.1, 0.55, 0.1, C.woodDark, { x: 0.22, z: 0.2 })
    .cyl(0.38, 0.38, 0.16, C.stone, { x: 0.08, y: 0.55, rz: Math.PI / 2, n: 12 })
    .box(0.6, 0.06, 0.06, C.metalDark, { y: 0.53 }).box(0.06, 0.24, 0.06, C.wood, { x: 0.38, y: 0.5 }).build(),
  gants: () => {
    const m = new Model().box(1.1, 0.07, 0.07, C.woodDark, { y: 0.95 }).box(0.08, 1, 0.08, C.wood, { x: -0.5 }).box(0.08, 1, 0.08, C.wood, { x: 0.5 });
    for (const x of [-0.27, 0.05, 0.32]) m.box(0.18, 0.24, 0.08, C.orange, { x, y: 0.66 }).box(0.15, 0.1, 0.06, C.orange, { x, y: 0.57 }).box(0.2, 0.06, 0.1, C.cream, { x, y: 0.88 });
    return m.build();
  },
  cible: () => new Model()
    .box(0.1, 1.2, 0.1, C.woodDark, { x: -0.3, rz: -0.14 }).box(0.1, 1.2, 0.1, C.woodDark, { x: 0.3, rz: 0.14 }).box(0.1, 1.1, 0.1, C.woodDark, { z: -0.35, rx: 0.3 })
    .cyl(0.56, 0.56, 0.16, C.woodCut, { y: 0.92, z: 0.02, rx: Math.PI / 2, n: 12 }).cyl(0.42, 0.42, 0.18, C.red, { y: 0.92, z: 0.02, rx: Math.PI / 2, n: 12 })
    .cyl(0.27, 0.27, 0.2, C.cream, { y: 0.92, z: 0.02, rx: Math.PI / 2, n: 12 }).cyl(0.12, 0.12, 0.22, C.red, { y: 0.92, z: 0.02, rx: Math.PI / 2, n: 10 })
    .box(0.05, 0.05, 0.5, C.woodLight, { x: 0.06, y: 0.98, z: 0.45, rx: -0.25 }).box(0.05, 0.22, 0.14, C.metal, { x: 0.06, y: 0.86, z: 0.24 }).build(),
  elan: () => new Model()
    .box(1.3, 0.1, 0.6, C.woodLight, { y: 0.55 }).box(0.1, 0.55, 0.5, C.woodDark, { x: -0.52 }).box(0.1, 0.55, 0.5, C.woodDark, { x: 0.52 })
    .box(0.24, 0.16, 0.24, C.red, { x: -0.38, y: 0.65 }).box(0.5, 0.05, 0.05, C.wood, { x: 0.15, y: 0.65, ry: 0.4 }).box(0.12, 0.07, 0.16, C.metal, { x: 0.36, y: 0.65, z: -0.08, ry: 0.4 }).build(),
  enclume: () => new Model()
    .cyl(0.26, 0.3, 0.42, C.bark, { n: 8 }).box(0.3, 0.12, 0.22, C.metalDark, { y: 0.42 }).box(0.62, 0.16, 0.26, C.metalDark, { y: 0.54 }).cone(0.13, 0.28, C.metalDark, { x: 0.3, y: 0.62, rz: -Math.PI / 2, n: 6 })
    .box(0.8, 0.75, 0.8, C.stone, { x: -0.95, z: -0.3, vary: 0.12 }).box(0.44, 0.3, 0.1, C.flame, { x: -0.95, y: 0.24, z: 0.1, glow: 1.5 }).box(0.4, 0.8, 0.4, C.stoneDark, { x: -0.95, y: 0.75, z: -0.4, vary: 0.12 }).build(),
  totem: () => {
    const m = new Model();
    const faces = [C.red, C.yellow, C.blue];
    faces.forEach((c, i) => {
      m.box(0.6 - i * 0.05, 0.72, 0.6 - i * 0.05, c, { y: i * 0.74 });
      for (const s of [-1, 1]) m.box(0.12, 0.12, 0.06, C.white, { x: s * 0.14, y: i * 0.74 + 0.4, z: 0.3 - i * 0.02 }).box(0.06, 0.12, 0.12, C.white, { x: 0.3 - i * 0.02, y: i * 0.74 + 0.4, z: s * 0.14 });
      m.box(0.16, 0.16, 0.22, C.orange, { y: i * 0.74 + 0.22, z: 0.32 });
    });
    for (const s of [-1, 1]) m.box(0.9, 0.34, 0.08, C.yellow, { x: s * 0.6, y: 1.72, rz: s * 0.32 });
    return m.cone(0.34, 0.5, C.green, { y: 2.22, n: 4, ry: Math.PI / 4 }).build();
  },
  bottes: () => {
    const m = new Model().box(1.1, 0.06, 0.36, C.woodDark, { y: 0.1 }).box(1.1, 0.06, 0.36, C.woodDark, { y: 0.5 }).box(0.06, 0.62, 0.36, C.wood, { x: -0.55 }).box(0.06, 0.62, 0.36, C.wood, { x: 0.55 });
    for (const y of [0.16, 0.56]) for (let i = 0; i < 4; i++) m.box(0.12, 0.24, 0.12, i % 2 ? C.orange : C.beard, { x: -0.38 + i * 0.25, y, z: -0.04 }).box(0.12, 0.1, 0.24, i % 2 ? C.orange : C.beard, { x: -0.38 + i * 0.25, y, z: 0.03 });
    return m.build();
  },
  ecole: () => new Model()
    .box(2.2, 1.25, 1.7, C.cream, { vary: 0.03 }).roof(2.7, 0.95, 2.3, C.roofBlue, { y: 1.22 }).gable(2.2, 0.8, 1.7, C.cream, { y: 1.23 })
    .box(0.5, 0.82, 0.08, C.roofBlue, { z: 0.85 }).box(0.34, 0.4, 0.08, C.lamp, { x: -0.7, y: 0.45, z: 0.85, glow: 0.9 }).box(0.34, 0.4, 0.08, C.lamp, { x: 0.7, y: 0.45, z: 0.85, glow: 0.9 })
    .box(0.08, 0.4, 0.34, C.lamp, { x: 1.1, y: 0.45, z: 0.35, glow: 0.9 }).box(0.08, 0.4, 0.34, C.lamp, { x: 1.1, y: 0.45, z: -0.35, glow: 0.9 })
    .box(0.5, 0.6, 0.5, C.cream, { x: 0.6, y: 1.85 }).cone(0.5, 0.6, C.roofBlue, { x: 0.6, y: 2.42, n: 4, ry: Math.PI / 4 }).cyl(0.06, 0.15, 0.2, C.gold, { x: 0.6, y: 2.02, z: 0.26, n: 8 }).build(),
  chemises: () => {
    const m = new Model().box(0.08, 1.4, 0.08, C.woodDark, { x: -1.2 }).box(0.08, 1.4, 0.08, C.woodDark, { x: 1.2 }).box(2.4, 0.03, 0.03, C.cream, { y: 1.32 });
    [C.red, C.blue, C.red].forEach((c, i) => {
      const x = (i - 1) * 0.72;
      m.box(0.42, 0.5, 0.05, c, { x, y: 0.8, sway: 0.5 }).box(0.66, 0.16, 0.05, c, { x, y: 1.14, sway: 0.5 }).box(0.44, 0.05, 0.06, C.cream, { x, y: 0.98, sway: 0.5 }).box(0.05, 0.5, 0.06, C.cream, { x, y: 0.8, sway: 0.5 });
    });
    return m.build();
  },
  tronconneuses: () => {
    const m = new Model().box(1.5, 1.15, 0.12, C.wood, { z: -0.35 }).box(0.1, 1.3, 0.8, C.woodDark, { x: -0.75 }).box(0.1, 1.3, 0.8, C.woodDark, { x: 0.75 }).box(1.8, 0.09, 1.15, C.roofGreen, { y: 1.28, rx: 0.18 }).box(1.4, 0.08, 0.6, C.woodLight, { y: 0.42 });
    for (const x of [-0.4, 0.15]) m.box(0.26, 0.2, 0.2, C.orange, { x, y: 0.5 }).box(0.42, 0.08, 0.05, C.metal, { x: x + 0.32, y: 0.55 });
    return m.build();
  },
  lame: () => {
    const m = new Model().box(1.0, 0.12, 0.5, C.woodDark, {});
    m.cyl(0.62, 0.62, 0.07, C.metal, { y: 0.72, z: 0, rx: Math.PI / 2, n: 16, vary: 0.03 });
    for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; m.box(0.13, 0.1, 0.06, C.white, { x: Math.cos(a) * 0.63, y: 0.72 + Math.sin(a) * 0.63 - 0.05, z: 0.035, rz: a }); }
    return m.cyl(0.18, 0.18, 0.1, C.red, { y: 0.72, z: 0, rx: Math.PI / 2, n: 8 }).build();
  },
  roue: () => new Model().box(1.7, 0.14, 0.14, C.metalDark, { x: 0.8, y: 0.5 }).box(0.16, 1.1, 0.16, C.woodDark, { x: 0.35, y: -0.5 }).box(0.8, 0.16, 0.5, C.woodDark, { x: 1.4, y: 0.3 }).build(),
  vapeur: () => {
    const m = new Model().box(1.5, 0.35, 0.95, C.stoneDark, {}).cyl(0.44, 0.44, 1.4, C.roofGreen, { x: 0.7, y: 0.78, rz: Math.PI / 2, n: 10 });
    for (const x of [-0.45, 0, 0.45]) m.cyl(0.46, 0.46, 0.07, C.gold, { x: x + 0.03, y: 0.78, rz: Math.PI / 2, n: 10 });
    return m.cyl(0.14, 0.17, 1.5, C.metalDark, { x: -0.45, y: 1.1, n: 8 }).cyl(0.22, 0.16, 0.18, C.metalDark, { x: -0.45, y: 2.55, n: 8 }).cyl(0.12, 0.12, 0.22, C.gold, { x: 0.3, y: 1.18, n: 8 }).box(0.06, 0.3, 0.34, C.flame, { x: 0.72, y: 0.6, glow: 1.4 }).build();
  },
  route: () => {
    const m = new Model();
    for (const [x, z] of [[-1.6, 0], [0, 0], [1.6, 0]] as const) m.box(0.2, 0.42, 0.2, C.white, { x, z }).box(0.22, 0.14, 0.22, C.red, { x, z, y: 0.28 });
    return m.build();
  },
  quai: () => {
    const m = new Model();
    for (let i = 0; i < 5; i++) m.box(0.24, 0.08, 1.5, i % 2 ? C.wood : C.woodLight, { x: (i - 2) * 0.26, y: 0.42 });
    for (const x of [-0.5, 0.5]) for (const z of [-0.6, 0.6]) m.box(0.12, 0.42, 0.12, C.woodDark, { x, z });
    return m.box(0.42, 0.36, 0.42, C.plankDark, { x: -0.25, y: 0.5, z: -0.45 }).box(0.34, 0.3, 0.34, C.plank, { x: 0.3, y: 0.5, z: 0.4, ry: 0.3 }).build();
  },
  station: () => new Model()
    .box(1.7, 0.12, 1.2, C.stone, {}).box(0.42, 1.0, 0.34, C.red, { x: -0.3, y: 0.12 }).box(0.3, 0.24, 0.36, C.cream, { x: -0.3, y: 0.76 }).cyl(0.22, 0.22, 0.12, C.white, { x: -0.3, y: 1.32, z: 0.06, rx: Math.PI / 2, n: 10, glow: 0.8 })
    .box(0.1, 1.9, 0.1, C.metalDark, { x: 0.6, y: 0.1, z: -0.4 }).box(0.1, 1.9, 0.1, C.metalDark, { x: -0.7, y: 0.1, z: -0.4 }).box(1.9, 0.14, 1.5, C.cream, { y: 1.95 }).box(1.92, 0.08, 1.52, C.red, { y: 1.99 }).build(),
  remorque: () => {
    const m = new Model().box(2.2, 0.1, 0.75, C.woodDark, { y: 0.36 });
    for (const x of [-0.7, 0.7]) for (const z of [-0.4, 0.4]) m.cyl(0.26, 0.26, 0.14, C.black, { x, y: 0.26, z: z - 0.07, rx: Math.PI / 2, n: 9 }).cyl(0.12, 0.12, 0.16, C.yellow, { x, y: 0.26, z: z - 0.08, rx: Math.PI / 2, n: 6 });
    for (const [z, y] of [[-0.2, 0], [0.05, 0], [0.28, 0], [-0.08, 0.2], [0.17, 0.2]] as const) m.log(0.12, 2.05, C.bark, C.woodCut, { z, y: 0.6 + y });
    return m.build();
  },
  treuil: () => new Model()
    .box(1, 0.14, 1, C.stoneDark, {}).box(0.2, 2.7, 0.2, C.wood, { y: 0.1 }).box(2.2, 0.16, 0.16, C.woodLight, { x: 0.72, y: 2.62 }).box(0.1, 1.3, 0.1, C.woodDark, { x: 0.45, y: 1.85, rz: -0.85 })
    .box(0.6, 0.4, 0.4, C.stone, { x: -0.4, y: 2.45 }).box(0.03, 1.1, 0.03, C.cream, { x: 1.65, y: 1.55 }).box(0.16, 0.2, 0.16, C.metalDark, { x: 1.65, y: 1.4 }).cyl(0.2, 0.2, 0.4, C.metalDark, { x: 0.05, y: 0.55, z: -0.2, rx: Math.PI / 2, n: 8 }).build(),
  radio: () => {
    const m = new Model().box(0.9, 0.7, 0.8, C.roofGreen, {}).box(1.02, 0.1, 0.92, C.cream, { y: 0.7 });
    for (const s of [-1, 1]) for (const t of [-1, 1]) m.box(0.06, 3.3, 0.06, C.red, { x: s * 0.2, z: t * 0.2, y: 0.75, rz: s * 0.05, rx: -t * 0.05 });
    for (const y of [1.5, 2.3, 3.1]) m.box(0.42 - y * 0.06, 0.06, 0.42 - y * 0.06, C.white, { y });
    return m.box(0.05, 0.9, 0.05, C.metal, { y: 3.9 }).ico(0.12, C.red, { y: 4.85, glow: 1.6 }).box(0.7, 0.05, 0.05, C.metal, { y: 4.2 }).box(0.5, 0.05, 0.05, C.metal, { y: 4.45 }).build();
  },
  atelier: () => new Model()
    .box(2.8, 1.5, 2.1, C.roofYellow, { vary: 0.04 }).box(3.1, 0.14, 2.4, C.metalDark, { y: 1.5 }).box(1.5, 1.1, 0.08, C.black, { x: -0.4, z: 1.05 }).box(1.4, 0.34, 0.12, C.cream, { x: -0.4, y: 1.14, z: 1.07 })
    .box(0.09, 0.42, 0.5, C.lamp, { x: 1.4, y: 0.62, z: 0.3, glow: 0.9 }).cyl(0.42, 0.42, 0.2, C.metal, { x: 0.8, y: 2.05, z: 1.0, rx: Math.PI / 2, n: 8 }).cyl(0.18, 0.18, 0.24, C.roofYellow, { x: 0.8, y: 2.05, z: 0.98, rx: Math.PI / 2, n: 8 })
    .cyl(0.3, 0.3, 0.16, C.black, { x: 1.1, z: 1.35, n: 9 }).cyl(0.3, 0.3, 0.16, C.black, { x: 1.1, y: 0.16, z: 1.35, n: 9 }).build(),
  sechoir: () => {
    const m = new Model();
    for (const x of [-0.75, 0.75]) for (const z of [-0.35, 0.35]) m.box(0.09, 1.25, 0.09, C.woodDark, { x, z });
    for (let i = 0; i < 4; i++) for (const z of [-0.22, 0.02, 0.26]) m.box(1.7, 0.05, 0.2, (i % 2) ? C.plank : C.plankDark, { y: 0.24 + i * 0.25, z });
    return m.roof(2.1, 0.4, 1.2, C.roofGreen, { y: 1.25 }).build();
  },
  four: () => new Model()
    .cyl(0.62, 0.75, 0.5, C.stone, { n: 9, vary: 0.12 }).ico(0.66, 0xc77e55, { y: 0.55, s: [1, 0.85, 1], detail: 1, vary: 0.08 }).box(0.42, 0.36, 0.2, C.flame, { y: 0.24, z: 0.62, glow: 1.5 }).box(0.56, 0.1, 0.24, C.stoneDark, { y: 0.6, z: 0.62 })
    .cyl(0.13, 0.17, 0.8, 0xa9603f, { y: 0.95, z: -0.2, n: 7 }).build(),
  enseigne: () => new Model()
    .box(0.12, 1.7, 0.12, C.woodDark, {}).box(1.0, 0.08, 0.08, C.woodDark, { x: 0.4, y: 1.56 }).box(0.82, 0.55, 0.08, C.cream, { x: 0.45, y: 0.94 }).box(0.9, 0.06, 0.1, C.red, { x: 0.45, y: 1.46 }).box(0.9, 0.06, 0.1, C.red, { x: 0.45, y: 0.9 })
    .cone(0.17, 0.32, C.green, { x: 0.3, y: 1.06, z: 0.05, n: 4 }).box(0.26, 0.08, 0.04, C.wood, { x: 0.64, y: 1.12, z: 0.05 }).box(0.26, 0.08, 0.04, C.wood, { x: 0.64, y: 1.24, z: 0.05 }).build(),
  comptoir: () => {
    const m = new Model().box(1.8, 0.62, 0.6, C.woodLight, { z: 0.35 }).box(1.95, 0.08, 0.75, C.plank, { y: 0.62, z: 0.35 });
    for (const x of [-0.88, 0.88]) for (const z of [-0.45, 0.62]) m.box(0.08, 1.6, 0.08, C.woodDark, { x, z });
    for (let i = 0; i < 6; i++) m.box(0.34, 0.07, 1.5, i % 2 ? C.white : C.red, { x: (i - 2.5) * 0.34, y: 1.55, z: 0.12, rx: 0.22 }).box(0.34, 0.2, 0.05, i % 2 ? C.white : C.red, { x: (i - 2.5) * 0.34, y: 1.24, z: 0.84 });
    return m.box(0.4, 0.2, 0.3, C.plankDark, { x: -0.5, y: 0.7, z: 0.35 }).cyl(0.12, 0.12, 0.06, C.gold, { x: 0.45, y: 0.7, z: 0.35, n: 10 }).cyl(0.12, 0.12, 0.06, C.gold, { x: 0.47, y: 0.76, z: 0.34, n: 10 }).build();
  },
  label: () => new Model()
    .cyl(0.3, 0.36, 0.16, C.stone, { n: 8 }).cyl(0.045, 0.055, 3.1, C.cream, { n: 6, y: 0.1 }).ico(0.1, C.gold, { y: 3.28 })
    .box(1.15, 0.72, 0.04, C.green, { x: 0.62, y: 2.4, sway: 0.7 }).tetra(0.26, C.cream, { x: 0.62, y: 2.76, z: 0.03, s: [1, 1, 0.1], sway: 0.7 }).build(),
  ebeniste: () => new Model()
    .box(2.3, 1.35, 1.8, 0xb9785a, { vary: 0.05 }).roof(2.8, 0.95, 2.4, C.roofGreen, { y: 1.32 }).gable(2.3, 0.8, 1.8, C.cream, { y: 1.33 }).box(1.0, 0.7, 0.08, C.lamp, { x: -0.45, y: 0.4, z: 0.9, glow: 0.8 }).box(1.12, 0.08, 0.2, C.woodDark, { x: -0.45, y: 0.32, z: 0.95 }).box(0.5, 0.95, 0.08, C.woodDark, { x: 0.65, z: 0.9 })
    .box(0.4, 0.06, 0.4, C.plank, { x: 0.1, y: 0.34, z: 1.5 }).box(0.4, 0.45, 0.06, C.plank, { x: 0.1, y: 0.38, z: 1.32 }).box(0.34, 0.34, 0.06, C.plankDark, { x: 0.1, z: 1.34 }).box(0.34, 0.34, 0.06, C.plankDark, { x: 0.1, z: 1.66 }).build(),
  feu: () => {
    const m = new Model();
    for (let i = 0; i < 8; i++) m.rock(0.13, C.stone, { x: Math.cos(i * 0.785) * 0.46, z: Math.sin(i * 0.785) * 0.46, y: 0.06 });
    for (const a of [0, 1.05, 2.1]) m.log(0.07, 0.7, C.barkDark, C.woodCut, { y: 0.12, ry: a, rz: 0.2 });
    m.cone(0.24, 0.6, C.flame, { y: 0.12, n: 5, glow: 1.55, sway: 0.9 }).cone(0.13, 0.44, C.yellow, { y: 0.16, z: 0.1, x: 0.08, n: 5, glow: 1.6, sway: 0.9 });
    for (const a of [0.6, 2.7, 4.6]) m.log(0.16, 0.95, C.bark, C.woodCut, { x: Math.cos(a) * 1.08, z: Math.sin(a) * 1.08, y: 0.15, ry: Math.PI / 2 - a });
    return m.build();
  },
  cantine: () => {
    const m = new Model().box(1.9, 0.08, 0.62, C.woodLight, { y: 0.52 }).box(1.9, 0.07, 0.24, C.wood, { y: 0.3, z: 0.58 }).box(1.9, 0.07, 0.24, C.wood, { y: 0.3, z: -0.58 });
    for (const x of [-0.7, 0.7]) m.box(0.1, 0.52, 0.5, C.woodDark, { x }).box(0.08, 0.3, 1.3, C.woodDark, { x });
    for (const x of [-1.1, 1.1]) m.box(0.08, 1.7, 0.08, C.woodDark, { x, z: -0.75 }).box(0.08, 1.45, 0.08, C.woodDark, { x, z: 0.75 });
    m.box(2.5, 0.06, 1.75, C.roofYellow, { y: 1.55, rx: 0.16 });
    return m.cyl(0.2, 0.16, 0.24, C.metalDark, { y: 0.6, n: 8 }).cyl(0.17, 0.17, 0.02, C.orange, { y: 0.83, n: 8 }).cyl(0.1, 0.08, 0.05, C.cream, { x: -0.55, y: 0.6, z: 0.12, n: 8 }).cyl(0.1, 0.08, 0.05, C.cream, { x: 0.55, y: 0.6, z: 0.12, n: 8 }).build();
  },
  ruches: () => {
    const m = new Model();
    [C.yellow, C.cream, C.roofBlue].forEach((c, i) => {
      const x = (i - 1) * 0.66;
      m.box(0.5, 0.1, 0.5, C.woodDark, { x, y: 0.12 }).box(0.46, 0.28, 0.46, c, { x, y: 0.22 }).box(0.46, 0.24, 0.46, c, { x, y: 0.52 }).box(0.54, 0.08, 0.54, C.metal, { x, y: 0.76 }).box(0.2, 0.05, 0.03, C.black, { x, y: 0.26, z: 0.235 });
      for (const s of [-1, 1]) m.box(0.06, 0.14, 0.4, C.woodDark, { x: x + s * 0.18 });
    });
    return m.build();
  },
  eolienne: () => new Model()
    .cyl(0.62, 1.0, 2.6, C.cream, { n: 8, vary: 0.05 }).cyl(1.02, 1.08, 0.3, C.stone, { n: 8 }).cone(0.82, 0.85, C.roofRed, { y: 2.58, n: 8 }).box(0.42, 0.75, 0.1, C.woodDark, { z: 0.92, rx: -0.14, y: 0.05 })
    .box(0.3, 0.32, 0.1, C.lamp, { z: 0.76, y: 1.5, rx: -0.14, glow: 0.9 }).cyl(0.09, 0.09, 0.6, C.woodDark, { y: 2.5, z: 0.35, rx: Math.PI / 2, n: 6 }).build(),
  arrosoir: () => new Model()
    .cyl(0.5, 0.5, 0.42, C.stone, { n: 9, vary: 0.1 }).cyl(0.4, 0.4, 0.04, C.water, { y: 0.4, n: 9 }).box(0.1, 1.2, 0.1, C.woodDark, { x: -0.44 }).box(0.1, 1.2, 0.1, C.woodDark, { x: 0.44 }).roof(1.3, 0.4, 0.95, C.roofRed, { y: 1.18 })
    .cyl(0.14, 0.16, 0.26, C.roofBlue, { x: 0.85, z: 0.35, n: 8 }).box(0.3, 0.05, 0.05, C.roofBlue, { x: 1.06, y: 0.14, z: 0.35, rz: 0.6 }).build(),
  compost: () => {
    const m = new Model();
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) m.box(1.0, 0.13, 0.06, C.wood, { y: 0.04 + i * 0.17, z: s * 0.42 }).box(0.06, 0.13, 0.84, C.wood, { y: 0.04 + i * 0.17, x: s * 0.47 });
    return m.ico(0.46, C.soilDark, { y: 0.5, s: [1, 0.6, 0.9], detail: 1, rough: 0.12 }).tetra(0.14, C.green, { x: 0.15, y: 0.82, z: 0.1 }).tetra(0.12, C.maple3, { x: -0.2, y: 0.76, z: 0.18 }).build();
  },
  serre: () => {
    const m = new Model().box(2.2, 0.35, 1.5, C.stone, {}).box(2.0, 0.1, 1.3, C.soilDark, { y: 0.3 });
    for (let i = 0; i < 5; i++) m.box(0.07, 0.85, 0.07, C.white, { x: (i - 2) * 0.53, y: 0.35, z: 0.72 }).box(0.07, 0.85, 0.07, C.white, { x: (i - 2) * 0.53, y: 0.35, z: -0.72 });
    m.box(2.2, 0.07, 0.07, C.white, { y: 1.2, z: 0.72 }).box(2.2, 0.07, 0.07, C.white, { y: 1.2, z: -0.72 }).roof(2.3, 0.6, 1.6, C.glass, { y: 1.22, glow: 0.25 });
    for (let i = 0; i < 8; i++) m.cone(0.16, 0.5, i % 2 ? C.birch : C.green, { n: 5, x: (i % 4 - 1.5) * 0.46, z: i < 4 ? 0.32 : -0.32, y: 0.38 });
    return m.build();
  },
  noisetier: () => new Model()
    .ico(0.72, 0x6fa844, { y: 0.62, detail: 1, rough: 0.24, vary: 0.13, sway: 0.4 }).ico(0.46, 0x86bc52, { x: 0.52, y: 0.42, z: 0.25, detail: 1, rough: 0.16, vary: 0.13, sway: 0.4 })
    .ico(0.1, C.beard, { x: 0.25, y: 0.78, z: 0.64, sway: 0.4 }).ico(0.1, C.beard, { x: -0.3, y: 0.55, z: 0.68, sway: 0.4 }).ico(0.1, C.beard, { x: 0.68, y: 0.7, z: 0.02, sway: 0.4 }).ico(0.1, C.beard, { x: 0.62, y: 0.4, z: 0.62 }).build(),
  longuevue: () => {
    const m = new Model();
    for (const x of [-0.5, 0.5]) for (const z of [-0.5, 0.5]) m.box(0.13, 2.7, 0.13, C.woodDark, { x, z, rx: z * -0.08, rz: x * 0.08 });
    m.box(1.35, 0.1, 1.35, C.woodLight, { y: 2.6 });
    for (const s of [-1, 1]) m.box(1.3, 0.09, 0.07, C.wood, { y: 3.05, z: s * 0.62 }).box(0.07, 0.09, 1.3, C.wood, { y: 3.05, x: s * 0.62 });
    for (const x of [-0.6, 0.6]) for (const z of [-0.6, 0.6]) m.box(0.09, 1.3, 0.09, C.woodDark, { x, z, y: 2.65 });
    for (let i = 0; i < 8; i++) m.box(0.44, 0.05, 0.06, C.wood, { y: 0.25 + i * 0.32, z: 0.6 });
    return m.cone(1.12, 0.75, C.roofRed, { y: 3.9, n: 4, ry: Math.PI / 4 }).build();
  },
  // Terres enneigées : ce qui chauffe le séchoir.
  poele: () => new Model().box(0.7, 0.07, 0.6, C.stoneDark, {}).cyl(0.24, 0.28, 0.62, C.metalDark, { y: 0.14, n: 8 }).cyl(0.29, 0.29, 0.06, C.black, { y: 0.75, n: 8 }).cyl(0.07, 0.07, 0.72, C.black, { y: 0.8, z: -0.08, n: 7 }).cyl(0.12, 0.12, 0.05, C.black, { y: 1.5, z: -0.08, n: 7 })
    .box(0.24, 0.24, 0.06, C.flame, { y: 0.3, z: 0.25, glow: 1.6 }).box(0.03, 0.26, 0.03, C.black, { y: 0.29, z: 0.29 }).log(0.07, 0.4, C.bark, C.woodCut, { x: 0.42, y: 0.1, z: 0.2, ry: 0.5 }).log(0.07, 0.4, C.bark, C.woodCut, { x: 0.44, y: 0.22, z: 0.18, ry: 0.7 }).build(),
  soufflerie: () => {
    const m = new Model().box(0.9, 0.14, 0.7, C.woodDark, {}).cyl(0.42, 0.42, 0.34, C.blue, { y: 0.58, z: -0.17, rx: Math.PI / 2, n: 12 }).cyl(0.35, 0.35, 0.36, C.black, { y: 0.58, z: -0.17, rx: Math.PI / 2, n: 12 });
    for (let i = 0; i < 4; i++) m.box(0.12, 0.3, 0.05, C.cream, { x: Math.sin((i * Math.PI) / 2) * 0.17, y: 0.44 + Math.cos((i * Math.PI) / 2) * 0.17, z: 0.17, rz: (-i * Math.PI) / 2 });
    return m.cyl(0.08, 0.08, 0.08, C.gold, { y: 0.58, z: 0.16, rx: Math.PI / 2, n: 8 }).cyl(0.15, 0.15, 0.7, C.metal, { x: 0.3, y: 0.86, z: 0, rz: -1.2, n: 8 }).build();
  },
  chaudiere: () => {
    const m = new Model().box(1.9, 0.12, 1.3, C.stoneDark, {}).cyl(0.52, 0.52, 1.5, C.metalDark, { x: 0.75, y: 0.72, rz: Math.PI / 2, n: 12 });
    for (const x of [-0.55, 0, 0.55]) m.cyl(0.55, 0.55, 0.07, C.gold, { x: x + 0.035, y: 0.72, rz: Math.PI / 2, n: 12 });
    return m.cyl(0.4, 0.4, 0.06, C.red, { x: 0.81, y: 0.72, rz: Math.PI / 2, n: 10 }).cyl(0.2, 0.26, 1.2, 0xb5654a, { x: -0.45, y: 1.15, n: 8, vary: 0.08 }).cyl(0.26, 0.26, 0.1, C.stoneDark, { x: -0.45, y: 2.3, n: 8 })
      .cyl(0.1, 0.1, 0.5, C.metal, { x: 0.3, y: 1.2, n: 7 }).box(0.5, 0.4, 0.08, C.black, { y: 0.4, z: 0.5 }).box(0.36, 0.26, 0.06, C.flame, { y: 0.47, z: 0.54, glow: 1.6 }).build();
  },
  lanternes: () => new Model()
    .cyl(0.05, 0.07, 1.5, C.metalDark, { n: 6 }).cyl(0.14, 0.18, 0.12, C.stoneDark, { n: 6 }).box(0.24, 0.3, 0.24, C.lamp, { y: 1.5, glow: 1.0, vary: 0 }).cone(0.24, 0.2, C.metalDark, { y: 1.8, n: 4, ry: Math.PI / 4 }).build(),
  gardien: () => new Model()
    .box(0.9, 0.62, 0.8, C.roofBlue, {}).roof(1.2, 0.46, 1.1, C.red, { y: 0.6 }).gable(0.9, 0.4, 0.8, C.cream, { y: 0.61 }).box(0.38, 0.46, 0.06, C.black, { z: 0.39 })
    .box(0.3, 0.26, 0.55, 0xd9a066, { x: 0.95, y: 0.2, z: 0.35 }).box(0.26, 0.26, 0.26, 0xd9a066, { x: 0.95, y: 0.42, z: 0.7 }).box(0.14, 0.12, 0.14, C.white, { x: 0.95, y: 0.44, z: 0.88 }).box(0.07, 0.06, 0.04, C.black, { x: 0.95, y: 0.52, z: 0.95 })
    .box(0.07, 0.14, 0.1, C.beard, { x: 0.84, y: 0.64, z: 0.68 }).box(0.07, 0.14, 0.1, C.beard, { x: 1.06, y: 0.64, z: 0.68 }).box(0.07, 0.26, 0.07, 0xd9a066, { x: 0.95, y: 0.4, z: 0.08, rx: -0.5 })
    .box(0.09, 0.2, 0.09, C.white, { x: 0.86, z: 0.55 }).box(0.09, 0.2, 0.09, C.white, { x: 1.04, z: 0.55 }).box(0.09, 0.2, 0.09, C.white, { x: 0.86, z: 0.16 }).box(0.09, 0.2, 0.09, C.white, { x: 1.04, z: 0.16 }).build(),
};

export function millSails(): BufferGeometry {
  const m = new Model().cyl(0.16, 0.16, 0.16, C.woodDark, { rx: Math.PI / 2, n: 8 });
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const c = Math.cos(a), s = Math.sin(a);
    m.box(0.09, 1.9, 0.06, C.woodDark, { rz: a, z: 0.1 });
    m.box(0.44, 1.35, 0.03, C.white, { x: c * 0.25 - s * 0.48, y: s * 0.25 + c * 0.48, rz: a, z: 0.1, vary: 0.02 });
  }
  return m.build();
}

export function waterWheel(): BufferGeometry {
  const m = new Model();
  for (const x of [-0.28, 0.28]) for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    m.box(0.07, 0.66, 0.1, C.wood, { x, y: Math.cos(a) * 1.0 - Math.cos(a + Math.PI / 2) * 0.33, z: Math.sin(a) * 1.0 - Math.sin(a + Math.PI / 2) * 0.33, rx: a + Math.PI / 2 });
  }
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    m.box(0.62, 0.34, 0.06, i % 2 ? C.woodDark : C.woodLight, { y: Math.cos(a) * 0.86, z: Math.sin(a) * 0.86, rx: a });
  }
  for (let i = 0; i < 5; i++) m.box(0.06, 1.0, 0.07, C.woodDark, { rx: (i / 5) * Math.PI * 2 });
  return m.build();
}

/* ------------------------------------------------------------- Bonus */

export function goldenSquirrel(): BufferGeometry {
  const g = C.gold, d = C.goldDark, glow = 1.25;
  return new Model()
    .box(0.34, 0.34, 0.5, g, { y: 0.16, glow }).box(0.3, 0.3, 0.3, g, { y: 0.42, z: 0.3, glow }).box(0.14, 0.12, 0.1, C.white, { y: 0.44, z: 0.48 }).box(0.06, 0.05, 0.04, C.black, { y: 0.53, z: 0.54 })
    .box(0.05, 0.07, 0.03, C.black, { x: -0.09, y: 0.58, z: 0.455 }).box(0.05, 0.07, 0.03, C.black, { x: 0.09, y: 0.58, z: 0.455 })
    .cone(0.07, 0.18, d, { x: -0.1, y: 0.7, z: 0.28, n: 4 }).cone(0.07, 0.18, d, { x: 0.1, y: 0.7, z: 0.28, n: 4 })
    .box(0.24, 0.5, 0.2, d, { y: 0.3, z: -0.34, rx: -0.35, glow }).box(0.28, 0.34, 0.26, g, { y: 0.72, z: -0.42, rx: 0.25, glow })
    .box(0.1, 0.18, 0.14, d, { x: -0.12, z: 0.14 }).box(0.1, 0.18, 0.14, d, { x: 0.12, z: 0.14 }).box(0.12, 0.18, 0.18, d, { x: -0.13, z: -0.14 }).box(0.12, 0.18, 0.18, d, { x: 0.13, z: -0.14 }).build();
}

export function goldenMushroom(): BufferGeometry {
  const m = new Model().cyl(0.17, 0.23, 0.55, C.cream, { n: 8 }).cyl(0.2, 0.6, 0.34, C.gold, { y: 0.5, n: 9, glow: 1.25 }).cyl(0.06, 0.2, 0.12, C.gold, { y: 0.83, n: 9, glow: 1.25 });
  for (const [a, r, y] of [[0.5, 0.4, 0.7], [2, 0.42, 0.68], [3.6, 0.38, 0.72], [5.1, 0.42, 0.68]] as const) m.ico(0.09, C.white, { x: Math.cos(a) * r, z: Math.sin(a) * r, y });
  return m.cyl(0.08, 0.11, 0.26, C.cream, { x: 0.42, z: 0.3, n: 7 }).cyl(0.08, 0.26, 0.18, C.goldDark, { x: 0.42, y: 0.22, z: 0.3, n: 7, glow: 1.25 }).build();
}

export function balloon(): BufferGeometry {
  const m = new Model();
  const n = 10;
  const rings = [[0.3, 0.0], [0.85, 0.55], [1.12, 1.2], [1.02, 1.85], [0.55, 2.35], [0.05, 2.5]] as const;
  for (let r = 0; r < rings.length - 1; r++) {
    const [r0, y0] = rings[r]!, [r1, y1] = rings[r + 1]!;
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2;
      m.merge(panel([Math.cos(a0) * r0, y0, Math.sin(a0) * r0], [Math.cos(a1) * r0, y0, Math.sin(a1) * r0], [Math.cos(a1) * r1, y1, Math.sin(a1) * r1], [Math.cos(a0) * r1, y1, Math.sin(a0) * r1], i % 2 ? C.gold : C.red));
    }
  }
  m.box(0.46, 0.34, 0.46, C.wood, { y: -0.85 }).box(0.52, 0.07, 0.52, C.woodDark, { y: -0.53 });
  for (const x of [-0.2, 0.2]) for (const z of [-0.2, 0.2]) m.box(0.025, 0.6, 0.025, C.woodDark, { x, z, y: -0.53 });
  return m.cone(0.09, 0.22, C.flame, { y: -0.32, n: 5, glow: 1.6 }).build();
}

function panel(a: number[], b: number[], c: number[], d: number[], color: number): BufferGeometry {
  const g = new Model();
  return g.add(quadGeometry(a, d, c, b), color, { vary: 0.03, glow: 0.35 }).build();
}

function quadGeometry(a: number[], b: number[], c: number[], d: number[]): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array([...a, ...b, ...c, ...a, ...c, ...d]), 3));
  return g;
}

/* -------------------------------------------------- Haches (vignettes) */

const HEADS = [0xa9745a, C.metal, 0xc3d2d8, 0xb9c6cc, 0x6f7f88, 0x5a4b8a, 0xffd98a] as const;
const HANDLES = [C.wood, C.woodLight, C.red, C.woodDark, C.barkDark, 0x3f3a5c, C.white] as const;

export function axeModel(level: number): BufferGeometry {
  const m = new Model();
  const h = HEADS[level]!, w = HANDLES[level]!;
  const glow = level >= 5 ? 1.25 : 0;
  m.box(0.17, 2.3, 0.15, w, {}).box(0.2, 0.16, 0.18, C.black, { y: 0.06 });
  if (level >= 2) m.box(0.2, 0.3, 0.18, C.cream, { y: 0.4 });
  const blade = (s: number, size: number) => {
    m.box(0.34 * size, 0.42 * size, 0.16, h, { x: s * 0.2 * size, y: 1.86 - 0.2 * (size - 1), glow });
    m.box(0.26 * size, 0.7 * size, 0.12, h, { x: s * 0.44 * size, y: 1.72 - 0.25 * (size - 1), glow });
    m.box(0.12 * size, 0.92 * size, 0.07, level === 0 ? 0x8d5f49 : C.white, { x: s * 0.6 * size, y: 1.61 - 0.3 * (size - 1), glow });
  };
  if (level === 4) {
    m.box(0.95, 0.5, 0.42, h, { x: 0.12, y: 1.74 }).box(0.14, 0.66, 0.36, C.white, { x: 0.62, y: 1.66 }).box(0.3, 0.42, 0.46, C.gold, { x: -0.2, y: 1.78 });
  } else {
    blade(1, level >= 5 ? 1.15 : 1);
    if (level === 3 || level >= 5) blade(-1, level >= 5 ? 1.15 : 1);
    else m.box(0.2, 0.34, 0.18, h, { x: -0.16, y: 1.88 });
  }
  if (level === 5) for (const [x, y] of [[0.36, 1.95], [-0.36, 1.95], [0, 1.2], [0, 0.85]] as const) m.box(0.1, 0.16, 0.2, 0x8ff0e0, { x, y, glow: 1.8 });
  if (level === 6) m.ico(0.16, C.orange, { y: 2.02, z: 0.08, glow: 1.6 }).ico(0.12, C.gold, { y: 2.42, glow: 1.6 });
  return m.build();
}

export function seedModel(): BufferGeometry {
  return new Model()
    .ico(0.55, C.gold, { y: 0.55, s: [0.8, 1.05, 0.8], detail: 1, glow: 1.2 }).cyl(0.46, 0.5, 0.26, C.woodDark, { y: 0.88, n: 9 }).cyl(0.2, 0.46, 0.16, C.wood, { y: 1.12, n: 9 }).box(0.1, 0.3, 0.1, C.woodDark, { y: 1.24, rz: -0.2 }).build();
}
