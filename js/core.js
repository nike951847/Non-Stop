/* Non-stop · helpers, constants, depth settings, sample text, state, storage, Claude access */
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const now=()=>performance.now();
const KEY='feynman-read-v1', LAST='feynman-read-last', SAVER='feynman-read-head';   // reading in progress; last finished summary; who saved last
const READ=30, GRACE=8, VGRACE=15;
const THINK=30;     // seconds an empty answer box may stay empty
const BACK_N=15;    // characters to type after a wipe to get the text back
const PDFJS='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
const PDFW='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
const JSZ='https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js';

const DEPTH={
  skim:{name:'略讀',ds:'論文只讀骨架:摘要、引言重點、問題定義、方法骨架、主要結果、結論,圖表也考;簡報照順序大段讀・寫 {w}(30 秒後可提早交)・低於 50 分(主旨沒抓到)才追問 1 次',units:650,max:1600,pages:4,write:90,early:30,fu:1,fuWrite:60,fuEarly:23,fuP:.25,reread:0,thresh:50,
    guide:'只要抓住主旨,以及這段為什麼重要',rubric:'抓到主旨與重要性就可以給 80 分以上,不要求細節或機制'},
  normal:{name:'正常',ds:'說出核心機制・寫 {w}(45 秒後可提早交)・答不好追問 1 次',units:360,max:1500,pages:2,write:120,early:45,fu:1,fuWrite:90,fuEarly:30,reread:0,thresh:80,
    guide:'主旨,以及支撐它的關鍵機制或論證',rubric:'主旨正確、說到關鍵機制或論證,且是用自己的話;漏掉關鍵機制最多 70 分'},
  deep:{name:'精讀',ds:'細讀重點章節,機制、前提、限制都要講・寫 {w}(1 分鐘後可提早交)・最多追問 2 次',units:360,max:800,pages:1,write:150,early:60,fu:2,fuWrite:120,fuEarly:45,reread:0,thresh:90,
    guide:'機制與因果、前提假設、限制,以及和前文的關係;細節也重要',rubric:'要說明機制與因果、指出前提或限制、最好能舉例或類比;只是複述原文用語不超過 70 分'}
};
const SAMPLE=`多數學生複習時會重讀課本或畫重點,因為讀第二遍時內容看起來很熟悉,讓人覺得自己已經學會了。然而「熟悉」和「能回想起來」是兩件不同的事。認知心理學把主動從記憶中提取資訊的練習稱為檢索練習(retrieval practice),而許多研究指出,檢索本身就是一種強化記憶的學習活動,而不只是檢查有沒有學會的工具。

這種現象常被稱為測驗效應(testing effect)。典型的實驗會讓兩組人讀同一篇文章,一組接著再讀一次,另一組則在不看原文的情況下寫下記得的內容。馬上測驗時,重讀組的表現往往不差;但隔了幾天之後,做過檢索的那一組通常記得更多。重讀的好處來得快、去得也快,檢索的好處則比較持久。

一個常見的解釋是「必要難度」(desirable difficulties):當提取需要付出努力時,大腦會重建並強化通往這段記憶的線索,讓之後更容易再次找到它。因此,檢索時覺得吃力、甚至一時想不起來,並不代表方法失敗,反而可能正是學習發生的時候。

不過,難度必須在可以克服的範圍內。如果材料完全沒讀懂,硬要回想只會帶來挫折與錯誤的記憶。所以實務上常搭配回饋:回想之後對照原文,找出遺漏或誤解,再試一次。費曼學習法的流程——讀、用自己的話解釋、找出卡住的地方、回頭補齊——本質上就是「檢索加回饋」的循環。`;

