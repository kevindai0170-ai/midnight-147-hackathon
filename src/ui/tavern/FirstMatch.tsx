import { corridorIntent } from '../../core/corridor';
import { fireIntent } from '../../core/fire';
import { colors, type Action } from '../../data/actions';
import { newCards } from '../../core/playerDeck';
import { starIntent } from '../../core/star';
import { nextFeatherLoss, passAfterCard, passForecast } from '../../core/turnForecast';
import { useFireClock } from './useFireClock';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { hitSummary, lifeLoss, nightDamage, nightHand, autoEndReason, blocked, forecast, previewMove, type Duel } from '../../core/duel';
import { dawnIntent, featherIntent, trumpIntent, newStage, replyCards, transition, type StageOne, type TurnAction } from '../../core/stageOne';
import { acquire, loadout, loot, stock, type StockItem } from '../../core/tavernShop';
import { watchIntent } from '../../core/selby';
import { planFor, rivals, type Rival } from '../../data/zhao';
import { opponentAP } from '../../data/williams';
import { ActionDetail } from './ActionCard';
import { Gear, Reward, type Account } from './Equipment';
import { MatchHand } from './MatchHand';
import { useMatchAudio } from './matchAudio';
import { MatchScene, type Scene } from './MatchScene';
import { OpponentSprite } from './OpponentPortrait';
import { DawnClearance, MatchTable } from './MatchTable';
import { paintStandingPlayer } from './traveller';
import { chooseRack } from './selbyRack';
import './firstMatch.css';
import './matchMotion.css';

const guidesKey = 'midnight147.firstMatch.guides';

function Status({match:m, enemy=false, cost=0, impact}:{match:StageOne;enemy?:boolean;cost?:number;impact?:Duel}) {
  const s = m.duel;
  const config=rivals[m.rival];
  const shown = impact??s;
  const hp = enemy?shown.enemy:shown.hp;
  const max = enemy?config.hp:shown.maxHp;
  const ap = enemy ? (m.phase==='opponent'?replyCards(s.starRound??s.turn,m.rival)[m.step].remaining:opponentAP)
    : m.phase==='player'?shown.ap:s.ap;
  const limit = enemy?opponentAP:shown.maxAp;
  return <div className={'status '+(enemy?'p2':'p1')}>
    <div className="caption"><b>{enemy?config.name:'我方'}</b><span>⬟ 护盾 {enemy?shown.armor:shown.shield}</span></div>
    <div className={'life'+(enemy?' enemy':'')} role="meter" aria-label={enemy?'对手生命':'我方生命'}
      aria-valuemin={0} aria-valuemax={max} aria-valuenow={hp}
      style={enemy?{'--lethal':config.lethal/max*100+'%'} as CSSProperties:undefined}>
      <div style={{width:hp/max*100+'%'}}/><b>{hp} / {max}</b>
    </div>
    {enemy?<div className="lethal">{m.rival==='selby'?
      (s.enemyFloor===0?'破绽 · 本回合可直接击杀':m.phase!=='finish'?'▲　30 生命进入超分':m.attempts===3?'最后一杆，失手必败':m.shot?.mode==='selby_escape'?'解球失败，敌方 +30 血 +10 盾':'失手后须一库解红球')
      :m.phase==='finish'?
      (m.attempts===3?'最后一杆，失手即落败':m.rival==='ding'?'失手回复 35 生命、'+(m.attempts===1?8:12)+' 盾':m.rival==='higgins'?'失手回复 30 生命、6 盾':'失手或犯规，对手回复 '+(m.rival==='osullivan'?32:m.rival==='wuyize'?30:m.rival==='trump'?28:m.rival==='zhao'?26:m.attempts===1?25:30)+' 生命'):
      '▲　'+config.lethal+' 生命进入收官'}</div>
      :<div className="focus" style={{backgroundSize:shown.focus/shown.maxFocus*100+'% 100%'}}>专注　{shown.focus} / {shown.maxFocus}{shown.focusDisrupted?' · 首次 −4':shown.reserveShield?' · 次轮盾 +'+shown.reserveShield:''}</div>}
    <div className="apline">行动点 {ap}/{limit}
      <div className="meter">{Array.from({length:limit},(_,j)=>
        <b key={j} className={j>=ap?'empty':j>=ap-cost?'pay':''}/>)}</div>
    </div>
  </div>;
}

