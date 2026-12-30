import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { breakPlans, newStage, transition, withBreakPlan } from './stageOne.ts';
import { forecastReceive } from './receiveTactics.ts';

const hooks=registerHooks({resolve(path,ctx,next){
  return next(path.startsWith('.') && !/\.\w+$/.test(path)?path+'.ts':path,ctx);
}});
const {FinishShot}=await import('../ui/tavern/finishShot.ts');
hooks.deregister();

function strike(request,angle) {
  const shot=new FinishShot(request);
  shot.turn(angle,true);
  shot.strike();
  return shot.advance(4200);
}

for (const [rival,angle] of [['higgins',16],['osullivan',38]]) {
  test(rival+' 后手预告与实杆进球、未进、直接换手及穿盾一致，浏览战术不改变牌序',()=>{
    for (const gear of [[],['oak','dealer','lamp']]) {
      const m=newStage('preview',gear,rival);
      const before=structuredClone(m);
      for (const potted of [true,false]) {
        const result=strike(m.shot,potted?angle:0);
        assert.equal(result.foul,false);
        assert.equal(result.potted,potted);
        for (const plan of breakPlans) {
          const preview=forecastReceive(m.duel,rival,plan.name,potted);
          const action=withBreakPlan(result,plan);
          const opened=transition(m,action);
          const {hand,focus,shield,hp}=opened.duel;
          let turn=transition(opened,'end');
          for (let i=0;i<4 && turn.phase==='opponent';i++) turn=transition(turn,'advance');
          assert.equal(turn.duel.turn,2);
          assert.deepEqual(preview,{cards:hand.length,focus,shield,loss:hp-turn.duel.hp});
          assert.deepEqual(m,before);
        }
      }
    }
  });

  test(rival+' 接球犯规致败优先于战术奖励，过期击球不能补发额外牌',()=>{
    const m=newStage('foul',[],rival);
    m.duel.hp=4;
    const foul=strike(m.shot,350);
    assert.ok(foul.foul);
    for (const plan of breakPlans) {
      const lost=transition(m,withBreakPlan(foul,plan));
      assert.equal(lost.phase,'lost');
      assert.equal(lost.duel.hp,0);
      assert.deepEqual(lost.duel.hand,m.duel.hand);
      assert.equal(lost.duel.focus,0);
      assert.equal(lost.duel.shield,0);
      assert.equal(transition(lost,withBreakPlan(foul,breakPlans[2])),lost);
    }
  });
}