const WMULS=[1,1.5,2], GRACES=[GRACE,20,0], ASK_MAX=300;   // personal settings: writing time, seconds before a wipe (0 = never), length of the note to Claude
const LANGS=[['zh-TW','繁體中文','繁體中文(台灣用語)'],['zh-CN','简体中文','简体中文'],['en','English','英文'],['ja','日本語','日文']];
const MINS=[30,45,60];   // minutes for one sitting
const SRC_MAX=9000;       // characters of a chunk that Claude reads
const blank=()=>({phase:'setup',sid:'',depth:'normal',mins:60,sess:0,sel:null,scope:null,had:null,at:0,title:'',text:'',md:false,file:null,blocks:null,perPage:false,layout:null,chunks:[],verdict:null,recall:null,pending:null,prior:null,bg:null,work:0,brk:true,idx:0,res:[],wipes:0,saves:0,lapses:0,away:0,idle:0,guard:true,spent:0,chars:0,streak:0,best:0,cw:false,ms:'',chat:{},expl:{},explain:true,voice:false,ask:'',wmul:1,grace:GRACE,lang:'zh-TW',...prefs()});
let S=blank();
let PDF=null, T=null, W=null, qp={}, gradeCtl=null, quitArm=-1e9;
// the chosen depth, with the reader's own writing time
const D=()=>{const d=DEPTH[S.depth],m=S.wmul||1;return m===1?d:{...d,write:d.write*m,fuWrite:d.fuWrite*m}};
const durText=s=>s<120?`${s} 秒`:`${Math.floor(s/60)} 分${s%60===30?'半':s%60?` ${s%60} 秒`:'鐘'}`;
const dsText=()=>D().ds.replace('{w}',durText(D().write));

