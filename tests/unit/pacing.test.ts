import { describe, expect, it } from 'vitest';
import { PACING } from '../../src/config/balance';
import { landOn, play, PROFILES } from '../../sim/player';

describe('rythme (joueur simulé, profil normal)', () => {
  const profile = PROFILES.find((p) => p.name === 'normal')!;
  it.each([1, 2, 3, 4, 5, 6, 7, 8])('tient les cibles avec la graine aléatoire %i', (seed) => {
    const r = play(profile, 62 * 60, { seed });
    expect(r.firstPurchase!).toBeLessThan(PACING.firstPurchase);
    expect(r.firstAutomation!).toBeLessThan(PACING.firstAutomation);
    expect(r.fullAutomation!).toBeLessThan(PACING.fullAutomation);
    expect(r.firstPrestige!).toBeGreaterThanOrEqual(PACING.firstPrestige[0]);
    expect(r.firstPrestige!).toBeLessThanOrEqual(PACING.firstPrestige[1]);
    expect(r.longestWait.seconds).toBeLessThan(4 * 60);
  });
  it.each([1, 2, 3])('repart vite sur les terres enneigées, séchoir compris (graine %i)', (seed) => {
    const r = play(profile, 10 * 60, { seed, game: landOn('enneige', 48, seed) });
    expect(r.fullAutomation!).toBeLessThan(PACING.snowAutomation);
  });
  it('ouvre un deuxième continent après quelques nouvelles forêts', () => {
    const r = play(profile, PACING.secondContinent[1], { seed: 1, prestige: true, travel: true });
    const trip = r.events.find((e) => e.label.startsWith('VOYAGE'))!;
    expect(trip.t).toBeGreaterThanOrEqual(PACING.secondContinent[0]);
    expect(trip.t).toBeLessThanOrEqual(PACING.secondContinent[1]);
  });
});
