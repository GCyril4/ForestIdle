import {
  AXES, CLIENTS, CONTINENTS, OPERATORS, ORDERS, PERKS, PRODUCERS, RUSH, UPGRADES, WORKSHOP_MAX, WORKSHOPS,
  type BonusId, type ContinentId, type PerkId, type ProducerId, type ProductId, type ZoneId,
} from '../config/balance';
import { continentDef, createState, freshLand, hitsFor, SAVE_VERSION, STAGES, type GameState, type Land, type Order } from './state';

export const SAVE_KEY = 'clairbois.save';
export const BACKUP_KEY = 'clairbois.save.backup';
const EXPORT_PREFIX = 'CLAIRBOIS';

export interface Storage { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }

type Raw = Record<string, unknown>;

/** Chaque entrée fait passer une sauvegarde de la version n à n + 1. */
const MIGRATIONS: Record<number, (raw: Raw) => Raw> = {
  // v1 : un seul volume sonore « sound » (booléen).
  1: (raw) => {
    const settings = isObject(raw.settings) ? raw.settings : {};
    return { ...raw, settings: { ...settings, muted: settings.sound === false } };
  },
  // v2 : stocks sans limite. L'objectif « Agrandissez un stock » s'insère en 7e place.
  2: (raw) => ({ ...raw, goal: typeof raw.goal === 'number' && raw.goal >= 6 ? raw.goal + 1 : raw.goal }),
  // v3 : stocks agrandis à part. Leur prix est rendu, la scierie s'en charge ; trois objectifs s'insèrent.
  3: (raw) => {
    const storage = isObject(raw.storage) ? raw.storage : {};
    const spent = (first: number, level: unknown) => (first * (2.5 ** int(level, 0, 0, 200) - 1)) / 1.5;
    const goal = int(raw.goal, 0);
    return {
      ...raw,
      coins: num(raw.coins, 0) + Math.ceil(spent(90, storage.bois) + spent(110, storage.planches)),
      goal: goal + [13, 16, 20].filter((at) => goal >= at).length,
    };
  },
  // v4 : la scierie et les camions tournaient dès l'achat. Qui en a reçoit l'opérateur ; les premiers objectifs changent d'ordre.
  4: (raw) => {
    const producers = isObject(raw.producers) ? raw.producers : {}, stats = isObject(raw.stats) ? raw.stats : {};
    const has = (id: string) => int(producers[id], 0) > 0;
    const goal = int(raw.goal, 0);
    return {
      ...raw,
      producers: { ...producers, scierie: Math.max(1, int(producers.scierie, 0)), camion: Math.max(1, int(producers.camion, 0)) },
      operators: { scierie: has('scierie'), camion: has('camion') },
      stats: { ...stats, soldAllTime: Math.max(0, num(stats.planksAllTime, 0) - num(raw.planks, 0)) },
      goal: [0, 2, 4, 1, 7, 8, 5, 9, 10, 11, 12][goal] ?? goal + 2,
      tutorial: int(raw.tutorial, 0) >= 5 ? 99 : 0,
    };
  },
  // v5 : un seul pays. La partie devient les Terres tempérées ; trois objectifs s'insèrent.
  5: (raw) => {
    const stats = isObject(raw.stats) ? raw.stats : {}, goal = int(raw.goal, 0);
    return {
      ...raw,
      continent: 'tempere', settled: true,
      made: { felled: stats.treesFelled, sawn: stats.planksAllTime, sold: stats.soldAllTime, replants: stats.prestiges },
      goal: goal + [13, 17, 30].filter((at) => goal >= at).length,
    };
  },
};

function isObject(v: unknown): v is Raw { return typeof v === 'object' && v !== null && !Array.isArray(v); }

const num = (v: unknown, fallback: number, min = 0, max = Number.MAX_VALUE): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
const int = (v: unknown, fallback: number, min = 0, max = 1e6): number => Math.floor(num(v, fallback, min, max));
const bool = (v: unknown, fallback: boolean): boolean => (typeof v === 'boolean' ? v : fallback);

const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

function parseOrder(raw: unknown): Order | null {
  if (!isObject(raw) || !isObject(raw.reward)) return null;
  const { client, product } = raw, type = raw.reward.type;
  if (!CLIENTS.some((c) => c.id === client) || (product !== 'planches' && !WORKSHOPS.some((w) => w.id === product))) return null;
  if (type !== 'coins' && type !== 'boost' && type !== 'seeds') return null;
  const amount = num(raw.amount, 1, 1);
  return { client: client as string, product: product as ProductId, size: int(raw.size, 0, 0, ORDERS.sizes.length - 1), amount, done: num(raw.done, 0, 0, amount), reward: { type, value: num(raw.reward.value, 0) } };
}

