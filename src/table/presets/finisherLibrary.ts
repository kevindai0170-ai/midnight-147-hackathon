import type {
  BallColor,
  FinisherDifficultyTier,
  FinisherLayoutId,
} from '../../shared/types';
import {
  BALL_RADIUS,
  OFFICIAL_COLOR_SPOTS,
  PLAY_AREA,
  normToWorld,
} from '../physics/constants';
import type { InitialBallSpec } from './breakBranches';
import type { CameraMode3D } from '../render3d/SnookerTable3D';

export interface FinisherDifficultyMeta {
  tier: FinisherDifficultyTier;
  label: string;
  stars: 1 | 2 | 3 | 4;
  starText: string;
  accentHex: string;
  badgeClass: string;
}

export const FINISHER_DIFFICULTY_META: Record<
  FinisherDifficultyTier,
  FinisherDifficultyMeta
> = {
  easy: {
    tier: 'easy',
    label: '简单',
    stars: 1,
    starText: '★☆☆☆',
    accentHex: '#34D399',
    badgeClass: 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300',
  },
  medium: {
    tier: 'medium',
    label: '中等',
    stars: 2,
    starText: '★★☆☆',
    accentHex: '#38BDF8',
    badgeClass: 'border-sky-400/50 bg-sky-500/15 text-sky-300',
  },
  hard: {
    tier: 'hard',
    label: '困难',
    stars: 3,
    starText: '★★★☆',
    accentHex: '#F59E0B',
    badgeClass: 'border-amber-400/50 bg-amber-500/15 text-amber-300',
  },
  master: {
    tier: 'master',
    label: '大师',
    stars: 4,
    starText: '★★★★',
    accentHex: '#F43F5E',
    badgeClass: 'border-rose-400/55 bg-rose-500/15 text-rose-300',
  },
};

export interface FinisherLayoutPreset {
  id: FinisherLayoutId;
  /** 球型库序号（1~10） */
  index: number;
  /** 球型名称 */
  name: string;
  /** 难度分级 */
  difficulty: FinisherDifficultyTier;
  /** 技术类型短标签 */
  categoryTag: string;
  /** 本球型合法目标球（红球或清台争黑的黑球） */
  ballOn: BallColor;
  /** 战术提示与进攻思路 */
  hintText: string;
  /** 袋口判定倍率 */
  pocketAssist: number;
  /** 推荐默认力度（玩家仍可自由调节） */
  defaultPowerPercent: number;
  /** 推荐默认 3D 机位 */
  recommendedCamera: CameraMode3D;
  /** 是否在玩家手动开启瞄准辅助线时显示一库反弹参考线 */
  showCushionBounce: boolean;
  /** 初始架杆相对目标方向的偏移角度（度），确保玩家必须真实瞄准而非盲按空格进袋 */
  initialAimOffsetDeg: number;
  /** 若为绕库解球型，初始指向的库边参考归一化点 */
  initialAimPointNorm?: { x: number; y: number };
  /** 白球归一化坐标 */
  cueBallNorm: { x: number; y: number };
  /** 台面红球归一化坐标（争黑局为空数组） */
  redsNorm: Array<{ id: string; x: number; y: number }>;
  /** 台面存在的彩球（有红球时默认全部 6 彩，清台争黑局仅留黑球） */
  includeColors?: Array<Exclude<BallColor, 'red'>>;
  /** 相对官方置球点的彩球位置覆盖（模拟中盘/残局碰散后的真实球局） */
  colorOverrides?: Partial<
    Record<Exclude<BallColor, 'red'>, { x: number; y: number }>
  >;
}

const ALL_SIX_COLORS: Array<Exclude<BallColor, 'red'>> = [
  'green',
  'brown',
  'yellow',
  'blue',
  'pink',
  'black',
];

/**
 * 午夜 147 — 一杆致胜球型库（共 10 种经过刚体物理验证的斯诺克决胜球型）
 *
 * 难度梯度覆盖：
 * - 简单（2 种）：黄金机会球、中袋斜切
 * - 中等（2 种）：穿花绕彩、跨台长狙
 * - 困难（3 种）：刀锋极薄、贴库长台、双红借球（Plant）
 * - 大师（3 种）：绝命一库翻袋（Bank）、绕库绝杀（斯诺克一库解进）、争黑决胜（Final Black）
 */
export const FINISHER_LAYOUT_LIBRARY: Record<
  FinisherLayoutId,
  FinisherLayoutPreset
