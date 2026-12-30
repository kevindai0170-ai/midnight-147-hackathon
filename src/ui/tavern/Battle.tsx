import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { autoEndReason, blocked, move, startDuel, type Duel } from '../../core/duel';
import { acquire, baseAp, loadout, loot, stock, type StockItem } from '../../core/tavernShop';
import { Face, ActionDetail } from './ActionCard';
import { Gear, Reward, type Account } from './Equipment';
import './battle.css';

function Points({state:s,cost}:{state:Duel;cost:number}) {
  const bonus = s.maxAp-baseAp;
  return <div className="ap-line" title={'每回合基础 '+baseAp+' 点，训练与装备额外提供 '+bonus+' 点'}>
    行动点
    <div className="ap-bar" role="meter" aria-label="行动点" aria-valuenow={s.ap} aria-valuemin={0} aria-valuemax={s.maxAp}>
      {Array.from({length:s.maxAp},(_,i)=>
        <i key={i} className={i>=s.ap?'empty':i>=s.ap-cost?'paying':''}/>)}
    </div>
    <b>{s.ap} / {s.maxAp}</b>
  </div>;
}

function Hand({state:s,selected,select,pending}:{
  state:Duel; selected?:number; select:(index?:number)=>void; pending:boolean;
}) {
  const count = s.hand.length;
  const selectedCard = useRef<HTMLButtonElement>(null);
  useEffect(()=>{
    selectedCard.current?.scrollIntoView({inline:'nearest',block:'nearest'});
  },[selected]);
  return <div className="hand-table">
    <div className="hand-scroll" key={s.turn}>
      <div className="hand" role="group" aria-label="手牌" style={{'--count':count} as CSSProperties}>
        {s.hand.map((card,index)=>{
          const reason = blocked(s,card);
          const offset = (2*index-count+1)/Math.max(5,count-1);
          return <button key={card.id} className="hand-card" type="button" ref={selected===index?selectedCard:undefined}
            style={{'--tilt':offset*7+'deg','--arc':offset*offset} as CSSProperties}
            aria-pressed={selected===index} data-blocked={!!reason} disabled={pending}
            aria-label={card.name+'，消耗 '+card.cost+' 行动点'+(reason?'，'+reason:'')}
            onClick={()=>select(index===selected?undefined:index)}>
            <Face card={card} hand/>
          </button>;
        })}
        {!count && !pending && <p>手牌已用完，可用凝神补牌</p>}
      </div>
    </div>
  </div>;
}

