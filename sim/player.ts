import {
  AXES, CONTINENTS, FOREMEN, OPERATORS, PRODUCERS, UPGRADES, WORKSHOPS, type ContinentId, type ProducerId, type Stage, type StationId, type WorkshopId,
} from '../src/config/balance';
import { rankPurchases, type Advice } from '../src/core/advice';
import {
  axeCost, bottleneck, foremanCost, isMet, localTo, milestoneMultiplier, nextZone, nurseryCost, operatorCost, producerCost, producerDef, steadyIncome, upgradeCost, woodWorth, workshopCost, workshopGain, zoneCost,
} from '../src/core/economy';
import { Game } from '../src/core/game';
import { createState } from '../src/core/state';

/** Générateur pseudo-aléatoire reproductible. */
export function mulberry32(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Profile {
  name: string;
  /** Touches par seconde quand le joueur coupe. */
  tapsPerSecond: number;
  /** Part du temps passée à couper : pendant 5 minutes, puis ensuite. */
  activeEarly: number; activeLate: number;
  /** Délai entre deux décisions d'achat. */
  decisionSeconds: number;
  /** Chance d'attraper un bonus. */
  bonusCatch: number;
  /** Secondes d'attention entre deux regards aux contremaîtres et aux commandes. */
  attention: number;
}

export const PROFILES: readonly Profile[] = [
  { name: 'assidu', tapsPerSecond: 5, activeEarly: 0.9, activeLate: 0.6, decisionSeconds: 2, bonusCatch: 0.9, attention: 15 },
  { name: 'normal', tapsPerSecond: 3.5, activeEarly: 0.75, activeLate: 0.3, decisionSeconds: 4, bonusCatch: 0.6, attention: 60 },
  { name: 'tranquille', tapsPerSecond: 2.5, activeEarly: 0.6, activeLate: 0.1, decisionSeconds: 10, bonusCatch: 0.3, attention: 240 },
];

/** Temps de réaction quand un stock se remplit pendant la coupe. */
const FULL_REACTION = 1.2;
/** Part des touches données aux jeunes pousses. */
const TEND_SHARE = 0.1;

export interface Milestones {
  profile: string;
  firstPurchase: number | null;
  firstAutomation: number | null;
  /** Les deux postes ont leur opérateur : la chaîne tourne seule. */
  fullAutomation: number | null;
  firstPrestige: number | null;
  events: { t: number; label: string }[];
  /** Secondes passées avec le parc à bois plein. */
  fullSeconds: number;
  /** Plus longue attente entre deux achats, et quand. */
  longestWait: { seconds: number; at: number };
  game: Game;
}

interface Option { cost: number; score: number; label: string; buy: () => boolean }

export interface PlayOptions {
  seed?: number; prestige?: boolean; maxPrestiges?: number;
  /** Suit toujours le bouton Conseil au lieu de choisir lui-même. */
  advised?: boolean;
  /** Part vers un nouveau continent dès qu'il peut payer l'entrée. */
  travel?: boolean;
  /** Partie déjà commencée. */
  game?: Game;
}

/** Joueur raisonnable : vise l'achat le plus rentable, sans être parfait. */
export function play(profile: Profile, seconds: number, opts: PlayOptions = {}): Milestones {
  const rng = mulberry32(opts.seed ?? 1);
  const game = opts.game ?? new Game(createState(0), rng);
  const out: Milestones = {
    profile: profile.name, firstPurchase: null, firstAutomation: null, fullAutomation: null, firstPrestige: null,
    events: [], fullSeconds: 0, longestWait: { seconds: 0, at: 0 }, game,
  };
  const dt = 0.1;
  let t = 0, tapDebt = 0, nextDecision = 0, lastBuy = 0, treeCursor = 0, craftTimer = 0, fullFor = 0, prestiges = 0, orders = 0, look = 0;
  const log = (label: string) => out.events.push({ t, label });
  game.on('buy', (e) => {
    out.firstPurchase ??= t;
    if (e.kind === 'producer') out.firstAutomation ??= t;
    if (e.kind === 'operator') { log(`opérateur ${e.id}`); if (localTo(game.state, OPERATORS).every((o) => game.state.operators[o.id])) out.fullAutomation ??= t; }
    if (t - lastBuy > out.longestWait.seconds) out.longestWait = { seconds: t - lastBuy, at: t };
    lastBuy = t;
    if (e.kind === 'zone' || e.kind === 'axe') log(`${e.kind} ${e.id}`);
    if (e.kind === 'upgrade') log(`amélioration ${e.id}`);
    if (e.kind === 'foreman') log(`contremaître ${e.id}`);
    if (e.kind === 'workshop' && game.state.workshops[e.id as WorkshopId] % 5 === 1) log(`atelier ${e.id} niveau ${game.state.workshops[e.id as WorkshopId]}`);
    if (e.kind === 'producer') {
      const n = game.state.producers[e.id as ProducerId];
      if (n === e.count || [10, 25, 50, 100, 150, 200].some((m) => n >= m && n - e.count < m)) log(`${n} ${e.id}`);
    }
  });

  game.on('orderPaid', (e) => { orders++; if (orders <= 3 || orders % 10 === 0) log(`commande ${orders} livrée : ${e.order.product}, ${e.order.reward.type}`); });
  game.on('travel', (e) => log(`VOYAGE vers ${e.id}`));
  while (t < seconds) {
    t += dt;
    game.tick(dt);
    const s = game.state;
    const early = s.run.seconds < 300 && prestiges === 0;
    tapDebt += profile.tapsPerSecond * (early ? profile.activeEarly : profile.activeLate) * dt;
    craftTimer -= dt;
    const full = game.isFull('bois');
    if (full) out.fullSeconds += dt;
    fullFor = full && tapDebt > 0 ? fullFor + dt : 0;
    // Comme un vrai joueur, il interrompt la coupe pour lancer la scie et le camion, plus tôt si le stock est plein.
    if (craftTimer <= 0 || fullFor > FULL_REACTION) {
      const tapBatch = game.woodPerHit(game.bestZone()) * 8;
      if (s.wood >= tapBatch && game.work('scierie')) tapDebt -= 1.5;
      if (s.wet >= tapBatch && game.work('etuve')) tapDebt -= 1.5;
      if ((s.planks >= tapBatch || s.planks >= s.wood) && game.work('camion')) tapDebt -= 1.5;
      craftTimer = early ? 3 : 3 / Math.max(0.15, profile.activeLate);
    }
    const zone = game.bestZone();
    while (tapDebt >= 1) {
      tapDebt--;
      const trees = s.trees[zone];
      // De temps en temps, une touche tombe sur une pousse : elle est arrosée.
      const young = rng() < TEND_SHARE ? trees.findIndex((x) => x.growth < 1) : -1;
      if (young >= 0) { game.hit(zone, young); continue; }
      let k = 0;
      while (k < trees.length && trees[(treeCursor + k) % trees.length]!.growth < 1) k++;
      treeCursor = (treeCursor + (k < trees.length ? k : 0)) % trees.length;
      game.hit(zone, treeCursor);
    }
    if (s.bonus && s.bonus.left < 9) {
      if (rng() < profile.bonusCatch) game.takeBonus();
      else s.bonus.left = 0.001;
    }
    game.claimGoal();
    look -= dt;
    if (look <= 0) {
      look = profile.attention;
      for (const f of FOREMEN) game.rush(f.stage);
      game.payOrder();
      // Prend la plus grosse commande : elle paie mieux pour le même geste.
      if (!s.orders.active) game.acceptOrder(s.orders.offers.length - 1);
    }
    if (opts.travel) for (const c of CONTINENTS) if (game.canOpenContinent(c.id)) game.openContinent(c.id);
    if (t >= nextDecision && opts.advised) { nextDecision = t + profile.decisionSeconds; follow(game); }
    else if (t >= nextDecision) {
      nextDecision = t + profile.decisionSeconds;
      // Bois coupé à la main, chute des arbres comprise : il passe par la scie comme celui de l'équipe.
      decide(game, game.woodPerHit(zone) * profile.tapsPerSecond * (early ? profile.activeEarly : profile.activeLate) * 1.5);
    }
    if (game.canPrestige()) {
      if (out.firstPrestige === null) { out.firstPrestige = t; log(`prestige possible (${game.pendingSeeds()} graines)`); }
      if (opts.prestige && prestiges < (opts.maxPrestiges ?? Infinity) && game.pendingSeeds() >= Math.max(12, s.seedsTotal * 0.8)) {
        const seeds = game.prestige();
        prestiges++;
        log(`PRESTIGE ${prestiges} : +${seeds} graines, total ${game.state.seedsTotal}`);
        for (const id of ['amis', 'outils', 'reputation', 'memoire', 'carte'] as const) while (game.buyPerk(id));
      }
    }
  }
  return out;
}

/** Débarque sur un autre continent avec ce qu'un joueur a d'habitude à ce moment-là : trois forêts replantées et leurs graines. */
export function landOn(id: ContinentId, seeds = 48, seed = 1): Game {
  const game = new Game(createState(0), mulberry32(seed)), s = game.state;
  s.coins = CONTINENTS.find((c) => c.id === id)!.entry;
  s.seeds = s.seedsTotal = seeds;
  s.stats.prestiges = 3;
  s.stats.playSeconds = 2 * 3600;
  game.openContinent(id);
  return game;
}

/** Achète ce que le bouton Conseil montre, tant que la caisse suit. */
function follow(game: Game): void {
  if (game.state.producers.apprenti === 0 && game.state.stats.prestiges === 0 && !game.buyProducer('apprenti')) return;
  for (let i = 0; i < 12; i++) {
    const best = rankPurchases(game.state, game.income)[0];
    // Un palier visé s'achète une unité après l'autre : le conseil montre la ligne, pas la quantité.
    if (!best || !buyAdvice(game, best)) return;
  }
}
export function buyAdvice(game: Game, a: Advice): boolean {
  switch (a.kind) {
    case 'producer': return game.buyProducer(a.id as ProducerId);
    case 'operator': return game.hireOperator(a.id as StationId);
    case 'foreman': return game.hireForeman(a.id as Stage);
    case 'axe': return game.buyAxe();
    case 'upgrade': return game.buyUpgrade(a.id);
    case 'zone': return game.buyZone(a.id as Game['state']['zone']);
    case 'nursery': return game.buyNursery();
    case 'workshop': return game.buyWorkshop(a.id as WorkshopId);
  }
}
/** Pièces gagnées sur un continent, où qu'on soit. */
export const earnedOn = (game: Game, id: ContinentId): number => (game.state.continent === id ? game.state.run.coins : game.state.lands[id]?.run.coins ?? 0);

function decide(game: Game, byHand: number): void {
  // Le premier objectif paie l'apprenti : tout le monde commence par lui.
  if (game.state.producers.apprenti === 0 && game.state.stats.prestiges === 0 && !game.buyProducer('apprenti')) return;
  for (let i = 0; i < 12; i++) {
    const s = game.state;
    const options = listOptions(game, byHand);
    options.sort((a, b) => b.score - a.score);
    const best = options[0];
    if (!best) return;
    if (best.cost <= s.coins) { best.buy(); continue; }
    // Trop cher : prend un achat bon marché seulement s'il ne retarde presque pas l'objectif.
    const cheap = options.find((o) => o.cost <= s.coins && o.cost < best.cost * 0.12);
    if (!cheap) return;
    cheap.buy();
  }
}

function listOptions(game: Game, byHand: number): Option[] {
  const s = game.state, r = { ...game.rates, wood: game.rates.wood + byHand };
  const price = woodWorth(r);
  const tapIncome = byHand * price;
  const income = Math.max(steadyIncome(r), tapIncome * 0.5);
  const options: Option[] = [];
  const add = (label: string, cost: number, gain: number, buy: () => boolean) => {
    if (cost > income * 1200 + s.coins) return;
    options.push({ label, cost, score: gain / (cost + income * 4), buy });
  };
  const slow: Stage | null = bottleneck(r);

  for (const o of localTo(s, OPERATORS)) if (!s.operators[o.id]) add(`opérateur ${o.id}`, operatorCost(s, o.id), r.wood * price * 0.7, () => game.hireOperator(o.id));
  for (const f of localTo(s, FOREMEN)) if (!s.foremen[f.stage].hired) add(`contremaître ${f.stage}`, foremanCost(s, f.stage), income * 0.05, () => game.hireForeman(f.stage));
  for (const p of localTo(s, PRODUCERS)) {
    if ((p.id === 'scierie' || p.id === 'etuve' || p.id === 'camion') && !s.operators[p.id]) continue;
    const n = s.producers[p.id];
    const cost = producerCost(s, p.id);
    const unit = n > 0 ? (r.producers[p.id] / n) * (milestoneMultiplier(n + 1) / milestoneMultiplier(n))
      + (r.producers[p.id] * (milestoneMultiplier(n + 1) / milestoneMultiplier(n) - 1)) : p.rate * r.global;
    let value: number;
    if (p.stage === 'bois') value = unit * price * (slow === 'bois' || slow === null ? 1 : 0.35);
    else if (p.stage === 'planches') value = r.wood > 0 ? Math.min(unit, r.wood) * price * (slow === 'planches' ? 1.3 : 0.08) : 0;
    else if (p.stage === 'sechage') value = r.saw > 0 ? Math.min(unit, r.wood * r.plankYield) * r.salePrice * (slow === 'sechage' ? 1.3 : 0.08) : 0;
    else value = r.saw > 0 ? Math.min(unit, r.wood * r.plankYield) * r.salePrice * (slow === 'vente' ? 1.3 : 0.08) : 0;
    add(p.id, cost, value, () => game.buyProducer(p.id));
  }
  const axe = AXES[s.axe + 1];
  if (axe) add('hache', axeCost(s)!, tapIncome * (axe.power / AXES[s.axe]!.power - 1), () => game.buyAxe());
  const zone = nextZone(s);
  if (zone) add(zone.id, zoneCost(s, zone.id), income * (zone.production - 1) + tapIncome, () => game.buyZone(zone.id));
  for (const d of WORKSHOPS) {
    const cost = workshopCost(s, d.id);
    if (cost !== null && game.canOpen(d.id)) add(d.id, cost, (income * workshopGain(d, 1) * r.plankYield * r.plankPrice) / price, () => game.buyWorkshop(d.id));
  }
  add('pépinière', nurseryCost(s), income * 0.06, () => game.buyNursery());
  for (const u of localTo(s, UPGRADES)) {
    if (s.upgrades.includes(u.id) || !isMet(s, u.requires)) continue;
    const e = u.effect;
    let gain = income * 0.04;
    if (e.type === 'tap') gain = tapIncome * (e.mult - 1);
    if (e.type === 'tapShare') gain = r.wood * e.add * price * 1.5;
    if (e.type === 'production' || e.type === 'yield' || e.type === 'price') gain = income * (e.mult - 1);
    if (e.type === 'producer') {
      const stage = producerDef(e.id).stage;
      const share = stage === 'bois' ? r.producers[e.id] / r.wood : 1;
      gain = income * (e.mult - 1) * share * (stage === 'bois' || stage === slow ? 1 : 0.15);
    }
    add(u.id, upgradeCost(s, u), gain, () => game.buyUpgrade(u.id));
  }
  return options;
}
