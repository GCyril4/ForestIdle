import { describe, expect, it } from 'vitest';
import { ACHIEVEMENT_BONUS, AXES, BONUS, CHOP, CRAFT, OFFLINE, PRESTIGE, SPECIES } from '../../src/config/balance';
import { coinsForSeeds, computeRates, producerCost } from '../../src/core/economy';
import { Game } from '../../src/core/game';
import { createState } from '../../src/core/state';

/** rng à 0.99 : jamais de coup parfait. */
const newGame = (rng = () => 0.99) => new Game(createState(0), rng);

describe('couper', () => {
  it('donne du bois à chaque coup, abat puis fait repousser', () => {
    const g = newGame();
    const felled: number[] = [];
    g.on('chop', (e) => { if (e.felled) felled.push(e.tree); });
    const hits = SPECIES.bouleau.hits;
    for (let i = 0; i < hits - 1; i++) g.hit('clairiere', 0);
    expect(g.state.wood).toBe(hits - 1);
    expect(felled).toEqual([]);
    g.hit('clairiere', 0);
    expect(felled).toEqual([0]);
    expect(g.state.wood).toBe(hits + CHOP.fallBonusHits);
    expect(g.state.trees.clairiere[0]!.growth).toBe(0);
    let grown = 0;
    g.on('grown', () => grown++);
    for (let i = 0; i < SPECIES.bouleau.regrow * 10 + 5; i++) g.tick(0.1);
    expect(grown).toBe(1);
    expect(g.state.trees.clairiere[0]!.hp).toBe(hits);
  });
  it('soigner une pousse accélère la repousse sans donner de bois', () => {
    const g = newGame();
    g.state.trees.clairiere[0] = { hp: 0, growth: 0.1 };
    g.hit('clairiere', 0);
    expect(g.state.wood).toBe(0);
    expect(g.state.trees.clairiere[0]!.growth).toBeCloseTo(0.1 + CHOP.tendSeconds / SPECIES.bouleau.regrow);
  });
  it('la pépinière accélère la repousse', () => {
    const slow = newGame(), fast = newGame();
    fast.state.nursery = 10;
    fast.invalidate();
    for (const g of [slow, fast]) { g.state.trees.clairiere[0] = { hp: 0, growth: 0 }; g.tick(1); }
    expect(fast.state.trees.clairiere[0]!.growth).toBeGreaterThan(slow.state.trees.clairiere[0]!.growth * 2);
  });
  it('ignore les zones verrouillées et les indices inconnus', () => {
    const g = newGame();
    g.hit('sequoias', 0);
    g.hit('clairiere', 99);
    expect(g.state.stats.taps).toBe(0);
  });
  it('un coup parfait rapporte plus', () => {
    const g = newGame(() => 0);
    g.hit('clairiere', 0);
    expect(g.state.wood).toBe(CHOP.critMultiplier);
  });
});

describe('scier et vendre', () => {
  it('transforme le bois en pièces', () => {
    const g = newGame();
    g.state.wood = 10;
    expect(g.saw()).toBe(10 * CRAFT.plankYield);
    expect(g.sell()).toBe(10 * CRAFT.plankYield * CRAFT.plankPrice);
    expect(g.state).toMatchObject({ wood: 0, planks: 0, coins: 20 });
    expect(g.saw()).toBe(0);
    expect(g.sell()).toBe(0);
  });
  it('la chaîne automatique conserve la matière', () => {
    const g = newGame();
    Object.assign(g.state.producers, { apprenti: 8, scierie: 3, camion: 2 });
    g.invalidate();
    for (let i = 0; i < 600; i++) g.tick(0.1);
    const { stats, wood, planks } = g.state;
    expect(stats.planksAllTime).toBeCloseTo(stats.woodAllTime - wood, 5);
    expect(stats.coinsAllTime).toBeCloseTo((stats.planksAllTime - planks) * CRAFT.plankPrice, 5);
    expect(stats.coinsAllTime).toBeGreaterThan(0);
  });
});

describe('achats', () => {
  it('refuse sans argent et débite le bon prix', () => {
    const g = newGame();
    expect(g.buyAxe()).toBe(false);
    expect(g.buyProducer('apprenti')).toBe(false);
    g.state.coins = 1000;
    expect(g.buyProducer('apprenti', 3)).toBe(true);
    expect(g.state.coins).toBe(1000 - producerCost('apprenti', 0, 3));
    expect(g.buyAxe()).toBe(true);
    expect(g.woodPerHit('clairiere')).toBe(AXES[1]!.power);
  });
  it('une amélioration exige sa condition et ne se rachète pas', () => {
    const g = newGame();
    g.state.coins = 1e9;
    expect(g.buyUpgrade('pierre')).toBe(false);
    g.buyAxe();
    expect(g.buyUpgrade('pierre')).toBe(true);
    expect(g.buyUpgrade('pierre')).toBe(false);
    expect(g.buyUpgrade('inconnue')).toBe(false);
  });
  it('les zones se débloquent dans l\'ordre', () => {
    const g = newGame();
    g.state.coins = 1e15;
    expect(g.buyZone('chenaie')).toBe(false);
    expect(g.buyZone('sapiniere')).toBe(true);
    expect(g.state.zone).toBe('sapiniere');
    expect(g.buyZone('chenaie')).toBe(true);
  });
});

