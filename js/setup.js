/* Non-stop · header, setup screen, file loading */
/* ---------- header ---------- */
function chunkScore(r){if(!r?.rounds?.length)return null;return Math.round(r.rounds.reduce((s,x)=>s+x.score,0)/r.rounds.length)}
const FIN=['done','recall','rgrade','rfb'];
function pips(){
  const pdf=S.file?.kind==='pdf',R=document.documentElement;
  R.classList.toggle('paper',pdf);
  if(pdf)R.style.setProperty('color-scheme','light','important');else R.style.removeProperty('color-scheme');
  $('#quit').hidden=['setup','done'].includes(S.phase);
  const box=$('#pips');
  if(S.phase==='setup'||!S.chunks.length){box.innerHTML='';return}
  // done = chunks already left behind; a break sits after its chunk, so that chunk counts as done
  const n=S.chunks.length,fin=FIN.includes(S.phase),gap=['break','warm'].includes(S.phase);
  const done=fin?S.res.filter(r=>r?.rounds?.length||r?.skip).length:Math.min(n,S.idx+(gap?1:0));
  const cur=fin||gap?0:1;
  if(!$('#prog'))box.innerHTML=ui.progress(n,done,cur);   // first paint has no transition; later changes draw the stroke
  const pr=$('#prog'),tr=pr.querySelector('.track');
  tr.style.setProperty('--n',n);tr.style.setProperty('--done',done);tr.style.setProperty('--cur',cur);
  pr.setAttribute('aria-valuemax',n);pr.setAttribute('aria-valuenow',done);
  $('#pc').textContent=`${done} / ${n}`;
  $('#pw').textContent=`已寫 ${nf(S.chars)} 字`;
  $('#ps').textContent=S.grace&&(S.streak||0)>=3?`連續 ${S.streak} 段沒被清空`:'';
}
// one line under the progress bar for 3 seconds
let mst;function milestone(m){const el=$('#ms');if(!el)return;el.textContent=m;el.classList.add('on');clearTimeout(mst);mst=setTimeout(()=>{el.classList.remove('on');el.textContent=''},3000)}
let tt;function toast(m){const t=$('#toast');t.textContent=m;t.classList.add('on');clearTimeout(tt);tt=setTimeout(()=>t.classList.remove('on'),3200)}

