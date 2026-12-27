import { describe, expect, it } from 'vitest';
import { ACHIEVEMENT_BONUS, ACHIEVEMENTS, AXES, BONUS, CHOP, CRAFT, GOALS, OFFLINE, PRESTIGE, SAWMILL_STAGES, SPECIES, STORAGE, WORKSHOP_MAX, WORKSHOPS } from '../../src/config/balance';
import { coinsForSeeds, computeRates, operatorDef, producerCost, steadyIncome, workshopCost, workshopDef, workshopGain } from '../../src/core/economy';
import { Game } from '../../src/core/game';
import { createState } from '../../src/core/state';

/** rng à 0.99 : jamais de coup parfait. */
const newGame = (rng = () => 0.99) => new Game(createState(0), rng);
/** Partie dont les deux postes ont leur opérateur. */
const automatic = () => { const g = newGame(); g.state.operators = { scierie: true, etuve: true, camion: true }; g.invalidate(); return g; };
const run = (g: Game, seconds: number) => { for (let i = 0; i < seconds * 10; i++) g.tick(0.1); return g.state.coins; };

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

describe('postes de travail', () => {
  it('à la main : la scie travaille quelques secondes, le camion paie au départ puis revient', () => {
    const g = newGame(), seen: string[] = [];
    g.on('start', (e) => seen.push(`${e.id} ${e.amount}`));
    g.on('saw', (e) => seen.push(`planches ${Math.round(e.planks)}`));
    g.on('sell', (e) => seen.push(`pièces ${Math.round(e.coins)}`));
    expect([g.work('scierie'), g.work('camion')]).toEqual([false, false]);
    g.state.wood = 10;
    expect(g.work('scierie')).toBe(true);
    expect(g.work('scierie')).toBe(false);
    run(g, CRAFT.sawSeconds / 2);
    expect(g.progress('scierie')).toBeCloseTo(0.5, 5);
    expect(g.state.wood).toBeCloseTo(5, 5);
    run(g, CRAFT.sawSeconds / 2 + 0.1);
    expect(g.progress('scierie')).toBeNull();
    expect(g.state.wood).toBeCloseTo(0, 6);
    expect(g.state.planks).toBeCloseTo(10 * CRAFT.plankYield, 6);
    expect(g.work('camion')).toBe(true);
    expect(g.state.coins).toBeCloseTo(10 * CRAFT.plankYield * CRAFT.plankPrice, 6);
    expect(g.state.planks).toBe(0);
    g.state.planks = 5;
    expect(g.work('camion')).toBe(false);
    run(g, CRAFT.tripSeconds + 0.1);
    expect(g.canWork('camion')).toBe(true);
    expect(seen).toEqual(['scierie 10', 'planches 10', 'pièces 20']);
  });
  it('sans opérateur, rien ne se scie ni ne se vend tout seul', () => {
    const g = newGame();
    Object.assign(g.state.producers, { apprenti: 5, scierie: 20, camion: 20 });
    g.invalidate();
    run(g, 60);
    expect(g.state).toMatchObject({ planks: 0, coins: 0 });
    expect(g.state.wood).toBeGreaterThan(0);
  });
  it('un opérateur se paie une fois et fait tourner son poste', () => {
    const g = newGame();
    expect(g.hireOperator('scierie')).toBe(false);
    g.state.coins = 1000;
    expect(g.hireOperator('scierie')).toBe(true);
    expect(g.state.coins).toBe(1000 - operatorDef('scierie').cost);
    expect(g.hireOperator('scierie')).toBe(false);
    g.state.wood = 40;
    expect(g.work('scierie')).toBe(false);
    run(g, 10);
    expect(g.state.wood).toBeCloseTo(0, 6);
    expect(g.state.planks).toBeCloseTo(40, 6);
    expect(g.hireOperator('camion')).toBe(true);
    const coins = g.state.coins;
    run(g, 10);
    expect(g.state.coins).toBeCloseTo(coins + 80, 6);
  });
  it('embaucher pendant un passage à la main ne perd ni ne crée de bois', () => {
    const g = newGame();
    g.state.coins = 1000;
    g.state.wood = 30;
    g.work('scierie');
    run(g, 1);
    g.hireOperator('scierie');
    run(g, 20);
    expect(g.state.wood).toBeCloseTo(0, 6);
    expect(g.state.planks).toBeCloseTo(30, 6);
    expect(g.state.stats.planksAllTime).toBeCloseTo(30, 6);
  });
  it('la chaîne automatique conserve la matière', () => {
    const g = automatic();
    Object.assign(g.state.producers, { apprenti: 8, scierie: 3, camion: 2 });
    g.invalidate();
    for (let i = 0; i < 600; i++) g.tick(0.1);
    const { stats, wood, planks } = g.state;
    expect(stats.planksAllTime).toBeCloseTo(stats.woodAllTime - wood, 5);
    expect(stats.coinsAllTime).toBeCloseTo((stats.planksAllTime - planks) * CRAFT.plankPrice, 5);
    expect(stats.coinsAllTime).toBeGreaterThan(0);
  });
});

