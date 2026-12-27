import { ZONES, type WorkshopId, type ZoneId } from '../config/balance';
import { seeded } from './geo';
import { uv } from './palette';

/** Demi-côté du bloc de terrain. */
export const HALF = 27;
export const CORNER = 7;

export interface Spot { x: number; z: number }
const at = (u: number, v: number): Spot => { const [x, z] = uv(u, v); return { x, z }; };

export const ZONE_CENTER: Record<ZoneId, Spot> = {
  clairiere: at(0, 1.2),
  sapiniere: at(-12.2, 12.2),
  chenaie: at(12.2, 12.2),
  erabliere: at(12.4, -12.6),
  sequoias: at(-13, -12.8),
};
export const ZONE_RADIUS = 6.6;

/** Arbres que le joueur peut toucher, dans l'ordre de l'état du jeu. */
export const TREE_SPOTS: Record<ZoneId, Spot[]> = {
  clairiere: [
    at(0, 4.6), at(-3.2, 3.6), at(3.4, 5.6), at(-1.9, 7.3), at(-5.3, 5.9), at(1.8, 8.6),
    at(5.6, 7.9), at(-4.3, 9.4), at(-6.6, 2.6), at(-1.2, 10.9), at(4.3, 10.9), at(0.8, 6.7),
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

/** Arbres de travail des ouvriers, autour du camp puis dans chaque zone. */
export const WORK_SPOTS: Record<ZoneId, Spot[]> = {
  clairiere: [at(-7.9, 5.2), at(7.7, 5.0), at(-7.0, 8.4), at(7.4, 10.4), at(2.4, 12.6), at(-3.4, 12.6), at(-8.4, -0.6), at(-6.6, 11.4)],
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

const MILL = at(-2.7, -8.6);
/** Chaîne de sciage, droite devant la scierie : tas de bois, tapis, machine, tapis, tas de planches. */
export const LINE = {
  z: MILL.z + 2.35, logs: MILL.x - 0.55,
  inFrom: MILL.x + 0.5, inTo: MILL.x + 2.5, machine: MILL.x + 3.12, outFrom: MILL.x + 3.74, outTo: MILL.x + 5.1,
  planks: MILL.x + 6.05,
};
/** Lignes de sciage, de la première à la seconde : elles partagent les deux tas. */
export const LINE_Z = [LINE.z, LINE.z + 1.4] as const;
/** Deuxième scierie, à droite de la première. */
export const SECOND_MILL: Spot = { x: MILL.x + 4.7, z: MILL.z - 0.1 };

/** Ateliers : près de la matière qu'ils utilisent, et visibles sans bouger la caméra. */
export const SHOPS: Record<WorkshopId, Spot> = {
  ecorce: at(-6.5, -5.5), granules: at(-2.0, -0.95), palettes: at(2.0, -0.35),
  nichoirs: at(4.6, -0.35), sirop: at(7.1, -8.3), jouets: at(8.9, -6.6),
};

export const CAMP = {
  sawmill: MILL, logPile: { x: LINE.logs, z: LINE.z }, plankPile: { x: LINE.planks, z: LINE.z }, lodge: at(4.3, -9.4),
  nursery: at(6.5, 1.6), truckStop: at(2.6, -3.4),
};

export const RIVER: Spot[] = [at(1.5, -40), at(-1.5, -29), at(-3.6, -20.5), at(-5.6, -13.4), at(-7.4, -7.6), at(-12, -3.4), at(-20, -1.2), at(-40, 0)];
export const ROAD: Spot[] = [at(40, -2.6), at(24, -2.7), at(12, -2.9), at(6.5, -3.0), at(2.6, -3.4)];
export const TRUCK_LOOP: Spot[] = [at(39, -3.3), at(24, -3.3), at(12, -3.5), at(6.6, -3.9), at(3.4, -4.4), at(1.9, -3.3), at(3.4, -2.3), at(6.6, -2.2), at(12, -2.2), at(24, -2.1), at(39, -2.1)];
export const TRACK: Spot[] = [at(-4.9, -2.6), at(-6.2, -0.4), at(-7.6, 1.6), at(-9.2, 5.0), at(-11.4, 7.2), at(-15.0, 9.4)];
export const TRACTOR_LOOP: Spot[] = [at(-5.0, -2.4), at(-6.1, -1.2), at(-7.1, 0.9), at(-8.7, 4.2), at(-10.6, 6.6), at(-14.0, 8.0), at(-15.2, 9.6), at(-13.0, 9.2), at(-10.2, 7.6), at(-8.0, 4.4), at(-6.4, 1.4), at(-4.8, -1.2)];
/** Sentiers entre le camp et chaque zone. */
export const PATHS: Partial<Record<ZoneId, Spot[]>> = {
  sapiniere: TRACK,
  chenaie: [at(3.4, 0.0), at(4.9, 3.6), at(8.0, 7.0), at(11.8, 11.2)],
  erabliere: [at(9.2, -3.2), at(10.2, -6.8), at(11.6, -10.6)],
  sequoias: [at(-5.6, -3.7), at(-7.6, -5.4), at(-8.6, -6.7), at(-10.6, -9.6), at(-12.8, -12.4)],
};

const lerpDistance = (p: Spot, line: readonly Spot[]): number => {
  let best = Infinity;
  for (let i = 0; i < line.length - 1; i++) {
    const a = line[i]!, b = line[i + 1]!;
    const dx = b.x - a.x, dz = b.z - a.z;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t));
  }
  return best;
};
export const distanceTo = lerpDistance;

/** Distance signée au bord du camp (négative à l'intérieur). */
export function campDistance(x: number, z: number): number {
  const u = (x - z) * Math.SQRT1_2, v = (x + z) * Math.SQRT1_2;
  const du = u / 9.4, dv = (v + 0.2) / 13.6;
  return (Math.sqrt(du * du + dv * dv) - 1) * 9.4;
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

/** Relief : plat dans les clairières, ondulé en forêt, montagne au fond, rivière creusée. */
export function groundHeight(x: number, z: number): number {
  const { d } = zoneAt(x, z);
  const p = { x, z };
  const flat = Math.min(smooth(0.2, 4, d), smooth(1, 3.5, distanceTo(p, ROAD)));
  let h = flat * (0.35 + 0.38 * wave(x, z));
  const v = (x + z) * Math.SQRT1_2, u = (x - z) * Math.SQRT1_2;
  const peak = (pu: number, pv: number, r: number, top: number) => {
    const k = Math.max(0, 1 - Math.hypot(u - pu, (v - pv) * 1.15) / r);
    return top * k * k * (3 - 2 * k) * (0.86 + 0.14 * wave(x * 2.3, z * 2.1));
  };
  h += Math.max(peak(3.6, -28.5, 8.2, 7.4), peak(-6.4, -27.4, 6, 4.6), peak(10.5, -25.6, 5.2, 3));
  const r = distanceTo(p, RIVER);
  h = h * smooth(0.6, 3.2, r) - 0.62 * (1 - smooth(0.55, 1.6, r));
  return h;
}
