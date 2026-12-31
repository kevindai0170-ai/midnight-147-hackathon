import type { BallColor } from '../../shared/types';
import {
  BALL_PALETTE,
  BALL_POINTS,
  BALL_RADIUS,
  MAX_SIMULATION_MS,
  OFFICIAL_COLOR_SPOTS,
  PHYSICS_SUBSTEPS,
  PLAY_AREA,
  POCKETS,
  STOP_SPEED_THRESHOLD,
  normToWorld,
} from './constants';
import type { InitialBallSpec } from '../presets/breakBranches';

export interface SimBall {
  id: string;
  color: BallColor | 'cue';
  x: number;
  y: number;
  vx: number;
  vy: number;
  potted: boolean;
  isTarget: boolean;
  /** 仅母球使用：残余纵旋（高杆 <0 跟进 / 低杆 >0 拉回）与横塞（左/右） */
  spinFollow: number;
  spinSide: number;
}

export interface PhysicsCallbacks {
  onBallHit?: (x: number, y: number, impactSpeed: number) => void;
  onRailHit?: (x: number, y: number, impactSpeed: number) => void;
  onPocket?: (
    x: number,
    y: number,
    color: BallColor | 'cue',
    isCorner: boolean,
    entrySpeed: number,
  ) => void;
}

export interface ShotOutcomeSummary {
  firstHitBall: BallColor | null;
  pottedBalls: BallColor[];
  cueBallPotted: boolean;
  targetPotted: boolean;
  foul: boolean;
  /** 严格按斯诺克规则算出的合法得分（红1~黑7），扣对手血量 */
  pointsScored: number;
  /** 严格按斯诺克规则算出的犯规罚分（最低4分、最高7分），扣玩家自身血量 */
  foulPoints: number;
  /** 斯诺克犯规裁判说明 */
  foulReason?: string;
  cushionHits: number;
  cueBallFinalX: number;
  cueBallFinalY: number;
}

/** 库边弹性恢复系数（法向速度衰减倍率；物理引擎与瞄准辅助线共用单一真源） */
export const RAIL_RESTITUTION = 0.82;

export interface AimGuideResult {
  cueStart: { x: number; y: number };
  firstImpact: { x: number; y: number };
  hitBallId: string | null;
  hitBallColor: BallColor | null;
  /** 击中目标球后，目标球的预测去向 */
  objectPathEnd?: { x: number; y: number };
  /** 碰库后的一库反弹预测线（主要用于塞尔比解球） */
  cushionBounceEnd?: { x: number; y: number };
  /** 一库反弹后命中的第一颗球 ID（若未碰球则为 null） */
  bounceHitBallId?: string | null;
  /** 一库反弹后是否命中合法目标球 */
  bounceHitIsTarget?: boolean;
  /** 直线是否被非目标彩球挡住（用于提示“被斯诺克”） */
  isBlockedByNonTarget: boolean;
}

/**
 * 2D 刚体台球物理引擎（子步进防穿模 + 宽容袋口吸附 + 4 秒强停兜底）
 */
export class SnookerPhysicsWorld {
  balls: SimBall[] = [];
  isSimulating = false;
  elapsedMs = 0;
  pocketAssist = 1.15;

  firstHitBall: BallColor | null = null;
  pottedBalls: BallColor[] = [];
  cueBallPotted = false;
  cushionHits = 0;
  private cueHasHitObject = false;

  loadBalls(specs: InitialBallSpec[], pocketAssist = 1.15): void {
    this.balls = specs.map((s) => ({
      id: s.id,
      color: s.color,
      x: s.x,
      y: s.y,
      vx: 0,
      vy: 0,
      potted: false,
      isTarget: Boolean(s.isTarget),
      spinFollow: 0,
      spinSide: 0,
    }));
    this.pocketAssist = pocketAssist;
    this.isSimulating = false;
    this.elapsedMs = 0;
    this.firstHitBall = null;
    this.pottedBalls = [];
    this.cueBallPotted = false;
    this.cushionHits = 0;
    this.cueHasHitObject = false;
  }

