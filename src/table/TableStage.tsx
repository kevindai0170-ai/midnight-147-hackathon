import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  BallColor,
  DZoneRegion,
  PhysicsShotRequest,
  PhysicsShotResult,
  TableAnimCommand,
  TableStageProps,
} from '../shared/types';
import { soundManager } from '../audio/soundManager';
import {
  BALL_RADIUS,
  BAULK_X,
  D_CENTER_Y,
  D_RADIUS,
  D_ZONE_LABELS,
  PLAY_AREA,
  POCKETS,
  TABLE_HEIGHT,
  TABLE_WIDTH,
  clampToDZone,
  getDZoneRegion,
  isPointNearDZone,
  normToWorld,
  worldToNorm,
} from './physics/constants';
import { SnookerPhysicsWorld, computeAimGuide } from './physics/engine';
import {
  BREAK_BRANCH_TABLE,
  createBreakRackBalls,
  resolveBreakBranch,
} from './presets/breakBranches';
import { FIXED_SHOT_PRESETS, createBallsFromPreset } from './presets/shotPresets';
import {
  type FloatingPopup,
  type SparkParticle,
  renderSnookerTable,
} from './render/tableRenderer';

interface ExtendedTableStageProps extends TableStageProps {
  /** 仅调试模式使用：开启 D 区 3 分区可视化网格 */
  showDZoneDebug?: boolean;
  /** 强制重摆计数器（调试用） */
  resetNonce?: number;
}

interface ActiveScriptAnim {
  cmd: TableAnimCommand;
  elapsedMs: number;
  durationMs: number;
  fromCue: { x: number; y: number };
  targetBallStart: { x: number; y: number };
  targetPocket: { x: number; y: number };
  midBounce?: { x: number; y: number };
  cueEnd: { x: number; y: number };
  impactFired: boolean;
  pocketFired: boolean;
}

interface CueGlideAnim {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  elapsedMs: number;
  durationMs: number;
  pendingResult: PhysicsShotResult;
}

const SPIN_LABELS: Record<string, string> = {
  '-1,-1': '高左塞',
  '0,-1': '高杆',
  '1,-1': '高右塞',
  '-1,0': '中左塞',
  '0,0': '中杆',
  '1,0': '中右塞',
  '-1,1': '低左塞',
  '0,1': '低杆',
  '1,1': '低右塞',
};

/**
 * 午夜 147 — 成员 B 核心球桌组件（严格实现 TableStageProps 契约）
 *
 * 支持 5 大模式：
 * 1. 先手开球（break_free）：D区自由放白球（底层3分区）+ 力度 + 9宫格打点 → 6分支
 * 2. 后手第一杆（second_aim_only）：锁定力度与打点，仅允许瞄准 → 打进/未进 2分支
 * 3. 常规/塞尔比斩杀收官杆（finisher_shot）：每关 3 套递增固定球型 + 塞尔比未进定格固定位
 * 4. 塞尔比斯诺克防守演出 & 真实物理解球（selby_snooker_defense / selby_escape）
 * 5. 卡牌对战脚本进袋/防守/必败演出（TableAnimCommand）
 */
