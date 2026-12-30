import { loadWallet, storageKey, type Wallet } from '../../core/tavernShop.ts';
import fullClear from '../../data/test-saves/full-clear.json' with { type: 'json' };
import { progressKey, readProgress } from './levels.ts';

// Slot 1 keeps both original keys, including saves made before the title menu.
function slotKey(key: string, id: number) {
  return id === 1 ? key : key + '.' + id;
}

export function loadProgress(id: number) {
  try { return readProgress(localStorage.getItem(slotKey(progressKey, id))); }
  catch { return new Set<string>(); }
}

export function listSaves() {
  const ids = new Set<number>();
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key) continue;
      for (const base of [storageKey, progressKey]) {
        if (key === base) ids.add(1);
        if (key.startsWith(base + '.')) {
          const id = Number(key.slice(base.length + 1));
          if (Number.isSafeInteger(id) && id > 1 && key === slotKey(base, id)) ids.add(id);
        }
      }
    }
  } catch { /* Storage may be disabled. New games can still run in memory. */ }
  return [...ids].map(id => {
    const key = slotKey(storageKey, id);
    let saved = 0;
    try {
      const time = JSON.parse(localStorage.getItem(key) ?? 'null')?.saved;
      if (Number.isSafeInteger(time)) saved = time;
    } catch { /* Keep valid progress even if the inventory is damaged. */ }
    const cleared=loadProgress(id);
    return { id, saved, wallet: loadWallet(key,cleared), cleared };
  }).sort((a, b) => b.saved - a.saved || b.id - a.id);
}

export type Save = ReturnType<typeof listSaves>[number];

export function newSave(): Save {
  const id = listSaves().reduce((max, save) => Math.max(max, save.id), 0) + 1;
  return { id, saved: 0, wallet: { coins: 30, items: [] }, cleared: new Set() };
}

export const fullClearSummary = {
  wins: fullClear.cleared.length,
  gear: fullClear.wallet.items.length,
  coins: fullClear.wallet.coins,
};

// Only an explicit menu action copies the fixture. Returning players keep their spending and loadout.
export function newFullClearSave(): Save {
  return {
    ...newSave(),
    wallet: structuredClone(fullClear.wallet),
    cleared: new Set(fullClear.cleared),
  };
}

export function saveGame(id: number, wallet: Wallet, cleared: ReadonlySet<string>) {
  localStorage.setItem(slotKey(storageKey, id), JSON.stringify({ ...wallet, saved: Date.now() }));
  localStorage.setItem(slotKey(progressKey, id), JSON.stringify([...cleared]));
}