/* ---------- storage ---------- */
function prefs(){try{return cleanPrefs(JSON.parse(localStorage.getItem('feynman-read-prefs')||'{}'))}catch{return{}}}
function cleanPrefs(o){return{...(typeof o.ask==='string'?{ask:o.ask.slice(0,ASK_MAX)}:{}),...(WMULS.includes(o.wmul)?{wmul:o.wmul}:{}),...(GRACES.includes(o.grace)?{grace:o.grace}:{}),...(LANGS.some(l=>l[0]===o.lang)?{lang:o.lang}:{}),...(DEPTH[o.depth]?{depth:o.depth}:{}),...(MINS.includes(o.mins)?{mins:o.mins}:{}),...(typeof o.explain==='boolean'?{explain:o.explain}:{}),...(typeof o.voice==='boolean'?{voice:o.voice}:{}),...(typeof o.brk==='boolean'?{brk:o.brk}:{}),...(typeof o.guard==='boolean'?{guard:o.guard}:{})}}
function savePrefs(){try{localStorage.setItem('feynman-read-prefs',JSON.stringify({depth:S.depth,mins:S.mins,explain:S.explain,voice:S.voice,brk:S.brk,guard:S.guard,ask:S.ask,wmul:S.wmul,grace:S.grace,lang:S.lang}))}catch{}}
// a finished summary moves to LAST so it can be opened again. viewing = LAST was opened from the start screen, so KEY may hold another reading
let viewing=false;
// pending: an answer that was handed in but has no grade yet. n = rounds that chunk had then, so a graded one no longer counts
const pendingOf=o=>{const p=o?.pending;return p&&(o.res?.[p.k]?.rounds?.length||0)===p.n?p:null};
const answered=o=>!!(o?.res?.some(r=>r?.rounds?.length)||pendingOf(o));
// explanations can be asked for again, so they go first when the browser is full
// for replies that arrive late: true while the reading they were asked for is still the open one
const mineOf=()=>{const o=S,id=S.sid;return()=>S===o&&S.sid===id&&S.phase!=='setup'};
function put(key){
  for(const v of [()=>S,()=>({...S,expl:{}})])try{localStorage.setItem(key,JSON.stringify(v()));return true}catch{}
  return false;
}
const readKey=k=>{try{return JSON.parse(localStorage.getItem(k)||'null')}catch{return null}};
/* The same reading can be open in two tabs. SAVER says which tab saved last; a tab that finds a newer save takes over its answers first */
const TAB=newTab();let seen=0;
function newTab(){return Math.random().toString(36).slice(2)}
const behind=()=>{const h=readKey(SAVER);return !!(h&&S.sid&&h.sid===S.sid&&h.tab!==TAB&&h.n!==seen)};
const stored=sid=>[KEY,LAST].map(readKey).find(o=>o?.sid===sid)||null;
function mergeIn(o){
  if(!o)return;
  const n=r=>r?.rounds?.length||0;
  (o.res||[]).forEach((r,k)=>{if(r&&(n(r)>n(S.res[k])||!S.res[k]))S.res[k]=r});
  for(const k in o.chat||{})if((o.chat[k]?.length||0)>(S.chat[k]?.length||0))S.chat[k]=o.chat[k];
  for(const k of ['wipes','saves','lapses','away','idle','spent','chars','best'])S[k]=Math.max(S[k]||0,o[k]||0);
  if(!pendingOf(S))S.pending=pendingOf(o)?o.pending:null;
}
function save(){
  if(S.phase==='setup')return;   // the start screen is not a reading: writing it would erase the one that was just left
  if(!viewing&&behind())mergeIn(stored(S.sid));
  const done=S.phase==='done'&&answered(S);S.at=Date.now();
  // another tab started something else meanwhile: put that aside instead of writing over it
  if(!done&&!viewing&&readKey(SAVER)?.sid!==S.sid){const k=loadSaved();if(k?.sid&&k.sid!==S.sid)park(k).catch(e=>console.error(e))}
  let ok=put(done?LAST:KEY);
  if(done&&!viewing){
    const k=readKey(KEY),mine=k&&(k.sid||S.sid)===S.sid;   // never drop another reading
    if(mine)localStorage.removeItem(KEY);
    if(!ok&&mine)ok=put(LAST)||put(KEY);
  }
  if(viewing)return;
  try{const n=(readKey(SAVER)?.n||0)+1;localStorage.setItem(SAVER,JSON.stringify({sid:S.sid,tab:TAB,n}));seen=n}catch{}
  if(ok&&(done||PK.some(x=>x.sid===S.sid)))pDel(S.sid);   // it has its own place again
  storeWarn('main',!ok);
  keepNotes(S);
}
function loadLast(){
  const get=k=>{try{return JSON.parse(localStorage.getItem(k)||'null')}catch{return null}};
  const o=get(LAST);if(answered(o))return o;
  const k=get(KEY);return k?.phase==='done'&&answered(k)?k:null;   // summaries saved before LAST existed
}
function dropLast(){try{localStorage.removeItem(LAST);if(JSON.parse(localStorage.getItem(KEY)||'null')?.phase==='done')localStorage.removeItem(KEY)}catch{}}
function loadSaved(){try{const o=JSON.parse(localStorage.getItem(KEY)||'null');return o&&o.chunks?.length&&!['setup','done'].includes(o.phase)?o:null}catch{return null}}

/* ---------- Claude (inside the Claude app, on the viewer's own account) ---------- */
let AI=null, aiState='wait';
const DEAD=['not_granted','sampling_disabled','not_declared','capability_disabled','capability_removed','session_expired'];
function errText(e){
  const c=e?.code;
  if(c==='not_granted')return '你沒有允許這個頁面使用 Claude。重新整理頁面,在詢問時按允許。';
  if(c==='session_expired')return 'Claude 登入已過期,請重新登入後再開。';
  if(DEAD.includes(c))return '這個帳號目前不能從頁面使用 Claude。';
  if(c==='rate_limited')return 'Claude 用量暫時到上限,等一下再按重試。';
  if(c==='invalid_json')return 'Claude 的回覆格式不對,按重試再問一次。';
  return 'Claude 暫時沒有回應,按重試。';
}
function noteDead(e){if(DEAD.includes(e?.code)){aiState='dead';AI=null}}

