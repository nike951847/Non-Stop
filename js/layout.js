/* Non-stop · paper layout: crop the original instead of showing whole pages */
/* ---------- paper layout: crop the original instead of showing whole pages ----------
   From pdf.js text positions: drop running headers/footers, page numbers, review line numbers
   and footnotes; pull the title/author block into an info card; find figure/table regions
   from their captions; keep each paragraph's line boxes so a chunk can be cropped back out. */
const CAPRE=/^(Fig\.?|Figure|FIGURE|FIG\.?|Table|TABLE|Algorithm|ALGORITHM)\s*(\d+|[IVXLC]+)(?=\s*[.:—–-]|\s*$)/;
const figKey=(w,n)=>(/^f/i.test(w)?'F':/^t/i.test(w)?'T':'A')+String(n).toUpperCase();
async function layoutPdf(doc,tcs){
  const U=window.pdfjsLib.Util,N=doc.numPages,pages=[];
  for(let i=1;i<=N;i++){
    busy(`分析版面 ${i} / ${N} 頁…`);
    const pg=await doc.getPage(i),vp=pg.getViewport({scale:1}),tc=tcs[i-1]||await pg.getTextContent();
    const its=[];
    for(const it of tc.items){
      const m=U.transform(vp.transform,it.transform),fs=Math.hypot(m[2],m[3])||Math.abs(it.height)||10;
      if(Math.abs(m[1])>fs*.1||Math.abs(m[2])>fs*.1)continue;           // rotated text: watermarks, axis labels
      its.push({s:it.str||'',x0:m[4],x1:m[4]+(it.width||0),base:m[5],fs,eol:!!it.hasEOL});
    }
    // review line numbers: short digit runs stacked at one x, 8+ per page
    const num=its.filter(o=>/^\d{1,4}$/.test(o.s.trim())),grp=new Map();
    for(const o of num){const k='r'+Math.round(o.x1/6);grp.set(k,(grp.get(k)||0)+1);const k2='l'+Math.round(o.x0/6);grp.set(k2,(grp.get(k2)||0)+1)}
    for(const o of num)if(grp.get('r'+Math.round(o.x1/6))>=8||grp.get('l'+Math.round(o.x0/6))>=8)o.ln=true;
    const lines=[];let cur=null;
    for(const o of its){
      if(o.ln){continue}
      const blank=!o.s.trim();
      const ref=cur?Math.max(o.fs,cur.fs):o.fs;
      const nl=!cur||cur.eol||Math.abs(o.base-cur.base)>ref*.5||o.x0<cur.x1-ref*1.5||o.x0>cur.x1+ref*1.5;
      if(nl){
        if(blank){if(cur&&o.eol)cur.eol=true;continue}
        cur={s:'',x0:o.x0,x1:o.x0,base:o.base,fs:o.fs,top:o.base-o.fs*.85,bot:o.base+o.fs*.25,eol:false};lines.push(cur);
      }
      if(blank){if(cur.s&&!cur.s.endsWith(' '))cur.s+=' '}
      else{
        if(cur.s&&o.x0-cur.x1>ref*.15&&!/\s$/.test(cur.s)&&!CJK.test(cur.s.slice(-1)))cur.s+=' ';
        cur.s+=o.s;
      }
      cur.x1=Math.max(cur.x1,o.x1);cur.fs=Math.max(cur.fs,o.fs);
      cur.top=Math.min(cur.top,o.base-o.fs*.85);cur.bot=Math.max(cur.bot,o.base+o.fs*.25);
      if(o.eol)cur.eol=true;
    }
    lines.forEach(l=>{l.s=l.s.replace(/\s+/g,' ').trim()});
    pages.push({W:vp.width,H:vp.height,lines:lines.filter(l=>l.s)});
  }
  // body font size: the size carrying the most characters
  const fsw=new Map();
  for(const p of pages)for(const l of p.lines){const k=Math.round(l.fs*2)/2;fsw.set(k,(fsw.get(k)||0)+l.s.length)}
  const bodyFs=[...fsw].sort((a,b)=>b[1]-a[1])[0]?.[0]||10;
  const isBodyFs=l=>Math.abs(l.fs-bodyFs)<=bodyFs*.12;
  // usual gap between two lines of the same paragraph
  const gaps=[];
  for(const p of pages){
    const ls=p.lines.filter(isBodyFs).sort((a,b)=>a.top-b.top);
    for(let k=1;k<ls.length;k++)for(let j=k-1;j>=Math.max(0,k-4);j--){const a=ls[j],b=ls[k];if(Math.abs(a.x0-b.x0)<bodyFs*2){const g=b.top-a.bot;if(g>-bodyFs*.3&&g<bodyFs*.6)gaps.push(g);break}}
  }
  gaps.sort((a,b)=>a-b);
  const bodyGap=gaps.length?gaps[gaps.length>>1]:bodyFs*.15;
  // running headers/footers and page numbers
  const norm=s=>s.toLowerCase().replace(/\d+/g,'#').replace(/\s+/g,' ');
  const seen=new Map();
  pages.forEach((p,i)=>{for(const l of p.lines){if(l.bot<p.H*.085||l.top>p.H*.92){const k=norm(l.s);if(!seen.has(k))seen.set(k,new Set());seen.get(k).add(i)}}});
  const rep=Math.max(2,Math.ceil(N*.3));
  for(const p of pages)for(const l of p.lines){
    if(!(l.bot<p.H*.085||l.top>p.H*.92))continue;
    if((N>=2&&seen.get(norm(l.s)).size>=rep)||/^(page\s*)?(\d+|[ivxlc]+)(\s*(of|\/)\s*\d+)?$/i.test(l.s)||(l.top>p.H*.92&&l.fs<bodyFs*.9))l.rm='hf';
  }
  // columns
  let defCols=null;
  for(const p of pages){
    const body=p.lines.filter(l=>!l.rm&&isBodyFs(l)&&l.s.length>=20);
    const Ls=body.filter(l=>l.x1<=p.W*.53),Rs=body.filter(l=>l.x0>=p.W*.47);
    const mn=a=>Math.min(...a),mx=a=>Math.max(...a);
    if(Ls.length>=4&&Rs.length>=4){
      p.two=true;
      p.cols={L:[mn(Ls.map(l=>l.x0)),mx(Ls.map(l=>l.x1))],R:[mn(Rs.map(l=>l.x0)),mx(Rs.map(l=>l.x1))]};
      p.cols.F=[p.cols.L[0],p.cols.R[1]];p.split=(p.cols.L[1]+p.cols.R[0])/2;
    }else if(body.length>=4){p.two=false;p.cols={F:[mn(body.map(l=>l.x0)),mx(body.map(l=>l.x1))]}}
    if(p.cols&&(!defCols||body.length>defCols.n))defCols={n:body.length,two:p.two,cols:p.cols,split:p.split};
  }
  for(const p of pages){
    if(!p.cols){p.two=defCols?.two||false;p.cols=defCols?.cols||{F:[p.W*.1,p.W*.9]};p.split=defCols?.split}
    for(const l of p.lines)l.col=!p.two?'F':l.x1<=p.split+l.fs*.5?'L':l.x0>=p.split-l.fs*.5?'R':'F';
  }
  const inCol=(l,col)=>col==='F'||l.col===col||l.col==='F';
  const bodyLike=(l,p)=>!l.rm&&isBodyFs(l)&&l.s.length>=25&&(l.x1-l.x0)>=.5*((p.cols[l.col]||p.cols.F)[1]-(p.cols[l.col]||p.cols.F)[0]);
  // messy pages (cheat sheets, posters, dense tables): less than half of the text sits in
  // full-width body lines. Cropping those cuts through boxes and tables, so they are shown whole.
  // Short pages (a last page with a figure) are left alone.
  for(const p of pages){
    const live=p.lines.filter(l=>!l.rm),all=live.reduce((a,l)=>a+l.s.length,0);
    const body=live.filter(l=>bodyLike(l,p)).reduce((a,l)=>a+l.s.length,0);
    p.messy=all>=1200&&body/all<.5;
  }
  // figures and tables, found from their captions
  const figs=[],have=new Set();
  pages.forEach((p,pi)=>{
    const live=p.lines.filter(l=>!l.rm&&!(l.bot<p.H*.085||l.top>p.H*.92));
    const bTop=Math.min(...live.map(l=>l.top),p.H*.08),bBot=Math.max(...live.map(l=>l.bot),p.H*.9);
    for(const l of p.lines){
      if(l.rm)continue;
      const m=l.s.match(CAPRE);if(!m)continue;
      const key=figKey(m[1],m[2]);if(have.has(key))continue;
      const col=(l.x1-l.x0)>p.W*.6||(p.two&&l.col==='F')?'F':l.col;
      const [cx0,cx1]=col==='F'&&p.two?p.cols.F:(p.cols[col]||p.cols.F);
      // caption lines: this one plus tightly spaced lines below it in the same column
      const cap=[l];
      const below=p.lines.filter(o=>!o.rm&&o!==l&&inCol(o,col)&&o.top>=l.top).sort((a,b)=>a.top-b.top);
      let cg=-1;
      for(const o of below){
        const last=cap[cap.length-1],g=o.top-last.bot;
        if(g>=l.fs*.6||Math.abs(o.fs-l.fs)>=.6||CAPRE.test(o.s)||cap.length>=8)break;
        if(g>Math.max(cg,bodyGap)+l.fs*.2)break;
        cg=Math.max(cg,g);cap.push(o);
      }
      const cTop=Math.min(...cap.map(o=>o.top)),cBot=Math.max(...cap.map(o=>o.bot));
      const others=p.lines.filter(o=>!cap.includes(o)&&inCol(o,col)&&bodyLike(o,p));
      // a paragraph's short last line still counts as text, not as part of the figure
      for(const o of p.lines){
        if(o.rm||cap.includes(o)||others.includes(o)||!inCol(o,col)||!isBodyFs(o))continue;
        if(others.some(q=>q.col===o.col&&o.top-q.bot>-1&&o.top-q.bot<o.fs*.6&&Math.abs(o.x0-q.x0)<o.fs*2))others.push(o);
      }
      const up=()=>{const a=others.filter(o=>o.bot<=cTop+1);const t=a.length?Math.max(...a.map(o=>o.bot))+2:bTop;return{y0:t,y1:cBot+2,h:cTop-t}};
      const down=()=>{const a=others.filter(o=>o.top>=cBot-1);const b=a.length?Math.min(...a.map(o=>o.top))-2:bBot;return{y0:cTop-2,y1:b,h:b-cBot}};
      let r=key[0]==='F'?up():down();
      if(r.h<25){const r2=key[0]==='F'?down():up();if(r2.h>r.h)r=r2}
      if(r.h<10)continue;
      const rect={x0:cx0-4,x1:cx1+4,y0:r.y0-2,y1:r.y1+2};
      for(const o of p.lines){
        if(o.rm||!inCol(o,col))continue;
        const cy=(o.top+o.bot)/2,cx=(o.x0+o.x1)/2;
        if(cy>=rect.y0&&cy<=rect.y1&&cx>=rect.x0&&cx<=rect.x1)o.rm=cap.includes(o)?'cap':'fig';
      }
      have.add(key);
      figs.push({key,p:pi+1,...rect,cap:cap.map(o=>o.s).join(' ')});
    }
  });
  // footnotes: small-font lines at the bottom of a column, under body text
  for(const p of pages)for(const col of p.two?['L','R']:['F']){
    const ls=p.lines.filter(l=>!l.rm&&(p.two?l.col===col:true)).sort((a,b)=>b.top-a.top);
    const g=[];let above=null;
    for(const l of ls){
      if(l.fs<bodyFs*.88&&l.top>p.H*.55){if(CAPRE.test(l.s)){g.length=0;above=null;break}g.push(l)}
      else{above=l;break}
    }
    if(g.length&&above&&isBodyFs(above))g.forEach(l=>l.rm='fn');
  }
  // title / authors / affiliations on page 1, above the abstract (or the introduction heading)
  let meta=null;
  const p1=pages[0];
  if(p1){
    const live=p1.lines.filter(l=>!l.rm);
    const ab=live.find(l=>/^abstract\b/i.test(l.s))||live.find(l=>/^(1|I)\.?\s+introduction\b/i.test(l.s));
    if(ab){
      const fr=live.filter(l=>l.bot<=ab.top+1&&l.top<ab.top);
      const y0=Math.min(...fr.map(l=>l.top)),y1=Math.max(...fr.map(l=>l.bot));
      if(fr.length&&y1-y0<p1.H*.5){
        fr.forEach(l=>l.rm='front');
        const big=Math.max(...fr.map(l=>l.fs));
        const title=fr.filter(l=>l.fs>=big-.5).map(l=>l.s).join(' ');
        meta={p:1,x0:Math.max(0,Math.min(...fr.map(l=>l.x0))-6),x1:Math.min(p1.W,Math.max(...fr.map(l=>l.x1))+6),y0:y0-6,y1:y1+6,
          title,info:fr.filter(l=>l.fs<big-.5).map(l=>l.s).join('\n')};
      }
    }
  }
  // reading order without the reference list, paragraphs with line boxes
  const blocks=[],flow=[];let prev=null,blk=null;
  const colW=(p,c)=>{const r=p.cols[c]||p.cols.F;return r[1]-r[0]};
  const heading=s=>(s.length<90&&/^(\d+(\.\d+)*\.?|[IVX]+\.|[A-Z]\.)\s+\S/.test(s)&&!/[,;]$/.test(s))||(s.length<30&&/^(abstract|index terms|keywords)\b/i.test(s));
  for(let pi=0;pi<N;pi++){
    const p=pages[pi];
    let ord=p.lines.filter(l=>!l.rm).sort((a,b)=>a.top-b.top||a.x0-b.x0);
    if(p.two){
      const out=[];let band={L:[],R:[]};
      const flush=()=>{out.push(...band.L,...band.R);band={L:[],R:[]}};
      for(const l of ord){if(l.col==='F'){flush();out.push(l)}else band[l.col].push(l)}
      flush();ord=out;
    }
    for(const l of ord)flow.push({pi,l});
  }
  // a lettered appendix heading is larger than the reference entries, or stands clear of the line above it
  const letter=i=>{
    const {pi,l}=flow[i],a=flow[i-1],near=flow.slice(Math.max(0,i-12),i).map(x=>x.l.fs).sort((x,y)=>x-y),fs=near[near.length>>1]||l.fs;
    return l.fs>fs*1.08||(!!a&&a.pi===pi&&a.l.col===l.col&&l.top-a.l.bot>l.fs*1.2);
  };
  const states=refStates(flow.map(x=>x.l.s),i=>flow[i].pi+1>N*.5,letter);
  let was='body';
  for(const [i,{pi,l}] of flow.entries()){
      const p=pages[pi],st0=states[i],app=st0==='app',first=app&&was!=='app';was=st0;
      if(st0==='refs'||st0==='end'){prev=null;continue}
      const sameFlow=prev&&prev.pi===pi&&prev.l.col===l.col;
      const gap=sameFlow?l.top-prev.l.bot:0;
      const cs=(p.cols[l.col]||p.cols.F)[0];
      const ended=prev&&/[.:!?。!?]$/.test(prev.l.s);
      const hd=first||(app&&/^[A-Z](\.\d+)*\.?\s+[A-Z]/.test(l.s)&&l.s.length<90&&l.fs>bodyFs*1.05)||heading(l.s)&&(!prev||!sameFlow||ended||prev.h||gap>prev.l.fs*.3);
      const brk=!prev||!sameFlow||gap>prev.l.fs*.65||hd||prev.h
        ||(ended&&l.x0-cs>l.fs*.8)||(ended&&(prev.l.x1-prev.l.x0)<.6*colW(p,l.col));
      if(brk){
        blk={t:'',p:pi+1,col:l.col,cont:!!prev&&!sameFlow&&!ended&&!prev.h&&!hd,L:[]};if(hd)blk.h=1;if(app)blk.app=1;if(first)blk.brk=1;blocks.push(blk);
      }
      let st;
      if(!blk.t){st=0;blk.t=l.s}
      else if(/[A-Za-z]-$/.test(blk.t)&&/^[a-z]/.test(l.s)){blk.t=blk.t.slice(0,-1);st=blk.t.length;blk.t+=l.s}
      else{const sp=CJK.test(blk.t.slice(-1))&&CJK.test(l.s[0])?'':' ';st=blk.t.length+sp.length;blk.t+=sp+l.s}
      blk.L.push([+l.top.toFixed(1),+l.bot.toFixed(1),st,blk.t.length]);
      prev={pi,l,h:hd};
  }
  const lay={pages:pages.map(p=>({W:p.W,H:p.H,cols:p.cols,...(p.messy?{messy:true}:{})})),figs,meta};
  return{blocks,lay};
}
function attachFigs(chunks){
  const L=S.layout;if(!L?.figs?.length)return chunks;
  const RE=/\b(Fig(?:ure)?s?\.?|Tables?|Alg(?:orithm)?s?\.?)\s*(\d+|[IVXLC]+\b)/gi;
  for(const c of chunks){
    const keys=[];
    for(const m of c.t.matchAll(RE)){const k=figKey(m[1],m[2]);if(!keys.includes(k)&&L.figs.some(f=>f.key===k))keys.push(k)}
    c.figs=keys.slice(0,units(c.t)>800?5:3);
    const caps=c.figs.map(k=>L.figs.find(f=>f.key===k).cap).filter(Boolean);
    if(caps.length)c.t+='\n\n'+caps.map(x=>'〔圖表〕'+x).join('\n');
  }
  return chunks;
}
function chunkRects(c){
  const L=S.layout,out=[];
  for(const [bi,s,e] of c.segs||[]){
    const b=S.blocks[bi];if(!b?.L)continue;
    const ls=b.L.filter(x=>x[3]>s&&x[2]<e);if(!ls.length)continue;
    const y0=Math.min(...ls.map(x=>x[0])),y1=Math.max(...ls.map(x=>x[1]));
    const pg=L.pages[b.p-1],cr=pg.cols[b.col]||pg.cols.F;
    const last=out[out.length-1];
    if(last&&last.p===b.p&&last.col===b.col&&y0-last.y1<30&&y0>=last.y0-2)last.y1=Math.max(last.y1,y1);
    else out.push({p:b.p,col:b.col,x0:cr[0],x1:cr[1],y0,y1});
  }
  // a listing or figure whose lines are now full width, now one column: a short piece between two full-width ones belongs to them
  const near=(a,b)=>a.p===b.p&&b.y0-a.y1<30&&b.y0>=a.y0-2;
  for(let i=1;i+1<out.length;){
    const [a,m,z]=[out[i-1],out[i],out[i+1]];
    if(a.col==='F'&&z.col==='F'&&m.col!=='F'&&m.y1-m.y0<=60&&near(a,m)&&near(m,z)){a.y1=Math.max(a.y1,m.y1,z.y1);a.x0=Math.min(a.x0,m.x0,z.x0);a.x1=Math.max(a.x1,m.x1,z.x1);out.splice(i,2)}else i++;
  }
  return out.map(r=>({p:r.p,x0:r.x0-5,x1:r.x1+5,y0:r.y0-4,y1:r.y1+4}));
}
function chunkFigs(c){
  const rs=chunkRects(c);
  return (c.figs||[]).map(k=>S.layout.figs.find(f=>f.key===k)).filter(f=>f&&!rs.some(r=>r.p===f.p&&f.y0>=r.y0-3&&f.y1<=r.y1+3&&f.x0>=r.x0-8&&f.x1<=r.x1+8));
}
async function cropCanvas(r,zoom){
  const pg=await PDF.getPage(r.p),w=r.x1-r.x0,h=r.y1-r.y0,dpr=window.devicePixelRatio||1,sc=zoom*dpr;
  const vp=pg.getViewport({scale:sc,offsetX:-r.x0*sc,offsetY:-r.y0*sc});
  const cv=document.createElement('canvas');cv.width=Math.ceil(w*sc);cv.height=Math.ceil(h*sc);
  cv.style.setProperty('--w',Math.round(w*zoom)+'px');cv.classList.add('cc');
  const ctx=cv.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,cv.width,cv.height);
  await pg.render({canvasContext:ctx,viewport:vp}).promise;
  return cv;
}
async function renderCrops(c){
  const box=$('#pg');if(!box||!PDF)return;
  const W=box.clientWidth||600,rs=chunkRects(c);
  // too narrow for the crop to stay readable (single-column paper on a phone): cleaned text first
  const raw=box.parentNode?.querySelector('.raw');
  if(raw&&rs.length&&W/Math.max(...rs.map(r=>r.x1-r.x0))<1.15){
    box.parentNode.insertBefore(raw,box);raw.open=true;raw.querySelector('summary').textContent='整理過的文字(螢幕較窄,原文裁切圖在下面,點圖可放大)';
  }
  const items=[...rs.map(r=>({r})),...chunkFigs(c).map(f=>({r:f,fig:f.key}))];
  for(const it of items){
    try{
      const cv=await cropCanvas(it.r,Math.min(W/(it.r.x1-it.r.x0),it.fig?1.6:1.9));
      if(!box.isConnected)return;
      const d=document.createElement('div');d.className='crop'+(it.fig?' cf':'');d.tabIndex=0;d.setAttribute('role','button');d.setAttribute('aria-label','放大這塊原文');
      if(it.fig){const s=document.createElement('p');s.className='small';s.textContent='本段提到的'+(it.fig[0]==='T'?'表':it.fig[0]==='A'?'演算法':'圖');d.append(s)}
      d.append(cv);d.onclick=()=>bigCrop(it.r);d.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();bigCrop(it.r)}};
      box.append(d);
    }catch(e){console.error(e)}
  }
  if(c.pages?.length&&box.isConnected){const b=document.createElement('button');b.className='ghost';b.textContent='看整頁';b.onclick=()=>bigPages(c.pages);box.append(b)}
}
async function bigCrop(r){
  const o=openOv();const w=Math.min(innerWidth-32,1100);
  try{o.append(await cropCanvas(r,Math.max(w/(r.x1-r.x0),1.5)))}catch(e){console.error(e)}
}
async function bigPages(ps){
  const o=openOv();
  for(const p of ps.slice(0,4)){if(!o.isConnected)return;try{await zoomPage(o,p)}catch(e){console.error(e)}}
}
function openOv(){
  $('.ov')?.remove();
  const o=document.createElement('div');o.className='ov ovc';o.setAttribute('role','dialog');o.setAttribute('aria-label','原文放大');
  o.innerHTML='<button class="ink" id="ovx">關閉</button>';
  o.onclick=e=>{if(e.target===o||e.target.id==='ovx')o.remove()};
  document.body.append(o);$('#ovx').focus();return o;
}
async function renderMeta(){
  const box=$('#mc'),m=S.layout?.meta;if(!box||!m||!PDF)return;
  try{const cv=await cropCanvas(m,Math.min((box.clientWidth||600)/(m.x1-m.x0),1.4));if(box.isConnected){box.append(cv);box.onclick=()=>bigCrop(m)}}catch(e){console.error(e)}
}
