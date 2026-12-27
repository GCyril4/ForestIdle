/** Joue automatiquement et vérifie le rythme. Usage : npm run sim [-- --detail] */
import { PACING } from '../src/config/balance';
import { formatDuration, formatNumber } from '../src/core/format';
import { landOn, play, PROFILES } from './player';

const detail = process.argv.includes('--detail');
const time = (s: number | null) => (s === null ? 'jamais' : formatDuration(s));
let ok = true;
const check = (label: string, pass: boolean) => { if (!pass) ok = false; return `${pass ? 'OK ' : 'RATÉ'} ${label}`; };

for (const profile of PROFILES) {
  const r = play(profile, 80 * 60);
  const s = r.game.state;
  console.log(`\n=== Profil ${profile.name} (${profile.tapsPerSecond} touches/s, ${profile.activeLate * 100} % du temps) ===`);
  console.log(`premier achat ${time(r.firstPurchase)}, premier ouvrier ${time(r.firstAutomation)}, chaîne automatique ${time(r.fullAutomation)}, prestige possible ${time(r.firstPrestige)}`);
  console.log(`plus longue attente entre deux achats : ${time(r.longestWait.seconds)} (à ${time(r.longestWait.at)})`);
  console.log(`parc à bois plein ${Math.round((r.fullSeconds / (80 * 60)) * 100)} % du temps, scierie niveau ${s.producers.scierie}, ateliers ${Object.values(s.workshops).join(' ')}`);
  console.log(`à 80 min : ${formatNumber(s.run.coins)} pièces gagnées, ${s.upgrades.length} améliorations, ${s.zones.length} zones, hache ${s.axe}`);
  if (detail) for (const e of r.events) console.log(`  ${time(e.t).padStart(12)}  ${e.label}`);
  if (profile.name === 'normal') {
    console.log(check('premier achat en moins de 30 s', (r.firstPurchase ?? 1e9) < PACING.firstPurchase));
    console.log(check('première automatisation en moins de 3 min', (r.firstAutomation ?? 1e9) < PACING.firstAutomation));
    console.log(check('chaîne automatique en moins de 5 min', (r.fullAutomation ?? 1e9) < PACING.fullAutomation));
    const p = r.firstPrestige ?? 1e9;
    console.log(check('premier prestige entre 45 et 60 min', p >= PACING.firstPrestige[0] && p <= PACING.firstPrestige[1]));
  }
}

const advised = play(PROFILES[1]!, 80 * 60, { advised: true });
console.log(`\n=== Profil normal, qui suit toujours le bouton Conseil ===\nprestige possible ${time(advised.firstPrestige)}, plus longue attente ${time(advised.longestWait.seconds)}`);

const snow = play(PROFILES[1]!, 80 * 60, { game: landOn('enneige') });
console.log('\n=== Arrivée dans les Terres enneigées, avec 48 graines ===');
console.log(`chaîne automatique, séchoir compris ${time(snow.fullAutomation)}, replantation possible ${time(snow.firstPrestige)}, plus longue attente ${time(snow.longestWait.seconds)}`);
if (detail) for (const e of snow.events) console.log(`  ${time(e.t).padStart(12)}  ${e.label}`);
console.log(check('chaîne automatique en moins de 5 min sur la neige', (snow.fullAutomation ?? 1e9) < PACING.snowAutomation));

const long = play(PROFILES[1]!, 5 * 3600, { prestige: true, travel: true });
const trip = long.events.find((x) => x.label.startsWith('VOYAGE'))?.t ?? 1e9;
console.log('\n=== Profil normal sur 5 h, avec prestiges et voyage ===');
console.log(check('deuxième continent entre 1 h 15 et 3 h', trip >= PACING.secondContinent[0] && trip <= PACING.secondContinent[1]));
for (const e of long.events.filter((x) => /^(PRESTIGE|VOYAGE)/.test(x.label))) console.log(`  ${time(e.t).padStart(12)}  ${e.label}`);
console.log(`  succès : ${long.game.state.achievements.length}, pièces au total : ${formatNumber(long.game.state.stats.coinsAllTime)}`);
process.exitCode = ok ? 0 : 1;
