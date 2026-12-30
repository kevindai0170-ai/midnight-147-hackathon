import type { RelicSlot } from '../shared/types';
import { restoreRemovals } from './playerDeck.ts';

export const slots = { tip:'皮头', shaft:'前节', butt:'后把', chalk:'巧粉', glove:'手套', charm:'饰品' };
export const ranks = ['普通','稀有','史诗','传说'];
export interface StockItem {
  id: string;
  slot: RelicSlot;
  name: string;
  rank: number;
  price: number;
  effect: string;
  turnAp: number;
}

function gear(id:string, slot:RelicSlot, name:string, rank:number, effect:string, turnAp=0): StockItem {
  const description = turnAp ? '每回合行动点 +'+turnAp+'，'+effect : effect;
  return { id, slot, name, rank, effect:description, turnAp, price:[20,35,50,75][rank] };
}

export const stock = [
  gear('relay_tip','tip','接力皮头',0,'每次进彩球追加 8 攻击'),
  gear('spring_butt','butt','弹簧后把',0,'凝神时获得 6 护盾',1),
  gear('catch_glove','glove','接球手套',0,'连续打出同袋牌时，获得 8 专注并抽 1 张'),
  gear('frost','tip','霜纹皮头',0,'打出原费为 1 的进攻牌时获得 4 护盾'),
  gear('shatter','tip','裂石皮头',1,'消耗至少 2 点的进攻牌先削去对手 10 护盾'),
  gear('echo','tip','回声皮头',2,'每回合首次低杆进彩球，额外触发一次彩球特效'),
  gear('ember','tip','余烬皮头',3,'每回合第三颗及以后的进球追加 18 攻击'),
  gear('guide','shaft','引路前节',0,'每回合第一颗红球提供 8 专注'),
  gear('prism','shaft','折光前节',1,'翻袋进球获得 12 专注'),
  gear('bow','shaft','长弓前节',2,'长台进球追加 16 攻击'),
  gear('tide','shaft','潮汐前节',1,'低杆进球获得 8 护盾'),
  gear('rail','shaft','双轨前节',3,'每回合首次翻袋进球返还 1 行动点并抽 1 张'),
  gear('oak','butt','白橡后把',0,'开战获得 12 护盾'),
  gear('iron','butt','铁壁后把',2,'进攻前护盾至少为 8 时追加 12 攻击'),
  gear('heavy','butt','沉铅后把',1,'每次防守额外获得 5 护盾'),
  gear('heart','butt','狮心后把',3,'生命不高于 30 时，每次进球恢复 5 生命'),
  gear('float','chalk','失重巧粉',0,'每场前 3 次高杆进球，基础攻击提高 20%'),
  gear('mist','chalk','薄雾巧粉',0,'使用巧粉牌时获得 6 专注'),
  gear('amber','chalk','琥珀方块',1,'使用巧粉牌时获得 8 护盾'),
  gear('flame','chalk','蓝焰方块',2,'每回合首次使用巧粉牌，下一次进攻追加 20 攻击'),
  gear('star','chalk','星尘巧粉',3,'每回合首次使用巧粉牌返还 1 行动点'),
  gear('soft','glove','软革手套',0,'轻推进球获得 6 专注'),
  gear('silk','glove','丝绒手套',1,'每回合首次防守抽 1 张',1),
  gear('night','glove','夜行手套',2,'每回合首次进黑球返还 1 行动点'),
  gear('dealer','glove','发牌手套',3,'每回合多发 1 张牌'),
  gear('counter','charm','老旧计分器',0,'本回合此前每进 1 球，本杆攻击 +3'),
  gear('coin','charm','幸运便士',1,'卡牌战胜利额外获得 10 金币'),
  gear('rose','charm','铜玫瑰',1,'进绿球时额外恢复 5 生命'),
  gear('lamp','charm','午夜铜灯',2,'回合开始获得 10 专注',1),
  gear('watch','charm','黑色怀表',3,'每场可撤回一次本回合的出牌，生命归零后失效'),
];

