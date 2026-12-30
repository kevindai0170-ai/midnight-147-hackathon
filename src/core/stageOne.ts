import { cards } from '../data/actions.ts';
import { intent, opponentAP, williams } from '../data/williams.ts';
import type { BreakBranchId, PhysicsShotRequest, PhysicsShotResult } from '../shared/types.ts';
import { autoEndReason, move, startDuel, type Duel } from './duel.ts';
import { turnPoints } from './tavernShop.ts';

export const openingEffects: Record<BreakBranchId, string> = {
  BRK_01: '护盾 +12，首轮敌攻降低 25%',
  BRK_02: '首轮行动点 +1、敌攻 +4，专注 +15',
  BRK_03: '多抽 1 张，专注 +10',
  BRK_04: '首张进攻牌的技术倍率 +0.5',
  BRK_05: '护盾 +6，首轮敌攻 −6',
  BRK_06: '护盾 +6，专注 +8',
};

// TableStage supplies the physical D zone. The match owns its six card bonuses.
export const breakPlans = [
  {name:'稳控', D_TOP:'BRK_05', D_BOT:'BRK_06'},
  {name:'攻守', D_TOP:'BRK_01', D_BOT:'BRK_02'},
  {name:'走位', D_TOP:'BRK_03', D_BOT:'BRK_04'},
] as const;
export type BreakPlan = typeof breakPlans[number];

export function withBreakPlan(result:PhysicsShotResult, plan:BreakPlan): PhysicsShotResult {
  const b = result.breakResult;
  if (result.mode!=='break_free' || !b || b.dZone==='D_MID') return result;
  const branchId = plan[b.dZone];
  const branchTitle = (b.dZone==='D_TOP'?'D 上区':'D 下区')+' · '+plan.name+'开球';
  return {...result,breakResult:{...b,branchId,branchTitle}};
}

type Phase = 'opening' | 'player' | 'opponent' | 'finish' | 'forced' | 'won' | 'lost';
export interface StageOne {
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
export type TurnAction = number | 'Q' | 'undo' | 'end' | 'advance' | PhysicsShotResult;

export function newStage(id: string, gear: string[]): StageOne {
  const duel = startDuel(gear,5);
  duel.enemy = williams.hp;
  duel.armor = williams.shield;
  duel.enemyFloor = 1;
  duel.attack = intent(1).attack;
  return {
    id, duel, phase:'opening', attempts:0, step:0, journal:[], watchSpent:false,
    shot: {
      requestId:id + '/open', stageIndex:1, mode:'break_free', lockPowerAndSpin:true,
      title:'先手开球', hintText:'开球决定首轮优势。先打红球，再接彩球，交替进球提高连击倍率。',
    },
  };
}

function open(m:StageOne, shot:PhysicsShotResult): StageOne {
  const b = shot.breakResult;
  if (!b || !Object.hasOwn(openingEffects,b.branchId)) return m;
  const s = structuredClone(m.duel);
  switch (b.branchId) {
    case 'BRK_01': s.shield+=12; s.attack=Math.floor(s.attack*.75); break;
    case 'BRK_02': s.ap++; s.maxAp++; s.focus+=15; s.attack+=4; break;
    case 'BRK_03': s.hand.push(s.deck.pop()!); s.focus+=10; break;
    case 'BRK_04': s.firstShotBoost=true; break;
    case 'BRK_05': s.shield+=6; s.attack=Math.max(0,s.attack-6); break;
    case 'BRK_06': s.shield+=6; s.focus+=8; break;
  }
  s.log = b.branchTitle+' · '+openingEffects[b.branchId];
  return {...m,duel:s,phase:'player',shot:undefined,journal:[s.log]};
}

const finishers = [
  ['近袋直球','将袋口附近的红球送入右上底袋。'],
  ['中台切球','避开彩球，薄切红球攻右上底袋。'],
  ['长台决胜','长台击打顶库附近的红球，攻右上底袋。'],
] as const;

function requestFinish(m:StageOne): StageOne {
  const attemptIndex = (m.attempts+1) as 1|2|3;
  const [title,hintText] = finishers[m.attempts];
  return {...m,phase:'finish',prior:undefined,attempts:attemptIndex,shot:{
    requestId:m.id+'/finish/'+attemptIndex, stageIndex:1, mode:'finisher_shot',
    presetId:`stage1_fin_${attemptIndex}`, attemptIndex, lockPowerAndSpin:true, title, hintText,
  }};
}

// His scripts spend AP independently. Only the totals on the intent apply to the duel.
export function replyCards(turn:number) {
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
  const {card,before,remaining} = replyCards(turn)[step];
  const line = '第 '+turn+' 回合 · 威廉姆斯「'+card.name+'」行动点 '+before+' → '+remaining;
  return {...m,step,phase:'opponent',prior:undefined,journal:[...m.journal,line]};
}

function finish(m:StageOne, result:PhysicsShotResult): StageOne {
  const next = {...m,shot:undefined};
  if (result.potted && !result.foul) {
    return {...next,phase:'won',duel:{...m.duel,enemy:0,log:'收官进球，赢下第一关！'}};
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

function advance(m:StageOne): StageOne {
  if (m.phase==='forced') return {...m,phase:'lost',duel:{...m.duel,hp:0,shield:0}};
  if (m.phase!=='opponent') return m;
  const s = m.duel;
  const plan = intent(s.turn);
  if (m.step+1<plan.ids.length) return reveal(m,m.step+1);
  const next = move({...s,maxAp:turnPoints(s.gear)},'end',plan.guard);
  next.attack = intent(next.turn).attack;
  const line = plan.name+' · 攻击 '+s.attack+'，我方护盾抵挡 '+Math.min(s.shield,s.attack)+'，生命 −'+(s.hp-next.hp)+'，对手护盾 +'+plan.guard;
  next.log = line;
  return {...m,step:0,phase:next.hp?'player':'lost',duel:next,journal:[...m.journal,line]};
}

export function transition(m:StageOne, action:TurnAction): StageOne {
  if (typeof action==='object') {
    const r = m.shot;
    if (!r || action.requestId!==r.requestId || action.mode!==r.mode || action.presetId!==r.presetId) return m;
    if (m.phase==='opening') return open(m,action);
    return m.phase==='finish'?finish(m,action):m;
  }
  if (action==='advance') return advance(m);
  if (m.phase!=='player') return m;
  const s = m.duel;
  if (action==='undo') {
    if (!m.prior || m.watchSpent || !s.gear.includes('watch')) return m;
    return {...m,duel:m.prior,watchSpent:true,prior:undefined,journal:[...m.journal,'怀表 · 撤回上次行动']};
  }
  if (action==='end') return reveal(m,0);
  if (autoEndReason(s)) return m;
  const duel = move(s,action);
  if (duel===s) return m;
  const updated = {...m,duel,prior:s,journal:[...m.journal,'第 '+s.turn+' 回合 · '+duel.log]};
  return duel.enemy<=williams.lethal ? requestFinish(updated) : updated;
}
