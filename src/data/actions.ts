export const colors = {
  红: [5,'开启接彩'], 黄: [10,'护盾 +8'], 绿: [15,'生命 +6'], 棕: [20,'敌攻 −6'],
  蓝: [25,'下次进攻 +10'], 粉: [30,'穿盾 +8'], 黑: [35,'伤害 +10'],
  防守: [0,''], 巧粉: [0,''],
} as const;

type Bonus = Partial<Record<'hit'|'guard'|'heal'|'draw'|'focus'|'ap'|'next'|'reduce'|'pierce'|'strip', number>>;
export interface Action extends Bonus {
  name:string;
  type:keyof typeof colors;
  cost:number;
  style:string;
}

function card(name:string, type:Action['type'], cost:number, style:string, bonus:Bonus):Action {
  return { name,type,cost,style,...bonus };
}

export const cards = [
  card('稳健推红','红',1,'同袋',{focus:8}),
  card('轻推走位','红',1,'轻推',{focus:10,next:6}),
  card('长台狙击','红',2,'长台',{hit:24}),
  card('大力破阵','红',2,'高杆',{strip:10,hit:12,draw:1}),
  card('借库翻袋','红',1,'翻袋',{hit:6,focus:12}),
  card('极薄切球','红',1,'轻推',{draw:1,hit:3}),
  card('定杆控白','红',1,'同袋',{guard:5,next:5}),
  card('双库折返','红',2,'翻袋',{hit:14,guard:9}),
  card('低杆探路','红',1,'低杆',{next:12}),
  card('贴岸追红','红',1,'高杆',{hit:10}),
  card('远端偷袭','红',1,'长台',{pierce:9}),
  card('袋口捡漏','红',0,'轻推',{}),
  card('黄球筑垒','黄',1,'同袋',{guard:8}),
  card('擦边入黄','黄',0,'轻推',{}),
  card('绿茵回春','绿',1,'低杆',{heal:4}),
  card('绿球绕库','绿',1,'翻袋',{draw:1}),
  card('棕球藏白','棕',1,'轻推',{guard:6}),
  card('截断线路','棕',1,'长台',{reduce:5}),
  card('蓝球蓄势','蓝',1,'高杆',{draw:1}),
  card('低杆回拉','蓝',1,'低杆',{next:10}),
  card('粉球穿心','粉',2,'长台',{pierce:15}),
  card('中袋点粉','粉',1,'同袋',{focus:6}),
  card('黑球重炮','黑',2,'高杆',{hit:20}),
  card('反角收黑','黑',2,'翻袋',{ap:1}),
  card('贴袋追黑','黑',2,'同袋',{draw:2}),
  card('黑球回旋','黑',2,'低杆',{heal:6}),
  card('薄擦回顶库','防守',1,'安全球',{guard:10,focus:6}),
  card('贴库死球','防守',1,'斯诺克',{guard:8,reduce:6}),
  card('彩球藏白','防守',1,'斯诺克',{reduce:10,draw:1}),
  card('沉着架杆','防守',0,'安全球',{guard:5}),
  card('封锁底袋','防守',2,'安全球',{guard:20,next:14}),
  card('冷静擦粉','巧粉',0,'补给',{focus:15,draw:1}),
  card('琥珀巧粉','巧粉',0,'补给',{guard:8}),
  card('蓝焰巧粉','巧粉',0,'蓄势',{next:15}),
  card('午夜加速','巧粉',0,'补给',{ap:1,draw:1}),
  card('破甲砂粉','巧粉',0,'蓄势',{strip:15,focus:8}),
];

const labels = { hit:'伤害',guard:'护盾',heal:'生命',draw:'抽牌',focus:'专注',ap:'精力',next:'下次进攻',reduce:'敌攻',pierce:'穿盾',strip:'削盾' };
export function describe(c:Action) {
  const [base,effect] = colors[c.type];
  const parts = [base && ('基础伤害 '+base),effect];
  for (const key of Object.keys(labels) as (keyof Bonus)[]) {
    const amount = c[key];
    if (!amount) continue;
    const sign = key==='reduce'?' −':' +';
    const prefix = labels[key]+sign;
    if (effect.startsWith(prefix)) parts[1]=prefix+(Number(effect.slice(prefix.length))+amount);
    else parts.push(prefix+amount);
  }
  return parts.filter(Boolean).join(' · ');
}
