const archive = "https://archive.org/download/diskdriveambient/";
const tracks = [
  { title:"Blue Hour", mood:"저녁의 앰비언트", file:"DDA01.mp3", duration:144, colors:["#a9bde4","#d6b8d1","#f1d5c4"] },
  { title:"Soft Focus", mood:"따뜻한 로파이", file:"DDA02.mp3", duration:101, colors:["#edc6b7","#e8aaa2","#f2d9b5"] },
  { title:"Afterglow", mood:"고요한 드림 팝", file:"DDA03.mp3", duration:177, colors:["#c8bfe8","#9296c7","#edc8d6"] },
  { title:"Slow Morning", mood:"아침의 미니멀", file:"goals-dot-txt.mp3", duration:209, colors:["#b8d3c1","#83ad99","#e3d7aa"] }
].map((track,id)=>({...track,id,src:archive+track.file}));

const $ = selector => document.querySelector(selector);
const storageKeys = { saved:"sonora-saved", history:"sonora-history", stats:"sonora-stats", errors:"sonora-errors", settings:"sonora-settings" };
const state = {
  track:0, playing:false, repeat:"off", shuffle:false, liked:false, miniHidden:false,
  saved:readJSON(storageKeys.saved,[]), history:readJSON(storageKeys.history,[]),
  stats:readJSON(storageKeys.stats,{plays:0,seconds:0,shares:0}), errors:readJSON(storageKeys.errors,[]),
  settings:readJSON(storageKeys.settings,{volume:70,eq:"flat",crossfade:true}),
  context:null, master:null, low:null, mid:null, high:null, decks:[], active:0, fadeTimer:null
};

function readJSON(key,fallback) {
  try {
    const value=localStorage.getItem(key);
    return value===null?fallback:JSON.parse(value);
  } catch (error) {
    console.warn(`Could not read ${key}`,error);
    return fallback;
  }
}

function writeJSON(key,value) {
  try {
    localStorage.setItem(key,JSON.stringify(value));
    return true;
  } catch (error) {
    showToast("브라우저 저장 공간에 기록하지 못했습니다.");
    console.error(`Could not persist ${key}`,error);
    return false;
  }
}

function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds<0) return "0:00";
  return `${Math.floor(seconds/60)}:${String(Math.floor(seconds%60)).padStart(2,"0")}`;
}

function showToast(message) {
  const toast=$("#toast");
  toast.textContent=message;
  toast.classList.add("show");
  clearTimeout(showToast.timer);
  showToast.timer=setTimeout(()=>toast.classList.remove("show"),2400);
}

function recordError(message) {
  const entry={message:String(message).slice(0,240),time:new Date().toISOString()};
  state.errors=[entry,...state.errors].slice(0,30);
  writeJSON(storageKeys.errors,state.errors);
  renderErrors();
}

window.addEventListener("error",event=>recordError(event.message||"Unknown browser error"));
window.addEventListener("unhandledrejection",event=>recordError(event.reason?.message||event.reason||"Unhandled promise rejection"));

function renderErrors() {
  $("#errorCount").textContent=String(state.errors.length);
  $("#errorLog").innerHTML=state.errors.length
    ?state.errors.map(item=>`<li>${escapeHTML(item.message)} · ${new Date(item.time).toLocaleString()}</li>`).join("")
    :"<li>기록된 오류가 없습니다.</li>";
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g,char=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
}

