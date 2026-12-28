/* Non-stop · what has been read, and everything written about it. Kept in this browser (IndexedDB).
   log: one short record per reading, for the list. ans: one row per chunk with the learner's answers, the feedback and the source text. rev: later reviews (review.js).
   Rows are written one chunk at a time as soon as an answer is handed in, so a new reading, a full localStorage or a second tab cannot take old answers away */
const LOG_OLD='feynman-read-log', NOTES_OK='feynman-notes-v';
let LG=[];   // the records, newest first
function ndb(){return new Promise((ok,no)=>{const r=indexedDB.open('feynman-notes',2);r.onupgradeneeded=e=>{const d=r.result;if(e.oldVersion<1){d.createObjectStore('log',{keyPath:'id'});d.createObjectStore('ans',{keyPath:['sid','k']})}d.createObjectStore('rev',{keyPath:['sid','k']})};r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)})}
// one transaction after another, so a read always sees the writes before it
let noteQ=Promise.resolve();
function ntx(mode,fn){
  const run=async()=>{
    const db=await ndb();
    try{return await new Promise((ok,no)=>{const t=db.transaction(['log','ans','rev'],mode),q=fn(t.objectStore('log'),t.objectStore('ans'),t.objectStore('rev'));t.oncomplete=()=>ok(q?.result);t.onerror=t.onabort=()=>no(t.error||new Error('storage'))})}
    finally{db.close()}
  };
  const p=noteQ.then(run,run);noteQ=p.catch(()=>{});return p;
}
const rowsOf=sid=>IDBKeyRange.bound([sid,-1],[sid,1e9]);   // k = -1 is the closed-book recall
const loadLog=()=>LG;
const noted=new Map();   // what this tab last wrote per row, so only changes are written
function keepNotes(o){
  if(!o?.sid||!answered(o))return;
  const p=pendingOf(o),rows=[],add=r=>{const id=r.sid+'/'+r.k,s=JSON.stringify(r);if(noted.get(id)!==s){noted.set(id,s);rows.push(r)}};
  o.res.forEach((r,k)=>{const pd=p?.k===k?p:null;if(r?.rounds?.length||pd)add({sid:o.sid,k,q:r?.q||pd.q,points:r?.points||[],rounds:r?.rounds||[],src:forAI(o.chunks[k]||{t:''}).trim().slice(0,4000),...(pd?{pending:pd}:{})})});
  if(o.recall?.a)add({sid:o.sid,k:-1,recall:o.recall});
  const rec=logRec(o),old=LG.find(r=>r.id===rec.id),{at:_,...was}=old||{},newRec=JSON.stringify(was)!==JSON.stringify(rec);
  if(!rows.length&&!newRec)return;
  if(newRec)LG=[{...rec,at:Date.now()},...LG.filter(r=>r.id!==rec.id)];
  const at=LG.find(r=>r.id===rec.id);
  ntx('readwrite',(l,a)=>{
    l.put(at);
    // a tab that is behind must not replace a row that has more answers
    for(const r of rows){const g=a.get([r.sid,r.k]);g.onsuccess=()=>{if(!((g.result?.rounds?.length||0)>(r.rounds?.length||0)))a.put(r)}}
  }).then(()=>storeWarn('notes',false),e=>{console.error(e);rows.forEach(r=>noted.delete(r.sid+'/'+r.k));storeWarn('notes',true)});
  if(!keepNotes.asked){keepNotes.asked=true;try{navigator.storage?.persist?.().catch(()=>{})}catch{}}
}
const notesOf=sid=>ntx('readonly',(l,a)=>a.getAll(rowsOf(sid)));
async function logLoad(){
  try{
    const o={},into=(k,q)=>{q.onsuccess=()=>{o[k]=q.result}};
    await ntx('readonly',(l,a,r)=>{into('log',l.getAll());into('keys',a.getAllKeys());into('rev',r.getAll())});
    const a=o.log.sort((x,y)=>y.at-x.at),same=JSON.stringify(a)===JSON.stringify(LG);
    LG=a;AK=new Set(o.keys.map(k=>k.join('/')));RV=new Map(o.rev.map(v=>[rvId(v),v]));
    if(!same)showLog();showReview();updStatus();
  }catch(e){console.warn(e)}
}
async function logDel(id){
  LG=LG.filter(r=>r.id!==id);for(const k of noted.keys())if(k.startsWith(id+'/'))noted.delete(k);
  for(const k of RV.keys())if(k.startsWith(id+'/'))RV.delete(k);
  try{await ntx('readwrite',(l,a,r)=>{l.delete(id);a.delete(rowsOf(id));r.delete(rowsOf(id))})}catch(e){console.error(e);toast('沒有刪除成功')}
}
// once per browser: records used to sit in localStorage, and answers only in the last two readings
async function logMove(){
  if(localStorage.getItem(NOTES_OK))return;
  const old=(a=>Array.isArray(a)?a.filter(r=>r?.id&&Array.isArray(r.items)):[])(readKey(LOG_OLD));
  await ntx('readwrite',l=>{old.forEach(r=>l.put(r))});
  LG=[...old].sort((x,y)=>y.at-x.at);
  for(const o of [loadLast(),loadSaved()])if(o?.sid)keepNotes(o);
  await noteQ;
  if(storeBad.notes)return;
  localStorage.setItem(NOTES_OK,'1');localStorage.removeItem(LOG_OLD);
}

