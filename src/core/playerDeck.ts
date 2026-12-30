import { cardKind, type Action } from '../data/actions.ts';
import { nightCards, rivals, type Rival } from '../data/zhao.ts';
import type { Wallet } from './tavernShop.ts';

// Four reds, four colours, two defensive plays and two chalks. Every other
// card is earned from a real four-turn script or its accompanying prize.
const starter = [1,3,9,11, 13,15,19,23, 28,30, 32,34];
const prizes:Record<Rival,number[]> = {
  williams:[43,21], zhao:[39], trump:[20,26], wuyize:[40],
  higgins:[18], osullivan:[42], selby:[36], ding:[25],
};
const roster = Object.keys(prizes) as Rival[];
const catalogue = new Map(nightCards.map(card=>[card.id,card]));

function cardsById(ids:Iterable<number>) {
  return Array.from(new Set(ids), id=>{
    const card=catalogue.get(id);
    if (!card) throw new Error('未知行动牌 '+id);
    return card;
  });
}

// Repeated plays are part of the opponent's tactics, not extra copies in
// the player's shuffle. A replay also must not restore a paid removal.
export function rivalDeck(id:Rival) {
  return cardsById([...rivals[id].turns.flatMap(turn=>turn.ids),...prizes[id]]);
}

export interface DeckState {
  cleared?:ReadonlySet<string>;
  removedCards?:readonly number[];
}
export type DeckSource = 'all' | 'starter' | Rival;

// Source filters are views of the same deck. They never equip a subset or
// let a second copy of a shared card survive removal.
export function playerDeck({cleared,removedCards}:DeckState,source:DeckSource='all') {
  const ids=new Set(source==='all' || source==='starter' ? starter : []);
  for (const id of roster) {
    if ((source==='all' || source===id) && cleared?.has(id)) {
      for (const card of rivalDeck(id)) ids.add(card.id);
    }
  }
  for (const id of removedCards??[]) ids.delete(id);
  return cardsById(ids);
}

export function newCards(id:Rival, profile:DeckState) {
  if (profile.cleared?.has(id)) return [];
  const owned=new Set(playerDeck(profile).map(c=>c.id));
  return rivalDeck(id).filter(c=>!owned.has(c.id) && !profile.removedCards?.includes(c.id));
}

export const minimumDeck = 8;
export const removalStep = 5;
export function removalPrice(profile:DeckState) {
  return 10 + (profile.removedCards?.length??0)*removalStep;
}

export function removalBlock(deck:readonly Action[],id:number) {
  if (!deck.some(c=>c.id===id)) return '这张牌不在卡组中';
  if (deck.length<=minimumDeck) return '卡组至少保留 '+minimumDeck+' 张牌';
  for (const kind of ['红球','彩球']) {
    if (!deck.some(c=>c.id!==id && c.cost===1 && cardKind(c)===kind))
      return '至少保留 1 张一费'+kind+'牌';
  }
  return '';
}

// Revalidate each saved removal in order. Ignore corrupt, unearned or
// duplicate IDs without charging for them or breaking guaranteed draws.
export function restoreRemovals(raw:unknown, cleared:ReadonlySet<string>) {
  const deck=playerDeck({cleared});
  const removed:number[]=[];
  if (Array.isArray(raw)) {
    for (const id of raw) {
      if (!Number.isSafeInteger(id) || removalBlock(deck,id)) continue;
      deck.splice(deck.findIndex(c=>c.id===id),1);
      removed.push(id);
    }
  }
  return removed;
}

export function removeCard(w:Wallet,cleared:ReadonlySet<string>,id:number,quotedPrice:number):Wallet {
  const price=removalPrice(w);
  if (quotedPrice!==price || w.coins<price || removalBlock(playerDeck({...w,cleared}),id)) return w;
  return {...w,coins:w.coins-price,removedCards:[...(w.removedCards??[]),id]};
}
