import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {breakPlans,dawnIntent,newStage,replyCards,transition,withBreakPlan} from './stageOne.ts';
import {blocked,lifeLoss,move,previewMove} from './duel.ts';
import {dawnCards,dawnLayouts,dawnPreview,wuyize} from '../data/wuyize.ts';
import {nightCards,cardNumber} from '../data/zhao.ts';
import {deckEntries} from '../ui/tavern/opponentDecks.ts';
import {readProgress} from '../ui/tavern/levels.ts';

const hooks=registerHooks({resolve(p,c,n){return n(p.startsWith('.')&&!/\.\w+$/.test(p)?p+'.ts':p,c)}});
const {FinishShot}=await import('../ui/tavern/finishShot.ts');
hooks.deregister();
const card=id=>nightCards.find(c=>c.id===id);
const open=(zone='D_BOT',gear=[],plan=breakPlans[0])=>{
  const m=newStage('wu',gear,'wuyize');
  const raw={...m.shot,breakResult:{branchId:zone==='D_TOP'?'BRK_01':'BRK_02',dZone:zone}};
  return transition(m,withBreakPlan(raw,plan));
};
function finish(attempt=1) {
  const m=open();
  m.attempts=attempt-1;
  Object.assign(m.duel,{enemy:27,armor:0,hand:[card(1)],ap:1});
  return transition(m,0);
}
function settle(m) {
  while (m.phase==='opponent') m=transition(m,'advance');
  return m;
}

test('破晓 · 先手两区直接入局，前置、装备、专属牌与牌册一致',()=>{
  const a=open('D_TOP'), b=open('D_BOT',['dealer','oak']);
  assert.deepEqual([a.phase,a.duel.hp,a.duel.ap,a.duel.hand.length,a.duel.enemy,a.duel.armor,a.duel.attack],
    ['player',60,5,4,145,8,57]);
  assert.deepEqual([a.duel.shield,a.duel.focus,a.duel.next,a.duel.color],[6,0,0,false]);
  assert.deepEqual([b.duel.shield,b.duel.focus,b.duel.next,b.duel.hand.length],[18,8,0,5]);
  assert.equal(open('D_MID').phase,'opening');
  assert.equal(transition(a,{requestId:'wu/p04_open',mode:'break_free'}),a);
  assert.equal(readProgress('["wuyize"]').size,0);
  const saved=readProgress('["williams","zhao","wuyize","selby","osullivan"]');
  assert.equal(saved.size,5);
  const ids=m=>[...m.duel.hand,...m.duel.deck].map(c=>c.id);
  const replay=newStage('replay',[],'wuyize',{cleared:new Set(['trump','wuyize','higgins'])});
  for(const id of [47,48,49,50,51,52]) {
    assert.ok(!ids(a).includes(id));
    assert.equal(ids(replay).filter(n=>n===id).length,1);
  }
  assert.deepEqual(dawnCards.map(c=>cardNumber(c.id)),['S07','S08']);
  assert.equal(deckEntries('wuyize').reduce((n,c)=>n+c.count,0),13);
});

test('破晓 · 两区三战术逐击扣盾，四击累计扣血与换手预报一致，首轮加成不会重复',()=>{
  const choices=new Set();
  for(const plan of breakPlans) for(const zone of ['D_TOP','D_BOT']){
    let m=open(zone,[],plan);
    const start=m.duel;
    assert.ok(start.log.includes(plan.name));
    choices.add([start.shield,start.focus,start.attack,start.ap,start.hand.length,!!start.firstShotBoost].join('/'));
    const expected=lifeLoss(start,Math.max(0,start.attack-start.shield));
    assert.ok(expected>0 && expected<25);
    m=transition(m,'end');
    for(let i=0;i<4;i++){
      assert.deepEqual([m.phase,m.step],['opponent',i]);
      const s=m.duel;
      const preview=dawnIntent(s,i);
      assert.equal(preview.reduce((sum,row)=>sum+row.loss,0),expected-start.hp+s.hp);
      assert.equal(preview.reduce((sum,row)=>sum+row.damage,0),s.attack);
      assert.equal(start.hp-s.hp+lifeLoss(s,Math.max(0,s.attack-s.shield)),expected);
      const next=transition(m,'advance');
      assert.equal(s.hp-next.duel.hp,preview[i].loss);
      m=next;
    }
    assert.deepEqual([m.phase,m.duel.turn,m.duel.ap,m.duel.maxAp,m.duel.hand.length,m.duel.hp],
      ['player',2,5,5,5,start.hp-expected]);
  }
  assert.equal(choices.size,6);
});

test('破晓 · 逐张扣费后返费，巧粉不计球，四轮攻盾与实扣一致',()=>{
  const script=[[1,14,49,14],[10,50,17],[7,14],[10,14,49,17]];
  const damage=[[5,12,22,24],[15,0,36],[5,17],[15,12,22,40]];
  const balances=[[2,1,1,0],[2,2,1],[2,1],[2,1,1,0]];
  let m=open();
  for(let i=0;i<4;i++){
    const rows=replyCards(i+1,'wuyize');
    assert.deepEqual(rows.map(s=>s.card.id),script[i]);
    assert.deepEqual(rows.map(s=>s.remaining),balances[i]);
    assert.deepEqual(rows.map(s=>s.damage),damage[i]);
    assert.ok(rows.every(s=>s.before>=s.card.cost));
    assert.equal(m.duel.attack,[63,51,22,89][i]);
    const armor=m.duel.armor;
    Object.assign(m.duel,{shield:100,color:true,next:8,combo:3});
    m=transition(m,'end');
    for (const [j,hit] of damage[i].entries()){
      const before=m.duel.shield;
      assert.equal(m.step,j);
      m=transition(m,'advance');
      if(m.phase==='opponent') assert.equal(before-m.duel.shield,hit);
    }
    assert.deepEqual([m.phase,m.duel.hp,m.duel.armor-armor,m.duel.shield,m.duel.color,m.duel.combo,m.duel.next],
      ['player',60,[16,6,13,14][i],0,true,0,0]);
    assert.equal(m.duel.openingPenalty,i%2?4:undefined);
  }
  assert.equal(m.duel.attack,wuyize.turns[0].attack);
  assert.equal(m.journal.filter(s=>s.includes('破晓连击 +8')).length,4);
});

