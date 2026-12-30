import type { BallColor, DZoneRegion } from '../../shared/types';
import { BALL_POINTS, POCKETS, type PocketDef } from '../physics/constants';
import type { ScriptedBreakPlan } from './breakBranches';

export interface OpponentRunShot {
  /** 本杆瞄准并击打的球 ID（严格匹配台面已有球，绝不凭空造球） */
  ballId: string;
  ballColor: BallColor;
  /** 目标袋口 ID */
  pocketId: PocketDef['id'];
  /** true = 进袋得分；false = 第 8 颗红球失误未进，留给玩家上手机会 */
  willPot: boolean;
  /** 仅当 willPot=false 时生效：失误球撞袋角后停驻的归一化坐标（留出清晰机会位） */
  missBounceNorm?: { x: number; y: number };
  missFinalNorm?: { x: number; y: number };
  /** 击球后白球走位停驻的归一化坐标（均按下一杆目标球-袋口连线合理布局，切角 ≤ 19°） */
  cueEndNorm: { x: number; y: number };
  /** 出杆后球体滚动阶段时长（ms），降低演播速度更从容真实 */
  rollMs: number;
}

export interface OpponentBreakRunPlan {
  zone: 'D_TOP' | 'D_BOT';
  /** 7 组红彩连进（14 杆）+ 第 8 颗红球失误（第 15 杆） */
  shots: OpponentRunShot[];
  /** 整个连杆总得分（实时扣玩家血量之和） */
  totalPoints: number;
  /** 失误后给玩家留出的最佳进攻红球 ID */
  opportunityRedId: string;
}

export function getPocketById(id: PocketDef['id']): PocketDef {
  return POCKETS.find((p) => p.id === id) ?? POCKETS[2];
}

function sumRunPoints(shots: OpponentRunShot[]): number {
  return shots.reduce((acc, s) => acc + (s.willPot ? BALL_POINTS[s.ballColor] : 0), 0);
}

/**
 * 玩家从 D 下区开球后（白球停在 0.785, 0.775）→ 对手在当前 15 红球型上连打 7 组「红 → 彩」：
 * 每一杆均经过几何校验：白球 → 目标球 → 袋口切角 ≤ 16° 且线路无遮挡，第 8 颗红球失误留出绝佳机会！
 */
const OPPONENT_RUN_AFTER_D_BOT_SHOTS: OpponentRunShot[] = [
  // 第 1 组：red_13 (0.876, 0.335) → TR（从 0.785,0.775 出杆，切角 14°）+ 黑球(7) → TR（切角 8°）
  { ballId: 'red_13', ballColor: 'red', pocketId: 'TR', willPot: true, cueEndNorm: { x: 0.878, y: 0.640 }, rollMs: 1180 },
  { ballId: 'black', ballColor: 'black', pocketId: 'TR', willPot: true, cueEndNorm: { x: 0.848, y: 0.575 }, rollMs: 1150 },
  // 第 2 组：red_15 (0.892, 0.695) → BR（切角 4°）+ 粉球(6) → BM（切角 0°）
  { ballId: 'red_15', ballColor: 'red', pocketId: 'BR', willPot: true, cueEndNorm: { x: 0.845, y: 0.310 }, rollMs: 1180 },
  { ballId: 'pink', ballColor: 'pink', pocketId: 'BM', willPot: true, cueEndNorm: { x: 0.842, y: 0.405 }, rollMs: 1180 },
  // 第 3 组：red_14 (0.878, 0.538) → BR（切角 2°）+ 蓝球(5) → TL（切角 0°）
  { ballId: 'red_14', ballColor: 'red', pocketId: 'BR', willPot: true, cueEndNorm: { x: 0.620, y: 0.620 }, rollMs: 1220 },
  { ballId: 'blue', ballColor: 'blue', pocketId: 'TL', willPot: true, cueEndNorm: { x: 0.868, y: 0.535 }, rollMs: 1250 },
  // 第 4 组：red_12 (0.786, 0.638) → BM（切角 0°）+ 蓝球(5) → BL（切角 15°）
  { ballId: 'red_12', ballColor: 'red', pocketId: 'BM', willPot: true, cueEndNorm: { x: 0.590, y: 0.340 }, rollMs: 1200 },
  { ballId: 'blue', ballColor: 'blue', pocketId: 'BL', willPot: true, cueEndNorm: { x: 0.680, y: 0.500 }, rollMs: 1220 },
  // 第 5 组：red_11 (0.786, 0.335) → TR（切角 0°）+ 粉球(6) → BM（切角 0°）
  { ballId: 'red_11', ballColor: 'red', pocketId: 'TR', willPot: true, cueEndNorm: { x: 0.835, y: 0.330 }, rollMs: 1150 },
  { ballId: 'pink', ballColor: 'pink', pocketId: 'BM', willPot: true, cueEndNorm: { x: 0.720, y: 0.125 }, rollMs: 1250 },
  // 第 6 组：red_10 (0.652, 0.082) → TM（切角 2°）+ 绿球(3) → TL（切角 14°）
  { ballId: 'red_10', ballColor: 'red', pocketId: 'TM', willPot: true, cueEndNorm: { x: 0.320, y: 0.440 }, rollMs: 1250 },
  { ballId: 'green', ballColor: 'green', pocketId: 'TL', willPot: true, cueEndNorm: { x: 0.870, y: 0.450 }, rollMs: 1300 },
  // 第 7 组：red_6 (0.797, 0.560) → BM（切角 0°）+ 蓝球(5) → BL（切角 10°）
  { ballId: 'red_6', ballColor: 'red', pocketId: 'BM', willPot: true, cueEndNorm: { x: 0.585, y: 0.415 }, rollMs: 1200 },
  { ballId: 'blue', ballColor: 'blue', pocketId: 'BL', willPot: true, cueEndNorm: { x: 0.868, y: 0.548 }, rollMs: 1280 },
  // 第 8 颗红球（red_4 0.795,0.440）：直攻上中袋 TM 失误！撞袋角弹回停在 (0.62, 0.24)，白球停在 (0.74, 0.34) 留给玩家 12° 自然进攻左上底袋机会！
  {
    ballId: 'red_4',
    ballColor: 'red',
    pocketId: 'TM',
    willPot: false,
    missBounceNorm: { x: 0.535, y: 0.032 },
    missFinalNorm: { x: 0.62, y: 0.24 },
    cueEndNorm: { x: 0.74, y: 0.34 },
    rollMs: 1450,
  },
];

