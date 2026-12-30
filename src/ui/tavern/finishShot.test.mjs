// node --experimental-strip-types --test src/ui/tavern/finishShot.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

// Resolve the table package's extensionless TypeScript imports as Vite does.
const hooks = registerHooks({
  resolve(path,context,next) {
    return next(path.startsWith('.') && !/\.\w+$/.test(path) ? path+'.ts' : path,context);
  },
});
const { FinishShot } = await import('./finishShot.ts');
const { BALL_RADIUS, PLAY_AREA } = await import('../../table/physics/constants.ts');
hooks.deregister();

function rack(attempt=1) {
  return new FinishShot({
    requestId:'game/finish/'+attempt,stageIndex:1,attemptIndex:attempt,
    presetId:'stage1_fin_'+attempt,mode:'finisher_shot',lockPowerAndSpin:true,
  });
}

const angle = (from,to)=>Math.atan2(to.y-from.y,to.x-from.x);
const near = (a,b,tolerance=1e-9)=>assert.ok(Math.abs(a-b)<tolerance,a+' != '+b);

test('开关辅助线不改变瞄准点，出杆后不再接受调角和重复出杆',()=>{
  const shot = rack();
  const path = shot.guide(true);
  assert.equal(shot.guide(false),null);
  assert.deepEqual(shot.guide(true),path);
  assert.equal(shot.advance(9999),undefined);
  const aim = shot.angle;
  assert.equal(shot.strike(),true);
  shot.turn(7,false);
  shot.pointAt({x:120,y:90});
  assert.equal(shot.angle,aim);
  assert.equal(shot.guide(true),null);
  assert.equal(shot.strike(),false);
  const result = shot.advance(4000);
  assert.equal(result.potted,true);
  assert.equal(result.foul,false);
  assert.equal(shot.advance(4001),undefined);
});

test('俯视瞄准忽略白球中心和无效射线，错碰蓝球由物理引擎判罚',()=>{
  const shot = rack();
  const blue = shot.world.balls.find(b=>b.color==='blue');
  shot.pointAt(blue);
  shot.pointAt(shot.origin);
  shot.pointAt(null);
  near(shot.angle,angle(shot.origin,blue));
  assert.equal(shot.guide(true).isBlockedByNonTarget,true);
  shot.strike();
  const result = shot.advance(4000);
  assert.equal(result.firstHitBall,'blue');
  assert.equal(result.foul,true);
  assert.equal(result.potted,false);
  assert.ok(result.foulPoints>=5);
});

for (const [attempt,coarse,fine] of [[1,0,0],[2,2,6],[3,2,3]]) {
  test('第 '+attempt+' 杆真实碰撞方向与辅助线一致，30、60 和 144 帧结算相同',()=>{
    let reference;
    for (const fps of [30,60,144]) {
      const shot = rack(attempt);
      const red = shot.world.balls.find(b=>b.isTarget);
      shot.turn(coarse,false);
      shot.turn(fine,true);
      const path = shot.guide(true);
      assert.equal(path.hitBallColor,'red');
      near(Math.hypot(path.firstImpact.x-red.x,path.firstImpact.y-red.y),2*BALL_RADIUS);
      assert.ok(path.objectPathEnd.x<=PLAY_AREA.right && path.objectPathEnd.y>=PLAY_AREA.top);
      const predicted = angle(red,path.objectPathEnd);
      shot.strike();
      const cue = shot.world.getCueBall();
      near(Math.atan2(cue.vy,cue.vx),angle(path.cueStart,path.firstImpact));
      assert.equal(shot.power,58);
      assert.equal(cue.spinSide,0);
      assert.ok(!cue.spinFollow);
      let result,actual;
      const events = {onBallHit(){ actual ??= Math.atan2(red.vy,red.vx); }};
      for (let i=1;i<=4*fps && !result;i++) result = shot.advance(i*1000/fps,events);
      near(actual,predicted,.005);
      assert.equal(result.potted,true);
      assert.equal(result.foul,false);
      assert.equal(result.pointsScored,1);
      assert.equal(result.requestId,shot.request.requestId);
      if (reference) assert.deepEqual(result,reference);
      else reference = result;
    }
  });
}

test('切球需要手动调整，打偏不会自动吸附到袋口',()=>{
  for (const attempt of [2,3]) {
    const shot = rack(attempt);
    shot.strike();
    const result = shot.advance(4000);
    assert.equal(result.firstHitBall,'red');
    assert.equal(result.potted,false);
  }
});

test('第三杆擦过袋边时正常碰库，再微调一步才能进入右上底袋',()=>{
  const edge = rack(3);
  edge.turn(2,false);
  edge.strike();
  let rails = 0;
  const miss = edge.advance(4000,{onRailHit(){ rails++; }});
  assert.equal(miss.firstHitBall,'red');
  assert.equal(miss.potted,false);
  assert.ok(rails>0);

  const cut = rack(3);
  cut.turn(2,false);
  cut.turn(1,true);
  cut.strike();
  const pockets = [];
  const win = cut.advance(4000,{onPocket(x,y,color,corner){
    pockets.push({x,y,color,corner});
  }});
  assert.equal(win.potted,true);
  assert.deepEqual(pockets,[{x:PLAY_AREA.right-2,y:PLAY_AREA.top+2,color:'red',corner:true}]);
});
