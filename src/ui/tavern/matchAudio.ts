import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { soundManager } from '../../audio/soundManager';
import type { StageOne } from '../../core/stageOne';

// Original event IDs, variant 01 from 午夜147_音效与配乐. The three lines use VOICE_MANIFEST.
const levels = {
  'ui.page': .87, 'reward.card.flip': .98, 'reward.deal': .92,
  'battle.hit.medium': .73, 'battle.hit.heavy': .69,
  'battle.hurt.soft': .72, 'battle.hurt.heavy': .69, 'battle.shield.block': .65,
  'shield.gain': .58, 'chalk.consume': .73, 'skill.q': .6, 'replay.undo': .65,
  'turn.opponent': .42, 'decider.layout': .55, 'chapter.open1': .48,
  'result.win.brief': .44, 'result.loss.brief': .46,
  mark_williams_pre_match: .98, mark_williams_win: .98, mark_williams_loss: .98,
};
type Cue = keyof typeof levels;
type Track = Cue | 'music.rain' | 'amb.rain';
const urls = import.meta.glob<string>('./matchSounds/*.{wav,ogg}', {
  eager:true, query:'?url', import:'default',
});
export type PlayCue = (cue:Cue, rate?:number, ended?:()=>void)=>()=>void;

function createMix(ctx:AudioContext) {
  const master = ctx.createGain();
  const music = ctx.createGain();
  const rain = ctx.createGain();
  music.connect(master);
  rain.connect(master);
  master.connect(ctx.destination);
  const requests = new AbortController();
  const {signal} = requests;
  const buffers = new Map<Track,Promise<AudioBuffer | null>>();
  function load(id:Track) {
    if (!buffers.has(id)) {
      const ext = id==='music.rain' || id==='amb.rain' ? '.ogg' : '.wav';
      const url = urls['./matchSounds/'+id+ext];
      buffers.set(id,fetch(url,{signal}).then(r=>r.arrayBuffer())
        .then(data=>ctx.decodeAudioData(data)).catch(()=>null));
    }
    return buffers.get(id)!;
  }

  // A skipped scene may still be fetching. Cancel both pending and playing cues.
  function start(id:Track, bus:GainNode, loop:boolean, rate=1, ended?:()=>void) {
    let cancelled = false;
    let source:AudioBufferSourceNode | undefined;
    void load(id).then(buffer=>{
      if (!buffer || signal.aborted || cancelled) return;
      source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = loop;
      source.playbackRate.value = rate;
      source.connect(bus);
      if (ended) source.onended = ended;
      source.start();
    });
    return ()=>{
      cancelled = true;
      if (source) {
        source.onended = null;
        source.stop();
      }
    };
  }

  const play:PlayCue = (cue,rate,ended)=>{
    const gain = ctx.createGain();
    gain.gain.value = levels[cue];
    gain.connect(master);
    return start(cue,gain,false,rate,ended);
  };
  music.gain.value = rain.gain.value = 0;
  void load('mark_williams_pre_match');
  start('amb.rain',rain,true);
  start('music.rain',music,true);
  // Decode once per match so even the first card's impact lands on the same frame.
  for (const id of Object.keys(levels)) void load(id as Cue);

  let paused = false;
  const resume = ()=>{
    if (!paused && ctx.state==='suspended') void ctx.resume().catch(()=>{});
  };
  window.addEventListener('pointerdown',resume,{signal});
  window.addEventListener('keydown',resume,{signal});
  return {
    play,
    mix(quiet:boolean,aiming:boolean,muted:boolean,pause:boolean) {
      paused = pause;
      master.gain.setTargetAtTime(muted?0:1,ctx.currentTime,.012);
      music.gain.setTargetAtTime(quiet ? .085 : aiming ? .125 : .19,ctx.currentTime,.14);
      rain.gain.setTargetAtTime(quiet ? .42 : aiming ? .3 : .63,ctx.currentTime,.16);
      if (paused) void ctx.suspend().catch(()=>{});
      else resume();
    },
    dispose() {
      requests.abort();
      void ctx.close().catch(()=>{});
    },
  };
}

const muteKey = 'midnight147.firstMatch.muted';
export function useMatchAudio(phase:StageOne['phase'], scene:boolean, paused:boolean) {
  const mixer = useRef<ReturnType<typeof createMix> | null>(null);
  const [muted,setMuted] = useState(()=>{
    try { return localStorage.getItem(muteKey)==='1' || soundManager.isMuted(); }
    catch { return soundManager.isMuted(); }
  });
  const reward = phase==='won' && !scene;
  useLayoutEffect(()=>{
    if (reward) return;
    const previous = soundManager.isMuted();
    try { mixer.current = createMix(new AudioContext()); }
    catch { /* Captions and timed transitions also work without Web Audio. */ }
    return ()=>{
      soundManager.setMuted(previous);
      mixer.current?.dispose();
      mixer.current = null;
    };
  },[reward]);
  useEffect(()=>{
    if (reward) return;
    soundManager.setMuted(muted || paused);
    mixer.current?.mix(scene,phase==='finish' || phase==='opening',muted,paused);
  },[phase,scene,muted,paused,reward]);
  const play = useCallback<PlayCue>((...args)=>mixer.current?.play(...args) ?? (()=>{}),[]);
  function toggle() {
    setMuted(!muted);
    try { localStorage.setItem(muteKey,muted?'0':'1'); } catch { /* Session only. */ }
  }
  return {muted,toggle,play};
}
