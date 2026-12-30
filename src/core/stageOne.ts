import { starAction, starMiss, starReply } from './star.ts';
import { ding } from '../data/ding.ts';
import { fireEnd, fireReply, fireResult, fireShot, fireTimeout } from './fire.ts';
import { osullivan } from '../data/osullivan.ts';
import { nightfall, overScore, selbyReply, selbyShot } from './selby.ts';
import { selby } from '../data/selby.ts';
import { trump, trumpReply } from '../data/trump.ts';
import { wuyize, dawnLayouts, dawnPreview } from '../data/wuyize.ts';
import { cards } from '../data/actions.ts';
import { intent, opponentAP, williams } from '../data/williams.ts';
import { corridorFinish, corridorReply, corridorShot } from './corridor.ts';
import { higgins } from '../data/higgins.ts';
import { rivals, zhao, type Rival } from '../data/zhao.ts';
import type { PhysicsShotRequest, PhysicsShotResult } from '../shared/types.ts';
import { lifeLoss, hitSummary, takeHit, nextAttack, withBlocks, nightHand, draw, autoEndReason, move, startDuel, type Duel, type BattleProfile } from './duel.ts';
import { openingEffects, openingPosition } from './breakTactics.ts';
import { receiveEffects, receivePosition } from './receiveTactics.ts';

export { openingEffects } from './breakTactics.ts';

// TableStage supplies the physical D zone. The match owns its six card bonuses.
export const breakPlans = [
  {name:'稳控', D_TOP:'BRK_05', D_BOT:'BRK_06'},
  {name:'攻守', D_TOP:'BRK_01', D_BOT:'BRK_02'},
  {name:'走位', D_TOP:'BRK_03', D_BOT:'BRK_04'},
] as const;
export type BreakPlan = typeof breakPlans[number];

export function withBreakPlan(result:PhysicsShotResult, plan:BreakPlan): ShotAction {
  if (result.mode==='second_aim_only') return {...result,receive:plan.name};
  const b = result.breakResult;
  if (result.mode!=='break_free' || !b || b.dZone==='D_MID') return result;
  const branchId = plan[b.dZone];
  const branchTitle = (b.dZone==='D_TOP'?'D 上区':'D 下区')+' · '+plan.name+'开球';
  return {...result,breakResult:{...b,branchId,branchTitle}};
}

type Phase = 'opening' | 'player' | 'opponent' | 'finish' | 'forced' | 'won' | 'lost';
export interface StageOne {
  rival:Rival;
  impatience?:number;
  expired?:boolean;
  id: string;
  phase: Phase;
  duel: Duel;
  shot?: PhysicsShotRequest;
  attempts: number;
  step: number;
  journal: string[];
  prior?: Duel;
  watchSpent: boolean;
}
export type TurnAction = 'timeout' | number | 'Q' | 'undo' | 'end' | 'advance' | ShotAction;

export function newStage(id: string, gear: string[], rival:Rival='williams', profile:BattleProfile={}): StageOne {
  const config=rivals[rival];
  const duel=startDuel(gear,nightHand.opening,profile);
  if (rival==='selby') duel.nightWatch=true;
  duel.night=true;
  duel.enemy = config.hp;
  duel.armor = config.shield;
  duel.enemyFloor = 1;
  duel.attack = config.turns[0].attack;
  return {
    id, rival, duel, phase:'opening', attempts:0, step:0, journal:[], watchSpent:false,
    shot: rival==='osullivan'?fireShot(id):rival==='higgins'?{
      requestId:id+'/p05/open',stageIndex:2,mode:'second_aim_only',presetId:'stage2_second_open',
      lockPowerAndSpin:true,title:'后手接球',hintText:'瞄准红球，切入右上底袋。',
    }:{
      requestId:id + (rival==='ding'?'/p08_open':rival==='selby'?'/p07_open':rival==='wuyize'?'/p04_open':rival==='trump'?'/p03_open':'/open'), stageIndex:rival==='ding'?3:rival==='selby'?3:rival==='wuyize'?2:rival==='trump'?3:rival==='zhao'?2:1, mode:'break_free', lockPowerAndSpin:rival==='williams',
      title:'先手开球', hintText:'开球决定首轮优势。先打红球，再接彩球，交替进球提高连击倍率。',
    },
  };
}

export { receiveEffects };
type ShotAction = PhysicsShotResult & {receive?:BreakPlan['name']};

function receive(m:StageOne,shot:ShotAction):StageOne {
  if (!shot.receive || m.phase!=='player') return m;
  const {extra,...position}=receivePosition(m.duel,shot.receive);
  const s={...structuredClone(m.duel),...position};
  if (extra) draw(s,extra);
  s.log+=' · '+shot.receive+'接球 · '+receiveEffects[shot.receive];
  return {...m,duel:s,journal:[...m.journal.slice(0,-1),s.log]};
}

