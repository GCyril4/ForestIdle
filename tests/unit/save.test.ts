import { describe, expect, it } from 'vitest';
import { GOALS } from '../../src/config/balance';
import { Game } from '../../src/core/game';
import { BACKUP_KEY, exportSave, importSave, parseState, readSave, SAVE_KEY, writeSave, type Storage } from '../../src/core/save';
import { createState, SAVE_VERSION } from '../../src/core/state';

function memory(): Storage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) };
}
function played() {
  const g = new Game(createState(0), () => 0.5);
  g.state.coins = 5e6;
  g.buyAxe(); g.buyProducer('apprenti', 12); g.buyUpgrade('pierre'); g.buyZone('sapiniere'); g.buyNursery(); g.buyProducer('scierie', 6); g.hireOperator('scierie'); g.buyWorkshop('ecorce');
  for (let i = 0; i < 7; i++) g.hit('clairiere', 2);
  g.tick(3);
  return g.state;
}

describe('sauvegarde', () => {
  it('restitue exactement la partie', () => {
    const storage = memory(), state = played();
    expect(writeSave(storage, state, 1000)).toBe(true);
    const loaded = readSave(storage, 1000);
    expect(loaded.found).toBe(true);
    expect(loaded.state).toEqual({ ...state, savedAt: 1000 });
  });
  it('fait un aller-retour par export et import', () => {
    const state = played();
    expect(importSave(`  ${exportSave(state)}\n`, 5)).toEqual(state);
  });
  it('refuse un texte étranger ou tronqué', () => {
    const code = exportSave(played());
    expect(() => importSave('bonjour', 0)).toThrow(/n'est pas une sauvegarde/);
    expect(() => importSave(code.slice(0, -20), 0)).toThrow(/abîmée/);
  });
  it('refuse une version plus récente', () => {
    expect(() => parseState({ ...createState(0), version: SAVE_VERSION + 1 }, 0)).toThrow(/plus récente/);
  });
  it('migre une sauvegarde de version 1', () => {
    const old = { ...createState(0), version: 1, coins: 42, settings: { sound: false } };
    const s = parseState(JSON.parse(JSON.stringify(old)), 0);
    expect(s.version).toBe(SAVE_VERSION);
    expect(s.coins).toBe(42);
    expect(s.settings.muted).toBe(true);
  });
  /** Objectifs des versions passées, dans leur ordre. */
  const V2 = 'g1 g2 g3 g4 g5 g6 g7 g8 g9 g10 g11 g12 g13 g14 g15 g16 g17 g18 g19 g20 g21 g22 g23 g24 g25'.split(' ');
  const V3 = [...V2.slice(0, 6), 'g6b', ...V2.slice(6)];
  const V4 = 'g1 g2 g3 g4 g5 g6 g7 g7b g8 g9 g10 g11 g12 g12b g13 g14 g15 g15b g16 g17 g18 g19 g19b g20 g21 g22 g23 g24 g25'.split(' ');
  const old = (version: number, extra: object) => { const { workshops: _, operators: __, foremen: ___, orders: ____, lands: _____, made: ______, ...rest } = createState(0); return JSON.parse(JSON.stringify({ ...rest, version, ...extra })); };
  it('migre une sauvegarde de version 2 sans rien perdre des stocks', () => {
    const s = parseState(old(2, { wood: 9e6, planks: 4e6, goal: 6 }), 0);
    expect(s).toMatchObject({ version: SAVE_VERSION, wood: 9e6, planks: 4e6, workshops: createState(0).workshops });
  });
  it('garde l\'objectif en cours d\'une ancienne version', () => {
    // La scierie a pris la place de l'objectif sur les stocks ; qui l'avait déjà passé voit la suite.
    // « Gagnez 30 pièces » et « Achetez un camion » ont laissé la place à la scie et au deuxième camion.
    const gone: Record<string, string> = { g2: 'g1b', g10: 'g10b' }, moved: Record<string, string> = { g6b: 'g7', g7: 'g7b' };
    for (const [version, list] of [[2, V2], [3, V3], [4, V4]] as const) list.forEach((id, goal) => {
      expect(GOALS[parseState(old(version, { goal }), 0).goal]!.id, `v${version} ${id}`).toBe(gone[id] ?? (version < 4 ? moved[id] : undefined) ?? id);
    });
    expect(parseState(old(4, { goal: V4.length }), 0).goal).toBe(GOALS.length);
    expect(parseState(old(2, { goal: V2.length }), 0).goal).toBe(GOALS.length);
    expect(parseState(old(3, { goal: V3.length }), 0).goal).toBe(GOALS.length);
  });
  it('rembourse les stocks agrandis en version 3', () => {
    // 90 + 225 pour deux niveaux du parc à bois, 110 pour un niveau du dépôt.
    expect(parseState(old(3, { coins: 1000, storage: { bois: 2, planches: 1 } }), 0).coins).toBe(1000 + 90 + 225 + 110);
    expect(parseState(old(3, { coins: 1000 }), 0).coins).toBe(1000);
    expect(parseState(old(3, { coins: 1000, run: { coins: 5, seconds: 1 }, storage: { bois: 3, planches: 0 } }), 0).run.coins).toBe(5);
  });
  it('donne leurs opérateurs aux parties qui avaient déjà une scierie et des camions', () => {
    const at = (scierie: number, camion: number, extra = {}) => parseState(old(4, { producers: { apprenti: 3, scierie, camion }, ...extra }), 0);
    expect(at(107, 101)).toMatchObject({ producers: { apprenti: 3, scierie: 107, camion: 101 }, operators: { scierie: true, etuve: false, camion: true } });
    expect(at(4, 0)).toMatchObject({ producers: { scierie: 4, camion: 1 }, operators: { scierie: true, camion: false } });
    expect(at(0, 0)).toMatchObject({ producers: { scierie: 1, camion: 1 }, operators: { scierie: false, etuve: false, camion: false } });
    // Tutoriel déjà fini : il ne revient pas. En cours : le nouveau commence au début.
    expect(at(1, 1, { tutorial: 5 }).tutorial).toBeGreaterThan(20);
    expect(at(0, 0, { tutorial: 3 }).tutorial).toBe(0);
    expect(at(1, 1, { planks: 40, stats: { planksAllTime: 100 } }).stats.soldAllTime).toBe(60);
  });
  it('corrige les valeurs absurdes', () => {
    const s = parseState({ version: SAVE_VERSION, coins: -5, wood: 'x', axe: 99, producers: { apprenti: null }, zones: ['mars'], zone: 'mars', trees: 3 }, 0);
    expect(s).toMatchObject({ coins: 0, wood: 0, axe: 6, zones: ['clairiere'], zone: 'clairiere' });
    expect(s.producers).toMatchObject({ apprenti: 0, scierie: 1, camion: 1 });
    expect(s.operators).toEqual({ scierie: false, etuve: false, camion: false });
  });
  it('reprend la copie de secours si la sauvegarde est abîmée', () => {
    const storage = memory(), state = played();
    writeSave(storage, state, 10);
    readSave(storage, 10);
    expect(storage.data.has(BACKUP_KEY)).toBe(true);
    storage.setItem(SAVE_KEY, '{"version":2,"coi');
    const r = readSave(storage, 10);
    expect(r).toMatchObject({ found: true, recovered: true });
    expect(r.state.coins).toBe(state.coins);
  });
  it('fait tourner la copie de secours, sans jamais y mettre une sauvegarde abîmée', () => {
    const storage = memory(), state = played();
    writeSave(storage, state, 10);
    state.coins = 777;
    writeSave(storage, state, 20, true);
    expect(JSON.parse(storage.data.get(BACKUP_KEY)!).savedAt).toBe(10);
    storage.setItem(SAVE_KEY, '{"version":2,');
    writeSave(storage, state, 30, true);
    expect(JSON.parse(storage.data.get(BACKUP_KEY)!).savedAt).toBe(10);
    expect(readSave(storage, 30)).toMatchObject({ recovered: false, state: { coins: 777 } });
  });
  it('survit à un stockage indisponible', () => {
    const broken: Storage = { getItem: () => { throw new Error('bloqué'); }, setItem: () => { throw new Error('plein'); }, removeItem: () => {} };
    expect(readSave(broken, 0).found).toBe(false);
    expect(writeSave(broken, createState(0), 0)).toBe(false);
  });
});
