/* Non-stop · appeal and the done screen */
/* ---------- appeal a grade ---------- */
let apCtl=null;
function apPrompt(i,x,reason,left){
  const r=S.res[i],k=r.rounds.indexOf(x),all=r.rounds;
  r.rounds=all.slice(0,k);
  const base=gPrompt(i,x.q,x.a,left,x.voice);
  r.rounds=all;
  return `${base}

---
上面是原本的批改任務。原本的批改結果是:
${JSON.stringify({score:x.score,accuracy:x.accuracy,coverage:x.coverage,own_words:x.own_words,good:x.good||'',gap:x.gap,feedback:x.feedback})}

學習者認為這個批改不對,理由是:
"""
${reason}
"""

請重新獨立判斷一次。先對照原文和頁面圖,確認申訴理由是否成立。不要為了維護原本的批改而辯護,也不要只因為學習者不滿就加分。
reply 用繁體中文兩三句,直接回應申訴理由:成立就說原本哪裡判錯;不成立就引用原文說明原因。
改用下面的格式,只回 JSON:{"upheld":true 或 false,"reply":"…","score":0到100的整數,"accuracy":0到10,"coverage":0到10,"own_words":0到10,"good":"…","gap":"…","feedback":"…","follow_up":"…","model_answer":"…"}${ownNote('grade')}`;
}
// the answer to an appeal sits under the score; the form comes last, after the feedback it is about
function apResult(x){
  return x.appeal?`<div class="ap"><p class="small">你的申訴:<span id="apr"></span></p><p id="apy"></p>${x.appeal.upheld?`<p class="small">申訴成立:原本 ${x.appeal.from} 分,改為 ${x.score} 分</p>`:'<p class="small">申訴不成立,分數不變</p>'}</div>`:'';
}
function apHTML(){
  return `<div class="appeal">${ui.button('這題批改不對',{id:'apb',kind:'ghost'})}
   <form id="apf" hidden><textarea id="apt" rows="3" placeholder="說說哪裡判錯了,例如:我第二句其實有講到成本最小化"></textarea><div class="row actions tight"><button class="ink" id="aps">送出申訴</button><span class="small" id="apm"></span></div></form></div>`;
}
function bindAppeal(i,x,left){
  if(x.appeal){$('#apr').textContent=x.appeal.reason;$('#apy').textContent=x.appeal.reply}
  $('#apb').onclick=()=>{$('#apf').hidden=false;$('#apb').hidden=true;$('#apt').focus()};
  $('#apf').onsubmit=async e=>{
    e.preventDefault();
    const reason=$('#apt').value.trim();if(!reason||apCtl)return;
    $('#aps').disabled=true;$('#apm').textContent='Opus 重新判斷中…';
    apCtl=new AbortController();
    try{
      const g=await askJSON(i,apPrompt(i,x,reason,left),{signal:apCtl.signal,cache:false,...OPUS,effort:'medium'});
      if(!g||typeof g.upheld!=='boolean')throw{code:'invalid_json'};
      const n=(v,m,old)=>v==null||!Number.isFinite(+v)?old:clamp(Math.round(+v),0,m);
      const from=x.appeal?.from??x.score;
      if(g.upheld)Object.assign(x,{score:n(g.score,100,x.score),accuracy:n(g.accuracy,10,x.accuracy),coverage:n(g.coverage,10,x.coverage),own_words:n(g.own_words,10,x.own_words),good:String(g.good??x.good??''),feedback:String(g.feedback||x.feedback),gap:String(g.gap??''),model:String(g.model_answer||x.model||''),follow_up:left>0?String(g.follow_up||''):''});
      x.appeal={reason,reply:String(g.reply||''),upheld:g.upheld,from};
      save();if(S.phase==='fb'&&S.idx===i)goFb();
    }catch(err){
      if(err?.code==='cancelled')return;
      noteDead(err);$('#apm').textContent=errText(err);$('#aps').disabled=false;
    }finally{apCtl=null}
  };
}

