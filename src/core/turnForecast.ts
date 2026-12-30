import { osullivan } from '../data/osullivan.ts';
import { trumpReply } from '../data/trump.ts';
import { planFor, rivals, type Rival } from '../data/zhao.ts';
import { lifeLoss, type Duel } from './duel.ts';
import { starAction, starIntent } from './star.ts';
import type { StageOne } from './stageOne.ts';

// The opening, card selection and remaining strikes all use the same shield
// and rounding rules. Only unplayed attacks contribute to the forecast.
export function passForecast(s:Duel,rival:Rival,start=0) {
  const peak=rival==='ding'?starIntent(s,start):undefined;
  const fire=rival==='osullivan'?osullivan.turns[(s.turn-1)%osullivan.turns.length]:undefined;
  const pierce=peak?.pierce??fire?.steps.slice(start).reduce((sum,step)=>sum+step.pierce,0)??0;
  const rawLoss=rival==='trump'
    ? trumpReply(s.turn,s.attack,s.shield,start).reduce((sum,hit)=>sum+hit.loss,0)
    : Math.max(0,s.attack-s.shield)+pierce;
  return {pierce,rawLoss,loss:lifeLoss(s,rawLoss)};
}

// Project only visible effects. Entering a physical finisher interrupts the
// opponent's reply. A shot that awakens Ding immediately changes that reply.
export function passAfterCard(m:StageOne,projected:Duel) {
  const lethal=projected.enemyFloor===0?0:rivals[m.rival].lethal;
  if (projected.enemy<=lethal) return;
  const next=m.rival==='ding'
    ? starAction({...m,duel:{...projected},journal:[]}).duel
    : projected;
  const {loss}=passForecast(next,m.rival);
  return {loss,fatal:loss>=next.hp};
}

// Zhao's second round is his strongest volley. Only the reserve from a
// steady upper break carries over if the player makes no further plays.
export function nextFeatherLoss(s:Duel) {
  const turn=s.turn+1;
  const attack=planFor('zhao',turn).attack;
  return passForecast({...s,turn,attack,shield:s.reserveShield??0,unblocked:0},'zhao').loss;
}
