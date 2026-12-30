import { counter } from '../data/selby.ts';
import { colors, effects, type Action } from '../data/actions.ts';
import { playerDeck, type DeckState } from './playerDeck.ts';
import { openingFocusStep, trainedValue, turnPoints, type Training } from './tavernShop.ts';

// Night matches spend shields at face value. Only damage reaching life is reduced.
// Carry rounding across a reply so four separate hits match the turn preview.
export const nightHand = {opening:4, later:5};
export const nightDamage = {player:40, opponent:30, threshold:30, overflow:25};

// Only excess card damage is reduced. A long run can still end a frame, and
// physical shots, fouls and the opening after a successful escape stay distinct.
function cardLifeLoss(s:Duel,through:number) {
  if (!s.night || !through) return through;
  const loss=Math.max(1,Math.round(through*nightDamage.player/100));
  if (s.nightWatch && s.enemyFloor===0) return loss;
  const left=Math.max(0,nightDamage.threshold-(s.roundDamage??0));
  if (loss<=left) return loss;
  return Math.max(1,left+Math.round((loss-left)*nightDamage.overflow/100));
}

export function lifeLoss(s:Duel,unblocked:number) {
  if (!s.night) return unblocked;
  const spent=s.unblocked??0;
  return Math.round((spent+unblocked)*nightDamage.opponent/100)-Math.round(spent*nightDamage.opponent/100);
}
export function takeHit(s:Duel,unblocked:number) {
  return {hp:Math.max(0,s.hp-lifeLoss(s,unblocked)),unblocked:(s.unblocked??0)+unblocked};
}

// Show attack and actual life separately. Defensive plays have no damage line.
export function hitSummary(attack:number,block:number,lost:number,pierce=0) {
  if (!attack && !pierce) return '';
  return [attack && '攻击 '+attack,pierce && '穿盾 '+pierce,block && '格挡 '+block,
    lost?'生命 −'+lost:'无伤'].filter(Boolean).join(' · ');
}

// Spend debuffs on the earliest attacks. Split rounding only after each hit
// has met the remaining shield, including any unblockable part of that hit.
export function nextAttack(steps:readonly {damage:number}[],index:number,remaining:number) {
  return Math.max(0,remaining-steps.slice(index+1).reduce((sum,r)=>sum+r.damage,0));
}

export function withBlocks<T extends {damage:number;pierce?:number}>(s:Duel,steps:T[]) {
  let shield=s.shield, exposed=0;
  return steps.map(hit=>{
    const block=Math.min(shield,hit.damage);
    shield-=block;
    const before=lifeLoss(s,exposed);
    exposed+=hit.damage-block+(hit.pierce??0);
    return {...hit,block,loss:lifeLoss(s,exposed)-before};
  });
}

export interface Duel {
  night?:boolean;
  unblocked?:number;
  roundDamage?:number;
  starRound?:number;
  hp:number; maxHp:number; shield:number; focus:number; maxFocus:number;
  ap:number; maxAp:number; turnAp:number;
  enemy:number; armor:number; turn:number; attack:number;
  combo:number; color:boolean; next:number; high:number;
  handSize:number; hand:Action[]; deck:Action[]; discard:Action[]; gear:string[];
  used:string[]; last:string; log:string;
  // Optional night-match rules. Practice battles still end at zero HP.
  nightWatch?: boolean;
  enemyFloor?: number;
  firstShotBoost?: boolean;
  reserveShield?: number;
  openingPenalty?: number;
  focusDisrupted?: boolean;
  openingBonus?: number;
}

function shuffled(source:Action[]) {
  const deck = source.slice();
  for (let i=deck.length-1;i>0;i--) {
    const j = Math.floor(Math.random()*(i+1));
    [deck[i],deck[j]] = [deck[j],deck[i]];
  }
  return deck;
}

