export interface Point { x: number; y: number }
export const width = 1672;
export const height = 941;
export const entrance = { x: 836, y: 850 };

export interface Resident extends Point {
  name: string;
  role: string;
  lines: [string, ...string[]];
  style?: 'ponytail' | 'bob' | 'waves' | 'bun' | 'braid';
  action: 'polish' | 'repair' | 'hat' | 'toast' | 'read' | 'talk' | 'think' | 'drum' | 'chalk';
  destination?: 'match' | 'shop';
  vest: string;
  hair: string;
  left?: boolean;
  // Interaction point on the accessible side of a counter or a seat.
  approach: Point;
}

export const residents: Resident[] = [
  {
    name: 'Arthur Bell', role: '酒保', action: 'polish', destination: 'match',
    x: 298, y: 222, vest: '#332434', hair: '#b9b0a4', approach: { x: 298, y: 365 },
    lines: [
      '北谢菲尔德这雨，等它停了再走，恐怕得在这儿吃早饭。给你开张台？',
      '上回有人说只打一局，走的时候还替我收了牛奶。今晚也来一局？',
    ],
  },
  {
    name: 'Ruby Shaw', role: '装备师', action: 'repair', style: 'ponytail', destination: 'shop',
    x: 132, y: 802, vest: '#226696', hair: '#db7026', approach: { x: 226, y: 764 },
    lines: [
      '这皮头都快磨成一枚便士了。给我一杯茶的工夫，替你换个新的？',
      '我爸在钢厂干了三十年，听声就知道哪儿松了。我跟他学的。来，挑件趁手的。',
    ],
  },
  {
    name: 'Frank Mercer', role: '老板', action: 'hat',
    x: 108, y: 518, vest: '#84273a', hair: '#352022', approach: { x: 117, y: 585 },
    lines: [
      '我许过诺，谁在这儿打出一杆 147，就能在招牌背面签名。梯子买了十二年，还是新的。',
      '每年克鲁斯堡一开赛，店里就多了二十位世界冠军。等我把球摆好，他们又都忙着喝茶了。',
    ],
  },
  {
    name: 'Jack Ellis', role: '谢菲联球迷', action: 'toast',
    x: 182, y: 456, vest: '#962e3a', hair: '#201c25', approach: { x: 128, y: 409 },
    lines: [
      'George 跟我打了二十年球，唯一一次没来，是谢周三赢了德比。他说他得留在希尔斯堡，确认自己没看错。',
      '我说下回跟我去布拉莫巷看谢菲联吧。他说宁可淋两小时雨。我说，巧了，我的座位正好漏雨。',
    ],
  },
  {
    name: 'George Turner', role: '谢周三球迷', action: 'talk',
    x: 267, y: 493, vest: '#355fab', hair: '#b9b0a4', left: true, approach: { x: 330, y: 478 },
    lines: [
      'Jack 说我是家里唯一走错路的人。他说得没错，那年我坐错了车，一下车就是希尔斯堡。',
      'Jack 穿着谢菲联的球衣，哪儿都敢去。唯独去我妈家得套件外衣。她也支持谢周三。',
    ],
  },
  {
    name: 'Nora Hayes', role: '乐队鼓手', action: 'drum', style: 'bob',
    x: 642, y: 267, vest: '#753b82', hair: '#b44047', approach: { x: 620, y: 335 },
    lines: [
      '有人点了北极猴子。我才拿起鼓棒，老板就递给我两根薯条，说楼上有孩子睡觉。',
      '上回我们翻唱 Pulp，半个酒馆跟着唱。主唱嗓子哑了，直到散场都没人发现。',
    ],
  },
  {
    name: 'Simon Reed', role: '记分员', action: 'think',
    x: 374, y: 578, vest: '#303241', hair: '#17141e', approach: { x: 306, y: 570 },
    lines: [
      '只剩最后一颗红球，落后三十四分。你打算认输？那我可先把记分牌留着。',
      '红接黑拿八分，再清六颗彩球，二十七分。正好多赢一分。现在还想认输吗？',
    ],
  },
  {
    name: 'Beth Grant', role: '唱片店店主', action: 'talk', style: 'waves',
    x: 793, y: 267, vest: '#24837c', hair: '#e3b760', approach: { x: 805, y: 334 },
    lines: [
      '每回有人问 Blur 和 Oasis 选谁，我就把 Pulp 的唱片递过去。咱们可是在谢菲尔德。',
      'Nora 是我妹妹。她那副鼓棒是我送的。楼上那户人家的耳塞也是。',
    ],
  },
  {
    name: 'Graham Cook', role: '夜班司机', action: 'toast',
    x: 696, y: 823, vest: '#1c4e65', hair: '#201c25', left: true, approach: { x: 769, y: 798 },
    lines: [
      '从希尔斯堡接了四个球迷，上车就吵谁该罚点球。车开出两条街，四个人全睡着了。',
      '每到世锦赛，我最爱接克鲁斯堡散场的客人。一路上谁也不说话，生怕我还没看录像。',
    ],
  },
  {
    name: 'Evelyn Price', role: '体育记者', action: 'read', style: 'bun',
    x: 980, y: 720, vest: '#81425d', hair: '#69382d', approach: { x: 891, y: 726 },
    lines: [
      '我写了篇女子斯诺克联赛的稿子，编辑嫌长。我把他那篇德比预测删了一半。正好。',
      '明早的标题我都想好了，《北谢菲尔德雨夜惊现满分杆》。就差你帮我把这条新闻打出来。',
    ],
  },
  {
    name: 'Oliver Wells', role: '棋手', action: 'think',
    x: 1096, y: 720, vest: '#414456', hair: '#1e1a22', left: true, approach: { x: 1110, y: 789 },
    lines: [
      '我下棋时能想五步。刚才打黑球也想了五步，忘了看看袖口是不是碰着白球了。',
      '瞧那颗棕球，把红球挡得严严实实。要是我的王也能躲得这么好，昨晚就不用那么早回家了。',
    ],
  },
  {
    name: 'Millie Foster', role: '联赛新秀', action: 'chalk', style: 'braid',
    x: 1205, y: 505, vest: '#397b75', hair: '#35243a', approach: { x: 1180, y: 573 },
    lines: [
      '师父说，等我赢了他，那支白蜡木球杆就归我。今晚我已经赢了两局，他刚宣布改成七局四胜。',
      '小时候我妈带我去克鲁斯堡看球。回家她把六只茶杯往餐桌上一摆，说，咱家也有球台了。',
    ],
  },
  {
    name: 'Alf Brooks', role: '球杆匠', action: 'toast',
    x: 1326, y: 505, vest: '#275035', hair: '#834126', left: true, approach: { x: 1360, y: 572 },
    lines: [
      '看见球桌边那两支杆了吗？浅色那支是给 Millie 的。她的名字我都刻好了，别告诉她。',
      '七局四胜？我当然记得原先说好三局两胜。她下周就去打联赛了，我想多跟她打几局。',
    ],
  },
  {
    name: 'Ivy Clarke', role: '剧院引座员', action: 'think', style: 'bob',
    x: 977, y: 505, vest: '#79445d', hair: '#855433', approach: { x: 900, y: 495 },
    lines: [
      '在克鲁斯堡干了五年，最难的活儿还是教观众怎么悄悄拆一颗薄荷糖。',
      '我这桌看得见整张球台。你要是打进那杆长台，我保证等球停稳了再鼓掌。',
    ],
  },
  {
    name: 'Stan Webb', role: '退休车工', action: 'toast',
    x: 1557, y: 505, vest: '#5f5151', hair: '#aa9d8d', left: true, approach: { x: 1560, y: 573 },
    lines: [
      '新添了这么多桌子，我还是挑这张。离暖气近，离那两个吵德比的家伙远。',
      '当年我们下夜班，一群人来这儿排队打球。排到我，早班的伙计都进门了。',
    ],
  },
  {
    name: 'Grace Holt', role: '巡演摄影师', action: 'read', style: 'waves',
    x: 1435, y: 720, vest: '#88572e', hair: '#744048', approach: { x: 1410, y: 789 },
    lines: [
      '你看这张老照片。舞台上那几个小伙子后来上了杂志，第一排举着啤酒的那个现在给你擦杯子呢。',
      '我给乐队拍照，闪光灯坏了都没人留意。拍斯诺克？我连快门声都得关掉。',
    ],
  },
];

