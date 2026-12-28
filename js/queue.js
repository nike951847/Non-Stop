/* Non-stop · reading list: things to read later, kept in this browser. One is offered at a time; no dates, no reminders */
const Q_MAX=10, Q_EXT=/\.(pdf|pptx|txt|md|markdown|x?html?|zip)$/i;
// list: what the start screen shows. body: the file or text itself, read only when it is opened
let QL=[], qid=null;   // qid: the item now open on the start screen; it leaves the list when reading starts
function qdb(){return new Promise((ok,no)=>{const r=indexedDB.open('feynman-queue',1);r.onupgradeneeded=()=>{r.result.createObjectStore('list',{keyPath:'id'});r.result.createObjectStore('body')};r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)})}
async function qtx(mode,fn){
  const db=await qdb();
  try{return await new Promise((ok,no)=>{const t=db.transaction(['list','body'],mode),q=fn(t.objectStore('list'),t.objectStore('body'));t.oncomplete=()=>ok(q?.result);t.onerror=t.onabort=()=>no(t.error||new Error('storage'))})}
  finally{db.close()}
}
async function qLoad(){try{QL=(await qtx('readonly',l=>l.getAll())).sort((a,b)=>a.ord-b.ord)}catch(e){console.warn(e);QL=[]}showQueue()}
const qPut=(it,body)=>qtx('readwrite',(l,b)=>{l.put(it);if(body!==undefined)b.put(body,it.id)});
async function qDel(id){await qtx('readwrite',(l,b)=>{l.delete(id);b.delete(id)});QL=QL.filter(x=>x.id!==id);if(qid===id)qid=null}
const hashOf=s=>{let h=5381;for(let i=0;i<s.length;i++)h=(h*33^s.charCodeAt(i))>>>0;return s.length+':'+h};

/* ---------- adding ---------- */
// returns 'added', 'same' or 'full'; throws when the browser has no room
async function qAdd(it,body){
  if(QL.some(x=>x.sig===it.sig))return 'same';
  if(QL.length>=Q_MAX)return 'full';
  it={id:newId()+QL.length,ord:Math.max(Date.now(),...QL.map(x=>x.ord+1)),...it};
  await qPut(it,body);QL.push(it);
  try{navigator.storage?.persist?.().catch(()=>{})}catch{}
  return 'added';
}
async function qAddFile(f){
  const ext=f.name.split('.').pop().toLowerCase(),name=f.name.replace(/\.[^.]+$/,'');
  if(ext==='pdf'||ext==='pptx')return qAdd({kind:ext,title:name,sig:pdfKey(f)},{name:f.name,type:f.type,buf:await f.arrayBuffer()});
  const r=await textFile(f);if(!r.text.trim())throw new Error('空白檔案');
  return qAddText(r);
}
const qAddText=r=>qAdd({kind:'text',title:(r.title||'').slice(0,120)||'未命名',u:mdUnits(r.text),sig:hashOf(r.text.trim())},{text:r.text,md:!!r.md,...(r.imgs?.length?{imgs:r.imgs}:{})});
const Q_FULL=`待讀最多 ${Q_MAX} 篇,先刪掉一篇再存`;
const qErr=e=>{console.error(e);return e?.name==='QuotaExceededError'?'瀏覽器空間不夠,先刪掉幾篇再存':'沒有存成功:'+(e?.message||e)};
async function qAddFiles(fs){
  const c={added:0,same:0,full:0,bad:0};let err='';
  busy('存到待讀…');
  for(const f of fs){
    if(!Q_EXT.test(f.name)){c.bad++;continue}
    try{c[await qAddFile(f)]++}catch(e){c.bad++;err=qErr(e)}
  }
  toast([c.added?`已存 ${c.added} 篇到待讀`:'',c.same?`${c.same} 篇已經在清單裡`:'',c.full?`${c.full} 篇沒存,${Q_FULL}`:'',c.bad?(err||`${c.bad} 個檔案不支援`):''].filter(Boolean).join(';'));
  busy('');showQueue();qProbe();
}
// saves what is on the start screen, then clears it
async function qKeep(){
  const b=$('#keep'),url=S.file?'':soleUrl(S.text),old=QL.find(x=>x.id===qid);if(b)b.disabled=true;
  try{
    let r;
    if(old&&!(old.kind==='url'&&!url))r='same';
    else{
      if(old)await qDel(old.id);   // a saved link gets its content
      if(S.file){if(!lastFile)throw new Error('請重新選一次檔案');r=await qAddFile(lastFile)}
      else if(url)r=await qAdd({kind:'url',title:url.replace(/^https?:\/\/(www\.)?/i,'').slice(0,120),url,sig:url});
      else r=await qAddText({text:S.text,md:S.md,imgs:packNow()?.rec.imgs,title:S.title||(S.md||isMd(S.text)?mdTitle(S.text):S.text.trim().split('\n')[0].slice(0,60))});
    }
    if(r==='full'){toast(Q_FULL);if(b)b.disabled=false;return}
    qid=null;S=blank();PDF=null;renderSetup();toast(r==='same'?'已經在待讀清單裡':'已存到待讀');qProbe();
  }catch(e){toast(qErr(e));if(b)b.disabled=false}
}
// file names like 2401.01234 say little: read the title and page count from the PDF, in the background
let probing=false;
async function qProbe(){
  if(probing)return;probing=true;
  try{
    for(let it;it=QL.find(x=>x.kind==='pdf'&&!x.pages&&!x.err);){
      let doc;
      try{
        const b=await qtx('readonly',(l,s)=>s.get(it.id));
        await loadScript(PDFW);await loadScript(PDFJS);
        doc=await window.pdfjsLib.getDocument({data:new Uint8Array(b.buf),isEvalSupported:false}).promise;
        it.title=(await pdfTitle(doc))||it.title;it.pages=doc.numPages;
      }catch(e){console.warn(e);if(!window.pdfjsLib)return;it.err=1}
      finally{doc?.destroy?.()}
      if(QL.includes(it)){await qPut(it);showQueue()}
    }
  }catch(e){console.warn(e)}finally{probing=false}
}
async function pdfTitle(doc){
  const pg=await doc.getPage(1),H=pg.getViewport({scale:1}).height,I=(await pg.getTextContent()).items.filter(x=>x.str.trim()&&Math.abs(x.transform[1])<1&&x.transform[5]>H*.45);
  const sz=x=>Math.hypot(x.transform[2],x.transform[3]),big=Math.max(0,...I.map(sz)),t=I.filter(x=>sz(x)>big*.93).map(x=>x.str.trim()).join(' ').replace(/\s+/g,' ').trim();
  if(t.length>=6&&t.length<=200&&/\p{L}{2}/u.test(t))return t.slice(0,120);
  const m=String((await doc.getMetadata().catch(()=>null))?.info?.Title||'').trim();
  return m.length>=6&&!/untitled|\.(docx?|tex|pptx?|dvi|indd)\b|^microsoft/i.test(m)?m.slice(0,120):'';
}

