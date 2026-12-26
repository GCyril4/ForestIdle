import {
  ACHIEVEMENTS, AXES, BONUS, CHOP, CRAFT, GOALS, OFFLINE, PERKS, PRESTIGE, ZONES,
  type AchievementDef, type BonusId, type GoalDef, type PerkId, type ProducerId, type ZoneId,
} from '../config/balance';
import {
  computeRates, isMet, nextZone, nurseryCost, perkCost, producerCost, rewardIncome, seedsFor,
  speciesOf, statValue, upgradeDef, zoneCost, type Rates,
} from './economy';
import { createState, emptyProducers, freshTrees, hitsFor, type GameState } from './state';

export type PurchaseKind = 'axe' | 'producer' | 'upgrade' | 'zone' | 'nursery' | 'perk';

export interface GameEvents {
  chop: { zone: ZoneId; tree: number; wood: number; crit: boolean; felled: boolean };
  tend: { zone: ZoneId; tree: number };
  grown: { zone: ZoneId; tree: number };
  saw: { wood: number; planks: number };
  sell: { planks: number; coins: number };
  buy: { kind: PurchaseKind; id: string; count: number };
  goal: { goal: GoalDef; coins: number };
  achievement: { achievement: AchievementDef };
  bonusSpawn: { id: BonusId };
  bonusEnd: { id: BonusId };
  bonusTaken: { id: BonusId; coins: number; duration: number };
  prestige: { seeds: number };
  reset: Record<string, never>;
}

export interface OfflineReport { seconds: number; counted: number; efficiency: number; wood: number; planks: number; coins: number }

type Handler<K extends keyof GameEvents> = (payload: GameEvents[K]) => void;

/**
 * Règles du jeu. Aucune dépendance au DOM ni au rendu : le hasard et l'heure
 * viennent de l'extérieur, ce qui rend le tout testable et simulable.
 */
export class Game {
  state: GameState;
  private cached: Rates | null = null;
  private handlers = new Map<keyof GameEvents, Set<Handler<never>>>();
  private slowTimer = 0;
  /** Pièces gagnées automatiquement par seconde, mesurées puis lissées. */
  income = 0;

  constructor(state?: GameState, private rng: () => number = Math.random) {
    this.state = state ?? createState(Date.now());
    if (this.state.bonusTimer <= 0 && !this.state.bonus) this.state.bonusTimer = BONUS.firstDelay;
  }

  on<K extends keyof GameEvents>(type: K, fn: Handler<K>): () => void {
    let set = this.handlers.get(type);
    if (!set) this.handlers.set(type, (set = new Set()));
    set.add(fn as Handler<never>);
    return () => set.delete(fn as Handler<never>);
  }

  private emit<K extends keyof GameEvents>(type: K, payload: GameEvents[K]): void {
    this.handlers.get(type)?.forEach((fn) => (fn as Handler<K>)(payload));
  }

  get rates(): Rates {
    return (this.cached ??= computeRates(this.state));
  }

  /** À appeler après toute modification directe de l'état. */
  invalidate(): void { this.cached = null; }

  load(state: GameState): void {
    this.state = state;
    this.invalidate();
    this.income = 0;
    this.emit('reset', {});
  }

  /* ------------------------------------------------------------- Temps */

  tick(dt: number): void {
    const s = this.state;
    if (!(dt > 0)) return;
    s.run.seconds += dt;
    s.stats.playSeconds += dt;

    const before = s.coins;
    this.produce(dt, 1);
    const rate = (s.coins - before) / dt;
    this.income += (rate - this.income) * Math.min(1, dt * 2);

    this.tickBoosts(dt);
    this.tickTrees(dt);
    this.tickBonus(dt);

    this.slowTimer -= dt;
    if (this.slowTimer <= 0) { this.slowTimer = 0.5; this.checkAchievements(); }
  }

  private produce(dt: number, efficiency: number): void {
    const s = this.state, r = this.rates;
    this.gainWood(r.wood * dt * efficiency);
    const sawn = Math.min(s.wood, r.saw * dt * efficiency);
    s.wood -= sawn;
    this.gainPlanks(sawn * r.plankYield);
    const sold = Math.min(s.planks, r.sell * dt * efficiency);
    s.planks -= sold;
    this.gainCoins(sold * r.plankPrice);
  }

