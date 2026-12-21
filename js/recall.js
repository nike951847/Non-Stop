/* Non-stop · closed-book recall and skim → deep */
/* ---------- closed-book recall ---------- */
const RECALL={skim:90,normal:120,deep:120};
const canRecall=()=>S.res.filter(r=>r?.rounds?.length).length>=2&&!S.recall;
function goRecall(){
  S.phase='recall';W=null;T=null;save();pips();
  const sec=RECALL[S.depth]||120;
  $('#main').innerHTML=`<div class="wrap narrow">
   <p class="small">最後一步・閉卷回想</p>
   <h1>闔上原文,<span class="mark">從頭講一遍</span></h1>
   <p class="lede">不看原文,寫下這篇在講什麼:要解決什麼問題、方法怎麼做、結果如何。只寫你記得的,想不起來就跳過,不用照順序。${sec} 秒,停筆一樣會清空。</p>
   <p class="small">先回想再對照,比重讀更記得住。Claude 會比對每段的要點,告訴你記得哪些、漏了哪些。</p>
   <div class="row" style="margin-top:18px"><button id="rgo" class="go">開始回想(${sec} 秒)</button><button id="rskip" class="ghost">跳過,直接看總結</button></div>
  </div>`;
  $('#rgo').onclick=()=>recallWrite(sec);
  $('#rskip').onclick=()=>{S.recall={skipped:true};goDone()};
  $('#rgo').focus();
}
function recallWrite(sec){
  $('#main').innerHTML=`<div class="tbar"><i id="tb"></i></div><div class="wrap narrow">
   <p class="q wq"><small>閉卷回想・原文已收起</small><span id="qq"></span></p>
   <section class="ww">
    <div class="pad" id="pad"><textarea id="ans" spellcheck="false" aria-label="閉卷回想"></textarea></div>
    <div class="meters">
     <span class="num" id="tl"></span><div class="mt time"><i id="tm"></i></div>
     <span class="num" id="il" style="font-size:18px"></span><div class="mt"><i id="im"></i></div>
    </div>
    <div class="row" style="margin-top:16px"><button id="sub" class="ink" disabled>我說完了</button><span class="small">${Math.round(sec/2)} 秒後可以提早交</span></div>
    <label class="row chk" style="flex-wrap:nowrap"><input id="vo" type="checkbox" ${S.voice?'checked':''}><span>語音模式・停 ${VGRACE} 秒才清空</span></label>
   </section></div>`;
  $('#qq').textContent=`這篇在講什麼?問題、方法怎麼做、結果。`;
  wireWrite(RECALL_Q,sec*1000,a=>goRecallGrade(a,S.voice&&!!a));
}
const RECALL_Q='閉卷回想:這篇在講什麼?問題、方法怎麼做、結果。';
function recallPrompt(a,voice){
  let budget=14000;
  const parts=S.chunks.map((c,k)=>{
    const r=S.res[k];if(!r||r.skip||!r.q)return '';
    const t=cut(c.t,Math.min(900,Math.max(200,budget/S.chunks.length)));
    return `【第 ${k+1} 段${c.stage?'・'+STAGES[c.stage]:''}】\n題目:${cut(r.q,120)}\n要點:${(r.points||[]).join(';')}\n原文摘錄:${t}`;
  }).filter(Boolean).join('\n\n');
  return `你是費曼學習法的家教。學習者剛依序讀完一份文件(${D().name}),現在原文已經收起來,要「閉卷」憑記憶寫下整份文件在講什麼。這是自由回想,在限時壓力下不停筆打字(一停筆文字就會被清空),所以不要因錯字、口語、順序或句子不完整扣分。${voice?'這是語音輸入,已轉成繁體,但可能有同音字或術語聽錯:能從上下文判斷原意就照原意算。':''}

文件標題:${S.title||'(未命名)'}
各段的題目、要點與原文摘錄:
${parts}

學習者的閉卷回想:
"""
${a}
"""

請比對回想內容和各段要點。評分原則:
- 看的是整體主線:這篇要解決什麼問題、方法的核心怎麼運作、主要結果或結論。主線講對、講得出因果,就可以拿到 70 分以上;細節和數字是加分。
- 意思正確就算記得,用詞和原文不同沒關係。不確定時用對學習者有利的解讀。
- 只有確定和原文矛盾的才算記錯,而且要引用學習者寫的那句話。
covered:回想中講對的重點,最多 6 條,每條一句。
missed:最重要、但回想裡沒出現的要點,最多 4 條,依重要性排序,每條一句並標出第幾段(例如「第 3 段:…」)。
wrong:記錯的地方,每條「你寫『…』,但原文是…」;沒有就空陣列。
feedback:繁體中文兩三句,先說主線掌握得如何,再說最該補的一件事。
數學式一律用 LaTeX:行內用 $...$。
只回 JSON:{"score":0到100的整數,"covered":["…"],"missed":["…"],"wrong":["…"],"feedback":"…"}`;
}
async function recallGrade(a,signal,voice){
  if(!a.trim())return{score:0,covered:[],missed:[],wrong:[],feedback:'這次沒有留下文字。回想時先寫一句最粗略的版本,例如「這篇想解決 X,方法是 Y」,再慢慢補。'};
  if(!AI)throw{code:'not_granted'};
  const r=parseLoose((await AI(recallPrompt(a,voice)+JSON_NOTE,{signal,cache:false,...OPUS,effort:'low'})).text);
  if(!r||!Number.isFinite(+r.score))throw{code:'invalid_json'};
  const L=(v,n)=>Array.isArray(v)?v.map(String).filter(Boolean).slice(0,n):[];
  return{score:clamp(Math.round(+r.score),0,100),covered:L(r.covered,6),missed:L(r.missed,4),wrong:L(r.wrong,4),feedback:String(r.feedback||'')};
}
async function goRecallGrade(a,voice,raw){
  if(voice&&raw==null){raw=a;a=await toTW(a)}
  S.phase='rgrade';S.recall={a,...(voice?{voice:true,raw}:{})};save();pips();
  $('#main').innerHTML=`<div class="wrap narrow"><div class="phase"><span class="waitdot"></span><span class="lab" id="gl">比對回想…</span></div>
   <div class="ans" id="ga"></div><div id="eb"></div></div>`;
  $('#ga').textContent=a||'(空白)';math($('#ga'));
  const t0=now();
  const iv=setInterval(()=>{const gl=$('#gl');if(gl)gl.textContent=`比對回想… ${Math.round((now()-t0)/1000)} 秒`},500);
  gradeCtl=new AbortController();
  try{
    const g=await recallGrade(a,gradeCtl.signal,voice);
    S.recall={...S.recall,...g};save();goRecallFb();
  }catch(e){
    if(e?.code==='cancelled')return;
    noteDead(e);if($('#gl'))$('#gl').textContent='比對失敗';errBox($('#eb'),e,()=>goRecallGrade(a,voice,raw??a));
  }finally{clearInterval(iv);gradeCtl=null}
}
function goRecallFb(){
  S.phase='rfb';save();pips();
  const g=S.recall,li=(t,xs,cls)=>xs?.length?`<h2 style="margin-top:18px">${t}</h2><ul class="pts ${cls||''}">${xs.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`:'';
  $('#main').innerHTML=`<div class="wrap"><div class="grid">
   <section>
    <p class="small">閉卷回想</p>
    <div class="score ${g.score<60?'lo':''}">${g.score}</div>
    <div class="ans" id="ya"></div>
    ${g.voice&&g.raw&&g.raw!==g.a?'<details class="raw"><summary>語音辨識原文</summary><div class="ans" id="yr"></div></details>':''}
   </section>
   <section>
    <p class="fbx" id="fbt"></p>
    ${li('記得的',g.covered)}${li('漏掉的',g.missed)}${li('記錯的',g.wrong)}
    <div class="row" style="margin-top:18px"><button id="nx" class="go">看總結</button><span class="small">Enter</span></div>
   </section></div></div>`;
  $('#ya').textContent=g.a||'(空白)';
  if($('#yr'))$('#yr').textContent=g.raw;
  $('#fbt').textContent=g.feedback||'';
  mathAll();$('#main').scrollTop=0;
  $('#nx').onclick=goDone;$('#nx').focus();
}

