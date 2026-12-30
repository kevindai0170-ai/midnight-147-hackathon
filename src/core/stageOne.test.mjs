// node --experimental-strip-types --test src/core/stageOne.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { breakPlans, newStage, replyCards, transition, withBreakPlan } from './stageOne.ts';
import { autoEndReason, forecast, startDuel } from './duel.ts';
import { cards, colors } from '../data/actions.ts';
import { playerDeck } from './playerDeck.ts';

function result(m, overrides={}) {
  const {requestId,mode,presetId}=m.shot;
  return {requestId,mode,presetId,potted:false,escaped:false,foul:false,summaryText:'',...overrides};
}
function begin(branchId='BRK_06',gear=[]) {
  const m=newStage('test',gear);
  const input=result(m,{breakResult:{branchId,branchTitle:branchId}});
  const start=transition(m,input);
  assert.equal(transition(start,input),start);
  return start;
}
function hand(m,...ids) {
  return {...m,duel:{...m.duel, hand:ids.map(n=>cards[n-1]),deck:cards.filter(c=>!ids.includes(c.id))}};
}
function resolve(m) {
  while (m.phase==='opponent') m=transition(m,'advance');
  return m;
}
function finisher(m, enemy=32) {
  const s=hand(m,3);
  Object.assign(s.duel,{color:false,enemy,armor:0});
  return transition(s,0);
}

test('两条实际开球路线配合三种战术，触发六项独立收益',()=>{
  const stage=newStage('break',[]);
  assert.equal(stage.shot.lockPowerAndSpin,true);
  const branches=[];
  for(const plan of breakPlans){
    for(const dZone of ['D_TOP','D_BOT']){
      const breakResult={dZone,branchId:dZone==='D_TOP'?'BRK_01':'BRK_02',branchTitle:dZone,
        powerPercent:72,tipX:0,tipY:0};
      const raw=result(stage,{breakResult});
      const mapped=withBreakPlan(raw,plan);
      branches.push(mapped.breakResult.branchId);
      assert.equal(mapped.breakResult.dZone,dZone);
      assert.equal(mapped.breakResult.branchTitle,(dZone==='D_TOP'?'D 上区':'D 下区')+' · '+plan.name+'开球');
      assert.equal(mapped.breakResult.powerPercent,72);
      assert.equal(raw.breakResult.branchTitle,dZone);
      const next=transition(stage,mapped);
      assert.equal(next.phase,'player');
      assert.ok(next.duel.log.includes(plan.name));
      assert.equal(transition(next,mapped),next);
    }
  }
  assert.deepEqual(branches,['BRK_05','BRK_06','BRK_01','BRK_02','BRK_03','BRK_04']);
  assert.equal(transition(stage,result(stage)),stage);
  assert.equal(transition(stage,result(stage,{breakResult:{branchId:'unknown'}})),stage);
  assert.equal(transition(stage,result(stage,{breakResult:{branchId:'constructor'}})),stage);
});

test('物理引擎的分数不重复扣除卡牌生命，犯规优先于进袋',()=>{
  const m=finisher(begin());
  const foul=result(m,{potted:true,foul:true,foulReason:'白球落袋',pointsScored:1,
    foulPoints:4,playerHpDelta:-4,enemyHpDelta:-1});
  assert.equal(withBreakPlan(foul,breakPlans[0]),foul);
  const next=transition(m,foul);
  assert.deepEqual([next.phase,next.duel.hp,next.duel.enemy],['opponent',m.duel.hp,45]);
  assert.match(next.duel.log,/白球落袋/);
  assert.equal(transition(next,foul),next);
  const win=transition(m,result(m,{potted:true,pointsScored:1,enemyHpDelta:-1}));
  assert.deepEqual([win.phase,win.duel.enemy],['won',0]);
});

