import { useState } from 'react';
import { playerDeck, type DeckSource } from '../../core/playerDeck';
import type { Wallet } from '../../core/tavernShop';
import { cardKind } from '../../data/actions';
import { rivals } from '../../data/zhao';
import { levels } from './levels';

const groups=['全部','红球','彩球','防守','巧粉'];

export function useDeckFilters(wallet:Wallet,cleared:ReadonlySet<string>,resetSelection?:()=>void) {
  const [group,setGroup]=useState('全部');
  const [source,setSource]=useState<DeckSource>('all');
  const profile={...wallet,cleared};
  const deck=playerDeck(profile);
  const visible=source==='all'?deck:playerDeck(profile,source);
  const results=visible.filter(c=>group==='全部'||cardKind(c)===group);
  const filters=<nav aria-label="行动牌类别">
    {cleared.size>0 && <select aria-label="按卡组来源筛选" value={source} onChange={event=>{
      setSource(event.target.value as DeckSource);
      setGroup('全部');
      resetSelection?.();
    }}>
      <option value="all">全部来源</option>
      <option value="starter">初始卡组</option>
      {levels.filter(level=>cleared.has(level.id)).map(({id})=>
        <option key={id} value={id}>{rivals[id].short}</option>)}
    </select>}
    {groups.map(kind=><button key={kind} aria-pressed={kind===group} onClick={()=>{
      if (group!==kind) {setGroup(kind);resetSelection?.();}
    }}>{kind}</button>)}
  </nav>;
  return {deck,results,filters,filterKey:source+group};
}
