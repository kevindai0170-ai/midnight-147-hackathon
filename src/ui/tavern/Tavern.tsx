import { useCallback, useEffect, useRef, useState } from 'react';
import { loadWallet, storageKey } from '../../core/tavernShop';
import { Shop, type SlotPicker } from './Equipment';
import { ClubRoom, type RoomTab } from './ClubRoom';
import { Battle } from './Battle';
import { Match, loadProgress } from './Match';
import { progressKey } from './levels';
import { FirstMatch } from './FirstMatch';
import { startScene } from './scene';
import type { Player } from './sprites';
import { entrance, height, width, type Resident } from './world';
import './tavern.css';
import './landscape.css';

type Screen = RoomTab | 'locker-shop' | 'battle' | 'hall' | 'shop' | 'match' | 'williams' | Resident;

export function Tavern() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const player = useRef<Player>({ ...entrance, facing: 'right', stride: 0 });
  const [near, setNear] = useState<Resident>();
  const [screen, setScreen] = useState<Screen>('hall');
  const visits = useRef(new Map<Resident, number>());
  const [line, setLine] = useState('');
  const talk = useCallback((npc: Resident) => {
    const index = visits.current.get(npc) ?? 0;
    setLine(npc.lines[index]);
    visits.current.set(npc, (index + 1) % npc.lines.length);
    setScreen(npc);
  }, []);
  const [wallet, setWallet] = useState(loadWallet);
  const [cleared, setCleared] = useState(loadProgress);
  function winFirstMatch() {
    const next = new Set([...cleared, ...loadProgress(), 'williams']);
    setCleared(next);
    try { localStorage.setItem(progressKey, JSON.stringify([...next])); }
    catch { setTemporary(true); }
  }
  const [slot,setSlot] = useState<SlotPicker['slot']>('tip');
  const [temporary, setTemporary] = useState(false);
  const hall = screen === 'hall';
  const speaker = typeof screen === 'object' ? screen : undefined;

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(wallet));
    } catch {
      setTemporary(true);
    }
  }, [wallet]);

  useEffect(() => {
    if (hall && canvas.current) return startScene(canvas.current, player.current, setNear, talk);
  }, [hall, talk]);

  useEffect(() => {
    function key(event: KeyboardEvent) {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      if (screen==='williams' || document.querySelector('dialog[open]')) return;
      if (event.code === 'Escape') setScreen(screen === 'locker-shop' ? 'locker' : 'hall');
      if (screen === 'hall' && event.code === 'KeyB') setScreen('locker');
      if (screen === 'hall' && event.code === 'KeyC') setScreen('book');
      if (speaker && event.code === 'KeyE') {
        event.preventDefault();
        setScreen(speaker.destination ?? 'hall');
      }
    }
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [screen, speaker]);

  const leave = () => setScreen('hall');
  return (
    <main className="night">
      {screen === 'book' || screen === 'locker' ? (
        <ClubRoom slot={slot} setSlot={setSlot} wallet={wallet} update={setWallet} leave={leave} temporary={temporary} tab={screen}
          switchTab={setScreen} battle={() => setScreen('battle')} shop={() => setScreen('locker-shop')} />
      ) : screen === 'battle' ? (
        <Battle wallet={wallet} update={setWallet} leave={leave} temporary={temporary} shop={() => setScreen('shop')} />
      ) : screen === 'match' ? (
        <Match leave={leave} cleared={cleared} challenge={()=>setScreen('williams')} />
      ) : screen === 'williams' ? (
        <FirstMatch wallet={wallet} update={setWallet} temporary={temporary}
          leave={()=>setScreen('match')} win={winFirstMatch} />
      ) : (
        <div className="night-frame">
          <div className="night-room">
            <canvas ref={canvas} width={width} height={height} aria-label="北谢菲尔德酒馆大厅，W A D S 分别向上、左、右、下移动，靠近后按 E 对话，也可直接点选人物" />
            {hall && near && <button className="night-prompt" onClick={() => talk(near)}
              aria-label={'与 ' + near.name + ' 对话'}
              style={{ left: (near.x / width * 100) + '%', top: ((near.y - (near.destination ? 119 : 151)) / height * 100) + '%' }}>
              E
            </button>}
          </div>
          <section className="night-bar" aria-label="大厅状态">
            <h1>午夜 <b>147</b> <small>北谢菲尔德</small></h1>
            <div className="night-help" aria-live="polite">
              <span><kbd>W</kbd> <kbd>A</kbd> <kbd>D</kbd> <kbd>S</kbd> 移动</span>
              <span><kbd>E</kbd> {near ? '与 ' + near.name + ' 对话' : '靠近交谈'}</span>
              <span className="night-touch">点地面移动 · 点人物交谈</span>
            </div>
            {hall && <nav aria-label="备战" className="hall-tools">
              <button onClick={() => setScreen('locker')}><kbd>B</kbd> 装备</button>
              <button onClick={() => setScreen('book')}><kbd>C</kbd> 牌册</button>
            </nav>}
            <div className="night-wallet"><time>23:00</time> <span aria-label="金币">◆ {String(wallet.coins).padStart(3, '0')}</span></div>
          </section>
          {speaker && <div className={'night-shade speech ' + (speaker.y > 625 ? 'above' : '')}>
            <section role="dialog" aria-modal="true" aria-label={speaker.name} className="night-panel">
              <h2><span lang="en">{speaker.name}</span> <small>· {speaker.role}</small></h2>
              <p>{line}</p>
              <footer>
                {speaker.destination
                  ? <button onClick={leave}>先逛逛 <kbd aria-hidden="true">Esc</kbd></button>
                  : <button onClick={() => talk(speaker)}>再聊聊</button>}
                <button className="primary" autoFocus onClick={() => setScreen(speaker.destination ?? 'hall')}>
                  {speaker.destination === 'match' ? '来一杯' : speaker.destination === 'shop' ? '进入商店' : '结束交谈'} <kbd aria-hidden="true">E</kbd>
                </button>
              </footer>
            </section>
          </div>}
          {(screen === 'shop' || screen === 'locker-shop') &&
            <Shop slot={slot} setSlot={setSlot} wallet={wallet} update={setWallet} leave={leave} temporary={temporary}
              locker={() => setScreen('locker')} />}
        </div>
      )}
    </main>
  );
}
