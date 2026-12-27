import {
  AXES, CONTINENTS, OPERATORS, PERKS, PRODUCERS, SPECIES, WORKSHOPS,
  type BonusId, type ContinentId, type PerkId, type ProducerId, type ProductId, type Stage, type StationId, type WorkshopId, type ZoneId,
} from '../config/balance';

export const SAVE_VERSION = 6;

export interface TreeState {
  /** Coups restants avant la chute. */
  hp: number;
  /** 0 = souche, 1 = arbre adulte. */
  growth: number;
}

export interface Stats {
  taps: number; treesFelled: number; treesTended: number; crits: number; bonuses: number;
  coinsAllTime: number; woodAllTime: number; planksAllTime: number; soldAllTime: number;
  orders: number; rushes: number;
  prestiges: number; playSeconds: number;
}

export interface Settings {
  muted: boolean; effects: number; ambience: number; haptics: boolean;
  quality: 'auto' | 'haute' | 'basse';
}

/** Contremaître : `left` et `rest` comptent les secondes du coup de collier, puis celles du repos. */
export interface ForemanState { hired: boolean; left: number; rest: number }

export interface Reward { type: 'coins' | 'boost' | 'seeds'; value: number }
export interface Order { client: string; product: ProductId; size: number; amount: number; done: number; reward: Reward }
export interface OrderBook {
  /** Clients qui attendent une réponse. */
  offers: Order[];
  /** Commande acceptée : elle avance avec tout ce que le village produit. */
  active: Order | null;
  /** Secondes avant de nouvelles offres. */
  timer: number;
}

/** Tout ce qui appartient à un continent : sa caisse, son village, sa forêt. */
export interface Land {
  coins: number; wood: number; planks: number;
  /** Planches sciées qui attendent le séchoir, là où il y en a un. */
  wet: number;
  axe: number;
  producers: Record<ProducerId, number>;
  /** Postes tenus par un opérateur : ils travaillent sans le joueur. */
  operators: Record<StationId, boolean>;
  foremen: Record<Stage, ForemanState>;
  upgrades: string[];
  zones: ZoneId[];
  zone: ZoneId;
  nursery: number;
  /** Niveau de chaque atelier, 0 s'il n'est pas ouvert. */
  workshops: Record<WorkshopId, number>;
  trees: Record<ZoneId, TreeState[]>;
  orders: OrderBook;
  run: { coins: number; seconds: number };
  goal: number;
  /** Compteurs du continent, jamais remis à zéro. */
  made: { felled: number; sawn: number; dried: number; sold: number; orders: number; replants: number };
}

/** L'état porte directement le continent où l'on joue ; les autres attendent dans `lands`. */
export interface GameState extends Land {
  version: number;
  createdAt: number;
  savedAt: number;
  continent: ContinentId;
  lands: Partial<Record<ContinentId, Land>>;
  /** Le premier continent a été choisi sur la carte. */
  settled: boolean;
  stats: Stats;
  seeds: number;
  seedsTotal: number;
  perks: Record<PerkId, number>;
  achievements: string[];
  tutorial: number;
  boosts: { frenzy: number; boost: number };
  bonus: { id: BonusId; left: number } | null;
  bonusTimer: number;
  settings: Settings;
}

const from = <K extends string, V>(keys: readonly K[], value: (k: K) => V) => Object.fromEntries(keys.map((k) => [k, value(k)])) as Record<K, V>;
export const STAGES: readonly Stage[] = ['bois', 'planches', 'sechage', 'vente'];

export const continentDef = (id: ContinentId) => CONTINENTS.find((c) => c.id === id)!;

export function hitsFor(continent: ContinentId, zone: ZoneId, axe: number): number {
  const def = continentDef(continent).zones.find((z) => z.id === zone)!;
  return Math.max(2, SPECIES[def.species].hits - (AXES[axe]?.hitsSaved ?? 0));
}

export function freshTrees(continent: ContinentId, axe = 0): Record<ZoneId, TreeState[]> {
  const out = {} as Record<ZoneId, TreeState[]>;
  for (const z of continentDef(continent).zones) {
    out[z.id] = Array.from({ length: z.trees }, () => ({ hp: hitsFor(continent, z.id, axe), growth: 1 }));
  }
  return out;
}

export const operators = (on: boolean): Record<StationId, boolean> => from(OPERATORS.map((o) => o.id), () => on);

/** Équipe du premier jour : une petite scie et un vieux camion attendent déjà. L'héritage s'ajoute. */
export function freshLand(continent: ContinentId, perks?: Record<PerkId, number>): Land {
  const axe = Math.min(AXES.length - 1, perks?.outils ?? 0);
  const land: Land = {
    coins: 0, wood: 0, wet: 0, planks: 0, axe,
    producers: from(PRODUCERS.map((p) => p.id), (id) => { const p = PRODUCERS.find((x) => x.id === id)!; return !p.only || p.only === continent ? p.start ?? 0 : 0; }),
    operators: operators(false),
    foremen: from(STAGES, () => ({ hired: false, left: 0, rest: 0 })),
    upgrades: [],
    zones: ['clairiere'], zone: 'clairiere',
    nursery: 0,
    workshops: from(WORKSHOPS.map((w) => w.id), () => 0),
    trees: freshTrees(continent, axe),
    orders: { offers: [], active: null, timer: 0 },
    run: { coins: 0, seconds: 0 },
    goal: 0,
    made: { felled: 0, sawn: 0, dried: 0, sold: 0, orders: 0, replants: 0 },
  };
  if (perks?.amis) giveFriends(land, perks.amis);
  return land;
}

/** Vieux amis de l'héritage : des apprentis, un peu de scierie, et tous les opérateurs. */
export function giveFriends(land: Land, levels: number): void {
  land.producers.apprenti += PERKS.find((p) => p.id === 'amis')!.value * levels;
  land.producers.scierie += levels;
  land.operators = operators(true);
}

const LAND_KEYS = Object.keys(freshLand('tempere')) as (keyof Land)[];
/** Détache d'un état ce qui appartient au continent en cours. */
export const landOf = (s: Land): Land => Object.fromEntries(LAND_KEYS.map((k) => [k, s[k]])) as unknown as Land;

export function createState(now: number): GameState {
  return {
    version: SAVE_VERSION,
    createdAt: now,
    savedAt: now,
    continent: 'tempere',
    ...freshLand('tempere'),
    lands: {},
    settled: false,
    stats: {
      taps: 0, treesFelled: 0, treesTended: 0, crits: 0, bonuses: 0,
      coinsAllTime: 0, woodAllTime: 0, planksAllTime: 0, soldAllTime: 0, orders: 0, rushes: 0, prestiges: 0, playSeconds: 0,
    },
    seeds: 0, seedsTotal: 0,
    perks: from(PERKS.map((p) => p.id), () => 0),
    achievements: [],
    tutorial: 0,
    boosts: { frenzy: 0, boost: 0 },
    bonus: null,
    bonusTimer: 0,
    settings: { muted: false, effects: 0.8, ambience: 0.6, haptics: true, quality: 'auto' },
  };
}
