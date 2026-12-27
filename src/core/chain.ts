import type { Rates } from './economy';
import type { Land } from './state';

/** Ce qui est passé à chaque étape. coins : ce que la vente et les ateliers ont rapporté. */
export interface Made { cut: number; sawn: number; dried: number; sold: number; coins: number }
/** Travail lancé à la main par le joueur pendant le même temps, en bois et en planches. */
export interface ByHand { saw: number; dry: number }

/**
 * Fait travailler toute la chaîne d'un continent pendant `time` secondes. Les étapes avancent ensemble : ce qui part
 * libère de la place pour ce qui arrive, donc le résultat ne dépend pas de la durée du pas.
 */
export function runChain(l: Land, r: Rates, time: number, hand: ByHand = { saw: 0, dry: 0 }): Made {
  const offered = r.wood * time, sellable = r.sell * time;
  const plankRoom = Math.max(0, r.plankCap - l.planks + sellable);
  // Avec un séchoir, la scie range devant lui ; sinon elle range droit au dépôt.
  const dryable = r.drying ? Math.min(r.dry * time + hand.dry, plankRoom) : 0;
  const room = r.drying ? Math.max(0, r.wetCap - l.wet + dryable) : plankRoom;
  const sawn = Math.min(l.wood + offered, r.saw * time + hand.saw, room / r.plankYield);
  const cut = Math.min(offered, Math.max(0, r.woodCap - l.wood + sawn));
  const dried = r.drying ? Math.min(l.wet + sawn * r.plankYield, dryable) : sawn * r.plankYield;
  const sold = Math.min(l.planks + dried, sellable);
  l.wood = Math.max(0, l.wood + cut - sawn);
  if (r.drying) l.wet = Math.max(0, l.wet + sawn * r.plankYield - dried);
  l.planks = Math.max(0, l.planks + dried - sold);
  return { cut, sawn, dried, sold, coins: sold * r.salePrice + sawn * r.residue + r.passive * time };
}
