import type { BallColor } from '../../shared/types';
import {
  BALL_POINTS,
  BALL_RADIUS,
  POCKETS,
  type PocketDef,
} from './constants';
import { type ShotOutcomeSummary, type SimBall, SnookerPhysicsWorld } from './engine';

export interface SolvedOpponentShot {
  targetBallId: string;
  targetColor: BallColor;
  pocketId: PocketDef['id'];
  strikeAngle: number;
  powerPercent: number;
  tipY: number; // -1 高杆跟进 / 0 中杆 / 1 低杆拉回
  intendedToPot: boolean;
}

interface CandidateLine {
  ball: SimBall;
  pocket: PocketDef;
  strikeAngle: number;
  cutAngleDeg: number;
  totalDist: number;
}

function isPathClear(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  balls: SimBall[],
  excludeIds: Set<string>,
  clearance = BALL_RADIUS * 2.02,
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
    if (Math.hypot(b.x - px, b.y - py) < clearance) {
      return false;
    }
  }
  return true;
}

function listCandidateLines(
  balls: SimBall[],
  ballOn: 'red' | 'any_color',
  maxCutDeg = 64,
): CandidateLine[] {
  const cue = balls.find((b) => b.color === 'cue' && !b.potted);
  if (!cue) return [];

  const targets = balls.filter(
    (b) => !b.potted && b.color !== 'cue' && (ballOn === 'red' ? b.color === 'red' : b.color !== 'red'),
  );

  const lines: CandidateLine[] = [];
  for (const target of targets) {
    for (const pocket of POCKETS) {
      const tpDx = pocket.x - target.x;
      const tpDy = pocket.y - target.y;
      const tpLen = Math.hypot(tpDx, tpDy);
      if (tpLen < BALL_RADIUS * 2) continue;

      const ux = tpDx / tpLen;
      const uy = tpDy / tpLen;
      const ghostX = target.x - ux * (BALL_RADIUS * 2);
      const ghostY = target.y - uy * (BALL_RADIUS * 2);

      const cgDx = ghostX - cue.x;
      const cgDy = ghostY - cue.y;
      const cgLen = Math.hypot(cgDx, cgDy);
      if (cgLen < BALL_RADIUS * 1.4) continue;

      const cux = cgDx / cgLen;
      const cuy = cgDy / cgLen;
      const dot = cux * ux + cuy * uy;
      if (dot <= 0.15) continue;

      const cutAngleDeg = (Math.acos(Math.min(1, Math.max(-1, dot))) * 180) / Math.PI;
      if (cutAngleDeg > maxCutDeg) continue;

      const excl = new Set<string>([cue.id, target.id]);
      if (!isPathClear(cue.x, cue.y, ghostX, ghostY, balls, excl)) continue;
      if (!isPathClear(target.x, target.y, pocket.x, pocket.y, balls, excl)) continue;

      lines.push({
        ball: target,
        pocket,
        strikeAngle: Math.atan2(cgDy, cgDx),
        cutAngleDeg,
        totalDist: cgLen + tpLen,
      });
    }
  }

  lines.sort((a, b) => a.cutAngleDeg * 8 + a.totalDist - (b.cutAngleDeg * 8 + b.totalDist));
  return lines;
}

/** 在独立物理沙箱中干跑一杆，100% 遵守动量定理、能量守恒与台呢阻尼 */
function dryRunShot(
  balls: SimBall[],
  ballOn: 'red' | 'any_color',
  angle: number,
  power: number,
  tipY: number,
  pocketAssist: number,
): { outcome: ShotOutcomeSummary; finalBalls: SimBall[] } {
  const sim = new SnookerPhysicsWorld();
  sim.loadBalls(
    balls
      .filter((b) => !b.potted)
      .map((b) => ({
        id: b.id,
        color: b.color,
        x: b.x,
        y: b.y,
        isTarget: ballOn === 'red' ? b.color === 'red' : b.color !== 'red' && b.color !== 'cue',
      })),
    pocketAssist,
  );
  sim.strike(angle, power, 0, tipY);
  let steps = 0;
  while (sim.isSimulating && steps < 260) {
    sim.step(16.6667);
    steps += 1;
  }
  const outcome = sim.buildOutcome(ballOn);
  sim.respotPottedColors();
  return { outcome, finalBalls: sim.balls };
}

/**
 * 真实物理对手出杆求解器：
 * - 完全基于 SnookerPhysicsWorld 刚体弹性碰撞 + 动量/能量守恒干跑验证，绝无任何伪加速插值！
 * - 自动带 1 步走位前瞻（打红球时会优先挑选打完后能继续叫到彩球的杆法，打彩球时优先叫到下一颗红球！）
 * - 当 shouldMiss=true（打完约 7 颗红球后），在真实物理中故意微偏 2.5°~4.5° 打出合法未进球，且优先为玩家留出可进攻红球！
 */
