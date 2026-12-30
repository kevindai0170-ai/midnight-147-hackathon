import { cards, colors, effects, type Action } from './actions.ts';
import { opponentAP } from './williams.ts';

export const trumpCards:Action[] = [
  {id:47,name:'狂想低杆',type:'红',cost:1,style:'低杆',bonus:{next:14},tip:'下一杆接彩球，攻击 +14。'},
  {id:48,name:'准神重炮',type:'黑',cost:2,style:'低杆',bonus:{strip:8},rule:'cannon',tip:'先打低杆红球，再用重炮收黑。'},
];

function round(name:string,ids:number[]) {
  let ap=opponentAP, combo=0, next=0, low=false, attack=0, guard=0, strip=0;
  const steps=ids.map(id=>{
    const card=[...trumpCards,...cards].find(c=>c.id===id)!;
    const before=ap;
    const b=effects(card);
    const base=colors[card.type][0];
    if (ap<card.cost || (base && (card.type==='红')!==(combo%2===0))) throw new Error('非法牌序 '+name);
    ap-=card.cost;
    const trait=base && ['低杆','高杆'].includes(card.style)?4:0;
    const shred=(b.strip??0)+trait;
    const extra=low && card.rule==='cannon'?12:0;
    const damage=base?Math.round(base*(1+.2*combo))+(b.hit??0)+next+extra:0;
    if (base) { combo++; next=0; }
    low ||= card.style==='低杆';
    next+=b.next??0;
    attack+=damage;
    guard+=b.guard??0;
    strip+=shred;
    return {card,before,remaining:ap,damage,trait,strip:shred,guard:b.guard??0,heal:0,refund:0};
  });
  return {name,ids,attack,guard,strip,heal:0,steps};
}

export const trump = {
  hp:140,shield:6,lethal:25,opening:'先手' as const,
  turns:[
    round('狂想试杆',[47,14]),round('蓄盾整备',[33,27]),
    round('准神重炮',[47,48]),round('大力破阵',[4,14]),
  ],
};

// Spend reductions against the earliest hit first. Shield loss precedes each hit.
export function trumpReply(turn:number,attack:number,shield:number,start=0) {
  const plan=trump.turns[(turn-1)%4];
  const steps=plan.steps.slice(start);
  let delta=attack-steps.reduce((sum,s)=>sum+s.damage,0);
  return steps.map(step=>{
    const damage=Math.max(0,step.damage+delta);
    delta-=damage-step.damage;
    const strip=Math.min(shield,step.strip);
    shield-=strip;
    const block=Math.min(shield,damage);
    shield-=block;
    return {...step,damage,strip,block,shield,loss:damage-block};
  });
}