> = {
  // 1. 简单 · 近袋机会直球
  fin_straight_corner: {
    id: 'fin_straight_corner',
    index: 1,
    name: '黄金机会球',
    difficulty: 'easy',
    categoryTag: '近袋直攻',
    ballOn: 'red',
    hintText: '近袋大好机会！微调角度稳推右上底袋，一杆终结对局。',
    pocketAssist: 1.4,
    defaultPowerPercent: 48,
    recommendedCamera: 'cue_3d',
    showCushionBounce: false,
    initialAimOffsetDeg: 6,
    cueBallNorm: { x: 0.75, y: 0.25 },
    redsNorm: [{ id: 'red_1', x: 0.88, y: 0.13 }],
  },

  // 2. 简单 · 中袋斜切
  fin_middle_cut: {
    id: 'fin_middle_cut',
    index: 2,
    name: '中袋斜切',
    difficulty: 'easy',
    categoryTag: '中袋切球',
    ballOn: 'red',
    hintText: '经典中台机会红球，适中力度切进上中袋即可致胜。',
    pocketAssist: 1.28,
    defaultPowerPercent: 48,
    recommendedCamera: 'cue_3d',
    showCushionBounce: false,
    initialAimOffsetDeg: -7,
    cueBallNorm: { x: 0.43, y: 0.4 },
    redsNorm: [{ id: 'red_1', x: 0.48, y: 0.19 }],
  },

  // 3. 中等 · 彩球夹缝穿球
  fin_thread_colors: {
    id: 'fin_thread_colors',
    index: 3,
    name: '穿花绕彩',
    difficulty: 'medium',
    categoryTag: '窄缝穿球',
    ballOn: 'red',
    hintText: '蓝球与粉球卡住进攻通道！须精准穿过两颗彩球夹缝攻右上底袋，微偏即犯规。',
    pocketAssist: 1.18,
    defaultPowerPercent: 58,
    recommendedCamera: 'cue_3d',
    showCushionBounce: false,
    initialAimOffsetDeg: 5,
    cueBallNorm: { x: 0.5, y: 0.44 },
    redsNorm: [{ id: 'red_1', x: 0.87, y: 0.14 }],
    colorOverrides: {
      blue: { x: 0.65, y: 0.39 },
      pink: { x: 0.67, y: 0.21 },
    },
  },

  // 4. 中等 · 全台跨区长台
  fin_long_diagonal: {
    id: 'fin_long_diagonal',
    index: 4,
    name: '跨台长狙',
    difficulty: 'medium',
    categoryTag: '超长台',
    ballOn: 'red',
    hintText: '横跨大半张 12 英尺斯诺克台的超远长台！保持沉稳力度直狙右上底袋。',
    pocketAssist: 1.16,
    defaultPowerPercent: 74,
    recommendedCamera: 'cue_3d',
    showCushionBounce: false,
    initialAimOffsetDeg: -4,
    cueBallNorm: { x: 0.2, y: 0.26 },
    redsNorm: [{ id: 'red_1', x: 0.89, y: 0.11 }],
  },

  // 5. 困难 · 52° 大角度刀锋薄切
  fin_razor_thin_cut: {
    id: 'fin_razor_thin_cut',
    index: 5,
    name: '刀锋极薄',
    difficulty: 'hard',
    categoryTag: '大角度薄切',
    ballOn: 'red',
    hintText: '超过 50° 的极限薄球！需轻薄擦过红球外缘切进右上底袋，厚一分即偏。',
    pocketAssist: 1.08,
    defaultPowerPercent: 52,
    recommendedCamera: 'cue_3d',
    showCushionBounce: false,
    initialAimOffsetDeg: -8,
    cueBallNorm: { x: 0.67, y: 0.12 },
    redsNorm: [{ id: 'red_1', x: 0.85, y: 0.2 }],
  },

  // 6. 困难 · 贴库高难长台
  fin_rail_hugger: {
    id: 'fin_rail_hugger',
    index: 6,
    name: '贴库长台',
    difficulty: 'hard',
    categoryTag: '贴库死球',
    ballOn: 'red',
    hintText: '红球紧贴上库边！瞄偏上会先碰库变线，瞄偏下会打厚弹袋角，务必贴边精准切入。',
    pocketAssist: 1.08,
    defaultPowerPercent: 62,
    recommendedCamera: 'cue_3d',
    showCushionBounce: false,
    initialAimOffsetDeg: 5,
    cueBallNorm: { x: 0.52, y: 0.1 },
    redsNorm: [{ id: 'red_1', x: 0.84, y: 0.025 }],
  },

  // 7. 困难 · 双红传球进袋（Plant）
  fin_red_plant: {
    id: 'fin_red_plant',
    index: 7,
    name: '双红借球',
    difficulty: 'hard',
    categoryTag: '传球进袋',
    ballOn: 'red',
    hintText: '袋口红球被前红挡住！找准传球切角击打前红，借力将后一颗红球送进右上底袋。',
    pocketAssist: 1.16,
    defaultPowerPercent: 62,
    recommendedCamera: 'broadcast_3d',
    showCushionBounce: false,
    initialAimOffsetDeg: 7,
    cueBallNorm: { x: 0.54, y: 0.26 },
    redsNorm: [
      { id: 'red_1', x: 0.76, y: 0.21 },
      { id: 'red_2', x: 0.89, y: 0.11 },
    ],
  },

  // 8. 大师 · 绝命一库翻袋（Bank / Double）
  fin_cushion_bank: {
    id: 'fin_cushion_bank',
    index: 8,
    name: '绝命一库翻袋',
    difficulty: 'master',
    categoryTag: '一库翻袋',
    ballOn: 'red',
    hintText: '全部直攻袋口已被粉球、黄球与极端死角封死！发力击打红球碰下库反弹，翻进上中袋或右上底袋！',
    pocketAssist: 1.28,
    defaultPowerPercent: 78,
    recommendedCamera: 'broadcast_3d',
    showCushionBounce: false,
    initialAimOffsetDeg: -8,
    cueBallNorm: { x: 0.56, y: 0.5 },
    redsNorm: [{ id: 'red_1', x: 0.61, y: 0.78 }],
    colorOverrides: {
      pink: { x: 0.74, y: 0.87 },
      yellow: { x: 0.53, y: 0.9 },
    },
  },

  // 9. 大师 · 被斯诺克一库绕库解进（Kick Pot）
  fin_snooker_kick_pot: {
    id: 'fin_snooker_kick_pot',
    index: 9,
    name: '绕库绝杀',
    difficulty: 'master',
    categoryTag: '一库解进',
    ballOn: 'red',
    hintText: '白球被蓝球完全做死斯诺克！借上库一库反弹绕过蓝球，精准撞击右下红球直接推入右下底袋！',
    pocketAssist: 1.18,
    defaultPowerPercent: 74,
    recommendedCamera: 'broadcast_3d',
    showCushionBounce: true,
    initialAimOffsetDeg: 9,
    initialAimPointNorm: { x: 0.56, y: 0.015 },
    cueBallNorm: { x: 0.4035, y: 0.52 },
    redsNorm: [{ id: 'red_1', x: 0.9517, y: 0.8875 }],
    colorOverrides: {
      blue: { x: 0.5899, y: 0.6449 },
    },
  },

  // 10. 大师 · 争黑决胜（清台独黑长台反切）
  fin_black_decider: {
    id: 'fin_black_decider',
    index: 10,
    name: '争黑决胜',
    difficulty: 'master',
    categoryTag: '终局争黑',
    ballOn: 'black',
    hintText: '全台清光仅余最后 7 分黑球！长台斜切决胜黑球进右上底袋一锤定音，失手犯规将倒扣 7 血！',
    pocketAssist: 1.1,
    defaultPowerPercent: 70,
    recommendedCamera: 'cue_3d',
    showCushionBounce: false,
    initialAimOffsetDeg: 6,
    cueBallNorm: { x: 0.36, y: 0.58 },
    redsNorm: [],
    includeColors: ['black'],
    colorOverrides: {
      black: { x: 0.88, y: 0.18 },
    },
  },
};

