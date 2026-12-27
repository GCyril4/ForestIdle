import {
  ACHIEVEMENT_BONUS, AXES, BONUS, CHOP, CRAFT, MILESTONES, MILESTONE_MULTIPLIER, NURSERY, OFFLINE, OPERATORS,
  PERKS, PRESTIGE, PRODUCERS, SAWMILL_STAGES, SPECIES, STORAGE, UPGRADES, WORKSHOP_MAX, WORKSHOPS, ZONES,
  type OperatorDef, type PerkId, type ProducerDef, type ProducerId, type Requirement, type StatKey, type StationId, type UpgradeDef, type WorkshopDef, type WorkshopId, type ZoneDef, type ZoneId,
} from '../config/balance';
import type { GameState } from './state';

/** Toutes les valeurs calculées à partir de l'état. */
export interface Rates {
  /** Bois par coup, pour une essence de multiplicateur 1. */
  tap: number;
  critChance: number;
  producers: Record<ProducerId, number>;
  /** Bois coupé, bois scié et planches vendues par seconde sans le joueur : zéro pour un poste sans opérateur. */
  wood: number; saw: number; sell: number;
  /** Ce que peuvent la scierie et les camions, opérateur ou pas. */
  sawPower: number; sellPower: number;
  plankYield: number; plankPrice: number;
  /** Pièces par planche vendue, objets des ateliers compris. */
  salePrice: number;
  /** Pièces tirées des restes de chaque bois scié. */
  residue: number;
  /** Pièces gagnées par seconde en dehors de la chaîne. */
  passive: number;
  /** Place dans le parc à bois et dans le dépôt de planches. */
  woodCap: number; plankCap: number;
  regrowth: number;
  tendSeconds: number;
  bonusRate: number; bonusDuration: number;
  offline: number;
  /** Multiplicateur général (graines, succès, zones, camp, pépinière, montgolfière). */
  global: number;
}

const producerDefs = new Map(PRODUCERS.map((p) => [p.id, p]));
const upgradeDefs = new Map(UPGRADES.map((u) => [u.id, u]));
const zoneDefs = new Map(ZONES.map((z) => [z.id, z]));
const perkDefs = new Map(PERKS.map((p) => [p.id, p]));
const workshopDefs = new Map(WORKSHOPS.map((w) => [w.id, w]));

export const producerDef = (id: ProducerId): ProducerDef => producerDefs.get(id)!;
export const upgradeDef = (id: string): UpgradeDef | undefined => upgradeDefs.get(id);
export const zoneDef = (id: ZoneId): ZoneDef => zoneDefs.get(id)!;
export const operatorDef = (id: StationId): OperatorDef => OPERATORS.find((o) => o.id === id)!;
export const workshopDef = (id: WorkshopId): WorkshopDef => workshopDefs.get(id)!;
export const speciesOf = (id: ZoneId) => SPECIES[zoneDef(id).species];
export const perkValue = (s: GameState, id: PerkId): number => s.perks[id] * perkDefs.get(id)!.value;

export function milestoneMultiplier(count: number): number {
  let m = 1;
  for (const at of MILESTONES) if (count >= at) m *= MILESTONE_MULTIPLIER;
  return m;
}

export function nextMilestone(count: number): number | null {
  return MILESTONES.find((m) => m > count) ?? null;
}

/** Allure de la scierie, de 1 à 5. */
export const sawmillStage = (level: number): number => Math.max(1, SAWMILL_STAGES.filter((s) => level >= s.level).length);

/** Ce qu'un atelier ajoute à la valeur d'une planche, en part de son prix. */
export const workshopGain = (d: WorkshopDef, level: number): number => level * d.share * (d.source === 'planches' ? d.price - 1 : 1);

export function seedMultiplier(s: GameState): number {
  return 1 + s.seedsTotal * PRESTIGE.bonusPerSeed;
}

