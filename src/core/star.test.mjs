import test from 'node:test';
import assert from 'node:assert/strict';
import {newStage,transition as act} from './stageOne.ts';
import {starIntent} from './star.ts';
import {starCards,starPlan} from '../data/ding.ts';
import {cards} from '../data/actions.ts';

function open(zone='D_TOP') {
  const m=newStage('test',[],'ding');
  return act(m,{...m.shot,breakResult:{branchId:'BRK_06',dZone:zone}});
}
function play(m,hp,id=1) {
  Object.assign(m.duel,{enemy:hp,armor:0,hand:[cards[id-1]],color:false,combo:0,ap:5,next:0});
  return act(m,0);
}
function resolve(m) {
  for(let i=0;i<4 && m.phase==='opponent';i++) m=act(m,'advance');
  return m;
}

test('星河开球与两阶段逐张费用、连击和穿盾',()=>{
  const a=open().duel,b=open('D_BOT').duel;
  assert.deepEqual([a.enemy,a.armor,a.shield,a.focus,b.focus,b.next],[200,16,6,8,8,0]);
  assert.deepEqual([1,2,3,4].map(t=>starPlan(t,true).steps.map(r=>r.remaining)),[[2,1],[2,0],[2,1,1,0],[2,3,0]]);
  assert.deepEqual([1,2,3,4].map(t=>starPlan(t,true).attack),[31,47,71,79]);
  const next=resolve(act(open(),'end'));
  assert.equal(next.duel.armor,44);
  next.duel.armor=0;
  next.duel.shield=100;
  assert.equal(starIntent(next.duel).loss,8);
  const second=resolve(act(next,'end'));
  assert.equal(second.duel.hp,next.duel.hp-2);
  assert.equal(second.duel.armor,0);
});

test('100 生命跳轮保留已减敌攻，仅觉醒一次，怀表同步回退',()=>{
  assert.equal(play(open(),103).duel.starRound,undefined);
  const m=open();
  m.duel.attack-=6;
  m.duel.gear=['watch'];
  const a=play(m,102);
  assert.deepEqual([a.duel.starRound,a.duel.enemy,a.duel.armor,a.duel.attack],[3,100,12,65]);
  assert.equal(act(a,'undo').duel.starRound,undefined);
  a.duel.shield=60;
  const b=resolve(act(a,'end'));
  assert.deepEqual([b.duel.starRound,b.duel.hp,b.duel.armor,b.duel.attack],[4,58,34,79]);
  assert.equal(play(b,99).duel.armor,0);
});

test('收官线、犯规优先、续盾、重复结果及第三杆反清',()=>{
  assert.equal(play(open(),35).phase,'player');
  let m=play(open(),34);
  for(let i=1;i<=3;i++){
    assert.equal(m.phase,'finish');
    assert.equal(m.shot.requestId,'test/p08_fin_'+i);
    assert.equal(act(m,{...m.shot,potted:true,foul:false}).phase,'won');
    assert.equal(act({...m,duel:{...m.duel,hp:4}},{...m.shot,potted:true,foul:true,foulPoints:4}).phase,'lost');
    const miss={...m.shot,potted:true,foul:true,foulPoints:5};
    const r=act(m,miss);
    assert.equal(act(r,miss),r);
    assert.equal(r.duel.hp,m.duel.hp-5);
    assert.equal(r.duel.enemy,i===3?57:67);
    assert.equal(r.duel.armor-m.duel.armor,[8,12,0][i-1]);
    if(i===3){
      assert.equal(r.phase,'forced');
      assert.equal(act(r,'advance').duel.hp,0);
    } else {
      r.duel.shield=100;
      m=play(resolve(r),34);
    }
  }
});

test('通关后两张专属牌入池，已有两连击时织星补牌，满杆按进球数增伤',()=>{
  for(const cleared of [false,true]){
    const s=newStage('test',[],'ding',{cleared:new Set(cleared?['ding']:[])}).duel;
    assert.equal([...s.hand,...s.deck].filter(c=>c.id>=57).length,cleared?2:0);
  }
  const m=open();
  Object.assign(m.duel,{combo:2,hand:starCards,armor:0});
  const a=act(m,0);
  assert.equal(a.duel.hand.length,2);
  const b=act(a,0);
  const raw=act({...a,duel:{...a.duel,night:false}},0);
  assert.equal(a.duel.enemy-raw.duel.enemy,56+20+18+8);
  assert.equal(a.duel.roundDamage,3);
  // The red used 3 of this round's 30. Of the black's 41, 27 count in full.
  assert.equal(a.duel.enemy-b.duel.enemy,27+Math.round((41-27)/4));
  assert.equal(b.duel.roundDamage,34);
});