/* a save that failed is said out loud, and stays on screen until one works again */
const storeBad={main:false,notes:false};
function storeWarn(k,on){
  if(storeBad[k]===on)return;storeBad[k]=on;
  let el=$('#sv');const {main,notes}=storeBad;
  if(!main&&!notes){el?.remove();return}
  if(!el){el=document.createElement('div');el.id='sv';el.setAttribute('role','alert');$('#main').before(el)}
  el.innerHTML=`<span>${main&&notes?'這個瀏覽器存不進去了。關掉頁面後,新寫的回答會不見。':main?'讀到哪裡存不進去,關掉頁面後要從較早的段落開始。你的回答有存到「讀過的」。':'回答目前只存在這份進度裡,讀下一份之後就找不回來。'}</span>${notes?ui.button('複製到目前為止的筆記',{id:'svc'}):''}`;
  const b=$('#svc');if(b)b.onclick=async()=>{const md=notesFull({avg:meanScore(S),focus:focusOf(S)});try{await navigator.clipboard.writeText(md);toast('已複製')}catch{toast('這裡不能複製,讀完後在總結頁複製筆記')}};
}

// back in a tab that was left open: go on from where the other tab got to. Never during writing or grading
function catchUp(){
  if(document.hidden||viewing||W||chatCtl||!['read','fb','break','warm','pause','rfb'].includes(S.phase)||!behind())return;
  const o=stored(S.sid);if(!o)return;
  if(o.phase==='done'){S=blank();PDF=null;T=null;renderSetup();toast('這份已經在另一個分頁結束了');return}
  gradeCtl?.abort();T=null;Object.assign(S,o);toast('已接上另一個分頁的進度');resume();
}

