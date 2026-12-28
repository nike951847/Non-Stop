/* Non-stop · articles that bring their pictures: a ZIP (Markdown or HTML plus image files), or data: images inside one file.
   The page may not load images from other sites, so the files themselves have to come along. In the text a picture is ![alt](img:3), the third one of the pack. */
let PACK=null;   // pictures of one article: {key, rec what is stored, imgs:[{url,b,w,h,mute}]}. mute: shown, but cannot be sent
const PIC_MAX=80, PIC_PX=2.4e6, PIC_KEEP=1.5e6, FILE_MAX=40e6;   // pictures in one article; pixels and bytes kept as they are; largest file read
const PIC=/!\[([^\]]*)\]\(img:(\d+)\)/g;
const packNow=()=>PACK&&PACK.key===S.pack?PACK:null;
const picAt=n=>packNow()?.imgs[n-1]||null;
const picIds=t=>[...new Set([...String(t||'').matchAll(PIC)].map(m=>+m[2]))].filter(picAt);
const mimeOf=n=>({png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',gif:'image/gif',webp:'image/webp',svg:'image/svg+xml',avif:'image/avif',bmp:'image/bmp'})[String(n).split('.').pop().toLowerCase()]||'';

/* ---------- pictures ---------- */
const loadImg=async url=>{const im=new Image();im.src=url;await im.decode();return im};
// {buf,type,w,h} ready to store, 'small' for icons and spacers, null when it is not a picture
async function fitPic(b){
  const svg=/svg/.test(b.type),url=svg?URL.createObjectURL(b):'';
  try{
    const src=svg?await loadImg(url):await createImageBitmap(b),w=src.naturalWidth||src.width,h=src.naturalHeight||src.height;
    if(!w||!h)return null;
    if(Math.min(w,h)<40||w*h<8000)return 'small';
    if(!svg&&w*h<=PIC_PX&&b.size<=PIC_KEEP&&/png|jpeg|webp|gif/.test(b.type))return{buf:await b.arrayBuffer(),type:b.type,w,h};
    const k=svg?Math.sqrt(1.6e6/(w*h)):Math.min(1,Math.sqrt(PIC_PX/(w*h))),cv=document.createElement('canvas'),x=cv.getContext('2d');
    cv.width=Math.round(w*k);cv.height=Math.round(h*k);x.fillStyle='#fff';x.fillRect(0,0,cv.width,cv.height);x.drawImage(src,0,0,cv.width,cv.height);
    try{const o=await new Promise(r=>cv.toBlob(r,'image/jpeg',.9));if(o)return{buf:await o.arrayBuffer(),type:o.type,w:cv.width,h:cv.height}}
    catch(e){if(!svg)throw e;console.warn(e)}
    return svg?{buf:await b.arrayBuffer(),type:b.type,w,h,mute:1}:null;   // an SVG with HTML in it can be shown, not copied
  }catch(e){console.warn(e);return null}
  finally{if(url)URL.revokeObjectURL(url)}
}
// what Claude gets: at most 1.15 megapixels, on white
function picBlob(p){
  if(!p.sent)p.sent=(async()=>{
    const im=await loadImg(p.url),k=Math.min(1,Math.sqrt(1.15e6/(p.w*p.h))),cv=document.createElement('canvas'),x=cv.getContext('2d');
    cv.width=Math.round(p.w*k);cv.height=Math.round(p.h*k);x.fillStyle='#fff';x.fillRect(0,0,cv.width,cv.height);x.drawImage(im,0,0,cv.width,cv.height);
    return new Promise(r=>cv.toBlob(r,'image/jpeg',.88));
  })().catch(e=>{console.error(e);return null});
  return p.sent;
}
// pictures of a chunk that go to Claude with it
const sentPics=c=>IMG&&c?.md?picIds(c.t).filter(n=>!picAt(n).mute).slice(0,Math.max(1,Math.min(6,IMG.maxCount||1))):[];

/* ---------- storage: next to the PDFs, one record per article ---------- */
function setPack(key,rec){
  PACK?.imgs.forEach(p=>URL.revokeObjectURL(p.url));
  PACK={key,rec,imgs:rec.imgs.map(p=>{const b=new Blob([p.buf],{type:p.type});return{b,url:URL.createObjectURL(b),w:p.w,h:p.h,mute:p.mute}})};
}
// the article now on the start screen brings these
function usePack(text,imgs){
  S.pack='';if(!imgs?.length)return;
  const rec={name:'pack|'+hashOf(text),size:imgs.length,imgs};
  S.pack=pdfKey(rec);setPack(S.pack,rec);pdfSaved=idbPut(rec);
}
async function packLoad(){
  const key=S.pack;if(!key||packNow())return true;
  await pdfSaved;const r=await idbGet(key);
  if(S.pack!==key)return true;
  if(!r?.imgs)return false;
  setPack(key,r);return true;
}
const packBack=async()=>{if(!(await packLoad()))toast('這個瀏覽器裡找不到這篇的圖,文字還在')};

/* ---------- file → text with numbered pictures ---------- */
const MDREF=new RegExp(`${MDCODE}|!\\[\\[([^\\]|\\n]+)(?:\\|([^\\]\\n]*))?\\]\\]|!\\[((?:\\\\.|[^\\]\\\\\\n])*)\\]\\(((?:<[^>\\n]*>|[^()<\\n]|\\([^()\\n]*\\))*)\\)|!\\[([^\\]\\n]*)\\]\\[([^\\]\\n]*)\\]|(<img${ATTR}>)`,'gim');
const destOf=d=>{d=d.trim();const m=d.match(/^<([^>]*)>/);return m?m[1]:d.replace(/\s+("[^"]*"|'[^']*'|\([^)]*\))$/,'')};
const DATA=/data:image\/[\w.+-]+(?:;[\w=-]+)*,[^\s"')>]+/g;
function dataBlob(u){
  const m=u.match(/^data:(image\/[\w.+-]+)((?:;[\w=-]+)*),(.*)$/s);if(!m)return null;
  const s=/;base64/.test(m[2])?atob(m[3]):unescape(encodeURIComponent(decodeURIComponent(m[3]))),a=new Uint8Array(s.length);
  for(let i=0;i<s.length;i++)a[i]=s.charCodeAt(i);
  return new Blob([a],{type:m[1]});
}
// get(ref): the file a reference points to as a Blob, or null. Returns {text,title,imgs,lost}
async function withPics(raw,web,get){
  const refs=[],gone={},num=u=>{let k=refs.indexOf(u);if(k<0)k=refs.push(u)-1;return `img:${k+1}`};
  let text,title='';
  if(web){
    const d=new DOMParser().parseFromString(raw,'text/html');
    d.querySelectorAll('img').forEach(e=>{const u=e.getAttribute('src')||e.getAttribute('data-src');if(!u||/^(https?:)?\/\//i.test(u))return;const left=imgOf(k=>e.getAttribute(k)),m=num(u);gone[m.slice(4)]=left;e.setAttribute('src',m)});
    ({md:text,title}=htmlToMd(d.documentElement.outerHTML,true));
  }else{
    const data=[],defs={};
    text=raw.replace(/\r\n?/g,'\n').replace(DATA,u=>`nsdata:${data.push(u)-1}`);
    text.replace(/^ {0,3}\[([^\]^][^\]]*)\]:\s*(<[^>\n]*>|\S+)/gm,(m,k,u)=>{defs[k.toLowerCase()]=destOf(u)});
    const mark=(alt,u,m)=>/^(https?:)?\/\//i.test(u)?m:imgMd(alt,num(u.replace(/^nsdata:(\d+)$/,(_,k)=>data[k])));
    text=text.replace(MDREF,(m,f,_1,code,_2,ob,obAlt,alt,dest,rAlt,ref,img)=>{
      if(f||code)return m;
      if(ob)return /\.(png|jpe?g|gif|webp|svg|avif|bmp)$/i.test(ob.trim())?mark(/^\d+(x\d+)?$/.test(obAlt||'')?'':obAlt,ob.trim(),m):m;
      if(img){const u=attrOf(img,'src');return u?mark(attrOf(img,'alt'),u,m):m}
      if(ref!=null){const u=defs[(ref||rAlt).toLowerCase()];return u?mark(rAlt,u,m):m}
      return dest.trim()?mark(alt,destOf(dest),m):m;
    });
    // definitions of embedded images are dead weight now
    text=text.replace(/^ {0,3}\[[^\]\n]+\]:\s*<?nsdata:\d+>?.*$/gm,'').replace(/nsdata:\d+/g,'');
  }
  const imgs=[],at=new Map();let lost=0;
  const used=[...new Set([...text.matchAll(PIC)].map(m=>+m[2]))].filter(n=>refs[n-1]!==undefined);
  for(const [k,n] of used.entries()){
    if(k%5===4)busy(`讀取圖片 ${k+1} / ${used.length}…`);
    let p=null;try{const b=await get(refs[n-1]);if(b&&(imgs.length<PIC_MAX))p=await fitPic(b)}catch(e){console.warn(e)}
    if(p&&p!=='small')at.set(n,imgs.push(p));else{at.set(n,p||null);if(!p&&gone[n]!=='')lost++}
  }
  text=text.replace(PIC,(m,alt,n)=>{const p=at.get(+n);return typeof p==='number'?`![${alt}](img:${p})`:p==='small'?(alt.trim()?`![${alt}]()`:''):gone[n]===''?'':`![${alt}]()`});
  return{text,title,imgs,lost};
}

/* ---------- ZIP ---------- */
const nfc=s=>s.normalize('NFC').replace(/\\/g,'/');
const dirOf=p=>p.slice(0,p.lastIndexOf('/')+1), baseOf=p=>p.slice(p.lastIndexOf('/')+1);
// finds the file that a link in dir points to; when folders do not match, a file name that is there only once is enough
function zipFinder(files,dir){
  const low=new Map(),base=new Map();
  for(const p of files.keys()){low.set(p.toLowerCase(),p);const b=baseOf(p).toLowerCase();base.set(b,base.has(b)?'':p)}
  return ref=>{
    const clean=ref.replace(/^file:\/+/,''),tries=[clean,clean.replace(/[?#].*$/,'')];
    for(const t of [...tries])try{tries.push(decodeURIComponent(t))}catch{}
    for(const t of tries){
      const out=[];for(const s of (t.startsWith('/')?t:dir+nfc(t)).split('/'))if(s==='..')out.pop();else if(s&&s!=='.')out.push(s);
      const p=low.get(nfc(out.join('/')).toLowerCase());if(p)return p;
    }
    for(const t of tries){const p=base.get(nfc(baseOf(t)).toLowerCase());if(p)return p}
    return null;
  };
}
async function openZip(buf,deep=0){
  let z;try{z=await window.JSZip.loadAsync(buf)}catch{throw new Error('這個 ZIP 打不開')}
  const files=new Map();
  for(const e of Object.values(z.files))if(!e.dir&&!/(^|\/)(__MACOSX\/|\.)/.test(e.name)&&(e._data?.uncompressedSize||0)<=FILE_MAX)files.set(nfc(e.name),e);
  const docs=[...files.keys()].filter(p=>/\.(md|markdown|x?html?)$/i.test(p)),inner=[...files.keys()].filter(p=>/\.zip$/i.test(p));
  if(!docs.length&&inner.length&&deep<2)return openZip(await files.get(inner[0]).async('arraybuffer'),deep+1);   // Notion puts a ZIP inside the ZIP
  return{files,docs};
}
async function zipText(f){
  busy('打開 ZIP…');await loadScript(JSZ);
  const {files,docs}=await openZip(await f.arrayBuffer());
  if(!docs.length)throw new Error('ZIP 裡沒有 Markdown 或 HTML 檔');
  const isM=p=>/\.(md|markdown)$/i.test(p),pool=docs.some(isM)?docs.filter(isM):docs,size=p=>files.get(p)._data?.uncompressedSize||0;
  const main=p=>/^article\./i.test(baseOf(p))?0:1;
  pool.sort((a,b)=>main(a)-main(b)||a.split('/').length-b.split('/').length||size(b)-size(a));
  const p=pool[0],find=zipFinder(files,dirOf(p));
  const r=await textOf(await readText(new File([await files.get(p).async('arraybuffer')],baseOf(p))),!isM(p),true,baseOf(main(p)?p:f.name).replace(/\.[^.]+$/,'').replace(/\s[0-9a-f]{32}$/,''),async ref=>{
    if(/^data:/.test(ref))return dataBlob(ref);
    const q=find(ref),type=q&&mimeOf(q);return type?new Blob([await files.get(q).async('arraybuffer')],{type}):null;
  });
  return{...r,more:main(p)?pool.length-1:0};
}
// one more line after loading, when there is something to say
const packSays=r=>[r.imgs?.length?`讀進 ${r.imgs.length} 張圖`:'',r.lost?`${r.lost} 張圖找不到或打不開`:'',r.more?`ZIP 裡有 ${r.more+1} 篇,打開的是「${cut(r.title,24)}」`:''].filter(Boolean).join(';');

/* ---------- start screen: how to make a ZIP ---------- */
const PK_REPO='nike951847/Non-Stop', PK_CMDS=()=>[`/plugin install nonstop --marketplace ${PK_REPO}`,`/nonstop:pack ${soleUrl(S.text)||'文章網址'}`];
let howOpen=false;
function showHow(){
  const el=$('#howbox');if(!el)return;
  el.innerHTML=`<details class="secs how"${howOpen?' open':''}><summary>連圖片一起讀網頁</summary>
   <p class="small">這個頁面不能載入其他網站的圖。電腦上有 Claude Code 的話,可以把文章和圖打包成一個 ZIP,再拖進來。</p>
   ${['第一次先安裝','之後每篇輸入這一行'].map((t,i)=>`<p class="fl">${t}</p><div class="cmd"><code id="cmd${i}"></code>${ui.button('複製',{kind:'cmdc',attrs:`data-i="${i}" aria-label="複製:${t}"`})}</div>`).join('')}
   <p class="small">做好的 ZIP 會在「下載」資料夾。需要 Python 3.8 以上。要登入或付費的網頁抓不到,請用瀏覽器「列印 → 存成 PDF」。<a href="https://github.com/${PK_REPO}#連圖片一起讀" target="_blank" rel="noopener noreferrer">詳細說明</a></p></details>`;
  const d=el.firstChild;d.ontoggle=()=>{howOpen=d.open};
  el.querySelectorAll('.cmdc').forEach(b=>b.onclick=async()=>{
    const c=$('#cmd'+b.dataset.i);
    try{await navigator.clipboard.writeText(c.textContent);toast('已複製,貼到 Claude Code 執行')}
    catch{getSelection().selectAllChildren(c);toast('已選取這一行,請手動複製')}
  });
  howCmds();
}
// a link in the text box goes straight into the command
function howCmds(){PK_CMDS().forEach((t,i)=>{const c=$('#cmd'+i);if(c)c.textContent=t})}
function openHow(){howOpen=true;showHow();const s=$('#howbox summary');s.scrollIntoView({block:'center'});s.focus({preventScroll:true})}

/* ---------- on the page ---------- */
function picHTML(alt,dest){
  const n=dest.match(/^img:(\d+)$/)?.[1],p=n&&picAt(n);alt=alt.trim();
  return p?`<button type="button" class="mdpic" data-n="${n}" aria-label="放大圖片${alt?':'+esc(alt):''}"><img src="${p.url}" width="${p.w}" height="${p.h}" alt="${esc(alt)}"></button>`
    :`<span class="mdimg">${alt?'圖:'+esc(alt):'(這裡有一張圖)'}</span>`;
}
// a picture that behaves like a PDF page, so it zooms the same way
async function picPage(p){
  const im=await loadImg(p.url);
  return{pic:true,getViewport:({scale,offsetX=0,offsetY=0})=>({width:p.w*scale,height:p.h*scale,offsetX,offsetY}),
    render:({canvasContext:x,viewport:v})=>{x.fillStyle='#fff';x.fillRect(0,0,x.canvas.width,x.canvas.height);x.imageSmoothingQuality='high';x.drawImage(im,v.offsetX,v.offsetY,v.width,v.height);return{promise:Promise.resolve(),cancel(){}}}};
}
document.addEventListener('click',async e=>{
  const b=e.target.closest?.('.mdpic'),p=b&&picAt(b.dataset.n);if(!p)return;
  e.preventDefault();
  const o=openOv();o.style.setProperty('--pw',Math.min(1000,p.w*2)+'px');
  try{await zoomPage(o,await picPage(p))}catch(err){console.error(err)}
});
