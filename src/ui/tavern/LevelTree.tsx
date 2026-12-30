import { levels, missingOpponents, type Level, type OpponentId } from './levels';
import { OpponentPortrait } from './OpponentPortrait';

interface TreeProps {
  cleared: ReadonlySet<string>;
  inspect: (level: Level) => void;
}

// Portrait centres and the paths between them use the same coordinate system.
const positions: Record<OpponentId, [number, number]> = {
  ding: [50, 9],
  osullivan: [24, 21], selby: [76, 21],
  wuyize: [50, 34],
  trump: [18, 45], higgins: [82, 45],
  zhao: [50, 59], williams: [50, 84],
};

function route(from: OpponentId, to: OpponentId) {
  const [x, y] = positions[from];
  const [endX, endY] = positions[to];
  const start = 'M' + x + ' ' + y;
  // Turn the two side matches upward from Zhao without crossing Wu's path.
  if (to === 'trump' || to === 'higgins') return start + ' H' + endX + ' V' + endY;
  return start + ' L' + endX + ' ' + endY;
}

function Crown() {
  return <svg className="route-crown" aria-hidden="true" viewBox="0 0 22 14" shapeRendering="crispEdges">
    <path fill="#683316" d="M0 3h3v2h3v2h2V4h2V1h2v3h2v3h2V5h3V3h3v5h-2v6H2V8H0z"/>
    <path fill="#efaa3f" d="M0 2h2v2h2v2h3v2h1V4h2V1h2v3h2v4h1V6h3V4h2V2h2v4h-2v5H2V6H0z"/>
    <path fill="#fff2ab" d="M0 1h3v3H0zM10 0h2v4h-2zM19 1h3v3h-3zM2 11h18v2H2z"/>
    <path fill="#972b26" d="M10 6h2v3h-2z"/>
  </svg>;
}

export function Badge({ cleared }: { cleared: boolean }) {
  return <svg className={'route-badge ' + (cleared ? 'check' : 'lock')}
    aria-hidden="true" viewBox="0 0 16 17" shapeRendering="crispEdges">
    {cleared ? <>
      <path fill="#0c1c23" d="M4 0h8v2h2v2h2v8h-2v2h-2v2H4v-2H2v-2H0V4h2V2h2z"/>
      <path fill="#46c19c" d="M5 1h6v2h2v2h2v6h-2v2h-2v2H5v-2H3v-2H1V5h2V3h2z"/>
      <path fill="#114b43" d="M5 3h6v2h2v6h-2v2H5v-2H3V5h2z"/>
      <path fill="#beffdc" d="M3 8h2v1h2V7h2V5h2V4h2v3h-2v2H9v2H7v1H5v-2H3z"/>
    </> : <>
      <path fill="#090e19" d="M5 0h6v1h2v2h1v4h2v9h-2v1H2v-1H0V7h2V3h1V1h2z"/>
      <path fill="#eef1da" d="M5 1h6v1h1v1h1v5h-3V4H6v4H3V3h1V2h1z"/>
      <path fill="#a5a7a4" d="M4 4h1V3h6v1H6v4H4zM11 5h2v3h-2z"/>
      <path fill="#9a5528" d="M1 8h14v7h-2v1H3v-1H1z"/>
      <path fill="#f1b458" d="M1 8h14v6H1z"/>
      <path fill="#fff2b2" d="M1 8h14v1H3v4H1z"/>
      <path fill="#251825" d="M7 9h2v1h1v2H9v2H7v-2H6v-2h1z"/>
    </>}
  </svg>;
}

export function LevelTree({ cleared, inspect }: TreeProps) {
  return (
    <div className="route-board" role="group" aria-label="点击头像查看对手档案或解锁条件"
      onKeyDown={event => {
        // Keep Enter and Space from reopening the last clicked portrait.
        if (event.key === 'Enter' || event.key === ' ') event.preventDefault();
      }}>
      <svg className="route-lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        {levels.map(node => node.requires.map(from => {
          const path = route(from, node.id);
          const ready = !missingOpponents(node, cleared).length;
          const state = !cleared.has(from) ? 'locked' : ready && !cleared.has(node.id) ? 'open' : 'passed';
          return <g key={from + node.id} data-from={from} data-to={node.id} className={state}>
            <path d={path}/><path d={path}/><path d={path}/>
          </g>;
        }))}
      </svg>
      {levels.map((node, index) => {
        const [x, y] = positions[node.id];
        const done = cleared.has(node.id);
        const locked = missingOpponents(node, cleared).length > 0;
        const status = locked ? 'locked' : done ? 'passed' : 'open';
        return <button key={node.id} type="button" data-level={node.id} tabIndex={-1}
          style={{ left: x + '%', top: y + '%' }}
          aria-haspopup="dialog" aria-label={locked ? `未知对手 ${index + 1}，未解锁，查看解锁条件`
            : node.name + (done ? ' 已通关' : ' 已解锁')}
          className={'route-node ' + status} onClick={() => inspect(node)}>
          {node.id === 'ding' && <Crown />}
          <OpponentPortrait id={node.id} locked={locked} faceLeft={x > 50} />
          {(locked || done) && <Badge cleared={done} />}
          <span className="route-name">{locked ? '???' : node.title}</span>
        </button>;
      })}
    </div>
  );
}
