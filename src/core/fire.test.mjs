import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { newStage, transition as go } from './stageOne.ts';
import { fireIntent, fireShot } from './fire.ts';
import { cards } from '../data/actions.ts';
import { osullivan } from '../data/osullivan.ts';

const hooks=registerHooks({resolve(p,ctx,next){
  return next(p.startsWith('.') && !/\.\w+$/.test(p)?p+'.ts':p,ctx);
}});
const {FinishShot}=await import('../ui/tavern/finishShot.ts');
hooks.deregister();
const stage=()=>newStage('fire',['watch'],'osullivan');
const result=(m,potted=false,foulPoints=0)=>go(m,{...m.shot,potted,foul:!!foulPoints,foulPoints});
const card=id=>cards.find(c=>c.id===id);
function reply(m){
  for(let i=0;i<4 && m.phase==='opponent';i++) m=go(m,'advance');
  return m;
}

test('P06 实际击球，四套球位均可合法入袋、失手及犯规',()=>{
  for(const [i,k] of [38,0,43,-40].entries()){
    for(const [step,pot,foul] of [[k,true,false],[i===1?-85:0,false,false],[350,false,true]]){
      const rack=new FinishShot(fireShot('fire',i));
      if(!i) assert.equal(rack.power,64);
      rack.turn(step,true);
      rack.strike();
      const outcome=rack.advance(4200);
      assert.deepEqual([outcome.potted,outcome.foul],[pot,foul],i+' / '+step);
    }
  }
});

test('P06 首杆、穿盾、直觉、返费与第三轮防守',()=>{
  const m=result(stage(),true),s=m.duel;
  assert.deepEqual([s.enemy,s.armor,s.color,s.combo,s.focus,s.hand.length],[150,8,true,1,15,4]);
  assert.equal(go(m,{...stage().shot,potted:true}),m);
  assert.deepEqual(osullivan.turns.map(t=>t.steps.map(x=>x.remaining)),[[2,0],[2,1,1,0],[2,1],[2,1,1,0]]);
  s.shield=80;
  const n=reply(go(m,'end'));
  assert.deepEqual([n.duel.hp,n.duel.focus,n.duel.combo,n.duel.color,n.duel.attack],[58,21,0,true,85]);
  n.duel.shield=100;
  const p=reply(go(n,'end'));
  assert.equal(p.duel.attack,0);
  const q=reply(go(go(p,'timeout'),'end'));
  assert.equal(q.duel.armor,p.duel.armor+15);
  assert.equal(q.duel.hp,p.duel.hp);
  assert.equal(q.duel.attack,102);
});

test('P06 首杆未进，超时每步一次、最多两层，撤回不消除暴击',()=>{
  let m=result(stage(),true,6);
  assert.deepEqual([m.duel.hp,m.duel.attack,m.duel.armor],[54,47,18]);
  m.duel.hand=[card(12),card(14),card(30)];
  m=go(m,'timeout');
  assert.equal(go(m,'timeout'),m);
  m=go(go(m,0),'timeout');
  assert.equal(m.duel.attack,67);
  m=go(m,'undo');
  assert.equal(m.duel.attack,67);
  m=go(go(m,0),'timeout');
  assert.equal(m.impatience,2);
  const n=go(m,'end');
  assert.equal(n.duel.focus,0);
  assert.equal(go(n,'advance').duel.hp,45);
  assert.equal(reply(n).duel.hp,31);
  assert.equal(reply({...n,duel:{...n.duel,hp:23}}).phase,'lost');
});

test('P06 四轮逐杆扣血与预告一致，首攻增减、穿盾、取整不重复结算',()=>{
  for(const [i,turn] of osullivan.turns.entries()) {
    for(const shield of [0,8,20,80]) for(const mod of [-24,0,10,26]) {
      const opening=result(stage(),true);
      const attack=turn.attack?Math.max(0,turn.attack+mod):0;
      Object.assign(opening.duel,{turn:i+1,attack,shield});
      const snapshot=structuredClone(opening.duel);
      const intent=fireIntent(opening.duel);
      assert.deepEqual(opening.duel,snapshot);
      const total=Math.round((Math.max(0,attack-shield)+turn.pierce)*.30);
      assert.equal(intent.reduce((sum,hit)=>sum+hit.loss,0),total);
      let m=go(opening,'end');
      for(const [step,hit] of intent.entries()){
        const remaining=fireIntent(m.duel,step);
        assert.deepEqual(remaining.slice(step),intent.slice(step));
        assert.ok(remaining.slice(0,step).every(r=>r.spent&&!r.damage&&!r.pierce&&!r.loss));
        const next=go(m,'advance');
        assert.equal(m.duel.hp-next.duel.hp,hit.loss);
        m=next;
      }
      assert.equal(m.duel.hp,60-total);
      assert.equal(m.duel.unblocked,0);
      assert.equal(m.duel.armor,snapshot.armor+turn.guard);
    }
  }
});

test('P06 28 血收官，犯规、恢复、三失及合法胜利',()=>{
  let m=result(stage());
  for(let i=1;i<=3;i++){
    Object.assign(m.duel,{enemy:31,armor:0,hand:[card(12)],color:false,shield:150,ap:1});
    assert.equal(go(m,0).phase,'player');
    m.duel.enemy=30;
    m=go(m,0);
    assert.equal(m.phase,'finish');
    assert.equal(m.attempts,i);
    assert.equal(result(m,true).phase,'won');
    assert.equal(result({...m,duel:{...m.duel,hp:4}},true,4).phase,'lost');
    m=result(m,false);
    assert.equal(m.duel.enemy,i===3?50:60);
    m=reply(m);
  }
  assert.equal(m.phase,'forced');
  assert.equal(go(m,'advance').duel.hp,0);
});
