import {test} from 'node:test';
import assert from 'node:assert/strict';
import {cardKind} from '../data/actions.ts';
import {nightCards,rivals} from '../data/zhao.ts';
import {forecastBreak} from './breakTactics.ts';
import {forecastReceive} from './receiveTactics.ts';
import {move,startDuel,previewMove} from './duel.ts';
import {breakPlans,newStage,transition,withBreakPlan} from './stageOne.ts';
import {train,acquire,equip,loadout,stock,turnPoints,unequip} from './tavernShop.ts';
import {minimumDeck,newCards,playerDeck,removalBlock,removalPrice,removeCard,restoreRemovals,rivalDeck} from './playerDeck.ts';

const ids=cards=>cards.map(c=>c.id).sort((a,b)=>a-b);
const allCards=s=>[...s.hand,...s.deck,...s.discard];
const byId=id=>nightCards.find(c=>c.id===id);
const complete=new Set(Object.keys(rivals));
const base={coins:1470,items:['ember','amber','silk','lamp'],emptySlots:['glove']};

test('12 张起始牌涵盖四类，八套首胜奖励与真实对手牌序一致，最终可集齐所有行动卡',()=>{
  const start=playerDeck({});
  assert.deepEqual(['红球','彩球','防守','巧粉'].map(kind=>start.filter(c=>cardKind(c)===kind).length),[4,4,2,2]);
  const cleared=new Set();
  for (const id of ['williams','zhao','higgins','trump','wuyize','selby','osullivan','ding']) {
    const before=playerDeck({cleared});
    const gain=newCards(id,{cleared});
    const names=ids(rivalDeck(id));
    for (const turn of rivals[id].turns) {
      for (const n of turn.ids) assert.ok(names.includes(n),id+' 缺牌 '+n);
    }
    assert.ok(gain.length && gain.some(c=>c.id>42),id);
    cleared.add(id);
    const after=playerDeck({cleared});
    assert.deepEqual(ids(after),ids([...before,...gain]));
    assert.equal(new Set(ids(after)).size,after.length);
    assert.deepEqual(newCards(id,{cleared}),[]);
    assert.deepEqual(ids(playerDeck({cleared:new Set([...cleared].reverse())})),ids(after));
  }
  assert.equal(nightCards.length,57);
  assert.deepEqual(ids(playerDeck({cleared})),ids(nightCards));
});

test('只删除行动卡，同名或已装配的巧粉不变，金额和报价随成功次数递增',()=>{
  const before=structuredClone(base);
  const w=removeCard(base,complete,33,10);
  assert.deepEqual(base,before);
  assert.deepEqual(w.removedCards,[33]);
  assert.equal(w.coins,1460);
  assert.equal(removalPrice(w),15);
  for(const bad of [33,44,0,undefined,{},'amber','33',stock[0]]) assert.equal(removeCard(w,complete,bad,15),w);
  assert.equal(removeCard(w,complete,34,10),w);
  assert.equal(removeCard(w,new Set(),53,15),w);
  const poor={...w,coins:14};
  assert.equal(removeCard(poor,complete,34,15),poor);
  const next=removeCard({...w,coins:15},complete,34,15);
  assert.deepEqual(next.removedCards,[33,34]);
  assert.equal(next.coins,0);
  assert.equal(removalPrice(next),20);
  assert.deepEqual(next.items,base.items);
  assert.deepEqual(next.emptySlots,base.emptySlots);
  assert.deepEqual(loadout(next),loadout(base));
  assert.ok(loadout(next).includes('amber'));
});

test('删掉共享行动卡后，后续首胜与重赛均不补回，练习和八关保持同一套牌',()=>{
  const cleared=new Set(['williams']);
  const w=removeCard(base,cleared,14,10);
  assert.ok(rivals.zhao.turns.flatMap(t=>t.ids).includes(14));
  assert.ok(!ids(newCards('zhao',{...w,cleared})).includes(14));
  cleared.add('zhao');
  const profile={...w,cleared};
  const expected=ids(playerDeck(profile));
  assert.deepEqual(ids(playerDeck(profile,'starter')),ids(playerDeck({})));
  assert.deepEqual(playerDeck(profile,'trump'),[]);
  for(const source of cleared) {
    assert.deepEqual(ids(playerDeck(profile,source)),ids(rivalDeck(source)).filter(id=>id!==14));
  }
  assert.ok(!expected.includes(14));
  assert.ok(expected.includes(43) && expected.includes(46) && !expected.includes(47));
  for (const id of complete) {
    const {duel}=newStage('test',[],id,profile);
    assert.deepEqual(ids(allCards(duel)),expected);
  }
  assert.deepEqual(ids(allCards(startDuel([],6,profile))),expected);
});