/* ---------- SETUP ---------- */
const ledeText=()=>`每段先讀,再看著原文、用自己的話回答 Claude 的問題。${S.grace?`開始寫就不能停:停 ${S.grace} 秒文字就清空,馬上再打 ${BACK_N} 個字才會回來。`:'停筆不會清空文字。'}`;
// nothing read here yet: the start screen explains itself
const isNew=()=>!LG.length&&!PK.length&&!loadSaved()&&!loadLast();
function renderSetup(){
  S.phase='setup';viewing=false;mySync();pips();
  const saved=loadSaved(),last=loadLast();
  if(last&&!last.sid){last.sid=newId();keepNotes(last);try{localStorage.setItem(LAST,JSON.stringify(last))}catch{}}   // summary from before records existed
  $('#main').innerHTML=`<div class="wrap narrow home">
  <div id="intro"><h1>讀一段,講一段</h1><p class="lede" id="lede">${ledeText()}</p></div>
  ${saved?`<div class="file next"><p class="small">上次讀到第 ${saved.idx+1}/${saved.chunks.length} 段</p><b>${esc(saved.title||'未命名')}</b><div class="row">${saved.file?.kind==='pdf'?`<button id="resume" class="go">繼續</button><button id="repdf" hidden>重新選 PDF 繼續</button><input id="fi2" type="file" accept=".pdf,application/pdf" hidden>`:'<button id="resume" class="go">繼續</button>'}<button id="drop" class="ghost">捨棄</button></div></div>`:''}
  <div id="rvbox"></div>
  <div id="queue"></div>
  ${S.file?`<div class="file"><b>${esc(S.file.name)}</b><span class="small">${esc(S.file.info)}</span><button id="rmfile" class="ghost">移除</button></div>`
   :`<textarea id="src" rows="2" spellcheck="false" aria-label="要讀的文章" placeholder="貼上文章或網頁內容,或選 PDF、PPTX、Markdown、HTML、TXT、ZIP">${esc(S.text)}</textarea><p class="small hint" id="uh" aria-live="polite" hidden></p>`}
  <div class="row actions tight"><button id="pick">選檔案</button>${S.file?'':'<button id="demo" class="ghost">放範例試試</button>'}<span class="small" id="busy"></span><input id="fi" type="file" multiple accept=".pdf,.pptx,.txt,.md,.markdown,.html,.htm,.zip,application/pdf" hidden></div>
  <div id="secs"></div>
  <div class="seg" id="mseg" role="radiogroup" aria-label="這次讀多久">${MINS.map(m=>`<button role="radio" data-m="${m}" aria-checked="${S.mins===m}">${m} 分鐘</button>`).join('')}</div>
  <div class="seg" id="dseg" role="radiogroup" aria-label="閱讀深度">${Object.entries(DEPTH).map(([k,d])=>`<button role="radio" data-k="${k}" aria-checked="${S.depth===k}">${d.name}</button>`).join('')}</div>
  <p class="small" id="dds">${dsText()}</p>
  <div id="exrow" hidden><label class="row chk nowrap"><input id="exo" type="checkbox"> 每段附上 Claude 的解釋</label><p class="small" id="exn"></p></div>
  <div class="row actions"><button id="start" class="go">開始閱讀</button><button id="keep">存到待讀</button><span id="est"></span></div>
  <p class="status" id="st"></p>
  <div id="mybox"></div>
  <div id="howbox"></div>
  <div id="logbox"></div>
  </div>`;
  showMy();showHow();showLog();showReview();logLoad();showQueue();pLoad();idbClean();
  const on=(id,ev,fn)=>{const el=$(id);if(el)el.addEventListener(ev,fn)};
  on('#src','input',e=>{S.text=e.target.value;S.prior=null;S.had=null;if(!S.text.trim()){S.title='';S.md=false;S.pack='';S.exPick=null;if(QL.find(x=>x.id===qid)?.kind!=='url')qid=null}updEst()});
  on('#src','paste',e=>takeClip(e,e.clipboardData));
  document.querySelectorAll('#mseg button').forEach(b=>b.onclick=()=>{S.mins=+b.dataset.m;document.querySelectorAll('#mseg button').forEach(x=>x.setAttribute('aria-checked',x===b));savePrefs();updEst();qTimes()});
  document.querySelectorAll('#dseg button').forEach(b=>b.onclick=()=>{S.depth=b.dataset.k;document.querySelectorAll('#dseg button').forEach(x=>x.setAttribute('aria-checked',x===b));$('#dds').textContent=dsText();savePrefs();updEst();qTimes()});
  on('#pick','click',()=>$('#fi').click());
  on('#fi','change',e=>takeFiles(e.target.files));
  on('#keep','click',qKeep);
  on('#exo','change',e=>{if(isOwn())S.exPick=e.target.checked;S.explain=e.target.checked;savePrefs();updEst();qTimes()});
  on('#demo','click',()=>{qid=null;S.prior=null;S.had=null;S.md=false;S.pack='';S.text=SAMPLE;S.title='範例:公車為什麼常常一次來兩班';$('#src').value=SAMPLE;updEst()});
  const m=$('#main');
  m.ondragover=e=>{e.preventDefault();$('#src')?.classList.add('over')};
  m.ondragleave=()=>$('#src')?.classList.remove('over');
  m.ondrop=e=>{e.preventDefault();$('#src')?.classList.remove('over');const fs=e.dataTransfer.files;if(S.phase!=='setup')return;if(fs.length)takeFiles(fs);else if($('#src')){$('#src').focus();if(!takeClip(e,e.dataTransfer))typeIn(e.dataTransfer.getData('text/plain'))}};
  on('#rmfile','click',()=>{qid=null;S.prior=null;S.had=null;S.file=null;S.blocks=null;S.layout=null;PDF=null;renderSetup()});
  restart($('#start'),start);
  on('#resume','click',()=>{const o=loadSaved();if(!o){renderSetup();return}Object.assign(S,o);PDF=null;resume()});   // read again: another tab may have gone on since
  if($('#repdf'))idbHas(saved.file.key).then(y=>{const b=$('#repdf');if(b)b.hidden=y});   // only when the stored file is gone
  on('#repdf','click',()=>$('#fi2').click());
  on('#fi2','change',async e=>{const f=e.target.files[0];if(!f)return;
    try{const doc=await openPdf(f);if(f.name!==saved.file.name)toast('檔名和上次不同,頁面圖可能對不上。');Object.assign(S,saved);S.file.key=pdfKey(f);PDF=doc;resume()}
    catch(err){console.error(err);toast('讀取檔案失敗:'+(err.message||err));busy('');idbClean()}
    finally{pdfOpening=null}});
  if(saved)confirmTap($('#drop'),'再按一次捨棄',()=>{try{localStorage.removeItem(KEY)}catch{};if(saved.sid)pDel(saved.sid);renderSetup();if(answered(saved))toast('已捨棄,寫過的回答留在「讀過的」')});
  updEst();if(S.pack&&!packNow())packLoad().then(()=>updEst());
}
const minText=s=>Math.max(1,Math.round(s/60));
// longer than one sitting: says so before the reading starts
const sitText=s=>`約 ${minText(s)} 分鐘${s>S.mins*60+PAUSE_SLACK?`・分 ${Math.ceil((s-PAUSE_SLACK)/60/S.mins)} 次讀`:''}`;
let secOpen=null;   // null: open for a close reading only
// the start screen with the sections unfolded and in view
function chooseSecs(){
  secOpen=true;renderSetup();secOpen=null;
  const el=$('#secs');if(!el?.firstChild)return;
  el.scrollIntoView({block:'start'});el.querySelector('summary').focus({preventScroll:true});
}
function showSecs(L){
  const el=$('#secs');if(!el)return;
  if(!L||S.depth==='skim'){el.innerHTML='';el.dataset.sig='';return}
  const on=secOn(L),sig=S.depth+(S.had||[]).length+L.map(s=>s.name+s.u).join('|'),t=planT(L.reduce((n,s,i)=>n+(on[i]?s.u:0),0)),mins=s=>`${minText(s.u/10+s.u/t*askSecs())} 分`;
  if(el.dataset.sig!==sig){
    el.dataset.sig=sig;
    el.innerHTML=`<details class="secs"${secOpen??S.depth==='deep'?' open':''}><summary></summary>${L.map((s,i)=>`<label class="row chk nowrap"><input type="checkbox" data-i="${i}"><span class="sn">${esc(s.name)}${isHad(s)?'<span class="small">・讀過</span>':''}</span><span class="small num"></span></label>`).join('')}</details>`;
    el.querySelector('summary').onclick=()=>{secOpen=!el.firstChild.open};
    el.querySelectorAll('input').forEach(x=>x.onchange=()=>{const now=[...secOn(L)];now[+x.dataset.i]=x.checked;S.sel={sig:S.depth+'|'+L.map(s=>s.name+s.u).join('|'),on:now};updEst()});
  }
  const off=L.filter((s,i)=>!on[i]&&s.app).length;
  el.querySelector('summary').textContent=`要讀的章節:${on.filter(Boolean).length} / ${L.length}${off?'(不含附錄)':''}`;
  el.querySelectorAll('label').forEach((l,i)=>{l.firstChild.checked=on[i];l.lastChild.textContent=mins(L[i])});
}
function updEst(){
  const el=$('#est');if(!el)return;
  exSync();
  const uh=$('#uh'),url=S.file?'':urlHint(S.text);if(uh){uh.innerHTML=url;uh.hidden=!url;const h=uh.querySelector('.howgo');if(h)h.onclick=openHow}howCmds();
  const ch=url?[]:buildChunks(),n=ch.length;
  showSecs(url?null:sections());
  if($('#keep'))$('#keep').disabled=!(n||url);
  $('#exrow').hidden=!n;$('#exo').checked=S.explain;$('#exn').textContent=S.explain?'':(isOwn()?'這篇本身就是 Claude 寫的解釋,所以先不附。':'')+'讀的時候,看不懂的段落可以單獨請 Claude 解釋。';
  const np=ch.reduce((s,c)=>s+(c.pics||0),0);
  el.textContent=n?`共 ${n} 段・${sitText(estOf(ch))}${np?`・${np} 張圖`:''}`:!url&&$('#secs')?.firstChild?'至少選一節':'';
  useNow=n?useOf(n)+ch.reduce((s,c)=>s+sentPics(c).length,0)*picUse():0;updStatus();
}
let useNow=0;   // tokens the text on the start screen will take, roughly
function updStatus(){
  const st=$('#st'),b=$('#start');if(!st||!b)return;
  const n=/段/.test($('#est')?.textContent||'');
  st.className='status';
  if(aiState==='wait'){st.textContent=now()>8000?'還在連線 Claude…沒有登入,或不是用受邀的帳號打開時,會連不上。':'連線 Claude 中…';b.disabled=true;return}
  if(aiState!=='on'){st.className='status bad';st.textContent=aiState==='dead'?'這個頁面沒有取得使用 Claude 的權限。重新整理頁面,在詢問時按允許。':window.claude?'連不上 Claude,所以不能出題和批改。請登入 Claude,並用受邀的帳號打開;從公開連結進來時用不了 Claude。':'這個頁面要在 Claude App 或 claude.ai 裡開啟,才能出題和批改。';b.disabled=true;return}
  const first=isNew();
  st.textContent=(n&&useNow?`這次大約用 ${useText(useNow)}(估計,不含另外問 Claude),算在你自己的 Claude 額度裡。`:'出題和批改用的是你自己的 Claude 額度。')
    +(first?`第一次開始時會詢問是否允許。${n&&useNow>=2e5?`${S.depth==='skim'?'第一次用,建議先拿短一點的文章試':'第一次用,建議先選「略讀」或短一點的文章'};額度用完時寫好的回答會留著,之後可以接著讀。`:''}`:'');
  b.disabled=!n;
}

