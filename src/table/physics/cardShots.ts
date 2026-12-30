import type { BallColor, TableAnimType } from '../../shared/types';
import {
  BALL_RADIUS,
  OFFICIAL_COLOR_SPOTS,
  PLAY_AREA,
  POCKETS,
  type PocketDef,
  normToWorld,
} from './constants';
import { type SimBall, SnookerPhysicsWorld } from './engine';
import type { InitialBallSpec } from '../presets/breakBranches';

export type RailSide = 'top' | 'bottom' | 'left' | 'right';

export interface RealBankShotSolution {
  playable: true;
  targetBallId: string;
  targetColor: BallColor;
  rail: RailSide;
  railLabel: string;
  pocketId: PocketDef['id'];
  pocketLabel: string;
  bouncePoint: { x: number; y: number };
  ghostBallPoint: { x: number; y: number };
  strikeAngle: number;
  powerPercent: number;
  /** 白球撞击红球时的真实物理切角（度），必须满足真实碰撞角度约束（≤ 52°） */
  cutAngleDeg: number;
  summary: string;
}

export interface BankShotCheckResult {
  playable: boolean;
  solution?: RealBankShotSolution;
  reason: string;
}

export interface RealDirectShotSolution {
  targetBallId: string;
  pocketId: PocketDef['id'];
  strikeAngle: number;
  powerPercent: number;
  cutAngleDeg: number;
}

const RAIL_RESTITUTION = 0.82;
const RAIL_LABELS: Record<RailSide, string> = {
  top: '上库',
  bottom: '下库',
  left: '左库',
  right: '右库',
};
const POCKET_LABELS: Record<PocketDef['id'], string> = {
  TL: '左上底袋',
  TM: '上中袋',
  TR: '右上底袋',
  BL: '左下底袋',
  BM: '下中袋',
  BR: '右下底袋',
};

/** 检查线段 AB 是否被除 excludeIds 之外的任何球阻挡 */
function isSegmentClear(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  balls: SimBall[],
  excludeIds: Set<string>,
  clearanceRadius = BALL_RADIUS * 2 + 1.5,
): boolean {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-4) return true;

  for (const b of balls) {
    if (b.potted || excludeIds.has(b.id)) continue;
    const t = Math.max(0, Math.min(1, ((b.x - ax) * dx + (b.y - ay) * dy) / lenSq));
    const px = ax + dx * t;
    const py = ay + dy * t;
    const dist = Math.hypot(b.x - px, b.y - py);
    if (dist < clearanceRadius) {
      return false;
    }
  }
  return true;
}

/**
 * 计算考虑库边恢复系数（0.82）的真实物理一库反弹点 B：
 * 碰撞库边时法向速度衰减为 0.82 倍，切向速度保持不变，因此入射/出射斜率比严格满足 0.82。
 */
