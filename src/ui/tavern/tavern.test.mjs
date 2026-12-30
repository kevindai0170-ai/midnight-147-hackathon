// node --experimental-strip-types --test src/ui/tavern/tavern.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { booths, boothRows, conversation, emptySeats, interaction, roundSeats, roundTables, entrance, guestAt, nearby, residents, route, targetAt, walkable } from './world.ts';
import { buy, stock } from '../../core/tavernShop.ts';
import { levels, missingOpponents, opponent, progressKey, readProgress, unlockCondition } from './levels.ts';
import { deckEntries, opponentAP, opponentPlans } from './opponentDecks.ts';

const available = cleared => levels.filter(node => !cleared.has(node.id) &&
  !missingOpponents(node, cleared).length).map(node => node.id);

test('每位对手有独立的中英文姓名、称号、打法与五项属性', () => {
  for (const key of ['name', 'english', 'nickname', 'style']) {
    const values = levels.map(node => node[key].trim());
    assert.ok(values.every(Boolean));
    assert.equal(new Set(values).size, 8);
  }
  for (const node of levels) {
    assert.equal(node.ratings.length, 5);
    assert.ok(node.ratings.every(value => Number.isInteger(value) && value >= 1 && value <= 5));
  }
  assert.deepEqual(opponent('wuyize').ratings, [5, 2, 5, 4, 3]);
});

test('八份对手档案按首次出牌排序，重复牌的张数和出场轮次分开统计', () => {
  assert.equal(opponentAP, 3);
  const sizes = { williams: 7, zhao: 9, trump: 8, wuyize: 13, higgins: 8, osullivan: 12, selby: 10, ding: 11 };
  for (const { id } of levels) {
    const { hp, shield, lethal, rounds } = opponentPlans[id];
    assert.ok(hp > lethal && lethal > 0 && shield >= 0);
    assert.equal(rounds.length, 4);
    const entries = deckEntries(id);
    assert.deepEqual(entries.map(item => item.card.id), [...new Set(rounds.flat())]);
    assert.equal(entries.reduce((total, entry) => total + entry.count, 0), sizes[id]);
  }
  const yellow = deckEntries('wuyize').find(entry => entry.card.id === 14);
  assert.equal(yellow.count, 4);
  assert.deepEqual(yellow.rounds, [1, 3, 4]);
});

test('威廉姆斯是唯一入口，打完赵心童同时开放三位对手', () => {
  const cleared = new Set();
  assert.deepEqual(available(cleared), ['williams']);
  cleared.add('williams');
  assert.deepEqual(available(cleared), ['zhao']);
  cleared.add('zhao');
  assert.deepEqual(available(cleared), ['trump', 'wuyize', 'higgins']);
  assert.deepEqual(missingOpponents(opponent('osullivan'), cleared), [opponent('wuyize')]);
  assert.deepEqual(missingOpponents(opponent('selby'), cleared), [opponent('wuyize')]);

  cleared.add('trump');
  cleared.add('higgins');
  assert.deepEqual(available(cleared), ['wuyize']);
  cleared.add('wuyize');
  assert.deepEqual(available(cleared), ['osullivan', 'selby']);
});

test('奥沙利文与塞尔比可按任意顺序打，两人都通关才解锁丁俊晖，旁支不影响决赛', () => {
  const final = opponent('ding');
  for (const [first, second] of [['osullivan', 'selby'], ['selby', 'osullivan']]) {
    const cleared = new Set(['williams', 'zhao', 'wuyize']);
    assert.deepEqual(missingOpponents(final, cleared).map(node => node.id), ['osullivan', 'selby']);
    cleared.add(first);
    assert.deepEqual(missingOpponents(final, cleared).map(node => node.id), [second]);
    cleared.add(second);
    assert.deepEqual(missingOpponents(final, cleared), []);
    cleared.add('ding');
    assert.deepEqual(available(cleared), ['trump', 'higgins']);
  }
});

test('解锁条件只点名已露面的对手，决赛只提示还没击败的人', () => {
  const cleared = new Set();
  const hint = id => unlockCondition(opponent(id), cleared);
  assert.equal(hint('williams'), null);
  assert.equal(hint('zhao'), '击败马克·威廉姆斯');
  assert.equal(hint('trump'), '击败下方相连的对手');
  assert.equal(hint('ding'), '击败下方相连的两位对手');
  cleared.add('williams');
  for (const id of ['trump', 'wuyize', 'higgins']) assert.equal(hint(id), '击败赵心童');
  cleared.add('zhao');
  assert.equal(hint('selby'), '击败吴宜泽');
  cleared.add('wuyize');
  assert.equal(hint('ding'), '击败奥沙利文和塞尔比');
  for (const id of ['osullivan', 'selby']) {
    cleared.add(id);
    assert.equal(hint('ding'), id === 'osullivan' ? '还需击败塞尔比' : '还需击败奥沙利文');
    cleared.delete(id);
  }
  cleared.add('osullivan');
  cleared.add('selby');
  assert.equal(hint('ding'), null);
});

