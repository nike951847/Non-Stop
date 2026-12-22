/* Non-stop · where a chunk sits on its page. Used when one busy page is split into several chunks.
   Matches the chunk's letters and digits against the page's text in PDF order; returns null when it is not sure. */
const letters=t=>String(t||'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,'');
// [start,end] of a chunk inside the page text, searching from where the previous chunk ended
function spanIn(page,c,from){
  let st=-1;
  for(const n of [24,12]){
    for(let o=0;o<=48&&o+n<=c.length&&st<0;o+=6){const k=page.indexOf(c.slice(o,o+n),from);if(k>=0)st=Math.max(from,k-o)}
    if(st>=0)break;
  }
  if(st<0)return null;
  const guess=st+c.length,tail=c.slice(-16);let en=-1;
  for(let k=page.indexOf(tail,st);k>=0;k=page.indexOf(tail,k+1)){const e=k+tail.length;if(en<0||Math.abs(e-guess)<Math.abs(en-guess))en=e}
  if(en<0||Math.abs(en-guess)>Math.max(40,c.length*.25))return null;
  return[st,en];
}
// areas of chunk i on page p as shares of the page, in reading order: [{x0,y0,x1,y1,n}]
async function locate(p,i){
  if((S.chunks[i]?.pages||[]).length!==1)return null;
  const pg=await PDF.getPage(p),vp=pg.getViewport({scale:1}),its=(await pg.getTextContent()).items.filter(x=>x.str);
  let page='';const at=its.map(x=>{const s=page.length;page+=letters(x.str);return[s,page.length]});
  let from=0,sp=null;
  for(let j=0;j<=i;j++){
    const c=S.chunks[j];if(!c.pages?.includes(p)||c.pages.length!==1)continue;
    sp=spanIn(page,letters(c.t),from);if(sp)from=sp[1];
  }
  if(!sp||sp[1]-sp[0]>page.length*.85)return null;   // the whole page is the chunk: nothing to point at
  const out=[];let last=null,side=0,all=0;
  its.forEach((x,k)=>{
    const n=Math.min(at[k][1],sp[1])-Math.max(at[k][0],sp[0]);if(n<=0)return;
    const [a,b,c,d,e,f]=x.transform,h=Math.hypot(c,d)||x.height,w=x.width,r=Math.hypot(a,b)||1,ux=a/r,uy=b/r;
    // corners of the text box, from just below the baseline to its top
    const pts=[[0,-.2*h],[w,-.2*h],[0,.9*h],[w,.9*h]].map(([u,v])=>vp.convertToViewportPoint(e+u*ux-v*uy,f+u*uy+v*ux));
    all+=n;if(Math.abs(pts[1][1]-pts[0][1])>Math.abs(pts[1][0]-pts[0][0]))side+=n;
    const q={x0:Math.min(...pts.map(z=>z[0]))/vp.width,x1:Math.max(...pts.map(z=>z[0]))/vp.width,y0:Math.min(...pts.map(z=>z[1]))/vp.height,y1:Math.max(...pts.map(z=>z[1]))/vp.height,n};
    const o=out[out.length-1];
    // a big jump up or down is a new column or a new place
    if(o&&Math.abs(q.y0-last.y0)<.08){o.x0=Math.min(o.x0,q.x0);o.y0=Math.min(o.y0,q.y0);o.x1=Math.max(o.x1,q.x1);o.y1=Math.max(o.y1,q.y1);o.n+=n}
    else out.push({...q});
    last=q;
  });
  return out.length&&side<all*.3?out:null;   // text lying on its side: the column test above does not hold
}
// view that fits the width of the area the chunk starts in, with that area at the top
function viewOf(rs){
  const all=rs.reduce((s,r)=>s+r.n,0),r=rs.find(r=>r.n>=all*.2)||rs.reduce((a,b)=>b.n>a.n?b:a);
  const pad=.022,z=clamp(1/(r.x1-r.x0+2*pad),1,5);
  return{z,x:(r.x0+r.x1)/2-.5/z,y:r.y0-pad};
}