export function TableStage({
  phase,
  redsLeft,
  tableTagLabels = [],
  lastAnim,
  pendingShot,
  onAnimComplete,
  onShotComplete,
  showDZoneDebug = false,
  resetNonce = 0,
}: ExtendedTableStageProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const worldRef = useRef(new SnookerPhysicsWorld());

  const [powerPercent, setPowerPercent] = useState(55);
  const [tipX, setTipX] = useState<number>(0); // -1 | 0 | 1
  const [tipY, setTipY] = useState<number>(0); // -1 | 0 | 1
  const [dZone, setDZone] = useState<DZoneRegion>('D_MID');
  const [shotLocked, setShotLocked] = useState(false);
  const [statusBanner, setStatusBanner] = useState<string>('');

  const aimAngleRef = useRef(0);
  const draggingCueRef = useRef(false);
  const particlesRef = useRef<SparkParticle[]>([]);
  const popupsRef = useRef<FloatingPopup[]>([]);
  const shakeRef = useRef(0);
  const activeScriptRef = useRef<ActiveScriptAnim | null>(null);
  const cueGlideRef = useRef<CueGlideAnim | null>(null);
  const handledAnimIdRef = useRef<string | null>(null);
  const activeRequestRef = useRef<PhysicsShotRequest | null>(null);
  const strikeMetaRef = useRef<{
    dZone: DZoneRegion;
    powerPercent: number;
    tipX: number;
    tipY: number;
  }>({ dZone: 'D_MID', powerPercent: 55, tipX: 0, tipY: 0 });

  // 初始化音效（懒加载，无阻断）
  useEffect(() => {
    void soundManager.init();
  }, []);

  const spawnSparks = useCallback((x: number, y: number, color: string, count = 10) => {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 1.2 + Math.random() * 4.2;
      particlesRef.current.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        life: 0.35 + Math.random() * 0.25,
        maxLife: 0.6,
        color,
        size: 2.5 + Math.random() * 2.5,
      });
    }
  }, []);

  const spawnPopup = useCallback(
    (x: number, y: number, text: string, color = '#E2B857', subText?: string, isCrit = false) => {
      popupsRef.current.push({
        x,
        y,
        text,
        subText,
        color,
        life: 1.15,
        maxLife: 1.15,
        isCrit,
      });
    },
    [],
  );

  // 当前交互是否处于真实物理可操作态
  const isPhysicsInteractive = Boolean(
    pendingShot &&
      (phase === 'OPENING_BREAK' ||
        phase === 'OPENING_SECOND_SHOT' ||
        phase === 'FINISHER_SHOT' ||
        phase === 'SELBY_ESCAPE_SHOT'),
  );

  const isBreakMode = Boolean(pendingShot?.mode === 'break_free' && isPhysicsInteractive);
  const lockPowerAndSpin = Boolean(pendingShot?.lockPowerAndSpin);

  // 加载物理请求对应的固定球型（或 D 区开球摆球）
  useEffect(() => {
    if (!pendingShot) {
      activeRequestRef.current = null;
      return;
    }

    activeRequestRef.current = pendingShot;
    activeScriptRef.current = null;
    cueGlideRef.current = null;
    setShotLocked(false);

    if (pendingShot.mode === 'break_free') {
      const rack = createBreakRackBalls();
      worldRef.current.loadBalls(rack, 1.05);
      const cue = worldRef.current.getCueBall();
      if (cue) {
        setDZone(getDZoneRegion(cue.y));
      }
      aimAngleRef.current = 0; // 默认直指右侧红球堆
      setPowerPercent(68);
      setTipX(0);
      setTipY(0);
      setStatusBanner('先手开球：可在 D 区自由拖动白球，选好力度与打点后点击出杆');
      return;
    }

    if (pendingShot.presetId) {
      const preset = FIXED_SHOT_PRESETS[pendingShot.presetId];
      if (preset) {
        const balls = createBallsFromPreset(preset);
        worldRef.current.loadBalls(balls, preset.pocketAssist);

        // 自动把初始准星指向目标球方向（解球模式指向建议上库反射点！）
        const cue = worldRef.current.getCueBall();
        const target = worldRef.current.balls.find((b) => b.isTarget);
        if (cue && target) {
          if (preset.showCushionBounce) {
            // 默认指向大概上库反弹方向，方便玩家直觉微调
            const mirrorY = PLAY_AREA.top + BALL_RADIUS - (target.y - (PLAY_AREA.top + BALL_RADIUS));
            aimAngleRef.current = Math.atan2(mirrorY - cue.y, target.x - cue.x);
          } else {
            aimAngleRef.current = Math.atan2(target.y - cue.y, target.x - cue.x);
          }
        }

        if (pendingShot.lockPowerAndSpin) {
          setPowerPercent(preset.lockedPowerPercent ?? 58);
          setTipX(0);
          setTipY(0);
          setStatusBanner('后手首杆：力度与打点已锁定，仅移动鼠标瞄准并点击出杆');
        } else {
          setPowerPercent(preset.mode === 'selby_escape' ? 56 : 52);
          setTipX(0);
          setTipY(0);
          setStatusBanner(pendingShot.hintText || preset.hintText);
        }
      }
    }
  }, [pendingShot, resetNonce]);

  // 平时卡牌模式（无 pendingShot 时）初始化静态展示桌
  useEffect(() => {
    if (pendingShot) return;
    if (activeScriptRef.current) return;

    const specs: Array<{ id: string; color: BallColor | 'cue'; x: number; y: number }> = [
      { id: 'cue', color: 'cue', ...normToWorld(0.32, 0.52) },
      { id: 'green', color: 'green', x: BAULK_X, y: D_CENTER_Y - D_RADIUS },
      { id: 'brown', color: 'brown', x: BAULK_X, y: D_CENTER_Y },
      { id: 'yellow', color: 'yellow', x: BAULK_X, y: D_CENTER_Y + D_RADIUS },
      { id: 'blue', color: 'blue', ...normToWorld(0.50, 0.50) },
      { id: 'pink', color: 'pink', ...normToWorld(0.70, 0.50) },
      { id: 'black', color: 'black', ...normToWorld(0.88, 0.50) },
    ];
    const displayReds = Math.max(1, Math.min(6, redsLeft));
    for (let i = 0; i < displayReds; i++) {
      specs.push({
        id: `idle_red_${i}`,
        color: 'red',
        ...normToWorld(0.62 + (i % 3) * 0.06, 0.36 + Math.floor(i / 3) * 0.24),
      });
    }
    worldRef.current.loadBalls(specs, 1.1);
  }, [pendingShot, redsLeft]);

  // 接收成员 A 的脚本演出指令（含卡牌进袋动画 & 塞尔比斯诺克防守演出！）
  useEffect(() => {
    if (!lastAnim || handledAnimIdRef.current === lastAnim.id) return;
    handledAnimIdRef.current = lastAnim.id;

    const durationMs = lastAnim.durationMs ?? (lastAnim.animType === 'selby_snooker_defense' ? 1250 : 680);

    if (lastAnim.animType === 'selby_snooker_defense') {
      // 塞尔比做一杆斯诺克防守演出：把白球从固定位置精准推藏至目标解球球型的彩球背后
      const targetPreset = FIXED_SHOT_PRESETS[lastAnim.targetEscapePresetId ?? 'selby_escape_1'];
      const balls = createBallsFromPreset(targetPreset);
      const startCue = normToWorld(0.58, 0.36);
      const destCue = normToWorld(targetPreset.cueBallNorm.x, targetPreset.cueBallNorm.y);
      const animBalls = balls.map((b) =>
        b.color === 'cue' ? { ...b, x: startCue.x, y: startCue.y } : b,
      );
      worldRef.current.loadBalls(animBalls, 1.0);

      activeScriptRef.current = {
        cmd: lastAnim,
        elapsedMs: 0,
        durationMs,
        fromCue: startCue,
        targetBallStart: destCue,
        targetPocket: destCue,
        cueEnd: destCue,
        impactFired: false,
        pocketFired: false,
      };
      soundManager.playSfx('cue.strike.medium', 0.65);
      setStatusBanner('马克·塞尔比击球：正在做一杆斯诺克防守...');
      return;
    }

    // 其余卡牌/对手脚本演出
    const ballColor: BallColor = lastAnim.ballColor ?? 'red';
    const cueStart = normToWorld(0.28, 0.56);
    const targetStart =
      lastAnim.animType === 'pot_long'
        ? normToWorld(0.76, 0.24)
        : lastAnim.animType === 'pot_bank'
          ? normToWorld(0.56, 0.44)
          : normToWorld(0.60, 0.38);

    const targetPocket =
      lastAnim.animType === 'enemy_attack' || lastAnim.animType === 'forced_defeat_combo'
        ? POCKETS[3] // 左下底袋
        : POCKETS[2]; // 右上底袋

    const midBounce =
      lastAnim.animType === 'pot_bank'
        ? { x: PLAY_AREA.left + PLAY_AREA.width * 0.68, y: PLAY_AREA.bottom - BALL_RADIUS }
        : undefined;

    worldRef.current.loadBalls(
      [
        { id: 'cue', color: 'cue', x: cueStart.x, y: cueStart.y },
        { id: 'anim_target', color: ballColor, x: targetStart.x, y: targetStart.y, isTarget: true },
        { id: 'decor_blue', color: 'blue', ...normToWorld(0.48, 0.62) },
        { id: 'decor_black', color: 'black', ...normToWorld(0.86, 0.52) },
      ],
      1.1,
    );

    const cueEnd =
      lastAnim.animType === 'defense_snooker' || lastAnim.animType === 'defense_safety'
        ? normToWorld(0.18, 0.66)
        : {
            x: targetStart.x - (targetStart.x - cueStart.x) * 0.12,
            y: targetStart.y - (targetStart.y - cueStart.y) * 0.12,
          };

    activeScriptRef.current = {
      cmd: lastAnim,
      elapsedMs: 0,
      durationMs,
      fromCue: cueStart,
      targetBallStart: targetStart,
      targetPocket: { x: targetPocket.x, y: targetPocket.y },
      midBounce,
      cueEnd,
      impactFired: false,
      pocketFired: false,
    };
    soundManager.playSfx('cue.strike.medium', lastAnim.isCrit ? 0.95 : 0.65);
  }, [lastAnim]);

  // 触发真实物理出杆
  const fireShot = useCallback(() => {
    const req = activeRequestRef.current;
    if (!req || shotLocked || worldRef.current.isSimulating || cueGlideRef.current) return;

    const cue = worldRef.current.getCueBall();
    if (!cue || cue.potted) return;

    const usedPower = req.lockPowerAndSpin
      ? (req.presetId ? FIXED_SHOT_PRESETS[req.presetId]?.lockedPowerPercent ?? 58 : 58)
      : powerPercent;
    const usedTipX = req.lockPowerAndSpin ? 0 : tipX;
    const usedTipY = req.lockPowerAndSpin ? 0 : tipY;
    const usedDZone = getDZoneRegion(cue.y);

    strikeMetaRef.current = {
      dZone: usedDZone,
      powerPercent: usedPower,
      tipX: usedTipX,
      tipY: usedTipY,
    };

    setShotLocked(true);
    soundManager.playSfx('cue.strike.medium', usedPower / 100);
    if (usedPower >= 70) {
      shakeRef.current = 5.5;
    }
    spawnSparks(cue.x, cue.y, '#F8FAFC', 8);

    worldRef.current.strike(aimAngleRef.current, usedPower, usedTipX, usedTipY);
  }, [powerPercent, shotLocked, spawnSparks, tipX, tipY]);

  // 键盘支持（空格出杆、上下微调力度）
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!isPhysicsInteractive || shotLocked) return;
      if (e.code === 'Space') {
        e.preventDefault();
        fireShot();
      } else if (!lockPowerAndSpin && e.code === 'ArrowUp') {
        e.preventDefault();
        setPowerPercent((p) => Math.min(100, p + 5));
      } else if (!lockPowerAndSpin && e.code === 'ArrowDown') {
        e.preventDefault();
        setPowerPercent((p) => Math.max(15, p - 5));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [fireShot, isPhysicsInteractive, lockPowerAndSpin, shotLocked]);

  // 主 60fps 渲染与物理循环
  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dtMs = Math.min(40, now - lastTs);
      lastTs = now;
      const dtSec = dtMs / 1000;
      const world = worldRef.current;

      // A. 推进真实物理模拟
      if (world.isSimulating) {
        const finished = world.step(dtMs, {
          onBallHit: (x, y, spd) => {
            soundManager.playSfx('ball.hit.medium', Math.min(1, spd / 14));
            spawnSparks(x, y, '#E2B857', Math.min(12, Math.ceil(spd * 0.8)));
            if (spd > 12) shakeRef.current = Math.max(shakeRef.current, 4);
          },
          onRailHit: (x, y, spd) => {
            soundManager.playSfx('rail.hit.medium', Math.min(1, spd / 14));
            spawnSparks(x, y, '#38BDF8', 5);
          },
          onPocket: (x, y, color) => {
            soundManager.playSfx('pocket.corner.medium', 0.85);
            spawnSparks(x, y, color === 'cue' ? '#E11D48' : '#E2B857', 16);
          },
        });

        if (finished && activeRequestRef.current) {
          const req = activeRequestRef.current;
          const outcome = world.buildOutcome();
          const finalNorm = worldToNorm(outcome.cueBallFinalX, outcome.cueBallFinalY);

          if (req.mode === 'break_free') {
            const meta = strikeMetaRef.current;
            const breakResult = resolveBreakBranch(
              meta.dZone,
              meta.powerPercent,
              meta.tipX,
              meta.tipY,
            );
            soundManager.playSfx('result.win.match', 0.7);
            spawnPopup(
              TABLE_WIDTH * 0.5,
              TABLE_HEIGHT * 0.42,
              `${breakResult.branchId} · ${breakResult.branchTitle}`,
              BREAK_BRANCH_TABLE[breakResult.branchId].accentColor,
              BREAK_BRANCH_TABLE[breakResult.branchId].effectSummary,
              true,
            );
            const result: PhysicsShotResult = {
              requestId: req.requestId,
              mode: req.mode,
              breakResult,
              potted: outcome.targetPotted,
              escaped: false,
              foul: outcome.cueBallPotted,
              firstHitBall: outcome.firstHitBall,
              cueBallFinalPos: finalNorm,
              summaryText: breakResult.summaryText,
            };
            onShotComplete(result);
          } else if (req.mode === 'selby_escape') {
            const escaped = !outcome.foul && outcome.firstHitBall === 'red';
            if (escaped) {
              soundManager.playSfx('escape.success', 0.85);
              spawnPopup(
                TABLE_WIDTH * 0.5,
                TABLE_HEIGHT * 0.42,
                '解球成功！',
                '#34D399',
                '获得利用卡牌直接击败塞尔比的机会！',
                true,
              );
            } else {
              soundManager.playSfx('foul.miss', 0.8);
              spawnPopup(
                TABLE_WIDTH * 0.5,
                TABLE_HEIGHT * 0.42,
                outcome.cueBallPotted ? '白球落袋 · 罚分！' : '未解到红球 · 罚分！',
                '#E11D48',
                '塞尔比获得少许血量回复并重回常态',
              );
            }
            const result: PhysicsShotResult = {
              requestId: req.requestId,
              mode: req.mode,
              presetId: req.presetId,
              potted: outcome.targetPotted,
              escaped,
              foul: !escaped,
              firstHitBall: outcome.firstHitBall,
              cueBallFinalPos: finalNorm,
              summaryText: escaped
                ? '一库解到红球！转入卡牌对战获得直接击败塞尔比的机会。'
                : `解球失败（首碰：${outcome.firstHitBall ?? '空杆'}），给塞尔比罚分。`,
            };
            onShotComplete(result);
          } else {
            // second_aim_only 或 finisher_shot
            const potted = outcome.targetPotted && !outcome.foul;
            if (potted) {
              soundManager.playSfx('result.win.match', 0.9);
              spawnPopup(
                TABLE_WIDTH * 0.5,
                TABLE_HEIGHT * 0.42,
                req.mode === 'second_aim_only' ? '后手首杆打进！' : '一杆进袋 · 获胜！',
                '#E2B857',
                req.mode === 'second_aim_only' ? '进入【后手打进】强势分支' : '终结本局！',
                true,
              );
              const result: PhysicsShotResult = {
                requestId: req.requestId,
                mode: req.mode,
                presetId: req.presetId,
                potted: true,
                escaped: false,
                foul: false,
                firstHitBall: outcome.firstHitBall,
                cueBallFinalPos: finalNorm,
                summaryText:
                  req.mode === 'second_aim_only'
                    ? '后手首杆成功打进，抢得先手进入卡牌对战！'
                    : '斩杀球打进，直接获胜！',
              };
              onShotComplete(result);
            } else {
              soundManager.playSfx('player.miss.soft', 0.85);
              // 塞尔比未打进：把白球平滑定格到设定好的固定位置，再回调给引擎进入塞尔比防守！
              const stopNorm =
                req.fixedCueStopPos ??
                (req.presetId ? FIXED_SHOT_PRESETS[req.presetId]?.fixedCueStopPos : undefined);

              const missResult: PhysicsShotResult = {
                requestId: req.requestId,
                mode: req.mode,
                presetId: req.presetId,
                potted: false,
                escaped: false,
                foul: outcome.foul,
                firstHitBall: outcome.firstHitBall,
                cueBallFinalPos: stopNorm ?? finalNorm,
                summaryText: stopNorm
                  ? '未能打进！白球按设定停在固定位置，塞尔比准备做斯诺克防守！'
                  : req.mode === 'second_aim_only'
                    ? '后手首杆未进，进入常规防御开局分支。'
                    : '斩杀球未进！对手微幅回血并切回第一形态。',
              };

              if (stopNorm && req.mode === 'finisher_shot') {
                const stopWorld = normToWorld(stopNorm.x, stopNorm.y);
                const cue = world.getCueBall();
                if (cue) {
                  cue.potted = false;
                  cueGlideRef.current = {
                    fromX: cue.x,
                    fromY: cue.y,
                    toX: stopWorld.x,
                    toY: stopWorld.y,
                    elapsedMs: 0,
                    durationMs: 420,
                    pendingResult: missResult,
                  };
                  spawnPopup(
                    stopWorld.x,
                    stopWorld.y - 18,
                    '白球定格固定位',
                    '#E2B857',
                    '塞尔比准备反手做斯诺克！',
                  );
                } else {
                  onShotComplete(missResult);
                }
              } else {
                spawnPopup(
                  TABLE_WIDTH * 0.5,
                  TABLE_HEIGHT * 0.42,
                  outcome.cueBallPotted ? '白球落袋 · 未打进' : '遗憾失手 · 未打进',
                  '#E11D48',
                  missResult.summaryText,
                );
                onShotComplete(missResult);
              }
            }
          }
        }
      }

      // B. 推进塞尔比未进后“白球平滑归位至固定点”动画
      if (cueGlideRef.current) {
        const g = cueGlideRef.current;
        g.elapsedMs += dtMs;
        const t = Math.min(1, g.elapsedMs / g.durationMs);
        const ease = 1 - Math.pow(1 - t, 3);
        const cue = world.getCueBall();
        if (cue) {
          cue.x = g.fromX + (g.toX - g.fromX) * ease;
          cue.y = g.fromY + (g.toY - g.fromY) * ease;
        }
        if (t >= 1) {
          const res = g.pendingResult;
          cueGlideRef.current = null;
          onShotComplete(res);
        }
      }

      // C. 推进脚本演出动画（卡牌进袋 / 塞尔比做斯诺克防守 / 必败清台）
      if (activeScriptRef.current) {
        const anim = activeScriptRef.current;
        anim.elapsedMs += dtMs;
        const t = Math.min(1, anim.elapsedMs / anim.durationMs);
        const cue = world.getCueBall();
        const target = world.balls.find((b) => b.id === 'anim_target');

        if (anim.cmd.animType === 'selby_snooker_defense') {
          const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
          if (cue) {
            cue.x = anim.fromCue.x + (anim.cueEnd.x - anim.fromCue.x) * ease;
            cue.y = anim.fromCue.y + (anim.cueEnd.y - anim.fromCue.y) * ease;
          }
          if (t >= 0.85 && !anim.pocketFired) {
            anim.pocketFired = true;
            spawnPopup(
              anim.cueEnd.x,
              anim.cueEnd.y - 24,
              '斯诺克封锁完成！',
              '#E11D48',
              '白球藏在彩球之后，轮到你解球！',
              true,
            );
          }
        } else if (anim.cmd.animType === 'chalk_buff') {
          if (t >= 0.35 && !anim.impactFired) {
            anim.impactFired = true;
            if (cue) spawnSparks(cue.x, cue.y, '#38BDF8', 18);
            spawnPopup(
              TABLE_WIDTH * 0.5,
              TABLE_HEIGHT * 0.44,
              anim.cmd.popupText ?? '巧粉增益！',
              '#38BDF8',
              anim.cmd.subText,
            );
          }
        } else {
          // 撞球 + 进袋 / 防守脚本演出
          if (t < 0.35) {
            const p = t / 0.35;
            if (cue) {
              cue.x = anim.fromCue.x + (anim.targetBallStart.x - anim.fromCue.x) * p;
              cue.y = anim.fromCue.y + (anim.targetBallStart.y - anim.fromCue.y) * p;
            }
          } else {
            if (!anim.impactFired) {
              anim.impactFired = true;
              soundManager.playSfx('ball.hit.medium', anim.cmd.isCrit ? 0.95 : 0.7);
              spawnSparks(anim.targetBallStart.x, anim.targetBallStart.y, '#E2B857', 12);
              if (anim.cmd.isCrit || anim.cmd.animType === 'forced_defeat_combo') {
                shakeRef.current = 7;
              }
            }
            const p = (t - 0.35) / 0.65;
            if (cue) {
              cue.x = anim.targetBallStart.x + (anim.cueEnd.x - anim.targetBallStart.x) * p;
              cue.y = anim.targetBallStart.y + (anim.cueEnd.y - anim.targetBallStart.y) * p;
            }
            if (
              target &&
              anim.cmd.animType !== 'defense_snooker' &&
              anim.cmd.animType !== 'defense_safety'
            ) {
              if (anim.midBounce) {
                if (p < 0.5) {
                  const bp = p / 0.5;
                  target.x = anim.targetBallStart.x + (anim.midBounce.x - anim.targetBallStart.x) * bp;
                  target.y = anim.targetBallStart.y + (anim.midBounce.y - anim.targetBallStart.y) * bp;
                } else {
                  const bp = (p - 0.5) / 0.5;
                  target.x = anim.midBounce.x + (anim.targetPocket.x - anim.midBounce.x) * bp;
                  target.y = anim.midBounce.y + (anim.targetPocket.y - anim.midBounce.y) * bp;
                }
              } else {
                target.x = anim.targetBallStart.x + (anim.targetPocket.x - anim.targetBallStart.x) * p;
                target.y = anim.targetBallStart.y + (anim.targetPocket.y - anim.targetBallStart.y) * p;
              }
              if (p >= 0.92 && !anim.pocketFired) {
                anim.pocketFired = true;
                target.potted = true;
                soundManager.playSfx('pocket.corner.medium', 0.85);
                spawnSparks(anim.targetPocket.x, anim.targetPocket.y, '#E2B857', 16);
                if (anim.cmd.popupText) {
                  spawnPopup(
                    TABLE_WIDTH * 0.5,
                    TABLE_HEIGHT * 0.42,
                    anim.cmd.popupText,
                    anim.cmd.animType === 'enemy_attack' || anim.cmd.animType === 'forced_defeat_combo'
                      ? '#E11D48'
                      : '#E2B857',
                    anim.cmd.subText,
                    Boolean(anim.cmd.isCrit),
                  );
                }
              }
            } else if (p >= 0.65 && !anim.pocketFired) {
              anim.pocketFired = true;
              if (anim.cmd.popupText) {
                spawnPopup(
                  TABLE_WIDTH * 0.5,
                  TABLE_HEIGHT * 0.42,
                  anim.cmd.popupText,
                  '#38BDF8',
                  anim.cmd.subText,
                );
              }
            }
          }
        }

        if (t >= 1) {
          const doneId = anim.cmd.id;
          activeScriptRef.current = null;
          onAnimComplete(doneId);
        }
      }

      // D. 粒子、飘字与震屏衰减
      particlesRef.current = particlesRef.current
        .map((pt) => ({
          ...pt,
          x: pt.x + pt.vx,
          y: pt.y + pt.vy,
          vx: pt.vx * 0.94,
          vy: pt.vy * 0.94,
          life: pt.life - dtSec,
        }))
        .filter((pt) => pt.life > 0);

      popupsRef.current = popupsRef.current
        .map((pop) => ({ ...pop, life: pop.life - dtSec }))
        .filter((pop) => pop.life > 0);

      shakeRef.current *= 0.86;
      const shakeOffset =
        shakeRef.current > 0.25
          ? {
              x: (Math.random() - 0.5) * shakeRef.current * 2,
              y: (Math.random() - 0.5) * shakeRef.current * 2,
            }
          : { x: 0, y: 0 };

      // E. 渲染 Canvas
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const req = activeRequestRef.current;
          const preset = req?.presetId ? FIXED_SHOT_PRESETS[req.presetId] : undefined;
          const showCueAndAim = Boolean(
            isPhysicsInteractive &&
              !shotLocked &&
              !world.isSimulating &&
              !cueGlideRef.current &&
              !activeScriptRef.current,
          );

          const aimGuide = showCueAndAim
            ? computeAimGuide(
                world.balls,
                aimAngleRef.current,
                preset?.guideLength ?? 360,
                Boolean(preset?.showCushionBounce),
              )
            : null;

          const stopMarkerNorm = req?.fixedCueStopPos ?? preset?.fixedCueStopPos;
          const fixedStopMarker = stopMarkerNorm ? normToWorld(stopMarkerNorm.x, stopMarkerNorm.y) : null;

          const bannerOverlay =
            activeScriptRef.current?.cmd.animType === 'selby_snooker_defense'
              ? { text: '马克·塞尔比 · 正在做一杆斯诺克防守...', accent: '#E11D48' }
              : activeScriptRef.current?.cmd.animType === 'forced_defeat_combo'
                ? { text: '三次机会耗尽 · 对手发动必杀清台反扑！', accent: '#E11D48' }
                : null;

          renderSnookerTable(ctx, {
            balls: world.balls,
            aimAngle: aimAngleRef.current,
            showCueAndAim,
            cuePullbackPx: ((lockPowerAndSpin ? preset?.lockedPowerPercent ?? 58 : powerPercent) / 100) * 42,
            aimGuide,
            isBreakMode,
            activeDZone: dZone,
            showDZoneDebug,
            fixedStopMarker,
            showSnookerSightLine: Boolean(preset?.showCushionBounce && showCueAndAim),
            particles: particlesRef.current,
            popups: popupsRef.current,
            shakeOffset,
            timeSec: now / 1000,
            bannerOverlay,
          });
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [
    dZone,
    isBreakMode,
    isPhysicsInteractive,
    lockPowerAndSpin,
    onAnimComplete,
    onShotComplete,
    powerPercent,
    shotLocked,
    showDZoneDebug,
    spawnPopup,
    spawnSparks,
  ]);

  // 鼠标坐标换算至逻辑 1000x560
  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * TABLE_WIDTH,
      y: ((e.clientY - rect.top) / rect.height) * TABLE_HEIGHT,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isPhysicsInteractive || shotLocked) return;
    const pt = getCanvasPoint(e);
    const cue = worldRef.current.getCueBall();
    if (!cue) return;

    // 先手开球模式：点击 D 区或白球附近 → 开始自由拖动白球位置
    if (isBreakMode && (Math.hypot(pt.x - cue.x, pt.y - cue.y) <= BALL_RADIUS * 2.2 || isPointNearDZone(pt.x, pt.y, 14))) {
      draggingCueRef.current = true;
      const clamped = clampToDZone(pt.x, pt.y);
      cue.x = clamped.x;
      cue.y = clamped.y;
      setDZone(getDZoneRegion(clamped.y));
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    // 否则更新瞄准方向并立刻出杆！
    aimAngleRef.current = Math.atan2(pt.y - cue.y, pt.x - cue.x);
    fireShot();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isPhysicsInteractive || shotLocked) return;
    const pt = getCanvasPoint(e);
    const cue = worldRef.current.getCueBall();
    if (!cue) return;

    if (draggingCueRef.current && isBreakMode) {
      const clamped = clampToDZone(pt.x, pt.y);
      cue.x = clamped.x;
      cue.y = clamped.y;
      setDZone(getDZoneRegion(clamped.y));
      return;
    }

    aimAngleRef.current = Math.atan2(pt.y - cue.y, pt.x - cue.x);
  };

  const handlePointerUp = () => {
    draggingCueRef.current = false;
  };

  // 先手开球实时预览分支（帮助玩家直觉理解选择与结果）
  const liveBreakPreview = useMemo(() => {
    if (!isBreakMode) return null;
    return resolveBreakBranch(dZone, powerPercent, tipX, tipY);
  }, [dZone, isBreakMode, powerPercent, tipX, tipY]);

  const spinText = SPIN_LABELS[`${tipX},${tipY}`] ?? '中杆';

  return (
    <div className="flex w-full flex-col gap-3 select-none">
      {/* 顶部模式与桌况状态栏 */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E2B857]/25 bg-[#0F1926]/90 px-4 py-2 text-xs">
        <div className="flex items-center gap-2.5">
          <span className="rounded bg-[#E2B857]/15 px-2 py-0.5 font-bold text-[#E2B857]">
            {pendingShot ? pendingShot.title : '卡牌对局舞台'}
          </span>
          <span className="text-slate-300">
            {pendingShot ? statusBanner : tableTagLabels.join(' · ') || '等待出牌演出'}
          </span>
        </div>

        {isBreakMode && liveBreakPreview && (
          <div className="flex items-center gap-2">
            <span className="rounded border border-emerald-400/30 bg-emerald-950/60 px-2 py-0.5 text-emerald-300">
              {D_ZONE_LABELS[dZone]}
            </span>
            <span
              className="rounded px-2 py-0.5 font-bold text-slate-950"
              style={{ backgroundColor: BREAK_BRANCH_TABLE[liveBreakPreview.branchId].accentColor }}
            >
              预计分支：{liveBreakPreview.branchId} · {liveBreakPreview.branchTitle}
            </span>
          </div>
        )}
      </div>

      {/* 主球桌 Canvas */}
      <div className="relative overflow-hidden rounded-xl border border-[#E2B857]/30 bg-[#070E17] shadow-2xl">
        <canvas
          ref={canvasRef}
          width={TABLE_WIDTH}
          height={TABLE_HEIGHT}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className={`block h-auto w-full ${
            isPhysicsInteractive && !shotLocked ? 'cursor-crosshair' : 'cursor-default'
          }`}
        />
      </div>

      {/* 底部击球控制栏（对齐 01_常规对抗.png：力度条 + 右下角 3×3 打点器 + 出杆按钮） */}
      {isPhysicsInteractive && (
        <div className="grid grid-cols-1 items-center gap-3 rounded-xl border border-slate-700/70 bg-[#0D1622] px-4 py-3 md:grid-cols-[1fr_auto_auto]">
          {/* 力度控制 */}
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-300">
                击球力度{' '}
                {lockPowerAndSpin && (
                  <span className="ml-1.5 rounded bg-rose-500/20 px-1.5 py-0.5 text-[11px] text-rose-300">
                    后手模式已锁定
                  </span>
                )}
              </span>
              <span className="font-mono text-sm font-bold text-[#E2B857]">{powerPercent}%</span>
            </div>
            <input
              type="range"
              min={15}
              max={100}
              value={powerPercent}
              disabled={lockPowerAndSpin || shotLocked}
              onChange={(e) => setPowerPercent(Number(e.target.value))}
              className="h-2.5 w-full cursor-pointer accent-[#E2B857] disabled:cursor-not-allowed disabled:opacity-45"
            />
            <div className="flex justify-between text-[11px] text-slate-500">
              <span>轻推控制 (15%)</span>
              <span>中力 (55%)</span>
              <span>大力炸堆 (≥65%)</span>
            </div>
          </div>

          {/* 九宫格击球点位选择器 */}
          <div
            className={`flex items-center gap-3 rounded-lg border border-slate-700/80 bg-[#091019] px-3 py-2 ${
              lockPowerAndSpin ? 'opacity-45' : ''
            }`}
          >
            <div className="grid grid-cols-3 gap-1.5 rounded-full border border-slate-600/80 bg-slate-800/70 p-2">
              {[-1, 0, 1].map((y) =>
                [-1, 0, 1].map((x) => {
                  const active = tipX === x && tipY === y;
                  return (
                    <button
                      key={`${x}_${y}`}
                      type="button"
                      disabled={lockPowerAndSpin || shotLocked}
                      onClick={() => {
                        setTipX(x);
                        setTipY(y);
                      }}
                      title={SPIN_LABELS[`${x},${y}`]}
                      className={`h-3.5 w-3.5 rounded-full transition ${
                        active
                          ? 'scale-125 bg-[#E2B857] shadow-[0_0_8px_#E2B857]'
                          : 'bg-slate-500/60 hover:bg-slate-300'
                      } disabled:cursor-not-allowed`}
                    />
                  );
                }),
              )}
            </div>
            <div className="min-w-[68px] text-xs">
              <div className="font-bold text-slate-100">{spinText}</div>
              <div className="text-[11px] text-slate-400">
                {lockPowerAndSpin ? '已锁定中杆' : '点击选打点'}
              </div>
            </div>
          </div>

          {/* 出杆按钮 */}
          <button
            type="button"
            disabled={shotLocked}
            onClick={fireShot}
            className="rounded-lg border border-[#E2B857] bg-[#E2B857]/15 px-5 py-3 text-sm font-bold text-[#E2B857] transition hover:bg-[#E2B857] hover:text-slate-950 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {shotLocked ? '球体滚动中...' : '出杆 (点击球桌 / 空格)'}
          </button>
        </div>
      )}
    </div>
  );
}
