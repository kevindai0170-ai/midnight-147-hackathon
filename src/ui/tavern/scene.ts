import { height, nearby, residents, route, walkable, width, type Point, type Resident } from './world';
import { person, type Player } from './sprites';

const directions: Record<string, [number, number]> = {
  KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0],
};

function ambience(ctx: CanvasRenderingContext2D, t: number) {
  ctx.fillStyle = '#82e5ff85';
  for (let i = 0; i < 82; i++) {
    const door = i > 64;
    const y = (i * 47 + t * (160 + i % 5 * 32)) % (door ? 84 : 94);
    const x = (door ? 516 : 621) + i * 137 % (door ? 110 : 935) - Math.floor(y / 8);
    if (!door && ((x > 859 && x < 1100 && y < 52) || (x > 1000 && y > 68))) continue;
    ctx.fillRect(x, Math.floor(y) + (door ? 792 : 43), 2, 8);
  }
  for (const [x, y] of [[455, 535], [403, 680], [627, 680], [1089, 741], [1430, 741], [1432, 568]]) {
    const glow = Math.sin(t * 5 + x) + Math.sin(t * 9 + y);
    ctx.fillStyle = 'rgba(255,173,40,' + (0.12 + glow * 0.05) + ')';
    ctx.beginPath();
    ctx.arc(x, y, 23 + glow * 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff5ad';
    ctx.fillRect(x - 2, y - 7 - Math.round(glow), 5, 8);
  }
}

function draw(ctx: CanvasRenderingContext2D, player: Player, t: number, target?: Point) {
  ctx.clearRect(0, 0, width, height);
  ambience(ctx, t);
  if (target) {
    ctx.strokeStyle = '#fbd789aa';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(target.x, target.y, 16, 7, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  const cast = [...residents, player].sort((a, b) => a.y - b.y);
  for (const actor of cast) {
    if (actor === player) {
      const behindTable = actor.y < 232 && actor.x > 850 && actor.x < 1450;
      ctx.strokeStyle = behindTable ? 'transparent' : '#ffe4a8b0';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(actor.x, actor.y, 41, 12, 0, 0, Math.PI * 2);
      ctx.stroke();
      // The upper edge of the snooker table hides feet in the back aisle.
      if (behindTable) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, width, 205);
        ctx.clip();
        person(ctx, player, t);
        ctx.restore();
        continue;
      }
    }
    person(ctx, actor, t);
  }
}

export function startScene(canvas: HTMLCanvasElement, player: Player,
  onNear: (npc?: Resident) => void, talk: (npc: Resident) => void) {
  const ctx = canvas.getContext('2d')!;
  const held = new Set<string>();
  let path: Point[] = [];
  let guest: Resident | undefined;
  let current = nearby(player);
  onNear(current);
  let last = performance.now();
  let frame = 0;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function stop() {
    held.clear();
    path = [];
    guest = undefined;
    player.stride = 0;
  }

  function keydown(event: KeyboardEvent) {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.code in directions) {
      event.preventDefault();
      path = [];
      guest = undefined;
      held.add(event.code);
    }
    if (event.code === 'KeyE' && current && !event.repeat) {
      event.preventDefault();
      stop();
      talk(current);
    }
  }

  function keyup(event: KeyboardEvent) {
    held.delete(event.code);
  }

  function pointer(event: PointerEvent) {
    if (event.button !== 0) return;
    const rect = canvas.getBoundingClientRect();
    const x = (event.clientX - rect.left) * width / rect.width;
    const y = (event.clientY - rect.top) * height / rect.height;
    stop();
    guest = residents.find(npc => Math.abs(x - npc.x) <= 51 && y >= npc.y - 125 && y <= npc.y + 8);
    if (guest && guest === current) {
      talk(guest);
      return;
    }
    path = route(player, guest?.approach ?? { x, y });
  }

  function tick(now: number) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    let remaining = dt * 345;
    const oldX = player.x;
    const oldY = player.y;
    if (held.size) {
      let dx = 0, dy = 0;
      for (const key of held) {
        dx += directions[key][0];
        dy += directions[key][1];
      }
      const amount = remaining / (Math.hypot(dx, dy) || 1);
      if (walkable(player.x + dx * amount, player.y)) player.x += dx * amount;
      if (walkable(player.x, player.y + dy * amount)) player.y += dy * amount;
    }
    while (path.length && remaining > 0) {
      const dx = path[0].x - player.x;
      const dy = path[0].y - player.y;
      const distance = Math.hypot(dx, dy);
      if (distance <= remaining) {
        Object.assign(player, path.shift());
        remaining -= distance;
      } else {
        player.x += dx * remaining / distance;
        player.y += dy * remaining / distance;
        break;
      }
    }
    const dx = player.x - oldX;
    const dy = player.y - oldY;
    if (dx || dy) {
      player.facing = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
      player.stride += Math.hypot(dx, dy) / 15;
    } else player.stride = 0;

    const next = nearby(player);
    if (next !== current) {
      current = next;
      onNear(next);
    }
    if (guest && !path.length) {
      if (current === guest) {
        player.facing = Math.abs(guest.x - player.x) > 50
          ? (guest.x < player.x ? 'left' : 'right') : (guest.y < player.y ? 'up' : 'down');
        player.stride = 0;
        talk(guest);
      }
      guest = undefined;
    }
    draw(ctx, player, reduced ? 0 : now / 1000, path.at(-1));
    frame = requestAnimationFrame(tick);
  }
  window.addEventListener('keydown', keydown);
  window.addEventListener('keyup', keyup);
  window.addEventListener('blur', stop);
  canvas.addEventListener('pointerdown', pointer);
  frame = requestAnimationFrame(tick);
  return () => {
    cancelAnimationFrame(frame);
    window.removeEventListener('keydown', keydown);
    window.removeEventListener('keyup', keyup);
    window.removeEventListener('blur', stop);
    canvas.removeEventListener('pointerdown', pointer);
  };
}