/* ---------- skim → deep ---------- */
function priorText(){
  const p=S.prior;if(!p?.items?.length||S.depth==='skim')return '';
  let s=p.items.map(x=>`略讀「${STAGES[x.stage]||'段落'}」|題目:${cut(x.q,100)}|學習者寫過:「${cut(x.a,220)||'(空白)'}」(${x.score} 分)${x.gap?'|缺口:'+cut(x.gap,90):''}`).join('\n');
  if(p.recall?.missed?.length)s+=`\n略讀後閉卷回想漏掉的:${p.recall.missed.map(m=>cut(m,80)).join(';')}`;
  if(p.why)s+=`\n學習者判斷值得精讀的理由:${cut(p.why,200)}`;
  return s;
}
function toDeep(){
  S.prior={title:S.title,why:S.verdict?.why||'',recall:S.recall?.score!=null?{score:S.recall.score,missed:S.recall.missed||[]}:null,
    items:S.res.map((r,k)=>r?.rounds?.length?{stage:S.chunks[k]?.stage||'',q:r.q,a:r.rounds.map(x=>x.a).filter(Boolean).join(' / '),score:chunkScore(r),gap:r.rounds.map(x=>x.gap).filter(Boolean).pop()||''}:null).filter(Boolean)};
  S.depth='deep';start();
  toast('開始精讀:會參考略讀時的回答,不重複問');
}
