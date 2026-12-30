// node --experimental-strip-types --test src/ui/tavern/tavern.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { entrance, nearby, residents, route, walkable } from './world.ts';
import { buy, stock } from '../../core/tavernShop.ts';

test('大厅人物使用独立的英文名和中文对白', () => {
  assert.equal(new Set(residents.map(n => n.name)).size, residents.length);
  for (const npc of residents) {
    assert.match(npc.name, /^[A-Za-z]+(?: [A-Za-z]+)*$/);
    assert.ok(npc.lines.length >= 2);
    assert.equal(new Set(npc.lines).size, npc.lines.length);
    for (const line of npc.lines) assert.match(line, /\p{Script=Han}/u);
  }
  assert.ok(residents.some(npc => npc.lines.some(line => line.includes('北谢菲尔德'))));
});

test('入口和球桌边不会误触对话，家具不能穿过', () => {
  assert.equal(nearby(entrance), undefined);
  assert.equal(nearby({ x: 1490, y: 350 }), undefined);
  for (const [x, y] of [[330, 280], [1040, 350], [395, 685], [1290, 558], [1190, 720], [180, 785]]) {
    assert.equal(walkable(x, y), false);
  }
});

test('从入口依次拜访所有 NPC，路径不穿墙，对话对象正确', () => {
  let start = entrance;
  for (const resident of residents) {
    const path = route(start, resident.approach);
    for (const point of path) {
      assert.ok(walkable(point.x, point.y), resident.name);
      assert.ok(Math.hypot(point.x - start.x, point.y - start.y) < 22, resident.name);
      start = point;
    }
    assert.equal(nearby(start), resident, resident.name);
  }
  assert.deepEqual(residents.map(n => n.destination).filter(Boolean).sort(), ['match', 'shop']);
});

test('购买扣款后不能重复购买，也不能透支', () => {
  const wallet = buy({ coins: 30, items: [] }, stock[0]);
  assert.deepEqual(wallet, { coins: 10, items: [stock[0].id] });
  assert.equal(buy(wallet, stock[1]), wallet);
  const rich = { ...wallet, coins: 100 };
  assert.equal(buy(rich, stock[0]), rich);
});
