import { useState } from 'react';
import type { PhysicsShotRequest, PhysicsShotResult } from '../../shared/types';
import { TableStage } from '../../table/TableStage';

const opening: PhysicsShotRequest = {
  requestId: 'tavern-break', mode: 'break_free', stageIndex: 1,
  title: '先手开球', hintText: '拖动白球，调整力度和打点后出杆。', lockPowerAndSpin: false,
};

const finish: PhysicsShotRequest = {
  requestId: 'tavern-finish', mode: 'finisher_shot', presetId: 'stage1_fin_1',
  stageIndex: 1, attemptIndex: 1, title: '收官练习',
  hintText: '瞄准红球，打进右上底袋。合法进球可获 10 枚金币。', lockPowerAndSpin: false,
};

export function Match({ leave, reward }: { leave: () => void; reward: () => void }) {
  const [shot, setShot] = useState(opening);
  const [result, setResult] = useState<PhysicsShotResult>();
  const won = result?.potted && !result.foul && shot === finish;
  function next(request: PhysicsShotRequest) {
    setResult(undefined);
    setShot(request);
  }
  return (
    <section className="night-match" aria-label="雨夜球局">
      <header>
        <h1>雨夜球局 <small>练习台</small></h1>
        <button onClick={leave}>返回大厅 <kbd>Esc</kbd></button>
      </header>
      <TableStage key={shot.requestId} phase={shot === opening ? 'OPENING_BREAK' : 'FINISHER_SHOT'}
        redsLeft={shot === opening ? 15 : 1} pendingShot={result ? undefined : shot}
        onAnimComplete={() => {}} onShotComplete={outcome => {
          if (outcome.requestId !== shot.requestId || result) return;
          setResult(outcome);
          if (shot === finish && outcome.potted && !outcome.foul) reward();
        }} />
      {result && <div className="night-shade">
        <section role="dialog" aria-modal="true" aria-label="击球结果" className="night-panel">
          <h2>{result.breakResult?.branchTitle ?? (won ? '漂亮！ +10 金币' : '这杆没进')}</h2>
          <p>{shot === opening ? '开球完成。换个球型，试试收官那一杆？' :
            won ? '红球落袋，酒保已把奖金放到你的账上。' : '调整瞄准角度，再试一次吧。'}</p>
          <footer>
            <button onClick={leave}>返回大厅</button>
            <button className="primary" autoFocus onClick={() => next(won ? opening : finish)}>
              {shot === opening ? '挑战收官' : won ? '再开一局' : '重新摆球'}
            </button>
          </footer>
        </section>
      </div>}
    </section>
  );
}