export const slotList = Object.keys(slots) as RelicSlot[];
export const trainingPlan = {
  hp:    {name:'血量',   base:60, step:10, prices:[20,35,50]},
  focus: {name:'专注力', base:60, step:10, prices:[15,30,45]},
  ap:    {name:'行动点', base:5,  step:1,  prices:[55,90]},
} as const;
export type Attribute = keyof typeof trainingPlan;
export const attributes = Object.keys(trainingPlan) as Attribute[];
export type Training = Partial<Record<Attribute,number>>;
export interface Wallet {
  coins:number;
  items:string[];
  emptySlots?:RelicSlot[];
  training?:Training;
  removedCards?:number[];
}
export const storageKey = 'midnight147.tavern.v1';
const byId = new Map(stock.map(item => [item.id,item]));

export const baseAp = trainingPlan.ap.base;
export const openingFocusStep = 5;
export function trainedValue(stat:Attribute, training?:Training) {
  const {base,step}=trainingPlan[stat];
  return base + step*(training?.[stat]??0);
}
export function turnPoints(gear:readonly string[], training?:Training) {
  return stock.reduce((total,item)=>total+(gear.includes(item.id)?item.turnAp:0),trainedValue('ap',training));
}

export function train(w:Wallet,stat:Attribute,quotedLevel:number):Wallet {
  const level=w.training?.[stat]??0;
  const price=trainingPlan[stat].prices[level];
  if (quotedLevel!==level || price===undefined || w.coins<price) return w;
  return {...w,coins:w.coins-price,training:{...w.training,[stat]:level+1}};
}

export function loadWallet(key = storageKey, cleared:ReadonlySet<string>=new Set()): Wallet {
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? 'null');
    if (Number.isSafeInteger(data?.coins) && data.coins >= 0 && Array.isArray(data.items)) {
      const items = [...new Set<string>(data.items)].filter(id => byId.has(id));
      const emptySlots = slotList.filter(key => Array.isArray(data.emptySlots) && data.emptySlots.includes(key));
      const wallet:Wallet={ coins:data.coins, items, emptySlots };
      for (const stat of attributes) {
        const n=data.training?.[stat];
        if (Number.isSafeInteger(n) && n>0 && n<=trainingPlan[stat].prices.length)
          (wallet.training??={})[stat]=n;
      }
      const removed=restoreRemovals(data.removedCards,cleared);
      if (removed.length) wallet.removedCards=removed;
      return wallet;
    }
  } catch {
    // Storage can be unavailable in private browsing.
  }
  return { coins:30, items:[] };
}

// Older saves use inventory order. Explicitly cleared slots stay empty across reloads.
export function equipped(w:Wallet, slot:RelicSlot) {
  if (w.emptySlots?.includes(slot)) return undefined;
  return byId.get([...w.items].reverse().find(id => byId.get(id)?.slot === slot) ?? '');
}
export function loadout(w:Wallet) {
  return slotList.flatMap(slot => equipped(w,slot)?.id ?? []);
}
export function unequip(w:Wallet, slot:RelicSlot):Wallet {
  if (!equipped(w,slot)) return w;
  return {...w, emptySlots:[...(w.emptySlots??[]),slot]};
}
export function equip(w:Wallet, item:StockItem):Wallet {
  if (!w.items.includes(item.id) || equipped(w,item.slot)===item) return w;
  const next = {...w, items:[...w.items.filter(id => id !== item.id), item.id]};
  if (w.emptySlots?.includes(item.slot)) next.emptySlots = w.emptySlots.filter(slot => slot!==item.slot);
  return next;
}
export function acquire(w:Wallet, item:StockItem, wear=true):Wallet {
  if (w.items.includes(item.id)) return w;
  const added = {...w, items:[item.id, ...w.items]};
  if (wear) return equip(added,item);
  // A drop enters the bag without silently changing even a previously empty slot.
  return equipped(w,item.slot) ? added : unequip(added,item.slot);
}
export function buy(w:Wallet, item:StockItem):Wallet {
  if (w.coins < item.price || w.items.includes(item.id)) return w;
  return acquire({ ...w, coins:w.coins-item.price },item);
}

export function loot(w:Wallet, count:number, random = Math.random) {
  const pool = stock.filter(item => !w.items.includes(item.id));
  const picks:StockItem[] = [];
  while (pool.length && picks.length < count) {
    const weights = pool.map(item => [10,6,3,1][item.rank]);
    let roll = random()*weights.reduce((a,b) => a+b,0);
    const index = weights.findIndex(weight => (roll -= weight) < 0);
    picks.push(...pool.splice(index,1));
  }
  return picks;
}
