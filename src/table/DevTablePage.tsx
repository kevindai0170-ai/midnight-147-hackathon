import { useCallback, useMemo, useState } from 'react';
import type {
  BallColor,
  CardView,
  FixedShotPresetId,
  GamePhase,
  PhysicsShotRequest,
  PhysicsShotResult,
  TableAnimCommand,
  TableAnimType,
} from '../shared/types';
import { soundManager } from '../audio/soundManager';
import { TableStage } from './TableStage';
import type { BankShotCheckResult } from './physics/cardShots';
import { FIXED_SHOT_PRESETS } from './presets/shotPresets';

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
  popup: string;
  subTextOverride?: string;
  crit?: boolean;
}> = [
  { label: '直球进袋', animType: 'pot_direct', popup: '-24' },
  { label: '长台重炮', animType: 'pot_long', popup: '-58', crit: true },
  { label: '一库翻袋（当前台面实打）', animType: 'pot_bank', popup: '-46', crit: true },
  {
    label: '一库翻袋（经典下库翻右上演示局）',
    animType: 'pot_bank',
    popup: '-46',
    subTextOverride: 'demo_setup',
    crit: true,
  },
  { label: '巧粉增益', animType: 'chalk_buff', popup: '+15 专注' },
  { label: '斯诺克防守', animType: 'defense_snooker', popup: '+10 护盾' },
  { label: '塞尔比做斯诺克', animType: 'selby_snooker_defense', popup: '完全封锁' },
  { label: '三次失手必败', animType: 'forced_defeat_combo', popup: '-999 必败', crit: true },
];

/**
 * 成员 B 专属独立调试台（访问 /?dev=table）
 * 可在无需等待成员 A 任何代码的情况下，一键测试：
 * - 先手 D 区 3 分区开球（6 分支）
 * - 后手仅瞄准首杆（2 分支）
 * - 全部 12 套固定物理球型
 * - 塞尔比「未打进 → 白球固定停位 → 斯诺克防守演出 → 物理解球」完整串联！
 */
