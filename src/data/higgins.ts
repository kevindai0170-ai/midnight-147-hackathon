import { cards, colors, effects, type Action } from './actions.ts';
import { opponentAP } from './williams.ts';

export const higginsCards:Action[] = [
  {id:51,name:'巫师折镜',type:'红',cost:2,style:'翻袋',bonus:{guard:10,reduce:6},tip:'借库入红，同时减攻和筑盾。'},
  {id:52,name:'回廊锁局',type:'防守',cost:1,style:'斯诺克',bonus:{guard:10,reduce:4},tip:'希金斯使用时干扰下回合首次专注，玩家使用时改为减攻 4。'},
];

function round(name:string,ids:number[],even=false,carry=0) {
  let ap=opponentAP, combo=0, next=carry, attack=0, guard=even?8:0;
  const steps=ids.map(id=>{
    const card=[...cards,...higginsCards].find(c=>c.id===id)!;
    const before=ap;
    const base=colors[card.type][0];
    const b=effects(card);
    if (ap<card.cost || (base && (card.type==='红')!==(combo%2===0))) throw new Error('非法牌序 '+name);
    ap=Math.min(opponentAP,ap-card.cost+(b.ap??0));
    const damage=base?Math.round(base*(1+.2*combo))+(b.hit??0)+next:0;
    if (base) { combo++; next=0; }
    next+=b.next??0;
    guard+=b.guard??0;
    attack+=damage;
    const disrupt=card.style==='斯诺克' || card.type==='棕';
    return {card,before,remaining:ap,damage,trait:0,heal:0,guard:b.guard??0,refund:b.ap??0,disrupt};
  });
  return {name,ids,steps,attack,guard,heal:0,carry:next,passive:even?8:0};
}

const lock=round('封锁底袋',[31],true);
export const higgins = {
  hp:145,shield:16,lethal:25,opening:'后手' as const,
  turns:[round('巫师折镜',[51,14]),lock,round('反角收黑',[5,24],false,lock.carry),round('回廊锁局',[7,17,52],true)],
};
export const corridorShots = [
  ['近中袋直球','轻推红球攻上中袋。',1.32],
  ['斜切底袋','避开蓝球，斜切红球攻右下底袋。',1.08],
  ['反角长台','薄切红球攻左下底袋。',.90],
] as const;