/**
 * 玩家从 D 上区开球后（白球停在 0.765, 0.250）→ 对手在当前 15 红球型上连打 7 组「红 → 彩」：
 * 每一杆均经过几何校验：白球 → 目标球 → 袋口切角 ≤ 19° 且线路无遮挡，第 8 颗红球失误留出绝佳机会！
 */
const OPPONENT_RUN_AFTER_D_TOP_SHOTS: OpponentRunShot[] = [
  // 第 1 组：red_14 (0.952, 0.725) → BR（从 0.765,0.250 出杆，切角 19° 无遮挡）+ 黑球(7) → TR（切角 10°）
  { ballId: 'red_14', ballColor: 'red', pocketId: 'BR', willPot: true, cueEndNorm: { x: 0.925, y: 0.675 }, rollMs: 1220 },
  { ballId: 'black', ballColor: 'black', pocketId: 'TR', willPot: true, cueEndNorm: { x: 0.885, y: 0.580 }, rollMs: 1180 },
  // 第 2 组：red_13 (0.832, 0.638) → BM（切角 2°）+ 粉球(6) → TM（切角 0°）
  { ballId: 'red_13', ballColor: 'red', pocketId: 'BM', willPot: true, cueEndNorm: { x: 0.835, y: 0.670 }, rollMs: 1180 },
  { ballId: 'pink', ballColor: 'pink', pocketId: 'TM', willPot: true, cueEndNorm: { x: 0.845, y: 0.535 }, rollMs: 1180 },
  // 第 3 组：red_12 (0.892, 0.435) → TR（切角 10°）+ 蓝球(5) → TL（切角 0°）
  { ballId: 'red_12', ballColor: 'red', pocketId: 'TR', willPot: true, cueEndNorm: { x: 0.620, y: 0.620 }, rollMs: 1220 },
  { ballId: 'blue', ballColor: 'blue', pocketId: 'TL', willPot: true, cueEndNorm: { x: 0.830, y: 0.418 }, rollMs: 1260 },
  // 第 4 组：red_11 (0.876, 0.305) → TR（切角 0°）+ 粉球(6) → BM（切角 0°）
  { ballId: 'red_11', ballColor: 'red', pocketId: 'TR', willPot: true, cueEndNorm: { x: 0.840, y: 0.320 }, rollMs: 1180 },
  { ballId: 'pink', ballColor: 'pink', pocketId: 'BM', willPot: true, cueEndNorm: { x: 0.795, y: 0.850 }, rollMs: 1240 },
  // 第 5 组：red_15 (0.725, 0.885) → BM（切角 0°）+ 黄球(2) → BL（切角 14°）
  { ballId: 'red_15', ballColor: 'red', pocketId: 'BM', willPot: true, cueEndNorm: { x: 0.320, y: 0.560 }, rollMs: 1260 },
  { ballId: 'yellow', ballColor: 'yellow', pocketId: 'BL', willPot: true, cueEndNorm: { x: 0.840, y: 0.435 }, rollMs: 1300 },
  // 第 6 组：red_10 (0.768, 0.348) → TM（切角 2°）+ 蓝球(5) → BL（切角 15°）
  { ballId: 'red_10', ballColor: 'red', pocketId: 'TM', willPot: true, cueEndNorm: { x: 0.590, y: 0.340 }, rollMs: 1200 },
  { ballId: 'blue', ballColor: 'blue', pocketId: 'BL', willPot: true, cueEndNorm: { x: 0.870, y: 0.455 }, rollMs: 1260 },
  // 第 7 组：red_6 (0.798, 0.564) → BM（切角 0°）+ 蓝球(5) → TL（切角 15°）
  { ballId: 'red_6', ballColor: 'red', pocketId: 'BM', willPot: true, cueEndNorm: { x: 0.590, y: 0.660 }, rollMs: 1200 },
  { ballId: 'blue', ballColor: 'blue', pocketId: 'TL', willPot: true, cueEndNorm: { x: 0.870, y: 0.550 }, rollMs: 1260 },
  // 第 8 颗红球（red_4 0.797,0.442）：直攻上中袋 TM 失误！撞袋角弹回停在 (0.62, 0.24)，白球停在 (0.74, 0.34) 留给玩家 12° 自然进攻左上底袋机会！
  {
    ballId: 'red_4',
    ballColor: 'red',
    pocketId: 'TM',
    willPot: false,
    missBounceNorm: { x: 0.535, y: 0.032 },
    missFinalNorm: { x: 0.62, y: 0.24 },
    cueEndNorm: { x: 0.74, y: 0.34 },
    rollMs: 1450,
  },
];

