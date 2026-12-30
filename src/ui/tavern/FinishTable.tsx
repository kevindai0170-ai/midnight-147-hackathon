import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import { soundManager } from '../../audio/soundManager';
import type { PhysicsShotRequest, PhysicsShotResult } from '../../shared/types';
import type { PhysicsCallbacks } from '../../table/physics/engine';
import { SnookerTable3D, type CameraMode3D } from '../../table/render3d/SnookerTable3D';
import { FinishShot } from './finishShot';

const cameras = [
  ['cue_3d','3D 跟杆瞄准'],
  ['broadcast_3d','3D 斜俯视'],
  ['top_3d','3D 战术顶视'],
] as const;

interface Props {
  request:PhysicsShotRequest;
  paused:boolean;
  guides:boolean;
  onComplete:(result:PhysicsShotResult)=>void;
}

// TableStage's demonstration controls always supply a null guide. Use the
// same public 3D renderer and world directly for the playable finishing shot.
export default function FinishTable({request,paused,guides,onComplete}:Props) {
  const [shot] = useState(()=>new FinishShot(request));
  const [camera,setCamera] = useState<CameraMode3D>(request.mode==='selby_escape'?'top_3d':'cue_3d');
  const [hiding,hide]=useState(false);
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

    let defense:{move:(ms:number)=>void;ms:number;result:PhysicsShotResult} | undefined;
    let last = performance.now();
    function frame(now:number) {
      const result = shot.advance(now-strikeAt.current,impacts);
      const view = display();
      if (defense && !view.paused) {
        const old=defense.ms;
        defense.ms+=now-last;
        if (old<800 && defense.ms>=800) soundManager.playSfx('cue.strike.medium',.5);
        defense.move(defense.ms);
      }
      scene.render({
        balls:shot.world.balls,aimAngle:shot.angle,aimGuide:shot.guide(view.guides),
        showCueAndAim:!shot.struck,cueAnchorPx:shot.origin,cuePullbackNorm:shot.power/100,
        cameraMode:view.camera,isSimulating:shot.struck,isBreakMode:false,showDZoneDebug:false,
        shakeIntensity:0,timeSec:now/1000,
      },Math.min(.1,Math.max(0,(now-last)/1000)));
      last = now;
      if (defense && defense.ms>=1900) {
        onComplete(defense.result);
        return;
      }
      if (result) {
        soundManager.playSfx(result.escaped?'escape.success':result.potted && !result.foul?'result.win.match':result.foul?'foul.miss':'player.miss.soft',.85);
        const move=(!result.potted || result.foul) && shot.defense();
        if (move) {
          defense={move,ms:0,result};
          hide(true);
          setCamera('top_3d');
          animation=requestAnimationFrame(frame);
          return;
        }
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
    if (!scene || paused || shot.struck) return;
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
        if (!e.isPrimary || e.button!==0 || paused || shot.struck) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = {id:e.pointerId,x:e.clientX};
        aim(e);
      }}
      onPointerMove={aim}
      onLostPointerCapture={e=>{ if (drag.current?.id===e.pointerId) drag.current = null; }}/>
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
      {hiding?'塞尔比做斯诺克…':rolling?'球体滚动中…':'出杆 (空格)'}
    </button>
  </div>;
}
