import type {
  BallColor,
  BreakBranchId,
  BreakPowerTier,
  BreakShotResult,
  CueTipCategory,
  DZoneRegion,
} from '../../shared/types';
import {
  BALL_RADIUS,
  BAULK_X,
  D_CENTER_Y,
  D_RADIUS,
  OFFICIAL_COLOR_SPOTS,
  normToWorld,
} from '../physics/constants';

export interface BreakBranchMeta {
  id: BreakBranchId;
  title: string;
  effectSummary: string;
  accentColor: string;
}

export const BREAK_BRANCH_TABLE: Record<BreakBranchId, BreakBranchMeta> = {
  BRK_01: {
    id: 'BRK_01',
    title: 'D上区开球分支',
    effectSummary: '从 D 上区自动开球，按预设轨道展开上区局势',
    accentColor: '#34D399',
  },
  BRK_02: {
    id: 'BRK_02',
    title: 'D下区开球分支',
    effectSummary: '从 D 下区自动开球，按预设轨道展开下区局势',
    accentColor: '#38BDF8',
  },
  BRK_03: {
    id: 'BRK_03',
    title: '左翼加塞控局',
    effectSummary: '开局多抽 1 张牌、+10 专注，桌况【可翻袋角度】',
    accentColor: '#A78BFA',
  },
  BRK_04: {
    id: 'BRK_04',
    title: '右翼薄切偷袭',
    effectSummary: '首张进攻牌技术倍率 +0.50，桌况【长台机会】',
    accentColor: '#E2B857',
  },
  BRK_05: {
    id: 'BRK_05',
    title: '贴球堆斯诺克开局',
    effectSummary: '开局给对手挂 1 层【被斯诺克】并 +6 护盾',
    accentColor: '#34D399',
  },
  BRK_06: {
    id: 'BRK_06',
    title: '常规沉稳开球',
    effectSummary: '开局 +6 护盾、+8 专注',
    accentColor: '#94A3B8',
  },
};

export function classifyTipPoint(tipX: number, tipY: number): CueTipCategory {
  if (tipX !== 0) return 'SIDE_SPIN';
  if (tipY > 0) return 'LOW_SPIN';
  return 'CENTER_TOP';
}

export function classifyPower(powerPercent: number): BreakPowerTier {
  return powerPercent >= 65 ? 'POWER' : 'SOFT_MED';
}

/**
 * 玩家开球仅选择 D 上区或 D 下区，按空格自动开球并进入对应开球分支。
 */
export function resolveBreakBranch(
  dZone: DZoneRegion,
  powerPercent = 72,
  tipX = 0,
  tipY = 0,
): BreakShotResult {
  const normalizedZone: DZoneRegion = dZone === 'D_TOP' ? 'D_TOP' : 'D_BOT';
  const branchId: BreakBranchId = normalizedZone === 'D_TOP' ? 'BRK_01' : 'BRK_02';
  const meta = BREAK_BRANCH_TABLE[branchId];

  return {
    dZone: normalizedZone,
    powerPercent: Math.round(powerPercent),
    powerTier: classifyPower(powerPercent),
    tipX: 0,
    tipY: 0,
    tipCategory: classifyTipPoint(tipX, tipY),
    branchId,
    branchTitle: meta.title,
    summaryText: `${normalizedZone === 'D_TOP' ? 'D上区' : 'D下区'}开球完成`,
  };
}

export interface InitialBallSpec {
  id: string;
  color: BallColor | 'cue';
  x: number;
  y: number;
  isTarget?: boolean;
}

/**
 * 自动开球单球运动路径描述（归一化坐标 0~1）：
 * - delayMs: 撞击球堆后该球起动延迟（模拟波浪式传力，极具物理真实感）
 * - durationMs: 滚动至停稳所需时间
 * - waypoints: 途经折点（可含库边反弹点，标记 railHit: true 时自动播放碰库声与火花）
 * - end: 最终精确落点（1:1 对应设计图球型）
 */
export interface BallBreakTrajectory {
  ballId: string;
  delayMs: number;
  durationMs: number;
  waypoints?: Array<{ x: number; y: number; railHit?: boolean }>;
  end: { x: number; y: number };
}

