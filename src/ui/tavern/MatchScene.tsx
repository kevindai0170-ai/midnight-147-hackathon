import { useEffect, type CSSProperties } from 'react';
import type { PlayCue } from './matchAudio';
import './matchScene.css';

// File suffixes are the speaker's result. The scene key is the player's result.
const scenes = {
  opening: {
    title:'雨夜街厅', sting:'chapter.open1', voice:'mark_williams_pre_match', ms:2911,
    zh:'什么球我都能打进，什么球我也都能打丢。',
    en:'I can pot anything, but I can miss anything.',
  },
  won: {
    title:'本局获胜', sting:'result.win.brief', voice:'mark_williams_loss', ms:2021,
    zh:'好吧，我认输。', en:'Okay, I throw in the towel.',
  },
  lost: {
    title:'本局惜败', sting:'result.loss.brief', voice:'mark_williams_win', ms:4861,
    zh:'我没什么特别擅长的。最大的长处，就是每次都全力以赴。',
    en:"I'm not really special at anything, my biggest strength is that I go all in.",
  },
} as const;
export type Scene = keyof typeof scenes;
const lead = 480;
const tail = 460;

export function MatchScene({scene,play,done}:{scene:Scene;play:PlayCue;done:()=>void}) {
  const line = scenes[scene];
  const duration = lead+line.ms+tail;
  useEffect(()=>{
    const stopSting = play(line.sting);
    let stopLine:(()=>void) | undefined;
    // Preserve reading time if audio is unavailable. Slow loads cannot block the match.
    let timer = window.setTimeout(done,duration+650);
    const start = window.setTimeout(()=>{
      stopLine = play(line.voice,1,()=>{
        window.clearTimeout(timer);
        timer = window.setTimeout(done,tail);
      });
    },lead);
    return ()=>{
      window.clearTimeout(timer);
      window.clearTimeout(start);
      stopSting();
      stopLine?.();
    };
  },[line,play,done,duration]);

  return <div className="match-scene" data-scene={scene} style={{'--duration':duration+'ms'} as CSSProperties}>
    <div className="pane-rain" aria-hidden="true"/>
    <div className="lamp-glow" aria-hidden="true"/>
    <div className="scene-title">
      <div>第 一 关</div>
      <h1>{line.title}</h1>
    </div>
    <div className="scene-subtitles" role="status">
      <div><b>马克·威廉姆斯</b></div>
      <p>{line.zh}</p>
      <p lang="en">{line.en}</p>
    </div>
    <button type="button" className="skip-scene" aria-label="跳过过场" onClick={done}>
      <kbd>空格</kbd>　跳过 <span>▸▸</span>
    </button>
    <div className="scene-time" aria-hidden="true"/>
  </div>;
}
