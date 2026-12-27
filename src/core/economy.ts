import {
  ACHIEVEMENT_BONUS, AXES, BONUS, CHOP, CRAFT, FOREMEN, MILESTONES, MILESTONE_MULTIPLIER, NURSERY, OFFLINE, OPERATORS,
  PERKS, PRESTIGE, PRODUCERS, RUSH, SAWMILL_STAGES, SPECIES, STORAGE, UPGRADES, WORKSHOP_MAX, WORKSHOPS,
  type ContinentId, type ForemanDef, type OperatorDef, type PerkId, type ProducerDef, type ProducerId, type ProductId, type Requirement, type SpeciesDef, type Stage, type StatKey, type StationId, type UpgradeDef, type WorkshopDef, type WorkshopId, type ZoneDef, type ZoneId,
} from '../config/balance';
import { continentDef, type GameState } from './state';

/** Toutes les valeurs calculées à partir de l'état. */
export interface Rates {
  /** Bois par coup, pour une essence de multiplicateur 1. */
  tap: number;
  critChance: number;
  producers: Record<ProducerId, number>;
  /** Bois coupé, bois scié, planches séchées et planches vendues par seconde sans le joueur : zéro pour un poste sans opérateur. */
  wood: number; saw: number; dry: number; sell: number;
  /** Ce que peuvent la scierie, le séchoir et les camions, opérateur ou pas. */
  sawPower: number; dryPower: number; sellPower: number;
  /** Les planches passent-elles par un séchoir avant la vente ? */
  drying: boolean;
  plankYield: number; plankPrice: number;
  /** Pièces par planche vendue, objets des ateliers compris. */
  salePrice: number;
  /** Pièces tirées des restes de chaque bois scié. */
  residue: number;
  /** Pièces gagnées par seconde en dehors de la chaîne. */
  passive: number;
  /** Place dans le parc à bois, devant le séchoir et dans le dépôt de planches. */
  woodCap: number; wetCap: number; plankCap: number;
  regrowth: number;
  tendSeconds: number;
  bonusRate: number; bonusDuration: number;
  offline: number;
  /** Multiplicateur général (graines, succès, zones, camp, pépinière, montgolfière). */
  global: number;
}

/** Le strict nécessaire pour savoir où l'on est. */
type Here = Pick<GameState, 'continent'>;
/** Ne garde que ce qui existe sur le continent en cours. */
export const localTo = <T extends { only?: ContinentId }>(s: Here, list: readonly T[]): T[] => list.filter((d) => !d.only || d.only === s.continent);
/** Prix local d'un article dont `base` est le prix dans les Terres tempérées. */
export const localPrice = (s: Here, base: number): number => Math.ceil(base * continentDef(s.continent).cost - 1e-6);

const producerDefs = new Map(PRODUCERS.map((p) => [p.id, p]));
const upgradeDefs = new Map(UPGRADES.map((u) => [u.id, u]));
const perkDefs = new Map(PERKS.map((p) => [p.id, p]));
const workshopDefs = new Map(WORKSHOPS.map((w) => [w.id, w]));