test('各开球效果只结算一次，首轮结束后恢复基础行动点与循环意图',()=>{
  const expected=[
    [12,5,0,4,9], [0,6,15,4,16], [0,5,10,5,12],
    [0,5,0,4,12], [6,5,0,4,6], [6,5,8,4,12],
  ];
  expected.forEach((row,i)=>{
    let m=begin('BRK_0'+(i+1));
    const s=m.duel;
    assert.deepEqual([s.shield,s.ap,s.focus,s.hand.length,s.attack],row);
    assert.equal(s.hand.length+s.deck.length,12);
    for(let j=0;j<4;j++)m=resolve(transition(m,'end'));
    assert.deepEqual([m.duel.turn,m.duel.attack,m.duel.ap,m.duel.maxAp],[5,12,5,5]);
  });
  const plus=begin('BRK_03',['dealer','oak','lamp']).duel;
  assert.deepEqual([plus.hand.length,plus.shield,plus.focus,plus.ap],[6,12,20,6]);
});

test('第一关首轮 4 张，之后 5 张，保留低费红彩、手套和开球加抽，练习场手牌不变',()=>{
  for (const gear of [[],['dealer']]) {
    const size=5+gear.length;
    assert.equal(startDuel(gear).hand.length,size+1);
    for (let i=0;i<20;i++) {
      let m=begin('BRK_03',gear);
      assert.equal(m.duel.enemy,110);
      for (let turn=1;turn<=6;turn++) {
        const {hand,deck,discard}=m.duel;
        assert.equal(hand.length,size);
        assert.ok(hand.some(c=>c.cost===1 && c.type==='红'));
        assert.ok(hand.some(c=>c.cost===1 && c.type!=='红' && colors[c.type][0]>0));
        const all=[...hand,...deck,...discard];
        assert.equal(all.length,12);
        assert.deepEqual(new Set(all.map(c=>c.id)),new Set(playerDeck({}).map(c=>c.id)));
        m=resolve(transition(m,'end'));
      }
    }
  }
});

test('夜赛八关共用当前存档的牌组，已获支线牌可带回早期关卡',()=>{
  for (const rival of ['williams','zhao','trump','wuyize','higgins','osullivan','selby','ding']) {
    for (const cleared of [new Set(),new Set(['williams','zhao','trump','higgins'])]) {
      const {duel:s}=newStage('deck',cleared.size?['dealer']:[],rival,{cleared});
      const ids=[...s.hand,...s.deck].map(c=>c.id).sort((a,b)=>a-b);
      assert.deepEqual(ids,playerDeck({cleared}).map(c=>c.id).sort((a,b)=>a-b),rival);
      assert.deepEqual(ids.filter(id=>id>42),cleared.size?[43,45,46,47,48,51,52]:[]);
      assert.equal(s.hand.length,cleared.size?5:4);
      assert.ok(s.hand.some(c=>c.cost===1 && c.type==='红'));
      assert.ok(s.hand.some(c=>c.cost===1 && c.type!=='红' && colors[c.type][0]>0));
    }
  }
});

test('首张进攻牌倍率不被防守、预览消耗，怀表仅可撤回一次',()=>{
  let m=hand(begin('BRK_04',['watch']),27,3,14);
  m=transition(m,0);
  assert.equal(m.duel.firstShotBoost,true);
  assert.match(forecast(m.duel,0),/−13/);
  const hit=transition(m,0);
  assert.equal(hit.duel.enemy,97);
  assert.equal(hit.duel.firstShotBoost,false);
  assert.equal(transition(hit,0).duel.enemy,92);
  m=transition(hit,'undo');
  assert.equal(m.duel.firstShotBoost,true);
  const again=transition(m,0);
  assert.equal(transition(again,'undo'),again);
});

test('红彩交替、预览与实扣一致，防守和凝神不改球色',()=>{
  let m=hand(begin(),3,14,27,32);
  assert.equal(transition(m,1),m);
  assert.match(forecast(m.duel,0),/生命 −12/);
  m=transition(m,0);
  assert.deepEqual([m.duel.enemy,m.duel.ap,m.duel.color],[98,3,true]);
  m=transition(m,1);
  assert.equal(m.duel.color,true);
  m.duel.focus=30;
  m=transition(m,'Q');
  assert.deepEqual([m.duel.color,m.duel.ap,m.duel.focus],[true,3,0]);
  m=transition(m,0);
  assert.deepEqual([m.duel.enemy,m.duel.shield,m.duel.combo],[93,24,2]);
  m=resolve(transition(m,'end'));
  assert.deepEqual([m.duel.hp,m.duel.shield,m.duel.armor,m.duel.combo],[60,0,6,0]);
});

