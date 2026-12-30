import { useEffect, useRef } from 'react';
import { levels, lockedBy, mainLine, type Level } from './levels';
import './level-tree.css';

interface TreeProps {
  level: Level;
  cleared: ReadonlySet<string>;
  temporary: boolean;
  select: (level: Level) => void;
  start: () => void;
  leave: () => void;
  battle: () => void;
}

// Keep the paths and their targets in the same projection, including on phones.
function position(node: Level) {
  return {
    x: 50 + node.lane * (node.stage === 1 ? 32 : 26),
    y: 82 - (node.stage - 1) * 34 - (node.lane ? 16 : 0),
  };
}

function routeTo(node: Level) {
  const parent = mainLine[node.stage - (node.lane ? 1 : 2)];
  const start = position(parent);
  const end = position(node);
  if (!node.lane) return 'M50 ' + start.y + ' V' + end.y;
  const sign = node.lane;
  return 'M50 ' + start.y + ' h' + (sign * 8) + ' l' + (sign * 9) + ' -16 H' + end.x;
}

function stepFrom(node: Level, key: string) {
  let lane: number = node.lane;
  let stage: number = node.stage;
  switch (key) {
    case 'ArrowLeft': case 'KeyA': lane = Math.max(-1, lane - 1); break;
    case 'ArrowRight': case 'KeyD': lane = Math.min(1, lane + 1); break;
    case 'ArrowUp': case 'KeyW': stage++; break;
    case 'ArrowDown': case 'KeyS': stage--; break;
    default: return;
  }
  if (lane && stage === 3 && node.stage === 3) stage = 2;
  if (stage === 3 || stage === 0) lane = 0;
  return levels.find(n => n.lane === lane && n.stage === stage) ?? mainLine[node.stage - 1];
}

function Crown() {
  return <svg className="route-crown" aria-hidden="true" viewBox="0 0 22 14" shapeRendering="crispEdges">
    <path fill="#683316" d="M0 3h3v2h3v2h2V4h2V1h2v3h2v3h2V5h3V3h3v5h-2v6H2V8H0z"/>
    <path fill="#efaa3f" d="M0 2h2v2h2v2h3v2h1V4h2V1h2v3h2v4h1V6h3V4h2V2h2v4h-2v5H2V6H0z"/>
    <path fill="#fff2ab" d="M0 1h3v3H0zM10 0h2v4h-2zM19 1h3v3h-3zM2 11h18v2H2z"/>
    <path fill="#972b26" d="M10 6h2v3h-2z"/>
  </svg>;
}

function Badge({ cleared }: { cleared: boolean }) {
  return <svg className="route-badge" aria-hidden="true" viewBox="0 0 16 16" shapeRendering="crispEdges">
    <path fill={cleared ? '#0f4844' : '#15202d'} stroke={cleared ? '#8bf6c1' : '#baac92'}
      d="M4 1h8v2h2v2h1v7h-2v2h-2v1H5v-1H3v-2H1V5h1V3h2z" />
    {cleared ? <path fill="#9effcb" d="M3 8h2v2h2V8h2V6h2V4h2v4h-2v2H9v2H5v-2H3z"/> :
      <path fill="#f0e1c8" fillRule="evenodd" d="M5 7V4h1V3h4v1h1v3h1v6H4V7zm2 0h2V5H7zm0 2v2h2V9z"/>}
  </svg>;
}

function Ball({ node }: { node: Level }) {
  return <span className={'route-ball ' + node.ball} aria-hidden="true">
    <svg viewBox="0 0 40 40" shapeRendering="crispEdges">
      <path fill="#090f16" d="M12 0h16v2h4v2h4v4h2v4h2v16h-2v4h-2v4h-4v2h-4v2H12v-2H8v-2H4v-4H2v-4H0V12h2V8h2V4h4V2h4z"/>
      <path fill="var(--rim)" d="M12 2h16v2h4v2h2v2h2v4h2v16h-2v4h-2v2h-2v2h-4v2H12v-2H8v-2H6v-2H4v-4H2V12h2V8h2V6h2V4h4z"/>
      <path fill="var(--metal)" d="M2 20h36v8h-2v4h-2v2h-2v2h-4v2H12v-2H8v-2H6v-2H4v-4H2z"/>
      <path fill="#10141b" d="M13 4h14v2h4v3h3v4h2v14h-2v4h-3v3h-4v2H13v-2H9v-3H6v-4H4V13h2V9h3V6h4z"/>
      <path fill="var(--shade)" d="M14 6h12v2h4v2h2v4h2v12h-2v4h-2v2h-4v2H14v-2h-4v-2H8v-4H6V14h2v-4h2V8h4z"/>
      <path fill="var(--paint)" d="M14 6h12v2h4v2h2v12h-2v3h-3v3h-4v2H12v-2H9v-3H6V14h2v-4h2V8h4z"/>
      <path fill="var(--lit)" d="M14 7h11v2h3v4h-5v3h-6v4h-6v3H8V13h2v-3h4z"/>
      <path fill="#fff4dc" d="M13 9h5v2h-3v2h-3v3H9v-4h2v-2h2zM20 9h2v2h-2z"/>
      <path fill="#fff" opacity=".38" d="M29 25h2v3h-2v2h-3v-2h3z"/>
    </svg>
    {!node.lane && <b>{node.stage}</b>}
  </span>;
}

