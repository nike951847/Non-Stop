/* Non-stop · short break */
/* ---------- short break ---------- */
const BREAK_AFTER=20*60e3,BREAK=60,WARM=20;
const TIPS=['站起來,看遠方 20 秒','喝口水,伸展一下肩膀','閉上眼睛,慢慢深呼吸三次','走到窗邊,看看外面'];
function goBreak(){
  S.phase='break';S.work=0;save();pips();
  const n=S.idx+1,c=S.chunks[n],tip=TIPS[Math.floor(Math.random()*TIPS.length)];
  $('#main').innerHTML=`<div class="tbar"><i id="tb"></i></div><div class="wrap narrow">
   <div class="phase"><span class="num" id="cd">${BREAK}</span><span class="lab">秒・短休息<br>已經專心 20 分鐘了</span></div>
   <h1>${tip}</h1>
   <p class="lede">不要開別的視窗。倒數結束後先寫一句話熱身,再讀下一段。</p>
   <div class="fu" id="nxq" hidden><span class="small">下一段要回答的問題(先在腦中想想看,不用寫)</span><p class="q" id="bq"></p></div>
   <div class="row" style="margin-top:18px"><button id="bskip" class="ghost">不用休息,繼續</button></div>
  </div>`;
  const showQ=()=>{const r=S.res[n];if(S.phase!=='break'||!r?.q||r.skip)return;$('#bq').textContent=r.q;math($('#bq'));$('#nxq').hidden=false};
  showQ();ensureQuestion(n).then(showQ,()=>{});ensureExpl(n);
  T={kind:'break',t0:now(),dur:BREAK*1000};
  $('#bskip').onclick=()=>{T=null;S.idx++;goRead(readSec(S.idx))};
}
function goWarm(){
  S.phase='warm';save();pips();
  const i=S.idx;
  $('#main').innerHTML=`<div class="tbar"><i id="tb" style="width:100%"></i></div><div class="wrap narrow">
   <p class="small">熱身・不計分</p>
   <h1>用一句話說,第 ${i+1} 段在講什麼?</h1>
   <p class="lede">不用完整,想到什麼寫什麼。開始打字後 ${WARM} 秒自動進下一段,停筆不會清空。</p>
   <div class="pad"><textarea id="wa" spellcheck="false" aria-label="熱身" style="min-height:120px" placeholder="例如:這段在說…"></textarea></div>
   <div class="row" style="margin-top:16px"><button id="wgo" class="go">讀第 ${i+2} 段 →</button><span class="small" id="wl"></span></div>
  </div>`;
  T=null;
  const ta=$('#wa');ta.value=S.res[i]?.warm||'';
  ta.addEventListener('input',()=>{if(S.res[i])S.res[i].warm=ta.value;save();if(!T&&ta.value.trim())T={kind:'warm',t0:now(),dur:WARM*1000}});
  $('#wgo').onclick=()=>{T=null;S.idx++;goRead(readSec(S.idx))};
  ta.focus();
}
