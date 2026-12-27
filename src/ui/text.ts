import { PRODUCERS, type Effect, type ProducerId, type Requirement, type StatKey, type WorkshopDef } from '../config/balance';
import { producerDef, workshopGain, zoneDef } from '../core/economy';
import { formatDuration, formatNumber, formatPercent, formatTidy } from '../core/format';

const times = (n: number) => `×${String(n).replace('.', ',')}`;
/** « 1 planche », « 12 planches ». */
export const count = (n: number, noun: string) => `${formatNumber(n)} ${noun}${n >= 2 ? 's' : ''}`;
const percent = (mult: number) => `+${formatPercent(mult - 1)}`;

/** Ce que fait une amélioration, en une ligne courte. */
export function effectText(e: Effect): string {
  switch (e.type) {
    case 'tap': return `Bois par coup ${times(e.mult)}`;
    case 'tapShare': return `Chaque coup ajoute ${formatPercent(e.add)} du bois par seconde de l'équipe`;
    case 'crit': return `Coups parfaits : +${Math.round(e.add * 100)} points de chance`;
    case 'producer': return producerDef(e.id).leveled ? `Vitesse de la ${producerDef(e.id).name.toLowerCase()} ${times(e.mult)}` : `${producerDef(e.id).plural} ${times(e.mult)}`;
    case 'production': return `Toute l'équipe ${percent(e.mult)}`;
    case 'yield': return `Planches par bois ${percent(e.mult)}`;
    case 'price': return e.mult >= 2 ? `Prix des planches ${times(e.mult)}` : `Prix des planches ${percent(e.mult)}`;
    case 'regrowth': return `Repousse ${percent(e.mult)}`;
    case 'tend': return `Arroser une pousse : effet ${times(e.mult)}`;
    case 'offline': return `Gains hors ligne : +${Math.round(e.add * 100)} points`;
    case 'bonusRate': return `Bonus ${percent(e.mult)} plus fréquents`;
    case 'bonusDuration': return `Effets des bonus ${percent(e.mult)} plus longs`;
  }
}

export function requirementText(r: Requirement): string {
  switch (r.type) {
    case 'axe': return 'Il faut une meilleure hache';
    case 'producer': return producerDef(r.id).leveled ? `${producerDef(r.id).name} niveau ${r.count}` : `Il faut ${r.count} ${(r.count > 1 ? producerDef(r.id).plural : producerDef(r.id).name).toLowerCase()}`;
    case 'zone': return `Débloquez ${zoneDef(r.id).name.toLowerCase()}`;
    case 'nursery': return `Pépinière niveau ${r.level}`;
    case 'earned': return `Gagnez ${formatTidy(r.amount)} pièces`;
  }
}

/** Ce que rapporte un atelier à un niveau donné. */
export function workshopText(d: WorkshopDef, level: number): string {
  const part = formatPercent(d.share * level);
  switch (d.source) {
    case 'sciage': return `Vend les restes du sciage : ${formatPercent(workshopGain(d, level))} du prix des planches`;
    case 'planches': return `${part} des planches en ${d.product}, ${d.price} fois plus chères`;
    case 'foret': return `Rapporte ${part} de la coupe, même chaîne arrêtée`;
  }
}

export const STAGE_UNIT = { bois: 'bois/s', planches: 'bois sciés/s', vente: 'planches/s' } as const;

export function goalValue(stat: StatKey, value: number): string {
  return stat === 'playSeconds' ? formatDuration(value) : formatTidy(value);
}

export function achievementText(stat: StatKey, target: number): string {
  const n = formatTidy(target);
  if (stat.startsWith('producer:') && producerDef(stat.slice(9) as ProducerId).leveled) return `${producerDef(stat.slice(9) as ProducerId).name} niveau ${n}`;
  if (stat.startsWith('producer:')) return `${n} ${PRODUCERS.find((p) => p.id === (stat.slice(9) as ProducerId))!.plural.toLowerCase()}`;
  switch (stat) {
    case 'taps': return `${n} touches`;
    case 'treesFelled': return `${n} arbres abattus`;
    case 'treesTended': return `${n} pousses arrosées`;
    case 'crits': return `${n} coups parfaits`;
    case 'bonuses': return `${n} bonus attrapé${target > 1 ? 's' : ''}`;
    case 'coinsAllTime': return `${n} pièces gagnées`;
    case 'woodAllTime': return `${n} bois coupés`;
    case 'planksAllTime': return `${n} planches sciées`;
    case 'soldAllTime': return `${n} planches livrées`;
    case 'operators': return `${n} opérateurs en poste`;
    case 'prestiges': return target > 1 ? `${n} nouvelles forêts` : 'Une nouvelle forêt';
    case 'seedsTotal': return `${n} graines d'or`;
    case 'axe': return `Hache niveau ${target + 1}`;
    case 'zones': return `${n} zones ouvertes`;
    case 'nursery': return `Pépinière niveau ${n}`;
    case 'workshops': return `${n} atelier${target > 1 ? 's' : ''} ouvert${target > 1 ? 's' : ''}`;
    case 'craft': return `${n} niveaux d'ateliers`;
    case 'upgrades': return `${n} améliorations`;
    case 'playSeconds': return `${formatDuration(target)} de jeu`;
    default: return n;
  }
}