describe('stocks', () => {
  it('le parc à bois plein n\'accepte plus rien, et le coup le signale', () => {
    const g = newGame();
    const cap = g.rates.woodCap;
    expect(cap).toBe(Math.floor((STORAGE.base + STORAGE.hits + g.rates.sawPower * STORAGE.seconds) * (1 + STORAGE.roomPerLevel)));
    g.state.wood = cap - 0.5;
    const seen: { wood: number; full: boolean }[] = [];
    g.on('chop', (e) => seen.push({ wood: e.wood, full: e.full }));
    g.hit('clairiere', 0);
    g.hit('clairiere', 0);
    expect(seen).toEqual([{ wood: 0.5, full: true }, { wood: 0, full: true }]);
    expect(g.state.wood).toBe(cap);
    expect(g.isFull('bois')).toBe(true);
    // L'arbre est quand même entamé : le geste n'est jamais ignoré.
    expect(g.state.trees.clairiere[0]!.hp).toBe(SPECIES.bouleau.hits - 2);
  });
  it('un stock de planches plein bloque le sciage, à la main comme en automatique', () => {
    const g = newGame();
    g.state.operators.scierie = true;
    Object.assign(g.state.producers, { apprenti: 50, scierie: 3 });
    g.invalidate();
    run(g, 400);
    expect(g.state.planks).toBeCloseTo(g.rates.plankCap, 6);
    expect(g.state.wood).toBeCloseTo(g.rates.woodCap, 6);
    expect(g.sawBatch()).toBeLessThan(1);
    expect(g.flow.sawn).toBeLessThan(0.01);
    g.state.operators.scierie = false;
    g.invalidate();
    expect(g.work('scierie')).toBe(false);
    expect(g.work('camion')).toBe(true);
    expect(g.work('scierie')).toBe(true);
  });
  it('un passage à la scie ne déborde jamais du dépôt', () => {
    const g = newGame();
    g.state.wood = g.rates.woodCap;
    g.state.planks = g.rates.plankCap - 7;
    expect(g.work('scierie')).toBe(true);
    run(g, CRAFT.sawSeconds + 0.1);
    expect(g.state.planks).toBeCloseTo(g.rates.plankCap, 6);
    expect(g.state.wood).toBeCloseTo(g.rates.woodCap - 7, 6);
  });
  it('chaque niveau de scierie augmente la vitesse et les deux stocks', () => {
    const g = newGame();
    g.state.coins = 1e9;
    let last = { ...g.rates };
    for (let level = 1; level <= 30; level++) {
      expect(g.buyProducer('scierie')).toBe(true);
      const now = g.rates;
      expect(now.sawPower).toBeGreaterThan(last.sawPower);
      expect(now.woodCap).toBeGreaterThan(last.woodCap);
      expect(now.plankCap).toBeGreaterThan(last.plankCap);
      last = { ...now };
    }
  });
  it('la hache agrandit aussi les stocks, pas les camions', () => {
    const s = createState(0), base = computeRates(s);
    s.producers.camion = 3;
    expect(computeRates(s)).toMatchObject({ woodCap: base.woodCap, plankCap: base.plankCap });
    s.axe = 2;
    expect(computeRates(s).woodCap).toBeGreaterThan(base.woodCap);
  });
  it('annonce chaque nouvelle allure de la scierie, une fois', () => {
    const g = newGame(), seen: number[] = [];
    g.on('evolve', (e) => seen.push(e.stage));
    g.state.coins = 1e30;
    for (let i = 0; i < 12; i++) g.buyProducer('scierie');
    g.buyProducer('scierie', 100);
    expect(seen).toEqual([2, SAWMILL_STAGES.length]);
    g.buyProducer('apprenti', 100);
    expect(seen.length).toBe(2);
  });
  it('un vieux stock trop grand est conservé, puis se vide', () => {
    const g = automatic();
    Object.assign(g.state.producers, { apprenti: 1, scierie: 2, camion: 3 });
    g.state.wood = 5000;
    g.invalidate();
    g.tick(0.1);
    expect(g.state.wood).toBeGreaterThan(4980);
    expect(g.state.wood).toBeLessThan(5000);
    run(g, 1200);
    expect(g.state.wood).toBeLessThan(g.rates.woodCap);
  });
  it('le résultat ne dépend pas de la durée du pas', () => {
    const make = () => { const g = automatic(); Object.assign(g.state.producers, { apprenti: 30, scierie: 6, camion: 4 }); g.state.achievements = ACHIEVEMENTS.map((a) => a.id); g.invalidate(); return g; };
    const fine = make(), coarse = make();
    run(fine, 600);
    for (let i = 0; i < 30; i++) coarse.tick(20);
    expect(coarse.state.coins / fine.state.coins).toBeCloseTo(1, 1);
  });
  it('un stock plein ne coupe pas les gains hors ligne d\'une chaîne complète', () => {
    const g = automatic();
    Object.assign(g.state.producers, { apprenti: 40, scierie: 3, camion: 9 });
    g.invalidate();
    const steady = steadyIncome(g.rates) * 8 * 3600 * g.rates.offline;
    const report = g.catchUp(8 * 3600)!;
    expect(report.coins / steady).toBeCloseTo(1, 1);
    expect(report.stopped).toBeNull();
  });
  it('sait si une machine travaille, même quand son stock reste à zéro', () => {
    const g = automatic();
    Object.assign(g.state.producers, { apprenti: 1, scierie: 60, camion: 60 });
    g.invalidate();
    for (let i = 0; i < 40; i++) g.tick(0.1);
    expect(g.state.wood).toBeLessThan(1);
    expect(g.flow.sawn / g.rates.saw).toBeLessThan(0.01);
    expect([g.draining('bois'), g.draining('planches')]).toEqual([true, true]);
    g.state.producers.apprenti = 0;
    g.invalidate();
    for (let i = 0; i < 60; i++) g.tick(0.1);
    expect([g.draining('bois'), g.draining('planches')]).toEqual([false, false]);
  });
  it('hors ligne, sans opérateur logistique, l\'équipe s\'arrête quand tout est plein', () => {
    const g = newGame();
    g.state.operators.scierie = true;
    Object.assign(g.state.producers, { apprenti: 10, scierie: 2 });
    g.invalidate();
    const report = g.catchUp(8 * 3600)!;
    expect(report).toMatchObject({ coins: 0, stopped: 'planches' });
    expect(report.planks).toBeCloseTo(g.rates.plankCap, 4);
  });
});

