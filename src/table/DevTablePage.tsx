import { useCallback, useMemo, useState } from 'react';
import type {
  CardView,
  FinisherDifficultyTier,
  FinisherLayoutId,
  FixedShotPresetId,
  GamePhase,
  PhysicsShotRequest,
  PhysicsShotResult,
  TableAnimCommand,
  TableAnimType,
} from '../shared/types';
import { soundManager } from '../audio/soundManager';
import { TableStage } from './TableStage';
import type { LiveTableRoutesReport } from './physics/cardShots';
import { FIXED_SHOT_PRESETS } from './presets/shotPresets';
import {
  FINISHER_DIFFICULTY_META,
  FINISHER_LAYOUT_LIBRARY,
  FINISHER_LAYOUT_LIST,
  type FinisherLayoutPreset,
} from './presets/finisherLibrary';

interface LogEntry {
  time: string;
  tag: string;
  payload: unknown;
}

const PRESET_LIST: FixedShotPresetId[] = [
  'stage2_second_open',
  'stage1_fin_1',
  'stage1_fin_2',
  'stage1_fin_3',
  'stage2_fin_1',
  'stage2_fin_2',
  'stage2_fin_3',
  'selby_fin_1',
  'selby_fin_2',
  'selby_fin_3',
  'selby_escape_1',
  'selby_escape_2',
];

const CARD_ANIM_TESTS: Array<{
  label: string;
  animType: TableAnimType;
  routeKey?: 'direct' | 'long' | 'bank' | 'safety';
  popup: string;
  crit?: boolean;
}> = [
  { label: '中近台直攻', animType: 'pot_direct', routeKey: 'direct', popup: '-12' },
  { label: '远台强攻', animType: 'pot_long', routeKey: 'long', popup: '-20', crit: true },
  { label: '一库翻袋', animType: 'pot_bank', routeKey: 'bank', popup: '-24', crit: true },
  { label: '斯诺克防守', animType: 'defense_snooker', routeKey: 'safety', popup: '+10 护盾' },
  { label: '巧粉增益', animType: 'chalk_buff', popup: '+15 专注' },
  { label: '对手顺势击球', animType: 'enemy_attack', popup: '玩家 -16' },
  { label: '塞尔比做斯诺克', animType: 'selby_snooker_defense', popup: '完全封锁' },
  { label: '三次失手必败', animType: 'forced_defeat_combo', popup: '-999 必败', crit: true },
];

const CARD_SFX_AUDITION: Array<{
  label: string;
  tag: string;
  play: () => void;
}> = [
  { label: '洗牌 · 弹指搓洗', tag: 'card.shuffle.riffle', play: () => soundManager.playCardShuffle('riffle') },
  { label: '洗牌 · 手搓切洗', tag: 'card.shuffle.overhand', play: () => soundManager.playCardShuffle('overhand') },
  { label: '切牌 · 分叠拍桌', tag: 'card.cut', play: () => soundManager.playCardCut() },
  { label: '展牌 · 扇形弹出', tag: 'card.fan', play: () => soundManager.playCardFan() },
  { label: '发牌 · 单张滑落', tag: 'card.deal', play: () => soundManager.playCardDeal() },
  { label: '发牌 · 五连发演示', tag: 'card.deal ×5', play: () => soundManager.playCardDealBurst(5, 85) },
  { label: '抽牌 · 抽牌上手', tag: 'card.draw', play: () => soundManager.playCardDraw() },
  { label: '悬停 · 轻掠纸角', tag: 'card.hover', play: () => soundManager.playCardHover() },
  { label: '选牌 · 拿起预选', tag: 'card.select', play: () => soundManager.playCardSelect() },
  { label: '出牌 · 普通进攻', tag: 'card.play.normal', play: () => soundManager.playCardPlay('normal') },
  { label: '出牌 · 重拍强攻', tag: 'card.play.heavy', play: () => soundManager.playCardPlay('heavy') },
  { label: '出牌 · 防守压牌', tag: 'card.play.defense', play: () => soundManager.playCardPlay('defense') },
  { label: '出牌 · 绝杀金卡', tag: 'card.play.gold', play: () => soundManager.playCardPlay('gold') },
  { label: '弃牌 · 推入弃牌堆', tag: 'card.discard', play: () => soundManager.playCardDiscard() },
  { label: '奖励 · 翻牌揭示', tag: 'card.reveal', play: () => soundManager.playCardReveal() },
  { label: '拒止 · 不可出牌', tag: 'card.denied', play: () => soundManager.playCardDenied() },
];

