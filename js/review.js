/* Non-stop · closed-book review a few days later. One question at a time on the start screen: no count, no reminder, can be skipped for the day.
   No countdown and no wiping here: the point is to remember, and pressure gets in the way of that. The result changes no other score. */
const RV_GAPS=[3,10,30], RV_OK=70, RV_SKIP='feynman-read-review', DAY=864e5;
let RV=new Map();   // sid/k -> {sid,k,step,due,list:[one entry per review],wait: an answer that has no grade yet}
let AK=new Set();   // sid/k of the chunks whose answers are stored; the rest have nothing to compare with
let rvRun=0;        // goes up whenever the review screen is left, so a late reply does nothing
const rvId=x=>x.sid+'/'+x.k;
const daysSince=t=>Math.max(1,Math.round((Date.now()-t)/DAY));
const rvToday=()=>{try{return localStorage.getItem(RV_SKIP)===logDay(Date.now())}catch{return false}};
const rvDone=()=>{try{localStorage.setItem(RV_SKIP,logDay(Date.now()))}catch{}};
// an answer waiting for its grade first; then the weakest chunk that is due
function rvNext(){
  const t=Date.now(),out=[];
  for(const r of logShown())for(const x of r.items){
    const id=r.id+'/'+x.k,v=RV.get(id);
    if(!AK.has(id))continue;
    const it={sid:r.id,k:x.k,title:r.title,at:r.at,was:x.v,wait:v?.wait};
    if(it.wait)return it;
    if(!v?.over&&(v?.due??r.at+RV_GAPS[0]*DAY)<=t)out.push(it);
  }
  return out.sort((a,b)=>a.was-b.was||a.at-b.at)[0]||null;
}
function showReview(){
  const box=$('#rvbox');if(!box)return;
  // one card on top of the start screen: when it is taken, the review goes next to what has been read
  if(loadSaved()||$('#queue .next'))$('#logbox').before(box);else $('#queue').before(box);
  const it=rvNext();
  if(!it||!it.wait&&rvToday()){box.innerHTML='';return}
  box.innerHTML=`<div class="file next"><p class="small">${it.wait?'複習・回答已經存好,還沒批改':`複習一題・${daysSince(it.at)} 天前讀過`}</p><b>${esc(it.title)}</b><span class="small qi">${it.wait?'':'不看原文,不計時,不影響其他分數'}</span><div class="row">${ui.button(it.wait?'接著批改':'開始複習',{id:'rvgo'})}${it.wait?'':ui.button('今天跳過',{id:'rvskip',kind:'ghost'})}</div></div>`;
  $('#rvgo').onclick=()=>goReview(it);
  const sk=$('#rvskip');if(sk)sk.onclick=()=>{rvDone();showReview()};
}
const rvPut=v=>{RV.set(rvId(v),v);return ntx('readwrite',(l,a,r)=>r.put(v)).then(()=>true,e=>{console.error(e);return false})};
const rvAsk=async(p,o)=>parseLoose((await AI(p+JSON_NOTE,{cache:false,...o})).text);

/* ---------- prompts ---------- */
// what is known about the chunk, for both prompts
function rvFacts(it,row){
  const m=row.rounds.map(x=>`問:${x.q}\n${x.model?`參考答案:${x.model}\n`:''}當時的缺口:${x.gap||'(無)'}`).join('\n');
  return `文件標題:${it.title}\n這段的要點:${row.points.join(';')||'(無)'}\n當時的題目:\n${m}${row.src?`\n這段的原文:\n"""\n${row.src}\n"""`:''}`;
}
const rvQPrompt=(it,row,past)=>`學習者 ${daysSince(it.at)} 天前讀過一份文件的其中一段,現在要「閉卷」複習:看不到原文、圖表和當時的題目。請出一題,考這段最核心的概念還記不記得、懂不懂。
- 只看題目就要能懂:用一句話帶出是哪個主題;縮寫和符號要附上意思。不要寫「這段」「上文」「圖中」「本文」。
- 考主旨、原因或運作方式,不考細節數字、人名、編號。需要數字時全部寫在題目裡。
- 不要透露答案,也不要在題目裡提示當時的缺口。
- 核心概念和當時的題目相同,但換一個問法。${past.length?`之前複習過的問法也不要重複:${past.map(q=>cut(q,100)).join(' / ')}`:''}
- 直接問,一到兩句,繁體中文,專有名詞可以保留原文。不要設定解釋的對象,也不要寫「請用自己的話」。
數學式一律用 LaTeX,行內用 $...$。
只回 JSON:{"question":"…"}

${rvFacts(it,row)}${ownNote('q')}`;
const rvGPrompt=(it,row,q,a)=>`你是學習者的家教。學習者 ${daysSince(it.at)} 天前讀過下面這段,現在「閉卷」回答一題複習題。評的是隔了幾天還記得多少、懂不懂,不因錯字、口語、順序或句子不完整扣分。
評分:核心概念對,而且講得出原因或運作方式,就有 ${RV_OK} 分以上;細節是加分。題目沒問到的不算缺漏。意思正確就算對,不要求原文的用詞。不確定學習者的意思時,用對學習者有利的解讀。只有確定和要點或原文矛盾時才算錯,而且要引用學習者寫的那句話。

${rvFacts(it,row)}

複習題:${q}
學習者的回答:
"""
${a}
"""

先定好分數,再用繁體中文寫下面幾欄,內容不要重複:
- good:記得最關鍵的一點,一句,要具體;沒有就空字串,不要硬找。
- gap:最該補的一個遺漏或錯誤,一句;沒有就空字串。
- feedback:怎麼補,一到兩句,語氣平實。
- model_answer:這題的參考答案,2 到 4 句,白話,要有要點或原文的根據。
數學式一律用 LaTeX,行內用 $...$。
只回 JSON:{"score":0到100的整數,"good":"…","gap":"…","feedback":"…","model_answer":"…"}${ownNote('grade')}`;

