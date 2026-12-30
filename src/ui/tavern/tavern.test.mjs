// node --experimental-strip-types --test src/ui/tavern/tavern.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { booths, boothRows, conversation, roundSeats, roundTables, entrance, guestAt, nearby, residents, route, walkable } from './world.ts';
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
  for (const [x, y] of [[330, 280], [1290, 260], [905, 245], [1516, 323], [180, 785]]) {
    assert.equal(walkable(x, y), false);
  }
});

test('右侧卡座两排三列，圆桌错落，中央与排间通道畅通', () => {
  assert.equal(boothRows.length, 6);
  assert.equal(new Set(boothRows.map(([x]) => x)).size, 3);
  assert.equal(new Set(boothRows.map(([, y]) => y)).size, 2);
  assert.equal(roundTables.length, 6);
  assert.equal(new Set(roundTables.map(([, y]) => y)).size, roundTables.length);
  for (const [x, y] of [...booths, ...roundTables]) assert.equal(walkable(x, y + 15), false);
  for (let y = 325; y <= entrance.y; y += 5) assert.ok(walkable(entrance.x, y));
  for (let x = 811; x < 1590; x += 5) {
    for (const y of [378, 571, 803]) assert.ok(walkable(x, y));
  }
});

test('斜放的椅子不会被穿过，六张圆桌之间仍可绕行到装备台', () => {
  for (const [x, y] of roundSeats) assert.equal(walkable(x, y), false);
  let start = entrance;
  for (const [x, y] of [[491, 820], [415, 672], [281, 591], [225, 760]]) {
    const path = route(start, { x, y });
    assert.ok(path.every(p => walkable(p.x, p.y)));
    start = path.at(-1);
    assert.ok(Math.hypot(start.x - x, start.y - y) < 8);
  }
  assert.equal(nearby(start)?.destination, 'shop');
});

test('同桌客人各有可点选的面部和可独立触发的交互位置', () => {
  const counts = booths.map(([x, y]) => residents.filter(n =>
    Math.abs(n.x - x) < 93 && Math.abs(n.y - y) < 60).length);
  assert.ok(counts.every(count => count >= 2));
  assert.ok(counts.includes(4));
  for (const npc of residents) {
    for (const offset of [-12, 0, 12]) {
      assert.equal(guestAt(npc.x + offset, npc.y - 51), npc, npc.name);
      assert.equal(nearby({ x: npc.approach.x + offset, y: npc.approach.y }), npc, npc.name);
    }
    assert.ok(walkable(npc.approach.x, npc.approach.y), npc.name);
  }
  assert.equal(guestAt(entrance.x, entrance.y), undefined);
});

test('同桌客人轮流发言，其他人看向说话的人，独坐客人保持自己的动作', () => {
  const parties = [roundTables[0], ...booths].map(([x, y]) =>
    residents.filter(n => Math.abs(n.x - x) < 93 && Math.abs(n.y - y) < 60));
  assert.deepEqual(parties.map(p => p.length), [2, 4, 3, 3, 2, 3, 3, 2]);
  for (const party of parties) {
    const speakers = new Set();
    for (let t = 0; t < 16; t += 0.25) {
      const talking = party.filter(n => conversation(n, t)?.speaking);
      assert.equal(talking.length, 1);
      const [speaker] = talking;
      speakers.add(speaker);
      for (const guest of party) {
        const { focus, progress } = conversation(guest, t);
        assert.ok(focus !== guest && party.includes(focus));
        assert.ok(progress >= 0 && progress < 1);
        if (guest !== speaker) assert.equal(focus, speaker);
      }
    }
    assert.equal(speakers.size, party.length);
  }
  const grouped = new Set(parties.flat());
  for (const npc of residents.filter(n => !grouped.has(n))) {
    assert.equal(conversation(npc, 1), undefined, npc.name);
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
