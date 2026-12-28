/* Non-stop · explanations, SVG diagrams, formulas */
/* ---------- Claude's explanation of each chunk (on by default) ---------- */
const STE=`寫作規範(參考 ASD-STE100 簡化技術英文的規則,套用在繁體中文):
1. 一句只講一件事。說明句不超過 25 個字,步驟句不超過 20 個字。
2. 用主動語態,寫出明確的主詞。例如寫「演算法選出成本最低的集合」,不要寫「成本最低的集合被選出」。
3. 一個概念只用一個名稱。術語第一次出現時用一句話定義,之後不換說法。專有名詞保留原文,第一次出現時在括號附中文。
4. 不用模糊的詞(例如「大概」「一些」「相當」「之類」),不用成語和比喻性說法。原文本身不確定時,明確寫出哪裡不確定。
5. 步驟用「1.」「2.」編號,一步只寫一個動作,依實際順序。
6. 每個段落只講一個主題,最多 5 句。
7. 不用 Markdown 標題、粗體或表格;只可以用編號和「-」列點。
8. 數學式一律用 LaTeX:行內用 $...$,獨立一行用 $$...$$。不要用 Unicode 符號拼湊上下標或分數。`;
const OPUS={model:'claude-opus-5-6',modelTier:'complex'};
const ASKER={model:'claude-sonnet-5-6',modelTier:'default',effort:'low'};   // writes the questions; low effort because the reader may be waiting
let ep={},exCtl={};
const stopExpl=()=>{Object.values(exCtl).forEach(c=>c.abort())};
async function askText(i,input,opts){
  if(!AI)throw{code:'not_granted'};
  const imgs=await pageImages(i);
  if(!imgs)return AI(input,opts);
  const withNote=typeof input==='string'?input+imgNote(i):input.map((m,k)=>k===0?{...m,content:m.content+imgNote(i)}:m);
  try{return await AI(withNote,{...opts,images:imgs})}
  catch(e){if(e?.code==='images_unavailable'||e?.code==='image_rejected'){IMG=null;return AI(input,opts)}throw e}
}
function explLimits(c){
  const u=units(c.t||''),secs=(c.t||'').split('\n\n').filter(x=>/^(\d+(\.\d+)*\.?|[IVX]+\.|[A-Z]\.)\s+\S.{0,80}$/.test(x.split('\n')[0].trim())).length;
  const lim=clamp(Math.round(u*.5/10)*10,150,420),pts=clamp(Math.max(Math.ceil(u/150),secs),2,6);
  return `關鍵最多 ${pts} 點;全部不超過 ${lim} 字,有例子時不超過 ${lim+80} 字。`;
}
function explPrompt(i){
  const c=S.chunks[i],prev=earlier(i,false);
  return `你是技術教材的解說員。學習者正在逐段閱讀「${S.title||'一份文件'}」。請用繁體中文解釋最後附上的「本段原文」,讓沒讀過的人也能看懂。

${STE}

寫得精簡,但要涵蓋整段:本段有幾個小節或主題,每個都要講到,不能只講第一個。依序寫下面幾部分,沒有的部分就略過,每部分用標籤開頭:
重點:這段在講什麼,1 到 2 句。
關鍵:每點一句(術語定義、關鍵步驟、論點,或圖表在呈現什麼)。每個小節或主題至少一點,點數上限見最後的「本段要求」。
例子:只有演算法、公式或流程才寫,拿一個很小的例子走過,最多 4 步。
字數上限見最後的「本段要求」。只寫解釋,不要開場白和結語。
圖解:只在一張圖能讓本段的重點更容易懂時才畫。先想讀者最可能卡在哪裡,再選最能讓那一點一眼看懂的圖型。不要預設畫流程圖,只有在講「步驟的先後和分支」時才用流程圖。可選的圖型:
- 幾何圖:最佳化問題(LP、ILP、鬆弛法)畫二維座標,畫出限制式圍成的可行區域、整數格點、目標函數方向,標出最佳解或上下界在哪裡。
- 對照圖:兩種結構或方法的差別(例如前後、舊方法和新方法),左右並排畫,用強調色標出不同的地方。
- 結構示意:實體或元件的排列,例如晶片佈局、剖面、堆疊、繞線軌道,畫成簡化的方塊和線。
- 曲線或趨勢:兩個量之間的關係或取捨,畫座標軸和示意曲線,不用真實數據。
- 矩陣或網格:矩陣、表格、DP 表、格點,畫成方格並標出重點格子。
- 圖和網路:節點和邊的關係。
- 逐步追蹤:一個小例子中變數一步一步怎麼變。
- 流程圖:步驟的先後和分支。
純定義、只有一句話的概念,或附上的頁面圖片已經有同樣的圖時,不要畫,也不要寫這個標籤。
要畫時,在文字最後另起一行寫「圖解:」,下一行直接輸出一個 <svg>…</svg>(不要用 Markdown 程式碼區塊包起來),之後不再寫任何字。畫圖規則:
- 根元素寫 xmlns="http://www.w3.org/2000/svg" 和 viewBox,寬 480 到 640。不寫 width 和 height。
- 只用 g、defs、marker、rect、circle、ellipse、line、polyline、polygon、path、text、tspan。不用 style、class、script、foreignObject、image、連結、動畫、濾鏡。屬性直接寫在元素上(fill、stroke、stroke-width、font-size 等)。
- 顏色:文字和線條用 currentColor。不畫背景,不用白色或黑色。需要區分時最多用 3 個強調色:#e5321b、#2f7fd8、#2a9d6a。淡色填滿加 fill-opacity="0.15"。
- 文字用繁體中文,font-size 至少 13,標籤直接寫在圖上,不用圖例。不用 LaTeX;下標寫成 x1,或用 tspan。
- 圖要簡單:最多 12 個節點、方塊或標籤,元素不重疊,所有文字都在 viewBox 內。幾何圖和曲線圖的座標軸要標名稱,區域和點直接在旁邊寫標籤。
- 圖解不算在字數限制內。如果有附上頁面圖片,同一頁可能也有前後段的內容,只解釋和本段有關的部分。

${bgBlock()}
以下是每段不同的部分。現在在第 ${i+1}/${S.chunks.length} 段。
本段要求:${explLimits(c)}
${prev?'前面段落:\n'+prev+'\n\n':''}本段原文:
"""
${forAI(c).slice(0,SRC_MAX)||NOTEXT}
"""${ownNote('tell')}`;
}
// written by Claude to explain something (front matter "explained: true"): explaining it again adds little, so that starts switched off
const isOwn=()=>!S.file&&/^\uFEFF?---\n(?:(?!---|\.\.\.)[^\n]*\n)*?explained:\s*true\s*\n/.test(S.text||'');
const exPref=()=>prefs().explain??true;
const exSync=()=>{S.explain=isOwn()?S.exPick??false:exPref()};
// always there; without explanations it starts closed, and opening it asks for this chunk alone
function exHTML(open=true){return `<details class="ex"${open?' open':''}><summary>${S.explain||S.expl?.[S.idx]?'Claude 的解釋':'請 Claude 解釋這段'}</summary><div id="ex" class="ext"></div></details>`}
document.addEventListener('toggle',e=>{const d=e.target;if(d.open&&d.matches?.('.ex')&&!S.expl?.[S.idx]){d.firstChild.textContent='Claude 的解釋';ensureExpl(S.idx,true)}},true);
function showEx(i){
  const el=$('#ex');if(!el||S.idx!==i)return;
  const e=S.expl?.[i];
  if(e?.err&&!e.text){el.innerHTML='<p class="small" id="exe"></p><button id="exr">重試</button>';$('#exe').textContent=e.err;$('#exr').onclick=()=>{delete S.expl[i];ensureExpl(i,true)};return}
  if(S.res[i]?.skip){el.textContent='這段不出題,也不解釋。';return}
  const p=splitSvg(e?.text||'');
  el.textContent=p.text||(p.svg||p.pending?'':'Claude 正在寫這段的解釋…');
  if(p.svg||p.pending){
    const f=document.createElement('figure');f.className='fig';el.append(f);
    if(p.svg)drawFig(f,p.svg);
    else f.innerHTML=ep[i]?'<figcaption class="small"><span class="waitdot"></span>圖解繪製中…</figcaption>':'<figcaption class="small">圖解沒有畫完。</figcaption>';
  }
  if(p.after)el.append(document.createTextNode('\n'+p.after));
  math(el);
}
/* ---------- SVG diagrams inside explanations ---------- */
function splitSvg(t){
  const a=t.search(/<svg[\s>]/i);
  if(a<0)return{text:t};
  const text=t.slice(0,a).replace(/```[a-z]*\s*$/i,'').replace(/\s*圖解[::]?\s*$/,'').trimEnd();
  const b=t.indexOf('</svg>',a);
  if(b<0)return{text,pending:true};
  return{text,svg:t.slice(a,b+6),after:t.slice(b+6).replace(/^\s*```/,'').trim()};
}
const stripSvg=t=>{const p=splitSvg(t||'');return p.svg||p.pending?p.text+'\n\n(附圖解)'+(p.after?'\n'+p.after:''):t};
const PUR='https://cdn.jsdelivr.net/npm/dompurify@3.5.0/dist/purify.min.js';
const svgCache=new Map();
const SVGCSS='<style>:host{display:block;color:var(--ink)}svg{display:block;width:100%;height:auto;max-height:60vh;overflow:visible;font-family:var(--font-sans)}:host(.big) svg{max-height:none;max-width:1100px;min-width:600px;margin:0 auto}text:not([fill]),path:not([fill]),polygon:not([fill]),rect:not([fill]),circle:not([fill]),ellipse:not([fill]){fill:currentColor}</style>';
// a diagram may point only at its own parts, as in url(#arrow). Anything that could load an outside address goes:
// other functions such as image-set() or src(), and backslashes, which can hide a function name
const SVGFN=/^(rgba?|hsla?|matrix|translate|rotate|scale|skew[xy]|calc)$/i;
const svgAttrOk=v=>!v.includes('\\')&&[...v.replace(/url\(\s*(["']?)#[^"'()\s]+\1\s*\)/gi,'').matchAll(/([\w-]*)\s*\(/g)].every(m=>SVGFN.test(m[1]));
let purP=null;
const loadPurify=()=>purP||(purP=loadScript(PUR).then(()=>window.DOMPurify.addHook('uponSanitizeAttribute',(n,d)=>{if(!svgAttrOk(d.attrValue))d.keepAttr=false})).catch(e=>{purP=null;throw e}));
async function cleanSvg(raw){
  if(svgCache.has(raw))return svgCache.get(raw);
  await loadPurify();
  const out=window.DOMPurify.sanitize(raw,{USE_PROFILES:{svg:true},FORBID_TAGS:['style','foreignObject','image','a','use','script','animate','set','animateMotion','animateTransform','filter','feImage'],FORBID_ATTR:['style','href','xlink:href','class']});
  const t=document.createElement('template');t.innerHTML=out;
  const svg=t.content.querySelector('svg');
  let html='';
  if(svg){
    const BLACK=new Set(['black','#000','#000000']),WHITE=new Set(['white','#fff','#ffffff']);
    [svg,...svg.querySelectorAll('*')].forEach(n=>{for(const k of ['fill','stroke']){
      const v=(n.getAttribute(k)||'').trim().toLowerCase();
      if(BLACK.has(v))n.setAttribute(k,'currentColor');
      else if(WHITE.has(v)){n.removeAttribute(k);n.style[k]='var(--bg)'}
    }});
    const w=parseFloat(svg.getAttribute('width')),h=parseFloat(svg.getAttribute('height'));
    if(!svg.getAttribute('viewBox')&&w>0&&h>0)svg.setAttribute('viewBox',`0 0 ${w} ${h}`);
    svg.removeAttribute('width');svg.removeAttribute('height');
    svg.setAttribute('role','img');svg.setAttribute('aria-label','Claude 繪製的示意圖');
    html=svg.outerHTML;
  }
  svgCache.set(raw,html);return html;
}
function mountSvg(box,html){(box.shadowRoot||box.attachShadow({mode:'open'})).innerHTML=SVGCSS+html}
function drawFig(f,raw){
  const fail=m=>{if(f.isConnected)f.innerHTML=`<figcaption class="small">${m}</figcaption>`};
  cleanSvg(raw).then(html=>{
    if(!f.isConnected)return;
    if(!html)return fail('圖解格式有誤,略過。');
    f.innerHTML='<div class="svgbox" role="button" tabindex="0" aria-label="放大圖解"></div><figcaption class="small">Claude 繪製的示意圖,以原文為準・點圖放大</figcaption>';
    const box=f.firstChild;mountSvg(box,html);
    box.onclick=()=>bigSvg(html);
    box.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();bigSvg(html)}};
  },()=>fail('圖解無法顯示:安全檢查元件載入失敗。'));
}
function bigSvg(html){
  $('.ov')?.remove();
  const o=document.createElement('div');o.className='ov';o.setAttribute('role','dialog');o.setAttribute('aria-label','圖解放大');
  o.innerHTML='<button class="ink" id="ovx">關閉</button><div class="svgbox big"></div>';
  mountSvg(o.querySelector('.svgbox'),html);
  o.onclick=e=>{if(e.target===o||e.target.id==='ovx')o.remove()};
  document.body.append(o);$('#ovx').focus();
}
// asked: for this chunk, even when explanations are off
function ensureExpl(i,asked=false){
  if(!(S.explain||asked)||i>=S.chunks.length||ep[i]||S.expl?.[i])return;
  const mine=mineOf(),E=ep;
  ep[i]=(async()=>{
    if(S.res[i]?.skip||!(S.explain||asked)){delete ep[i];showEx(i);return}
    const rec=(S.expl||(S.expl={}))[i]={text:''};
    showEx(i);
    const ctl=exCtl[i]=new AbortController();
    if(i>0){ensureBg();await bgReady()}
    if(ctl.signal.aborted){if(S.expl?.[i]===rec)delete S.expl[i];delete E[i];if(exCtl[i]===ctl)delete exCtl[i];return}
    try{const r=await askText(i,explPrompt(i),{...OPUS,effort:'high',signal:ctl.signal,onText:({text})=>{rec.text=text;if(mine())showEx(i)}});rec.text=r.text}
    catch(e){if(e?.code==='cancelled'){if(S.expl?.[i]===rec)delete S.expl[i]}else{noteDead(e);if(e?.text)rec.text=e.text;else rec.err=errText(e)}}
    finally{delete E[i];if(exCtl[i]===ctl)delete exCtl[i];if(!mine())return;save();showEx(i);if(i===S.idx&&!S.res[i]?.skip)ensureExpl(i+1)}
  })();
}

/* ---------- formulas (KaTeX, loaded only when a formula shows up) ---------- */
const KX='https://cdn.jsdelivr.net/npm/katex@0.19.1/dist/';
let kxP=null;
function loadKatex(){
  if(!kxP){
    const l=document.createElement('link');l.rel='stylesheet';l.href=KX+'katex.min.css';document.head.append(l);
    kxP=loadScript(KX+'katex.min.js').then(()=>loadScript(KX+'contrib/auto-render.min.js')).catch(e=>{kxP=null;throw e});
  }
  return kxP;
}
const MATHRE=/\$|\\\(|\\\[/;
const KXOPT={delimiters:[{left:'$$',right:'$$',display:true},{left:'\\[',right:'\\]',display:true},{left:'$',right:'$',display:false},{left:'\\(',right:'\\)',display:false}],throwOnError:false,trust:false,strict:'ignore'};
function math(el){
  if(!el||!MATHRE.test(el.textContent))return;
  loadKatex().then(()=>{if(el.isConnected&&window.renderMathInElement)window.renderMathInElement(el,KXOPT)}).catch(()=>{});
}
function mathAll(){document.querySelectorAll('.q span,#fbt,#gp,#gdt,.rt,.best,#fq,#ya,#ga,.pts,.ca,.cq,#ex,.ap').forEach(math)}
