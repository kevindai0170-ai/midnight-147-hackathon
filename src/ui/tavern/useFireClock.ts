import { useEffectEvent, useLayoutEffect, useRef, useState } from 'react';
import type { StageOne } from '../../core/stageOne';

// Only a new decision replenishes the clock. Dialogs freeze the remaining time.
export function useFireClock(match:StageOne, active:boolean, expire:()=>void) {
  const [seconds,setSeconds]=useState(12);
  const clock=useRef({owner:match,left:12000,until:Infinity});
  const timeout=useEffectEvent(expire);
  useLayoutEffect(()=>{
    if (!active) return;
    const state=clock.current;
    if (state.owner!==match) {
      state.owner=match;
      state.left=12000;
    }
    state.until=performance.now()+state.left;
    let timer:number;
    function tick() {
      const left=state.until-performance.now();
      if (left<0) return timeout();
      const n=Math.ceil(left/1000);
      setSeconds(n);
      timer=window.setTimeout(tick,Math.max(1,Math.ceil(left-(n-1)*1000)));
    }
    tick();
    return ()=>{
      clearTimeout(timer);
      state.left=state.until-performance.now();
      state.until=Infinity;
    };
  },[match,active]);
  return {seconds,overdue:()=>active && performance.now()>clock.current.until};
}
