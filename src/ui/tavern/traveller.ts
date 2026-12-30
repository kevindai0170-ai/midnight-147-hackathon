import type { Player } from './sprites';

// Pixel layers for the traveller. The short sides, copper curls and checked scarf
// stay distinct even when the room is zoomed out.
const palette: Record<string, string> = {
  '#': '#120f1c',
  H: '#411f21', b: '#5b3129', h: '#863d23', B: '#b55829', l: '#ed933d',
  S: '#f3ac84', s: '#dc875f', p: '#b56f56', r: '#88483f', d: '#86473f',
  I: '#fff0ce', a: '#5cb2e9', i: '#224775',
  L: '#e9a553', W: '#ab6537', w: '#753926', k: '#462329', g: '#f6b658',
  R: '#c23836', m: '#681e30',
  t: '#342e40', u: '#51495d', v: '#705154',
};

const frontHead = [
  '........#####.####....',
  '.....###hBBhH#hBBH#...',
  '...##hBBhHHBhlhHHBH#..',
  '..#hBhHHHBBhhhhHHHhH#.',
  '.#HhHHBBhhHHHHHHBhHH#.',
  '.#HBBhhHHHHHHSSSHhhH#.',
  '#HhhHHHHSSSSSSSSSHH##.',
  '#HHHHHSSSSSSSSSSSbH#..',
  '#HbHbSSSSSSSSSSSSbH#..',
  '.#bbSHHHHSSSSHHHHSb#..',
  '.#sbSsssHHSSHHsssSb#..',
  '.#psS#Ia#SSSS#aI#Sp#..',
  '.#rpS#ia#SSSS#ai#Sr#..',
  '..#ssSsssSSsSsssSss#..',
  '...#spsSSSSspSSsps#...',
  '...#psSSSSSSSSSSsp#...',
  '...#pspSSSdddSSSpp#...',
  '....#pssSSSSSSssp#....',
  '.....#pdpspssppp#.....',
  '......##########......',
];

const sideHead = [
  '..........########....',
  '......####hBBBlhHH##..',
  '....##hBBhhHHhhBBhBH#.',
  '...#hBhHHHHhBBhHHHhBH#',
  '..#BhHHhBBhhhHHHHHHlh#',
  '.#HHhBBhhHHHHHSSSHhBH#',
  '.#BhHHHHHHHHSSSSSSHhH#',
  '#HHHHbbbbbbSSSSSSSShH#',
  '#HbbbbbbbbbSSSSSSSS##.',
  '#HbbbbbbHHSSSSHHHHH#..',
  '.#bbbsspHHSSSHHsssS#..',
  '.#bbsrrpsHSSSS#Ia#s#..',
  '.#bbspHrsHSsss#ia#SS#.',
  '..#bbspsbHSpsSspsSSS#.',
  '..#bbbHbHHSSSpSSSspr#.',
  '...#bbHpspsSSSSSSsr#..',
  '....#psSSpsSSSSddd#...',
  '.....#pSpsSSSSSSSp#...',
  '......##ppspSpdpsp#...',
  '........##########....',
];

const backHead = [
  '.....######.####......',
  '....#BhBBhh#hBBh##....',
  '..##hBhhHHhhHHhhBh#...',
  '.#hBhHHHHBhhBBHHHhH#..',
  '.#HHhhBBBHHHhhBBHHH#..',
  '#HBBhHHHHhBBHHhHHhBH#.',
  '#HhhHHhHHHHHhHHHHhhH#.',
  '#HHHHhhhHHHHHHhHHHHH#.',
  '.#bbHHHHHbbHHHHHbbb#..',
  '.#bbbbHHbbbbHHbbbbb#..',
  '.#sbbbbbhbbbbhbbbbs#..',
  '.#psbbbbbbbbbbbbbbsp#.',
  '.#rsbbbbbbbbbbbbbbsr#.',
  '..#sbbbbbbbbbbbbbbs#..',
  '...#HbbbbbbbbbbbbH#...',
  '....#HHbbbbbbbbHH#....',
  '....#HHHHbbbbHHHH#....',
  '.....#HHHHHHHHHH#.....',
  '......#rrssssrr#......',
  '......##########......',
];

