/* Non-stop · ticking */
/* ---------- ticking ---------- */
let lastTick=now();
function tick(){
  const t=now(),dt=Math.min(1000,t-lastTick);lastTick=t;
  if(['read','write','grade','fb'].includes(S.phase)&&!document.hidden)S.work=(S.work||0)+dt;
  if(!T)return;
  if(T.kind==='break'||T.kind==='warm'){
    const rem=Math.max(0,T.dur-(t-T.t0));
    if(T.kind==='break')$('#cd').textContent=Math.ceil(rem/1000);else $('#wl').textContent=`${Math.ceil(rem/1000)} 秒後自動繼續`;
    $('#tb').style.width=(rem/T.dur*100)+'%';
    if(rem<=0){if(T.kind==='break'){T=null;goWarm()}else $('#wgo').click()}
    return;
  }
  if(T.kind==='read'){
    if(T.paused)return;
    const rem=Math.max(0,T.dur-(t-T.t0));
    $('#cd').textContent=Math.ceil(rem/1000);
    $('#tb').style.width=(rem/T.dur*100)+'%';
    if(rem<=0)endRead();
  }else if(T.kind==='write'&&W){
    const rem=Math.max(0,W.dur-(t-W.t0));
    const idle=Math.max(0,t-W.last),g=(S.voice?VGRACE:GRACE)*1000;
    document.documentElement.style.setProperty('--d',clamp((idle-1200)/(g-1200),0,1).toFixed(3));
    const s=Math.ceil(rem/1000);
    $('#tl').textContent=`${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`;
    $('#tm').style.width=$('#tb').style.width=(rem/W.dur*100)+'%';
    $('#il').textContent=idle<400?'書寫中':`停 ${(idle/1000).toFixed(1)}s`;
    $('#im').style.width=(clamp(idle/g,0,1)*100)+'%';
    $('#sub').disabled=t-W.t0<W.early;
    if(idle>=g){
      const ta=$('#ans');
      if(ta.value.trim()){ta.value='';S.wipes++;const p=$('#pad');p.classList.remove('flash');void p.offsetWidth;p.classList.add('flash');toast('停太久,文字被清空了。繼續打!')}
      else{S.lapses++;toast('快開始打字!')}
      W.last=t;
    }
    if(rem<=0)submit();
  }
}
