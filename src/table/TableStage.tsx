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
import { type CameraMode3D, SnookerTable3D } from './render3d/SnookerTable3D';

interface ExtendedTableStageProps extends TableStageProps {
  /** 调试用：显示 D 区 3 分区颜色覆盖层 */
  showDZoneDebug?: boolean;
  /** 强制重摆计数器 */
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

interface ToastPopup {
  id: number;
  title: string;
  subtitle?: string;
  color: string;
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

const CAMERA_MODE_LABELS: Record<CameraMode3D, string> = {
  cue_3d: '3D 跟杆瞄准',
  broadcast_3d: '3D 斜俯视',
  top_3d: '3D 战术顶视',
};

/**
 * 午夜 147 — 成员 B 核心 3D-POOL 球桌舞台组件（严格遵守 TableStageProps 契约）
 *
 * 底层采用确定性 2D 子步进物理引擎，顶层采用开源 Three.js WebGL 实时 3D 渲染：
 * - 真实 PBR 台呢/红木/黄铜/绿罩台球吊灯 + 实时软阴影 + 6点花纹白球四元数滚动 + 真实落袋下坠
 * - 支持 3D 跟杆低视角 / 3D 经典斜俯视 / 3D 顶视一键切换（快捷键 V）
 * - 完整支持 v0.7 全部 5 大模式：先手 D 区 6 分支、后手仅瞄准 2 分支、3 关递增斩杀、塞尔比防守与解球、卡牌演出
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
  const mountRef = useRef<HTMLDivElement | null>(null);
  const scene3dRef = useRef<SnookerTable3D | null>(null);
  const worldRef = useRef(new SnookerPhysicsWorld());

  const [cameraMode, setCameraMode] = useState<CameraMode3D>('broadcast_3d');
  const [powerPercent, setPowerPercent] = useState(55);
  const [tipX, setTipX] = useState<number>(0);
  const [tipY, setTipY] = useState<number>(0);
  const [dZone, setDZone] = useState<DZoneRegion>('D_MID');
  const [shotLocked, setShotLocked] = useState(false);
  const [statusBanner, setStatusBanner] = useState<string>('');
  const [toast, setToast] = useState<ToastPopup | null>(null);
  const [overlayBanner, setOverlayBanner] = useState<{ text: string; accent: string } | null>(null);

  const aimAngleRef = useRef(0);
  const cameraModeRef = useRef<CameraMode3D>('broadcast_3d');
  const draggingCueRef = useRef(false);
  const orbitDraggingRef = useRef(false);
  const lastPointerXRef = useRef(0);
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

  useEffect(() => {
    cameraModeRef.current = cameraMode;
  }, [cameraMode]);

  useEffect(() => {
    void soundManager.init();
  }, []);

  const showToast = useCallback((title: string, color = '#E2B857', subtitle?: string) => {
    const id = Date.now() + Math.random();
    setToast({ id, title, subtitle, color });
    window.setTimeout(() => {
      setToast((curr) => (curr?.id === id ? null : curr));
    }, 2200);
  }, []);

  const isPhysicsInteractive = Boolean(
    pendingShot &&
      (phase === 'OPENING_BREAK' ||
        phase === 'OPENING_SECOND_SHOT' ||
        phase === 'FINISHER_SHOT' ||
        phase === 'SELBY_ESCAPE_SHOT'),
  );

  const isBreakMode = Boolean(pendingShot?.mode === 'break_free' && isPhysicsInteractive);
  const lockPowerAndSpin = Boolean(pendingShot?.lockPowerAndSpin);

  // 初始化 Three.js 3D 球桌实例与自适应 ResizeObserver
  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const table3d = new SnookerTable3D(el);
    scene3dRef.current = table3d;

    const observer = new ResizeObserver(() => {
      table3d.resize();
    });
    observer.observe(el);

    return () => {
      observer.disconnect();
      table3d.dispose();
      scene3dRef.current = null;
    };
  }, []);

  // 加载物理请求对应的固定球型或 D 区开球
  useEffect(() => {
    if (!pendingShot) {
      activeRequestRef.current = null;
      return;
    }

    activeRequestRef.current = pendingShot;
    activeScriptRef.current = null;
    cueGlideRef.current = null;
    setOverlayBanner(null);
    setShotLocked(false);

    if (pendingShot.mode === 'break_free') {
      const rack = createBreakRackBalls();
      worldRef.current.loadBalls(rack, 1.05);
      const cue = worldRef.current.getCueBall();
      if (cue) setDZone(getDZoneRegion(cue.y));
      aimAngleRef.current = 0;
      setPowerPercent(68);
      setTipX(0);
      setTipY(0);
      setCameraMode('broadcast_3d');
      setStatusBanner('先手开球：在 D 区拖动白球，调好力度与打点后点击台面或按空格出杆');
      return;
    }

    if (pendingShot.presetId) {
      const preset = FIXED_SHOT_PRESETS[pendingShot.presetId];
      if (preset) {
        const balls = createBallsFromPreset(preset);
        worldRef.current.loadBalls(balls, preset.pocketAssist);

        const cue = worldRef.current.getCueBall();
        const target = worldRef.current.balls.find((b) => b.isTarget);
        if (cue && target) {
          if (preset.showCushionBounce) {
            const mirrorY = PLAY_AREA.top + BALL_RADIUS - (target.y - (PLAY_AREA.top + BALL_RADIUS));
            aimAngleRef.current = Math.atan2(mirrorY - cue.y, target.x - cue.x);
          } else {
            aimAngleRef.current = Math.atan2(target.y - cue.y, target.x - cue.x);
          }
        }

        // 解球默认斜俯视方便看全库反弹线；斩杀/后手首杆默认 3D-POOL 低视角跟杆瞄准！
        setCameraMode(preset.showCushionBounce ? 'broadcast_3d' : 'cue_3d');

        if (pendingShot.lockPowerAndSpin) {
          setPowerPercent(preset.lockedPowerPercent ?? 58);
          setTipX(0);
          setTipY(0);
          setStatusBanner('后手首杆（仅瞄准）：力度与打点已锁定 · 按住拖动旋转瞄准，空格或点「出杆」击球');
        } else {
          setPowerPercent(preset.mode === 'selby_escape' ? 56 : 52);
          setTipX(0);
          setTipY(0);
          setStatusBanner(pendingShot.hintText || preset.hintText);
        }
      }
    }
  }, [pendingShot, resetNonce]);

  // 无物理请求时的静态卡牌展示桌
  useEffect(() => {
    if (pendingShot || activeScriptRef.current) return;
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

  // 接收卡牌演出与塞尔比防守动画指令
  useEffect(() => {
    if (!lastAnim || handledAnimIdRef.current === lastAnim.id) return;
    handledAnimIdRef.current = lastAnim.id;

    const durationMs =
      lastAnim.durationMs ?? (lastAnim.animType === 'selby_snooker_defense' ? 1300 : 680);

    if (lastAnim.animType === 'selby_snooker_defense') {
      const targetPreset = FIXED_SHOT_PRESETS[lastAnim.targetEscapePresetId ?? 'selby_escape_1'];
      const balls = createBallsFromPreset(targetPreset);
      const startCue = normToWorld(0.58, 0.36);
      const destCue = normToWorld(targetPreset.cueBallNorm.x, targetPreset.cueBallNorm.y);
      const animBalls = balls.map((b) =>
        b.color === 'cue' ? { ...b, x: startCue.x, y: startCue.y } : b,
      );
      worldRef.current.loadBalls(animBalls, 1.0);
      setCameraMode('broadcast_3d');
      setOverlayBanner({ text: '马克·塞尔比 · 正在做一杆斯诺克防守...', accent: '#E11D48' });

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
      return;
    }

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
        ? POCKETS[3]
        : POCKETS[2];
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

    if (lastAnim.animType === 'forced_defeat_combo') {
      setOverlayBanner({ text: '三次机会耗尽 · 对手发动必杀清台反扑！', accent: '#E11D48' });
    } else {
      setOverlayBanner(null);
    }

    setCameraMode('broadcast_3d');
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

  // 真实物理出杆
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
    scene3dRef.current?.triggerStrikeImpulse();
    soundManager.playSfx('cue.strike.medium', usedPower / 100);
    if (usedPower >= 70) shakeRef.current = 1.0;
    scene3dRef.current?.spawnSparks(cue.x, cue.y, '#F8FAFC', 8);

    worldRef.current.strike(aimAngleRef.current, usedPower, usedTipX, usedTipY);
  }, [powerPercent, shotLocked, tipX, tipY]);

  // 键盘快捷键（空格出杆、V 切换 3D 机位、←/→ 微调准星、↑/↓ 调力度）
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'KeyV') {
        setCameraMode((m) =>
          m === 'cue_3d' ? 'broadcast_3d' : m === 'broadcast_3d' ? 'top_3d' : 'cue_3d',
        );
        return;
      }
      if (!isPhysicsInteractive || shotLocked) return;
      if (e.code === 'Space') {
        e.preventDefault();
        fireShot();
      } else if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        e.preventDefault();
        aimAngleRef.current -= e.shiftKey ? 0.004 : 0.018;
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        e.preventDefault();
        aimAngleRef.current += e.shiftKey ? 0.004 : 0.018;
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

  // 主 60fps 物理 + 3D 渲染循环
  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dtMs = Math.min(40, now - lastTs);
      lastTs = now;
      const dtSec = dtMs / 1000;
      const world = worldRef.current;

      // A. 物理推进
      if (world.isSimulating) {
        const finished = world.step(dtMs, {
          onBallHit: (x, y, spd) => {
            soundManager.playSfx('ball.hit.medium', Math.min(1, spd / 14));
            scene3dRef.current?.spawnSparks(x, y, '#E2B857', Math.min(12, Math.ceil(spd * 0.8)));
            if (spd > 12) shakeRef.current = Math.max(shakeRef.current, 0.8);
          },
          onRailHit: (x, y, spd) => {
            soundManager.playSfx('rail.hit.medium', Math.min(1, spd / 14));
            scene3dRef.current?.spawnSparks(x, y, '#38BDF8', 5);
          },
          onPocket: (x, y, color) => {
            soundManager.playSfx('pocket.corner.medium', 0.85);
            scene3dRef.current?.spawnSparks(x, y, color === 'cue' ? '#E11D48' : '#E2B857', 16);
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
            showToast(
              `${breakResult.branchId} · ${breakResult.branchTitle}`,
              BREAK_BRANCH_TABLE[breakResult.branchId].accentColor,
              BREAK_BRANCH_TABLE[breakResult.branchId].effectSummary,
            );
            onShotComplete({
              requestId: req.requestId,
              mode: req.mode,
              breakResult,
              potted: outcome.targetPotted,
              escaped: false,
              foul: outcome.cueBallPotted,
              firstHitBall: outcome.firstHitBall,
              cueBallFinalPos: finalNorm,
              summaryText: breakResult.summaryText,
            });
          } else if (req.mode === 'selby_escape') {
            const escaped = !outcome.foul && outcome.firstHitBall === 'red';
            if (escaped) {
              soundManager.playSfx('escape.success', 0.85);
              showToast('解球成功！', '#34D399', '获得利用卡牌直接击败塞尔比的机会！');
            } else {
              soundManager.playSfx('foul.miss', 0.8);
              showToast(
                outcome.cueBallPotted ? '白球落袋 · 罚分！' : '未解到红球 · 罚分！',
                '#E11D48',
                '塞尔比回复少许血量并切回常态',
              );
            }
            onShotComplete({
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
            });
          } else {
            const potted = outcome.targetPotted && !outcome.foul;
            if (potted) {
              soundManager.playSfx('result.win.match', 0.9);
              showToast(
                req.mode === 'second_aim_only' ? '后手首杆打进！' : '一杆进袋 · 获胜！',
                '#E2B857',
                req.mode === 'second_aim_only' ? '进入【后手打进】强势分支' : '终结本局！',
              );
              onShotComplete({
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
              });
            } else {
              soundManager.playSfx('player.miss.soft', 0.85);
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
                  showToast('白球定格固定位', '#E2B857', '塞尔比准备反手做斯诺克！');
                } else {
                  onShotComplete(missResult);
                }
              } else {
                showToast(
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

      // B. 塞尔比未进白球平滑归位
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

      // C. 脚本演出推进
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
            showToast('斯诺克封锁完成！', '#E11D48', '白球被藏在彩球之后，轮到你解球！');
          }
        } else if (anim.cmd.animType === 'chalk_buff') {
          if (t >= 0.35 && !anim.impactFired) {
            anim.impactFired = true;
            if (cue) scene3dRef.current?.spawnSparks(cue.x, cue.y, '#38BDF8', 18);
            showToast(anim.cmd.popupText ?? '巧粉增益！', '#38BDF8', anim.cmd.subText);
          }
        } else {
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
              scene3dRef.current?.spawnSparks(anim.targetBallStart.x, anim.targetBallStart.y, '#E2B857', 12);
              if (anim.cmd.isCrit || anim.cmd.animType === 'forced_defeat_combo') {
                shakeRef.current = 1.2;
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
                scene3dRef.current?.spawnSparks(anim.targetPocket.x, anim.targetPocket.y, '#E2B857', 16);
                if (anim.cmd.popupText) {
                  showToast(
                    anim.cmd.popupText,
                    anim.cmd.animType === 'enemy_attack' || anim.cmd.animType === 'forced_defeat_combo'
                      ? '#E11D48'
                      : '#E2B857',
                    anim.cmd.subText,
                  );
                }
              }
            } else if (p >= 0.65 && !anim.pocketFired) {
              anim.pocketFired = true;
              if (anim.cmd.popupText) {
                showToast(anim.cmd.popupText, '#38BDF8', anim.cmd.subText);
              }
            }
          }
        }

        if (t >= 1) {
          const doneId = anim.cmd.id;
          activeScriptRef.current = null;
          setOverlayBanner(null);
          onAnimComplete(doneId);
        }
      }

      // D. 3D 渲染帧同步
      shakeRef.current *= 0.85;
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

      scene3dRef.current?.render(
        {
          balls: world.balls,
          aimAngle: aimAngleRef.current,
          showCueAndAim,
          cuePullbackNorm: (lockPowerAndSpin ? preset?.lockedPowerPercent ?? 58 : powerPercent) / 100,
          aimGuide,
          cameraMode: cameraModeRef.current,
          isSimulating: world.isSimulating || Boolean(activeScriptRef.current),
          isBreakMode,
          activeDZone: dZone,
          showDZoneDebug,
          fixedStopMarker,
          showSnookerSightLine: Boolean(preset?.showCushionBounce && showCueAndAim),
          shakeIntensity: shakeRef.current,
          timeSec: now / 1000,
        },
        dtSec,
      );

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
    showToast,
  ]);

  // 3D 指针交互：
  // - broadcast_3d / top_3d：Three.js 射线投射直接指向台面瞄准/D区拖球，点击直接出杆
  // - cue_3d（3D-POOL 低视角跟杆）：按住左键左右拖动丝滑旋转机位与瞄准方向（Shift 微调）
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isPhysicsInteractive || shotLocked) return;
    const table3d = scene3dRef.current;
    const cue = worldRef.current.getCueBall();
    if (!table3d || !cue) return;

    if (cameraMode === 'cue_3d' && !isBreakMode) {
      orbitDraggingRef.current = true;
      lastPointerXRef.current = e.clientX;
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    const pt = table3d.raycastToPhysicsPx(e.clientX, e.clientY);
    if (!pt) return;

    if (
      isBreakMode &&
      (Math.hypot(pt.x - cue.x, pt.y - cue.y) <= BALL_RADIUS * 2.5 || isPointNearDZone(pt.x, pt.y, 16))
    ) {
      draggingCueRef.current = true;
      const clamped = clampToDZone(pt.x, pt.y);
      cue.x = clamped.x;
      cue.y = clamped.y;
      setDZone(getDZoneRegion(clamped.y));
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    aimAngleRef.current = Math.atan2(pt.y - cue.y, pt.x - cue.x);
    fireShot();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isPhysicsInteractive || shotLocked) return;
    const table3d = scene3dRef.current;
    const cue = worldRef.current.getCueBall();
    if (!table3d || !cue) return;

    if (orbitDraggingRef.current && cameraMode === 'cue_3d') {
      const dx = e.clientX - lastPointerXRef.current;
      lastPointerXRef.current = e.clientX;
      const sens = e.shiftKey ? 0.0012 : 0.0042;
      aimAngleRef.current += dx * sens;
      return;
    }

    if (cameraMode === 'cue_3d' && !isBreakMode) return;

    const pt = table3d.raycastToPhysicsPx(e.clientX, e.clientY);
    if (!pt) return;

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
    orbitDraggingRef.current = false;
  };

  const liveBreakPreview = useMemo(() => {
    if (!isBreakMode) return null;
    return resolveBreakBranch(dZone, powerPercent, tipX, tipY);
  }, [dZone, isBreakMode, powerPercent, tipX, tipY]);

  const spinText = SPIN_LABELS[`${tipX},${tipY}`] ?? '中杆';

  return (
    <div className="flex w-full flex-col gap-3 select-none">
      {/* 顶部模式栏 + 3D 机位切换 */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E2B857]/25 bg-[#0F1926]/95 px-4 py-2 text-xs">
        <div className="flex items-center gap-2.5">
          <span className="rounded bg-[#E2B857]/15 px-2 py-0.5 font-bold text-[#E2B857]">
            {pendingShot ? pendingShot.title : '3D 卡牌对局舞台'}
          </span>
          <span className="text-slate-300">
            {pendingShot ? statusBanner : tableTagLabels.join(' · ') || '等待出牌演出'}
          </span>
        </div>

        {/* 3D 机位一键切换器（快捷键 V） */}
        <div className="flex items-center gap-1 rounded-md border border-slate-700/80 bg-[#080F18] p-0.5">
          {(['cue_3d', 'broadcast_3d', 'top_3d'] as CameraMode3D[]).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setCameraMode(m)}
              className={`rounded px-2 py-1 text-[11px] font-semibold transition ${
                cameraMode === m
                  ? 'bg-[#E2B857] text-slate-950'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              {CAMERA_MODE_LABELS[m]}
            </button>
          ))}
        </div>
      </div>

      {/* 开球分支实时预览条 */}
      {isBreakMode && liveBreakPreview && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-500/25 bg-emerald-950/35 px-3.5 py-1.5 text-xs">
          <span className="text-emerald-300">
            当前白球区域：<strong>{D_ZONE_LABELS[dZone]}</strong>（同区效果一致）
          </span>
          <span
            className="rounded px-2.5 py-0.5 font-bold text-slate-950"
            style={{ backgroundColor: BREAK_BRANCH_TABLE[liveBreakPreview.branchId].accentColor }}
          >
            预计分支：{liveBreakPreview.branchId} · {liveBreakPreview.branchTitle}
          </span>
        </div>
      )}

      {/* 3D WebGL 球桌主视口 */}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className={`relative aspect-[16/9] w-full overflow-hidden rounded-xl border border-[#E2B857]/35 bg-[#070D16] shadow-2xl ${
          isPhysicsInteractive && !shotLocked
            ? cameraMode === 'cue_3d' && !isBreakMode
              ? 'cursor-ew-resize'
              : 'cursor-crosshair'
            : 'cursor-default'
        }`}
      >
        <div ref={mountRef} className="h-full w-full" />

        {/* 3D 跟杆模式操作轻提示 */}
        {isPhysicsInteractive && !shotLocked && cameraMode === 'cue_3d' && !isBreakMode && (
          <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full border border-[#E2B857]/40 bg-[#0B131E]/85 px-4 py-1 text-xs text-[#E2B857] backdrop-blur">
            3D 跟杆视角：按住左右拖动旋转瞄准（Shift / ← → 精调） · 按 <strong>空格</strong> 或点右下角 <strong>出杆</strong>
          </div>
        )}

        {/* 过场状态横幅 */}
        {overlayBanner && (
          <div
            className="pointer-events-none absolute top-4 left-1/2 -translate-x-1/2 rounded-lg border bg-[#0B131E]/90 px-5 py-2 text-sm font-bold text-white shadow-xl backdrop-blur"
            style={{ borderColor: overlayBanner.accent }}
          >
            {overlayBanner.text}
          </div>
        )}

        {/* 结算飘字 Toast */}
        {toast && (
          <div className="pointer-events-none absolute inset-x-0 top-1/3 flex flex-col items-center justify-center px-4 text-center">
            <div
              className="rounded-xl border border-white/15 bg-[#0B131E]/90 px-6 py-3 shadow-2xl backdrop-blur"
              style={{ borderColor: toast.color }}
            >
              <div className="text-2xl font-black tracking-wide" style={{ color: toast.color }}>
                {toast.title}
              </div>
              {toast.subtitle && (
                <div className="mt-1 text-xs font-medium text-slate-200">{toast.subtitle}</div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* 底部击球控制栏（力度条 + 九宫格打点器 + 出杆按钮） */}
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
            {shotLocked ? '3D 球体滚动中...' : '出杆 (空格)'}
          </button>
        </div>
      )}
    </div>
  );
}
