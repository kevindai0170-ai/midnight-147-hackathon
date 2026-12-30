import type {
  BallColor,
  FixedShotPresetId,
  PhysicsShotMode,
} from '../../shared/types';
import { OFFICIAL_COLOR_SPOTS, normToWorld } from '../physics/constants';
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
  /** 瞄准引导线长度（像素，关闭辅助线时仅保留数据语义） */
  guideLength: number;
  /** 是否为斯诺克解球局 */
  showCushionBounce: boolean;
  /** 锁定力度百分比（后手仅瞄准模式专用） */
  lockedPowerPercent?: number;
  /** 塞尔比超分杆未打进后，白球归位的固定归一化坐标 */
  fixedCueStopPos?: { x: number; y: number };
  /** 归一化球位定义 */
  cueBallNorm: { x: number; y: number };
  /**
   * 仅列出本球局的红球（以及有偏离原位时的特殊彩球覆盖）。
   * 严格遵循斯诺克规则：只要台面有红球，6 色彩球（黄/绿/棕/蓝/粉/黑）始终完整存在于官方点位，
   * 绝不会出现上一杆没有蓝球、下一杆为了做防守凭空多出蓝球的情况！
   */
  redsNorm: Array<{ id: string; x: number; y: number }>;
  /** 可选：对 6 色彩球中个别球的位置覆盖（若不填则默认官方标准点位） */
  colorOverrides?: Partial<Record<Exclude<BallColor, 'red'>, { x: number; y: number }>>;
}

/**
 * 全游戏 12 套固定物理球型预设库（成员 B 维护）
 * 严格遵循斯诺克球体一致性规则：
 * - 所有球局均保持完整的 6 色彩球（绿/棕/黄/蓝/粉/黑）在标准点位 + 红球；
 * - 塞尔比超分第 1 杆（selby_fin_1）与对应解球（selby_escape_1）共用完全一致的 6 彩球 + 同位置红球（利用原本就在点位上的棕球做斯诺克）；
 * - 塞尔比超分第 2 杆（selby_fin_2）与对应解球（selby_escape_2）共用完全一致的 6 彩球 + 同位置红球（利用原本就在点位上的黄球做斯诺克）。
 */