export function LevelTree({ level, select, cleared, start, leave, temporary, battle }: TreeProps) {
  const blocker = lockedBy(level, cleared);
  const tree = useRef<HTMLDivElement>(null);
  const complete = cleared.has(level.id);
  useEffect(() => {
    function move(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      const next = stepFrom(level, e.code);
      if (next) {
        e.preventDefault();
        select(next);
        tree.current?.querySelector<HTMLButtonElement>('[data-level="' + next.id + '"]')?.focus();
      } else if (e.code === 'KeyE') {
        e.preventDefault();
        start();
      }
    }
    window.addEventListener('keydown', move);
    return () => window.removeEventListener('keydown', move);
  }, [level, select, start]);

  return <section className="level-tree" aria-label="夜赛选关">
    <div className="break-view" aria-hidden="true" />
    <header className="route-header">
      <button onClick={leave}><span aria-hidden="true">‹</span> 返回酒馆 <kbd>Esc</kbd></button>
      <div className="route-title">
        <span>THE BREAK-OFF</span>
        <h1>夜赛选关</h1>
      </div>
      <button onClick={battle}>
        <svg viewBox="0 0 20 18" aria-hidden="true" shapeRendering="crispEdges">
          <path fill="currentColor" d="M0 3h4v12h4v2H2v-5H1V7H0zM6 1h13v16H6z"/>
          <path fill="#382126" d="M8 3h9v12H8z"/>
          <path fill="currentColor" d="M12 5h1v1h1v2h2v2h-2v2h-1v1h-1v-1h-1v-2H9V8h2V6h1z"/>
        </svg>卡牌对战
      </button>
    </header>
    <div ref={tree} className="route-board" role="group" aria-label="关卡路线">
      <svg className="route-lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        {levels.slice(1).map(node => {
          const path = routeTo(node);
          return <g key={node.id} className={cleared.has(node.id) ? 'passed' : lockedBy(node, cleared) ? 'locked' : 'open'}>
            <path d={path}/><path d={path}/><path d={path}/>
          </g>;
        })}
      </svg>
      {levels.map(node => {
        const { x, y } = position(node);
        const done = cleared.has(node.id);
        const locked = !!lockedBy(node, cleared);
        const selected = node === level;
        return <button key={node.id} data-level={node.id} autoFocus={selected} tabIndex={selected ? 0 : -1}
          style={{ left: x + '%', top: y + '%' }} aria-pressed={selected}
          aria-label={(node.lane ? '支线' : '第' + node.stage + '关') + ' ' + node.title + (locked ? ' 未解锁' : done ? ' 已通关' : ' 可挑战')}
          className={'route-node' + (node.lane ? ' wing' : '') + (locked ? ' locked' : done ? ' passed' : '')}
          onClick={() => selected ? start() : select(node)}>
          {node.stage === 3 && <Crown />}
          <Ball node={node} />
          {(locked || done) && <Badge cleared={done} />}
          <span className="route-name">{node.title}</span>
        </button>;
      })}
    </div>
    <footer className="route-details">
      <div className="route-score">
        <strong>{cleared.size}<small> / {levels.length}</small></strong>
        <span>{temporary ? '临时进度' : '已通关'}</span>
      </div>
      <div className="route-info" aria-live="polite">
        <h2>{level.title} <span>{level.lane ? '支线挑战' : '主线 ' + (level.stage === 2 ? '· 后手' : '· 先手')}</span></h2>
        <p>{blocker ? '通关「' + blocker.title + '」后解锁。' : level.goal}</p>
      </div>
      <button className="route-play" disabled={!!blocker} onClick={start}>
        {blocker ? '尚未解锁' : complete ? '再次挑战' : '开始挑战'}
        {!blocker && <kbd>E</kbd>}
      </button>
    </footer>
  </section>;
}
