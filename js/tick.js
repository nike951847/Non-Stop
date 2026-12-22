/* Non-stop · ticking */
/* ---------- ticking ---------- */
let lastTick=now();
/* idle guard on the feedback screen: with no sign of life a line slowly grows over the action bar; when it is full, focus drops.
   Any scroll, key, touch or mouse move clears it. At most IDLE_MAX times per screen, so one long absence does not eat the whole score. */
const IDLE_COST=4, IDLE_MAX=3;
// time allowed without moving: enough to read what is on the screen, 30 to 60 seconds
const idleLimit=els=>clamp(15+[...els].reduce((s,e)=>s+e.textContent.length,0)/8,30,60)*1000;
const IDLE_MSG={'':'',ask:'還在看嗎?動一下就好。',near:'再不動會扣專注度。',hit:`太久沒動,專注度 −${IDLE_COST}。`};
const alive=e=>{if(T?.kind==='fb'&&!(e.type==='pointermove'&&!e.movementX&&!e.movementY))T.last=now()};
['pointermove','pointerdown','keydown','wheel','touchmove','input','scroll'].forEach(ev=>document.addEventListener(ev,alive,{passive:true,capture:true}));
function idleTick(t){
  if(S.phase!=='fb')return;
  if(chatCtl||apCtl)T.last=t;   // waiting for Claude is not idling
  const r=(t-T.last)/T.lim,full=T.n>=IDLE_MAX;
  $('#il')?.style.setProperty('--p',(full?0:clamp((r-.4)/.6,0,1)).toFixed(4));
  if(r>=1&&!full){T.n++;S.idle=(S.idle||0)+1;T.last=t;T.hit=t;save()}
  const st=T.hit&&(t-T.hit<4000||T.n>=IDLE_MAX&&T.last<=T.hit)?'hit':T.n>=IDLE_MAX?'':r>=.8?'near':r>=.4?'ask':'';
  if(st!==T.st){T.st=st;const m=$('#im');if(m){m.textContent=IDLE_MSG[st];m.classList.toggle('hot',st==='near'||st==='hit')}}
}
const setP=(el,v)=>el?.style.setProperty('--p',clamp(v,0,1).toFixed(4));
// status line under the answer box; only rewritten when the state changes so screen readers hear it once
const WSTATE={start:['開始打字。停太久,文字會被清空。',''],ok:['不用寫得完美,繼續寫。',''],slow:['停太久了,繼續寫。','ink'],near:['快要清空了!','hot'],wiped:['清空了,從頭再寫。','hot']};
function writeState(k){if(!W||W.st===k)return;W.st=k;const el=$('#ws');if(!el)return;el.textContent=WSTATE[k][0];el.className='wstate '+WSTATE[k][1]}
// time used so far on this chunk, without the pauses
const readUsed=()=>(T.paused||now())-T.t0;
// also drawn while paused, so added time shows at once
function showRead(){const rem=Math.max(0,T.dur-readUsed());$('#cd').textContent=Math.ceil(rem/1000);setP($('#tb'),rem/T.dur);return rem}
function readState(){const s=$('#rs');if(s)s.textContent=T.paused?'暫停':'閱讀';$('.rbar')?.classList.toggle('hold',!!T.paused)}
function tick(){
  const t=now(),dt=Math.min(1000,t-lastTick);lastTick=t;
  if(['read','write','grade','fb'].includes(S.phase)&&!document.hidden)S.work=(S.work||0)+dt;
  if(!T)return;
  if(T.kind==='break'||T.kind==='warm'){
    const rem=Math.max(0,T.dur-(t-T.t0));
    if(T.kind==='break')$('#cd').textContent=Math.ceil(rem/1000);else $('#wl').textContent=`${Math.ceil(rem/1000)} 秒後自動繼續`;
    setP($('#tb'),rem/T.dur);
    if(rem<=0){if(T.kind==='break'){T=null;goWarm()}else $('#wgo').click()}
    return;
  }
  if(T.kind==='fb'){idleTick(t);return}
  if(T.kind==='read'){
    if(asking(t)){if(!T.paused){T.paused=t;readState()}}
    else if(T.paused){T.t0+=t-T.paused;T.paused=0;readState()}
    if(showRead()<=0&&!T.paused)endRead();
  }else if(T.kind==='write'&&W){
    const rem=Math.max(0,W.dur-(t-W.t0));
    const idle=Math.max(0,t-W.last),g=(S.voice?VGRACE:GRACE)*1000;
    // heat: 0 while typing, 1 just before the wipe; the first 15% stays cool
    const raw=clamp(idle/g,0,1);
    W.el?.style.setProperty('--heat',raw.toFixed(3));
    W.el?.style.setProperty('--h',Math.max(0,(raw-.15)/.85).toFixed(3));
    const s=Math.ceil(rem/1000);
    $('#tl').textContent=`${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`;
    setP($('#tm'),rem/W.dur);setP($('#tb'),rem/W.dur);
    writeState(W.wiped?'wiped':!W.typed?'start':raw<.4?'ok':raw<.75?'slow':'near');
    $('#sub').disabled=t-W.t0<W.early;
    if(idle>=g){
      const ta=$('#ans');
      if(ta.value.trim()){
        ta.classList.remove('flash');void ta.offsetWidth;ta.classList.add('flash');setTimeout(()=>ta.classList.remove('flash'),600);
        ta.value='';S.wipes++;S.streak=0;S.cw=true;W.wiped=true;W.typed=false;
      }else S.lapses++;
      W.last=t;
    }
    if(rem<=0)submit();
  }
}
