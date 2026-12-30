import type { CSSProperties } from 'react';
import { blocked, previewMove, type Duel } from '../../core/duel';
import { colors, describe, effects, type Action } from '../../data/actions';
import type { replyCards } from '../../core/stageOne';
import { artCell } from '../../data/zhao';

const tones = {
  红:['#a8353e','#ff8977'], 黄:['#ba822a','#ffda68'], 绿:['#267446','#8eea8b'],
  棕:['#935230','#ffc696'], 蓝:['#225aa0','#9ad5ff'], 粉:['#ad426c','#ffa8db'],
  黑:['#574687','#c8b7ff'], 防守:['#197768','#7ce4d3'], 巧粉:['#2f6393','#9ac8ff'],
};

function CardIllustration({id}:{id:number}) {
  const cell = artCell(id);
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

function summary(card:Action, s:Duel, index:number, reason:string, narrow:boolean) {
  const base = colors[card.type][0];
  const b = effects(card);
  const lines:string[] = [];
  if (base) {
    const next = !reason && previewMove(s,index);
    if (next) {
      if (s.enemy!==next.enemy) lines.push((narrow?'敌血':'对手生命')+' −'+(s.enemy-next.enemy));
      if (s.armor!==next.armor) lines.push('削盾 '+(s.armor-next.armor));
      if (!lines.length) lines.push('无伤');
    } else {
      lines.push((narrow?'攻击 ':'牌面攻击 ')+(base+(b.hit??0)));
      if (b.strip) lines.push('削盾 '+b.strip);
    }
    if (b.pierce) lines.push('穿盾 '+b.pierce);
  }
  if (b.pay) lines.push('生命 −'+b.pay);
  if (b.guard) lines.push('护盾 +'+b.guard);
  if (b.reduce) lines.push('敌攻 −'+b.reduce);
  if (b.heal) lines.push('生命 +'+b.heal);
  if (b.focus) lines.push('专注 +'+(s.focusDisrupted?Math.max(0,b.focus-4):b.focus));
  if (b.ap) lines.push('返还 '+b.ap+' 点');
  if (b.next) lines.push((narrow?'下杆':'下次进攻')+' +'+b.next);
  if (b.draw) lines.push('抽 '+b.draw+' 张');
  if (!base && b.strip) lines.push('削盾 '+b.strip);
  if (card.rule) lines.push(...{
    weave:['2连抽1张'],galaxy:['每连击加6攻'],
    dawn:['2连返1点','2连专注+8'],roar:['2连多返1点','2连抽1张'],
    cannon:['低杆后加12攻'],opener:['首杆穿盾8'],streak:['2连返1点'],curtain:['有盾再加6盾'],
    shield:['护盾一半加攻'],rescue:['生命≤30多回10'],wave:['3连抽2张'],trap:['进彩后敌攻−10'],
  }[card.rule]);
  if (lines.length===1 && b.hit) lines.push('攻击 '+base+'+'+b.hit);
  if (lines.length===1 && !base) lines.push('不改变球色');
  if (lines.length===1) lines.push(card.type==='红'?'进球后接彩':'进球后接红');
  return lines;
}

interface HandProps {
  replies:ReturnType<typeof replyCards>;
  intentCue?:string;
  name:string;
  state:Duel;
  opponentStep?:number;
  playing?:number;
  selected:number;
  select:(index:number)=>void;
  locked:boolean;
}

export function MatchHand({state:s,replies,intentCue,name,opponentStep,selected,select,locked,playing}:HandProps) {
  const enemy = opponentStep!==undefined;
  const hand = enemy?replies.map(r=>r.card):s.hand;
  const count = hand.length;
  const active = enemy?opponentStep:selected;
  // Large hands share the space between the side panels without stacking text.
  const compact = count>=6;
  const expanded = active>=0 && active<count;
  const fullWidth = 234;
  const freeWidth = 1060 - (expanded?fullWidth:0);
  const gap = compact ? freeWidth/(count-Number(expanded)) : 186;
  const reserve = expanded && active<count-1 ? (228-gap)/2 : 0;
  return <div className="match-hand" role="group" aria-label={enemy?'对手牌序':'手牌'}>
    {hand.map((card,j)=>{
      const k = j-(count-1)/2;
      const raised = j===active;
      const reason = enemy?'':blocked(s,card);
      const spent = enemy && j<active;
      const [col,ink] = tones[card.type];
      const lines = enemy ? [
        j<active?'已打出':raised?intentCue||'正在出牌':'待出牌',
        '行动点 '+replies[j].before+' → '+replies[j].remaining,
      ] : summary(card,s,j,reason,!raised && gap<130);
      const arc = k*5/Math.max(5,count-1);
      const shift = compact && expanded ? Math.sign(j-active)*(fullWidth-gap)/2 : j>active?reserve:-reserve;
      const x = k*gap + shift;
      const label = card.name+'，消耗 '+card.cost+' 行动点'+(reason?'，'+reason:'');
      return <button key={enemy?j:card.id} type="button" disabled={locked||enemy} aria-hidden={spent || undefined}
        className={'slot'+(reason?' off':'')+(raised?' active':'')+(compact?' compact':'')+
          (playing===j?' playing':'')} aria-label={label}
        aria-pressed={raised} onClick={()=>select(j)} title={enemy?lines[1]:describe(card)}
        aria-description={lines.join('，')}
        style={{'--col':col,'--ink':ink,'--size':gap+'px','--x':x+'px','--a':arc*(compact?1.5:3.9)+'deg',
          '--y':27+2.25*arc*arc+'px'} as CSSProperties}>
        {playing===j && <span className="played-by" aria-hidden="true">{enemy?name+'出牌':'我方出牌'}</span>}
        <span className="paper">
          <span className="name">{card.name}</span><span className="cost">{card.cost}</span>
          <CardIllustration id={card.id}/>
          <span className="ability">
            <span className="band">{reason || card.style}</span>
            {lines.map((line,i)=><span key={i} className="effect">{line}</span>)}
          </span>
          <span className="type">{card.type.length===1?card.type+'球进攻':card.type+'牌'}</span>
        </span>
      </button>;
    })}
  </div>;
}
