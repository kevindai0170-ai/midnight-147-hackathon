import { cards, colors, effects, type Action } from './actions.ts';
import { opponentAP } from './williams.ts';

export const dawnCards:Action[] = [
  {id:49,name:'破晓连追',type:'红',cost:1,style:'同袋',bonus:{hit:7},rule:'dawn',
    tip:'先打进一组红彩再追红，返还行动点并积攒专注。'},
  {id:50,name:'狮吼提速',type:'巧粉',cost:1,style:'蓄势',bonus:{next:12,ap:1},rule:'roar',
    tip:'不改变球色。两连击后使用可多回一点行动并补一张牌，留出行动点空间。'},
];

// Count balls, not cards. The chalk between red and brown leaves the combo at one.
function round(name:string,ids:number[]) {
  let ap=opponentAP, combo=0, next=0, attack=0, guard=0;
  const steps=ids.map(id=>{
    const card=[...cards,...dawnCards].find(c=>c.id===id)!;
    const base=colors[card.type][0];
    if (ap<card.cost || (base && (card.type==='红')!==(combo%2===0))) throw new Error('非法牌序 '+name);
    const b=effects(card);
    const before=ap;
    const refund=(b.ap??0)+(combo>=2 && (card.rule==='dawn'||card.rule==='roar')?1:0);
    ap=Math.min(opponentAP,ap-card.cost+refund);
    const trait=base && combo>=2?8:0;
    const damage=base?Math.round(base*(1+.2*combo))+(b.hit??0)+next+trait:0;
    if (base) { combo++; next=0; }
    next+=b.next??0;
    attack+=damage;
    guard+=b.guard??0;
    return {card,before,remaining:ap,damage,trait,guard:b.guard??0,heal:0,refund,penalty:b.reduce?4:0};
  });
  return {name,ids,attack,guard,heal:0,steps};
}

export const wuyize={
  hp:145,shield:8,lethal:25,opening:'先手' as const,
  turns:[
    round('破晓四连',[1,14,49,14]),round('狮吼蓄势',[10,50,17]),
    round('定杆调整',[7,14]),round('雄狮追击',[10,14,49,17]),
  ],
};

// The enemy spends reductions on the earliest hits. Keep each displayed value in sync
// with the same remaining attack that the turn resolver consumes.
export function dawnPreview(turn:number,attack:number,start=0) {
  const steps=wuyize.turns[(turn-1)%4].steps;
  let remaining=attack;
  return steps.map((step,i)=>{
    const spent=i<start;
    const later=steps.slice(i+1).reduce((sum,r)=>sum+r.damage,0);
    const damage=spent?0:Math.max(0,remaining-later);
    remaining-=damage;
    const cue=step.trait?'破晓连击 +8':step.penalty?'下轮首攻 −4':step.card.rule==='roar'?'下杆 +12':'';
    return {...step,damage,spent,cue};
  });
}

// A local layout refines the shared mid-game preset without adding new IDs to the table contract.
export const dawnLayouts=[
  {id:'p04_fin_1',title:'破晓切角',hint:'中台切红，攻右上底袋。',cueHint:'切红球，瞄准远端底袋。',
    pocketAssist:1.30,cueBallNorm:{x:.38,y:.37},redsNorm:[{id:'red_1',x:.74,y:.26}]},
  {id:'p04_fin_2',title:'远切中袋',hint:'约 34° 切红球，攻上中袋。',cueHint:'约 34° 切红球，攻远侧中袋。',
    pocketAssist:1.06,cueBallNorm:{x:.214,y:.935},redsNorm:[{id:'red_1',x:.46,y:.415}]},
  {id:'p04_fin_3',title:'穿隙长台',hint:'穿过蓝粉球之间的空隙，切红攻右上底袋。',cueHint:'穿过两颗彩球之间，薄切远端底袋。',
    pocketAssist:.88,cueBallNorm:{x:.13,y:.45},redsNorm:[{id:'red_1',x:.76,y:.31}],
    colorOverrides:{blue:{x:.48,y:.425},pink:{x:.58,y:.297}}},
];