export const FINISHER_LAYOUT_LIST: FinisherLayoutPreset[] = (
  Object.values(FINISHER_LAYOUT_LIBRARY) as FinisherLayoutPreset[]
).sort((a, b) => a.index - b.index);

/** 根据球型库定义构建物理世界初始球组 */
export function createBallsFromFinisherLayout(
  layout: FinisherLayoutPreset,
): InitialBallSpec[] {
  const cue = normToWorld(layout.cueBallNorm.x, layout.cueBallNorm.y);
  const list: InitialBallSpec[] = [{ id: 'cue', color: 'cue', x: cue.x, y: cue.y }];

  const colors = layout.includeColors ?? ALL_SIX_COLORS;
  for (const color of colors) {
    const spot = layout.colorOverrides?.[color] ?? OFFICIAL_COLOR_SPOTS[color];
    const pos = normToWorld(spot.x, spot.y);
    list.push({
      id: color,
      color,
      x: pos.x,
      y: pos.y,
      isTarget: layout.ballOn === color,
    });
  }

  for (const r of layout.redsNorm) {
    const pos = normToWorld(r.x, r.y);
    list.push({
      id: r.id,
      color: 'red',
      x: pos.x,
      y: pos.y,
      isTarget: layout.ballOn === 'red',
    });
  }

  return list;
}