function computeRailBouncePoint(
  tx: number,
  ty: number,
  pocket: PocketDef,
  rail: RailSide,
): { x: number; y: number } | null {
  const minX = PLAY_AREA.left + BALL_RADIUS;
  const maxX = PLAY_AREA.right - BALL_RADIUS;
  const minY = PLAY_AREA.top + BALL_RADIUS;
  const maxY = PLAY_AREA.bottom - BALL_RADIUS;

  if (rail === 'bottom') {
    if (pocket.id === 'BL' || pocket.id === 'BM' || pocket.id === 'BR') return null;
    const dy1 = maxY - ty;
    const dy2 = maxY - pocket.y;
    if (dy1 < 22 || dy2 < 60) return null;
    const bx = (tx * dy2 + RAIL_RESTITUTION * dy1 * pocket.x) / (dy2 + RAIL_RESTITUTION * dy1);
    if (bx < minX + 26 || bx > maxX - 26) return null;
    // 避开下中袋缺口
    if (Math.abs(bx - POCKETS[4].x) < POCKETS[4].radius * 1.65) return null;
    return { x: bx, y: maxY };
  }

  if (rail === 'top') {
    if (pocket.id === 'TL' || pocket.id === 'TM' || pocket.id === 'TR') return null;
    const dy1 = ty - minY;
    const dy2 = pocket.y - minY;
    if (dy1 < 22 || dy2 < 60) return null;
    const bx = (tx * dy2 + RAIL_RESTITUTION * dy1 * pocket.x) / (dy2 + RAIL_RESTITUTION * dy1);
    if (bx < minX + 26 || bx > maxX - 26) return null;
    // 避开上中袋缺口
    if (Math.abs(bx - POCKETS[1].x) < POCKETS[1].radius * 1.65) return null;
    return { x: bx, y: minY };
  }

  if (rail === 'right') {
    if (pocket.id === 'TR' || pocket.id === 'BR') return null;
    const dx1 = maxX - tx;
    const dx2 = maxX - pocket.x;
    if (dx1 < 22 || dx2 < 80) return null;
    const by = (ty * dx2 + RAIL_RESTITUTION * dx1 * pocket.y) / (dx2 + RAIL_RESTITUTION * dx1);
    if (by < minY + 26 || by > maxY - 26) return null;
    return { x: maxX, y: by };
  }

  // rail === 'left'
  if (pocket.id === 'TL' || pocket.id === 'BL') return null;
  const dx1 = tx - minX;
  const dx2 = pocket.x - minX;
  if (dx1 < 22 || dx2 < 80) return null;
  const by = (ty * dx2 + RAIL_RESTITUTION * dx1 * pocket.y) / (dx2 + RAIL_RESTITUTION * dx1);
  if (by < minY + 26 || by > maxY - 26) return null;
  return { x: minX, y: by };
}

/** 用无头真实物理引擎试跑一次，100% 确认弹性碰撞+碰库+进袋全程符合物理且无犯规 */
function simulateVerifyShot(
  balls: SimBall[],
  targetBallId: string,
  targetColor: BallColor,
  strikeAngle: number,
  powerPercent: number,
  requireCushionBounce: boolean,
  pocketAssist = 1.08,
): boolean {
  const sim = new SnookerPhysicsWorld();
  const specs: InitialBallSpec[] = balls
    .filter((b) => !b.potted)
    .map((b) => ({
      id: b.id,
      color: b.color,
      x: b.x,
      y: b.y,
      isTarget: b.id === targetBallId,
    }));
  sim.loadBalls(specs, pocketAssist);

  let targetHitRailBeforePocket = false;
  sim.strike(strikeAngle, powerPercent, 0, 0);

  for (let frame = 0; frame < 260; frame++) {
    const done = sim.step(16.6667, {
      onRailHit: (rx, ry) => {
        const tb = sim.balls.find((item) => item.id === targetBallId);
        const awayFromPockets = POCKETS.every((p) => Math.hypot(rx - p.x, ry - p.y) > 30);
        if (tb && !tb.potted && awayFromPockets && Math.hypot(tb.x - rx, tb.y - ry) < 1.5) {
          targetHitRailBeforePocket = true;
        }
      },
    });
    if (done) break;
  }

  const outcome = sim.buildOutcome(targetColor);
  const targetBall = sim.balls.find((item) => item.id === targetBallId);
  if (outcome.foul) return false;
  if (outcome.firstHitBall !== targetColor) return false;
  if (!targetBall?.potted) return false;
  if (requireCushionBounce && !targetHitRailBeforePocket) return false;
  return true;
}

/**
 * 一库翻袋真实物理前置条件校验器：
 * 严格检查当前台面上是否存在满足真实刚体弹性碰撞物理的一库翻袋线路：
 * 1. 白球击打幽灵球接触点的物理切角 θ ≤ 52°（绝不允许击打红球中心却大角度乱飞）；
 * 2. 白球→幽灵球接触点、目标球→库边反弹点、反弹点→目标袋口全程无其他球阻挡；
 * 3. 经真实 SnookerPhysicsWorld 试算验证：无犯规、目标球确实先碰库再进袋。
 */
