import type { Point, Resident } from './world';

type Context = CanvasRenderingContext2D;
export interface Player extends Point {
  facing: 'up' | 'down' | 'left' | 'right';
  stride: number;
}

const ink = '#100e17';
const shirt = '#fff4db';
const skin = '#ffc692';
const shadow = '#b76c51';
const brass = '#f6b658';

// Articulated sprites share a local grid. Feet sit at y=27, head at y=0.
export function person(ctx: Context, actor: Resident | Player, time: number) {
  const player = 'stride' in actor;
  const action = player ? 'walk' : actor.action;
  const seated = ['toast', 'read', 'talk', 'think'].includes(action);
  const behind = action === 'polish' || action === 'repair';
  const left = player ? actor.facing === 'left' : actor.left;
  const back = player && actor.facing === 'up';
  const face = player && actor.facing === 'down';
  const hair = player ? '#211e29' : actor.hair;
  const vest = player ? '#19754c' : actor.vest;
  const t = time + (player ? 0 : actor.x * 0.075);
  const phase = (Math.sin(t * (1.9 + actor.x % 7 * 0.06)) + 1) / 2;
  const gesture = Math.round(phase ** 3 * 4);
  const step = player ? Math.round(2 * Math.sin(actor.stride)) : 0;
  const scale = seated ? 4.2 : 4.8;
  const box = (x: number, y: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };
  ctx.save();
  ctx.translate(Math.round(actor.x), Math.round(actor.y));
  ctx.scale(left ? -scale : scale, scale);
  ctx.translate(0, behind ? -20 : seated ? -24 : -27);
  if (!behind && !seated) {
    box(-7, 26, 14, 2, '#100e1770');
    for (const side of [-1, 1]) {
      const x = side * 3 + (back || face ? 0 : side * step);
      const y = Math.min(0, side * step);
      box(x - 2, 19 + y, 4, 8, ink);
      box(x - 1, 20 + y, 2, 5, '#393644');
      box(x - 2, 25 + y, 5, 2, ink);
      box(x - 1, 25 + y, 3, 1, '#504751');
    }
  } else if (seated) {
    box(-5, 17, 12, 4, ink);
    box(3, 19, 5, 6, ink);
    box(-3, 18, 9, 2, '#423c49');
    box(4, 20, 2, 3, '#352d37');
    box(4, 24, 6, 2, ink);
  }
  if (behind) {
    ctx.beginPath();
    ctx.rect(-15, -5, 30, 25);
    ctx.clip();
  }
  ctx.translate(0, step ? -1 : 0);
  // Waistcoat, shirt and brass buttons.
  box(-5, 10, 10, 11, ink);
  box(-6, 12, 12, 6, ink);
  box(-4, 11, 8, 9, vest);
  box(-4, 13, 1, 6, '#0004');
  box(-3, 11, 6, 2, shirt);
  if (!back) {
    box(-1, 12, 4, 2, shirt);
    box(0, 14, 2, 1, shirt);
    box(1, 16, 1, 1, brass);
    box(1, 18, 1, 1, brass);
    if (action === 'polish') {
      box(-1, 12, 5, 2, '#a73335');
      box(1, 12, 1, 2, '#fa6b50');
    }
  } else box(-4, 17, 8, 1, '#103932');
  const hand = (x: number, y: number) => {
    box(x - 1, y - 1, 5, 5, ink);
    box(x, y, 3, 3, shadow);
    box(x, y, 3, 2, skin);
  };
  const sleeve = action === 'hat' ? vest : shirt;
  box(-7, 13, 5, 6, ink);
  box(-6, 13, 3, 5, sleeve);
  box(-6, 17, 3, 1, '#9992a0');
  box(4, 12, 3, 7, ink);
  box(4, 13, 2, 5, sleeve);
  if (!behind) hand(-6 - Math.sign(step), 17 - Math.abs(step));
  if (player) {
    // A cue with a light shaft, dark wrap and chalked tip.
    box(7, 3, 2, 24, ink);
    box(7, 4, 1, 16, '#e7ad6d');
    box(7, 21, 1, 5, '#964924');
    box(7, 3, 1, 1, '#8edcfa');
    hand(5, 15 + Math.abs(step));
  }

  ctx.save();
  const nod = player ? 0 : Number(phase > 0.78);
  ctx.translate(action === 'think' ? 1 : 0, nod);
  // Separately drawn locks, curls and whiskers keep guests distinct at room scale.
  const curls = action === 'repair' || action === 'polish' || hair === '#ae632e';
  if (curls) {
    box(-8, 4, 3, 4, ink);
    box(-5, -1, 4, 3, ink);
    box(1, -1, 4, 3, ink);
    box(5, 2, 3, 4, ink);
  }
  if (action === 'repair') {
    box(-10, 6, 5, 7, ink);
    box(-9, 7, 3, 5, hair);
    box(-8, 5, 3, 2, brass);
  }
  if (player || action === 'read') {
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
  if (player || action === 'read') {
    box(0, 0, 4, 2, hair);
    box(1, -1, 2, 1, hair);
    box(-5, 5, 1, 3, '#ffffff14');
    box(3, 2, 2, 1, '#ffffff24');
  }
  if (!back) {
    const bald = action === 'talk' && hair === '#b9b0a4';
    const start = face ? -5 : -3;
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
    if (player || action === 'read') {
      box(-2, 3, 2, 4, hair);
      box(3, 4, 1, 2, hair);
      box(5, 4, 2, 2, hair);
    }
    if (hair === '#834126') {
      box(-3, 9, 2, 3, hair);
      box(-2, 11, 7, 2, hair);
      box(0, 12, 4, 1, '#5d3026');
    }
    const blink = t % 3.9 < 0.14;
    for (const x of face ? [-3, 3] : [0, 4]) {
      box(x, 7, 1, blink ? 1 : 2, ink);
    }
    if (action === 'polish' || action === 'hat' || hair === '#834126') {
      box(-1, 10, 7, 1, hair);
      box(-1, 11, 2, 1, hair);
      box(4, 11, 2, 1, hair);
    }
    if (action === 'talk' && Math.sin(t * 10) > 0 && gesture) box(2, 10, 2, 1, '#a25548');
    if (action === 'think') {
      box(-3, 6, 10, 2, ink);
      box(-1, 7, 3, 1, '#d0edff');
      box(4, 7, 2, 1, '#d0edff');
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
    case 'toast': {
      const y = 14 - gesture;
      box(9, y, 3, 4, ink);
      box(10, y + 1, 1, 2, shirt);
      box(6, y - 1, 5, 6, ink);
      box(6, y, 4, 5, '#d97917');
      box(6, y, 4, 1, shirt);
      box(8, y + 1, 1, 2, brass);
      hand(3, y + 2);
      break;
    }
    case 'read': {
      const y = 12 + nod;
      box(1, y, 10, 8, '#ddd0ac');
      box(5, y, 1, 8, '#927964');
      for (const offset of [1, 3, 5]) {
        box(2, y + offset, 3, 1, '#685659');
        box(7, y + offset, 3, 1, '#685659');
      }
      hand(0, 17);
      hand(9, 17);
      break;
    }
    case 'hat':
      if (gesture >= 3) box(5, 7, 2, 8, vest);
      hand(5, gesture >= 3 ? 5 : 17);
      break;
    case 'think': hand(3, 11 + nod); break;
    case 'talk': hand(6 + nod, 16 - gesture); break;
  }
  ctx.restore();
}