/** 计算初始架杆方向（自然朝向击打区域但带合理偏移，杜绝开局盲按空格直接进球） */
export function computeFinisherInitialAimAngle(
  layout: FinisherLayoutPreset,
  balls: InitialBallSpec[],
): number {
  const cue = balls.find((b) => b.color === 'cue');
  if (!cue) return 0;

  const offsetRad = (layout.initialAimOffsetDeg * Math.PI) / 180;

  if (layout.initialAimPointNorm) {
    const aimPt = normToWorld(
      layout.initialAimPointNorm.x,
      layout.initialAimPointNorm.y,
    );
    return Math.atan2(aimPt.y - cue.y, aimPt.x - cue.x) + offsetRad;
  }

  const target = balls.find((b) => b.isTarget);
  if (target) {
    if (layout.showCushionBounce) {
      const mirrorY =
        PLAY_AREA.top + BALL_RADIUS - (target.y - (PLAY_AREA.top + BALL_RADIUS));
      return Math.atan2(mirrorY - cue.y, target.x - cue.x) + offsetRad;
    }
    return Math.atan2(target.y - cue.y, target.x - cue.x) + offsetRad;
  }

  return 0;
}

// ============================================================================
// 无连重随机洗牌袋抽取器（保证每次随机都不与上一把重复，10 把一轮完整覆盖）
// ============================================================================

const shuffleBags = new Map<string, { queue: FinisherLayoutId[]; lastId: FinisherLayoutId | null }>();

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export interface DrawFinisherOptions {
  /** 可选：限定抽取的难度池（默认全库 10 种球型随机抽取） */
  difficultyPool?: FinisherDifficultyTier[];
  /** 可选：排除的球型 ID（防止与刚刚打过的球型重复） */
  excludeIds?: FinisherLayoutId[];
}

/**
 * 从一杆致胜球型库（10 种球型）中随机抽取一套球型。
 * 采用无连重洗牌袋算法：确保相邻两次不会抽到完全一样的球型，且各种难度都会均衡出现。
 */
export function drawRandomFinisherLayout(
  options?: DrawFinisherOptions,
): FinisherLayoutPreset {
  const poolTiers = options?.difficultyPool?.length
    ? [...new Set(options.difficultyPool)].sort()
    : (['easy', 'medium', 'hard', 'master'] as FinisherDifficultyTier[]);

  const poolKey = poolTiers.join(',');
  const candidates = FINISHER_LAYOUT_LIST.filter((item) =>
    poolTiers.includes(item.difficulty),
  ).map((item) => item.id);

  const fallbackPool =
    candidates.length > 0 ? candidates : FINISHER_LAYOUT_LIST.map((x) => x.id);

  let state = shuffleBags.get(poolKey);
  if (!state) {
    state = { queue: [], lastId: null };
    shuffleBags.set(poolKey, state);
  }

  const excluded = new Set<FinisherLayoutId>(options?.excludeIds ?? []);
  if (state.lastId && fallbackPool.length > 1) {
    excluded.add(state.lastId);
  }

  if (state.queue.length === 0) {
    state.queue = shuffleArray(fallbackPool);
    // 防止新洗牌的第一张与上一张撞车
    if (
      state.queue.length > 1 &&
      state.lastId &&
      state.queue[0] === state.lastId
    ) {
      const swapIdx = 1 + Math.floor(Math.random() * (state.queue.length - 1));
      [state.queue[0], state.queue[swapIdx]] = [
        state.queue[swapIdx],
        state.queue[0],
      ];
    }
  }

  // 尽量跳过显式排除项
  let pickIdx = state.queue.findIndex((id) => !excluded.has(id));
  if (pickIdx === -1) {
    pickIdx = 0;
  }

  const [pickedId] = state.queue.splice(pickIdx, 1);
  state.lastId = pickedId;
  return FINISHER_LAYOUT_LIBRARY[pickedId];
}