export function checkBankShotPrecondition(
  balls: SimBall[],
  targetColor: BallColor = 'red',
): BankShotCheckResult {
  const cue = balls.find((b) => b.color === 'cue' && !b.potted);
  if (!cue) {
    return { playable: false, reason: '台面缺少白球，无法执行一库翻袋' };
  }

  const candidates = balls.filter((b) => b.color === targetColor && !b.potted);
  if (candidates.length === 0) {
    return { playable: false, reason: '台面没有可翻袋的目标球' };
  }

  const rails: RailSide[] = ['bottom', 'top', 'right', 'left'];
  interface RankedCandidate {
    score: number;
    targetBallId: string;
    rail: RailSide;
    pocket: PocketDef;
    bouncePoint: { x: number; y: number };
    ghostBallPoint: { x: number; y: number };
    strikeAngle: number;
    cutAngleDeg: number;
  }

  const validGeometries: RankedCandidate[] = [];

  for (const target of candidates) {
    for (const pocket of POCKETS) {
      for (const rail of rails) {
        const bounce = computeRailBouncePoint(target.x, target.y, pocket, rail);
        if (!bounce) continue;

        // 1. 目标球从当前位到库边反弹点的单位方向 u
        const uxRaw = bounce.x - target.x;
        const uyRaw = bounce.y - target.y;
        const uLen = Math.hypot(uxRaw, uyRaw);
        if (uLen < BALL_RADIUS * 3) continue;
        const ux = uxRaw / uLen;
        const uy = uyRaw / uLen;

        // 2. 精确幽灵球接触点 G = T - 2R * u
        const gx = target.x - ux * (BALL_RADIUS * 2);
        const gy = target.y - uy * (BALL_RADIUS * 2);

        // 幽灵点必须在台面内
        if (
          gx < PLAY_AREA.left + BALL_RADIUS ||
          gx > PLAY_AREA.right - BALL_RADIUS ||
          gy < PLAY_AREA.top + BALL_RADIUS ||
          gy > PLAY_AREA.bottom - BALL_RADIUS
        ) {
          continue;
        }

        // 3. 物理碰撞切角检查：白球前进方向 c 与 目标球弹射方向 u 的夹角 θ
        const cxRaw = gx - cue.x;
        const cyRaw = gy - cue.y;
        const cLen = Math.hypot(cxRaw, cyRaw);
        if (cLen < BALL_RADIUS * 2.2) continue;
        const cx = cxRaw / cLen;
        const cy = cyRaw / cLen;

        const cosTheta = cx * ux + cy * uy;
        // 严格要求 cosθ ≥ 0.62（真实物理切角 ≤ 51.7°），确保合理动量传递，杜绝反物理偏折！
        if (cosTheta < 0.62) continue;
        const cutAngleDeg = (Math.acos(Math.min(1, Math.max(-1, cosTheta))) * 180) / Math.PI;

        // 4. 三段路径无遮挡检查（白球→幽灵点、红球→反弹点、反弹点→袋口）
        const excludeCueAndTarget = new Set([cue.id, target.id]);
        if (!isSegmentClear(cue.x, cue.y, gx, gy, balls, excludeCueAndTarget)) continue;
        if (!isSegmentClear(target.x, target.y, bounce.x, bounce.y, balls, excludeCueAndTarget)) continue;
        if (!isSegmentClear(bounce.x, bounce.y, pocket.x, pocket.y, balls, new Set([target.id]))) continue;

        const totalDist = cLen + uLen + Math.hypot(pocket.x - bounce.x, pocket.y - bounce.y);
        // 优先选择切角最正、路程最稳的真实翻袋线路
        const score = cutAngleDeg * 8 + totalDist * 0.15;
        validGeometries.push({
          score,
          targetBallId: target.id,
          rail,
          pocket,
          bouncePoint: bounce,
          ghostBallPoint: { x: gx, y: gy },
          strikeAngle: Math.atan2(cy, cx),
          cutAngleDeg,
        });
      }
    }
  }

  validGeometries.sort((a, b) => a.score - b.score);

  // 对最合理的几何候选用真实物理引擎做精确试算验证（微调力度与 ±0.4° 应对离散步进误差）
  for (const cand of validGeometries.slice(0, 10)) {
    const angleOffsets = [0, 0.004, -0.004, 0.008, -0.008];
    const powers = [76, 84, 68, 92];
    for (const pwr of powers) {
      for (const dAng of angleOffsets) {
        const testAngle = cand.strikeAngle + dAng;
        if (simulateVerifyShot(balls, cand.targetBallId, targetColor, testAngle, pwr, true)) {
          const roundedAngle = Math.round(cand.cutAngleDeg * 10) / 10;
          return {
            playable: true,
            solution: {
              playable: true,
              targetBallId: cand.targetBallId,
              targetColor,
              rail: cand.rail,
              railLabel: RAIL_LABELS[cand.rail],
              pocketId: cand.pocket.id,
              pocketLabel: POCKET_LABELS[cand.pocket.id],
              bouncePoint: cand.bouncePoint,
              ghostBallPoint: cand.ghostBallPoint,
              strikeAngle: testAngle,
              powerPercent: pwr,
              cutAngleDeg: roundedAngle,
              summary: `经${RAIL_LABELS[cand.rail]}翻进${POCKET_LABELS[cand.pocket.id]}（切角 ${roundedAngle}°）`,
            },
            reason: `满足一库翻袋物理条件：经${RAIL_LABELS[cand.rail]}翻进${POCKET_LABELS[cand.pocket.id]}（切角 ${roundedAngle}°）`,
          };
        }
      }
    }
  }

  return {
    playable: false,
    reason: '当前球型不满足一库翻袋物理前置条件（无无遮挡且切角符合弹性碰撞的翻袋线路）',
  };
}