export function draw(s:Duel,n:number) {
  while (n-- > 0) {
    if (!s.deck.length) {
      s.deck = shuffled(s.discard);
      s.discard = [];
    }
    const card = s.deck.pop();
    if (card) s.hand.push(card);
  }
}

function deal(s:Duel) {
  if (s.reserveShield) {
    s.shield+=s.reserveShield;
    delete s.reserveShield;
  }
  s.ap = s.maxAp;
  s.attack = 14 + s.turn*3;
  s.combo = s.next = 0;
  delete s.openingPenalty;
  s.used = [];
  s.last = '';
  if (s.gear.includes('lamp')) s.focus = Math.min(s.maxFocus,s.focus+10);
  draw(s,s.handSize);
  // Guarantee both halves of an affordable opening pair whenever available.
  let reserved = -1;
  for (const red of [true,false]) {
    const fits = (c:Action) => colors[c.type][0]>0 && (c.type==='红')===red && c.cost<=1;
    const found = s.hand.findIndex(fits);
    if (found>=0) {
      reserved = found;
      continue;
    }
    const pile = s.deck.some(fits) ? s.deck : s.discard;
    const index = pile.findIndex(fits);
    if (index<0) continue;
    const pos = reserved===0 ? 1 : 0;
    [pile[index],s.hand[pos]] = [s.hand[pos],pile[index]];
    reserved = pos;
  }
}

export type BattleProfile = DeckState & {training?:Training};
export function startDuel(gear:string[], baseHandSize=6, profile:BattleProfile={}):Duel {
  const {training}=profile;
  const maxHp=trainedValue('hp',training);
  const turnAp=turnPoints(gear,training);
  const s:Duel = {
    hp:maxHp, maxHp, shield:gear.includes('oak')?12:0,
    focus:(training?.focus??0)*openingFocusStep, maxFocus:trainedValue('focus',training),
    ap:0, maxAp:turnAp, turnAp,
    enemy:240, armor:15, turn:1, attack:0,
    handSize:baseHandSize + (gear.includes('dealer')?1:0),
    combo:0,color:false,next:0,high:0,hand:[],deck:shuffled(playerDeck(profile)),discard:[],gear,
    used:[],last:'',log:'先打红球，再接彩球。每多进一球，基础攻击提高 20%。',
  };
  deal(s);
  return s;
}

function unmetCondition(s:Duel,c:Action) {
  if (c.bonus.pay && s.hp<=c.bonus.pay) return '生命不足';
  if (colors[c.type][0] && (c.type==='红')===s.color) return s.color?'等待彩球':'等待红球';
  return '';
}

export function blocked(s:Duel,c:Action) {
  return s.ap<c.cost ? '行动点不足' : unmetCondition(s,c);
}

// Only evaluate a settled turn. A refund, draw or colour change may open up a new play.
export function autoEndReason(s:Duel) {
  if (!s.hp || !s.enemy) return '';
  if (!s.ap) return '行动点已用尽';
  const candidates = s.hand.filter(card=>!unmetCondition(s,card));
  if (candidates.length) return candidates.some(card=>card.cost<=s.ap) ? '' : '行动点不足';
  if (s.focus>=30) return ''; // 凝神仍能补牌
  return s.hand.length ? '没有符合条件的牌' : '手牌已打完';
}

