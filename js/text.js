/* Non-stop · text utilities and skim selection */
/* ---------- text utils ---------- */
const CJK=/[㐀-鿿豈-﫿぀-ヿ가-힯]/;
const units=s=>(s.match(/[㐀-鿿豈-﫿぀-ヿ가-힯]/g)||[]).length+2*(s.match(/[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*/g)||[]).length;
function clean(s){
  return s.replace(/\r/g,'').replace(/(\w)-\n(\w)/g,'$1$2')
    .replace(/([㐀-鿿,。、;:!?「」()])\n(?=[㐀-鿿,。、;:!?「」()])/g,'$1')
    .replace(/[ \t]*\n[ \t]*/g,' ').replace(/[ \t ]{2,}/g,' ').trim();
}
const sents=p=>p.split(/(?<=[。!?!?;;])|(?<=[.!?])\s+(?=[A-Z0-9"“(\[])/).map(x=>x.trim()).filter(Boolean);
/* reference lists are skipped; appendices after them are kept */
const REFHEAD=/^\s*((\d+|[IVX]+)\.?\s+)?(References|REFERENCES|Bibliography|BIBLIOGRAPHY|參考文獻|参考文献|引用文獻)\s*$/;
const APPHEAD=/^\s*((Appendix|APPENDIX|Appendices|APPENDICES|Supplementary|SUPPLEMENTARY|Supplemental|SUPPLEMENTAL|Backup|BACKUP)(?![a-z])|附錄|附录|補充資料|補充材料)[^,;,;]{0,80}$/;
const APPLETTER=/^\s*A(\.1)?\.?\s+[A-Z][A-Za-z-]{2,}[^,;]{0,70}$/;   // "A Proofs", "A. Proofs": needs more evidence, it can also be an author
const isApp=s=>APPHEAD.test(s)&&!/[.。]\s*$/.test(s);
const isAppLetter=s=>APPLETTER.test(s)&&!/[.。]\s*$/.test(s)&&!/\b[A-Z]\.\s/.test(s.replace(/^\s*A(\.1)?\.?\s+/,''))&&!/\b(19|20)\d{2}\b/.test(s);
// state of every line: body, refs, app (appendix) or end. late(i): far enough to trust the heading alone; letter(i): layout or spacing says it is a heading
function refStates(L,late,letter){
  let st='body';
  return L.map((s,i)=>{
    if(st!=='refs'&&REFHEAD.test(s)&&(late(i)||L.slice(i+1,i+13).filter(x=>/^\s*(\[\d+\]|\d+\.\s)|\b(19|20)\d{2}\b/.test(x)).length>=2))st='refs';
    else if(st==='refs'&&(isApp(s)||(isAppLetter(s)&&letter(i))))st='app';
    else if(st==='app'&&/^\s*((NeurIPS|ICML|ICLR)\s+)?(Paper|Reproducibility)\s+Checklist\s*$/i.test(s))st='end';
    return st;
  });
}
function cutRefs(text,skim){
  const L=text.split('\n'),st=refStates(L,i=>i>L.length*.5,i=>!L[i-1]?.trim()&&i+1<L.length);
  return L.filter((_,i)=>st[i]==='body'||(st[i]==='app'&&!skim)).join('\n');
}
function joinPiece(a,b,np){return a?a+(np?'\n\n':(CJK.test(a.slice(-1))&&CJK.test(b[0])?'':' '))+b:b}
function makeChunks(blocks,target,count=units){
  const pieces=[];let afterGap=false;
  for(const b of blocks){
    if(b.gap){pieces.push({t:GAP,p:null,np:true});afterGap=true;continue}
    const cont=b.cont&&!afterGap;afterGap=false;
    const bi=b.L?S.blocks.indexOf(b):-1;
    if(!b.whole&&count(b.t)>target*1.3){let pos=0;(b.md?mdSents:sents)(b.t).forEach((x,i)=>{const at=b.t.indexOf(x,pos),st=at<0?pos:at;pos=st+x.length;pieces.push({t:x,p:b.p,np:i===0&&!cont,seg:bi>=0?[bi,st,pos]:null})})}
    else pieces.push({t:b.t,p:b.p,np:!cont,h:!!b.h,brk:!!b.brk,seg:bi>=0?[bi,0,b.t.length]:null});
  }
  const addSeg=(c,g)=>{if(!g)return;const l=c.segs[c.segs.length-1];if(l&&l[0]===g[0]&&g[1]<=l[2]+2)l[2]=Math.max(l[2],g[2]);else c.segs.push([...g])};
  const out=[];let cur=null;
  for(const pc of pieces){
    const u=count(pc.t);
    if(cur&&(pc.brk||((cur.u+u>target*1.25||pc.h)&&cur.u>=target*.45))){out.push(cur);cur=null}
    if(!cur)cur={t:'',u:0,pages:[],segs:[]};
    cur.t=joinPiece(cur.t,pc.t,pc.np);cur.u+=u;addSeg(cur,pc.seg);
    if(pc.p&&!cur.pages.includes(pc.p))cur.pages.push(pc.p);
  }
  if(cur){if(out.length&&cur.u<target*.3){const l=out[out.length-1];l.t=joinPiece(l.t,cur.t,true);l.u+=cur.u;cur.pages.forEach(p=>l.pages.includes(p)||l.pages.push(p));cur.segs.forEach(g=>addSeg(l,g))}else out.push(cur)}
  return out.map(c=>c.segs.length?{t:c.t,pages:c.pages,segs:c.segs}:{t:c.t,pages:c.pages});
}
/* ---------- time first: the sitting decides how big the chunks are ---------- */
const readSecs=c=>clamp(Math.round(units(c.t)/10)+10*(c.figs?.length||c.pics||0),READ,180);
// answering, grading, feedback and the usual share of follow-ups, in seconds
const askSecs=()=>{const d=D();return (d.early+d.write)/2+12+d.fu*(d.fuP??.6)*(d.fuWrite+d.reread+12)};
const chunkEst=c=>readSecs(c)+askSecs();
const estOf=cs=>cs.reduce((s,c)=>s+chunkEst(c),0);
// chunk size that makes u units fit the sitting; never below the depth's own size, never too long for one question
function planT(u){const d=D(),left=S.mins*60-u/10;return left<=0?d.max:clamp(u*askSecs()/left,d.units,d.max)}
const planSecs=u=>u/10+Math.max(1,Math.ceil(u/planT(u)))*askSecs();
function buildChunks(){
  const d=D();let t=d.units,cs=chunksAt(t);
  if(estOf(cs)<=S.mins*60)return cs;
  t=planT(cs.reduce((s,c)=>s+units(c.t),0));
  for(let k=0;k<5;k++){cs=chunksAt(t);if(estOf(cs)<=S.mins*60||t>=d.max)break;t=Math.min(d.max,t*1.2)}
  return cs;
}
/* sections to choose from: [{name,kind,u,app,ids}]. ids point into the block list. Without usable headings there is only the text and its appendix, or nothing */
function secList(B,isTop,name,count=units){
  const secs=[{name:'標題與摘要',kind:'abs',ids:[]}];
  B.forEach((b,i)=>{
    const l=secs[secs.length-1];
    if(b.app){if(l.app)l.ids.push(i);else secs.push({name:'附錄',kind:'skip',app:true,ids:[i]});return}
    if(isTop(b)&&!(secKind(name(b))==='abs'&&secs.length===1))secs.push({name:name(b).slice(0,90),kind:secKind(name(b)),ids:[i]});
    else if(l.app)secs.push({name:'附錄後的內容',kind:'other',ids:[i]});else l.ids.push(i);
  });
  let out=secs.filter(s=>s.ids.length);
  const body=out.filter(s=>!s.app);
  if(body.length<4){const app=out.filter(s=>s.app);if(!app.length)return null;out=[{name:'正文',kind:'body',ids:body.flatMap(s=>s.ids)},{name:'附錄',kind:'skip',app:true,ids:app.flatMap(s=>s.ids)}].filter(s=>s.ids.length)}
  const k=out.map(s=>s.kind),a=k.indexOf('intro'),r=k.indexOf('res');
  out.forEach((s,i)=>{s.u=s.ids.reduce((n,j)=>n+count(B[j].t),0);if(s.kind==='other'&&a>=0&&i>a&&(r<0||i<r))s.kind='method'});
  return out;
}
function pdfSections(){
  const B=S.blocks;if(!B)return null;
  const nm=b=>b.t.trim(),tops=S.layout?B.filter(b=>b.h&&!b.app&&headLevel(nm(b))===1):[];
  // numbered papers: headings count up in one style, so a line of code or a footnote that starts with a number is not one
  const dot=/^(\d+|[IVX]+)\.\s+\S/,any=/^(\d+|[IVX]+)\.?\s+\S/,re=tops.filter(b=>dot.test(nm(b))).length>=3?dot:any,strict=tops.filter(b=>re.test(nm(b))).length>=3;
  const R={I:1,V:5,X:10},val=x=>/\d/.test(x)?+x:[...x].reduce((n,c,i)=>n+(R[c]<(R[x[i+1]]||0)?-R[c]:R[c]),0);let last=0;
  const T=new Set(tops.filter(b=>{
    if(!strict)return true;
    const m=nm(b).match(re);if(!m)return ['abs','concl','skip'].includes(secKind(nm(b)));
    const v=val(m[1]);if(v<=last||v>last+2)return false;last=v;return true;
  }));
  return secList(B,b=>T.has(b),nm);
}
// plain text has no headings to go by, only the appendix after the references
function textSections(){
  const all=cutRefs(S.text||'',false),body=cutRefs(S.text||'',true),a=units(all)-units(body);
  return a>8?[{name:'正文',kind:'body',u:units(body),ids:[0]},{name:'附錄',kind:'skip',app:true,u:a,ids:[1]}]:null;
}
const isMdText=()=>S.md||isMd(S.text);
const sections=()=>S.blocks?pdfSections():isMdText()?mdSections(S.text):textSections();
const secKey=s=>s.name+s.u, isHad=s=>!!S.had?.includes(secKey(s));   // read in an earlier round of the same text
// what this reading covers; null when there was nothing to choose from
function scopeOf(){
  const L=S.depth==='skim'?null:sections(),on=L&&secOn(L);if(!L)return null;
  const left=L.filter((s,i)=>!on[i]&&!isHad(s)&&(s.app||s.kind!=='skip'));   // acknowledgements are not missed
  return{keys:L.filter((s,i)=>on[i]).map(secKey),names:L.filter((s,i)=>on[i]).map(s=>s.name),had:L.filter((s,i)=>!on[i]&&isHad(s)).map(s=>s.name),left:left.map(s=>s.name),part:left.some(s=>!s.app)};
}
const isPart=()=>!!(S.scope&&(S.scope.part||S.scope.had.length));   // more than an appendix was left out of this reading
const someNames=(a,n=4)=>a.slice(0,n).join('、')+(a.length>n?`等 ${a.length} 節`:'');
/* which of them are read. Appendices and acknowledgements are off until chosen. A close reading starts with the method, as much of it as fits the sitting */
function secOn(L){
  if(!L)return null;
  const sig=S.depth+'|'+L.map(s=>s.name+s.u).join('|');
  if(S.sel?.sig===sig)return S.sel.on;
  let on=L.map(s=>!s.app&&s.kind!=='skip'&&!isHad(s));
  if(S.had&&!on.some(Boolean))on=L.map(s=>!isHad(s));
  if(S.depth==='deep'&&L.length>2){
    const cand=L.some(s=>s.kind==='method'&&!isHad(s))?L.map(s=>s.kind==='method'&&!isHad(s)):on;let u=0,full=false;
    on=L.map((s,i)=>{if(!cand[i]||full)return false;if(u&&planSecs(u+s.u)>S.mins*60+PAUSE_SLACK){full=true;return false}u+=s.u;return true});
  }
  return on;
}
// chosen blocks in reading order, cut wherever something was left out, so no chunk jumps over a gap
function pickRuns(B,L){
  const on=secOn(L);if(!on)return [B];
  const keep=new Set(L.flatMap((s,i)=>on[i]?s.ids:[])),runs=[];
  B.forEach((b,i)=>{if(!keep.has(i))return;if(i&&keep.has(i-1)&&runs.length)runs[runs.length-1].push(b);else runs.push([b])});
  return runs;
}
function chunksAt(target){
  if(S.blocks){
    const skim=S.depth==='skim',runs=skim?[S.blocks.filter(b=>!b.app)]:pickRuns(S.blocks,pdfSections());   // skimming leaves appendices out
    const isPdf=S.file?.kind==='pdf';
    if(S.perPage){
      // at most four pages: more images than that are not sent
      const maxP=Math.min(4,Math.max(D().pages,Math.round(D().pages*target/D().units))),out=[];let cur=null;
      const flush=()=>{if(cur){out.push({t:cur.t,pages:cur.pages});cur=null}};
      for(const b of runs.flat()){
        const u=units(b.t);
        if(u<8&&!isPdf)continue;
        if(u>target*2){flush();out.push(...makeChunks([b],target));continue}
        const w=Math.max(u,60);
        if(cur&&(cur.pages.length>=maxP||cur.u+w>target*1.2))flush();
        if(!cur)cur={t:'',u:0,pages:[]};
        if(b.t)cur.t=joinPiece(cur.t,b.t,true);
        cur.u+=w;cur.pages.push(b.p);
      }
      flush();return out;
    }
    if(S.layout&&skim){const sk=skimChunks(target);if(sk)return sk}
    const min=S.layout?2:8,out=runs.flatMap(r=>makeChunks(r.filter(b=>units(b.t)>=min),target));
    return S.layout?attachFigs(out):out;
  }
  if(isMdText())return mdChunks(S.text,target);
  const app=S.depth!=='skim'&&!!secOn(textSections())?.[1];
  let txt=cutRefs(S.text||'',!app);
  if(app&&!secOn(textSections())[0]){const body=new Set(cutRefs(S.text||'',true).split('\n'));txt=txt.split('\n').filter(l=>!l.trim()||!body.has(l)).join('\n')}
  const blocks=txt.split(/\n\s*\n/).map(t=>({t:clean(t),p:null})).filter(b=>b.t);
  return makeChunks(blocks,target);
}

/* ---------- skim for papers: read the skeleton (abstract, intro, problem, method outline, results, conclusion) ---------- */
const STAGES={abs:'摘要',intro:'引言',prob:'問題定義',method:'方法骨架',res:'主要結果',concl:'結論'};
const STAGE_FOCUS={abs:'這篇要解決什麼問題、用什麼方法、主要成果是什麼',intro:'問題為什麼重要、現有方法不足在哪裡、這篇的貢獻',prob:'問題的輸入、輸出、目標和限制條件',method:'方法分成哪幾步、每一步解決什麼問題;附了流程圖或演算法時,可以直接考它',res:'主要結果表或圖顯示什麼、贏在哪裡、付出什麼代價',concl:'主要貢獻和限制'};
const GAP='⋯(中間略過)⋯';
const headLevel=s=>/^\d+\.\d+/.test(s)||/^[A-HJ-UWYZ]\.\s/.test(s)?2:1;
function secKind(s){
  const t=s.toLowerCase().replace(/^(\d+(\.\d+)*\.?|[ivx]+\.|第?[一二三四五六七八九十\d]+[章節、.])\s*/,'').trim();
  if(/^(abstract|摘要)/.test(t))return 'abs';
  if(/introduction|motivation|^(引言|緒論|前言|導論|簡介)|動機/.test(t))return 'intro';
  if(/related work|prior work|previous work|literature|相關(研究|工作)|文獻(回顧|探討)/.test(t))return 'related';
  if(/preliminar|problem (formulation|statement|definition)|formulation|definitions?\b|notation|background|問題(定義|描述|設定)|背景|預備知識/.test(t))return 'prob';
  if(/experiment|evaluation|results?\b|benchmark|實驗|結果|評估/.test(t))return 'res';
  if(/conclusion|summary|concluding|future work|discussion|結論|結語|討論/.test(t))return 'concl';
  if(/acknowledg|appendix|致謝|附錄/.test(t))return 'skip';
  return 'other';
}
// picks the blocks worth skimming, by stage. B: {t, h heading, top section heading, name, cont, aux not running text, table}
function skimPick(B,target,count=units){
  const secs=[{kind:'front',head:-1,bl:[]}];
  B.forEach((b,i)=>{
    const nm=b.name??b.t,top=b.top??(b.h&&headLevel(nm)===1);
    if(top&&!/^(index terms|keywords)/i.test(nm))secs.push({kind:secKind(nm),head:i,bl:[]});
    else secs[secs.length-1].bl.push(i);
  });
  const kinds=secs.map(s=>s.kind);
  if(secs.length<4||!kinds.includes('intro')||!(kinds.includes('concl')||kinds.includes('res')))return null;
  const iIntro=kinds.indexOf('intro'),iRes=kinds.indexOf('res');
  secs.forEach((s,k)=>{if(s.kind==='other')s.kind=k>iIntro&&(iRes<0||k<iRes)?'method':'skip'});
  const ORG=/rest of (this|the) paper|paper is organized|organized as follows/i;
  const paras=s=>s.bl.filter(i=>!B[i].h&&!B[i].cont&&!B[i].aux&&!ORG.test(B[i].t));
  const wc=ids=>ids.flatMap(i=>{const o=[i];for(let j=i+1;j<B.length&&B[j].cont&&!B[j].h;j++)o.push(j);return o});
  const capU=(ids,lim)=>{const out=[];let u=0;for(const i of ids){out.push(i);if(!B[i].h)u+=count(B[i].t);if(u>lim)break}return out};
  const NUM=/\d+(\.\d+)?\s*(%|×|x\b|times|倍)/i;
  const pick={abs:[],intro:[],prob:[],method:[],res:[],concl:[]};
  for(const s of secs){
    const P=paras(s),H=s.head>=0?[s.head]:[];
    if(s.kind==='front'||s.kind==='abs')pick.abs.push(...H,...s.bl);
    else if(s.kind==='intro')pick.intro.push(...H,...wc(P.length<=3?P:[P[0],...P.slice(-2)]));
    else if(s.kind==='prob')pick.prob.push(...capU([...H,...s.bl],target*1.6));
    else if(s.kind==='method'){
      pick.method.push(...H);
      let want=true;
      for(const i of s.bl){if(B[i].h){pick.method.push(i);want=true}else if(want&&!B[i].cont&&!B[i].aux){pick.method.push(...wc([i]));want=false}}
    }
    else if(s.kind==='res'){
      const extra=P.slice(1).filter(i=>NUM.test(B[i].t)).slice(0,2);
      const tb=s.bl.find(i=>B[i].table);
      pick.res.push(...H,...wc([...(P.length?[P[0]]:[]),...extra]),...(tb!=null?[tb]:[]));
    }
    else if(s.kind==='concl')pick.concl.push(...capU([...H,...s.bl],target*1.6));
  }
  return pick;
}
function skimStages(B,pick,target,count=units,parts=b=>[b]){
  const out=[];
  for(const st of Object.keys(STAGES)){
    const ids=[...new Set(pick[st])].sort((a,b)=>a-b);if(!ids.length)continue;
    const bl=[];let prev=null;
    for(const i of ids){if(prev!=null&&i>prev+1)bl.push({gap:true});bl.push(...parts(B[i]));prev=i}
    const cs=makeChunks(bl,target,count);
    for(const c of cs){
      c.t=c.t.replace(new RegExp('^(\\s*'+GAP+')+\\s*|(\\s*'+GAP+')+\\s*$','g'),'');
      if(!c.t.trim())continue;
      c.stage=st;out.push(c);
    }
  }
  return out.length<3?null:out;
}
function skimChunks(target){
  const B=S.blocks?.filter(b=>!b.app);if(!S.layout||!B?.length)return null;
  const pick=skimPick(B,target),out=pick&&skimStages(B,pick,target);if(!out)return null;
  attachFigs(out);
  // the method outline should show its flow figure / algorithm, the results their main table
  const pagesOf=st=>new Set(out.filter(c=>c.stage===st).flatMap(c=>c.pages));
  const used=new Set(out.flatMap(c=>c.figs||[]));
  for(const c of out){
    if(c.stage!=='method'&&c.stage!=='res')continue;
    if((c.figs||[]).length>=2)continue;
    const ps=pagesOf(c.stage);
    const want=S.layout.figs.filter(f=>!used.has(f.key)&&ps.has(f.p)&&(c.stage==='method'?(f.key[0]==='A'||/overview|flow|framework|architecture|pipeline/i.test(f.cap)):f.key[0]==='T'));
    for(const f of want.slice(0,2-(c.figs||[]).length)){(c.figs||(c.figs=[])).push(f.key);used.add(f.key);c.t+='\n\n〔圖表〕'+f.cap}
  }
  return out;
}
const readSec=i=>{const c=S.chunks[i];return c?readSecs(c):READ};
const stageTag=c=>c?.stage?'・'+STAGES[c.stage]:'';