test('每轮逐张出牌并只结算一次，玩家的红彩状态独立保留',()=>{
  let m=transition(hand(begin(),1),0);
  const plans=[[[6,14],12,6],[[27],0,10],[[6,22],15,0],[[5,14],10,4]];
  for (const [ids,attack,guard] of plans) {
    const before=m.duel;
    assert.equal(before.attack,attack);
    m=transition(m,'end');
    const script=replyCards(before.turn);
    assert.deepEqual(script.map(x=>x.card.id),ids);
    assert.equal(script.at(-1).remaining,ids[0]===27?2:ids[1]===22?0:1);
    for (let i=0;i<ids.length;i++) {
      assert.equal(m.step,i);
      assert.equal(m.duel,before);
      for (const a of [0,'Q','undo','end']) assert.equal(transition(m,a),m);
      m=transition(m,'advance');
    }
    assert.equal(m.duel.hp,before.hp-Math.round(.3*Math.max(0,attack-before.shield)));
    assert.equal(m.duel.armor,before.armor+guard);
    assert.equal(m.duel.color,true);
    assert.equal(transition(m,'advance'),m);
  }
});

test('减攻、自动换手、普通战败',()=>{
  let m=transition(hand(begin(),28),0);
  assert.equal(m.duel.attack,6);
  assert.ok(autoEndReason(m.duel));
  m=resolve(transition(m,'end'));
  assert.equal(m.duel.hp,60);
  for(let i=0;i<32 && m.phase!=='lost';i++)m=resolve(transition(m,'end'));
  assert.equal(m.phase,'lost');
  assert.equal(m.shot,undefined);
  assert.equal(transition(m,'end'),m);
});

test('恰好 20 进入收官，超额攻击锁 1 血，进球才算胜利',()=>{
  assert.equal(finisher(begin(),33).phase,'player');
  for (const hp of [32,12]) {
    const m=finisher(begin(),hp);
    assert.equal(m.phase,'finish');
    assert.equal(m.duel.enemy,hp===32?20:1);
    assert.equal(transition(m,'end'),m);
    assert.equal(transition(m,'advance'),m);
    const shot=result(m,{potted:true});
    for(const change of [{requestId:'stale'},{mode:'break_free'},{presetId:'stage1_fin_2'}]){
      assert.equal(transition(m,{...shot,...change}),m);
    }
    const won=transition(m,shot);
    assert.equal(won.phase,'won');
    assert.equal(transition(won,shot),won);
    assert.equal(transition(newStage('other',[]),shot).phase,'opening');
  }
});

test('收官犯规或失手后恢复原意图，第三次进球仍可赢，第三次失手必败',()=>{
  let m=begin();
  for(let n=1;n<=3;n++){
    m=finisher(m);
    assert.equal(m.attempts,n);
    assert.equal(m.shot.lockPowerAndSpin,true);
    assert.equal(m.shot.presetId,'stage1_fin_'+n);
    if(n===3)assert.equal(transition(m,result(m,{potted:true})).phase,'won');
    const miss=result(m,{potted:n===1,foul:n===1});
    m=transition(m,miss);
    assert.equal(transition(m,miss),m);
    if(n<3){
      assert.deepEqual([m.phase,m.duel.enemy,m.duel.turn],['opponent',n===1?45:50,n]);
      m=resolve(m);
      assert.equal(m.duel.turn,n+1);
      assert.equal(m.duel.armor,n===1?6:10);
    }
  }
  assert.equal(m.phase,'forced');
  assert.equal(transition(m,'end'),m);
  const lost=transition(m,'advance');
  assert.deepEqual([lost.phase,lost.duel.hp,lost.shot],['lost',0,undefined]);
  assert.equal(transition(lost,0),lost);
});