describe('ateliers', () => {
  const chain = () => { const g = automatic(); Object.assign(g.state.producers, { apprenti: 20, scierie: 40, camion: 40 }); g.state.achievements = ACHIEVEMENTS.map((a) => a.id); g.invalidate(); return g; };
  it('s\'ouvrent sous condition, coûtent leur prix et s\'arrêtent au niveau maximal', () => {
    const g = newGame();
    g.state.coins = 1e6;
    expect(g.buyWorkshop('ecorce')).toBe(false);
    g.state.producers.scierie = 5;
    expect(g.buyWorkshop('ecorce')).toBe(true);
    expect(g.state.coins).toBe(1e6 - workshopCost(createState(0), 'ecorce')!);
    g.state.coins = 1e12;
    while (g.buyWorkshop('ecorce'));
    expect(g.state.workshops.ecorce).toBe(WORKSHOP_MAX);
    expect(workshopCost(g.state, 'ecorce')).toBeNull();
  });
  it('rapportent exactement la part annoncée', () => {
    const base = run(chain(), 300);
    const gain = (id: 'ecorce' | 'palettes' | 'sirop') => { const g = chain(); g.state.workshops[id] = 5; g.invalidate(); return run(g, 300) / base; };
    for (const id of ['ecorce', 'palettes', 'sirop'] as const) expect(gain(id), id).toBeCloseTo(1 + workshopGain(workshopDef(id), 5), 2);
  });
  it('la somme de leurs revenus et des planches fait le revenu total', () => {
    const g = chain();
    for (const w of WORKSHOPS) g.state.workshops[w.id] = 4;
    g.invalidate();
    run(g, 60);
    const extra = WORKSHOPS.reduce((a, w) => a + g.workshopIncome(w.id), 0);
    expect((extra + g.flow.sold * g.rates.plankPrice) / g.income).toBeCloseTo(1, 3);
    expect(g.income / steadyIncome(g.rates)).toBeCloseTo(1, 3);
  });
  it('comptent aussi quand on scie et vend à la main', () => {
    const g = newGame();
    g.state.workshops.ecorce = 10;
    g.state.workshops.palettes = 10;
    g.state.wood = 10;
    g.invalidate();
    const seen: number[] = [];
    g.on('saw', (e) => seen.push(e.coins));
    g.on('sell', (e) => seen.push(e.coins));
    g.work('scierie');
    run(g, CRAFT.sawSeconds + 0.1);
    expect(seen[0]).toBeCloseTo(10 * CRAFT.plankPrice * workshopGain(workshopDef('ecorce'), 10));
    expect(g.state.coins).toBeCloseTo(seen[0]!);
    g.work('camion');
    expect(seen[1]).toBeCloseTo(10 * CRAFT.plankPrice * (1 + workshopGain(workshopDef('palettes'), 10)));
  });
  it('ne transforment jamais plus que toutes les planches', () => {
    expect(WORKSHOPS.filter((w) => w.source === 'planches').reduce((a, w) => a + w.share * WORKSHOP_MAX, 0)).toBeLessThanOrEqual(1);
  });
  it('la cabane à sucre rapporte même quand la chaîne est bloquée', () => {
    const g = newGame();
    g.state.producers.apprenti = 10;
    g.state.workshops.sirop = 2;
    g.invalidate();
    expect(run(g, 60)).toBeGreaterThan(0);
    expect(g.catchUp(3600)!.coins).toBeGreaterThan(0);
  });
});

