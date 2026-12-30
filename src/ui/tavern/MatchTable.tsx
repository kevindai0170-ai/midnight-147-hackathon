import { Component, lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { breakPlans, openingEffects, withBreakPlan, type BreakPlan } from '../../core/stageOne';
import type { PhysicsShotRequest, PhysicsShotResult } from '../../shared/types';
import './matchTable.css';

const TableStage = lazy(async()=>({default:(await import('../../table/TableStage')).TableStage}));
const FinishTable = lazy(()=>import('./FinishTable'));
const noAnimation = () => {};

// In the rotating cue camera the table's upper-right pocket can appear
// to the left of the red. Use the pocket's position relative to the shot.
const cueGoals = [
  '将红球送入它后方的底袋。',
  '避开彩球，薄切红球攻远端底袋。',
  '长台切红球，瞄准远端底袋。',
];

const planIcons = {
  稳控: 'M12 2 4 5v7l2 5 6 5 6-5 2-5V5z M8 11l3 3 5-6',
  攻守: 'M3 18h14l-4-4m4 4-4 4 M21 6H7l4-4M7 6l4 4',
  走位: 'M3 18 11 5l9 11m0-6v6h-6 M3 16v4',
};

class TableBoundary extends Component<{children:ReactNode; leave:()=>void}> {
  state = {failed:false};
  static getDerivedStateFromError() { return {failed:true}; }
  render() {
    return this.state.failed ? <div className="table-notice" role="alert">
      <h2>无法加载 3D 球桌</h2>
      <p>请检查浏览器硬件加速与 WebGL 2 支持。当前球局尚未结算。</p>
      <button onClick={()=>this.setState({failed:false})}>重新加载球桌</button>
      <button onClick={this.props.leave}>返回选关</button>
    </div> : this.props.children;
  }
}

interface TableProps {
  request: PhysicsShotRequest;
  paused: boolean;
  guides: boolean;
  choosePlan: ()=>void;
  onResult: (shot:PhysicsShotResult)=>void;
  leave: ()=>void;
}

// Each request mounts one engine. Only its result enters the card state machine.
// No opponent run, opportunity shot, or overlay hand is scheduled here.
export function MatchTable({request,paused,guides,onResult,leave,choosePlan}:TableProps) {
  const opening = request.mode==='break_free';
  const [plan,setPlan] = useState<BreakPlan>(breakPlans[0]);
  const [result,settle] = useState<PhysicsShotResult>();
  const [lostContext,setLostContext] = useState(false);
  const surface = useRef<HTMLDivElement>(null);
  const attempt = request.attemptIndex;
  const accept = useCallback((r:PhysicsShotResult)=>{
    if (r.requestId===request.requestId && r.mode===request.mode && r.presetId===request.presetId) {
      settle(previous=>previous ?? r);
    }
  },[request]);

  // Let a rolling ball settle even if a dialog opens, then apply the result once on resume.
  useEffect(()=>{
    if (result && !paused) onResult(withBreakPlan(result,plan));
  },[result,paused,plan,onResult]);

  useLayoutEffect(()=>{
    const root = surface.current;
    const lost = ()=>setLostContext(true);
    function intercept(e:KeyboardEvent) {
      if (!['Space','ArrowLeft','ArrowRight','ArrowDown','ArrowUp','KeyV','KeyA','KeyD'].includes(e.code)) return;
      if (paused || result || e.altKey || e.ctrlKey || e.metaKey || (e.repeat && e.code==='Space')) {
        e.stopImmediatePropagation();
      }
    }
    root?.addEventListener('webglcontextlost',lost,true);
    window.addEventListener('keydown',intercept,true);
    return ()=>{
      root?.removeEventListener('webglcontextlost',lost,true);
      window.removeEventListener('keydown',intercept,true);
    };
  },[paused,result]);

  return <div className={opening?'match-table break-shot':'match-table final-shot'} aria-label={request.title}>
    {opening ? <>
      <div className="break-options">
        <span>白球位置</span>
        <div className="strategies" role="group" aria-label="开球战术">
          <span>开球战术</span>
          {breakPlans.map(option=>
            <button key={option.name} type="button" aria-pressed={option===plan}
              onClick={()=>{
                // The table locks the D-zone controls when the cue strikes.
                if (paused || result || surface.current?.querySelector('button:disabled')) return;
                choosePlan();
                setPlan(option);
              }}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d={planIcons[option.name]} fill="none" stroke="currentColor" strokeWidth="2"/>
              </svg>
              {option.name}
            </button>)}
        </div>
      </div>
      <div className="break-preview" role="status">
        <h2>{plan.name}开球</h2>
        <p className="D_TOP">{openingEffects[plan.D_TOP]}</p>
        <p className="D_BOT">{openingEffects[plan.D_BOT]}</p>
      </div>
      <p className="break-tip">也可在 D 区内直接拖动白球，调整开球位置</p>
    </> : <>
      <div className="shot-title">
        <h3>第 {attempt} / 3 次收官</h3>
        <h2>{request.title}</h2>
      </div>
      <aside className="aim-help" aria-label="击球教程">
        <h2>击球教程 <small>合法打进红球即获胜</small></h2>
        <p className="shot-goal drag-help">{cueGoals[(attempt ?? 1)-1]}</p>
        <p className="shot-goal point-help">{request.hintText}</p>
        {guides && <p className="guide-key">
          <span>白线</span> 白球　<span>金线</span> 目标球　<span>红线</span> 先碰彩球
        </p>}
        <p className="drag-help"><kbd>左右拖动</kbd> 调整方向，松开锁定</p>
        <p className="point-help"><kbd>点击或拖动</kbd> 瞄准，松开锁定</p>
        <p><kbd>← →</kbd> 调角度　 <kbd>Shift + ← →</kbd> 微调</p>
        <p><kbd>V</kbd> 切换视角　 <kbd>空格</kbd> 出杆</p>
      </aside>
    </>}
    <div className="table-surface" ref={surface}>
      <TableBoundary leave={leave}>
        {lostContext && !result ? <div className="table-notice" role="alert">
          球桌显示已中断。<button onClick={()=>setLostContext(false)}>重新加载球桌</button>
          <button onClick={leave}>返回选关</button>
        </div> :
          <Suspense fallback={<div className="table-notice">正在准备 3D 球桌…</div>}>
            {opening ? <TableStage phase="OPENING_BREAK" redsLeft={15}
              pendingShot={request} onShotComplete={accept} onAnimComplete={noAnimation}/>
              : <FinishTable request={request} paused={paused} guides={guides} onComplete={accept}/>}
          </Suspense>}
      </TableBoundary>
    </div>
  </div>;
}
