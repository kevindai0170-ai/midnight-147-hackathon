import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useSound } from './matchAudio';
import { Credits } from './Credits';
import { fullClearSummary, listSaves, newFullClearSave, newSave, type Save } from './saves';
import { levels } from './levels';
import introUrl from './MIDNIGHT147_Break-Off.mp4';
import endingUrl from './MIDNIGHT147_The_Unfinished_Frame_Full.mp4';
import './film.css';

// Break-Off has only a few subtitle-free title frames. The Full ending keeps
// its soundtrack playing over a black screen for more than three minutes.
const titleTime = 74.75;
const blackTime = 60.5;

type FilmProps = { ending?: boolean; menu?: boolean; proceed: () => void; children?: ReactNode };

export function Film({ ending, menu, proceed, children }: FilmProps) {
  const video = useRef<HTMLVideoElement>(null);
  const [ready, setReady] = useState(false);
  const {muted, toggle} = useSound();
  const [failed, setFailed] = useState(false);
  const [blocked, setBlocked] = useState(false);

  function holdTitle() {
    const player = video.current!;
    player.pause();
    player.currentTime = titleTime;
    setReady(true);
  }

  useEffect(() => {
    const player = video.current!;
    if (menu) {
      holdTitle();
      return;
    }
    let disposed = false;
    let frame = 0;
    function check() {
      if (player.paused) return;
      if (player.currentTime < (ending ? blackTime : titleTime)) {
        frame = requestAnimationFrame(check);
      } else if (ending) setReady(true);
      else holdTitle();
    }
    function monitor() {
      cancelAnimationFrame(frame);
      check();
    }
    async function play() {
      try {
        await player.play();
      } catch (error) {
        // React cleanup and the skip button can both cancel a pending play().
        if (disposed || !(error instanceof DOMException) || error.name === 'AbortError') return;
        if (error.name !== 'NotAllowedError') return setFailed(true);
        // Browsers may require a user gesture. Keep the first frame and
        // soundtrack together until the player chooses to start or mute.
        setBlocked(true);
      }
    }
    player.addEventListener('playing', monitor);
    void play();
    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      player.removeEventListener('playing', monitor);
      player.pause();
    };
  }, [ending, menu]);

  const prompt = ready || failed;
  function resume(silent = muted) {
    const player = video.current!;
    player.muted = silent;
    setBlocked(false);
    void player.play().catch(error => {
      if (error.name !== 'AbortError') setFailed(true);
    });
  }
  useEffect(() => {
    if (menu) return;
    function key(event: KeyboardEvent) {
      if (event.repeat || event.isComposing || event.metaKey || event.ctrlKey || event.altKey) return;
      if (!prompt && event.target instanceof HTMLButtonElement && ['Enter',' '].includes(event.key)) return;
      if (prompt) {
        event.preventDefault();
        proceed();
      } else if (!ending && event.key === 'Escape') {
        event.preventDefault();
        holdTitle();
      } else if (blocked) {
        event.preventDefault();
        resume();
      }
    }
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [prompt, menu, ending, proceed, blocked, muted]);

  return <main className="film" aria-label={ending ? '未竟之局' : '午夜 147'}>
    <video ref={video} src={ending ? endingUrl : introUrl} playsInline muted={muted}
      onError={() => setFailed(true)} onEnded={() => ending ? setReady(true) : holdTitle()} />
    {failed && !ending && <h1>MIDNIGHT 147</h1>}
    {ending && prompt && <Credits/>}
    {menu ? children : prompt ?
      <button className={'film-prompt' + (ending ? ' film-exit' : '')} onClick={proceed}>
        <span>{ending ? '按任意键退出' : '按任意键继续'}</span>
      </button> : blocked ?
      <button className="film-prompt" onClick={()=>resume()}><span>按任意键播放{ending ? '片尾' : '片头'}</span></button> : null}
    <div className={'film-tools'+(ending && prompt?' credits-tools':'')}>
      <button onClick={() => {
        toggle();
        if (blocked && !prompt && !menu) resume(!muted);
      }}>{muted ? '开启声音' : '静音'}</button>
      {!ending && !menu && !prompt && <button onClick={holdTitle}>跳过片头</button>}
    </div>
  </main>;
}

export function StartMenu({ start, replay }: { start: (save: Save) => void; replay:()=>void }) {
  const [saves] = useState(listSaves);
  const [choosing, setChoosing] = useState(false);
  const recent = saves[0];
  return <nav className="film-menu" aria-label="主菜单" onKeyDown={event => {
    if (event.key === 'Escape') setChoosing(false);
    if (!['ArrowUp','ArrowLeft','ArrowDown','ArrowRight'].includes(event.key)) return;
    const buttons = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('button:enabled')];
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const step = event.key === 'ArrowUp' || event.key === 'ArrowLeft' ? -1 : 1;
    event.preventDefault();
    buttons[(index + step + buttons.length) % buttons.length].focus();
  }}>
    {choosing ? <section className="film-saves">
      <header>选择存档<button onClick={() => setChoosing(false)}>返回</button></header>
      <button className="film-test-save" autoFocus={!recent} onClick={() => start(newFullClearSave())}>
        <b>新建全装备通关档</b>
        <span>◆ {fullClearSummary.coins.toLocaleString('zh-CN')} 金币</span>
        <small>{fullClearSummary.wins} 关全通 · {fullClearSummary.gear} 件装备 · 独立存档，保留原进度</small>
      </button>
      <div>{saves.map(({ id, saved, wallet, cleared }, i) =>
        <button autoFocus={i === 0} key={id} onClick={() => start(saves[i])}>
          <b>存档 {String(id).padStart(2, '0')}</b>
          <span>{cleared.has('ding') ? '已通关' : '胜场 ' + cleared.size + ' / ' + levels.length}　◆ {wallet.coins.toLocaleString('zh-CN')}</span>
          <small>{saved ? new Date(saved).toLocaleString('zh-CN', { hour12: false }) : '原有存档'}</small>
        </button>
      )}</div>
    </section> : <div className="film-choices">
      <button disabled={!recent} autoFocus={!!recent} onClick={() => start(recent)}>继续游戏</button>
      <button onClick={() => setChoosing(true)}>读取存档</button>
      <button autoFocus={!recent} onClick={() => start(newSave())}>新游戏</button>
      {saves.some(save=>save.cleared.has('ding')) && <button onClick={replay}>重看片尾</button>}
    </div>}
  </nav>;
}
