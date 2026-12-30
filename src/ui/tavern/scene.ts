import './camera.css';
import { booths, roundTables, height, interaction, residents, route, targetAt, walkable, width, type Interaction, type Point, type Resident } from './world';
import { clipFurniture } from './foreground';
import { person, type Player } from './sprites';

const directions: Record<string, [number, number]> = {
  KeyW: [0, -1], KeyA: [-1, 0], KeyD: [1, 0], KeyS: [0, 1],
};

const candles = [...roundTables, ...booths];

function ambience(ctx: CanvasRenderingContext2D, t: number) {
  ctx.fillStyle = '#82e5ff85';
  for (let i = 0; i < 82; i++) {
    const door = i > 64;
    const y = (i * 47 + t * (130 + i % 5 * 23)) % (door ? 72 : 75);
    const x = (door ? 800 : 492) + i * 137 % (door ? 80 : 1060) - Math.floor(y / 8);
    if (!door && ((x > 864 && x < 1002 && y < 42) || (x > 1150 && y > 62))) continue;
    ctx.fillRect(x, Math.floor(y) + (door ? 808 : 32), 2, 7);
  }
  for (const [x, y] of candles) {
    const glow = Math.sin(t * 5 + x) + Math.sin(t * 9 + y);
    ctx.fillStyle = 'rgba(255,173,40,' + (0.12 + glow * 0.05) + ')';
    ctx.beginPath();
    ctx.arc(x, y, 16 + glow * 2, 0, Math.PI * 2);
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
  const seat = player.seat;
  const hero = seat ? {...player,x:seat.x,y:seat.y+(seat.kind==='bench'?42:22),facing:seat.facing} : player;
  const cast = [...residents, hero].sort((a, b) => a.y - b.y);
  for (const actor of cast) {
    if (actor === hero) {
      ctx.save();
      clipFurniture(ctx,actor.x,actor.y,seat);
      if (!seat) {
        ctx.strokeStyle = '#ffe4a8b0';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(actor.x, actor.y, 31, 9, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      person(ctx, actor, t);
      ctx.restore();
    } else person(ctx, actor, t);
  }
}

export interface HallPrompt { target:Interaction; seated:boolean; activate:()=>void }

export function startScene(canvas: HTMLCanvasElement, player: Player,
  onNear: (prompt?: HallPrompt) => void, talk: (npc: Resident) => void) {
  const ctx = canvas.getContext('2d')!;
  // Pan the backdrop, characters and interaction prompt as one layer.
  const room = canvas.parentElement!;
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'night-camera';
  const hotkey = document.createElement('kbd');
  hotkey.textContent = 'M';
  function label() {
    toggle.replaceChildren(hotkey, player.follow ? ' 全景' : ' 跟随');
    toggle.setAttribute('aria-label', player.follow ? '查看大厅全景' : '跟随玩家');
  }
  function toggleCamera() {
    player.follow = !player.follow;
    label();
  }
  label();
  toggle.onclick = toggleCamera;
  room.parentElement?.querySelector('.night-help')?.append(toggle);
  const held = new Set<string>();
  let path: Point[] = [];
  let destination: Interaction | undefined;
  let current = player.seat ?? interaction(player);
  function prompt() {
    onNear(current ? {target:current,seated:!!player.seat,activate} : undefined);
  }
  prompt();
  let last = performance.now();
  let frame = 0;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let zoom = player.follow ? 1.4 : 1;
  function camera(dt: number) {
    const target = player.follow ? 1.4 : 1;
    zoom += (target - zoom) * (reduced ? 1 : Math.min(1, 16 * dt));
    if (Math.abs(target - zoom) < 0.001) zoom = target;
    const pan = (center: number, extent: number) =>
      Math.max(1 - zoom, Math.min(0, 0.5 - zoom * center / extent)) * 100;
    const focus=player.seat ?? player;
    room.style.transform = 'translate(' + pan(focus.x, width) + '%, ' +
      pan(focus.y - 48, height) + '%) scale(' + zoom + ')';
    // Keep the guide clear of the traveller in the bottom-right aisle.
    const screenX=focus.x*zoom/width+pan(focus.x,width)/100;
    const screenY=focus.y*zoom/height+pan(focus.y-48,height)/100;
    room.parentElement?.toggleAttribute('data-guide-away',screenX>.63 && screenY>.76);
  }
  camera(0);

  function stop() {
    held.clear();
    path = [];
    destination = undefined;
    player.stride = 0;
  }

  function stand() {
    if (!player.seat) return;
    // The walkable departure point is held throughout the sitting pose.
    player.seat=undefined;
    current=interaction(player);
    prompt();
    camera(0);
  }

  function activate() {
    stop();
    if (player.seat) return stand();
    if (!current) return;
    if ('kind' in current) {
      player.seat=current;
      prompt();
      camera(0);
    } else talk(current);
  }

  function keydown(event: KeyboardEvent) {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.code === 'KeyM' && !event.repeat) toggleCamera();
    if (event.code in directions) {
      event.preventDefault();
      path = [];
      stand();
      destination = undefined;
      held.add(event.code);
    }
    if (event.code === 'KeyE' && current && !event.repeat) {
      event.preventDefault();
      activate();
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
    if (player.seat && Math.abs(x-player.seat.x)<34 && y>player.seat.y-89 && y<player.seat.y+27) return stand();
    stand();
    destination = targetAt(x,y);
    if (destination && destination === current) return activate();
    path = route(player, destination?.approach ?? { x, y });
  }

  function tick(now: number) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    let remaining = dt * 260;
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
      player.stride += Math.hypot(dx, dy) / 11;
    } else player.stride = 0;

    const next = player.seat ?? interaction(player);
    if (next !== current) {
      current = next;
      prompt();
    }
    if (destination && !path.length) {
      if (current === destination) {
        player.facing = Math.abs(destination.x - player.x) > 50
          ? (destination.x < player.x ? 'left' : 'right') : (destination.y < player.y ? 'up' : 'down');
        activate();
      }
      destination = undefined;
    }
    if (dx || dy || zoom !== (player.follow ? 1.4 : 1)) camera(dt);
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
    toggle.remove();
    window.removeEventListener('keydown', keydown);
    window.removeEventListener('keyup', keyup);
    window.removeEventListener('blur', stop);
    canvas.removeEventListener('pointerdown', pointer);
  };
}