/* ---------- screens ---------- */
const rvHead=it=>`<p class="small">複習・${daysSince(it.at)} 天前讀過「${esc(it.title)}」</p>`;
function rvHome(){rvRun++;renderSetup()}
async function goReview(it){
  const run=++rvRun,live=()=>run===rvRun&&S.phase==='review';
  S.phase='review';T=null;
  $('#main').innerHTML=`<div class="wrap narrow">${ui.wait(it.wait?'準備批改…':'想一題…')}${ui.actions(ui.button('回首頁',{id:'rvh',kind:'ghost'}))}</div>`;
  $('#rvh').onclick=rvHome;$('#main').scrollTop=0;
  await aiReady;if(!live())return;
  if(!AI){toast('現在連不上 Claude,晚點再複習');rvHome();return}
  let row=null;try{row=(await notesOf(it.sid)).find(x=>x.k===it.k)}catch(e){console.warn(e)}
  if(!live())return;
  if(!row?.rounds?.length){toast('找不到這段的回答');rvHome();return}
  if(it.wait){rvGrade(it,row,it.wait.q,it.wait.a);return}
  let q='';
  try{q=String((await rvAsk(rvQPrompt(it,row,(RV.get(rvId(it))?.list||[]).map(x=>x.q)),ASKER))?.question||'').trim()}catch(e){noteDead(e);console.warn(e)}
  if(live())rvWrite(it,row,q||row.q);   // the first question still works when no new one could be written
}
function rvWrite(it,row,q){
  $('#main').innerHTML=`<div class="wrap narrow">${rvHead(it)}
   <p class="q" id="rq"></p>
   <textarea id="ra" class="answer" spellcheck="false" aria-label="複習的回答" placeholder="不看原文,想到什麼寫什麼。不計時,也不會清空。"></textarea>
   ${ui.actions(`${ui.button('送出',{id:'rs',kind:'go',attrs:'disabled'})}${ui.button('想不起來',{id:'rn'})}${ui.button('回首頁',{id:'rvh',kind:'ghost'})}`)}</div>`;
  $('#rq').textContent=q;math($('#rq'));
  const ra=$('#ra'),h=$('#rvh');
  const upd=()=>{const on=!!ra.value.trim();$('#rs').disabled=!on;$('#rn').hidden=on;if(on)confirmTap(h,'寫的會不見,再按一次',rvHome);else{h.textContent='回首頁';h.onclick=rvHome}};
  let was=null;ra.oninput=()=>{const on=!!ra.value.trim();if(on!==was){was=on;upd()}};ra.oninput();
  $('#rs').onclick=()=>rvGrade(it,row,q,ra.value.trim());
  $('#rn').onclick=()=>rvFinish(it,row,{q,a:'',gave:true,score:0,good:'',gap:'',feedback:'',model:''});
  ra.focus();
}
async function rvGrade(it,row,q,a){
  const run=++rvRun,live=()=>run===rvRun&&S.phase==='review';
  $('#main').innerHTML=`<div class="wrap narrow">${ui.wait('批改中…','gl')}<p class="q" id="rq"></p><div class="ans" id="ya"></div><div id="eb"></div></div>`;
  $('#rq').textContent=q;$('#ya').textContent=a;math($('#rq'));math($('#ya'));$('#main').scrollTop=0;
  const v=RV.get(rvId(it))||{sid:it.sid,k:it.k,step:0,list:[]};
  it.wait=v.wait={q,a};
  const kept=await rvPut(v);   // stored first, like every other answer
  if(!live())return;
  try{
    const r=await rvAsk(rvGPrompt(it,row,q,a),{...OPUS,effort:'low'});
    if(!live())return;
    if(!r||!Number.isFinite(+r.score))throw{code:'invalid_json'};
    rvFinish(it,row,{q,a,score:clamp(Math.round(+r.score),0,100),good:String(r.good||''),gap:String(r.gap||''),feedback:String(r.feedback||''),model:String(r.model_answer||'')});
  }catch(e){
    if(!live())return;
    noteDead(e);$('#gl').textContent='批改失敗';
    $('#eb').innerHTML=`<div class="err"><p>${esc(errText(e))}</p>${kept?'<p class="small">你的回答已經存好,晚點可以從首頁接著批改。</p>':''}<div class="row">${DEAD.includes(e?.code)?'':ui.button('重試',{id:'rt',kind:'go'})}${ui.button('回首頁',{id:'rvh',kind:'ghost'})}</div></div>`;
    if($('#rt'))$('#rt').onclick=()=>rvGrade(it,row,q,a);$('#rvh').onclick=rvHome;
  }
}
// remembered: the next review comes later each time, three in all. Not remembered: again in three days
async function rvFinish(it,row,x){
  const v=RV.get(rvId(it))||{sid:it.sid,k:it.k,step:0,list:[]};
  delete v.wait;delete it.wait;
  v.list=[...v.list,{...x,at:Date.now(),days:daysSince(it.at),was:it.was}];
  v.step=x.score>=RV_OK?v.step+1:0;v.over=v.step>=RV_GAPS.length;
  v.due=Date.now()+(RV_GAPS[v.step]||0)*DAY;
  rvDone();
  rvPut(v).then(ok=>{if(!ok)toast('這次複習沒有存進瀏覽器')});
  rvResult(it,row,x,v);
}
function rvResult(it,row,x,v){
  const old=row.rounds.map(y=>`<p class="lq">${esc(y.q)}</p><div class="ans">${esc(y.a||'(空白)')}</div>`).join('');
  const ref=x.model?ui.refs([{model:x.model}]):ui.refs(row.rounds),more=rvNext();
  $('#main').innerHTML=`<div class="wrap col fbp">${rvHead(it)}
   ${x.gave?'<h1>對照一下,再記一次</h1>':`${ui.scoreRow(x,{subs:false})}<p class="small">當時邊看原文邊答是 ${+it.was} 分</p>`}
   ${ui.question(x.q)}
   ${x.gave?'':'<div class="ans" id="ya"></div>'}
   ${ui.good(x)}${ui.fix(x)}
   ${ref||ui.list('這段的要點',row.points)}
   <details class="ptd"><summary>當時的回答</summary><div class="la">${old}</div></details>
   ${row.src?`<details class="ptd"><summary>原文</summary><p class="rtext rvsrc"></p></details>`:''}
   <p class="small">${v.over?'這一題複習完了,不會再出現。':`${RV_GAPS[v.step]} 天後再複習一次。`}</p>
   ${ui.actions(`${ui.button('回首頁',{id:'nx',kind:'go'})}${more?ui.button('再複習一題',{id:'rm',kind:'ghost'}):''}`,{sticky:true})}</div>`;
  $('#fbq').textContent=$('#fbv').textContent=x.q;if($('#ya'))$('#ya').textContent=x.a;
  if(row.src)$('.rvsrc').textContent=row.src;
  document.querySelectorAll('.fbp .q,#fbv,.fbp .ans,.fbp .good,.fbp .fix,.fbp .rt,.fbp .pts,.fbp .lq').forEach(math);
  $('#main').scrollTop=0;
  $('#nx').onclick=rvHome;$('#nx').focus();
  if(more)$('#rm').onclick=()=>goReview(more);
}

