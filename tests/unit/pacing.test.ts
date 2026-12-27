import { describe, expect, it } from 'vitest';
import { PACING } from '../../src/config/balance';
import { play, PROFILES } from '../../sim/player';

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
});