/** Reconstruit un continent valide : tout ce qui manque ou déborde reprend sa valeur de départ. */
function parseLand(raw: Raw, id: ContinentId): Land {
  const l = freshLand(id), def = continentDef(id), here = (only?: ContinentId) => !only || only === id;
  l.coins = num(raw.coins, 0);
  l.wood = num(raw.wood, 0);
  l.wet = num(raw.wet, 0);
  l.planks = num(raw.planks, 0);
  l.axe = int(raw.axe, 0, 0, AXES.length - 1);
  const producers = isObject(raw.producers) ? raw.producers : {};
  for (const p of PRODUCERS) if (here(p.only)) l.producers[p.id as ProducerId] = int(producers[p.id], p.start ?? 0, p.start ?? 0);
  const hired = isObject(raw.operators) ? raw.operators : {};
  for (const o of OPERATORS) l.operators[o.id] = bool(hired[o.id], false);
  const foremen = isObject(raw.foremen) ? raw.foremen : {};
  for (const stage of STAGES) {
    const f = foremen[stage];
    if (isObject(f)) l.foremen[stage] = { hired: bool(f.hired, false), left: num(f.left, 0, 0, RUSH.seconds), rest: num(f.rest, 0, 0, RUSH.rest) };
  }
  const upgrades = list(raw.upgrades);
  l.upgrades = UPGRADES.filter((u) => here(u.only) && upgrades.includes(u.id)).map((u) => u.id);
  const zones = list(raw.zones);
  l.zones = def.zones.filter((z, i) => i === 0 || zones.includes(z.id)).map((z) => z.id);
  l.zone = l.zones.includes(raw.zone as ZoneId) ? (raw.zone as ZoneId) : 'clairiere';
  l.nursery = int(raw.nursery, 0);
  const workshops = isObject(raw.workshops) ? raw.workshops : {};
  for (const w of WORKSHOPS) l.workshops[w.id] = int(workshops[w.id], 0, 0, WORKSHOP_MAX);
  const trees = isObject(raw.trees) ? raw.trees : {};
  for (const z of def.zones) {
    const saved = list(trees[z.id]), max = hitsFor(id, z.id, l.axe);
    l.trees[z.id].forEach((t, i) => {
      const old = saved[i];
      if (!isObject(old)) return;
      t.growth = num(old.growth, 1, 0, 1);
      t.hp = t.growth >= 1 ? int(old.hp, max, 1, max) : 0;
    });
  }
  const orders = isObject(raw.orders) ? raw.orders : {};
  l.orders = { offers: list(orders.offers).map(parseOrder).filter((o) => o !== null), active: parseOrder(orders.active), timer: num(orders.timer, 0, 0, ORDERS.refresh) };
  const run = isObject(raw.run) ? raw.run : {};
  l.run = { coins: num(run.coins, 0), seconds: num(run.seconds, 0) };
  l.goal = int(raw.goal, 0, 0, def.goals.length);
  const made = isObject(raw.made) ? raw.made : {};
  for (const key of Object.keys(l.made) as (keyof Land['made'])[]) l.made[key] = num(made[key], 0);
  return l;
}

