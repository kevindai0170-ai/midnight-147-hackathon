import { cards, colors, effects, type Action } from '../data/actions.ts';
import { turnPoints } from './tavernShop.ts';

export interface Duel {
  hp:number; shield:number; focus:number; ap:number; maxAp:number;
  enemy:number; armor:number; turn:number; attack:number;
  combo:number; color:boolean; next:number; high:number;
  handSize:number; hand:Action[]; deck:Action[]; discard:Action[]; gear:string[];
  used:string[]; last:string; log:string;
  // Optional night-match rules. Practice battles still end at zero HP.
  enemyFloor?: number;
  firstShotBoost?: boolean;
}

function shuffled(source:Action[]) {
  const deck = source.slice();
  for (let i=deck.length-1;i>0;i--) {
    const j = Math.floor(Math.random()*(i+1));
    [deck[i],deck[j]] = [deck[j],deck[i]];
  }
  return deck;
}

function draw(s:Duel,n:number) {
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
  s.ap = s.maxAp;
  s.attack = 14 + s.turn*3;
  s.combo = s.next = 0;
  s.used = [];
  s.last = '';
  if (s.gear.includes('lamp')) s.focus = Math.min(60,s.focus+10);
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

export function startDuel(gear:string[], baseHandSize=6):Duel {
  const s:Duel = {
    hp:60, shield:gear.includes('oak')?12:0, focus:0, ap:0, maxAp:turnPoints(gear),
    enemy:240, armor:15, turn:1, attack:0,
    handSize:baseHandSize + (gear.includes('dealer')?1:0),
    combo:0,color:false,next:0,high:0,hand:[],deck:shuffled(cards),discard:[],gear,
    used:[],last:'',log:'先打红球，再接彩球。每多进一球，基础伤害提高 20%。',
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
  const s = structuredClone(state);
  const has = (id:string) => s.gear.includes(id);
  const first = (id:string) => {
    if (!has(id) || s.used.includes(id)) return false;
    s.used.push(id);
    return true;
  };
  if (index==='end') {
    const lost = Math.max(0,s.attack-s.shield);
    s.hp = Math.max(0,s.hp-lost);
    s.shield = 0;
    s.armor += replyGuard;
    s.discard.push(...s.hand);
    s.hand = [];
    s.turn++;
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
    case 'streak': if (s.combo>=2) b.ap=1; break;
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
  s.last=style;
  s.next+=b.next??0;
  s.ap=Math.min(s.maxAp,s.ap);
  s.focus=Math.min(60,s.focus);
  s.hp=Math.min(60,s.hp);
  s.armor=Math.max(0,s.armor-strip);
  s.enemy=Math.max(s.enemyFloor??0,s.enemy-pierce-Math.max(0,bonus-s.armor));
  s.armor=Math.max(0,s.armor-bonus);
  s.discard.push(c);
  const refund = s.ap-state.ap+c.cost;
  s.log=[c.name,refund && '返还 '+refund+' 行动点',state.enemy-s.enemy && '对手生命 −'+(state.enemy-s.enemy),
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
