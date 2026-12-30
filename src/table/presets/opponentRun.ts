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
  /** 击球后白球走位停驻的归一化坐标 */
  cueEndNorm: { x: number; y: number };
  /** 单杆演播时长（ms），快节奏连贯推进 */
  durationMs: number;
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
 * 玩家从 D 下区开球后 → 对手在当前 15 红球型上连续打进 7 组「红 → 彩」（总计 41 分），
 * 第 8 颗红球（red_4）失误弹回，场上真实剩余 8 红 + 6 官方彩球，给玩家留出清晰上手机会！
 */
const OPPONENT_RUN_AFTER_D_BOT_SHOTS: OpponentRunShot[] = [
  // 第 1 组：红 + 粉(6)
  { ballId: 'red_15', ballColor: 'red', pocketId: 'BR', willPot: true, cueEndNorm: { x: 0.84, y: 0.62 }, durationMs: 660 },
  { ballId: 'pink', ballColor: 'pink', pocketId: 'TR', willPot: true, cueEndNorm: { x: 0.84, y: 0.58 }, durationMs: 700 },
  // 第 2 组：红 + 蓝(5)
  { ballId: 'red_12', ballColor: 'red', pocketId: 'BR', willPot: true, cueEndNorm: { x: 0.64, y: 0.56 }, durationMs: 640 },
  { ballId: 'blue', ballColor: 'blue', pocketId: 'TM', willPot: true, cueEndNorm: { x: 0.72, y: 0.36 }, durationMs: 700 },
  // 第 3 组：红 + 棕(4)
  { ballId: 'red_13', ballColor: 'red', pocketId: 'TR', willPot: true, cueEndNorm: { x: 0.34, y: 0.44 }, durationMs: 660 },
  { ballId: 'brown', ballColor: 'brown', pocketId: 'TL', willPot: true, cueEndNorm: { x: 0.68, y: 0.48 }, durationMs: 700 },
  // 第 4 组：红 + 蓝(5)
  { ballId: 'red_14', ballColor: 'red', pocketId: 'BR', willPot: true, cueEndNorm: { x: 0.64, y: 0.58 }, durationMs: 640 },
  { ballId: 'blue', ballColor: 'blue', pocketId: 'BM', willPot: true, cueEndNorm: { x: 0.70, y: 0.38 }, durationMs: 680 },
  // 第 5 组：红 + 粉(6)
  { ballId: 'red_11', ballColor: 'red', pocketId: 'TR', willPot: true, cueEndNorm: { x: 0.78, y: 0.38 }, durationMs: 640 },
  { ballId: 'pink', ballColor: 'pink', pocketId: 'BR', willPot: true, cueEndNorm: { x: 0.64, y: 0.24 }, durationMs: 700 },
  // 第 6 组：红 + 绿(3)
  { ballId: 'red_10', ballColor: 'red', pocketId: 'TM', willPot: true, cueEndNorm: { x: 0.34, y: 0.36 }, durationMs: 660 },
  { ballId: 'green', ballColor: 'green', pocketId: 'TL', willPot: true, cueEndNorm: { x: 0.72, y: 0.64 }, durationMs: 680 },
  // 第 7 组：红 + 蓝(5)
  { ballId: 'red_6', ballColor: 'red', pocketId: 'BR', willPot: true, cueEndNorm: { x: 0.60, y: 0.56 }, durationMs: 640 },
  { ballId: 'blue', ballColor: 'blue', pocketId: 'BM', willPot: true, cueEndNorm: { x: 0.64, y: 0.36 }, durationMs: 680 },
  // 第 8 颗红球（red_4）：攻右上底袋失误！碰袋角弹回停在 (0.74, 0.22)，白球停在 (0.54, 0.36) 给玩家上手机会！
  {
    ballId: 'red_4',
    ballColor: 'red',
    pocketId: 'TR',
    willPot: false,
    missBounceNorm: { x: 0.94, y: 0.045 },
    missFinalNorm: { x: 0.74, y: 0.22 },
    cueEndNorm: { x: 0.54, y: 0.36 },
    durationMs: 920,
  },
];

/**
 * 玩家从 D 上区开球后 → 对手在当前 15 红球型上连续打进 7 组「红 → 彩」（总计 41 分），
 * 第 8 颗红球（red_4）失误弹回，场上真实剩余 8 红 + 6 官方彩球，给玩家留出清晰上手机会！
 */
