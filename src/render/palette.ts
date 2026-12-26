/** Palette unique de la scène (sRGB). */
export const C = {
  grass: 0x8fbf5a, grassLight: 0xa6cf68, grassDark: 0x6da04a, wild: 0x4f8a4a,
  dirt: 0xc99a63, dirtDark: 0xa87a4b, stone: 0xb9b2a3, stoneDark: 0x8d877c, sand: 0xe3c98d,
  soil: 0x8a5a3a, soilDark: 0x6b442e, rock: 0x7c7268, snow: 0xf6f3ea,
  water: 0x5fc0c9, waterLight: 0x9fe0dc, foam: 0xe9fbf5,
  bark: 0x7a4f33, barkDark: 0x5d3a26, barkRed: 0xa4563a, barkWhite: 0xefe8da, barkMark: 0x4a4039,
  woodCut: 0xf0c987, wood: 0xc58a4e, woodLight: 0xdda968, woodDark: 0x8f5c34, plank: 0xf0cd8c, plankDark: 0xdcb06c,
  birch: 0xa9cf4f, birch2: 0xc3dc66, fir: 0x4fa872, fir2: 0x3f9a69, oak: 0x5f9e3c, oak2: 0x4b8a35,
  maple: 0xe8743b, maple2: 0xd9482f, maple3: 0xf4a340, sequoia: 0x4c8f4f, sequoia2: 0x3b7a45,
  wildFir: 0x3b7f55, wildFir2: 0x4a9160, wildLeaf: 0x6aa84a,
  roofRed: 0xd9573f, roofRedDark: 0xb9432f, roofBlue: 0x4f86a8, roofGreen: 0x5c9a63, roofYellow: 0xe9b64a, cream: 0xfbeccb,
  metal: 0x9aa7ad, metalDark: 0x5c676d, black: 0x35302d, white: 0xfffaf0,
  red: 0xe2523d, orange: 0xf08a34, yellow: 0xf7c948, green: 0x4fa35a, blue: 0x3f78b5, blueDark: 0x2f4f78, purple: 0x9a6bb8,
  skin: 0xf2b98f, skin2: 0xc98a60, beard: 0x8a4a28, gold: 0xffc93c, goldDark: 0xe8a21c, glass: 0xbfe6ea, lamp: 0xffd76a, flame: 0xff8b2e,
};

/** Repère écran vers monde : u va vers la droite de l'écran, v vers le bas (vers la caméra). */
export function uv(u: number, v: number): [number, number] {
  return [(u + v) * Math.SQRT1_2, (v - u) * Math.SQRT1_2];
}
