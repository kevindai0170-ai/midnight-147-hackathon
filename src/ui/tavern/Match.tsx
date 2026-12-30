import { useEffect, useRef, useState } from 'react';
import { Badge, LevelTree } from './LevelTree';
import { unlockCondition, type Level } from './levels';
import { OpponentProfile } from './OpponentProfile';
import './level-tree.css';
import './opponent-profile.css';

interface CardProps {
  challenge: (id:'ding'|'osullivan'|'selby'|'wuyize'|'higgins'|'williams'|'zhao'|'trump') => void;
  cleared: ReadonlySet<string>;
  level: Level;
  close: () => void;
}

function OpponentCard({ level, cleared, close, challenge }: CardProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const condition = unlockCondition(level, cleared);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    const panel = dialog.current!;
    panel.showModal();
    return () => panel.close();
  }, []);

  return <dialog ref={dialog} className={condition ? 'rival-card rival-locked' : 'rival-card rival-open'}
    aria-labelledby={condition ? 'lock-title' : 'rival-name'}
    aria-describedby={condition ? 'lock-condition' : undefined}
    onCancel={close} onKeyDown={event => {
      if (event.key === 'Escape') event.stopPropagation();
      if ((event.key === 'Enter' || event.key === ' ') &&
        !(event.target instanceof Element && event.target.closest('button'))) event.preventDefault();
    }}
    onClick={event => { if (event.target === event.currentTarget) close(); }}>
    <article>
      {condition ? <>
        <h2 id="lock-title"><Badge cleared={false} />解锁条件</h2>
        <p id="lock-condition" className="rival-lock">{condition}</p>
      </> : <>
        <OpponentProfile level={level} done={cleared.has(level.id)} />
        {pending && <p className="rival-notice" role="status">本关玩法待开放</p>}
      </>}
      <footer>
        {!condition && <button className="rival-start" onClick={() => {
          if ((level.id==='ding' || level.id==='osullivan' || level.id==='selby' || level.id==='higgins' || level.id==='wuyize' || level.id==='williams' || level.id==='zhao' || level.id==='trump') && !unlockCondition(level,cleared)) challenge(level.id);
          else setPending(true);
        }}>开始挑战</button>}
        <button className="rival-exit" onClick={close}>退出</button>
      </footer>
    </article>
  </dialog>;
}

export function Match({ leave, cleared, challenge }: Pick<CardProps,'cleared'|'challenge'> & { leave: () => void }) {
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
    {inspecting && <OpponentCard level={inspecting} cleared={cleared} challenge={challenge}
      close={() => setInspecting(undefined)} />}
  </section>;
}