function renderTrack(index) {
  const track=tracks[index];
  state.track=index;
  $("#trackTitle").textContent=track.title;
  $("#trackArtist").textContent=`John Oestmann · ${track.mood}`;
  $("#duration").textContent=formatTime(track.duration);
  $("#elapsed").textContent="0:00";
  $("#seekBar").value=0;
  $("#seekBar").setAttribute("aria-valuetext","0:00");
  $("#playerCover").style.background=`linear-gradient(145deg,${track.colors[0]},${track.colors[1]} 57%,${track.colors[2]})`;
  $(".cover-glow").style.background=`radial-gradient(circle at 35% 30%,#fff,${track.colors[2]}aa 30%,${track.colors[0]}55 66%,transparent 72%)`;
  $("#miniTitle").textContent=track.title;
  $("#miniDuration").textContent=formatTime(track.duration);
  $(".mini-cover").style.background=`linear-gradient(145deg,${track.colors[0]},${track.colors[1]} 57%,${track.colors[2]})`;
  $("#likeButton").textContent=state.saved.includes(index)?"♥":"♡";
  $("#likeButton").classList.toggle("liked",state.saved.includes(index));
  $("#saveTrackButton").textContent=state.saved.includes(index)?"✓ 저장된 믹스":"＋ 플레이리스트 저장";
  document.querySelectorAll(".mix-card").forEach((card,i)=>card.classList.toggle("selected",i===index));
  const url=new URL(location.href);
  if (url.searchParams.get("track")!==null) {
    url.searchParams.set("track",String(index+1));
    history.replaceState(null,"",url);
  }
}

function renderStats() {
  $("#playCount").textContent=String(state.stats.plays);
  $("#listenedTime").textContent=`${Math.floor(state.stats.seconds/60)}분`;
  $("#savedCount").textContent=String(state.saved.length);
  $("#insightSaved").textContent=String(state.saved.length);
}

function renderLibrary() {
  const saved=$("#savedTracks");
  const recent=$("#historyTracks");
  saved.innerHTML=state.saved.length?state.saved.map((id,position)=>{
    const track=tracks[id];
    return `<div class="library-track"><button class="track-play" type="button" data-play="${id}" aria-label="${track.title} 재생">▶</button><span class="track-label"><strong>${escapeHTML(track.title)}</strong><small>${escapeHTML(track.mood)}</small></span><span class="track-actions"><button type="button" data-up="${position}" aria-label="${track.title} 위로">↑</button><button type="button" data-down="${position}" aria-label="${track.title} 아래로">↓</button><button type="button" data-remove="${id}" aria-label="${track.title} 저장 해제">×</button></span></div>`;
  }).join(""):'<p class="empty-library">하트를 눌러 믹스를 플레이리스트에 저장해보세요.</p>';
  recent.innerHTML=state.history.length?state.history.map(entry=>{
    const track=tracks[entry.id];
    return `<div class="library-track"><button class="track-play" type="button" data-play="${entry.id}" aria-label="${track.title} 다시 재생">▶</button><span class="track-label"><strong>${escapeHTML(track.title)}</strong><small>${new Date(entry.time).toLocaleDateString()} · ${escapeHTML(track.mood)}</small></span><span class="track-actions"><button type="button" data-save="${entry.id}" aria-label="${track.title} 저장">${state.saved.includes(entry.id)?"♥":"♡"}</button></span></div>`;
  }).join(""):'<p class="empty-library">아직 재생한 믹스가 없습니다.</p>';
  renderStats();
}

function renderProgress() {
  const deck=state.decks[state.active];
  if (!deck) return;
  const track=tracks[state.track];
  const duration=Number.isFinite(deck.audio.duration)?deck.audio.duration:track.duration;
  const elapsed=deck.audio.currentTime||0;
  const percent=duration?Math.min(100,elapsed/duration*100):0;
  $("#elapsed").textContent=formatTime(elapsed);
  $("#duration").textContent=formatTime(duration);
  $("#seekBar").value=percent;
  $("#seekBar").setAttribute("aria-valuetext",formatTime(elapsed));
  $("#miniElapsed").textContent=formatTime(elapsed);
  $("#miniDuration").textContent=formatTime(duration);
  $("#miniSeek").value=percent;
}

