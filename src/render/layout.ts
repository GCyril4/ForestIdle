import { ZONES, type ContinentId, type WorkshopId, type ZoneId } from '../config/balance';
import { biome, useBiome } from './biome';
import { seeded } from './geo';
import { uv } from './palette';

/** Demi-côté du bloc de terrain. */
export const HALF = 27;
export const CORNER = 7;

/**
 * Plan du village. Tout est aligné sur les axes du monde, qui font les diagonales de l'écran :
 * x descend vers la droite, z descend vers la gauche. Le bois suit un seul trajet :
 * forêt → sentier → parc à bois → scie → dépôt de planches → quai → rue → route.
 */
export interface Spot { x: number; z: number }
const at = (u: number, v: number): Spot => { const [x, z] = uv(u, v); return { x, z }; };
const p = (x: number, z: number): Spot => ({ x, z });

export const ZONE_CENTER: Record<ZoneId, Spot> = {
  clairiere: at(0, 2.4), sapiniere: p(0, 17.6), chenaie: p(17.6, 0.6), erabliere: p(-0.4, -20), sequoias: p(-18.6, 1.8),
};
export const ZONE_RADIUS = 6.6;

/** Arbres que le joueur peut toucher, dans l'ordre de l'état du jeu. */
export const TREE_SPOTS: Record<ZoneId, Spot[]> = {
  clairiere: [
    at(-0.4, 6.4), at(-3.4, 5.4), at(3.2, 7.2), at(-2.0, 9.0), at(-5.4, 7.6), at(1.6, 10.2),
    at(5.4, 9.4), at(-4.4, 11.0), at(5.6, 6.9), at(-1.2, 12.5), at(4.2, 12.4), at(0.9, 8.2),
  ],
  sapiniere: ring('sapiniere', 10, 11), chenaie: ring('chenaie', 9, 23), erabliere: ring('erabliere', 9, 37), sequoias: ring('sequoias', 7, 41),
};

/** Répartition régulière mais naturelle dans une zone ronde. */
function ring(zone: ZoneId, count: number, seed: number): Spot[] {
  const rnd = seeded(seed), c = ZONE_CENTER[zone];
  const out: Spot[] = [];
  const min = zone === 'sequoias' ? 3.3 : 2.7;
  for (let tries = 0; out.length < count && tries < 4000; tries++) {
    const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * 5.1;
    const s = { x: c.x + Math.cos(a) * r, z: c.z + Math.sin(a) * r };
    const need = min * (tries > 2000 ? 0.8 : 1);
    if (out.every((o) => Math.hypot(o.x - s.x, o.z - s.z) > need)) out.push(s);
  }
  // De l'avant vers l'arrière : les premiers arbres sont les plus proches du pouce.
  return out.sort((a, b) => b.x + b.z - a.x - a.z);
}

/** Arbres de travail des ouvriers, au bord de la clairière puis dans chaque zone. */
export const WORK_SPOTS: Record<ZoneId, Spot[]> = {
  clairiere: [p(0.9, 10.9), at(-6.9, 10.2), p(-2.7, 8.9), at(-8.4, 10.8), at(-6.4, 12.8), p(-2.4, 11.2), at(-3.2, 14.2), at(-0.8, 14.9), at(1.6, 14.4)],
  sapiniere: edge('sapiniere', 5), chenaie: edge('chenaie', 5), erabliere: edge('erabliere', 5), sequoias: edge('sequoias', 4),
};
function edge(zone: ZoneId, n: number): Spot[] {
  const c = ZONE_CENTER[zone];
  const inward = Math.atan2(-c.z, -c.x);
  return Array.from({ length: n }, (_, i) => {
    const a = inward + Math.PI + (i - (n - 1) / 2) * 0.62;
    return { x: c.x + Math.cos(a) * 7.2, z: c.z + Math.sin(a) * 7.2 };
  });
}