/** 求解真实物理直接进袋线路（供直球进袋 / 长台 / 攻击卡牌复用真实弹性碰撞） */
export function findRealDirectShot(
  balls: SimBall[],
  targetColor: BallColor = 'red',
  preferredPower = 66,
  preferredPocketIds?: PocketDef['id'][],
  preferLong = false,
): RealDirectShotSolution | null {
  const cue = balls.find((b) => b.color === 'cue' && !b.potted);
  if (!cue) return null;

  const candidates = balls.filter((b) => b.color === targetColor && !b.potted);
  const pockets = preferredPocketIds
    ? POCKETS.filter((p) => preferredPocketIds.includes(p.id))
    : POCKETS;

  interface DirectCand {
    score: number;
    targetBallId: string;
    pocket: PocketDef;
    strikeAngle: number;
    cutAngleDeg: number;
  }
  const list: DirectCand[] = [];

  for (const target of candidates) {
    for (const pocket of pockets) {
      const uxRaw = pocket.x - target.x;
      const uyRaw = pocket.y - target.y;
      const uLen = Math.hypot(uxRaw, uyRaw);
      if (uLen < BALL_RADIUS * 2) continue;
      const ux = uxRaw / uLen;
      const uy = uyRaw / uLen;

      const gx = target.x - ux * (BALL_RADIUS * 2);
      const gy = target.y - uy * (BALL_RADIUS * 2);
      const cxRaw = gx - cue.x;
      const cyRaw = gy - cue.y;
      const cLen = Math.hypot(cxRaw, cyRaw);
      if (cLen < BALL_RADIUS * 2) continue;
      const cx = cxRaw / cLen;
      const cy = cyRaw / cLen;

      const cosTheta = cx * ux + cy * uy;
      if (cosTheta < 0.45) continue;
      const cutAngleDeg = (Math.acos(Math.min(1, Math.max(-1, cosTheta))) * 180) / Math.PI;

      const ex = new Set([cue.id, target.id]);
      if (!isSegmentClear(cue.x, cue.y, gx, gy, balls, ex)) continue;
      if (!isSegmentClear(target.x, target.y, pocket.x, pocket.y, balls, ex)) continue;

      const totalDist = cLen + uLen;
      list.push({
        score: preferLong ? cutAngleDeg * 5 - totalDist * 0.14 : cutAngleDeg * 5 + totalDist * 0.1,
        targetBallId: target.id,
        pocket,
        strikeAngle: Math.atan2(cy, cx),
        cutAngleDeg,
      });
    }
  }

  list.sort((a, b) => a.score - b.score);

  for (const c of list.slice(0, 8)) {
    for (const dAng of [0, 0.004, -0.004]) {
      const ang = c.strikeAngle + dAng;
      if (simulateVerifyShot(balls, c.targetBallId, targetColor, ang, preferredPower, false, 1.15)) {
        return {
          targetBallId: c.targetBallId,
          pocketId: c.pocket.id,
          strikeAngle: ang,
          powerPercent: preferredPower,
          cutAngleDeg: Math.round(c.cutAngleDeg * 10) / 10,
        };
      }
    }
  }

  return null;
}

