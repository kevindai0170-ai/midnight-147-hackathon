import { cards, colors, type Action } from '../data/actions.ts';

export interface Duel {
  hp:number; shield:number; focus:number; ap:number;
  enemy:number; armor:number; turn:number; attack:number;
  combo:number; color:boolean; next:number; high:number;
  hand:Action[]; deck:Action[]; discard:Action[]; gear:string[];
  used:string[]; last:string; log:string;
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
  s.ap = 4;
  s.attack = 14 + s.turn*3;
  s.combo = s.next = 0;
  s.used = [];
  s.last = '';
  if (s.gear.includes('lamp')) s.focus = Math.min(60,s.focus+10);
  draw(s,s.gear.includes('dealer') ? 7 : 6);
  // Guarantee both halves of an affordable opening pair whenever available.
  let reserved = -1;
  for (const red of [true,false]) {
    const fits = (c:Action) => colors[c.type][0]>0 && (c.type==='红')===red && c.cost<=1;
    const found = s.hand.findIndex(fits);
    if (found>=0) {
      reserved = found;
      continue;
    }
    const index = s.deck.findIndex(fits);
    if (index<0) continue;
    const pos = reserved===0 ? 1 : 0;
    [s.deck[index],s.hand[pos]] = [s.hand[pos],s.deck[index]];
    reserved = pos;
  }
}

export function startDuel(gear:string[]):Duel {
  const s:Duel = {
    hp:60, shield:gear.includes('oak')?12:0, focus:0, ap:0,
    enemy:240, armor:15, turn:1, attack:0,
    combo:0,color:false,next:0,high:0,hand:[],deck:shuffled(cards),discard:[],gear,
    used:[],last:'',log:'先打红球，再接彩球。每多进一球，基础伤害提高 20%。',
  };
  deal(s);
  return s;
}

export function blocked(s:Duel,c:Action) {
  if (s.ap<c.cost) return '精力不足';
  if (colors[c.type][0] && (c.type==='红')===s.color) return s.color?'等待彩球':'等待红球';
  return '';
}

export function move(state:Duel, index:number|'end'|'Q'):Duel {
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
    s.armor += 8;
    s.discard.push(...s.hand);
    s.hand = [];
    s.turn++;
    s.log = '对手反击，你失去 '+lost+' 生命。对手获得 8 护盾。';
    if (s.hp) deal(s);
    return s;
  }
  if (index==='Q') {
    if (s.focus<30) return state;
    s.focus -= 30;
    s.ap++;
    draw(s,1);
    if (has('spring_butt')) s.shield += 6;
    s.log = '凝神 · 精力 +1，抽 1 张'+(has('spring_butt')?'，护盾 +6':'');
    return s;
  }

  const c = s.hand[index];
  if (!c || blocked(s,c)) return state;
  s.hand.splice(index,1);
  const base = colors[c.type][0];
  const style = c.style;
  let bonus = c.hit ?? 0;
  let pierce = c.pierce ?? 0;
  let strip = c.strip ?? 0;
  s.ap += (c.ap??0)-c.cost;
  s.attack = Math.max(0,s.attack-(c.reduce??0));
  s.shield += c.guard??0;
  s.hp += c.heal??0;
  s.focus += c.focus??0;
  draw(s,c.draw??0);
  if (base) {
    const repeat = s.color && style==='低杆' && first('echo') ? 2 : 1;
    if (s.color && has('relay_tip')) bonus+=8;
    if (has('frost') && c.cost===1) s.shield+=4;
    if (has('shatter') && c.cost===2) strip+=10;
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
    bonus += Math.round(base*(1+s.combo*.2)*(boost?1.2:1))+s.next;
    s.next=0;
    switch(c.type) {
      case '黄': s.shield+=8*repeat; break;
      case '绿': s.hp+=6*repeat+(has('rose')?5:0); break;
      case '棕': s.attack=Math.max(0,s.attack-6*repeat); break;
      case '蓝': s.next+=10*repeat; break;
      case '粉': pierce+=8*repeat; break;
      case '黑': bonus+=10*repeat; if (first('night')) s.ap++; break;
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
  s.last=style;
  s.next+=c.next??0;
  s.focus=Math.min(60,s.focus);
  s.hp=Math.min(60,s.hp);
  s.armor=Math.max(0,s.armor-strip);
  s.enemy=Math.max(0,s.enemy-pierce-Math.max(0,bonus-s.armor));
  s.armor=Math.max(0,s.armor-bonus);
  s.discard.push(c);
  s.log=[c.name,state.enemy-s.enemy && '对手生命 −'+(state.enemy-s.enemy),
    state.armor-s.armor && '削盾 '+(state.armor-s.armor),s.shield-state.shield && '护盾 +'+(s.shield-state.shield),
    s.hp-state.hp && '生命 +'+(s.hp-state.hp),s.focus-state.focus && '专注 +'+(s.focus-state.focus)].filter(Boolean).join(' · ');
  return s;
}