function setPlayingUI(playing) {
  state.playing=playing;
  $("#playButton").textContent=playing?"Ⅱ":"▶";
  $("#playButton").setAttribute("aria-label",playing?"일시정지":"재생");
  $("#miniPlay").textContent=playing?"Ⅱ":"▶";
  $("#miniPlay").setAttribute("aria-label",playing?"일시정지":"재생");
  $(".player-glass").classList.toggle("playing",playing);
  $(".glass-disc").classList.toggle("playing",playing);
  $("#miniPlayer").hidden=!playing||state.miniHidden;
}

function recordPlay() {
  state.stats.plays+=1;
  writeJSON(storageKeys.stats,state.stats);
  state.history=[{id:state.track,time:new Date().toISOString()},...state.history.filter(item=>item.id!==state.track)].slice(0,12);
  writeJSON(storageKeys.history,state.history);
  renderLibrary();
}

function recordListeningSecond() {
  if (!state.playing) return;
  state.stats.seconds+=1;
  if (state.stats.seconds%10===0) writeJSON(storageKeys.stats,state.stats);
  if (state.stats.seconds%5===0) renderStats();
}

async function initializeAudio() {
  if (state.context) {
    if (state.context.state==="suspended") await state.context.resume();
    return;
  }
  const AudioContextClass=window.AudioContext||window.webkitAudioContext;
  if (!AudioContextClass) throw new Error("이 브라우저에서는 웹 오디오를 지원하지 않습니다.");
  state.context=new AudioContextClass();
  state.master=state.context.createGain();
  state.master.gain.value=state.settings.volume/100;
  state.low=state.context.createBiquadFilter();state.low.type="lowshelf";state.low.frequency.value=180;
  state.mid=state.context.createBiquadFilter();state.mid.type="peaking";state.mid.frequency.value=1200;state.mid.Q.value=.8;
  state.high=state.context.createBiquadFilter();state.high.type="highshelf";state.high.frequency.value=4500;
  state.low.connect(state.mid).connect(state.high).connect(state.master).connect(state.context.destination);
  state.decks=[0,1].map(()=>{
    const element=new Audio();
    element.crossOrigin="anonymous";
    element.preload="metadata";
    const source=state.context.createMediaElementSource(element);
    const gain=state.context.createGain();
    gain.gain.value=0;
    source.connect(gain).connect(state.low);
    const deck={audio:element,gain};
    element.addEventListener("timeupdate",renderProgress);
    element.addEventListener("durationchange",renderProgress);
    element.addEventListener("error",()=>recordError(`오디오 로드 실패: ${tracks[state.track].title}`));
    element.addEventListener("ended",()=>{if(state.decks[state.active]===deck)onTrackEnded();});
    return deck;
  });
  state.decks[0].gain.gain.value=1;
  applyEQ(state.settings.eq);
}

function applyEQ(preset) {
  state.settings.eq=preset;
  const values={flat:[0,0,0],warm:[3,0,-2],bright:[-2,1,4],bass:[6,0,-1]}[preset]||[0,0,0];
  if (state.low) state.low.gain.setTargetAtTime(values[0],state.context.currentTime,.08);
  if (state.mid) state.mid.gain.setTargetAtTime(values[1],state.context.currentTime,.08);
  if (state.high) state.high.gain.setTargetAtTime(values[2],state.context.currentTime,.08);
  writeJSON(storageKeys.settings,state.settings);
}

async function playCurrent() {
  try {
    await initializeAudio();
    let deck=state.decks[state.active];
    if (!deck.audio.src || !deck.audio.src.endsWith(tracks[state.track].file)) {
      deck.audio.src=tracks[state.track].src;
      deck.audio.load();
    }
    await deck.audio.play();
    setPlayingUI(true);
    recordPlay();
  } catch (error) {
    recordError(error.message||error);
    showToast("음원 재생을 시작하지 못했습니다. 네트워크 연결을 확인해주세요.");
    setPlayingUI(false);
  }
}

