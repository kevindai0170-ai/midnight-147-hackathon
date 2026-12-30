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
 * D 下区自动开球完整轨迹规划 —— 最终精确还原「第一张参考图」中的全部球型！
 * （绿/棕/黄/蓝/粉保持官方标准点位，10 颗红球、黑球与白球严格落位至图片对应坐标）
 */
const BREAK_PLAN_D_BOT: ScriptedBreakPlan = {
  zone: 'D_BOT',
  impactNorm: { x: 0.728, y: 0.53 },
  approachMs: 360,
  trajectories: [
    // 白球：撞击红球堆下缘 → 冲向下库轻微反弹 → 停在红球堆下方 (0.782, 0.775)
    {
      ballId: 'cue',
      delayMs: 0,
      durationMs: 1650,
      waypoints: [
        { x: 0.765, y: 0.67 },
        { x: 0.815, y: 0.945, railHit: true },
      ],
      end: { x: 0.782, y: 0.775 },
    },
    // 红球堆核 4 颗（紧贴粉球右侧）
    { ballId: 'red_1', delayMs: 0, durationMs: 650, end: { x: 0.744, y: 0.50 } },
    { ballId: 'red_2', delayMs: 20, durationMs: 780, end: { x: 0.758, y: 0.456 } },
    { ballId: 'red_3', delayMs: 20, durationMs: 780, end: { x: 0.770, y: 0.528 } },
    { ballId: 'red_4', delayMs: 35, durationMs: 880, end: { x: 0.790, y: 0.494 } },

    // 上方游离红球：弹出后碰上库反弹，停在中袋右侧靠近上库 (0.652, 0.085)
    {
      ballId: 'red_5',
      delayMs: 30,
      durationMs: 1850,
      waypoints: [{ x: 0.725, y: 0.032, railHit: true }],
      end: { x: 0.652, y: 0.085 },
    },
    // 右上中区红球 (0.784, 0.338)
    {
      ballId: 'red_6',
      delayMs: 45,
      durationMs: 1200,
      end: { x: 0.784, y: 0.338 },
    },
    // 右下中区红球（红球堆正下方）(0.784, 0.635)
    {
      ballId: 'red_7',
      delayMs: 40,
      durationMs: 1180,
      end: { x: 0.784, y: 0.635 },
    },
    // 右上远端红球：碰右库轻弹回落至 (0.875, 0.335)
    {
      ballId: 'red_8',
      delayMs: 55,
      durationMs: 1600,
      waypoints: [{ x: 0.968, y: 0.39, railHit: true }],
      end: { x: 0.875, y: 0.335 },
    },
    // 中右红球：碰右库回落至 (0.878, 0.532)
    {
      ballId: 'red_9',
      delayMs: 60,
      durationMs: 1520,
      waypoints: [{ x: 0.972, y: 0.525, railHit: true }],
      end: { x: 0.878, y: 0.532 },
    },
    // 右下远端红球：朝右下散开并碰底库微回落至 (0.892, 0.695)
    {
      ballId: 'red_10',
      delayMs: 55,
      durationMs: 1650,
      waypoints: [{ x: 0.945, y: 0.81 }],
      end: { x: 0.892, y: 0.695 },
    },
    // 黑球被边缘红球轻带，略微向上移动至 (0.922, 0.452)
    {
      ballId: 'black',
      delayMs: 180,
      durationMs: 900,
      end: { x: 0.922, y: 0.452 },
    },
  ],
};

/**
 * D 上区自动开球完整轨迹规划 —— 最终精确还原「第二张参考图」中的全部球型！
 * （绿/棕/黄/蓝/粉保持官方标准点位，白球停在红球堆上方，10 颗红球与微移黑球 1:1 落位）
 */