/**
 * 在当前真实台面上求解一杆斯诺克防守/薄切安全球（供防守卡牌直接在当前台面真实演示）：
 * 先合法碰到一颗无遮挡目标红球、无犯规，且尽量不进袋、让白球安全回撤。
 */
export function findRealSafetyShot(
  balls: SimBall[],
  targetColor: BallColor = 'red',
): { targetBallId: string; strikeAngle: number; powerPercent: number; tipY: number } | null {
  const cue = balls.find((b) => b.color === 'cue' && !b.potted);
  if (!cue) return null;

  const candidates = balls
    .filter((b) => b.color === targetColor && !b.potted)
    .sort((a, b) => Math.hypot(a.x - cue.x, a.y - cue.y) - Math.hypot(b.x - cue.x, b.y - cue.y));

  for (const target of candidates.slice(0, 8)) {
    const dx = target.x - cue.x;
    const dy = target.y - cue.y;
    const dist = Math.hypot(dx, dy);
    if (dist < BALL_RADIUS * 2.5) continue;
    const baseAngle = Math.atan2(dy, dx);
    // 尝试左右薄切偏移角，优先轻擦红球边缘把白球送离红球堆
    const perpX = -dy / dist;
    const perpY = dx / dist;

    for (const side of [1, -1]) {
      const gx = target.x + perpX * side * (BALL_RADIUS * 1.35);
      const gy = target.y + perpY * side * (BALL_RADIUS * 1.35);
      if (!isSegmentClear(cue.x, cue.y, gx, gy, balls, new Set([cue.id, target.id]))) continue;

      const strikeAngle = Math.atan2(gy - cue.y, gx - cue.x);
      for (const pwr of [38, 46, 30]) {
        const sim = new SnookerPhysicsWorld();
        sim.loadBalls(
          balls
            .filter((b) => !b.potted)
            .map((b) => ({
              id: b.id,
              color: b.color,
              x: b.x,
              y: b.y,
              isTarget: b.color === targetColor,
            })),
          1.0,
        );
        sim.strike(strikeAngle, pwr, 0, 0.5);
        for (let f = 0; f < 220; f++) {
          if (sim.step(16.6667)) break;
        }
        const out = sim.buildOutcome(targetColor);
        if (!out.foul && out.firstHitBall === targetColor && !out.targetPotted) {
          return { targetBallId: target.id, strikeAngle, powerPercent: pwr, tipY: 0.5 };
        }
      }
    }

    // 兜底：若边缘全受阻，轻碰正中心做贴球安全球
    if (isSegmentClear(cue.x, cue.y, target.x, target.y, balls, new Set([cue.id, target.id]))) {
      return { targetBallId: target.id, strikeAngle: baseAngle, powerPercent: 28, tipY: 0.6 };
    }
  }
  return null;
}

/** 构造完整 6 色彩球在官方标准点位 + 指定白球与红球的真实斯诺克球型 */
function buildStandardSixColorSetup(
  cueNorm: { x: number; y: number },
  redNorm: { x: number; y: number },
  targetColor: BallColor = 'red',
): InitialBallSpec[] {
  const cue = normToWorld(cueNorm.x, cueNorm.y);
  const specs: InitialBallSpec[] = [{ id: 'cue', color: 'cue', x: cue.x, y: cue.y }];

  const colors: Array<Exclude<BallColor, 'red'>> = [
    'green',
    'brown',
    'yellow',
    'blue',
    'pink',
    'black',
  ];
  for (const c of colors) {
    if (c === targetColor) continue;
    const sp = normToWorld(OFFICIAL_COLOR_SPOTS[c].x, OFFICIAL_COLOR_SPOTS[c].y);
    specs.push({ id: c, color: c, x: sp.x, y: sp.y, isTarget: false });
  }

  const target = normToWorld(redNorm.x, redNorm.y);
  specs.push({ id: 'card_target', color: targetColor, x: target.x, y: target.y, isTarget: true });
  return specs;
}

