import { CLIENTS, ORDERS, type ProductId } from '../config/balance';
import { isMet, productOutput, steadyIncome, throughput, type Rates } from './economy';
import type { GameState, Order, Reward } from './state';

/** Deux chiffres significatifs : « 520 palettes » plutôt que « 517 ». */
export function roundAmount(n: number): number {
  if (n < 10) return Math.max(1, Math.round(n));
  const step = 10 ** (Math.floor(Math.log10(n)) - 1);
  return Math.round(n / step) * step;
}

/** Les clients viennent quand le village a de quoi livrer. */
export const ordersOpen = (s: GameState): boolean => isMet(s, ORDERS.requires);

/** Unités d'un produit qui sortent du village chaque seconde, à la vitesse actuelle. */
export function productRate(s: GameState, r: Rates, id: ProductId): number {
  const flow = throughput(r);
  return productOutput(s, r, id, flow, flow * r.plankYield, r.wood);
}

/** Une offre par taille, chacune d'un client différent. La quantité et la prime suivent la taille du village. */
export function drawOffers(s: GameState, r: Rates, rng: () => number): Order[] {
  const income = steadyIncome(r);
  if (income <= 0) return [];
  const pick = <T>(list: readonly T[]): T => list[Math.min(list.length - 1, Math.floor(rng() * list.length))]!;
  const taken = new Set<string>();
  return ORDERS.sizes.map((size, i) => {
    const able = CLIENTS.filter((c) => !taken.has(c.id) && c.wants.some((p) => productRate(s, r, p) > 0));
    const client = pick(able);
    taken.add(client.id);
    // Un client préfère ce que seuls les ateliers fabriquent, quand il y a le choix.
    const wants = client.wants.filter((p) => productRate(s, r, p) > 0), crafts = wants.filter((p) => p !== 'planches');
    const product = pick(crafts.length && rng() < 0.75 ? crafts : wants), craft = product !== 'planches';
    const seconds = size.seconds * (0.85 + rng() * 0.3), roll = rng();
    let reward: Reward = { type: 'coins', value: roundAmount(Math.ceil(income * seconds * size.pay * (craft ? ORDERS.craftBonus : 1))) };
    if (i === 0 && roll < ORDERS.boostChance) reward = { type: 'boost', value: ORDERS.boostSeconds };
    if (i === 2 && s.stats.prestiges > 0 && roll < ORDERS.seedChance) reward = { type: 'seeds', value: Math.max(1, Math.round(s.seedsTotal * ORDERS.seedShare)) };
    return { client: client.id, product, size: i, amount: roundAmount(productRate(s, r, product) * seconds), done: 0, reward };
  });
}