export function computeRates(s: GameState): Rates {
  let tapMult = 1, tapShare = 0, crit = CHOP.critChance, production = 1;
  let plankYield = CRAFT.plankYield, plankPrice = CRAFT.plankPrice;
  let regrowth = 1, tend = CHOP.tendSeconds, bonusRate = 1, bonusDuration = 1, offline = OFFLINE.efficiency;
  const byProducer: Partial<Record<ProducerId, number>> = {};

  for (const id of s.upgrades) {
    const e = upgradeDefs.get(id)?.effect;
    if (!e) continue;
    switch (e.type) {
      case 'tap': tapMult *= e.mult; break;
      case 'tapShare': tapShare += e.add; break;
      case 'crit': crit += e.add; break;
      case 'producer': byProducer[e.id] = (byProducer[e.id] ?? 1) * e.mult; break;
      case 'production': production *= e.mult; break;
      case 'yield': plankYield *= e.mult; break;
      case 'price': plankPrice *= e.mult; break;
      case 'regrowth': regrowth *= e.mult; break;
      case 'tend': tend *= e.mult; break;
      case 'offline': offline += e.add; break;
      case 'bonusRate': bonusRate *= e.mult; break;
      case 'bonusDuration': bonusDuration *= e.mult; break;
    }
  }

  for (const id of s.zones) production *= zoneDef(id).production;
  production *= 1 + s.nursery * NURSERY.productionPerLevel;
  regrowth *= (1 + s.nursery * NURSERY.regrowthPerLevel) * (1 + perkValue(s, 'memoire'));
  plankPrice *= 1 + perkValue(s, 'reputation');
  bonusRate *= 1 + perkValue(s, 'flair');
  offline = Math.min(1, offline + perkValue(s, 'veillee'));

  const permanent = seedMultiplier(s) * (1 + s.achievements.length * ACHIEVEMENT_BONUS);
  const boost = s.boosts.boost > 0 ? BONUS.boostMultiplier : 1;
  const global = production * permanent * boost;

  const producers = {} as Record<ProducerId, number>;
  let wood = 0, sawPower = 0, sellPower = 0;
  for (const p of PRODUCERS) {
    const count = s.producers[p.id];
    const rate = count * p.rate * milestoneMultiplier(count) * (byProducer[p.id] ?? 1) * global;
    producers[p.id] = rate;
    if (p.stage === 'bois') wood += rate;
    else if (p.stage === 'planches') sawPower += rate;
    else sellPower += rate;
  }
  // Les camions chargent des planches : leur capacité suit le rendement du sciage.
  sellPower *= plankYield;
  producers.camion *= plankYield;

  const frenzy = s.boosts.frenzy > 0 ? BONUS.frenzyMultiplier : 1;
  const tap = (AXES[s.axe]!.power * tapMult * permanent + wood * tapShare) * frenzy;

  // Place des stocks : suit la hache et la scierie, sans gonfler le temps d'une montgolfière.
  const hits = tap * speciesOf(s.zones[s.zones.length - 1]!).wood * STORAGE.hits;
  const room = (STORAGE.base + hits + (sawPower / boost) * STORAGE.seconds) * (1 + s.producers.scierie * STORAGE.roomPerLevel);
  const woodCap = Math.floor(room), plankCap = Math.floor(room * plankYield);

  const gain = { sciage: 0, planches: 0, foret: 0 };
  for (const d of WORKSHOPS) gain[d.source] += workshopGain(d, s.workshops[d.id]);
  const woodValue = plankYield * plankPrice;

  return {
    tap, critChance: Math.min(0.5, crit), producers, wood,
    saw: s.operators.scierie ? sawPower : 0, sell: s.operators.camion ? sellPower : 0, sawPower, sellPower, plankYield, plankPrice, woodCap, plankCap,
    salePrice: plankPrice * (1 + gain.planches), residue: woodValue * gain.sciage, passive: wood * woodValue * gain.foret,
    regrowth: regrowth * (s.boosts.frenzy > 0 ? 4 : 1), tendSeconds: tend, bonusRate, bonusDuration, offline, global,
  };
}

/* ------------------------------------------------------------------- Prix */

