import { artCell, cardNumber } from '../../data/zhao';
import { useEffect, useRef, type CSSProperties } from 'react';
import { cardKind, phrases, timing, type Action } from '../../data/actions';
import { blocked, forecast, nightDamage, type Duel } from '../../core/duel';
import './actionCard.css';

const ink = {
  红:'#ff8675', 黄:'#f8d252', 绿:'#8cdf84', 棕:'#e5a574',
  蓝:'#82bdff', 粉:'#ff9fc8', 黑:'#c4b6f1', 防守:'#73dacc', 巧粉:'#e9bc7c',
};

export function Face({card,hand=false}:{card:Action;hand?:boolean}) {
  const cell = artCell(card.id);
  const position = (cell%6)*20+'% '+Math.floor(cell/6)*100/6+'%';
  return <span className="action-face" style={{'--ink':ink[card.type]} as CSSProperties}>
    <span className="action-title">{hand && <b className="card-cost">{card.cost}</b>}{card.name}</span>
    <span aria-hidden="true" className="action-print" style={{backgroundPosition:position}} />
    <span className="action-intro">
      {phrases(card).map((phrase,i)=><span key={i}>{phrase}</span>)}
    </span>
    <span className="action-lines">
      <span>行动点<b>{card.cost} 点</b></span>
      <span>使用时机<b>{timing(card)}</b></span>
      <span>技法<b>{card.style}</b></span>
    </span>
  </span>;
}

interface Context {
  state: Duel;
  index: number;
}

interface CardProps {
  card: Action;
  battle?: Context;
}

export function ActionCard({card,inspect}:{card:Action; inspect:()=>void}) {
  return <article className="action-card">
    <button className="inspect-card" type="button" onClick={inspect}
      aria-label={'查看'+card.name+'详情'} aria-haspopup="dialog">
      <Face card={card}/>
    </button>
  </article>;
}

function instructions(card:Action) {
  const kind = cardKind(card);
  if (kind==='红球') return '轮到红球时打出，进球后改打彩球。';
  if (kind==='彩球') return '红球入袋后打出，进'+card.type+'球后改打红球。';
  return '红球、彩球阶段均可用。保持当前连击和进球顺序，不算进球。';
}

export function ActionDetail({card,battle,close}:CardProps & {close:()=>void}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    const panel = dialog.current!;
    panel.showModal();
    return () => panel.close();
  },[]);
  const reason = battle && blocked(battle.state,card);
  const kind = cardKind(card);
  return <dialog className="card-dialog" ref={dialog} aria-label={card.name+'详情'}
    onCancel={close} onClick={event=>{if(event.target===dialog.current) close();}}>
    <section>
      <Face card={card}/>
      <div className="card-notes">
        <small>行动牌　/　{kind}　·　{cardNumber(card.id)}</small>
        <h2>{card.name}</h2>
        <h3>使用条件</h3>
        <p>{instructions(card)}消耗 {card.cost} 行动点。{card.bonus.pay && '生命必须高于 '+card.bonus.pay+' 点。'}</p>
        <h3>打法</h3><p>{card.tip}</p>
        {battle ? <div className="card-result" aria-live="polite">
          <h3>{reason || (battle.state.night?'本杆预计 · 已计入装备、连击与夜赛减伤':'本杆预计 · 已计入装备和连击')}</h3>
          <p>{reason ? '可返回手牌选择其他行动。' : forecast(battle.state,battle.index)}</p>
        </div> : <p className="card-hint">{kind==='彩球'||kind==='红球'
          ? '连击每次提升 20% 基础攻击。夜赛中先抵盾，穿盾攻击除外。剩余攻击按 '+nightDamage.player+'% 扣血，每轮超过 '+nightDamage.threshold+' 生命的部分只计 '+nightDamage.overflow+'%。'
          : '换手后清空护盾与临时加伤，保留专注。每 30 专注可凝神一次。'}</p>}
        <footer>
          <button className="club-btn" onClick={close}>返回 <kbd>Esc</kbd></button>
        </footer>
      </div>
    </section>
  </dialog>;
}
