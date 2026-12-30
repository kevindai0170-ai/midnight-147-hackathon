import { cards, colors, effects, type Action } from './actions.ts';
import { opponentAP } from './williams.ts';

export const selbyCards:Action[] = [
  {id:55,name:'守夜铁幕',type:'防守',style:'斯诺克',cost:1,bonus:{guard:12},rule:'curtain',tip:'先叠盾，再筑起铁幕。'},
  {id:56,name:'磨王反噬',type:'棕',style:'同袋',cost:2,bonus:{},rule:'shield',tip:'接红球打出，护盾越厚，反击越重。'},
];

export const regrow = (armor:number)=>Math.min(10,Math.ceil(armor/2));
export const counter = (turn:number,armor:number)=>turn%4===3 ? 2*Math.floor((armor+regrow(armor))/2) : 0;

function round(name:string,ids:number[]) {
  let ap=opponentAP, combo=0, attack=0, guard=0;
  const steps=ids.map(id=>{
    const card=[...cards,...selbyCards].find(c=>c.id===id)!;
    const before=ap;
    const base=colors[card.type][0];
    if (ap<card.cost || (base && (card.type==='红')!==(combo%2===0))) throw Error('守夜牌序错误 '+id);
    ap-=card.cost;
    const b=effects(card);
    const damage=base?Math.round(base*(1+.2*combo++))+(b.hit??0):0;
    attack+=damage;
    guard+=b.guard??0;
    return {card,before,remaining:ap,damage,guard:b.guard??0,trait:0,refund:0};
  });
  return {name,ids,steps,attack,guard};
}

export const selby={
  hp:180,shield:20,lethal:30,opening:'先手' as const,
  turns:[round('定杆设局',[7,17,41]),round('铁幕叠甲',[55,28,29]),
    round('借盾反杀',[38,56]),round('双库藏白',[8,17])],
};

export function selbyIntent(turn:number,armor:number,step?:number) {
  const growth=step===undefined?regrow(armor):0;
  const steps=selby.turns[(turn-1)%4].steps.map((s,i)=>{
    const spent=i<(step??0);
    const trait=s.card.rule==='shield'?Math.floor((armor+growth)/2):0;
    const guard=s.guard+(s.card.rule==='curtain' && armor>0?6:0);
    return {...s,spent,trait,damage:spent?0:s.damage+trait,guard:spent?0:guard};
  });
  return {growth,steps,guard:steps.reduce((total,s)=>total+s.guard,growth)};
}