  private gainWood(n: number): void { this.state.wood += n; this.state.stats.woodAllTime += n; }
  private gainPlanks(n: number): void { this.state.planks += n; this.state.stats.planksAllTime += n; }
  private gainCoins(n: number): void {
    this.state.coins += n; this.state.run.coins += n; this.state.stats.coinsAllTime += n;
  }

  private tickBoosts(dt: number): void {
    const b = this.state.boosts;
    if (b.frenzy > 0) { b.frenzy = Math.max(0, b.frenzy - dt); if (b.frenzy === 0) this.invalidate(); }
    if (b.boost > 0) { b.boost = Math.max(0, b.boost - dt); if (b.boost === 0) this.invalidate(); }
  }

  private tickTrees(dt: number): void {
    const s = this.state;
    for (const zone of s.zones) this.growZone(zone, (dt * this.rates.regrowth) / speciesOf(zone).regrow);
  }

  private growZone(zone: ZoneId, amount: number): void {
    const trees = this.state.trees[zone];
    for (let i = 0; i < trees.length; i++) {
      const t = trees[i]!;
      if (t.growth >= 1) continue;
      this.growTree(zone, i, amount);
    }
  }

  private growTree(zone: ZoneId, index: number, amount: number): void {
    const t = this.state.trees[zone][index]!;
    t.growth = Math.min(1, t.growth + amount);
    if (t.growth >= 1) {
      t.hp = hitsFor(zone, this.state.axe);
      this.emit('grown', { zone, tree: index });
    }
  }

  private tickBonus(dt: number): void {
    const s = this.state;
    if (s.bonus) {
      s.bonus.left -= dt;
      if (s.bonus.left <= 0) {
        const { id } = s.bonus;
        s.bonus = null;
        this.scheduleBonus();
        this.emit('bonusEnd', { id });
      }
      return;
    }
    s.bonusTimer -= dt;
    if (s.bonusTimer <= 0) this.spawnBonus();
  }

  private scheduleBonus(): void {
    const { minDelay, maxDelay } = BONUS;
    this.state.bonusTimer = (minDelay + this.rng() * (maxDelay - minDelay)) / this.rates.bonusRate;
  }

  spawnBonus(force?: BonusId): void {
    const entries = Object.entries(BONUS.weights) as [BonusId, number][];
    let roll = this.rng() * entries.reduce((a, [, w]) => a + w, 0);
    let id = force ?? entries[0]![0];
    if (!force) for (const [k, w] of entries) { roll -= w; if (roll < 0) { id = k; break; } }
    this.state.bonus = { id, left: BONUS.lifetime };
    this.emit('bonusSpawn', { id });
  }

  takeBonus(): boolean {
    const s = this.state;
    if (!s.bonus) return false;
    const { id } = s.bonus;
    s.bonus = null;
    s.stats.bonuses++;
    let coins = 0, duration = 0;
    const r = this.rates;
    if (id === 'ecureuil') {
      const tapValue = this.woodPerHit(this.bestZone()) * r.plankYield * r.plankPrice;
      coins = Math.ceil(Math.max(rewardIncome(r) * BONUS.squirrelSeconds, tapValue * BONUS.squirrelHits));
      this.gainCoins(coins);
    } else if (id === 'champignon') {
      duration = s.boosts.frenzy = BONUS.frenzyDuration * r.bonusDuration;
    } else {
      duration = s.boosts.boost = BONUS.boostDuration * r.bonusDuration;
    }
    this.scheduleBonus();
    this.invalidate();
    this.emit('bonusTaken', { id, coins, duration });
    return true;
  }

  /* -------------------------------------------------------- Actions tactiles */

  bestZone(): ZoneId { return this.state.zones[this.state.zones.length - 1]!; }

  /** Bois donné par un coup normal dans une zone. */
  woodPerHit(zone: ZoneId): number { return this.rates.tap * speciesOf(zone).wood; }