export const FIXED_SHOT_PRESETS: Record<FixedShotPresetId, FixedShotPreset> = {
  // 1. 第 2 关 · 后手方第一杆（只能瞄准，不能调力度）
  stage2_second_open: {
    id: 'stage2_second_open',
    stageIndex: 2,
    mode: 'second_aim_only',
    label: '第 2 关 · 后手第一杆（仅瞄准）',
    difficultyLabel: '适中 · 锁力',
    hintText: '后手接球：力度（58%）已锁定，仅移动鼠标瞄准并出杆！',
    pocketAssist: 1.15,
    guideLength: 420,
    showCushionBounce: false,
    lockedPowerPercent: 58,
    cueBallNorm: { x: 0.34, y: 0.42 },
    redsNorm: [{ id: 'red_1', x: 0.66, y: 0.28 }],
  },

  // 2. 第 1 关（雨夜学徒）· 3 次递增收官球型
  stage1_fin_1: {
    id: 'stage1_fin_1',
    stageIndex: 1,
    mode: 'finisher_shot',
    label: '第 1 关 · 收官第 1 杆',
    difficultyLabel: '简单',
    hintText: '近袋直球，打进红球攻右上底袋。',
    pocketAssist: 1.42,
    guideLength: 520,
    showCushionBounce: false,
    cueBallNorm: { x: 0.58, y: 0.36 },
    redsNorm: [{ id: 'red_1', x: 0.84, y: 0.16 }],
  },
  stage1_fin_2: {
    id: 'stage1_fin_2',
    stageIndex: 1,
    mode: 'finisher_shot',
    label: '第 1 关 · 收官第 2 杆',
    difficultyLabel: '中等',
    hintText: '中台切球，攻右上底袋（注意避开周边彩球）。',
    pocketAssist: 1.15,
    guideLength: 380,
    showCushionBounce: false,
    cueBallNorm: { x: 0.36, y: 0.34 },
    redsNorm: [{ id: 'red_1', x: 0.72, y: 0.24 }],
  },
  stage1_fin_3: {
    id: 'stage1_fin_3',
    stageIndex: 1,
    mode: 'finisher_shot',
    label: '第 1 关 · 收官第 3 杆',
    difficultyLabel: '较难',
    hintText: '顶库长台红球，攻右上底袋。',
    pocketAssist: 0.96,
    guideLength: 260,
    showCushionBounce: false,
    cueBallNorm: { x: 0.16, y: 0.22 },
    redsNorm: [{ id: 'red_1', x: 0.78, y: 0.20 }],
  },

  // 3. 第 2 关（威肖巫师）· 3 次递增收官球型
  stage2_fin_1: {
    id: 'stage2_fin_1',
    stageIndex: 2,
    mode: 'finisher_shot',
    label: '第 2 关 · 收官第 1 杆',
    difficultyLabel: '简单',
    hintText: '近中袋直球，轻推打进红球。',
    pocketAssist: 1.40,
    guideLength: 500,
    showCushionBounce: false,
    cueBallNorm: { x: 0.42, y: 0.42 },
    redsNorm: [{ id: 'red_1', x: 0.48, y: 0.20 }],
  },
  stage2_fin_2: {
    id: 'stage2_fin_2',
    stageIndex: 2,
    mode: 'finisher_shot',
    label: '第 2 关 · 收官第 2 杆',
    difficultyLabel: '中等',
    hintText: '下区中台斜切，攻右下底袋。',
    pocketAssist: 1.12,
    guideLength: 360,
    showCushionBounce: false,
    cueBallNorm: { x: 0.34, y: 0.66 },
    redsNorm: [{ id: 'red_1', x: 0.68, y: 0.72 }],
  },
  stage2_fin_3: {
    id: 'stage2_fin_3',
    stageIndex: 2,
    mode: 'finisher_shot',
    label: '第 2 关 · 收官第 3 杆',
    difficultyLabel: '较难',
    hintText: '反角长台薄切，攻左下底袋。',
    pocketAssist: 0.94,
    guideLength: 240,
    showCushionBounce: false,
    cueBallNorm: { x: 0.76, y: 0.68 },
    redsNorm: [{ id: 'red_1', x: 0.28, y: 0.76 }],
  },

  // 4. 第 3 关（马克·塞尔比）· 3 次递增超分球型
  // 与下方 selby_escape_1 / selby_escape_2 严格共用完全一致的 6 彩球 + 同位置红球！
  selby_fin_1: {
    id: 'selby_fin_1',
    stageIndex: 3,
    mode: 'finisher_shot',
    label: '塞尔比 · 超分第 1 杆',
    difficultyLabel: '简单',
    hintText: '超分态势：打进右上红球直接获胜；未进则由塞尔比利用台上棕球做斯诺克。',
    pocketAssist: 1.38,
    guideLength: 480,
    showCushionBounce: false,
    fixedCueStopPos: { x: 0.42, y: 0.34 },
    cueBallNorm: { x: 0.56, y: 0.44 },
    redsNorm: [{ id: 'red_1', x: 0.78, y: 0.26 }],
  },
  selby_fin_2: {
    id: 'selby_fin_2',
    stageIndex: 3,
    mode: 'finisher_shot',
    label: '塞尔比 · 超分第 2 杆',
    difficultyLabel: '中等',
    hintText: '第 2 次超分：斜切右下红球获胜；未进则由塞尔比利用台上黄球做斯诺克。',
    pocketAssist: 1.12,
    guideLength: 350,
    showCushionBounce: false,
    fixedCueStopPos: { x: 0.44, y: 0.64 },
    cueBallNorm: { x: 0.38, y: 0.68 },
    redsNorm: [{ id: 'red_1', x: 0.76, y: 0.72 }],
  },
  selby_fin_3: {
    id: 'selby_fin_3',
    stageIndex: 3,
    mode: 'finisher_shot',
    label: '塞尔比 · 超分第 3 杆',
    difficultyLabel: '较难',
    hintText: '第 3 次超分：长台进攻右下红球。',
    pocketAssist: 0.94,
    guideLength: 240,
    showCushionBounce: false,
    fixedCueStopPos: { x: 0.44, y: 0.64 },
    cueBallNorm: { x: 0.16, y: 0.80 },
    redsNorm: [{ id: 'red_1', x: 0.78, y: 0.74 }],
  },

  // 5. 马克·塞尔比 · 防守后的 2 套解球（球数、颜色、坐标与对应超分杆 100% 连续一致！）
  selby_escape_1: {
    id: 'selby_escape_1',
    stageIndex: 3,
    mode: 'selby_escape',
    label: '塞尔比防守 · 棕球后解红（第 1 次）',
    difficultyLabel: '一库解球',
    hintText: '塞尔比将白球藏在了开球线棕球后方，直线被挡！借上方库边反弹首次碰到红球即解球成功。',
    pocketAssist: 1.0,
    guideLength: 560,
    showCushionBounce: true,
    // 白球在官方棕球点(0.2064, 0.50)后方，与红球(0.78, 0.26)三点共线，直线彻底被棕球封死！
    cueBallNorm: { x: 0.1605, y: 0.5192 },
    redsNorm: [{ id: 'red_1', x: 0.78, y: 0.26 }],
  },
  selby_escape_2: {
    id: 'selby_escape_2',
    stageIndex: 3,
    mode: 'selby_escape',
    label: '塞尔比防守 · 黄球后解红（第 2 次）',
    difficultyLabel: '进阶一库解球',
    hintText: '塞尔比将白球藏在了黄球后方，直线被挡！借下方库边反弹首次碰到红球即解球成功。',
    pocketAssist: 1.0,
    guideLength: 540,
    showCushionBounce: true,
    // 白球在官方黄球点(0.2064, 0.6643)后方，与红球(0.76, 0.72)三点共线，直线被黄球封死！
    cueBallNorm: { x: 0.1621, y: 0.6598 },
    redsNorm: [{ id: 'red_1', x: 0.76, y: 0.72 }],
  },
};

const COLOR_ORDER: Array<Exclude<BallColor, 'red'>> = [
  'green',
  'brown',
  'yellow',
  'blue',
  'pink',
  'black',
];

export function createBallsFromPreset(preset: FixedShotPreset): InitialBallSpec[] {
  const cue = normToWorld(preset.cueBallNorm.x, preset.cueBallNorm.y);
  const list: InitialBallSpec[] = [{ id: 'cue', color: 'cue', x: cue.x, y: cue.y }];

  // 严格遵循斯诺克规则：6 色彩球始终完整存在且位于标准点位（不凭空增减球）
  for (const color of COLOR_ORDER) {
    const spot = preset.colorOverrides?.[color] ?? OFFICIAL_COLOR_SPOTS[color];
    const pos = normToWorld(spot.x, spot.y);
    list.push({
      id: color,
      color,
      x: pos.x,
      y: pos.y,
      isTarget: false,
    });
  }

  // 本局红球（目标球）
  for (const r of preset.redsNorm) {
    const pos = normToWorld(r.x, r.y);
    list.push({
      id: r.id,
      color: 'red',
      x: pos.x,
      y: pos.y,
      isTarget: true,
    });
  }

  return list;
}
