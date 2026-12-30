import type { CSSProperties } from 'react';
import { blocked, previewMove, type Duel } from '../../core/duel';
import { colors, describe, effects, type Action } from '../../data/actions';
import { replyCards } from '../../core/stageOne';

const tones = {
  红:['#a8353e','#ff8977'], 黄:['#ba822a','#ffda68'], 绿:['#267446','#8eea8b'],
  棕:['#935230','#ffc696'], 蓝:['#225aa0','#9ad5ff'], 粉:['#ad426c','#ffa8db'],
  黑:['#574687','#c8b7ff'], 防守:['#197768','#7ce4d3'], 巧粉:['#2f6393','#9ac8ff'],
};

function CardIllustration({id}:{id:number}) {
  const cell = id-1;
  return <>
    <span className="art"><span className="pic" style={{backgroundPosition:
      (cell%6)*20+'% '+Math.floor(cell/6)*100/6+'%'}}/></span>
    <svg viewBox="0 0 220 300" aria-hidden="true">
      {[false,true].map(flip=><path key={String(flip)} fill="none" stroke="var(--ink)" strokeWidth="3"
        transform={flip?'translate(220,0) scale(-1,1)':undefined}
        d="M9 74L9 56H27L9 74M9 241v24q0 23 23 23h14q10 0 10-10t-9-9q-8 0-6 8M12 253L31 271"/>)}
    </svg>
  </>;
}

function summary(card:Action, s:Duel, index:number, reason:string) {
  const base = colors[card.type][0];
  const b = effects(card);
  const lines:string[] = [];
  if (base) {
    const next = !reason && previewMove(s,index);
    if (next) {
      if (s.enemy!==next.enemy) lines.push((s.enemy-next.enemy)+' 伤害');
      if (s.armor!==next.armor) lines.push('削盾 '+(s.armor-next.armor));
    } else lines.push((base+(b.hit??0)+(b.pierce??0))+' 伤害');
  }
  if (b.pay) lines.push('生命 −'+b.pay);
  if (b.guard) lines.push('护盾 +'+b.guard);
  if (b.reduce) lines.push('敌攻 −'+b.reduce);
  if (b.heal) lines.push('生命 +'+b.heal);
  if (b.focus) lines.push('专注 +'+b.focus);
  if (b.ap) lines.push('返还 '+b.ap+' 行动点');
  if (b.next) lines.push('下次进攻 +'+b.next);
  if (b.draw) lines.push('抽 '+b.draw+' 张牌');
  if (!base && b.strip) lines.push('削盾 '+b.strip);
  if (card.rule) lines.push({
    streak:'2 连击返 1 点',shield:'护盾转伤害',rescue:'低血额外回血',
    wave:'3 连击抽 2 张',trap:'进彩后敌攻 −10',
  }[card.rule]);
  if (lines.length===1 && b.pierce) lines.push('含穿盾 '+b.pierce);
  if (lines.length===1 && b.hit) lines.push('基础 '+base+' + 追加 '+b.hit);
  if (lines.length===1 && !base) lines.push('不改变球色');
  if (lines.length===1) lines.push(card.type==='红'?'进球后接彩':'进球后接红');
  return [lines[0],lines.length>2 ? lines[1]+' …' : lines[1]];
}

interface HandProps {
  state:Duel;
  opponentStep?:number;
  playing?:number;
  selected:number;
  select:(index:number)=>void;
  locked:boolean;
}

export function MatchHand({state:s,opponentStep,selected,select,locked,playing}:HandProps) {
  const enemy = opponentStep!==undefined;
  const replies = replyCards(s.turn);
  const hand = enemy?replies.map(r=>r.card):s.hand;
  const count = hand.length;
  const active = enemy?opponentStep:selected;
  // The raised card gets a full gap on the right so it never hides the next cost.
  const gap = Math.min(186, 780/Math.max(1,count-1));
  const reserve = active>=0 && active<count-1 ? Math.max(0,228-gap) : 0;
  const compact = count>6;
  return <div className="match-hand" role="group" aria-label={enemy?'对手牌序':'手牌'}>
    {hand.map((card,j)=>{
      const k = j-(count-1)/2;
      const raised = j===active;
      const reason = enemy?'':blocked(s,card);
      const spent = enemy && j<active;
      const [col,ink] = tones[card.type];
      const [line1,line2] = enemy ? [
        j<active?'已打出':raised?'正在出牌':'待出牌',
        '行动点 '+replies[j].before+' → '+replies[j].remaining,
      ] : summary(card,s,j,reason);
      const arc = k*5/Math.max(5,count-1);
      const x = k*gap + (j>active?reserve/2:-reserve/2);
      const label = card.name+'，消耗 '+card.cost+' 行动点'+(reason?'，'+reason:'');
      return <button key={card.id} type="button" disabled={locked||enemy} aria-hidden={spent || undefined}
        className={'slot'+(reason?' off':'')+(raised?' active':'')+(compact?' compact':'')+
          (playing===j?' playing':'')} aria-label={label}
        aria-pressed={raised} onClick={()=>select(j)} title={enemy?line2:describe(card)}
        style={{'--col':col,'--ink':ink,'--x':x+'px','--a':arc*3.9+'deg',
          '--y':27+2.25*arc*arc+'px'} as CSSProperties}>
        {playing===j && <span className="played-by" aria-hidden="true">{enemy?'威廉姆斯出牌':'我方出牌'}</span>}
        <span className="paper">
          <span className="name">{card.name}</span><span className="cost">{card.cost}</span>
          <CardIllustration id={card.id}/>
          <span className="band">{reason || '◆ '+card.style+' ◆'}</span>
          <span className="ability">{line1}<small>{line2}</small></span>
          <span className="type">{card.type.length===1?card.type+'球进攻':card.type+'牌'}</span>
        </span>
      </button>;
    })}
  </div>;
}
