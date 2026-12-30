import type { RelicSlot } from '../shared/types';

export const slots = { tip:'皮头', shaft:'前节', butt:'后把', chalk:'巧粉', glove:'手套', charm:'饰品' };
export const ranks = ['普通','稀有','史诗','传说'];
export interface StockItem {
  id: string;
  slot: RelicSlot;
  name: string;
  rank: number;
  price: number;
  effect: string;
}

function gear(id:string, slot:RelicSlot, name:string, rank:number, effect:string): StockItem {
  return { id, slot, name, rank, effect, price:[20,35,50,75][rank] };
}

export const stock = [
  gear('relay_tip','tip','接力皮头',0,'每次进彩球追加 8 伤害'),
  gear('spring_butt','butt','弹簧后把',0,'使用 Q 技能时获得 6 护盾'),
  gear('catch_glove','glove','接球手套',0,'连续打出同袋牌时，获得 8 专注并抽 1 张'),
  gear('frost','tip','霜纹皮头',0,'打出原费为 1 的进攻牌时获得 4 护盾'),
  gear('shatter','tip','裂石皮头',1,'原费 2 的进攻牌先削去对手 10 护盾'),
  gear('echo','tip','回声皮头',2,'每回合首次低杆进彩球，额外触发一次彩球特效'),
  gear('ember','tip','余烬皮头',3,'每回合第三颗及以后的进球追加 18 伤害'),
  gear('guide','shaft','引路前节',0,'每回合第一颗红球提供 8 专注'),
  gear('prism','shaft','折光前节',1,'翻袋进球获得 12 专注'),
  gear('bow','shaft','长弓前节',2,'长台进球追加 16 伤害'),
  gear('tide','shaft','潮汐前节',1,'低杆进球获得 8 护盾'),
  gear('rail','shaft','双轨前节',3,'每回合首次翻袋进球返还 1 精力并抽 1 张'),
  gear('oak','butt','白橡后把',0,'开战获得 12 护盾'),
  gear('iron','butt','铁壁后把',2,'进攻前护盾至少为 8 时追加 12 伤害'),
  gear('heavy','butt','沉铅后把',1,'每次防守额外获得 5 护盾'),
  gear('heart','butt','狮心后把',3,'生命不高于 30 时，每次进球恢复 5 生命'),
  gear('float','chalk','失重巧粉',0,'每场前 3 次高杆进球，基础伤害提高 20%'),
  gear('mist','chalk','薄雾巧粉',0,'使用巧粉牌时获得 6 专注'),
  gear('amber','chalk','琥珀方块',1,'使用巧粉牌时获得 8 护盾'),
  gear('flame','chalk','蓝焰方块',2,'每回合首次使用巧粉牌，下一次进攻追加 20 伤害'),
  gear('star','chalk','星尘巧粉',3,'每回合首次使用巧粉牌返还 1 精力'),
  gear('soft','glove','软革手套',0,'轻推进球获得 6 专注'),
  gear('silk','glove','丝绒手套',1,'每回合首次防守抽 1 张'),
  gear('night','glove','夜行手套',2,'每回合首次进黑球返还 1 精力'),
  gear('dealer','glove','发牌手套',3,'每回合多发 1 张牌'),
  gear('counter','charm','老旧计分器',0,'每颗进球按本回合此前进球数追加 3 倍该数的伤害'),
  gear('coin','charm','幸运便士',1,'卡牌战胜利额外获得 10 金币'),
  gear('rose','charm','铜玫瑰',1,'进绿球时额外恢复 5 生命'),
  gear('lamp','charm','午夜铜灯',2,'每回合开始获得 10 专注'),
  gear('watch','charm','黑色怀表',3,'每场可撤回一次本回合的出牌，生命归零后失效'),
];

export interface Wallet { coins:number; items:string[] }
export const storageKey = 'midnight147.tavern.v1';
const byId = new Map(stock.map(item => [item.id,item]));

export function loadWallet(): Wallet {
  try {
    const data = JSON.parse(localStorage.getItem(storageKey) ?? 'null');
    if (Number.isSafeInteger(data?.coins) && data.coins >= 0 && Array.isArray(data.items)) {
      return { coins:data.coins, items:[...new Set<string>(data.items)].filter(id => byId.has(id)) };
    }
  } catch {
    // Storage can be unavailable in private browsing.
  }
  return { coins:30, items:[] };
}

// The last item in each slot is equipped. Old saves had at most one per slot.
export function equipped(w:Wallet, slot:RelicSlot) {
  return byId.get([...w.items].reverse().find(id => byId.get(id)?.slot === slot) ?? '');
}
export function loadout(w:Wallet) {
  return stock.filter(item => equipped(w,item.slot) === item).map(item => item.id);
}
export function equip(w:Wallet, item:StockItem):Wallet {
  return { ...w, items:[...w.items.filter(id => id !== item.id), item.id] };
}
export function buy(w:Wallet, item:StockItem):Wallet {
  if (w.coins < item.price || w.items.includes(item.id)) return w;
  return equip({ ...w, coins:w.coins-item.price },item);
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
