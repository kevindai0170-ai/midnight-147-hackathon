import { test } from 'node:test';
import assert from 'node:assert/strict';
import legacyClear from '../../data/test-saves/clear-legacy.json' with { type: 'json' };
import { loadout, stock, storageKey, train } from '../../core/tavernShop.ts';
import { playerDeck, removalPrice, removeCard } from '../../core/playerDeck.ts';
import { levels, progressKey } from './levels.ts';
import { listSaves, newFullClearSave, newSave, saveGame } from './saves.ts';

function storage(t, initial) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const rows = new Map(initial);
  const value = {
    get length() { return rows.size; },
    key: i => [...rows.keys()][i] ?? null,
    getItem: key => rows.get(key) ?? null,
    setItem: (key, data) => rows.set(key, data),
  };
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous);
    else delete globalThis.localStorage;
  });
  return rows;
}

test('新游戏独立保存，原有进度、装备和手动卸下的槽位不变，继续游戏载入最近一次', t => {
  const wallet = { coins: 125, items: ['guide'], emptySlots: ['shaft'] };
  const rows = storage(t, [[storageKey, JSON.stringify(wallet)], [progressKey, '["williams","zhao"]']]);
  const fresh = newSave();
  assert.equal(fresh.id, 2);
  assert.equal(fresh.wallet.coins, 30);
  assert.equal(fresh.cleared.size, 0);
  t.mock.method(Date, 'now', () => 100);
  saveGame(fresh.id, fresh.wallet, fresh.cleared);
  assert.deepEqual(JSON.parse(rows.get(storageKey)), wallet);
  const [latest, old] = listSaves();
  assert.equal(latest.id, 2);
  assert.deepEqual(old.wallet, wallet);
  assert.deepEqual([...old.cleared], ['williams', 'zhao']);
  Date.now.mock.mockImplementation(() => 200);
  saveGame(old.id, old.wallet, new Set([...old.cleared, 'wuyize']));
  assert.deepEqual(listSaves().map(s => [s.id, s.cleared.size]), [[1, 3], [2, 0]]);
  assert.equal(newSave().id, 3);
});

test('全装备通关档可从空白环境创建，读档后保留 999999 金币、八胜、所有装备与行动卡', t => {
  const rows = storage(t, []);
  const demo = newFullClearSave();
  assert.equal(rows.size, 0);
  assert.equal(demo.id, 1);
  saveGame(demo.id, demo.wallet, demo.cleared);
  const [{ wallet, cleared }] = listSaves();
  assert.deepEqual(wallet, demo.wallet);
  assert.equal(wallet.coins, 999999);
  assert.deepEqual([...cleared], levels.map(level => level.id));
  assert.equal(cleared.size, 8);
  assert.equal(wallet.items.length, 30);
  assert.deepEqual(new Set(wallet.items), new Set(stock.map(item => item.id)));
  assert.deepEqual(loadout(wallet), ['ember','rail','spring_butt','star','silk','lamp']);
  assert.equal(playerDeck({ ...wallet, cleared }).length, 57);
  assert.equal(wallet.training, undefined);
  assert.equal(wallet.removedCards, undefined);
});

test('通关档消费可续玩，再建通关档不覆盖旧档或普通档', t => {
  const rows = storage(t, [[storageKey, '{"coins":53,"items":["amber"]}'], [progressKey, '["williams"]']]);
  const demo = newFullClearSave();
  assert.equal(demo.id, 2);
  const spent = removeCard(train(demo.wallet, 'hp', 0), demo.cleared, 45, 10);
  saveGame(demo.id, spent, demo.cleared);
  demo.wallet.items.pop();
  demo.cleared.clear();
  const again = newFullClearSave();
  assert.equal(again.id, 3);
  assert.equal(again.wallet.coins, 999999);
  assert.equal(again.wallet.items.length, 30);
  assert.equal(again.cleared.size, 8);
  const [latest] = listSaves();
  assert.equal(latest.id, 2);
  assert.equal(latest.wallet.coins, 999969);
  assert.deepEqual(latest.wallet.training, {hp:1});
  assert.deepEqual(latest.wallet.removedCards, [45]);
  assert.equal(latest.wallet.items.length, 30);
  assert.equal(rows.get(storageKey), '{"coins":53,"items":["amber"]}');
  assert.equal(rows.get(progressKey), '["williams"]');
  assert.deepEqual(newSave().wallet, { coins: 30, items: [] });
});

test('原通关样本与全装备通关档可并存，两者穿戴相同且各有独立余额', t => {
  storage(t, [[storageKey, JSON.stringify(legacyClear.wallet)], [progressKey, JSON.stringify(legacyClear.cleared)]]);
  const demo = newFullClearSave();
  saveGame(demo.id, demo.wallet, demo.cleared);
  const [full, old] = listSaves();
  assert.deepEqual(full.cleared, old.cleared);
  assert.deepEqual(loadout(full.wallet), loadout(old.wallet));
  assert.deepEqual(old.wallet, legacyClear.wallet);
  assert.equal(full.wallet.coins, 999999);
  assert.equal(old.wallet.coins, 1470);
  assert.equal(old.wallet.items.length, 6);
});

test('只有进度的旧档可单独恢复，损坏的其他存档不会阻止开局', t => {
  const rows = storage(t, [['midnight147.firstMatch.muted', '1']]);
  assert.deepEqual(listSaves(), []);
  assert.equal(newSave().id, 1);
  rows.set(progressKey, '["williams","ding"]');
  rows.set(storageKey + '.2', '{');
  assert.deepEqual(listSaves().map(s => [...s.cleared]), [[], ['williams']]);
  assert.equal(newSave().id, 3);
});

test('旧档按首胜补发行动卡，消费、删牌计数和升级只写入当前存档',t=>{
  const legacy={coins:120,items:['amber','lamp'],emptySlots:['charm']};
  const rows=storage(t,[[storageKey,JSON.stringify(legacy)],[progressKey,'["williams","zhao"]']]);
  const {id,wallet,cleared}=listSaves()[0];
  assert.ok(playerDeck({...wallet,cleared}).some(c=>c.id===45));
  const w=removeCard(train(wallet,'ap',0),cleared,45,10);
  saveGame(id,w,cleared);
  const fresh=newSave();
  saveGame(fresh.id,fresh.wallet,fresh.cleared);
  const restored=listSaves().find(s=>s.id===id);
  assert.deepEqual(restored.wallet,{...legacy,coins:55,training:{ap:1},removedCards:[45]});
  assert.equal(removalPrice(restored.wallet),15);
  assert.ok(!playerDeck({...restored.wallet,cleared}).some(c=>c.id===45));
  assert.equal(removalPrice(fresh.wallet),10);
  assert.equal(playerDeck(fresh.wallet).length,12);
  assert.equal(fresh.wallet.training,undefined);
  rows.set(storageKey,JSON.stringify({...w,removedCards:['amber',45,45,44,58],training:{hp:-1,focus:'3',ap:12}}));
  assert.deepEqual(listSaves().find(s=>s.id===id).wallet,{...legacy,coins:55,removedCards:[45]});
});
