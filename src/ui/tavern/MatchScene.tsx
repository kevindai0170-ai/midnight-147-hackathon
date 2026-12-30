import './stars.css';
import { useEffect, type CSSProperties } from 'react';
import type { PlayCue } from './matchAudio';
import './matchScene.css';

// File suffixes are the speaker's result. The scene key is the player's result.
const fireScenes = {
  opening:{title:'流火',sting:'chapter.open1',voice:'ronnie_osullivan_pre_match',ms:2902,
    zh:'我想赢，还要赢得漂亮。',en:'I want to win, but I want to win with style.'},
  won:{title:'左印点亮',sting:'result.win.brief',voice:'ronnie_osullivan_loss',ms:3402,
    zh:'别再让物质困住你……自由。',en:"Don't let material things trap you anymore... freedom."},
  lost:{title:'半决赛惜败',sting:'result.loss.brief',voice:'ronnie_osullivan_win',ms:3302,
    zh:'我想，没有人能打破我的三大赛冠军纪录。',en:"I don't think anyone alive can break my Triple Crown tally."},
} as const;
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
const higginsScenes = {
  opening:{title:'巫师回廊',sting:'chapter.open1',voice:'john_higgins_pre_match',ms:3246,
    zh:'希望我能打好。没打好，也没关系。',en:"I hope I play well, but if I don't, that's okay too."},
  won:{title:'走出回廊',sting:'result.win.brief',voice:'john_higgins_loss',ms:3456,
    zh:'我心里清楚，这场球我不配赢。',en:"I didn't deserve to win that match, I knew that inside."},
  lost:{title:'本局惜败',sting:'result.loss.brief',voice:'john_higgins_win',ms:2746,
    zh:'其实我的水平一直都在。',en:'My level has actually been there all along.'},
} as const;
const trumpScenes = {
  opening:{title:'狂想爆破',sting:'chapter.open1',voice:'judd_trump_pre_match',ms:3206,
    zh:'我更喜欢你这个年纪的自己。那时我可没这么紧张。',en:"I prefer myself at your age — I wasn't that nervous."},
  won:{title:'本局获胜',sting:'result.win.brief',voice:'judd_trump_loss',ms:3471,
    zh:'皮头是我自己选的，活该，我认了。',en:'I chose the tip myself, serves me right, I accept it.'},
  lost:{title:'本局惜败',sting:'result.loss.brief',voice:'judd_trump_win',ms:3716,
    zh:'我还在巅峰，没有哪个球手能让我害怕。',en:"I'm still in my prime, I don't feel there's any player who scares me."},
} as const;

const dawnScenes = {
  opening:{title:'破晓连击',sting:'chapter.open1',voice:'wu_yize_pre_match',ms:3136,
    zh:'当你真的认定它的时候，就去做。',en:'02:00　·　天亮前，用连续进攻轰穿这片黑夜！'},
  won:{title:'本局获胜',sting:'result.win.brief',voice:'wu_yize_loss',ms:4431,
    zh:'斯诺克本来就是项安静、需要沉淀的运动。',en:'破晓　·　吴宜泽'},
  lost:{title:'本局惜败',sting:'result.loss.brief',voice:'wu_yize_win',ms:4046,
    zh:'这些冒险让我输过很多比赛，也赢过很多比赛。',en:'破晓　·　吴宜泽'},
} as const;

const zhaoScenes = {
  opening:{title:'轻羽连势',sting:'chapter.open1',voice:'zhao_xintong_pre_match',ms:1986,
    zh:'我想赢，但也不怕输。',en:'00:50　·　轻羽'},
  won:{title:'本局获胜',sting:'result.win.brief',voice:'zhao_xintong_loss',ms:2751,
    zh:'这一球打不进，下一球总会进。',en:'特鲁姆普　·　吴宜泽　·　希金斯'},
  lost:{title:'本局惜败',sting:'result.loss.brief',voice:'zhao_xintong_win',ms:3681,
    zh:'没什么秘诀，我只是享受在球场上的每一分钟。',en:'轻羽　·　赵心童'},
} as const;
const selbyScenes = {
  opening:{title:'守夜',sting:'chapter.open1',voice:'mark_selby_pre_match',ms:5011,
    zh:'斯诺克，顾名思义，就该把做障碍球的精髓展现出来。',en:'Snooker, by its very name, should better embody the true essence of snookers.'},
  won:{title:'右印点亮',sting:'result.win.brief',voice:'mark_selby_loss',ms:1311,
    zh:'他可真没把我放在眼里！',en:"He's disrespecting me!"},
  lost:{title:'守夜惜败',sting:'result.loss.brief',voice:'mark_selby_win',ms:1661,
    zh:'我只是要确保自己赢球。',en:"I'm just making sure I win."},
} as const;
export type Scene = keyof typeof scenes;
const lead = 480;
const tail = 460;

const starScenes = {
  opening:{title:'星河织局',sting:'chapter.open1',voice:'ding_junhui_pre_match',ms:2471,
    zh:'只要球桌还在，我就还在。',en:'04:30　·　雨渐渐小了，顶楼只剩一盏灯。'},
  won:{title:'晨光破晓',sting:'result.win.brief',voice:'ding_junhui_loss',ms:3611,
    zh:'没有人能够永远赢，但我可以永远不放弃。',en:'05:00　·　午夜 147，达成。'},
  lost:{title:'天亮之前',sting:'result.loss.brief',voice:'ding_junhui_win',ms:2771,
    zh:'我还是一个正在进行时的运动员。',en:'雨还没停。再来一局吧。'},
} as const;

export function MatchScene({stars,watch,fire,dawn,corridor,scene,play,done,wild,feather}:{stars:boolean;watch:boolean;fire:boolean;dawn:boolean;corridor:boolean;wild:boolean;feather:boolean;scene:Scene;play:PlayCue;done:()=>void}) {
  const line = (stars?starScenes:watch?selbyScenes:fire?fireScenes:corridor?higginsScenes:dawn?dawnScenes:wild?trumpScenes:feather?zhaoScenes:scenes)[scene];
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

  return <div className="match-scene" data-stars={stars} data-scene={scene} style={{'--duration':duration+'ms'} as CSSProperties}>
    <div className="pane-rain" aria-hidden="true"/>
    <div className="lamp-glow" aria-hidden="true"/>
    <div className="scene-title">
      <div>{stars?'第 八 关':watch?'第 七 关':fire?'第 六 关':corridor?'第 五 关':dawn?'第 四 关':wild?'第 三 关':feather?'第 二 关':'第 一 关'}</div>
      <h1>{line.title}</h1>
    </div>
    <div className="scene-subtitles" role="status">
      <div><b>{stars?'丁俊晖':watch?'马克·塞尔比':fire?'罗尼·奥沙利文':corridor?'约翰·希金斯':dawn?'吴宜泽':wild?'贾德·特鲁姆普':feather?'赵心童':'马克·威廉姆斯'}</b></div>
      <p>{line.zh}</p>
      <p lang={stars||dawn||feather?'zh':'en'}>{line.en}</p>
    </div>
    <button type="button" className="skip-scene" aria-label="跳过过场" onClick={done}>
      <kbd>空格</kbd>　跳过 <span>▸▸</span>
    </button>
    <div className="scene-time" aria-hidden="true"/>
  </div>;
}