export interface ScriptedBreakPlan {
  zone: 'D_TOP' | 'D_BOT';
  /** 白球撞击红球堆前的接触目标点（归一化坐标） */
  impactNorm: { x: number; y: number };
  /** 白球从 D 区冲向球堆的时间（ms） */
  approachMs: number;
  /** 撞击后所有运动球（含白球、10 颗红球、微碰黑球）的完整轨迹 */
  trajectories: BallBreakTrajectory[];
}

/**
 * D 下区自动开球完整轨迹规划（满编 15 颗红球 + 6 彩球 + 1 白球 = 22 颗球）
 * 严格按第一张参考图阵型落位（粉球在官方 3/4 点位 0.75，红球核紧贴粉球右侧，外围散落红球、黑球与白球一一对应）
 */
const BREAK_PLAN_D_BOT: ScriptedBreakPlan = {
  zone: 'D_BOT',
  impactNorm: { x: 0.766, y: 0.515 },
  approachMs: 360,
  trajectories: [
    // 白球：撞击红球堆下缘 → 碰底库轻弹 → 停在红球堆下方 (0.785, 0.775)
    {
      ballId: 'cue',
      delayMs: 0,
      durationMs: 1650,
      waypoints: [
        { x: 0.775, y: 0.68 },
        { x: 0.818, y: 0.955, railHit: true },
      ],
      end: { x: 0.785, y: 0.775 },
    },
    // 粉球周遭更松散自然的 9 颗核心红球（拉大间距、带真实散落缝隙，绝不呈规则网格且零重叠）
    { ballId: 'red_1', delayMs: 0, durationMs: 640, end: { x: 0.735, y: 0.448 } },
    { ballId: 'red_2', delayMs: 14, durationMs: 740, end: { x: 0.774, y: 0.412 } },
    { ballId: 'red_3', delayMs: 18, durationMs: 710, end: { x: 0.756, y: 0.562 } },
    { ballId: 'red_4', delayMs: 28, durationMs: 840, end: { x: 0.822, y: 0.405 } },
    { ballId: 'red_5', delayMs: 22, durationMs: 760, end: { x: 0.790, y: 0.478 } },
    { ballId: 'red_6', delayMs: 32, durationMs: 860, end: { x: 0.804, y: 0.602 } },
    { ballId: 'red_7', delayMs: 36, durationMs: 900, end: { x: 0.848, y: 0.456 } },
    { ballId: 'red_8', delayMs: 40, durationMs: 920, end: { x: 0.832, y: 0.548 } },
    { ballId: 'red_9', delayMs: 46, durationMs: 980, end: { x: 0.864, y: 0.495 } },

    // 上方游离红球：碰上库反弹停在中袋右侧上库 (0.652, 0.082)
    {
      ballId: 'red_10',
      delayMs: 30,
      durationMs: 1850,
      waypoints: [{ x: 0.725, y: 0.025, railHit: true }],
      end: { x: 0.652, y: 0.082 },
    },
    // 核红正上方散出红球 (0.786, 0.335)
    { ballId: 'red_11', delayMs: 45, durationMs: 1200, end: { x: 0.786, y: 0.335 } },
    // 核红正下方散出红球 (0.786, 0.638)
    { ballId: 'red_12', delayMs: 40, durationMs: 1180, end: { x: 0.786, y: 0.638 } },
    // 右上远端红球：碰右库轻弹回落至 (0.876, 0.335)
    {
      ballId: 'red_13',
      delayMs: 55,
      durationMs: 1600,
      waypoints: [{ x: 0.975, y: 0.38, railHit: true }],
      end: { x: 0.876, y: 0.335 },
    },
    // 中右红球：碰右库回落至 (0.878, 0.538)
    {
      ballId: 'red_14',
      delayMs: 60,
      durationMs: 1520,
      waypoints: [{ x: 0.978, y: 0.525, railHit: true }],
      end: { x: 0.878, y: 0.538 },
    },
    // 右下远端红球：散向右下至 (0.892, 0.695)
    {
      ballId: 'red_15',
      delayMs: 55,
      durationMs: 1650,
      waypoints: [{ x: 0.948, y: 0.81 }],
      end: { x: 0.892, y: 0.695 },
    },
    // 黑球被边缘红球轻带，略向上偏至 (0.922, 0.452)
    { ballId: 'black', delayMs: 180, durationMs: 900, end: { x: 0.922, y: 0.452 } },
  ],
};

/**
 * D 上区自动开球完整轨迹规划（满编 15 颗红球 + 6 彩球 + 1 白球 = 22 颗球）
 * 严格按第二张参考图阵型落位（白球停在红球堆上方，9 颗核心红球紧贴粉球右侧，6 颗外围红球与微移黑球一一对应）
 */
