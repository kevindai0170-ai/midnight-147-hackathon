import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { newStage, transition as act, replyCards } from './stageOne.ts';
import { cards } from '../data/actions.ts';
import { counter, regrow, selby, selbyCards } from '../data/selby.ts';
import { move } from './duel.ts';
import { watchIntent } from './selby.ts';
import { readProgress, opponent, unlockCondition } from '../ui/tavern/levels.ts';
const hooks=registerHooks({resolve(p,c,next){return next(p.startsWith('.')&&!/\.\w+$/.test(p)?p+'.ts':p,c)}});
const {FinishShot}=await import('../ui/tavern/finishShot.ts');
const {chooseRack,rackCount}=await import('../ui/tavern/selbyRack.ts');
const {PLAY_AREA,POCKETS}=await import('../table/physics/constants.ts');
hooks.deregister();

function start(){
  const m=newStage('run',[],'selby');
  return act(m,{...m.shot,breakResult:{dZone:'D_TOP',branchId:'BRK_01'}});
}
function over(k=1,hp=32){
  const m=start();
  m.attempts=k-1;
  Object.assign(m.duel,{enemy:hp,armor:0,ap:1,hand:[cards[0],cards[16]]});
  return act(m,0);
}
function fire(m,steps){
  const shot=new FinishShot(m.shot);
  shot.turn(steps,true);
  shot.strike();
  const result=shot.advance(4000);
  assert.ok(result);
  const next=act(m,result);
  assert.equal(act(next,result),next);
  if (next.shot?.mode==='selby_escape') {
    // The cut hides a direct switch to the playable layout.
    const target=new FinishShot(next.shot);
    assert.equal(target.guide(true).hitBallColor,m.attempts===1?'brown':'yellow');
    const initial=new FinishShot(m.shot);
    for(const b of initial.world.balls){
      if(b.color==='cue') continue;
      const t=target.world.balls.find(o=>o.id===b.id);
      assert.ok(Math.hypot(t.x-b.x,t.y-b.y)<1e-6);
    }
  }
  return next;
}
test('守夜 · 开局、牌序、残盾向上取整和双重反击',()=>{
  const m=start();
  assert.deepEqual([m.duel.enemy,m.duel.armor,m.duel.shield,m.duel.focus],[180,20,12,0]);
  assert.deepEqual([0,1,5,21].map(regrow),[0,1,3,10]);
  for (const [i,ids] of [[7,17,41],[55,28,29],[38,56],[8,17]].entries()){
    const steps=replyCards(i+5,'selby');
    assert.deepEqual(steps.map(s=>s.card.id),ids);
    assert.equal(steps.at(-1).remaining,0);
    assert.ok(steps.every(s=>s.remaining>=0));
  }
  for(const armor of [0,1,5,27]){
    let r=start();
    Object.assign(r.duel,{turn:2,armor,attack:0});
    r=act(r,'end');
    while(r.phase==='opponent') r=act(r,'advance');
    const a=armor+regrow(armor)+(armor?26:20);
    assert.equal(r.duel.armor,a);
    assert.equal(r.duel.attack,29+counter(3,a));
    Object.assign(r.duel,{hand:[cards[0]],shield:100});
    r=act(r,0);
    const predicted=r.duel.attack;
    assert.equal(predicted,29+counter(3,r.duel.armor));
    r=act(r,'end');
    const hit=act(r,'advance');
    assert.equal(100-hit.duel.shield,5+Math.floor(r.duel.armor/2));
    assert.equal(hit.duel.attack,24+Math.floor(r.duel.armor/2));
    assert.equal(act(hit,'advance').duel.hp,60);
  }
});
test('守夜 · 减攻、格挡和借盾后逐击预告与结算一致，换手只长一次盾',()=>{
  for(const turn of [1,2,3,4]) for(const armor of [0,5,27]) for(const shield of [0,10,90]) {
    let m=start();
    const attack=selby.turns[turn-1].attack+counter(turn,armor);
    Object.assign(m.duel,{turn,armor,shield,attack:Math.max(0,attack-7)});
    const initial=structuredClone(m.duel);
    const plan=watchIntent(m.duel);
    assert.deepEqual(m.duel,initial);
    assert.equal(plan.growth,regrow(armor));
    if(turn===3) assert.deepEqual(plan.steps.map(h=>h.trait),Array(2).fill(counter(turn,armor)/2));
    m=act(m,'end');
    for(const [i,expected] of plan.steps.entries()){
      const now=watchIntent(m.duel,m.step);
      assert.equal(now.growth,0);
      assert.equal(now.steps.filter(h=>h.spent).length,i);
      assert.equal(now.guard+m.duel.armor,initial.armor+plan.guard);
      assert.deepEqual(now.steps[i],expected);
      const before=m.duel.hp;
      m=act(m,'advance');
      assert.equal(before-m.duel.hp,expected.loss);
    }
    assert.equal(m.phase,'player');
    assert.equal(m.duel.armor,initial.armor+plan.guard);
    assert.equal(initial.hp-m.duel.hp,Math.round(Math.max(0,initial.attack-shield)*.3));
  }
});

