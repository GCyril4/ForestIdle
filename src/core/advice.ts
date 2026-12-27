import { AXES, FOREMEN, OPERATORS, PRODUCERS, UPGRADES, WORKSHOPS, type ProducerId } from '../config/balance';
import {
  axeCost, computeRates, foremanCost, isMet, localTo, nextMilestone, nextZone, nurseryCost, operatorCost, producerCost, speciesOf, upgradeCost, woodWorth, workshopCost, zoneCost,
} from './economy';
import type { GameState, Land } from './state';

export type AdviceKind = 'producer' | 'operator' | 'foreman' | 'axe' | 'upgrade' | 'zone' | 'nursery' | 'workshop';
export interface Advice {
  kind: AdviceKind; id: string; cost: number;
  /** Unités à acheter : plus d'une quand un palier tout proche double la troupe. */
  count: number;
  /** Pièces par seconde en plus. */
  gain: number;
  /** Secondes d'attente avant de pouvoir payer, puis pour rembourser le prix. */
  wait: number; payback: number;
}

/** Coups de hache par seconde comptés pour un joueur qui coupe de temps en temps. */
const HANDS = 0.6;
/** Un poste tenu à la main ne tourne que par moments : part du temps comptée. */
const BY_HAND = 0.25;
/**
 * Plus il est grand, plus seul le maillon le plus lent compte. Un minimum strict bloquerait deux étapes à égalité :
 * aucun achat seul n'y changerait rien.
 */
const STRICT = 4;
const slowest = (powers: number[]): number => powers.reduce((sum, p) => sum + p ** -STRICT, 0) ** (-1 / STRICT);

/** Valeur d'une situation, en pièces par seconde : ce que la chaîne laisse passer, et les coups du joueur. */
function worth(s: GameState): number {
  const r = computeRates(s);
  const stages = [r.wood, r.sawPower, r.sellPower / r.plankYield, ...(r.drying ? [r.dryPower / r.plankYield] : [])];
  const flow = r.wood > 0 ? localTo(s, OPERATORS).reduce((f, o) => (s.operators[o.id] ? f : f * BY_HAND), slowest(stages)) : 0;
  const hands = r.tap * speciesOf(s, s.zones[s.zones.length - 1]!).wood * HANDS;
  return (flow + hands) * woodWorth(r) + r.passive;
}

/** Tous les achats possibles, avec ce que chacun rapporterait. */
export function rankPurchases(s: GameState, income: number): Advice[] {
  const now = worth(s), pace = Math.max(income, now * 0.5, 0.1), out: Advice[] = [];
  const consider = (kind: AdviceKind, id: string, cost: number | null, change: Partial<Land>, share = 1, count = 1) => {
    if (cost === null) return;
    const gain = (worth({ ...s, ...change }) - now) * share;
    if (gain <= now * 1e-6) return;
    out.push({ kind, id, cost, count, gain, wait: Math.max(0, cost - s.coins) / pace, payback: cost / gain });
  };
  const more = (id: ProducerId, n: number) => ({ producers: { ...s.producers, [id]: s.producers[id] + n } });
  for (const o of localTo(s, OPERATORS)) if (!s.operators[o.id]) consider('operator', o.id, operatorCost(s, o.id), { operators: { ...s.operators, [o.id]: true } });
  for (const p of localTo(s, PRODUCERS)) {
    const id = p.id as ProducerId;
    if ((id === 'scierie' || id === 'etuve' || id === 'camion') && !s.operators[id]) continue;
    consider('producer', id, producerCost(s, id), more(id, 1));
    // Un palier double toute la troupe : s'il est proche, c'est lui qu'il faut viser.
    const next = nextMilestone(s.producers[id]);
    if (next) { const n = next - s.producers[id]; consider('producer', id, producerCost(s, id, n), more(id, n), 1, n); }
  }
  if (s.axe < AXES.length - 1) consider('axe', String(s.axe + 1), axeCost(s), { axe: s.axe + 1 });
  const zone = nextZone(s);
  if (zone) consider('zone', zone.id, zoneCost(s, zone.id), { zones: [...s.zones, zone.id] });
  consider('nursery', 'pepiniere', nurseryCost(s), { nursery: s.nursery + 1 });
  for (const w of WORKSHOPS) if (s.workshops[w.id] > 0 || isMet(s, w.requires)) consider('workshop', w.id, workshopCost(s, w.id), { workshops: { ...s.workshops, [w.id]: s.workshops[w.id] + 1 } });
  for (const u of localTo(s, UPGRADES)) if (!s.upgrades.includes(u.id) && isMet(s, u.requires)) consider('upgrade', u.id, upgradeCost(s, u), { upgrades: [...s.upgrades, u.id] });
  // Un contremaître n'accélère son étape qu'une minute sur cinq.
  for (const f of localTo(s, FOREMEN)) if (!s.foremen[f.stage].hired) consider('foreman', f.stage, foremanCost(s, f.stage), { foremen: { ...s.foremen, [f.stage]: { hired: true, left: 1, rest: 0 } } }, 0.2);
  return out.sort((a, b) => a.wait + a.payback - b.wait - b.payback);
}

/** L'achat le plus rentable du moment : celui qui est payé, attente comprise, puis remboursé le plus vite. */
export const advise = (s: GameState, income: number): Advice | null => rankPurchases(s, income)[0] ?? null;
