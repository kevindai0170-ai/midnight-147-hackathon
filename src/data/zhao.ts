import { cards, colors, effects, type Action } from './actions.ts';
import { opponentAP, williams } from './williams.ts';

import { trump, trumpCards } from './trump.ts';
import { higgins, higginsCards } from './higgins.ts';
import { wuyize, dawnCards } from './wuyize.ts';
import { osullivan, fireCards } from './osullivan.ts';
import { selby, selbyCards } from './selby.ts';
import { ding, starCards } from './ding.ts';
export type Rival = 'ding' | 'selby' | 'osullivan' | 'higgins' | 'williams' | 'zhao' | 'trump' | 'wuyize';

// Signature cards reuse the matching shot art. The blue ball already adds 10.
const signature:Action[] = [
  {id:43,name:'金左暗切',type:'红',cost:1,style:'薄切',bonus:{},tip:'本轮首杆穿盾 8 点。',rule:'opener'},
  {id:45,name:'轻羽点红',type:'红',cost:1,style:'轻推',bonus:{next:10},tip:'下一杆接彩球，攻击 +10。'},
  {id:46,name:'拂风掠彩',type:'蓝',cost:2,style:'轻推',bonus:{ap:1,next:4},tip:'先支付 2 点，再返 1 点。下一杆进攻加伤 14。'},
];
export const artCell = (id:number)=>({57:7,58:23,55:28,56:17,53:6,54:23,51:8,52:41,49:37,50:35,43:6,45:2,46:19,47:9,48:26}[id]??id)-1;
export const cardNumber = (id:number)=>id>42?'S'+String(id-42).padStart(2,'0'):String(id).padStart(2,'0');
export function collection(first:boolean,second:boolean,third=false, corridor=false) {
  return first ? [...cards,...(second && corridor?higginsCards:[]),...signature.slice(0,second?3:1),...(second && third?trumpCards:[])] : cards;
}
export const nightCards = [...starCards,...selbyCards,...collection(true,true,true,true),...dawnCards,...fireCards];

function round(name:string,ids:number[]) {
  let ap=opponentAP, lights=0, next=0, attack=0, guard=0, heal=0;
  const steps = ids.map((id,i)=>{
    const card=nightCards.find(c=>c.id===id)!;
    const before=ap;
    const b=effects(card);
    const trait=card.style==='轻推' && ++lights>=2 ? 6 : 0;
    if (ap<card.cost || (card.type==='红')!==(i%2===0)) throw new Error('非法牌序 '+name);
    ap=Math.min(opponentAP,ap-card.cost+(b.ap??0));
    const damage=Math.round(colors[card.type][0]*(1+.2*i))+(b.hit??0)+next+trait;
    attack+=damage;
    next=b.next??0;
    guard+=b.guard??0;
    heal+=b.heal??0;
    return {card,before,remaining:ap,damage,trait,guard:b.guard??0,heal:b.heal??0,refund:b.ap??0};
  });
  return {name,ids,attack,guard,heal,steps};
}

export const zhao = {
  hp:120, shield:4, lethal:22, opening:'先手' as const,
  turns:[
    round('轻羽试探',[45,14]),round('拂风三连',[2,46,12]),
    round('绕库回春',[12,16]),round('反角收黑',[45,24]),
  ],
};
export const rivals = {
  ding:{...ding,name:'丁俊晖',short:'丁俊晖',chapter:'第八关'},
  selby:{...selby,name:'马克·塞尔比',short:'塞尔比',chapter:'第七关'},
  osullivan:{...osullivan,name:'罗尼·奥沙利文',short:'奥沙利文',chapter:'第六关'},
  wuyize:{...wuyize,name:'吴宜泽',short:'吴宜泽',chapter:'第四关'},
  higgins:{...higgins,name:'约翰·希金斯',short:'希金斯',chapter:'第五关'},
  trump:{...trump,name:'贾德·特鲁姆普',short:'特鲁姆普',chapter:'第三关'},
  williams:{...williams,name:'马克·威廉姆斯',short:'威廉姆斯',chapter:'第一关'},
  zhao:{...zhao,name:'赵心童',short:'赵心童',chapter:'第二关'},
};
export function planFor(rival:Rival,turn:number) {
  const turns=rivals[rival].turns;
  return turns[(turn-1)%turns.length];
}
