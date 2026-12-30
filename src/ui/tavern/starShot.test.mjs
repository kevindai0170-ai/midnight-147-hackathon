import {test} from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
const hooks=registerHooks({resolve(path,context,next){
  return next(path.startsWith('.') && !/\.\w+$/.test(path)?path+'.ts':path,context);
}});
const {FinishShot}=await import('./finishShot.ts');
const {POCKETS}=await import('../../table/physics/constants.ts');
hooks.deregister();

for(const [n,steps,miss,pocket] of [[1,21,-85,'TR'],[2,-28,-85,'BR'],[3,20,-17,'TR']]){
  test('星河真实收官 '+n+' · 指定路线、未进、空杆',()=>{
    function strike(offset){
      const shot=new FinishShot({requestId:'test/p08_fin_'+n,stageIndex:3,mode:'finisher_shot',attemptIndex:n,lockPowerAndSpin:false});
      shot.turn(offset,true);
      assert.equal(shot.strike(),true);
      assert.equal(shot.strike(),false);
      let target;
      const r=shot.advance(4000,{onPocket(x,y,c){
        if(c==='red')target=POCKETS.find(p=>Math.hypot(p.x-x,p.y-y)<1)?.id;
      }});
      return [r.potted,r.foul,target];
    }
    assert.deepEqual(strike(steps),[true,false,pocket]);
    assert.deepEqual(strike(miss),[false,false,undefined]);
    assert.equal(strike(2500)[1],true);
  });
}
