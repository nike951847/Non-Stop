/* Non-stop · zoomable page image: pinch, double tap, trackpad, drag, buttons.
   The page keeps its frame; only the layer inside moves. After a move the visible part is drawn again so small print stays sharp. */
const ZMAX=8;
const zoomAt=new Map();   // page -> {z,x,y}; x,y = top left corner as a share of the page. Kept between reading, writing and chunks on the same page
// soft veil over the page: clear over the chunk plus a margin, then a gradual fade. Small on purpose; stretching keeps it smooth
function fade(areas,ar){
  const w=240,h=Math.round(w/ar),cv=document.createElement('canvas'),x=cv.getContext('2d'),im=x.createImageData(w,h);
  const PAD=.016,SOFT=.09;   // margin and fade distance as shares of the page width
  for(let j=0,o=3;j<h;j++)for(let i=0;i<w;i++,o+=4){
    const px=(i+.5)/w,py=(j+.5)/w;let d=9;
    for(const r of areas)d=Math.min(d,Math.hypot(Math.max(r.x0-px,px-r.x1,0),Math.max(r.y0/ar-py,py-r.y1/ar,0)));
    const t=clamp((d-PAD)/SOFT,0,1);
    im.data[o-3]=im.data[o-2]=im.data[o-1]=255;im.data[o]=Math.round(t*t*(3-2*t)*125);
  }
  cv.width=w;cv.height=h;cv.className='zf';x.putImageData(im,0,0);return cv;
}
// a highlighter stroke down the margin: uneven edges, slanted pen tip, ink a little denser at the rims and where the pen stops
function stroke(len){
  const W=14,L=Math.max(24,Math.round(len)),n=Math.max(2,Math.round(L/34));
  const wob=(k,a)=>Math.sin(k*1.7+a)*.7+Math.sin(k*.61+a*2.3)*.8;
  const left=[],right=[];
  for(let k=0;k<=n;k++){const y=5+(L-10)*k/n;left.push([2+wob(k,.4),y+2.5]);right.push([12+wob(k,2.1),y-2.5])}
  const curve=ps=>ps.slice(1).map((p,k)=>{const q=ps[k];return `Q${q[0].toFixed(1)} ${q[1].toFixed(1)} ${((q[0]+p[0])/2).toFixed(1)} ${((q[1]+p[1])/2).toFixed(1)}`}).join('')+`L${ps[ps.length-1].map(v=>v.toFixed(1)).join(' ')}`;
  const back=right.slice().reverse(),d=`M${left[0].join(' ')}${curve(left)}L${back[0].join(' ')}${curve(back)}Z`;
  const e=L-13;
  return `<svg viewBox="0 0 ${W} ${L}" preserveAspectRatio="none" aria-hidden="true"><path class="ink" d="${d}"/><path class="rim" d="${d}"/><path class="end" d="M2 ${e+5}L12 ${e}L12 ${L-7.5}L2 ${L-2.5}Z"/><path class="dry" d="M5.2 ${L*.12}V${L*.9}M8.6 ${L*.05}V${L*.72}" stroke-dasharray="${L*.16} ${L*.05} ${L*.3} ${L*.09}"/></svg>`;
}
let placed=-1;             // chunk the view was last moved to; writing keeps whatever view reading ended with
// i: chunk to point at on this page (left out in the full-page overlay)
async function zoomPage(box,p,i=null){
  const pg=p.pic?p:await PDF.getPage(p),nm=p.pic?'圖片':`第 ${p} 頁`,v1=pg.getViewport({scale:1});
  const areas=i==null?null:await locate(p,i).catch(e=>{console.error(e);return null}),home=areas&&viewOf(areas);
  const fresh=i!=null&&placed!==i&&S.idx===i;
  if(fresh){if(home)zoomAt.set(p,home);else if(S.chunks[i]?.pages?.length===1)zoomAt.delete(p);placed=i}
  if(!box.isConnected)return;
  const el=document.createElement('div');el.className='zpage';
  el.innerHTML=`<div class="zbar"><span class="small">${p.pic?'':nm+'・'}${home?'黃線旁是這一段':'雙指或點兩下放大'}</span>${home?'<button class="zh">這一段</button>':''}<button class="zr ghost" hidden>${p.pic?'整張':'整頁'}</button><button class="zo" aria-label="縮小${nm}">−</button><button class="zi" aria-label="放大${nm}">＋</button></div><div class="zv"><div class="zl"><canvas></canvas></div></div>`;
  box.append(el);
  const fr=el.querySelector('.zv'),layer=el.querySelector('.zl'),base=el.querySelector('canvas'),q=s=>el.querySelector(s);
  fr.style.setProperty('--ar',v1.width/v1.height);
  (areas||[]).forEach(r=>{const m=document.createElement('i');m.className='zm';for(const [k,v] of [['--l',r.x0],['--t',r.y0],['--w',r.x1-r.x0],['--h',r.y1-r.y0]])m.style.setProperty(k,v);m.innerHTML=stroke((r.y1-r.y0)*fr.clientHeight*home.z);if(fresh)m.classList.add('draw');layer.append(m)});
  if(areas)layer.append(fade(areas,v1.width/v1.height));
  const dpr=window.devicePixelRatio||1,s={z:1,x:0,y:0,...zoomAt.get(p)};
  let timer,task=null,sharp=null;
  // draw only what is visible, at the current zoom
  const detail=async()=>{
    if(!el.isConnected||s.z<1.05)return;
    const w=fr.clientWidth,h=fr.clientHeight,sc=w/v1.width*s.z*dpr,at={...s};
    task?.cancel();
    const cv=document.createElement('canvas');cv.className='zd';cv.width=Math.round(w*dpr);cv.height=Math.round(h*dpr);
    for(const [k,v] of [['--l',at.x],['--t',at.y],['--k',1/at.z]])cv.style.setProperty(k,v);
    const mine=task=pg.render({canvasContext:cv.getContext('2d'),viewport:pg.getViewport({scale:sc,offsetX:-at.x*v1.width*sc,offsetY:-at.y*v1.height*sc})});
    try{await mine.promise;if(task!==mine)return;sharp?.remove();sharp=cv;layer.append(cv)}
    catch(e){if(e?.name!=='RenderingCancelledException')console.error(e)}
  };
  // some blank room under the page, so its last lines can also be brought to the top of the screen
  const maxY=()=>1-1/s.z+.5/s.z*Math.min(1,(s.z-1)*2);
  const show=()=>{
    s.z=clamp(s.z,1,ZMAX);s.x=clamp(s.x,0,1-1/s.z);s.y=clamp(s.y,0,maxY());
    for(const k of ['z','x','y'])layer.style.setProperty('--'+k,s[k]);
    layer.style.setProperty('--mk',clamp(4*s.z,6,13));   // pen width on screen; thinner on the whole page, where columns sit close
    const on=s.z>1;fr.classList.toggle('on',on);q('.zr').hidden=!on;q('.zo').disabled=!on;q('.zi').disabled=s.z>=ZMAX;
    if(!on){task?.cancel();sharp?.remove();sharp=null}
    on?zoomAt.set(p,{...s}):zoomAt.delete(p);
    clearTimeout(timer);timer=setTimeout(detail,150);
  };
  const busyHand=()=>{if(W)W.last=Math.max(W.last,now())};   // looking at the source counts as activity while writing
  // zoom by a factor and keep the point (px,py: share of the frame) in place
  const zoom=(f,px=.5,py=.5)=>{const z=clamp(s.z*f,1,ZMAX);s.x+=px/s.z-px/z;s.y+=py/s.z-py/z;s.z=z;busyHand();show()};
  const pan=(dx,dy)=>{const r=fr.getBoundingClientRect();s.x-=dx/r.width/s.z;s.y-=dy/r.height/s.z;busyHand();show()};
  const canPan=(dx,dy)=>{if(s.z<=1)return false;const e=.001;return Math.abs(dx)>Math.abs(dy)?(dx>0?s.x>e:s.x<1-1/s.z-e):(dy>0?s.y>e:s.y<maxY()-e)};
  const at=(x,y)=>{const r=fr.getBoundingClientRect();return[(x-r.left)/r.width,(y-r.top)/r.height]};
  const toggle=(x,y)=>zoom(s.z>1?1/s.z:3,...at(x,y));
  q('.zi').onclick=()=>zoom(1.6);q('.zo').onclick=()=>zoom(1/1.6);q('.zr').onclick=()=>zoom(1/s.z);
  if(home)q('.zh').onclick=()=>{Object.assign(s,home);busyHand();show()};

  // touch: two fingers zoom and move; one finger moves the image only while there is more to see that way, else the page scrolls
  let t=null,tap=null;
  const mid=ts=>({x:(ts[0].clientX+ts[1].clientX)/2,y:(ts[0].clientY+ts[1].clientY)/2,d:Math.hypot(ts[0].clientX-ts[1].clientX,ts[0].clientY-ts[1].clientY)||1});
  const begin=e=>{const ts=e.touches;t=ts.length>=2?{two:true,...mid(ts)}:ts.length?{x:ts[0].clientX,y:ts[0].clientY,sx:ts[0].clientX,sy:ts[0].clientY,own:t?.two||null}:null};
  fr.addEventListener('touchstart',e=>{if(e.touches.length>=2){e.preventDefault();tap=null}begin(e)},{passive:false});
  fr.addEventListener('touchmove',e=>{
    if(!t)return;
    if(e.touches.length>=2){e.preventDefault();const m=mid(e.touches);if(t.two){pan(m.x-t.x,m.y-t.y);zoom(m.d/t.d,...at(m.x,m.y))}t={two:true,...m};return}
    const x=e.touches[0].clientX,y=e.touches[0].clientY;
    if(t.own==null)t.own=canPan(x-t.x,y-t.y);
    if(t.own){e.preventDefault();pan(x-t.x,y-t.y)}
    t.x=x;t.y=y;
  },{passive:false});
  fr.addEventListener('touchend',e=>{
    if(!e.touches.length&&t&&!t.two&&Math.hypot(t.x-t.sx,t.y-t.sy)<10){
      const n={x:t.x,y:t.y,at:e.timeStamp};
      if(tap&&n.at-tap.at<320&&Math.hypot(n.x-tap.x,n.y-tap.y)<30){e.preventDefault();toggle(n.x,n.y);tap=null}else tap=n;
    }
    begin(e);
  },{passive:false});
  fr.addEventListener('touchcancel',()=>{t=null});

  // mouse and trackpad
  fr.addEventListener('dblclick',e=>{e.preventDefault();toggle(e.clientX,e.clientY)});
  fr.addEventListener('wheel',e=>{
    if(e.ctrlKey){e.preventDefault();zoom(Math.exp(-clamp(e.deltaY,-40,40)*.012),...at(e.clientX,e.clientY))}
    else if(canPan(-e.deltaX,-e.deltaY)){e.preventDefault();pan(-e.deltaX,-e.deltaY)}
  },{passive:false});
  let gs=1;   // Safari trackpad pinch
  fr.addEventListener('gesturestart',e=>{e.preventDefault();gs=1});
  fr.addEventListener('gesturechange',e=>{e.preventDefault();if(t)return;zoom(e.scale/gs,...at(e.clientX,e.clientY));gs=e.scale});
  fr.addEventListener('pointerdown',e=>{
    if(e.pointerType!=='mouse'||e.button||s.z<=1)return;
    e.preventDefault();fr.setPointerCapture(e.pointerId);let x=e.clientX,y=e.clientY;
    const mv=m=>{pan(m.clientX-x,m.clientY-y);x=m.clientX;y=m.clientY},up=()=>{fr.removeEventListener('pointermove',mv)};
    fr.addEventListener('pointermove',mv);fr.addEventListener('pointerup',up,{once:true});fr.addEventListener('pointercancel',up,{once:true});
  });

  const vp=pg.getViewport({scale:(fr.clientWidth||600)/v1.width*dpr});
  base.width=vp.width;base.height=vp.height;
  show();
  await pg.render({canvasContext:base.getContext('2d'),viewport:vp}).promise;
}