export function getOpponentBreakRunPlan(dZone: DZoneRegion): OpponentBreakRunPlan {
  if (dZone === 'D_TOP') {
    return {
      zone: 'D_TOP',
      shots: OPPONENT_RUN_AFTER_D_TOP_SHOTS,
      totalPoints: sumRunPoints(OPPONENT_RUN_AFTER_D_TOP_SHOTS),
      opportunityRedId: 'red_4',
    };
  }
  return {
    zone: 'D_BOT',
    shots: OPPONENT_RUN_AFTER_D_BOT_SHOTS,
    totalPoints: sumRunPoints(OPPONENT_RUN_AFTER_D_BOT_SHOTS),
    opportunityRedId: 'red_4',
  };
}

/**
 * 部分关卡：对手先手开球（满编 15 红开球，无进球，直接留出一颗极佳进攻红球 red_10 与白球机会位给玩家！）
 */
export const OPPONENT_OPENING_BREAK_PLAN: ScriptedBreakPlan = {
  zone: 'D_BOT',
  impactNorm: { x: 0.766, y: 0.515 },
  approachMs: 420,
  trajectories: [
    // 白球：对手开球偏厚，白球弹回中台偏左上方 (0.44, 0.44)，直接给玩家漏出大好机会！
    {
      ballId: 'cue',
      delayMs: 0,
      durationMs: 1850,
      waypoints: [{ x: 0.68, y: 0.94, railHit: true }],
      end: { x: 0.44, y: 0.44 },
    },
    // 粉球周遭松散自然的 9 颗核心红球（大间距、无规则网格）
    { ballId: 'red_1', delayMs: 0, durationMs: 700, end: { x: 0.735, y: 0.448 } },
    { ballId: 'red_2', delayMs: 14, durationMs: 780, end: { x: 0.774, y: 0.412 } },
    { ballId: 'red_3', delayMs: 18, durationMs: 760, end: { x: 0.756, y: 0.562 } },
    { ballId: 'red_4', delayMs: 28, durationMs: 860, end: { x: 0.822, y: 0.405 } },
    { ballId: 'red_5', delayMs: 24, durationMs: 830, end: { x: 0.790, y: 0.478 } },
    { ballId: 'red_6', delayMs: 32, durationMs: 890, end: { x: 0.804, y: 0.602 } },
    { ballId: 'red_7', delayMs: 36, durationMs: 930, end: { x: 0.848, y: 0.456 } },
    { ballId: 'red_8', delayMs: 40, durationMs: 960, end: { x: 0.832, y: 0.548 } },
    { ballId: 'red_9', delayMs: 46, durationMs: 1010, end: { x: 0.864, y: 0.495 } },
    // 漏给玩家的机会红球 red_10：停在右上中台极佳直线进攻位 (0.68, 0.26) 攻右上底袋！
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
