import { traveller } from './traveller';
import { conversation, type Point, type Resident, type Seat } from './world.ts';

type Context = CanvasRenderingContext2D;
export interface Player extends Point {
  facing: 'up' | 'down' | 'left' | 'right';
  stride: number;
  follow?: boolean;
  seat?: Seat;
}

const ink = '#100e17';
const shirt = '#fff4db';
const skin = '#ffc692';
const shadow = '#b76c51';
const brass = '#f6b658';

type Box = (x: number, y: number, w: number, h: number, color: string) => void;

// The furthest knee is visible beyond the near one. The hips stay on the cushion.
function seatedLegs(box: Box, tucked: boolean) {
  box(-6, 19, 14, 3, '#100e1780');
  box(1, 16, 10, 5, ink);
  box(7, 18, 4, 7, ink);
  box(7, 23, 6, 2, ink);
  box(8, 18, 2, 5, '#38303f');
  box(9, 23, 3, 1, '#665359');
  box(-5, 17, 13, 5, ink);
  const ankle = tucked ? 1 : 3;
  box(3, 19, 5, 5, ink);
  box(ankle, 22, 5, 5, ink);
  box(-4, 18, 11, 3, '#484151');
  box(-3, 18, 9, 1, '#69606c');
  box(4, 20, 3, 3, '#3a3242');
  box(ankle + 1, 22, 3, 3, '#3a3242');
  box(6, 19, 1, 4, '#5e5362');
  box(ankle, 25, 7, 2, ink);
  box(ankle + 2, 25, 4, 1, '#836855');
}