  getCueBall(): SimBall | undefined {
    return this.balls.find((b) => b.color === 'cue');
  }

  /**
   * 发射母球
   * @param angle 弧度角
   * @param powerPercent 10~100
   * @param tipX -1 | 0 | 1（左塞/中/右塞）
   * @param tipY -1 | 0 | 1（高杆/中/低杆）
   */
  strike(angle: number, powerPercent: number, tipX: number, tipY: number): void {
    const cue = this.getCueBall();
    if (!cue || cue.potted) return;

    const clampedPower = Math.max(12, Math.min(100, powerPercent));
    // 速度范围：轻推 ~5.5 px/frame，满力 ~23 px/frame
    const speed = 4.2 + (clampedPower / 100) * 19.5;

    cue.vx = Math.cos(angle) * speed;
    cue.vy = Math.sin(angle) * speed;
    // tipY = -1 高杆(正跟进), tipY = +1 低杆(负拉回)
    cue.spinFollow = -tipY * (clampedPower / 100) * 5.2;
    cue.spinSide = tipX * (clampedPower / 100) * 0.24;

    this.isSimulating = true;
    this.elapsedMs = 0;
    this.firstHitBall = null;
    this.pottedBalls = [];
    this.cueBallPotted = false;
    this.cushionHits = 0;
    this.cueHasHitObject = false;
  }

