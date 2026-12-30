import { cards, colors, effects, type Action } from './actions.ts';
import { opponentAP } from './williams.ts';

export const starCards:Action[] = [
  {id:57,name:'围球织星',type:'红',cost:1,style:'同袋',bonus:{guard:6,focus:8,next:8},rule:'weave',tip:'先用一组红彩铺路，再织星补牌。'},
  // 黑球自带 10 点追加伤害，合计 20。
  {id:58,name:'星河满杆',type:'黑',cost:3,style:'高杆',bonus:{hit:10,guard:10,draw:1},rule:'galaxy',tip:'连击越长，收黑伤害越高。留足 3 点行动点。'},
];

function round(name:string,ids:number[],peak:boolean) {
  let ap=opponentAP, combo=0, attack=0, guard=0, pierce=0, next=0;
  const steps=ids.map(id=>{
    const card=[...cards,...starCards].find(c=>c.id===id)!;
    const before=ap, base=colors[card.type][0], b=effects(card);
    if (ap<card.cost || (base && (card.type==='红')!==(combo%2===0))) throw Error('星河牌序错误 '+id);
    const refund=card.rule==='streak' && combo>=2?1:b.ap??0;
    ap=Math.min(opponentAP,ap-card.cost+refund);
    const trait=base && peak && combo?6:0;
    const damage=base?Math.round(base*(1+.2*combo))+(b.hit??0)+next+trait+(card.rule==='galaxy'?combo*6:0):0;
    if (base) { combo++; next=0; }
    next+=b.next??0;
    attack+=damage;
    guard+=b.guard??0;
    pierce+=b.pierce??0;
    return {card,before,remaining:ap,damage,guard:b.guard??0,pierce:b.pierce??0,refund,trait,heal:0};
  });
  return {name,ids,steps,attack,guard,pierce,heal:0};
}

const turns=(peak:boolean)=>[
  round('星河筑垒',[57,13],peak),round('精准穿刺',[1,22],peak),
  round('四连围球',[57,14,37,14],peak),round('星河压轴',[1,35,58],peak),
];
export const ding={hp:200,shield:16,lethal:32,opening:'先手' as const,turns:turns(false)};
const awakened=turns(true);
export const starPlan=(turn:number,peak:boolean)=>(peak?awakened:ding.turns)[(turn-1)%4];

export const starLayouts=[
  {title:'双星切红',hint:'穿过粉黑之间，切红球入右上底袋。',cue:[.49,.42],red:[.79,.24],gap:[.66,.32,.059],assist:1.20},
  {title:'斜穿星河',hint:'从两彩之间斜切红球，攻右下底袋。',cue:[.31,.61],red:[.73,.69],gap:[.6,.66,.05],assist:.96},
  {title:'147 · 决胜长台',hint:'长台薄切红球，攻右上底袋。',cue:[.09,.82],red:[.72,.48],gap:[.6,.55,.045],assist:.80},
] as const;
