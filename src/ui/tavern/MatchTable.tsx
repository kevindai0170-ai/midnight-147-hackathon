import { Component, lazy, Suspense, useCallback, useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { dawnLayouts } from '../../data/wuyize';
import { receiveEffects, breakPlans, openingEffects, withBreakPlan, type BreakPlan } from '../../core/stageOne';
import type { PhysicsShotRequest, PhysicsShotResult } from '../../shared/types';
import { forecastBreak } from '../../core/breakTactics';
import { forecastReceive } from '../../core/receiveTactics';
import type { Duel } from '../../core/duel';
import type { Rival } from '../../data/zhao';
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

// This is an animation only. The third miss has already determined the result.
export function DawnClearance({id,paused,done,leave}:{id:string;paused:boolean;done:()=>void;leave:()=>void}) {
  const [command]=useState(()=>({id:id+'/clear',animType:'forced_defeat_combo' as const,
    popupText:'雄狮破晓 147 反清',isCrit:true}));
  const [complete,setComplete]=useState(false);
  const finish=useCallback((key:string)=>{ if (key===command.id) setComplete(true); },[command]);
  useEffect(()=>{ if (complete && !paused) done(); },[complete,paused,done]);
  return <div className="match-table break-shot dawn-clearance" aria-label="雄狮破晓反清">
    <div className="table-surface">
      <TableBoundary leave={leave}>
        <Suspense fallback={null}>
          <TableStage phase="BATTLE_CARD" redsLeft={1} lastAnim={command}
            onShotComplete={noAnimation} onAnimComplete={finish}/>
        </Suspense>
      </TableBoundary>
    </div>
  </div>;
}

// Both openers use the same shortcuts. A rolling shot must keep the tactic
// that was selected at the strike, even while its result is paused.
function Tactics({receiving=false,plan,onPick}:{receiving?:boolean;plan:BreakPlan;onPick:(tactic:BreakPlan)=>void}) {
  const title=receiving?'接球战术':'开球战术';
  const key=useEffectEvent((e:KeyboardEvent)=>{
    if (e.defaultPrevented || e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || e.isComposing) return;
    if (!/^(Digit|Numpad)[1-3]$/.test(e.code)) return;
    e.preventDefault();
    onPick(breakPlans[Number(e.code.at(-1))-1]);
  });
  useEffect(()=>{
    window.addEventListener('keydown',key);
    return ()=>window.removeEventListener('keydown',key);
  },[]);
  return <div className="strategies" role="group" aria-label={title}>
    <span>{title}</span>
    {breakPlans.map((option,i)=>
      <button key={option.name} type="button" aria-pressed={option===plan}
        title={receiving?receiveEffects[option.name]:
          'D 上区　'+openingEffects[option.D_TOP]+'\nD 下区　'+openingEffects[option.D_BOT]}
        aria-keyshortcuts={String(i+1)} onMouseDown={e=>e.preventDefault()} onClick={()=>onPick(option)}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d={planIcons[option.name]} fill="none" stroke="currentColor" strokeWidth="2"/>
        </svg>
        {option.name}<kbd aria-hidden="true">{i+1}</kbd>
      </button>)}
  </div>;
}

function BreakForecast({duel,rival,plan}:Pick<TableProps,'duel'|'rival'> & {plan:BreakPlan}) {
  return <div className="break-preview" role="status">
    <h2>{plan.name}开球</h2>
    {(['D_TOP','D_BOT'] as const).map(zone=>{
      const {cards,ap,shield,focus,loss,nextLoss}=forecastBreak(duel,rival,plan[zone]);
      return <div className={zone} key={zone}>
        <div className="break-routes">
          {(['D_TOP','D_BOT'] as const).map(side=>
            <p key={side} data-active={zone===side}>
              <b>{side==='D_TOP'?'D 上区':'D 下区'}</b>{openingEffects[plan[side]]}
            </p>)}
        </div>
        <div className="break-totals">
          <span>起手 <b>{cards} 张</b></span>
          <span>行动点 <b>{ap}</b></span>
          <span>护盾 <b>{shield}</b></span>
          <span>专注 <b>{focus}</b></span>
          <span>{nextLoss===undefined?'直接换手':'首轮不出牌'} <b data-risk={loss>0}>{loss?'生命 −'+loss:'无伤'}</b></span>
          {nextLoss!==undefined && <span>次轮不出牌 <b data-risk={nextLoss>0}>生命 −{nextLoss}</b></span>}
        </div>
      </div>;
    })}
  </div>;
}

function ReceiveForecast({duel,rival,plan}:{duel:Duel;rival:'higgins'|'osullivan';plan:BreakPlan}) {
  const pot=forecastReceive(duel,rival,plan.name,true);
  const miss=forecastReceive(duel,rival,plan.name,false);
  return <div role="status" className="receive-forecast">
    <p><strong>{receiveEffects[plan.name]}</strong>起手 {pot.cards} 张　护盾 {pot.shield}</p>
    <div>
      {[pot,miss].map((result,index)=><span key={index}>
        <b>{index?'未进':'进球'}</b>　专注 {result.focus}　直接换手{result.loss?' −'+result.loss+' 生命':'无伤'}
      </span>)}
    </div>
  </div>;
}

interface TableProps {
  duel: Duel;
  rival: Rival;
  request: PhysicsShotRequest;
  paused: boolean;
  guides: boolean;
  rack: number;
  choosePlan: ()=>void;
  onResult: (shot:PhysicsShotResult)=>void;
  leave: ()=>void;
}

// Each request mounts one engine. Only its result enters the card state machine.
// No opponent run, opportunity shot, or overlay hand is scheduled here.
export function MatchTable({duel,rival,request,paused,guides,rack,onResult,leave,choosePlan}:TableProps) {
  const escape=request.mode==='selby_escape';
  const watch=request.requestId.endsWith('/p07_open') || request.presetId?.startsWith('selby_');
  const stars=request.requestId.includes('/p08_');
  const wild=request.requestId.includes('/p03_fin_') || request.requestId.endsWith('/p03_open');
  const corridor=request.requestId.includes('/p05/');
  const fire=request.requestId.includes('/p06_');
  const second=(fire || corridor) && request.mode==='second_aim_only';
  const [breakDone,setBreakDone]=useState(false);
  const preview=second && !breakDone;
  const dawn=request.requestId.includes('/p04_');
  const feather=!fire && !dawn && !corridor && request.stageIndex===2;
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

  function pick(option:BreakPlan) {
    if (paused || result || lostContext || option===plan) return;
    if (surface.current?.querySelector('button:disabled, [data-rolling=true]')) return;
    choosePlan();
    setPlan(option);
  }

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

  return <div data-preview={preview} className={opening?'match-table break-shot':'match-table final-shot'} aria-label={request.title}>
    {opening ? <>
      <div className="break-options">
        <span>白球位置</span>
        <Tactics plan={plan} onPick={pick}/>
      </div>
      <BreakForecast duel={duel} rival={rival} plan={plan}/>
      <p className="break-tip">{stars?'不管多远的路，一颗一颗打进就好。':watch?'守夜铁幕 · 换手时残盾增加一半，最多 +10':dawn?'破晓连击 · 第 3、4 球各追加 8 攻击':wild?'狂想爆破 · 第三轮最多削 16 盾，可用棕球或斯诺克减攻':feather?'轻羽连势 · 每轮第 2 张起，轻推额外 +6 攻击':'也可在 D 区内直接拖动白球，调整开球位置'}</p>
    </> : <>
      <div className="shot-title">
        <h3>{watch?'第 '+attempt+' / 3 次超分'+(escape?' · 解球':''):second?(fire?'03:00 · 第六关':'01:30 · 第五关'):'第 '+attempt+' / 3 次收官'}</h3>
        <h2>{preview?(fire?'奥沙利文极速开球':'希金斯开球'):request.title}</h2>
        {fire && <p>{second?'力度锁定 64% · 纯中杆':'对了，刚才你眼里只有袋口。'}</p>}
        {corridor && <p>{second?'力度锁定 58% · 纯中杆':['这杆中袋，留给你了。','蓝球挡不住你吧？','走出回廊，就差这一杆。'][(attempt??1)-1]}</p>}
        {watch && <p>{escape?(attempt===3?'失去最后机会，解球后对手反清。':'解到即可在本回合用卡牌终结。'):'只要白球还在台上，这局就还没结束。'}</p>}
        {stars && <p>去打完你的 147 吧。</p>}
        {wild && <p>哈！够疯够准，这杆比我拉的还漂亮。</p>}
        {dawn && <p>呼……这波进攻，你更胜一筹。</p>}
        {feather && <p>好细腻的走位，我被你锁死了。</p>}
      </div>
      {second && !preview && <div className="receive-plan">
        <Tactics receiving plan={plan} onPick={pick}/>
        <ReceiveForecast duel={duel} rival={fire?'osullivan':'higgins'} plan={plan}/>
      </div>}
      <aside className="aim-help" aria-label="击球教程">
        <h2>击球教程 <small>{escape?'无犯规首碰红球':second?'打进直伤 15 · 接彩 · 专注 +15':'合法打进红球即获胜'}</small></h2>
        {fire && second && <p>未进对手加 10 盾，首攻 +6。<br/>打出第一眼看到的那条线。</p>}
        {corridor && second && <p>未进则希金斯加 10 盾，首轮每杆攻击 +4。</p>}
        <p className="shot-goal drag-help">{stars||watch||fire?request.hintText:dawn?dawnLayouts[(attempt??1)-1].cueHint:corridor || wild?request.hintText:feather?['顺线轻推红球入中袋。','斜切红球入远端底袋。','避开蓝球，薄切入远端底袋。'][(attempt??1)-1]:cueGoals[(attempt ?? 1)-1]}</p>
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
            {preview ? <TableStage phase="OPPONENT_BREAK_RUN" redsLeft={15}
              lastAnim={{id:request.requestId+'/break',animType:'opponent_break'}}
              onShotComplete={noAnimation} onAnimComplete={id=>{
                if (id===request.requestId+'/break') setBreakDone(true);
              }}/> : opening ? <TableStage phase="OPENING_BREAK" redsLeft={15}
              pendingShot={request} onShotComplete={accept} onAnimComplete={noAnimation}/>
              : <FinishTable request={request} paused={paused} guides={guides} rack={rack} onComplete={accept}/>}
          </Suspense>}
      </TableBoundary>
    </div>
  </div>;
}
