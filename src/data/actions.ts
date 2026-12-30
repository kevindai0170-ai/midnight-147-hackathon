export type Bonus = Partial<Record<
  'hit' | 'guard' | 'heal' | 'draw' | 'focus' | 'ap' | 'next' | 'reduce' | 'pierce' | 'strip' | 'pay',
  number
>>;

// The face, inspection view and battle engine all use the same ball effects.
export const colors = {
  红: [5, {}], 黄: [10, {guard:8}], 绿: [15, {heal:6}], 棕: [20, {reduce:6}],
  蓝: [25, {next:10}], 粉: [30, {pierce:8}], 黑: [35, {hit:10}],
  防守: [0, {}], 巧粉: [0, {}],
} as const;

const rules = {
  weave:'已有 2 连击则抽 1 张', galaxy:'每已有 1 连击追加 6 点攻击',
  dawn: '已有 2 连击则返 1 行动点并获得 8 专注',
  roar: '已有 2 连击则共恢复 2 行动点并抽 1 张牌',
  cannon: '本轮此前打过低杆，追加 12 点攻击',
  opener: '本轮首杆穿盾 8 点',
  streak: '已有 2 连击则返 1 行动点',
  curtain: '出牌前有护盾则额外获得 6 点护盾',
  shield: '追加当前护盾一半的攻击，向下取整',
  rescue: '生命 ≤ 30 时多回复 10 点',
  wave: '已有 3 连击抽 2 张',
  trap: '本回合进过彩球则敌攻减 10',
};

export interface Action {
  id: number;
  name: string;
  type: keyof typeof colors;
  cost: 1 | 2 | 3;
  style: string;
  bonus: Bonus;
  tip: string;
  rule?: keyof typeof rules;
}

function card(id:number, name:string, type:Action['type'], cost:Action['cost'], style:string, bonus:Bonus,
              tip:string, rule?:Action['rule']):Action {
  return {id,name,type,cost,style,bonus,tip,rule};
}