// what is still missing after the last answer; a gap closed by a follow-up no longer counts
const LOW=60;
// the strongest answer of the reading, with what was good about it; only when it was a decent one
function bestOne(){
  return S.res.map((r,k)=>{const x=(r?.rounds||[]).filter(y=>y.good).sort((a,b)=>b.score-a.score)[0];return x?{k,v:chunkScore(r),g:x.good}:null}).filter(o=>o&&o.v>=LOW).sort((a,b)=>b.v-a.v||a.k-b.k)[0]||null;
}
const lastGap=r=>r?.rounds?.[r.rounds.length-1]?.gap||'';
// chunks to look at again, lowest score first: every low score, plus any chunk with an open gap
function reviewList(){
  return S.res.map((r,k)=>{
    const v=chunkScore(r);if(v==null)return null;
    const x=r.rounds[r.rounds.length-1],g=lastGap(r)||(v<LOW?(x.score<LOW?x.feedback||'分數偏低,重讀這段。':'第一次沒答好,追問後才補上。'):'');
    return g?{k,v,g}:null;
  }).filter(Boolean).sort((a,b)=>a.v-b.v||a.k-b.k);
}
// inside Claude a page may only save files through the downloads capability; a plain link is blocked there. Opened as a local file, a link works
let DL=null;
window.claude?.use?.('downloads').then(d=>{DL=d},()=>{});
async function saveFile(filename,data){
  if(window.claude){
    if(!DL?.save)return 'no';
    try{await DL.save({filename,data});return 'saved'}
    catch(e){if(e?.code==='declined')return 'declined';console.error(e);return 'no'}
  }
  try{const u=URL.createObjectURL(new Blob([data],{type:'text/markdown;charset=utf-8'})),a=document.createElement('a');
    a.href=u;a.download=filename;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),1000);return 'saved'}
  catch{return 'no'}
}
const VERDICT=[['deep','值得精讀'],['later','之後再看'],['no','不相關']];
// short Markdown of the last gap per chunk, for the one-click save on the summary screen
function reviewMd(gaps){
  const d=new Date(),day=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  return `# ${S.title||'閱讀筆記'}:最該回頭看的地方\n${day}\n\n`+gaps.map(o=>{const r=S.res[o.k]||{};
    return `## 第 ${o.k+1} 段(${o.v} 分)\n${r.q?`**題目:** ${r.q}\n\n`:''}**缺口:** ${o.g}\n${r.rounds?.[0]?.model?`\n**參考答案:** ${r.rounds[0].model}\n`:''}${(r.points||[]).length?`\n要點:\n${r.points.map(p=>'- '+p).join('\n')}\n`:''}`}).join('\n');
}
// one question with its answer, feedback and reference answer
const roundMd=x=>`**Q:** ${x.q}\n\n${x.a||'(空白)'}\n\n> ${x.good?'答得好:'+x.good+'\n> ':''}${x.feedback}${x.gap?'\n> 缺口:'+x.gap:''}${x.model?'\n\n**參考答案:** '+x.model:''}${x.appeal?`\n> 申訴:${x.appeal.reason}\n> 回覆:${x.appeal.reply}`:''}`;
function notesFull({avg,focus}){
  const vd=S.verdict?.v||S.verdict?.why?`## 篩選卡\n判斷:${(VERDICT.find(x=>x[0]===S.verdict.v)||[,'(未選)'])[1]}\n理由:${S.verdict.why||'(未填)'}\n\n`:'';
  const rc=S.recall?.score!=null?`## 閉卷回想(${S.recall.score} 分)\n${S.recall.a||'(空白)'}\n\n> ${S.recall.feedback}${S.recall.missed?.length?'\n> 漏掉:'+S.recall.missed.join(';'):''}${S.recall.wrong?.length?'\n> 記錯:'+S.recall.wrong.join(';'):''}\n\n`:'';
  const pv=S.prior&&S.depth!=='skim'?`接續略讀${S.prior.why?'・精讀理由:'+S.prior.why:''}\n\n`:'';
  return `# ${S.title||'閱讀筆記'}\n深度:${D().name}・理解 ${avg}・專注 ${focus}${S.recall?.score!=null?'・閉卷回想 '+S.recall.score:''}\n${isPart()?`讀的章節:${S.scope.names.join('、')}\n`:''}\n`+pv+vd+rc+S.res.map((r,k)=>r?.rounds?.length?`## 第 ${k+1} 段${stageTag(S.chunks[k])}(${chunkScore(r)} 分)\n`+r.rounds.map(roundMd).join('\n\n')+`\n\n要點:\n${(r.points||[]).map(p=>'- '+p).join('\n')}\n`+(S.expl?.[k]?.text?`\n**Claude 的解釋:**\n\n${stripSvg(S.expl[k].text)}\n`:'')+(S.chat?.[k]||[]).filter(m=>m.a).map(m=>`\n**問 Claude:** ${m.q}\n\n${m.a}\n`).join(''):'').join('\n');
}
function notesBrief({avg,focus}){
  const one=(t,n)=>{t=String(t||'').replace(/\s+/g,' ').trim();return t.length>n?t.slice(0,n)+'…':t};
  const vd=S.verdict?.v||S.verdict?.why?`篩選卡:${(VERDICT.find(x=>x[0]===S.verdict.v)||[,'(未選)'])[1]}${S.verdict.why?'・'+one(S.verdict.why,80):''}\n\n`:'';
  const blocks=S.res.map((r,k)=>{
    if(!r?.rounds?.length)return '';
    const last=r.rounds[r.rounds.length-1],gap=lastGap(r);
    return `### 第 ${k+1} 段(${chunkScore(r)} 分)\n**Q:** ${one(r.rounds[0].q,200)}\n你答:${one(last.a,80)||'(空白)'}\n`+(gap?`缺口:${one(gap,160)}\n`:'')+((r.points||[]).length?(r.points||[]).map(p=>'- '+one(p,120)).join('\n')+'\n':'');
  }).filter(Boolean).join('\n');
  return `# ${S.title||'閱讀筆記'}(精簡)\n深度:${D().name}・理解 ${avg}・專注 ${focus}${S.recall?.score!=null?'・閉卷回想 '+S.recall.score:''}\n\n`+vd+blocks;
}
/* focus: what was lost per answer, not in all, so a long reading with follow-ups is not worth less than a short one.
   Up to FOCUS_N answers every slip costs its full price; after that the same rate of slips gives the same score. */
