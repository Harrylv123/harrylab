(()=>{
'use strict';
const $=n=>document.getElementById(n),modal=$('call'),log=$('log'),status=$('vstatus'),draft=$('draft'),clock=$('timer');
const ic=n=>'<svg class="ic" aria-hidden="true"><use href="icons.svg#'+n+'"></use></svg>';
const Chat=window.xiaohaiChat,AudioEngine=window.AudioContext||window.webkitAudioContext;
const local=id=>document.getElementById('embed-'+id);
let session=null,engine=null,loadPromise=null,topic='',lastQuestion='',phase='',dismissModel;
const live=s=>session===s&&modal.open;
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function update(mode,title){
 $('holdTalk').hidden=!['waiting','holding'].includes(mode);
 phase=mode;modal.dataset.mode=mode;status.textContent=title;
 const typing=!!session?.typing;
 entry.hidden=!typing;modal.classList.toggle('typing',typing);
 sendHere.disabled=mode==='thinking';
 $('vtext').innerHTML=typing?'<span>'+ic('mic')+'</span>重试麦克风':'<span>'+ic('keyboard')+'</span>打字提问';
 $('vtext').hidden=typing&&!canCapture();
 $('vtext').disabled=mode==='thinking';
 $('vtext').setAttribute('aria-label',typing?'重试麦克风':'打字提问');
 const active=!!session;
 $('connect').hidden=active;$('stopcall').hidden=!active;$('vmute').hidden=!active;
 $('vsos').hidden=active&&!typing;
 if(typing)$('vmute').hidden=true;
 $('vmute').disabled=mode==='loading';
 $('vclose').setAttribute('aria-label',active?'挂断并关闭':'关闭通话窗口');
 $('connect').lastElementChild.textContent=mode==='error'?'重试':mode==='ended'?'重新拨打':'开始通话';
 clock.hidden=!active||typing||mode==='loading'
}
function note(text){log.replaceChildren();const p=document.createElement('p');p.className='vinfo';p.textContent=text;log.append(p)}
function line(who,text,urgent=false){
 const el=document.createElement('div');el.className=who==='我'?'userLine':'aiLine';
 const name=document.createElement('b');name.textContent=who;
 const t=document.createElement('span');t.textContent=text.replaceAll('一一零','110').replaceAll('九六110','96110');
 el.append(name,t);if(urgent)el.classList.add('urgent');log.append(el);
 while(log.children.length>16)log.firstChild.remove();
 log.scrollTop=log.scrollHeight
}
function showDraft(text){
 draft.hidden=!text;draft.textContent=text||'';
 if(text)log.scrollTop=log.scrollHeight
}
const entry=$('sayHere'),field=$('sayInput'),sendHere=$('saySend');
const locked=()=>{
 try{
  const policy=document.permissionsPolicy||document.featurePolicy;
  return policy?.allowsFeature?.('microphone')===false
 }catch{return false}
};
function canCapture(){
 return window.isSecureContext&&navigator.mediaDevices?.getUserMedia&&AudioEngine&&window.WebAssembly&&!locked()
}
function micTip(e){
 if(locked()||!canCapture())return '当前页面无法使用麦克风。';
 if(e?.name==='NotAllowedError'||e?.name==='SecurityError')return '麦克风未获授权。';
 if(e?.name==='NotReadableError')return '麦克风可能被其他应用占用。';
 if(e?.name==='NotFoundError')return '未检测到麦克风。';
 return '暂时无法使用麦克风。'
}
function textMode(reason='',focus=false){
 const preserve=!!session?.started;
 clearSession();
 if(!topic)topic=Chat.context();
 const s=session={typing:true,muted:true,repeats:0};
 if(!preserve)log.replaceChildren();
 else log.querySelectorAll('button.help').forEach(btn=>btn.remove());
 update('writing','输入问题，查看文字回答');
 if(!preserve||reason){
  line('小海',reason+'可以直接打字，或用键盘自带的语音输入。请别提供密码或验证码。')
 }
 if(focus)field.focus({preventScroll:true});
}
function endWriting(){
 if(!session?.typing)return;
 clearSession();field.value='';showDraft('');log.replaceChildren()
}
function retryMic(){
 endWriting();start()
}
function enterText(){
 if(session?.typing){retryMic();return}
 textMode('',true)
}
entry.addEventListener('submit',event=>{
 event.preventDefault();
 const s=session,t=field.value.trim();
 if(!s?.typing||!t||phase==='thinking'){if(!t)field.focus();return}
 field.value='';field.blur();
 showDraft('');answer(s,t)
});
field.addEventListener('keydown',event=>{
 if(event.key==='Enter'&&(event.isComposing||event.keyCode===229))event.preventDefault()
});
function home(){
 topic=Chat.context();lastQuestion='';clock.textContent='00:00';
 if(!canCapture()){textMode(micTip());return}
 update('start','校园反诈语音助手');
 note('点击下方电话按钮，允许使用麦克风。按住按钮说普通话，松开后查看文字回答。请勿说出个人信息、密码或验证码。');
 const tip=document.createElement('small');tip.textContent=(local('cn')?'已内置普通话语音包。':'首次通话需加载约 50 MB 语音包。')+'本通话仅供防骗咨询，不能代为报警。';log.append(tip)
}
function stopTrack(stream){stream?.getTracks().forEach(t=>t.stop())}
function haltRead(s){
 clearTimeout(s.idle);clearTimeout(s.maxTurn);s.maxTurn=0;clearTimeout(s.flush);
 if(s.reader){const r=s.reader;s.reader=null;try{r.remove()}catch{}}
 if(s.stream)s.stream.getTracks().forEach(t=>t.enabled=false);
 showDraft('')
}
function clearSession(){
 const s=session;session=null;
 if(!s)return;
 clearInterval(s.interval);haltRead(s);
 if(s.node){s.node.onaudioprocess=null;s.node.disconnect()}
 if(s.input)s.input.disconnect();
 stopTrack(s.stream);if(s.ctx&&s.ctx.state!=='closed')s.ctx.close().catch(()=>{});
 clearTimeout(dismissModel);dismissModel=setTimeout(()=>{if(!session&&engine){engine.worker.terminate();engine=null;loadPromise=null}},90000)
}
function finish(error){
 const hadCall=!!session?.started;clearSession();field.value='';showDraft('');lastQuestion='';topic='';
 update(error?'error':'ended',error?(hadCall?'通话已中断':'通话未接通'):'通话已结束');
 note(error||'通话字幕已清除。可以重新拨打，也可以在这里打字提问。');
 if(!error&&hadCall)clock.hidden=false;
 $('connect').focus({preventScroll:true})
}
function closeCall(){
 clearSession();field.value='';lastQuestion='';topic='';log.replaceChildren();showDraft('');modal.close()
}
function emergencyHelp(){closeCall();Chat.sos()}
$('dial').onclick=()=>{
 if(modal.open)return;home();modal.showModal();modal.scrollTop=0;if(!session?.typing)$('connect').focus({preventScroll:true})
};
$('vclose').onclick=closeCall;
$('vtext').onclick=enterText;$('vsos').onclick=emergencyHelp;
$('stopcall').onclick=()=>finish();
modal.addEventListener('cancel',e=>{e.preventDefault();closeCall()});
modal.addEventListener('close',()=>{if(!modal.open)clearSession()});
window.addEventListener('pagehide',()=>{if(modal.open)closeCall()});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&session?.stream)finish()});
function script(name,flag){
 if(window[flag])return Promise.resolve();
 return new Promise((ok,bad)=>{
  const el=document.createElement('script');el.src=name;el.onload=()=>window[flag]?ok():bad();el.onerror=bad;document.head.append(el)
 })
}
function bytes(t){
 const binary=atob(t);const a=new Uint8Array(binary.length);for(let i=0;i<a.length;i++)a[i]=binary.charCodeAt(i);return a
}
function loadEngine(){
 if(loadPromise)return loadPromise;
 loadPromise=(async()=>{
  await script('vosk.js','Vosk');
  let url;
  if(local('cn'))url=URL.createObjectURL(new Blob([bytes(local('cn').textContent)],{type:'application/gzip'}));
  else url=new URL('cn-v1.tar.gz',document.baseURI).href;
  try{
   engine=await new Promise((ok,fail)=>{
    const model=new Vosk.Model(url,-2);
    const timer=setTimeout(()=>end(false),110000);
    let complete=false;
    function end(good){if(complete)return;complete=true;clearTimeout(timer);if(good)ok(model);else{model.worker.terminate();fail(new Error('model'))}}
    model.on('load',msg=>end(msg.result));model.on('error',()=>end(false));model.worker.addEventListener('error',()=>end(false))
   });
   return engine
  }finally{if(url.startsWith('blob:'))URL.revokeObjectURL(url)}
 })().catch(e=>{loadPromise=null;throw e});
 return loadPromise
}
function tick(s){
 const elapsed=Math.floor((Date.now()-s.started)/1000);
 clock.textContent=[Math.floor(elapsed/60),elapsed%60].map(n=>String(n).padStart(2,'0')).join(':')
}
function muteLabel(s){
 $('vmute').innerHTML='<span>'+ic(s.muted?'mic-off':'mic')+'</span><b>'+(s.muted?'取消静音':'静音')+'</b>';
 $('vmute').setAttribute('aria-pressed',String(s.muted))
}
function sosLine(){
 const a=document.createElement('button');a.className='help';a.innerHTML=ic('phone-call')+'挂断并查看紧急求助';a.onclick=emergencyHelp;log.append(a);log.scrollTop=log.scrollHeight
}
function showReply(s,text,urgent=false){
 if(!live(s))return;
 line('小海',text,urgent);
 if(urgent&&!s.typing)sosLine();
 listen(s);
 animateXiaohai(modal.querySelector('.portrait img'),urgent);
 log.scrollTop=log.scrollHeight;
}
function clean(t){
 return t.replace(/\s/g,'').replace(/(?:共享想|更想|共享|供享|共享的|共享我|共想|分享)(?:手机)?(?:屏幕|屏慕|屏暮|平木|萍幕)/g,'共享屏幕')
 .replace(/(?:平木|平幕|屏暮)(?:共享|更想)/g,'屏幕共享')
 .replace(/(?:验证吗|验证马|验证嘛|验证妈|验证麻|验正码|验证吧|验证码儿|验证码)/g,'验证码')
 .replace(/(?:转帐|转仗|转战|转张|转涨|转账)/g,'转账').replace(/刷丹|刷单子|刷单|刷单反利|刷单返力/g,'刷单')
 .replace(/九六一一零|九六幺幺零/g,'96110').replace(/一一零|幺幺零/g,'110').replace(/小孩你好|小海你好|你好小孩/g,'你好小海')
 .replace(/^(喂|那个|嗯|啊|呃)+/,'').slice(0,500)
}
function safeText(t){
 return redact(t).replace(/[零一二三四五六七八九幺洞〇两0-9]{4,}/g,'[数字已隐藏]').replace(/((?:密码|验证码|口令)(?:是|为))[^，。！？]+/g,'$1[已隐藏]')
}
async function answer(s,t){
 if(!live(s))return;
 const q=s.typing?t.trim().slice(0,500):clean(t);haltRead(s);
 if(!q){listen(s);return}
 s.repeats=0;
 lastQuestion=safeText(q);line('我',lastQuestion);
 if(/^(?:请|帮我|我要)?(?:挂断|挂掉|结束通话|挂电话|再见|拜拜)(?:吧|了|电话|通话)?$/.test(q)){finish();return}
 update('thinking','小海正在分析');animateXiaohai(modal.querySelector('.portrait img'),true);
 let a;
 try{a=await converse(q,topic)}catch{a=unknown}
 if(!live(s))return;
 if(a.id==='generated'){showReply(s,a.why);return}
 let key=a.id;
 if(a.level!==2){
  const yes=/^(?:我|我已经|已经)?(?:是|是的|有|对|对的|给了|是啊|发了|转了|转了钱|嗯对|转过了|已经转了|给他了|有的|给过了)(?:啊|呀|了|的)?$/.test(q);
  const no=/^(?:我)?(?:还没有|还没|没有|没|并没有|没给|没有给|没有转|没转|没发|没有发|还没给|还没转)(?:钱|账|验证码|转账|转钱|给|发|转|给他|过|啊|呢)*$/.test(q);
  if(yes&&['task','invest','cash','moneyCheck'].includes(topic))key='lost';
  else if(yes&&['code','otp','codeCheck'].includes(topic))key='leaked';
  else if(yes&&['refund','phish'].includes(topic))key='codeCheck';
  else if(yes&&topic==='screen')key='remote';
  else if(no&&topic)key='pause';
  else if(/^(怎么报警|如何报警|报警|报案|我要报警|紧急求助|一一零|110)$/.test(q))key='report';
  else if(topic==='task'&&/返了|返现|到账/.test(q))key='taskExtra';
  else if(/^(?:我)?(?:已经|刚刚|刚)?(?:转账了|转完了|转了钱|转了|转过去了|付了钱|给他转了)(?:呀|啊|怎么办)?$/.test(q))key='lost';
  else if(/被骗了|我被骗钱了/.test(q)&&key==='unknown')key='moneyCheck';
  else if(/^(?:小海|小孩|你好小海|你好小孩|小海在吗|你好啊|小海你在吗|你叫什么名字|你是谁呀)$/.test(q))key='greet';
 }
 if(!Object.prototype.hasOwnProperty.call(spoken,key))key='unknown';
 if(!['unknown','thanks','pause','greet','taskExtra'].includes(key))topic=key;
 showReply(s,spoken[key],['lost','leaked','remote','report','extortion'].includes(key))
}
function listen(s){
 if(!live(s))return;
 if(s.typing){update('writing','输入问题，查看文字回答');showDraft('');return}
 if(s.muted){update('muted','麦克风已静音');showDraft('取消静音后继续说话');return}
 if(s.stream.getAudioTracks()[0]?.readyState!=='live'){textMode('麦克风已断开。');return}
 const button=$('holdTalk');
 update('waiting','按住说话，松开发送');showDraft('');
 button.hidden=false;button.textContent='按住说话';
}
function beginTurn(e){
 const s=session;
 if(!s||phase!=='waiting')return;
 if(e.type==='pointerdown'){if(e.button!==0)return;e.currentTarget.setPointerCapture(e.pointerId)}
 update('holding','正在听，松开发送');$('holdTalk').textContent='松开发送';
 const r=new s.model.KaldiRecognizer(16000);
 s.reader=r;s.held=true;
 let segments='',partial='';
 const current=()=>live(s)&&s.reader===r;
 const complete=()=>{if(!current())return;const q=segments||partial;haltRead(s);if(q)answer(s,q);else{listen(s);showDraft('没有听清，请再按住说一次。')}};
 r.on('partialresult',m=>{if(current()){partial=m.result.partial;showDraft(safeText(clean(segments+partial)))}});
 r.on('result',m=>{if(current()){segments+=m.result.text;partial='';if(!s.held)complete()}});
 r.on('error',()=>{if(current())textMode('识别中断。')});
 s.release=()=>{if(!current()||!s.held)return;s.held=false;s.stream.getTracks().forEach(t=>t.enabled=false);r.retrieveFinalResult();s.flush=setTimeout(complete,2600)};
 s.stream.getTracks().forEach(t=>t.enabled=true);s.maxTurn=setTimeout(s.release,30000)
}
const talkButton=$('holdTalk');
talkButton.onpointerdown=beginTurn;
talkButton.onpointerup=()=>session?.release?.();
talkButton.onlostpointercapture=()=>session?.release?.();
talkButton.onpointercancel=()=>{if(session?.held){session.held=false;haltRead(session);listen(session)}};
talkButton.onkeydown=e=>{if([' ','Enter'].includes(e.key)){e.preventDefault();if(!e.repeat)beginTurn(e)}};
talkButton.onkeyup=e=>{if([' ','Enter'].includes(e.key)){e.preventDefault();session?.release?.()}};
$('vmute').onclick=()=>{
 const s=session;if(!s)return;
 s.muted=!s.muted;muteLabel(s);
 if(['waiting','holding','muted'].includes(phase)){haltRead(s);listen(s)}
};
async function start(){
 if(session)return;
 if(!canCapture()){textMode(micTip());return}
 clearTimeout(dismissModel);
 if(!topic)topic=Chat.context();
 const s=session={muted:false,repeats:0};muteLabel(s);
 update('loading','正在连接小海…');note('请允许麦克风访问。首次载入语音包可能需要一些时间。');
 let step='audio';
 try{
  s.ctx=new AudioEngine();s.ctx.resume().catch(()=>{});
  step='mic';
  const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true,channelCount:1},video:false});
  if(!live(s)){stopTrack(stream);return}
  if(document.hidden){stopTrack(stream);finish('请在当前页面重新开始通话。');return}
  s.stream=stream;
  stream.getAudioTracks().forEach(track=>{track.enabled=false;track.onended=()=>{if(live(s))textMode('麦克风已断开。')}});
  step='model';status.textContent='正在准备普通话语音包…';
  note('连接后，小海会先向你问好。紧急情况请直接报警，不要等待语音连接。');sosLine();
  const m=await loadEngine();
  if(!live(s)){if(!session&&engine){clearTimeout(dismissModel);dismissModel=setTimeout(()=>{if(!session&&engine){engine.worker.terminate();engine=null;loadPromise=null}},90000)}return}
  s.model=m;step='audio';
  if(s.ctx.state!=='running'){await Promise.race([s.ctx.resume(),sleep(1500)]);if(!live(s))return;if(s.ctx.state!=='running')throw Error('audio')}
  s.input=s.ctx.createMediaStreamSource(stream);
  const ratio=s.ctx.sampleRate/16000;let index=0;
  s.node=s.ctx.createScriptProcessor(4096,1,1);
  s.node.onaudioprocess=event=>{
   if(!s.held||!s.reader||s.muted||!live(s))return;
   const raw=event.inputBuffer.getChannelData(0),out=new Float32Array(Math.ceil(raw.length/ratio)+1);
   let pos=0;
   while(index<raw.length){
    let sum=0,n=0;for(let j=Math.floor(index);j<Math.min(Math.floor(index+ratio),raw.length);j++){sum+=raw[j];n++}
    out[pos++]=n?sum/n:raw[Math.floor(index)];index+=ratio
   }
   index-=raw.length;
   try{s.reader.acceptWaveformFloat(out.subarray(0,pos),16000)}catch{textMode('麦克风暂时不可用。')}
  };
  s.input.connect(s.node);s.node.connect(s.ctx.destination);
  s.started=Date.now();tick(s);s.interval=setInterval(()=>tick(s),1000);
  log.replaceChildren();showReply(s,spoken.intro)
 }catch(e){
  if(!live(s))return;
  textMode(step==='mic'?micTip(e):step==='model'?'语音识别包未能加载。':'音频暂时不可用。')
 }
}
$('connect').onclick=start;
if(location.hash==='#call')$('dial').click();
})();
