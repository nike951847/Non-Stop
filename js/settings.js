/* Non-stop · personal settings: what to tell Claude, how much pressure, which language. Kept in this browser with the other preferences; can be copied to someone else as text */
const MY=['explain','voice','brk','guard','ask','wmul','grace','lang'];   // the values themselves are checked in core.js, cleanPrefs()
const MY_BASE={explain:true,voice:false,brk:true,guard:true,ask:'',wmul:1,grace:GRACE,lang:'zh-TW'};
const MY_TAG='Non-stop 設定';
const wmulName=v=>v===1?'標準':`${v} 倍`, graceName=v=>v?`${v} 秒`:'不清空', langOf=k=>LANGS.find(l=>l[0]===k)||LANGS[0];
// seconds without typing before the text is wiped; 0 = never
const graceNow=()=>S.grace?Math.max(S.grace,S.voice?VGRACE:0):0;
// the settings as they are now also apply to a reading that was started before they were changed
function mySync(){const p=prefs();MY.forEach(k=>{if(k in p)S[k]=p[k]})}

/* ---------- what goes to Claude, at the end of each prompt ---------- */
const OWN={q:'只用來決定題目的角度和舉例的題材。只考本段實際有的內容,題數、長度和格式照上面的規則',
  grade:'只影響 good、gap、feedback、追問和參考答案的角度和寫法。分數照上面的評分標準給,不因為這段要求而變高或變低',
  tell:'用來決定解釋的角度、深度、舉例的題材和語氣。格式和字數照上面的規則'};
function ownNote(kind){
  const a=(S.ask||'').trim(),l=langOf(S.lang);
  return (a?`\n\n學習者寫給你的要求(${OWN[kind]};和上面的規則衝突時,以上面的規則為準):\n"""\n${a}\n"""`:'')
    +(l[0]==='zh-TW'?'':`\n\n輸出語言:所有給學習者看的文字都用${l[2]}寫,包括題目、要點、解釋、回饋、參考答案和圖上的文字;上面寫「繁體中文」的地方一律改成${l[2]}。專有名詞可以保留原文。JSON 的欄位名稱,以及「重點:」「關鍵:」「例子:」「圖解:」這幾個標籤照原樣寫,不要翻譯。${l[0]==='en'?'字數上限指中文字數,英文的單字數不超過它的六成。':''}學習者可以用任何語言作答,不因此扣分;還原語音回答時,保持學習者說的語言。`);
}

