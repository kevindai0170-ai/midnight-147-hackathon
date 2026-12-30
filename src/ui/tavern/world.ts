export interface Point { x: number; y: number }
export const width = 1672;
export const height = 941;
export const entrance = { x: 836, y: 850 };

export interface Resident extends Point {
  name: string;
  role: string;
  lines: [string, ...string[]];
  style?: 'ponytail' | 'bob' | 'waves' | 'bun' | 'braid';
  action: 'polish' | 'repair' | 'hat' | 'toast' | 'read' | 'talk' | 'think' | 'drum' | 'chalk' | 'tea' | 'clap';
  rearSeat?: 'chair' | 'bench';
  destination?: 'match' | 'shop' | 'training';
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
    lines: ['试试新调的酒——The Break-off?'],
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
    name: 'Frank Mercer', role: '老板', action: 'hat', destination:'training',
    x: 108, y: 518, vest: '#84273a', hair: '#352022', approach: { x: 117, y: 585 },
    lines: [
      '打到最后，手还得稳。想练练身手，还是把不顺手的牌交给我？',
      '头一回赢下对手，他那套牌就归你了。牌多了难抽到想要的，我能帮你挑几张出去。',
      '我许过诺，谁在这儿打出一杆 147，就能在招牌背面签名。梯子买了十二年，还是新的。',
      '每年克鲁斯堡一开赛，店里就多了二十位世界冠军。等我把球摆好，他们又都忙着喝茶了。',
    ],
  },
  {
    name: 'Jack Ellis', role: '谢菲联球迷', action: 'toast', rearSeat: 'chair',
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
    name: 'Leo Marshall', role: '乐队主唱', action: 'tea', rearSeat: 'bench',
    x: 693, y: 207, vest: '#355a83', hair: '#69341d', left: true, approach: { x: 690, y: 337 },
    lines: [
      '那天翻唱 Pulp，我嗓子哑了。Nora 说没人发现。第二天酒馆就贴了张告示，招主唱。',
      '这杯茶是 Beth 泡的，蜂蜜、柠檬，还有一张写着“今晚别唱”的小纸条。',
    ],
  },
  {
    name: 'Priya Patel', role: '贝斯手', action: 'talk', style: 'braid', rearSeat: 'bench',
    x: 749, y: 207, vest: '#bb7132', hair: '#302031', approach: { x: 752, y: 337 },
    lines: [
      '我们四个有个规矩，谁排练迟到谁请一轮。鼓手连着三周准时了，真叫人失望。',
      '隔壁桌问我贝斯到底有什么用。我停了两小节，他们的脚也跟着停了。',
    ],
  },
  {
    name: 'Ruth Miller', role: '剧院裁缝', action: 'tea', style: 'bun', rearSeat: 'bench',
    x: 1036, y: 454, vest: '#30646b', hair: '#a6a2ab', approach: { x: 1036, y: 567 },
    lines: [
      'Ivy 让我把制服口袋缝浅点。她说世锦赛一结束，能从里头掏出半斤薄荷糖纸。',
      '有位选手临上场才发现马甲掉了颗扣子。我给他缝好了，他倒问我能不能把手也缝稳点。',
    ],
  },
  {
    name: 'Owen Briggs', role: '灯光师', action: 'talk',
    x: 1096, y: 505, vest: '#85562a', hair: '#241e25', left: true, approach: { x: 1102, y: 575 },
    lines: [
      '有人问克鲁斯堡哪盏灯最贵。大概是观众席上那块忘了调暗的手机屏幕，能换来全场的白眼。',
      '今晚值班的同事给我留了座。看见这张台没有？灯打得好，连粉印都像颗白球。',
    ],
  },
  {
    name: 'Daisy Foster', role: '联赛领队', action: 'clap', style: 'ponytail', rearSeat: 'bench',
    x: 1265, y: 454, vest: '#9a3847', hair: '#a94b2e', approach: { x: 1264, y: 572 },
    lines: [
      '我妹妹连赢两局，Alf 又把赛制改了。我正等着看他输到第几局才肯说实话。',
      '我给 Millie 报名时写了“稳重”。她看完没说话，转头选了张最难的长台来开局。',
    ],
  },
  {
    name: 'Ted Lawson', role: '钢厂老工友', action: 'tea',
    x: 1436, y: 505, vest: '#35516c', hair: '#bcb5a1', approach: { x: 1440, y: 573 },
    lines: [
      'Stan 说这桌离暖气近。你伸手摸摸，热的是他那壶茶。',
      '以前厂里夜班散得晚，老板会给我们留盏灯。现在换我俩等他打烊，送他回家。',
    ],
  },
  {
    name: 'Ada Finch', role: '报社校对', action: 'talk', style: 'bob', rearSeat: 'bench',
    x: 1036, y: 670, vest: '#5f4890', hair: '#38212c', approach: { x: 1024, y: 794 },
    lines: [
      'Evelyn 的稿子里写着“一杆一百七十四分”。我把数字调了个个儿，她倒说原来那个更能卖报。',
      '编辑终于发现自己的德比预测少了一半。好在删掉的那半，正是他猜错的比分。',
    ],
  },
  {
    name: 'Finn Doyle', role: '客队门将', action: 'toast',
    x: 1205, y: 720, vest: '#317643', hair: '#b06537', approach: { x: 1190, y: 791 },
    lines: [
      '今晚扑了两个点球，进门却没接住老板扔来的那包薯片。别跟我们教练说。',
      '我喜欢看斯诺克。球进袋的时候，全场鼓掌，我也终于能跟着拍手了。',
    ],
  },
  {
    name: 'Maya Khan', role: '五人制队长', action: 'clap', style: 'braid', rearSeat: 'bench',
    x: 1265, y: 670, vest: '#195d89', hair: '#30232b', approach: { x: 1264, y: 789 },
    lines: [
      'Finn 说自己扑了两个点球。你问问他，第二个是不是他自己绊人送的？',
      '我们队训练费涨了，我提议改练斯诺克。至少这儿的草皮不会积水。',
    ],
  },
  {
    name: 'Kit Wilson', role: '球场解说员', action: 'talk',
    x: 1325, y: 720, vest: '#924238', hair: '#593524', left: true, approach: { x: 1335, y: 790 },
    lines: [
      '解说足球可以喊到破音。头一回解说斯诺克，我低声说了句“好球”，隔壁台都回头了。',
      '点球那会儿我喊得太响，把耳机震掉了。等戴回去，导播已经在播天气了。',
    ],
  },
  {
    name: 'Holly Fox', role: '独立厂牌主理人', action: 'tea', style: 'waves',
    x: 1556, y: 720, vest: '#334d86', hair: '#d18845', left: true, approach: { x: 1555, y: 788 },
    lines: [
      'Grace 拍的这张照片正好拿来做封面。只要把酒保手里的半份炸鱼薯条裁掉。',
      '首批黑胶压了五百张，乐队买走四张。我妈买了十二张，还问我什么时候能上班。',
    ],
  },
  {
    name: 'Edie Wood', role: '酒馆联赛裁判', action: 'think', style: 'bun',
    x: 604, y: 450, vest: '#34455e', hair: '#9b6442', approach: { x: 535, y: 461 },
    lines: [
      '大家都说这张圆桌坐得舒服。其实是因为从这儿看过去，刚好能瞧见谁偷偷挪了白球。',
      '每次有人问我手套怎么洗得这么白，我都说是职业秘密。秘密就是我带了三副。',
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

export const owner = residents.find(n=>n.destination==='training')!;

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

export interface Seat extends Point {
  facing: 'left' | 'right' | 'up' | 'down';
  kind: 'stool' | 'chair' | 'bench';
  approach: Point;
}
export type Interaction = Resident | Seat;

// The cushion is the drawing anchor. Only the approach point is walkable.
// Occupied chairs use the same artwork, but their interaction belongs to the guest.
const chairs: Seat[] = [
  {x:183,y:507,approach:{x:181,y:553},facing:'right',kind:'chair'},
  {x:694,y:395,approach:{x:750,y:390},facing:'left',kind:'chair'},
  {x:695,y:466,approach:{x:742,y:477},facing:'left',kind:'chair'},
  {x:461,y:591,approach:{x:464,y:637},facing:'left',kind:'chair'},
  {x:587,y:620,approach:{x:581,y:570},facing:'down',kind:'chair'},
  {x:537,y:682,approach:{x:520,y:727},facing:'right',kind:'chair'},
  {x:638,y:671,approach:{x:689,y:668},facing:'left',kind:'chair'},
  {x:267,y:715,approach:{x:262,y:666},facing:'right',kind:'chair'},
  {x:346,y:758,approach:{x:397,y:761},facing:'left',kind:'chair'},
  {x:605,y:816,approach:{x:552,y:822},facing:'right',kind:'chair'},
  {x:680,y:763,approach:{x:700,y:719},facing:'left',kind:'chair'},
];
export const emptySeats: Seat[] = [
  ...chairs,
  ...[113,175,236,297,357,417].map((x):Seat=>({
    x,y:292,kind:'stool',facing:'up',approach:{x,y:346},
  })),
  ...[148,194,240].map((y):Seat=>({
    x:494,y,kind:'stool',facing:'left',approach:{x:548,y:y+6},
  })),
  ...[460,675].map((y):Seat=>({
    x:1497,y:y-24,kind:'bench',facing:'down',approach:{x:1497,y:y+117},
  })),
];

// Group guests once from the same table centres used by the room artwork.
// Each table keeps its own rhythm. The next guest answers the current speaker.
const parties = new Map<Resident, Resident[]>();
for (const [x, y] of [...roundTables, ...booths]) {
  const group = residents.filter(n => Math.abs(n.x - x) < 93 && Math.abs(n.y - y) < 60);
  if (group.length > 1) {
    for (const guest of group) parties.set(guest, group);
  }
}

export function conversation(guest: Resident, seconds: number) {
  const group = parties.get(guest);
  if (!group) return;
  const anchor = group[0].x;
  const turn = (seconds + anchor * 0.07) / (2.6 + anchor % 11 * 0.09);
  const index = Math.floor(turn) % group.length;
  const speaking = group[index] === guest;
  const focus = speaking ? group[(index + 1) % group.length] : group[index];
  return { speaking, focus, progress: turn % 1 };
}

// Footprint includes clearance for the player's shoes, with gaps between seats.
const solids = [
  [0, 0, 486, 340], [468, 0, 530, 287], // counter and stools
  [578, 0, 968, 304], // upper booth and jukebox
  [snooker.left - 23, snooker.top + 12, snooker.right + 60, snooker.bottom + 7],
  [1564, 0, 1650, 205], [67, 475, 151, 535], // plant and owner
  [0, 609, 204, 872], [0, 776, 264, 872], // cue rack and workshop
  ...boothRows.map(([x, y]) => [x - 125, y - 67, x + 125, y + 83]),
  [672, 838, 777, 900], [894, 838, 998, 900], [1551, 830, 1650, 900],
  ...roundTables.map(([x, y]) => [x - 53, y - 4, x + 53, y + 68]),
  ...roundSeats.map(([x, y]) => [x - 37, y - 21, x + 37, y + 34]),
];

export function walkable(x: number, y: number) {
  return x >= 76 && x <= 1595 && y >= 147 && y <= 870 &&
    !solids.some(([l, t, r, b]) => x >= l && x <= r && y >= t && y <= b);
}

// Prefer the closest face where the hit areas of adjoining seats overlap.
export function guestAt(x: number, y: number) {
  let selected: Resident | undefined;
  let best = Infinity;
  for (const npc of residents) {
    const dx = x - npc.x;
    const dy = y - npc.y;
    if (Math.abs(dx) > 40 || dy < (npc===owner ? -106 : npc.destination ? -78 : -94) || dy > 8) continue;
    const distance = Math.hypot(dx, dy + (npc.action === 'hat' ? 74 : 51));
    if (distance < best) {
      selected = npc;
      best = distance;
    }
  }
  return selected;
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

export function targetAt(x:number,y:number):Interaction|undefined {
  const seat=emptySeats.find(s=>Math.abs(s.x-x)<=22 && y>=s.y-18 && y<=s.y+23);
  const npc=guestAt(x,y);
  if (!npc || !seat) return seat ?? npc;
  // A patron's face can overlap the next chair in the isometric artwork.
  return Math.hypot(x-npc.x,y-npc.y+51)<=Math.hypot(x-seat.x,y-seat.y) ? npc : seat;
}

export function interaction(p:Point):Interaction|undefined {
  const npc=nearby(p);
  let target:Interaction|undefined=npc;
  let closest=npc ? Math.hypot(npc.approach.x-p.x,npc.approach.y-p.y) : Infinity;
  if (npc && !npc.destination) closest=Math.min(closest,Math.hypot(npc.x-p.x,npc.y-p.y));
  for (const seat of emptySeats) {
    const d=Math.hypot(p.x-seat.approach.x,p.y-seat.approach.y);
    const distance=seat.kind==='chair'?Math.min(d+16,Math.hypot(p.x-seat.x,p.y-seat.y)):d;
    if (distance<closest && distance<=(seat.kind==='stool'?32:68)) {
      target=seat;
      closest=distance;
    }
  }
  return target;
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
        // The first grid point can be rounded across a furniture corner.
        if (current===start && (!walkable(from.x,y+dy) || !walkable(x+dx,from.y))) continue;
        previous.set(next, current);
        queue.push(next);
      }
    }
  }
  const path: Point[] = [];
  for (let i = end; i !== start; i = previous.get(i)!) path.push(point(i));
  return path.reverse();
}
