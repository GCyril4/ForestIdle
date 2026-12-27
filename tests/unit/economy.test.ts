import { describe, expect, it } from 'vitest';
import {
  AXES, GOALS, MILESTONES, PRESTIGE, PRODUCERS, UPGRADES, ZONES, ACHIEVEMENTS, SPECIES,
} from '../../src/config/balance';
import {
  bottleneck, coinsForSeeds, computeRates, maxAffordable, milestoneMultiplier, producerCost, seedsFor, steadyIncome, zoneCost,
} from '../../src/core/economy';
import { createState } from '../../src/core/state';

describe('contenu demandé', () => {
  it('atteint les quantités minimales', () => {
    expect(AXES.length).toBeGreaterThanOrEqual(5);
    expect(new Set(PRODUCERS.map((p) => p.id))).toEqual(new Set(['apprenti', 'bucheron', 'scierie', 'etuve', 'tracteur', 'camion', 'abatteuse']));
    expect(UPGRADES.length).toBeGreaterThanOrEqual(20);
    expect(Object.keys(SPECIES).length).toBeGreaterThanOrEqual(5);
    expect(ZONES.filter((z) => z.cost > 0).length).toBeGreaterThanOrEqual(4);
  });
  it('a des identifiants uniques et des prix positifs', () => {
    for (const list of [UPGRADES, ACHIEVEMENTS, GOALS, ZONES, PRODUCERS] as readonly (readonly { id: string }[])[]) {
      expect(new Set(list.map((x) => x.id)).size).toBe(list.length);
    }
    for (const u of UPGRADES) expect(u.cost).toBeGreaterThan(0);
  });
  it('a des haches et des zones toujours plus chères et plus fortes', () => {
    for (let i = 1; i < AXES.length; i++) {
      expect(AXES[i]!.cost).toBeGreaterThan(AXES[i - 1]!.cost);
      expect(AXES[i]!.power).toBeGreaterThan(AXES[i - 1]!.power);
    }
    for (let i = 1; i < ZONES.length; i++) expect(ZONES[i]!.cost).toBeGreaterThan(ZONES[i - 1]!.cost);
  });
});

describe('prix', () => {
  it('le prix groupé vaut la somme des prix unitaires', () => {
    let sum = 0;
    for (let i = 0; i < 10; i++) sum += 60 * 1.14 ** i;
    expect(producerCost(createState(0), 'apprenti', 10)).toBe(Math.ceil(sum));
  });
  it('le maximum achetable est exact', () => {
    const s = createState(0);
    s.producers.apprenti = 7;
    for (const coins of [0, 59, 60, 1000, 123456, 1e12]) {
      const n = maxAffordable(s, 'apprenti', coins);
      if (n > 0) expect(producerCost(s, 'apprenti', n)).toBeLessThanOrEqual(coins);
      expect(producerCost(s, 'apprenti', n + 1)).toBeGreaterThan(coins);
    }
  });
  it('la vieille carte réduit le prix des zones', () => {
    const s = createState(0);
    const full = zoneCost(s, 'chenaie');
    s.perks.carte = 1;
    expect(zoneCost(s, 'chenaie')).toBe(Math.ceil(full * 0.75));
  });
});

describe('production', () => {
  it('double à chaque palier', () => {
    expect(milestoneMultiplier(MILESTONES[0]! - 1)).toBe(1);
    expect(milestoneMultiplier(MILESTONES[0]!)).toBe(2);
    expect(milestoneMultiplier(MILESTONES[1]!)).toBe(4);
  });
  it('le maillon le plus lent fixe le revenu', () => {
    const s = createState(0);
    s.producers.apprenti = 24;
    let r = computeRates(s);
    expect(steadyIncome(r)).toBe(0);
    expect(bottleneck(r)).toBe('planches');
    s.operators.scierie = true;
    s.producers.scierie = 5;
    r = computeRates(s);
    expect(bottleneck(r)).toBe('vente');
    s.operators.camion = true;
    s.producers.camion = 5;
    r = computeRates(s);
    expect(bottleneck(r)).toBe('bois');
    expect(steadyIncome(r)).toBeCloseTo(r.wood * r.plankYield * r.plankPrice);
  });
  it('un poste sans opérateur a une capacité, mais ne tourne pas seul', () => {
    const s = createState(0), alone = computeRates(s);
    expect(alone).toMatchObject({ saw: 0, sell: 0 });
    expect(alone.sawPower).toBeGreaterThan(0);
    expect(alone.sellPower).toBeGreaterThan(0);
    s.operators = { scierie: true, etuve: true, camion: true };
    expect(computeRates(s)).toMatchObject({ saw: alone.sawPower, sell: alone.sellPower });
  });
  it('les graines et les succès augmentent la production', () => {
    const s = createState(0);
    s.producers.apprenti = 1;
    const base = computeRates(s).wood;
    s.seedsTotal = 10;
    expect(computeRates(s).wood).toBeCloseTo(base * (1 + 10 * PRESTIGE.bonusPerSeed));
    s.achievements = ['taps1'];
    expect(computeRates(s).wood).toBeGreaterThan(base * (1 + 10 * PRESTIGE.bonusPerSeed));
  });
});

describe('prestige', () => {
  it('coinsForSeeds est la réciproque de seedsFor', () => {
    for (const continent of ['tempere', 'enneige'] as const) for (const n of [1, 10, 57, 300]) {
      const s = { continent };
      expect(seedsFor(s, coinsForSeeds(s, n) * 1.0001)).toBe(n);
      expect(seedsFor(s, coinsForSeeds(s, n) * 0.9999)).toBe(n - 1);
    }
  });
});