/* ---------- start screen ---------- */
const mySum=()=>[S.explain?'':'不附解釋',S.voice?'語音模式':'',S.brk?'':'不休息',S.guard?'':'不防掛機',S.ask?.trim()?'有給 Claude 的要求':'',S.wmul!==1?`作答時間 ${wmulName(S.wmul)}`:'',S.grace!==GRACE?(S.grace?`停 ${S.grace} 秒清空`:'不清空'):'',S.lang!=='zh-TW'?langOf(S.lang)[1]:''].filter(Boolean).join('、');
const mySeg=(id,label,opts,v)=>`<p class="fl" id="${id}l">${label}</p><div class="seg${opts.length>3?' n4':''}" id="${id}" role="radiogroup" aria-labelledby="${id}l">${opts.map(([k,n])=>`<button role="radio" data-v="${k}" aria-checked="${k===v}">${n}</button>`).join('')}</div>`;
const MY_CHK=[['exo','explain','每段附上 Claude 的解釋(Opus,簡明寫法)'],['vo0','voice','語音模式:用系統聽寫回答,自動校正術語'],['bk0','brk','每專心 20 分鐘,休息 60 秒(不離開頁面)'],['gd0','guard','看回饋時防掛機:太久沒動靜會提醒,再不動就扣專注度']];
let myOpen=false;
function showMy(){
  const el=$('#mybox');if(!el)return;
  el.innerHTML=`<details class="secs my"${myOpen?' open':''}><summary>設定<span class="small" id="mysum"></span></summary>
   ${MY_CHK.map(([id,k,t])=>`<label class="row chk nowrap"><input id="${id}" type="checkbox"${S[k]?' checked':''}> ${t}</label>`).join('')}
   <label class="fl" for="myask">給 Claude 的要求</label>
   <textarea id="myask" rows="3" maxlength="${ASK_MAX}" placeholder="例如:我是大三學生,沒學過機率。多考方法為什麼有效,例子用日常生活。">${esc(S.ask)}</textarea>
   <p class="small">出題、解釋和回饋都會參考,不影響評分標準。</p>
   ${mySeg('mywmul','作答時間',WMULS.map(v=>[v,wmulName(v)]),S.wmul)}
   ${mySeg('mygrace','停筆多久清空',GRACES.map(v=>[v,graceName(v)]),S.grace)}
   <p class="small">清空後馬上再打 ${BACK_N} 個字會回來。語音模式至少等 ${VGRACE} 秒。</p>
   ${mySeg('mylang','Claude 用的語言',LANGS,S.lang)}
   <p class="small">題目、解釋和回饋會用這個語言;介面還是中文。你可以用任何語言回答。</p>
   ${ui.actions(ui.button('複製設定',{id:'mycopy'})+ui.button('貼上設定',{id:'mypaste',attrs:'aria-expanded="false"'})+ui.button('恢復預設',{id:'myreset',kind:'ghost'}),{tight:true})}
   <div id="myio"></div></details>`;
  const d=el.firstChild;d.ontoggle=()=>{myOpen=d.open};
  MY_CHK.forEach(([id,k])=>{$('#'+id).onchange=e=>{S[k]=e.target.checked;myChanged();if(k==='voice'&&S.voice)loadCC().catch(()=>{})}});
  $('#myask').oninput=e=>{S.ask=e.target.value;myChanged()};
  for(const [id,k] of [['mywmul','wmul'],['mygrace','grace'],['mylang','lang']])document.querySelectorAll(`#${id} button`).forEach(b=>b.onclick=()=>{
    S[k]=k==='lang'?b.dataset.v:+b.dataset.v;document.querySelectorAll(`#${id} button`).forEach(x=>x.setAttribute('aria-checked',x===b));myChanged()});
  $('#mycopy').onclick=async()=>{
    const t=myText();
    try{await navigator.clipboard.writeText(t);toast('已複製。對方在「貼上設定」貼上就能用')}
    catch{$('#myio').innerHTML='<textarea id="myout" readonly rows="4" aria-label="設定"></textarea>';$('#myout').value=t;$('#myout').select();toast('請從下方框框手動複製')}
  };
  $('#mypaste').onclick=()=>{
    const io=$('#myio'),open=!$('#myin');$('#mypaste').setAttribute('aria-expanded',open);
    if(!open){io.innerHTML='';return}
    io.innerHTML=`<textarea id="myin" rows="4" aria-label="貼上別人的設定" placeholder="把別人給你的設定貼在這裡"></textarea>${ui.actions(ui.button('套用',{id:'myuse',kind:'ink'}),{tight:true})}`;
    $('#myin').focus();
    $('#myuse').onclick=()=>{const o=myParse($('#myin').value);if(!o){toast('這段文字不是 Non-stop 的設定');return}mySet(o);toast('已套用:'+(mySum()||'全部是預設值'))};
  };
  const r=$('#myreset');confirmTap(r,'再按一次恢復',()=>{mySet(MY_BASE);toast('已恢復預設')});
  myShow();
}
function mySet(o){Object.assign(S,MY_BASE,o);myOpen=true;myChanged();showMy();$('#mybox summary').focus({preventScroll:true})}
function myShow(){const s=mySum();$('#mysum').textContent=s?`・${s}`:'';$('#myreset').hidden=!s}
// other parts of the start screen say these numbers too
function myChanged(){savePrefs();myShow();const l=$('#lede');if(l)l.textContent=ledeText();$('#dds').textContent=dsText();updEst();qTimes()}
const myText=()=>`${MY_TAG}\n${JSON.stringify(Object.fromEntries(MY.map(k=>[k,S[k]])),null,1)}`;
// only known settings with allowed values are taken from pasted text
function myParse(t){
  const a=t.indexOf('{'),z=t.lastIndexOf('}');if(a<0||z<a)return null;
  try{const o=cleanPrefs(JSON.parse(t.slice(a,z+1))),r=Object.fromEntries(MY.filter(k=>k in o).map(k=>[k,o[k]]));return Object.keys(r).length?r:null}catch{return null}
}

/* ---------- how much of the reader's own Claude usage a reading takes ---------- */
// tokens per call, measured on a 14-page paper and a 20-page deck: a question 6k, an explanation 7.5k, one graded answer 8k, the closed-book recall 7k
function useOf(n){
  const d=D(),doc=docText();
  return n*(6e3+(S.explain?7500:0)+8e3*(1+d.fu*(d.fuP??.6)))+7e3+(doc.length>=4000&&n>=3?units(doc.slice(0,DOC_MAX))+2500:0);
}
const picUse=()=>1500*(2+(S.explain?1:0)+D().fu*(D().fuP??.6));   // one picture, sent with each of these calls
const useText=t=>{const w=t/1e4;return `${w<10?Math.max(1,Math.round(w)):Math.round(w/5)*5} 萬 token`};