function pauseCurrent() {
  if (state.fadeTimer) clearTimeout(state.fadeTimer);
  state.decks.forEach(deck=>{
    deck.audio.pause();
    if (state.context) deck.gain.gain.setTargetAtTime(deck===state.decks[state.active]?1:0,state.context.currentTime,.04);
  });
  setPlayingUI(false);
}

async function selectTrack(index,autoplay=true) {
  const nextIndex=((index%tracks.length)+tracks.length)%tracks.length;
  const wasPlaying=state.playing;
  const shouldPlay=autoplay;
  if (state.fadeTimer) clearTimeout(state.fadeTimer);
  if (state.context) {
    const inactive=state.decks[1-state.active];
    inactive.audio.pause();
    inactive.gain.gain.setValueAtTime(0,state.context.currentTime);
  }
  renderTrack(nextIndex);
  if (!state.context) {
    if (shouldPlay) await playCurrent();
    else {
      setPlayingUI(false);
      renderLibrary();
    }
    return;
  }
  if (state.decks[state.active]?.audio.src===tracks[nextIndex].src) {
    if (shouldPlay) {
      state.decks[state.active].audio.currentTime=0;
      await playCurrent();
    }
    renderLibrary();
    return;
  }
  const oldDeck=state.decks[state.active];
  const nextDeckIndex=1-state.active;
  const nextDeck=state.decks[nextDeckIndex];
  nextDeck.audio.pause();
  nextDeck.audio.src=tracks[nextIndex].src;
  nextDeck.audio.load();
  try {
    if (shouldPlay) {
      const crossfade=wasPlaying&&state.settings.crossfade;
      const fadeDuration=crossfade?2.5:0;
      const now=state.context.currentTime;
      nextDeck.gain.gain.cancelScheduledValues(now);
      nextDeck.gain.gain.setValueAtTime(crossfade?0:1,now);
      if (crossfade) nextDeck.gain.gain.linearRampToValueAtTime(1,now+fadeDuration);
      await nextDeck.audio.play();
      if (crossfade) {
        oldDeck.gain.gain.cancelScheduledValues(now);
        oldDeck.gain.gain.setValueAtTime(oldDeck.gain.gain.value,now);
        oldDeck.gain.gain.linearRampToValueAtTime(0,now+fadeDuration);
        state.fadeTimer=setTimeout(()=>oldDeck.audio.pause(),fadeDuration*1000+100);
      } else {
        oldDeck.audio.pause();
        oldDeck.gain.gain.setValueAtTime(0,now);
      }
      state.active=nextDeckIndex;
      setPlayingUI(true);
      recordPlay();
    } else {
      oldDeck.audio.pause();
      oldDeck.gain.gain.setValueAtTime(0,state.context.currentTime);
      nextDeck.gain.gain.setValueAtTime(1,state.context.currentTime);
      state.active=nextDeckIndex;
      setPlayingUI(false);
    }
  } catch (error) {
    recordError(error.message||error);
    showToast("음원을 불러오지 못했습니다. 잠시 후 다시 시도해주세요.");
    oldDeck.audio.pause();
    setPlayingUI(false);
  }
  renderLibrary();
}

function onTrackEnded() {
  if (state.repeat==="one") {
    const deck=state.decks[state.active];
    deck.audio.currentTime=0;
    deck.audio.play().catch(error=>recordError(error.message||error));
  } else if (state.track<tracks.length-1||state.repeat==="all") {
    const next=state.shuffle?randomTrack():state.track+1;
    selectTrack(next,true);
  } else {
    pauseCurrent();
    state.decks[state.active].audio.currentTime=0;
    renderProgress();
  }
}

function randomTrack() {
  return (state.track+1+Math.floor(Math.random()*(tracks.length-1)))%tracks.length;
}

