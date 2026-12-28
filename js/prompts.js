/* Non-stop · prompts for questions and grading */
/* ---------- prompts ---------- */
const cut=(s,n)=>{s=String(s||'').replace(/\s+/g,' ').trim();return s.length>n?s.slice(0,n)+'…':s};
function earlier(i,withAnswers){
  const out=[];
  for(let k=Math.max(0,i-6);k<i;k++){
    const r=S.res[k];if(!r?.q)continue;
    let s=`第 ${k+1} 段|題目:${cut(r.q,120)}|要點:${(r.points||[]).map(p=>cut(p,60)).join(';')}`;
    if(withAnswers&&r.rounds?.length)s+=`\n  學習者寫過:`+r.rounds.map(x=>`「${cut(x.a,280)||'(空白)'}」`).join(' / ');
    out.push(s);
  }
  return out.length?out.join('\n'):'';
}
// a reading of some sections only: neither the question nor the grade may depend on the others
function scopeBlock(){
  if(!isPart())return '';
  const c=S.scope,l=a=>a.slice(0,30).map(x=>cut(x,70)).join('、');
  return `學習者這次只讀這些章節:${l(c.names)}。${c.had.length?`之前已經讀過:${l(c.had)}。`:''}${c.left.length?`沒讀過的章節:${l(c.left)}。出題不要用到沒讀過的章節才有的內容;批改時,那些內容沒寫到不算缺漏。`:''}
`;
}
function qPrompt(i){
  const d=D(),c=S.chunks[i],prev=earlier(i,false),pr=priorText();
  return `你是一位使用費曼學習法的家教。學習者正依序逐段閱讀一份文件,剛讀完第 ${i+1}/${S.chunks.length} 段。作答時原文和頁面圖仍然看得到(開卷),但要在限時內不停筆、用自己的話打字回答。
閱讀深度:${d.name}(重點:${d.guide})。
${c.stage?`這段是論文略讀的「${STAGES[c.stage]}」部分:只讀論文的骨架,中間有些段落刻意略過(標成「${GAP}」),不要考被略過的內容。題目聚焦在:${STAGE_FOCUS[c.stage]}。附了圖表時,可以直接考圖表。
`:''}${pr?`學習者之前略讀過這篇(只讀骨架),略讀時的題目和回答如下。這次是精讀:不要重複略讀問過的角度,往下挖機制、前提、限制和細節;略讀時答錯、漏掉或標成缺口的地方,讀到相關段落時優先考。
${pr}
`:''}
${c.md&&/!\[/.test(c.t)?'本段的「[圖:說明]」或「[附圖 3:說明]」代表原文在那裡有一張圖。只有最後註明「已附上」的圖你才看得到;其他的圖不要拿來出題。\n':''}先判斷這段有沒有可以考的實質內容。判斷的對象是「整段」:這段可能包含好幾頁或好幾張投影片,只要其中任何一頁有實質內容,就不能 skip,要針對有內容的頁出題,沒內容的頁直接忽略。只有每一頁都沒有實質內容時才 skip。下面這些頁面算沒有內容:封面或標題頁、課號/作者/日期/單位、只列標題的目錄或大綱、致謝、空白頁、只有「Q&A」「Thank you」之類的頁面,都算沒有。只要有任何可以解釋的概念、定義、論點、方法、數據或圖表,就算有。
整段都沒有實質內容時只回 JSON:{"skip":true,"reason":"一句話說這段是什麼,繁體中文"},不要出題。

有實質內容時,請出「一題」,考學習者有沒有真的理解這段的核心內容。
- 直接問重點,越短越好。不要設定解釋的對象或情境(例如「向高中生解釋」「假設你要教朋友」),也不要寫「請用自己的話」「請說明」這類話,畫面上已經有了。
- 題目要具體,指向這段最重要的概念或論證${S.depth==='deep'?',可以要求說明機制、前提或限制':',不要問細枝末節的數字或人名'}。
- 一到兩句,繁體中文;專有名詞可以保留原文。
- 要學習者舉例、代數字或算一步時,把需要的資料直接寫在題目裡(具體數字、一個小矩陣、一條限制式、一組輸入),學習者不用回原文翻找;或者明說「自己編一個小例子」。給資料時題目可以多一句。
- 考圖表時,考它想表達什麼:趨勢、比較、為什麼會這樣、各部分怎麼配合。圖表裡例子的數值和標號(例如每個集合的 cost、節點編號、某一格的數字),學習者讀的時候不會記。題目只看文字就要能作答:不要寫「根據圖中的例子」就要學習者去圖上找數值;真的要用,就把用到的數值全部寫進題目,太多就換成更小的例子,或改問道理。
- 學習者只有 ${d.write} 秒打字作答,很多人 ${d.early} 秒左右就交。題目只要求一件事,最多要一個例子;不要一題要兩個例子,也不要出多個小題。
- 因為是開卷,不要問照抄原文就能回答的問題(例如「定義是什麼」「列出步驟」);要考理解:為什麼這樣做、怎麼運作、拿一個很小的例子走一遍、和別的方法差在哪、改變某個條件會怎樣。
- 不要重複前面段落已經問過的題目或角度。這段如果延續前文,就問「這段新增了什麼」:新的論點、證據、條件、例外,或它和前文的關係。
另外列出這段 2 到 5 個關鍵要點,作為之後評分的依據(每點一句,繁體中文)。要點只放這段新出現的內容,前面段落要點已經涵蓋的不要再列。

題目和要點裡的數學式一律用 LaTeX:行內用 $...$,獨立一行用 $$...$$。不要用 Unicode 符號拼湊上下標或分數。
只回 JSON,格式:{"skip":false,"question":"…","points":["…","…"]}

文件標題:${S.title||'(未命名)'}
${scopeBlock()}${bgBlock()}${prev?'前面段落已經問過的題目與要點:\n'+prev+'\n\n':''}本段原文:
"""
${forAI(c).slice(0,SRC_MAX)||NOTEXT}
"""${ownNote('q')}`;
}
function gPrompt(i,q,a,left,voice){
  const d=D(),c=S.chunks[i],r=S.res[i],prev=earlier(i,true),pr=priorText();
  const hist=r.rounds.map((x,k)=>`問${k+1}:${x.q}\n答${k+1}:${x.a||'(空白)'}\n(得分 ${x.score})`).join('\n\n');
  const fuRule=left>0
    ?(S.depth==='skim'?`若 score < ${d.thresh}(沒抓到這段的主旨),提出「一個」只問主旨的追問,一句話就能答(例如:用一句話說,這段想解決什麼問題?),不要要求舉例或計算,不要追問細節或機制,不要直接透露答案;否則 follow_up 為空字串。`:`若 score < ${d.thresh},針對最關鍵的缺口提出「一個」費曼式追問(例如:為什麼會這樣?如果拿掉某條件會怎樣?舉個例子?用一個生活類比說明?),一到兩句;要求舉例、代數字或算一步時,把需要的數字和資料直接寫進追問(可以多一句),或明說「自己編一個小例子」,不要讓學習者回原文或圖上翻找數值;直接問,不要設定解釋的對象(例如「向高中生解釋」);不要直接透露答案,也不要追問學習者已經答過的點;否則 follow_up 為空字串。`)
    :'follow_up 一律為空字串。';
  return `你是費曼學習法的家教,要批改學習者「用自己的話」寫的解釋。學習者是開卷作答(原文和頁面圖看得到),在限時壓力下打字(一停筆文字就會被清空),所以不要因錯字、口語或句子不完整扣分,只評理解。${voice?'這輪回答是語音輸入的辨識結果(已轉成繁體),可能有聽錯的字、同音字、術語被拆開或寫成中文音譯、缺標點。先對照原文和要點還原學習者原本說的話,再依還原後的意思評分;同音字、術語寫法、語助詞和斷句都不扣分。':''}照抄或只改幾個字的原文不算理解:own_words 給低分,score 不超過 60。
閱讀深度:${d.name}。評分標準:${d.rubric}。
${scopeBlock()}${bgBlock()}
本段原文:
"""
${forAI(c).slice(0,SRC_MAX)||NOTEXT}
"""
本段關鍵要點:${(r.points||[]).join(';')}
${pr?'\n學習者之前略讀這篇時寫過的內容(背景,不評分;略讀時已經正確寫過的視為已經理解):\n'+pr+'\n':''}${prev?'\n前面段落的題目與學習者寫過的內容(背景,不評分):\n'+prev+'\n':''}${hist?'\n本段之前幾輪的問答:\n'+hist+'\n':''}
本輪問題:${q}
本輪回答:
"""
${a}
"""

請評本輪回答。評分原則:
- 只要求回答「本輪問題」;題目沒問到的東西,不算缺漏。
- 學習者在前面段落或本段前幾輪已經正確寫過的內容,視為已經理解:不要因為這輪沒有重寫而扣分,也不要列成 gap 或拿來追問。
- 追問輪的回答,要和本段前幾輪合起來判斷理解程度。
- 判斷對錯前,先回頭對照原文和頁面圖確認。只有確定和原文矛盾時才算錯。
- 意思正確就算對:用詞、順序、舉的例子和原文不同都可以,不要求用原文的術語。
- 不確定學習者的意思時,用對學習者有利的解讀。
- feedback 和 gap 指出錯誤時,要引用學習者寫的那句話,再說明原文怎麼說。不要指出學習者沒寫過的錯誤。
${fuRule}
先定好分數,再寫下面三欄;good 不影響分數,也不要為了鼓勵而加分。三欄都用繁體中文,內容不要重複:
- good:這個回答裡最有價值的一點,只寫一句。要具體:引用或點出學習者寫的那個想法,說明它為什麼對、抓到了什麼關鍵。這是追問輪時,有補上前一輪的缺口就優先講這個。不要寫「很棒」「不錯」「繼續加油」這類空話,不要加「但是」。只有部分正確時,就只講正確的那部分;完全沒有正確的內容就給空字串,不要硬找優點。
- gap:本輪問題範圍內最關鍵的誤解或遺漏,一句;沒有就空字串。
- feedback:重點放在怎麼改,一到兩句,不要再重複稱讚,也不要只重述 gap。說清楚該補哪個因果、條件或步驟,或哪句話該怎麼修正,讓學習者知道下一次怎麼講會更好。${left>0?'如果會追問,只指出方向,不要把追問的答案講出來。':''}沒有 gap 時,給一個可以講得更深或更精準的方向。語氣平實,就事論事。
最後寫 model_answer:本輪問題的參考答案,繁體中文,2 到 4 句。它不影響分數,也不是評分標準,畫面會等追問結束才給學習者看,所以可以完整回答。
- 直接回答問題,講出關鍵的因果或步驟,用白話,像一個真的懂的人在限時內講得出來的長度;不要照抄原文,不要評論學習者的回答,也不要用「參考答案是」開頭。
- 內容要有原文或頁面圖的根據。題目要計算或舉例時,寫出算式和結果,寫之前先驗算一次。原文沒有講到、需要推論的部分,要說明是推論。
good、feedback、gap、follow_up、model_answer 裡的數學式一律用 LaTeX:行內用 $...$,獨立一行用 $$...$$。不要用 Unicode 符號拼湊上下標或分數。
${voice?`另外在 JSON 最後加 "fixed":還原後的回答。規則:只修辨識錯誤,把聽錯的術語、縮寫、方法名稱改成原文寫法(例如「T N S」「踢恩欸斯」改成「TNS」),修同音錯字、補標點,用繁體中文(台灣用語),英文術語照原文;不補充內容,不修正觀念錯誤,不改寫句子,學習者說錯的地方保持說錯;可以刪掉語助詞。
`:''}只回 JSON,欄位依這個順序:{"score":0到100的整數,"accuracy":0到10,"coverage":0到10,"own_words":0到10,"good":"…","gap":"…","feedback":"…","follow_up":"…","model_answer":"…"${voice?',"fixed":"…"':''}}${ownNote('grade')}`;
}
async function askQuestion(i){
  if(!AI)throw{code:aiState==='dead'?'not_granted':'upstream_error'};
  if(i>0){ensureBg();await bgReady()}
  let r=await askJSON(i,qPrompt(i),ASKER);
  const c=S.chunks[i];
  if(r&&r.skip===true&&(c.pages?.length||0)>=2&&units(c.t||'')>=60)
    r=await askJSON(i,qPrompt(i)+`\n\n注意:這段有 ${c.pages.length} 頁,而且有不少文字,不能 skip。忽略封面或目錄頁,針對其他有內容的頁出題。`,ASKER);
  if(r&&r.skip===true)return{skip:true,reason:String(r.reason||'沒有要考的內容')};
  if(!r||typeof r.question!=='string'||!r.question.trim())throw{code:'invalid_json'};
  return{q:r.question.trim(),points:Array.isArray(r.points)?r.points.map(String).slice(0,6):[]};
}
function ensureQuestion(i){
  if(i>=S.chunks.length||S.res[i]?.q||S.res[i]?.skip)return Promise.resolve();
  const mine=mineOf(),Q=qp;
  if(!qp[i])qp[i]=askQuestion(i).then(r=>{if(!mine())return;if(r.skip)exCtl[i]?.abort();S.res[i]=r.skip?{skip:true,reason:r.reason,rounds:[]}:{q:r.q,points:r.points,rounds:[]};save()},e=>{delete Q[i];noteDead(e);throw e});
  return qp[i];
}
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
async function grade(i,q,a,left,signal,voice,onText){
  if(!a.trim())return{score:0,accuracy:0,coverage:0,own_words:0,feedback:'這一輪沒有留下任何文字。下一次先寫一句最粗略的版本,再慢慢補。',gap:'',follow_up:left>0?'換個方式:先只用一句話說,這段到底在講什麼?':''};
  if(!AI)throw{code:'not_granted'};
  const r=await askJSON(i,gPrompt(i,q,a,left,voice),{signal,cache:false,...OPUS,effort:'low',...(onText?{onText}:{})});
  if(!r||!Number.isFinite(+r.score))throw{code:'invalid_json'};
  const n=(v,m)=>v==null||!Number.isFinite(+v)?null:clamp(Math.round(+v),0,m);
  return{score:n(r.score,100),accuracy:n(r.accuracy,10),coverage:n(r.coverage,10),own_words:n(r.own_words,10),good:String(r.good||''),feedback:String(r.feedback||''),gap:String(r.gap||''),model:String(r.model_answer||''),follow_up:left>0&&+r.score<D().thresh?String(r.follow_up||''):'',...(voice&&typeof r.fixed==='string'?{fixed:r.fixed}:{})};
}
