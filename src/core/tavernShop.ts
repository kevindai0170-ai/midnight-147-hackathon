import type { RelicSlot } from '../shared/types';

interface StockItem {
  id: string;
  slot: RelicSlot;
  name: string;
  price: number;
  effect: string;
}

export const stock: StockItem[] = [
  { id: 'relay_tip', slot: 'tip', name: '接力皮头', price: 20, effect: '红球后紧接彩球，追加 8 点伤害。' },
  { id: 'spring_butt', slot: 'butt', name: '弹簧后把', price: 20, effect: '使用 Q 技能时，获得 6 点护盾。' },
  { id: 'catch_glove', slot: 'glove', name: '接球手套', price: 20, effect: '同回合连打两张同袋牌，获得 8 点专注并抽一张牌。' },
];

export interface Wallet { coins: number; items: string[] }
export const storageKey = 'midnight147.tavern.v1';

export function loadWallet(): Wallet {
  try {
    const data = JSON.parse(localStorage.getItem(storageKey) ?? 'null');
    if (Number.isSafeInteger(data?.coins) && data.coins >= 0 && Array.isArray(data.items)) {
      return { coins: data.coins, items: stock.filter(item => data.items.includes(item.id)).map(item => item.id) };
    }
  } catch {
    // Private browsers or an invalid previous save can still start a session.
  }
  return { coins: 30, items: [] };
}

export function buy(wallet: Wallet, item: StockItem): Wallet {
  if (wallet.coins < item.price || wallet.items.includes(item.id)) return wallet;
  return { coins: wallet.coins - item.price, items: [...wallet.items, item.id] };
}