  /** 每帧推进物理；返回 true 表示本杆已全部停稳 */
  step(dtMs: number, callbacks?: PhysicsCallbacks): boolean {
    if (!this.isSimulating) return false;

    const clampedDt = Math.min(dtMs, 34);
    this.elapsedMs += clampedDt;
    const frameScale = clampedDt / 16.6667;
    const subDt = frameScale / PHYSICS_SUBSTEPS;

    // 超过 3.2 秒后加大阻尼，4.0 秒硬停，彻底杜绝卡死
    const lateDampingBoost = this.elapsedMs > 3000 ? 0.94 : 1.0;

    for (let stepIdx = 0; stepIdx < PHYSICS_SUBSTEPS; stepIdx++) {
      // 1. 位移与台呢摩擦
      for (const b of this.balls) {
        if (b.potted) continue;
        b.x += b.vx * subDt;
        b.y += b.vy * subDt;

        // 柔和的滑动摩擦（高速滚得畅快，低速利落停住）
        const friction = Math.pow(0.985 * lateDampingBoost, subDt);
        b.vx *= friction;
        b.vy *= friction;

        // 纯粹的几何袋口落袋判定（移除反物理袋口引力加速，严格满足能量守恒）
        for (const p of POCKETS) {
          const dx = p.x - b.x;
          const dy = p.y - b.y;
          const dist = Math.hypot(dx, dy);
          const effectiveR = p.radius * (b.color === 'cue' ? 0.92 : this.pocketAssist);

          if (dist < effectiveR) {
            const entrySpeed = Math.hypot(b.vx, b.vy);
            b.potted = true;
            b.vx = 0;
            b.vy = 0;
            if (b.color === 'cue') {
              this.cueBallPotted = true;
            } else {
              this.pottedBalls.push(b.color);
            }
            callbacks?.onPocket?.(p.x, p.y, b.color, p.isCorner, entrySpeed);
            break;
          }
        }
      }

      // 2. 库边碰撞反弹（避开袋口缺口）
      for (const b of this.balls) {
        if (b.potted) continue;
        const nearPocket = POCKETS.some((p) => Math.hypot(b.x - p.x, b.y - p.y) < p.radius * 1.25);
        if (nearPocket) continue;

        let hitRail = false;
        let railImpact = 0;
        const minX = PLAY_AREA.left + BALL_RADIUS;
        const maxX = PLAY_AREA.right - BALL_RADIUS;
        const minY = PLAY_AREA.top + BALL_RADIUS;
        const maxY = PLAY_AREA.bottom - BALL_RADIUS;

        // 连续子步进精确过界反射（保留越界剩余时间 * RAIL_RESTITUTION，消除高球速碰库偏移）
        if (b.x < minX) {
          const over = minX - b.x;
          b.x = minX + over * RAIL_RESTITUTION;
          railImpact = Math.abs(b.vx);
          b.vx = Math.abs(b.vx) * RAIL_RESTITUTION;
          if (b.color === 'cue' && b.spinSide !== 0) {
            b.vy += b.spinSide * railImpact * 0.55;
            b.spinSide *= 0.4;
          }
          hitRail = true;
        } else if (b.x > maxX) {
          const over = b.x - maxX;
          b.x = maxX - over * RAIL_RESTITUTION;
          railImpact = Math.abs(b.vx);
          b.vx = -Math.abs(b.vx) * RAIL_RESTITUTION;
          if (b.color === 'cue' && b.spinSide !== 0) {
            b.vy -= b.spinSide * railImpact * 0.55;
            b.spinSide *= 0.4;
          }
          hitRail = true;
        }

        if (b.y < minY) {
          const over = minY - b.y;
          b.y = minY + over * RAIL_RESTITUTION;
          railImpact = Math.max(railImpact, Math.abs(b.vy));
          b.vy = Math.abs(b.vy) * RAIL_RESTITUTION;
          if (b.color === 'cue' && b.spinSide !== 0) {
            b.vx += b.spinSide * railImpact * 0.55;
            b.spinSide *= 0.4;
          }
          hitRail = true;
        } else if (b.y > maxY) {
          const over = b.y - maxY;
          b.y = maxY - over * RAIL_RESTITUTION;
          railImpact = Math.max(railImpact, Math.abs(b.vy));
          b.vy = -Math.abs(b.vy) * RAIL_RESTITUTION;
          if (b.color === 'cue' && b.spinSide !== 0) {
            b.vx -= b.spinSide * railImpact * 0.55;
            b.spinSide *= 0.4;
          }
          hitRail = true;
        }

        if (hitRail && railImpact > 0.4) {
          this.cushionHits += 1;
          callbacks?.onRailHit?.(b.x, b.y, railImpact);
        }
      }

      // 3. 球与球完全弹性碰撞
      const minDist = BALL_RADIUS * 2;
      for (let i = 0; i < this.balls.length; i++) {
        const a = this.balls[i];
        if (a.potted) continue;
        for (let j = i + 1; j < this.balls.length; j++) {
          const b = this.balls[j];
          if (b.potted) continue;

          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dist = Math.hypot(dx, dy);
          if (dist === 0 || dist >= minDist) continue;

          const nx = dx / dist;
          const ny = dy / dist;
          const overlap = minDist - dist;

          // 分离重叠防止粘球
          a.x -= nx * (overlap * 0.5 + 0.01);
          a.y -= ny * (overlap * 0.5 + 0.01);
          b.x += nx * (overlap * 0.5 + 0.01);
          b.y += ny * (overlap * 0.5 + 0.01);

          const rvx = b.vx - a.vx;
          const rvy = b.vy - a.vy;
          const velAlongNormal = rvx * nx + rvy * ny;
          if (velAlongNormal > 0) continue;

          const restitution = 0.94;
          const impulse = (-(1 + restitution) * velAlongNormal) / 2;
          a.vx -= impulse * nx;
          a.vy -= impulse * ny;
          b.vx += impulse * nx;
          b.vy += impulse * ny;

          const impactSpeed = Math.abs(velAlongNormal);
          if (impactSpeed > 0.35) {
            callbacks?.onBallHit?.((a.x + b.x) / 2, (a.y + b.y) / 2, impactSpeed);
          }

          // 记录白球首次碰到的球 + 高低杆纵旋效果
          if (a.color === 'cue' || b.color === 'cue') {
            const cue = a.color === 'cue' ? a : b;
            const other = a.color === 'cue' ? b : a;
            if (this.firstHitBall === null && other.color !== 'cue') {
              this.firstHitBall = other.color;
            }
            if (!this.cueHasHitObject && cue.spinFollow !== 0) {
              this.cueHasHitObject = true;
              const dirX = a.color === 'cue' ? nx : -nx;
              const dirY = a.color === 'cue' ? ny : -ny;
              // 严格遵循实心刚体球角动量转化上限（2/7 ≈ 0.28 倍撞击速度），绝不违反能量守恒
              const maxTransfer = impactSpeed * 0.27;
              const clampedSpin = Math.max(-maxTransfer, Math.min(maxTransfer, cue.spinFollow * 0.35));
              cue.vx += dirX * clampedSpin;
              cue.vy += dirY * clampedSpin;
              cue.spinFollow = 0;
            }
          }
        }
      }
    }

    // 检查是否全部停稳或触发 4 秒硬超时
    let anyMoving = false;
    for (const b of this.balls) {
      if (b.potted) continue;
      const spd = Math.hypot(b.vx, b.vy);
      if (spd < STOP_SPEED_THRESHOLD || this.elapsedMs >= MAX_SIMULATION_MS) {
        b.vx = 0;
        b.vy = 0;
      } else {
        anyMoving = true;
      }
    }

    if (!anyMoving) {
      this.isSimulating = false;
      return true;
    }
    return false;
  }