const FOCUS_N=5;
const answersIn=o=>o.res.reduce((s,r)=>s+(r?.rounds?.length||0),0)+(o.recall?.a?1:0);
const focusLoss=o=>Math.min(100,Math.round((8*o.wipes-4*(o.saves||0)+4*o.lapses+6*o.away+IDLE_COST*(o.idle||0))*Math.min(1,FOCUS_N/Math.max(1,answersIn(o)))));
const focusOf=o=>100-focusLoss(o);
function goDone(){
  chatCtl?.abort();stopExpl();
  gradeCtl?.abort();T=null;W=null;
  if(!S.sid)S.sid=newId();
  S.phase='done';save();pips();
  const sc=S.res.map(chunkScore).filter(v=>v!=null);
  const skips=S.res.filter(r=>r?.skip).length;
  const avg=sc.length?Math.round(sc.reduce((a,b)=>a+b,0)/sc.length):0;
  const focus=focusOf(S);
  const loss=[['被清空',S.wipes,S.saves?`(寫回來 ${S.saves} 次)`:''],['太久沒動筆',S.lapses],['切走視窗',S.away],['掛機',S.idle||0]].filter(x=>x[1]>0);   // only what actually cost points
  const nAns=answersIn(S);
  const gaps=reviewList(),best=bestOne();
  const open=nextOpen(S),left=open<0?S.scope?.left||[]:[],part=left.length>0&&isPart();
  const n=S.chunks.length,done=S.res.filter(r=>r?.rounds?.length||r?.skip).length;
  const st=(l,v)=>`<div><dt>${l}</dt><dd class="num">${v}</dd></div>`;
  const lookOf=k=>{const r=S.res[k],x=r.rounds[r.rounds.length-1];
    return `<div class="look" id="lk${k}" hidden>${chunkHTML(S.chunks[k],'(這段只有頁面圖)')}<p class="small">你的回答</p><div class="ans">${esc(x.a||'(空白)')}</div>${ui.good(x)}${ui.fix(x)}${ui.refs(r.rounds)}</div>`};
  $('#main').innerHTML=`<div class="wrap col done">
   <h1>${sc.length<S.chunks.length-skips?`讀了 ${sc.length} / ${S.chunks.length-skips} 段`:isPart()?'挑的章節讀完了':'整份讀完了'}</h1>
   ${isPart()?`<p class="lede">這次挑的章節:${esc(someNames(S.scope.names))}。${S.scope.had.length?`之前讀過 ${S.scope.had.length} 節,`:''}${S.scope.left.length?`還有 ${S.scope.left.length} 節沒讀`:'全部章節都讀過了'}。</p>`:''}
   <section class="hero">${ui.track(n,done,0)}
    <dl class="big">${sc.length?st('理解分數',avg):''}${st('專注度',focus)}${S.recall?.score!=null?st('閉卷回想',S.recall.score):''}</dl>
    ${loss.length?`<p class="small loss">專注度 −${100-focus}:${loss.map(([l,c,x])=>`${l} ${c} 次${x||''}`).join('、')}。${nAns>FOCUS_N?`你答了 ${nAns} 次,所以每次失誤扣得比較少。`:''}</p>`:''}
    <dl class="stats">${st('完成',`${done} / ${n} 段`)}${st('寫了',`${nf(S.chars)} 字`)}${st('用時',`${Math.max(1,Math.round(S.spent/60000))} 分鐘`)}${S.grace?st('最長連續',`${S.best||0} 段`):''}</dl>
   </section>
   ${S.chunks.some(c=>c.stage)?`<section class="verdict"><h2>篩選卡</h2><p class="small">讀完骨架,這篇值得精讀嗎?寫下理由(不計時)。</p>
    <div class="seg" role="radiogroup" aria-label="篩選結果" id="vd">${VERDICT.map(([k,n])=>`<button role="radio" data-v="${k}" aria-checked="${S.verdict?.v===k}">${n}</button>`).join('')}</div>
    <textarea id="vwhy" spellcheck="false" placeholder="理由:例如這篇的方法哪一步能用在我的研究,或為什麼不相關。"></textarea>
    ${ui.actions(`${ui.button('挑章節精讀',{id:'todeep',kind:'go'})}<span class="small">會帶入略讀的回答,精讀不重複問同樣的角度</span>`,{id:'tdw',hidden:S.verdict?.v!=='deep'})}</section>`:''}
   <section><h2>每段分數</h2><div class="bars">${S.chunks.map((c,k)=>{const v=chunkScore(S.res[k]);return `<div class="br"><span class="small num">${k+1}</span><div class="t"${v==null?'':` style="--p:${v/100}"`}><span>${esc(S.res[k]?.skip?'不出題:'+S.res[k].reason:(c.t||'(頁面圖)').slice(0,60))}</span><b class="bt"><i></i></b></div><span class="num">${v??(S.res[k]?.skip?'略':'—')}</span>${v!=null&&v<LOW?ui.button('回去看',{kind:'ghost look-btn',attrs:`data-k="${k}" aria-expanded="false" aria-controls="lk${k}"`}):'<span></span>'}</div>${v!=null&&v<LOW?lookOf(k):''}`}).join('')}</div></section>
   ${best?`<section class="best"><h2>答得最好的一段</h2><p><b>第 ${best.k+1} 段(${best.v} 分)</b>:${esc(best.g)}</p></section>`:''}
   <section class="review"><h2>最該回頭看的地方</h2>${gaps.length?`<ul class="pts">${gaps.map(o=>`<li><b>第 ${o.k+1} 段(${o.v} 分)</b>:${esc(o.g)}</li>`).join('')}</ul>`:'<p>沒有明顯的缺口。</p>'}</section>
   ${ui.actions(`${open>=0?ui.button(goOnText(S),{id:'goon',kind:'go'}):part?ui.button('接著讀其他章節',{id:'more2',kind:'go'}):''}${ui.button('存筆記',{id:'nsave'})}${ui.button('讀新的一份',{id:'new',kind:open<0&&!part?'go':''})}${open>=0?`<span class="small">${pendingOf(S)?'你的回答已經存好,還沒批改':`還有 ${n-done} 段沒讀`}</span>`:''}`)}
   <details class="more"><summary>更多</summary>${ui.actions(`${left.length&&(open>=0||!part)?ui.button(part?'接著讀其他章節':left.length===1&&left[0]==='附錄'?'接著讀附錄':'接著讀沒讀的部分',{id:'more2'}):''}${gaps.length?ui.button('只存要回頭看的',{id:'rvsave'}):''}${ui.button('複製精簡筆記',{id:'cp'})}${ui.button('複製完整筆記',{id:'cpf'})}${ui.button('同一份再讀一次',{id:'again'})}`,{tight:true})}</details>
   <div id="cpo"></div>
  </div>`;
  document.querySelectorAll('.look-btn').forEach(b=>b.onclick=()=>{const el=$('#lk'+b.dataset.k),open=el.hidden;el.hidden=!open;b.setAttribute('aria-expanded',open);b.textContent=open?'收起':'回去看'});
  const toFile=async(tail,md)=>{
    const how=await saveFile(((S.title||'').replace(/[\\/:*?"<>|\x00-\x1f]/g,'').trim().slice(0,80)||'閱讀筆記')+tail+'.md',md);
    if(how==='saved')return toast('已存成檔案');
    if(how==='declined')return toast('沒有存檔');
    copyMd(md,'這裡不能存檔,已改成複製','這裡不能存檔,請從下方框框手動複製');
  };
  mathAll();
  if($('#vd')){
    $('#vwhy').value=S.verdict?.why||'';
    document.querySelectorAll('#vd button').forEach(b=>b.onclick=()=>{S.verdict={...S.verdict,v:b.dataset.v};document.querySelectorAll('#vd button').forEach(x=>x.setAttribute('aria-checked',x===b));$('#tdw').hidden=b.dataset.v!=='deep';save()});
    $('#todeep').onclick=toDeep;
    $('#vwhy').oninput=e=>{S.verdict={...S.verdict,why:e.target.value};save()};
  }
  const copyMd=async(md,msg,no='請從下方框框手動複製')=>{
    try{await navigator.clipboard.writeText(md);toast(msg)}
    catch{$('#cpo').innerHTML='<textarea id="copyout" readonly></textarea>';$('#copyout').value=md;$('#copyout').select();toast(no)}
  };
  $('#nsave').onclick=()=>toFile('-筆記',notesFull({avg,focus}));
  if($('#rvsave'))$('#rvsave').onclick=()=>toFile('-回頭看',reviewMd(gaps));
  $('#cp').onclick=()=>copyMd(notesBrief({avg,focus}),'已複製精簡筆記');
  $('#cpf').onclick=()=>copyMd(notesFull({avg,focus}),'已複製完整筆記');
  if($('#goon'))restart($('#goon'),goOn);
  if($('#more2'))$('#more2').onclick=toMore;
  restart($('#again'),start);
  $('#new').onclick=()=>{S=blank();PDF=null;renderSetup()};   // the summary stays in the list of what has been read
}