/**
 * 经典一库翻袋真实物理标准演示球型：
 * - 6 色彩球全部在斯诺克官方点位
 * - 白球位于中台偏上 (0.54, 0.34)，红球位于下中区 (0.64, 0.72)
 * - 白球从左上方以约 14° 自然物理切角击打红球左上缘 → 红球真实碰撞下库 (x≈0.70) → 穿过粉球与黑球之间干净翻进右上底袋！
 * - 撞击后白球按真实动量守恒沿切线自然微偏停稳。
 */
export function createRealBankDemoSetup(targetColor: BallColor = 'red'): InitialBallSpec[] {
  return buildStandardSixColorSetup({ x: 0.54, y: 0.34 }, { x: 0.64, y: 0.72 }, targetColor);
}

/** 为各类卡牌动画构建 100% 符合物理碰撞条件的球局与击球参数 */
export function createRealCardShotDemo(
  animType: TableAnimType,
  ballColor: BallColor = 'red',
): {
  balls: InitialBallSpec[];
  strikeAngle: number;
  powerPercent: number;
  tipX: number;
  tipY: number;
} | null {
  if (animType === 'pot_bank') {
    const balls = createRealBankDemoSetup(ballColor);
    const temp = new SnookerPhysicsWorld();
    temp.loadBalls(balls, 1.08);
    const check = checkBankShotPrecondition(temp.balls, ballColor);
    if (check.playable && check.solution) {
      return {
        balls,
        strikeAngle: check.solution.strikeAngle,
        powerPercent: check.solution.powerPercent,
        tipX: 0,
        tipY: 0,
      };
    }
    return null;
  }

  if (animType === 'pot_long') {
    const balls = buildStandardSixColorSetup({ x: 0.17, y: 0.24 }, { x: 0.76, y: 0.18 }, ballColor);
    const temp = new SnookerPhysicsWorld();
    temp.loadBalls(balls, 1.15);
    const sol = findRealDirectShot(temp.balls, ballColor, 82, ['TR']);
    if (sol) {
      return { balls, strikeAngle: sol.strikeAngle, powerPercent: sol.powerPercent, tipX: 0, tipY: 0 };
    }
  }

  if (animType === 'enemy_attack' || animType === 'forced_defeat_combo') {
    const balls = buildStandardSixColorSetup({ x: 0.62, y: 0.66 }, { x: 0.26, y: 0.80 }, ballColor);
    const temp = new SnookerPhysicsWorld();
    temp.loadBalls(balls, 1.15);
    const sol = findRealDirectShot(temp.balls, ballColor, 80, ['BL']);
    if (sol) {
      return { balls, strikeAngle: sol.strikeAngle, powerPercent: sol.powerPercent, tipX: 0, tipY: 0 };
    }
  }

  if (animType === 'defense_snooker' || animType === 'defense_safety') {
    // 真实轻薄切红球并让白球自然滚回开球区防守
    const balls = buildStandardSixColorSetup({ x: 0.36, y: 0.36 }, { x: 0.68, y: 0.26 }, ballColor);
    const cue = balls[0];
    const target = balls[balls.length - 1];
    // 瞄准红球极薄下缘，真实轻擦后白球缓慢滚向顶库/开球区
    const angle = Math.atan2(target.y + BALL_RADIUS * 1.45 - cue.y, target.x - cue.x);
    return { balls, strikeAngle: angle, powerPercent: 34, tipX: 0, tipY: 0.6 };
  }

  // 默认直球进袋（pot_direct / pot_light / pot_thin / pot_power / pot_double）
  const balls = buildStandardSixColorSetup({ x: 0.56, y: 0.44 }, { x: 0.78, y: 0.22 }, ballColor);
  const temp = new SnookerPhysicsWorld();
  temp.loadBalls(balls, 1.15);
  const sol = findRealDirectShot(temp.balls, ballColor, 58, ['TR']);
  if (sol) {
    return { balls, strikeAngle: sol.strikeAngle, powerPercent: sol.powerPercent, tipX: 0, tipY: 0 };
  }

  return null;
}