  /**
   * 严格按斯诺克规则结算本杆得分与犯规罚分：
   * - 必须先碰到目标球（当前默认目标球为红球 ballOn = 'red'）
   * - 空杆未碰球：犯规，罚分 max(4, 目标球分) = 4
   * - 先碰非目标球：犯规，罚分 max(4, 首碰球分, 进袋球分)
   * - 白球落袋：犯规，罚分 max(4, 首碰球分, 进袋球分)
   * - 误进非目标彩球：犯规，罚分 max(4, 误进球分, 首碰球分)
   * - 合法进球（无犯规）：得分 = 所有进袋目标球分值之和（红球每颗 1 分）
   */
  buildOutcome(ballOn: BallColor | 'any_color' = 'red'): ShotOutcomeSummary {
    const cue = this.getCueBall();
    const isBallValidOn = (c: BallColor) =>
      ballOn === 'any_color' ? c !== 'red' : c === ballOn;

    const ballOnValue = ballOn === 'any_color' ? 4 : BALL_POINTS[ballOn];
    const firstHitValue = this.firstHitBall ? BALL_POINTS[this.firstHitBall] : 0;
    const maxPottedValue = this.pottedBalls.reduce(
      (acc, c) => Math.max(acc, BALL_POINTS[c]),
      0,
    );

    const wrongPotted = this.pottedBalls.filter((c) => !isBallValidOn(c));
    const multiDifferentColors =
      ballOn === 'any_color' && new Set(this.pottedBalls).size > 1;

    let foul = false;
    let foulReason: string | undefined;

    if (this.cueBallPotted) {
      foul = true;
      foulReason = '白球落袋';
    } else if (this.firstHitBall === null) {
      foul = true;
      foulReason = '未碰到目标球';
    } else if (!isBallValidOn(this.firstHitBall)) {
      foul = true;
      foulReason = `先碰${BALL_PALETTE[this.firstHitBall].label}`;
    } else if (wrongPotted.length > 0) {
      foul = true;
      foulReason = `误进${BALL_PALETTE[wrongPotted[0]].label}`;
    } else if (multiDifferentColors) {
      foul = true;
      foulReason = '同时打进多颗彩球';
    }

    const foulPoints = foul
      ? Math.max(4, ballOnValue, firstHitValue, maxPottedValue)
      : 0;

    const validPotted = this.pottedBalls.filter((c) => isBallValidOn(c));
    const pointsScored = foul
      ? 0
      : validPotted.reduce((sum, c) => sum + BALL_POINTS[c], 0);

    return {
      firstHitBall: this.firstHitBall,
      pottedBalls: [...this.pottedBalls],
      cueBallPotted: this.cueBallPotted,
      targetPotted: !foul && validPotted.length > 0,
      foul,
      pointsScored,
      foulPoints,
      foulReason,
      cushionHits: this.cushionHits,
      cueBallFinalX: cue?.x ?? PLAY_AREA.left + PLAY_AREA.width * 0.3,
      cueBallFinalY: cue?.y ?? PLAY_AREA.top + PLAY_AREA.height * 0.5,
    };
  }

