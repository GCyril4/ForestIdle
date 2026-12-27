import { describe, expect, it } from 'vitest';
import { landOn, mulberry32, play, PROFILES } from '../../sim/player';
import { ACHIEVEMENTS, CLIENTS, GOALS, ORDERS, RUSH, SNOW_GOALS, WORKSHOPS } from '../../src/config/balance';
import { advise, rankPurchases } from '../../src/core/advice';
import { computeRates, foremanCost, producerCost } from '../../src/core/economy';
import { Game } from '../../src/core/game';
import { drawOffers, roundAmount } from '../../src/core/orders';
import { createState } from '../../src/core/state';

const run = (g: Game, seconds: number) => { for (let i = 0; i < seconds * 10; i++) g.tick(0.1); };
/** Village automatique : quatre étapes équilibrées et deux ateliers. */
function village(seed = 1): Game {
  const g = new Game(createState(0), mulberry32(seed));
  g.state.operators = { scierie: true, etuve: true, camion: true };
  Object.assign(g.state.producers, { apprenti: 30, scierie: 15, camion: 15 });
  g.invalidate();
  return g;
}

describe('commandes', () => {
  it('attendent deux camions, puis proposent un client par taille', () => {
    const g = village();
    g.state.producers.camion = 1;
    run(g, 5);
    expect(g.state.orders.offers).toEqual([]);
    g.state.producers.camion = 15;
    g.invalidate();
    run(g, 1);
    const { offers } = g.state.orders;
    expect(offers.map((o) => o.size)).toEqual(ORDERS.sizes.map((_, i) => i));
    expect(new Set(offers.map((o) => o.client)).size).toBe(offers.length);
    expect(offers[2]!.amount).toBeGreaterThan(offers[0]!.amount);
    for (const o of offers) expect(o.product).toBe('planches');
  });
  it('ne demandent que ce que le village sait fabriquer, et font travailler les ateliers', () => {
    const g = village();
    g.state.workshops.palettes = 3;
    g.state.workshops.ecorce = 2;
    const seen = new Set<string>(), rng = mulberry32(7);
    for (let i = 0; i < 200; i++) for (const o of drawOffers(g.state, computeRates(g.state), rng)) { seen.add(o.product); expect(o.amount).toBeGreaterThan(0); expect(o.reward.value).toBeGreaterThan(0); expect(o.reward.type).not.toBe('seeds'); }
    expect([...seen].sort()).toEqual(['ecorce', 'palettes', 'planches']);
  });
  it('avancent toutes seules et se livrent dans le temps annoncé', () => {
    const g = village();
    run(g, 120);
    const ready: string[] = [];
    g.on('orderReady', (e) => ready.push(e.order.client));
    expect(g.acceptOrder(1)).toBe(true);
    const order = g.state.orders.active!, coins = () => g.state.stats.coinsAllTime;
    expect(g.payOrder()).toBe(false);
    run(g, ORDERS.sizes[1]!.seconds * 1.35);
    expect(ready).toEqual([order.client]);
    expect(order.done).toBe(order.amount);
    const before = coins();
    order.reward = { type: 'coins', value: 1234 };
    expect(g.payOrder()).toBe(true);
    expect(coins() - before).toBe(1234);
    expect(g.payOrder()).toBe(false);
    expect(g.state).toMatchObject({ orders: { active: null, offers: [] }, made: { orders: 1 }, stats: { orders: 1 } });
    run(g, ORDERS.pause + 1);
    expect(g.state.orders.offers).toHaveLength(3);
  });
  it('comptent aussi un camion envoyé à la main', () => {
    const g = new Game(createState(0), () => 0.99);
    g.state.orders.active = { client: 'port', product: 'planches', size: 0, amount: 8, done: 0, reward: { type: 'coins', value: 1 } };
    g.state.planks = 5;
    g.work('camion');
    expect(g.state.orders.active.done).toBe(5);
  });
  it('changer d\'avis ne coûte rien et ne change pas les offres', () => {
    const g = village();
    run(g, 1);
    const before = g.state.orders.offers.map((o) => o.client).sort();
    g.acceptOrder(0);
    run(g, 5);
    g.acceptOrder(0);
    expect(g.state.orders.offers).toHaveLength(2);
    g.dropOrder();
    expect(g.state.orders.offers.map((o) => o.client).sort()).toEqual(before);
    expect(g.state.orders.offers.every((o) => o.done === 0)).toBe(true);
  });
  it('les primes en graines et en montgolfière arrivent bien', () => {
    const g = village();
    const pay = (type: 'boost' | 'seeds', value: number) => { g.state.orders.active = { client: 'port', product: 'planches', size: 0, amount: 1, done: 1, reward: { type, value } }; g.payOrder(); };
    pay('seeds', 3);
    expect(g.state).toMatchObject({ seeds: 3, seedsTotal: 3 });
    pay('boost', 40);
    expect(g.state.boosts.boost).toBe(40);
  });
  it('chaque atelier a au moins deux clients', () => {
    for (const w of WORKSHOPS) expect(CLIENTS.filter((c) => c.wants.includes(w.id)).length, w.id).toBeGreaterThanOrEqual(2);
    expect([1.2, 9.6, 517, 12_345].map(roundAmount)).toEqual([1, 10, 520, 12_000]);
  });
});