const BREAK_PLAN_D_TOP: ScriptedBreakPlan = {
  zone: 'D_TOP',
  impactNorm: { x: 0.766, y: 0.485 },
  approachMs: 360,
  trajectories: [
    // 白球：从 D 上区撞击红球堆上缘 → 碰上库反弹停在红球堆上方 (0.765, 0.250)
    {
      ballId: 'cue',
      delayMs: 0,
      durationMs: 1620,
      waypoints: [
        { x: 0.775, y: 0.34 },
        { x: 0.792, y: 0.045, railHit: true },
      ],
      end: { x: 0.765, y: 0.250 },
    },
    // 粉球周遭更松散自然的 9 颗核心红球（拉大间距、有机散落，绝不呈规则网格且零重叠）
    { ballId: 'red_1', delayMs: 0, durationMs: 640, end: { x: 0.736, y: 0.556 } },
    { ballId: 'red_2', delayMs: 14, durationMs: 740, end: { x: 0.776, y: 0.422 } },
    { ballId: 'red_3', delayMs: 18, durationMs: 710, end: { x: 0.778, y: 0.592 } },
    { ballId: 'red_4', delayMs: 28, durationMs: 840, end: { x: 0.824, y: 0.408 } },
    { ballId: 'red_5', delayMs: 22, durationMs: 760, end: { x: 0.796, y: 0.514 } },
    { ballId: 'red_6', delayMs: 32, durationMs: 860, end: { x: 0.812, y: 0.612 } },
    { ballId: 'red_7', delayMs: 36, durationMs: 900, end: { x: 0.848, y: 0.466 } },
    { ballId: 'red_8', delayMs: 40, durationMs: 920, end: { x: 0.840, y: 0.556 } },
    { ballId: 'red_9', delayMs: 46, durationMs: 980, end: { x: 0.866, y: 0.505 } },

    // 白球正下方、核红正上方红球 (0.768, 0.348)
    { ballId: 'red_10', delayMs: 25, durationMs: 1120, end: { x: 0.768, y: 0.348 } },
    // 右上散出红球 (0.876, 0.305)
    {
      ballId: 'red_11',
      delayMs: 45,
      durationMs: 1520,
      waypoints: [{ x: 0.948, y: 0.22 }],
      end: { x: 0.876, y: 0.305 },
    },
    // 黑球点位左上方红球 (0.892, 0.435)
    {
      ballId: 'red_12',
      delayMs: 50,
      durationMs: 1450,
      waypoints: [{ x: 0.972, y: 0.415, railHit: true }],
      end: { x: 0.892, y: 0.435 },
    },
    // 核红右下方散出红球 (0.832, 0.638)
    { ballId: 'red_13', delayMs: 40, durationMs: 1250, end: { x: 0.832, y: 0.638 } },
    // 右下远端红球：碰右库回落至 (0.952, 0.725)
    {
      ballId: 'red_14',
      delayMs: 55,
      durationMs: 1680,
      waypoints: [{ x: 0.978, y: 0.68, railHit: true }],
      end: { x: 0.952, y: 0.725 },
    },
    // 底部游离红球：冲向底库反弹停在底库中右 (0.725, 0.885)
    {
      ballId: 'red_15',
      delayMs: 35,
      durationMs: 1850,
      waypoints: [{ x: 0.765, y: 0.972, railHit: true }],
      end: { x: 0.725, y: 0.885 },
    },
    // 黑球被红球轻碰，向右下略偏离原白色黑球点 (0.909, 0.50) 至 (0.948, 0.542)
    { ballId: 'black', delayMs: 190, durationMs: 920, end: { x: 0.948, y: 0.542 } },
  ],
};

export function getScriptedBreakPlan(dZone: DZoneRegion): ScriptedBreakPlan {
  return dZone === 'D_TOP' ? BREAK_PLAN_D_TOP : BREAK_PLAN_D_BOT;
}

/**
 * 部分关卡：对手先手开球（满编 15 红开球，停稳后直接进入卡牌对战模式）
 */
