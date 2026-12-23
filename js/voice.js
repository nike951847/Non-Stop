/* Non-stop · voice mode: system dictation, 簡→繁, term correction */
/* ---------- voice mode: system dictation + 簡→繁 + term correction ---------- */
const CCURL='https://cdn.jsdelivr.net/npm/opencc-js@1.4.2/dist/umd/cn2t.js';
let CC=null,ccP=null;
function loadCC(){
  if(!ccP)ccP=loadScript(CCURL).then(()=>{CC=window.OpenCC.Converter({from:'cn',to:'twp'})}).catch(e=>{ccP=null;throw e});
  return ccP;
}
const toTrad=()=>S.lang==='zh-TW';   // other languages are left as they were dictated
async function toTW(t){if(!toTrad())return t;try{await loadCC();return CC(t)}catch{return t}}
function ccLive(ta){
  if(!S.voice||!CC||!toTrad()||!ta.isConnected)return;
  const v=ta.value,n=CC(v);if(n===v)return;
  const back=v.length-ta.selectionEnd;
  ta.value=n;const p=Math.max(0,n.length-back);ta.setSelectionRange(p,p);
}

/* JSON replies are parsed here, not by AI.json: LaTeX inside JSON strings ($\alpha$, $\frac{a}{b}$)
   either breaks the parse or silently turns into control characters (\b, \f, \t, \n). */
const JSON_NOTE='\n\n輸出格式:只輸出一個 JSON 物件,不要用 Markdown 程式碼區塊,前後不要加任何文字。字串裡的 LaTeX 反斜線要寫兩次,例如 "$\\\\alpha$"。';
function parseLoose(t){
  t=String(t||'');
  const a=t.indexOf('{'),z=t.lastIndexOf('}');
  if(a<0||z<a)throw{code:'invalid_json'};
  t=t.slice(a,z+1);
  let o='',inStr=false;
  for(let k=0;k<t.length;k++){
    const ch=t[k];
    if(ch==='"'){inStr=!inStr;o+=ch;continue}
    if(inStr&&ch==='\n'){o+='\\n';continue}
    if(inStr&&ch==='\r')continue;
    if(inStr&&ch==='\t'){o+='\\t';continue}
    if(ch!=='\\'){o+=ch;continue}
    const n=t[k+1]??'',rest=t.slice(k+1);
    if(n==='\\'){o+='\\\\';k++;continue}
    if(/^[A-Za-z]{2}/.test(rest)&&!/^u[0-9a-fA-F]{4}/.test(rest)){o+='\\\\';continue}
    if(!/["\/bfnrtu]/.test(n)){o+='\\\\';continue}
    o+=ch+n;k++;
  }
  try{return JSON.parse(o)}catch{throw{code:'invalid_json'}}
}
async function askJSON(i,prompt,opts){
  const imgs=await pageImages(i);
  const go=async(p,o)=>parseLoose((await AI(p+JSON_NOTE,o)).text);
  if(!imgs)return go(prompt,opts);
  try{return await go(prompt+imgNote(i),{...opts,images:imgs})}
  catch(e){if(e?.code==='images_unavailable'||e?.code==='image_rejected'){IMG=null;toast('圖片傳不過去,這次只用文字。');return go(prompt,opts)}throw e}
}
const NOTEXT='(這頁沒有可擷取的文字,內容全部在附上的頁面圖片裡)';