describe('contremaîtres', () => {
  it('s\'embauchent une fois, accélèrent leur étape, puis se reposent', () => {
    const g = village();
    // Succès déjà tous gagnés : la production ne bouge que par le contremaître.
    g.state.achievements = ACHIEVEMENTS.map((a) => a.id);
    expect(g.rush('bois')).toBe(false);
    g.state.coins = foremanCost(g.state, 'bois');
    expect(g.hireForeman('bois')).toBe(true);
    expect(g.hireForeman('bois')).toBe(false);
    const { wood, saw, woodCap } = g.rates;
    expect(g.rush('bois')).toBe(true);
    expect(g.rates).toMatchObject({ saw, woodCap });
    expect(g.rates.wood).toBeCloseTo(wood * RUSH.multiplier);
    expect(g.rush('bois')).toBe(false);
    run(g, RUSH.seconds + 0.2);
    expect(g.rates.wood).toBeCloseTo(wood);
    expect(g.canRush('bois')).toBe(false);
    run(g, RUSH.rest);
    expect(g.canRush('bois')).toBe(true);
  });
  it('un coup de collier de la scierie n\'agrandit pas les stocks', () => {
    const g = village(), { woodCap } = g.rates;
    g.state.foremen.planches.hired = true;
    g.rush('planches');
    expect(g.rates.woodCap).toBe(woodCap);
  });
  it('se reposent aussi pendant une absence', () => {
    const g = village();
    g.state.foremen.vente = { hired: true, left: 30, rest: RUSH.rest };
    g.invalidate();
    g.catchUp(3600);
    expect(g.canRush('vente')).toBe(true);
  });
});

describe('conseil', () => {
  it('montre l\'étape qui freine', () => {
    const g = village();
    g.state.axe = 5;
    g.state.upgrades = ['pierre'];
    Object.assign(g.state.producers, { apprenti: 60, scierie: 2, camion: 30 });
    g.invalidate();
    g.state.coins = producerCost(g.state, 'scierie', 8);
    expect(advise(g.state, 100)).toMatchObject({ kind: 'producer', id: 'scierie' });
    Object.assign(g.state.producers, { scierie: 40, camion: 1 });
    expect(advise(g.state, 100)).toMatchObject({ kind: 'producer', id: 'camion' });
  });
  it('ne propose que des achats possibles, du plus vite rentable au plus lent', () => {
    for (const g of [village(), landOn('enneige')]) {
      const list = rankPurchases(g.state, 50);
      expect(list.length).toBeGreaterThan(3);
      for (const a of list) { expect(a.gain).toBeGreaterThan(0); expect(a.cost).toBeGreaterThan(0); }
      const time = list.map((a) => a.wait + a.payback);
      expect(time).toEqual([...time].sort((a, b) => a - b));
      expect(list.some((a) => a.id === 'etuve' || a.id === 'poele')).toBe(false);
    }
  });
  it('le suivre toujours ne va pas moins vite que le joueur simulé', () => {
    const alone = play(PROFILES[1]!, 62 * 60), advised = play(PROFILES[1]!, 62 * 60, { advised: true });
    expect(advised.firstPrestige!).toBeLessThanOrEqual(alone.firstPrestige!);
  });
});

it('les objectifs ont des identifiants uniques sur tous les continents', () => {
  const ids = [...GOALS, ...SNOW_GOALS].map((g) => g.id);
  expect(new Set(ids).size).toBe(ids.length);
});
