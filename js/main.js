/* Non-stop · start: connect to Claude, timers, global keys, boot. Loaded last. */
const aiReady=(async()=>{try{AI=(await window.claude?.use?.('sample'))||null}catch{AI=null}if(aiState==='wait')aiState=AI?'on':'off';updStatus();return AI})();
aiReady.then(a=>a?.limits?.().then(l=>{IMG=l?.images||null}).catch(()=>{IMG=null}));

setTimeout(updStatus,8100);   // still connecting by then: say what may be wrong
setInterval(tick,100);
document.addEventListener('visibilitychange',()=>{if(document.hidden&&(['read','write','break'].includes(S.phase)||S.phase==='recall'&&W)){S.away++;save()}});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&$('.ov')){$('.ov').remove();return}
  if($('.ov'))return;
  if(S.phase==='read'&&(e.key==='+'||e.key==='=')&&!e.isComposing&&!['TEXTAREA','INPUT'].includes(e.target.tagName)){e.preventDefault();addRead();return}
  if(e.key!=='Enter'||e.isComposing||['TEXTAREA','BUTTON','INPUT'].includes(e.target.tagName))return;
  if(S.phase==='read'){e.preventDefault();endRead()}
  else if(S.phase==='fb'||S.phase==='rfb'){e.preventDefault();$('#nx')?.click()}
});
$('#quit').onclick=()=>{
  const b=$('#quit');
  if(now()-quitArm<3000){quitArm=-1e9;b.textContent='提早結束';goDone();return}
  quitArm=now();b.textContent='再按一次確認';setTimeout(()=>{b.textContent='提早結束'},3000);
};

document.addEventListener('visibilitychange',catchUp);
window.addEventListener('focus',catchUp);

/* ---------- boot ---------- */
qLoad().then(qProbe);
logMove().catch(e=>console.warn(e)).then(logLoad);
function boot(data){
  if(data?.chunks?.length&&['read','write','grade','fb','prep','recall','rgrade','rfb','break','warm','pause'].includes(data.phase)){Object.assign(S,data);resume();return}
  renderSetup();
}
window.claude?.hot?.snapshot?.(()=>S);
window.claude?.hot?.ready?window.claude.hot.ready(boot):boot(window.claude?.hot?.data??{});
