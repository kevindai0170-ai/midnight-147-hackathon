import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { newStage, transition as act, replyCards } from './stageOne.ts';
import { corridorIntent } from './corridor.ts';
import { previewMove } from './duel.ts';
import { cards } from '../data/actions.ts';
import { cardNumber, collection } from '../data/zhao.ts';

const hooks=registerHooks({resolve(p,c,next){return next(p.startsWith('.') && !/\.\w+$/.test(p)?p+'.ts':p,c)}});
const {FinishShot}=await import('../ui/tavern/finishShot.ts');
hooks.deregister();
const start=()=>newStage('test',[],'higgins');
function hit(m,steps=0) {
  const shot=new FinishShot(m.shot);
  assert.equal(shot.power,58);
  shot.turn(steps,true);
  shot.strike();
  return shot.advance(4000);
}
function pass(m) {
  let n=act(m,'end');
  while(n.phase==='opponent') n=act(n,'advance');
  return n;
}
test('P05 真实后手首杆、失败首轮逐杆加伤、犯规和过期回调',()=>{
  const m=start();
  assert.equal(m.shot.lockPowerAndSpin,true);
  const r=hit(m,16);
  const n=act(m,r);
  const s=n.duel;
  assert.deepEqual([s.enemy,s.armor,s.combo,s.color,s.focus,s.attack],[130,16,1,true,15,17]);
  assert.equal(act(n,r),n);
  const miss=act(m,hit(m));
  assert.deepEqual([miss.duel.hp,miss.duel.armor,miss.duel.attack],[60,26,25]);
  assert.equal(pass(miss).duel.hp,52);
  const foul=hit(m,100);
  assert.ok(foul.foul);
  assert.equal(act(m,foul).duel.hp,60-foul.foulPoints);
  m.duel.hp=4;
  assert.equal(act(m,foul).phase,'lost');
});
test('P05 每一杆的格挡和扣血与预告一致，首轮加攻不带入后续循环',()=>{
  const opening=start();
  const received=act(opening,hit(opening));
  assert.deepEqual(corridorIntent(received.duel).map(h=>h.damage),[9,16]);
  for (const shield of [0,5,11,40]) {
    let m=received;
    for (let turn=1;turn<=5;turn++) {
      const s={...m.duel,hp:60,shield,attack:Math.max(0,m.duel.attack-6)};
      const hits=corridorIntent(s);
      assert.equal(hits.reduce((total,h)=>total+h.damage,0),s.attack);
      if (turn===5) assert.equal(s.openingBonus,0);
      m=act({...m,duel:s},'end');
      const armor=s.armor+(turn%2===0?8:0);
      assert.equal(m.duel.armor,armor);
      for (const [index,hit] of hits.entries()) {
        const remaining=corridorIntent(m.duel,index);
        assert.ok(remaining.slice(0,index).every(r=>r.spent && !r.loss && !r.block));
        assert.deepEqual(remaining.slice(index),hits.slice(index));
        const before=m.duel;
        m=act(m,'advance');
        assert.equal(before.hp-m.duel.hp,hit.loss);
        assert.equal(m.duel.armor-before.armor,hit.guard);
      }
      assert.equal(m.duel.hp,60-Math.round(Math.max(0,s.attack-shield)*.3));
      assert.equal(m.duel.turn,turn+1);
    }
  }
});
test('P05 四轮攻盾及返费、干扰只扣一次、预览撤回、专属解锁',()=>{
  let m=act(start(),hit(start(),16));
  for (const [attack,guard,ap] of [[17,18,[1,0]],[0,28,[1]],[77,0,[2,1]],[34,29,[2,1,0]]]) {
    const s=m.duel;
    assert.equal(s.attack,attack);
    assert.deepEqual(replyCards(s.turn,'higgins').map(x=>x.remaining),ap);
    s.shield=100;
    m=pass(m);
    assert.equal(m.duel.armor,s.armor+guard);
  }
  const s=m.duel;
  assert.equal(s.attack,17);
  s.gear=['watch'];
  s.hand=[cards[31],cards[26],cards[29]];
  assert.equal(previewMove(s,0).focus,s.focus+11);
  assert.ok(s.focusDisrupted);
  const n=act(m,0);
  assert.ok(act(n,'undo').duel.focusDisrupted);
  assert.equal(act(n,0).duel.focus,s.focus+17);
  assert.equal(pass(m).duel.focusDisrupted,false);
  assert.deepEqual(collection(true,true,false,true).filter(c=>c.id>=51).map(c=>cardNumber(c.id)),['S09','S10']);
});
test('P05 25 血与最后一点行动同时触发，三套真球型可胜，第三失手强制败',()=>{
  let m=act(start(),hit(start()));
  for (const [i,steps] of [78,-28,19].entries()) {
    Object.assign(m.duel,{hand:[cards[11]],color:false,enemy:27,armor:0,ap:1,shield:100});
    assert.equal(act({...m,duel:{...m.duel,enemy:28}},0).phase,'player');
    const n=act(m,0);
    assert.equal(n.phase,'finish');
    assert.equal(n.shot.lockPowerAndSpin,false);
    assert.equal(act(n,hit(n,steps)).phase,'won');
    const foul=hit(n,500);
    assert.ok(foul.foul);
    assert.equal(act({...n,duel:{...n.duel,hp:4}},foul).phase,'lost');
    m=act(n,hit(n));
    assert.equal(m.duel.enemy,i===2?45:55);
    if(i<2) {
      assert.equal(m.duel.armor,i===1?14:6);
      while(m.phase==='opponent') m=act(m,'advance');
    }
  }
  assert.equal(m.phase,'forced');
  assert.equal(act(m,'advance').phase,'lost');
});