function open(m:StageOne, shot:PhysicsShotResult): StageOne {
  const b = shot.breakResult;
  if (!b || !Object.hasOwn(openingEffects,b.branchId)) return m;
  if (b.dZone==='D_MID') return m;
  const {extra,...position}=openingPosition(m.duel,b.branchId);
  const s={...structuredClone(m.duel),...position};
  if (extra) draw(s,extra);
  s.log = b.branchTitle+' · '+openingEffects[b.branchId];
  return {...m,duel:s,phase:'player',shot:undefined,journal:[s.log]};
}

const finishers = [
  ['近袋直球','将袋口附近的红球送入右上底袋。'],
  ['中台切球','避开彩球，薄切红球攻右上底袋。'],
  ['长台决胜','长台击打顶库附近的红球，攻右上底袋。'],
] as const;

const featherShots = [
  ['轻推中袋','顺着白球与红球的连线，轻推入上中袋。'],
  ['斜切底袋','中台斜切红球，攻右上底袋。'],
  ['绕蓝薄切','避开中点蓝球，薄切红球攻左下底袋。'],
] as const;

function requestFinish(m:StageOne): StageOne {
  if (m.rival==='osullivan') return {...m,phase:'finish',prior:undefined,attempts:m.attempts+1,shot:fireShot(m.id,m.attempts+1)};
  if (m.rival==='higgins') return corridorFinish(m);
  const attemptIndex = (m.attempts+1) as 1|2|3;
  if (m.rival==='wuyize') {
    const layout=dawnLayouts[m.attempts];
    return {...m,phase:'finish',prior:undefined,attempts:attemptIndex,shot:{
      requestId:m.id+'/'+layout.id,stageIndex:2,mode:'finisher_shot',attemptIndex,
      presetId:`stage2_fin_${attemptIndex}`,lockPowerAndSpin:false,title:layout.title,hintText:layout.hint,
    }};
  }
  if (m.rival==='trump') {
    const [title,hintText]=[
      ['顺角入袋','把近袋红球送入右下底袋。'],
      ['三十度斜切','薄切红球，攻右下底袋。'],
      ['夹缝长台','穿过粉球与黑球之间的空隙，切红球入右下底袋。'],
    ][m.attempts];
    return {...m,phase:'finish',prior:undefined,attempts:attemptIndex,shot:{
      requestId:m.id+'/p03_fin_'+attemptIndex,stageIndex:3,mode:'finisher_shot',
      attemptIndex,lockPowerAndSpin:false,title,hintText,
    }};
  }
  const stageIndex=m.rival==='zhao'?2:1;
  const [title,hintText] = (stageIndex===2?featherShots:finishers)[m.attempts];
  return {...m,phase:'finish',prior:undefined,attempts:attemptIndex,shot:{
    requestId:m.id+'/finish/'+attemptIndex, stageIndex, mode:'finisher_shot',
    presetId:`stage${stageIndex}_fin_${attemptIndex}`, attemptIndex, lockPowerAndSpin:stageIndex===1, title, hintText,
  }};
}

export function dawnIntent(s:Duel,start=0) {
  return withBlocks(s,dawnPreview(s.turn,s.attack,start));
}

// Trump strips shield before blocking each shot. Keep spent cards in their
// original slots when showing the rest of the sequence during playback.
export function trumpIntent(s:Duel,start=0) {
  const hits=trumpReply(s.turn,s.attack,s.shield,start);
  let exposed=0;
  return trump.turns[(s.turn-1)%trump.turns.length].steps.map((step,i)=>{
    const hit=hits[i-start];
    const strip=hit?.strip??0;
    const before=lifeLoss(s,exposed);
    exposed+=hit?.loss??0;
    const cue=strip?'削盾 '+strip:step.guard?'护盾 +'+step.guard:'';
    return {...step,spent:i<start,damage:hit?.damage??0,block:hit?.block??0,strip,
      loss:lifeLoss(s,exposed)-before,cue};
  });
}

export function featherIntent(s:Duel,start=0) {
  const steps=zhao.turns[(s.turn-1)%zhao.turns.length].steps;
  let remaining=s.attack;
  return withBlocks(s,steps.map((step,i)=>{
    const spent=i<start;
    const damage=spent?0:nextAttack(steps,i,remaining);
    remaining-=damage;
    const cue=step.trait?'轻羽连势 +'+step.trait:'';
    return {...step,spent,damage,cue};
  }));
}

