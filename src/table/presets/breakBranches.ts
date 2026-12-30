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

/** 严格控制在 6 个开球分支（对齐 v0.7 设计提案） */
export const BREAK_BRANCH_TABLE: Record<BreakBranchId, BreakBranchMeta> = {
  BRK_01: {
    id: 'BRK_01',
    title: '教科书顶库防守',
    effectSummary: '开局 +12 护盾，对手首回合攻击 -25%，桌况【稳健防守】',
    accentColor: '#38BDF8',
  },
  BRK_02: {
    id: 'BRK_02',
    title: '暴力炸堆强攻',
    effectSummary: '首回合 +1 精力、+15 专注，桌况【近袋直球】（对手首击 +4 伤）',
    accentColor: '#E11D48',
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
    effectSummary: '开局给对手挂 1 层【被斯诺克】并 +6 护盾，桌况【贴库红球】',
    accentColor: '#34D399',
  },
  BRK_06: {
    id: 'BRK_06',
    title: '常规沉稳开球',
    effectSummary: '开局 +6 护盾、+8 专注，桌况【常规均势】',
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
 * 确定性开球分支归类函数：
 * 无论玩家在 D 区如何自由选位、调力度、选九宫格打点，
 * 始终严格收敛到 ≤6 个固定分支（BRK_01 ~ BRK_06）。
 */
export function resolveBreakBranch(
  dZone: DZoneRegion,
  powerPercent: number,
  tipX: number,
  tipY: number,
): BreakShotResult {
  const powerTier = classifyPower(powerPercent);
  const tipCategory = classifyTipPoint(tipX, tipY);

  let branchId: BreakBranchId = 'BRK_06';

  if (powerTier === 'SOFT_MED' && tipCategory === 'LOW_SPIN') {
    branchId = 'BRK_01';
  } else if (dZone === 'D_MID' && powerTier === 'POWER' && tipCategory === 'CENTER_TOP') {
    branchId = 'BRK_02';
  } else if (dZone === 'D_TOP' && tipCategory === 'SIDE_SPIN') {
    branchId = 'BRK_03';
  } else if (dZone === 'D_BOT' && powerTier === 'POWER' && tipCategory !== 'LOW_SPIN') {
    branchId = 'BRK_04';
  } else if (
    (dZone === 'D_TOP' || dZone === 'D_BOT') &&
    powerTier === 'SOFT_MED' &&
    tipCategory === 'CENTER_TOP'
  ) {
    branchId = 'BRK_05';
  } else {
    branchId = 'BRK_06';
  }

  const meta = BREAK_BRANCH_TABLE[branchId];
  return {
    dZone,
    powerPercent: Math.round(powerPercent),
    powerTier,
    tipX,
    tipY,
    tipCategory,
    branchId,
    branchTitle: meta.title,
    summaryText: `【${meta.title}】${meta.effectSummary}`,
  };
}

export interface InitialBallSpec {
  id: string;
  color: BallColor | 'cue';
  x: number;
  y: number;
  isTarget?: boolean;
}

/** 生成先手开球标准摆球（10 颗紧凑红球三角堆 + 6 彩球点位 + D 区初始白球） */
export function createBreakRackBalls(cuePos?: { x: number; y: number }): InitialBallSpec[] {
  const balls: InitialBallSpec[] = [];

  // 白球默认在 D 区中偏下
  const cueX = cuePos?.x ?? BAULK_X - D_RADIUS * 0.45;
  const cueY = cuePos?.y ?? D_CENTER_Y + D_RADIUS * 0.15;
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

  // 红球三角堆（4 排共 10 颗，视觉饱满且物理性能丝滑）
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
