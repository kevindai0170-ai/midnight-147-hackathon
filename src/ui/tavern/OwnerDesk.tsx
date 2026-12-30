import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  minimumDeck, playerDeck, removalBlock, removalPrice, removalStep, removeCard,
} from '../../core/playerDeck';
import {
  attributes, baseAp, loadout, openingFocusStep, train, trainedValue, trainingPlan, turnPoints,
  type Attribute, type Wallet,
} from '../../core/tavernShop';
import { cardKind, describe, timing } from '../../data/actions';
import { artCell } from '../../data/zhao';
import { useDeckFilters } from './DeckFilters';
import type { Account } from './Equipment';
import { person } from './sprites';
import { owner } from './world';
import './ownerDesk.css';

export type OwnerTab = 'training' | 'pruning';
type Props = Account & {
  cleared:ReadonlySet<string>;
  tab:OwnerTab;
  switchTab:(next:OwnerTab)=>void;
};
type Purchase = {
  title:string;
  detail:string;
  price:number;
  message:string;
  apply:(wallet:Wallet)=>Wallet;
};
type Service = Pick<Props,'wallet'|'cleared'> & {quote:(purchase:Purchase)=>void};

function Modal({label,close,children,confirm=false}:{
  label:string; close:()=>void; children:ReactNode; confirm?:boolean;
}) {
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    const dialog=ref.current!;
    dialog.showModal();
    return ()=>dialog.close();
  },[]);
  return <dialog ref={ref} aria-label={label} className={confirm?'desk-confirm':'owner-desk'}
    onCancel={e=>{e.preventDefault();e.stopPropagation();close();}}>
    {children}
  </dialog>;
}

function Portrait() {
  const ref=useRef<HTMLCanvasElement>(null);
  useEffect(()=>{
    const ctx=ref.current!.getContext('2d')!;
    ctx.setTransform(1/3.6,0,0,1/3.6,12-owner.x/3.6,31-owner.y/3.6);
    person(ctx,owner,0);
  },[]);
  return <canvas ref={ref} width={24} height={24} aria-hidden="true"/>;
}

const emblems = {
  hp:'M2 3h2V2h5v2h2V2h5v1h2v2h1v5h-2v2h-2v2h-2v2h-2v2H9v-2H7v-2H5v-2H3v-2H1V5h1z M4 5v3h2V6h2V5z',
  focus:'M9 0h2v3h3v1h2v2h1v3h3v2h-3v3h-1v2h-2v1h-3v3H9v-3H6v-1H4v-2H3v-3H0V9h3V6h1V4h2V3h3z M6 6v2H5v4h1v2h2v1h4v-1h2v-2h1V8h-1V6h-2V5H8v1z M8 8h4v4H8z',
  ap:'M10 0h7l-5 7h6L5 20l3-9H2z',
};
function TrainingDesk({wallet,quote}:Service) {
  const gearBonus=turnPoints(loadout(wallet))-baseAp;
  return <section className="desk-training" aria-label="角色属性">
    {attributes.map(stat=>{
      const {name,step,prices}=trainingPlan[stat];
      const level=wallet.training?.[stat]??0;
      const price=prices[level];
      const full=level===prices.length;
      const value=trainedValue(stat,wallet.training);
      const description:Record<Attribute,string>={
        hp:'每局以满血开场，回复上限同步提高',
        focus:'开局专注 '+level*openingFocusStep+(full?'':' → '+(level+1)*openingFocusStep),
        ap:'每回合恢复至上限，装备另加 '+gearBonus+' 点',
      };
      return <article key={stat} data-stat={stat}>
        <svg aria-hidden="true" viewBox="0 0 20 20" shapeRendering="crispEdges">
          <path d={emblems[stat]} fill="currentColor" fillRule="evenodd"/>
        </svg>
        <div className="desk-grade">
          <h3>{name} <small>{level} / {prices.length} 级</small></h3>
          <div aria-hidden="true">{prices.map((p,i)=><i key={p} className={i<level?'lit':''}/>)}</div>
        </div>
        <div className="desk-value">
          <b>{value}{!full && <> <span>→</span> <strong>{value+step}</strong></>}</b>
          <p>{description[stat]}</p>
        </div>
        <button className="desk-pay" disabled={full || price>wallet.coins}
          aria-label={name+(full?'已满级':'升级，花费 '+price+' 金币')}
          onClick={()=>quote({
            title:'升级'+name,
            detail:name+' '+value+' → '+(value+step)+'　·　'+description[stat],
            price, apply:w=>train(w,stat,level),
            message:name+'已升至 '+(value+step)+'，花费 '+price+' 金币',
          })}>
          {full?'已满级':<>升级　◆ {price}{wallet.coins<price && <small>还差 {price-wallet.coins} 金币</small>}</>}
        </button>
      </article>;
    })}
  </section>;
}