const frontCoat = [
  '..##............##..',
  '..#L##........##L#..',
  '..#wWL########LWw#..',
  '..#wWwrRRmmRRrwWw#..',
  '.##wwwRmmRRmmRwww##.',
  '.#wWWWWRRmmRRWWWWw#.',
  '.#wWWLLWmmRRWLLWWw#.',
  '..#wWWLWkRRkWLWWw#..',
  '..#wWWWWLkkLWWWWw#..',
  '..#wWWkwWwwWwkWWw#..',
  '..#wWWWWwWwWWWWWw#..',
  '..#kkkkkkggkkkkkk#..',
  '..#wwwwwwgkwwwwww#..',
  '..#wwWWWwwWWWWWww#..',
  '..#wWwkWwwWWwkWWw#..',
  '.#wwkWWWWwWWWWWkww#.',
  '.#wwWWWWWwWWWWWWww#.',
  '.#wWWWWWwkWWWWWWww#.',
  '.#wwwwwwk#wwwwwwww#.',
  '.########.#########.',
];

const sideCoat = [
  '..###...............',
  '..#LL##.............',
  '..#wWLL##m######....',
  '..#wWWWwmmRRmmR##...',
  '..#wwwWWRRmmRRmW#...',
  '..#wwwwWmmRRmmRL#...',
  '..#wWWWWwRRmmRWL#...',
  '..#wwWWWWmRRmWLW#...',
  '..#wwwwwWWWLWwWW#...',
  '..#wwwwWWWwwWwwW#...',
  '..#wwwwWWWWWwWWW#...',
  '..#kkkkkkkkkkkgg#...',
  '..#wwwwwwwwwwwgk#...',
  '..#wwwwwWWWWWWwW#...',
  '..#wwwwWWwkWWWwW#...',
  '.#wwwwWWwkWWWWwWW#..',
  '.#wwwWWWkWWWWWwWW#..',
  '.#wwWWWWWWWWWWkWW#..',
  '.#wwwwwwwwwwwwkww#..',
  '.#################..',
];

const backCoat = [
  '..###..........###..',
  '..#LL##......##LL#..',
  '..#wwLL######LLww#..',
  '..#wwwwwWWWWwwwww#..',
  '.##kkwwwwwwwwwwkk##.',
  '.#WWWkkkkkkkkkkWWW#.',
  '.#wWWWWWWWWWWWWWWw#.',
  '..#wWWWWWWWWWWWWw#..',
  '..#wwwwwwwggwwwww#..',
  '..#wkkkkkkkkkkkkw#..',
  '..#wWWWWwWWwWWWWw#..',
  '..#kkkkkkkkkkkkkk#..',
  '..#wwwkwwwwwwkwww#..',
  '..#wwWWWwwwwWWWww#..',
  '..#wwWWWWwwWWWWww#..',
  '.#wwWWWWWwwWWWWWww#.',
  '.#wwWWWWWkkWWWWWww#.',
  '.#wwWWWWW##WWWWWww#.',
  '.#wwwwwwk##kwwwwww#.',
  '.########..########.',
];

const sleeve = [
  '..####.',
  '.#LLWw#',
  '#LWWWw#',
  '#WWWww#',
  '#WWwwk#',
  '#wWWWw#',
  '#WWWww#',
  '#wWwwk#',
  '#kkkkk#',
  '#wwggw#',
  '#kkkkk#',
  '.#SSs#.',
  '.#sSp#.',
  '..###..',
];

const trouser = [
  '.#####.',
  '.#utt#.',
  '.#utt#.',
  '.#utt#.',
  '.#ttt#.',
  '.#ttt#.',
  '.#ttt#.',
  '.#ttt#.',
  '.#####.',
  '.#vvv##',
  '.######',
];

const bentLeg = [
  '###########....',
  '#uuuuuuuuu##...',
  '#tttttttttu#...',
  '#########tt#...',
  '........#tt#...',
  '........#tt#...',
  '........#tt#...',
  '........#tt###.',
  '........#vvvvv#',
  '........#######',
];

// Match pose. The shaft goes behind the curled fingers, on the same pixel grid
// as the bent sleeve, so the grip stays connected during knockback.
const uprightCue = [
  '####', '#aa#', '#II#',
  ...Array<string>(19).fill('#gI#'),
  '#WL#', '#wW#', '#mR#', '#mR#', '#WL#', '#Hk#', '#WL#',
  ...Array<string>(10).fill('#Hb#'),
  '#gL#', '#LW#', '#kk#', '####',
];

const cueArm = [
  '...####.................',
  '..#LLWW#...........##...',
  '.#LWWWWw#........#SSs##.',
  '.#WWWWww#......###sSSSS#',
  '.#WWWwwk#....##wgg#sppp#',
  '..#wwWWw#####LWwkk#SSSs#',
  '..#wWWWWwWWWWWwkgg#spp#.',
  '...#wWWWWWwwwwwk###r##..',
  '....#wwwWwwkk###........',
  '.....#kkkk###...........',
  '......####..............',
];