export function Battle(props:Account & {shop:()=>void;cleared:ReadonlySet<string>}) {
  const {wallet,update,leave} = props;
  const create = ()=>startDuel(loadout(wallet),6,{...wallet,cleared:props.cleared});
  const [s,set] = useState(create);
  const [selected,select] = useState<number>();
  const [detail,inspect] = useState(false);
  const [prior,remember] = useState<Duel>();
  const [spent,spend] = useState(false);
  const [drop,setDrop] = useState<StockItem>();
  const [offers,offer] = useState<StockItem[]>();
  const coins = s.gear.includes('coin')?40:30;
  const watch = s.gear.includes('watch') && !spent;
  const card = selected===undefined ? undefined : s.hand[selected];
  const reason = card && blocked(s,card);
  const auto = autoEndReason(s);
  const ready = card && !auto && !reason;
  const kit = stock.filter(o=>s.gear.includes(o.id));

  function again() {
    select(undefined);
    set(create());
    remember(undefined);
    spend(false);
    setDrop(undefined);
    offer(undefined);
  }
  function play(index:number|'end'|'Q') {
    const next = move(s,index);
    if (s===next) return;
    select(undefined);
    remember(index==='end'?undefined:s);
    set(next);
    let w = wallet;
    if (next.combo>=4 && !drop) {
      const [item] = loot(w,1);
      if (item) {
        setDrop(item);
        w = acquire(w,item,false);
      }
    }
    if (!next.enemy) {
      offer(loot(w,3));
      w = {...w,coins:w.coins+coins};
    }
    if (w!==wallet) update(w);
  }
  // Show the final card's effects before the counterattack. Undo cancels this timer.
  useEffect(()=>{
    if (!auto) return;
    const timer = window.setTimeout(()=>{
      remember(undefined);
      set(move(s,'end'));
    },1300);
    return ()=>window.clearTimeout(timer);
  },[s,auto]);
  useEffect(()=>{
    function onKey(event: KeyboardEvent) {
      if (event.repeat || event.ctrlKey || event.altKey || event.metaKey || detail || auto || !s.hp || !s.enemy) return;
      if (event.code==='KeyQ' && s.focus>=30) play('Q');
    }
    window.addEventListener('keydown',onKey);
    return ()=>window.removeEventListener('keydown',onKey);
  });
  if (offers) return <Reward {...props} offers={offers} coins={coins} again={again}/>;
  if (!s.hp) return <section className="night-panel"><h2>这局惜败</h2>
    <p>{s.log}{drop && <Gear item={drop}/>}{drop?' 已收藏 '+drop.name+'。':''}</p>
    <footer><button onClick={leave}>返回大厅</button><button className="primary" onClick={again}>再战一局</button></footer>
  </section>;

  return <section className="duel">
    <header>
      <b><span>午夜 <em>147</em></span>第 {s.turn} 回合</b>
      <div className="piles">抽牌堆 <b>{s.deck.length}</b><span/>弃牌堆 <b>{s.discard.length}</b></div>
      <div className="duel-wallet">◆ {wallet.coins}<button className="club-btn" onClick={leave}>返回大厅</button></div>
    </header>
    <div className="felt">
      <section className="score player-score">
        <h2>我方 <small>专注 {s.focus} / {s.maxFocus}</small><span>护盾 {s.shield}</span></h2>
        <div className="score-life"><meter min={0} max={s.maxHp} value={s.hp} aria-label="我方生命"/>{s.hp} / {s.maxHp}</div>
        <Points state={s} cost={ready?card.cost:0}/>
      </section>
      <section className="target">
        <h2><span className={s.color?'orb multi':'orb'} aria-hidden="true"/>下一杆 · {s.color?'彩球':'红球'}</h2>
        <p>{s.combo} 连击　×{(1+s.combo*.2).toFixed(1)} {s.next>0 && '　加伤 +'+s.next}</p>
      </section>
      <section className="score rival-score">
        <h2>雨夜擂主 <span>护盾 {s.armor}</span></h2>
        <div className="score-life"><meter min={0} max={240} value={s.enemy} aria-label="对手生命"/>{s.enemy} / 240</div>
        <p>换手反击 <b>{s.attack}</b> 点　护盾 +8</p>
      </section>
    </div>
    <p className="duel-log" aria-live="polite">{s.log}</p>
    <Hand state={s} selected={selected} select={select} pending={!!auto}/>
    <div className="turn-info" aria-live="polite">
      {auto ? <strong>{auto}，自动结束本回合</strong> : card ?
        <><b>{card.name}</b><span className={reason?'cannot':''}>{reason || '消耗 '+card.cost+' 行动点'}</span>
          <button onClick={()=>inspect(true)} aria-haspopup="dialog">查看详情</button></> :
        <span>{s.hand.length?'选择一张手牌，再点击「出牌」':'凝神可恢复 1 行动点并抽 1 张牌'}</span>}
    </div>
    <footer className="commands">
      <div className="equipment-strip">
        <div className="kit">{kit.map(o=>
          <span key={o.id} title={o.name+' · '+o.effect} aria-label={o.name}><Gear item={o}/></span>)}</div>
        <p className="duel-drop">{drop && <Gear item={drop}/>}{drop?drop.name+' 已入背包':'单回合 4 连击掉落装备'}</p>
      </div>
      <div className="turn-actions">
        <button className="commit-card" disabled={!ready}
          onClick={()=>{if(ready && selected!==undefined) play(selected);}}>出牌</button>
        <button className="end-turn" disabled={!!auto} onClick={()=>play('end')}>结束本回合</button>
      </div>
      <div className="duel-skills">
        <button className="club-btn" disabled={s.focus<30 || !!auto}
          title="消耗 30 专注，恢复 1 行动点并抽 1 张牌" onClick={()=>play('Q')}>
          <kbd>Q</kbd> 凝神<span> · 30 专注</span>
        </button>
        {watch && <button className="club-btn" disabled={!prior}
          onClick={()=>{if(prior){select(undefined);set(prior);spend(true);}}}>怀表 · 撤回</button>}
      </div>
    </footer>
    {detail && card && selected!==undefined &&
      <ActionDetail card={card} battle={{state:s,index:selected}} close={()=>inspect(false)}/>}
  </section>;
}