export function DevTablePage() {
  const [phase, setPhase] = useState<GamePhase>('OPENING_BREAK');
  const [pendingShot, setPendingShot] = useState<PhysicsShotRequest | undefined>({
    requestId: 'dev_break_1',
    mode: 'break_free',
    stageIndex: 1,
    title: '先手开球（仅选 D上区 / D下区 · 按空格自动开球）',
    hintText: '将白球放在 D上区 或 D下区，按空格自动开球模拟全轨迹！',
    lockPowerAndSpin: false,
  });
  const [lastAnim, setLastAnim] = useState<TableAnimCommand | undefined>(undefined);
  const [showDZoneDebug, setShowDZoneDebug] = useState(true);
  const [stageAutoFlow, setStageAutoFlow] = useState(true);
  const [selbyAutoChain, setSelbyAutoChain] = useState(true);
  const [showCardsOverlay, setShowCardsOverlay] = useState(false);
  const [muted, setMuted] = useState(false);
  const [bgmOn, setBgmOn] = useState(true);
  const [resetNonce, setResetNonce] = useState(0);
  const [playerHp, setPlayerHp] = useState(100);
  const [enemyHp, setEnemyHp] = useState(100);
  const [lastHpNote, setLastHpNote] = useState<string>('');
  const [bankCheck, setBankCheck] = useState<BankShotCheckResult | null>(null);
  const [logs, setLogs] = useState<LogEntry[]>([]);

  // 玩家打进上手机会球后，在 3D 球桌正中半透明浮现的三张可选卡牌（能看清背后球型）
  const overlayCards = useMemo<CardView[] | undefined>(() => {
    if (!showCardsOverlay) return undefined;
    const bankOk = Boolean(bankCheck?.playable);
    return [
      {
        instanceId: 'ov_direct',
        cardId: 'push_red',
        name: '稳健直攻',
        cost: 1,
        ballType: 'any',
        tags: ['basic'],
        plainDesc: '利用当前球型打出实打直球进袋，扣除对手血量。',
        previewDamage: 12,
        playable: true,
        highlightGold: true,
      },
      {
        instanceId: 'ov_bank',
        cardId: 'cushion_bank_shot',
        name: '一库翻袋',
        cost: 2,
        ballType: 'red',
        tags: ['bank'],
        plainDesc: bankOk
          ? `满足翻袋条件（${bankCheck?.solution?.summary ?? ''}），真实弹性碰库翻进！`
          : '需当前球型存在合法一库翻袋线路方可打出。',
        previewDamage: 24,
        playable: bankOk,
        disabledReason: '当前球型无一库翻袋线路',
        highlightGold: bankOk,
      },
      {
        instanceId: 'ov_long',
        cardId: 'long_snipe',
        name: '远台强攻',
        cost: 2,
        ballType: 'red',
        tags: ['long'],
        plainDesc: '顺势长台强力击球进攻，爆发扣除对手血量。',
        previewDamage: 20,
        playable: true,
      },
    ];
  }, [bankCheck, showCardsOverlay]);

  const pushLog = useCallback((tag: string, payload: unknown) => {
    const now = new Date();
    const time = now.toTimeString().slice(0, 8);
    setLogs((prev) => [{ time, tag, payload }, ...prev].slice(0, 12));
  }, []);

  const loadBreakMode = () => {
    setShowCardsOverlay(false);
    setLastAnim(undefined);
    setPhase('OPENING_BREAK');
    setPendingShot({
      requestId: `dev_break_${Date.now()}`,
      mode: 'break_free',
      stageIndex: 1,
      title: '先手开球（仅选 D上区 / D下区 · 按空格自动开球）',
      hintText: '将白球放在 D上区 或 D下区，按空格自动开球模拟全轨迹！',
      lockPowerAndSpin: false,
    });
  };

  /** 部分关卡：对手先手开球 → 开球后直接给玩家上手机会！ */
  const startOpponentBreakFlow = () => {
    setShowCardsOverlay(false);
    setPendingShot(undefined);
    setPhase('OPENING_SECOND_SHOT');
    setLastAnim({
      id: `opp_break_${Date.now()}`,
      animType: 'opponent_break',
    });
  };

  const enterPlayerOpportunity = useCallback((title: string) => {
    setShowCardsOverlay(false);
    setLastAnim(undefined);
    setPhase('PLAYER_OPPORTUNITY_SHOT');
    setPendingShot({
      requestId: `dev_opp_shot_${Date.now()}`,
      mode: 'player_opportunity',
      stageIndex: 1,
      title,
      hintText: '打进红球直接弹出三张半透明卡牌（可看清背后球型）',
      lockPowerAndSpin: false,
    });
  }, []);

  const loadPreset = (presetId: FixedShotPresetId) => {
    const preset = FIXED_SHOT_PRESETS[presetId];
    setShowCardsOverlay(false);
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
    setPendingShot(undefined);
    setPhase(item.animType === 'selby_snooker_defense' ? 'SELBY_DEFENSE_ANIM' : 'BATTLE_CARD');
    setLastAnim({
      id: `anim_${Date.now()}`,
      animType: item.animType,
      ballColor: 'red',
      popupText: item.popup,
      subText: item.subTextOverride ?? item.label,
      isCrit: item.crit,
      targetEscapePresetId: 'selby_escape_1',
    });
  };

  const handleOpponentScoreTick = useCallback(
    (points: number, ballColor: BallColor, breakTotal: number) => {
      setPlayerHp((hp) => Math.max(0, hp - points));
      setLastHpNote(`对手进 ${ballColor} +${points}（单杆 ${breakTotal}）：玩家 -${points} HP`);
    },
    [],
  );

  const handlePickOverlayCard = useCallback(
    (card: CardView) => {
      setShowCardsOverlay(false);
      pushLog('onPickOverlayCard', { cardId: card.cardId, name: card.name });
      const animType: TableAnimType =
        card.cardId === 'cushion_bank_shot'
          ? 'pot_bank'
          : card.cardId === 'long_snipe'
            ? 'pot_long'
            : 'pot_direct';
      const dmg = card.previewDamage ?? 12;
      setEnemyHp((hp) => Math.max(0, hp - dmg));
      setLastHpNote(`打出【${card.name}】：对手 -${dmg} HP`);
      setPendingShot(undefined);
      setPhase('BATTLE_CARD');
      setLastAnim({
        id: `card_${card.cardId}_${Date.now()}`,
        animType,
        ballColor: 'red',
        popupText: `-${dmg}`,
        subText: card.name,
        isCrit: dmg >= 20,
      });
    },
    [pushLog],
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

      // 关内完整串联 ①：玩家先手开球后无进球 → 自动进入对手连续 7 组红彩围球演播！
      if (stageAutoFlow && result.mode === 'break_free' && result.breakResult) {
        setPendingShot(undefined);
        setPhase('OPPONENT_BREAK_RUN');
        setLastAnim({
          id: `opp_run_${Date.now()}`,
          animType: 'opponent_break_run',
          breakZone: result.breakResult.dZone,
        });
        return;
      }

      // 关内完整串联 ②：玩家打进上手机会球 → 直接在屏幕中央弹出三张半透明卡牌！
      if (
        (result.mode === 'player_opportunity' || result.mode === 'second_aim_only') &&
        result.potted &&
        !result.foul
      ) {
        setPendingShot(undefined);
        setPhase('BATTLE_CARD');
        setShowCardsOverlay(true);
        return;
      }

      // 如果开启了「塞尔比未进自动串联」，失手后自动接塞尔比做斯诺克防守演出 → 切到物理解球！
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
          durationMs: 1300,
        });
      }
    },
    [pushLog, selbyAutoChain, stageAutoFlow],
  );

  const handleAnimComplete = useCallback(
    (animId: string) => {
      pushLog('onAnimComplete', { animId });
      if (lastAnim?.id !== animId) return;

      if (lastAnim.animType === 'opponent_break_run') {
        enterPlayerOpportunity('对手第 8 颗红球失误 · 轮到你上手击球');
        return;
      }
      if (lastAnim.animType === 'opponent_break') {
        enterPlayerOpportunity('对手开球留机会 · 轮到你上手击球');
        return;
      }
      if (lastAnim.animType === 'selby_snooker_defense' && selbyAutoChain) {
        const escapeId = lastAnim.targetEscapePresetId ?? 'selby_escape_1';
        loadPreset(escapeId);
      }
    },
    [enterPlayerOpportunity, lastAnim, pushLog, selbyAutoChain],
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
              成员 B 3D-POOL 真实物理球桌与 12 套固定球型调试台（Three.js）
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
                checked={stageAutoFlow}
                onChange={(e) => setStageAutoFlow(e.target.checked)}
                className="accent-[#E2B857]"
              />
              <span>开球自动连播对手7红失误→上手</span>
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
              onClick={() => setResetNonce((n) => n + 1)}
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
              redsLeft={15}
              tableTagLabels={['近袋直球', '长台机会']}
              lastAnim={lastAnim}
              pendingShot={pendingShot}
              overlayCards={overlayCards}
              onPickOverlayCard={handlePickOverlayCard}
              onOpponentScoreTick={handleOpponentScoreTick}
              onAnimComplete={handleAnimComplete}
              onShotComplete={handleShotComplete}
              onBankCheckChange={setBankCheck}
              showDZoneDebug={showDZoneDebug}
              resetNonce={resetNonce}
            />

            {/* 场景快速切换面板 */}
            <section className="rounded-xl border border-slate-800 bg-[#0F1926] p-3.5">
              <div className="mb-2 text-xs font-bold text-[#E2B857]">1. 开局 & 12 套固定物理球型</div>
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
                  玩家先手开球 (D上/下 → 对手7红失误 → 上手)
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
                  对手先手开球 (直接给玩家上手机会)
                </button>
                <button
                  type="button"
                  onClick={() => setShowCardsOverlay((v) => !v)}
                  className={`rounded px-2.5 py-1.5 text-xs font-semibold transition ${
                    showCardsOverlay
                      ? 'bg-emerald-400 text-slate-950'
                      : 'bg-emerald-950/70 text-emerald-200 hover:bg-emerald-900/70'
                  }`}
                >
                  {showCardsOverlay ? '隐藏半透明3卡牌' : '预览半透明3卡牌'}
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
                  2. 卡牌对战真实物理碰撞演出 & 塞尔比防守过场
                </span>
                {bankCheck && (
                  <span
                    className={`text-[11px] ${
                      bankCheck.playable ? 'text-emerald-300' : 'text-slate-400'
                    }`}
                  >
                    一库翻袋前置校验：{bankCheck.playable ? `✓ ${bankCheck.solution?.summary}` : '✗ 当前台面无真实翻袋线路'}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {CARD_ANIM_TESTS.map((item) => {
                  const isLiveBankBtn =
                    item.animType === 'pot_bank' && item.subTextOverride !== 'demo_setup';
                  const liveBankBlocked = Boolean(isLiveBankBtn && bankCheck && !bankCheck.playable);
                  return (
                    <button
                      key={`${item.animType}_${item.label}`}
                      type="button"
                      onClick={() => triggerCardAnim(item)}
                      className={`rounded border px-2.5 py-1.5 text-xs transition ${
                        liveBankBlocked
                          ? 'border-slate-800 bg-slate-900/50 text-slate-500 hover:border-rose-500/40'
                          : isLiveBankBtn && bankCheck?.playable
                            ? 'border-emerald-500/60 bg-emerald-950/50 text-emerald-200 hover:bg-emerald-900/60'
                            : 'border-slate-700 bg-slate-900 text-slate-200 hover:border-[#38BDF8] hover:text-[#38BDF8]'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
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
                  打出一杆后，这里会实时打印传给成员 A 的 PhysicsShotResult / onAnimComplete 契约对象。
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