function toggleSaved(index=state.track) {
  if (state.saved.includes(index)) state.saved=state.saved.filter(id=>id!==index);
  else state.saved=[...state.saved,index];
  writeJSON(storageKeys.saved,state.saved);
  renderTrack(state.track);
  renderLibrary();
}

async function shareCurrent() {
  const track=tracks[state.track];
  const url=new URL(location.href);
  url.searchParams.set("track",String(track.id+1));
  const payload={title:`${track.title} — SONORA`,text:`SONORA에서 ${track.title} 믹스를 들어보세요.`,url:url.href};
  try {
    if (navigator.share) await navigator.share(payload);
    else if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(payload.url);
      showToast("현재 믹스 링크를 복사했습니다.");
    } else {
      window.prompt("믹스 링크를 복사하세요",payload.url);
    }
    state.stats.shares+=1;
    writeJSON(storageKeys.stats,state.stats);
  } catch (error) {
    if (error.name!=="AbortError") {
      recordError(error.message||error);
      showToast("링크 공유를 완료하지 못했습니다.");
    }
  }
}

function moveSaved(position,delta) {
  const target=position+delta;
  if (target<0||target>=state.saved.length) return;
  [state.saved[position],state.saved[target]]=[state.saved[target],state.saved[position]];
  writeJSON(storageKeys.saved,state.saved);
  renderLibrary();
}

function bindLibraryActions() {
  $("#savedTracks").addEventListener("click",event=>{
    const play=event.target.closest("[data-play]");
    const remove=event.target.closest("[data-remove]");
    const up=event.target.closest("[data-up]");
    const down=event.target.closest("[data-down]");
    if (play) selectTrack(Number(play.dataset.play),true);
    if (remove) toggleSaved(Number(remove.dataset.remove));
    if (up) moveSaved(Number(up.dataset.up),-1);
    if (down) moveSaved(Number(down.dataset.down),1);
  });
  $("#historyTracks").addEventListener("click",event=>{
    const play=event.target.closest("[data-play]");
    const save=event.target.closest("[data-save]");
    if (play) selectTrack(Number(play.dataset.play),true);
    if (save) toggleSaved(Number(save.dataset.save));
  });
}

$("#playButton").addEventListener("click",()=>state.playing?pauseCurrent():playCurrent());
$("#miniPlay").addEventListener("click",()=>state.playing?pauseCurrent():playCurrent());
$("#nextButton").addEventListener("click",()=>selectTrack(state.shuffle?randomTrack():state.track+1,true));
$("#miniNext").addEventListener("click",()=>selectTrack(state.shuffle?randomTrack():state.track+1,true));
$("#previousButton").addEventListener("click",()=>selectTrack(state.track-1,true));
$("#miniPrevious").addEventListener("click",()=>selectTrack(state.track-1,true));
$("#shuffleButton").addEventListener("click",event=>{
  state.shuffle=!state.shuffle;
  event.currentTarget.classList.toggle("active",state.shuffle);
  event.currentTarget.setAttribute("aria-pressed",String(state.shuffle));
  showToast(state.shuffle?"셔플 재생을 켰습니다.":"셔플 재생을 껐습니다.");
});
$("#repeatButton").addEventListener("click",event=>{
  state.repeat=state.repeat==="off"?"all":state.repeat==="all"?"one":"off";
  event.currentTarget.textContent=state.repeat==="one"?"↻¹":"↻";
  event.currentTarget.setAttribute("aria-label",`반복 ${state.repeat==="off"?"끔":state.repeat==="all"?"전체":"한 곡"}`);
  event.currentTarget.setAttribute("aria-pressed",String(state.repeat!=="off"));
  event.currentTarget.title=`반복 ${state.repeat==="off"?"끔":state.repeat==="all"?"전체":"한 곡"}`;
});
$("#likeButton").addEventListener("click",()=>toggleSaved());
$("#saveTrackButton").addEventListener("click",()=>toggleSaved());
document.querySelectorAll(".mix-card").forEach(card=>card.addEventListener("click",()=>selectTrack(Number(card.dataset.track),true)));
$("#shareButton").addEventListener("click",shareCurrent);
$("#playerShareButton").addEventListener("click",shareCurrent);

