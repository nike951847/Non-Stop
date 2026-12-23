/* Non-stop · ask Claude */
/* ---------- ask Claude about the current chunk ---------- */
let chatCtl=null;
// the reading countdown stops while a question is being written or answered. A draft left alone for ASK_HOLD stops counting as writing
const ASK_HOLD=30000;
let askAt=-1e9;   // last sign of writing in the ask box
const asking=t=>{const q=$('#askq');return !!chatCtl||!!q&&t-askAt<ASK_HOLD&&(!!q.value.trim()||document.activeElement===q)};
function askHTML(){
  return `<div class="ask"><h2>有問題?問 Claude${S.phase==='read'?'<span class="small">計時會暫停</span>':''}</h2><div id="chat"></div>
   <form id="askf" class="row"><input id="askq" type="text" autocomplete="off" placeholder="${S.phase==='read'?'這一步為什麼要這樣做?':'我哪裡想錯了?'}" aria-label="問 Claude"><button class="ink icon" id="asks" aria-label="送出問題" title="送出問題"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 16.5V4M4.5 9.5 10 4l5.5 5.5"/></svg></button></form></div>`;
}
function renderChat(){
  const box=$('#chat');if(!box)return;
  const list=S.chat[S.idx]||[];
  box.innerHTML=list.map(()=>'<div class="cq"></div><div class="ca"></div>').join('');
  const qs=box.querySelectorAll('.cq'),as=box.querySelectorAll('.ca');
  list.forEach((m,k)=>{qs[k].textContent=m.q;as[k].textContent=m.a||m.err||'思考中…';math(qs[k]);math(as[k])});
}
function bindAsk(){
  renderChat();
  const f=$('#askf'),q=$('#askq'),ph=document.createElement('div');ph.className='askph';
  const upd=()=>{
    const on=!!q.value.trim(),fl=f.classList.contains('float');
    if(on&&!fl){ph.style.setProperty('--h',f.offsetHeight+'px');f.before(ph);f.classList.add('float')}
    else if(!on&&fl){f.classList.remove('float');ph.remove()}
  };
  askAt=-1e9;
  q.addEventListener('input',()=>{askAt=now();upd()});
  q.addEventListener('focus',()=>{askAt=now()});
  q.addEventListener('keydown',e=>{if(e.key==='Escape'&&f.classList.contains('float')){e.stopPropagation();q.blur()}});
  f.onsubmit=e=>{e.preventDefault();const v=q.value.trim();if(!v||chatCtl)return;q.value='';askAt=-1e9;upd();askClaude(v);
    requestAnimationFrame(()=>[...document.querySelectorAll('#chat .cq')].pop()?.scrollIntoView({behavior:'smooth',block:'start'}))};
}
const DOC_MAX=60000;
const docText=()=>S.blocks?S.blocks.map(b=>b.t||'').filter(Boolean).join('\n\n'):S.chunks[0]?.md?noLinks(S.text):(S.text||'');
function docContext(i){
  const full=docText().trim();if(!full)return '';
  if(full.length<=DOC_MAX)return full;
  const key=(S.chunks[i]?forAI(S.chunks[i]):'').split(GAP).join('').trim().slice(0,40);
  let at=key?full.indexOf(key):-1;if(at<0)at=Math.round(full.length*i/S.chunks.length);
  const a=Math.max(0,Math.min(at-45000,full.length-DOC_MAX));
  return (a>0?'(前面省略)…\n':'')+full.slice(a,a+DOC_MAX)+(a+DOC_MAX<full.length?'\n…(後面省略)':'');
}
function chatIntro(i){
  const c=S.chunks[i],prev=earlier(i,false),r=S.res[i],doc=docContext(i);
  return `你是學習者的家教。學習者正在逐段閱讀「${S.title||'一份文件'}」,現在在第 ${i+1}/${S.chunks.length} 段,對這段有問題想問你。
用繁體中文回答:先直接回答,需要時再拿一個很小的具體例子說明。如果是演算法、證明或公式,用編號步驟走過例子。整體控制在 3 到 8 句。
回答以本段為主。問題牽涉到本段沒有定義的符號、術語、引用的定理或圖表時,到下面的全文裡找:找到就直接說明,並說出處(例如「III 節定義過」「式 (3)」)。用到學習者還沒讀到的後文時,先說「後面會講到」再簡短說明。全文裡都找不到,才說不確定。
${STE}
${doc&&doc!==forAI(c).trim()?`\n全文(供查前後文的定義、符號和引用;學習者依序讀到本段,本段之後的還沒讀):\n"""\n${doc}\n"""\n`:''}
${r?.rounds?.length?'學習者剛才的問答:\n'+r.rounds.map(x=>`問:${x.q}\n答:${cut(x.a,400)||'(空白)'}\n回饋:${x.feedback}`).join('\n')+'\n':''}${prev?'前面段落:\n'+prev+'\n':''}
本段原文:
"""
${forAI(c).slice(0,SRC_MAX)||NOTEXT}
"""${ownNote('tell')}`;
}
async function askClaude(q){
  const i=S.idx,list=(S.chat[i]=S.chat[i]||[]),item={q,a:''};
  const hist=list.filter(m=>m.a);list.push(item);renderChat();
  const el=[...document.querySelectorAll('#chat .ca')].pop();
  const turns=[{role:'user',content:chatIntro(i)}];
  for(const m of hist)turns.push({role:'user',content:m.q},{role:'assistant',content:m.a});
  turns.push({role:'user',content:q});
  chatCtl=new AbortController();
  const opts={signal:chatCtl.signal,cache:false,...OPUS,onText:({text})=>{item.a=text;if(el?.isConnected){el.textContent=text;math(el)}}};
  try{
    const res=await askText(i,turns,opts);
    item.a=res.text;
  }catch(e){
    item.a=e?.text||'';
    if(e?.code!=='cancelled'){noteDead(e);if(!item.a)item.err=errText(e)}
    if(!item.a){list.splice(list.indexOf(item),1)}
  }finally{
    chatCtl=null;
    save();if(S.idx===i)renderChat();
    if(item.err&&!list.includes(item)&&S.idx===i){const b=$('#chat');if(b){const d=document.createElement('p');d.className='small';d.textContent=item.err;b.append(d)}}
  }
}