test('破晓 · 预览、防守、凝神和怀表不提前消耗棕球压制',()=>{
  let m=open('D_BOT',['watch']);
  Object.assign(m.duel,{hand:[card(28),card(1)],openingPenalty:4,focus:30,armor:0});
  m=transition(transition(m,0),'Q');
  assert.equal(m.duel.openingPenalty,4);
  assert.equal(previewMove(m.duel,0).enemy,144);
  assert.equal(m.duel.openingPenalty,4);
  const hit=transition(m,0);
  assert.equal(hit.duel.openingPenalty,undefined);
  const restored=transition(hit,'undo');
  assert.equal(restored.duel.openingPenalty,4);
  assert.equal(restored.duel.attack,57);
  assert.deepEqual(dawnPreview(1,57).map(r=>r.damage),[0,11,22,24]);
  assert.deepEqual(dawnPreview(1,46,2).map(r=>r.damage),[0,0,22,24]);
  const end=settle(transition(restored,'end'));
  assert.equal(end.duel.hp,47);
  assert.equal(end.duel.openingPenalty,undefined);
});

test('破晓 · S07 / S08 按出牌前连击触发，先支付，返费封顶，巧粉保留球序',()=>{
  for(const combo of [0,2]){
    const s={...open().duel,combo,hand:dawnCards,ap:2,focus:0,armor:0};
    const hit=move(s,0),chalk=move(s,1);
    assert.deepEqual([hit.ap,hit.focus,hit.enemy],[combo?2:1,combo?8:0,combo?139:140]);
    assert.deepEqual([chalk.ap,chalk.next,chalk.hand.length,chalk.combo,chalk.color],
      [combo?3:2,12,combo?2:1,combo,false]);
    assert.equal(move({...s,ap:5},1).ap,5);
    assert.equal(blocked({...s,ap:0},dawnCards[0]),'行动点不足');
  }
});

test('破晓 · 未防守时逐击致死，致命后不再追加出牌',()=>{
  let m=open('D_BOT');
  m.duel.hp=8;
  m=settle(transition(m,'end'));
  assert.deepEqual([m.phase,m.duel.hp,m.step,m.duel.armor],['lost',0,2,16]);
  assert.equal(transition(m,'advance'),m);
});

test('破晓 · 26 不收官，25 和超额伤害立即锁血收官，失手恢复原意图',()=>{
  const m=open();
  Object.assign(m.duel,{enemy:28,armor:0,hand:[card(1)],ap:1});
  assert.equal(transition(m,0).phase,'player');
  m.duel.enemy=2;
  assert.equal(transition(m,0).duel.enemy,1);
  const shot=finish();
  assert.deepEqual([shot.phase,shot.duel.enemy,shot.duel.ap],['finish',25,0]);
  shot.duel.attack=32;
  const miss={...shot.shot,potted:false,foul:false};
  for(const bad of [{requestId:'stale'},{mode:'break_free'},{presetId:'stage2_fin_3'}])
    assert.equal(transition(shot,{...miss,...bad}),shot);
  const back=transition(shot,miss);
  assert.equal(transition(back,miss),back);
  assert.deepEqual([back.phase,back.duel.enemy,back.duel.attack],['opponent',55,32]);
  assert.equal(settle(back).duel.hp,52);
  shot.duel.hp=4;
  assert.equal(transition(shot,{...miss,foul:true,potted:true,foulPoints:4}).phase,'lost');
});

for(const [index,fine,pocket] of [[1,25,[930,66]],[2,45,[500,63]],[3,20,[930,66]]]){
  test('破晓 · 第 '+index+' 杆实际进袋、未进和犯规分支',()=>{
    const m=finish(index);
    assert.ok(m.shot.requestId.endsWith('/'+dawnLayouts[index-1].id));
    assert.equal(m.shot.lockPowerAndSpin,false);
    for(const turns of [fine,0,500]){
      const shot=new FinishShot(m.shot);
      shot.turn(turns,true);
      assert.equal(shot.guide(false),null);
      assert.equal(shot.strike(),true);
      assert.equal(shot.strike(),false);
      const potted=[];
      const result=shot.advance(4000,{onPocket(x,y,c){if(c==='red') potted.push([x,y])}});
      assert.equal(result.foul,turns===500);
      const next=transition(m,result);
      if(turns===fine){
        assert.deepEqual(potted,[pocket]);
        assert.equal(next.phase,'won');
        assert.equal(next.duel.enemy,0);
      }else{
        assert.equal(next.duel.hp,60-(result.foul?result.foulPoints:0));
        assert.equal(next.duel.enemy,index===3?45:55);
        assert.equal(next.phase,index===3?'forced':'opponent');
        if(index===3){
          const lost=transition(next,'advance');
          assert.equal(lost.phase,'lost');
          assert.equal(lost.duel.hp,0);
          assert.equal(transition(lost,0),lost);
        }
      }
    }
  });
}