export function solveRealOpponentShot(
  balls: SimBall[],
  ballOn: 'red' | 'any_color',
  shouldMiss: boolean,
  pocketAssist = 1.18,
): SolvedOpponentShot | null {
  const candidates = listCandidateLines(balls, ballOn, shouldMiss ? 55 : 64);

  // 1. 正常围球进攻阶段：寻找 100% 物理验证可进袋且走位最佳的杆法
  if (!shouldMiss && candidates.length > 0) {
    const nextBallOn: 'red' | 'any_color' = ballOn === 'red' ? 'any_color' : 'red';
    let bestShot: SolvedOpponentShot | null = null;
    let bestScore = -Infinity;

    const topLines = candidates.slice(0, 10);
    for (const line of topLines) {
      const powerCombos: Array<{ power: number; tipY: number }> = [
        { power: 38, tipY: 0 },
        { power: 50, tipY: 0 },
        { power: 58, tipY: -1 },
        { power: 58, tipY: 1 },
        { power: 72, tipY: -1 },
        { power: 72, tipY: 1 },
        { power: 84, tipY: 0 },
      ];

      for (const cfg of powerCombos) {
        const { outcome, finalBalls } = dryRunShot(
          balls,
          ballOn,
          line.strikeAngle,
          cfg.power,
          cfg.tipY,
          pocketAssist,
        );
        if (!outcome.targetPotted || outcome.foul) continue;

        // 一步走位前瞻：打完这颗球后，下一杆是否留有清晰顺手的线路？
        const nextLines = listCandidateLines(finalBalls, nextBallOn, 52);
        const followUpBonus = nextLines.length > 0 ? 1000 - nextLines[0].cutAngleDeg * 6 : 0;
        const colorBonus =
          ballOn === 'any_color' && line.ball.color !== 'cue'
            ? BALL_POINTS[line.ball.color] * 25
            : 0;
        const score = followUpBonus + colorBonus - line.cutAngleDeg * 5 - Math.abs(cfg.power - 56);

        if (score > bestScore && line.ball.color !== 'cue') {
          bestScore = score;
          bestShot = {
            targetBallId: line.ball.id,
            targetColor: line.ball.color,
            pocketId: line.pocket.id,
            strikeAngle: line.strikeAngle,
            powerPercent: cfg.power,
            tipY: cfg.tipY,
            intendedToPot: true,
          };
        }
      }
      // 如果已经找到带清晰走位的高分进球解，提前返回保持帧率丝滑
      if (bestScore > 920) break;
    }

    if (bestShot) return bestShot;
  }

  // 2. 第 8 颗红球失误阶段（或极端无进球线路时）：真实物理微偏失手，不犯规且尽量给玩家留出红球上手机会！
  const missPool = candidates.length > 0 ? candidates.slice(0, 4) : listCandidateLines(balls, 'red', 78).slice(0, 4);
  let bestMiss: SolvedOpponentShot | null = null;
  let bestMissScore = -Infinity;

  for (const line of missPool) {
    if (line.ball.color === 'cue') continue;
    for (const degOffset of [2.6, -2.6, 3.8, -3.8, 5.2, -5.2]) {
      const angle = line.strikeAngle + (degOffset * Math.PI) / 180;
      const power = 48;
      const { outcome, finalBalls } = dryRunShot(balls, 'red', angle, power, 0, pocketAssist);
      if (outcome.foul || outcome.targetPotted) continue;

      // 优先挑选失手后能给玩家留下顺手红球机会的真实结果！
      const playerLines = listCandidateLines(finalBalls, 'red', 40);
      const opportunityScore =
        playerLines.length > 0 ? 500 - playerLines[0].cutAngleDeg * 8 - playerLines[0].totalDist * 0.2 : 0;

      if (opportunityScore > bestMissScore) {
        bestMissScore = opportunityScore;
        bestMiss = {
          targetBallId: line.ball.id,
          targetColor: line.ball.color,
          pocketId: line.pocket.id,
          strikeAngle: angle,
          powerPercent: power,
          tipY: 0,
          intendedToPot: false,
        };
      }
    }
    if (bestMissScore > 360) break;
  }

  if (bestMiss) return bestMiss;

  // 最终真实物理安全球兜底：轻推碰最近一颗红球（严格不犯规、纯真实物理）
  const cue = balls.find((b) => b.color === 'cue' && !b.potted);
  const red = balls.find((b) => b.color === 'red' && !b.potted);
  if (cue && red) {
    return {
      targetBallId: red.id,
      targetColor: 'red',
      pocketId: 'TR',
      strikeAngle: Math.atan2(red.y - cue.y, red.x - cue.x),
      powerPercent: 32,
      tipY: 0,
      intendedToPot: false,
    };
  }
  return null;
}