test('八人路线单独保存，只恢复前置齐全的胜场，忽略损坏、重复和旧记录', () => {
  assert.notEqual(progressKey, 'midnight147.break-off.v1');
  for (const raw of [null, '[', '{}', '["ding","selby","higgins","invalid"]', '["apprentice","cut","long"]']) {
    assert.equal(readProgress(raw).size, 0);
  }
  assert.deepEqual([...readProgress('["ding","williams","zhao","zhao","trump","selby"]')],
    ['williams', 'zhao', 'trump']);
  const ids = levels.map(node => node.id);
  assert.equal(new Set(ids).size, 8);
  for (let mask = 0; mask < 256; mask++) {
    const wins = ids.filter((_, i) => mask & (1 << i)).reverse();
    const cleared = readProgress(JSON.stringify(wins));
    const hidden = levels.filter(node => missingOpponents(node, cleared).length);
    for (const node of levels) {
      assert.equal(cleared.has(node.id), wins.includes(node.id) &&
        node.requires.every(id => cleared.has(id)));
      const hint = unlockCondition(node, cleared);
      assert.equal(hint !== null, hidden.includes(node));
      if (hint) assert.ok(hidden.every(other => !hint.includes(other.title)));
    }
  }
  assert.deepEqual([...readProgress(JSON.stringify([...ids].reverse()))], ids);
});

test('大厅人物使用独立的英文名和中文对白', () => {
  assert.equal(new Set(residents.map(n => n.name)).size, residents.length);
  for (const npc of residents) {
    assert.match(npc.name, /^[A-Za-z]+(?: [A-Za-z]+)*$/);
    if (npc.destination === 'match') assert.deepEqual(npc.lines, ['试试新调的酒——The Break-off?']);
    else assert.ok(npc.lines.length >= 2);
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

test('吧凳、圆桌椅与空卡座均可到达，点击和 E 指向同一张空座或同一位客人',()=>{
  assert.deepEqual(['stool','chair','bench'].map(k=>emptySeats.filter(s=>s.kind===k).length),[9,11,2]);
  assert.equal(interaction(entrance),undefined);
  let start=entrance;
  for (const target of [...emptySeats,...residents]) {
    const seat='kind' in target;
    const label=seat?target.kind+' '+target.x+','+target.y:target.name;
    if (seat) assert.equal(walkable(target.x,target.y),false,label);
    assert.equal(targetAt(target.x,target.y-(seat?0:51)),target,label);
    assert.equal(interaction(target.approach),target,label);
    for (const next of route(start,target.approach)) {
      for (let step=1;step<=8;step++) {
        assert.ok(walkable(start.x+(next.x-start.x)*step/8,start.y+(next.y-start.y)*step/8),label);
      }
      start=next;
    }
    assert.equal(interaction(start),target,label);
  }
});

test('走廊保持通畅，沙发靠背、桌脚、台球杆和柜台边缘阻挡脚步',()=>{
  for (const [x,y] of boothRows) {
    for (const dx of [-98,0,98]) for (const dy of [-63,78]) assert.equal(walkable(x+dx,y+dy),false);
  }
  for (const [x,y] of [[1090,183],[1540,311],[1290,354],[492,244],[154,622],[587,600],[305,785]]) {
    assert.equal(walkable(x,y),false);
  }
  for(let x=1000;x<1550;x+=3) assert.equal(walkable(x,160),true);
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
  assert.deepEqual(residents.map(n => n.destination).filter(Boolean).sort(), ['match', 'shop', 'training']);
  const owner=residents.find(n=>n.role==='老板');
  assert.equal(owner.destination,'training');
  assert.equal(guestAt(owner.x,owner.y-100),owner);
});

test('购买扣款后不能重复购买，也不能透支', () => {
  const wallet = buy({ coins: 30, items: [] }, stock[0]);
  assert.deepEqual(wallet, { coins: 10, items: [stock[0].id] });
  assert.equal(buy(wallet, stock[1]), wallet);
  const rich = { ...wallet, coins: 100 };
  assert.equal(buy(rich, stock[0]), rich);
});