// His scripts spend AP independently. Only the totals on the intent apply to the duel.
export function replyCards(turn:number,rival:Rival='williams') {
  if (rival==='ding') return ding.turns[(turn-1)%4].steps;
  if (rival==='selby') return selby.turns[(turn-1)%4].steps;
  if (rival==='wuyize') return wuyize.turns[(turn-1)%4].steps;
  if (rival==='osullivan') return osullivan.turns[(turn-1)%4].steps;
  if (rival==='higgins') return higgins.turns[(turn-1)%4].steps;
  if (rival==='trump') return trump.turns[(turn-1)%4].steps;
  if (rival==='zhao') return zhao.turns[(turn-1)%4].steps;
  let remaining = opponentAP;
  return intent(turn).ids.map(id=>{
    const card = cards.find(c=>c.id===id)!;
    const before = remaining;
    remaining -= card.cost;
    return {card, before, remaining};
  });
}

function reveal(m:StageOne, step:number): StageOne {
  const turn = m.duel.turn;
  if (m.rival==='selby' && step===0) m=nightfall(m);
  if (m.rival==='higgins' && step===0 && turn%2===0) {
    m={...m,duel:{...m.duel,armor:m.duel.armor+8},journal:[...m.journal,'巫师回廊 · 偶数轮护盾 +8']};
  }
  const {card,before,remaining} = replyCards(m.duel.starRound??turn,m.rival)[step];
  const line = '第 '+turn+' 回合 · '+rivals[m.rival].short+'「'+card.name+'」行动点 '+before+' → '+remaining;
  return {...m,step,phase:'opponent',prior:undefined,journal:[...m.journal,line]};
}

function finish(m:StageOne, result:PhysicsShotResult): StageOne {
  const next = {...m,shot:undefined};
  if (result.potted && !result.foul) {
    return {...next,phase:'won',duel:{...m.duel,enemy:0,log:'收官进球，赢下'+rivals[m.rival].chapter+'！'}};
  }
  if (m.rival!=='williams') {
    const penalty=result.foul ? Math.min(7,Math.max(4,result.foulPoints || 4)) : 0;
    const hp=Math.max(0,m.duel.hp-penalty);
    const cause=penalty?'收官犯规 · 生命 −'+penalty:'收官失手';
    if (!hp) return {...next,phase:'lost',duel:{...m.duel,hp,log:cause},journal:[...m.journal,cause]};
    if (m.rival==='ding') return starMiss(next,hp,cause,reveal);
    const forced=m.attempts===3;
    if (m.rival==='wuyize') {
      const heal=forced?20:30;
      const log=cause+' · 吴宜泽回复 '+heal+(forced?' · 雄狮破晓 147 反清 −999':' 生命，继续原定出牌。');
      const recovered={...next,duel:{...m.duel,hp,enemy:m.duel.enemy+heal,log},journal:[...m.journal,log]};
      return forced?{...recovered,phase:'forced'}:reveal(recovered,0);
    }
    const wild=m.rival==='trump';
    const heal=wild?(forced?18:28):(forced?16:26);
    const log=cause+' · '+rivals[m.rival].short+'回复 '+heal+(forced?(wild?' · 狂想重炮清台 −999':' · 轻羽流光清台 −999'):' 生命');
    const recovered={...next,duel:{...m.duel,hp,enemy:m.duel.enemy+heal,log},journal:[...m.journal,log]};
    return forced?{...recovered,phase:'forced'}:reveal(recovered,0);
  }
  if (m.attempts===3) {
    return {...next,phase:'forced',duel:{...m.duel,log:'第三次收官失手，威廉姆斯反击清台。'}};
  }
  const heal = m.attempts===1?25:30;
  const enemy = Math.min(williams.hp, Math.max(williams.lethal+1, m.duel.enemy+heal));
  const reason = result.foul?'收官犯规'+(result.foulReason?'（'+result.foulReason+'）':''):'收官失手';
  const log = reason+' · 对手回复 '+(enemy-m.duel.enemy)+' 生命，继续原定出牌。';
  return reveal({...next,duel:{...m.duel,enemy,log},journal:[...m.journal,log]},0);
}

