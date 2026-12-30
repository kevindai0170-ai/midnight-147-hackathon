import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import { soundManager } from '../../audio/soundManager';
import type { PhysicsShotRequest, PhysicsShotResult } from '../../shared/types';
import type { PhysicsCallbacks } from '../../table/physics/engine';
import { SnookerTable3D, type CameraMode3D } from '../../table/render3d/SnookerTable3D';
import { FinishShot } from './finishShot';
import selbyPortrait from './selby-standing.png';

const cameras = [
  ['cue_3d','3D 跟杆瞄准'],
  ['broadcast_3d','3D 斜俯视'],
  ['top_3d','3D 战术顶视'],
] as const;

interface Props {
  request:PhysicsShotRequest;
  paused:boolean;
  guides:boolean;
  rack:number;
  onComplete:(result:PhysicsShotResult)=>void;
}

// Adapt the table team's 33adbcb cut-in to the night match. The incoming
// escape request mounts the actual playable layout behind an opaque portrait.
const revealAt=2680;
const cutDuration=revealAt+720;
const skipAfter=950;
const lines=[
  '只要白球还留在台上，这局就还没结束。——看看这一杆，你打算怎么解。',
  '急着进攻的人，最容易在凌晨犯错。——这次，把白球藏得再深一点。',
];

