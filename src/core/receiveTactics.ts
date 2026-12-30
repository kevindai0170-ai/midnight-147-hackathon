import { higgins } from '../data/higgins.ts';
import type { Duel } from './duel.ts';
import { passForecast } from './turnForecast.ts';
import type { BreakPlan } from './stageOne.ts';

type Receiver = 'higgins' | 'osullivan';
type Tactic = BreakPlan['name'];

export const receiveEffects:Record<Tactic,string> = {
  稳控:'首轮护盾 +8', 攻守:'专注 +12', 走位:'多抽 1 张',
};

// Keep the two physical outcomes independent of the player's card tactic.
// The preview uses only visible resources and never draws from the deck.
export function receiveOutcome(s:Duel,rival:Receiver,potted:boolean) {
  if (potted) return {
    enemy:s.enemy-15, color:true, combo:1, focus:Math.min(s.maxFocus,s.focus+15),
  };
  const armor=s.armor+10;
  if (rival==='osullivan') return {armor,attack:s.attack+6};
  const hits=higgins.turns[0].steps.filter(step=>step.damage).length;
  return {armor,attack:s.attack+4*hits,openingBonus:4};
}

export function receivePosition(s:Duel,plan:Tactic) {
  return {
    shield:s.shield+(plan==='稳控'?8:0),
    focus:Math.min(s.maxFocus,s.focus+(plan==='攻守'?12:0)),
    extra:plan==='走位'?1:0,
  };
}

export function forecastReceive(s:Duel,rival:Receiver,plan:Tactic,potted:boolean) {
  const opened={...s,...receiveOutcome(s,rival,potted)};
  const {shield,focus,extra}=receivePosition(opened,plan);
  const {loss}=passForecast({...opened,shield},rival);
  return {cards:s.hand.length+extra,shield,focus,loss};
}