/* ---------- start screen ---------- */
const qInfo=x=>x.kind==='url'?'只有連結,還沒有內容':x.err?'這個檔案打不開':`${D().name}・`+(x.kind==='text'?sitText(planSecs(x.u)):x.kind==='pptx'?'PPTX':x.pages?`PDF ${x.pages} 頁`:'PDF');
const qActs=(x,top)=>`${x.kind==='url'?`<a class="btn" href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">打開連結</a>${ui.button('貼上內容',{kind:'qp'})}`:ui.button('開始',{kind:top?'qo go':'qo'})}${top&&QL.length>1?ui.button('換一篇',{kind:'qn ghost'}):''}${ui.button('刪除',{kind:'qdel ghost'})}`;
// one card on top: the reading in progress has its own; else the latest one put aside; else the next one to read. Everything else is folded
function queueHTML(){
  const saved=!!loadSaved(),P=parkShown(),open=S.file||S.text?.trim()?QL.find(x=>x.id===qid):null,L=QL.filter(x=>x!==open);   // open: already below
  const pt=saved?null:P[0],qt=saved||pt?null:L.find(x=>x.kind!=='url'&&!x.err)||L[0],pr=P.filter(x=>x!==pt),qr=L.filter(x=>x!==qt);
  const card=(at,k,t,i,a)=>`<div class="file next" ${at}><p class="small">${k}</p><b>${esc(t)}</b><span class="small qi">${esc(i)}</span><div class="row">${a}</div></div>`;
  const row=(at,t,i,a)=>`<div class="qrow" ${at}><b>${esc(t)}</b><span class="small qi">${esc(i)}</span><div class="row">${a}</div></div>`;
  const h=t=>pr.length&&qr.length?`<h2>${t}</h2>`:'';
  return (pt?card(`data-p="${esc(pt.sid)}"`,'讀到一半',pt.title,pInfo(pt),pActs(true)):'')
    +(qt?card(`data-q="${esc(qt.id)}"`,'下一篇',qt.title,qInfo(qt),qActs(qt,true)):'')
    +(pr.length||qr.length?`<details class="qrest"${qOpenAll?' open':''}><summary>${[pr.length?`其他讀到一半的 ${pr.length} 篇`:'',qr.length?qt?`還有 ${qr.length} 篇待讀`:`待讀 ${qr.length} 篇`:''].filter(Boolean).join('・')}</summary>
      ${pr.length?h('讀到一半的')+pr.map(x=>row(`data-p="${esc(x.sid)}"`,x.title,pInfo(x),pActs())).join(''):''}${qr.length?h('待讀')+qr.map(x=>row(`data-q="${esc(x.id)}"`,x.title,qInfo(x),qActs(x))).join(''):''}</details>`:'');
}
let qOpenAll=false;
function showQueue(){
  const el=$('#queue');if(!el)return;
  el.innerHTML=queueHTML();
  const d=el.querySelector('.qrest');if(d)d.ontoggle=()=>{qOpenAll=d.open};
  bindParked(el);showReview();
  el.querySelectorAll('[data-q]').forEach(r=>{
    const x=QL.find(y=>y.id===r.dataset.q),on=(c,f)=>{const b=r.querySelector(c);if(b)f(b)};
    on('.qo',b=>{b.onclick=()=>{b.disabled=true;qOpen(x).finally(()=>{b.disabled=false})}});
    on('.qn',b=>{b.onclick=async()=>{x.ord=Math.max(...QL.map(y=>y.ord))+1;QL.sort((a,c)=>a.ord-c.ord);showQueue();$('#queue .qn')?.focus();try{await qPut(x)}catch(e){console.warn(e)}}});
    on('.qdel',b=>confirmTap(b,'再按一次刪除',async()=>{try{await qDel(x.id);showQueue()}catch(e){toast(qErr(e))}}));
    on('.qp',b=>{b.onclick=()=>{S=blank();PDF=null;qid=x.id;renderSetup();const t=$('#src');t.placeholder='把這篇的內容貼在這裡。';t.focus();t.scrollIntoView({block:'center'})}});
  });
}
const qTimes=()=>document.querySelectorAll('#queue [data-q]').forEach(r=>{const x=QL.find(y=>y.id===r.dataset.q);if(x)r.querySelector('.qi').textContent=qInfo(x)});
async function qOpen(x){
  let b=null;
  try{b=await qtx('readonly',(l,s)=>s.get(x.id))}catch(e){console.warn(e)}
  if(!b){toast('找不到這篇的內容,瀏覽器可能已經清掉了');return}
  S=blank();PDF=null;
  if(b.buf){
    $('#main').innerHTML=`<div class="wrap narrow">${ui.wait('打開檔案…','busy')}</div>`;
    if(!await loadFile(new File([b.buf],b.name,{type:b.type||''}),true)){S=blank();renderSetup();return}
    if(x.pages&&x.title&&!S.layout?.meta?.title)S.title=x.title;
  }else{S.text=b.text;S.md=b.md;S.title=x.title;usePack(b.text,b.imgs)}
  qid=x.id;
  // with sections to choose from, choose first; the item stays in the list until the reading starts
  if(S.depth!=='skim'&&sections()){chooseSecs();return}
  if(aiState!=='on'||!buildChunks().length)return renderSetup();
  try{await parkSaved()}catch(e){console.error(e);renderSetup();return}   // the start button asks before anything is lost
  start();
}
// reading has started: the item leaves the list once its PDF or pictures are safely stored with the reading
async function qStarted(){
  const id=qid;qid=null;if(!id)return;
  try{
    if(S.file?.kind==='pdf'){const key=S.file.key;await pdfSaved;if(!(await idbGet(key)))return}
    if(S.pack){const key=S.pack;await pdfSaved;if(!(await idbHas(key)))return}
    await qDel(id);
  }catch(e){console.warn(e)}
}
// paste works anywhere on the start screen; copied files count too
document.addEventListener('paste',e=>{
  if(S.phase!=='setup'||e.defaultPrevented)return;
  const fs=[...(e.clipboardData?.files||[])].filter(f=>Q_EXT.test(f.name));
  if(fs.length){e.preventDefault();takeFiles(fs);return}
  if(['TEXTAREA','INPUT'].includes(e.target.tagName)||!$('#src'))return;
  const t=$('#src');t.focus();t.setSelectionRange(t.value.length,t.value.length);
  if(!takeClip(e,e.clipboardData)){e.preventDefault();typeIn(e.clipboardData.getData('text/plain'))}
  t.scrollIntoView({block:'center'});
});
const takeFiles=fs=>fs.length>1?qAddFiles([...fs]):fs[0]&&loadFile(fs[0]);