/** Chaîne de sciage, droite le long de x : tas de bois, tapis, machine, tapis, tas de planches. */
export const LINE = { z: -3, logs: -8.2, inFrom: -7.15, inTo: -4.6, machine: -3.95, outFrom: -3.3, outTo: -1.05, planks: 0.1 };
/** Avec un séchoir, la machine recule vers les bûches : les planches humides puis le four prennent sa place. */
const WITH_KILN: typeof LINE = { ...LINE, inTo: -6.05, machine: -5.4, outFrom: -4.75, outTo: -4.2 }, WITHOUT_KILN = { ...LINE };
export const KILN = { wet: p(-3.2, LINE.z), at: p(-1.5, LINE.z), length: 1.15 };
/** Lignes de sciage, de la première à la seconde : elles partagent les deux tas. */
export const LINE_Z = [LINE.z, LINE.z + 1.4] as const;
/** Scierie, derrière la chaîne, et deuxième scierie à sa droite. */
const MILL = p(-7.1, LINE.z - 2.6);
export const SECOND_MILL = p(-2.4, LINE.z - 2.55);

/** Ateliers. Devant la chaîne, ceux qui reçoivent ses restes ; au bord de la rue, les autres. */
export const SHOPS: Record<WorkshopId, Spot> = {
  ecorce: p(-5.15, 1.2), granules: p(-2.6, 1.2), palettes: p(-0.05, 1.2), nichoirs: p(0.1, -6.1), jouets: p(0.1, -8.9), sirop: p(6.6, -4.6),
};
/** Petits tapis entre la chaîne et les ateliers. `open` : seulement sans séchoir, qui occupe la place. `twin` : départ quand la seconde ligne de sciage est là. */
export interface Feed { shop: WorkshopId; from: Spot; to: Spot; twin?: number; open?: boolean }
export const FEEDS: readonly Feed[] = [
  { shop: 'ecorce', from: p(-5.45, LINE.z + 0.55), to: p(-5.45, 0.55), twin: LINE_Z[1] + 0.55 },
  { shop: 'granules', from: p(-2.95, LINE.z + 0.55), to: p(-2.95, 0.5), twin: LINE_Z[1] + 0.55, open: true },
  { shop: 'palettes', from: p(0, LINE.z + 0.85), to: p(0, 0.45) },
  { shop: 'nichoirs', from: p(1.58, -3.95), to: p(1.58, -6.1) },
  { shop: 'jouets', from: p(1.58, -6.1), to: p(1.58, -8.9) },
];

/** Axe de la rue et de la route, et demi-écart entre les deux voies. */
export const STREET_X = 3.5, ROAD_Z = -11.2, LANE = 0.7;
/** Pont couvert par où les camions quittent la vallée. */
export const GATEWAY = p(13.6, ROAD_Z);
export const CAMP = {
  sawmill: MILL, logPile: p(LINE.logs, LINE.z), plankPile: p(LINE.planks, LINE.z),
  nursery: p(9.6, -3.3), truckStop: p(STREET_X - LANE, LINE.z + 0.45),
  /** Où se tient l'opérateur de chaque poste. Avec deux lignes de sciage, le scieur se met devant elles. */
  sawOperator: [p(-1.95, LINE.z + 1.2), p(-2.05, -0.72)] as [Spot, Spot], dockOperator: p(1.5, LINE.z + 1.5), kilnOperator: p(-1.45, LINE.z + 1.5),
};
/** Règle le plan et le décor sur un continent. À appeler avant de construire la scène, jamais pendant qu'elle est affichée. */
export function useContinent(id: ContinentId): void {
  useBiome(id);
  const kiln = id === 'enneige';
  Object.assign(LINE, kiln ? WITH_KILN : WITHOUT_KILN);
  CAMP.sawOperator = kiln ? [p(-3.75, LINE.z + 1.5), p(-3.6, -0.72)] : [p(-1.95, LINE.z + 1.2), p(-2.05, -0.72)];
}