/* ---------- in the records ---------- */
const rvOf=(sid,k)=>RV.get(sid+'/'+k)?.list||[];
const rvTitle=y=>`${y.days} 天後複習(${y.gave?'想不起來':y.score+' 分'})`;
const rvHTML=(sid,k)=>rvOf(sid,k).map(y=>`<h4>${rvTitle(y)}</h4><p class="lq">${esc(y.q)}</p>${y.gave?'':`<div class="ans">${esc(y.a)}</div>`}${ui.good(y)}${ui.fix(y)}`).join('');
const rvMd=(sid,k)=>rvOf(sid,k).map(y=>`\n### ${rvTitle(y)}\n**Q:** ${y.q}\n\n${y.a||'(想不起來)'}\n${y.feedback?`\n> ${y.gap?'缺口:'+y.gap+'\n> ':''}${y.feedback}\n`:''}`).join('');
// how much was still there days later; says nothing until there is enough to average
function rvStat(a){
  const l=a.flatMap(r=>r.items.flatMap(x=>rvOf(r.id,x.k)));if(l.length<3)return '';
  const avg=f=>Math.round(l.reduce((s,y)=>s+f(y),0)/l.length);
  return `<p class="small">隔幾天後複習過 ${l.length} 題,平均 ${avg(y=>y.score)} 分;同樣這些段落,當時邊看原文邊答平均 ${avg(y=>y.was)} 分。</p>`;
}
