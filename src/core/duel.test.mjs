import {test} from 'node:test';
import assert from 'node:assert/strict';
import {cards, colors, describe} from '../data/actions.ts';
import {buy, equip, equipped, loot, stock, slots} from './tavernShop.ts';
import {move, startDuel} from './duel.ts';

test('六槽各五件，掉落不重复，集齐后不再掉落',()=>{
  assert.equal(new Set(stock.map(o=>o.id)).size,30);
  for(const slot in slots) assert.equal(stock.filter(o=>o.slot===slot).length,5);
  const all=loot({coins:0,items:[]},40).map(o=>o.id);
  assert.equal(new Set(all).size,30);
  assert.deepEqual(loot({coins:0,items:all},3),[]);
  assert.equal(loot({coins:0,items:all.slice(2)},3).length,2);
});

test('同槽替换保留旧装备且免费换回',()=>{
  const w=buy(buy({coins:40,items:[]},stock[0]),stock[3]);
  assert.equal(equipped(w,'tip'),stock[3]);
  const back=equip(w,stock[0]);
  assert.equal(equipped(back,'tip'),stock[0]);
  assert.equal(back.coins,0);
  assert.equal(back.items.length,2);
});

test('36 张牌均可结算，红彩交替且不修改撤回快照',()=>{
  assert.equal(new Set(cards.map(c=>c.name)).size,36);
  for(const c of cards){
    const s=startDuel([]);
    s.hand=[c];
    s.color=!!colors[c.type][0] && c.type!=='红';
    const before=structuredClone(s);
    const next=move(s,0);
    assert.deepEqual(s,before);
    assert.notEqual(s,next);
    assert.equal(next.color,colors[c.type][0]?!s.color:s.color);
    assert.ok(!describe(c).includes('NaN'));
    if(colors[c.type][0]){
      s.color=!s.color;
      assert.equal(move(s,0),s);
    }
  }
});

test('回声每回合只复制一次彩球效果，凝神消耗专注并触发后把',()=>{
  const s=startDuel(['echo','spring_butt']);
  s.color=true;
  s.focus=30;
  s.hand=['低杆回拉','稳健推红','低杆回拉'].map(name=>cards.find(c=>c.name===name));
  const q=move(s,'Q');
  assert.equal(q.focus,0);
  assert.equal(q.shield,6);
  const first=move(q,0);
  assert.equal(first.next,30);
  const second=move(move(first,0),0);
  assert.equal(second.next,20);
  const end=move(second,'end');
  assert.equal(end.combo,0);
  assert.equal(end.next,0);
  assert.deepEqual(end.used,[]);
});

test('换手洗牌不丢牌，败北或胜利后停止结算',()=>{
  let s=startDuel(['dealer']);
  for(let i=0;i<12;i++){
    s.hp=60;
    s=move(s,'end');
    assert.equal(s.hand.length,7);
    assert.equal(new Set([...s.hand,...s.deck,...s.discard].map(c=>c.name)).size,36);
  }
  for(const key of ['enemy','hp']){
    const terminal={...s,[key]:0};
    assert.equal(move(terminal,'end'),terminal);
  }
});
