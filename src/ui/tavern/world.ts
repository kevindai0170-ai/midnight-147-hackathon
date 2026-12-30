export interface Point { x: number; y: number }
export const width = 1672;
export const height = 941;
export const entrance = { x: 565, y: 863 };

export interface Resident extends Point {
  name: string;
  role: string;
  line: string;
  action: 'polish' | 'repair' | 'hat' | 'toast' | 'read' | 'talk' | 'think';
  destination?: 'match' | 'shop';
  vest: string;
  hair: string;
  left?: boolean;
  // Interaction point on the accessible side of a counter or a seat.
  approach: Point;
}

export const residents: Resident[] = [
  { name: 'Arthur Bell', role: '酒保', action: 'polish', x: 330, y: 270, vest: '#332434', hair: '#b9b0a4',
    approach: { x: 330, y: 452 }, destination: 'match',
    line: '北谢菲尔德这雨，一下就是一整夜。球台的灯给你开好了，来一局？' },
  { name: 'Ruby Shaw', role: '装备师', action: 'repair', x: 181, y: 791, vest: '#226696', hair: '#db7026',
    approach: { x: 343, y: 793 }, destination: 'shop',
    line: '皮头磨得够薄的。看看我刚到的这批球具，挑件趁手的？' },
  { name: 'Frank Mercer', role: '老板', action: 'hat', x: 111, y: 552, vest: '#84273a', hair: '#352022',
    approach: { x: 195, y: 551 }, line: '墙上那块 147 的牌子，只有打出满分杆的人才能在背面签名。' },
  { name: 'Jack Ellis', role: '常客', action: 'toast', x: 376, y: 582, vest: '#192f4d', hair: '#201c25',
    approach: { x: 292, y: 550 }, line: '我跟 George 打了十年球。每次他说“最后一局”，天就快亮了。' },
  { name: 'George Turner', role: '常客', action: 'talk', x: 531, y: 582, vest: '#83559e', hair: '#b9b0a4', left: true,
    approach: { x: 610, y: 548 }, line: '别听 Jack 的。昨晚最后一局才打了四十分钟，前面那局才长呢。' },
  { name: 'Charlie Ward', role: '常客', action: 'toast', x: 331, y: 722, vest: '#824130', hair: '#854327',
    approach: { x: 419, y: 789 }, line: '给你留个位子。打完回来，讲讲那杆长台是怎么进的。' },
  { name: 'Simon Reed', role: '记分员', action: 'think', x: 569, y: 724, vest: '#303241', hair: '#17141e',
    approach: { x: 569, y: 786 }, line: '台面上还有一颗红球的时候，最多还能拿三十五分。算算看？' },
  { name: 'Lewis Grant', role: '常客', action: 'talk', x: 992, y: 804, vest: '#325899', hair: '#ae632e',
    approach: { x: 885, y: 779 }, line: '我每次紧张就会握紧球杆。师父说，要像握着一只小鸟。' },
  { name: 'Graham Cook', role: '夜班司机', action: 'toast', x: 1185, y: 804, vest: '#1c4e65', hair: '#201c25', left: true,
    approach: { x: 1160, y: 859 }, line: '我刚从希尔斯堡送完最后一趟客。雨点敲在车顶上，跟开球时红球散开的声音一模一样。' },
  { name: 'Evelyn Price', role: '报社编辑', action: 'read', x: 1329, y: 804, vest: '#764250', hair: '#40262b',
    approach: { x: 1340, y: 859 }, line: '明早的体育版还空着一行。今晚北谢菲尔德要是有人打出满分杆，我就把名字填上去。' },
  { name: 'Oliver Wells', role: '棋手', action: 'think', x: 1524, y: 804, vest: '#414456', hair: '#1e1a22', left: true,
    approach: { x: 1500, y: 859 }, line: '下一杆想走哪里，俯身之前就得想好。跟下棋一样。' },
  { name: 'Jamie Foster', role: '学徒', action: 'talk', x: 1330, y: 622, vest: '#36324b', hair: '#1e1929',
    approach: { x: 1210, y: 574 }, line: '我每天只练同一杆直球。今天终于连续进了十颗！' },
  { name: 'Alf Brooks', role: '老师傅', action: 'toast', x: 1523, y: 622, vest: '#275035', hair: '#834126', left: true,
    approach: { x: 1515, y: 452 }, line: '球桌边那两支杆，一支陪我打了三十年，另一支是给 Jamie 的。等他练好了，我就告诉他。' },
];

// Rectangles include clearance for the player's shoes. The torso can overlap scenery.
const solids = [
  [0, 0, 636, 426], [610, 0, 699, 359], [850, 232, 1468, 462],
  [1535, 0, 1650, 255], [0, 590, 284, 777], [0, 757, 326, 880],
  [57, 503, 163, 565], [310, 517, 590, 612], [275, 660, 494, 751],
  [509, 660, 735, 747], [910, 665, 1259, 838], [1240, 478, 1614, 838],
  [351, 828, 478, 900], [651, 828, 765, 900], [1530, 827, 1630, 900],
];

export function walkable(x: number, y: number) {
  return x >= 85 && x <= 1590 && y >= 195 && y <= 870 &&
    !solids.some(([l, t, r, b]) => x >= l && x <= r && y >= t && y <= b);
}

export function nearby(p: Point) {
  let best: Resident | undefined;
  let distance = Infinity;
  for (const npc of residents) {
    const d = Math.hypot(p.x - npc.x, p.y - npc.y);
    const approach = Math.hypot(p.x - npc.approach.x, p.y - npc.approach.y);
    const score = npc.destination ? approach : Math.min(d, approach + 15);
    if (score < distance && score <= (npc.destination ? 115 : 90)) {
      best = npc;
      distance = score;
    }
  }
  return best;
}

// Breadth-first search only on pointer commands. Keyboard movement is continuous.
export function route(from: Point, to: Point): Point[] {
  const unit = 10;
  const cols = Math.ceil(width / unit);
  const index = (x: number, y: number) => Math.round(y / unit) * cols + Math.round(x / unit);
  const point = (i: number) => ({ x: i % cols * unit, y: Math.floor(i / cols) * unit });
  const start = index(from.x, from.y);
  const queue = [start];
  const previous = new Map([[start, start]]);
  let end = start;
  let best = Infinity;
  for (let i = 0; i < queue.length; i++) {
    const current = queue[i];
    const { x, y } = point(current);
    const distance = Math.hypot(x - to.x, y - to.y);
    if (distance < best) {
      best = distance;
      end = current;
      if (distance < unit) break;
    }
    for (const dx of [-unit, 0, unit]) {
      for (const dy of [-unit, 0, unit]) {
        const next = index(x + dx, y + dy);
        if (previous.has(next) || !walkable(x + dx, y + dy)) continue;
        if (dx && dy && (!walkable(x + dx, y) || !walkable(x, y + dy))) continue;
        previous.set(next, current);
        queue.push(next);
      }
    }
  }
  const path: Point[] = [];
  for (let i = end; i !== start; i = previous.get(i)!) path.push(point(i));
  return path.reverse();
}
