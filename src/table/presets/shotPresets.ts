import type {
  BallColor,
  FixedShotPresetId,
  PhysicsShotMode,
} from '../../shared/types';
import { normToWorld } from '../physics/constants';
import type { InitialBallSpec } from './breakBranches';

export interface FixedShotPreset {
  id: FixedShotPresetId;
  stageIndex: 1 | 2 | 3;
  mode: Exclude<PhysicsShotMode, 'break_free'>;
  label: string;
  difficultyLabel: string;
  hintText: string;
  /** 袋口吸附容错倍率：>1 越宽容（简单），<1 越严谨（困难） */
  pocketAssist: number;
  /** 瞄准引导线长度（像素） */
  guideLength: number;
  /** 是否开启一库反弹黄金预测线（塞尔比解球专用） */
  showCushionBounce: boolean;
  /** 锁定力度百分比（后手仅瞄准模式专用） */
  lockedPowerPercent?: number;
  /** 塞尔比超分杆未打进后，白球归位的固定归一化坐标 */
  fixedCueStopPos?: { x: number; y: number };
  /** 归一化球位定义 */
  cueBallNorm: { x: number; y: number };
  objectBallsNorm: Array<{
    id: string;
    color: BallColor;
    x: number;
    y: number;
    isTarget?: boolean;
  }>;
}

/**
 * 全游戏 12 套固定物理球型预设库（成员 B 维护）
 * 严格对应 v0.7 设计提案：
 * - 后手首杆 1 套（仅瞄准）
 * - 3 关 × 3 次递增难度斩杀/超分杆 9 套
 * - 塞尔比斯诺克防守后解球 2 套
 */