const OPPONENT_RUN_AFTER_D_TOP_SHOTS: OpponentRunShot[] = [
  // 第 1 组：红 + 粉(6)
  { ballId: 'red_10', ballColor: 'red', pocketId: 'TR', willPot: true, cueEndNorm: { x: 0.80, y: 0.38 }, durationMs: 660 },
  { ballId: 'pink', ballColor: 'pink', pocketId: 'BR', willPot: true, cueEndNorm: { x: 0.78, y: 0.36 }, durationMs: 700 },
  // 第 2 组：红 + 蓝(5)
  { ballId: 'red_11', ballColor: 'red', pocketId: 'TR', willPot: true, cueEndNorm: { x: 0.64, y: 0.44 }, durationMs: 640 },
  { ballId: 'blue', ballColor: 'blue', pocketId: 'BM', willPot: true, cueEndNorm: { x: 0.74, y: 0.48 }, durationMs: 700 },
  // 第 3 组：红 + 棕(4)
  { ballId: 'red_12', ballColor: 'red', pocketId: 'TR', willPot: true, cueEndNorm: { x: 0.34, y: 0.54 }, durationMs: 660 },
  { ballId: 'brown', ballColor: 'brown', pocketId: 'BL', willPot: true, cueEndNorm: { x: 0.72, y: 0.58 }, durationMs: 700 },
  // 第 4 组：红 + 蓝(5)
  { ballId: 'red_13', ballColor: 'red', pocketId: 'BR', willPot: true, cueEndNorm: { x: 0.64, y: 0.56 }, durationMs: 640 },
  { ballId: 'blue', ballColor: 'blue', pocketId: 'TM', willPot: true, cueEndNorm: { x: 0.80, y: 0.62 }, durationMs: 680 },
  // 第 5 组：红 + 粉(6)
  { ballId: 'red_14', ballColor: 'red', pocketId: 'BR', willPot: true, cueEndNorm: { x: 0.78, y: 0.60 }, durationMs: 640 },
  { ballId: 'pink', ballColor: 'pink', pocketId: 'TR', willPot: true, cueEndNorm: { x: 0.66, y: 0.72 }, durationMs: 700 },
  // 第 6 组：红 + 黄(2 → 3 用绿)
  { ballId: 'red_15', ballColor: 'red', pocketId: 'BM', willPot: true, cueEndNorm: { x: 0.34, y: 0.36 }, durationMs: 660 },
  { ballId: 'green', ballColor: 'green', pocketId: 'TL', willPot: true, cueEndNorm: { x: 0.72, y: 0.62 }, durationMs: 680 },
  // 第 7 组：红 + 蓝(5)
  { ballId: 'red_6', ballColor: 'red', pocketId: 'BR', willPot: true, cueEndNorm: { x: 0.62, y: 0.56 }, durationMs: 640 },
  { ballId: 'blue', ballColor: 'blue', pocketId: 'TM', willPot: true, cueEndNorm: { x: 0.64, y: 0.64 }, durationMs: 680 },
  // 第 8 颗红球（red_4）：攻右下底袋失误！碰袋角弹回停在 (0.74, 0.78)，白球停在 (0.54, 0.64) 给玩家上手机会！
  {
    ballId: 'red_4',
    ballColor: 'red',
    pocketId: 'BR',
    willPot: false,
    missBounceNorm: { x: 0.94, y: 0.955 },
    missFinalNorm: { x: 0.74, y: 0.78 },
    cueEndNorm: { x: 0.54, y: 0.64 },
    durationMs: 920,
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
  approachMs: 360,
  trajectories: [
    // 白球：对手开球偏厚，白球弹回中台偏左上方 (0.44, 0.44)，直接给玩家漏出大好机会！
    {
      ballId: 'cue',
      delayMs: 0,
      durationMs: 1550,
      waypoints: [{ x: 0.68, y: 0.94, railHit: true }],
      end: { x: 0.44, y: 0.44 },
    },
    // 10 颗核心红球微散在粉球右侧
    { ballId: 'red_1', delayMs: 0, durationMs: 600, end: { x: 0.768, y: 0.500 } },
    { ballId: 'red_2', delayMs: 15, durationMs: 660, end: { x: 0.782, y: 0.470 } },
    { ballId: 'red_3', delayMs: 15, durationMs: 660, end: { x: 0.783, y: 0.532 } },
    { ballId: 'red_4', delayMs: 25, durationMs: 740, end: { x: 0.797, y: 0.442 } },
    { ballId: 'red_5', delayMs: 25, durationMs: 760, end: { x: 0.798, y: 0.502 } },
    { ballId: 'red_6', delayMs: 30, durationMs: 780, end: { x: 0.798, y: 0.562 } },
    { ballId: 'red_7', delayMs: 35, durationMs: 820, end: { x: 0.814, y: 0.472 } },
    { ballId: 'red_8', delayMs: 35, durationMs: 840, end: { x: 0.814, y: 0.534 } },
    { ballId: 'red_9', delayMs: 40, durationMs: 880, end: { x: 0.830, y: 0.502 } },
    // 漏给玩家的机会红球 red_10：停在右上中台极佳直线进攻位 (0.68, 0.26) 攻右上底袋！
    {
      ballId: 'red_10',
      delayMs: 25,
      durationMs: 1450,
      waypoints: [{ x: 0.74, y: 0.04, railHit: true }],
      end: { x: 0.68, y: 0.26 },
    },
    { ballId: 'red_11', delayMs: 40, durationMs: 1120, end: { x: 0.825, y: 0.365 } },
    { ballId: 'red_12', delayMs: 40, durationMs: 1150, end: { x: 0.815, y: 0.640 } },
    {
      ballId: 'red_13',
      delayMs: 50,
      durationMs: 1480,
      waypoints: [{ x: 0.968, y: 0.37, railHit: true }],
      end: { x: 0.880, y: 0.335 },
    },
    {
      ballId: 'red_14',
      delayMs: 55,
      durationMs: 1450,
      waypoints: [{ x: 0.972, y: 0.54, railHit: true }],
      end: { x: 0.882, y: 0.555 },
    },
    {
      ballId: 'red_15',
      delayMs: 50,
      durationMs: 1500,
      waypoints: [{ x: 0.945, y: 0.82 }],
      end: { x: 0.892, y: 0.700 },
    },
  ],
};
