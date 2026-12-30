import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { newStage, transition as go, replyCards, trumpIntent } from './stageOne.ts';
import { trump, trumpCards, trumpReply } from '../data/trump.ts';
import { cards } from '../data/actions.ts';
import { move } from './duel.ts';

const hooks=registerHooks({resolve(p,c,next){return next(p.startsWith('.')&&!/\.\w+$/.test(p)?p+'.ts':p,c)}});
const {FinishShot}=await import('../ui/tavern/finishShot.ts');
hooks.deregister();

function open(zone='D_TOP',cleared=false) {
  const m=newStage('trump-test',[],'trump',{cleared:new Set(cleared?['trump']:[])});
  return go(m,{...m.shot,breakResult:{dZone:zone,branchId:'BRK_06'}});
}
function finish(attempt=1) {
  const m=open();
  m.attempts=attempt-1;
  Object.assign(m.duel,{ap:1,hand:[cards[0]],armor:0,enemy:27});
  return go(m,0);
}
function shoot(m,k) {
  const shot=new FinishShot(m.shot);
  shot.turn(k,true);shot.strike();
  return shot.advance(4000);
}
test('P03 开球、初始值、专属卡与条件加伤',()=>{
  const s=open().duel;
  assert.deepEqual([s.hp,s.shield,s.focus,s.enemy,s.armor,s.ap,s.hand.length],[60,6,8,140,6,5,4]);
  const b=open('D_BOT',true).duel;
  assert.deepEqual([b.focus,b.next],[8,0]);
  for (const c of trumpCards) {
    const count=d=>[...d.deck,...d.hand].filter(a=>a.id===c.id).length;
    assert.equal(count(s),0);assert.equal(count(b),1);
  }
  const low=move({...s,hand:trumpCards},0);
  // 78 attack still includes the low-spin bonus of 12. Only the last point
  // of the scaled 31 crosses the opening 30 HP allowance.
  assert.equal(low.enemy-move({...low,night:false},0).enemy,78);
  assert.equal(low.enemy-move(low,0).enemy,30);
  assert.equal(low.enemy-move({...low,used:[]},0).enemy,26);
});
test('P03 四轮预告、逐杆削盾与减攻一致，回合结束清盾',()=>{
  assert.deepEqual(trump.turns.map(t=>[t.attack,t.guard,t.strip]),[[31,8,4],[0,18,0],[83,0,16],[29,8,14]]);
  for(let turn=1;turn<=8;turn++){
    const plan=trump.turns[(turn-1)%4];
    assert.deepEqual(replyCards(turn,'trump').map(c=>c.card.id),plan.ids);
    for(const shield of [0,4,8,16,30,100])for(const reduce of [0,6,20]){
      let m=open();
      const attack=Math.max(0,plan.attack-reduce);
      Object.assign(m.duel,{turn,shield,attack});
      const loss=trumpReply(turn,attack,shield).reduce((sum,r)=>sum+r.loss,0);
      const forecast=trumpIntent(m.duel);
      assert.equal(forecast.reduce((sum,r)=>sum+r.loss,0),Math.round(loss*.3));
      m=go(m,'end');
      for(const [i,expected] of forecast.entries()){
        const {hp,shield:guard}=m.duel;
        const current=trumpIntent(m.duel,m.step);
        assert.deepEqual(current.slice(i),forecast.slice(i));
        assert.ok(current.slice(0,i).every(r=>r.spent && !r.loss && !r.strip && !r.block));
        m=go(m,'advance');
        assert.equal(hp-m.duel.hp,expected.loss);
        if(m.phase==='opponent') assert.equal(guard-m.duel.shield,expected.strip+expected.block);
      }
      assert.equal(m.duel.hp,Math.max(0,60-Math.round(loss*.3)));
      if(m.duel.hp){
        assert.equal(m.duel.shield,0);assert.equal(m.duel.armor,6+plan.guard);
        assert.equal(m.duel.attack,trump.turns[turn%4].attack);
      }
    }
  }
});
test('P03 末点行动触发收官，三套真实球位均可赢、失手、犯规，拒绝重复回调',()=>{
  for(let n=1;n<=3;n++){
    const m=finish(n);
    assert.equal(m.duel.enemy,25);assert.equal(m.phase,'finish');
    const win=shoot(m,[0,-42,-18][n-1]);
    assert.equal(go(m,win).phase,'won');
    const miss=shoot(m,n===1?25:0);
    assert.equal(miss.foul,false);assert.equal(miss.potted,false);
    const next=go(m,miss);
    assert.equal(next.duel.enemy,n===3?43:53);
    assert.equal(go(next,miss),next);
    assert.equal(next.phase,n===3?'forced':'opponent');
    if(n===3)assert.equal(go(next,'advance').phase,'lost');
    const foul=shoot(m,160);
    assert.ok(foul.foul);
    assert.equal(go(m,foul).duel.hp,60-foul.foulPoints);
    assert.equal(go({...m,duel:{...m.duel,hp:4}},foul).phase,'lost');
  }
});