  /**
   * 遵循斯诺克规则：只要台面仍有红球，落袋的彩球立即放回官方置球点（若点位被占则微偏移空位）
   */
  respotPottedColors(): void {
    const redsRemaining = this.balls.some((b) => b.color === 'red' && !b.potted);
    if (!redsRemaining) return;

    for (const b of this.balls) {
      if (b.color === 'cue' || b.color === 'red' || !b.potted) continue;
      const spotNorm = OFFICIAL_COLOR_SPOTS[b.color];
      const spotWorld = normToWorld(spotNorm.x, spotNorm.y);
      let rx = spotWorld.x;
      const ry = spotWorld.y;

      // 若原置球点被其他球占住，沿水平方向微找最近空位避免重叠
      for (let tries = 0; tries < 10; tries++) {
        const occupied = this.balls.some(
          (other) =>
            other.id !== b.id &&
            !other.potted &&
            Math.hypot(other.x - rx, other.y - ry) < BALL_RADIUS * 2.1,
        );
        if (!occupied) break;
        rx -= BALL_RADIUS * 2.2;
      }

      b.potted = false;
      b.x = rx;
      b.y = ry;
      b.vx = 0;
      b.vy = 0;
    }
  }
}

/**
 * 瞄准辅助线计算（精确球体扫掠碰撞 + 目标球去向 + 可选一库反弹线）
 */
