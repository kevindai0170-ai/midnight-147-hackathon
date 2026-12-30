import { useState } from 'react';
import { blocked, move, startDuel, type Duel } from '../../core/duel';
import { loadout, loot, stock, type StockItem } from '../../core/tavernShop';
import { describe } from '../../data/actions';
import { Gear, Reward, type Account } from './Equipment';

export function Battle(props:Account & {shop:()=>void}) {
  const {wallet,update,leave} = props;
  const [s,set] = useState(()=>startDuel(loadout(wallet)));
  const [prior,remember] = useState<Duel>();
  const [spent,spend] = useState(false);
  const [drop,setDrop] = useState<StockItem>();
  const [offers,offer] = useState<StockItem[]>();
  const coins = s.gear.includes('coin')?40:30;
  const watch = s.gear.includes('watch') && !spent;
  function again() {
    set(startDuel(loadout(wallet)));
    remember(undefined);
    spend(false);
    setDrop(undefined);
    offer(undefined);
  }
  function play(index:number|'end'|'Q') {
    const next = move(s,index);
    if (s===next) return;
    remember(index==='end'?undefined:s);
    set(next);
    let w = wallet;
    if (next.combo>=4 && !drop) {
      const [item] = loot(w,1);
      if (item) {
        setDrop(item);
        // Stash behind the current loadout; battle gear stays fixed until restart.
        w = {...w,items:[item.id,...w.items]};
      }
    }
    if (!next.enemy) {
      offer(loot(w,3));
      w = {...w,coins:w.coins+coins};
    }
    if (w!==wallet) update(w);
  }
  if (offers) return <Reward {...props} offers={offers} coins={coins} again={again}/>;
  if (!s.hp) return <section className="night-panel"><h2>这局惜败</h2>
    <p>{s.log}{drop && <Gear item={drop}/>}{drop?' 已收藏 '+drop.name+'。':''}</p>
    <footer><button onClick={leave}>返回大厅</button><button className="primary" onClick={again}>再战一局</button></footer>
  </section>;
  return <section className="duel">
    <header><b>午夜 <em>147</em>　 /　 第 {s.turn} 回合</b>
      <span>◆ {wallet.coins}　<button onClick={leave}>返回大厅</button></span></header>
    <div className="felt">
      <h2>雨夜擂主　{ s.enemy } / 240　盾 {s.armor}</h2>
      <meter value={s.enemy} max="240"/>
      <p>回合结束时攻击 {s.attack} 点，并获得 8 护盾</p>
      <strong aria-live="polite">{s.log}</strong>
      <h2>下一杆 · {s.color?'彩球':'红球'}　 {s.combo} 连击　×{(1+s.combo*.2).toFixed(1)} {s.next>0 && ' +'+s.next}</h2>
      <p>{drop && <Gear item={drop}/>}{drop?drop.name+' 已入背包，可到装备师处换装':'单回合首次达成 4 连击掉落装备，每场限一次'}</p>
    </div>
    <div className="controls">
      <b>生命 {s.hp}/60　盾 {s.shield}　精力 {s.ap}　专注 {s.focus}/60</b>
      <button disabled={s.focus<30} onClick={()=>play('Q')}>Q 凝神 · 30 专注换 1 精力和 1 张牌</button>
      {watch && <button disabled={!prior} onClick={()=>{if(prior){set(prior);spend(true);}}}>怀表 · 撤回</button>}
      <button className="gold" onClick={()=>play('end')}>结束回合</button>
    </div>
    <div className="hand">{s.hand.map((c,i)=>{
      const reason=blocked(s,c);
      return <button key={c.name} disabled={!!reason} onClick={()=>play(i)}>
        <b>{c.cost} 费　{c.type} · {c.style}</b><h3>{c.name}</h3>
        <p>{describe(c)}</p><small>{reason || '出牌'}</small>
      </button>;
    })}</div>
    <p>换手清空护盾和连击，重发手牌，保留红彩顺序。抽牌堆 {s.deck.length} · 弃牌堆 {s.discard.length}</p>
    <div className="kit">{stock.filter(o=>s.gear.includes(o.id)).map(o=>
      <span key={o.id} title={o.effect}><Gear item={o}/>{o.name}</span>)}</div>
  </section>;
}
