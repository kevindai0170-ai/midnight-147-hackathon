import {test} from 'node:test';
import assert from 'node:assert/strict';
import {cards, colors, describe, timing, cardKind} from '../data/actions.ts';
import {nightCards, rivals} from '../data/zhao.ts';
import {acquire, baseAp, buy, equip, equipped, loadout, loadWallet, loot, stock, slots, turnPoints, unequip} from './tavernShop.ts';
import {autoEndReason, blocked, forecast, hitSummary, move, previewMove, startDuel} from './duel.ts';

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

test('42 张牌均可结算，红彩交替且不修改撤回快照',()=>{
  assert.equal(new Set(cards.map(c=>c.name)).size,42);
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

test('全收集换手洗牌不丢牌，败北或胜利后停止结算',()=>{
  let s=startDuel(['dealer'],6,{cleared:new Set(Object.keys(rivals))});
  for(let i=0;i<12;i++){
    s.hp=60;
    s=move(s,'end');
    assert.equal(s.hand.length,7);
    assert.equal(new Set([...s.hand,...s.deck,...s.discard].map(c=>c.name)).size,nightCards.length);
  }
  for(const key of ['enemy','hp']){
    const terminal={...s,[key]:0};
    assert.equal(move(terminal,'end'),terminal);
  }
});

const byName = name => cards.find(c=>c.name===name);

test('每回合只计算穿戴中的行动点加成，换装、卸下及回合重置同步生效',()=>{
  assert.equal(turnPoints([]),5);
  const w={coins:0,items:['oak','spring_butt','lamp','silk']};
  const s=startDuel(loadout(w));
  assert.deepEqual([s.maxAp,s.ap],[8,8]);
  const next=move({...s,ap:0},'end');
  assert.deepEqual([next.turn,next.ap,next.maxAp,next.focus],[2,8,8,20]);
  const changed=equip(w,stock.find(o=>o.id==='oak'));
  assert.equal(turnPoints(loadout(changed)),7);
  assert.equal(turnPoints(loadout(unequip(changed,'glove'))),6);
  assert.equal(s.maxAp,8);
});

test('每次只结算一张，三档消耗可以连打，不能预支行动点',()=>{
  assert.deepEqual([...new Set(cards.map(c=>c.cost))].sort(),[1,2,3]);
  const s=startDuel([]);
  s.hand=['稳健推红','黑球重炮','长台狙击','沉着架杆'].map(byName);
  const red=move(s,0);
  assert.deepEqual([red.ap,red.turn,red.hand.length,red.discard.length],[4,1,3,1]);
  const black=move(red,0);
  assert.deepEqual([black.ap,black.combo,black.turn,black.hand.length],[1,2,1,2]);
  assert.equal(blocked(black,black.hand[0]),'行动点不足');
  assert.equal(move(black,0),black);
  assert.equal(autoEndReason(black),'');
  const last=move(black,1);
  assert.equal(last.ap,0);
  assert.equal(autoEndReason(last),'行动点已用尽');
  const next=move(last,'end');
  assert.deepEqual([next.turn,next.hp,next.ap,next.combo],[2,48,baseAp,0]);
  assert.match(next.log,/自动换手/);
});

test('只剩点数不足的可用球色时换手，不能被其他球色或生命限制误导',()=>{
  const s={...startDuel([]),ap:1,hp:8,hand:['长台狙击','绿球绕库','孤注巧粉'].map(byName)};
  assert.equal(autoEndReason(s),'行动点不足');
  assert.equal(autoEndReason({...s,color:true}),'');
  assert.equal(autoEndReason({...s,hp:9}),'');
  assert.equal(autoEndReason({...s,ap:2}),'');
  assert.equal(autoEndReason({...s,hand:[]}),'手牌已打完');
  assert.equal(autoEndReason({...s,hand:[],focus:30}),'');
  assert.equal(autoEndReason({...s,hand:[byName('绿球绕库')]}),'没有符合条件的牌');
  assert.equal(autoEndReason({...s,hp:0}),'');
  assert.equal(autoEndReason({...s,enemy:0}),'');
});

test('先结算装备返还和补牌再判断换手，返还不能突破上限或抵扣首付',()=>{
  const s={...startDuel(['rail','star']),ap:1,hand:[byName('借库翻袋')],deck:[byName('绿球绕库')]};
  const next=move(s,0);
  assert.deepEqual([next.ap,next.hand[0].name,autoEndReason(next)],[1,'绿球绕库','']);
  const short={...next,hand:[byName('反角收黑')]};
  assert.equal(move(short,0),short);
  assert.equal(autoEndReason(short),'行动点不足');
  const boost=move({...s,ap:baseAp,hand:[byName('午夜加速')]},0);
  assert.equal(boost.ap,baseAp);
  const focused=move({...s,ap:baseAp,focus:30},'Q');
  assert.equal(focused.ap,baseAp);
  const empty={...s,ap:0,focus:30};
  assert.equal(move(empty,'Q'),empty);
  assert.equal(autoEndReason(empty),'行动点已用尽');
});

test('手动结束和末点斩杀互斥，结算后不会再自动反击',()=>{
  const s={...startDuel([]),enemy:1,armor:0,ap:1,hand:[byName('稳健推红')]};
  const win=move(s,0);
  assert.equal(win.enemy,0);
  assert.equal(autoEndReason(win),'');
  assert.equal(move(win,'end'),win);
  const manual=move(s,'end');
  assert.equal(manual.hp,43);
  assert.equal(manual.turn,2);
  assert.doesNotMatch(manual.log,/自动换手/);
});

test('42 个卡面编号各对应一幅图，所有卡牌都具备技法、效果、时机与独立打法',()=>{
  assert.deepEqual(cards.map(c=>c.id).sort((a,b)=>a-b), Array.from({length:42},(_,i)=>i+1));
  assert.equal(new Set(cards.map(c=>c.tip)).size,cards.length);
  for(const card of cards){
    assert.ok(card.style && timing(card) && card.tip && describe(card).length>1);
    assert.ok(['红球','彩球','防守','巧粉'].includes(cardKind(card)));
    assert.doesNotMatch(describe(card),/undefined|NaN/);
  }
  assert.match(describe(byName('黄球筑垒')),/16 点护盾/);
  assert.match(describe(byName('低杆回拉')),/\+20/);
  assert.match(describe(byName('粉球穿心')),/穿盾攻击 23/);
});

test('六张新牌的条件收益、支付代价与临界值',()=>{
  function state(name,patch={}){
    return {...startDuel([]), armor:0,hand:[byName(name)],...patch};
  }
  assert.equal(move(state('连环追红'),0).ap,baseAp-1);
  assert.equal(move(state('连环追红',{combo:2}),0).ap,baseAp);
  const bash=move(state('借盾冲阵',{shield:9,gear:['frost']}),0);
  assert.equal(bash.enemy,240-5-4);
  assert.equal(bash.shield,13);
  assert.equal(move(state('绝境回春',{hp:30,color:true}),0).hp,46);
  assert.equal(move(state('绝境回春',{hp:31,color:true}),0).hp,37);
  assert.equal(move(state('乘浪追蓝',{combo:1,color:true}),0).hand.length,0);
  assert.equal(move(state('乘浪追蓝',{combo:3,color:true}),0).hand.length,2);
  assert.equal(move(state('反手设局',{combo:1,color:true}),0).attack,17);
  assert.equal(move(state('反手设局',{combo:1,color:false}),0).attack,7);
  assert.equal(move(state('反手设局',{combo:3,color:true}),0).attack,7);
  const poor=state('孤注巧粉',{hp:8,shield:90});
  assert.equal(blocked(poor,poor.hand[0]),'生命不足');
  assert.equal(move(poor,0),poor);
  const last=move({...poor,hp:9,ap:1},0);
  assert.deepEqual([last.hp,last.shield,last.ap,last.hand.length],[1,90,3,2]);
});

test('详情预览不改变手牌、牌堆和触发记录，实战与预览一致',()=>{
  const s=startDuel(['relay_tip','rail']);
  s.hand=[byName('反角收黑')];
  assert.equal(forecast(s,0),'');
  s.color=true;
  s.combo=1;
  s.discard=s.deck;
  s.deck=[];
  const before=structuredClone(s);
  const prediction=forecast(s,0);
  assert.deepEqual(s,before);
  const after=move(s,0);
  assert.equal(after.enemy,195);
  assert.equal(after.ap,baseAp);
  assert.equal(after.hand.length,1);
  assert.deepEqual(after.used,['rail']);
  assert.equal(prediction,'敌方生命 −45 · 敌方盾 −15 · 抽 1 张');
});

test('配置只能穿戴已持有装备，卸下和掉落保留原有槽位及金币',()=>{
  const w={coins:65,items:[]};
  assert.equal(equip(w,stock[0]),w);
  const bought=buy(buy(w,stock[0]),stock[3]);
  const empty=unequip(bought,'tip');
  assert.deepEqual(loadout(empty),[]);
  assert.deepEqual(empty.items,bought.items);
  const bag=acquire(empty,stock[4],false);
  assert.equal(equipped(bag,'tip'),undefined);
  assert.equal(bag.items.length,3);
  const changed=equip(bag,stock[0]);
  assert.equal(changed.coins,25);
  assert.deepEqual(loadout(changed),['relay_tip']);
  const win=acquire(changed,stock[5]);
  assert.deepEqual(loadout(win),['echo']);
  assert.equal(win.items.length,4);
  assert.deepEqual(loadout(acquire(win,stock[1],false)),['echo']);
});

test('读取旧版装备顺序并持久化主动卸下的槽位',t=>{
  const previous=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  let save={coins:42,items:['frost','relay_tip','counter','bad_id']};
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:()=>JSON.stringify(save)}});
  t.after(()=>{
    if(previous) Object.defineProperty(globalThis,'localStorage',previous);
    else delete globalThis.localStorage;
  });
  const w=loadWallet();
  assert.deepEqual(loadout(w),['relay_tip','counter']);
  save=unequip(w,'tip');
  assert.deepEqual(loadout(loadWallet()),['counter']);
  assert.deepEqual(loadWallet().items,['frost','relay_tip','counter']);
});

