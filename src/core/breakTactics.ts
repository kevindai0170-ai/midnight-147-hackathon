import type { BreakBranchId } from '../shared/types.ts';
import type { Rival } from '../data/zhao.ts';
import type { Duel } from './duel.ts';
import { nextFeatherLoss, passForecast } from './turnForecast.ts';

const steadyGuard=8;
export const openingEffects: Record<BreakBranchId, string> = {
  BRK_01: '护盾 +12，首轮敌攻降低 25%',
  BRK_02: '首轮行动点 +1、敌攻 +4，专注 +15',
  BRK_03: '多抽 1 张，专注 +10',
  BRK_04: '首张进攻牌的技术倍率 +0.5',
  BRK_05: '护盾 +6，首轮敌攻 −6，次轮盾 +'+steadyGuard,
  BRK_06: '护盾 +6，专注 +8',
};

// Project only visible resources. Trying a tactic must never draw or reveal a card.
export function openingPosition(duel:Duel,branch:BreakBranchId) {
  const {shield,attack,ap,maxAp,focus,firstShotBoost}=duel;
  const s={shield,attack,ap,maxAp,focus,firstShotBoost,extra:0,reserveShield:duel.reserveShield};
  switch (branch) {
    case 'BRK_01': s.shield+=12; s.attack=Math.floor(s.attack*.75); break;
    case 'BRK_02': s.ap++; s.maxAp++; s.focus+=15; s.attack+=4; break;
    case 'BRK_03': s.extra=1; s.focus+=10; break;
    case 'BRK_04': s.firstShotBoost=true; break;
    case 'BRK_05': s.shield+=6; s.attack=Math.max(0,s.attack-6); s.reserveShield=steadyGuard; break;
    case 'BRK_06': s.shield+=6; s.focus+=8; break;
  }
  s.focus=Math.min(duel.maxFocus,s.focus);
  return s;
}

export function forecastBreak(duel:Duel,rival:Rival,branch:BreakBranchId) {
  const opened={...duel,...openingPosition(duel,branch)};
  const {shield,ap,focus,extra}=opened;
  const {loss}=passForecast(opened,rival);
  const nextLoss=rival==='zhao'?nextFeatherLoss(opened):undefined;
  return {cards:duel.hand.length+extra,ap,shield,focus,loss,nextLoss};
}