export default function FinishTable({request,paused,guides,rack,onComplete}:Props) {
  const [shot] = useState(()=>new FinishShot(request,rack));
  const [camera,setCamera] = useState<CameraMode3D>(request.mode==='selby_escape'?'top_3d':'cue_3d');
  const elapsed=useRef(request.mode==='selby_escape'?0:cutDuration);
  const [cut,setCut]=useState(elapsed.current);
  const defending=cut<cutDuration;
  const quote=lines[request.attemptIndex===1?0:1];
  function skip() {
    if (!paused && elapsed.current>=skipAfter && elapsed.current<revealAt) elapsed.current=revealAt;
  }
  const adjustable=(request.presetId?.startsWith('selby_') || request.requestId.includes('/p08_fin_') || request.requestId.includes('/p06_') || request.requestId.includes('/p05/') || request.requestId.includes('/p03_fin_') || request.requestId.includes('/p04_fin_')) && !request.lockPowerAndSpin;
  const [power,setPower]=useState(shot.power);
  const [tip,setTip]=useState(4);
  const [rolling,setRolling] = useState(false);
  const surface = useRef<HTMLDivElement>(null);
  const table = useRef<SnookerTable3D | null>(null);
  const drag = useRef<{id:number; x:number} | null>(null);
  const strikeAt = useRef(0);
  const display = useEffectEvent(()=>({camera,guides,paused}));

  useLayoutEffect(()=>{
    const root = surface.current!;
    const scene = new SnookerTable3D(root);
    table.current = scene;
    const resize = new ResizeObserver(()=>scene.resize());
    resize.observe(root);
    const impacts:PhysicsCallbacks = {
      onBallHit:(x,y,speed)=>{
        soundManager.playSfx('ball.hit.medium',Math.min(1,speed/14));
        scene.spawnSparks(x,y,'#E2B857',Math.min(12,Math.ceil(speed*.8)));
      },
      onRailHit:(x,y,speed)=>{
        soundManager.playSfx('rail.hit.medium',Math.min(1,speed/14));
        scene.spawnSparks(x,y,'#38BDF8',5);
      },
      onPocket:(x,y,color)=>{
        soundManager.playSfx('pocket.corner.medium',.85);
        scene.spawnSparks(x,y,color==='cue'?'#E11D48':'#E2B857',16);
      },
    };

    const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let last = performance.now();
    function frame(now:number) {
      const result = shot.advance(now-strikeAt.current,impacts);
      const view = display();
      const dt=Math.max(0,now-last);
      const old=elapsed.current;
      if (old<cutDuration && !view.paused) {
        elapsed.current=Math.min(cutDuration,old+dt);
        if (old<1620 && elapsed.current>=1620) soundManager.playSfx('cue.strike.soft',.48);
        if (old<1800 && elapsed.current>=1800) soundManager.playSfx('ball.hit.kiss',.36);
        setCut(elapsed.current);
      }
      // Use the public tracking camera under cover, then let the renderer
      // ease from the white ball back to the overhead view used for aiming.
      const closeup=!reduced && elapsed.current<revealAt;
      scene.render({
        balls:shot.world.balls,aimAngle:shot.angle,aimGuide:shot.guide(view.guides && !closeup),
        showCueAndAim:!shot.struck,cueAnchorPx:shot.origin,cuePullbackNorm:shot.power/100,
        cameraMode:closeup?'cue_3d':view.camera,isSimulating:shot.struck,isBreakMode:false,showDZoneDebug:false,
        shakeIntensity:0,timeSec:now/1000,
      },view.paused?0:Math.min(.1,dt/1000));
      last = now;
      if (result) {
        if (result.escaped || (result.potted && !result.foul))
          soundManager.playSfx(result.escaped?'escape.success':'result.win.match',.85);
        else if (result.foul) soundManager.playSfx('foul.miss',.38);
        onComplete(result);
        return;
      }
      animation = requestAnimationFrame(frame);
    }
    let animation = requestAnimationFrame(frame);
    return ()=>{
      cancelAnimationFrame(animation);
      resize.disconnect();
      scene.dispose();
      table.current = null;
    };
  },[shot,onComplete]);

  function fire() {
    const scene = table.current;
    if (!scene || paused || defending || shot.struck) return;
    if (adjustable) {
      shot.power=power;
      shot.tipX=tip%3-1;
      shot.tipY=Math.floor(tip/3)-1;
    }
    if (!shot.strike()) return;
    strikeAt.current = performance.now();
    scene.triggerStrikeImpulse();
    scene.spawnSparks(shot.origin.x,shot.origin.y,'#F8FAFC',8);
    soundManager.playSfx('cue.strike.medium',shot.power/100);
    setRolling(true);
  }

  const key = useEffectEvent((e:KeyboardEvent)=>{
    if (paused || shot.struck || e.defaultPrevented || (e.target instanceof HTMLInputElement && e.code!=='Space')) return;
    if (defending) {
      if (e.code==='Space' || e.code==='Enter') {
        e.preventDefault();
        if (!e.repeat) skip();
      }
      return;
    }
    if (e.code==='Space') {
      if (e.target instanceof HTMLButtonElement) return;
      e.preventDefault();
      fire();
    } else if (e.code==='KeyV' && !e.repeat) {
      setCamera(cameras[(cameras.findIndex(([id])=>id===camera)+1)%cameras.length][0]);
    } else if (['ArrowLeft','KeyA','ArrowRight','KeyD'].includes(e.code)) {
      e.preventDefault();
      shot.turn(e.code==='ArrowLeft' || e.code==='KeyA' ? -1 : 1,e.shiftKey);
    }
  });
  useEffect(()=>{
    window.addEventListener('keydown',key);
    return ()=>window.removeEventListener('keydown',key);
  },[]);
  useLayoutEffect(()=>{ drag.current = null; },[paused,camera,rolling]);

  function aim(e:PointerEvent<HTMLDivElement>) {
    const start = drag.current;
    if (paused || !start || start.id!==e.pointerId || shot.struck) return;
    if (camera==='cue_3d') {
      // A given fraction of the viewport rotates by the same angle at any zoom.
      shot.turn((e.clientX-start.x)*400/e.currentTarget.getBoundingClientRect().width,e.shiftKey);
      start.x = e.clientX;
    } else {
      shot.pointAt(table.current?.raycastToPhysicsPx(e.clientX,e.clientY) ?? null);
    }
  }

  return <div className="shot-stage" data-camera={camera} data-rolling={rolling}>
    <div className="finish-bed" ref={surface}
      onPointerDown={e=>{
        if (!e.isPrimary || e.button!==0 || paused || defending || shot.struck) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = {id:e.pointerId,x:e.clientX};
        aim(e);
      }}
      onPointerMove={aim}
      onLostPointerCapture={e=>{ if (drag.current?.id===e.pointerId) drag.current = null; }}/>
    {defending ? <button type="button" className="selby-cut" aria-label="塞尔比做斯诺克，跳过特写"
      style={{opacity:Math.min(1,(cutDuration-cut)/720)}} onClick={skip}>
      <img src={selbyPortrait} alt="马克·塞尔比" draggable={false}/>
      <span>
        <b>MARK SELBY · 守夜</b>
        <span>「{quote.slice(0,Math.max(0,Math.floor((cut-340)/42)))}」</span>
        <small>{cut>=skipAfter?'空格 / 点击跳过':'塞尔比做斯诺克'}</small>
      </span>
    </button> : <>
    <div className="camera-switch" role="group" aria-label="球桌视角">
      {cameras.map(([id,label])=><button type="button" key={id} aria-pressed={camera===id}
        disabled={rolling} onMouseDown={e=>e.preventDefault()} onClick={()=>setCamera(id)}>{label}</button>)}
    </div>
    {adjustable && !rolling && <div className="corridor-cue">
      <label>力度 {power}%<input aria-label="力度" type="range" min="10" max="100" value={power}
        onChange={e=>{shot.power=Number(e.target.value);setPower(shot.power);}}/></label>
      <div role="group" aria-label="打点">{['左高','高杆','右高','左塞','中杆','右塞','左低','低杆','右低'].map((name,i)=>
        <button key={name} aria-label={name} title={name} aria-pressed={tip===i} onMouseDown={e=>e.preventDefault()} onClick={()=>setTip(i)}/>)}</div>
    </div>}
    <button type="button" className="strike" disabled={rolling} onClick={fire}>
      {rolling?'球体滚动中…':'出杆 (空格)'}
    </button>
    </>}
  </div>;
}