/* page images sent to Claude with the chunk they belong to */
let IMG=null;
const blobCache=new Map();
const IMG_NOTE=`

另附本段所在的原始頁面圖片(同一頁可能也有前後段的內容,只看和本段有關的部分)。圖、表、公式都算本段內容:出題、列要點、評分時都要一起考慮;本段提到的圖表可以拿來出題,也要用它判斷學習者對圖表的解釋對不對。`;
function pageBlob(p){
  if(!blobCache.has(p))blobCache.set(p,(async()=>{
    const pg=await PDF.getPage(p);const v=pg.getViewport({scale:1});
    const vp=pg.getViewport({scale:Math.min(3,Math.sqrt(1.15e6/(v.width*v.height)))});
    const cv=document.createElement('canvas');cv.width=Math.round(vp.width);cv.height=Math.round(vp.height);
    const ctx=cv.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,cv.width,cv.height);
    await pg.render({canvasContext:ctx,viewport:vp}).promise;
    return new Promise(r=>cv.toBlob(r,'image/jpeg',.88));
  })().catch(e=>{console.error(e);return null}));
  return blobCache.get(p);
}
function cropBlob(r){
  const k=[r.p,r.x0,r.y0,r.x1,r.y1].map(v=>Math.round(v)).join(':');
  if(!blobCache.has(k))blobCache.set(k,(async()=>{
    const w=r.x1-r.x0,h=r.y1-r.y0,sc=Math.min(3,Math.sqrt(1.15e6/(w*h)));
    const pg=await PDF.getPage(r.p),vp=pg.getViewport({scale:sc,offsetX:-r.x0*sc,offsetY:-r.y0*sc});
    const cv=document.createElement('canvas');cv.width=Math.ceil(w*sc);cv.height=Math.ceil(h*sc);
    const ctx=cv.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,cv.width,cv.height);
    await pg.render({canvasContext:ctx,viewport:vp}).promise;
    return new Promise(res=>cv.toBlob(res,'image/jpeg',.88));
  })().catch(e=>{console.error(e);return null}));
  return blobCache.get(k);
}
const MATHCH=/[=≤≥≠≈∑∏∫√∞∈∉⊂⊆⊇∪∩∀∃→←⇒⇔±×·∂∇αβγδεζηθικλμνξπρστυφχψωΓΔΘΛΞΠΣΦΨΩ∥⌊⌋⌈⌉]/g;
const mathy=t=>{const m=(String(t||'').match(MATHCH)||[]).length;return m>=8||m>String(t||'').length*.006};
// which crops go to Claude: figures always; text crops only when formulas may be garbled in the extracted text
function cropPlan(c){const figs=chunkFigs(c),txt=mathy(c.t)?chunkRects(c):[];return{figs,txt}}
const CROP_FIG_NOTE=`

另附本段提到的圖表(從原文裁切)。圖表算本段內容:出題、列要點、評分時都要一起考慮,可以拿圖表出題,也要用它判斷學習者對圖表的解釋對不對。`;
const CROP_TXT_NOTE=`

另附本段文字在原文裡的裁切圖。本段公式多,抽出的文字裡公式可能缺符號或上下標錯位:公式以裁切圖為準。`;
const imgNote=i=>{const c=S.chunks[i]||{};if(!cropMode(c))return IMG_NOTE;const pl=cropPlan(c);return (pl.figs.length?CROP_FIG_NOTE:'')+(pl.txt.length?CROP_TXT_NOTE:'')};
async function pageImages(i){
  if(!IMG||!PDF)return null;
  const c=S.chunks[i];
  if(c&&cropMode(c)){
    const pl=cropPlan(c),rs=[...pl.figs,...pl.txt].slice(0,Math.max(1,Math.min(6,IMG.maxCount||1)));
    if(!rs.length)return null;
    const out=(await Promise.all(rs.map(cropBlob))).filter(Boolean);
    return out.length?out:null;
  }
  const ps=(S.chunks[i]?.pages||[]).slice(0,Math.max(1,Math.min(4,IMG.maxCount||1)));
  const out=(await Promise.all(ps.map(pageBlob))).filter(Boolean);
  return out.length?out:null;
}
