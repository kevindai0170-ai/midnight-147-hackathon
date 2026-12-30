import test from 'node:test';
import assert from 'node:assert/strict';
import {breakPlans,newStage,transition,withBreakPlan} from './stageOne.ts';
import {lifeLoss,takeHit,previewMove} from './duel.ts';
import {forecastBreak} from './breakTactics.ts';
import {passAfterCard,passForecast} from './turnForecast.ts';
import {cards} from '../data/actions.ts';
import {rivals} from '../data/zhao.ts';

function pass(m) {
  m=transition(m,'end');
  for(let i=0;i<4&&m.phase==='opponent';i++) m=transition(m,'advance');
  assert.equal(m.phase,'player');
  return m.duel;
}

test('六位先手对手的开球预告、实际收益、直接换手损失及下轮重置一致',()=>{
  for(const id of ['williams','zhao','trump','wuyize','selby','ding']){
    for(const gear of [[],['dealer','lamp','oak']]){
      const m=newStage('tactics',gear,id);
      const initial=structuredClone(m.duel);
      for(const plan of breakPlans) for(const dZone of ['D_TOP','D_BOT']){
        const {nextLoss,...preview}=forecastBreak(m.duel,id,plan[dZone]);
        const shot=withBreakPlan({...m.shot,breakResult:{dZone}},plan);
        const a=transition(m,shot);
        assert.equal(transition(a,shot),a);
        const {hand,ap,shield,focus,hp}=a.duel;
        const b=pass(a);
        assert.deepEqual({cards:hand.length,ap,shield,focus,loss:hp-b.hp},preview);
        assert.equal(b.hand.length,5+Number(gear.includes('dealer')));
        assert.equal(b.maxAp,initial.maxAp);
        assert.equal(b.unblocked,0);
        assert.equal(b.shield,plan[dZone]==='BRK_05'?8:0);
        assert.equal(b.reserveShield,undefined);
        if(id==='zhao') assert.equal(nextLoss,b.hp-pass({...a,duel:b}).hp);
      }
      assert.deepEqual(m.duel,initial);
    }
  }
});

test('后手三种接球战术不修改物理判定，进球、失手、犯规只发放一次收益',()=>{
  for(const id of ['higgins','osullivan']){
    const m=newStage('receive',[],id);
    assert.equal(m.shot.lockPowerAndSpin,true);
    for(const [potted,foul] of [[true,false],[false,false],[true,true]]){
      for(const [i,plan] of breakPlans.entries()){
        const r=withBreakPlan({...m.shot,potted,foul,foulPoints:5},plan);
        const a=transition(m,r);
        assert.equal(transition(a,r),a);
        assert.equal(a.duel.hp,foul?55:60);
        assert.equal(a.duel.color,potted&&!foul);
        assert.equal(a.duel.shield,i===0?8:0);
        assert.equal(a.duel.focus,(potted&&!foul?15:0)+(i===1?12:0));
        assert.equal(a.duel.hand.length,i===2?5:4);
        assert.equal(pass(a).hand.length,5);
      }
    }
  }
});

test('对手逐杆扣血按整轮取整，任一出牌步骤剩余预告都与实扣一致',()=>{
  for(const hits of [[5,12,22,24],[5,0,74],[0,1,1,1],[0,0,0]]){
    let s=newStage('round',[],'ding').duel;
    const expected=s.hp-Math.round(hits.reduce((a,b)=>a+b)*.3);
    for(const [i,hit] of hits.entries()){
      assert.equal(s.hp-lifeLoss(s,hits.slice(i).reduce((a,b)=>a+b)),expected);
      s={...s,...takeHit(s,hit)};
    }
    assert.equal(s.hp,expected);
  }
});

test('八关出牌再换手的预告与实扣一致，包含削盾、穿盾和逐杆取整',()=>{
  for(const id of Object.keys(rivals)){
    let m=newStage('forecast',[],id);
    m=transition(m,withBreakPlan({...m.shot,potted:false,foul:false,breakResult:{dZone:'D_BOT'}},breakPlans[0]));
    for(let i=0;i<4;i++){
      const trap=cards.find(c=>c.id===28);
      m={...m,duel:{...m.duel,hp:60,hand:[trap]}};
      const before=structuredClone(m);
      const after=passAfterCard(m,previewMove(m.duel,0));
      assert.deepEqual(m,before);
      const played=transition(m,0);
      const expected=played.duel.hp-after.loss;
      assert.equal(after.fatal,expected<=0);
      m=transition(played,'end');
      for(let j=0;j<4 && m.phase==='opponent';j++){
        const {loss}=passForecast(m.duel,id,m.step);
        assert.equal(m.duel.hp-loss,expected,id+' 第 '+(i+1)+' 轮第 '+(j+1)+' 杆');
        m=transition(m,'advance');
      }
      assert.equal(m.phase,'player');
      assert.equal(m.duel.hp,expected);
    }
  }
});

test('出牌预告识别觉醒、致命反击和收官，不改动本局的牌堆或日志',()=>{
  const game=newStage('peak',[],'ding');
  const m=transition(game,withBreakPlan({...game.shot,breakResult:{dZone:'D_BOT'}},breakPlans[0]));
  Object.assign(m.duel,{hp:5,enemy:101,armor:0,hand:[cards[0]]});
  const before=structuredClone(m);
  const projected=previewMove(m.duel,0);
  const hint=passAfterCard(m,projected);
  assert.equal(projected.starRound,undefined);
  assert.deepEqual(m,before);
  const played=transition(m,0);
  assert.equal(played.duel.starRound,3);
  assert.deepEqual(hint,{loss:passForecast(played.duel,'ding').loss,fatal:true});
  assert.equal(passAfterCard(m,{...projected,enemy:rivals.ding.lethal}),undefined);
});