// Articulated sprites share a local grid anchored at the feet.
export function person(ctx: Context, actor: Resident | Player, time: number) {
  const box: Box = (x, y, w, h, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };
  ctx.save();
  ctx.translate(Math.round(actor.x), Math.round(actor.y));
  if ('stride' in actor) {
    traveller(ctx, actor, time);
    ctx.restore();
    return;
  }

  const { action, style, hair, vest, rearSeat } = actor;
  const behind = action === 'polish' || action === 'repair';
  const seated = !behind && action !== 'hat';
  const sideSeat = seated && !rearSeat;
  const chat = conversation(actor, time);
  const speaking = !!chat?.speaking && chat.progress > 0.05 && chat.progress < 0.9;
  const left = chat && sideSeat ? chat.focus.x < actor.x : actor.left;
  // The rear bench faces forward. Only heads and eyes turn there, never the whole body.
  const look = chat && rearSeat ? Math.sign(chat.focus.x - actor.x) * (left ? -1 : 1) : 0;
  const t = time + actor.x * 0.075;
  const phase = (Math.sin(t * (1.9 + actor.x % 7 * 0.06)) + 1) / 2;
  const gesture = Math.round(phase ** 3 * 4);
  const emphasis = speaking ? Math.round(2 + 1.5 * Math.sin(t * 5)) : 0;
  const nod = chat && !speaking
    ? Number(Math.abs(chat.progress - 0.63 - actor.x % 5 * 0.04) < 0.05)
    : Number(phase > 0.78);
  const scale = seated ? 3 : 3.6;
  ctx.scale(left ? -scale : scale, scale);
  ctx.translate(sideSeat ? -2 : 0, behind || rearSeat ? -20 : seated ? -24 : -27);
  if (sideSeat) {
    seatedLegs(box, action === 'think' || action === 'read');
    ctx.translate(1, 0);
  } else if (rearSeat === 'chair') {
    // On the diagonal chair the round tabletop hides the far knee.
    box(-5, 18, 6, 8, ink);
    box(-4, 19, 4, 4, '#484151');
    box(-4, 22, 3, 3, '#3a3242');
    box(-5, 25, 6, 2, ink);
    box(-3, 25, 3, 1, '#836855');
  } else if (behind || rearSeat) {
    ctx.beginPath();
    ctx.rect(-15, -5, 30, 25);
    ctx.clip();
  } else {
    box(-7, 26, 14, 2, '#100e1770');
    for (const x of [-3, 3]) {
      box(x - 2, 19, 4, 8, ink);
      box(x - 1, 20, 2, 5, '#393644');
      box(x - 2, 25, 5, 2, ink);
      box(x - 1, 25, 3, 1, '#504751');
    }
  }
  // Shorten the seated waist so the bent thigh, rather than the vest, meets the chair.
  const waist = sideSeat ? 18 : 21;
  box(-5, 10, 10, waist - 10, ink);
  box(-6, 12, 12, 5, ink);
  box(-4, 11, 8, waist - 12, vest);
  box(-4, 13, 1, waist - 14, '#0004');
  box(-3, 11, 6, 2, shirt);
  box(-1, 12, 4, 2, shirt);
  box(0, 14, 2, 1, shirt);
  box(1, 16, 1, 1, brass);
  if (!sideSeat) box(1, 18, 1, 1, brass);
  if (action === 'polish') {
    box(-1, 12, 5, 2, '#a73335');
    box(1, 12, 1, 2, '#fa6b50');
  }
  const hand = (x: number, y: number) => {
    box(x - 1, y - 1, 5, 5, ink);
    box(x, y, 3, 3, shadow);
    box(x, y, 3, 2, skin);
  };
  const sleeve = action === 'hat' || style === 'waves' || style === 'bob' ? vest : shirt;
  const elbow = sideSeat ? -6 : -7;
  box(elbow, 12, 5, 6, ink);
  box(elbow + 1, 13, 3, 4, sleeve);
  box(elbow + 1, 16, 3, 1, '#9992a0');
  box(4, 12, 3, 6, ink);
  box(4, 13, 2, 4, sleeve);
  if (style === 'waves' || style === 'bob') {
    box(-3, 12, 7, 4, style === 'waves' ? '#cf4d44' : '#241b33');
    if (style === 'waves') {
      box(-2, 14, 2, 4, '#fd7354');
      box(-2, 17, 2, 1, shirt);
    } else {
      box(0, 14, 2, 2, '#ffcf70');
    }
  }
  if (style === 'braid') {
    box(-2, 13, 5, 1, ink);
    box(0, 13, 1, 2, brass);
  }

  ctx.save();
  const lean = sideSeat ? 2 + Number(speaking) : look;
  const raised = sideSeat && !!chat && chat.focus.y < actor.y;
  ctx.translate(lean, nod - Number(raised));
  // Separately drawn locks, curls and whiskers keep guests distinct at room scale.
  const curls = action === 'repair' || action === 'polish' || hair === '#ae632e';
  if (curls) {
    box(-8, 4, 3, 4, ink);
    box(-5, -1, 4, 3, ink);
    box(1, -1, 4, 3, ink);
    box(5, 2, 3, 4, ink);
  }
  if (style === 'ponytail') {
    box(-11, 3, 6, 7, ink);
    box(-12, 7, 5, 7, ink);
    box(-10, 4, 4, 6, hair);
    box(-11, 8, 3, 5, hair);
    box(-8, 4, 2, 4, '#40bde1');
    box(-10, 5, 1, 4, '#ffd578');
  } else if (style === 'bun') {
    box(-9, -3, 7, 7, ink);
    box(-8, -2, 5, 5, hair);
    box(-7, -1, 3, 1, '#bd795c');
    box(-9, 2, 6, 1, brass);
  } else if (style === 'braid') {
    for (let i = 0; i < 5; i++) {
      const x = -8 - i % 2;
      box(x, 5 + i * 2, 5, 4, ink);
      box(x + 1, 6 + i * 2, 3, 2, hair);
      box(x + 1, 6 + i * 2, 2, 1, '#7e5261');
    }
    box(-8, 15, 4, 2, '#fa8666');
  } else if (style === 'waves' || style === 'bob') {
    const long = style === 'waves';
    box(-8, 3, 6, long ? 13 : 10, ink);
    box(-7, 4, 4, long ? 11 : 8, hair);
    if (long) {
      box(-10, 9, 4, 6, ink);
      box(-9, 10, 3, 4, hair);
      box(-7, 10, 1, 3, '#b36b31');
      box(-5, 11, 2, 5, hair);
    }
  }
  if (action === 'read') {
    box(-5, -1, 5, 3, ink);
    box(0, -2, 4, 3, ink);
    box(4, 0, 2, 3, ink);
    box(-8, 3, 2, 4, ink);
  }
  box(-5, 0, 10, 12, ink);
  box(-7, 2, 14, 8, ink);
  box(-6, 1, 12, 10, ink);
  box(-4, 11, 9, 2, ink);
  box(-5, 2, 10, 8, hair);
  box(-4, 1, 8, 10, hair);
  box(-6, 3, 12, 6, hair);
  box(-4, 2, 6, 1, '#ffffff24');
  box(-5, 3, 2, 2, '#ffffff20');
  if (curls) {
    box(-7, 5, 2, 2, hair);
    box(-4, 0, 3, 2, hair);
    box(2, 0, 2, 2, hair);
    box(5, 3, 2, 2, hair);
    box(1, 2, 2, 1, '#ffffff44');
    box(-5, 6, 2, 2, '#0002');
  }
  if (action === 'read') {
    box(0, 0, 4, 2, hair);
    box(1, -1, 2, 1, hair);
    box(-5, 5, 1, 3, '#ffffff14');
    box(3, 2, 2, 1, '#ffffff24');
  }
  {
    const bald = action === 'talk' && hair === '#b9b0a4';
    const start = rearSeat ? -5 : sideSeat ? -2 : -3;
    box(start, 5, 6 - start, 5, skin);
    box(start + 1, 9, 4 - start, 3, skin);
    box(start - 1, 7, 2, 3, shadow);
    box(start - 1, 7, 2, 2, skin);
    if (bald) {
      box(-3, 2, 8, 5, skin);
      box(-2, 1, 6, 2, skin);
    } else {
      box(-3, 4, 2, 3, hair);
      box(1, 4, 2, 2, hair);
      box(4, 4, 2, 1, hair);
    }
    if (action === 'read') {
      box(-2, 3, 2, 4, hair);
      box(3, 4, 1, 2, hair);
      box(5, 4, 2, 2, hair);
    }
    if (hair === '#834126') {
      box(-3, 9, 2, 3, hair);
      box(-2, 11, 7, 2, hair);
      box(0, 12, 4, 1, '#5d3026');
    }
    if (style) {
      box(-4, 9, 1, 2, style === 'bun' ? shirt : brass);
      box(-2, 9, 2, 1, '#e89076');
      if (style === 'bob') {
        box(-5, 3, 11, 3, hair);
        box(-4, 5, 2, 4, hair);
        box(-6, 3, 3, 1, '#fe8872');
        box(-5, 4, 1, 2, '#fe8872');
      } else if (style === 'waves') {
        box(-4, 3, 5, 3, hair);
        box(-4, 5, 3, 3, hair);
        box(-4, 2, 6, 1, '#ffdc86');
        box(4, 2, 2, 4, hair);
      } else if (style === 'braid') {
        box(-6, 3, 11, 1, '#70d4bb');
        box(-5, 4, 2, 2, '#70d4bb');
      }
    }
    const blink = t % 3.9 < 0.14;
    const eyes = rearSeat ? [-2 + look, 2 + look] : sideSeat ? [1, 4] : [0, 4];
    for (const x of eyes) {
      box(x, 7, 1, blink ? 1 : 2, ink);
    }
    if (action === 'polish' || action === 'hat' || hair === '#834126') {
      box(-1, 10, 7, 1, hair);
      box(-1, 11, 2, 1, hair);
      box(4, 11, 2, 1, hair);
    }
    if (speaking && Math.sin(t * 15) > -0.2) {
      const x = rearSeat ? look - 1 : 2;
      box(x, 10, 2, 2, '#632b31');
      box(x, 11, 2, 1, '#d97063');
    }
    if (action === 'think' || style === 'bun') {
      box(rearSeat ? -6 : -3, 6, rearSeat ? 12 : 10, 2, ink);
      for (const x of eyes) box(x - 1, 7, 2, 1, '#d0edff');
    }
  }
  if (action === 'hat') {
    const y = gesture === 4 ? -1 : 0;
    box(-6, -2 + y, 11, 6, ink);
    box(-5, -1 + y, 9, 4, '#362230');
    box(-5, 2 + y, 10, 1, '#ad3740');
    box(-8, 3 + y, 17, 2, ink);
    box(-6, 3 + y, 13, 1, '#5c3840');
  }
  if (action === 'repair') {
    box(-7, 3, 14, 2, '#51292b');
    for (const x of [-3, 3]) {
      box(x - 1, 0, 6, 5, ink);
      box(x, 1, 4, 3, brass);
      box(x + 1, 1, 2, 2, '#69c8eb');
      box(x + 2, 1, 1, 1, shirt);
    }
  }
  ctx.restore();

  // The near arm bends over the lap and the free hand can reach across the table.
  if (['tea', 'toast', 'talk', 'think'].includes(action)) {
    const rest = rearSeat ? -5 : -2;
    box(elbow, 15, rest - elbow + 3, 4, ink);
    box(elbow + 1, 16, rest - elbow + 1, 2, sleeve);
    hand(rest, 16);
  }
  const reach = (x: number, y: number) => {
    box(4, Math.min(15, y), x - 2, Math.abs(15 - y) + 4, ink);
    box(5, Math.min(15, y) + 1, x - 3, Math.abs(15 - y) + 2, sleeve);
    hand(x, y);
  };
  const sip = speaking ? 0 : gesture;
  switch (action) {
    case 'polish':
      box(3, 14, 5, 6, '#c3dfeb');
      box(4, 15, 3, 4, '#577f91');
      hand(5, 17);
      box(-3 + gesture, 16, 5, 4, shirt);
      hand(-5 + gesture, 16);
      break;
    case 'repair':
      box(-4, 18, 15, 1, brass);
      hand(-4, 17);
      box(4, 15 - gesture, 1, 4, '#cf9959');
      box(2, 14 - gesture, 5, 2, '#97a3b0');
      hand(3, 16 - gesture);
      break;
    case 'drum': {
      const beat = speaking ? 0 : Math.round(Math.sin(t * 8) * 2);
      for (const side of [-1, 1]) {
        const x = side > 0 ? 6 : -2;
        const y = 16 + beat * side - (side > 0 ? emphasis : 0);
        for (let i = 0; i < 6; i++) box(x + i, y - Math.floor(i / 2), 1, 1, '#ffd18a');
        hand(x - 1, y);
      }
      break;
    }
    case 'chalk': {
      box(-4, 15, 12, 4, ink);
      box(-3, 16, 10, 2, shirt);
      box(9, 12, 2, 14, ink);
      box(9, 13, 1, 12, '#e7ad6d');
      box(8 + nod, 11, 3, 3, '#479acf');
      box(8 + nod, 11, 3, 1, '#a6eaff');
      hand(6, 12 + nod);
      hand(7, 16);
      break;
    }
    case 'tea': {
      const y = 14 - sip;
      const x = (rearSeat ? 5 : 8) - Math.floor(sip / 2);
      box(x - 1, y - 1, 7, 6, ink);
      box(x + 4, y, 3, 3, shirt);
      box(x + 5, y + 1, 1, 1, ink);
      box(x, y, 5, 4, '#c8e2e6');
      box(x, y, 5, 1, '#8c4b25');
      box(x, y + 1, 4, 2, shirt);
      hand(x - 2, y + 2);
      break;
    }
    case 'clap': {
      const gap = !speaking && phase > 0.55 ? Math.round(Math.abs(Math.sin(t * 8)) * 3) : 3;
      box(-5, 15, 10, 2, shirt);
      hand(-3 - gap, 15 + nod);
      hand(gap, 15 + nod - emphasis);
      break;
    }
    case 'toast': {
      const x = rearSeat ? 6 : 8;
      const y = 14 - sip;
      box(x + 3, y, 3, 4, ink);
      box(x + 4, y + 1, 1, 2, shirt);
      box(x, y - 1, 5, 6, ink);
      box(x, y, 4, 5, '#d97917');
      box(x, y, 4, 1, shirt);
      box(x + 2, y + 1, 1, 2, brass);
      hand(x - 3, y + 2);
      break;
    }
    case 'read': {
      const y = speaking ? 15 : 12 + nod;
      box(2, y, 10, 7, '#ddd0ac');
      box(6, y, 1, 7, '#927964');
      for (const offset of [1, 3, 5]) {
        box(3, y + offset, 3, 1, '#685659');
        box(8, y + offset, 3, 1, '#685659');
      }
      hand(0, y + 3);
      hand(10, y + 3);
      break;
    }
    case 'hat':
      hand(-6, 17);
      if (gesture >= 3) box(5, 7, 2, 8, vest);
      hand(5, gesture >= 3 ? 5 : 17);
      break;
    case 'think':
      if (speaking) reach(7, 16 - emphasis);
      else hand(5, 11 + nod);
      break;
    case 'talk':
      reach(rearSeat ? 5 : 7 + Number(speaking), 16 - emphasis);
      break;
  }
  ctx.restore();
}
