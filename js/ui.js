/* Non-stop · shared screen pieces. Each returns an HTML string. The ids stay fixed because the flow code looks them up. */
const ui={
  // red bar at the top that shrinks with the timer
  timer:(full=false)=>`<div class="tbar"><i id="tb"${full?' style="width:100%"':''}></i></div>`,
  // pulsing dot with a status line, shown while Claude works
  wait:(label,id='')=>`<div class="phase"><span class="waitdot"></span><span class="lab"${id?` id="${id}"`:''}>${label}</span></div>`,
  // writing box: answer, time and idle meters, submit, voice switch
  answer:({label,hint})=>`<div class="pad" id="pad"><textarea id="ans" spellcheck="false" aria-label="${label}"></textarea></div>
    <div class="meters">
     <span class="num" id="tl"></span><div class="mt time"><i id="tm"></i></div>
     <span class="num sm" id="il"></span><div class="mt"><i id="im"></i></div>
    </div>
    <div class="row actions"><button id="sub" class="ink" disabled>我說完了</button><span class="small">${hint}</span></div>
    <label class="row chk nowrap"><input id="vo" type="checkbox" ${S.voice?'checked':''}><span>語音模式・停 ${VGRACE} 秒才清空</span></label>`,
  // big score number, red below 60
  score:n=>`<div class="score ${n<60?'lo':''}">${n}</div>`,
  // the learner's own answer, plus the raw dictation when voice changed it
  mine:(x,rawLabel)=>`<div class="ans" id="ya"></div>${x.voice&&x.raw&&x.raw!==x.a?`<details class="raw"><summary>${rawLabel}</summary><div class="ans" id="yr"></div></details>`:''}`,
  // titled bullet list; empty string when there is nothing to list
  list:(title,items,cls='')=>items?.length?`<h2 class="sec">${title}</h2><ul class="pts ${cls}">${items.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`:'',
  // row of buttons under a block
  actions:(inner,attrs='')=>`<div class="row actions"${attrs}>${inner}</div>`,
};
