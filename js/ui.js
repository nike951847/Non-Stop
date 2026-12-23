/* Non-stop · shared screen pieces. Each returns an HTML string; screens only combine these.
   Ids stay fixed because the flow code looks them up. Dynamic values go in as CSS variables only. */
const nf=n=>Number(n||0).toLocaleString('en-US');
// a button that destroys something asks once more before it runs
function confirmTap(b,label,fn){
  const old=b.textContent;let armed=false,t;
  b.onclick=()=>{
    if(armed){clearTimeout(t);armed=false;b.textContent=old;fn();return}
    armed=true;b.textContent=label;t=setTimeout(()=>{armed=false;b.textContent=old},3000);
  };
}
const ui={
  button:(label,{id='',kind='',attrs=''}={})=>`<button${id?` id="${id}"`:''}${kind?` class="${kind}"`:''}${attrs?' '+attrs:''}>${label}</button>`,

  // row of buttons under a block; sticky:true pins it to the bottom of the screen
  actions:(inner,{id='',sticky=false,tight=false,hidden=false}={})=>`<div class="row actions${sticky?' actbar':''}${tight?' tight':''}"${id?` id="${id}"`:''}${hidden?' hidden':''}>${inner}</div>`,

  // thin bar at the top of the screen that shrinks with the timer
  timer:()=>`<div class="tbar"><i id="tb"></i></div>`,

  // status line while Claude works
  wait:(label,id='')=>`<div class="phase"><span class="waitdot" aria-hidden="true"></span><span class="lab"${id?` id="${id}"`:''}>${label}</span></div>`,

  // highlighter progress: done chunks are one continuous stroke, the current one is a lighter stroke after it
  track:(n,done,cur)=>`<div class="track" style="--n:${Math.max(1,n)};--done:${done};--cur:${cur}"><i class="done"></i><i class="cur"></i></div>`,
  progress:(n,done,cur)=>`<div id="prog" role="progressbar" aria-label="閱讀進度" aria-valuemin="0" aria-valuemax="${n}" aria-valuenow="${done}">
    ${ui.track(n,done,cur)}<p class="ptext"><span id="pc"></span><span id="pw"></span><span id="ps"></span></p></div>`,

  // writing box shared by answers, follow-ups and closed-book recall; bindWriteBox() runs it
  // on phones the CSS moves the timers and buttons above the text so the keyboard does not cover them
  writeBox:({label,hint,src=false})=>`<div class="wbox">
    <textarea id="ans" class="answer" spellcheck="false" aria-label="${label}"></textarea>
    <p class="wline"><span class="wstate" id="ws" aria-live="polite"></span> <b class="num" id="wn" aria-hidden="true"></b></p>
    <div class="meters">
     <span class="num" id="tl"></span><div class="bar time-bar"><i id="tm"></i></div>
     ${S.grace?'<span class="mlab">停筆</span><div class="bar"><i class="idle-bar"></i></div>':''}
    </div>
    ${ui.actions(`${src?ui.button('收起原文',{id:'srct',attrs:'aria-expanded="true"'}):''}${ui.button('我說完了',{id:'sub',kind:'go',attrs:'disabled'})}<span class="small">${hint}</span>`)}
    <label class="row chk nowrap"><input id="vo" type="checkbox" ${S.voice?'checked':''}><span>語音模式${S.grace?`・停 ${Math.max(S.grace,VGRACE)} 秒才清空`:''}</span></label>
   </div>`,

  // score, gain since the previous answer and three sub-scores on one line; always ink
  scoreRow:(x,{subs=true,up=0}={})=>{
    const sb=(l,v)=>v==null?'':`<div class="sb" style="--p:${v/10}"><span>${l}</span><b class="num">${v}</b><i></i></div>`;
    return `<div class="srow"><span class="score num" aria-label="${x.score} 分">${x.score}</span>
     ${up>0?`<span class="small up">比上一次多 ${up} 分</span>`:''}
     ${subs?`<div class="subs">${sb('正確性',x.accuracy)}${sb('完整度',x.coverage)}${sb('自己的話',x.own_words)}</div>`:''}</div>`;
  },

  // the question being reviewed, collapsed to its first line; fill #fbv and #fbq with textContent afterwards
  question:(q,{label='題目'}={})=>`<details class="qd"><summary><span>${label}</span><span class="qv" id="fbv"></span></summary><p class="q" id="fbq"></p></details>`,

  // the learner's own answer, plus the raw dictation when voice changed it
  mine:(x,rawLabel)=>`<div class="ans" id="ya"></div>${x.voice&&x.raw&&x.raw!==x.a?`<details class="raw"><summary>${rawLabel}</summary><div class="ans" id="yr"></div></details>`:''}`,

  // titled bullet list; empty string when there is nothing to list
  list:(title,items,cls='')=>items?.length?`${title?`<h2 class="sec">${title}</h2>`:''}<ul class="pts ${cls}">${items.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`:'',

  // one concrete thing the answer got right; kept to a line so the way to improve stays the main part
  // ids: only on the feedback screen, where math is rendered by id
  good:(x,ids=false)=>x.good?`<p class="good"><b>答得好</b><span${ids?' id="gdt"':''}>${esc(x.good)}</span></p>`:'',

  // reference answers of a chunk, one per question asked; only shown when no follow-up is waiting, since they would give it away
  refs:rounds=>{
    const l=rounds.map((x,k)=>({t:k?`追問 ${k}`:'第一題',m:x.model})).filter(o=>o.m);
    return l.length?`<section class="ref"><h3>參考答案</h3><p class="small">一種講法,意思對就算對。</p>${l.map(o=>`${rounds.length>1?`<p class="small rl">${o.t}</p>`:''}<p class="rt">${esc(o.m)}</p>`).join('')}</section>`:'';
  },

  // the main part of the feedback: the one gap to close first, then how to close it
  fix:(x,ids=false)=>x.gap||x.feedback?`<section class="fix"><h3>${x.gap||x.score<LOW?'怎麼改':'還可以更好'}</h3>${x.gap?`<p class="lead"${ids?' id="gp"':''}>${esc(x.gap)}</p>`:''}${x.feedback?`<p${ids?' id="fbt"':''}>${esc(x.feedback)}</p>`:''}</section>`:'',
};