function Impact({enemy,damage,guard}:{enemy?:boolean;damage:number;guard:number}) {
  if (!damage && !guard) return null;
  return <div className={'impact '+(enemy?'p2':'p1')+(damage?' hurt':' parry')} aria-hidden="true">
    <i className="spark"/>
    <div className="amount">
      {damage>0 && <b>−{damage}</b>}
      {guard>0 && <small>{enemy?'削盾':'格挡'} {guard}</small>}
    </div>
  </div>;
}

function Panel({title,children,close}:{title:string;children:React.ReactNode;close:()=>void}) {
  const ref = useRef<HTMLDialogElement>(null);
  const resume = useRef<HTMLButtonElement>(null);
  useEffect(()=>{
    const dialog = ref.current!;
    dialog.showModal();
    // A queued shot key should never activate the exit button.
    resume.current?.focus({preventScroll:true});
    return ()=>dialog.close();
  },[]);
  return <dialog ref={ref} className="first-panel" aria-label={title} onCancel={close}>
    <h2>{title}</h2>{children}<button ref={resume} onClick={close}>继续比赛</button>
  </dialog>;
}

function prediction(s:Duel, index:number, lethal:number, next:Duel) {
  if (s.nightWatch && next.enemy<=lethal) return s.enemyFloor===0 ?
    (next.enemy?forecast(s,index):'直接击败塞尔比') : '对手生命 '+s.enemy+' → '+next.enemy+' · 进入超分';
  if (next.enemy<=lethal) return '对手生命 '+s.enemy+' → '+next.enemy+' · 进入收官';
  return forecast(s,index)
    .replace('敌方生命 −'+(s.enemy-next.enemy),'对手生命 '+s.enemy+' → '+next.enemy)
    .replace(/行动点 [−+]\d+/, '行动点 '+s.ap+' → '+next.ap)
    .replace(/护盾 \+\d+/, '护盾 '+s.shield+' → '+next.shield);
}