/** Sentier des bûcherons : de la cour à bois à la forêt. Les tracteurs ont leur propre piste, à côté. */
const YARD_X = -7.0, PATH_Z = 3.5, WOODS_X = -0.7, TRACK_X = -8.9;
export const TRAIL = { yard: p(YARD_X, -1.0), corner: p(YARD_X, PATH_Z), gate: p(WOODS_X, PATH_Z), deep: p(WOODS_X, 10.4) };

export type StreetId = 'sentier' | 'sousbois' | 'rue' | 'ruelle' | Exclude<ZoneId, 'clairiere'>;
export interface StreetDef { points: Spot[]; width: number; /** Rayon des virages. */ turn?: number }
/** Chaque chemin, une seule fois : le dessin, le relief et la végétation s'en servent. */
export const STREETS: Record<StreetId, StreetDef> = {
  sentier: { points: [TRAIL.yard, TRAIL.corner, p(2.3, PATH_Z), p(2.9, 1.6)], width: 1.25, turn: 1.1 },
  sousbois: { points: [TRAIL.gate, TRAIL.deep], width: 0.95 },
  rue: { points: [p(STREET_X, 0.4), p(STREET_X, ROAD_Z), p(HALF - 0.6, ROAD_Z)], width: 2.9, turn: 1.9 },
  ruelle: { points: [p(STREET_X, ROAD_Z), p(-13.4, ROAD_Z)], width: 1.3 },
  sapiniere: { points: [p(TRACK_X, 0.5), p(TRACK_X, 8.8), p(-3.4, 14.2)], width: 1.6, turn: 2.8 },
  chenaie: { points: [p(STREET_X, -0.6), p(12.6, -0.6)], width: 1.2 },
  erabliere: { points: [p(STREET_X, ROAD_Z), p(STREET_X, -15), p(1.8, -16.6)], width: 1.2, turn: 1.2 },
  sequoias: { points: [TRAIL.corner, p(-14.6, PATH_Z), p(-16, 2.8)], width: 1.2, turn: 1 },
};
/** Placette où les camions font demi-tour, et rond où tournent les tracteurs. */
export const PLAZA = { x: STREET_X, z: 0.4, r: 2.05 }, TURN = { x: TRACK_X + 0.05, z: 0.35, r: 1.35 };
/** Panneau de la prochaine zone, à l'entrée de son chemin. */
export const SIGNS: Record<Exclude<ZoneId, 'clairiere'>, Spot> = { sapiniere: p(-0.7, 11.3), chenaie: p(10.6, -0.7), erabliere: p(STREET_X, -13.4), sequoias: p(-9.9, PATH_Z) };
export const BRIDGE = p(-11.86, PATH_Z);
/** Dalle de la chaîne : elle réunit les deux tas, la scie et le quai en un seul lieu. */
export const YARD = { x0: -9.65, x1: 2.0, z0: -4.35, z1: -0.55 };

export const RIVER: Spot[] = [at(1.5, -40), at(-1.5, -29), at(-3.6, -20.5), p(-14.1, -5.4), p(-11.8, 0.1), p(-11.9, 6.1), at(-20, -1.2), at(-40, 0)];
const W = STREET_X - LANE, E = STREET_X + LANE, N = ROAD_Z - LANE, S = ROAD_Z + LANE;
/** Les camions roulent à droite : ils arrivent par la voie du quai et font demi-tour sur la placette. */
export const TRUCK_LOOP: Spot[] = [
  p(GATEWAY.x, N), p(9, N), p(5.6, N), p(3.7, N + 0.35), p(W + 0.1, ROAD_Z + 0.9), p(W, -8.6), p(W, -5.5), p(W, LINE.z + 0.45), p(W, -1.2),
  p(W - 0.2, 0.3), p(STREET_X, 1.45), p(E + 0.35, 0.4), p(E, -1.2), p(E, -5), p(E, -9), p(E + 0.45, S), p(6.4, S), p(9.4, S), p(GATEWAY.x, S),
];
/** Les tracteurs montent la piste à droite, tournent au parc à bois et repartent. */
export const TRACTOR_LOOP: Spot[] = [
  p(-8.52, 6.4), p(-8.52, 3), p(-8.2, 1.5), p(-7.85, 0.5), p(-8.4, -0.45), p(-9.35, -0.4), p(-9.8, 0.5), p(-9.5, 1.8), p(-9.28, 3.4), p(-9.28, 7.4),
  p(-8.6, 9.8), p(-6.5, 11.9), p(-4.2, 14.1), p(-2.9, 14.9), p(-2.1, 14.1), p(-3.2, 13), p(-5.8, 11.1), p(-7.9, 8.9),
];