const newId=()=>Date.now().toString(36)+Math.floor(Math.random()*1296).toString(36);
const handled=r=>!!(r?.rounds?.length||r?.skip);
const nextOpen=o=>pendingOf(o)?.k??o.chunks.findIndex((c,k)=>!handled(o.res[k]));   // first chunk not read yet, or one waiting for its grade; -1 when finished
const goOnText=o=>pendingOf(o)?`批改第 ${nextOpen(o)+1} 段,接著讀`:`從第 ${nextOpen(o)+1} 段繼續`;
const meanScore=o=>{const v=o.res.map(chunkScore).filter(x=>x!=null);return v.length?Math.round(v.reduce((a,b)=>a+b,0)/v.length):0};
// same id = same reading: going on after an early stop updates the record instead of adding one
function logRec(o){
  const one=(t,n)=>{t=String(t||'').replace(/\s+/g,' ').trim();return t.length>n?t.slice(0,n)+'…':t};
  return {id:o.sid,title:one(o.title||'未命名',120),depth:o.depth,...(o.scope?.part||o.scope?.had?.length?{part:someNames(o.scope.names,2)}:{}),done:o.res.filter(handled).length,n:o.chunks.length,avg:meanScore(o),...(o.recall?.score!=null?{recall:o.recall.score}:{}),
    items:o.res.map((r,k)=>r?.rounds?.length?{k,v:chunkScore(r),q:one(r.rounds[0].q,140),g:one(lastGap(r),140)}:null).filter(Boolean)};
}
const logDay=t=>{const d=new Date(t);return `${d.getFullYear()}/${d.getMonth()+1}/${d.getDate()}`};
const logLine=r=>`${logDay(r.at)}・${DEPTH[r.depth]?.name||''}${r.part?`(${r.part})`:''}・${r.done} / ${r.n} 段・${r.items.length?'理解 '+r.avg:'還沒批改'}${r.recall!=null?`・閉卷回想 ${r.recall}`:''}`;
const byChunk=rows=>[...rows].sort((a,b)=>(a.k<0?1e9:a.k)-(b.k<0?1e9:b.k));
function logMd(r,rows=[]){
  const head=`# ${r.title}\n${logLine(r)}\n\n`;
  if(!rows.length)return head+r.items.map(x=>`- 第 ${x.k+1} 段(${x.v} 分)${x.q}${x.g?`\n  - 缺口:${x.g}`:''}`).join('\n')+'\n';
  return head+byChunk(rows).map(x=>x.k<0?`## 閉卷回想${x.recall.score!=null?`(${x.recall.score} 分)`:''}\n${x.recall.a}\n${x.recall.feedback?`\n> ${x.recall.feedback}\n`:''}`
    :`## 第 ${x.k+1} 段${x.rounds.length?`(${chunkScore(x)} 分)`:''}\n`+[...x.rounds.map(roundMd),...(x.pending?[`**Q:** ${x.pending.q}\n\n${x.pending.a}\n\n> 還沒批改`]:[])].join('\n\n')+(x.points.length?`\n\n要點:\n${x.points.map(p=>'- '+p).join('\n')}`:'')+'\n'+rvMd(r.id,x.k)).join('\n');
}
// everything written in one reading, chunk by chunk
function answersHTML(rows){
  const one=(q,a,rest)=>`<p class="lq">${esc(q)}</p><div class="ans">${esc(a||'(空白)')}</div>${rest}`;
  return byChunk(rows).map(x=>x.k<0?`<section><h3>閉卷回想${x.recall.score!=null?`(${x.recall.score} 分)`:''}</h3><div class="ans">${esc(x.recall.a)}</div>${x.recall.feedback?`<p>${esc(x.recall.feedback)}</p>`:'<p class="small">還沒批改</p>'}</section>`
    :`<section><h3>第 ${x.k+1} 段${x.rounds.length?`(${chunkScore(x)} 分)`:''}</h3>${x.rounds.map(y=>one(y.q,y.a,ui.good(y)+ui.fix(y))).join('')}${x.pending?one(x.pending.q,x.pending.a,'<p class="small">還沒批改</p>'):''}${ui.refs(x.rounds)}${rvHTML(x.sid,x.k)}</section>`).join('');
}
const LOG_FIRST=5;
// readings in progress have their own boxes above, so they are left out here
const logShown=()=>{const id=loadSaved()?.sid;return LG.filter(r=>r.id!==id&&!PK.some(x=>x.sid===r.id))};
// the last summary can be opened again from its record
async function openLast(){
  const last=loadLast();if(!last)return;
  viewing=true;S=Object.assign(blank(),last);PDF=null;
  if(S.file?.kind==='pdf'){$('#main').innerHTML=`<div class="wrap narrow">${ui.wait('載入上次的 PDF…')}</div>`;await restorePdf()}
  await packBack();goDone();
}
function logHTML(a,last){
  if(!a.length)return '';
  return `<section class="log" id="log"><h2>讀過的 ${a.length} 份</h2>${rvStat(a)}${a.map((r,i)=>`<details data-i="${i}"${i>=LOG_FIRST?' hidden':''}><summary><span class="lt">${esc(r.title)}</span><span class="small">${esc(logLine(r))}</span></summary>
    <ol class="pts">${r.items.map(x=>`<li value="${+x.k+1}"><b>${+x.v} 分</b> ${esc(x.q)}${x.g?`<br><span class="small">缺口:${esc(x.g)}</span>`:''}</li>`).join('')}</ol><div class="la" hidden></div>
    <div class="row actions tight">${r.id===last?.sid?(nextOpen(last)>=0?ui.button(goOnText(last),{id:'olon'}):'')+ui.button('打開總結',{id:'olast'}):''}${ui.button('看我的回答',{kind:'lw',attrs:'hidden aria-expanded="false"'})}${ui.button('複製這份記錄',{kind:'lc'})}${ui.button('刪除',{kind:'ld ghost'})}</div><div class="lo"></div></details>`).join('')}
    ${a.length>LOG_FIRST?ui.button(`看全部 ${a.length} 份`,{id:'lall',kind:'ghost'}):''}</section>`;
}
function showLog(){
  const box=$('#logbox');if(!box)return;
  const a=logShown(),last=loadLast();
  if(last?.sid&&!a.some(r=>r.id===last.sid)&&loadSaved()?.sid!==last.sid)a.unshift({at:last.at||Date.now(),...logRec(last)});   // the record is not loaded yet, or could not be stored
  box.innerHTML=logHTML(a,last);$('#intro').hidden=!isNew();
  box.querySelectorAll('details').forEach(d=>{
    const r=a[+d.dataset.i],$d=s=>d.querySelector(s);let rows=[];
    d.addEventListener('toggle',async()=>{
      if(!d.open)return;math(d);
      try{rows=await notesOf(r.id)}catch(e){console.warn(e)}
      $d('.lw').hidden=!rows.length;   // records from before answers were kept have none
    },{once:true});
    $d('.lw').onclick=()=>{
      const la=$d('.la'),show=la.hidden,b=$d('.lw');
      if(show&&!la.firstChild){la.innerHTML=answersHTML(rows);math(la)}
      la.hidden=!show;$d('.pts').hidden=show;b.textContent=show?'收起回答':'看我的回答';b.setAttribute('aria-expanded',show);
      if(!show)d.scrollIntoView({block:'nearest'});
    };
    $d('.lc').onclick=async()=>{const md=logMd(r,rows);
      try{await navigator.clipboard.writeText(md);toast('已複製這份記錄')}
      catch{const t=document.createElement('textarea');t.readOnly=true;t.value=md;$d('.lo').replaceChildren(t);t.select();toast('請從下方框框手動複製')}};
    confirmTap($d('.ld'),rowsLabel,()=>{if(r.id===loadLast()?.sid){dropLast();idbClean()}logDel(r.id);showLog();showReview()});
  });
  if($('#olast'))$('#olast').onclick=openLast;
  if($('#olon'))restart($('#olon'),()=>{S=Object.assign(blank(),loadLast());PDF=null;goOn()});
  const m=$('#lall');if(m)m.onclick=()=>{box.querySelectorAll('details').forEach(d=>{d.hidden=false});m.remove()};
}
const rowsLabel='連回答一起刪,再按一次';
// pick an unfinished reading up again at the first chunk that has no answer
function goOn(){
  const k=nextOpen(S);if(k<0)return;
  viewing=false;S.idx=k;S.recall=null;S.phase='read';const at=S.at;save();dropLast();resume(at);
}
