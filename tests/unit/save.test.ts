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
  g.buyAxe(); g.buyProducer('apprenti', 12); g.buyUpgrade('pierre'); g.buyZone('sapiniere'); g.buyNursery(); g.buyStorage('bois', 2);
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
  it('migre une sauvegarde de version 2 sans rien perdre des stocks ni sauter d\'objectif', () => {
    const { storage: _, ...v2 } = { ...createState(0), version: 2, wood: 9e6, planks: 4e6, goal: 6 };
    const s = parseState(JSON.parse(JSON.stringify(v2)), 0);
    expect(s).toMatchObject({ version: SAVE_VERSION, wood: 9e6, planks: 4e6, storage: { bois: 0, planches: 0 } });
    expect(GOALS[s.goal]!.id).toBe('g7');
    expect(parseState({ ...v2, goal: 3 }, 0).goal).toBe(3);
    expect(parseState({ ...v2, goal: 25 }, 0).goal).toBe(GOALS.length);
  });
  it('corrige les valeurs absurdes', () => {
    const s = parseState({ version: SAVE_VERSION, coins: -5, wood: 'x', axe: 99, producers: { apprenti: null }, zones: ['mars'], zone: 'mars', trees: 3 }, 0);
    expect(s).toMatchObject({ coins: 0, wood: 0, axe: 6, zones: ['clairiere'], zone: 'clairiere' });
    expect(s.producers.apprenti).toBe(0);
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
