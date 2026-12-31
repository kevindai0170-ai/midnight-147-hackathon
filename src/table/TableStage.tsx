import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  BallColor,
  DZoneRegion,
  FinisherLayoutId,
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
  OFFICIAL_COLOR_SPOTS,
  PLAY_AREA,
  clampToDZone,
  getDZoneRegion,
  isPointNearDZone,
  normToWorld,
  worldToNorm,
} from './physics/constants';
import { SnookerPhysicsWorld, computeAimGuide } from './physics/engine';
import {
  type BankShotCheckResult,
  type LiveTableRoutesReport,
  analyzeTableRoutes,
  getActiveTargetColor,
} from './physics/cardShots';
import {
  OPPONENT_OPENING_BREAK_PLAN,
  type ScriptedBreakPlan,
  createBreakRackBalls,
  getScriptedBreakPlan,
  resolveBreakBranch,
} from './presets/breakBranches';
import { FIXED_SHOT_PRESETS, createBallsFromPreset } from './presets/shotPresets';
import {
  FINISHER_DIFFICULTY_META,
  FINISHER_LAYOUT_LIBRARY,
  type FinisherLayoutPreset,
  computeFinisherInitialAimAngle,
  createBallsFromFinisherLayout,
  drawRandomFinisherLayout,
} from './presets/finisherLibrary';
import { type CameraMode3D, SnookerTable3D } from './render3d/SnookerTable3D';

interface ExtendedTableStageProps extends TableStageProps {
  /** 调试用：显示 D 区 3 分区颜色覆盖层 */
  showDZoneDebug?: boolean;
  /** 强制重摆计数器 */
  resetNonce?: number;
  /** 实时回调当前台面的一库翻袋物理前置条件校验结果（向下兼容） */
  onBankCheckChange?: (result: BankShotCheckResult) => void;
  /** 实时回调上一杆结束后的实际台面全卡牌线路校验报告（直攻/远台/翻袋/防守） */
  onRoutesChange?: (report: LiveTableRoutesReport) => void;
  /** 实时回调当前一杆致胜球型库实际抽中/加载的球型 */
  onFinisherLayoutSelected?: (layout: FinisherLayoutPreset | null, isRandom: boolean) => void;
}

interface SelbyCutinState {
  cmd: TableAnimCommand;
  targetPresetId: 'selby_escape_1' | 'selby_escape_2';
  quote: string;
  elapsedMs: number;
  totalMs: number;
  ballsSwapped: boolean;
  chalkPlayed: boolean;
  strikePlayed: boolean;
  revealTriggered: boolean;
}

interface SelbyCutinRenderView {
  quote: string;
  visibleChars: number;
  opacity: number;
  zoom: number;
  canSkip: boolean;
}

const SELBY_DEFENSE_QUOTES: Record<'selby_escape_1' | 'selby_escape_2', string> = {
  selby_escape_1: '只要白球还留在台上，这局就还没结束。——看看这一杆，你打算怎么解。',
  selby_escape_2: '急着进攻的人，最容易在凌晨犯错。——这次，把白球藏得再深一点。',
};

interface CompiledBallTrack {
  ballId: string;
  delayMs: number;
  durationMs: number;
  points: Array<{ x: number; y: number; railHit?: boolean }>;
  cumLengths: number[];
  totalLength: number;
  firedRailIndices: Set<number>;
}

interface AutoBreakSimState {
  /** 玩家开球请求（若为对手开球演播则为空，改用 animCmd） */
  req?: PhysicsShotRequest;
  animCmd?: TableAnimCommand;
  plan: ScriptedBreakPlan;
  dZone: DZoneRegion;
  cueStart: { x: number; y: number };
  impactWorld: { x: number; y: number };
  tracks: CompiledBallTrack[];
  elapsedMs: number;
  totalDurationMs: number;
  impactFired: boolean;
}

/** 卡牌效果演示前的短促 3D 架杆蓄力状态（260ms 利落展示出杆方向与动作，随后交由真实刚体物理碰撞） */
interface CardCuePrepState {
  cmd: TableAnimCommand;
  cueAnchor: { x: number; y: number };
  strikeAngle: number;
  powerPercent: number;
  tipX: number;
  tipY: number;
  elapsedMs: number;
  durationMs: number;
  noticeText?: string;
}