function Art({id}:{id:number}) {
  const cell=artCell(id);
  return <span aria-hidden="true" className="desk-art"
    style={{backgroundPosition:(cell%6)*20+'% '+Math.floor(cell/6)*100/6+'%'}}/>;
}
function PruningDesk({wallet,cleared,quote}:Service) {
  const [selected,select]=useState(0);
  const {deck,results,filters,filterKey}=useDeckFilters(wallet,cleared,()=>select(0));
  const card=results[Math.min(selected,results.length-1)];
  const price=removalPrice(wallet);
  const reason=card && removalBlock(deck,card.id);
  return <section className="desk-pruning" aria-label="出战行动卡组">
    <div className="desk-shelf">
      {filters}
      <div key={filterKey} className="desk-cards">
        {results.map((c,i)=><button key={c.id} aria-pressed={c===card} onClick={()=>select(i)}>
          <Art id={c.id}/><b>{c.name}</b><small>{cardKind(c)} · {c.cost} 费</small>
        </button>)}
        {!card && <p>当前筛选下没有行动卡</p>}
      </div>
    </div>
    <aside>
      {card && <div key={card.id} className="desk-inspect">
        <Art id={card.id}/>
        <h3>{card.name}</h3>
        <small>{timing(card)} · {card.cost} 行动点 · {card.style}</small>
        <p>{describe(card)}</p>
      </div>}
      <div className="desk-price">
        <p>已删 {wallet.removedCards?.length??0} 张　删后涨至 ◆ {price+removalStep}</p>
        <button className="desk-pay" disabled={!card || !!reason || wallet.coins<price}
          onClick={()=>quote({
            title:'删除行动卡「'+card.name+'」',
            detail:'行动卡组 '+deck.length+' → '+(deck.length-1)+' 张。本存档将永久移除这张行动卡，重赛不会补回。装备不受影响。',
            price, apply:w=>removeCard(w,cleared,card.id,price),
            message:'已删除「'+card.name+'」，花费 '+price+' 金币',
          })}>
          删除行动卡　◆ {price}
        </button>
        <small>{!card?'请选择其他类别':reason || (wallet.coins<price?'还差 '+(price-wallet.coins)+' 金币':'每次删牌后涨价 '+removalStep+' 金币')}</small>
      </div>
    </aside>
  </section>;
}

export function OwnerDesk({wallet,cleared,update,leave,temporary,tab,switchTab}:Props) {
  const [purchase,quote]=useState<Purchase>();
  const [notice,report]=useState('');
  const training=tab==='training';
  function switchTo(next:OwnerTab) {
    report('');
    switchTab(next);
  }
  const cancel=()=>quote(undefined);
  return <Modal label="酒馆老板" close={leave}>
    <header>
      <Portrait/>
      <h2>{owner.name}<small>酒馆老板</small></h2>
      <strong aria-label="金币" aria-live="polite">◆ {wallet.coins}</strong>
      <button className="desk-return" onClick={leave}>返回大厅 <kbd>Esc</kbd></button>
    </header>
    <nav className="desk-tabs" aria-label="老板服务">
      <button aria-pressed={training} onClick={()=>switchTo('training')}>属性升级</button>
      <button aria-pressed={!training} onClick={()=>switchTo('pruning')}>行动卡组 <small>共 {playerDeck({...wallet,cleared}).length} 张</small></button>
    </nav>
    {training?<TrainingDesk wallet={wallet} cleared={cleared} quote={quote}/>:
      <PruningDesk wallet={wallet} cleared={cleared} quote={quote}/>}
    <footer>
      <span role="status">{notice || (training?'本存档永久生效，夜赛与练习共用':'至少保留 '+minimumDeck+' 张，含一费红球和彩球各 1 张')}</span>
      <span>{temporary?'存档不可用，仅本次有效':'自动保存'}</span>
    </footer>
    {purchase && <Modal label={purchase.title} close={cancel} confirm>
      <h3>{purchase.title}</h3>
      <p>{purchase.detail}</p>
      <strong>金币　{wallet.coins} → {wallet.coins-purchase.price}</strong>
      <div>
        <button onClick={cancel}>取消</button>
        <button className="desk-pay" onClick={()=>{
          update(purchase.apply);
          report(purchase.message);
          cancel();
        }}>确认支付　◆ {purchase.price}</button>
      </div>
    </Modal>}
  </Modal>;
}
