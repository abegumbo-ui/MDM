// Plans: one choice that sets the whole phone, with everything it would do shown first; and whole kinds of apps, closed or open with one tap.
// Part of the dashboard page (see ui.js, which puts the parts together). Plain page script and CSS: no imports here. What a plan does is decided on
// the server (plans.js): these pages only show it and send back what was tapped. The same pages in both looks.
export const UI_PLANS = String.raw`
/* ---------- plans ---------- */
// {dev, step: 'pick'|'see', id, keep (changing the plan that is on), kinds, apps, sites, look, reset, data (what the server says it would do), place (where a tapped app stays in the list)}
let planUi=null,planSeq=0;
Object.assign(ICONS,{check:'M9,16.17L4.83,12l-1.42,1.41L9,19 21,7l-1.41,-1.41z'});
const PLAN_ICON={calls:'phone',chosen:'check',apps:'apps',strict:'lock',filtered:'globe',porn:'shield'};
/** A plan sets apps, websites, YouTube and the internet together: only for a login that may change all of them. */
function canPlan(){return !(state.session&&state.session.viewOnly)&&['apps','browser','youtube','internet'].every(can)&&(state.plans||[]).length>0}
/** True while a plan is being chosen or looked at for this phone. */
function inPlan(d){return !!planUi&&planUi.dev===d.id&&deviceSection==='overview'&&getSub('overview')==='setup'}
/** Who such a phone is usually for: not shown, but the search finds the plans by it. */
const PLAN_FOR={calls:'A first phone, a phone like a flip phone.',chosen:'A young child’s phone.',apps:'A child’s phone without the web, a kosher phone.',strict:'A child’s or a teenager’s phone. Strict mode, strict filter.',filtered:'A teenager’s phone, or your own.',porn:'A grown-up’s own phone. Block only adult sites, nothing else. Fast, without slowing the internet down.'};
/** The name of a kind of app ('ai' -> 'AI chats'). */
function kindName(k){const x=((state&&state.appKinds)||[]).find(function(y){return y[0]===k});return x?x[1]:k}
/** Is this app closed by a rule for its whole kind (a plan, or a kind closed on the Apps page), and not by a choice of its own? The words for it, or ''. */
function closedByKind(dv,a){
 const c=dv.config,r=dv.applied||{};
 if((c.apps||{})[a.p]||((r.hide||[]).indexOf(a.p)<0&&(r.crashApps||[]).indexOf(a.p)<0)||appWaiting(dv,a.p))return '';
 return a.kind&&(c.blockAppGroups||[]).indexOf(a.kind)>=0?kindName(a.kind):c.blockUnlisted?'you did not pick it':''}
function planOpen(d,step,id,keep){
 planUi={dev:d.id,step:step,id:id||'',keep:!!keep,kinds:{},apps:{},sites:{},look:'',reset:false,data:null,error:'',place:{},first:null,moreKinds:false};
 goTo('overview','setup');window.scrollTo(0,0);if(step==='see')planLook(d)}
function planAsk(P){const b={id:P.id,kinds:P.kinds,apps:P.apps,sites:P.sites};if(P.look)b.look=P.look;if(P.reset)b.reset=true;if(P.keep)b.keep=true;return b}
/** Asks the server what these choices would do. Nothing changes on the phone. */
async function planLook(d){
 const P=planUi,n=++planSeq;let r=null,err='';
 try{r=await call('POST','/api/devices/'+d.id+'/plan',Object.assign({dry:true},planAsk(P)))}catch(e){err=e.message}
 if(planUi!==P||n!==planSeq)return; // something else was tapped meanwhile
 P.error=err;if(r){P.data=r;if(!P.first)P.first=new Set(r.apps.filter(function(a){return a.state==='open'}).map(function(a){return a.p}))}
 render()}
async function planDo(d,body,msg){await call('POST','/api/devices/'+d.id+'/plan',body);snack(msg);planUi=null;await load()}

function renderPlanPage(m,d){
 const P=planUi&&planUi.dev===d.id?planUi:null;
 if(P&&P.step==='see'){planSee(m,d,P);return}
 if(d.plan&&!P){m.append(planBlock(d));m.append(planRows(d));planChanges(m,d,true)}else if(canPlan())planPick(m,d);
 fold(m,'setup-more','Copy from another phone, or from a template',function(x){renderCloneCard(x,d);renderTemplateCard(x,d)})}

/** Step 1: which kind of phone. */
function planPick(m,d){
 if(planUi){const back=h('button',{type:'button',class:'btn tonal'},'‹ Home');back.onclick=function(){planUi=null;goHome();window.scrollTo(0,0)};m.append(h('div',{class:'row',style:'margin-bottom:14px'},back))}
 m.append(h('h2',{class:'planq'},'What kind of phone is it?'));
 const list=h('div',{class:'planpick'});
 for(const p of state.plans||[]){
  const on=!!d.plan&&d.plan.id===p.id;
  const b=h('button',{type:'button',class:on?'on':'','data-index':'Plan: '+p.name,'data-about':p.text+' '+(PLAN_FOR[p.id]||'')},h('span',{class:'avatar'},svgIcon(PLAN_ICON[p.id],'currentColor')),h('span',{class:'grow'},h('span',{class:'ct'},p.name),h('span',{class:'mute'},p.text)),h('span',{class:'mute'},on?'Now':'›'));
  b.onclick=function(){planOpen(d,'see',p.id)};list.append(b)}
 m.append(list,h('div',{class:'mute small planhint'},'You see everything it does before it changes anything.'));
}

/** One tap closes or opens a whole kind. list: [{id,name,n,closed}]; the ones this phone has none of are behind "More". */
function kindChips(list,more,onmore,tap,what){
 const box=h('div',{class:'kchips'}),rest=list.filter(function(k){return !k.n&&!k.show});
 for(const k of list){
  if(!k.n&&!k.show&&!more)continue;
  const at={type:'button',class:k.closed?'shut':'','aria-pressed':k.closed?'true':'false'};
  if(what!==false){at['data-index']=(what||'Close or open all: ')+k.name;at['data-about']=what?'One tap closes or opens them.':'Every app of this sort at once.'} // false: found as one setting, not each kind by itself
  const b=h('button',at,k.closed?svgIcon('lock','currentColor'):null,h('span',null,k.name),k.n?h('span',{class:'n'},String(k.n)):null);
  b.onclick=function(){tap(k)};box.append(b)}
 if(rest.length&&!more){const b=h('button',{type:'button',class:'more'},'More kinds');b.onclick=onmore;box.append(b)}
 return box}

/** Step 2: what it would do on this phone, app by app and why; every line can be changed. Nothing is saved until the button at the bottom. */
function planSee(m,d,P){
 const x=P.data,home=function(){planUi=null;goHome()};
 const back=h('button',{type:'button',class:'btn tonal'},P.keep?'‹ Back':'‹ Plans');
 back.onclick=function(){if(P.keep)return home();planUi={dev:d.id,step:'pick'};render();window.scrollTo(0,0)};
 m.append(h('div',{class:'row',style:'margin-bottom:12px'},back));
 if(!x){m.append(h('div',{class:'mute'},P.error||'Looking at the apps on this phone…'));return}
 const box=h('div',{class:'planpage'});m.append(box);
 box.append(h('h1',{class:'ptitle'},x.name),h('div',{class:'mute'},x.only?'Pick the apps they may use.':x.text));
 const where=function(a){return P.place[a.p]||a.state},count=function(s){return x.apps.filter(function(a){return a.state===s}).length};
 const nums=h('div',{class:'nums'}),num=function(v,t){nums.append(h('div',null,h('b',null,String(v)),h('span',null,t)))};
 num(count('open')+count('never'),'stay open');num(count('closed'),'close');if(count('decide'))num(count('decide'),'you decide');
 box.append(nums);
 if(P.error)box.append(h('div',{class:'card warnline'},P.error));
 if(!x.kindsKnown)box.append(h('div',{class:'card warnline'},'This phone is still looking up what kind of apps it has. More may close in a few minutes.'));

 // One app: its name, why, and a switch (on = they can use it). A tapped app stays where it is, so the list never jumps.
 const row=function(a){const sub=h('div',{class:'mute small'},a.why);
  return h('div',{class:'papp','data-find':(a.l+' '+a.p).toLowerCase()},appIconEl(a,40),h('div',{class:'grow'},h('div',{class:'ct'},a.l),sub),
   sw(a.state==='open',function(on){if(!(a.p in P.place))P.place[a.p]=a.state;P.apps[a.p]=on?'open':'close';a.state=on?'open':'closed';sub.textContent=on?'You opened it':'You closed it';planLook(d)}))};
 const part=function(title,help,list){if(!list.length)return;box.append(h('h2',{class:'planh'},title));if(help)box.append(h('div',{class:'mute small'},help));const c=h('div',{class:'papps'});for(const a of list)c.append(row(a));box.append(c)};
 const kinds=function(){
  box.append(h('h2',{class:'planh'},'Kinds of apps'),h('div',{class:'mute small',style:'margin:-4px 0 10px'},'Tap one to close or open it.'),kindChips(x.kinds,P.moreKinds,function(){P.moreKinds=true;render()},function(k){P.kinds[k.id]=k.closed?'open':'close';if(k.id==='ai'){delete P.sites.ai;for(const y of x.sites||[])if(y.id==='ai')y.closed=!k.closed}k.closed=!k.closed;P.place={};render();planLook(d)}));
  if(x.sites)box.append(h('h2',{class:'planh'},'Kinds of websites'),kindChips(x.sites.map(function(s){return {id:s.id,name:s.name,n:0,closed:s.closed}}),true,null,function(s){P.sites[s.id]=s.closed?'open':'close';for(const y of x.sites)if(y.id===s.id)y.closed=!y.closed;render();planLook(d)},'Websites: '))};

 if(x.only){
  const all=x.apps.filter(function(a){return a.state!=='never'}),first=P.first||new Set();
  all.sort(function(a,b){return (first.has(b.p)?1:0)-(first.has(a.p)?1:0)||a.l.localeCompare(b.l)});
  if(all.length>12){const q=h('input',{type:'text',placeholder:'Find an app',class:'planfind'});q.oninput=function(){const w=q.value.trim().toLowerCase();for(const e of box.querySelectorAll('.papp'))e.style.display=e.getAttribute('data-find').indexOf(w)>=0?'':'none'};box.append(q)}
  part('Apps','',all);kinds()
 }else{
  kinds();
  part('These close','',x.apps.filter(function(a){return where(a)==='closed'}));
  part('You decide','Closed until you turn them on.',x.apps.filter(function(a){return where(a)==='decide'}));
  const stay=x.apps.filter(function(a){return where(a)==='open'});
  if(stay.length)fold(box,'plan-stay','These stay open ('+stay.length+')',function(f){const c=h('div',{class:'papps'});for(const a of stay)c.append(row(a));f.append(c)})}
 if(x.noInternet)box.append(h('div',{class:'mute small planhint'},'An app you open here gets internet. Nothing else does.'));
 if(x.also.length)fold(box,'plan-also','Also changes ('+x.also.length+')',function(f){for(const t of x.also)f.append(h('div',{class:'also'},t))});
 const never=x.apps.filter(function(a){return a.state==='never'}).map(function(a){return a.l});
 if(never.length){const top=['Phone','Messages','Clock','Camera'].filter(function(t){return never.indexOf(t)>=0});for(const t of never)if(top.length<4&&top.indexOf(t)<0)top.push(t);
  box.append(h('div',{class:'mute small planhint'},'Never touched: '+top.join(', ')+(never.length>top.length?' and '+(never.length-top.length)+' more':'')+'.'))}
 box.append(h('h2',{class:'planh'},'A closed app'));
 const seg=h('div',{class:'seg'});
 for(const o of [['hide','Disappears'],['page','Stays, and shows our block page']]){const b=h('button',{type:'button',class:x.look===o[0]?'on':''},o[1]);b.onclick=function(){P.look=o[0];x.look=o[0];render();planLook(d)};seg.append(b)}
 box.append(seg);
 if(x.own&&!P.keep&&!x.only)box.append(h('div',{class:'papps'},simpleSwitch('Start clean','You set '+x.own+(x.own===1?' app':' apps')+' yourself before. Off: that stays.',P.reset,function(on){P.reset=on;P.place={};planLook(d)})));
 box.append(h('div',{class:'planbar'},btn(P.keep?'Save':'Use this plan','',function(){return planDo(d,planAsk(P),(P.keep?'Saved':x.name+' is on')+'. The phone picks it up '+pickup()+'.').then(goHome)}),btn('Cancel','tonal',home)))}

/** The blue block at the top of a phone that has a plan. */
function planBlock(d){
 const p=d.plan,n=p.changes.length+p.more,box=h('div',{class:'plan'});
 box.append(h('div',{class:'pk'},'Plan'),h('div',{class:'pn'},p.name));
 const r=h('div',{class:'row'});
 if(n){const b=h('button',{type:'button'},n===1?'1 change by you':n+' changes by you');b.onclick=function(){open['plan-changes']=!open['plan-changes'];render()};r.append(b)}
 if(canPlan()){const b=h('button',{type:'button'},'Change plan');b.onclick=function(){planOpen(d,'pick')};r.append(b)}
 box.append(r);return box}
/** The lines whose switch was tapped here: they stay in the list, in their new place, until this page is left. {phone: {key: {text, back}}} */
let planFlips={};
/** "24Six: closed" -> ['24Six', 'closed'], and whether that is something a switch can say. */
function changeParts(t){const i=String(t).lastIndexOf(': '),w=i<0?'':t.slice(i+2);return {name:i<0?t:t.slice(0,i),word:w,on:w==='open'||w==='on',sw:/^(open|closed|on|off)$/.test(w)}}
/** One change, with a switch: on = open (or on). The name of an app opens everything about it. */
function changeRow(d,x,mine){
 const p=changeParts(x.text),kind=x.k.slice(0,x.k.indexOf(':')),id=x.k.slice(x.k.indexOf(':')+1),app=kind==='app'?(d.packages||[]).find(function(a){return a.p===id}):null;
 const flip=async function(on){
  const flips=planFlips[d.id]=planFlips[d.id]||{},had=flips[x.k],before=JSON.parse(JSON.stringify(d.config)),words=p.word==='on'||p.word==='off'?['on','off']:['open','closed'];
  flips[x.k]={text:p.name+': '+(on?words[0]:words[1]),at:had?had.at:Date.now()};
  const msg=flips[x.k].text+'. The phone picks it up '+pickup()+'.',part={app:'apps',kind:'kinds',site:'sites'}[kind];
  try{
   if(part){const b={id:d.plan.id,keep:true,look:d.plan.look};b[part]={};b[part][id]=on?'open':'close';await planDo(d,b,msg)}
   else if(had&&had.back){await call('PUT','/api/devices/'+d.id+'/config',{__mergePatch:had.back});snack(msg);await load()}
   else await planDo(d,{undo:x.k},msg);
   const now=devices.find(function(y){return y.id===d.id});if(now)flips[x.k].back=mergePatch(now.config,before)}
  catch(e){if(had)flips[x.k]=had;else delete flips[x.k];snack(e.message,1);render()}};
 const name=h(app?'button':'div',app?{type:'button',class:'grow plain'}:{class:'grow'},h('div',{class:'ct'},p.name),h('div',{class:'mute small'},p.sw?(app?(p.on?'Open':'Closed')+' · tap for times and limits':p.on?(p.word==='on'?'On':'Open'):p.word==='off'?'Off':'Closed'):p.word));
 if(app)name.onclick=function(){appSel=id;sheetTop=0;render()};
 return h('div',{class:'papp'},app?appIconEl(app,40):null,name,!mine?null:p.sw?sw(p.on,flip):btn('As in the plan','tonal',function(){return planDo(d,{undo:x.k},'Back to the plan. The phone picks it up '+pickup()+'.')}))}
/** What the parent changed since. always: also when there is nothing (the plan's own page). */
function planChanges(m,d,always){
 const p=d.plan,mine=canPlan();if(!always&&!open['plan-changes'])return;
 const c=h('div',{class:'papps'});
 const flips=planFlips[d.id]||{},list=p.changes.slice();
 for(const k of Object.keys(flips))if(!list.some(function(x){return x.k===k}))list.push({k:k,text:flips[k].text});
 list.sort(function(a,b){return changeParts(a.text).name.localeCompare(changeParts(b.text).name)});
 for(const x of list)c.append(changeRow(d,x,mine));
 const sel=appSel&&(d.packages||[]).find(function(x){return x.p===appSel});
 if(sel)m.append(appSheet(appDetailCard(d,sel,async function(msg){try{await saveConfigFor(d,msg)}catch(e){snack(e.message,1)}render()}),function(){appSel=null;sheetTop=0;render()}));
 if(list.length)m.append(h('h2',{class:'planh'},'Changes by you'),c);
 const r=h('div',{class:'row',style:'margin:12px 0'});
 if(mine&&p.changes.length>1)r.append(btn('Back to the plan as it was','tonal',function(){if(!confirm('Take back all your changes to this plan?'))return;planFlips[d.id]={};return planDo(d,{undo:'all'},'Back to the plan as it was. The phone picks it up '+pickup()+'.')}));
 if(mine&&always)r.append(btn('Stop using a plan','tonal',function(){if(!confirm('Stop using a plan? Every setting stays as it is now. You change them one by one from then on.'))return;return planDo(d,{stop:true},'No plan any more. Everything stays as it was.')}));
 if(r.children.length)m.append(r)}
/** The short page under the block: one line for each thing that is changed often. */
function planRows(d){
 const c=d.config,p=d.plan,st=c.screenTime||{},list=h('div',{class:'ctls planrows'});
 const yt=ytSays(c);
 const row=function(perm,title,text,go){if(perm&&!can(perm))return;const b=h('button',{type:'button',class:'ctl'},h('span',{class:'grow'},h('span',{class:'ct'},title),h('span',{class:'mute'},text)),h('span',{class:'mute'},'›'));b.onclick=function(){go();window.scrollTo(0,0)};list.append(b)};
 row(canPlan()?'':'apps','Apps',p.open+' open, '+p.closed+' closed'+(p.decide?', '+p.decide+' waiting for you':''),function(){goOrSimple('apps','apps')});
 if(can('apps')){const s=simpleSwitch('New apps wait for my OK','',!!c.approveNew,async function(on){c.approveNew=on;try{await saveConfigFor(d,on?'New apps will wait for you.':'New apps open by themselves.')}catch(e){snack(e.message,1)}load()});s.className='setting inlist';list.append(s)}
 if(c.browserFilter!=='off')row('browser','Websites',c.browserFilter==='custom'?((c.filterKinds||[]).length===1?(c.filterKinds[0]==='adult'?'Only adult sites are closed':'1 kind closed'):(c.filterKinds||[]).length+' kinds closed'):c.browserFilter==='strict'?'Strict filter':'Medium filter',function(){goTo('browser','main')});
 if(can('apps')){const off=askNow(d);row('apps','Asking',c.blockAppeal===false?'They can’t ask for anything':off.apps.length+(off.apps.length===1?' kind of app':' kinds of apps')+(off.sites.indexOf('*')>=0?' and every website':off.sites.length?' and '+off.sites.length+' kinds of websites':'')+' can’t be asked for',function(){goTo('apps','blocking')})}
 row('time','Screen time',st.dailyLimit?fmtMin(st.dailyLimit)+' a day':'No limit',function(){goTo('time','limits')});
 row('time','Bedtime',st.bedtime?bedText(st.bedtime):'Not set',function(){goTo('time','hours')});
 row('youtube','YouTube',yt,function(){goTo('youtube','yt')});
 return list}
/** Top of a phone's home, in both looks: the plan with its short page, or one line to choose one. */
function planHome(m,d){
 if(d.plan){const box=h('div',{class:'planhome'});box.append(planBlock(d));planChanges(box,d,false);box.append(planRows(d));m.append(box);return}
 if(!canPlan())return;
 const b=h('button',{type:'button',class:'ctl'},h('span',{class:'avatar'},svgIcon('shield','currentColor')),h('span',{class:'grow'},h('span',{class:'ct'},'Choose a plan'),h('span',{class:'mute'},'One choice sets the whole phone')),h('span',{class:'mute'},'›'));
 b.onclick=function(){planOpen(d,'pick')};m.append(h('div',{class:'ctls planrows'},b))}

/* ---------- what can be asked for ---------- */
/** What can't be asked for on this phone now: {apps: [kinds], sites: [kinds, or '*' for every website]}. */
function askNow(dv){const own=dv.config.askOff||{},base=dv.noAskByPlan||{apps:[],sites:[]};return {apps:own.apps||base.apps,sites:own.sites||base.sites}}
let askMore=false;
function renderAskRules(m,dv){
 const c=dv.config,on=c.blockAppeal!==false,now=askNow(dv),all=state.appKinds||[],sites=state.siteKinds||[];
 const save=async function(msg){try{await saveConfigFor(dv,msg)}catch(e){snack(e.message,1)}load()};
 const card=h('div',{class:'card'},h('h2',null,'What they can ask for'),
  simpleSwitch('Tell them when an app is blocked','A notification: “TikTok is blocked. Tap here to ask for it.”',c.blockNotes!==false,function(v){c.blockNotes=v;save(v?'The phone tells them when an app is blocked.':'No notification when an app is blocked.')}),
  simpleSwitch('They can ask you to open things','Off: the block page has no “Ask” button, for any app or website.',on,function(v){c.blockAppeal=v;save(v?'They can ask again, except for what you closed to asking.':'They can’t ask for closed apps and websites any more.')}));
 if(on){
  const n={};for(const a of dv.packages||[])if(a.kind)n[a.kind]=(n[a.kind]||0)+1;
  const flip=function(part,id,name,off){const own=Object.assign({},c.askOff||{}),list=(part==='apps'?now.apps:now.sites.filter(function(k){return k!=='*'})).slice();
   own[part]=off?list.filter(function(k){return k!==id}):id==='*'?['*']:list.concat([id]);c.askOff=own;
   save(name+(off?': they can ask for it.':': can’t be asked for.')+' Phones pick it up '+pickup()+'.')};
  card.append(h('div',{style:'font-weight:600;margin-top:14px'},'Can’t be asked for'),h('div',{class:'mute',style:'margin:2px 0 12px'},'These show the block page with no way to ask. Tap a kind to change it.'),
   h('div',{class:'mute small',style:'margin-bottom:8px'},'Apps'),
   kindChips(all.map(function(k){const off=now.apps.indexOf(k[0])>=0;return {id:k[0],name:k[1],n:n[k[0]]||0,show:off,closed:off}}),askMore,function(){askMore=true;render()},function(k){flip('apps',k.id,k.name,k.closed)},false));
  const every=now.sites.indexOf('*')>=0;
  card.append(h('div',{class:'mute small',style:'margin:16px 0 8px'},'Websites'),
   kindChips([{id:'*',name:'Every website',n:0,closed:every}].concat(every?[]:sites.map(function(k){return {id:k[0],name:k[1],n:0,closed:now.sites.indexOf(k[0])>=0}})),true,null,function(k){flip('sites',k.id,k.id==='*'?'Websites':k.name+' websites',k.closed)},false));
  if(c.askOff)card.append(h('div',{class:'row',style:'margin-top:16px'},btn(dv.plan?'Back to the plan':'Back to the usual','tonal',function(){c.askOff=null;return save('As '+(dv.plan?'the plan has it':'usual')+' again.')})));
 }
 m.append(card)}

/* ---------- whole kinds of apps, on the Apps page (with a plan or without) ---------- */
let kindsMore=false;
const GAMBLING_TOO='Gambling is closed as long as Games are. Open Games first, then close Gambling by itself.';
function renderAppGroups(m,dv){
 const c=dv.config,all=state.appKinds||[],shut=new Set(c.blockAppGroups||[]),groups=state.appGroups||{},here={};if(!all.length)return;
 for(const k of all){const g=!dv.plan&&groups[k[0]]; // without a plan, the five oldest kinds go by their list of names and by what the app tells Android
  here[k[0]]=(dv.packages||[]).filter(function(p){return g?g.packages.includes(p.p)||(g.categories||[]).includes(p.c):p.kind===k[0]}).map(function(p){return p.l||p.p})}
 const card=h('div',{class:'card'},h('h2',null,'Kinds of apps'),h('div',{class:'mute',style:'margin-bottom:12px'},'Tap a kind to close or open it. An app you allowed yourself stays open.'));
 card.append(kindChips(all.map(function(k){return {id:k[0],name:k[1],n:here[k[0]].length,closed:shut.has(k[0])||k[0]==='gambling'&&shut.has('games')}}),kindsMore,function(){kindsMore=true;render()},async function(k){
  if(k.id==='gambling'&&shut.has('games')){snack(GAMBLING_TOO,1);return}
  if(k.closed)shut.delete(k.id);else shut.add(k.id);
  c.blockAppGroups=all.map(function(y){return y[0]}).filter(function(y){return shut.has(y)});
  const also=k.id==='ai'?aiSitesToo(c,!k.closed):'';
  try{await saveConfigFor(dv,k.name+(k.closed?': open again.':' closed'+(here[k.id].length?': '+here[k.id].slice(0,6).join(', ')+(here[k.id].length>6?' and more':''):'')+'.')+also+' The phone picks it up '+pickup()+'.')}catch(e){snack(e.message,1)}load()}));
 m.append(card)}
`;
