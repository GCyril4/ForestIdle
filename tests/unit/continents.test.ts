import { describe, expect, it } from 'vitest';
import { landOn } from '../../sim/player';
import { CONTINENTS, CRAFT, OFFLINE, PRODUCERS, SPECIES, type ContinentId } from '../../src/config/balance';
import { bottleneck, computeRates, localPrice, producerCost, seedsFor, steadyIncome } from '../../src/core/economy';
import { Game } from '../../src/core/game';
import { parseState } from '../../src/core/save';
import { continentDef, createState } from '../../src/core/state';

const run = (g: Game, seconds: number) => { for (let i = 0; i < seconds * 10; i++) g.tick(0.1); };
const newGame = () => new Game(createState(0), () => 0.99);
const snow = continentDef('enneige');
/** Village enneigé complet, prêt à tourner seul. */
const village = () => { const g = landOn('enneige'); g.state.operators = { scierie: true, etuve: true, camion: true }; Object.assign(g.state.producers, { apprenti: 20, scierie: 12, etuve: 12, camion: 12 }); g.invalidate(); return g; };

describe('continents', () => {
  it('le premier est gratuit, chacun a cinq zones et des arbres à lui', () => {
    expect(CONTINENTS[0]).toMatchObject({ id: 'tempere', entry: 0, from: null, value: 1, cost: 1 });
    const species = CONTINENTS.filter((c) => !c.soon).flatMap((c) => c.zones.map((z) => z.species));
    expect(new Set(species).size).toBe(species.length);
    for (const c of CONTINENTS) { expect(c.zones.length).toBe(5); for (const z of c.zones) expect(SPECIES[z.species]).toBeDefined(); }
  });
  it('s\'ouvre en payant avec la caisse du premier, et la caisse sur place part de zéro', () => {
    const g = newGame();
    g.state.coins = snow.entry - 1;
    expect(g.openContinent('enneige')).toBe(false);
    g.state.coins = snow.entry + 500;
    const seen: { id: ContinentId; first: boolean }[] = [];
    g.on('travel', (e) => seen.push(e));
    expect(g.openContinent('enneige')).toBe(true);
    expect(g.openContinent('enneige')).toBe(false);
    expect(g.state).toMatchObject({ continent: 'enneige', coins: 0, zones: ['clairiere'] });
    expect([g.boxOf('tempere'), g.boxOf('enneige'), g.boxOf('tropical')]).toEqual([500, 0, null]);
    g.travel('tempere');
    g.travel('enneige');
    expect(seen).toEqual([{ id: 'enneige', first: true }, { id: 'tempere', first: true }, { id: 'enneige', first: true }]);
  });
  it('les continents annoncés restent fermés', () => {
    const g = newGame();
    g.state.coins = 1e60;
    expect(CONTINENTS.filter((c) => g.canOpenContinent(c.id)).map((c) => c.id)).toEqual(['enneige']);
    expect(g.openContinent('tropical')).toBe(false);
    expect(g.travel('bambou')).toBe(false);
  });
  it('chacun garde son village, sa caisse et sa forêt', () => {
    const g = newGame();
    Object.assign(g.state, { coins: snow.entry + 42, axe: 3, nursery: 2 });
    g.state.producers.apprenti = 9;
    g.openContinent('enneige');
    expect(g.state).toMatchObject({ axe: 0, nursery: 0, producers: { apprenti: 0, etuve: 1 } });
    g.state.coins = 7;
    expect(g.travel('tempere')).toBe(true);
    expect(g.state).toMatchObject({ coins: 42, axe: 3, nursery: 2, producers: { apprenti: 9, etuve: 0 } });
    expect(g.boxOf('enneige')).toBe(7);
  });
  it('les graines, l\'héritage et les succès valent partout', () => {
    const g = newGame();
    g.state.coins = snow.entry;
    g.state.seeds = g.state.seedsTotal = 40;
    g.state.perks.amis = 1;
    g.state.perks.outils = 2;
    g.openContinent('enneige');
    expect(g.state).toMatchObject({ seedsTotal: 40, axe: 2, operators: { scierie: true, etuve: true, camion: true } });
    expect(g.state.producers.apprenti).toBe(5);
    expect(g.rates.global).toBeGreaterThanOrEqual(3);
  });
  it('tout y rapporte et y coûte plus cher', () => {
    const near = newGame(), far = landOn('enneige', 0);
    expect(far.rates.plankPrice).toBe(near.rates.plankPrice * snow.value);
    expect(producerCost(far.state, 'apprenti')).toBe(producerCost(near.state, 'apprenti') * snow.cost);
    expect(localPrice(far.state, 60)).toBe(60 * snow.cost);
    expect(snow.cost).toBeGreaterThan(snow.value);
  });
  it('replanter ne touche que le continent où l\'on est, et rapporte plus de graines sur la neige', () => {
    const g = newGame();
    g.state.coins = snow.entry + 1000;
    g.openContinent('enneige');
    g.state.run.coins = 2e11 * snow.cost;
    expect(g.pendingSeeds()).toBe(seedsFor({ continent: 'tempere' }, 2e11) * snow.seeds);
    g.state.goal = 5;
    expect(g.prestige()).toBeGreaterThan(0);
    expect(g.state).toMatchObject({ continent: 'enneige', coins: 0, goal: 5, made: { replants: 1 } });
    expect(g.boxOf('tempere')).toBe(1000);
  });
});