const frames = new Map<string, HTMLCanvasElement>();

// Paint each pose once on an integer grid. The leftward walk mirrors the right.
function buildFrame(view: 'up' | 'right' | 'down' | 'match', step: number, blink: boolean, seated=false, lift=0, ready=false) {
  const canvas = document.createElement('canvas');
  canvas.width = view === 'match' ? 36 : 32;
  canvas.height = 46;
  const ctx = canvas.getContext('2d')!;
  ctx.translate(16, 0);
  const side = view === 'right' || view === 'match';
  const back = view === 'up';
  const top = 2 - Number(Math.abs(step) === 2) - lift;

  function paint(rows: string[], x: number, y: number, swing = 0, flip = false) {
    rows.forEach((row, j) => {
      const shift = Math.round(swing * j / rows.length);
      for (let i = 0; i < row.length; i++) {
        const symbol = row[i];
        if (symbol === '.') continue;
        ctx.fillStyle = palette[symbol];
        ctx.fillRect(x + (flip ? row.length - 1 - i : i) + shift, y + j, 1, 1);
      }
    });
  }

  if (!seated) {
    ctx.fillStyle = '#100e1770';
    ctx.fillRect(-10, 43, 20, 2);
  }
  if (seated && side) {
    paint(bentLeg,1,31);
    paint(bentLeg,-4,33);
  } else for (const sign of [-1, 1]) {
    const x = sign * (side ? 3 + Math.abs(step) : 4);
    paint(trouser, x - 3, 33 + Math.min(0, sign * step), 0, !side && sign < 0);
  }
  const arm = (sign: number) => {
    const x = side ? sign * 4 - 3 : sign * 9 - 3;
    const lift = side ? Math.abs(step) : Math.max(0, sign * step);
    paint(sleeve, x, top + 20 - lift, side ? (seated ? 7 : sign * step * 2) : 0, sign > 0);
  };
  if (side) arm(1);
  const coat = side ? sideCoat : back ? backCoat : frontCoat;
  paint(coat.slice(0, 14), -10, top + 17);
  paint(coat.slice(14,seated?16:20), -10, top + 31, side ? -Math.abs(step) : Math.sign(step));
  if (!side) arm(1);
  if (view === 'match') {
    // Pivot around the hand. The butt stays clear of the front shoe.
    paint(uprightCue, ready?16:13, 1-lift, ready?-5:0);
    paint(cueArm, -6, top + 20);
  } else arm(-1);

  const headX = side ? -10 : -11;
  paint(side ? sideHead : back ? backHead : frontHead, headX, top);
  if (blink && !back) {
    for (const eye of side ? [14] : [5, 13]) {
      ctx.fillStyle = palette.H;
      ctx.fillRect(headX + eye, top + 11, 4, 1);
      ctx.fillStyle = palette.s;
      ctx.fillRect(headX + eye, top + 12, 4, 1);
    }
  }
  return canvas;
}

export function paintStandingPlayer(canvas: HTMLCanvasElement | null) {
  if (!canvas) return;
  const ctx=canvas.getContext('2d')!;
  const board=canvas.closest<HTMLElement>('.first-board')!;
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
  let tick=0, last='';
  function update() {
    if (board.dataset.paused==='true') return;
    const lift=!reduced.matches && tick%30>=16 ? 1 : 0;
    const blink=!reduced.matches && tick%43===37;
    const ready=!reduced.matches && board.dataset.phase==='player' && board.dataset.playback==='flight';
    tick++;
    const key='match/'+lift+'/'+blink+'/'+ready;
    if (last===key) return;
    last=key;
    const frame=frames.get(key) ?? buildFrame('match',0,blink,false,lift,ready);
    frames.set(key,frame);
    ctx.clearRect(0,0,36,46);
    ctx.drawImage(frame,0,0);
  }
  update();
  const interval=window.setInterval(update,100);
  return ()=>window.clearInterval(interval);
}

export function traveller(ctx: CanvasRenderingContext2D, actor: Player, time: number) {
  const { facing } = actor;
  const view = facing === 'left' ? 'right' : facing;
  const step = Math.round(2 * Math.sin(actor.stride));
  const blink = view !== 'up' && time % 4.1 > 3.96;
  const key = view + '/' + step + '/' + blink + '/' + !!actor.seat;
  let frame = frames.get(key);
  if (!frame) {
    frame = buildFrame(view, step, blink, !!actor.seat);
    frames.set(key, frame);
  }
  if (facing === 'left') ctx.scale(-1, 1);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(frame, -40, actor.seat ? -108 : -110, 80, 115);
}
