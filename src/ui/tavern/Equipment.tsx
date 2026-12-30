import { useState, type CSSProperties, type Dispatch, type SetStateAction } from 'react';
import { acquire, buy, equip, equipped, loadout, ranks, slotList, slots, stock, turnPoints, type StockItem, type Wallet } from '../../core/tavernShop';
import './cards.css';

export interface Account {
  wallet: Wallet;
  update: Dispatch<SetStateAction<Wallet>>;
  leave: () => void;
  temporary: boolean;
}

const icons = import.meta.glob<string>('./gear/*.png', {
  eager: true, query: '?url', import: 'default',
});
const tones=['#65dfc9','#82bdff','#d9a3ff','#f3c075'];
export function Gear({item}:{item:StockItem}) {
  return <img className="gear-icon" src={icons[`./gear/${item.id}.png`]} alt="" />;
}

export interface SlotPicker {
  slot: StockItem['slot'];
  setSlot: (slot: StockItem['slot'])=>void;
}

export function Shop({wallet,update,leave,temporary,locker,slot,setSlot}:Account & SlotPicker & {locker:()=>void}) {
  const active = equipped(wallet,slot);
  return <div className="night-shade">
    <section role="dialog" aria-modal="true" aria-label="球具商店" className="night-panel shop">
      <header><h2>装备师 · Ruby Shaw</h2><strong aria-live="polite">◆ {wallet.coins}</strong></header>
      <p>每回合行动点 {turnPoints(loadout(wallet))}　购买即装备，已收藏的球具可免费换回。</p>
      <nav>{slotList.map(key=>
        <button key={key} className={slot===key?'primary':''} onClick={()=>setSlot(key)}>{slots[key]}</button>)}</nav>
      {stock.filter(item=>item.slot===slot).map(item=>{
        const owned = wallet.items.includes(item.id);
        return <div className="night-stock" key={item.id}>
          <Gear item={item}/>
          <div><h3 style={{color:tones[item.rank]}}>{item.name} · {ranks[item.rank]}</h3><small>{item.effect}</small></div>
          <button disabled={active===item || (!owned && wallet.coins<item.price)}
            onClick={()=>update(w=>owned?equip(w,item):buy(w,item))}>
            {active===item?'已装备':owned?'换上':(wallet.coins<item.price?'不足':'购买')+' ◆ '+item.price}
          </button>
        </div>;
      })}
      <footer><small>{temporary?'浏览器未允许存档，仅本次有效':'卡牌战胜利可获得金币和装备'}</small>
        <button onClick={locker}>装备配置</button>
        <button onClick={leave}>返回大厅</button></footer>
    </section>
  </div>;
}

export function Reward({wallet,update,leave,temporary,offers,coins,shop,again,nightMatch}:Account & {
  offers:StockItem[]; coins:number; shop?:()=>void; again:()=>void; nightMatch?:boolean;
}) {
  const [selection,select] = useState(0);
  const [claimed,claim] = useState(false);
  const item = offers[selection];
  const current = item && equipped(wallet,item.slot);
  return <section className="prize">
    <header><b>午夜 <em>147</em>　 /　雨夜球厅</b><strong>胜利 +{coins}　 ◆ {wallet.coins}</strong></header>
    <h1>{nightMatch?'第一关胜利 · 赵心童已解锁':'赛 后 奖 励'}</h1>
    <p>{!item?'装备已集齐，奖金已到账':claimed?item.name+' 已装备':'选择一件装备，带入下一场对决'}{temporary?' · 仅本次有效':''}</p>
    <div className="choices">{offers.map((o,i)=>
      <button key={o.id} aria-pressed={i===selection} disabled={claimed}
        style={{'--tone':tones[o.rank]} as CSSProperties} onClick={()=>select(i)}>
        <b>{ranks[o.rank]}　/　{slots[o.slot]}</b><span>◆</span><Gear item={o}/>
        <h2>{o.name}</h2><p>{o.effect}</p>
      </button>)}</div>
    <footer>{item && !claimed ? <>
      <div>{current && <Gear item={current}/>}当前{slots[item.slot]} · {current?.name??'空槽'}<p>{current?current.effect+'。替换后保留在背包。':'确认后自动装备'}</p></div>
      <button onClick={leave}>{nightMatch?'跳过并返回选关':'放弃装备'}</button>
      <button className="gold" autoFocus onClick={()=>{update(w=>acquire(w,item)); claim(true);}}>确认选择</button>
    </> : <>
      <button onClick={leave}>{nightMatch?'返回选关':'返回大厅'}</button>{shop && <button onClick={shop}>拜访装备师</button>}
      <button className="gold" onClick={again}>再战一局</button>
    </>}</footer>
  </section>;
}