describe('achats', () => {
  it('refuse sans argent et débite le bon prix', () => {
    const g = newGame();
    expect(g.buyAxe()).toBe(false);
    expect(g.buyProducer('apprenti')).toBe(false);
    g.state.coins = 1000;
    expect(g.buyProducer('apprenti', 3)).toBe(true);
    expect(g.state.coins).toBe(1000 - producerCost(createState(0), 'apprenti', 3));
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
    const g = automatic();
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
    s.run.coins = coinsForSeeds(s, PRESTIGE.minSeeds) * 1.01;
    Object.assign(s.producers, { apprenti: 50 });
    s.operators = { scierie: true, etuve: true, camion: true };
    s.coins = 1e9; s.axe = 4; s.upgrades = ['pierre']; s.zones = ['clairiere', 'sapiniere']; s.nursery = 5; s.workshops.ecorce = 4;
    s.achievements = ['taps1'];
    g.invalidate();
    expect(g.prestige()).toBe(PRESTIGE.minSeeds);
    expect(s).toMatchObject({ coins: 0, axe: 0, upgrades: [], zones: ['clairiere'], nursery: 0, workshops: createState(0).workshops, seeds: PRESTIGE.minSeeds, seedsTotal: PRESTIGE.minSeeds });
    expect(s.producers).toEqual(createState(0).producers);
    expect(s.operators).toEqual({ scierie: false, etuve: false, camion: false });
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
    expect(g.state.operators).toEqual({ scierie: true, etuve: true, camion: true });
    expect(g.state.seeds).toBe(5);
    // Les deux opérateurs offerts valent aussitôt un succès.
    expect(g.rates.tap).toBeCloseTo(tap * (1 + ACHIEVEMENT_BONUS));
    expect(g.buyPerk('carte')).toBe(false);
  });
});

const goalAt = (i: number) => GOALS[i]!;
describe('objectifs et succès', () => {
  it('le premier objectif paie le premier apprenti', () => {
    expect(goalAt(0).coins).toBeGreaterThanOrEqual(producerCost(createState(0), 'apprenti'));
  });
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