/** Prix de `amount` unités quand chacune coûte `growth` fois la précédente. */
interface Priced { cost: number; growth: number }
export function bulkCost({ cost, growth }: Priced, owned: number, amount: number): number {
  return Math.ceil(cost * growth ** owned * (growth ** amount - 1) / (growth - 1) - 1e-6);
}
export function bulkAffordable(def: Priced, owned: number, coins: number): number {
  const { cost, growth } = def;
  const raw = Math.log(1 + (coins * (growth - 1)) / (cost * growth ** owned)) / Math.log(growth);
  let n = Math.max(0, Math.floor(raw + 1e-9));
  while (n > 0 && bulkCost(def, owned, n) > coins) n--;
  return n;
}
export const producerCost = (id: ProducerId, owned: number, amount: number): number => bulkCost(producerDef(id), owned, amount);
export const maxAffordable = (id: ProducerId, owned: number, coins: number): number => bulkAffordable(producerDef(id), owned, coins);
/** Prix du niveau suivant d'un atelier, ou null s'il est au maximum. */
export const workshopCost = (id: WorkshopId, level: number): number | null => (level >= WORKSHOP_MAX ? null : bulkCost(workshopDef(id), level, 1));

export const nurseryCost = (level: number): number => Math.ceil(NURSERY.cost * NURSERY.growth ** level);

export function zoneCost(s: GameState, id: ZoneId): number {
  const per = perkDefs.get('carte')!.value;
  return Math.ceil(zoneDef(id).cost * (1 - per) ** s.perks.carte);
}

/** Prochaine zone à débloquer : elles s'ouvrent dans l'ordre. */
export function nextZone(s: GameState): ZoneDef | null {
  return ZONES.find((z) => !s.zones.includes(z.id)) ?? null;
}

export function perkCost(s: GameState, id: PerkId): number | null {
  return perkDefs.get(id)!.costs[s.perks[id]] ?? null;
}

export function seedsFor(runCoins: number): number {
  return Math.floor((runCoins / PRESTIGE.divisor) ** PRESTIGE.exponent);
}

/** Pièces à gagner dans la partie pour atteindre un nombre de graines. */
export function coinsForSeeds(seeds: number): number {
  return PRESTIGE.divisor * seeds ** (1 / PRESTIGE.exponent);
}

/* --------------------------------------------------------- Conditions, stats */

export function statValue(s: GameState, key: StatKey): number {
  if (key.startsWith('producer:')) return s.producers[key.slice(9) as ProducerId];
  if (key.startsWith('operator:')) return Number(s.operators[key.slice(9) as StationId]);
  switch (key) {
    case 'axe': return s.axe;
    case 'zones': return s.zones.length;
    case 'nursery': return s.nursery;
    case 'workshops': return Object.values(s.workshops).filter((n) => n > 0).length;
    case 'craft': return Object.values(s.workshops).reduce((a, b) => a + b, 0);
    case 'operators': return Object.values(s.operators).filter(Boolean).length;
    case 'upgrades': return s.upgrades.length;
    case 'seedsTotal': return s.seedsTotal;
    default: return s.stats[key as keyof GameState['stats']];
  }
}

export function isMet(s: GameState, r: Requirement): boolean {
  switch (r.type) {
    case 'axe': return s.axe >= r.level;
    case 'producer': return s.producers[r.id] >= r.count;
    case 'zone': return s.zones.includes(r.id);
    case 'nursery': return s.nursery >= r.level;
    case 'earned': return s.run.coins >= r.amount;
  }
}

/** Pièces rapportées par un bois scié puis vendu, ateliers compris. */
export const woodWorth = (r: Rates): number => r.plankYield * r.salePrice + r.residue;

/** Revenu que rapporterait tout le bois produit s'il était scié et vendu. */
export const potentialIncome = (r: Rates): number => r.wood * woodWorth(r) + r.passive;

/** Revenu automatique une fois les stocks épuisés : le maillon le plus lent décide. */
export function steadyIncome(r: Rates): number {
  return Math.min(r.wood, r.saw, r.sell / r.plankYield) * woodWorth(r) + r.passive;
}

/** Revenu de référence des récompenses : l'automatique, avec un plancher tant que la chaîne est incomplète. */
export const rewardIncome = (r: Rates): number => Math.max(steadyIncome(r), potentialIncome(r) * 0.25);

/** Maillon le plus lent de la chaîne, ou null tant qu'elle n'est pas automatisée. */
export function bottleneck(r: Rates): 'bois' | 'planches' | 'vente' | null {
  if (r.wood <= 0) return null;
  const wood = r.wood, saw = r.saw, sell = r.sell / r.plankYield;
  const min = Math.min(wood, saw, sell);
  if (min === saw) return 'planches';
  if (min === sell) return 'vente';
  return 'bois';
}
