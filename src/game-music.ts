import {LOBBY_TRACK} from './start-timing';
export type MusicMode='writing'|'results'|'lobby'|'fanfare';
export const MUSIC_TRACKS={
  lobby:{url:LOBBY_TRACK,volume:.12},
  fanfare:{url:'/music/brass-winner.mp3',volume:.24},
  writing:{url:LOBBY_TRACK,volume:.075},
  results:{url:'/music/question-mark-results.mp3',volume:.14},
} as const;
type Voice={source:AudioBufferSourceNode;gain:GainNode;mode:MusicMode};

// Decoded loops are reused between rounds. A generation token prevents a slow
// download from starting yesterday's phase after the game has moved on.
export class GameMusic {
  private buffers=new Map<string,Promise<AudioBuffer>>();
  private requests=new Set<AbortController>();
  private voice:Voice|null=null;
  private desired:MusicMode|null=null;
  private generation=0;
  private disposed=false;
  private duck=1;
  setDuck(active:boolean){this.duck=active?.25:1;if(this.voice){const g=this.voice.gain.gain,t=this.audio.currentTime;g.cancelScheduledValues(t);g.setTargetAtTime(MUSIC_TRACKS[this.voice.mode].volume*this.duck,t,.09);}}
  constructor(private audio:AudioContext,private onError:()=>void){}
  setMode(mode:MusicMode|null) {
    if(this.disposed || this.desired===mode)return;
    this.desired=mode;
    const generation=++this.generation;
    this.fadeOut(.45);
    if(!mode)return;
    void this.load(mode).then(buffer=>{
      if(this.disposed || generation!==this.generation || this.audio.state!=='running')return;
      const source=this.audio.createBufferSource(),gain=this.audio.createGain();
      gain.gain.value=0;
      source.buffer=buffer;source.loop=mode!=='fanfare';source.loopStart=0;source.loopEnd=buffer.duration;
      const start=this.audio.currentTime+.02;
      gain.gain.setValueAtTime(0,start);
      gain.gain.linearRampToValueAtTime(MUSIC_TRACKS[mode].volume*this.duck,start+(mode==='fanfare'?.12:mode==='writing'?1.8:1.4));
      source.connect(gain);gain.connect(this.audio.destination);
      const voice={source,gain,mode};this.voice=voice;
      source.onended=()=>{source.disconnect();gain.disconnect();if(this.voice===voice){this.voice=null;if(mode==='fanfare')this.desired=null;}};
      source.start(start);
    }).catch(()=>{
      if(!this.disposed && generation===this.generation){this.desired=null;this.onError();}
    });
  }
  playFanfare(){this.setMode('fanfare');}
  private load(mode:MusicMode) {
    const cached=this.buffers.get(MUSIC_TRACKS[mode].url);if(cached)return cached;
    const controller=new AbortController();this.requests.add(controller);
    const pending=fetch(MUSIC_TRACKS[mode].url,{signal:controller.signal})
      .then(response=>{if(!response.ok)throw new Error('Music unavailable');return response.arrayBuffer();})
      .then(bytes=>this.audio.decodeAudioData(bytes))
      .catch(error=>{this.buffers.delete(MUSIC_TRACKS[mode].url);throw error;})
      .finally(()=>this.requests.delete(controller));
    this.buffers.set(MUSIC_TRACKS[mode].url,pending);return pending;
  }
  private fadeOut(seconds:number) {
    const voice=this.voice;if(!voice)return;this.voice=null;
    const time=this.audio.currentTime;
    // cancelAndHold preserves the current level even during the fade-in.
    if(typeof voice.gain.gain.cancelAndHoldAtTime==='function')voice.gain.gain.cancelAndHoldAtTime(time);
    else {const value=voice.gain.gain.value;voice.gain.gain.cancelScheduledValues(time);voice.gain.gain.setValueAtTime(value,time);}
    voice.gain.gain.linearRampToValueAtTime(0,time+seconds);
    try{voice.source.stop(time+seconds+.02);}catch{}
  }
  dispose(){this.disposed=true;this.generation++;this.desired=null;for(const request of this.requests)request.abort();this.requests.clear();this.fadeOut(0);this.buffers.clear();}
}