const CARD_CUE_PREP_MS = 280;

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
  overlayCards,
  onPickOverlayCard,
  onAnimComplete,
  onShotComplete,
  showDZoneDebug = false,
  resetNonce = 0,
  onBankCheckChange,
  onRoutesChange,
  onFinisherLayoutSelected,
}: ExtendedTableStageProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const scene3dRef = useRef<SnookerTable3D | null>(null);
  const worldRef = useRef(new SnookerPhysicsWorld());

  const [cameraMode, setCameraMode] = useState<CameraMode3D>('broadcast_3d');
  const [showAimGuide, setShowAimGuide] = useState(false);
  const [powerPercent, setPowerPercent] = useState(55);
  const [dZone, setDZone] = useState<DZoneRegion>('D_BOT');
  const [shotLocked, setShotLocked] = useState(false);
  const [statusBanner, setStatusBanner] = useState<string>('');
  const [cornerNotice, setCornerNotice] = useState<{ id: number; text: string } | null>(null);
  const [overlayBanner, setOverlayBanner] = useState<{ text: string; accent: string } | null>(null);
  const [selbyCutinView, setSelbyCutinView] = useState<SelbyCutinRenderView | null>(null);
  const [activeFinisherInfo, setActiveFinisherInfo] = useState<{
    layout: FinisherLayoutPreset;
    isRandom: boolean;
  } | null>(null);

  const aimAngleRef = useRef(0);
  const cameraModeRef = useRef<CameraMode3D>('broadcast_3d');
  const showAimGuideRef = useRef(false);
  const draggingCueRef = useRef(false);
  const orbitDraggingRef = useRef(false);
  const lastPointerXRef = useRef(0);
  const shakeRef = useRef(0);
  const selbyCutinRef = useRef<SelbyCutinState | null>(null);
  const cardCuePrepRef = useRef<CardCuePrepState | null>(null);
  const pendingCardAnimRef = useRef<{ cmd: TableAnimCommand; strikeElapsedMs: number; cueAnchor: { x: number; y: number }; strikeAngle: number } | null>(null);
  const autoBreakSimRef = useRef<AutoBreakSimState | null>(null);
  const handledAnimIdRef = useRef<string | null>(null);
  const activeRequestRef = useRef<PhysicsShotRequest | null>(null);
  const activeFinisherLayoutRef = useRef<FinisherLayoutPreset | null>(null);
  const lastDrawnFinisherIdRef = useRef<FinisherLayoutId | null>(null);
  const resolvedFinisherCacheRef = useRef<{
    requestId: string;
    layout: FinisherLayoutPreset;
    isRandom: boolean;
  } | null>(null);
  const revealBannerTimerRef = useRef<number | null>(null);
  const onFinisherLayoutSelectedRef = useRef(onFinisherLayoutSelected);
  onFinisherLayoutSelectedRef.current = onFinisherLayoutSelected;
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
    showAimGuideRef.current = showAimGuide;
  }, [showAimGuide]);

  useEffect(() => {
    void soundManager.init();
    const unlock = () => {
      soundManager.unlockAndStartAmbience();
    };
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  // 卡牌浮现时播放实录扇形展牌音效
  const hadOverlayCardsRef = useRef(false);
  useEffect(() => {
    const hasCards = Boolean(overlayCards && overlayCards.length > 0);
    if (hasCards && !hadOverlayCardsRef.current) {
      soundManager.playCardFan();
    }
    hadOverlayCardsRef.current = hasCards;
  }, [overlayCards]);

  const showCornerNotice = useCallback((text: string) => {
    const id = Date.now() + Math.random();
    setCornerNotice({ id, text });
    window.setTimeout(() => {
      setCornerNotice((curr) => (curr?.id === id ? null : curr));
    }, 2600);
  }, []);

  const refreshRoutes = useCallback(() => {
    const world = worldRef.current;
    // 若上一杆母球犯规落袋，仅按斯诺克规则将白球放回 D 区手中球位置，绝不重置其他球的实际位置
    const cue = world.getCueBall();
    if (cue && cue.potted) {
      let rx = BAULK_X - D_RADIUS * 0.45;
      let ry = D_CENTER_Y;
      for (let tries = 0; tries < 8; tries++) {
        const occupied = world.balls.some(
          (b) =>
            b.id !== cue.id &&
            !b.potted &&
            Math.hypot(b.x - rx, b.y - ry) < BALL_RADIUS * 2.15,
        );
        if (!occupied) break;
        ry = D_CENTER_Y + (tries % 2 === 0 ? 1 : -1) * (Math.floor(tries / 2) + 1) * BALL_RADIUS * 2.2;
        const clamped = clampToDZone(rx, ry);
        rx = clamped.x;
        ry = clamped.y;
      }
      cue.potted = false;
      cue.x = rx;
      cue.y = ry;
      cue.vx = 0;
      cue.vy = 0;
    }

    if (!onBankCheckChange && !onRoutesChange) return;
    const report = analyzeTableRoutes(world.balls);
    onRoutesChange?.(report);
    onBankCheckChange?.(report.bank);
  }, [onBankCheckChange, onRoutesChange]);

  const isPhysicsInteractive = Boolean(
    pendingShot &&
      !(overlayCards && overlayCards.length > 0) &&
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

  // 加载物理请求对应的固定球型、一杆致胜随机球型库或 D 区开球
  useEffect(() => {
    if (revealBannerTimerRef.current !== null) {
      window.clearTimeout(revealBannerTimerRef.current);
      revealBannerTimerRef.current = null;
    }

    if (!pendingShot) {
      activeRequestRef.current = null;
      activeFinisherLayoutRef.current = null;
      setActiveFinisherInfo(null);
      onFinisherLayoutSelectedRef.current?.(null, false);
      return;
    }

    activeRequestRef.current = pendingShot;
    selbyCutinRef.current = null;
    setSelbyCutinView(null);
    cardCuePrepRef.current = null;
    pendingCardAnimRef.current = null;
    autoBreakSimRef.current = null;
    setOverlayBanner(null);
    setCornerNotice(null);
    setShotLocked(false);

    if (pendingShot.mode === 'break_free') {
      activeFinisherLayoutRef.current = null;
      setActiveFinisherInfo(null);
      onFinisherLayoutSelectedRef.current?.(null, false);

      const rack = createBreakRackBalls();
      worldRef.current.loadBalls(rack, 1.05);
      const cue = worldRef.current.getCueBall();
      if (cue) {
        const initZone = getDZoneRegion(cue.y);
        setDZone(initZone);
        const plan = getScriptedBreakPlan(initZone);
        const imp = normToWorld(plan.impactNorm.x, plan.impactNorm.y);
        aimAngleRef.current = Math.atan2(imp.y - cue.y, imp.x - cue.x);
      }
      setPowerPercent(72);
      setCameraMode('broadcast_3d');
      setStatusBanner('开球：仅需将白球放在 D上区 或 D下区，按空格自动开球后进入卡牌对战');
      refreshRoutes();
      return;
    }

    // 一杆致胜球型库（10 种球型，未指定 presetId 或明确指定 finisherLayoutId 时走球型库随机/指定加载）
    const shouldUseFinisherLibrary =
      pendingShot.mode === 'finisher_shot' &&
      (pendingShot.finisherLayoutId !== undefined || !pendingShot.presetId);

    if (shouldUseFinisherLibrary) {
      const cached = resolvedFinisherCacheRef.current;
      let layout: FinisherLayoutPreset;
      let isRandom: boolean;
      const isFreshRequest = cached?.requestId !== pendingShot.requestId;

      if (!isFreshRequest && cached) {
        // 同一 requestId 下的“重摆本杆”保留刚才抽中的球型，方便玩家重试挑战
        layout = cached.layout;
        isRandom = cached.isRandom;
      } else if (
        pendingShot.finisherLayoutId &&
        pendingShot.finisherLayoutId !== 'random'
      ) {
        layout = FINISHER_LAYOUT_LIBRARY[pendingShot.finisherLayoutId];
        isRandom = false;
        resolvedFinisherCacheRef.current = {
          requestId: pendingShot.requestId,
          layout,
          isRandom,
        };
      } else {
        layout = drawRandomFinisherLayout({
          difficultyPool: pendingShot.finisherDifficultyPool,
          excludeIds: lastDrawnFinisherIdRef.current
            ? [lastDrawnFinisherIdRef.current]
            : undefined,
        });
        isRandom = true;
        lastDrawnFinisherIdRef.current = layout.id;
        resolvedFinisherCacheRef.current = {
          requestId: pendingShot.requestId,
          layout,
          isRandom,
        };
      }

      const balls = createBallsFromFinisherLayout(layout);
      worldRef.current.loadBalls(balls, layout.pocketAssist);
      aimAngleRef.current = computeFinisherInitialAimAngle(layout, balls);

      activeFinisherLayoutRef.current = layout;
      setActiveFinisherInfo({ layout, isRandom });
      onFinisherLayoutSelectedRef.current?.(layout, isRandom);

      setCameraMode(layout.recommendedCamera);
      setPowerPercent(layout.defaultPowerPercent);
      setStatusBanner(layout.hintText);

      const meta = FINISHER_DIFFICULTY_META[layout.difficulty];
      if (isFreshRequest) {
        soundManager.playCardReveal();
      }
      setOverlayBanner({
        text: isRandom
          ? `一杆致胜 · 系统随机球型：${layout.name}（${meta.label} ${meta.starText} · ${layout.categoryTag}）`
          : `一杆致胜球型：${layout.name}（${meta.label} ${meta.starText} · ${layout.categoryTag}）`,
        accent: meta.accentHex,
      });
      revealBannerTimerRef.current = window.setTimeout(() => {
        setOverlayBanner(null);
        revealBannerTimerRef.current = null;
      }, 2800);

      refreshRoutes();
      return () => {
        if (revealBannerTimerRef.current !== null) {
          window.clearTimeout(revealBannerTimerRef.current);
          revealBannerTimerRef.current = null;
        }
      };
    }

    activeFinisherLayoutRef.current = null;
    setActiveFinisherInfo(null);
    onFinisherLayoutSelectedRef.current?.(null, false);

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
          setStatusBanner('后手首杆（仅瞄准）：力度已锁定 · 按住拖动旋转瞄准，空格或点「出杆」击球');
        } else {
          setPowerPercent(preset.mode === 'selby_escape' ? 56 : 52);
          setStatusBanner(pendingShot.hintText || preset.hintText);
        }
        refreshRoutes();
      }
    }
  }, [pendingShot, refreshRoutes, resetNonce]);

  // 无物理请求且台面为空时初始化静态卡牌展示桌（已有台面球型时保持连续一致，不重置！）
  useEffect(() => {
    if (
      pendingShot ||
      selbyCutinRef.current ||
      cardCuePrepRef.current ||
      pendingCardAnimRef.current ||
      worldRef.current.balls.length > 0
    ) {
      return;
    }
    const specs: Array<{ id: string; color: BallColor | 'cue'; x: number; y: number }> = [
      { id: 'cue', color: 'cue', ...normToWorld(0.32, 0.52) },
      { id: 'green', color: 'green', ...normToWorld(OFFICIAL_COLOR_SPOTS.green.x, OFFICIAL_COLOR_SPOTS.green.y) },
      { id: 'brown', color: 'brown', ...normToWorld(OFFICIAL_COLOR_SPOTS.brown.x, OFFICIAL_COLOR_SPOTS.brown.y) },
      { id: 'yellow', color: 'yellow', ...normToWorld(OFFICIAL_COLOR_SPOTS.yellow.x, OFFICIAL_COLOR_SPOTS.yellow.y) },
      { id: 'blue', color: 'blue', ...normToWorld(OFFICIAL_COLOR_SPOTS.blue.x, OFFICIAL_COLOR_SPOTS.blue.y) },
      { id: 'pink', color: 'pink', ...normToWorld(OFFICIAL_COLOR_SPOTS.pink.x, OFFICIAL_COLOR_SPOTS.pink.y) },
      { id: 'black', color: 'black', ...normToWorld(OFFICIAL_COLOR_SPOTS.black.x, OFFICIAL_COLOR_SPOTS.black.y) },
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
    refreshRoutes();
  }, [pendingShot, redsLeft, refreshRoutes]);

  // 接收卡牌演出与塞尔比防守特写切镜指令（所有碰撞击球一律使用真实刚体物理引擎！）
  useEffect(() => {
    if (!lastAnim || handledAnimIdRef.current === lastAnim.id) return;
    handledAnimIdRef.current = lastAnim.id;

    if (lastAnim.animType === 'selby_snooker_defense') {
      // 严禁直接让白球在台面滑动！切至塞尔比特写与台词，在黑幕特写期间静默摆好防守球型，再平滑拉回 3D 镜头
      const targetPresetId: 'selby_escape_1' | 'selby_escape_2' =
        lastAnim.targetEscapePresetId === 'selby_escape_2' ? 'selby_escape_2' : 'selby_escape_1';
      const quote = SELBY_DEFENSE_QUOTES[targetPresetId];
      const totalMs = Math.max(3400, lastAnim.durationMs ?? 3400);

      setCameraMode('broadcast_3d');
      setOverlayBanner(null);
      setCornerNotice(null);

      selbyCutinRef.current = {
        cmd: lastAnim,
        targetPresetId,
        quote,
        elapsedMs: 0,
        totalMs,
        ballsSwapped: false,
        chalkPlayed: false,
        strikePlayed: false,
        revealTriggered: false,
      };
      setSelbyCutinView({
        quote,
        visibleChars: 0,
        opacity: 0,
        zoom: 1.03,
        canSkip: false,
      });
      return;
    }

    if (lastAnim.animType === 'chalk_buff') {
      const cue = worldRef.current.getCueBall();
      if (cue) scene3dRef.current?.spawnSparks(cue.x, cue.y, '#38BDF8', 18);
      soundManager.playSfx('cue.chalk.swipe', 0.85);
      showCornerNotice(lastAnim.popupText ?? '巧粉增益');
      const doneId = lastAnim.id;
      window.setTimeout(() => onAnimComplete(doneId), 450);
      return;
    }

    // 对手先手开球：满编 15 红开球，直接留出机会红球给玩家上手！
    if (lastAnim.animType === 'opponent_break') {
      const rack = createBreakRackBalls();
      worldRef.current.loadBalls(rack, 1.08);
      const cue = worldRef.current.getCueBall();
      const plan = OPPONENT_OPENING_BREAK_PLAN;
      const impactWorld = normToWorld(plan.impactNorm.x, plan.impactNorm.y);
      const cueStart = cue ? { x: cue.x, y: cue.y } : normToWorld(0.16, 0.56);

      const tracks: CompiledBallTrack[] = [];
      let maxTrackEnd = 0;
      for (const tr of plan.trajectories) {
        const b = worldRef.current.balls.find((item) => item.id === tr.ballId);
        if (!b) continue;
        const startPt = tr.ballId === 'cue' ? { ...impactWorld } : { x: b.x, y: b.y };
        const pts: Array<{ x: number; y: number; railHit?: boolean }> = [startPt];
        if (tr.waypoints) {
          for (const wp of tr.waypoints) {
            const w = normToWorld(wp.x, wp.y);
            pts.push({ x: w.x, y: w.y, railHit: wp.railHit });
          }
        }
        const endW = normToWorld(tr.end.x, tr.end.y);
        pts.push({ x: endW.x, y: endW.y });
        const cumLengths: number[] = [0];
        let total = 0;
        for (let i = 1; i < pts.length; i++) {
          total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
          cumLengths.push(total);
        }
        tracks.push({
          ballId: tr.ballId,
          delayMs: tr.delayMs,
          durationMs: tr.durationMs,
          points: pts,
          cumLengths,
          totalLength: total,
          firedRailIndices: new Set<number>(),
        });
        maxTrackEnd = Math.max(maxTrackEnd, tr.delayMs + tr.durationMs);
      }

      setCameraMode('broadcast_3d');
      setOverlayBanner({ text: '对手开球', accent: '#E2B857' });
      aimAngleRef.current = Math.atan2(impactWorld.y - cueStart.y, impactWorld.x - cueStart.x);
      scene3dRef.current?.triggerStrikeImpulse();
      soundManager.playStrike(0.88);
      autoBreakSimRef.current = {
        animCmd: lastAnim,
        plan,
        dZone: 'D_BOT',
        cueStart,
        impactWorld,
        tracks,
        elapsedMs: 0,
        totalDurationMs: plan.approachMs + maxTrackEnd + 80,
        impactFired: false,
      };
      return;
    }

    setCameraMode('broadcast_3d');
    if (lastAnim.animType === 'forced_defeat_combo') {
      setOverlayBanner({ text: '三次机会耗尽 · 对手发动必杀清台反扑！', accent: '#E11D48' });
    } else {
      setOverlayBanner(null);
    }

    const queueCardPhysicsShot = (
      strikeAngle: number,
      pwr: number,
      tx: number,
      ty: number,
      noticeText?: string,
    ) => {
      const cue = worldRef.current.getCueBall();
      aimAngleRef.current = strikeAngle;
      cardCuePrepRef.current = {
        cmd: lastAnim,
        cueAnchor: cue ? { x: cue.x, y: cue.y } : normToWorld(0.5, 0.5),
        strikeAngle,
        powerPercent: pwr,
        tipX: tx,
        tipY: ty,
        elapsedMs: 0,
        durationMs: CARD_CUE_PREP_MS,
        noticeText,
      };
      soundManager.playSfx('cue.backswing', 0.4);
    };

    // 严格沿用上一杆结束后的当前实际台面球型，绝不重置为固定球型！
    const activeTargetColor: BallColor = getActiveTargetColor(worldRef.current.balls);
    const liveRoutes = analyzeTableRoutes(worldRef.current.balls, activeTargetColor);

    // 1. 一库翻袋卡牌：严格在当前实际球型上校验并击打
    if (lastAnim.animType === 'pot_bank') {
      if (!liveRoutes.bank.playable || !liveRoutes.bank.solution) {
        showCornerNotice(liveRoutes.bank.reason);
        refreshRoutes();
        onAnimComplete(lastAnim.id);
        return;
      }

      const sol = liveRoutes.bank.solution;
      worldRef.current.pocketAssist = 1.08;
      for (const b of worldRef.current.balls) {
        b.isTarget = b.id === sol.targetBallId;
      }
      queueCardPhysicsShot(
        sol.strikeAngle,
        sol.powerPercent,
        0,
        0,
        `一库翻袋 · ${sol.summary}`,
      );
      return;
    }

    // 2. 防守 / 斯诺克卡牌：严格在当前实际球型上执行安全防守击打
    if (lastAnim.animType === 'defense_snooker' || lastAnim.animType === 'defense_safety') {
      if (!liveRoutes.safety.playable || !liveRoutes.safety.solution) {
        showCornerNotice(liveRoutes.safety.reason);
        refreshRoutes();
        onAnimComplete(lastAnim.id);
        return;
      }

      const sol = liveRoutes.safety.solution;
      worldRef.current.pocketAssist = 1.0;
      for (const b of worldRef.current.balls) {
        b.isTarget = b.id === sol.targetBallId;
      }
      queueCardPhysicsShot(sol.strikeAngle, sol.powerPercent, 0, sol.tipY, sol.summary);
      return;
    }

    // 3. 远台强攻卡牌：严格要求当前实际球型满足远台进攻线路
    if (lastAnim.animType === 'pot_long') {
      if (!liveRoutes.long.playable || !liveRoutes.long.solution) {
        showCornerNotice(liveRoutes.long.reason);
        refreshRoutes();
        onAnimComplete(lastAnim.id);
        return;
      }

      const sol = liveRoutes.long.solution;
      worldRef.current.pocketAssist = 1.15;
      for (const b of worldRef.current.balls) {
        b.isTarget = b.id === sol.targetBallId;
      }
      queueCardPhysicsShot(sol.strikeAngle, sol.powerPercent, 0, 0, sol.summary);
      return;
    }

    // 4. 中近台直攻及其他进攻卡牌：严格按当前实际球型执行，不替换成固定球型
    if (
      lastAnim.animType === 'pot_direct' ||
      lastAnim.animType === 'pot_light' ||
      lastAnim.animType === 'pot_thin' ||
      lastAnim.animType === 'pot_power' ||
      lastAnim.animType === 'pot_double'
    ) {
      const strictShortMid =
        lastAnim.animType === 'pot_direct' || lastAnim.animType === 'pot_light';
      const sol = strictShortMid
        ? liveRoutes.direct.solution
        : (liveRoutes.direct.solution ?? liveRoutes.long.solution);

      if (!sol) {
        showCornerNotice(
          strictShortMid ? liveRoutes.direct.reason : '当前实际球型无合法直接进攻进袋线路',
        );
        refreshRoutes();
        onAnimComplete(lastAnim.id);
        return;
      }

      worldRef.current.pocketAssist = 1.15;
      for (const b of worldRef.current.balls) {
        b.isTarget = b.id === sol.targetBallId;
      }
      queueCardPhysicsShot(sol.strikeAngle, sol.powerPercent, 0, 0, sol.summary);
      return;
    }

    // 5. 对手进攻 / 必杀清台：同样在当前实际台面择优击打，保持球型连续一致
    if (lastAnim.animType === 'enemy_attack' || lastAnim.animType === 'forced_defeat_combo') {
      const enemySol =
        liveRoutes.direct.solution ??
        liveRoutes.long.solution ??
        liveRoutes.bank.solution ??
        liveRoutes.safety.solution;

      if (enemySol) {
        worldRef.current.pocketAssist = 'rail' in enemySol ? 1.08 : 1.15;
        for (const b of worldRef.current.balls) {
          b.isTarget = b.id === enemySol.targetBallId;
        }
        const tipY = 'tipY' in enemySol ? enemySol.tipY : 0;
        queueCardPhysicsShot(enemySol.strikeAngle, enemySol.powerPercent, 0, tipY);
        return;
      }
    }

    refreshRoutes();
    onAnimComplete(lastAnim.id);
  }, [lastAnim, onAnimComplete, refreshRoutes, showCornerNotice]);

  // 快捷将白球放入 D上区 或 D下区（无需手动瞄准）
  const placeCueInZone = useCallback((zone: 'D_TOP' | 'D_BOT') => {
    if (!isBreakMode || shotLocked) return;
    const cue = worldRef.current.getCueBall();
    if (!cue) return;
    const targetX = BAULK_X - D_RADIUS * 0.42;
    const targetY = zone === 'D_TOP' ? D_CENTER_Y - D_RADIUS * 0.45 : D_CENTER_Y + D_RADIUS * 0.45;
    const clamped = clampToDZone(targetX, targetY);
    cue.x = clamped.x;
    cue.y = clamped.y;
    setDZone(zone);
    const plan = getScriptedBreakPlan(zone);
    const imp = normToWorld(plan.impactNorm.x, plan.impactNorm.y);
    aimAngleRef.current = Math.atan2(imp.y - cue.y, imp.x - cue.x);
  }, [isBreakMode, shotLocked]);

  // 真实物理出杆（开球模式按空格自动按预设轨迹开球，无需选方向/击球点）
  const fireShot = useCallback(() => {
    const req = activeRequestRef.current;
    if (
      !req ||
      shotLocked ||
      worldRef.current.isSimulating ||
      selbyCutinRef.current ||
      autoBreakSimRef.current
    ) {
      return;
    }

    const cue = worldRef.current.getCueBall();
    if (!cue || cue.potted) return;

    // 1. 开球模式：仅由 D上区 / D下区 决定，自动模拟所有球运动轨迹直到形成目标球型
    if (req.mode === 'break_free') {
      const usedDZone = getDZoneRegion(cue.y);
      const plan = getScriptedBreakPlan(usedDZone);
      const impactWorld = normToWorld(plan.impactNorm.x, plan.impactNorm.y);
      aimAngleRef.current = Math.atan2(impactWorld.y - cue.y, impactWorld.x - cue.x);

      const tracks: CompiledBallTrack[] = [];
      let maxTrackEnd = 0;

      for (const tr of plan.trajectories) {
        const b = worldRef.current.balls.find((item) => item.id === tr.ballId);
        if (!b) continue;
        const startPt =
          tr.ballId === 'cue'
            ? { x: impactWorld.x, y: impactWorld.y }
            : { x: b.x, y: b.y };

        const pts: Array<{ x: number; y: number; railHit?: boolean }> = [startPt];
        if (tr.waypoints) {
          for (const wp of tr.waypoints) {
            const w = normToWorld(wp.x, wp.y);
            pts.push({ x: w.x, y: w.y, railHit: wp.railHit });
          }
        }
        const endW = normToWorld(tr.end.x, tr.end.y);
        pts.push({ x: endW.x, y: endW.y });

        const cumLengths: number[] = [0];
        let total = 0;
        for (let i = 1; i < pts.length; i++) {
          total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
          cumLengths.push(total);
        }

        tracks.push({
          ballId: tr.ballId,
          delayMs: tr.delayMs,
          durationMs: tr.durationMs,
          points: pts,
          cumLengths,
          totalLength: total,
          firedRailIndices: new Set<number>(),
        });
        maxTrackEnd = Math.max(maxTrackEnd, tr.delayMs + tr.durationMs);
      }

      setShotLocked(true);
      scene3dRef.current?.triggerStrikeImpulse();
      soundManager.playStrike(0.92);
      scene3dRef.current?.spawnSparks(cue.x, cue.y, '#F8FAFC', 8);

      autoBreakSimRef.current = {
        req,
        plan,
        dZone: usedDZone,
        cueStart: { x: cue.x, y: cue.y },
        impactWorld,
        tracks,
        elapsedMs: 0,
        totalDurationMs: plan.approachMs + maxTrackEnd + 80,
        impactFired: false,
      };
      return;
    }

    // 2. 其余模式（后手首杆 / 收官杆 / 塞尔比解球）：真实物理引擎出杆
    const usedPower = req.lockPowerAndSpin
      ? (req.presetId ? FIXED_SHOT_PRESETS[req.presetId]?.lockedPowerPercent ?? 58 : 58)
      : powerPercent;
    const usedDZone = getDZoneRegion(cue.y);

    strikeMetaRef.current = {
      dZone: usedDZone,
      powerPercent: usedPower,
      tipX: 0,
      tipY: 0,
    };

    setShotLocked(true);
    scene3dRef.current?.triggerStrikeImpulse();
    soundManager.playStrike(usedPower / 100);
    if (usedPower >= 70) shakeRef.current = 1.0;
    scene3dRef.current?.spawnSparks(cue.x, cue.y, '#F8FAFC', 8);

    worldRef.current.strike(aimAngleRef.current, usedPower, 0, 0);
  }, [powerPercent, shotLocked]);

  // 允许玩家在塞尔比特写念完台词后点击或按空格提前拉回镜头
  const skipSelbyCutin = useCallback(() => {
    const c = selbyCutinRef.current;
    if (!c || c.elapsedMs < 950) return;
    const pullStartMs = c.totalMs - 720;
    if (c.elapsedMs < pullStartMs) {
      c.elapsedMs = pullStartMs;
    }
  }, []);

  // 键盘快捷键（空格出杆、V 切换 3D 机位、←/→ 微调准星、↑/↓ 调力度）
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (selbyCutinRef.current && (e.code === 'Space' || e.code === 'Enter')) {
        e.preventDefault();
        skipSelbyCutin();
        return;
      }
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
        aimAngleRef.current -= e.shiftKey ? 0.0015 : 0.01;
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        e.preventDefault();
        aimAngleRef.current += e.shiftKey ? 0.0015 : 0.01;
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
  }, [fireShot, isPhysicsInteractive, lockPowerAndSpin, shotLocked, skipSelbyCutin]);

  // 主 60fps 物理 + 3D 渲染循环
  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dtMs = Math.min(40, now - lastTs);
      lastTs = now;
      const dtSec = dtMs / 1000;
      const world = worldRef.current;

      // A0. 自动开球全轨迹模拟（D上区 / D下区 → 丝滑形成指定目标球型）
      if (autoBreakSimRef.current) {
        const sim = autoBreakSimRef.current;
        sim.elapsedMs += dtMs;
        const cue = world.getCueBall();

        if (sim.elapsedMs <= sim.plan.approachMs) {
          // 阶段 1：白球出杆后在台呢上严格单调减速冲向红球堆（绝无反物理加速）
          const p = Math.min(1, sim.elapsedMs / sim.plan.approachMs);
          const ease = 1 - Math.pow(1 - p, 1.35);
          if (cue) {
            cue.x = sim.cueStart.x + (sim.impactWorld.x - sim.cueStart.x) * ease;
            cue.y = sim.cueStart.y + (sim.impactWorld.y - sim.cueStart.y) * ease;
          }
        } else {
          if (!sim.impactFired) {
            sim.impactFired = true;
            soundManager.playBallHit(0.95);
            scene3dRef.current?.spawnSparks(sim.impactWorld.x, sim.impactWorld.y, '#E2B857', 16);
            shakeRef.current = 0.95;
          }

          const afterImpactMs = sim.elapsedMs - sim.plan.approachMs;
          for (const track of sim.tracks) {
            const b = world.balls.find((item) => item.id === track.ballId);
            if (!b) continue;
            const localMs = afterImpactMs - track.delayMs;
            if (localMs <= 0) continue;

            const u = Math.min(1, localMs / track.durationMs);
            // 台呢滑动摩擦真实减速曲线
            const s = 1 - Math.pow(1 - u, 2.35);
            const targetDist = s * track.totalLength;

            // 沿折线段采样精确位置，并在碰库点触发碰库音效与火花
            let segIdx = 0;
            while (
              segIdx < track.cumLengths.length - 2 &&
              track.cumLengths[segIdx + 1] < targetDist
            ) {
              const nextWp = track.points[segIdx + 1];
              if (nextWp.railHit && !track.firedRailIndices.has(segIdx + 1)) {
                track.firedRailIndices.add(segIdx + 1);
                soundManager.playRailHit(0.6);
                scene3dRef.current?.spawnSparks(nextWp.x, nextWp.y, '#38BDF8', 6);
              }
              segIdx += 1;
            }

            const segStartLen = track.cumLengths[segIdx];
            const segEndLen = track.cumLengths[segIdx + 1];
            const segSpan = Math.max(0.0001, segEndLen - segStartLen);
            const segT = Math.min(1, Math.max(0, (targetDist - segStartLen) / segSpan));
            const p0 = track.points[segIdx];
            const p1 = track.points[segIdx + 1];

            b.x = p0.x + (p1.x - p0.x) * segT;
            b.y = p0.y + (p1.y - p0.y) * segT;
          }
        }

        if (sim.elapsedMs >= sim.totalDurationMs) {
          // 精确落位所有球
          for (const track of sim.tracks) {
            const b = world.balls.find((item) => item.id === track.ballId);
            const lastPt = track.points[track.points.length - 1];
            if (b && lastPt) {
              b.x = lastPt.x;
              b.y = lastPt.y;
            }
          }
          const finalCue = world.getCueBall();
          const finalNorm = finalCue
            ? worldToNorm(finalCue.x, finalCue.y)
            : { x: 0.78, y: 0.77 };
          const doneReq = sim.req;
          const doneAnim = sim.animCmd;
          autoBreakSimRef.current = null;
          setOverlayBanner(null);
          refreshRoutes();
          showCornerNotice('正常击球，球权转换');

          if (doneAnim) {
            onAnimComplete(doneAnim.id);
          } else if (doneReq) {
            const breakResult = resolveBreakBranch(sim.dZone, 72, 0, 0);
            onShotComplete({
              requestId: doneReq.requestId,
              mode: doneReq.mode,
              breakResult,
              potted: false,
              escaped: false,
              foul: false,
              pointsScored: 0,
              foulPoints: 0,
              playerHpDelta: 0,
              enemyHpDelta: 0,
              firstHitBall: 'red',
              cueBallFinalPos: finalNorm,
              summaryText: '正常击球，球权转换',
            });
          }
        }
      }

      // A1. 卡牌效果演示短促架杆蓄力 → 真实刚体物理出杆
      if (cardCuePrepRef.current) {
        const prep = cardCuePrepRef.current;
        prep.elapsedMs += dtMs;
        if (prep.elapsedMs >= prep.durationMs) {
          cardCuePrepRef.current = null;
          pendingCardAnimRef.current = {
            cmd: prep.cmd,
            strikeElapsedMs: 0,
            cueAnchor: prep.cueAnchor,
            strikeAngle: prep.strikeAngle,
          };
          scene3dRef.current?.triggerStrikeImpulse();
          soundManager.playStrike(prep.powerPercent / 100);
          scene3dRef.current?.spawnSparks(prep.cueAnchor.x, prep.cueAnchor.y, '#F8FAFC', 8);
          if (prep.noticeText) {
            showCornerNotice(prep.noticeText);
          }
          world.strike(prep.strikeAngle, prep.powerPercent, prep.tipX, prep.tipY);
        }
      }

      if (pendingCardAnimRef.current) {
        pendingCardAnimRef.current.strikeElapsedMs += dtMs;
      }

      // A. 物理推进
      if (world.isSimulating) {
        const finished = world.step(dtMs, {
          onBallHit: (x, y, spd) => {
            soundManager.playBallHit(Math.min(1, spd / 16));
            scene3dRef.current?.spawnSparks(x, y, '#E2B857', Math.min(12, Math.ceil(spd * 0.8)));
            if (spd > 12) shakeRef.current = Math.max(shakeRef.current, 0.8);
          },
          onRailHit: (x, y, spd) => {
            soundManager.playRailHit(Math.min(1, spd / 16));
            scene3dRef.current?.spawnSparks(x, y, '#38BDF8', 5);
          },
          onPocket: (x, y, color, isCorner, entrySpeed) => {
            soundManager.playPocket(isCorner, Math.min(1, entrySpeed / 14));
            scene3dRef.current?.spawnSparks(x, y, color === 'cue' ? '#E11D48' : '#E2B857', 16);
          },
        });

        if (finished && pendingCardAnimRef.current) {
          const { cmd } = pendingCardAnimRef.current;
          pendingCardAnimRef.current = null;
          world.respotPottedColors();
          setOverlayBanner(null);
          if (cmd.popupText) {
            showCornerNotice(
              cmd.subText && cmd.subText !== 'demo_setup'
                ? `${cmd.subText} · ${cmd.popupText}`
                : cmd.popupText,
            );
          }
          refreshRoutes();
          onAnimComplete(cmd.id);
        } else if (finished && activeRequestRef.current) {
          const req = activeRequestRef.current;
          const activeFinisher =
            req.mode === 'finisher_shot' ? activeFinisherLayoutRef.current : null;
          const targetBallOn: BallColor = activeFinisher?.ballOn ?? 'red';
          const outcome = world.buildOutcome(targetBallOn);
          // 斯诺克规则：仍有红球在台时，落袋的彩球立即复位至官方点位
          world.respotPottedColors();
          refreshRoutes();
          const finalNorm = worldToNorm(outcome.cueBallFinalX, outcome.cueBallFinalY);

          const playerHpDelta = outcome.foul ? -outcome.foulPoints : 0;
          const enemyHpDelta = !outcome.foul && outcome.pointsScored > 0 ? -outcome.pointsScored : 0;

          if (req.mode === 'break_free') {
            const meta = strikeMetaRef.current;
            const breakResult = resolveBreakBranch(
              meta.dZone,
              meta.powerPercent,
              meta.tipX,
              meta.tipY,
            );
            if (outcome.foul) {
              soundManager.playSfx('foul.miss', 0.8);
              showCornerNotice(
                `犯规（${outcome.foulReason ?? '开球犯规'}），扣除自身 ${outcome.foulPoints} 血量，球权转换`,
              );
            } else if (outcome.pointsScored > 0) {
              soundManager.playSfx('result.win.match', 0.75);
              showCornerNotice(`开球进袋得分 +${outcome.pointsScored}，扣除对手 ${outcome.pointsScored} 血量`);
            } else {
              soundManager.playSfx('result.win.match', 0.5);
              showCornerNotice('正常击球，球权转换');
            }
            onShotComplete({
              requestId: req.requestId,
              mode: req.mode,
              breakResult,
              potted: outcome.targetPotted,
              escaped: false,
              foul: outcome.foul,
              pointsScored: outcome.pointsScored,
              foulPoints: outcome.foulPoints,
              foulReason: outcome.foulReason,
              playerHpDelta,
              enemyHpDelta,
              firstHitBall: outcome.firstHitBall,
              cueBallFinalPos: finalNorm,
              summaryText: outcome.foul
                ? `犯规（${outcome.foulReason}），扣自身 ${outcome.foulPoints} 血`
                : outcome.pointsScored > 0
                  ? `开球得分 +${outcome.pointsScored}，扣对手 ${outcome.pointsScored} 血`
                  : '正常击球，球权转换',
            });
          } else if (req.mode === 'selby_escape') {
            const escaped = !outcome.foul && outcome.firstHitBall === 'red';
            if (escaped) {
              soundManager.playSfx('snooker.escape', 0.9);
              showCornerNotice(
                outcome.pointsScored > 0
                  ? `解球并进红球，扣除对手 ${outcome.pointsScored} 血量`
                  : '解球成功',
              );
            } else {
              const penalty = Math.max(4, outcome.foulPoints);
              soundManager.playFoul(outcome.foulReason ?? '未解到红球', penalty);
              showCornerNotice(
                `犯规（${outcome.foulReason ?? '未解到红球'}），扣除自身 ${penalty} 血量，球权转换`,
              );
            }
            const escapeFoulPts = escaped ? 0 : Math.max(4, outcome.foulPoints);
            onShotComplete({
              requestId: req.requestId,
              mode: req.mode,
              presetId: req.presetId,
              potted: outcome.targetPotted,
              escaped,
              foul: !escaped,
              pointsScored: escaped ? outcome.pointsScored : 0,
              foulPoints: escapeFoulPts,
              foulReason: escaped ? undefined : (outcome.foulReason ?? '未解到红球'),
              playerHpDelta: escaped ? 0 : -escapeFoulPts,
              enemyHpDelta: escaped && outcome.pointsScored > 0 ? -outcome.pointsScored : 0,
              firstHitBall: outcome.firstHitBall,
              cueBallFinalPos: finalNorm,
              summaryText: escaped
                ? '解球成功'
                : `犯规（${outcome.foulReason ?? '未解到红球'}），扣自身 ${escapeFoulPts} 血`,
            });
          } else {
            const potted = outcome.targetPotted && !outcome.foul;
            if (potted) {
              const pottedColor = outcome.pottedBalls[0] ?? targetBallOn;
              soundManager.playScore(pottedColor);
              if (req.mode === 'finisher_shot') {
                soundManager.playSfx('result.win.match', 0.9);
              }
              const winNotice = activeFinisher
                ? `一杆致胜！【${activeFinisher.name}】打进得分 +${outcome.pointsScored}，直接终结对局！`
                : `得分 +${outcome.pointsScored}，扣除对手 ${outcome.pointsScored} 血量`;
              showCornerNotice(winNotice);
              onShotComplete({
                requestId: req.requestId,
                mode: req.mode,
                presetId: req.presetId,
                finisherLayoutId: activeFinisher?.id,
                finisherLayoutName: activeFinisher?.name,
                finisherDifficulty: activeFinisher?.difficulty,
                potted: true,
                escaped: false,
                foul: false,
                pointsScored: outcome.pointsScored,
                foulPoints: 0,
                playerHpDelta: 0,
                enemyHpDelta,
                firstHitBall: outcome.firstHitBall,
                cueBallFinalPos: finalNorm,
                summaryText: activeFinisher
                  ? `一杆致胜成功（${activeFinisher.name}），得分 +${outcome.pointsScored}`
                  : `合法进袋，得分 +${outcome.pointsScored}，扣对手 ${outcome.pointsScored} 血`,
              });
            } else {
              if (outcome.foul) {
                soundManager.playFoul(outcome.foulReason, outcome.foulPoints);
              } else {
                soundManager.playSfx('player.miss.soft', 0.8);
              }
              const noticeText = outcome.foul
                ? activeFinisher
                  ? `一杆致胜失手 · 犯规（${outcome.foulReason}），扣自身 ${outcome.foulPoints} 血`
                  : `犯规（${outcome.foulReason}），扣除自身 ${outcome.foulPoints} 血量，球权转换`
                : activeFinisher
                  ? `一杆致胜失手（${activeFinisher.name}），球权转换`
                  : '正常击球，球权转换';

              const missResult: PhysicsShotResult = {
                requestId: req.requestId,
                mode: req.mode,
                presetId: req.presetId,
                finisherLayoutId: activeFinisher?.id,
                finisherLayoutName: activeFinisher?.name,
                finisherDifficulty: activeFinisher?.difficulty,
                potted: false,
                escaped: false,
                foul: outcome.foul,
                pointsScored: 0,
                foulPoints: outcome.foulPoints,
                foulReason: outcome.foulReason,
                playerHpDelta,
                enemyHpDelta: 0,
                firstHitBall: outcome.firstHitBall,
                cueBallFinalPos: finalNorm,
                summaryText: noticeText,
              };

              // 严禁任何“白球自行平滑滑动归位”，保留自然停球后直接交由后续特写过场处理
              showCornerNotice(noticeText);
              onShotComplete(missResult);
            }
          }
        }
      }

      // B. 塞尔比防守特写过场：切入特写 → 念台词 & 幕后静默摆好防守球型 → 拉回 3D 镜头揭示斯诺克已就位
      if (selbyCutinRef.current) {
        const c = selbyCutinRef.current;
        c.elapsedMs += dtMs;

        const fadeInMs = 360;
        const fadeOutStartMs = c.totalMs - 720;

        if (!c.chalkPlayed && c.elapsedMs >= 220) {
          c.chalkPlayed = true;
          soundManager.playSfx('cue.chalk.swipe', 0.52);
        }

        // 画面完全切入特写后，在幕后静默切换为防守已就位的真实球型（全程绝不让球滑动！）
        if (!c.ballsSwapped && c.elapsedMs >= fadeInMs + 40) {
          c.ballsSwapped = true;
          const targetPreset = FIXED_SHOT_PRESETS[c.targetPresetId];
          world.loadBalls(createBallsFromPreset(targetPreset), 1.0);
          refreshRoutes();
        }

        // 幕后轻柔出杆与微触音效，营造“塞尔比已在暗处稳稳做好斯诺克”的临场感
        if (!c.strikePlayed && c.elapsedMs >= 1620) {
          c.strikePlayed = true;
          soundManager.playSfx('cue.strike.soft', 0.48);
          window.setTimeout(() => {
            soundManager.playSfx('ball.hit.kiss', 0.36);
          }, 180);
        }

        // 开始淡出特写并把 3D 镜头从白球近景平滑拉回全场，揭示防守已经做好
        if (!c.revealTriggered && c.elapsedMs >= fadeOutStartMs) {
          c.revealTriggered = true;
          const cueAfter = world.getCueBall();
          scene3dRef.current?.triggerCameraPullBack(
            cueAfter ? { x: cueAfter.x, y: cueAfter.y } : undefined,
          );
          soundManager.playSfx('snooker.full', 0.85);
          showCornerNotice('斯诺克防守已就位，轮到你解球');
        }

        let opacity = 1;
        if (c.elapsedMs < fadeInMs) {
          opacity = c.elapsedMs / fadeInMs;
        } else if (c.elapsedMs >= fadeOutStartMs) {
          opacity = Math.max(0, 1 - (c.elapsedMs - fadeOutStartMs) / (c.totalMs - fadeOutStartMs));
        }

        const typeElapsed = Math.max(0, c.elapsedMs - 340);
        const visibleChars = Math.min(c.quote.length, Math.floor(typeElapsed / 42));
        const zoom = 1.03 + Math.min(1, c.elapsedMs / Math.max(1, fadeOutStartMs)) * 0.08;

        setSelbyCutinView({
          quote: c.quote,
          visibleChars,
          opacity,
          zoom,
          canSkip: c.elapsedMs >= 950 && c.elapsedMs < fadeOutStartMs,
        });

        if (c.elapsedMs >= c.totalMs) {
          const doneId = c.cmd.id;
          selbyCutinRef.current = null;
          setSelbyCutinView(null);
          refreshRoutes();
          onAnimComplete(doneId);
        }
      }

      // D. 3D 渲染帧同步
      shakeRef.current *= 0.85;
      const req = activeRequestRef.current;
      const preset = req?.presetId ? FIXED_SHOT_PRESETS[req.presetId] : undefined;
      const playerShowCue = Boolean(
        isPhysicsInteractive &&
          !shotLocked &&
          !world.isSimulating &&
          !selbyCutinRef.current &&
          !autoBreakSimRef.current &&
          !cardCuePrepRef.current &&
          !pendingCardAnimRef.current,
      );

      // 计算卡牌出牌演示时的 3D 细杆架杆与收杆状态（蓄力 280ms → 送杆击球 → 顺势收杆）
      let renderShowCue = playerShowCue;
      let renderAimAngle = aimAngleRef.current;
      let renderPullback = isBreakMode
        ? 0.25
        : (lockPowerAndSpin ? preset?.lockedPowerPercent ?? 58 : powerPercent) / 100;
      let renderCueRetract = 0;
      let renderCueAnchor: { x: number; y: number } | null = null;

      if (cardCuePrepRef.current) {
        const prep = cardCuePrepRef.current;
        const u = Math.min(1, prep.elapsedMs / prep.durationMs);
        renderShowCue = true;
        renderAimAngle = prep.strikeAngle;
        renderCueAnchor = prep.cueAnchor;
        renderPullback = 0.14 + (1 - Math.pow(1 - u, 2)) * 0.52;
      } else if (pendingCardAnimRef.current) {
        const active = pendingCardAnimRef.current;
        const retractMs = active.strikeElapsedMs - 110;
        if (retractMs < 320) {
          renderShowCue = true;
          renderAimAngle = active.strikeAngle;
          renderCueAnchor = active.cueAnchor;
          renderPullback = -0.05;
          renderCueRetract = retractMs <= 0 ? 0 : Math.pow(retractMs / 320, 1.8) * 1.25;
        } else {
          renderShowCue = false;
        }
      }

      const showCushionGuide =
        req?.mode === 'selby_escape' ||
        Boolean(preset?.showCushionBounce) ||
        Boolean(activeFinisherLayoutRef.current?.showCushionBounce);

      const aimGuide =
        showAimGuideRef.current && playerShowCue
          ? computeAimGuide(world.balls, renderAimAngle, 960, showCushionGuide)
          : null;

      scene3dRef.current?.render(
        {
          balls: world.balls,
          aimAngle: renderAimAngle,
          showCueAndAim: renderShowCue,
          cuePullbackNorm: renderPullback,
          cueRetractOffset: renderCueRetract,
          cueAnchorPx: renderCueAnchor,
          aimGuide,
          cameraMode: cameraModeRef.current,
          isSimulating:
            world.isSimulating ||
            Boolean(autoBreakSimRef.current) ||
            Boolean(cardCuePrepRef.current) ||
            Boolean(pendingCardAnimRef.current) ||
            Boolean(selbyCutinRef.current),
          isBreakMode,
          activeDZone: dZone,
          showDZoneDebug,
          fixedStopMarker: null,
          showSnookerSightLine: false,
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
    refreshRoutes,
    shotLocked,
    showCornerNotice,
    showDZoneDebug,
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

    // 开球模式：仅允许在 D上区 / D下区 放置白球，不需要也不响应点击瞄准出杆（统一按空格出杆）
    if (isBreakMode) {
      if (
        Math.hypot(pt.x - cue.x, pt.y - cue.y) <= Math.max(24, BALL_RADIUS * 4) ||
        isPointNearDZone(pt.x, pt.y, 28)
      ) {
        draggingCueRef.current = true;
        const clamped = clampToDZone(pt.x, pt.y);
        cue.x = clamped.x;
        cue.y = clamped.y;
        const zone = getDZoneRegion(clamped.y);
        setDZone(zone);
        const plan = getScriptedBreakPlan(zone);
        const imp = normToWorld(plan.impactNorm.x, plan.impactNorm.y);
        aimAngleRef.current = Math.atan2(imp.y - cue.y, imp.x - cue.x);
        e.currentTarget.setPointerCapture(e.pointerId);
      }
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

    if (isBreakMode) {
      if (draggingCueRef.current) {
        const clamped = clampToDZone(pt.x, pt.y);
        cue.x = clamped.x;
        cue.y = clamped.y;
        const zone = getDZoneRegion(clamped.y);
        setDZone(zone);
        const plan = getScriptedBreakPlan(zone);
        const imp = normToWorld(plan.impactNorm.x, plan.impactNorm.y);
        aimAngleRef.current = Math.atan2(imp.y - cue.y, imp.x - cue.x);
      }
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
    return resolveBreakBranch(dZone, powerPercent, 0, 0);
  }, [dZone, isBreakMode, powerPercent]);

  return (
    <div className="flex w-full flex-col gap-3 select-none">
      {/* 顶部模式栏 + 3D 机位切换 */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E2B857]/25 bg-[#0F1926]/95 px-4 py-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded bg-[#E2B857]/15 px-2 py-0.5 font-bold text-[#E2B857]">
            {activeFinisherInfo
              ? `${activeFinisherInfo.isRandom ? '一杆致胜 · 随机' : '一杆致胜'} #${String(activeFinisherInfo.layout.index).padStart(2, '0')} ${activeFinisherInfo.layout.name}`
              : pendingShot
                ? pendingShot.title
                : '3D 卡牌对局舞台'}
          </span>
          {activeFinisherInfo && (
            <>
              <span
                className={`rounded border px-1.5 py-0.5 text-[11px] font-semibold ${
                  FINISHER_DIFFICULTY_META[activeFinisherInfo.layout.difficulty].badgeClass
                }`}
              >
                {FINISHER_DIFFICULTY_META[activeFinisherInfo.layout.difficulty].label}{' '}
                {FINISHER_DIFFICULTY_META[activeFinisherInfo.layout.difficulty].starText}
              </span>
              <span className="rounded border border-slate-700 bg-slate-900/90 px-1.5 py-0.5 text-[11px] text-slate-300">
                {activeFinisherInfo.layout.categoryTag}
              </span>
              {activeFinisherInfo.layout.ballOn === 'black' && (
                <span className="rounded border border-amber-400/50 bg-amber-500/15 px-1.5 py-0.5 text-[11px] font-semibold text-amber-200">
                  目标：黑球 (7分)
                </span>
              )}
            </>
          )}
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

      {/* 仅调试开关开启时显示 D 区与分支核对条 */}
      {isBreakMode && showDZoneDebug && liveBreakPreview && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-500/25 bg-emerald-950/35 px-3.5 py-1.5 text-xs">
          <span className="text-emerald-300">
            调试 · 当前白球区域：<strong>{D_ZONE_LABELS[dZone]}</strong>
          </span>
          <span className="text-slate-300">
            调试映射：{liveBreakPreview.branchId} · {liveBreakPreview.branchTitle}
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

        {/* 左上角瞄准镜图标按钮：一键开关 3D 瞄准辅助线 */}
        <button
          type="button"
          aria-label={showAimGuide ? '关闭瞄准辅助线' : '开启瞄准辅助线'}
          aria-pressed={showAimGuide}
          title={showAimGuide ? '瞄准辅助线：已开启（点击关闭）' : '瞄准辅助线：已关闭（点击开启）'}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            const next = !showAimGuide;
            setShowAimGuide(next);
            soundManager.unlockAndStartAmbience();
            soundManager.playSfx(next ? 'ui.confirm' : 'ui.tap', 0.55);
          }}
          className={`absolute top-3 left-3 z-20 flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border backdrop-blur-sm transition duration-150 ${
            showAimGuide
              ? 'border-[#E2B857]/85 bg-[#0B131E]/75 text-[#E2B857] shadow-[0_0_12px_rgba(226,184,87,0.35)] hover:bg-[#0B131E]/90'
              : 'border-slate-500/45 bg-[#0B131E]/55 text-slate-400 hover:border-slate-300/70 hover:text-slate-100'
          }`}
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="h-5 w-5"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="7.5" />
            <line x1="12" y1="1.75" x2="12" y2="5.75" />
            <line x1="12" y1="18.25" x2="12" y2="22.25" />
            <line x1="1.75" y1="12" x2="5.75" y2="12" />
            <line x1="18.25" y1="12" x2="22.25" y2="12" />
            <circle
              cx="12"
              cy="12"
              r={showAimGuide ? '1.6' : '1.1'}
              fill={showAimGuide ? 'currentColor' : 'none'}
            />
            {!showAimGuide && <line x1="4.5" y1="19.5" x2="19.5" y2="4.5" strokeWidth="1.5" />}
          </svg>
        </button>

        {/* 左下角裁判/球权状态提示（无框细体纯文字） */}
        {cornerNotice && (
          <div className="pointer-events-none absolute bottom-3 left-4 text-sm font-light tracking-wider text-slate-100 drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
            {cornerNotice.text}
          </div>
        )}

        {/* 3D 跟杆模式操作轻提示（无框细体纯文字） */}
        {isPhysicsInteractive && !shotLocked && cameraMode === 'cue_3d' && !isBreakMode && (
          <div className="pointer-events-none absolute right-4 bottom-3 text-xs font-light tracking-wide text-[#E2B857]/90 drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
            按住左右拖动旋转瞄准（Shift / ← → 精调） · 空格或点「出杆」击球
          </div>
        )}

        {/* 卡牌对战模式：屏幕中央半透明卡牌浮现（保持背后 3D 球型清晰可见，点选即按卡牌效果演示出杆） */}
        {overlayCards && overlayCards.length > 0 && (
          <div
            onPointerDown={(e) => e.stopPropagation()}
            className="absolute inset-0 flex items-center justify-center px-4"
          >
            <div
              className={`grid w-full gap-3.5 ${
                overlayCards.length >= 4 ? 'max-w-3xl grid-cols-4' : 'max-w-2xl grid-cols-3'
              }`}
            >
              {overlayCards.slice(0, 4).map((card) => (
                <button
                  key={card.instanceId}
                  type="button"
                  aria-disabled={!card.playable}
                  onMouseEnter={() => {
                    if (card.playable) {
                      soundManager.playCardHover();
                    }
                  }}
                  onClick={() => {
                    if (!card.playable) {
                      soundManager.playCardDenied();
                      return;
                    }
                    soundManager.playCardForView(card);
                    onPickOverlayCard?.(card);
                  }}
                  className={`group flex flex-col justify-between rounded-xl border p-3.5 text-left transition duration-200 ${
                    card.playable
                      ? card.highlightGold
                        ? 'border-[#E2B857]/70 bg-[#0B131E]/38 hover:-translate-y-1.5 hover:border-[#E2B857] hover:bg-[#0B131E]/58'
                        : 'border-white/25 bg-[#0B131E]/34 hover:-translate-y-1.5 hover:border-[#E2B857]/80 hover:bg-[#0B131E]/55'
                      : 'cursor-not-allowed border-white/10 bg-[#0B131E]/24 opacity-45'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-normal tracking-wide text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)]">
                        {card.name}
                      </span>
                      <span className="font-mono text-xs font-light text-[#E2B857] drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)]">
                        {card.cost} AP
                      </span>
                    </div>
                    <p className="mt-2 text-xs font-light leading-relaxed text-slate-100/90 drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)]">
                      {card.plainDesc}
                    </p>
                  </div>

                  <div className="mt-3 flex items-center justify-between border-t border-white/15 pt-2 text-[11px] font-light">
                    {card.playable ? (
                      <span className="text-[#E2B857] drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)]">
                        {card.previewDamage
                          ? `预计 -${card.previewDamage} 血`
                          : card.previewShield
                            ? `护盾 +${card.previewShield}`
                            : '点击打出'}
                      </span>
                    ) : (
                      <span className="text-rose-300/90 drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)]">
                        {card.disabledReason ?? '当前不可打出'}
                      </span>
                    )}
                    <span className="text-slate-300/80 transition group-hover:text-white">选择</span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* 塞尔比防守专属特写切镜（无框细体台词，结束后拉回镜头呈现已做好的斯诺克防守） */}
        {selbyCutinView && (
          <div
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              skipSelbyCutin();
            }}
            style={{ opacity: selbyCutinView.opacity }}
            className="absolute inset-0 z-30 flex cursor-pointer items-center justify-center overflow-hidden bg-[#050A12]"
          >
            {/* 深夜顶灯冷暖光晕与电影宽银幕上下暗边 */}
            <div
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  'radial-gradient(circle at 32% 48%, rgba(16, 86, 62, 0.34), rgba(5, 10, 18, 0.94) 64%), radial-gradient(circle at 70% 22%, rgba(226, 184, 87, 0.14), transparent 55%)',
              }}
            />
            <div className="pointer-events-none absolute inset-x-0 top-0 h-[10%] bg-black/85" />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[10%] bg-black/85" />

            {/* 左侧塞尔比像素特写 + 右侧无框细体台词 */}
            <div className="relative z-10 flex w-full max-w-3xl items-center justify-center gap-8 px-10">
              <div className="relative flex shrink-0 items-end justify-center">
                <img
                  src="/assets/sprites/selby_standing.png"
                  alt="马克·塞尔比"
                  draggable={false}
                  style={{
                    imageRendering: 'pixelated',
                    transform: `scale(${selbyCutinView.zoom.toFixed(3)})`,
                  }}
                  className="h-56 w-auto select-none drop-shadow-[0_14px_28px_rgba(0,0,0,0.92)] sm:h-64"
                />
              </div>

              <div className="flex max-w-md flex-col gap-3">
                <p className="text-xs font-light tracking-[0.28em] text-[#E2B857]/90">
                  MARK SELBY · 守夜
                </p>
                <p className="min-h-[4.5rem] text-lg font-light leading-relaxed tracking-wider text-slate-100 drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)] sm:text-xl">
                  「{selbyCutinView.quote.slice(0, selbyCutinView.visibleChars)}」
                </p>
                {selbyCutinView.canSkip && (
                  <p className="text-[11px] font-light tracking-widest text-slate-400/75">
                    点击画面或按空格切回球桌
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* 过场状态提示（无框细体纯文字） */}
        {overlayBanner && (
          <div
            className="pointer-events-none absolute top-4 left-1/2 -translate-x-1/2 text-sm font-light tracking-wider drop-shadow-[0_1px_5px_rgba(0,0,0,0.9)]"
            style={{ color: overlayBanner.accent }}
          >
            {overlayBanner.text}
          </div>
        )}
      </div>

      {/* 底部控制栏：开球模式只选 D上区/D下区 + 空格自动开球；其余模式保留力度条与出杆 */}
      {isPhysicsInteractive &&
        (isBreakMode ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-700/70 bg-[#0D1622] px-4 py-3">
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-400">选择开球区（也可直接在 D 区拖动白球）：</span>
              <button
                type="button"
                disabled={shotLocked}
                onClick={() => placeCueInZone('D_TOP')}
                className={`rounded-lg border px-3.5 py-1.5 text-xs font-semibold transition ${
                  dZone === 'D_TOP'
                    ? 'border-emerald-400 bg-emerald-400/20 text-emerald-200'
                    : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500'
                } disabled:opacity-40`}
              >
                D上区
              </button>
              <button
                type="button"
                disabled={shotLocked}
                onClick={() => placeCueInZone('D_BOT')}
                className={`rounded-lg border px-3.5 py-1.5 text-xs font-semibold transition ${
                  dZone !== 'D_TOP'
                    ? 'border-sky-400 bg-sky-400/20 text-sky-200'
                    : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500'
                } disabled:opacity-40`}
              >
                D下区
              </button>
            </div>

            <button
              type="button"
              disabled={shotLocked}
              onClick={fireShot}
              className="rounded-lg border border-[#E2B857] bg-[#E2B857]/15 px-6 py-2.5 text-sm font-bold text-[#E2B857] transition hover:bg-[#E2B857] hover:text-slate-950 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {shotLocked ? '开球模拟中...' : '按空格自动开球'}
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 items-center gap-3 rounded-xl border border-slate-700/70 bg-[#0D1622] px-4 py-3 md:grid-cols-[1fr_auto]">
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
                <span>大力 (≥65%)</span>
              </div>
            </div>

            {/* 出杆按钮 */}
            <button
              type="button"
              disabled={shotLocked}
              onClick={fireShot}
              className="rounded-lg border border-[#E2B857] bg-[#E2B857]/15 px-6 py-3 text-sm font-bold text-[#E2B857] transition hover:bg-[#E2B857] hover:text-slate-950 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {shotLocked ? '3D 球体滚动中...' : '出杆 (空格)'}
            </button>
          </div>
        ))}
    </div>
  );
}