test('夜赛只折算穿过护盾的攻击，出牌预览、实际扣血与原有消耗一致',()=>{
  for(const card of cards) for(const armor of [0,8,100]){
    const state={...startDuel(['bow','counter']),armor,combo:2,hand:[card],
      color:!!colors[card.type][0] && card.type!=='红',hp:41};
    const night={...state,night:true};
    const original=move(state,0);
    const hit=move(night,0);
    const through=state.enemy-original.enemy;
    const scaled=through?Math.max(1,Math.round(.4*through)):0;
    const expected=scaled<=30?scaled:30+Math.round((scaled-30)/4);
    assert.equal(state.enemy-hit.enemy,expected,card.name);
    assert.equal(hit.roundDamage??0,expected);
    assert.equal(previewMove(night,0).enemy,hit.enemy);
    for(const field of ['hp','ap','shield','armor','focus','combo','color','attack']){
      assert.equal(hit[field],original[field],card.name+' '+field);
    }
  }
});

test('夜赛同轮超过 30 的部分保留四分之一，护盾、凝神、换手和解球分别结算',()=>{
  // A 5-point red with a 45-point follow-up bonus. No deck inspection needed.
  const red=cards[0];
  const s={...startDuel([]),night:true,armor:0,focus:30,hand:[red],next:45,roundDamage:20};
  const base=structuredClone(s);
  const preview=previewMove(s,0);
  const m=move(s,0);
  assert.deepEqual(s,base);
  assert.equal(s.enemy-m.enemy,13); // 10 ordinary + round(10/4)
  assert.equal(preview.enemy,m.enemy);
  assert.equal(m.roundDamage,33);
  assert.equal(move(m,'Q').roundDamage,33);
  const next=move(m,'end',0);
  assert.equal(next.roundDamage,0);
  assert.equal(s.enemy-move({...s,roundDamage:0},0).enemy,20);
  assert.equal(s.enemy-move({...s,roundDamage:30},0).enemy,5);
  assert.equal(s.enemy-move({...s,roundDamage:30,next:0},0).enemy,1);
  assert.equal(s.enemy-move({...s,night:false},0).enemy,50);
  assert.equal(s.enemy-move({...s,nightWatch:true,enemyFloor:0},0).enemy,20);
  const shielded=move({...s,armor:55},0);
  assert.deepEqual([shielded.enemy,shielded.armor,shielded.roundDamage],[s.enemy,5,20]);
});

test('逐杆记录区分攻击、穿盾、格挡和扣血，防守不报零伤害',()=>{
  assert.equal(hitSummary(0,0,0),'');
  assert.equal(hitSummary(11,11,0),'攻击 11 · 格挡 11 · 无伤');
  assert.equal(hitSummary(20,12,5,8),'攻击 20 · 穿盾 8 · 格挡 12 · 生命 −5');
});
