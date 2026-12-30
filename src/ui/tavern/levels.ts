import type { FixedShotPresetId, GamePhase, PhysicsShotRequest } from '../../shared/types';

type Stage = PhysicsShotRequest['stageIndex'];
export interface Level {
  id: string;
  title: string;
  stage: Stage;
  lane: -1 | 0 | 1;
  ball: string;
  goal: string;
  preset: FixedShotPresetId;
}

// The centre line advances the night. Each pair of wings is optional and opens
// alongside its main table, so the player has a choice on the first visit.
export const levels: Level[] = [
  { id: 'apprentice', stage: 1, lane: 0, title: '雨夜学徒', ball: 'red',
    goal: '从 D 区开球，再把近袋红球送进右上底袋。', preset: 'stage1_fin_1' },
  { id: 'cut', stage: 1, lane: -1, title: '中台薄切', ball: 'yellow',
    goal: '从中台切进红球，目标是右上底袋。', preset: 'stage1_fin_2' },
  { id: 'long', stage: 1, lane: 1, title: '长台直击', ball: 'green',
    goal: '避开蓝球，从远端击落红球。', preset: 'stage1_fin_3' },
  { id: 'higgins', stage: 2, lane: 0, title: '希金斯', ball: 'blue',
    goal: '后手接球，只能调整方向。收官时轻推红球进中袋。', preset: 'stage2_fin_1' },
  { id: 'guard', stage: 2, lane: -1, title: '绕蓝攻角', ball: 'brown',
    goal: '绕开中台蓝球，斜切红球进右下底袋。', preset: 'stage2_fin_2' },
  { id: 'reverse', stage: 2, lane: 1, title: '反角薄球', ball: 'pink',
    goal: '跨台大角度薄切，瞄准左下底袋。', preset: 'stage2_fin_3' },
  { id: 'selby', stage: 3, lane: 0, title: '塞尔比', ball: 'black',
    goal: '先手开球，再把红球送进中袋，拿下最后一局。', preset: 'selby_fin_1' },
];

export const mainLine = levels.filter(level => !level.lane);
export const progressKey = 'midnight147.break-off.v1';

export function lockedBy(level: Level, cleared: ReadonlySet<string>) {
  const previous = mainLine[level.stage - 2];
  return previous && !cleared.has(previous.id) ? previous : undefined;
}

export function readProgress(raw: string | null) {
  const cleared = new Set<string>();
  if (!raw) return cleared;
  try {
    const ids: unknown = JSON.parse(raw);
    if (Array.isArray(ids)) {
      for (const level of levels) {
        if (ids.includes(level.id) && !lockedBy(level, cleared)) cleared.add(level.id);
      }
    }
  } catch { /* Ignore a damaged save without touching the separate wallet. */ }
  return cleared;
}

export function recommended(cleared: ReadonlySet<string>) {
  return mainLine.find(level => !cleared.has(level.id)) ??
    levels.find(level => !cleared.has(level.id)) ?? levels[0];
}

export function prepareShot(level: Level, finish: boolean): PhysicsShotRequest {
  const stageIndex = level.stage;
  if (finish || level.lane) {
    return {
      requestId: level.id + '-finish', stageIndex, mode: 'finisher_shot',
      title: level.lane ? '球型挑战' : '收官一杆',
      presetId: level.preset, attemptIndex: level.lane < 0 ? 2 : level.lane > 0 ? 3 : 1,
      hintText: level.lane ? level.goal : ['瞄准红球，打进右上底袋。', '轻推红球，打进中袋。', '打进中袋红球，拿下最后一局。'][stageIndex - 1],
      lockPowerAndSpin: false,
    };
  }
  const second = stageIndex === 2;
  return {
    requestId: level.id + '-open', stageIndex,
    mode: second ? 'second_aim_only' : 'break_free',
    presetId: second ? 'stage2_second_open' : undefined,
    title: second ? '后手接球' : '先手开球',
    hintText: second ? '仅调整瞄准方向，力度和打点已锁定。' : '拖动白球，调整力度和打点后出杆。',
    lockPowerAndSpin: second,
  };
}

export function shotPhase(shot: PhysicsShotRequest): GamePhase {
  if (shot.mode === 'break_free') return 'OPENING_BREAK';
  if (shot.mode === 'second_aim_only') return 'OPENING_SECOND_SHOT';
  return 'FINISHER_SHOT';
}
