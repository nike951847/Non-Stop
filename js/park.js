/* Non-stop · readings put aside. localStorage holds the one reading in progress; when another one starts, it moves here (IndexedDB) and can be picked up again */
let PK=[];   // heads, latest first: {sid,title,k chunk to go on with (from 1),n,at,depth,pdf key of its file}
function pdb(){return new Promise((ok,no)=>{const r=indexedDB.open('feynman-park',1);r.onupgradeneeded=()=>{r.result.createObjectStore('head',{keyPath:'sid'});r.result.createObjectStore('body')};r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)})}
async function ptx(mode,fn){
  const db=await pdb();
  try{return await new Promise((ok,no)=>{const t=db.transaction(['head','body'],mode),q=fn(t.objectStore('head'),t.objectStore('body'));t.oncomplete=()=>ok(q?.result);t.onerror=t.onabort=()=>no(t.error||new Error('storage'))})}
  finally{db.close()}
}
const parkHeads=()=>ptx('readonly',h=>h.getAll());
async function pLoad(){try{PK=(await parkHeads()).sort((a,b)=>b.at-a.at);showParked();showLog()}catch(e){console.warn(e)}}
async function park(o){
  if(!o.sid)o.sid=newId();
  const h={sid:o.sid,title:o.title||'未命名',k:Math.min(o.idx+(['break','warm'].includes(o.phase)?2:1),o.chunks.length),n:o.chunks.length,at:o.at||Date.now(),depth:o.depth,pdf:o.file?.kind==='pdf'?o.file.key||'pdf':''},was=PK;
  PK=[h,...PK.filter(x=>x.sid!==o.sid)];   // first, so its PDF is never cleaned up in between
  try{await ptx('readwrite',(p,b)=>{p.put(h);b.put(o,o.sid)})}catch(e){PK=was;throw e}
}
async function pDel(sid){PK=PK.filter(x=>x.sid!==sid);try{await ptx('readwrite',(p,b)=>{p.delete(sid);b.delete(sid)})}catch(e){console.warn(e)}}
// makes room for another reading; throws when the browser cannot keep this one
async function parkSaved(){
  const o=loadSaved();if(!o)return;
  const id=o.sid;await park(o);
  const k=readKey(KEY);if(k&&(k.sid||'')===(id||''))localStorage.removeItem(KEY);
}
// a button that starts another reading: the one in progress is put aside first. Only when that fails would it be lost, so then ask
function restart(b,fn){
  let busy=false;
  b.onclick=async()=>{
    if(busy)return;
    if(!loadSaved())return fn();
    busy=true;
    try{await parkSaved()}catch(e){console.error(e);confirmTap(b,'存不下讀到一半的那份,再按一次會捨棄',fn);b.click();return}
    finally{busy=false}
    fn();
  };
}
async function unpark(sid){
  let o=null;
  try{o=await ptx('readonly',(p,b)=>b.get(sid))}catch(e){console.warn(e)}
  if(!o){toast('找不到這份的進度,瀏覽器可能已經清掉了');await pDel(sid);showParked();return}
  try{await parkSaved()}catch(e){console.error(e);toast('瀏覽器空間不夠,換不過去。先捨棄或刪掉幾份再試');return}
  S=Object.assign(blank(),o);PDF=null;viewing=false;
  save();resume(o.at);
}
const parkShown=()=>{const id=loadSaved()?.sid;return PK.filter(x=>x.sid!==id)};
function showParked(){
  const el=$('#parked');if(!el)return;
  const a=parkShown();
  el.innerHTML=a.length?`<section class="parked"><h2>${loadSaved()?'其他讀到一半的':'讀到一半的'}</h2>${a.map(x=>`<div class="qrow" data-p="${esc(x.sid)}"><b>${esc(x.title)}</b><span class="small">${esc(`${DEPTH[x.depth]?.name||''}・第 ${x.k}/${x.n} 段・${logDay(x.at)}`)}</span><div class="row">${ui.button('繼續',{kind:'pgo'})}${ui.button('捨棄',{kind:'pdrop ghost'})}</div></div>`).join('')}</section>`:'';
  el.querySelectorAll('[data-p]').forEach(r=>{
    const id=r.dataset.p,go=r.querySelector('.pgo');
    go.onclick=async()=>{go.disabled=true;await unpark(id);go.disabled=false};
    confirmTap(r.querySelector('.pdrop'),'再按一次捨棄',async()=>{await pDel(id);showParked();showLog();idbClean();if(LG.some(x=>x.id===id))toast('已捨棄,寫過的回答留在「讀過的」')});
  });
}