test('删牌至少保留 8 张和一费红彩，最小卡组反复换手也不会丢牌或卡死',()=>{
  const cleared=new Set();
  let w=base;
  for (const id of [1,9,13]) w=removeCard(w,cleared,id,removalPrice(w));
  for (const id of [11,15]) {
    assert.match(removalBlock(playerDeck(w),id),/一费/);
    assert.equal(removeCard(w,cleared,id,removalPrice(w)),w);
  }
  w=removeCard(w,cleared,19,removalPrice(w));
  assert.equal(playerDeck(w).length,minimumDeck);
  assert.equal(removeCard(w,cleared,23,removalPrice(w)),w);
  assert.deepEqual(restoreRemovals([1,1,'1',99,57,9,13,11,15,19,23],cleared),w.removedCards);
  let s=startDuel(['dealer'],6,w);
  for (let i=0;i<40;i++) {
    assert.equal(s.hand.length,7);
    assert.ok(s.hand.some(c=>c.id===11) && s.hand.some(c=>c.id===15));
    assert.deepEqual(ids(allCards(s)),ids(playerDeck(w)));
    s=move({...s,attack:0},'end');
  }
});

test('升级逐级扣费，余额不足、重复确认及满级不能多扣；更换装备不影响培养',()=>{
  let w=base;
  for (const [stat,prices] of Object.entries({hp:[20,35,50],focus:[15,30,45],ap:[55,90]})) {
    for (const [level,price] of prices.entries()) {
      const poor={...w,coins:price-1};
      assert.equal(train(poor,stat,level),poor);
      const next=train(w,stat,level);
      assert.equal(next.coins,w.coins-price);
      assert.equal(next.training[stat],level+1);
      assert.equal(train(next,stat,level),next);
      w=next;
    }
    assert.equal(train(w,stat,prices.length),w);
  }
  assert.equal(w.coins,1130);
  const butt=stock.find(item=>item.id==='spring_butt');
  const worn=acquire(w,butt);
  const empty=unequip(worn,'butt');
  assert.equal(turnPoints(loadout(worn),worn.training),9);
  assert.equal(turnPoints(loadout(empty),empty.training),8);
  assert.deepEqual(equip(empty,butt).training,w.training);
});

test('满级训练与装备叠加，开球额外行动点只保留首轮，开球、接球预告和实战一致',()=>{
  const profile={cleared:complete,training:{hp:3,focus:3,ap:2}};
  const gear=['lamp','spring_butt','silk'];
  for (const id of complete) {
    const m=newStage('test',gear,id,profile);
    const s=m.duel;
    assert.deepEqual([s.hp,s.maxHp,s.focus,s.maxFocus,s.ap,s.maxAp],[90,90,25,90,10,10]);
    const receiving=m.shot.mode==='second_aim_only';
    const forecast=receiving?forecastReceive(s,id,'攻守',true):forecastBreak(s,id,'BRK_02');
    let a=transition(m,withBreakPlan({...m.shot,potted:true,breakResult:{dZone:'D_BOT'}},breakPlans[1]));
    assert.equal(a.duel.ap,receiving?10:11);
    assert.equal(a.duel.focus,receiving?52:40);
    assert.equal(a.duel.focus,forecast.focus);
    a=transition(a,'end');
    for(let i=0;i<6 && a.phase==='opponent';i++) a=transition(a,'advance');
    assert.equal(a.phase,'player');
    assert.equal(a.duel.ap,10);
    assert.equal(a.duel.maxAp,10);
    assert.equal(a.duel.focus,forecast.focus+10+(id==='osullivan'?6:0));
  }
});

test('升级后能在 60 以上回复与攒专注，预览和结算都按训练上限截断',()=>{
  const s=startDuel([],6,{training:{hp:3,focus:3,ap:1}});
  Object.assign(s,{hp:87,focus:84,color:true,hand:[byId(15),byId(32)]});
  const one=move(s,0);
  assert.equal(previewMove(s,0).hp,90);
  assert.equal(one.hp,90);
  const two=move(one,0);
  assert.equal(two.focus,90);
  assert.equal(two.hp,90);
  assert.equal(move(two,'Q').focus,60);
  assert.deepEqual([s.hp,s.focus],[87,84]);
});
