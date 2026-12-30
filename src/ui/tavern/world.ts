export interface Point { x: number; y: number }
export const width = 1672;
export const height = 941;
export const entrance = { x: 565, y: 863 };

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
    x: 330, y: 270, vest: '#332434', hair: '#b9b0a4', approach: { x: 330, y: 452 },
    lines: [
      '北谢菲尔德这雨，等它停了再走，恐怕得在这儿吃早饭。给你开张台？',
      '上回有人说只打一局，走的时候还替我收了牛奶。今晚也来一局？',
    ],
  },
  {
    name: 'Ruby Shaw', role: '装备师', action: 'repair', style: 'ponytail', destination: 'shop',
    x: 181, y: 791, vest: '#226696', hair: '#db7026', approach: { x: 343, y: 793 },
    lines: [
      '这皮头都快磨成一枚便士了。给我一杯茶的工夫，替你换个新的？',
      '我爸在钢厂干了三十年，听声就知道哪儿松了。我跟他学的。来，挑件趁手的。',
    ],
  },
  {
    name: 'Frank Mercer', role: '老板', action: 'hat',
    x: 111, y: 552, vest: '#84273a', hair: '#352022', approach: { x: 195, y: 551 },
    lines: [
      '我许过诺，谁在这儿打出一杆 147，就能在招牌背面签名。梯子买了十二年，还是新的。',
      '每年克鲁斯堡一开赛，店里就多了二十位世界冠军。等我把球摆好，他们又都忙着喝茶了。',
    ],
  },
  {
    name: 'Jack Ellis', role: '谢菲联球迷', action: 'toast',
    x: 376, y: 582, vest: '#962e3a', hair: '#201c25', approach: { x: 292, y: 550 },
    lines: [
      'George 跟我打了二十年球，唯一一次没来，是谢周三赢了德比。他说他得留在希尔斯堡，确认自己没看错。',
      '我说下回跟我去布拉莫巷看谢菲联吧。他说宁可淋两小时雨。我说，巧了，我的座位正好漏雨。',
    ],
  },
  {
    name: 'George Turner', role: '谢周三球迷', action: 'talk',
    x: 531, y: 582, vest: '#355fab', hair: '#b9b0a4', left: true, approach: { x: 610, y: 548 },
    lines: [
      'Jack 说我是家里唯一走错路的人。他说得没错，那年我坐错了车，一下车就是希尔斯堡。',
      'Jack 穿着谢菲联的球衣，哪儿都敢去。唯独去我妈家得套件外衣。她也支持谢周三。',
    ],
  },
  {
    name: 'Nora Hayes', role: '乐队鼓手', action: 'drum', style: 'bob',
    x: 331, y: 722, vest: '#753b82', hair: '#b44047', approach: { x: 419, y: 789 },
    lines: [
      '有人点了北极猴子。我才拿起鼓棒，老板就递给我两根薯条，说楼上有孩子睡觉。',
      '上回我们翻唱 Pulp，半个酒馆跟着唱。主唱嗓子哑了，直到散场都没人发现。',
    ],
  },
  {
    name: 'Simon Reed', role: '记分员', action: 'think',
    x: 569, y: 724, vest: '#303241', hair: '#17141e', approach: { x: 569, y: 786 },
    lines: [
      '只剩最后一颗红球，落后三十四分。你打算认输？那我可先把记分牌留着。',
      '红接黑拿八分，再清六颗彩球，二十七分。正好多赢一分。现在还想认输吗？',
    ],
  },
  {
    name: 'Beth Grant', role: '唱片店店主', action: 'talk', style: 'waves',
    x: 992, y: 804, vest: '#24837c', hair: '#e3b760', approach: { x: 885, y: 779 },
    lines: [
      '每回有人问 Blur 和 Oasis 选谁，我就把 Pulp 的唱片递过去。咱们可是在谢菲尔德。',
      'Nora 是我妹妹。她那副鼓棒是我送的。楼上那户人家的耳塞也是。',
    ],
  },
  {
    name: 'Graham Cook', role: '夜班司机', action: 'toast',
    x: 1185, y: 804, vest: '#1c4e65', hair: '#201c25', left: true, approach: { x: 1160, y: 859 },
    lines: [
      '从希尔斯堡接了四个球迷，上车就吵谁该罚点球。车开出两条街，四个人全睡着了。',
      '每到世锦赛，我最爱接克鲁斯堡散场的客人。一路上谁也不说话，生怕我还没看录像。',
    ],
  },
  {
    name: 'Evelyn Price', role: '体育记者', action: 'read', style: 'bun',
    x: 1329, y: 804, vest: '#81425d', hair: '#69382d', approach: { x: 1340, y: 859 },
    lines: [
      '我写了篇女子斯诺克联赛的稿子，编辑嫌长。我把他那篇德比预测删了一半。正好。',
      '明早的标题我都想好了，《北谢菲尔德雨夜惊现满分杆》。就差你帮我把这条新闻打出来。',
    ],
  },
  {
    name: 'Oliver Wells', role: '棋手', action: 'think',
    x: 1524, y: 804, vest: '#414456', hair: '#1e1a22', left: true, approach: { x: 1500, y: 859 },
    lines: [
      '我下棋时能想五步。刚才打黑球也想了五步，忘了看看袖口是不是碰着白球了。',
      '瞧那颗棕球，把红球挡得严严实实。要是我的王也能躲得这么好，昨晚就不用那么早回家了。',
    ],
  },
  {
    name: 'Millie Foster', role: '联赛新秀', action: 'chalk', style: 'braid',
    x: 1330, y: 622, vest: '#397b75', hair: '#35243a', approach: { x: 1210, y: 574 },
    lines: [
      '师父说，等我赢了他，那支白蜡木球杆就归我。今晚我已经赢了两局，他刚宣布改成七局四胜。',
      '小时候我妈带我去克鲁斯堡看球。回家她把六只茶杯往餐桌上一摆，说，咱家也有球台了。',
    ],
  },
  {
    name: 'Alf Brooks', role: '球杆匠', action: 'toast',
    x: 1523, y: 622, vest: '#275035', hair: '#834126', left: true, approach: { x: 1515, y: 452 },
    lines: [
      '看见球桌边那两支杆了吗？浅色那支是给 Millie 的。她的名字我都刻好了，别告诉她。',
      '七局四胜？我当然记得原先说好三局两胜。她下周就去打联赛了，我想多跟她打几局。',
    ],
  },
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
