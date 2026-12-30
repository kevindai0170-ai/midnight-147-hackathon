import { cards, colors, effects, type Action } from './actions.ts';
import { opponentAP } from './williams.ts';

export const fireCards:Action[] = [
  {id:53,name:'左右开弓',type:'红',cost:1,style:'薄切',bonus:{},rule:'streak',tip:'已有两连击时换手薄切，返还 1 行动点。'},
  {id:54,name:'流火极速',type:'黑',cost:2,style:'长台',bonus:{ap:1},tip:'先支付 2 行动点收黑，再返还 1 点续攻。'},
];

function round(name:string,ids:number[]) {
  let ap=opponentAP, combo=0, attack=0, guard=0, pierce=0;
  const steps=ids.map(id=>{
    const card=[...cards,...fireCards].find(c=>c.id===id)!;
    const base=colors[card.type][0], b=effects(card), before=ap;
    if (ap<card.cost || (base && (card.type==='红')!==(combo%2===0))) throw new Error('非法牌序 '+name);
    const refund=card.rule==='streak' && combo>=2?1:b.ap??0;
    ap=Math.min(opponentAP,ap-card.cost+refund);
    const damage=base?Math.round(base*(1+.2*combo++))+(b.hit??0):0;
    attack+=damage;
    guard+=b.guard??0;
    pierce+=b.pierce??0;
    return {card,before,remaining:ap,damage,guard:b.guard??0,pierce:b.pierce??0,refund,trait:0,heal:0};
  });
  return {name,ids,attack,guard,pierce,steps,heal:0};
}

export const osullivan={
  hp:165,shield:8,lethal:28,opening:'后手' as const,
  turns:[
    round('中袋点粉',[12,22]),round('流火四连',[53,24,37,14]),
    round('沉着架杆',[30,27]),round('极速风暴',[5,54,53,17]),
  ],
};

export const fireLayouts=[
  {id:'p06_second_open',title:'远台薄切',hint:'只调方向，薄切红球攻右上底袋。',cue:[.27,.25],red:[.75,.34],assist:1.08},
  {id:'p06_fin_1',title:'顺角中袋',hint:'顺角送红球入上中袋。',cue:[.405,.59],red:[.47,.22],assist:1.26},
  {id:'p06_fin_2',title:'反角切红',hint:'反切约 36°，攻右上底袋。',cue:[.32,.28],red:[.74,.346],assist:1.02},
  {id:'p06_fin_3',title:'贴库决胜',hint:'薄切贴库红球，沿顶库攻右上底袋。',cue:[.26,.81],red:[.63,.022],assist:.86},
] as const;