export function computeAimGuide(
  balls: SimBall[],
  angle: number,
  maxLength: number,
  showOneCushion: boolean,
): AimGuideResult | null {
  const cue = balls.find((b) => b.color === 'cue' && !b.potted);
  if (!cue) return null;

  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  const minX = PLAY_AREA.left + BALL_RADIUS;
  const maxX = PLAY_AREA.right - BALL_RADIUS;
  const minY = PLAY_AREA.top + BALL_RADIUS;
  const maxY = PLAY_AREA.bottom - BALL_RADIUS;

  // 1. 求到库边的最短距离
  let railT = maxLength;
  let hitVerticalRail = false;
  if (dx < -1e-6) {
    const t = (minX - cue.x) / dx;
    if (t > 0 && t < railT) {
      railT = t;
      hitVerticalRail = true;
    }
  } else if (dx > 1e-6) {
    const t = (maxX - cue.x) / dx;
    if (t > 0 && t < railT) {
      railT = t;
      hitVerticalRail = true;
    }
  }

  if (dy < -1e-6) {
    const t = (minY - cue.y) / dy;
    if (t > 0 && t < railT) {
      railT = t;
      hitVerticalRail = false;
    }
  } else if (dy > 1e-6) {
    const t = (maxY - cue.y) / dy;
    if (t > 0 && t < railT) {
      railT = t;
      hitVerticalRail = false;
    }
  }

  // 2. 求到最近球体的扫掠碰撞距离（半径 = 2 * BALL_RADIUS）
  const combinedR = BALL_RADIUS * 2;
  let bestBallT = railT;
  let hitBall: SimBall | null = null;

  for (const b of balls) {
    if (b.color === 'cue' || b.potted) continue;
    const ocx = b.x - cue.x;
    const ocy = b.y - cue.y;
    const proj = ocx * dx + ocy * dy;
    if (proj <= 0) continue;
    const perpSq = ocx * ocx + ocy * ocy - proj * proj;
    if (perpSq >= combinedR * combinedR) continue;
    const thc = Math.sqrt(combinedR * combinedR - perpSq);
    const t = proj - thc;
    if (t > 0 && t < bestBallT) {
      bestBallT = t;
      hitBall = b;
    }
  }

  const impactX = cue.x + dx * bestBallT;
  const impactY = cue.y + dy * bestBallT;

  let objectPathEnd: { x: number; y: number } | undefined;
  let cushionBounceEnd: { x: number; y: number } | undefined;
  let bounceHitBallId: string | null = null;
  let bounceHitIsTarget = false;

  if (hitBall) {
    const odx = hitBall.x - impactX;
    const ody = hitBall.y - impactY;
    const olen = Math.hypot(odx, ody) || 1;
    const uox = odx / olen;
    const uoy = ody / olen;
    let previewLen = Math.min(280, maxLength * 0.6);
    if (uox < -1e-6) previewLen = Math.min(previewLen, (minX - hitBall.x) / uox);
    if (uox > 1e-6) previewLen = Math.min(previewLen, (maxX - hitBall.x) / uox);
    if (uoy < -1e-6) previewLen = Math.min(previewLen, (minY - hitBall.y) / uoy);
    if (uoy > 1e-6) previewLen = Math.min(previewLen, (maxY - hitBall.y) / uoy);
    previewLen = Math.max(0, previewLen);
    objectPathEnd = {
      x: hitBall.x + uox * previewLen,
      y: hitBall.y + uoy * previewLen,
    };
  } else if (showOneCushion && railT < maxLength) {
    // 袋口缺口处不绘制假反弹线（真实物理中白球会直接落袋）
    const hitsPocketMouth = POCKETS.some(
      (p) => Math.hypot(impactX - p.x, impactY - p.y) < p.radius * 1.25,
    );

    if (!hitsPocketMouth) {
      // 严格与 SnookerPhysicsWorld.step() 一致：法向速度 * RAIL_RESTITUTION (0.82)，切向速度不变
      const rdxRaw = hitVerticalRail ? -dx * RAIL_RESTITUTION : dx;
      const rdyRaw = hitVerticalRail ? dy : -dy * RAIL_RESTITUTION;
      const rLen = Math.hypot(rdxRaw, rdyRaw) || 1;
      const rdx = rdxRaw / rLen;
      const rdy = rdyRaw / rLen;

      const remLen = 960;
      let bounceT = remLen;

      // 先裁切到第二条库边
      if (rdx < -1e-6) bounceT = Math.min(bounceT, (minX - impactX) / rdx);
      if (rdx > 1e-6) bounceT = Math.min(bounceT, (maxX - impactX) / rdx);
      if (rdy < -1e-6) bounceT = Math.min(bounceT, (minY - impactY) / rdy);
      if (rdy > 1e-6) bounceT = Math.min(bounceT, (maxY - impactY) / rdy);

      // 检查一库反弹线上是否命中球（取最近的一颗）
      let bouncedBall: SimBall | null = null;
      for (const b of balls) {
        if (b.color === 'cue' || b.potted) continue;
        const ocx = b.x - impactX;
        const ocy = b.y - impactY;
        const proj = ocx * rdx + ocy * rdy;
        if (proj <= 0) continue;
        const perpSq = ocx * ocx + ocy * ocy - proj * proj;
        if (perpSq >= combinedR * combinedR) continue;
        const thc = Math.sqrt(combinedR * combinedR - perpSq);
        const t = proj - thc;
        if (t > 0 && t < bounceT) {
          bounceT = t;
          bouncedBall = b;
        }
      }

      const bEndX = impactX + rdx * Math.max(0, bounceT);
      const bEndY = impactY + rdy * Math.max(0, bounceT);
      cushionBounceEnd = { x: bEndX, y: bEndY };

      if (bouncedBall) {
        bounceHitBallId = bouncedBall.id;
        bounceHitIsTarget = bouncedBall.isTarget;
      }
    }
  }

  return {
    cueStart: { x: cue.x, y: cue.y },
    firstImpact: { x: impactX, y: impactY },
    hitBallId: hitBall?.id ?? null,
    hitBallColor: hitBall && hitBall.color !== 'cue' ? hitBall.color : null,
    objectPathEnd,
    cushionBounceEnd,
    bounceHitBallId,
    bounceHitIsTarget,
    isBlockedByNonTarget: Boolean(hitBall && !hitBall.isTarget),
  };
}