type Overlay = 'pause' | 'log' | 'detail';
interface Playback {
  next:StageOne;
  slot?:number;
  landed:boolean;
}
const flightMs = 260;
const endTurnSeconds = 3;
let run = 0;
export function FirstMatch(props:Account & {win:()=>void;ending:()=>void;rival:Rival;cleared:ReadonlySet<string>}) {
  const {wallet,update,leave,win} = props;
  const {rival}=props;
  const config=rivals[rival];
  const fire=rival==='osullivan';
  const watch=rival==='selby';
  const stars=rival==='ding';
  const wild=rival==='trump';
  const dawn=rival==='wuyize';
  const corridor=rival==='higgins';
  const feather=rival==='zhao';
  const create = ()=>newStage(rival+'-'+(++run),loadout(wallet),rival,{...wallet,cleared:props.cleared});
  const [match,setMatch] = useState(create);
  const [rack,setRack] = useState(()=>watch?chooseRack():0);
  const latest = useRef<StageOne | null>(match);
  const [selected,select] = useState(-1);
  const [panel,show] = useState<Overlay>();
  const [guides,setGuides] = useState(()=>{
    try { return localStorage.getItem(guidesKey)!=='0'; }
    catch { return true; }
  });
  const [scene,setScene] = useState<Scene | undefined>('opening');
  const skipScene = useCallback(()=>setScene(undefined),[]);
  const [playback,play] = useState<Playback>();
  const [seconds,setSeconds] = useState(endTurnSeconds);
  const clock = useRef<{owner:StageOne|Playback; remaining:number} | null>(null);
  const [offers,offer] = useState<StockItem[]>([]);
  const [earned,setEarned] = useState<Action[]>([]);
  const [drop,setDrop] = useState<{item:StockItem; turn:number}>();
  const board = useRef<HTMLDivElement>(null);
  const {duel:s,phase,shot} = match;
  const receiving=shot?.mode==='second_aim_only' && !scene;
  const reward = phase==='won' && !scene;
  const sound = useMatchAudio(phase,!!scene,!!panel,stars && phase==='won');
  const impact = playback?.landed ? playback.next.duel : undefined;
  const player = phase==='player';
  const opponent = phase==='opponent';
  const locked = !!playback;
  const awakening=stars && !s.starRound && !!impact?.starRound;
  const holdMs = awakening?2800:opponent ? (fire?375:690) : 500;
  const playerDamage = impact ? Math.max(0,s.hp-impact.hp) : 0;
  const enemyDamage = impact ? Math.max(0,s.enemy-impact.enemy) : 0;
  const hits=wild?trumpIntent(s,opponent?match.step:0):undefined;
  const strippedGuard=hits?.reduce((sum,r)=>sum+r.strip,0)??0;
  const blockedHit = stars && impact && opponent ? Math.min(s.shield,s.attack-(impact.turn===s.turn?impact.attack:0)) : hits && impact && opponent ? hits[match.step].block : impact && opponent && (fire || watch || corridor || dawn || feather || impact.turn!==s.turn) ? Math.min(s.shield,fire||watch||corridor||dawn||feather?s.attack-(impact.turn===s.turn?impact.attack:0):s.attack) : 0;
  const stripped = impact && player ? Math.max(0,s.armor-impact.armor) : 0;
  const auto = player?autoEndReason(s):'';
  const timed=fire && player && !auto && !locked && !scene && !match.expired && (match.impatience??0)<2;
  const decision=useFireClock(match,timed && !panel,()=>send('timeout'));
  const counting = !!auto && s.ap===0;
  const card = player?s.hand[selected]:undefined;
  const reason = card?blocked(s,card):'';
  const ready = !!card && !reason && !auto;
  const star=stars?starIntent(s,opponent?match.step:0):undefined;
  const plan = planFor(rival,s.starRound??s.turn);
  const curtain=watch?watchIntent(s,opponent?match.step:undefined):undefined;
  const start=opponent?match.step:0;
  const fireSteps=fire?fireIntent(s,start):undefined;
  const pursuit=feather?featherIntent(s,start):dawn?dawnIntent(s,start):corridor?corridorIntent(s,start):hits??fireSteps??curtain?.steps;
  const intentCue=pursuit?.[match.step]?.cue;
  const script = star?.plan.steps??replyCards(s.turn,rival);
  const step=star?.plan.steps[match.step]??('steps' in plan ? plan.steps[match.step] : undefined);
  const {pierce,rawLoss,loss}=passForecast(s,rival,start);
  const projected=ready?previewMove(s,selected):undefined;
  const after=projected && !locked?passAfterCard(match,projected):undefined;
  const fatal=loss>=s.hp;
  // Higgins adds his passive guard when he takes the table, before playing a card.
  const pendingGuard=corridor && player && 'passive' in plan?plan.passive:0;
  const guard=curtain?.guard??pursuit?.reduce((sum,r)=>sum+(r.spent?0:r.guard),pendingGuard)??star?.guard??plan.guard;
  const nextPlan=planFor(rival,(s.starRound??s.turn)+1);
  const nextRisk=feather && s.turn%4===1?nextFeatherLoss(s):(corridor || wild) && s.turn%4===2
    ? lifeLoss({...s,unblocked:0},nextPlan.attack):0;
  const coins = s.gear.includes('coin')?40:30;
  const undo = player && s.gear.includes('watch') && !match.watchSpent;
  const close = ()=>show(undefined);

  function toggleGuides() {
    setGuides(!guides);
    sound.play('ui.page');
    try { localStorage.setItem(guidesKey,guides?'0':'1'); } catch { /* Session only. */ }
  }

  function selectCard(index:number) {
    sound.play('ui.page');
    select(index);
  }

  function again() {
    const next = create();
    if (watch) setRack(chooseRack(rack));
    latest.current=next;
    play(undefined);
    setScene('opening');
    setMatch(next);
    select(-1);
    offer([]);
    setDrop(undefined);
    close();
  }

  function commit(next:StageOne) {
    play(undefined);
    setSeconds(endTurnSeconds);
    if (next.phase==='won' || next.phase==='lost') setScene(next.phase);
    else if (next.phase==='player' && !player) sound.play('reward.deal');
    else if (next.phase==='finish') sound.play('decider.layout');
    else if (next.phase==='opponent' && !opponent) sound.play('turn.opponent');
    let w = wallet;
    if (player && next.duel.combo>=4 && !drop) {
      const [item] = loot(w,1);
      if (item) {
        w = acquire(w,item,false);
        setDrop({item,turn:s.turn});
      }
    }
    if (next.phase==='won') {
      setEarned(newCards(rival,{...w,cleared:props.cleared}));
      offer(corridor || wild?loot(w,stock.length).filter(item=>item.rank>=2).slice(0,3):loot(w,3));
      w={...w,coins:w.coins+coins};
      win();
    }
    if (w!==wallet) update(w);
    // After a potted red, defence and chalk are legal but aren't the next colour.
    select(phase==='opening' && next.phase==='player'?
      next.duel.hand.findIndex(c=>colors[c.type][0]>0 && !blocked(next.duel,c)):-1);
    setMatch(next);
  }

  // Resolve once, then keep the source hand and actors mounted until the impact ends.
  function send(action:TurnAction) {
    if (panel || scene || locked || latest.current!==match) return;
    const base=action!=='timeout' && decision.overdue()?transition(match,'timeout'):match;
    const next = transition(base,action);
    if (next!==match && (action==='timeout' || next===base)) {
      latest.current=next;
      setMatch(next);
      sound.play('ui.page');
      return;
    }
    if (next===match) return;
    latest.current=next;
    if (typeof action==='object' && action.mode!=='break_free' &&
        (action.mode==='selby_escape' ? !action.escaped : !action.potted)) {
      sound.play('player.sigh',phase==='opening'?1.05:1);
    }
    const slot = typeof action==='number' ? action : opponent ? match.step : undefined;
    if (slot!==undefined) sound.play('reward.card.flip',opponent ? .89 : 1);
    if (action==='Q') sound.play('skill.q');
    if (action==='undo') sound.play('replay.undo');
    if (slot!==undefined || next.phase==='won' || phase==='forced') {
      play({next,slot,landed:slot===undefined});
    } else commit(next);
  }

  useLayoutEffect(()=>{
    const root = board.current;
    if (!root) return;
    const scale = ()=>{
      const zoom = Math.min(innerWidth/1600,innerHeight/900);
      root.style.transform='scale('+zoom+')';
      // Extend the room into spare screen space without stretching the play area.
      root.style.setProperty('--room-x',Math.max(0,innerWidth/zoom/2-800)+'px');
      root.style.setProperty('--room-y',Math.max(0,innerHeight/zoom/2-450)+'px');
    };
    scale();
    window.addEventListener('resize',scale);
    return ()=>window.removeEventListener('resize',scale);
  },[reward]);

  useEffect(()=>{
    if (!impact) return;
    // Damage and guard sounds follow the same settled HP snapshot as the flashes.
    if (enemyDamage) sound.play(enemyDamage>=25?'battle.hit.heavy':'battle.hit.medium');
    else if (playerDamage) sound.play(playerDamage>=12?'battle.hurt.heavy':'battle.hurt.soft');
    else if (blockedHit || stripped) sound.play('battle.shield.block');
    else if (impact.shield>s.shield || impact.armor>s.armor) sound.play('shield.gain');
    else if (card?.type==='巧粉') sound.play('chalk.consume');
  },[impact]);

  useEffect(()=>{
    latest.current=match;
    return ()=>{latest.current=null;};
  },[match]);

  useEffect(()=>{
    if (panel || (!playback && !auto && !opponent && phase!=='forced')) return;
    const owner = playback??match;
    const duration = playback ? (playback.landed?holdMs:flightMs) : counting?endTurnSeconds*1000:opponent?200:dawn && phase==='forced'?4000:1500;
    const ms = clock.current?.owner===owner ? clock.current.remaining : duration;
    const deadline = performance.now()+ms;
    let timer:number;
    function finishBeat() {
      if (!playback) send(auto?'end':'advance');
      else if (!playback.landed) play({...playback,landed:true});
      else commit(playback.next);
    }
    // One deadline drives both the visible seconds and the turn change, even after a pause.
    function tick() {
      const left = deadline-performance.now();
      if (left<=0) return finishBeat();
      const n = Math.ceil(left/1000);
      setSeconds(n);
      timer = window.setTimeout(tick,Math.ceil(left-(n-1)*1000));
    }
    if (counting) tick();
    else timer = window.setTimeout(finishBeat,ms);
    return ()=>{
      window.clearTimeout(timer);
      // Pausing freezes the CSS animation too. Resume the remainder of this beat.
      clock.current={owner,remaining:Math.max(0,deadline-performance.now())};
    };
  },[match,playback,panel]);

  useEffect(()=>{
    function key(e:KeyboardEvent) {
      if (e.repeat || e.altKey || e.ctrlKey || e.metaKey || panel) return;
      if (scene) {
        if (e.code==='Escape' || (['Space','Enter'].includes(e.code) && !(e.target instanceof HTMLButtonElement))) {
          e.preventDefault();
          skipScene();
        }
        return;
      }
      if (e.code==='Escape') {
        // Do not let the opening keystroke also cancel the new native dialog.
        e.preventDefault();
        if (reward && stars) props.ending();
        else if (phase==='lost' || phase==='won') leave();
        else show('pause');
      } else if (player && !auto && !locked) {
        if (e.code==='KeyQ') send('Q');
        if (e.code==='Space' && ready && !(e.target instanceof HTMLButtonElement)) {
          e.preventDefault();
          send(selected);
        }
        if (/^Digit[1-9]$/.test(e.code) && s.hand[Number(e.key)-1]) selectCard(Number(e.key)-1);
      }
    }
    window.addEventListener('keydown',key);
    return ()=>window.removeEventListener('keydown',key);
  });

  if (reward) return <Reward {...props} leave={stars ? props.ending : leave} nightMatch={rival} earned={earned} offers={offers} coins={coins} again={again}/>;
  const caption = {
    opening:'先手开球',player:'你的回合',opponent:'对手回合',finish:'收官机会',forced:'对手清台',lost:'本局结束',won:'本局获胜',
  }[phase];
  return <section className="first-view" aria-label={config.chapter+' · '+config.name}>
    <div className="first-board" ref={board} data-phase={phase} data-receiving={receiving} data-paused={!!panel}
      data-scene={scene}
      data-playback={playback && (playback.landed?'impact':'flight')}
      style={{'--flight':flightMs+'ms','--hold':holdMs+'ms'} as CSSProperties}>
      <header>
        <div className="logo">午夜 <em>147</em><span>夜赛　/　{config.chapter}{stars?'　04:30':fire?'　03:00':watch?'　03:45':dawn?'　02:00':corridor||wild?'　01:30':feather?'　00:50':''}</span></div>
        <div className="turn">{fire && player && !auto?
          <span role="timer" aria-label="流火出杆计时" style={{color:match.expired || decision.seconds<=3?'#ff9588':'#ffdf92'}}>
            第 {s.turn} 轮 · {locked?'出牌中':timed?'流火 '+decision.seconds+' 秒':(match.impatience??0)>=2?'加攻已满':'超时'} · {match.impatience?'不耐烦 '+match.impatience+'/2':'准时 +6 专注'}
          </span>:!scene && <>◆　 第 {s.turn} 回合　 ·　 {receiving?'后手接球':caption} 　◆</>}</div>
        <nav onMouseDown={e=>{ if (receiving || phase==='finish') e.preventDefault(); }}>
          {(receiving || phase==='finish') && <button type="button" className="guide-toggle" aria-label="击球辅助线"
            aria-pressed={guides} onClick={toggleGuides}>
            <svg viewBox="0 0 26 20" aria-hidden="true">
              <circle cx="5" cy="15" r="4" fill="currentColor"/>
              <path d="M9 13 19 7" stroke="currentColor" strokeWidth="2" strokeDasharray="2 2"/>
              <circle cx="21" cy="5" r="3.5" stroke="currentColor" strokeWidth="2" fill="none"/>
            </svg>辅助线 <b>{guides?'开':'关'}</b>
          </button>}
          <button type="button" className="sound-toggle" aria-label={sound.muted?'开启声音':'静音'}
            onClick={sound.toggle}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M2 9h4l6-5v16l-6-5H2z" fill="currentColor"/>
              <path d={sound.muted?'M16 9l6 6m0-6-6 6':'M15 8q4 4 0 8m3-11q7 7 0 14'}
                stroke="currentColor" strokeWidth="2" fill="none"/>
            </svg>{sound.muted?'已静音':'声音'}
          </button>
          {!scene && <><button onClick={()=>show('log')}>战局记录</button>
          <button onClick={()=>phase==='lost'?leave():show('pause')}>{phase==='lost'?'返回选关':'Ⅱ　暂停'}</button>
          </>}
        </nav>
      </header>
      {!receiving && phase!=='finish' && <>
        <div className="shadow p1"/><div className="shadow p2"/>
        <div className={'figure p1'+(playerDamage?' hit':blockedHit?' blocked':'')}>
          <canvas width="36" height="46" ref={paintStandingPlayer}/>
        </div>
        {!scene && <Status match={match} cost={ready && !impact?card.cost:0} impact={impact}/>}
        <Impact damage={playerDamage} guard={blockedHit}/>
      </>}
      <div className={'figure p2'+(enemyDamage?' hit':stripped?' blocked':'')}>
        <OpponentSprite id={rival} seated={(phase==='finish' && shot?.mode!=='selby_escape') || phase==='won'}/>
      </div>
      {!scene && <Status match={match} enemy impact={impact}/>}
      <Impact enemy damage={enemyDamage} guard={stripped}/>
      {awakening && <div className="star-rise" role="status">
        <strong>巅峰围球觉醒</strong>
        好节奏……接下来，我也会拿出全部的围球水准。
        <span>丁俊晖护盾 +12　·　每轮第 2 杆起攻击 +6</span>
      </div>}
      {scene && <MatchScene stars={stars} fire={fire} watch={watch} corridor={corridor} dawn={dawn} wild={wild} feather={feather} scene={scene} play={sound.play} done={skipScene}/>}
      {dawn && phase==='forced' && <DawnClearance id={match.id} paused={!!panel || locked}
        done={()=>send('advance')} leave={leave}/>}
      {!scene && !shot && !(dawn && phase==='forced') && <div className="plaquette" aria-live="polite">
        {counting ? '本回合 '+s.combo+' 连击　·　护盾 '+s.shield
          :player ? (s.color?'接彩球':'先打红球')+'　·　'+s.combo+' 连击 ×'+(1+s.combo*.2).toFixed(1)
          :opponent?plan.name+'　·　第 '+(match.step+1)+' 张':caption}
        {player && !auto && !!s.roundDamage && s.enemyFloor!==0 &&
          <small className="round-damage">本轮卡牌已扣 {s.roundDamage} 生命　·　超出 {nightDamage.threshold} 的部分按 {nightDamage.overflow}% 计</small>}
      </div>}
      {!scene && shot && <MatchTable key={shot.requestId} duel={s} rival={rival} request={shot} paused={!!panel || locked} guides={guides}
        rack={rack} choosePlan={()=>sound.play('ui.page')}
        onResult={send} leave={leave}/>}
      {(player||opponent) && <>
        <div className={'event-line'+(counting?' countdown':'')} role="status" key={match.journal.length}>
          {counting?auto+'，'+seconds+' 秒后自动结束回合':auto?auto+'，即将换手':opponent && s.log.startsWith('收官')?s.log:opponent?
            config.short+(stars?(step?.trait?' · 巅峰 K 球 +6':''):hits?.[match.step]?.strip?' · 狂想爆破 削盾 '+hits[match.step].strip:intentCue?' · '+intentCue:'')+(step?.refund?' · 返 '+step.refund:'')+'　·　行动点 '+[opponentAP,...script.slice(0,match.step+1).map(r=>r.remaining)].join(' → '):s.log}
          {player && drop?.turn===s.turn && s.combo===4 && <div>四连击 · {drop.item.name} 已入背包</div>}
        </div>
        <MatchHand intentCue={intentCue} replies={script} name={config.short} state={s} selected={selected} select={selectCard} locked={!player || !!auto || locked}
          playing={playback?.slot}
          opponentStep={opponent?match.step:undefined}/>
        <div className="side left">
          <div className="over">{opponent?'我方防守':card?'出牌预览':'我的手牌'}</div>
          {opponent?<><h2>{loss?'预计失去 '+loss+' 生命':rawLoss?'本轮无伤':'完全格挡'}</h2><p>护盾抵挡 {s.attack+pierce-rawLoss} 攻击</p></>
            :card?<><button className="inspect" disabled={locked} title="查看牌面、使用条件和预计效果"
              aria-label={'查看'+card.name+'详情'} onClick={()=>show('detail')}>{card.name}　ⓘ</button>
              <p className="preview" aria-live="polite">{reason || auto || (projected &&
                prediction(s,selected,config.lethal,projected).split(' · ').map(line=><span key={line}>{line}</span>))}</p></>
            :counting?<p className="advice">下回合{s.color?'接彩球':'先打红球'}<br/>可点击「结束回合」换手</p>
            :<p className="advice">{s.hand.length?'选中手牌后点击「出牌」':auto?'手牌已用完':'可用凝神补牌'}<br/>{s.next?'下次进攻 +'+s.next:
              s.firstShotBoost?'首张进攻牌倍率 +0.5':'红彩交替，连击加伤'}</p>}
          <button className="skill" disabled={locked || !player || s.focus<30 || !!auto} onClick={()=>send('Q')}
            title="消耗 30 专注，恢复 1 行动点并抽 1 张牌"><kbd>Q</kbd>　凝神　<small>30 专注</small></button>
          <div className="pile">抽牌堆 {s.deck.length}　·　弃牌堆 {s.discard.length}</div>
          {undo && <button disabled={locked || !match.prior} className="undo" onClick={()=>send('undo')}>怀表 · 撤回</button>}
          {player && <button className="gold play" disabled={!ready || locked} onClick={()=>send(selected)}>
            出牌{ready && <small>−{card.cost} 行动点</small>}
          </button>}
        </div>
        <div className="side right">
          <div className="over">{pursuit?'逐击扣血':opponent?'对手出牌':'换手预告'}</div><h2>{plan.name}</h2>
          {pursuit?<div className="dawn-steps" aria-label="逐击扣血预告">
            {pursuit.map(({card,damage,block,loss,trait,spent,cue,guard},i)=>
              <span key={i} title={spent?'已打出':card.rule==='roar'?'下一杆攻击 +12':[
                fireSteps?.[i].pierce?'':cue || (guard?'护盾 +'+guard:''),
                hitSummary(damage,block,loss,fireSteps?.[i].pierce),
              ].filter(Boolean).join(' · ') || '无伤'}
                data-burst={!!trait} data-spent={spent} aria-current={opponent && match.step===i?'step':undefined}>
                {card.name} <b>{spent?'✓':card.rule==='roar'?'蓄':!damage && guard?'盾+'+guard:loss?'−'+loss:block===damage && block?'挡':'0'}</b>
              </span>)}
          </div>:<p>{script.map(r=>r.card.name).join(' → ')}</p>}
          <div className="values">攻击 {s.attack}{pierce?' + 穿盾 '+pierce:''}{'heal' in plan && plan.heal?<span>　回血 +{plan.heal}</span>:guard?<span>　护盾 +{guard}</span>:null}</div>
          {nextRisk?<small>下轮 {nextPlan.name} · {s.reserveShield?'含盾':'无盾'} −{nextRisk}</small>:<small>{star?(s.starRound?'巅峰 +6 · ':'残盾续 6 · '):curtain?(s.turn%4===3?'借盾 × 2 · ':'铁幕 +'+curtain.growth+' · '):corridor?(pendingGuard?'回廊 +'+pendingGuard+' 盾 · ':''):dawn?(s.openingPenalty?'首攻 −4 · ':script.length===4?'追击 × 2 · ':script.length===3?'下杆 +12 · ':''):wild ? (strippedGuard?'削盾 '+strippedGuard+' · ':''):feather && pursuit?.some(r=>r.trait)?'轻羽连势 +6 · ':''}下轮　{nextPlan.name}</small>}
          {player && <><div className="warning" aria-live="polite">
              现在换手　<strong>{loss?'生命 −'+loss:'无伤'}{fatal?' · 致命':''}</strong>
              {after && (after.loss!==loss || after.fatal!==fatal) &&
                <span data-danger={after.fatal || (!fatal && after.loss>loss)}>
                  出牌再换手　{after.loss?'生命 −'+after.loss:'无伤'}{after.fatal?' · 致命':''}
                </span>}
            </div>
            <button className={'end'+(counting?' counting':'')} aria-label="结束回合"
              disabled={locked || (!!auto && !counting)} onClick={()=>send('end')}>
              结束回合{counting && <span role="timer" aria-label="自动换手倒计时">{seconds}</span>}
            </button></>}
        </div>
      </>}
      {!scene && (phase==='lost'||phase==='forced') && <div className="shot-panel">
        <h2>{phase==='forced'?config.short+'清台':'本局惜败'}</h2><p>{s.log}</p>
        {dawn && phase==='lost' && <p>先用黄球或防守牌挡住四连击，第三轮再抢攻。也可以先挑战特鲁姆普或希金斯，补充专属牌。</p>}
        {drop && <p>{drop.item.name} 已入背包</p>}
        {phase==='lost' && <div className="results"><button onClick={leave}>返回选关</button>
          <button className="gold" onClick={again}>再战一局</button></div>}
      </div>}
      {panel==='pause' && <Panel title="比赛暂停" close={close}>
        <p>夜赛起手 {nightHand.opening} 张，之后每轮 {nightHand.later} 张。护盾先抵挡攻击，穿盾部分绕过护盾。剩余攻击按比例扣血，我方为 {nightDamage.player}%，对手为 {nightDamage.opponent}%。每轮我方卡牌扣血超过 {nightDamage.threshold} 的部分只计 {nightDamage.overflow}%，换手重置。开球直伤和犯规照常结算。</p>
        <p>每次进球后切换红彩，连击让下一杆的基础攻击提高 20%。防守和巧粉保留球色。30 专注可凝神补 1 点行动和 1 张牌。</p>
        {fire && <p>每步超过 12 秒，首攻加 10 攻击，最多两层。全轮准时换手加 6 专注。点粉另有 8 点穿盾，第三轮只叠盾。收官犯规扣 4 至 7 生命。</p>}
        {corridor && <p>巫师回廊 · 偶数轮额外补 8 盾。棕球或斯诺克使你下轮首次出牌获得的专注减少 4。封锁底袋会给下一杆加 14 攻击，抢在收黑前进入收官。犯规扣 4 至 7 生命。</p>}
        {watch && <p>守夜铁幕 · 换手时残盾增加一半，向上取整，最多加 10。第三轮两杆各追加相当于残盾一半的攻击。先破盾，再换手。</p>}
        {watch && <p>前两次超分失手时，借库先碰红球即可解围。本回合可用卡牌直接取胜，超过 {nightDamage.threshold} 点的部分不再额外减伤。解球失败扣 4 至 7 生命，对手回复 30 生命和 10 盾后反击。第三次超分必须打进。</p>}
        {stars && <p>星河织局 · 对手回合结束时有盾则续 6 盾。降至 100 生命立即加 12 盾，前两轮跳至四连围球，此后每轮第二杆起每杆加 6 攻击。粉球穿盾 8，收官犯规扣 4 至 7 生命。</p>}
        {wild && <p>狂想爆破 · 每次高杆、低杆攻击前额外削 4 盾。第三轮最多削 16 盾，接低杆的重炮追加 12 攻击。右侧分杆显示实际扣血，可用棕球或斯诺克减攻。犯规扣 4 至 7 生命。</p>}
        {dawn && <p>破晓连击 · 每轮第 3 颗进球起，每球追加 8 攻击。逐击扣血已扣除护盾并折算夜赛伤害。用防守或黄球抵挡四连击，第三轮抢攻。棕球使你下轮首攻减 4。收官犯规扣 4 至 7 生命。</p>}
        {feather && <p>轻羽连势 · 每轮第 2 张起，每张轻推牌加 6 攻击。右侧显示每杆扣除护盾后的实际掉血。第 2 轮三连前，可用棕球减攻或黄球叠盾。收官犯规扣 4 至 7 生命。</p>}
        {!watch && <p>{config.short}生命降至 {config.lethal} 或以下进入收官。三次机会逐次变难，合法进球才能获胜。</p>}
        <p>退出本局不计通关。</p><button onClick={leave}>退出并返回选关</button>
      </Panel>}
      {panel==='log' && <Panel title="战局记录" close={close}>
        <p>收官次数　{match.attempts} / 3　　{props.temporary?'存档仅本次有效':''}</p>
        {stock.filter(item=>s.gear.includes(item.id)).map(item=><p key={item.id}><Gear item={item}/> {item.name} · {item.effect}</p>)}
        <p>{drop?drop.item.name+' 已入背包':'单回合 4 连击可获得一件未收藏的装备'}</p>
        <ol>{match.journal.slice().reverse().map((line,i)=><li key={i}>{line}</li>)}</ol>
      </Panel>}
      {panel==='detail' && card && <ActionDetail card={card} battle={{state:s,index:selected}} close={close}/>}
    </div>
  </section>;
}
