import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { autoEndReason, blocked, forecast, previewMove, type Duel } from '../../core/duel';
import { newStage, replyCards, transition, type StageOne, type TurnAction } from '../../core/stageOne';
import { acquire, loadout, loot, stock, type StockItem } from '../../core/tavernShop';
import { intent, opponentAP, williams } from '../../data/williams';
import { ActionDetail } from './ActionCard';
import { Gear, Reward, type Account } from './Equipment';
import { MatchHand } from './MatchHand';
import { useMatchAudio } from './matchAudio';
import { MatchScene, type Scene } from './MatchScene';
import { OpponentSprite } from './OpponentPortrait';
import { MatchTable } from './MatchTable';
import { paintStandingPlayer } from './traveller';
import './firstMatch.css';
import './matchMotion.css';

const guidesKey = 'midnight147.firstMatch.guides';

function Status({match:m, enemy=false, cost=0, impact}:{match:StageOne;enemy?:boolean;cost?:number;impact?:Duel}) {
  const s = m.duel;
  const shown = impact??s;
  const hp = enemy?shown.enemy:shown.hp;
  const max = enemy?williams.hp:60;
  const ap = enemy ? (m.phase==='opponent'?replyCards(s.turn)[m.step].remaining:opponentAP)
    : m.phase==='player'?shown.ap:s.ap;
  const limit = enemy?opponentAP:s.maxAp;
  return <div className={'status '+(enemy?'p2':'p1')}>
    <div className="caption"><b>{enemy?'马克·威廉姆斯':'我方'}</b><span>⬟ 护盾 {enemy?shown.armor:shown.shield}</span></div>
    <div className={'life'+(enemy?' enemy':'')} role="meter" aria-label={enemy?'对手生命':'我方生命'}
      aria-valuemin={0} aria-valuemax={max} aria-valuenow={hp}
      style={enemy?{'--lethal':williams.lethal/max*100+'%'} as CSSProperties:undefined}>
      <div style={{width:hp/max*100+'%'}}/><b>{hp} / {max}</b>
    </div>
    {enemy?<div className="lethal">{m.phase==='finish'?
      (m.attempts===3?'最后一杆，失手即落败':'失手或犯规，对手回复 '+(m.attempts===1?25:30)+' 生命'):
      '▲　'+williams.lethal+' 生命进入收官'}</div>
      :<div className="focus" style={{backgroundSize:shown.focus/60*100+'% 100%'}}>专注　{shown.focus} / 60</div>}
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

function prediction(s:Duel, index:number) {
  const next = previewMove(s,index);
  if (next.enemy<=williams.lethal) return '对手生命 '+s.enemy+' → '+next.enemy+' · 进入收官';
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
export function FirstMatch(props:Account & {win:()=>void}) {
  const {wallet,update,leave,win} = props;
  const create = ()=>newStage('williams-'+(++run),loadout(wallet));
  const [match,setMatch] = useState(create);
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
  const [drop,setDrop] = useState<{item:StockItem; turn:number}>();
  const board = useRef<HTMLDivElement>(null);
  const {duel:s,phase,shot} = match;
  const reward = phase==='won' && !scene;
  const sound = useMatchAudio(phase,!!scene,!!panel);
  const impact = playback?.landed ? playback.next.duel : undefined;
  const player = phase==='player';
  const opponent = phase==='opponent';
  const locked = !!playback;
  const holdMs = opponent ? 690 : 500;
  const playerDamage = impact ? Math.max(0,s.hp-impact.hp) : 0;
  const enemyDamage = impact ? Math.max(0,s.enemy-impact.enemy) : 0;
  const blockedHit = impact && opponent && impact.turn!==s.turn ? Math.min(s.shield,s.attack) : 0;
  const stripped = impact && player ? Math.max(0,s.armor-impact.armor) : 0;
  const auto = player?autoEndReason(s):'';
  const counting = !!auto && s.ap===0;
  const card = player?s.hand[selected]:undefined;
  const reason = card?blocked(s,card):'';
  const ready = !!card && !reason && !auto;
  const plan = intent(s.turn);
  const script = replyCards(s.turn);
  const loss = Math.max(0,s.attack-s.shield);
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
      offer(loot(w,3));
      w={...w,coins:w.coins+coins};
      win();
    }
    if (w!==wallet) update(w);
    select(phase==='opening'?next.duel.hand.findIndex(c=>c.type==='红' && !blocked(next.duel,c)):-1);
    setMatch(next);
  }

  // Resolve once, then keep the source hand and actors mounted until the impact ends.
  function send(action:TurnAction) {
    if (panel || scene || locked || latest.current!==match) return;
    const next = transition(match,action);
    if (next===match) return;
    latest.current=next;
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
    const duration = playback ? (playback.landed?holdMs:flightMs) : counting?endTurnSeconds*1000:opponent?200:1500;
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
        if (phase==='lost' || phase==='won') leave();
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

  if (reward) return <Reward {...props} nightMatch offers={offers} coins={coins} again={again}/>;
  const caption = {
    opening:'先手开球',player:'你的回合',opponent:'对手回合',finish:'收官机会',forced:'对手清台',lost:'本局结束',won:'本局获胜',
  }[phase];
  return <section className="first-view" aria-label="第一关 · 马克·威廉姆斯">
    <div className="first-board" ref={board} data-phase={phase} data-paused={!!panel}
      data-scene={scene}
      data-playback={playback && (playback.landed?'impact':'flight')}
      style={{'--flight':flightMs+'ms','--hold':holdMs+'ms'} as CSSProperties}>
      <header>
        <div className="logo">午夜 <em>147</em><span>夜赛　/　第一关</span></div>
        <div className="turn">{!scene && <>◆　 第 {s.turn} 回合　 ·　 {caption} 　◆</>}</div>
        <nav onMouseDown={e=>{ if (phase==='finish') e.preventDefault(); }}>
          {phase==='finish' && <button type="button" className="guide-toggle" aria-label="击球辅助线"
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
      {phase!=='finish' && <>
        <div className="shadow p1"/><div className="shadow p2"/>
        <div className={'figure p1'+(playerDamage?' hit':blockedHit?' blocked':'')}>
          <canvas width="36" height="46" ref={paintStandingPlayer}/>
        </div>
        {!scene && <Status match={match} cost={ready && !impact?card.cost:0} impact={impact}/>}
        <Impact damage={playerDamage} guard={blockedHit}/>
      </>}
      <div className={'figure p2'+(enemyDamage?' hit':stripped?' blocked':'')}>
        <OpponentSprite id="williams" seated={phase==='finish' || phase==='won'}/>
      </div>
      {!scene && <Status match={match} enemy impact={impact}/>}
      <Impact enemy damage={enemyDamage} guard={stripped}/>
      {scene && <MatchScene scene={scene} play={sound.play} done={skipScene}/>}
      {!scene && !shot && <div className="plaquette" aria-live="polite">
        {counting ? '本回合 '+s.combo+' 连击　·　护盾 '+s.shield
          :player ? (s.color?'接彩球':'先打红球')+'　·　'+s.combo+' 连击 ×'+(1+s.combo*.2).toFixed(1)
          :opponent?plan.name+'　·　第 '+(match.step+1)+' 张':caption}
      </div>}
      {!scene && shot && <MatchTable key={shot.requestId} request={shot} paused={!!panel || locked} guides={guides}
        choosePlan={()=>sound.play('ui.page')}
        onResult={send} leave={leave}/>}
      {(player||opponent) && <>
        <div className={'event-line'+(counting?' countdown':'')} role="status" key={match.journal.length}>
          {counting?auto+'，'+seconds+' 秒后自动结束回合':auto?auto+'，即将换手':opponent && s.log.startsWith('收官')?s.log:opponent?
            '威廉姆斯　·　行动点 '+[opponentAP,...script.slice(0,match.step+1).map(r=>r.remaining)].join(' → '):s.log}
          {player && drop?.turn===s.turn && s.combo===4 && <div>四连击 · {drop.item.name} 已入背包</div>}
        </div>
        <MatchHand state={s} selected={selected} select={selectCard} locked={!player || !!auto || locked}
          playing={playback?.slot}
          opponentStep={opponent?match.step:undefined}/>
        <div className="side left">
          <div className="over">{opponent?'我方防守':card?'出牌预览':'我的手牌'}</div>
          {opponent?<><h2>{loss?'预计失去 '+loss+' 生命':'完全格挡'}</h2><p>护盾抵挡 {Math.min(s.shield,s.attack)} 伤害</p></>
            :card?<><button className="inspect" disabled={locked} title="查看牌面、使用条件和预计效果"
              aria-label={'查看'+card.name+'详情'} onClick={()=>show('detail')}>{card.name}　ⓘ</button>
              <p className="preview" aria-live="polite">{reason ||
                prediction(s,selected).split(' · ').map(line=><span key={line}>{line}</span>)}</p></>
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
          <div className="over">{opponent?'对手出牌':'换手预告'}</div><h2>{plan.name}</h2>
          <p>{script.map(r=>r.card.name).join(' → ')}</p>
          <div className="values">攻击 {s.attack}　<span>护盾 +{plan.guard}</span></div>
          <small>下轮　{intent(s.turn+1).name}</small>
          {player && <><div className="warning">现在换手　<strong>{loss?'生命 −'+loss:'无伤'}</strong></div>
            <button className={'end'+(counting?' counting':'')} aria-label="结束回合"
              disabled={locked || (!!auto && !counting)} onClick={()=>send('end')}>
              结束回合{counting && <span role="timer" aria-label="自动换手倒计时">{seconds}</span>}
            </button></>}
        </div>
      </>}
      {!scene && (phase==='lost'||phase==='forced') && <div className="shot-panel">
        <h2>{phase==='forced'?'威廉姆斯清台':'本局惜败'}</h2><p>{s.log}</p>
        {drop && <p>{drop.item.name} 已入背包</p>}
        {phase==='lost' && <div className="results"><button onClick={leave}>返回选关</button>
          <button className="gold" onClick={again}>再战一局</button></div>}
      </div>}
      {panel==='pause' && <Panel title="比赛暂停" close={close}>
        <p>每次进球后切换红彩，连击让下一杆的基础伤害提高 20%。防守和巧粉保留球色。30 专注可凝神补 1 点行动和 1 张牌。</p>
        <p>威廉姆斯生命降至 20 或以下进入收官。三次机会逐次变难，合法进球才能获胜。</p>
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
