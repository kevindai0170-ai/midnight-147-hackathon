import { corridorShots, higgins } from '../data/higgins.ts';
import type { PhysicsShotResult } from '../shared/types.ts';
import type { StageOne } from './stageOne.ts';
import { nextAttack, withBlocks, hitSummary, takeHit, move, type Duel } from './duel.ts';
import { receiveOutcome } from './receiveTactics.ts';

export function corridorFinish(m:StageOne):StageOne {
  const attemptIndex=(m.attempts+1) as 1|2|3;
  const [title,hintText]=corridorShots[m.attempts];
  return {...m,phase:'finish',prior:undefined,attempts:attemptIndex,shot:{
    requestId:m.id+'/p05/finish/'+attemptIndex,stageIndex:2,mode:'finisher_shot',
    presetId:`stage2_fin_${attemptIndex}`,attemptIndex,lockPowerAndSpin:false,title,hintText,
  }};
}

type Reveal=(m:StageOne,step:number)=>StageOne;
export function corridorShot(m:StageOne,r:PhysicsShotResult,reveal:Reveal):StageOne {
  const duel={...m.duel};
  const penalty=r.foul?Math.min(7,Math.max(4,r.foulPoints||4)):0;
  duel.hp=Math.max(0,duel.hp-penalty);
  const result=(phase:StageOne['phase'],log:string):StageOne=>({
    ...m,phase,shot:undefined,duel:{...duel,log},journal:[...m.journal,log],
  });
  const cause=penalty?'犯规 · 生命 −'+penalty:'未进';
  if (!duel.hp) return result('lost',(m.phase==='opening'?'后手首杆':'收官')+cause);
  if (m.phase==='opening') {
    const success=r.potted && !r.foul;
    Object.assign(duel,receiveOutcome(duel,'higgins',success));
    if (success) {
      return result('player','后手进球 · 生命直伤 15 · 专注 +15 · 接彩球');
    }
    return result('player','后手'+cause+' · 希金斯护盾 +10 · 首轮每杆 +4');
  }
  if (r.potted && !r.foul) {
    duel.enemy=0;
    return result('won','收官进球，走出回廊！');
  }
  if (m.attempts===3) {
    duel.enemy+=20;
    return result('forced','收官'+cause+' · 希金斯回复 20 生命 · 回廊锁死清台 −999');
  }
  duel.enemy+=30;
  duel.armor+=6;
  return reveal(result('opponent','收官'+cause+' · 希金斯回复 30 生命，护盾 +6'),0);
}

export function corridorIntent(s:Duel,start=0) {
  const plan=higgins.turns[(s.turn-1)%4];
  const bonus=s.turn===1?s.openingBonus??0:0;
  const steps=plan.steps.map(step=>({...step,damage:step.damage?step.damage+bonus:0}));
  let attack=s.attack;
  return withBlocks(s,steps.map((step,i)=>{
    const spent=i<start;
    const damage=spent?0:nextAttack(steps,i,attack);
    attack-=damage;
    const cue=step.disrupt?'回廊干扰':plan.carry?'下杆 +'+plan.carry:
      bonus?'首轮攻击 +'+bonus:step.guard?'护盾 +'+step.guard:'';
    return {...step,spent,damage,cue};
  }));
}

export function corridorReply(m:StageOne,reveal:Reveal):StageOne {
  const s=m.duel;
  const plan=higgins.turns[(s.turn-1)%4];
  const step=corridorIntent(s,m.step)[m.step];
  const {damage,block}=step;
  const {hp,unblocked}=takeHit(s,damage-block);
  const log=[step.card.name,hitSummary(damage,block,s.hp-hp),
    step.guard && '对手盾 +'+step.guard,step.disrupt && '回廊干扰',step.refund && '返 1 行动点',
    plan.carry && '下杆 +14'].filter(Boolean).join(' · ');
  const duel={...s,hp,unblocked,attack:s.attack-damage,shield:s.shield-block,armor:s.armor+step.guard,log};
  const next={...m,duel,journal:[...m.journal,log]};
  if (!hp) return {...next,phase:'lost'};
  if (m.step+1<plan.steps.length) return reveal(next,m.step+1);
  const dealt=move(duel,'end',0);
  dealt.openingBonus=0;
  dealt.attack=higgins.turns[(dealt.turn-1)%4].attack;
  dealt.focusDisrupted=plan.steps.some(c=>c.disrupt);
  dealt.log=log;
  return {...next,step:0,phase:'player',duel:dealt};
}