export const FIXED_SHOT_PRESETS: Record<FixedShotPresetId, FixedShotPreset> = {
  // 1. 第 2 关 · 后手方第一杆（只能瞄准，不能调力度与打点）
  stage2_second_open: {
    id: 'stage2_second_open',
    stageIndex: 2,
    mode: 'second_aim_only',
    label: '第 2 关 · 后手第一杆（仅瞄准）',
    difficultyLabel: '适中 · 锁力锁点',
    hintText: '后手接球：力度（58%）与中杆已锁定，仅移动鼠标瞄准并点击出杆！打进抢先手，未进失先机。',
    pocketAssist: 1.15,
    guideLength: 420,
    showCushionBounce: false,
    lockedPowerPercent: 58,
    cueBallNorm: { x: 0.30, y: 0.56 },
    objectBallsNorm: [
      { id: 'red_target', color: 'red', x: 0.64, y: 0.34, isTarget: true },
      { id: 'blue_decor', color: 'blue', x: 0.50, y: 0.56 },
    ],
  },

  // 2. 第 1 关（雨夜学徒）· 3 次递增斩杀收官球型
  stage1_fin_1: {
    id: 'stage1_fin_1',
    stageIndex: 1,
    mode: 'finisher_shot',
    label: '第 1 关 · 斩杀第 1 杆',
    difficultyLabel: '简单',
    hintText: '对手已进入第二形态（垂头丧气）！近袋直球，轻松打进右上底袋即可获胜！',
    pocketAssist: 1.45,
    guideLength: 520,
    showCushionBounce: false,
    cueBallNorm: { x: 0.56, y: 0.38 },
    objectBallsNorm: [
      { id: 'red_target', color: 'red', x: 0.83, y: 0.16, isTarget: true },
    ],
  },
  stage1_fin_2: {
    id: 'stage1_fin_2',
    stageIndex: 1,
    mode: 'finisher_shot',
    label: '第 1 关 · 斩杀第 2 杆',
    difficultyLabel: '中等',
    hintText: '第 2 次收官机会（难度提升）：中台约 25° 切球攻右上底袋！',
    pocketAssist: 1.15,
    guideLength: 380,
    showCushionBounce: false,
    cueBallNorm: { x: 0.34, y: 0.64 },
    objectBallsNorm: [
      { id: 'red_target', color: 'red', x: 0.68, y: 0.36, isTarget: true },
      { id: 'black_decor', color: 'black', x: 0.82, y: 0.64 },
    ],
  },
  stage1_fin_3: {
    id: 'stage1_fin_3',
    stageIndex: 1,
    mode: 'finisher_shot',
    label: '第 1 关 · 斩杀第 3 杆（最后机会）',
    difficultyLabel: '较难',
    hintText: '最后一次收官机会！若失手，随后卡牌对战将必败！长台稳准打进红球！',
    pocketAssist: 0.96,
    guideLength: 260,
    showCushionBounce: false,
    cueBallNorm: { x: 0.18, y: 0.70 },
    objectBallsNorm: [
      { id: 'red_target', color: 'red', x: 0.75, y: 0.24, isTarget: true },
      { id: 'blue_guard', color: 'blue', x: 0.52, y: 0.52 },
    ],
  },

  // 3. 第 2 关（威肖巫师）· 3 次递增斩杀收官球型
  stage2_fin_1: {
    id: 'stage2_fin_1',
    stageIndex: 2,
    mode: 'finisher_shot',
    label: '第 2 关 · 斩杀第 1 杆',
    difficultyLabel: '简单',
    hintText: '对手已动摇！轻推这颗正对中袋的红球直接带走胜利！',
    pocketAssist: 1.40,
    guideLength: 500,
    showCushionBounce: false,
    cueBallNorm: { x: 0.42, y: 0.62 },
    objectBallsNorm: [
      { id: 'red_target', color: 'red', x: 0.48, y: 0.22, isTarget: true },
    ],
  },
  stage2_fin_2: {
    id: 'stage2_fin_2',
    stageIndex: 2,
    mode: 'finisher_shot',
    label: '第 2 关 · 斩杀第 2 杆',
    difficultyLabel: '中等',
    hintText: '第 2 次收官机会：绕开蓝球，斜切红球攻右下底袋！',
    pocketAssist: 1.12,
    guideLength: 360,
    showCushionBounce: false,
    cueBallNorm: { x: 0.28, y: 0.36 },
    objectBallsNorm: [
      { id: 'red_target', color: 'red', x: 0.67, y: 0.65, isTarget: true },
      { id: 'blue_guard', color: 'blue', x: 0.50, y: 0.46 },
    ],
  },
  stage2_fin_3: {
    id: 'stage2_fin_3',
    stageIndex: 2,
    mode: 'finisher_shot',
    label: '第 2 关 · 斩杀第 3 杆（最后机会）',
    difficultyLabel: '较难',
    hintText: '最后机会（失手即必败）！跨台大角度薄切攻左下底袋！',
    pocketAssist: 0.94,
    guideLength: 240,
    showCushionBounce: false,
    cueBallNorm: { x: 0.78, y: 0.30 },
    objectBallsNorm: [
      { id: 'red_target', color: 'red', x: 0.29, y: 0.70, isTarget: true },
      { id: 'brown_guard', color: 'brown', x: 0.23, y: 0.48 },
    ],
  },

  // 4. 第 3 关（马克·塞尔比）· 3 次递增超分收官球型
  selby_fin_1: {
    id: 'selby_fin_1',
    stageIndex: 3,
    mode: 'finisher_shot',
    label: '塞尔比 · 超分第 1 杆',
    difficultyLabel: '简单',
    hintText: '触发「超分」！打进直接击败塞尔比；若失手，白球将停在固定位并遭遇斯诺克防守！',
    pocketAssist: 1.38,
    guideLength: 480,
    showCushionBounce: false,
    fixedCueStopPos: { x: 0.34, y: 0.56 },
    cueBallNorm: { x: 0.44, y: 0.64 },
    objectBallsNorm: [
      { id: 'red_target', color: 'red', x: 0.49, y: 0.22, isTarget: true },
      { id: 'black_decor', color: 'black', x: 0.84, y: 0.50 },
    ],
  },
  selby_fin_2: {
    id: 'selby_fin_2',
    stageIndex: 3,
    mode: 'finisher_shot',
    label: '塞尔比 · 超分第 2 杆',
    difficultyLabel: '中等',
    hintText: '第 2 次超分！稳稳切进右上红球取胜，否则将再次落入塞尔比斯诺克陷阱！',
    pocketAssist: 1.12,
    guideLength: 350,
    showCushionBounce: false,
    fixedCueStopPos: { x: 0.28, y: 0.58 },
    cueBallNorm: { x: 0.30, y: 0.60 },
    objectBallsNorm: [
      { id: 'red_target', color: 'red', x: 0.70, y: 0.32, isTarget: true },
      { id: 'pink_guard', color: 'pink', x: 0.74, y: 0.54 },
    ],
  },
  selby_fin_3: {
    id: 'selby_fin_3',
    stageIndex: 3,
    mode: 'finisher_shot',
    label: '塞尔比 · 超分第 3 杆（生死一杆）',
    difficultyLabel: '较难',
    hintText: '第 3 次超分！打进即胜；若未打进，进入第 3 次超分卡牌战后塞尔比将击败你！',
    pocketAssist: 0.94,
    guideLength: 240,
    showCushionBounce: false,
    fixedCueStopPos: { x: 0.24, y: 0.52 },
    cueBallNorm: { x: 0.16, y: 0.32 },
    objectBallsNorm: [
      { id: 'red_target', color: 'red', x: 0.76, y: 0.68, isTarget: true },
      { id: 'black_guard', color: 'black', x: 0.84, y: 0.44 },
    ],
  },

  // 5. 马克·塞尔比 · 斯诺克防守后的 2 套固定解球球型（参考 02_超分残局.png）
  selby_escape_1: {
    id: 'selby_escape_1',
    stageIndex: 3,
    mode: 'selby_escape',
    label: '塞尔比防守 · 斯诺克解球（第 1 次）',
    difficultyLabel: '一库解球',
    hintText: '黑球挡住了直线！瞄准上方库边反弹（金色虚线）首次撞击红球即解球成功，赢得卡牌直杀机会！',
    pocketAssist: 1.0,
    guideLength: 560,
    showCushionBounce: true,
    cueBallNorm: { x: 0.24, y: 0.64 },
    objectBallsNorm: [
      { id: 'black_blocker', color: 'black', x: 0.34, y: 0.585 },
      { id: 'red_target', color: 'red', x: 0.76, y: 0.36, isTarget: true },
      { id: 'blue_decor', color: 'blue', x: 0.56, y: 0.72 },
    ],
  },
  selby_escape_2: {
    id: 'selby_escape_2',
    stageIndex: 3,
    mode: 'selby_escape',
    label: '塞尔比防守 · 斯诺克解球（第 2 次）',
    difficultyLabel: '进阶一库解球',
    hintText: '双彩球封死直线！利用上库或底库反弹首次碰到远端红球即可解围！',
    pocketAssist: 1.0,
    guideLength: 540,
    showCushionBounce: true,
    cueBallNorm: { x: 0.18, y: 0.72 },
    objectBallsNorm: [
      { id: 'green_blocker', color: 'green', x: 0.28, y: 0.64 },
      { id: 'black_blocker', color: 'black', x: 0.38, y: 0.56 },
      { id: 'red_target', color: 'red', x: 0.80, y: 0.26, isTarget: true },
    ],
  },
};

export function createBallsFromPreset(preset: FixedShotPreset): InitialBallSpec[] {
  const cue = normToWorld(preset.cueBallNorm.x, preset.cueBallNorm.y);
  const list: InitialBallSpec[] = [{ id: 'cue', color: 'cue', x: cue.x, y: cue.y }];
  for (const ob of preset.objectBallsNorm) {
    const pos = normToWorld(ob.x, ob.y);
    list.push({
      id: ob.id,
      color: ob.color,
      x: pos.x,
      y: pos.y,
      isTarget: ob.isTarget,
    });
  }
  return list;
}
