import { counter, regrow, selby, selbyIntent } from '../data/selby.ts';
import type { PhysicsShotResult } from '../shared/types.ts';
import { withBlocks, nextAttack, hitSummary, takeHit, draw, move, type Duel } from './duel.ts';
import type { StageOne } from './stageOne.ts';

type Reveal = (m:StageOne, step:number)=>StageOne;

export function overScore(m:StageOne):StageOne {
  const n=(m.attempts+1) as 1|2|3;
  return {...m,phase:'finish',prior:undefined,attempts:n,shot:{
    requestId:m.id+'/over/'+n,mode:'finisher_shot',stageIndex:3,attemptIndex:n,
    presetId:`selby_fin_${n}`,lockPowerAndSpin:false,
    title:['切红破局','斜切底袋','长台决胜'][n-1],
    hintText:n===1?'切红球攻右上底袋。':n===2?'斜切红球攻右下底袋。':'长台攻右下底袋，失手必败。',
  }};
}

export function selbyShot(m:StageOne,r:PhysicsShotResult,reveal:Reveal):StageOne {
  const duel=structuredClone(m.duel);
  const next={...m,shot:undefined,duel,journal:m.journal.slice()};
  function record(line:string) {
    duel.log=line;
    next.journal.push(line);
  }
  const n=m.shot!.attemptIndex!;
  const penalty=Math.min(7,Math.max(4,r.foulPoints||4));
  if (r.mode==='finisher_shot') {
    if (r.potted && !r.foul) {
      record('超分进球 · 突破守夜');
      duel.enemy=0;
      return {...next,phase:'won'};
    }
    if (r.foul) duel.hp=Math.max(0,duel.hp-penalty);
    record(r.foul?'超分犯规 · 生命 −'+penalty:'超分未进');
    if (!duel.hp) return {...next,phase:'lost'};
    return {...next,shot:{
      requestId:m.id+'/escape/'+n,mode:'selby_escape',stageIndex:3,attemptIndex:n,
      presetId:n===1?'selby_escape_1':'selby_escape_2',lockPowerAndSpin:false,
      title:n===1?'棕球藏白':'黄球藏白',hintText:(n===1?'借上库':'借下库')+'反弹，先碰红球，无需进袋。',
    }};
  }
  if (n===3) {
    record('第三次超分失手 · 莱斯特磨王绝地反清 −999');
    return {...next,phase:'forced'};
  }
  if (r.escaped && !r.foul) {
    duel.enemyFloor=0;
    duel.ap=Math.max(2,duel.ap);
    draw(duel,1);
    // Leave a legal attack even if the triggering shot spent the last card.
    const fits=(c:typeof duel.hand[number])=>c.cost<=duel.ap && (duel.color ? !['红','防守','巧粉'].includes(c.type) : c.type==='红');
    if (!duel.hand.some(fits)) {
      const pile=duel.deck.some(fits)?duel.deck:duel.discard;
      const i=pile.findIndex(fits);
      if (i>=0) [duel.hand[duel.hand.length-1],pile[i]]=[pile[i],duel.hand[duel.hand.length-1]];
    }
    record('精彩解球！补一张牌，本回合可直接击败塞尔比');
    return {...next,phase:'player'};
  }
  duel.hp=Math.max(0,duel.hp-penalty);
  record('解球失败 · 生命 −'+penalty);
  if (!duel.hp) return {...next,phase:'lost'};
  duel.enemy=Math.min(selby.hp,duel.enemy+30);
  duel.attack+=counter(duel.turn,duel.armor+10)-counter(duel.turn,duel.armor);
  duel.armor+=10;
  record(duel.log+' · 塞尔比回复 30 生命、10 护盾');
  return reveal(next,0);
}

export function nightfall(m:StageOne):StageOne {
  const growth=regrow(m.duel.armor);
  return {...m,duel:{...m.duel,enemyFloor:1,armor:m.duel.armor+growth},
    journal:[...m.journal,growth?'守夜铁幕 · 残盾滋长 +'+growth:'已破盾 · 铁幕失效']};
}

// The shield grows once, at handover. The two counterattacks both see that
// shield, even after the first shot has resolved. Keep spent cards in place.
export function watchIntent(s:Duel,step?:number) {
  const plan=selbyIntent(s.turn,s.armor,step);
  let attack=s.attack;
  const steps=withBlocks(s,plan.steps.map((card,i)=>{
    const damage=card.spent?0:nextAttack(plan.steps,i,attack);
    attack-=damage;
    const cue=card.trait?'借盾 +'+card.trait:card.guard?'护盾 +'+card.guard:'';
    return {...card,damage,cue};
  }));
  return {...plan,steps};
}

export function selbyReply(m:StageOne,reveal:Reveal):StageOne {
  const s=m.duel;
  const {steps}=watchIntent(s,m.step);
  const card=steps[m.step];
  const {damage,block}=card;
  const {hp,unblocked}=takeHit(s,damage-block);
  const log=[card.card.name,card.trait && '借盾 +'+card.trait,hitSummary(damage,block,s.hp-hp),card.guard && '敌盾 +'+card.guard].filter(Boolean).join(' · ');
  const duel={...s,hp,unblocked,shield:s.shield-block,armor:s.armor+card.guard,attack:s.attack-damage,log};
  const next={...m,duel,journal:[...m.journal,log]};
  if (!hp) return {...next,phase:'lost'};
  if (m.step+1<steps.length) return reveal(next,m.step+1);
  const dealt=move(duel,'end',0);
  dealt.attack=selby.turns[(dealt.turn-1)%4].attack+counter(dealt.turn,dealt.armor);
  dealt.log=log;
  return {...next,phase:'player',step:0,duel:dealt};
}
