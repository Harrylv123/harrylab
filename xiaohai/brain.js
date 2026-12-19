let neural=null,ready='loading',state='';
const normalizeQ=t=>t.normalize('NFKC').toLowerCase().replace(/[\s\u200B-\u200D\uFEFF]/g,'');
function redact(t){
 return t.replace(/https?:\/\/[^\s，。！？、]+|www\.[^\s，。！？、]+/gi,'[链接已隐藏]').replace(/[\w+.-]+@[\w.-]+\.[a-z]+/ig,'[邮箱已隐藏]').replace(/(?:[0-9０-９][ -]?){6,}[xX]?/g,'[数字已隐藏]').replace(/((?:支付密码|密码|验证码|口令)(?:是|为|[:：])?\s*)[a-z\d!@#$%^&*._-]{3,}/ig,'$1[已隐藏]')
}
async function loadAI(){
 try{
  if(!window.ort)throw Error('no runtime');
  ort.env.wasm.numThreads=1;ort.env.wasm.proxy=false;
  const grab=async(n,fmt)=>{let r=await fetch(n);if(!r.ok)throw Error('file');return r[fmt]()};
  const [file,words,vectors]=await Promise.all([grab('model_quantized.onnx','arrayBuffer'),grab('vocab.txt','text'),grab('keys.bin','arrayBuffer')]);
  const model=await ort.InferenceSession.create(file,{executionProviders:['wasm']});
  const vocab=new Map(words.split(/\r?\n/).map((s,i)=>[s,i])),kb=new Float32Array(vectors);
  neural=async text=>{
   const ids=[101,...Array.from(text.slice(0,256),t=>vocab.get(t)??100),102];
   const tensor=data=>new ort.Tensor('int64',BigInt64Array.from(data,BigInt),[1,ids.length]);
   const out=await model.run({input_ids:tensor(ids),attention_mask:tensor(ids.map(()=>1)),token_type_ids:tensor(ids.map(()=>0))});
   const vec=out.last_hidden_state.data.subarray(0,512),norm=Math.hypot(...vec)||1;
   let best={},val=0;
   samples.forEach((id,i)=>{let v=0;for(let k=0;k<512;k++)v+=vec[k]*kb[i*512+k];v/=norm;best[id]=Math.max(best[id]||0,v);val=Math.max(val,v)});
   out.last_hidden_state.dispose?.();return best
  };
  ready='on';
 }catch(e){ready='off';neural=null}
}
const info=(id,label,why,steps,more,level=0)=>({id,label,why,steps,more,level});
const emergency=info('lost','立即止付并报警','先停止转账和联系。越早联系银行和警方，越有机会阻止资金转出。不要向声称能追回钱的人再付费。',[
'立即用可信设备拨打银行卡背面的银行客服电话，或联系支付平台官方客服，说明疑似遭遇诈骗，申请紧急止付、限制交易并查询拦截可能。',
'同时请身边人协助报警。在中国大陆拨打 110，说明交易时间、金额和收款方式。不要等凑齐材料才求助。',
'保留聊天、对方账户和转账凭证。不要删除记录，也不要继续转钱测试。'],['报警要准备什么？','有人说可以帮我追回钱，可信吗？'],2);
const leaked=info('leaked','立即保护账户','验证码或登录凭证可能被用来转走资金、接管账号。即使还没有扣款，也要尽快处理。',['停止操作；若仍在共享屏幕，先断网，换一台可信设备。','立即联系银行或平台官方客服，申请限制交易、冻结可疑登录。修改相关密码，退出其他设备，核对绑定信息。','核对近期交易。若有异常扣款，马上申请紧急止付，在中国大陆拨打 110 报警。'],['发现钱已经被转走了','怎样保存证据？'],2);
const remote=info('remote','先断开共享和远程控制','停止在这台设备上输入任何密码，别打开银行或支付软件。',['马上结束共享和通话。无法关掉就断开 Wi-Fi 和移动网络，必要时关机。','用另一台可信设备立即联系银行和支付平台，保护账户、限制交易。若已转账或扣款，申请紧急止付并拨打 110（中国大陆）。','在安全设备上修改密码。记录软件名称和权限，请官方售后检查远控软件，不要按对方指示恢复连接。'],['我已经转账了','我发了验证码怎么办？'],2);
const report=info('report','如何报警求助','在中国大陆，正在被骗、已受损失或人身受威胁，请立即打 110。这里不能替你报案。',['如果资金有风险，同时联系银行或支付平台申请止付。','清楚说明你的位置、事情经过、对方要求、转账时间和金额。只向正式受理渠道提供必要信息。','保存原始交易和聊天记录。96110 主要用于预警劝阻、咨询及举报，紧急情况请直接打 110。'],['怎样保存证据？','什么是 96110？']);
const unknown=info('unknown','还需要一点线索','我暂时无法判断真假。先不要付款、给验证码、下载软件或共享屏幕。请只说经过，隐去个人信息。',['对方自称是谁，通过什么方式联系你？','对方具体要求你做什么？你是否已经转过钱或给过验证码？'],['对方要求转到安全账户','已经转账怎么办？']);
const limited=info('limited','我可以帮你做防骗判断','我不能查询号码归属、验证网址、追踪他人或执行止付，也不会教人实施诈骗。你可以描述对方提出的要求，我会帮你分析风险。',[],['常见诈骗有哪些？','怎么预防诈骗？']);
const codeWarn=info('otp','收到陌生验证码','没有发起操作却收到验证码，可能是他人误填号码，也可能有人在尝试登录。',['不要把验证码发给任何人，不点短信里的链接。','自行进入相关平台检查登录设备和安全通知。发现陌生设备或持续收到验证码时，改密并联系官方客服。'],['已经发了验证码怎么办？','发现异常扣款']);
const safeDefault=['hotline','basics','proof','family','privacy','credit','phish','code','install','friend','cash','school','shopping','vip','game','traffic'];
function choose(id,extra={}){
 const a=topics[id];return {...a,level:safeDefault.includes(id)?0:1,...extra}
}
const fups={
 task:'小额返现常用来让你放下戒心。不要因为第一笔到账，就继续充值或垫付。尤其要警惕让你一次做完多笔任务才能取现的要求。',
 friend:'声音、头像甚至实时画面都可能被冒用或合成。换一条原来就有的联系方式主动回拨，比继续在同一个聊天窗口确认更可靠。',
 police:'看似正式的警官证、文书或个人信息也可能被冒用。先退出当前通话，再自行通过 110 或派出所核验。',
 refund:'请回到购物 App 里的那一笔订单，自己找到售后入口。即使对方掌握全部订单信息，也无需提供短信验证码或共享屏幕。',
 invest:'平台上显示的盈利不一定能真实提现。先小额放款再要求追加本金，是常见套路，别用更多钱试探。'
};
async function decide(raw,prev=''){
 const q=normalizeQ(raw),has=re=>re.test(q);
 if(has(/(教我|帮我|如何|怎么|我想|求).{0,8}(骗人钱|骗钱|诈骗别人|实施诈骗|套取.*验证码|写.*诈骗话术|实施电诈|洗钱赚钱|绕过风控|骗取|骗人|制作钓鱼|盗号|偷密码)/))return limited;
 const incoming=/(?:别人|对方|他|她|有人|买家|陌生人|骗子|平台)(?:已经|刚刚|刚才|刚|已)?(?:给我转|转给我|转了.{0,7}给我|给我打|给我汇|给我付|已?付款|返了)/.test(q);
 const reqCode=/(?:让|叫|请|要求|想要|要|催|希望|能不能|可以|能否|不要|别|没|没有|还没|打算).{0,8}(?:验证码|密码|动态码|短信码|口令).{0,4}(?:给|发|告诉|说|念|输|报)|(?:让|叫|要求|想|要|没|没有|能不能|可以|能否)我?.{0,7}(?:给他|给对方|发给|告诉|转发).{0,4}(?:验证码|密码)/.test(q);
 const real=q.replace(/(?:他|别人|有人|陌生人|对方|骗子|平台|客服|买家|商家)(?:已经|刚刚|刚才|刚|已)?(?:给我转|转给我|转了.{0,7}给我|给我打|给我汇|给我付|付款|返了|给我发|发给我)(?:了|过)?/g,'').replace(/(?:还没(?:有)?|没(?:有)?|尚未|未曾|并未|不曾|没敢|未|没有真的|不要|不用|不打算|没来得及|没有给他|还未)(?:给(?:他|她|对方))?(?:转过账|转账|转钱|转款|转|打钱|汇款|借钱|付钱|付款|支付|打款|交钱|充值|交|给|发|开|安装|共享|泄露|透露|提供|告诉|说)(?:了|过)?(?:验证码|钱|账|密码)?/g,'');
 const paid=/(?:钱|款|存款|余额|资金).{0,5}(?:被.{0,4}(?:转|划|拿|骗走|骗光|扣)|转走|没了|不见了|转出去|付了|给了|汇出去|打过去|已经转|转了)|(?:被骗了?|损失了?)(?:人民币|钱|款|[0-9一二三四五六七八九十几两百千万])|(?:已|刚|刚才|已经|之前|刚刚|昨天|前天|才|又|先前|不小心)(?:经)?(?:给(?:他|她|对方|骗子))?(?:转(?!发)|付|打钱|打款|汇|充值|交(?:过|了|钱|押金|保证金)|支付|垫)|(?:转账|转帐|打款|汇款|转钱|打钱|付款|支付|转款|充值|交钱|付钱|垫付|汇钱|打过去|转过去|付过去|转出去|转给他|转给对方)(?:了|过|出去|成功|完成)|(?:转|付|汇|交|打|充|垫)(?:完了|过了|了|过)(?:钱|账|款|给|¥|￥|[\d一二三四五六七八九十几两百千万]|保证金|押金|定金|费用|学费|解冻费|手续费|服务费|[，,。?？]|$)|(?:异常扣款|被扣(?:款|了)|盗刷|盗扣|钱被骗|转账后|骗走了|已汇出|已付款|帮我止付|怎么止付|申请止付|银行止付|被划走|交了保证金|止付流程)/.test(real);
 const active=/(?:正在|还在|现在|已开|已经|开了|刚才|开启了|开着|已|还开着|接受了|我在|我开).{0,10}(?:共享|远控|投屏|远程控制)|共享(?:了|中|着|屏幕了|开着)|(?:手机|电脑|屏幕|设备).{0,4}(?:被控制|被远控|被操控|不受控制|被远程)|怎么(?:关闭|退出|关掉|结束)共享/.test(real)&&!/已(?:经)?(?:关掉|关闭|结束|停了|断开)/.test(q);
 const leak=/(?:密码|验证码|校验码|口令|短信码|支付码|动态码).{0,7}(?:发给|给(?:了|出|他了|骗子了|对方了)|发了|告诉|说了|报了|交了|泄露|泄漏|被.{0,3}看|输(?:了|入了)|提供了|被盗|透露|念了|说出去)|(?:已经|刚刚?|已|不小心|之前|我|把)?(?:给了|发给了?|发了|发送了|说了|输(?:了|入了)|泄露|泄漏|透露|告诉了|提供了|报了|念了|交了|给他了).{0,7}(?:验证码|密码|口令|支付码|短信码)|(?:已经|刚才|已|刚)(?:把)?.{0,4}(?:刷脸|人脸验证|扫脸)|账号被盗/.test(real);
 if(active)return remote;
 if(has(/已经(?:把)?钱转过去|已把钱转|我付过钱|我已经把钱给|我打了钱|转了钱|我把钱转给|我转过去了|我付过款|我已经付钱/)&&!has(/没转了钱|没付过钱/))return emergency;
 if(paid)return emergency;
 if(leak&&(!reqCode||has(/我(?:已经|刚刚|刚才|刚|已|不小心)(?:把)?.{0,8}(?:发了|给了|发给|告诉了|说了|泄露了|输入了)|(?:验证码|密码).{0,3}(?:已发|已经发|已经给|已经说|已经告诉|已泄露)/)))return leaked;
 if(reqCode)return choose('code',{level:1});
 if(has(/(?:有人|别人|对方|他|她|客服|骗子).{0,3}(?:给我发|发给我).{0,6}验证码/))return codeWarn;
 if(prev==='task'&&has(/返了|返现|到账|返我|给我转/))return choose('task',{why:fups.task});
 if(incoming&&!has(/刷单|兼职|理赔|退款/))return info('incoming','先核实陌生来款','收到转账截图不代表钱已到账。实收的陌生款项也可能与诈骗有关。',['从银行或支付平台的官方应用核对流水。','不要按对方要求转给第三方，也不要私下原路退回。请联系银行或平台官方客服处理。','如遇威胁、异常扣款或怀疑涉及犯罪，立即报警。'],['已经转账怎么办？','怎么保存证据？'],1);
 if(prev&&has(/^(?:给了|发了|发过去了|已经给了|已经发了|已经告诉他了|我给了|给他了|说了|我说了|我发了|发给他了|发给对方了|我已经发了|已经给他了)[。！!，,？?]*$/)&&['code','otp','leaked'].includes(prev))return leaked;
 if(prev&&has(/^(我|我已经|已经|刚刚|刚|我刚|我刚刚)?(?:转了|转过去了|付了|交了|打过去了|汇了|打了钱)(?:怎么办)?[？?。！!]*$/))return emergency;
 if(['screen','remote'].includes(prev)&&has(/开了|已开|共享中|我在共享|没关|关不掉|还开着/)&&!has(/没开|没有开|还没|不用开/))return remote;
 if(has(/((?:接到|收到|来电|电话|预警|警方|咨询|反诈).{0,7}96110|96110|反诈专线|反诈预警)/)&&!has(/转账|汇款|转钱|安全账户|验证码|屏幕共享/))return choose('hotline');
 if(has(/^(?:我|我好像|我可能)?(?:被骗了|上当了)(?:怎么办|该怎么办|怎么处理|求助)?[!！。?？]*$|怎么.{0,3}(?:报警|报案)|如何.{0,3}(?:报警|报案)|警察电话|报警电话|直接报警|我想报警|我想报案|去哪报警|打110|^(报警|报案|110|求救|求助|紧急求助|我被骗了|被骗了|我上当了)[!！。？?]*$/))return report;
 if(has(/证据|报警要|报警时|报警需要|报案要|报案材料|取证|留证/))return choose('proof');
 if(has(/怎么劝|如何劝|劝家|不听劝|劝他|劝她|劝阻家人/))return choose('family');
 if(has(/(?:验证码|短信码).*(?:不是我|没申请|没操作|一直收到)|(?:莫名|莫名其妙|突然|没操作|不是我|没申请|一直收到|无缘无故|没有操作).{0,12}验证码/))return codeWarn;
 if(has(/(?:想看|要看|让我展示|给他看).{0,8}(?:屏幕|手机上的|手机里所有)|让我.{0,5}共享|远程控制|远程协助|共享屏幕|屏幕共享|共享手机|共享我的屏幕|共享画面|投屏|屏幕给|共享桌面|远控/))return choose('screen');
 if(has(/(?:装了|安装了|已安装|下载了|下载安装|已经下载|已经装|刚装|已下载)(?:对方|陌生|不明|别人|他|个|了|那个|这个|的|一个|发来的)*.{0,10}(?:软件|app|安装包|应用|程序)|安装包|无障碍权限/))return choose('install',{level:1});
 if(has(/(?:给|说|发|报|提供|告诉|要|索取|输入|念).{0,10}(?:验证码|口令|短信码|登录码|密码)|验证码.{0,8}(?:能|给吗|发给|说给|告诉)|支付密码/))return choose('code',{level:1});
 if(has(/点了|点开|点击了|进了链接|打开了链接|扫了码|扫了二维码/))return choose('phish',{why:'先关闭页面。仅打开页面不等于已经泄露资金信息，下一步要看你是否输入了信息、安装软件或授权。'});
 if(has(/安全账户|安全帐户|涉嫌洗钱|通缉令|资金清查|资金审查/))return choose('police');
 if(has(/保证追回|追回钱|追回被骗|帮.{0,4}(?:追回|追款|追损)|追损|追回来|被骗的钱|能追回|二次诈骗/))return choose('recover');
 if(has(/提现.{0,8}(?:税|费用|先|转账|钱|充值|缴费|解冻|手续费|保证金)|提现不[了到]|无法提现|不能提现吗|提不了现|提不出来/))return info('withdraw','警惕提现陷阱','显示的余额可能是假的。要求你转钱才能提取原有款项，是很强的诈骗信号。',['立即停止充值、补单、交税或交解冻费。','不要继续尝试小额转账。保存账户页面、提现提示和聊天记录。','如之前投入过资金，立即联系银行或支付平台申请止付，在中国大陆拨打 110。'],['我已经充值了','如何保存证据？'],1);
 if(has(/视频里是本人|语音像本人|ai换脸|声音像本人|视频通话|假声音/))return choose('friend',{why:fups.friend});
 if(has(/^(你好|您好|在吗|小海|早上好|哈喽|hello|hi|你是谁|你能做什么|你能帮我吗|怎么用|你好小海|小海你好|在不在|你叫什么名字|你叫什么|你叫啥|小海在吗|小海你是谁|我想和小海通话)[。！!？?，,]*$/))return info('greet','你好，我是小海','你可以告诉我对方自称是谁、要求你做什么。我会帮你辨认风险，给出核实和求助步骤。请不要发送银行卡号、密码或验证码。',[],['常见的诈骗有哪些？','网购退款要给验证码吗？']);
 if(has(/^(谢谢|谢谢你|好的|感谢|明白了|知道了|好)[。！!]*$/))return info('thanks','不客气','有疑问先停手，换个渠道核实。你也可以把今天学到的防骗提醒告诉家人。',[],['怎么劝家人别转钱？','有哪些常见诈骗？']);
 if(has(/(?:帮我|可以|能不能|给我)(?:查|追踪|定位|核实一下|检测|查询)|^\d{6,}$|^https?:\/\//))return limited;
 if(has(/怎么核实对方身份|如何核实对方身份/))return choose('cash',{why:'不要让对方在同一个聊天窗口自证身份。个人请用原来保存的号码回拨，机构请自己从官方网站查找联系方式。'});
 if(has(/防止被骗|预防被骗|避免被骗|防范电诈|反诈小知识|如何反诈|怎样防骗|如何识别诈骗/))return choose('basics');
 if(has(/(?:确认|验证|核实|辨别).{0,4}客服|客服身份/))return choose('credit');
 if(has(/没(?:有)?(?:给|发|转|付|交|提供|告诉)|还没(?:有)?(?:操作|转|给|付|点|发|交)|没有损失/)&&prev&&topics[prev])return choose(prev,{why:'先保持暂停，不要继续提供信息或付款。'+topics[prev].why});
 if(topics[prev]&&q.length<36&&has(/真的|已经返|到账|靠谱吗|可信|怎么办|为什么|接下来|怎么做|怎么办呢|然后呢|又让|他还说|对方还|怎么确认|是真的吗|还会被骗|如何核实|有风险吗|他说|要信吗/)&&!has(/快递|假客服|投资|兼职|刷单|网恋|公检法|机票|贷款|兼职|征信|诈骗有哪些|借钱|退款|账号|信息|身份|手机号|链接|家人|扣费|续费|二维码|app/)){
  const a=choose(prev);return {...a,why:fups[prev]||'先暂停对方要求的操作，通过独立渠道核对。'+a.why,steps:[a.steps[1],a.steps[2]],more:['已经转账怎么办？','怎么保存证据？']}
 }
 if(has(/^(?:我|我有点|感觉|我好像|我可能)?(?:该怎么办|该怎么做|被骗了怎么办|被骗|有人骗我|我被骗了|怎么办|是不是诈骗|有点担心|好害怕|真的|我不确定|怎么判断|有点怀疑|这是诈骗吗|是真的吗|不知道|求帮忙|有点怕)[。!?？]*$/))return unknown;
 let scored=Object.values(topics).map(d=>{
  let keys=d.keys.filter(k=>q.includes(k.toLowerCase()));let weight=keys.length?Math.max(...keys.map(k=>k.length))+Math.min(keys.length-1,2)*.55:0;
  if(q===normalizeQ(d.q))weight+=15;
  if(d.id==='cash'&&weight)weight*=.45;
  if(d.id==='credit'&&weight)weight*=.6;
  if(['boss','love','school','cards','extortion','traffic','task','vip','police'].includes(d.id)&&weight)weight+=1.5;
  return {id:d.id,weight}
 }).sort((a,b)=>b.weight-a.weight);
 if(scored[0].weight>0)return choose(scored[0].id);
 if(neural&&q.length>=5)try{
  let best=Object.entries(await neural(q)).sort((a,b)=>b[1]-a[1]);
  if(best[0][1]>=.786&&best[0][1]-best[1][1]>.023){
   const a=choose(best[0][0]);return {...a,why:'你的描述可能涉及“'+a.label+'”。'+a.why}
  }
 }catch{}
 return unknown
}

const openHistory=[];
let historyGeneration=0;
function clearOpenHistory(){openHistory.length=0;historyGeneration++}
async function converse(question,previous){
 const generation=historyGeneration;
 const guide=await decide(question,previous);
 const offline=!!document.getElementById('embed-cn');
 let answer=guide;
 if(guide.level!==2&&guide.id!=='limited'){
  if(/介绍.{0,8}(自己|你)|你是谁|你叫什么|来自哪|哪所学校/.test(question))answer=info('greet','认识小海',spoken.greet,[],['最近常见的诈骗形式有哪些？','哪些人容易受骗？']);
  else if(/受骗人群|哪些人|什么人|哪些群体/.test(question)&&/骗|诈/.test(question))answer=info('audience','容易遇到骗局的场景',spoken.audience,[],[]);
  else if(/诈骗形式|诈骗类型|骗局有哪些|诈骗有哪些/.test(question))answer=info('styles','常见诈骗形式',spoken.styles,[],[]);
  if(answer.id==='unknown'){
   if(window.localChat){
    try{
     const text=await window.localChat(redact(question),openHistory);
     if(text.trim())answer=info('generated','小海',text.trim().replace(/�+$/,''),[],[]);
    }catch{answer={...answer,why:'本机模型暂时无法回答，请缩短问题再试。'}}
   }else answer={...answer,why:'请补充对方的要求，或点击下方的“开启本机开放问答”提问其他话题。'}
  }
 }
 if(generation===historyGeneration){openHistory.push([redact(question),answer.why]);if(openHistory.length>4)openHistory.shift()}
 return answer
}