/* ---------- file loading ---------- */
const scriptP={};
const loadScript=src=>scriptP[src]||(scriptP[src]=new Promise((ok,no)=>{const s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=()=>{delete scriptP[src];no(new Error('無法載入解析器'))};document.head.append(s)}));
let lastFile=null, pdfSaved=Promise.resolve();   // the file on the start screen; the latest write of a PDF
function busy(m){const b=$('#busy');if(b)b.textContent=m}
async function textFile(f){
  const ext=f.name.split('.').pop().toLowerCase();if(ext==='zip')return zipText(f);
  const raw=await readText(f),name=f.name.replace(/\.[^.]+$/,''),web=/^x?html?$/.test(ext)||f.type==='text/html';
  return textOf(raw,web,web||ext==='md'||ext==='markdown',name,dataBlob);
}
// pic(ref): the picture a reference in the text points to
async function textOf(raw,web,md,name,pic){
  if(!md)return{text:raw,md,title:name};
  const r=await withPics(raw,web,pic);
  if(web&&!r.text.trim())throw new Error('這個 HTML 檔裡找不到內文');
  return{...r,md,title:(web?r.title:mdTitle(r.text))||name};
}
async function loadFile(f,quiet=false){
  const ext=(f.name.split('.').pop()||'').toLowerCase();
  S.prior=null;S.had=null;S.exPick=null;qid=null;let says='';
  try{
    if(ext==='pdf')await loadPdf(f);
    else if(ext==='pptx')await loadPptx(f);
    else if(['txt','md','markdown','html','htm','xhtml','zip'].includes(ext)||f.type.startsWith('text/')){
      const r=await textFile(f);
      S.text=r.text;S.md=r.md;S.title=r.title;S.file=null;S.blocks=null;S.layout=null;PDF=null;
      usePack(r.text,r.imgs);says=packSays(r);
    }
    else{toast('只支援 PDF、PPTX、Markdown、HTML、TXT、ZIP');return}
    lastFile=f;if(!quiet)renderSetup();if(says)toast(says);
    return true;
  }catch(e){console.error(e);toast('讀取檔案失敗:'+(e.message||e));busy('');idbClean()}
  finally{pdfOpening=null}
}
// older pages may not be UTF-8: follow the charset the file names
async function readText(f){
  const buf=await f.arrayBuffer(),head=new TextDecoder('latin1').decode(buf.slice(0,2048)),cs=/^text\/html$|^$/.test(f.type)||/html?$/i.test(f.name)?head.match(/<meta[^>]+charset=["']?([\w-]+)/i)?.[1]:'';
  try{return new TextDecoder(cs||'utf-8').decode(buf)}catch{return new TextDecoder().decode(buf)}
}
// puts text at the cursor and keeps undo working
function typeIn(t){
  const el=$('#src');if(!el||!t)return;el.focus();
  if(!document.execCommand('insertText',false,t)){el.setRangeText(t,el.selectionStart,el.selectionEnd,'end');el.dispatchEvent(new Event('input',{bubbles:true}))}
}
// pasted or dropped: a copied page or HTML source goes in as Markdown; anything else is left to the browser
function takeClip(e,dt){
  const el=$('#src'),r=fromClip(dt.getData('text/html'),dt.getData('text/plain'));
  const all=!el.value.trim()||(el.selectionStart===0&&el.selectionEnd===el.value.length);
  if(all){S.title='';S.md=false;S.pack=''}
  if(!r?.md)return false;
  e.preventDefault();if(all)S.title=r.title;
  typeIn(r.md);el.scrollTop=0;toast('已轉成 Markdown');return true;
}
function idb(){return new Promise((ok,no)=>{const r=indexedDB.open('feynman-read',1);r.onupgradeneeded=()=>r.result.createObjectStore('f');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)})}
// one stored PDF or set of pictures per reading that may still need it: the one in progress, those put aside, the last summary, the one on screen, and the one being opened
const pdfKey=f=>`${f.name}|${f.size}`;
async function idbPut(v){try{const heads=await parkHeads().catch(()=>null),db=await idb();await new Promise((ok,no)=>{const t=db.transaction('f','readwrite');const st=t.objectStore('f'),key=pdfKey(v);st.put(v,key);
  if(heads)prunePdfs(st,key,heads);t.oncomplete=ok;t.onerror=()=>no(t.error)})}catch(e){console.warn(e)}}
let pdfOpening=null;   // key of a PDF being read in; nothing else points at it yet
function prunePdfs(st,key,heads=[]){
  const keep=new Set([key,pdfOpening,...[...heads,...PK].map(x=>x.pdf),...[loadSaved(),loadLast(),S].filter(o=>o?.file?.kind==='pdf').map(o=>o.file.key||'pdf'),...[loadSaved(),loadLast(),S].map(o=>o?.pack)]);
  const ks=st.getAllKeys();ks.onsuccess=()=>ks.result.forEach(k=>{if(!keep.has(k))st.delete(k)});
}
// a discarded reading takes its PDF with it; runs each time the start screen is drawn
async function idbClean(){try{await pdfSaved;const heads=await parkHeads(),db=await idb();await new Promise((ok,no)=>{const t=db.transaction('f','readwrite');prunePdfs(t.objectStore('f'),null,heads);t.oncomplete=ok;t.onerror=()=>no(t.error)});db.close()}catch(e){console.warn(e)}}
async function idbHas(key='pdf'){try{const db=await idb();return await new Promise((ok,no)=>{const q=db.transaction('f').objectStore('f').count(key);q.onsuccess=()=>ok(q.result>0);q.onerror=()=>no(q.error)})}catch{return false}}
async function idbGet(key='pdf'){try{const db=await idb();return await new Promise((ok,no)=>{const q=db.transaction('f').objectStore('f').get(key);q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error)})}catch{return null}}
async function openPdfData(buf){
  busy('載入 PDF 解析器…');
  await loadScript(PDFW);await loadScript(PDFJS);
  blobCache.clear();zoomAt.clear();
  return window.pdfjsLib.getDocument({data:new Uint8Array(buf),isEvalSupported:false}).promise;
}
async function openPdf(f){
  pdfOpening=pdfKey(f);
  const buf=await f.arrayBuffer();
  pdfSaved=idbPut({name:f.name,size:f.size,buf:buf.slice(0)});
  return openPdfData(buf);
}
async function restorePdf(){
  if(PDF||S.file?.kind!=='pdf')return true;
  const r=await idbGet(S.file.key);
  if(!r||r.name!==S.file.name)return false;
  try{PDF=await openPdfData(r.buf.slice(0));return true}catch(e){console.error(e);return false}
}
async function loadPdf(f){
  const doc=await openPdf(f);
  const blocks=[],tcs=[],lines=[];
  for(let i=1;i<=doc.numPages;i++){
    busy(`解析第 ${i} / ${doc.numPages} 頁…`);
    const tc=await (await doc.getPage(i)).getTextContent();tcs.push(tc);
    let s='';for(const it of tc.items){s+=it.str;if(it.hasEOL)s+='\n'}
    s.split('\n').forEach(t=>lines.push({t,p:i}));
  }
  // drop the reference list; pages that hold nothing else go too
  const state=refStates(lines.map(x=>x.t),i=>lines[i].p>doc.numPages*.5,()=>false),cutSt=x=>x==='refs'||x==='end';
  for(let i=1,a=0;i<=doc.numPages;i++){
    let b=a;while(b<lines.length&&lines[b].p===i)b++;
    const st=state.slice(a,b),L=lines.slice(a,b),full=st.map((x,k)=>L[k].t.trim()?x:'').filter(Boolean);
    if(!(full.length?full.every(cutSt):cutSt(st[0])))blocks.push({t:clean(L.filter((_,k)=>!cutSt(st[k])).map(x=>x.t).join('\n')),p:i,...(st.includes('app')&&!st.includes('body')?{app:1}:{})});
    a=b;
  }
  const med=blocks.map(b=>units(b.t)).sort((a,b)=>a-b)[blocks.length>>1];
  const noText=blocks.every(b=>units(b.t)<8);
  PDF=doc;S.blocks=blocks;S.perPage=med<300;S.dense=false;S.layout=null;
  if(!S.perPage&&!noText){
    try{
      const r=await layoutPdf(doc,tcs),N0=doc.numPages;
      const u=r.blocks.reduce((a,b)=>a+units(b.t),0),u0=blocks.reduce((a,b)=>a+units(b.t),0);
      const messy=r.lay.pages.filter(p=>p.messy).length;
      // mostly messy pages: skip the paper layout and show whole pages next to the text
      if(messy>N0*.5){S.perPage=true;S.dense=true}   // cheat sheets and the like: page by page, like slides
      else if(r.blocks.length&&u>=u0*.5){S.blocks=r.blocks;S.layout=r.lay}
    }catch(e){console.error(e)}
  }
  S.file={name:f.name,key:pdfKey(f),kind:'pdf',info:`${doc.numPages} 頁・${S.dense?'版面複雜:整頁顯示,依深度把幾頁合成一段':S.perPage?'簡報:依深度把幾頁合成一段・附原頁面圖':S.layout?'論文:依字數分段・顯示對應的原文區塊,已去掉頁首頁尾、行號和註腳':'論文:依字數分段・附原頁面圖'}${noText?'・沒有文字,全靠看圖':''}`};
  S.title=(S.layout?.meta?.title||'').slice(0,120)||f.name.replace(/\.pdf$/i,'');
}
async function loadPptx(f){
  busy('載入 PPTX 解析器…');
  await loadScript(JSZ);
  const zip=await window.JSZip.loadAsync(f);
  const names=Object.keys(zip.files).filter(n=>/^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a,b)=>+a.match(/\d+/)[0]-+b.match(/\d+/)[0]);
  const blocks=[];
  for(const [k,n] of names.entries()){
    const x=new DOMParser().parseFromString(await zip.file(n).async('string'),'application/xml');
    const paras=[...x.getElementsByTagNameNS('*','p')].map(p=>[...p.getElementsByTagNameNS('*','t')].map(t=>t.textContent).join('').trim()).filter(Boolean);
    if(paras.length)blocks.push({t:paras.join('\n'),p:k+1});
  }
  if(!blocks.length)throw new Error('簡報裡找不到文字');
  PDF=null;S.blocks=blocks;S.perPage=true;S.layout=null;
  S.file={name:f.name,kind:'pptx',info:`${names.length} 張投影片・依深度把幾張合成一段・只有文字(要看圖請匯出成 PDF)`};
  S.title=f.name.replace(/\.pptx$/i,'');
}
