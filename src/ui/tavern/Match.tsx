import { useEffect, useRef, useState } from 'react';
import { Badge, LevelTree } from './LevelTree';
import { missingOpponents, progressKey, readProgress, type Level } from './levels';
import { OpponentPortrait } from './OpponentPortrait';
import './level-tree.css';

function loadProgress() {
  try { return readProgress(localStorage.getItem(progressKey)); }
  catch { return new Set<string>(); }
}

const attributes = ['进攻', '防守', '走位', '旋转', '解球'];

interface CardProps {
  cleared: ReadonlySet<string>;
  level: Level;
  close: () => void;
}

function OpponentCard({ level, cleared, close }: CardProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const missing = missingOpponents(level, cleared);
  const locked = missing.length > 0;
  const done = cleared.has(level.id);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    const panel = dialog.current!;
    panel.showModal();
    return () => panel.close();
  }, []);

  return <dialog ref={dialog} className="rival-card" aria-labelledby="rival-name"
    onCancel={close} onKeyDown={event => {
      if (event.key === 'Escape') event.stopPropagation();
      if (event.key === 'Enter' || event.key === ' ') event.preventDefault();
    }}
    onClick={event => { if (event.target === event.currentTarget) close(); }}>
    <article>
      <header>
        <span>{level.id === 'ding' ? '决胜局' : '对手档案'}</span>
        <span className={locked ? 'locked' : 'available'}>
          {(locked || done) && <Badge cleared={done} />}
          {locked ? '未解锁' : done ? '已通关' : '已解锁'}
        </span>
      </header>
      <div className="rival-identity">
        <OpponentPortrait id={level.id} locked={locked} />
        <div>
          <p>{level.nickname}<i aria-hidden="true" />{level.style}</p>
          <h2 id="rival-name">{level.name}</h2>
          <small lang="en">{level.english}</small>
        </div>
      </div>
      <dl className="rival-stats">
        {attributes.map((label, index) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd aria-label={level.ratings[index] + ' / 5'}>
              {[1, 2, 3, 4, 5].map(point =>
                <i key={point} className={point <= level.ratings[index] ? 'filled' : undefined} />)}
            </dd>
          </div>
        ))}
      </dl>
      {locked && <p className="rival-lock">
        <strong>还需击败</strong>{missing.map(node => node.title).join('、')}
      </p>}
      {pending && <p className="rival-notice" role="status">本关玩法待开放</p>}
      <footer>
        <button className="rival-start" disabled={locked} onClick={() => setPending(true)}>开始挑战</button>
        <button className="rival-exit" onClick={close}>退出</button>
      </footer>
    </article>
  </dialog>;
}

export function Match({ leave }: { leave: () => void }) {
  const [cleared] = useState(loadProgress);
  const [inspecting, setInspecting] = useState<Level>();

  return <section className="level-tree" aria-label="夜赛选关">
    <div className="break-view" aria-hidden="true" />
    <header className="route-header">
      <button onClick={leave}><span aria-hidden="true">‹</span> 返回酒馆 <kbd>Esc</kbd></button>
      <div className="route-title">
        <span>THE BREAK-OFF</span>
        <h1>夜赛选关</h1>
      </div>
    </header>
    <LevelTree cleared={cleared} inspect={setInspecting} />
    {inspecting && <OpponentCard level={inspecting} cleared={cleared}
      close={() => setInspecting(undefined)} />}
  </section>;
}