describe('au ralenti', () => {
  const both = () => {
    const g = newGame();
    g.state.operators = { scierie: true, etuve: true, camion: true };
    Object.assign(g.state.producers, { apprenti: 20, scierie: 10, camion: 10 });
    g.invalidate();
    run(g, 60);
    const full = g.income;
    g.state.coins = snow.entry;
    g.openContinent('enneige');
    return { g, full };
  };
  it('un continent quitté continue au rendement d\'une absence', () => {
    const { g, full } = both();
    expect(g.boxOf('tempere')).toBe(0);
    run(g, 100);
    expect(g.incomeOf('tempere') / full).toBeCloseTo(OFFLINE.efficiency, 1);
    expect(g.boxOf('tempere')! / (full * 100)).toBeCloseTo(OFFLINE.efficiency, 1);
    expect(g.state.coins).toBe(0);
  });
  it('gagne aussi pendant que le jeu est fermé, et le bilan le dit', () => {
    const { g, full } = both();
    const report = g.catchUp(3600)!;
    expect(report.coins).toBe(0);
    expect(report.others).toHaveLength(1);
    expect(report.others[0]!.id).toBe('tempere');
    expect(report.others[0]!.coins / (full * 3600)).toBeCloseTo(OFFLINE.efficiency, 1);
  });
  it('la montgolfière ne suit pas dans l\'autre continent', () => {
    const { g } = both();
    const usual = g.incomeOf('tempere');
    g.spawnBonus('montgolfiere');
    g.takeBonus();
    expect(g.incomeOf('tempere')).toBeCloseTo(usual, 6);
    g.travel('tempere');
    expect(g.state.boosts.boost).toBe(0);
  });
});

describe('séchoir', () => {
  it('n\'existe que sur la neige', () => {
    const g = newGame();
    g.state.coins = 1e9;
    expect([g.buyProducer('etuve'), g.hireOperator('etuve'), g.hireForeman('sechage'), g.buyUpgrade('poele')]).toEqual([false, false, false, false]);
    expect(g.rates.drying).toBe(false);
    expect(landOn('enneige').rates.drying).toBe(true);
  });
  it('à la main : le bois est scié, puis séché, puis vendu', () => {
    const g = landOn('enneige', 0);
    g.state.wood = 10;
    expect(g.work('etuve')).toBe(false);
    expect(g.work('scierie')).toBe(true);
    run(g, CRAFT.sawSeconds + 0.1);
    expect(g.state.wet).toBeCloseTo(10, 6);
    expect(g.state.planks).toBe(0);
    expect(g.work('camion')).toBe(false);
    const dried: number[] = [];
    g.on('dry', (e) => dried.push(e.planks));
    expect(g.work('etuve')).toBe(true);
    run(g, CRAFT.drySeconds + 0.1);
    expect(dried[0]).toBeCloseTo(10, 6);
    expect(g.state.wet).toBeCloseTo(0, 6);
    expect(g.work('camion')).toBe(true);
    expect(g.state.coins).toBeCloseTo(10 * CRAFT.plankPrice * snow.value, 4);
    expect(g.state.made).toMatchObject({ orders: 0, replants: 0 });
    expect(g.state.made.dried).toBeCloseTo(10, 6);
  });
  it('la chaîne à quatre étapes conserve la matière et tient ses stocks', () => {
    const g = village();
    run(g, 120);
    const { made, wet, planks } = g.state;
    expect(made.dried).toBeCloseTo(made.sawn * g.rates.plankYield - wet, 3);
    expect(made.sold).toBeCloseTo(made.dried - planks, 3);
    expect(g.income / steadyIncome(g.rates)).toBeCloseTo(1, 1);
  });
  it('freine tout quand il est trop lent, et arrête la scie quand sa place est pleine', () => {
    const g = village();
    Object.assign(g.state.producers, { apprenti: 60, scierie: 5, etuve: 1 });
    g.invalidate();
    expect(bottleneck(g.rates)).toBe('sechage');
    run(g, 200);
    expect(g.isFull('humides')).toBe(true);
    expect(g.flow.sawn * g.rates.plankYield / g.flow.dried).toBeCloseTo(1, 2);
    g.state.operators.etuve = false;
    g.invalidate();
    run(g, 30);
    expect(g.flow.sawn).toBeLessThan(0.01);
    expect(g.catchUp(3600)!.stopped).toBe('humides');
  });
  it('compte comme une étape de plus dans le débit', () => {
    const r = computeRates(village().state);
    expect(PRODUCERS.find((p) => p.id === 'etuve')!.stage).toBe('sechage');
    expect(r.dry).toBeCloseTo(r.producers.etuve);
  });
});

describe('sauvegarde des continents', () => {
  it('restitue les deux villages', () => {
    const g = village();
    run(g, 30);
    expect(parseState(JSON.parse(JSON.stringify(g.state)), g.state.savedAt)).toEqual(g.state);
  });
  it('une partie d\'avant les continents devient les Terres tempérées', () => {
    const { lands: _, continent: __, settled: ___, made: ____, foremen: _____, orders: ______, ...rest } = createState(0);
    const s = parseState({ ...rest, version: 5, coins: 77, stats: { treesFelled: 12, planksAllTime: 30, soldAllTime: 20, prestiges: 2 } }, 0);
    expect(s).toMatchObject({ continent: 'tempere', settled: true, coins: 77, lands: {}, made: { felled: 12, sawn: 30, dried: 0, sold: 20, replants: 2 } });
  });
  it('un continent inconnu ou pas encore ouvert ramène au premier', () => {
    expect(parseState({ ...createState(0), continent: 'mars', lands: { bambou: {}, lune: 3 } }, 0)).toMatchObject({ continent: 'tempere', lands: {} });
    expect(Object.keys(parseState({ ...createState(0), continent: 'enneige' }, 0).lands)).toEqual(['tempere']);
  });
});