/** Reconstruit un état valide à partir de données quelconques. Lève une erreur si c'est irrécupérable. */
export function parseState(input: unknown, now: number): GameState {
  if (!isObject(input)) throw new Error('Sauvegarde illisible.');
  let raw: Raw = input;
  let version = int(raw.version, 0);
  if (version < 1) throw new Error('Sauvegarde illisible.');
  if (version > SAVE_VERSION) throw new Error('Cette sauvegarde vient d\'une version plus récente du jeu.');
  while (version < SAVE_VERSION) { raw = MIGRATIONS[version]!(raw); version++; }

  const s = createState(now);
  s.createdAt = num(raw.createdAt, now, 0, now);
  s.savedAt = num(raw.savedAt, now);
  const playable = CONTINENTS.filter((c) => !c.soon).map((c) => c.id);
  s.continent = playable.find((id) => id === raw.continent) ?? 'tempere';
  Object.assign(s, parseLand(raw, s.continent));
  const lands = isObject(raw.lands) ? raw.lands : {};
  for (const id of playable) {
    const land = lands[id];
    if (id !== s.continent && isObject(land)) s.lands[id] = parseLand(land, id);
  }
  // Le premier continent existe toujours : c'est lui qui paie les suivants.
  if (s.continent !== 'tempere') s.lands.tempere ??= freshLand('tempere');
  s.settled = bool(raw.settled, false);
  const stats = isObject(raw.stats) ? raw.stats : {};
  for (const key of Object.keys(s.stats) as (keyof GameState['stats'])[]) s.stats[key] = num(stats[key], 0);
  s.seeds = int(raw.seeds, 0, 0, Number.MAX_SAFE_INTEGER);
  s.seedsTotal = Math.max(s.seeds, int(raw.seedsTotal, 0, 0, Number.MAX_SAFE_INTEGER));
  const perks = isObject(raw.perks) ? raw.perks : {};
  for (const p of PERKS) s.perks[p.id as PerkId] = int(perks[p.id], 0, 0, p.costs.length);
  s.achievements = list(raw.achievements).filter((a): a is string => typeof a === 'string');
  s.tutorial = int(raw.tutorial, 0);
  const boosts = isObject(raw.boosts) ? raw.boosts : {};
  s.boosts = { frenzy: num(boosts.frenzy, 0, 0, 600), boost: num(boosts.boost, 0, 0, 600) };
  if (isObject(raw.bonus) && ['ecureuil', 'champignon', 'montgolfiere'].includes(raw.bonus.id as string)) {
    s.bonus = { id: raw.bonus.id as BonusId, left: num(raw.bonus.left, 0, 0, 60) };
  }
  s.bonusTimer = num(raw.bonusTimer, 0, 0, 3600);
  const st = isObject(raw.settings) ? raw.settings : {};
  s.settings = {
    muted: bool(st.muted, false),
    effects: num(st.effects, 0.8, 0, 1),
    ambience: num(st.ambience, 0.6, 0, 1),
    haptics: bool(st.haptics, true),
    quality: st.quality === 'haute' || st.quality === 'basse' ? st.quality : 'auto',
  };
  return s;
}

/** Enregistre la partie. Avec `rotate`, la sauvegarde en place devient d'abord la copie de secours. */
export function writeSave(storage: Storage, state: GameState, now: number, rotate = false): boolean {
  state.savedAt = now;
  if (rotate) {
    try {
      const previous = storage.getItem(SAVE_KEY);
      if (previous) { parseState(JSON.parse(previous), now); storage.setItem(BACKUP_KEY, previous); }
    } catch { /* abîmée ou plus de place : on garde la copie de secours actuelle */ }
  }
  try {
    storage.setItem(SAVE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export interface LoadResult { state: GameState; found: boolean; recovered: boolean }

/** Lit la sauvegarde. Si elle est abîmée, elle est mise de côté et la copie précédente est essayée. */
export function readSave(storage: Storage, now: number): LoadResult {
  let damaged = false;
  for (const key of [SAVE_KEY, BACKUP_KEY]) {
    let text: string | null = null;
    try { text = storage.getItem(key); } catch { break; }
    if (!text) continue;
    try {
      const state = parseState(JSON.parse(text), now);
      if (key === SAVE_KEY) { try { storage.setItem(BACKUP_KEY, text); } catch { /* quota */ } }
      return { state, found: true, recovered: damaged };
    } catch {
      damaged = true;
      try { storage.setItem(`${key}.abimee`, text); } catch { /* quota */ }
    }
  }
  return { state: createState(now), found: false, recovered: damaged };
}

/* --------------------------------------------------------- Export et import */

function checksum(text: string): string {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(36);
}

export function exportSave(state: GameState): string {
  const bytes = new TextEncoder().encode(JSON.stringify(state));
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  const body = btoa(bin);
  return `${EXPORT_PREFIX}.${checksum(body)}.${body}`;
}

export function importSave(code: string, now: number): GameState {
  const [prefix, sum, body] = code.replace(/\s+/g, '').split('.');
  if (prefix !== EXPORT_PREFIX || !sum || !body) throw new Error("Ce texte n'est pas une sauvegarde de Clairbois.");
  if (checksum(body) !== sum) throw new Error('La sauvegarde est incomplète ou abîmée.');
  let data: unknown;
  try {
    data = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(body), (c) => c.charCodeAt(0))));
  } catch {
    throw new Error('La sauvegarde est incomplète ou abîmée.');
  }
  return parseState(data, now);
}