/**
 * 成员 B 专属独立调试台（访问 /?dev=table）
 * 流程：
 * - 开球（玩家 D上/下区按空格自动开球，或对手先手开球）→ 直接进入卡牌对战模式；
 * - 卡牌对战模式中，桌面只按照出的卡牌以真实刚体物理演示卡牌效果；
 * - 独立调试全部 12 套固定物理球型（后手首杆 / 3 关递增收官 / 塞尔比超分防守与解球）。
 */
export function DevTablePage() {
  const [phase, setPhase] = useState<GamePhase>('OPENING_BREAK');
  const [pendingShot, setPendingShot] = useState<PhysicsShotRequest | undefined>({
    requestId: 'dev_break_1',
    mode: 'break_free',
    stageIndex: 1,
    title: '先手开球（选 D上区 / D下区 · 按空格自动开球 → 卡牌对战）',
    hintText: '将白球放在 D上区 或 D下区，按空格自动开球后直接进入卡牌对战模式！',
    lockPowerAndSpin: false,
  });
  const [lastAnim, setLastAnim] = useState<TableAnimCommand | undefined>(undefined);
  const [showDZoneDebug, setShowDZoneDebug] = useState(true);
  const [selbyAutoChain, setSelbyAutoChain] = useState(true);
  const [showCardsOverlay, setShowCardsOverlay] = useState(false);
  const [muted, setMuted] = useState(false);
  const [bgmOn, setBgmOn] = useState(true);
  const [resetNonce, setResetNonce] = useState(0);
  const [playerHp, setPlayerHp] = useState(100);
  const [enemyHp, setEnemyHp] = useState(100);
  const [lastHpNote, setLastHpNote] = useState<string>('');
  const [tableRoutes, setTableRoutes] = useState<LiveTableRoutesReport | null>(null);
  const [activeFinisher, setActiveFinisher] = useState<{
    layout: FinisherLayoutPreset;
    isRandom: boolean;
  } | null>(null);
  const [finisherPoolFilter, setFinisherPoolFilter] = useState<'all' | 'hard_plus' | 'master_only'>('all');
  const [finisherOutcomeBanner, setFinisherOutcomeBanner] = useState<{
    won: boolean;
    text: string;
  } | null>(null);
  const [logs, setLogs] = useState<LogEntry[]>([]);

  // 按上一杆结束后的实际台面球型，实时计算每张卡牌是否符合真实物理线路（绝不重置为固定球型）
  const overlayCards = useMemo<CardView[] | undefined>(() => {
    if (!showCardsOverlay) return undefined;
    const directOk = Boolean(tableRoutes?.direct.playable);
    const bankOk = Boolean(tableRoutes?.bank.playable);
    const longOk = Boolean(tableRoutes?.long.playable);
    const safetyOk = Boolean(tableRoutes?.safety.playable);
    return [
      {
        instanceId: 'ov_direct',
        cardId: 'push_red',
        name: '稳健直攻',
        cost: 1,
        ballType: 'red',
        tags: ['basic'],
        plainDesc: directOk
          ? `符合线路：${tableRoutes?.direct.summary ?? ''}，按当前球型真实出杆。`
          : (tableRoutes?.direct.reason ?? '当前实际球型无中近台直攻线路。'),
        previewDamage: 12,
        playable: directOk,
        disabledReason: '不符合中近台直攻线路',
        highlightGold: directOk,
      },
      {
        instanceId: 'ov_bank',
        cardId: 'cushion_bank_shot',
        name: '一库翻袋',
        cost: 2,
        ballType: 'red',
        tags: ['bank'],
        plainDesc: bankOk
          ? `符合线路：${tableRoutes?.bank.solution?.summary ?? ''}，按当前球型碰库翻进！`
          : '当前实际球型无一库翻袋线路。',
        previewDamage: 24,
        playable: bankOk,
        disabledReason: '不符合一库翻袋线路',
        highlightGold: bankOk,
      },
      {
        instanceId: 'ov_long',
        cardId: 'long_snipe',
        name: '远台强攻',
        cost: 2,
        ballType: 'red',
        tags: ['long'],
        plainDesc: longOk
          ? `符合线路：${tableRoutes?.long.summary ?? ''}，按当前球型远台实打！`
          : (tableRoutes?.long.reason ?? '当前实际球型无远台进攻线路。'),
        previewDamage: 20,
        playable: longOk,
        disabledReason: '不符合远台进攻线路',
        highlightGold: longOk && !directOk,
      },
      {
        instanceId: 'ov_defense',
        cardId: 'safety_baulk',
        name: '斯诺克防守',
        cost: 1,
        ballType: 'defense',
        tags: ['snooker', 'defense'],
        plainDesc: safetyOk
          ? `符合线路：${tableRoutes?.safety.summary ?? ''}，获得护盾保护。`
          : (tableRoutes?.safety.reason ?? '当前实际球型无安全防守线路。'),
        previewShield: 10,
        playable: safetyOk,
        disabledReason: '不符合安全防守线路',
      },
    ];
  }, [showCardsOverlay, tableRoutes]);

  const pushLog = useCallback((tag: string, payload: unknown) => {
    const now = new Date();
    const time = now.toTimeString().slice(0, 8);
    setLogs((prev) => [{ time, tag, payload }, ...prev].slice(0, 12));
  }, []);

  const handleFinisherLayoutSelected = useCallback(
    (layout: FinisherLayoutPreset | null, isRandom: boolean) => {
      setActiveFinisher(layout ? { layout, isRandom } : null);
    },
    [],
  );

  const loadBreakMode = () => {
    setShowCardsOverlay(false);
    setFinisherOutcomeBanner(null);
    setLastAnim(undefined);
    setPhase('OPENING_BREAK');
    setPendingShot({
      requestId: `dev_break_${Date.now()}`,
      mode: 'break_free',
      stageIndex: 1,
      title: '先手开球（选 D上区 / D下区 · 按空格自动开球 → 卡牌对战）',
      hintText: '将白球放在 D上区 或 D下区，按空格自动开球后直接进入卡牌对战模式！',
      lockPowerAndSpin: false,
    });
  };

  /** 触发一杆致胜机会：由系统从 10 种球型库中随机抽取球型让玩家亲自击打 */
  const triggerRandomFinisher = (overrideFilter?: 'all' | 'hard_plus' | 'master_only') => {
    const modeFilter = overrideFilter ?? finisherPoolFilter;
    const difficultyPool: FinisherDifficultyTier[] | undefined =
      modeFilter === 'hard_plus'
        ? ['hard', 'master']
        : modeFilter === 'master_only'
          ? ['master']
          : undefined;

    setShowCardsOverlay(false);
    setFinisherOutcomeBanner(null);
    setLastAnim(undefined);
    setPhase('FINISHER_SHOT');
    setPendingShot({
      requestId: `dev_fin_random_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      mode: 'finisher_shot',
      finisherLayoutId: 'random',
      finisherDifficultyPool: difficultyPool,
      stageIndex: 1,
      title: '一杆致胜 · 系统随机球型',
      hintText: '系统已从一杆致胜球型库中随机生成决胜球型，打进目标球直接获胜！',
      lockPowerAndSpin: false,
    });
  };

  /** 从一杆致胜球型库中直接加载指定的一套球型（便于逐一试打与核对） */
  const loadFinisherLayout = (layoutId: FinisherLayoutId) => {
    const layout = FINISHER_LAYOUT_LIBRARY[layoutId];
    setShowCardsOverlay(false);
    setFinisherOutcomeBanner(null);
    setLastAnim(undefined);
    setPhase('FINISHER_SHOT');
    setPendingShot({
      requestId: `dev_fin_${layoutId}_${Date.now()}`,
      mode: 'finisher_shot',
      finisherLayoutId: layoutId,
      stageIndex: 1,
      title: `一杆致胜 · ${layout.name}`,
      hintText: layout.hintText,
      lockPowerAndSpin: false,
    });
  };

  /** 对手先手开球 → 开球后直接进入卡牌对战模式 */
  const startOpponentBreakFlow = () => {
    setShowCardsOverlay(false);
    setFinisherOutcomeBanner(null);
    setPendingShot(undefined);
    setPhase('OPENING_SECOND_SHOT');
    setLastAnim({
      id: `opp_break_${Date.now()}`,
      animType: 'opponent_break',
    });
  };

  const loadPreset = (presetId: FixedShotPresetId) => {
    const preset = FIXED_SHOT_PRESETS[presetId];
    setShowCardsOverlay(false);
    setFinisherOutcomeBanner(null);
    setLastAnim(undefined);
    if (preset.mode === 'second_aim_only') {
      setPhase('OPENING_SECOND_SHOT');
    } else if (preset.mode === 'selby_escape') {
      setPhase('SELBY_ESCAPE_SHOT');
    } else {
      setPhase('FINISHER_SHOT');
    }

    setPendingShot({
      requestId: `dev_${presetId}_${Date.now()}`,
      mode: preset.mode,
      presetId,
      stageIndex: preset.stageIndex,
      title: `${preset.label} [${preset.difficultyLabel}]`,
      hintText: preset.hintText,
      lockPowerAndSpin: preset.mode === 'second_aim_only',
      fixedCueStopPos: preset.fixedCueStopPos,
    });
  };

  const triggerCardAnim = (item: (typeof CARD_ANIM_TESTS)[number]) => {
    if (item.routeKey && tableRoutes && !tableRoutes[item.routeKey].playable) {
      soundManager.playCardDenied();
      setLastHpNote(tableRoutes[item.routeKey].reason);
      return;
    }
    setShowCardsOverlay(false);
    setPendingShot(undefined);
    setPhase(item.animType === 'selby_snooker_defense' ? 'SELBY_DEFENSE_ANIM' : 'BATTLE_CARD');
    setLastAnim({
      id: `anim_${Date.now()}`,
      animType: item.animType,
      ballColor: tableRoutes?.targetColor ?? 'red',
      popupText: item.popup,
      subText: item.label,
      isCrit: item.crit,
      targetEscapePresetId: 'selby_escape_1',
    });
  };

  const handlePickOverlayCard = useCallback(
    (card: CardView) => {
      setShowCardsOverlay(false);
      pushLog('onPickOverlayCard', { cardId: card.cardId, name: card.name });

      let animType: TableAnimType = 'pot_direct';
      if (card.cardId === 'cushion_bank_shot') animType = 'pot_bank';
      else if (card.cardId === 'long_snipe') animType = 'pot_long';
      else if (card.cardId === 'safety_baulk') animType = 'defense_snooker';

      if (card.previewDamage) {
        setEnemyHp((hp) => Math.max(0, hp - card.previewDamage!));
        setLastHpNote(`打出【${card.name}】：对手 -${card.previewDamage} HP`);
      } else if (card.previewShield) {
        setLastHpNote(`打出【${card.name}】：获得 +${card.previewShield} 护盾`);
      }

      setPendingShot(undefined);
      setPhase('BATTLE_CARD');
      setLastAnim({
        id: `card_${card.cardId}_${Date.now()}`,
        animType,
        ballColor: tableRoutes?.targetColor ?? 'red',
        popupText: card.previewDamage
          ? `-${card.previewDamage}`
          : card.previewShield
            ? `+${card.previewShield} 护盾`
            : undefined,
        subText: card.name,
        isCrit: (card.previewDamage ?? 0) >= 20,
      });
    },
    [pushLog, tableRoutes],
  );

  const handleShotComplete = useCallback(
    (result: PhysicsShotResult) => {
      pushLog('onShotComplete', result);

      // 斯诺克规则血量结算：犯规扣自身血量，得分扣对手血量
      if (result.playerHpDelta < 0) {
        setPlayerHp((hp) => Math.max(0, hp + result.playerHpDelta));
        setLastHpNote(
          `犯规（${result.foulReason ?? '犯规'}）：玩家 ${result.playerHpDelta} HP`,
        );
      } else if (result.enemyHpDelta < 0) {
        setEnemyHp((hp) => Math.max(0, hp + result.enemyHpDelta));
        setLastHpNote(`得分 +${result.pointsScored}：对手 ${result.enemyHpDelta} HP`);
      } else {
        setLastHpNote('正常击球，球权转换');
      }

      // 开球后直接进入卡牌对战模式（桌面只按出的卡牌演示效果，不再播对手多组围球）
      if (result.mode === 'break_free' || result.mode === 'second_aim_only') {
        setPendingShot(undefined);
        setPhase('BATTLE_CARD');
        setShowCardsOverlay(true);
        return;
      }

      // 一杆致胜球型库结算反馈
      if (result.mode === 'finisher_shot' && result.finisherLayoutId) {
        if (result.potted) {
          setEnemyHp(0);
          setLastHpNote(`一杆致胜！【${result.finisherLayoutName}】清脆落袋，直接终结对局！`);
          setFinisherOutcomeBanner({
            won: true,
            text: `一杆致胜！你攻克了【${result.finisherLayoutName}】（得分 +${result.pointsScored}），直接赢得本局！`,
          });
        } else {
          setFinisherOutcomeBanner({
            won: false,
            text: result.foul
              ? `【${result.finisherLayoutName}】失手犯规（${result.foulReason ?? '犯规'}，扣 ${result.foulPoints} 血），可点「重摆本杆」再挑战或「再随机抽一杆」。`
              : `【${result.finisherLayoutName}】差一点进袋！可点「重摆本杆」继续练这杆，或「再随机抽一杆」挑战新球型。`,
          });
        }
        return;
      }

      // 塞尔比超分斩杀杆未进 → 白球固定停位 + 塞尔比做斯诺克防守演出 → 切到物理解球
      if (
        selbyAutoChain &&
        result.mode === 'finisher_shot' &&
        !result.potted &&
        result.presetId?.startsWith('selby_fin_')
      ) {
        const escapePreset: 'selby_escape_1' | 'selby_escape_2' =
          result.presetId === 'selby_fin_1' ? 'selby_escape_1' : 'selby_escape_2';
        setPendingShot(undefined);
        setPhase('SELBY_DEFENSE_ANIM');
        setLastAnim({
          id: `selby_def_${Date.now()}`,
          animType: 'selby_snooker_defense',
          targetEscapePresetId: escapePreset,
          durationMs: 3400,
        });
      }
    },
    [pushLog, selbyAutoChain],
  );

  const handleAnimComplete = useCallback(
    (animId: string) => {
      pushLog('onAnimComplete', { animId });
      if (lastAnim?.id !== animId) return;

      // 对手先手开球后直接进入卡牌对战模式
      if (lastAnim.animType === 'opponent_break') {
        setPhase('BATTLE_CARD');
        setShowCardsOverlay(true);
        return;
      }

      if (lastAnim.animType === 'selby_snooker_defense' && selbyAutoChain) {
        const escapeId = lastAnim.targetEscapePresetId ?? 'selby_escape_1';
        loadPreset(escapeId);
        return;
      }

      // 卡牌对战模式中：一张卡牌演示完毕后，继续展示卡牌供连续出牌演示
      if (phase === 'BATTLE_CARD') {
        setShowCardsOverlay(true);
      }
    },
    [lastAnim, phase, pushLog, selbyAutoChain],
  );

  return (
    <div className="min-h-screen bg-[#0B131E] px-4 py-5 text-slate-100">
      <div className="mx-auto max-w-7xl">
        {/* 顶栏 */}
        <header className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-[#E2B857]">
              Midnight 147 · Member B 3D-POOL WebGL Workbench (`/?dev=table`)
            </p>
            <h1 className="text-xl font-bold text-white">
              成员 B 3D-POOL 真实物理球桌与卡牌演示调试台（Three.js）
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <label className="flex cursor-pointer items-center gap-1.5 rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5">
              <input
                type="checkbox"
                checked={showDZoneDebug}
                onChange={(e) => setShowDZoneDebug(e.target.checked)}
                className="accent-[#E2B857]"
              />
              <span>显示 D 上/下区核对条</span>
            </label>

            <label className="flex cursor-pointer items-center gap-1.5 rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5">
              <input
                type="checkbox"
                checked={selbyAutoChain}
                onChange={(e) => setSelbyAutoChain(e.target.checked)}
                className="accent-[#E2B857]"
              />
              <span>塞尔比失手连播防守→解球</span>
            </label>

            <button
              type="button"
              onClick={() => triggerRandomFinisher()}
              className="rounded border border-[#E2B857] bg-[#E2B857]/20 px-3 py-1.5 font-bold text-[#E2B857] transition hover:bg-[#E2B857] hover:text-slate-950"
            >
              一杆致胜 · 随机抽球型
            </button>

            <button
              type="button"
              onClick={() => {
                setFinisherOutcomeBanner(null);
                setResetNonce((n) => n + 1);
              }}
              className="rounded border border-emerald-500/50 bg-emerald-950/60 px-3 py-1.5 font-semibold text-emerald-300 hover:bg-emerald-900/60"
            >
              重摆本杆
            </button>

            <button
              type="button"
              onClick={() => {
                const next = !bgmOn;
                setBgmOn(next);
                soundManager.unlockAndStartAmbience();
                soundManager.setBgmEnabled(next);
              }}
              className="rounded border border-slate-700 bg-slate-900 px-3 py-1.5 text-slate-300 hover:bg-slate-800"
            >
              {bgmOn ? '配乐开启' : '配乐静音'}
            </button>

            <button
              type="button"
              onClick={() => {
                const next = !muted;
                setMuted(next);
                soundManager.setMuted(next);
              }}
              className="rounded border border-slate-700 bg-slate-900 px-3 py-1.5 text-slate-300 hover:bg-slate-800"
            >
              {muted ? '全部静音' : '音效开启'}
            </button>
          </div>
        </header>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_340px]">
          {/* 左侧：斯诺克血量计分条 + 球桌组件 + 快捷场景切换 */}
          <div className="flex flex-col gap-4">
            {/* 斯诺克规则血量条（得分扣对手血，犯规按 4~7 分扣玩家自身血） */}
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-4 rounded-xl border border-slate-800 bg-[#0F1926] px-4 py-2.5">
              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-emerald-300">玩家 HP（犯规扣自身）</span>
                  <span className="font-mono text-sm font-semibold text-white">{playerHp} / 100</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full bg-emerald-400 transition-all duration-300"
                    style={{ width: `${playerHp}%` }}
                  />
                </div>
              </div>

              <div className="flex flex-col items-center gap-1 px-2 text-center">
                <span className="text-[11px] font-light text-slate-300">
                  {lastHpNote || '红1 · 黄2 · 绿3 · 棕4 · 蓝5 · 粉6 · 黑7'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setPlayerHp(100);
                    setEnemyHp(100);
                    setLastHpNote('');
                  }}
                  className="text-[10px] text-slate-400 underline hover:text-white"
                >
                  重置血量
                </button>
              </div>

              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono text-sm font-semibold text-white">{enemyHp} / 100</span>
                  <span className="font-medium text-rose-300">对手 HP（得分扣对方）</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="ml-auto h-full bg-rose-500 transition-all duration-300"
                    style={{ width: `${enemyHp}%` }}
                  />
                </div>
              </div>
            </div>

            <TableStage
              phase={phase}
              redsLeft={tableRoutes?.redsRemaining ?? 15}
              tableTagLabels={['卡牌对战模式 · 严格按上一杆实际球型校验线路']}
              lastAnim={lastAnim}
              pendingShot={pendingShot}
              overlayCards={overlayCards}
              onPickOverlayCard={handlePickOverlayCard}
              onAnimComplete={handleAnimComplete}
              onShotComplete={handleShotComplete}
              onRoutesChange={setTableRoutes}
              onFinisherLayoutSelected={handleFinisherLayoutSelected}
              showDZoneDebug={showDZoneDebug}
              resetNonce={resetNonce}
            />

            {/* 一杆致胜击球结果条（便于立刻重练或连续随机抽题） */}
            {finisherOutcomeBanner && (
              <div
                className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-2.5 text-xs ${
                  finisherOutcomeBanner.won
                    ? 'border-[#E2B857]/60 bg-[#E2B857]/12 text-amber-100'
                    : 'border-rose-500/40 bg-rose-950/35 text-rose-100'
                }`}
              >
                <span className="font-medium">{finisherOutcomeBanner.text}</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setFinisherOutcomeBanner(null);
                      setResetNonce((n) => n + 1);
                    }}
                    className="rounded border border-slate-600 bg-slate-900/80 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:border-slate-400"
                  >
                    重摆本杆
                  </button>
                  <button
                    type="button"
                    onClick={() => triggerRandomFinisher()}
                    className="rounded border border-[#E2B857] bg-[#E2B857] px-3 py-1 text-[11px] font-bold text-slate-950 hover:bg-amber-300"
                  >
                    再随机抽一杆
                  </button>
                </div>
              </div>
            )}

            {/* 场景快速切换面板 */}
            <section className="rounded-xl border border-slate-800 bg-[#0F1926] p-3.5">
              {/* 0. 一杆致胜随机球型库（10 种覆盖简单/中等/困难/大师级球型） */}
              <div className="mb-3 rounded-lg border border-[#E2B857]/30 bg-[#0A121D] p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-[#E2B857]">
                      0. 一杆致胜随机球型库（10 种球型 · 含 6 种高难/大师球型）
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      玩家获得一杆致胜机会时，系统从球型库无连重随机抽题（2 简单 / 2 中等 / 3 困难 / 3 大师），点击下方也可单独试打任意球型。
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <div className="flex items-center rounded border border-slate-700 bg-slate-950 p-0.5 text-[11px]">
                      {(
                        [
                          ['all', '全库10种'],
                          ['hard_plus', '困难+大师(6)'],
                          ['master_only', '仅大师(3)'],
                        ] as const
                      ).map(([key, label]) => (
                        <button
                          key={key}
                          type="button"
                          onClick={() => setFinisherPoolFilter(key)}
                          className={`rounded px-2 py-1 transition ${
                            finisherPoolFilter === key
                              ? 'bg-slate-700 font-semibold text-white'
                              : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => triggerRandomFinisher()}
                      className="rounded-md bg-[#E2B857] px-3.5 py-1.5 text-xs font-bold text-slate-950 shadow transition hover:bg-amber-300"
                    >
                      随机抽一杆致胜球型
                    </button>
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-1.5 sm:grid-cols-5">
                  {FINISHER_LAYOUT_LIST.map((item) => {
                    const meta = FINISHER_DIFFICULTY_META[item.difficulty];
                    const isCurrent = activeFinisher?.layout.id === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        title={item.hintText}
                        onClick={() => loadFinisherLayout(item.id)}
                        className={`flex flex-col items-start gap-1 rounded-lg border px-2.5 py-2 text-left transition ${
                          isCurrent
                            ? 'border-[#E2B857] bg-[#E2B857]/18 shadow-[0_0_12px_rgba(226,184,87,0.22)]'
                            : 'border-slate-800 bg-slate-900/75 hover:border-slate-600 hover:bg-slate-800/80'
                        }`}
                      >
                        <div className="flex w-full items-center justify-between gap-1">
                          <span className="font-mono text-[10px] text-slate-400">
                            #{String(item.index).padStart(2, '0')}
                          </span>
                          <span
                            className={`rounded border px-1 py-0.2 text-[10px] font-semibold ${meta.badgeClass}`}
                          >
                            {meta.label} {meta.starText}
                          </span>
                        </div>
                        <div className="text-xs font-semibold text-white">
                          {item.name}
                        </div>
                        <div className="flex w-full items-center justify-between text-[10px] text-slate-400">
                          <span>{item.categoryTag}</span>
                          {isCurrent && (
                            <span className="font-semibold text-[#E2B857]">
                              {activeFinisher.isRandom ? '随机抽中' : '当前'}
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mb-2 text-xs font-bold text-[#E2B857]">1. 开局 & 传统固定球型预设（兼容联调）</div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={loadBreakMode}
                  className={`rounded px-2.5 py-1.5 text-xs font-semibold transition ${
                    pendingShot?.mode === 'break_free'
                      ? 'bg-[#E2B857] text-slate-950'
                      : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                  }`}
                >
                  玩家先手开球 (D上/下 → 卡牌对战)
                </button>
                <button
                  type="button"
                  onClick={startOpponentBreakFlow}
                  className={`rounded px-2.5 py-1.5 text-xs font-semibold transition ${
                    lastAnim?.animType === 'opponent_break'
                      ? 'bg-[#38BDF8] text-slate-950'
                      : 'bg-sky-950/70 text-sky-200 hover:bg-sky-900/70'
                  }`}
                >
                  对手先手开球 (→ 卡牌对战)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPendingShot(undefined);
                    setPhase('BATTLE_CARD');
                    setShowCardsOverlay((v) => !v);
                  }}
                  className={`rounded px-2.5 py-1.5 text-xs font-semibold transition ${
                    showCardsOverlay
                      ? 'bg-emerald-400 text-slate-950'
                      : 'bg-emerald-950/70 text-emerald-200 hover:bg-emerald-900/70'
                  }`}
                >
                  {showCardsOverlay ? '收起卡牌浮层' : '展开卡牌对战浮层'}
                </button>
                {PRESET_LIST.map((id) => {
                  const p = FIXED_SHOT_PRESETS[id];
                  const active = pendingShot?.presetId === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => loadPreset(id)}
                      className={`rounded px-2.5 py-1.5 text-xs transition ${
                        active
                          ? 'bg-[#E2B857] font-bold text-slate-950'
                          : id.startsWith('selby_')
                            ? 'bg-rose-950/60 text-rose-200 hover:bg-rose-900/60'
                            : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                      }`}
                    >
                      {p.label}
                    </button>
                  );
                })}
              </div>

              <div className="mb-2 mt-4 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold text-[#38BDF8]">
                  2. 按上一杆实际球型实时校验的卡牌线路（不切固定球型）
                </span>
                {tableRoutes && (
                  <span className="text-[11px] text-slate-300">
                    余红 {tableRoutes.redsRemaining} ·{' '}
                    <span className={tableRoutes.direct.playable ? 'text-emerald-300' : 'text-slate-500'}>
                      直攻{tableRoutes.direct.playable ? '✓' : '✗'}
                    </span>{' '}
                    ·{' '}
                    <span className={tableRoutes.long.playable ? 'text-emerald-300' : 'text-slate-500'}>
                      远台{tableRoutes.long.playable ? '✓' : '✗'}
                    </span>{' '}
                    ·{' '}
                    <span className={tableRoutes.bank.playable ? 'text-emerald-300' : 'text-slate-500'}>
                      翻袋{tableRoutes.bank.playable ? '✓' : '✗'}
                    </span>{' '}
                    ·{' '}
                    <span className={tableRoutes.safety.playable ? 'text-emerald-300' : 'text-slate-500'}>
                      防守{tableRoutes.safety.playable ? '✓' : '✗'}
                    </span>
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {CARD_ANIM_TESTS.map((item) => {
                  const routeState =
                    item.routeKey && tableRoutes ? tableRoutes[item.routeKey] : null;
                  const blocked = Boolean(routeState && !routeState.playable);
                  const matched = Boolean(routeState && routeState.playable);
                  return (
                    <button
                      key={`${item.animType}_${item.label}`}
                      type="button"
                      title={routeState ? routeState.reason : item.label}
                      onClick={() => triggerCardAnim(item)}
                      className={`rounded border px-2.5 py-1.5 text-xs transition ${
                        blocked
                          ? 'border-slate-800 bg-slate-900/50 text-slate-500 hover:border-rose-500/40'
                          : matched
                            ? 'border-emerald-500/60 bg-emerald-950/50 text-emerald-200 hover:bg-emerald-900/60'
                            : 'border-slate-700 bg-slate-900 text-slate-200 hover:border-[#38BDF8] hover:text-[#38BDF8]'
                      }`}
                    >
                      {item.label}
                      {routeState ? (matched ? ' ✓' : ' ✗') : ''}
                    </button>
                  );
                })}
              </div>
              <div className="mb-2 mt-4 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold text-amber-300">
                  3. 卡牌专属音效包试听台（22_card · 15 事件 / 36 实录 WAV）
                </span>
                <span className="text-[11px] text-slate-400">
                  重复点击同一按钮自动轮换变体不连重
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {CARD_SFX_AUDITION.map((sfx) => (
                  <button
                    key={sfx.tag}
                    type="button"
                    title={sfx.tag}
                    onClick={() => {
                      soundManager.unlockAndStartAmbience();
                      sfx.play();
                      pushLog('cardSfxAudition', { event: sfx.tag, label: sfx.label });
                    }}
                    className="rounded border border-amber-500/30 bg-amber-950/25 px-2.5 py-1.5 text-xs text-amber-100 transition hover:border-amber-400 hover:bg-amber-900/40"
                  >
                    {sfx.label}
                  </button>
                ))}
              </div>
            </section>
          </div>

          {/* 右侧：实时回调契约 JSON 观察窗 */}
          <aside className="flex flex-col rounded-xl border border-slate-800 bg-[#0D1622] p-3.5">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-bold text-[#E2B857]">
                契约回调日志（A/B 联调校验）
              </span>
              <button
                type="button"
                onClick={() => setLogs([])}
                className="text-[11px] text-slate-400 hover:text-white"
              >
                清空
              </button>
            </div>

            <div className="flex max-h-[640px] flex-1 flex-col gap-2 overflow-y-auto pr-1 font-mono text-[11px]">
              {logs.length === 0 ? (
                <div className="rounded border border-dashed border-slate-700 p-4 text-center text-slate-500">
                  开球或打出卡牌后，这里会实时打印传给成员 A 的 PhysicsShotResult / onAnimComplete 契约对象。
                </div>
              ) : (
                logs.map((entry, idx) => (
                  <div
                    key={`${entry.time}_${idx}`}
                    className="rounded-lg border border-slate-700/80 bg-[#091019] p-2.5"
                  >
                    <div className="mb-1 flex items-center justify-between text-[10px]">
                      <span className="font-bold text-emerald-400">{entry.tag}</span>
                      <span className="text-slate-500">{entry.time}</span>
                    </div>
                    <pre className="whitespace-pre-wrap break-all text-slate-200">
                      {JSON.stringify(entry.payload, null, 2)}
                    </pre>
                  </div>
                ))
              )}
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