  /** Touche un emplacement : coupe un arbre adulte, soigne une pousse. */
  hit(zone: ZoneId, index: number): void {
    const s = this.state;
    const t = s.trees[zone]?.[index];
    if (!t || !s.zones.includes(zone)) return;
    s.stats.taps++;
    if (t.growth < 1) {
      s.stats.treesTended++;
      this.emit('tend', { zone, tree: index });
      this.growTree(zone, index, this.rates.tendSeconds / speciesOf(zone).regrow);
      return;
    }
    const crit = this.rng() < this.rates.critChance;
    t.hp -= crit ? 2 : 1;
    let wood = this.woodPerHit(zone) * (crit ? CHOP.critMultiplier : 1);
    const felled = t.hp <= 0;
    if (felled) {
      wood += this.woodPerHit(zone) * CHOP.fallBonusHits;
      t.growth = 0;
      t.hp = 0;
      s.stats.treesFelled++;
    }
    if (crit) s.stats.crits++;
    this.gainWood(wood);
    this.emit('chop', { zone, tree: index, wood, crit, felled });
  }

  /** Volume traité par un appui sur Scier. */
  sawBatch(): number {
    const cap = Math.max(this.woodPerHit(this.bestZone()) * CRAFT.manualHits, this.rates.saw * CRAFT.manualSeconds);
    return Math.min(this.state.wood, Math.ceil(cap));
  }

  /** Volume traité par un appui sur Vendre. */
  sellBatch(): number {
    const r = this.rates;
    const cap = Math.max(this.woodPerHit(this.bestZone()) * CRAFT.manualHits * r.plankYield, r.sell * CRAFT.manualSeconds);
    return Math.min(this.state.planks, Math.ceil(cap));
  }

  saw(): number {
    const wood = this.sawBatch();
    if (wood < 1) return 0;
    this.state.wood -= wood;
    const planks = wood * this.rates.plankYield;
    this.gainPlanks(planks);
    this.emit('saw', { wood, planks });
    return planks;
  }

  sell(): number {
    const planks = this.sellBatch();
    if (planks < 1) return 0;
    this.state.planks -= planks;
    const coins = planks * this.rates.plankPrice;
    this.gainCoins(coins);
    this.emit('sell', { planks, coins });
    return coins;
  }

  /* ---------------------------------------------------------------- Achats */

  private pay(cost: number): boolean {
    if (this.state.coins < cost) return false;
    this.state.coins -= cost;
    return true;
  }

  private bought(kind: PurchaseKind, id: string, count = 1): true {
    this.invalidate();
    this.emit('buy', { kind, id, count });
    this.checkAchievements();
    return true;
  }

  buyAxe(): boolean {
    const next = AXES[this.state.axe + 1];
    if (!next || !this.pay(next.cost)) return false;
    this.state.axe++;
    return this.bought('axe', String(this.state.axe));
  }

  buyProducer(id: ProducerId, amount = 1): boolean {
    if (amount < 1) return false;
    const owned = this.state.producers[id];
    if (!this.pay(producerCost(id, owned, amount))) return false;
    this.state.producers[id] = owned + amount;
    return this.bought('producer', id, amount);
  }

  buyUpgrade(id: string): boolean {
    const u = upgradeDef(id);
    if (!u || this.state.upgrades.includes(id) || !isMet(this.state, u.requires) || !this.pay(u.cost)) return false;
    this.state.upgrades.push(id);
    return this.bought('upgrade', id);
  }

  buyZone(id: ZoneId): boolean {
    if (nextZone(this.state)?.id !== id || !this.pay(zoneCost(this.state, id))) return false;
    this.state.zones.push(id);
    this.state.zone = id;
    return this.bought('zone', id);
  }

  buyNursery(): boolean {
    if (!this.pay(nurseryCost(this.state.nursery))) return false;
    this.state.nursery++;
    return this.bought('nursery', String(this.state.nursery));
  }

