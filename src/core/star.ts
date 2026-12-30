import { ding, starLayouts, starPlan } from '../data/ding.ts';
import { hitSummary, takeHit, move, type Duel } from './duel.ts';
import type { StageOne } from './stageOne.ts';

type Reveal=(m:StageOne,step:number)=>StageOne;

// Only the opponent script jumps. The player's turn count and undo snapshot stay intact.
export function starAction(m:StageOne):StageOne {
  const s=m.duel;
  if (s.enemy<=100 && !s.starRound) {
    const reduction=starPlan(s.turn,false).attack-s.attack;
    s.starRound=(s.turn-1)%4<2?3:s.turn;
    s.attack=Math.max(0,starPlan(s.starRound,true).attack-reduction);
    s.armor+=12;
    s.log='巅峰围球觉醒 · 护盾 +12，第二杆起每杆 +6';
    m.journal.push(s.log);
  }
  if (s.enemy>ding.lethal) return m;
  const n=(m.attempts+1) as 1|2|3;
  const layout=starLayouts[n-1];
  return {...m,phase:'finish',prior:undefined,attempts:n,shot:{
    requestId:m.id+'/p08_fin_'+n,stageIndex:3,attemptIndex:n,mode:'finisher_shot',
    title:layout.title,hintText:layout.hint,lockPowerAndSpin:false,
  }};
}

export function starMiss(m:StageOne,hp:number,cause:string,reveal:Reveal):StageOne {
  const forced=m.attempts===3;
  const heal=forced?25:35, guard=forced?0:m.attempts===1?8:12;
  const log=cause+' · 丁俊晖回复 '+heal+' 生命'+(forced?' · 星河 147 清台 −999':'，护盾 +'+guard);
  const duel={...m.duel,hp,enemy:m.duel.enemy+heal,armor:m.duel.armor+guard,log};
  const next={...m,duel,journal:[...m.journal,log]};
  return forced?{...next,phase:'forced'}:reveal(next,0);
}

export function starIntent(s:Duel,index=0) {
  const plan=starPlan(s.starRound??s.turn,!!s.starRound);
  const steps=plan.steps.slice(index);
  const pierce=steps.reduce((n,r)=>n+r.pierce,0);
  const guard=steps.reduce((n,r)=>n+r.guard,0);
  const weave=!s.starRound && s.armor+guard>0?6:0;
  return {plan,pierce,guard:guard+weave,weave,loss:Math.max(0,s.attack-s.shield)+pierce};
}

export function starReply(m:StageOne,reveal:Reveal):StageOne {
  const s=m.duel;
  const {plan,weave}=starIntent(s,m.step);
  const step=plan.steps[m.step];
  const last=m.step===plan.steps.length-1;
  const pending=plan.steps.slice(m.step+1).reduce((sum,r)=>sum+r.damage,0);
  const damage=Math.max(0,s.attack-pending);
  const block=Math.min(s.shield,damage);
  const {hp,unblocked}=takeHit(s,damage-block+step.pierce);
  const extra=last && hp?weave:0;
  const log=[step.card.name,step.trait && '巅峰 K 球 +6',step.refund && '返 '+step.refund+' 行动点',
    hitSummary(damage,block,s.hp-hp,step.pierce),
    step.guard && '对手盾 +'+step.guard,extra && '星河织局 +6 盾'].filter(Boolean).join(' · ');
  const duel={...s,hp,unblocked,shield:s.shield-block,armor:s.armor+step.guard+extra,attack:s.attack-damage,log};
  const next={...m,duel,journal:[...m.journal,log]};
  if (!hp) return {...next,phase:'lost'};
  if (!last) return reveal(next,m.step+1);
  const dealt=move(duel,'end',0);
  if (s.starRound) dealt.starRound=s.starRound+1;
  dealt.attack=starIntent(dealt).plan.attack;
  dealt.log=log;
  return {...next,duel:dealt,phase:'player',step:0};
}