// Spend any reduction on the earliest hits. The remaining intent always
// equals the unplayed damage, including the current card.
function scriptedReply(m:StageOne):StageOne {
  const s=m.duel;
  const rival=m.rival==='wuyize'?wuyize:m.rival==='trump'?trump:zhao;
  const hit=m.rival==='trump'?trumpReply(s.turn,s.attack,s.shield,m.step)[0]:undefined;
  const steps=rival.turns[(s.turn-1)%4].steps;
  const card=steps[m.step];
  const damage=nextAttack(steps,m.step,s.attack);
  const block=hit?.block??Math.min(s.shield,damage);
  const {hp,unblocked}=takeHit(s,damage-block);
  const enemy=Math.min(rival.hp,s.enemy+card.heal);
  const log=[card.card.name,hit ? hit.strip && (hit.trait?'狂想爆破 · ':'')+'削盾 '+hit.strip : card.trait && (m.rival==='wuyize'?'破晓连击 +8':'轻羽连势 +6'),card.refund && '返 1 行动点',
    card.card.rule==='roar' && '下杆 +12','penalty' in card && card.penalty && '下轮首攻 −4',
    hitSummary(damage,block,s.hp-hp),card.guard && '对手盾 +'+card.guard,
    enemy>s.enemy && '对手回复 '+(enemy-s.enemy)].filter(Boolean).join(' · ');
  const duel={...s,hp,unblocked,enemy,shield:hit?.shield??s.shield-block,armor:s.armor+card.guard,attack:s.attack-damage,log};
  const next={...m,duel,journal:[...m.journal,log]};
  if (!hp) return {...next,phase:'lost'};
  if (m.step+1<steps.length) return reveal(next,m.step+1);
  const dealt=move(duel,'end',0);
  dealt.attack=rival.turns[(dealt.turn-1)%4].attack;
  if ('penalty' in card && typeof card.penalty==='number' && card.penalty) dealt.openingPenalty=card.penalty;
  dealt.log=log;
  return {...next,step:0,phase:'player',duel:dealt};
}

function advance(m:StageOne): StageOne {
  if (m.phase==='forced') return {...m,phase:'lost',duel:{...m.duel,hp:0,shield:0}};
  if (m.phase!=='opponent') return m;
  const s = m.duel;
  if (m.rival==='ding') return starReply(m,reveal);
  if (m.rival==='osullivan') return fireReply(m,reveal);
  if (m.rival==='selby') return selbyReply(m,reveal);
  if (m.rival==='higgins') return corridorReply(m,reveal);
  if (m.rival!=='williams') return scriptedReply(m);
  const plan = intent(s.turn);
  if (m.step+1<plan.ids.length) return reveal(m,m.step+1);
  const next = move(s,'end',plan.guard);
  next.attack = intent(next.turn).attack;
  const line = [plan.name,hitSummary(s.attack,Math.min(s.shield,s.attack),s.hp-next.hp),
    plan.guard && '对手护盾 +'+plan.guard].filter(Boolean).join(' · ');
  next.log = line;
  return {...m,step:0,phase:next.hp?'player':'lost',duel:next,journal:[...m.journal,line]};
}

export function transition(m:StageOne, action:TurnAction): StageOne {
  if (typeof action==='object') {
    const r = m.shot;
    if (!r || action.requestId!==r.requestId || action.mode!==r.mode || action.presetId!==r.presetId) return m;
    if (m.phase==='opening' && r.mode==='second_aim_only') {
      return receive(m.rival==='osullivan'?fireResult(m,action,reveal):corridorShot(m,action,reveal),action);
    }
    if (m.rival==='osullivan') return fireResult(m,action,reveal);
    if (m.rival==='selby' && m.phase==='finish') return selbyShot(m,action,reveal);
    if (m.rival==='higgins') return corridorShot(m,action,reveal);
    if (m.phase==='opening') return open(m,action);
    return m.phase==='finish'?finish(m,action):m;
  }
  if (action==='advance') return advance(m);
  if (m.phase!=='player') return m;
  const s = m.duel;
  if (action==='timeout') return m.rival==='osullivan' && !autoEndReason(s)?fireTimeout(m):m;
  if (action==='undo') {
    if (!m.prior || m.watchSpent || !s.gear.includes('watch')) return m;
    return {...m,duel:m.prior,watchSpent:true,prior:undefined,journal:[...m.journal,'怀表 · 撤回上次行动']};
  }
  if (action==='end') return m.rival==='osullivan'?fireEnd(m,reveal):reveal(m,0);
  if (autoEndReason(s)) return m;
  const duel = move(s,action);
  if (duel===s) return m;
  const updated = {...m,expired:false,duel,prior:s,journal:[...m.journal,'第 '+s.turn+' 回合 · '+duel.log]};
  if (m.rival==='ding') return starAction(updated);
  if (m.rival==='selby') {
    if (s.enemyFloor===0) return duel.enemy ? updated : {...updated,phase:'won',prior:undefined};
    return duel.enemy<=selby.lethal ? overScore(updated) : updated;
  }
  return duel.enemy<=rivals[m.rival].lethal ? requestFinish(updated) : updated;
}
