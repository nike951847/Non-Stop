/* Non-stop · reading, writing, grading and feedback */
/* ---------- flow ---------- */
function errBox(where,e,retry,kept=false){
  where.innerHTML=`<div class="err"><p id="em"></p>${kept?'<p class="small">你的回答已經存好,晚點回來會直接接著批改。</p>':''}<div class="row">${DEAD.includes(e?.code)?'':'<button id="retry" class="go">重試</button>'}<button id="bail" class="ghost">結束並看分數</button></div></div>`;
  $('#em').textContent=errText(e);
  const r=$('#retry');if(r)r.onclick=retry;
  $('#bail').onclick=goDone;
}
async function start(){
  viewing=false;S.sid=newId();exSync();
  S.chunks=buildChunks();if(!S.chunks.length)return;
  S.scope=scopeOf();
  qStarted();
  if(!S.title&&S.chunks[0].md)S.title=mdTitle(S.text);
  if(!S.title)S.title=(S.text.trim().split('\n')[0]||'').slice(0,30);
  S.verdict=null;S.recall=null;S.pending=null;S.work=0;S.sess=0;S.idx=0;S.res=[];S.wipes=0;S.saves=0;S.lapses=0;S.away=0;S.idle=0;S.spent=0;S.chars=0;S.streak=0;S.best=0;S.cw=false;S.ms='';S.chat={};S.expl={};qp={};ep={};
  if(!S.file){S.blocks=null;S.layout=null}
  if(S.file||!/\(img:\d/.test(S.text))S.pack='';
  if(S.bg?.key!==bgKey()){S.bg=null;bgP=null}
  ensureExpl(0);ensureQuestion(0).catch(()=>{}).then(()=>ensureBg());
  goRead(readSec(0));
}
async function resume(at=S.at){
  const long=Date.now()-(at||0)>AWAY;
  S.sess=0;mySync();
  if(!S.sid)S.sid=newId();
  seen=readKey(SAVER)?.n||0;
  qp={};ep={};bgP=null;if(S.bg&&!S.bg.text)S.bg=null;
  aiReady.then(()=>ensureBg());
  if(S.file?.kind==='pdf'&&!PDF){
    $('#main').innerHTML=`<div class="wrap narrow">${ui.wait('載入上次的 PDF…')}</div>`;
    if(!(await restorePdf()))toast('這個瀏覽器裡找不到上次的 PDF,頁面圖會缺。回首頁可以重新選擇同一份 PDF。');
  }
  await packBack();
  const pd=pendingOf(S);
  if(pd&&S.res[pd.k]?.q){   // handed in before, not graded yet
    S.idx=pd.k;S.phase='grade';pips();
    $('#main').innerHTML=`<div class="wrap">${ui.wait('連線 Claude,接著批改你的回答…')}</div>`;
    await aiReady;
    if(S.phase==='grade'&&S.pending===pd)goGrade(pd.q,pd.a,!!pd.voice,pd.raw);
    return;
  }
  if((S.phase==='break'||S.phase==='warm')&&!long)goWarm();
  else if(S.phase==='break'||S.phase==='warm'){S.idx++;goRecap()}
  else if(S.phase==='rfb'&&S.recall?.score!=null)goRecallFb();
  else if(S.phase==='rgrade'&&S.recall)goRecallGrade(S.recall.a||'',!!S.recall.voice,S.recall.raw);
  else if(FIN.includes(S.phase)){S.recall=null;goRecall()}
  else if(S.res[S.idx]?.rounds?.length)goFb();
  else if((long||S.phase==='pause')&&S.res.slice(0,S.idx).some(r=>r?.rounds?.length))goRecap();else goRead(readSec(S.idx));
}
const slideMode=c=>!!(PDF&&S.perPage&&c.pages?.length);
// a chunk touching a messy page shows whole pages instead of crops
const cropMode=c=>!!(PDF&&S.layout&&c.segs?.length&&!(c.pages||[]).some(p=>S.layout.pages[p-1]?.messy));
const visual=c=>slideMode(c)||cropMode(c);
function srcBlock(c){
  if(visual(c))return '<div class="pages" id="pg"></div><details class="raw"><summary>抽出的文字</summary><p class="rtext" id="tx"></p></details>';
  return `<p class="rtext" id="tx"></p>${PDF&&c.pages?.length?'<div class="pages" id="pg"></div>':''}`;
}
// while answering, the explanation starts closed: the text is enough, and rewording the explanation is not recall
function srcHTML(c){return visual(c)?`<div class="src">${srcBlock(c)}${exHTML(false)}</div>`:`<div class="src">${exHTML(false)}${srcBlock(c)}</div>`}
function fillSrc(c){
  const two=!!(PDF&&c.pages?.length);
  if(c.md){
    const d=document.createElement('div');d.id='tx';d.className='rtext md';d.innerHTML=mdHTML(c.t);d.querySelectorAll('a').forEach(a=>a.replaceWith(...a.childNodes));   // a click would open a tab and count as leaving; links work on the summary
    $('#tx').replaceWith(d);mdMath(d);return}
  $('#tx').textContent=c.t||(two?'這頁沒有文字,內容請看頁面圖。':'這頁沒有文字。重新選擇同一份 PDF 才看得到頁面圖。');
  if(cropMode(c))renderCrops(c);else if(two)renderPages(c.pages);
}
function goRead(sec){
  placed=-1;   // a new chunk opens at its own place on the page
  S.phase='read';save();pips();
  const c=S.chunks[S.idx],two=!!(PDF&&c.pages?.length);
  // slides: big page, narrow side column. Plain text: one column, so everything shares the same edges
  const side=visual(c)&&S.explain,plain=!visual(c)&&!two;
  $('#main').innerHTML=`${ui.timer()}<div class="wrap ${plain?'col':''}">
   <div class="rbar"><span class="num" id="cd">${sec}</span><span class="lab" id="lb">秒・<span id="rs">閱讀</span>・第 ${S.idx+1} / ${S.chunks.length} 段${stageTag(c)}</span>
    <span class="rbtn"><button id="more" title="快捷鍵 +">+15 秒 <kbd>+</kbd></button><button id="done" class="ink" title="快捷鍵 Enter">讀完了 <kbd>Enter</kbd></button></span></div>
   <div id="eb"></div>
   ${visual(c)
     ?`<div class="reader ${S.explain?'two':''} ${slideMode(c)?'wide':''}"><div>${S.idx===0&&S.layout?.meta?'<section class="meta"><p class="small">論文資訊(不出題)</p><div id="mc"></div></section>':''}${srcBlock(c)}</div>${side?`<div>${exHTML()}${askHTML()}</div>`:''}</div>`
     :`<div class="reader ${two?'two':''}"><p class="rtext" id="tx"></p>${two?'<div class="pages" id="pg"></div>':''}</div>${exHTML(S.explain)}`}
   ${side?'':(visual(c)?exHTML(false):'')+askHTML()}
  </div>`;
  fillSrc(c);if(S.idx===0)renderMeta();
  ensureExpl(S.idx);if(S.expl?.[S.idx]&&!ep[S.idx])ensureExpl(S.idx+1);showEx(S.idx);
  $('#main').scrollTop=0;
  T={kind:'read',t0:now(),dur:sec*1000,paused:0};
  $('#done').onclick=endRead;
  $('#more').onclick=addRead;
  bindAsk();
  const idx=S.idx,mine=T;
  ensureQuestion(idx).then(()=>{
    if(!S.res[idx]?.skip||T!==mine)return;
    T.dur=Math.min(T.dur,readUsed()+5000);
    $('#lb').textContent=`不出題:${S.res[idx].reason}。5 秒後跳下一段`;
    ensureQuestion(idx+1).catch(()=>{});
    ensureExpl(idx+1);
  }).catch(()=>{});
}
function addRead(){if(T?.kind!=='read')return;T.dur+=15000;showRead()}
// streak: chunks in a row without a wipe; milestones at 1/4, 1/2, 3/4 of the chunks
const MILES=[[.75,'剩四分之一了'],[.5,'過半了'],[.25,'四分之一了']];
function tally(){
  if(S.res[S.idx]?.rounds?.length){if(!S.cw){S.streak=(S.streak||0)+1;S.best=Math.max(S.best||0,S.streak)}}
  S.cw=false;
  const n=S.chunks.length,c=S.idx+1,m=c<n&&MILES.find(([f])=>S.idx<f*n&&c>=f*n);
  return m?`${m[1]}。你已經寫了 ${nf(S.chars)} 字。`:'';
}
function nextChunk(){const ms=tally();if(ms&&!(S.idx+1<S.chunks.length&&S.brk&&(S.work||0)>=BREAK_AFTER))milestone(ms);else S.ms=ms;
  // chunks another tab has already answered are passed over
  while(S.idx+1<S.chunks.length&&S.res[S.idx+1]?.rounds?.length)S.idx++;
  if(S.idx+1>=S.chunks.length){canRecall()?goRecall():goDone()}else if(sittingOver())goPause();else if(S.brk&&(S.work||0)>=BREAK_AFTER)goBreak();else{S.idx++;goRead(readSec(S.idx))}}
async function renderPages(pages){
  const box=$('#pg');if(!box||!PDF)return;
  for(const p of pages.slice(0,4)){if(!box.isConnected)return;try{await zoomPage(box,p,S.idx)}catch(e){console.error(e)}}
}
async function endRead(){
  if(!T||T.kind!=='read')return;
  chatCtl?.abort();
  S.spent+=Math.min(readUsed(),T.dur);T=null;
  const b=$('#done');if(b)b.disabled=true;const m=$('#more');if(m)m.disabled=true;
  const i=S.idx,live=()=>S.phase==='read'&&S.idx===i;  // 提早結束 while waiting must not reopen the writing screen
  const wait=async()=>{
    if(!live())return;
    if(S.res[S.idx]?.skip){nextChunk();return}
    if(!S.res[S.idx]?.q){$('#cd').innerHTML='<span class="waitdot"></span>';$('#lb').textContent='出題中…先想想:這段最重要的是哪一句?';$('#eb').innerHTML=''}
    try{await ensureQuestion(i);if(!live())return;S.res[i]?.skip?nextChunk():goWrite()}catch(e){if(live())errBox($('#eb'),e,wait)}
  };
  wait();
}
function goWrite(){
  const r=S.res[S.idx],k=r.rounds.length,d=D(),c=S.chunks[S.idx];
  if(k&&!r.rounds[k-1].follow_up)return goFb();   // answered in another tab meanwhile
  const q=k===0?r.q:r.rounds[k-1].follow_up;
  const dur=(k===0?d.write:d.fuWrite)*1000,early=k===0?d.early:d.fuEarly;
  S.phase='write';pips();
  $('#main').innerHTML=`<div class="write" id="wr">${ui.timer()}<div class="wrap"><div class="wgrid" id="wg">
   <p class="q wq"><small>${k===0?`第 ${S.idx+1} 段${stageTag(c)}・用自己的話解釋`:`追問 ${k} / ${d.fu}`}</small><span id="qq"></span></p>
   ${srcHTML(c)}
   <section class="ww">
    ${ui.writeBox({label:'你的回答',hint:`${early} 秒後可以提早交${S.grace?';看原文時捲動或點一下也算在動':''}`,src:true})}
   </section>
  </div></div></div>`;
  fillSrc(c);showEx(S.idx);
  $('#qq').textContent=q;math($('#qq'));
  // phones start with the source folded, so the question stays in view above the keyboard; the button brings it back
  const g=$('#wg'),st=$('#srct'),fold=v=>{g.classList.toggle('folded',v);st.textContent=v?'看原文':'收起原文';st.setAttribute('aria-expanded',!v);$('#main').scrollTop=0};
  st.onpointerdown=e=>e.preventDefault();   // keep the keyboard open
  st.onclick=()=>fold(!g.classList.contains('folded'));
  if(matchMedia('(max-width:620px)').matches)fold(true);
  bindWriteBox($('#wr'),{q,dur,early:early*1000});
}
// runs a writeBox: idle heat, wipes, timers. el is the .write screen that heats up.
function bindWriteBox(el,{q,dur,cb=null,early=dur/2}){
  const ta=$('#ans');
  W={t0:now(),dur,last:now(),q,cb,early,el,lost:null,gone:false,late:false,back:0,st:''};
  const bump=()=>{if(W)W.last=now()};
  // after a wipe the text comes back once enough new text is there; never while an input method is still composing
  const typed=e=>{
    if(!W)return;
    if(ta.value.trim())W.gone=W.late=false;
    if(!W.lost)return;
    const left=BACK_N-ta.value.replace(/\s/g,'').length,el=$('#wn');
    if(el)el.textContent=left>0?`還差 ${left} 個字`:'';
    if(left<=0&&!e.isComposing)rescue(ta);
  };
  ta.addEventListener('input',typed);ta.addEventListener('compositionend',()=>typed({isComposing:false}));
  ['input','keydown','compositionstart','compositionupdate','compositionend'].forEach(ev=>ta.addEventListener(ev,bump));
  ta.addEventListener('paste',e=>{e.preventDefault();toast('不能貼上,請用自己的話打。')});
  const ph=()=>{ta.placeholder=S.voice?`語音模式:用系統聽寫說出來。Mac 連按兩下 fn,Windows 按 Win+H,手機按鍵盤上的麥克風。${toTrad()?'語言設成中文(台灣)。':''}`:'直接開始打,不要停。可以看原文,但要用自己的話。'};ph();
  let ccT;const ccSoon=()=>{clearTimeout(ccT);if(S.voice)ccT=setTimeout(()=>ccLive(ta),900)};
  ta.addEventListener('input',e=>{if(!e.isComposing)ccSoon()});ta.addEventListener('compositionend',ccSoon);
  $('#vo').onchange=e=>{S.voice=e.target.checked;savePrefs();ph();if(S.voice)loadCC().then(()=>ccLive(ta),()=>{});ta.focus()};
  if(S.voice)loadCC().catch(()=>{});
  ta.addEventListener('drop',e=>e.preventDefault());
  const src=$('.wgrid .src');if(src)['scroll','pointerdown','touchmove','wheel'].forEach(ev=>src.addEventListener(ev,bump,{passive:true}));
  $('#main').addEventListener('scroll',bump,{passive:true});
  $('#sub').onclick=submit;
  T={kind:'write'};
  ta.focus();
}
// puts the wiped text back in front of what was typed since
function rescue(ta){
  const l=W.lost;W.lost=null;W.back=now();
  ta.value=l.text+(/[\w,.;:]$/.test(l.text)&&/^\w/.test(ta.value)?' ':'')+ta.value;
  ta.setSelectionRange(ta.value.length,ta.value.length);ta.scrollTop=ta.scrollHeight;
  S.saves++;S.streak=l.streak;S.cw=l.cw;
}
function submit(){
  if(!W)return;
  if(W.lost)rescue($('#ans'));   // time ran out before it could be earned back
  const a=$('#ans').value.trim();S.spent+=Math.min(now()-W.t0,W.dur);const q=W.q,cb=W.cb;W=null;T=null;
  S.chars=(S.chars||0)+a.replace(/\s/g,'').length;
  if(cb)return cb(a);
  goGrade(q,a,S.voice&&!!a);
}
async function goGrade(q,a,voice,raw){
  S.phase='grade';pips();
  const i=S.idx,r=S.res[i],left=D().fu-r.rounds.length;
  // stored before Claude is asked: a usage limit or a closed page must not cost the answer
  if(a){S.pending={k:i,n:r.rounds.length,q,a,...(voice?{voice:true}:{}),...(raw!=null?{raw}:{})};save()}
  $('#main').innerHTML=`<div class="wrap">${ui.wait('批改中…','gl')}
   <p class="q" id="gq"></p><div class="ans" id="ga"></div><div class="score num" id="gs" hidden></div><p class="fbx" id="gg"></p><p class="fbx" id="gf"></p><div id="eb"></div></div>`;
  $('#gq').textContent=q;$('#ga').textContent=a||'(空白)';math($('#gq'));math($('#ga'));
  const t0=now();
  const iv=setInterval(()=>{const gl=$('#gl');if(gl)gl.textContent=`${$('#gs')?.hidden===false?'寫回饋中':'批改中'}… ${Math.round((now()-t0)/1000)} 秒`},500);
  gradeCtl=new AbortController();
  const live=()=>S.phase==='grade'&&S.idx===i;
  try{
    if(voice&&raw==null){raw=a;a=await toTW(a);if(!live())return;$('#ga').textContent=a;math($('#ga'))}
    const peek=({text})=>{
      const str=k=>{const m=text.match(new RegExp(`"${k}"\\s*:\\s*"((?:[^"\\\\]|\\\\.)*)`));return m?m[1].replace(/\\n/g,'\n').replace(/\\(["\\/])/g,'$1'):''};
      const sc=text.match(/"score"\s*:\s*(\d+)/),gd=str('good'),fb=str('feedback');
      const el=$('#gs');if(!el)return;
      if(sc){el.textContent=sc[1];el.hidden=false}
      if(gd)$('#gg').textContent=gd;
      if(fb)$('#gf').textContent=fb;
    };
    const g=await grade(i,q,a,left,gradeCtl.signal,voice,peek);
    if(!live())return;
    let fa=a;
    if(voice&&g.fixed){const t=(await toTW(g.fixed.trim()));if(!live())return;if(t&&t.length<=a.length*1.6+40&&t.length>=a.length*.5)fa=t}
    delete g.fixed;
    S.res[i].rounds.push({q,a:fa,...(voice?{voice:true,raw}:{}),...g});S.pending=null;save();goFb();
  }catch(e){
    if(e?.code==='cancelled'||!live())return;
    noteDead(e);$('#gl').textContent='批改失敗';errBox($('#eb'),e,()=>goGrade(q,a,voice,raw),!!a&&!storeBad.main);
  }finally{clearInterval(iv);gradeCtl=null}
}
function goFb(){
  S.phase='fb';save();pips();
  const i=S.idx,r=S.res[i],d=D(),x=r.rounds[r.rounds.length-1],up=r.rounds.length>1?x.score-r.rounds[r.rounds.length-2].score:0;
  const fu=d.fu-(r.rounds.length-1)>0&&x.follow_up?x.follow_up:'';
  const last=i===S.chunks.length-1,refs=fu?'':ui.refs(r.rounds);
  if(!fu){ensureQuestion(i+1).catch(()=>{});ensureExpl(i+1)}
  $('#main').innerHTML=`<div class="wrap col fbp">
   <p class="small">第 ${i+1} / ${S.chunks.length} 段・${r.rounds.length===1?'第一次回答':'追問 '+(r.rounds.length-1)}</p>
   ${ui.scoreRow(x,{up})}
   ${apResult(x)}
   ${ui.question(x.q,{label:r.rounds.length>1?`追問 ${r.rounds.length-1} 的題目`:'題目'})}
   ${ui.mine(x,'語音辨識原文(校正前)')}
   ${ui.good(x,true)}
   ${ui.fix(x,true)}
   ${apHTML()}
   ${fu?`<section class="fu"><p class="small">追問 ${r.rounds.length} / ${d.fu}</p><p class="q" id="fq"></p></section>`
    :`${refs}${refs&&r.points?.length?`<details class="ptd"><summary>這段的要點</summary>${ui.list('',r.points)}</details>`:ui.list('這段的要點',r.points)}<p>本段得分 <b class="num">${chunkScore(r)}</b></p>`}
   ${ui.actions((fu?`${ui.button('回答追問',{id:'nx',kind:'go'})}${ui.button('跳過追問',{id:'sk',kind:'ghost'})}`
     :ui.button(`${last?'看總結':'下一段'} <kbd>Enter</kbd>`,{id:'nx',kind:'go'}))+(S.guard?'<span class="small idle-msg" id="im" aria-live="polite"></span><i class="idle-line" id="il"></i>':''),{sticky:true})}
   ${exHTML(false)}
   ${askHTML()}
  </div>`;
  $('#ya').textContent=x.a||'(空白)';
  $('#fbq').textContent=$('#fbv').textContent=x.q||'';math($('#fbq'));math($('#fbv'));
  if($('#yr'))$('#yr').textContent=x.raw;
  if(fu)$('#fq').textContent=fu;
  bindAppeal(i,x,d.fu-(r.rounds.length-1));
  mathAll();
  $('#main').scrollTop=0;
  const leave=f=>()=>{chatCtl?.abort();apCtl?.abort();f()};
  $('#nx').onclick=leave(fu?goWrite:nextChunk);
  const sk=$('#sk');if(sk)sk.onclick=()=>{x.follow_up='';save();goFb()};
  bindAsk();showEx(i);
  $('#nx').focus();
  T=S.guard?{kind:'fb',last:now(),lim:idleLimit($('.fbp').querySelectorAll('.ans,.good,.fix,.fu,.ref,.pts')),n:0,st:''}:null;
}
