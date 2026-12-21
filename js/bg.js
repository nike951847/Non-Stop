/* Non-stop · background card */
/* ---------- background card: notation and terms for the whole document ---------- */
let bgP=null;
const bgKey=()=>{const t=docText();return (S.title||'')+'|'+t.length+'|'+t.slice(0,80)};
function bgPrompt(full){
  return `你在幫學習者整理一份文件的「背景卡」。學習者會逐段閱讀這份文件,之後每段的解釋、出題和批改都會附上這張卡,用來查符號和術語的意思。只根據下面的全文,用繁體中文寫,不超過 1500 字。
依序寫下面幾部分,沒有就略過,每部分用標籤開頭、另起一行:
符號:每個數學符號或變數一行,格式「$符號$:意思(出處,例如 II 節、式 (3))」。同一個符號在不同地方意思不同時,分開列。
術語:縮寫和專有名詞,每個一行,格式「原文(中文):一句定義」。
問題設定:輸入、輸出、目標、限制,各一句。
方法步驟:只寫主要步驟的名稱和順序,一步一行,不寫細節。
不要寫實驗結果、數據、結論和貢獻評價。不要開場白和結語。不用 Markdown 標題、粗體或表格。數學式一律用 LaTeX,行內用 $...$。

文件標題:${S.title||'(未命名)'}
全文:
"""
${full}
"""`;
}
function ensureBg(){
  if(bgP)return bgP;
  const full=docText().trim(),key=bgKey();
  if(S.bg?.key===key&&S.bg.text)return Promise.resolve();
  if(!AI||full.length<4000||S.chunks.length<3){S.bg=null;return Promise.resolve()}
  S.bg={key,text:''};
  bgP=(async()=>{
    let rec;
    try{const r=await AI(bgPrompt(full.slice(0,DOC_MAX)),{...OPUS,effort:'low',cache:false});rec={key,text:String(r.text||'').trim().slice(0,4000)}}
    catch(e){noteDead(e);rec={key,text:'',err:errText(e)}}
    if(bgKey()===key){S.bg=rec;save();showBg()}
    if(!rec.text)bgP=null;
  })();
  return bgP;
}
const bgReady=()=>bgP?Promise.race([bgP,new Promise(r=>setTimeout(r,30000))]):Promise.resolve();
function bgBlock(){
  const t=S.bg?.text;if(!t)return '';
  return `文件背景卡(整份文件的符號、術語和問題設定,只用來查定義;不是本段內容。本段用到但沒有定義的符號或術語,照背景卡的意思理解;出題、評分和解釋仍以本段為主):
"""
${t}
"""
`;
}
function bgHTML(){return S.bg?'<details class="ex bgc"><summary>背景卡:符號和術語</summary><div id="bgc" class="ext"></div></details>':''}
function showBg(){
  const el=$('#bgc');if(!el)return;const b=S.bg;
  el.textContent=b?.text||(b?.err?'背景卡沒有做好:'+b.err:'整理中…(讀全文一次,之後每段的解釋、出題和批改都會參考它)');
  math(el);
}
