/* Non-stop · short break */
/* ---------- short break ---------- */
const BREAK_AFTER=20*60e3,BREAK=60,WARM=20;
const TIPS=['站起來,看遠方 20 秒','喝口水,伸展一下肩膀','閉上眼睛,慢慢深呼吸三次','走到窗邊,看看外面'];
function goBreak(){
  S.phase='break';S.work=0;save();pips();
  const n=S.idx+1,c=S.chunks[n],tip=TIPS[Math.floor(Math.random()*TIPS.length)];
  $('#main').innerHTML=`${ui.timer()}<div class="wrap narrow">
   <div class="phase"><span class="num" id="cd">${BREAK}</span><span class="lab">秒・短休息<br>已經專心 20 分鐘了</span></div>
   ${S.ms?`<p class="ms-line">${esc(S.ms)}</p>`:''}
   <h1>${tip}</h1>
   <p class="lede">不要開別的視窗。倒數結束後先寫一句話熱身,再讀下一段。</p>
   <div class="fu" id="nxq" hidden><span class="small">下一段要回答的問題(先在腦中想想看,不用寫)</span><p class="q" id="bq"></p></div>
   ${ui.actions('<button id="bskip" class="ghost">不用休息,繼續</button>')}
  </div>`;
  const showQ=()=>{const r=S.res[n];if(S.phase!=='break'||!r?.q||r.skip)return;$('#bq').textContent=r.q;math($('#bq'));$('#nxq').hidden=false};
  showQ();ensureQuestion(n).then(showQ,()=>{});ensureExpl(n);
  T={kind:'break',t0:now(),dur:BREAK*1000};
  $('#bskip').onclick=()=>{T=null;S.ms='';S.idx++;goRead(readSec(S.idx))};
}
/* ---------- end of the sitting: stop between two chunks, never in the middle, and never when only a little is left ---------- */
const PAUSE_SLACK=8*60, MORE=15;
function sittingOver(){
  const rest=S.chunks.slice(S.idx+1).filter((c,k)=>!S.res[S.idx+1+k]?.rounds?.length),left=S.mins*60-(S.sess||0)/1000;
  return rest.length>0&&estOf(rest)>PAUSE_SLACK&&left<chunkEst(rest[0])/2;
}
function goPause(){
  const did=S.idx+1,n=S.chunks.length,m=Math.max(1,Math.round((S.sess||0)/60000));
  chatCtl?.abort();S.idx++;S.phase='pause';S.ms='';S.work=0;T=null;save();pips();
  $('#main').innerHTML=`<div class="wrap narrow">
   <p class="small">這次讀了 ${m} 分鐘</p>
   <h1>時間到,今天到這裡</h1>
   <p class="lede">讀完第 ${did} 段,還有 ${n-did} 段,約 ${Math.round(estOf(S.chunks.slice(did))/60)} 分鐘。進度已經存好,下次打開從第 ${did+1} 段接著讀,不扣分。</p>
   ${ui.actions(`${ui.button('收工,回首頁',{id:'phome',kind:'go'})}${ui.button(`再讀 ${MORE} 分鐘`,{id:'pmore'})}${ui.button('直接看總結',{id:'pdone',kind:'ghost'})}`)}
  </div>`;
  $('#main').scrollTop=0;
  $('#phome').onclick=()=>{stopExpl();S=blank();PDF=null;renderSetup()};$('#phome').focus();
  $('#pmore').onclick=()=>{S.sess=(S.mins-MORE)*60e3;goRead(readSec(S.idx))};
  $('#pdone').onclick=goDone;
}
/* ---------- back after a while: what the last chunks were about, before the clock starts ---------- */
const AWAY=15*60e3, RECAP=3;
function goRecap(){
  S.phase='pause';S.ms='';T=null;save();pips();
  const i=S.idx,a=S.res.map((r,k)=>({r,k})).slice(0,i).filter(o=>o.r?.rounds?.length).slice(-RECAP);
  $('#main').innerHTML=`<div class="wrap narrow">
   <p class="small">${esc(S.title||'未命名')}</p>
   <h1>接著讀第 ${i+1} 段</h1>
   <p class="lede">先看一下前面讀到哪。按「開始」才計時。</p>
   <div class="recap">${a.map(({r,k})=>`<section><h2>第 ${k+1} 段</h2>${(r.points||[]).length?`<ul class="pts">${r.points.map(p=>`<li>${esc(p)}</li>`).join('')}</ul>`:`<p>${esc(r.q)}</p>`}${lastGap(r)?`<p class="small">你上次漏掉的:${esc(lastGap(r))}</p>`:''}</section>`).join('')}</div>
   ${ui.actions(ui.button(`開始讀第 ${i+1} 段`,{id:'rcgo',kind:'go'}),{sticky:true})}
  </div>`;
  math($('.recap'));$('#main').scrollTop=0;
  $('#rcgo').onclick=()=>goRead(readSec(i));$('#rcgo').focus({preventScroll:true});
  aiReady.then(()=>{if(S.idx!==i||S.phase!=='pause')return;ensureQuestion(i).catch(()=>{});ensureExpl(i)});
}
function goWarm(){
  S.phase='warm';S.ms='';save();pips();
  const i=S.idx;
  $('#main').innerHTML=`${ui.timer()}<div class="wrap narrow">
   <p class="small">熱身・不計分</p>
   <h1>用一句話說,第 ${i+1} 段在講什麼?</h1>
   <p class="lede">不用完整,想到什麼寫什麼。開始打字後 ${WARM} 秒自動進下一段,停筆不會清空。</p>
   <textarea id="wa" spellcheck="false" aria-label="熱身" placeholder="例如:這段在說…"></textarea>
   ${ui.actions(`<button id="wgo" class="go">讀第 ${i+2} 段</button><span class="small" id="wl"></span>`)}
  </div>`;
  T=null;
  const ta=$('#wa');ta.value=S.res[i]?.warm||'';
  ta.addEventListener('input',()=>{if(S.res[i])S.res[i].warm=ta.value;save();if(!T&&ta.value.trim())T={kind:'warm',t0:now(),dur:WARM*1000}});
  $('#wgo').onclick=()=>{T=null;S.idx++;goRead(readSec(S.idx))};
  ta.focus();
}
