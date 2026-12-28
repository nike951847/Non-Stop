/* Non-stop · Markdown and HTML input. HTML (a copied page, source code, a file) becomes Markdown first; one parser splits and draws it.
   Everything drawn is escaped first; only the tags written here reach the page. */
/* ---------- Markdown → blocks ---------- */
const FENCE=/^ {0,3}(`{3,}|~{3,})\s*([^`]*)$/, HEAD=/^ {0,3}(#{1,6})\s+(.*?)\s*#*\s*$/, ITEM=/^(\s*)([-*+]|\d{1,9}[.)])(\s+|$)/;
const RULE=/^ {0,3}([-*_])(\s*\1){2,}\s*$/, TSEP=/^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/, MATHOPEN=/^\s*(\$\$|\\\[)/;
const isTable=(a,b)=>!!b&&a.includes('|')&&b.includes('-')&&TSEP.test(b)&&cells(a).length===cells(b).length;
function isMd(s){
  s=String(s||'');const L=s.split('\n');
  return /^ {0,3}#{1,6}\s+\S/m.test(s)||/^ {0,3}(```|~~~)/m.test(s)||/\*\*[^\s*][^*\n]*\*\*/.test(s)||/\[[^\]\n]+\]\(https?:[^)\s]+\)/.test(s)||/^\s*\$\$/m.test(s)
    ||L.filter(l=>/^\s*[-*+]\s+\S/.test(l)).length>=2||L.some((l,i)=>isTable(l,L[i+1]));
}
// raw HTML inside Markdown: tables are converted, images keep their description, other known tags go. Code is left alone
const ATTR='(?:\\s+[\\w:-]+(?:\\s*=\\s*(?:"[^"]*"|\'[^\']*\'|[^\\s>]+))?)*\\s*/?';
const KNOWN='p|div|span|center|details|summary|b|i|em|strong|sub|sup|u|s|small|kbd|mark|a|picture|source|figure|figcaption|section|article|h[1-6]|ul|ol|li|hr|font|table|thead|tbody|tr|t[dh]|video|iframe';
const MDCODE=`(^ {0,3}(\`{3,}|~{3,})[^\\n]*\\n[\\s\\S]*?(?:^ {0,3}\\2[^\\n]*$|$(?![\\s\\S])))|((\`+)(?!\`)[\\s\\S]*?[^\`]\\4(?!\`))`;   // fenced and inline code: four groups, must come first in a pattern
const INMD=new RegExp(`${MDCODE}|<!--[\\s\\S]*?-->|<(?:script|style)${ATTR}>[\\s\\S]*?</(?:script|style)\\s*>|(<table${ATTR}>[\\s\\S]*?</table\\s*>)|(<img${ATTR}>)|(<h([1-6])${ATTR}>([\\s\\S]{0,2000}?)</h\\8\\s*>)|(\\[!\\[[^\\]\\n]*\\]\\([^)\\n]*\\)\\]\\([^)\\n]*\\))|</?(?:${KNOWN})${ATTR}>`,'gim');
function mdPrep(s){
  s=String(s||'').replace(/\r\n?/g,'\n').replace(/^\uFEFF/,'').replace(/^---\n(?:[^\n]*\n)*?(?:---|\.\.\.)\n/,'');
  s=s.replace(INMD,(m,f,_1,code,_2,table,img,h,_3,_4,badge)=>f||code?m:table||h?`\n\n${htmlToMd(table||h).md}\n\n`:img?imgOf(n=>attrOf(img,n)):badge&&(/\(img:\d+\)/.test(badge)||!/badge|shields\.io|\.svg/i.test(badge))?imgMd(badge.slice(3,badge.indexOf(']')),badge.match(/\((img:\d+)\)/)?.[1]):'');
  const refs={};
  s=s.replace(/^ {0,3}\[([^\]^][^\]]*)\]:\s*<?(\S+?)>?(?:\s+["'(].*["')])?\s*$/gm,(m,k,u)=>{refs[k.toLowerCase()]=u;return ''});
  if(Object.keys(refs).length)s=s.replace(/\[([^\]\n]+)\]\[([^\]\n]*)\]/g,(m,t,k)=>{const u=refs[(k||t).toLowerCase()];return u?`[${t}](${u})`:m});
  return s;
}
const attrOf=(tag,n)=>{const m=tag.match(new RegExp(`\\s${n}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`,'i'));return m?(m[1]??m[2]):''};
// a picture keeps its address only when it is one of the pack (js/pack.js); others leave a note of what was there
const imgMd=(alt,src)=>`![${String(alt||'').replace(/[\[\]\n]+/g,' ').trim()}](${/^img:\d+$/.test(src||'')?src:''})`;
// an <img>: without a description it leaves a mark only when it is as large as a figure
function imgOf(get){
  const src=get('src')||'',alt=(get('alt')||'').trim().replace(/^refer to caption$/i,''),w=parseInt(get('width'),10),h=parseInt(get('height'),10);
  return alt||/^img:/.test(src)||(w>=100||h>=100)&&!(w<60||h<60)&&!/avatar|icon|logo|emoji|badge|pixel|spacer/i.test(src)?imgMd(alt,src):'';
}
// kinds: h, p, code, math, table, quote, list, rule. t is the block's own source, so a chunk stays readable Markdown
function mdBlocks(src){
  const L=String(src||'').split('\n'),out=[];let i=0;
  const opens=k=>FENCE.test(L[k])||HEAD.test(L[k])||RULE.test(L[k])||/^\s{0,3}>/.test(L[k])||MATHOPEN.test(L[k])||isTable(L[k],L[k+1]);
  while(i<L.length){
    const l=L[i],s=i;let m;
    if(!l.trim()){i++;continue}
    if(m=l.match(FENCE)){
      const end=new RegExp(`^ {0,3}${m[1][0]}{${m[1].length},}\\s*$`);i++;while(i<L.length&&!end.test(L[i]))i++;
      const body=L.slice(s+1,i);i++;out.push({k:'code',t:[m[1]+m[2].trim(),...body,m[1]].join('\n'),body:body.join('\n')});continue;
    }
    if(m=l.match(MATHOPEN)){
      const close=m[1]==='$$'?'$$':'\\]';let j=i,rest=l.slice(l.indexOf(m[1])+2);
      while(!rest.includes(close)&&j+1<L.length&&L[j+1].trim())rest+='\n'+L[++j];
      const e=rest.indexOf(close);
      if(e>=0&&!rest.slice(e+2).trim()){i=j+1;out.push({k:'math',t:`$$\n${rest.slice(0,e).trim()}\n$$`,body:rest.slice(0,e).trim()});continue}
    }
    if(m=l.match(HEAD)){i++;if(m[2])out.push({k:'h',n:m[1].length,t:`${m[1]} ${m[2]}`,body:m[2]});continue}
    if(RULE.test(l)){i++;continue}
    if(isTable(l,L[i+1])){i+=2;while(i<L.length&&L[i].trim()&&L[i].includes('|'))i++;out.push({k:'table',t:L.slice(s,i).join('\n')});continue}
    if(/^\s{0,3}>/.test(l)){i++;while(i<L.length&&L[i].trim()&&(/^\s{0,3}>/.test(L[i])||!opens(i)))i++;const t=L.slice(s,i);out.push({k:'quote',t:t.join('\n'),body:t.map(x=>x.replace(/^\s{0,3}> ?/,'')).join('\n')});continue}
    if(/^( {4}|\t)/.test(l)&&!ITEM.test(l)){
      while(i<L.length&&(/^( {4}|\t)/.test(L[i])||(!L[i].trim()&&/^( {4}|\t)/.test(L[i+1]||''))))i++;
      const body=L.slice(s,i).map(x=>x.replace(/^( {4}|\t)/,'')).join('\n');out.push({k:'code',t:'```\n'+body+'\n```',body});continue;
    }
    if(m=l.match(ITEM)){
      const pad=m[1].length,num=/\d/.test(m[2]);i++;
      for(;i<L.length;i++){
        if(L[i].trim()){
          const ind=L[i].match(/^\s*/)[0].length,it=L[i].match(ITEM);
          if(ind<=pad&&(it?/\d/.test(it[2])!==num||RULE.test(L[i]):opens(i)))break;
          continue;
        }
        let j=i;while(j<L.length&&!L[j].trim())j++;
        const it=j<L.length&&L[j].match(ITEM),ind=j<L.length?L[j].match(/^\s*/)[0].length:0;
        if(j>=L.length||!(ind>pad||(it&&/\d/.test(it[2])===num)))break;
        i=j-1;
      }
      out.push({k:'list',t:L.slice(s,i).join('\n').replace(/\s+$/,''),pad});continue;
    }
    i++;
    while(i<L.length&&L[i].trim()&&!opens(i)&&!/^\s*([-*+]|1[.)])\s+\S/.test(L[i])&&!/^ {0,3}(=+|-+)\s*$/.test(L[i]))i++;
    if(i<L.length&&/^ {0,3}(=+|-+)\s*$/.test(L[i])){const n=L[i].includes('=')?1:2,b=L.slice(s,i).join(' ').trim();i++;out.push({k:'h',n,t:'#'.repeat(n)+' '+b,body:b});continue}
    out.push({k:'p',t:L.slice(s,i).join('\n').split(/(?: {2,}|\\)\n/).map(clean).join('  \n')});
  }
  return out;
}
function listItems(b){
  const out=[];
  for(const l of b.t.split('\n')){
    const m=l.match(ITEM);
    if(m&&m[1].length<=b.pad+1)out.push({mark:m[2],off:m[1].length+m[2].length+1,L:[l.slice(m[0].length)],src:[l]});
    else if(out.length){const x=out[out.length-1];x.L.push(l.replace(new RegExp(`^\\s{0,${x.off}}`),''));x.src.push(l)}
  }
  return out;
}
/* ---------- chunking: headings start a chunk; tables, code, formulas, quotes and list items are never cut ---------- */
const mdUnits=s=>units(String(s).replace(/\]\([^)\s]*\)/g,']').replace(/<https?:[^>]*>/g,''));
function mdSents(p){
  const out=[];let cur='';
  const open=s=>((s.match(/\*\*/g)||[]).length%2)||((s.match(/`/g)||[]).length%2)||((s.replace(/\\\$/g,'').match(/\$/g)||[]).length%2)||(s.match(/\[/g)||[]).length>(s.match(/\]/g)||[]).length;
  for(const s of mdCut(p)){cur=cur?cur+(CJK.test(cur.slice(-1))||/[。!?;]$/.test(cur)?'':' ')+s:s;if(!open(cur)){out.push(cur);cur=''}}
  if(cur)out.push(cur);
  return out.length>1?out:mdCut(p);
}
// the mark of a picture is never cut: its "!" is not the end of a sentence
function mdCut(p){
  const K=[],s=p.replace(/!\[[^\]]*\]\([^)]*\)/g,m=>`\uE002${K.push(m)-1}\uE003`);
  return sents(s).map(x=>x.replace(/\uE002(\d+)\uE003/g,(m,k)=>K[k]));
}
// tables and code too long for one chunk (or for what Claude reads) are cut between rows or lines; each table part repeats the header
const PART_MAX=4000;
function mdParts(b,target){
  const u=mdUnits(b.t),many=Math.ceil(Math.max(b.k==='table'?u/(target*1.1):0,b.t.length/PART_MAX));
  const one=[{t:b.t,p:null,h:b.k==='h',whole:b.k!=='p',md:true}];
  if(many<2||!['table','code'].includes(b.k))return one;
  const L=b.t.split('\n'),head=b.k==='table'?L.slice(0,2):L.slice(0,1),foot=b.k==='table'?[]:L.slice(-1),R=L.slice(head.length,L.length-foot.length);
  const size=R.reduce((s,x)=>s+x.length+1,0)/many,out=[];let cur=[],n=0;
  R.forEach((r,i)=>{cur.push(r);n+=r.length+1;if(i<R.length-1&&out.length<many-1&&n>=size*(out.length+1)){out.push(cur);cur=[]}});
  if(cur.length)out.push(cur);
  return out.map(x=>({t:[...head,...x,...foot].join('\n'),p:null,whole:true,md:true}));
}
const MDREFS=/^(references|bibliography|參考文獻|参考文献|引用文獻)$/i;
// blocks without the reference list; what an appendix heading starts is marked
function mdBody(text){
  const B=mdBlocks(mdPrep(text));let refAt=-1;
  // the reference list goes; what comes after it (appendices) stays
  const bold=b=>b.k==='p'&&/^\*\*[^*\n]+\*\*$/.test(b.t.trim()),name=b=>(b.k==='h'?b.body:bold(b)?b.t:'').replace(/[*_:]/g,'').replace(/^\s*([\d.]+|[ivx]+\.)\s*/i,'').trim();
  for(let i=B.length-1;i>0;i--){
    if(!MDREFS.test(name(B[i])))continue;
    let e=i+1;while(e<B.length&&!(B[e].k==='h'?B[i].k!=='h'||B[e].n<=B[i].n:B[i].k!=='h'&&bold(B[e])))e++;
    const years=(B.slice(i+1,e).map(b=>b.t).join('\n').match(/\b(19|20)\d{2}\b/g)||[]).length;
    if(i>B.length*.4||years>=3){B.splice(i,e-i);refAt=i}
  }
  const plain=b=>mdPlain(b.body||b.t),a=B.findIndex((b,i)=>b.k==='h'&&(/^(appendix|appendices|supplementa|附錄|附录|補充資料|補充材料)/i.test(plain(b))||refAt>=0&&i>=refAt&&(isApp(plain(b))||isAppLetter(plain(b)))));
  if(a>0)for(let i=a;i<B.length;i++)B[i].app=1;
  return B;
}
// sections are the headings at the level of the introduction, or the highest level used at least three times
function mdSections(text,B=mdBody(text)){
  const H=B.filter(b=>b.k==='h'&&!b.app),intro=H.find(b=>secKind(mdPlain(b.body))==='intro'),n=intro?intro.n:[1,2,3,4].find(k=>H.filter(b=>b.n===k).length>=3);
  return secList(B,b=>b.k==='h'&&b.n===n,b=>mdPlain(b.body||b.t),mdUnits);
}
function mdChunks(text,target){
  const all=mdBody(text);
  if(S.depth==='skim'){const B=all.filter(b=>!b.app),sk=mdSkim(B,target);return sk||mdRun(B,target)}
  return pickRuns(all,mdSections(text,all)).flatMap(r=>mdRun(r,target));
}
function mdRun(B,target){
  const list=[];
  for(let i=0;i<B.length;i++){
    const b=B[i];
    // a picture stays with its caption
    if(isPic(b)&&B[i+1]&&isCap(B[i+1])){list.push({t:b.t+'\n\n'+B[++i].t,p:null,whole:true,md:true});continue}
    if(b.k==='list'&&mdUnits(b.t)>target*.6)listItems(b).forEach(x=>list.push({t:x.src.join('\n').trimEnd(),p:null,whole:true}));
    else list.push(...mdParts(b,target));
  }
  const out=makeChunks(list,target,mdUnits);
  // a heading belongs to what follows it
  for(let i=0;i<out.length-1;i++){let m;while(m=out[i].t.match(/\n\n(#{1,6} [^\n]*)$/)){out[i].t=out[i].t.slice(0,m.index);out[i+1].t=m[1]+'\n\n'+out[i+1].t}}
  return out.map(mdDone);
}
const isPic=b=>b.k==='p'&&/^(!\[[^\]]*\]\([^)]*\)\s*)+$/.test(b.t.trim());
const isCap=b=>b.k==='p'&&/^[*_\s]*(fig(ure)?\b|圖|图|table\b|表)/i.test(b.t)&&b.t.length<900;
const mdDone=c=>{const n=picIds(c.t).length;return{...c,md:true,...(n?{pics:n}:{})}};
// papers in Markdown or HTML: same skeleton as for PDFs. Sections are the headings at the level of the introduction
function mdSkim(B,target){
  const intro=B.find(b=>b.k==='h'&&secKind(mdPlain(b.body))==='intro');if(!intro)return null;
  // start at the abstract when it is marked, so title and authors stay out; the title is not a section
  const at=B.indexOf(intro),ab=B.findIndex((b,i)=>i<at&&/^(abstract|摘要)/i.test(mdPlain(b.body||b.t)));if(ab>0)B=B.slice(ab);
  let seen=false;
  const X=B.map(b=>({...b,h:b.k==='h',name:b.k==='h'?mdPlain(b.body):'',top:b.k==='h'&&(seen=seen||b===intro,b.n===intro.n||(seen&&b.n<intro.n)),table:b.k==='table',aux:['table','code','math'].includes(b.k)||isPic(b)}));
  const pick=skimPick(X,target,mdUnits),out=pick&&skimStages(X,pick,target,mdUnits,b=>mdParts(b,target));
  if(!out)return null;
  // figures the skeleton mentions, and one overview for the method, come along: at most two in a part
  const F=B.flatMap((b,i)=>isPic(b)&&picIds(b.t).length&&B[i+1]&&isCap(B[i+1])?[{t:b.t+'\n\n'+B[i+1].t,cap:mdPlain(B[i+1].t)}]:[]),used=new Set();
  const no=f=>f.cap.match(/^(?:fig(?:ure)?\.?|圖|图)\s*(\d+)/i)?.[1];
  for(const c of out){
    const m=[...c.t.matchAll(/(?:\bfig(?:ure)?s?\.?|圖|图)\s*(\d+)/gi)].map(x=>x[1]);let left=2-picIds(c.t).length;
    for(const f of F)if(left>0&&!used.has(f)&&!c.t.includes(f.t)&&(m.includes(no(f))||c.stage==='method'&&/overview|flow|framework|architecture|pipeline|流程|架構/i.test(f.cap))){c.t+='\n\n'+f.t;used.add(f);left--}
  }
  return out.map(mdDone);
}
// what Claude reads: the words of a link without its address; a picture as [附圖 3:description], or [圖:description] when it is not here
const LINKS=/(`+)(?!`)[\s\S]*?[^`]\1(?!`)|!\[([^\]]*)\]\(([^)]*)\)|(?<!!)\[((?:\\.|[^\[\]\\])+)\]\(\s*<?(?:https?:|mailto:|[/#.])(?:[^\s()<>]|\([^\s()]*\))*>?(?:\s+["'][^)]*)?\)/gi;
const noLinks=s=>String(s||'').replace(LINKS,(m,code,alt,src,t)=>code?m:alt!=null?`[${picAt(src.slice(4))&&/^img:/.test(src)?`附圖 ${src.slice(4)}`:'圖'}${alt.trim()?':'+alt.trim():''}]`:t);
const forAI=c=>c.md?noLinks(c.t):c.t;
function mdTitle(s){const b=mdBlocks(mdPrep(s)),h=b.find(x=>x.k==='h'&&x.n===1)||b.find(x=>x.k==='h')||b[0];return h?mdPlain(h.body||h.t).slice(0,120):''}
const mdPlain=s=>{const d=new DOMParser().parseFromString(mdInline(s.replace(/!\[([^\]]*)\]\([^)]*\)/g,'$1')),'text/html');return d.body.textContent.replace(/\s+/g,' ').trim()};

/* ---------- blocks → page ---------- */
const TOK=/(`+)([\s\S]*?[^`])\1(?!`)|\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)|(?<![\\$])\$(?![\s$])((?:\\.|[^$\\])*?[^\s\\$]|[^\s\\$])\$(?!\d)|\\([!-\/:-@[-`{-~])|!\[([^\]]*)\]\(([^)]*)\)|\[((?:\\.|[^\[\]\\])+)\]\(\s*<?((?:[^\s()<>]|\([^\s()]*\))*)>?(?:\s+["'][^)]*)?\)|<(https?:\/\/[^\s>]+)>|<br\s*\/?>/gi;
const texHTML=(t,block)=>`<span class="tex${block?' block':''}">${esc(block?`\\[${t}\\]`:`\\(${t}\\)`)}</span>`;
function mdInline(s,deep=0){
  const kept=[],keep=h=>`\uE000${kept.push(h)-1}\uE001`;
  s=String(s??'').replace(/[\uE000\uE001]/g,'').replace(TOK,(m,_t,code,d1,d2,i1,i2,ch,alt,src,lt,url,auto)=>{
    if(code!=null)return keep(`<code>${esc(code.replace(/\n/g,' ').replace(/^ (.*\S.*) $/,'$1'))}</code>`);
    if(d1!=null||d2!=null)return keep(texHTML(d1??d2,true));
    if(i1!=null||i2!=null)return keep(texHTML(i1??i2,false));
    if(ch!=null)return keep(esc(ch));
    if(alt!=null)return keep(picHTML(alt,src));
    if(lt!=null){const h=deep<3?mdInline(lt,deep+1):esc(lt);return keep(/^(https?:|mailto:)/i.test(url)?`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${h}</a>`:h)}
    if(auto)return keep(`<a href="${esc(auto)}" target="_blank" rel="noopener noreferrer">${esc(auto)}</a>`);
    return keep('<br>');
  });
  s=esc(s).replace(/ {2,}\n/g,'<br>').replace(/\*\*\*(\S(?:[^*]*\S)?)\*\*\*/g,'<strong><em>$1</em></strong>')
    .replace(/\*\*(\S(?:[\s\S]*?\S)?)\*\*/g,'<strong>$1</strong>').replace(/(?<![\w])__(\S(?:[\s\S]*?\S)?)__(?!\w)/g,'<strong>$1</strong>')
    .replace(/\*(?![\s*])([^*]*[^\s*])\*/g,'<em>$1</em>').replace(/(?<!\w)_(?![\s_])([^_]*[^\s_])_(?!\w)/g,'<em>$1</em>').replace(/~~(\S(?:[^~]*\S)?)~~/g,'<del>$1</del>');
  return s.replace(/\uE000(\d+)\uE001/g,(m,n)=>kept[+n]);
}
function cells(row){
  const out=[''];let code=false;row=row.trim().replace(/^\|/,'');
  for(let i=0;i<row.length;i++){
    if(row[i]==='\\'&&row[i+1]==='|'){out[out.length-1]+='|';i++;continue}
    if(row[i]==='`')code=!code;
    if(row[i]==='|'&&!(code&&row.indexOf('`',i)>0))out.push('');else out[out.length-1]+=row[i];
  }
  if(out.length>1&&!out[out.length-1].trim())out.pop();
  return out.map(x=>x.trim());
}
function mdHTML(src,deep=0){
  if(deep>8)return esc(src);
  return mdBlocks(src).map(b=>{
    if(b.k==='h'){const n=Math.min(6,b.n+2);return `<h${n}>${mdInline(b.body)}</h${n}>`}
    if(b.k==='code')return `<pre tabindex="0"><code>${esc(b.body)}</code></pre>`;
    if(b.k==='math')return `<p>${texHTML(b.body,true)}</p>`;
    if(b.k==='quote')return `<blockquote>${mdHTML(b.body,deep+1)}</blockquote>`;
    if(b.k==='table'){
      const [h,sep,...R]=b.t.split('\n').map(cells),al=sep.map(x=>/^:-+:$/.test(x)?'center':/-:$/.test(x)?'right':'');
      const row=(r,t)=>`<tr>${h.map((_,i)=>`<${t}${al[i]?` style="text-align:${al[i]}"`:''}>${mdInline(r[i]||'')}</${t}>`).join('')}</tr>`;
      return `<div class="mdtable" tabindex="0"><table><thead>${row(h,'th')}</thead><tbody>${R.map(r=>row(r,'td')).join('')}</tbody></table></div>`;
    }
    if(b.k==='list'){
      const I=listItems(b),ol=/\d/.test(I[0].mark),tag=ol?'ol':'ul';
      return `<${tag}${ol?` start="${parseInt(I[0].mark,10)}"`:''}>${I.map(x=>{
        let t=x.L.join('\n').trim(),box='';const c=t.match(/^\[([ xX])\]\s+/);if(c){box=c[1]===' '?'☐ ':'☑ ';t=t.slice(c[0].length)}
        const bl=mdBlocks(t),one=bl[0]?.k==='p';
        return `<li>${box}${one?mdInline(bl[0].t)+(bl.length>1?mdHTML(bl.slice(1).map(y=>y.t).join('\n\n'),deep+1):''):mdHTML(t,deep+1)}</li>`}).join('')}</${tag}>`;
    }
    return `<p>${mdInline(b.t)}</p>`;
  }).join('');
}
// the text of a chunk, as the reading and review screens show it
const chunkHTML=(c,none='')=>c.md?`<div class="rtext md">${mdHTML(c.t)}</div>`:`<p class="rtext">${esc(c.t||none)}</p>`;
const mdMath=el=>el.querySelectorAll('.tex').forEach(math);

/* ---------- HTML → Markdown ---------- */
const looksHtml=s=>{s=String(s||'').trim();return /^(<!doctype html|<html[\s>]|<!--|<[a-z][\w-]*(\s[^>]*)?>)/i.test(s)&&/>$/.test(s)&&(/^<(!doctype html|html)/i.test(s)||(s.match(/<\/[a-z][\w-]*\s*>/gi)||[]).length>=2)};
const H_DROP='style,noscript,template,nav,aside,footer,form,button,select,input,textarea,iframe,object,video,audio,canvas,dialog,link,meta,[hidden],.mw-editsection,.noprint,.sr-only,.visually-hidden,.headerlink,.anchorjs-link,.ltx_note_outer,.ltx_page_footer';
const H_BLOCK=new Set('ADDRESS ARTICLE BLOCKQUOTE BODY CENTER DD DETAILS DIV DL DT FIELDSET FIGCAPTION FIGURE H1 H2 H3 H4 H5 H6 HEADER HGROUP HR LI MAIN OL P PRE SECTION SUMMARY TABLE TBODY TD TFOOT TH THEAD TR UL'.split(' '));
const mdEsc=t=>t.replace(/\\(?=[!-\/:-@[-`{-~])/g,'\\\\').replace(/[`*$]/g,'\\$&').replace(/(^|[^\w])_(?=\S)|(\S)_(?=[^\w]|$)/g,(m,a,b)=>a!=null?`${a}\\_`:`${b}\\_`).replace(/\](?=\()/g,'\\]');
const lineEsc=t=>t.replace(/^(\s*)(#{1,6}\s|[-+]\s|>|~~~)/,'$1\\$2').replace(/^(\s*\d{1,9})([.)]\s)/,'$1\\$2');
function texOf(el){   // {t, block} when the element is a formula with its LaTeX source in it
  const cls=String(el.getAttribute?.('class')||''),tag=el.tagName.toLowerCase();
  if(tag==='script')return /^math\/tex/i.test(el.type||'')?{t:el.textContent,block:/mode=display/i.test(el.type)}:null;
  if(!(tag==='math'||tag==='mjx-container'||/\b(katex|katex-display|mwe-math-element|MathJax)\b/.test(cls)))return null;
  const a=el.querySelector('annotation[encoding="application/x-tex"],annotation[encoding="TeX"]'),m=tag==='math'?el:el.querySelector('math');
  let t=(a?.textContent||m?.getAttribute('alttext')||el.getAttribute('data-latex')||'').trim();if(!t)return null;
  t=t.replace(/^\{\\(display|text)style\s+([\s\S]*)\}$/,'$2').replace(/^\\displaystyle\s*/,'').replace(/(^|[^\\])%[^\n]*\n?/g,'$1').trim();
  return t?{t,block:/katex-display/.test(cls)||!!el.closest('.katex-display')||m?.getAttribute('display')==='block'||el.getAttribute('display')==='true'}:null;
}
const wrapIn=(s,k)=>{const m=s.match(/^(\s*)([\s\S]*?)(\s*)$/);return m[2]&&!m[2].includes('\n\n')?m[1]+k+m[2]+k+m[3]:s};
function hInline(n){
  if(n.nodeType===3)return mdEsc(n.nodeValue.replace(/[\s\u00a0]+/g,' '));
  if(n.nodeType!==1)return '';
  const x=texOf(n);if(x)return x.block?`$$${x.t.replace(/\n\s*\n/g,'\n')}$$`:`$${x.t.replace(/\s+/g,' ')}$`;
  const tag=n.tagName.toUpperCase(),st=n.getAttribute('style')||'';
  if(tag==='SCRIPT'||tag==='SVG'||n.classList.contains('MathJax_Preview'))return '';
  if(tag==='BR')return '\n';
  if(tag==='IMG')return n.getAttribute('aria-hidden')==='true'?'':imgOf(k=>n.getAttribute(k));
  if(tag==='CODE'||tag==='KBD'||tag==='SAMP'||tag==='TT'){const t=n.textContent.replace(/\s+/g,' ').trim();if(!t)return '';const k='`'.repeat(Math.max(0,...(t.match(/`+/g)||[]).map(y=>y.length))+1);return k.length>1?`${k} ${t} ${k}`:k+t+k}
  const s=[...n.childNodes].map(hInline).join(H_BLOCK.has(tag)?' ':'');
  if(tag==='A'){const u=n.getAttribute('href')||'',t=s.trim();return /^https?:/i.test(u)&&t&&!/^[¶#§]$/.test(t)&&!t.includes('](')?s.replace(t,()=>`[${t}](${u.replace(/\s/g,'%20').replace(/\(/g,'%28').replace(/\)/g,'%29')})`):/^[¶#§]$/.test(t)?'':s}
  const w=st.match(/font-weight:\s*(\w+)/)?.[1],bold=w?/^(bold|[6-9]00)/.test(w):tag==='B'||tag==='STRONG';
  if(bold&&/^(B|STRONG|SPAN)$/.test(tag)&&!s.includes('**'))return wrapIn(s,'**');
  if((tag==='I'||tag==='EM')&&!/font-style:\s*normal/.test(st)&&!s.includes('*'))return wrapIn(s,'*');
  if(tag==='DEL'||tag==='S')return wrapIn(s,'~~');
  if((tag==='SUP'||tag==='SUB')&&/^[\w+\-−]{1,6}$/.test(s.trim())&&!n.querySelector('a'))return `$${tag==='SUP'?'^':'_'}{${s.trim()}}$`;
  return s;
}
const tidy=s=>s.replace(/[ \t]*\n[ \t]*/g,'\n').replace(/ {2,}/g,' ').trim();
function hBlocks(root,deep=0){
  const out=[];let buf='';
  const flush=()=>{for(const p of tidy(buf).split(/\n{2,}/))if(p.trim())out.push(p.trim().split('\n').map(lineEsc).join('  \n'));buf=''};
  const add=s=>{flush();if(s&&s.trim())out.push(s)};
  for(const n of root.childNodes){
    if(n.nodeType===3){buf+=hInline(n);continue}
    if(n.nodeType!==1)continue;
    const tag=n.tagName.toUpperCase(),x=texOf(n);
    if(x){if(x.block)add(`$$\n${x.t.replace(/\n\s*\n/g,'\n')}\n$$`);else buf+=hInline(n);continue}
    if(deep>60){buf+=hInline(n);continue}
    if(/^H[1-6]$/.test(tag)){const t=tidy(hInline(n)).replace(/\n/g,' ').replace(/^\*\*([^*]*)\*\*$/,'$1');add(t?'#'.repeat(+tag[1])+' '+t:'');continue}
    if(tag==='PRE'){
      n.querySelectorAll('br').forEach(b=>b.replaceWith('\n'));
      // blocks of code inside, without the labels and buttons around them; one <code> per line is still one block
      const cs=[...n.children].filter(c=>c.tagName==='CODE'),many=cs.length>1&&cs.every(c=>c.textContent.trim().includes('\n')||/lang/.test(c.className));
      for(const c of cs.length===1?cs:many?cs:[n]){
        const t=c.textContent.replace(/^\n+|\s+$/g,''),lang=(`${c.className} ${n.className} ${n.parentElement?.className}`.match(/(?:language|lang|highlight-source)-([\w+#-]+)/)||[])[1]||'';
        const f='`'.repeat(Math.max(3,...(t.match(/`+/g)||[]).map(y=>y.length+1)));add(t?`${f}${lang}\n${t}\n${f}`:'');
      }
      continue;
    }
    if(tag==='UL'||tag==='OL'){
      let k=parseInt(n.getAttribute('start'),10)||1;const I=[];
      for(const li of n.children){
        if(/^[OU]L$/i.test(li.tagName)){const s=hBlocks(li,deep+1).join('\n').replace(/^/gm,'  ');if(I.length)I[I.length-1]+='\n'+s;else I.push(s.trim());continue}
        const b=hBlocks(li,deep+1);if(!b.length)continue;
        const mark=tag==='OL'?`${k++}. `:'- ',pad=' '.repeat(mark.length);
        I.push(mark+b.map((y,j)=>(j?(ITEM.test(y)?'\n':'\n\n'):'')+y).join('').replace(/\n(?=[^\n])/g,'\n'+pad));
      }
      add(I.join('\n'));continue;
    }
    if(tag==='BLOCKQUOTE'){add(hBlocks(n,deep+1).join('\n\n').replace(/^/gm,'> '));continue}
    if(tag==='TABLE'){flush();out.push(...hTable(n,deep));continue}
    if(tag==='DT'){const t=tidy(hInline(n)).replace(/\n/g,' ');add(t&&(t.includes('**')?t:`**${t}**`));continue}
    if(tag==='FIGURE'){
      const cap=n.querySelector('figcaption'),rest=[];
      const im=[...n.querySelectorAll('img')].map(i=>imgOf(k=>k==='width'?'400':i.getAttribute(k))).filter(Boolean);
      n.querySelectorAll('figcaption,img,svg').forEach(e=>e!==cap&&e.remove());if(cap)cap.remove();
      rest.push(...hBlocks(n,deep+1));flush();
      if(!rest.length&&!im.length)im.push(imgMd());
      out.push(...rest,...im);if(cap)out.push(...hBlocks(cap,deep+1));continue;
    }
    if(tag==='HR'){flush();continue}
    if(H_BLOCK.has(tag)||[...n.children].some(c=>H_BLOCK.has(c.tagName.toUpperCase()))){flush();out.push(...hBlocks(n,deep+1));continue}
    buf+=hInline(n);
  }
  flush();
  return out;
}
function hTable(t,deep){
  const rows=[...t.rows].filter(r=>r.closest('table')===t),grid=[];
  const flat=()=>rows.flatMap(r=>[...r.cells].flatMap(c=>hBlocks(c,deep+1)));
  rows.forEach((r,y)=>{grid[y]=grid[y]||[];let x=0;
    for(const c of r.cells){
      while(grid[y][x]!==undefined)x++;
      const v=tidy(hInline(c)).replace(/\n+/g,' ').replace(/\|/g,'\\|'),w=Math.min(50,c.colSpan||1),h=Math.min(rows.length-y,c.rowSpan||rows.length-y);
      for(let a=0;a<h;a++)for(let b=0;b<w;b++)(grid[y+a]=grid[y+a]||[])[x+b]=v;
      x+=w;
    }});
  const n=Math.max(0,...grid.map(r=>r.length));
  // tables used for page layout or equation numbering are not data
  if(n<2||rows.length<2||t.querySelector('table,h1,h2,h3,pre')||/ltx_equation|ltx_eqn/.test(t.className))return flat();
  const strip=v=>v.replace(/^\*\*(.*)\*\*$/,'$1'),line=r=>`| ${Array.from({length:n},(_,i)=>r[i]||' ').join(' | ')} |`;
  const cap=t.caption?hBlocks(t.caption,deep+1):[];
  return [...cap,[line(grid[0].map(strip)),`|${' --- |'.repeat(n)}`,...grid.slice(1).filter(r=>r.some(v=>v)).map(line)].join('\n')];
}
function htmlToMd(html,page=false){
  const d=new DOMParser().parseFromString(String(html||'').replace(/<!--(Start|End)Fragment-->/g,''),'text/html');
  const title=(d.querySelector('title')?.textContent||'').replace(/\s+/g,' ').trim(),h1=d.querySelector('h1');
  d.querySelectorAll('*').forEach(e=>{if(/display:\s*none|visibility:\s*hidden/.test(e.getAttribute('style')||'')&&!e.closest('.mwe-math-element,.katex,mjx-container'))e.remove()});
  d.querySelectorAll('[aria-hidden=true]').forEach(e=>{if(!e.closest('.katex,mjx-container,.mwe-math-element,math'))e.remove()});
  d.querySelectorAll(H_DROP).forEach(e=>e.remove());
  let root=d.body;
  if(page){
    const len=e=>e.textContent.trim().length,all=len(d.body);
    for(const q of ['article','main,[role=main]','#mw-content-text,#content']){const a=[...d.querySelectorAll(q)].filter(e=>!e.parentElement.closest(q));if(a.length===1&&len(a[0])>all*.3){root=a[0];break}}
    d.querySelectorAll('header').forEach(e=>{if(!e.contains(h1)&&!e.closest('article,main'))e.remove()});
  }
  const out=hBlocks(root);
  if(page&&!out.some(b=>/^# /.test(b))){const t=h1?.textContent.replace(/\s+/g,' ').trim()||title;if(t)out.unshift('# '+mdEsc(t))}
  return {md:out.join('\n\n'),title:(h1?.textContent||title).replace(/\s+/g,' ').trim().slice(0,120)};
}
// a copied piece of a page: null when there is nothing worth converting (plain text, code copied from an editor)
function fromClip(html,plain){
  if(looksHtml(plain))return htmlToMd(plain,true);
  if(!html||!/<(h[1-6]|li|table|blockquote|math|strong|b|em|a|code|figure)[\s>]|class="[^"]*katex|(<p[\s>][\s\S]*){2}/i.test(html))return null;
  const r=htmlToMd(html);
  return r.md&&units(r.md)>=units(plain||'')*.5?r:null;   // much shorter than the plain text: something was lost
}

/* ---------- links ---------- */
const soleUrl=s=>{s=String(s||'').trim();return /^https?:\/\/\S+$/i.test(s)?s:''};
function urlHint(s){
  const u=soleUrl(s);if(!u)return '';
  const a=u.match(/^https?:\/\/(?:www\.|export\.)?arxiv\.org\/(?:abs|pdf|html)\/((?:[a-z-]+(?:\.[A-Z]{2})?\/)?\d[\d.]*\d(?:v\d+)?)/i);
  const pdf=a?`https://arxiv.org/pdf/${a[1]}`:/\.pdf([?#]|$)/i.test(u)?u:'';
  const link=x=>`<a href="${esc(x)}" target="_blank" rel="noopener noreferrer">${esc(x.length>70?x.slice(0,70)+'…':x)}</a>`;
  return pdf?`這個頁面不能直接打開網址。先下載 PDF,再拖進來:${link(pdf)}`
    :`這個頁面不能直接打開網址。打開 ${link(u)},選取正文後複製,再貼到這裡,標題、清單和表格會保留。要連圖一起讀,請用瀏覽器「列印 → 存成 PDF」,或<button type="button" class="howgo">用 Claude Code 打包成 ZIP</button>,再拖進來。`;
}
