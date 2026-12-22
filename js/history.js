/* Non-stop · what has been read: one short record per reading, kept in this browser. No page images, no full text, no answers */
const LOG='feynman-read-log', LOG_MAX=60;
function loadLog(){try{const a=JSON.parse(localStorage.getItem(LOG)||'[]');return Array.isArray(a)?a.filter(r=>r?.id&&Array.isArray(r.items)):[]}catch{return[]}}
function saveLog(a){
  // out of space: let the oldest records go first
  for(a=a.slice(0,LOG_MAX);;a=a.slice(0,Math.floor(a.length*.8)))try{localStorage.setItem(LOG,JSON.stringify(a));return}catch{if(!a.length)return}
}
const newId=()=>Date.now().toString(36)+Math.floor(Math.random()*1296).toString(36);
const handled=r=>!!(r?.rounds?.length||r?.skip);
const nextOpen=o=>o.chunks.findIndex((c,k)=>!handled(o.res[k]));   // first chunk not read yet, -1 when finished
const meanScore=o=>{const v=o.res.map(chunkScore).filter(x=>x!=null);return v.length?Math.round(v.reduce((a,b)=>a+b,0)/v.length):0};
// same id = same reading: continuing after an early stop updates the record instead of adding one
function logReading(o,at=Date.now()){
  if(!answered(o))return;
  const one=(t,n)=>{t=String(t||'').replace(/\s+/g,' ').trim();return t.length>n?t.slice(0,n)+'…':t};
  const rec={id:o.sid,at,title:one(o.title||'未命名',120),depth:o.depth,done:o.res.filter(handled).length,n:o.chunks.length,avg:meanScore(o),...(o.recall?.score!=null?{recall:o.recall.score}:{}),
    items:o.res.map((r,k)=>r?.rounds?.length?{k,v:chunkScore(r),q:one(r.rounds[0].q,140),g:one(lastGap(r),140)}:null).filter(Boolean)};
  saveLog([rec,...loadLog().filter(r=>r.id!==rec.id)]);
}
const logDay=t=>{const d=new Date(t);return `${d.getFullYear()}/${d.getMonth()+1}/${d.getDate()}`};
const logLine=r=>`${logDay(r.at)}・${DEPTH[r.depth]?.name||''}・${r.done} / ${r.n} 段・理解 ${r.avg}${r.recall!=null?`・閉卷回想 ${r.recall}`:''}`;
const logMd=r=>`# ${r.title}\n${logLine(r)}\n\n`+r.items.map(x=>`- 第 ${x.k+1} 段(${x.v} 分)${x.q}${x.g?`\n  - 缺口:${x.g}`:''}`).join('\n')+'\n';
const LOG_FIRST=5;
function logHTML(){
  const a=loadLog();if(!a.length)return '';
  return `<section class="log" id="log"><h2>讀過的 ${a.length} 份</h2>${a.map((r,i)=>`<details data-i="${i}"${i>=LOG_FIRST?' hidden':''}><summary><span class="lt">${esc(r.title)}</span><span class="small">${esc(logLine(r))}</span></summary>
    <ol class="pts">${r.items.map(x=>`<li value="${+x.k+1}"><b>${+x.v} 分</b> ${esc(x.q)}${x.g?`<br><span class="small">缺口:${esc(x.g)}</span>`:''}</li>`).join('')}</ol>
    <div class="row actions tight">${ui.button('複製這份記錄',{kind:'lc'})}${ui.button('刪除',{kind:'ld ghost'})}</div><div class="lo"></div></details>`).join('')}
    ${a.length>LOG_FIRST?ui.button(`看全部 ${a.length} 份`,{id:'lall',kind:'ghost'}):''}</section>`;
}
function bindLog(){
  const a=loadLog();
  document.querySelectorAll('#log details').forEach(d=>{
    const r=a[+d.dataset.i];
    d.addEventListener('toggle',()=>{if(d.open)math(d)},{once:true});
    d.querySelector('.lc').onclick=async()=>{const md=logMd(r);
      try{await navigator.clipboard.writeText(md);toast('已複製這份記錄')}
      catch{const t=document.createElement('textarea');t.readOnly=true;t.value=md;d.querySelector('.lo').replaceChildren(t);t.select();toast('請從下方框框手動複製')}};
    confirmTap(d.querySelector('.ld'),'再按一次刪除',()=>{saveLog(loadLog().filter(x=>x.id!==r.id));const h=logHTML(),el=$('#log');el.outerHTML=h||'<span id="log"></span>';bindLog()});
  });
  const m=$('#lall');if(m)m.onclick=()=>{document.querySelectorAll('#log details').forEach(d=>{d.hidden=false});m.remove()};
}
// pick an unfinished reading up again at the first chunk that has no answer
function goOn(){
  const k=nextOpen(S);if(k<0)return;
  viewing=false;S.idx=k;S.recall=null;S.phase='read';save();dropLast();resume();
}