const BREAK_PLAN_D_TOP: ScriptedBreakPlan = {
  zone: 'D_TOP',
  impactNorm: { x: 0.728, y: 0.47 },
  approachMs: 360,
  trajectories: [
    // 白球：从 D 上区撞击红球堆上缘 → 碰上库反弹回落至红球堆上方 (0.760, 0.252)
    {
      ballId: 'cue',
      delayMs: 0,
      durationMs: 1620,
      waypoints: [
        { x: 0.768, y: 0.34 },
        { x: 0.790, y: 0.055, railHit: true },
      ],
      end: { x: 0.760, y: 0.252 },
    },
    // 红球堆核 4 颗菱形簇（紧贴粉球右侧）
    { ballId: 'red_1', delayMs: 0, durationMs: 650, end: { x: 0.742, y: 0.502 } },
    { ballId: 'red_2', delayMs: 20, durationMs: 760, end: { x: 0.766, y: 0.470 } },
    { ballId: 'red_3', delayMs: 20, durationMs: 780, end: { x: 0.768, y: 0.538 } },
    { ballId: 'red_4', delayMs: 35, durationMs: 860, end: { x: 0.795, y: 0.504 } },

    // 白球正下方、核红正上方的一颗红球 (0.765, 0.348)
    {
      ballId: 'red_5',
      delayMs: 25,
      durationMs: 1120,
      end: { x: 0.765, y: 0.348 },
    },
    // 右上角方向散出的红球：轻弹右/上侧至 (0.876, 0.305)
    {
      ballId: 'red_6',
      delayMs: 45,
      durationMs: 1520,
      waypoints: [{ x: 0.945, y: 0.22 }],
      end: { x: 0.876, y: 0.305 },
    },
    // 中右偏上、黑球点位左上方红球 (0.892, 0.435)
    {
      ballId: 'red_7',
      delayMs: 50,
      durationMs: 1450,
      waypoints: [{ x: 0.962, y: 0.415, railHit: true }],
      end: { x: 0.892, y: 0.435 },
    },
    // 核红右下方散出的红球 (0.826, 0.638)
    {
      ballId: 'red_8',
      delayMs: 40,
      durationMs: 1250,
      end: { x: 0.826, y: 0.638 },
    },
    // 右下远端红球：碰右库微回落至 (0.952, 0.725)
    {
      ballId: 'red_9',
      delayMs: 55,
      durationMs: 1680,
      waypoints: [{ x: 0.972, y: 0.68, railHit: true }],
      end: { x: 0.952, y: 0.725 },
    },
    // 底部游离红球：冲向底库反弹停在底库中右 (0.725, 0.885)
    {
      ballId: 'red_10',
      delayMs: 35,
      durationMs: 1850,
      waypoints: [{ x: 0.765, y: 0.965, railHit: true }],
      end: { x: 0.725, y: 0.885 },
    },
    // 黑球被红球轻碰，向右下略微偏离白色置球点至 (0.948, 0.542)
    {
      ballId: 'black',
      delayMs: 190,
      durationMs: 920,
      end: { x: 0.948, y: 0.542 },
    },
  ],
};

export function getScriptedBreakPlan(dZone: DZoneRegion): ScriptedBreakPlan {
  return dZone === 'D_TOP' ? BREAK_PLAN_D_TOP : BREAK_PLAN_D_BOT;
}

/** 生成先手开球标准摆球（10 颗紧凑红球三角堆 + 6 彩球标准点位 + D 区初始白球） */
export function createBreakRackBalls(cuePos?: { x: number; y: number }): InitialBallSpec[] {
  const balls: InitialBallSpec[] = [];

  // 白球默认在 D 下区
  const cueX = cuePos?.x ?? BAULK_X - D_RADIUS * 0.42;
  const cueY = cuePos?.y ?? D_CENTER_Y + D_RADIUS * 0.45;
  balls.push({ id: 'cue', color: 'cue', x: cueX, y: cueY });

  // 开球区三色彩球（绿/棕/黄）
  balls.push({ id: 'green', color: 'green', x: BAULK_X, y: D_CENTER_Y - D_RADIUS });
  balls.push({ id: 'brown', color: 'brown', x: BAULK_X, y: D_CENTER_Y });
  balls.push({ id: 'yellow', color: 'yellow', x: BAULK_X, y: D_CENTER_Y + D_RADIUS });

  // 蓝、粉、黑彩球点位
  const bluePos = normToWorld(0.5, 0.5);
  const pinkPos = normToWorld(0.71, 0.5);
  const blackPos = normToWorld(0.91, 0.5);
  balls.push({ id: 'blue', color: 'blue', x: bluePos.x, y: bluePos.y });
  balls.push({ id: 'pink', color: 'pink', x: pinkPos.x, y: pinkPos.y });
  balls.push({ id: 'black', color: 'black', x: blackPos.x, y: blackPos.y });

  // 红球三角堆（4 排共 10 颗）
  const apexX = pinkPos.x + BALL_RADIUS * 2.35;
  const apexY = pinkPos.y;
  const dx = BALL_RADIUS * 1.82;
  const dy = BALL_RADIUS * 2.08;
  let redIdx = 1;
  for (let col = 0; col < 4; col++) {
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