export const OPPONENT_OPENING_BREAK_PLAN: ScriptedBreakPlan = {
  zone: 'D_BOT',
  impactNorm: { x: 0.766, y: 0.515 },
  approachMs: 420,
  trajectories: [
    {
      ballId: 'cue',
      delayMs: 0,
      durationMs: 1850,
      waypoints: [{ x: 0.68, y: 0.94, railHit: true }],
      end: { x: 0.44, y: 0.44 },
    },
    { ballId: 'red_1', delayMs: 0, durationMs: 700, end: { x: 0.735, y: 0.448 } },
    { ballId: 'red_2', delayMs: 14, durationMs: 780, end: { x: 0.774, y: 0.412 } },
    { ballId: 'red_3', delayMs: 18, durationMs: 760, end: { x: 0.756, y: 0.562 } },
    { ballId: 'red_4', delayMs: 28, durationMs: 860, end: { x: 0.822, y: 0.405 } },
    { ballId: 'red_5', delayMs: 24, durationMs: 830, end: { x: 0.790, y: 0.478 } },
    { ballId: 'red_6', delayMs: 32, durationMs: 890, end: { x: 0.804, y: 0.602 } },
    { ballId: 'red_7', delayMs: 36, durationMs: 930, end: { x: 0.848, y: 0.456 } },
    { ballId: 'red_8', delayMs: 40, durationMs: 960, end: { x: 0.832, y: 0.548 } },
    { ballId: 'red_9', delayMs: 46, durationMs: 1010, end: { x: 0.864, y: 0.495 } },
    {
      ballId: 'red_10',
      delayMs: 25,
      durationMs: 1650,
      waypoints: [{ x: 0.74, y: 0.04, railHit: true }],
      end: { x: 0.68, y: 0.26 },
    },
    { ballId: 'red_11', delayMs: 40, durationMs: 1280, end: { x: 0.825, y: 0.365 } },
    { ballId: 'red_12', delayMs: 40, durationMs: 1320, end: { x: 0.815, y: 0.640 } },
    {
      ballId: 'red_13',
      delayMs: 50,
      durationMs: 1680,
      waypoints: [{ x: 0.968, y: 0.37, railHit: true }],
      end: { x: 0.880, y: 0.335 },
    },
    {
      ballId: 'red_14',
      delayMs: 55,
      durationMs: 1650,
      waypoints: [{ x: 0.972, y: 0.54, railHit: true }],
      end: { x: 0.882, y: 0.555 },
    },
    {
      ballId: 'red_15',
      delayMs: 50,
      durationMs: 1700,
      waypoints: [{ x: 0.945, y: 0.82 }],
      end: { x: 0.892, y: 0.700 },
    },
  ],
};

/** 生成标准 15 颗红球斯诺克满编开球摆球（15 红 + 6 彩 + 1 白 = 22 颗球） */
export function createBreakRackBalls(cuePos?: { x: number; y: number }): InitialBallSpec[] {
  const balls: InitialBallSpec[] = [];

  // 白球默认在 D 下区
  const cueX = cuePos?.x ?? BAULK_X - D_RADIUS * 0.42;
  const cueY = cuePos?.y ?? D_CENTER_Y + D_RADIUS * 0.45;
  balls.push({ id: 'cue', color: 'cue', x: cueX, y: cueY });

  // 6 色彩球严格放置在 12ft × 6ft 官方置球点
  for (const color of ['green', 'brown', 'yellow', 'blue', 'pink', 'black'] as const) {
    const pos = normToWorld(OFFICIAL_COLOR_SPOTS[color].x, OFFICIAL_COLOR_SPOTS[color].y);
    balls.push({ id: color, color, x: pos.x, y: pos.y });
  }

  // 标准斯诺克 15 颗红球正三角形摆球（5 排：1 + 2 + 3 + 4 + 5 = 15 颗，紧贴粉球后方约 2mm）
  const pinkPos = normToWorld(OFFICIAL_COLOR_SPOTS.pink.x, OFFICIAL_COLOR_SPOTS.pink.y);
  const apexX = pinkPos.x + BALL_RADIUS * 2.18;
  const apexY = pinkPos.y;
  const dx = BALL_RADIUS * Math.sqrt(3) * 1.03;
  const dy = BALL_RADIUS * 2.04;
  let redIdx = 1;
  for (let col = 0; col < 5; col++) {
    for (let row = 0; row <= col; row++) {
      const rx = apexX + col * dx;
      const ry = apexY + (row - col / 2) * dy;
      balls.push({
        id: `red_${redIdx++}`,
        color: 'red',
        x: rx,
        y: ry,
        isTarget: true,
      });
    }
  }

  return balls;
}