test('守夜 · 三套超分合法入袋、两套一库解球、过期和直杀',()=>{
  assert.equal(over(1,33).phase,'player');
  for(const [i,steps] of [19,-36,-26].entries()){
    const m=over(i+1);
    assert.equal(m.duel.enemy,30);
    assert.equal(m.duel.ap,0);
    assert.equal(fire(m,steps).phase,'won');
    const escape=fire(m,0);
    const next=fire(escape,[-739,894,803][i]);
    if(i===2){
      assert.equal(next.phase,'forced');
      assert.equal(act(next,'advance').phase,'lost');
    } else {
      assert.equal(next.duel.enemyFloor,0);
      assert.equal(next.duel.ap,2);
      assert.equal(act(next,'end').duel.enemyFloor,1);
      assert.equal(act(next,0).phase,'player');
      const low=fire(fire(over(i+1,2),0),i===0?-739:894);
      assert.equal(low.duel.enemy,1);
      assert.equal(act(low,0).phase,'won');
    }
  }
});
test('守夜 · 犯规罚分、解球失败恢复、濒死判负',()=>{
  const m=over();
  const miss=fire(m,200);
  assert.equal(miss.duel.hp,56);
  const r=fire(miss,0);
  assert.deepEqual([r.phase,r.duel.hp,r.duel.enemy,r.duel.armor],['opponent',52,60,15]);
  miss.duel.hp=4;
  assert.equal(fire(miss,0).phase,'lost');
  m.duel.hp=4;
  assert.equal(fire(m,200).phase,'lost');
});

test('守夜 · 随机球型都能进指定袋、合法失手、一库解红与判罚，重试换组',()=>{
  // Fine-key offsets are test inputs only. The referee and actual pocket
  // callbacks verify each route, including the yellow after the third miss.
  const paths=[
    [[19,-739],[-36,894],[-26,803]],
    [[26,-753],[-45,1158],[-27,964]],
    [[43,-806],[-29,700],[-21,606]],
  ];
  assert.equal(paths.length,rackCount);
  const positions=new Set();
  for (const [v,group] of paths.entries()) {
    const pick=chooseRack(v);
    assert.ok(pick!==v && pick>=0 && pick<rackCount);
    for (const [index,[pot,escape]] of group.entries()) {
      const m=over(index+1);
      const shot=new FinishShot(m.shot,v);
      const red=shot.world.balls.find(b=>b.isTarget);
      positions.add([red.x,red.y].join());
      let pocket;
      shot.turn(pot,true);
      shot.strike();
      const win=shot.advance(4000,{onPocket(x,y,color){
        if (color==='red') pocket=POCKETS.find(p=>p.x===x && p.y===y)?.id;
      }});
      assert.equal(pocket,index?'BR':'TR');
      assert.equal(act(m,win).phase,'won');
      const miss=new FinishShot(m.shot,v);
      miss.strike();
      const r=miss.advance(4000);
      assert.equal(r.foul||r.potted,false);
      const next=act(m,r);
      const defense=new FinishShot(next.shot,v);
      assert.equal(defense.guide(true).hitBallColor,index?'yellow':'brown');
      const before=new FinishShot(m.shot,v).world.balls;
      for (const b of defense.world.balls.filter(ball=>ball.color!=='cue')) {
        const initial=before.find(o=>o.id===b.id);
        assert.deepEqual([b.x,b.y],[initial.x,initial.y]);
      }
      defense.strike();
      assert.ok(defense.advance(4000).foul);
      const bank=new FinishShot(next.shot,v);
      bank.turn(escape,true);
      assert.equal(bank.guide(true).bounceHitIsTarget,true);
      bank.strike();
      const rails=[];
      const result=bank.advance(4000,{onRailHit(x,y){
        if (bank.world.firstHitBall===null) rails.push(y);
      }});
      assert.equal(rails.length,1);
      assert.ok(index ? rails[0]>PLAY_AREA.bottom-12 : rails[0]<PLAY_AREA.top+12);
      assert.ok(result.escaped && !result.foul);
      assert.equal(act(next,result).phase,index===2?'forced':'player');
    }
  }
  assert.equal(positions.size,3*rackCount);
});
test('守夜 · 牌册奖励和终局双前置',()=>{
  const ids=['williams','zhao','wuyize','selby'];
  const saved=readProgress(JSON.stringify(ids));
  assert.ok(unlockCondition(opponent('ding'),saved));
  saved.add('osullivan');
  assert.equal(unlockCondition(opponent('ding'),saved),null);
  const s=newStage('replay',[],'selby',{cleared:saved}).duel;
  assert.ok(selbyCards.every(c=>[...s.hand,...s.deck].some(x=>x.id===c.id)));
  s.hand=selbyCards;
  s.shield=1;
  assert.equal(move(s,0).shield,19);
});
