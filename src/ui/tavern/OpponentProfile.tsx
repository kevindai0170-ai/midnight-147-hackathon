import { useRef, useState, type CSSProperties } from 'react';
import { artCell } from '../../data/zhao';
import { describe, timing, type Action } from '../../data/actions';
import { Badge } from './LevelTree';
import { OpponentSprite } from './OpponentPortrait';
import { deckEntries, opponentAP, opponentPlans } from './opponentDecks';
import type { Level } from './levels';

const attributes = ['进攻', '防守', '走位', '旋转', '解球'];
const icons = {
  生命: 'M1 3h2V2h3v1h2v2h1V3h2V2h3v1h2v6h-2v2h-2v2h-2v2H7v-2H5v-2H3V9H1z',
  初始护盾: 'M1 2h4V1h6v1h4v7h-1v2h-2v2h-2v2H6v-2H4v-2H2V9H1zM4 5v4h1v2h2v1h2v-1h2V9h1V5z',
  行动点: 'M8 0h6l-4 6h5L5 16l2-7H2z',
  收官线: 'M7 0h2v2h3v2h2v3h2v2h-2v3h-2v2H9v2H7v-2H4v-2H2V9H0V7h2V4h2V2h3zM5 4v1H4v6h1v1h6v-1h1V5h-1V4zM6 6h4v4H6z',
};

function Metric({ label, value }: { label: keyof typeof icons; value: number }) {
  return <div>
    <dt><svg aria-hidden="true" viewBox="0 0 16 16" shapeRendering="crispEdges">
      <path fill="currentColor" fillRule="evenodd" d={icons[label]} />
    </svg>{label}</dt>
    <dd>{value}</dd>
  </div>;
}

function CardArt({ card }: { card: Action }) {
  const cell = artCell(card.id);
  const backgroundPosition = (cell % 6) * 20 + '% ' + Math.floor(cell / 6) * 100 / 6 + '%';
  return <span aria-hidden="true" className="rival-art" style={{ backgroundPosition }} />;
}

function Deck({ level, done }: { level: Level; done: boolean }) {
  const entries = deckEntries(level.id);
  const total = entries.reduce((sum, entry) => sum + entry.count, 0);
  const [active, select] = useState(0);
  const detail = useRef<HTMLDivElement>(null);
  const { card, rounds } = entries[active];

  return <section className="rival-deck" aria-label="对手卡组">
    <div className="deck-heading">
      <h3>对手卡组 <small>{total} 张</small></h3>
      <span>{done?'卡组已获得':'首胜获得整套牌 · 同名合并'}</span>
    </div>
    <div className="rival-grid" style={{ '--wide-columns': Math.ceil(entries.length / 2) } as CSSProperties}>
      {entries.map(({ card: item, count }, i) =>
        <button type="button" key={item.id} className="rival-tile"
          aria-label={item.name + '，' + item.cost + ' 行动点，共 ' + count + ' 张'}
          aria-pressed={i === active} aria-controls="rival-detail"
          onPointerEnter={event => { if (event.pointerType !== 'touch') select(i); }}
          onFocus={() => select(i)} onClick={() => {
            select(i);
            // A touch device may only have room for part of the deck at a time.
            requestAnimationFrame(() => detail.current?.scrollIntoView({ block: 'nearest' }));
          }}>
          <CardArt card={item} />
          <b className="tile-ap">{item.cost}</b>
          {count > 1 && <b className="tile-copies">×{count}</b>}
          <span className="tile-label">{item.name}</span>
        </button>)}
    </div>
    <div ref={detail} className="rival-detail" id="rival-detail" aria-live="polite" aria-atomic="true">
      <CardArt card={card} />
      <div>
        <h4>{card.name} <span>{card.cost} 行动点</span></h4>
        <p>{timing(card)}　·　{card.style}　·　第 {rounds.join('、')} 轮</p>
        <div>牌面效果　{describe(card)}</div>
      </div>
    </div>
  </section>;
}

export function OpponentProfile({ level, done }: { level: Level; done: boolean }) {
  const plan = opponentPlans[level.id];
  return <>
    <header>
      <span>{level.id === 'ding' ? '决胜局' : '对手档案'}</span>
      <span className="available">
        玩家{plan.opening}　/　{done && <Badge cleared />}{done ? '已通关' : '已解锁'}
      </span>
    </header>
    <div className="rival-layout">
      <section className="rival-person" aria-label="人物属性">
        <div className="rival-identity">
          <h2 id="rival-name">{level.name}</h2>
          <small lang="en">{level.english}</small>
        </div>
        <div className="rival-stage">
          {[false, true].map(seated => {
            const pose = seated ? (level.id === 'selby' ? '超分' : '收官') : '常态';
            return <figure key={pose}>
              <OpponentSprite id={level.id} seated={seated} />
              <figcaption>{pose}</figcaption>
            </figure>;
          })}
        </div>
        <p className="rival-style">{level.nickname}<i aria-hidden="true" />{level.id==='ding'?'残盾续 6 · 半血觉醒':level.id==='higgins'?'偶数轮 +8 盾 · 干扰专注':level.id==='trump'?'高低杆额外削 4 盾':level.id==='wuyize'?'第 3 球起每球 +8':level.id==='zhao'?'每轮第 2 张起轻推 +6':level.style}</p>
        <dl className="rival-values">
          <Metric label="生命" value={plan.hp} />
          <Metric label="初始护盾" value={plan.shield} />
          <Metric label="行动点" value={opponentAP} />
          <Metric label="收官线" value={plan.lethal} />
        </dl>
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
      </section>
      <Deck level={level} done={done} />
    </div>
  </>;
}
