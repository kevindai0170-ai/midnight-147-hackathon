import { useDeckFilters } from './DeckFilters';
import { useEffect, useRef, useState } from 'react';
import { baseAp, equip, equipped, loadout, ranks, slotList, slots, stock, turnPoints, unequip } from '../../core/tavernShop';
import type { Action } from '../../data/actions';
import { ActionCard, ActionDetail } from './ActionCard';
import { Gear, type Account, type SlotPicker } from './Equipment';
import './clubRoom.css';

export type RoomTab = 'locker' | 'book';
type RoomProps = Account & SlotPicker & {
  cleared:ReadonlySet<string>;
  tab: RoomTab;
  switchTab: (tab:RoomTab)=>void;
  shop: ()=>void;
  battle: ()=>void;
};

function Locker({wallet,update,temporary,shop,slot,setSlot}:RoomProps) {
  const current = equipped(wallet,slot);
  const gear = loadout(wallet);
  const ap = turnPoints(gear,wallet.training);
  const options = stock.filter(item=>item.slot===slot && wallet.items.includes(item.id));
  return <div className="locker">
    <section className="rack">
      <h2>我的装备 <small>已装配 {gear.length} / {slotList.length}</small></h2>
      <div className="locker-ap" aria-live="polite">
        <strong>每回合行动点　{ap}</strong><span>基础 {baseAp}　训练 +{wallet.training?.ap??0}　装备 +{turnPoints(gear)-baseAp}</span>
      </div>
      <div className="rack-slots">{slotList.map(key=>{
        const worn=equipped(wallet,key);
        return <button key={key} aria-pressed={slot===key} onClick={()=>setSlot(key)}>
          <span>{slots[key]}</span>
          {worn ? <Gear item={worn}/> : <span className="vacant" aria-hidden="true">＋</span>}
          <b>{worn?.name??'未装备'}</b>
        </button>;
      })}</div>
      <div className="slot-effect" aria-live="polite">
        <b>{slots[slot]}　/　{current?.name??'空槽'}</b>
        <p>{current?.effect??'选一件已收藏的球具装入这个位置。'}</p>
        {current && <button className="club-btn" onClick={()=>update(w=>unequip(w,slot))}>卸下{slots[slot]}</button>}
      </div>
    </section>
    <section className="bag">
      <h2>{slots[slot]}收藏 <small>持有 {options.length} / {stock.filter(item=>item.slot===slot).length}</small></h2>
      {options.map(item=><div key={item.id} className="bag-row">
        <Gear item={item}/>
        <div><b>{item.name}</b> <small>{ranks[item.rank]}</small><p>{item.effect}</p></div>
        <button className="club-btn" disabled={item===current} onClick={()=>update(w=>equip(w,item))}>
          {item===current?'已装备':current?'换上':'装备'}
        </button>
      </div>)}
      {!options.length && <div className="empty-bag">
        <div aria-hidden="true">{stock.filter(item=>item.slot===slot).map(item=><Gear item={item} key={item.id}/>)}</div>
        <h3>还没有收藏{slots[slot]}</h3>
        <p>在一回合内打出 4 连击可掉落装备，获胜后还有一次选择机会。</p>
      </div>}
      <footer>
        <span>{temporary?'浏览器未允许存档，仅本次有效':'换装免费，自动保存，下一局生效'}</span>
        <button className="club-btn" onClick={shop}>前往装备师</button>
      </footer>
    </section>
  </div>;
}

function Book({cleared,wallet}:Pick<RoomProps,'cleared'|'wallet'>) {
  const {deck,results,filters,filterKey}=useDeckFilters(wallet,cleared);
  const [selected,select] = useState<Action>();
  const shelf = useRef<HTMLDivElement>(null);
  const [bounds,setBounds] = useState({first:true,last:false});
  function measure() {
    const el = shelf.current!;
    setBounds({first:el.scrollLeft<1,last:el.scrollLeft+el.clientWidth>=el.scrollWidth-1});
  }
  function turn(direction:number) {
    const el = shelf.current!;
    el.scrollBy({left:direction*el.clientWidth,behavior:'instant'});
  }
  useEffect(()=>{
    const observer = new ResizeObserver(measure);
    observer.observe(shelf.current!);
    return ()=>observer.disconnect();
  },[filterKey]);
  return <section className="book">
    <div className="book-filter">
      {filters}
      <p>{results.length!==deck.length?'筛选 '+results.length+' / ':''}共 {deck.length} 张<span> · 首胜收牌，找老板删牌</span></p>
      <div className="book-turn">
        <button className="club-btn" disabled={bounds.first} onClick={()=>turn(-1)}>上一页</button>
        <button className="club-btn" disabled={bounds.last} onClick={()=>turn(1)}>下一页</button>
      </div>
    </div>
    <div className="book-shelf" key={filterKey} ref={shelf} onScroll={measure}>
      {results.map(card=><ActionCard key={card.id} card={card} inspect={()=>select(card)}/>)}
      {!results.length && <p>当前筛选下没有行动卡</p>}
    </div>
    {selected && <ActionDetail card={selected} close={()=>select(undefined)}/>}
  </section>;
}

export function ClubRoom(props:RoomProps) {
  const {wallet,leave,battle,tab,switchTab}=props;
  return <section className="club-room" aria-label="备战室">
    <header>
      <h1>午夜 <b>147</b></h1>
      <nav aria-label="备战">
        <button aria-pressed={tab==='locker'} onClick={()=>switchTab('locker')}>装备配置</button>
        <button aria-pressed={tab==='book'} onClick={()=>switchTab('book')}>行动牌册</button>
      </nav>
      <strong>◆ {wallet.coins}</strong>
      <button className="club-btn" onClick={leave}>返回大厅 <kbd>Esc</kbd></button>
      <button className="club-btn solid" onClick={battle}>卡牌对战</button>
    </header>
    {tab==='book'?<Book cleared={props.cleared} wallet={wallet}/>:<Locker {...props}/>}
  </section>;
}
