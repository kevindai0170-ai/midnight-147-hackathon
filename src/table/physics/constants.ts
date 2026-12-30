import type { BallColor, DZoneRegion } from '../../shared/types';

/** 球桌逻辑画布尺寸（16:9 近似高宽比，内部台面严格 2:1 斯诺克比例） */
export const TABLE_WIDTH = 1000;
export const TABLE_HEIGHT = 560;

/** 绿台呢可滚动物理区域 */
export const PLAY_AREA = {
  left: 68,
  right: 932,
  top: 64,
  bottom: 496,
  width: 864,
  height: 432,
} as const;

export const BALL_RADIUS = 12;

/** 6 个袋口位置与默认判定半径 */
export interface PocketDef {
  id: 'TL' | 'TM' | 'TR' | 'BL' | 'BM' | 'BR';
  x: number;
  y: number;
  radius: number;
  isCorner: boolean;
}

export const POCKETS: PocketDef[] = [
  { id: 'TL', x: PLAY_AREA.left + 4, y: PLAY_AREA.top + 4, radius: 22, isCorner: true },
  { id: 'TM', x: PLAY_AREA.left + PLAY_AREA.width / 2, y: PLAY_AREA.top - 2, radius: 20, isCorner: false },
  { id: 'TR', x: PLAY_AREA.right - 4, y: PLAY_AREA.top + 4, radius: 22, isCorner: true },
  { id: 'BL', x: PLAY_AREA.left + 4, y: PLAY_AREA.bottom - 4, radius: 22, isCorner: true },
  { id: 'BM', x: PLAY_AREA.left + PLAY_AREA.width / 2, y: PLAY_AREA.bottom + 2, radius: 20, isCorner: false },
  { id: 'BR', x: PLAY_AREA.right - 4, y: PLAY_AREA.bottom - 4, radius: 22, isCorner: true },
];

/** 开球线与 D 区几何参数（参照 01_常规对抗.png） */
export const BAULK_X = PLAY_AREA.left + PLAY_AREA.width * 0.215;
export const D_CENTER_Y = PLAY_AREA.top + PLAY_AREA.height * 0.5;
export const D_RADIUS = PLAY_AREA.height * 0.19;

/** 物理引擎防卡死上限（严守 4 秒强停铁律） */
export const MAX_SIMULATION_MS = 4000;
export const STOP_SPEED_THRESHOLD = 0.08;
export const PHYSICS_SUBSTEPS = 6;

/** 斯诺克官方球分表（得分扣对手血，犯规罚分扣自身血且最低 4 分） */
export const BALL_POINTS: Record<BallColor, number> = {
  red: 1,
  yellow: 2,
  green: 3,
  brown: 4,
  blue: 5,
  pink: 6,
  black: 7,
};

/** 斯诺克 6 色彩球官方标准点位（归一化 0~1，只要台面仍有红球，6 色彩球始终保持在台上） */
export const OFFICIAL_COLOR_SPOTS: Record<
  Exclude<BallColor, 'red'>,
  { x: number; y: number }
> = {
  green: { x: 0.215, y: 0.31 },
  brown: { x: 0.215, y: 0.50 },
  yellow: { x: 0.215, y: 0.69 },
  blue: { x: 0.50, y: 0.50 },
  pink: { x: 0.71, y: 0.50 },
  black: { x: 0.91, y: 0.50 },
};

/** 斯诺克球视觉配色表（严格对齐像素模拟图） */
export const BALL_PALETTE: Record<
  BallColor | 'cue',
  { main: string; light: string; dark: string; label: string }
> = {
  cue: { main: '#F8FAFC', light: '#FFFFFF', dark: '#CBD5E1', label: '白球' },
  red: { main: '#E11D48', light: '#FB7185', dark: '#881337', label: '红球' },
  yellow: { main: '#FACC15', light: '#FEF08A', dark: '#A16207', label: '黄球' },
  green: { main: '#16A34A', light: '#4ADE80', dark: '#14532D', label: '绿球' },
  brown: { main: '#92400E', light: '#D97706', dark: '#451A03', label: '棕球' },
  blue: { main: '#2563EB', light: '#60A5FA', dark: '#1E3A8A', label: '蓝球' },
  pink: { main: '#F472B6', light: '#FBCFE8', dark: '#9D174D', label: '粉球' },
  black: { main: '#1E293B', light: '#64748B', dark: '#020617', label: '黑球' },
};

/** 归一化坐标 (0~1) 转物理世界坐标 */
export function normToWorld(nx: number, ny: number): { x: number; y: number } {
  return {
    x: PLAY_AREA.left + nx * PLAY_AREA.width,
    y: PLAY_AREA.top + ny * PLAY_AREA.height,
  };
}

/** 物理世界坐标转归一化坐标 (0~1) */
export function worldToNorm(x: number, y: number): { x: number; y: number } {
  return {
    x: Math.max(0, Math.min(1, (x - PLAY_AREA.left) / PLAY_AREA.width)),
    y: Math.max(0, Math.min(1, (y - PLAY_AREA.top) / PLAY_AREA.height)),
  };
}

/** 将任意坐标严格限制在 D 区半圆内（允许玩家在 D 区自由放白球） */
export function clampToDZone(x: number, y: number): { x: number; y: number } {
  const maxR = D_RADIUS - 3;
  const clampedX = Math.min(BAULK_X - 1, x);
  const dx = clampedX - BAULK_X;
  const dy = y - D_CENTER_Y;
  const dist = Math.hypot(dx, dy);
  if (dist <= maxR) {
    return { x: clampedX, y };
  }
  const scale = maxR / dist;
  return {
    x: Math.min(BAULK_X - 1, BAULK_X + dx * scale),
    y: D_CENTER_Y + dy * scale,
  };
}

/** 判断某点是否在 D 区半圆内（含宽松点击容差） */
export function isPointNearDZone(x: number, y: number, pad = 22): boolean {
  if (x > BAULK_X + pad) return false;
  const dist = Math.hypot(x - BAULK_X, y - D_CENTER_Y);
  return dist <= D_RADIUS + pad;
}

/**
 * 将 D 区自由摆放的坐标离散划分为 3 个等效区域：
 * - D_TOP: D 区上 1/3（绿球侧）
 * - D_MID: D 区中 1/3（棕球侧）
 * - D_BOT: D 区下 1/3（黄球侧）
 * 同一区域内放置白球的效果完全一致。
 */
export function getDZoneRegion(y: number): DZoneRegion {
  const relY = (y - D_CENTER_Y) / D_RADIUS; // -1 (顶部) ~ +1 (底部)
  if (relY < -0.33) return 'D_TOP';
  if (relY > 0.33) return 'D_BOT';
  return 'D_MID';
}

export const D_ZONE_LABELS: Record<DZoneRegion, string> = {
  D_TOP: 'D区·上区（绿球侧）',
  D_MID: 'D区·中区（棕球侧）',
  D_BOT: 'D区·下区（黄球侧）',
};