export const producerDef = (id: ProducerId): ProducerDef => producerDefs.get(id)!;
export const upgradeDef = (id: string): UpgradeDef | undefined => upgradeDefs.get(id);
export const zoneDef = (s: Here, id: ZoneId): ZoneDef => continentDef(s.continent).zones.find((z) => z.id === id)!;
export const operatorDef = (id: StationId): OperatorDef => OPERATORS.find((o) => o.id === id)!;
export const workshopDef = (id: WorkshopId): WorkshopDef => workshopDefs.get(id)!;
export const foremanDef = (stage: Stage): ForemanDef => FOREMEN.find((f) => f.stage === stage)!;
export const speciesOf = (s: Here, id: ZoneId): SpeciesDef => SPECIES[zoneDef(s, id).species];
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
  let plankYield = CRAFT.plankYield, plankPrice = CRAFT.plankPrice * continentDef(s.continent).value;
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

  for (const id of s.zones) production *= zoneDef(s, id).production;
  production *= 1 + s.nursery * NURSERY.productionPerLevel;
  regrowth *= (1 + s.nursery * NURSERY.regrowthPerLevel) * (1 + perkValue(s, 'memoire'));
  plankPrice *= 1 + perkValue(s, 'reputation');
  bonusRate *= 1 + perkValue(s, 'flair');
  offline = Math.min(1, offline + perkValue(s, 'veillee'));

  const permanent = seedMultiplier(s) * (1 + s.achievements.length * ACHIEVEMENT_BONUS);
  const boost = s.boosts.boost > 0 ? BONUS.boostMultiplier : 1;
  const global = production * permanent * boost;

  const producers = {} as Record<ProducerId, number>;
  const power: Record<Stage, number> = { bois: 0, planches: 0, sechage: 0, vente: 0 };
  for (const p of PRODUCERS) {
    const count = !p.only || p.only === s.continent ? s.producers[p.id] : 0;
    // Le séchoir et les camions reçoivent des planches : leur capacité suit le rendement du sciage.
    const unit = p.stage === 'sechage' || p.stage === 'vente' ? plankYield : 1;
    const rate = count * p.rate * milestoneMultiplier(count) * (byProducer[p.id] ?? 1) * global * unit * (s.foremen[p.stage].left > 0 ? RUSH.multiplier : 1);
    producers[p.id] = rate;
    power[p.stage] += rate;
  }
  const { bois: wood, planches: sawPower, sechage: dryPower, vente: sellPower } = power, drying = dryPower > 0;

  const frenzy = s.boosts.frenzy > 0 ? BONUS.frenzyMultiplier : 1;
  const tap = (AXES[s.axe]!.power * tapMult * permanent + wood * tapShare) * frenzy;

  // Place des stocks : suit la hache et la scierie, sans gonfler le temps d'une montgolfière ou d'un coup de collier.
  const hits = tap * speciesOf(s, s.zones[s.zones.length - 1]!).wood * STORAGE.hits;
  const usual = sawPower / boost / (s.foremen.planches.left > 0 ? RUSH.multiplier : 1);
  const room = (STORAGE.base + hits + usual * STORAGE.seconds) * (1 + s.producers.scierie * STORAGE.roomPerLevel);
  const woodCap = Math.floor(room), plankCap = Math.floor(room * plankYield);

  const gain = { sciage: 0, planches: 0, foret: 0 };
  for (const d of WORKSHOPS) gain[d.source] += workshopGain(d, s.workshops[d.id]);
  const woodValue = plankYield * plankPrice;

  return {
    tap, critChance: Math.min(0.5, crit), producers, wood,
    saw: s.operators.scierie ? sawPower : 0, dry: s.operators.etuve ? dryPower : 0, sell: s.operators.camion ? sellPower : 0,
    sawPower, dryPower, sellPower, drying, plankYield, plankPrice, woodCap, wetCap: plankCap, plankCap,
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
const here = (s: Here, { cost, growth }: Priced): Priced => ({ cost: cost * continentDef(s.continent).cost, growth });
type Owner = Pick<GameState, 'continent' | 'producers' | 'workshops' | 'nursery' | 'axe'>;
/** Prix des `amount` prochaines unités. */
export const producerCost = (s: Owner, id: ProducerId, amount = 1): number => bulkCost(here(s, producerDef(id)), s.producers[id], amount);
export const maxAffordable = (s: Owner, id: ProducerId, coins: number): number => bulkAffordable(here(s, producerDef(id)), s.producers[id], coins);
/** Prix du niveau suivant d'un atelier, ou null s'il est au maximum. */
export const workshopCost = (s: Owner, id: WorkshopId): number | null => (s.workshops[id] >= WORKSHOP_MAX ? null : bulkCost(here(s, workshopDef(id)), s.workshops[id], 1));
export const nurseryCost = (s: Owner): number => localPrice(s, NURSERY.cost * NURSERY.growth ** s.nursery);
/** Prix de la hache suivante, ou null s'il n'y en a plus. */
export const axeCost = (s: Owner): number | null => { const next = AXES[s.axe + 1]; return next ? localPrice(s, next.cost) : null; };
export const operatorCost = (s: Here, id: StationId): number => localPrice(s, operatorDef(id).cost);
export const foremanCost = (s: Here, stage: Stage): number => localPrice(s, foremanDef(stage).cost);
export const upgradeCost = (s: Here, u: UpgradeDef): number => localPrice(s, u.cost);

export function zoneCost(s: GameState, id: ZoneId): number {
  const per = perkDefs.get('carte')!.value;
  return localPrice(s, zoneDef(s, id).cost * (1 - per) ** s.perks.carte);
}

/** Prochaine zone à débloquer : elles s'ouvrent dans l'ordre. */
export function nextZone(s: GameState): ZoneDef | null {
  return continentDef(s.continent).zones.find((z) => !s.zones.includes(z.id)) ?? null;
}

export function perkCost(s: GameState, id: PerkId): number | null {
  return perkDefs.get(id)!.costs[s.perks[id]] ?? null;
}

export function seedsFor(s: Here, runCoins: number): number {
  const { cost, seeds } = continentDef(s.continent);
  return Math.floor((runCoins / (PRESTIGE.divisor * cost)) ** PRESTIGE.exponent * seeds + 1e-9);
}

/** Pièces à gagner dans la partie pour atteindre un nombre de graines. */
export function coinsForSeeds(s: Here, count: number): number {
  const { cost, seeds } = continentDef(s.continent);
  return PRESTIGE.divisor * cost * (count / seeds) ** (1 / PRESTIGE.exponent);
}

/* --------------------------------------------------------- Conditions, stats */

export function statValue(s: GameState, key: StatKey): number {
  if (key.startsWith('producer:')) return s.producers[key.slice(9) as ProducerId];
  if (key.startsWith('operator:')) return Number(s.operators[key.slice(9) as StationId]);
  if (key.startsWith('here:')) return s.made[key.slice(5) as keyof GameState['made']];
  switch (key) {
    case 'axe': return s.axe;
    case 'zones': return s.zones.length;
    case 'nursery': return s.nursery;
    case 'workshops': return Object.values(s.workshops).filter((n) => n > 0).length;
    case 'craft': return Object.values(s.workshops).reduce((a, b) => a + b, 0);
    case 'operators': return localTo(s, OPERATORS).filter((o) => s.operators[o.id]).length;
    case 'foremen': return Object.values(s.foremen).filter((f) => f.hired).length;
    case 'continents': return 1 + Object.keys(s.lands).length;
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
    case 'earned': return s.run.coins >= localPrice(s, r.amount);
  }
}

/** Pièces rapportées par un bois scié puis vendu, ateliers compris. */
export const woodWorth = (r: Rates): number => r.plankYield * r.salePrice + r.residue;

/** Revenu que rapporterait tout le bois produit s'il était scié et vendu. */
export const potentialIncome = (r: Rates): number => r.wood * woodWorth(r) + r.passive;

/** Bois qui traverse toute la chaîne chaque seconde, une fois les stocks épuisés : le maillon le plus lent décide. */
export const throughput = (r: Rates): number => Math.min(r.wood, r.saw, r.drying ? r.dry / r.plankYield : Infinity, r.sell / r.plankYield);
export const steadyIncome = (r: Rates): number => throughput(r) * woodWorth(r) + r.passive;

/** Unités d'un produit qui sortent du village pour `sawn` bois sciés, `sold` planches vendues et `cut` bois coupés. */
export function productOutput(s: Pick<GameState, 'workshops'>, r: Rates, id: ProductId, sawn: number, sold: number, cut: number): number {
  if (id === 'planches') return sold;
  const d = workshopDef(id), part = d.share * s.workshops[id];
  return part * (d.source === 'planches' ? sold : (d.source === 'sciage' ? sawn : cut) * r.plankYield);
}

/** Revenu de référence des récompenses : l'automatique, avec un plancher tant que la chaîne est incomplète. */
export const rewardIncome = (r: Rates): number => Math.max(steadyIncome(r), potentialIncome(r) * 0.25);

/** Maillon le plus lent de la chaîne, ou null tant qu'elle n'est pas automatisée. */
export function bottleneck(r: Rates): Stage | null {
  if (r.wood <= 0) return null;
  const min = throughput(r);
  if (min === r.saw) return 'planches';
  if (r.drying && min === r.dry / r.plankYield) return 'sechage';
  if (min === r.sell / r.plankYield) return 'vente';
  return 'bois';
}