function seekTo(value) {
  const deck=state.decks[state.active];
  if (!deck) return;
  const duration=Number.isFinite(deck.audio.duration)?deck.audio.duration:tracks[state.track].duration;
  if (deck.audio.readyState>0) deck.audio.currentTime=duration*Number(value)/100;
}
$("#seekBar").addEventListener("input",event=>{
  const seconds=tracks[state.track].duration*Number(event.currentTarget.value)/100;
  $("#elapsed").textContent=formatTime(seconds);
  $("#seekBar").setAttribute("aria-valuetext",formatTime(seconds));
});
$("#seekBar").addEventListener("change",event=>seekTo(event.currentTarget.value));
$("#miniSeek").addEventListener("input",event=>seekTo(event.currentTarget.value));

$("#volumeSlider").value=state.settings.volume;
$("#volumeSlider").addEventListener("input",event=>{
  state.settings.volume=Number(event.currentTarget.value);
  if (state.master&&state.context) state.master.gain.setTargetAtTime(state.settings.volume/100,state.context.currentTime,.06);
  writeJSON(storageKeys.settings,state.settings);
});
$("#eqPreset").value=state.settings.eq;
$("#eqPreset").addEventListener("change",event=>{
  if (!state.context) {
    showToast("재생을 시작하면 EQ 설정을 적용합니다.");
    state.settings.eq=event.currentTarget.value;
    writeJSON(storageKeys.settings,state.settings);
    return;
  }
  applyEQ(event.currentTarget.value);
});
$("#crossfadeToggle").checked=state.settings.crossfade;
$("#crossfadeToggle").addEventListener("change",event=>{
  state.settings.crossfade=event.currentTarget.checked;
  writeJSON(storageKeys.settings,state.settings);
});
$("#miniClose").addEventListener("click",()=>{
  state.miniHidden=true;
  $("#miniPlayer").hidden=true;
});
$("#clearHistory").addEventListener("click",()=>{
  state.history=[];
  writeJSON(storageKeys.history,state.history);
  renderLibrary();
});
$("#clearErrors").addEventListener("click",()=>{
  state.errors=[];
  writeJSON(storageKeys.errors,state.errors);
  renderErrors();
});

$("#profileButton").addEventListener("click",()=>{
  $("#library").scrollIntoView({behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"});
});

let lastHistorySync=0;
setInterval(()=>{
  if (!state.playing) return;
  recordListeningSecond();
  renderProgress();
  $("#miniPlayer").hidden=state.miniHidden;
  const now=Date.now();
  if (now-lastHistorySync>15000) {
    writeJSON(storageKeys.stats,state.stats);
    lastHistorySync=now;
  }
},1000);

document.addEventListener("keydown",event=>{
  const target=event.target;
  const typing=target instanceof HTMLElement&&(target.isContentEditable||["INPUT","TEXTAREA","SELECT","BUTTON","A"].includes(target.tagName));
  if (typing) return;
  if (event.code==="Space") {
    event.preventDefault();
    state.playing?pauseCurrent():playCurrent();
  } else if (event.key==="ArrowRight") selectTrack(state.track+1,true);
  else if (event.key==="ArrowLeft") selectTrack(state.track-1,true);
});

bindLibraryActions();
renderStats();
renderLibrary();
renderErrors();
const sharedTrack=Number(new URLSearchParams(location.search).get("track"));
renderTrack(Number.isInteger(sharedTrack)&&sharedTrack>=1&&sharedTrack<=tracks.length?sharedTrack-1:0);
const initialVolume=$("#volumeSlider").value;
if (state.settings.volume!==Number(initialVolume)) $("#volumeSlider").value=state.settings.volume;