describe('bonus', () => {
  it('apparaît, puis disparaît si on ne le touche pas', () => {
    const g = newGame();
    const log: string[] = [];
    g.on('bonusSpawn', () => log.push('spawn'));
    g.on('bonusEnd', () => log.push('end'));
    for (let i = 0; i < (BONUS.firstDelay + BONUS.lifetime + 1) * 10; i++) g.tick(0.1);
    expect(log).toEqual(['spawn', 'end']);
    expect(g.takeBonus()).toBe(false);
  });
  it('chaque bonus a son effet', () => {
    const g = newGame();
    g.spawnBonus('ecureuil');
    g.takeBonus();
    expect(g.state.coins).toBeGreaterThan(0);
    const tap = g.rates.tap;
    g.spawnBonus('champignon');
    g.takeBonus();
    expect(g.rates.tap).toBe(tap * BONUS.frenzyMultiplier);
    g.state.producers.apprenti = 1;
    g.invalidate();
    const wood = g.rates.wood;
    g.spawnBonus('montgolfiere');
    g.takeBonus();
    expect(g.rates.wood).toBeCloseTo(wood * BONUS.boostMultiplier);
    for (let i = 0; i < 400; i++) g.tick(0.1);
    // Le succès « Bien vu ! » a été gagné entre-temps.
    expect(g.rates.wood).toBeCloseTo(wood * (1 + ACHIEVEMENT_BONUS));
  });
});

describe('hors ligne', () => {
  const automated = () => {
    const g = newGame();
    Object.assign(g.state.producers, { apprenti: 5, scierie: 2, camion: 2 });
    g.invalidate();
    return g;
  };
  it('applique le rendement et le plafond de 8 h', () => {
    const g = automated(), h = automated();
    const eight = g.catchUp(8 * 3600)!, day = h.catchUp(24 * 3600)!;
    expect(OFFLINE.capSeconds).toBe(8 * 3600);
    expect(day.coins).toBeCloseTo(eight.coins, 3);
    expect(day.counted).toBe(8 * 3600);
    const r = computeRates(createState(0));
    expect(eight.efficiency).toBe(r.offline);
    expect(eight.coins).toBeGreaterThan(0);
  });
  it('une courte absence compte à plein, sans écran', () => {
    const g = automated();
    expect(g.catchUp(30)).toBeNull();
    expect(g.state.stats.playSeconds).toBeCloseTo(30);
    expect(g.state.coins).toBeGreaterThan(0);
  });
  it('ignore une horloge qui recule', () => {
    const g = automated();
    expect(g.catchUp(-5000)).toBeNull();
    expect(g.state.coins).toBe(0);
  });
});

describe('prestige', () => {
  it('est refusé trop tôt', () => {
    expect(newGame().prestige()).toBe(0);
  });
  it('remet la partie à zéro et garde le permanent', () => {
    const g = newGame();
    const s = g.state;
    s.run.coins = coinsForSeeds(PRESTIGE.minSeeds) * 1.01;
    Object.assign(s.producers, { apprenti: 50 });
    s.coins = 1e9; s.axe = 4; s.upgrades = ['pierre']; s.zones = ['clairiere', 'sapiniere']; s.nursery = 5;
    s.achievements = ['taps1'];
    g.invalidate();
    expect(g.prestige()).toBe(PRESTIGE.minSeeds);
    expect(s).toMatchObject({ coins: 0, axe: 0, upgrades: [], zones: ['clairiere'], nursery: 0, seeds: PRESTIGE.minSeeds, seedsTotal: PRESTIGE.minSeeds });
    expect(s.producers.apprenti).toBe(0);
    expect(s.achievements).toContain('taps1');
    expect(s.achievements).toContain('pres1');
  });
  it('l\'héritage se paie en graines sans réduire le bonus', () => {
    const g = newGame();
    g.state.seeds = g.state.seedsTotal = 10;
    g.invalidate();
    const tap = g.rates.tap;
    expect(g.buyPerk('amis')).toBe(true);
    expect(g.state.producers.apprenti).toBe(5);
    expect(g.state.seeds).toBe(5);
    expect(g.rates.tap).toBe(tap);
    expect(g.buyPerk('carte')).toBe(false);
  });
});

describe('objectifs et succès', () => {
  it('un objectif atteint se réclame une fois', () => {
    const g = newGame();
    expect(g.claimGoal()).toBe(false);
    for (let i = 0; i < 5; i++) g.hit('clairiere', 0);
    expect(g.claimGoal()).toBe(true);
    expect(g.state.goal).toBe(1);
    expect(g.claimGoal()).toBe(false);
  });
  it('un succès donne un bonus permanent, une seule fois', () => {
    const g = newGame();
    let n = 0;
    g.on('achievement', () => n++);
    g.state.stats.taps = 100;
    for (let i = 0; i < 30; i++) g.tick(0.1);
    expect(n).toBe(1);
    expect(g.rates.global).toBeCloseTo(1.02);
  });
});