export const distanceTo = (s: Spot, line: readonly Spot[]): number => {
  let best = Infinity;
  for (let i = 0; i < line.length - 1; i++) {
    const a = line[i]!, b = line[i + 1]!;
    const dx = b.x - a.x, dz = b.z - a.z;
    const t = Math.max(0, Math.min(1, ((s.x - a.x) * dx + (s.z - a.z) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, Math.hypot(s.x - a.x - dx * t, s.z - a.z - dz * t));
  }
  return best;
};
/** Distance au bord d'un chemin. */
export const edgeOf = (s: Spot, id: StreetId): number => distanceTo(s, STREETS[id].points) - STREETS[id].width / 2;
/** Distance au bord du chemin le plus proche, dalle et placette comprises. Négative dessus. */
export function streetDistance(s: Spot): number {
  let best = Math.min(...[PLAZA, TURN].map((c) => Math.hypot(s.x - c.x, s.z - c.z) - c.r));
  best = Math.min(best, Math.max(YARD.x0 - s.x, s.x - YARD.x1, YARD.z0 - s.z, s.z - YARD.z1));
  for (const id of Object.keys(STREETS) as StreetId[]) best = Math.min(best, edgeOf(s, id));
  return best;
}

/** Distance signée au bord du camp (négative à l'intérieur). */
export function campDistance(x: number, z: number): number {
  const u = (x - z) * Math.SQRT1_2, v = (x + z) * Math.SQRT1_2;
  const du = u / 9.8, dv = (v - 0.4) / 14.8;
  return (Math.sqrt(du * du + dv * dv) - 1) * 9.8;
}
export function zoneAt(x: number, z: number): { id: ZoneId; d: number } {
  let id: ZoneId = 'clairiere', d = campDistance(x, z);
  for (const zone of ZONES) {
    if (zone.id === 'clairiere') continue;
    const c = ZONE_CENTER[zone.id];
    const dz = Math.hypot(x - c.x, z - c.z) - ZONE_RADIUS;
    if (dz < d) { d = dz; id = zone.id; }
  }
  return { id, d };
}

const smooth = (a: number, b: number, t: number) => { const k = Math.max(0, Math.min(1, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
const wave = (x: number, z: number) => Math.sin(x * 0.42 + 1.3) * Math.cos(z * 0.37 - 0.6) + 0.5 * Math.sin(x * 0.9 - z * 0.7);

/** Relief : plat dans les clairières et sous les chemins, ondulé en forêt, montagne au fond, rivière creusée. */
export function groundHeight(x: number, z: number): number {
  const { d } = zoneAt(x, z);
  const s = { x, z };
  const flat = Math.min(smooth(0.2, 4, d), smooth(1.5, 4.2, streetDistance(s)));
  let h = flat * (0.35 + 0.38 * wave(x, z));
  const v = (x + z) * Math.SQRT1_2, u = (x - z) * Math.SQRT1_2;
  const peak = (pu: number, pv: number, r: number, top: number) => {
    const k = Math.max(0, 1 - Math.hypot(u - pu, (v - pv) * 1.15) / r);
    return top * k * k * (3 - 2 * k) * (0.86 + 0.14 * wave(x * 2.3, z * 2.1));
  };
  h += Math.max(...biome.peaks.map((k) => peak(...k)));
  const r = distanceTo(s, RIVER);
  h = h * smooth(0.6, 3.2, r) - 0.62 * (1 - smooth(0.55, 1.6, r));
  return h;
}
