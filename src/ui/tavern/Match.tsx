import { useEffect, useRef, useState } from 'react';
import type { PhysicsShotRequest, PhysicsShotResult } from '../../shared/types';
import { TableStage } from '../../table/TableStage';
import { LevelTree } from './LevelTree';
import { lockedBy, mainLine, prepareShot, progressKey, readProgress, recommended, shotPhase } from './levels';

interface MatchProps {
  leave: () => void;
  battle: () => void;
  reward: () => void;
}

// Keep progress across visits to the bar even if the browser denies storage.
let temporaryProgress: Set<string> | undefined;
function loadProgress() {
  if (temporaryProgress) return temporaryProgress;
  try { return readProgress(localStorage.getItem(progressKey)); }
  catch { return new Set<string>(); }
}

export function Match({ leave, battle, reward }: MatchProps) {
  const [cleared, setCleared] = useState(loadProgress);
  const [level, select] = useState(() => recommended(cleared));
  const [shot, setShot] = useState<PhysicsShotRequest>();
  const [result, setResult] = useState<PhysicsShotResult>();
  const pending = useRef<PhysicsShotRequest | undefined>(undefined);
  const finish = shot?.mode === 'finisher_shot';
  const won = finish && result?.potted && !result.foul;

  function start(finalShot: boolean) {
    if (lockedBy(level, cleared)) return;
    const request = prepareShot(level, finalShot);
    pending.current = request;
    setResult(undefined);
    setShot(request);
  }

  function complete(outcome: PhysicsShotResult) {
    if (!shot || pending.current !== shot || outcome.requestId !== shot.requestId) return;
    pending.current = undefined;
    setResult(outcome);
    if (!finish || !outcome.potted || outcome.foul) return;
    const next = new Set(cleared).add(level.id);
    setCleared(next);
    try {
      localStorage.setItem(progressKey, JSON.stringify([...next]));
      temporaryProgress = undefined;
    } catch { temporaryProgress = next; }
    reward();
  }

  function backToMap() {
    pending.current = undefined;
    setShot(undefined);
    setResult(undefined);
  }

  useEffect(() => {
    if (!shot) return;
    // Escape unwinds one screen at a time, before the hall shortcut sees it.
    function back(event: KeyboardEvent) {
      if (event.code !== 'Escape') return;
      event.stopPropagation();
      if (!event.repeat) backToMap();
    }
    window.addEventListener('keydown', back, true);
    return () => window.removeEventListener('keydown', back, true);
  }, [shot]);

  if (!shot) return (
    <LevelTree level={level} select={select} cleared={cleared} temporary={!!temporaryProgress}
      start={() => start(false)} leave={leave} battle={battle} />
  );
  const next = recommended(cleared);
  function resultTitle(outcome: PhysicsShotResult) {
    if (won) return '通关！ +10 金币';
    if (finish) return outcome.foul ? '击球犯规' : '这杆没进';
    return outcome.breakResult?.branchTitle ?? (outcome.potted && !outcome.foul ? '接球得手' : '接球结束');
  }

  function resultMessage() {
    if (!finish) return '开局完成，接下来是收官一杆。';
    if (result?.foul) return '这一杆犯规了，重新摆球再试一次吧。';
    if (!won) return '调整瞄准角度，再试一次吧。';
    if (level === mainLine.at(-1)) return '最后一颗红球落袋，三场主线全部通关！';
    if (level.lane || next.lane || cleared.has(next.id)) return '红球落袋，酒保已把奖金放到你的账上。';
    return '红球落袋！下一站，' + next.title + '。';
  }
  return (
    <section className="night-match" aria-label="雨夜球局">
      <header>
        <h1>{level.title}<small>{level.lane ? '支线挑战' : '第 ' + level.stage + ' 关'}</small></h1>
        <button onClick={backToMap}>返回选关 <kbd>Esc</kbd></button>
      </header>
      <TableStage key={shot.requestId} phase={shotPhase(shot)}
        redsLeft={shot.mode === 'break_free' ? 15 : 1} pendingShot={result ? undefined : shot}
        onAnimComplete={() => {}} onShotComplete={complete} />
      {result && <div className="night-shade">
        <section role="dialog" aria-modal="true" aria-label="击球结果" className="night-panel">
          <h2>{resultTitle(result)}</h2>
          <p>{resultMessage()}</p>
          <footer>
            {won ? <>
              <button onClick={() => start(false)}>再开一局</button>
              <button className="primary" autoFocus onClick={() => {
                select(next);
                backToMap();
              }}>返回选关</button>
            </> : <>
              <button onClick={backToMap}>返回选关</button>
              <button className="primary" autoFocus onClick={() => start(true)}>
                {finish ? '重新摆球' : '挑战收官'}
              </button>
            </>}
          </footer>
        </section>
      </div>}
    </section>
  );
}
