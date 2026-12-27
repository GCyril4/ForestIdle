import { AXES, PRODUCERS, type Effect, type ProducerId, type ProductId, type Requirement, type Stage, type StatKey, type StationId, type WorkshopDef } from '../config/balance';
import type { Advice } from '../core/advice';
import { foremanDef, localPrice, operatorDef, producerDef, upgradeDef, workshopDef, workshopGain, zoneDef } from '../core/economy';
import type { GameState } from '../core/state';
import { formatDuration, formatNumber, formatPercent, formatRate, formatTidy } from '../core/format';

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

export function requirementText(s: GameState, r: Requirement): string {
  switch (r.type) {
    case 'axe': return 'Il faut une meilleure hache';
    case 'producer': return producerDef(r.id).leveled ? `${producerDef(r.id).name} niveau ${r.count}` : `Il faut ${r.count} ${(r.count > 1 ? producerDef(r.id).plural : producerDef(r.id).name).toLowerCase()}`;
    case 'zone': return `Débloquez ${zoneDef(s, r.id).name.toLowerCase()}`;
    case 'nursery': return `Pépinière niveau ${r.level}`;
    case 'earned': return `Gagnez ${formatTidy(localPrice(s, r.amount))} pièces`;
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

/** Une durée qui ne se coupe pas en fin de ligne. */
const span = (seconds: number): string => formatDuration(Math.max(1, Math.ceil(seconds))).replaceAll(' ', '\u00a0');
export const STAGE_UNIT: Record<Stage, string> = { bois: 'bois/s', planches: 'bois/s', sechage: 'planches/s', vente: 'planches/s' };
export const STAGE_NAME: Record<Stage, string> = { bois: 'la récolte', planches: 'la transformation', sechage: 'le séchage', vente: 'le transport' };
/** Le poste de chaque étape. La récolte n'en a pas : ce sont vos coups de hache. */
export const STATION: Record<Exclude<Stage, 'bois'>, StationId> = { planches: 'scierie', sechage: 'etuve', vente: 'camion' };
/** Le joueur a-t-il déjà fait tourner ce poste sur ce continent ? */
export const tried = (s: GameState, id: StationId): boolean => (id === 'scierie' ? s.made.sawn : id === 'etuve' ? s.made.dried : s.made.sold) > 0;

/** Ce qu'un client commande : « 500 palettes », « 40 bidons de sirop ». */
const PRODUCT: Record<ProductId, [one: string, many: string]> = {
  planches: ['planche', 'planches'], ecorce: ['sac de paillis', 'sacs de paillis'], palettes: ['palette', 'palettes'], granules: ['sac de granulés', 'sacs de granulés'],
  nichoirs: ['nichoir', 'nichoirs'], sirop: ['bidon de sirop', 'bidons de sirop'], jouets: ['jouet', 'jouets'],
};
export const productText = (id: ProductId, n: number): string => `${formatTidy(n)} ${PRODUCT[id][n >= 2 ? 1 : 0]}`;

/** Le conseil du moment : quoi acheter, et pourquoi. */
export function adviceText(s: GameState, a: Advice): { title: string; text: string } {
  const p = a.kind === 'producer' ? producerDef(a.id as ProducerId) : null;
  const title = p ? (p.leveled ? `${p.name} : ${a.count > 1 ? `${a.count} niveaux` : 'un niveau'} de plus` : `${a.count} ${(a.count > 1 ? p.plural : p.name).toLowerCase()}${a.count > 1 ? '' : ' de plus'}`)
    : a.kind === 'operator' ? operatorDef(a.id as StationId).name : a.kind === 'foreman' ? foremanDef(a.id as Stage).name : a.kind === 'axe' ? AXES[Number(a.id)]!.name
      : a.kind === 'zone' ? zoneDef(s, a.id as Parameters<typeof zoneDef>[1]).name : a.kind === 'nursery' ? 'Pépinière' : a.kind === 'workshop' ? workshopDef(a.id as Parameters<typeof workshopDef>[0]).name : upgradeDef(a.id)!.name;
  const back = a.payback < 7200 ? `remboursé en ${span(a.payback)}` : 'pour plus tard';
  return { title, text: `Environ +${formatRate(a.gain)} pièces/s, ${back}.${a.wait > 1 ? ` Encore ${span(a.wait)} d'attente.` : ''}` };
}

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
    case 'orders': return `${n} commande${target > 1 ? 's' : ''} livrée${target > 1 ? 's' : ''}`;
    case 'rushes': return `${n} coup${target > 1 ? 's' : ''} de collier`;
    case 'foremen': return `${n} contremaître${target > 1 ? 's' : ''} en poste`;
    case 'continents': return `${n} continents ouverts`;
    case 'playSeconds': return `${formatDuration(target)} de jeu`;
    default: return n;
  }
}
