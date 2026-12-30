import { fireLayouts, osullivan } from '../data/osullivan.ts';
import type { PhysicsShotRequest, PhysicsShotResult } from '../shared/types.ts';
import { nextAttack, withBlocks, hitSummary, takeHit, move, type Duel } from './duel.ts';
import type { StageOne } from './stageOne.ts';
import { receiveOutcome } from './receiveTactics.ts';

type Reveal=(m:StageOne,step:number)=>StageOne;
const plan=(turn:number)=>osullivan.turns[(turn-1)%4];

// P06 uses its own request suffix and local rack, without adding shared preset IDs.
export function fireShot(id:string,index=0):PhysicsShotRequest {
  const layout=fireLayouts[index];
  return {requestId:id+'/'+layout.id,stageIndex:2,mode:index?'finisher_shot':'second_aim_only',
    attemptIndex:index?index as 1|2|3:undefined,lockPowerAndSpin:!index,
    title:layout.title,hintText:layout.hint};
}

export function fireTimeout(m:StageOne):StageOne {
  const count=m.impatience??0;
  if (m.expired || count>=2) return m;
  const extra=plan(m.duel.turn).attack?10:0;
  const log='不耐烦 '+(count+1)+'/2 · '+(extra?'本轮首攻 +10':'本轮无进攻，失去直觉奖励');
  const add=(s:StageOne['duel'])=>({...s,attack:s.attack+extra});
  return {...m,expired:true,impatience:count+1,prior:m.prior && add(m.prior),
    duel:{...add(m.duel),log},journal:[...m.journal,log]};
}

export function fireEnd(m:StageOne,reveal:Reveal) {
  if (m.impatience) return reveal(m,0);
  const focus=Math.min(m.duel.maxFocus,m.duel.focus+6);
  const log='第一眼直觉 · 专注 +'+(focus-m.duel.focus);
  return reveal({...m,duel:{...m.duel,focus},journal:[...m.journal,log]},0);
}

export function fireResult(m:StageOne,r:PhysicsShotResult,reveal:Reveal):StageOne {
  const s={...m.duel};
  const penalty=r.foul?Math.max(4,Math.min(7,r.foulPoints||4)):0;
  s.hp=Math.max(0,s.hp-penalty);
  const success=r.potted && !r.foul;
  const next=(phase:StageOne['phase'],log:string):StageOne=>({...m,phase,shot:undefined,
    duel:{...s,log},journal:[...m.journal,log]});
  const foul=penalty?'犯规 −'+penalty+' · ':'';
  if (!s.hp) return next('lost',foul+'生命耗尽');
  if (m.phase==='opening') {
    Object.assign(s,receiveOutcome(s,'osullivan',success));
    if (success) {
      return next('player','抢攻得手 · 对手生命 −15 · 专注 +15 · 接彩球');
    }
    return next('player',foul+'首杆未进 · 对手护盾 +10 · 首攻 +6');
  }
  if (success) {
    s.enemy=0;
    return next('won','合法进球 · 点亮半决赛左印');
  }
  const forced=m.attempts===3;
  s.enemy+=forced?22:32;
  const recovered=next('forced','收官'+foul+(forced?'对手回复 22 · 5分08秒极速清台 −999':'失手 · 奥沙利文回复 32'));
  return forced?recovered:fireEnd(recovered,reveal);
}

// Show the same remaining shots the opponent will actually play. First-shot
// bonuses and reductions affect normal attack only, never the pink's pierce.
export function fireIntent(s:Duel,start=0) {
  const steps=plan(s.turn).steps;
  let attack=s.attack;
  return withBlocks(s,steps.map((step,i)=>{
    const spent=i<start;
    const damage=spent?0:nextAttack(steps,i,attack);
    const pierce=spent?0:step.pierce;
    attack-=damage;
    const cue=pierce?'穿盾 +'+pierce:step.guard?'护盾 +'+step.guard:'';
    return {...step,spent,damage,pierce,cue};
  }));
}

export function fireReply(m:StageOne,reveal:Reveal):StageOne {
  const s=m.duel, steps=fireIntent(s,m.step), hit=steps[m.step];
  const {damage,block}=hit;
  const {hp,unblocked}=takeHit(s,damage-block+hit.pierce);
  const log=[hit.card.name,hitSummary(damage,block,s.hp-hp,hit.pierce),hit.guard && '对手盾 +'+hit.guard,
    hit.refund && '返 1 行动点'].filter(Boolean).join(' · ');
  const duel={...s,hp,unblocked,log,attack:s.attack-damage,shield:s.shield-block,armor:s.armor+hit.guard};
  const next={...m,duel,journal:[...m.journal,log]};
  if (!hp) return {...next,phase:'lost'};
  if (m.step+1<steps.length) return reveal(next,m.step+1);
  const dealt=move(duel,'end',0);
  dealt.attack=plan(dealt.turn).attack;
  dealt.log=log;
  return {...next,duel:dealt,step:0,phase:'player',impatience:0,expired:false};
}
