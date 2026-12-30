import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {breakPlans,featherIntent,newStage,transition,replyCards,withBreakPlan} from './stageOne.ts';
import {lifeLoss,nightHand} from './duel.ts';
import {zhao,collection} from '../data/zhao.ts';

function open(top=true,plan=breakPlans[0]) {
  const m=newStage('zhao-test',[],'zhao');
  return transition(m,withBreakPlan({...m.shot,breakResult:{dZone:top?'D_TOP':'D_BOT'}},plan));
}
function finish(attempts=0) {
  const m=open();
  m.attempts=attempts;
  Object.assign(m.duel,{enemy:24,armor:0,ap:1,hand:[collection(true,false)[0]]});
  return transition(m,0);
}
test('轻羽开局、牌池与四轮意图',()=>{
  const a=open().duel,b=open(false).duel;
  assert.deepEqual([a.enemy,a.armor,a.hp,a.shield,a.focus,a.ap,a.hand.length],[120,4,60,6,0,5,nightHand.opening]);
  assert.equal(a.attack,27);
  assert.deepEqual([b.shield,b.focus,b.next],[6,8,0]);
  assert.deepEqual(collection(true,true).filter(c=>c.id>=45 && c.id<=46).map(c=>c.name),['轻羽点红','拂风掠彩']);
  assert.ok(!collection(true,false).some(c=>c.id===45));
  assert.deepEqual(zhao.turns.map(t=>t.attack),[33,74,23,67]);
  assert.deepEqual(replyCards(6,'zhao').map(s=>[s.card.id,s.remaining,s.damage,s.trait]),[[2,2,5,0],[46,1,42,6],[12,0,27,6]]);
});
test('轻羽 · 每一杆的生命预告匹配六种开球及第二轮三连，护盾与减攻不重复抵扣',()=>{
  for(const plan of breakPlans) for(const top of [true,false]){
    let m=open(top,plan);
    const reserve=m.duel.reserveShield??0;
    for(const turn of [1,2]) {
      if(turn===2) {
        assert.equal(m.duel.hand.length,nightHand.later);
        assert.equal(m.duel.maxAp,5);
        assert.equal(m.duel.shield,reserve);
        assert.equal(m.duel.reserveShield,undefined);
        if(top) {
          const trap=collection(true,false).find(c=>c.id===28);
          m=transition({...m,duel:{...m.duel,hand:[trap]}},0);
          assert.deepEqual([m.duel.shield,m.duel.attack],[reserve+8,68]);
        }
      }
      const {hp,attack,shield}=m.duel;
      const total=lifeLoss(m.duel,Math.max(0,attack-shield));
      const preview=featherIntent(m.duel);
      assert.equal(preview.reduce((sum,h)=>sum+h.loss,0),total);
      if(turn===2) {
        assert.deepEqual(preview.map(h=>h.trait),[0,6,6]);
        assert.ok(total<30);
      }
      m=transition(m,'end');
      for(const [i,hit] of preview.entries()){
        const before=m.duel;
        const live=featherIntent(before,i);
        assert.ok(live.slice(0,i).every(h=>h.spent && !h.loss));
        assert.deepEqual(live.slice(i),preview.slice(i));
        m=transition(m,'advance');
        assert.equal(before.hp-m.duel.hp,hit.loss);
      }
      assert.equal(m.phase,'player');
      assert.equal(hp-m.duel.hp,total);
    }
    assert.equal(m.duel.shield,0);
  }
});
test('逐张扣盾、减攻只扣一次、绿球回复、循环重置',()=>{
  let m=open(false);
  m.duel.enemy=101;
  for (let turn=1;turn<=4;turn++) {
    m.duel.shield=90;
    m.duel.attack-=6;
    const total=m.duel.attack;
    m=transition(m,'end');
    let used=0;
    while(m.phase==='opponent'){
      const next=transition(m,'advance');
      used+=next.duel.turn===turn?m.duel.attack-next.duel.attack:m.duel.attack;
      m=next;
      if (m.phase==='opponent') assert.equal(m.duel.shield,90-used);
    }
    assert.equal(used,total);
    assert.equal(m.duel.hp,60);
    assert.equal(m.duel.shield,0);
  }
  assert.deepEqual([m.duel.attack,m.duel.enemy,m.duel.armor],[33,107,12]);
});
test('22 血收官优先于 AP 用尽，犯规致死优先于回血，第三失手强制清台',()=>{
  const m=finish();
  assert.deepEqual([m.phase,m.duel.enemy,m.duel.ap],['finish',22,0]);
  const foul={...m.shot,potted:true,foul:true,foulPoints:5};
  const next=transition(m,foul);
  assert.deepEqual([next.phase,next.duel.hp,next.duel.enemy],['opponent',55,48]);
  assert.equal(transition(next,foul),next);
  assert.equal(transition({...m,duel:{...m.duel,hp:5}},foul).phase,'lost');
  const last=finish(2);
  const forced=transition(last,{...last.shot,potted:false});
  assert.deepEqual([forced.phase,forced.duel.enemy],['forced',38]);
  assert.equal(transition(forced,'advance').duel.hp,0);
  const above=open();
  Object.assign(above.duel,{enemy:25,armor:0,hand:[collection(true,false)[0]]});
  assert.equal(transition(above,0).phase,'player');
});
test('三套轻羽球型均可合法进袋、失手或犯规，真实回调结算',async()=>{
  const hooks=registerHooks({resolve(p,c,next){return next(p.startsWith('.')&&!/\.\w+$/.test(p)?p+'.ts':p,c)}});
  const {FinishShot}=await import('../ui/tavern/finishShot.ts');
  hooks.deregister();
  for (const [i,steps] of [[0,80,500],[38,0,100],[17,0,-21]].entries()) {
    const m=finish(i);
    for (const [j,n] of steps.entries()) {
      const shot=new FinishShot(m.shot);
      shot.turn(n,true);
      shot.strike();
      const result=shot.advance(4000);
      assert.deepEqual([result.potted,result.foul],[j===0,j===2],JSON.stringify({i,n,result}));
      assert.equal(transition(m,result).phase,j===0?'won':i===2?'forced':'opponent');
    }
  }
});