// Coordinates use the artwork's native pixels. Tables share candle and collision anchors.
export const roundTables = [
  [220, 446], [651, 404], [421, 532],
  [582, 633], [305, 719], [647, 770],
];
// Chairs now face different directions. Each seat blocks only its own footprint.
export const roundSeats = [
  [182, 443], [267, 479], [183, 507],
  [605, 435], [694, 395], [695, 466],
  [374, 562], [461, 591],
  [587, 620], [537, 682], [638, 671],
  [267, 715], [346, 758],
  [605, 816], [680, 763], [696, 809],
];
export const boothRows = [460, 675].flatMap(y => [1036, 1265, 1497].map(x => [x, y]));
export const booths = [[724, 217], ...boothRows];
export const snooker = { left: 1084, right: 1498, top: 167, bottom: 352 };

// Footprint includes clearance for the player's shoes, with gaps between seats.
const solids = [
  [0, 0, 486, 340], [468, 0, 530, 282], // counter and stools
  [578, 0, 968, 302], // upper booth and jukebox
  [snooker.left - 20, snooker.top + 18, snooker.right + 55, snooker.bottom],
  [1564, 0, 1650, 205], [67, 475, 151, 529], // plant and owner
  [0, 626, 204, 872], [0, 776, 258, 872], // cue rack and workshop
  ...boothRows.map(([x, y]) => [x - 123, y - 49, x + 123, y + 76]),
  [672, 843, 770, 900], [903, 843, 998, 900], [1551, 837, 1650, 900],
  ...roundTables.map(([x, y]) => [x - 53, y + 3, x + 53, y + 61]),
  ...roundSeats.map(([x, y]) => [x - 36, y - 12, x + 36, y + 27]),
];

export function walkable(x: number, y: number) {
  return x >= 76 && x <= 1595 && y >= 147 && y <= 870 &&
    !solids.some(([l, t, r, b]) => x >= l && x <= r && y >= t && y <= b);
}

export function nearby(p: Point) {
  let best: Resident | undefined;
  let distance = Infinity;
  for (const npc of residents) {
    const d = Math.hypot(p.x - npc.x, p.y - npc.y);
    const approach = Math.hypot(p.x - npc.approach.x, p.y - npc.approach.y);
    const score = npc.destination ? approach : Math.min(d, approach + 12);
    if (score < distance && score <= (npc.destination ? 91 : 73)) {
      best = npc;
      distance = score;
    }
  }
  return best;
}

// Breadth-first search only on pointer commands. Keyboard movement is continuous.
export function route(from: Point, to: Point): Point[] {
  const unit = 8;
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