// The stable number also locates the illustration in the atlas.
export const cards = [
  card(1,'稳健推红','红',1,'同袋',{focus:8},'白球沿直线跟进。专注接近 30 且行动点充足时用它起手，随后凝神补一张牌。'),
  card(2,'轻推走位','红',1,'轻推',{focus:10,next:6},'把白球送到彩球身后。这杆留下的加成能与蓝球或巧粉叠加，换手后消失。'),
  card(3,'长台狙击','红',2,'长台',{hit:24},'瞄准远端红球。固定追加攻击不受连击放大，首杆就能打出高伤。'),
  card(4,'大力破阵','红',2,'高杆',{strip:10,hit:12,draw:1},'撞散红球堆，先削盾再结算伤害。对手叠盾后用这杆破局，顺便补一张手牌。'),
  card(5,'借库翻袋','红',1,'翻袋',{hit:6,focus:12},'让红球撞库折向袋口。配合折光前节能多攒专注，更快发动凝神。'),
  card(6,'极薄切球','红',1,'轻推',{draw:1,hit:3},'只擦过红球边缘。缺彩球时用它试抽一张，手里的牌数保持不变。'),
  card(7,'定杆控白','红',1,'同袋',{guard:5,next:5},'白球撞红后停在原地。既能挡下部分反击，又能给同回合下一杆加伤。'),
  card(8,'双库折返','红',2,'翻袋',{hit:14,guard:9},'红球连撞两库再落袋。获得的盾足够让铁壁后把在下一杆生效。'),
  card(9,'低杆探路','红',1,'低杆',{next:12},'拉回白球给彩球让路。保留行动点接一张彩球，才能在换手前用掉加成。'),
  card(10,'贴岸追红','红',1,'高杆',{hit:10},'贴着库边推进。只花一点行动点就能追红，手中有高费黑球时尤其合适。'),
  card(11,'远端偷袭','红',1,'长台',{pierce:9},'从长台打穿防线。穿盾攻击跳过护盾，普通攻击先抵扣护盾。'),
  card(12,'袋口捡漏','红',1,'轻推',{},'轻轻送进悬在袋口的红球。只剩 1 点行动点时也能进球，为下一回合留下彩球。'),
  card(13,'黄球筑垒','黄',1,'同袋',{guard:8},'黄球自带的盾和这张牌的额外盾可以叠加。换手前用它抵挡本轮反击。'),
  card(14,'擦边入黄','黄',1,'轻推',{},'沿袋角轻擦入黄。花 1 点行动点拿盾并续上连击，让下一杆能再打红球。'),
  card(15,'绿茵回春','绿',1,'低杆',{heal:4},'将绿球送入底袋，拉回白球。生命低时再用，超出生命上限的回复不会保留。'),
  card(16,'绿球绕库','绿',1,'翻袋',{draw:1},'绕库进绿，回复生命并补牌。双轨前节可让本回合第一次翻袋更省行动点。'),
  card(17,'棕球藏白','棕',1,'轻推',{guard:6},'让白球停在棕球身后。先削弱这次反击，再让护盾吸收余下伤害。'),
  card(18,'截断线路','棕',2,'长台',{reduce:5},'长台拦住对手的线路。敌攻最低降至 0，超过本轮攻击的减伤不会带入下一轮。'),
  card(19,'蓝球蓄势','蓝',2,'高杆',{draw:1},'借蓝球给下一张进攻牌加伤。留好行动点，抽到红球就能接上，防守或擦粉不会消耗加成。'),
  card(20,'低杆回拉','蓝',2,'低杆',{next:10},'蓝球的加成与回拉加成同时留给下一杆。回声皮头还能再触发一次蓝球效果。'),
  card(21,'粉球穿心','粉',3,'长台',{pierce:15},'长台穿过护盾。对方生命已经很低时，即使有厚盾也挡不住穿盾伤害。'),
  card(22,'中袋点粉','粉',2,'同袋',{focus:6},'将粉球点进中袋。接在同袋红球后，能触发接球手套的额外抽牌和专注。'),
  card(23,'黑球重炮','黑',3,'高杆',{hit:20},'以高杆全力打黑。先用低费进球垫高连击，再让倍率放大黑球的基础攻击。'),
  card(24,'反角收黑','黑',2,'翻袋',{ap:1},'借库反角入黑。先支付完整费用才会返还行动点，出牌前要留够两点。'),
  card(25,'贴袋追黑','黑',3,'同袋',{draw:2},'用黑球追进同一袋口。手牌快耗尽时用这杆补牌，留点行动点继续追红。'),
  card(26,'黑球回旋','黑',2,'低杆',{heal:6},'低杆收黑后白球回旋。适合需要保住生命，又不想放弃高伤害的回合。'),
  card(27,'薄擦回顶库','防守',1,'安全球',{guard:10,focus:6},'让白球退回顶库。用护盾扛住反击，攒下的专注下一回合仍在。'),
  card(28,'贴库死球','防守',1,'斯诺克',{guard:8,reduce:6},'把白球锁在库边。敌攻和护盾分开结算，剩余护盾在反击后清空。'),
  card(29,'彩球藏白','防守',1,'斯诺克',{reduce:10,draw:1},'借彩球遮住白球。手里缺合适球色时可以边减伤边找下一杆。'),
  card(30,'沉着架杆','防守',1,'安全球',{guard:5},'先稳住架杆。最后 1 点行动点可用来补盾，抵挡这轮反击。'),
  card(31,'封锁底袋','防守',2,'安全球',{guard:20,next:14},'封住底袋后伺机反攻。尽早打出并留行动点进攻，换手时未用的加伤会消失。'),
  card(32,'冷静擦粉','巧粉',1,'补给',{focus:15,draw:1},'缓一口气再擦粉。攒满 30 专注，趁还能出牌时凝神补点并再抽一张。'),
  card(33,'琥珀巧粉','巧粉',1,'补给',{guard:8},'让琥珀粉末凝成护盾。先擦粉再进攻，可立刻触发铁壁后把。'),
  card(34,'蓝焰巧粉','巧粉',1,'蓄势',{next:15},'让蓝焰附在皮头上。加成只作用于本回合下一次进攻，先防守也能保留。'),
  card(35,'午夜加速','巧粉',1,'补给',{ap:2,draw:1},'赶在换手前抢出一杆。先花 1 点再恢复 2 点，预留空位能拿满收益。'),
  card(36,'破甲砂粉','巧粉',1,'蓄势',{strip:15,focus:8},'用粗砂磨掉护盾。削盾不会直接伤害生命，适合在进攻之前打出。'),
  card(37,'连环追红','红',1,'同袋',{hit:5},'追着上一组红彩入袋。先付费再返还，至少要有一点行动点才能打出。','streak'),
  card(38,'借盾冲阵','红',1,'高杆',{},'借已有护盾的力量撞击红球。计算出牌前的护盾，不消耗盾，也不计本杆新得的盾。','shield'),
  card(39,'绝境回春','绿',1,'轻推',{},'生命不高于 30 时补上额外回复。先判断当前生命，再结算绿球的治疗。','rescue'),
  card(40,'乘浪追蓝','蓝',2,'翻袋',{},'把蓝球留到本回合第四次或更晚的进球，抽到的牌可以接着享受连击。','wave'),
  card(41,'反手设局','防守',1,'斯诺克',{guard:6},'本轮先打进任意彩球再设局。上回合的彩球不算，途中擦粉也不会中断。','trap'),
  card(42,'孤注巧粉','巧粉',1,'补给',{pay:8,ap:3,draw:2},'直接付出生命，不消耗护盾。行动点最多恢复到本回合上限，留好余量再使用。'),
];

export function cardKind(c:Action) {
  if (!colors[c.type][0]) return c.type;
  return c.type === '红' ? '红球' : '彩球';
}

export function timing(c:Action) {
  const kind = cardKind(c);
  if (kind === '红球') return '轮到红球';
  if (kind === '彩球') return '接彩 · '+c.type+'球';
  return c.bonus.pay ? '生命 > '+c.bonus.pay : '红彩皆可';
}

export function effects(c:Action, repeat=1):Bonus {
  const total = {...c.bonus};
  const ball:Bonus = colors[c.type][1];
  for (const key of Object.keys(ball) as (keyof Bonus)[]) {
    total[key] = (total[key] ?? 0) + repeat * (ball[key] ?? 0);
  }
  return total;
}

export function phrases(c:Action) {
  const base = colors[c.type][0];
  const b = effects(c);
  const parts = [
    b.pay && '支付 '+b.pay+' 点生命',
    b.strip && '先削去 '+b.strip+' 点敌盾',
    base && '基础攻击 '+base,
    b.hit && '追加 '+b.hit+' 点攻击',
    b.pierce && '穿盾攻击 '+b.pierce,
    b.guard && '获得 '+b.guard+' 点护盾',
    b.reduce && '敌攻减 '+b.reduce,
    b.heal && '回复 '+b.heal+' 点生命',
    b.focus && '获得 '+b.focus+' 点专注',
    b.next && '本回合下次进攻 +'+b.next,
    b.ap && '恢复 '+b.ap+' 点行动点',
    b.draw && '抽 '+b.draw+' 张牌',
  ];
  const summary = parts.filter(Boolean).map((part,i,all) => part+(i===all.length-1?'。':'，'));
  if (c.rule) summary.push(rules[c.rule]+'。');
  return summary;
}

export function describe(c:Action) {
  return phrases(c).join('');
}