export function move(state:Duel, index:number|'end'|'Q', replyGuard = 8):Duel {
  if (!state.hp || !state.enemy) return state;
  // A hand preview runs once per card. Moves reorder the piles and consume
  // equipment uses, but effects() computes bonuses without editing card data.
  const s:Duel = {...state, hand:state.hand.slice(), deck:state.deck.slice(),
    discard:state.discard.slice(), used:state.used.slice(), gear:state.gear.slice()};
  const has = (id:string) => s.gear.includes(id);
  const first = (id:string) => {
    if (!has(id) || s.used.includes(id)) return false;
    s.used.push(id);
    return true;
  };
  if (index==='end') {
    const lost = lifeLoss(s,Math.max(0,s.attack-s.shield));
    s.hp = Math.max(0,s.hp-lost);
    s.shield = 0;
    s.armor += replyGuard;
    s.discard.push(...s.hand);
    s.hand = [];
    s.turn++;
    if (s.night) {
      s.unblocked=0;
      s.roundDamage=0;
      s.handSize=nightHand.later+Number(has('dealer'));
      // Drop the opening tactic's AP only. Training and equipped gear persist.
      s.maxAp=s.turnAp;
    }
    s.log = (autoEndReason(state)?'自动换手 · ':'')+'对手反击，你失去 '+lost+' 生命。对手获得 '+replyGuard+' 护盾。';
    if (s.hp) deal(s);
    return s;
  }
  if (index==='Q') {
    if (s.focus<30 || autoEndReason(s)) return state;
    s.focus -= 30;
    s.ap = Math.min(s.ap+1,s.maxAp);
    draw(s,1);
    if (has('spring_butt')) s.shield += 6;
    s.log = '凝神 · '+(s.ap>state.ap?'行动点 +1，':'')+'抽 1 张'+(has('spring_butt')?'，护盾 +6':'');
    return s;
  }

  const c = s.hand[index];
  if (!c || blocked(s,c)) return state;
  s.hand.splice(index,1);
  const base = colors[c.type][0];
  const style = c.style;
  const repeat = s.color && style==='低杆' && first('echo') ? 2 : 1;
  const b = effects(c, repeat);
  switch (c.rule) {
    case 'dawn': if (s.combo>=2) { b.ap=1; b.focus=8; } break;
    case 'roar': if (s.combo>=2) { b.ap=2; b.draw=1; } break;
    case 'cannon': if (s.used.includes('lowSpin')) b.hit=(b.hit??0)+12; break;
    case 'opener': if (!s.combo) b.pierce=8; break;
    case 'weave': if (s.combo>=2) b.draw=1; break;
    case 'galaxy': b.hit=(b.hit??0)+6*s.combo; break;
    case 'streak': if (s.combo>=2) b.ap=1; break;
    case 'curtain': if (s.shield) b.guard=(b.guard??0)+6; break;
    case 'shield': b.hit=Math.floor(s.shield/2); break;
    case 'rescue': if (s.hp<=30) b.heal=(b.heal??0)+10; break;
    case 'wave': if (s.combo>=3) b.draw=2; break;
    case 'trap': if (s.combo && (!s.color || s.combo>=2)) b.reduce=10; break;
  }
  let bonus = b.hit ?? 0;
  const pierce = b.pierce ?? 0;
  let strip = b.strip ?? 0;
  s.ap += (b.ap??0)-c.cost;
  s.attack = Math.max(0,s.attack-(b.reduce??0));
  s.shield += b.guard??0;
  s.hp += (b.heal??0)-(b.pay??0);
  s.focus += b.focus??0;
  draw(s,b.draw??0);
  if (base) {
    if (s.color && has('relay_tip')) bonus+=8;
    if (has('frost') && c.cost===1) s.shield+=4;
    if (has('shatter') && c.cost>=2) strip+=10;
    if (has('ember') && s.combo>=2) bonus+=18;
    if (c.type==='红' && first('guide')) s.focus+=8;
    if (style==='翻袋') {
      if (has('prism')) s.focus+=12;
      if (first('rail')) { s.ap++; draw(s,1); }
    }
    if (style==='长台' && has('bow')) bonus+=16;
    if (style==='低杆' && has('tide')) s.shield+=8;
    if (state.shield>=8 && has('iron')) bonus+=12;
    if (state.hp<=30 && has('heart')) s.hp+=5;
    if (style==='轻推' && has('soft')) s.focus+=6;
    if (style==='同袋' && s.last===style && has('catch_glove')) { s.focus+=8; draw(s,1); }
    if (has('counter')) bonus+=3*s.combo;
    const boost = style==='高杆' && has('float') && s.high<3;
    if (boost) s.high++;
    const technique = s.firstShotBoost ? 1.5 : 1;
    if (s.firstShotBoost) s.firstShotBoost = false;
    bonus += Math.round(base*(1+s.combo*.2)*(boost?1.2:1)*technique)+s.next;
    s.next=0;
    if (c.type==='绿' && has('rose')) s.hp+=5;
    if (c.type==='黑' && first('night')) s.ap++;
    if (s.openingPenalty) {
      bonus=Math.max(0,bonus-s.openingPenalty);
      delete s.openingPenalty;
    }
    s.combo++;
    s.color=!s.color;
  } else if (c.type==='防守') {
    if (has('heavy')) s.shield+=5;
    if (first('silk')) draw(s,1);
  } else {
    if (has('mist')) s.focus+=6;
    if (has('amber')) s.shield+=8;
    if (first('flame')) s.next+=20;
    if (first('star')) s.ap++;
  }
  if (style==='低杆' && !s.used.includes('lowSpin')) s.used.push('lowSpin');
  s.last=style;
  s.next+=b.next??0;
  s.ap=Math.min(s.maxAp,s.ap);
  const disrupted = s.focusDisrupted && s.focus>state.focus;
  if (disrupted) {
    s.focus=Math.max(state.focus,s.focus-4);
    s.focusDisrupted=false;
  }
  s.focus=Math.min(s.maxFocus,s.focus);
  s.hp=Math.min(s.maxHp,s.hp);
  s.armor=Math.max(0,s.armor-strip);
  const through=pierce+Math.max(0,bonus-s.armor);
  const loss=cardLifeLoss(s,through);
  s.enemy=Math.max(s.enemyFloor??0,s.enemy-loss);
  if (s.night && loss) s.roundDamage=(s.roundDamage??0)+state.enemy-s.enemy;
  s.armor=Math.max(0,s.armor-bonus);
  if (s.nightWatch) s.attack=Math.max(0,s.attack+counter(s.turn,s.armor)-counter(s.turn,state.armor));
  s.discard.push(c);
  const refund = s.ap-state.ap+c.cost;
  s.log=[c.name,disrupted && '回廊干扰 −4',refund && '返还 '+refund+' 行动点',state.enemy-s.enemy && '对手生命 −'+(state.enemy-s.enemy),
    state.armor-s.armor && '削盾 '+(state.armor-s.armor),s.shield-state.shield && '护盾 +'+(s.shield-state.shield),
    s.hp-state.hp && '生命 '+(s.hp>state.hp?'+':'')+(s.hp-state.hp),s.focus-state.focus && '专注 +'+(s.focus-state.focus)].filter(Boolean).join(' · ');
  return s;
}

// Forecast the same resolution without advancing the shuffle or exposing future cards.
export function previewMove(s:Duel, index:number) {
  return move({...s, deck:[...s.discard,...s.deck], discard:[]},index);
}

export function forecast(s:Duel, index:number) {
  const card = s.hand[index];
  if (!card || blocked(s,card) || !s.hp || !s.enemy) return '';
  const next = previewMove(s,index);
  const draws = next.hand.length-s.hand.length+1;
  const delta = (label:string, diff:number) => diff && label+(diff>0?' +':' −')+Math.abs(diff);
  return [
    delta('敌方生命',next.enemy-s.enemy), delta('敌方盾',next.armor-s.armor),
    delta('敌攻',next.attack-s.attack), delta('生命',next.hp-s.hp),
    delta('护盾',next.shield-s.shield), delta('专注',next.focus-s.focus),
    delta('行动点',next.ap-s.ap), draws && '抽 '+draws+' 张',
    next.next && '下次进攻 +'+next.next,
  ].filter(Boolean).join(' · ') || '当前资源已满，无数值变化';
}
