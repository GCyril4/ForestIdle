import {
  AXES, OPERATORS, PERKS, PRODUCERS, SPECIES, WORKSHOPS, ZONES,
  type BonusId, type PerkId, type ProducerId, type StationId, type WorkshopId, type ZoneId,
} from '../config/balance';

export const SAVE_VERSION = 5;

export interface TreeState {
  /** Coups restants avant la chute. */
  hp: number;
  /** 0 = souche, 1 = arbre adulte. */
  growth: number;
}

export interface Stats {
  taps: number; treesFelled: number; treesTended: number; crits: number; bonuses: number;
  coinsAllTime: number; woodAllTime: number; planksAllTime: number; soldAllTime: number;
  prestiges: number; playSeconds: number;
}

export interface Settings {
  muted: boolean; effects: number; ambience: number; haptics: boolean;
  quality: 'auto' | 'haute' | 'basse';
}

export interface GameState {
  version: number;
  createdAt: number;
  savedAt: number;
  coins: number; wood: number; planks: number;
  axe: number;
  producers: Record<ProducerId, number>;
  /** Postes tenus par un opérateur : ils travaillent sans le joueur. */
  operators: Record<StationId, boolean>;
  upgrades: string[];
  zones: ZoneId[];
  zone: ZoneId;
  nursery: number;
  /** Niveau de chaque atelier, 0 s'il n'est pas ouvert. */
  workshops: Record<WorkshopId, number>;
  trees: Record<ZoneId, TreeState[]>;
  run: { coins: number; seconds: number };
  stats: Stats;
  seeds: number;
  seedsTotal: number;
  perks: Record<PerkId, number>;
  goal: number;
  achievements: string[];
  tutorial: number;
  boosts: { frenzy: number; boost: number };
  bonus: { id: BonusId; left: number } | null;
  bonusTimer: number;
  settings: Settings;
}

export function hitsFor(zone: ZoneId, axe: number): number {
  const def = ZONES.find((z) => z.id === zone)!;
  return Math.max(2, SPECIES[def.species].hits - (AXES[axe]?.hitsSaved ?? 0));
}

export function freshTrees(axe = 0): Record<ZoneId, TreeState[]> {
  const out = {} as Record<ZoneId, TreeState[]>;
  for (const z of ZONES) {
    out[z.id] = Array.from({ length: z.trees }, () => ({ hp: hitsFor(z.id, axe), growth: 1 }));
  }
  return out;
}

/** Équipe du premier jour : une petite scie et un vieux camion attendent déjà. */
export function firstProducers(): Record<ProducerId, number> {
  return Object.fromEntries(PRODUCERS.map((p) => [p.id, p.start ?? 0])) as Record<ProducerId, number>;
}

export function operators(on: boolean): Record<StationId, boolean> {
  return Object.fromEntries(OPERATORS.map((o) => [o.id, on])) as Record<StationId, boolean>;
}

export function emptyWorkshops(): Record<WorkshopId, number> {
  return Object.fromEntries(WORKSHOPS.map((w) => [w.id, 0])) as Record<WorkshopId, number>;
}

export function createState(now: number): GameState {
  return {
    version: SAVE_VERSION,
    createdAt: now,
    savedAt: now,
    coins: 0, wood: 0, planks: 0,
    axe: 0,
    producers: firstProducers(),
    operators: operators(false),
    upgrades: [],
    zones: ['clairiere'],
    zone: 'clairiere',
    nursery: 0,
    workshops: emptyWorkshops(),
    trees: freshTrees(),
    run: { coins: 0, seconds: 0 },
    stats: {
      taps: 0, treesFelled: 0, treesTended: 0, crits: 0, bonuses: 0,
      coinsAllTime: 0, woodAllTime: 0, planksAllTime: 0, soldAllTime: 0, prestiges: 0, playSeconds: 0,
    },
    seeds: 0, seedsTotal: 0,
    perks: Object.fromEntries(PERKS.map((p) => [p.id, 0])) as Record<PerkId, number>,
    goal: 0,
    achievements: [],
    tutorial: 0,
    boosts: { frenzy: 0, boost: 0 },
    bonus: null,
    bonusTimer: 0,
    settings: { muted: false, effects: 0.8, ambience: 0.6, haptics: true, quality: 'auto' },
  };
}