  buyPerk(id: PerkId): boolean {
    const s = this.state, cost = perkCost(s, id);
    if (cost === null || s.seeds < cost) return false;
    s.seeds -= cost;
    s.perks[id]++;
    if (id === 'amis') this.giveFriends(1);
    if (id === 'outils') s.axe = Math.max(s.axe, Math.min(AXES.length - 1, s.perks.outils));
    return this.bought('perk', id);
  }

  private giveFriends(levels: number): void {
    const value = PERKS.find((p) => p.id === 'amis')!.value;
    this.state.producers.apprenti += value * levels;
    this.state.producers.scierie += levels;
  }

  selectZone(id: ZoneId): void {
    if (this.state.zones.includes(id)) this.state.zone = id;
  }

  /* -------------------------------------------------------------- Prestige */

  pendingSeeds(): number { return seedsFor(this.state.run.coins); }
  canPrestige(): boolean { return this.pendingSeeds() >= PRESTIGE.minSeeds; }

  prestige(): number {
    if (!this.canPrestige()) return 0;
    const s = this.state, seeds = this.pendingSeeds();
    s.seeds += seeds;
    s.seedsTotal += seeds;
    s.stats.prestiges++;
    s.coins = s.wood = s.planks = 0;
    s.axe = Math.min(AXES.length - 1, s.perks.outils);
    s.producers = emptyProducers();
    s.upgrades = [];
    s.zones = [ZONES[0]!.id];
    s.zone = ZONES[0]!.id;
    s.nursery = 0;
    s.trees = freshTrees(s.axe);
    s.run = { coins: 0, seconds: 0 };
    s.boosts = { frenzy: 0, boost: 0 };
    s.bonus = null;
    s.bonusTimer = BONUS.firstDelay;
    this.giveFriends(s.perks.amis);
    this.income = 0;
    this.invalidate();
    this.checkAchievements();
    this.emit('prestige', { seeds });
    return seeds;
  }

  /* --------------------------------------------------- Objectifs et succès */

  currentGoal(): GoalDef | null { return GOALS[this.state.goal] ?? null; }

  goalProgress(): number {
    const g = this.currentGoal();
    return g ? Math.min(1, statValue(this.state, g.stat) / g.target) : 1;
  }

  goalReward(g: GoalDef): number {
    return Math.ceil(Math.max(g.coins, g.seconds * rewardIncome(this.rates)));
  }

  claimGoal(): boolean {
    const g = this.currentGoal();
    if (!g || this.goalProgress() < 1) return false;
    const coins = this.goalReward(g);
    this.state.goal++;
    this.gainCoins(coins);
    this.emit('goal', { goal: g, coins });
    return true;
  }

  private checkAchievements(): void {
    const s = this.state;
    for (const a of ACHIEVEMENTS) {
      if (s.achievements.includes(a.id) || statValue(s, a.stat) < a.target) continue;
      s.achievements.push(a.id);
      this.invalidate();
      this.emit('achievement', { achievement: a });
    }
  }

  /* ------------------------------------------------------------ Hors ligne */

  /** Rattrape une absence. Renvoie un bilan si elle mérite un écran de retour. */
  catchUp(elapsed: number): OfflineReport | null {
    if (!(elapsed > 0.5)) return null;
    if (elapsed <= OFFLINE.graceSeconds) {
      for (let left = elapsed; left > 0; left -= 0.5) this.tick(Math.min(0.5, left));
      return null;
    }
    const s = this.state;
    const counted = Math.min(elapsed, OFFLINE.capSeconds);
    s.boosts = { frenzy: 0, boost: 0 };
    s.bonus = null;
    if (s.bonusTimer <= 0) this.scheduleBonus();
    this.invalidate();
    const efficiency = this.rates.offline;
    const before = { wood: s.wood, planks: s.planks, coins: s.coins };
    for (let i = 0; i < OFFLINE.steps; i++) this.produce(counted / OFFLINE.steps, efficiency);
    this.tickTrees(counted);
    this.checkAchievements();
    return {
      seconds: elapsed, counted, efficiency,
      wood: s.wood - before.wood, planks: s.planks - before.planks, coins: s.coins - before.coins,
    };
  }
}
