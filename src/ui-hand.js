// Everything by hand: the buttons for right now as ordinary lines, one website opened or blocked, and things planned for later. Part of the dashboard
// page (see ui.js, which puts the parts together). Plain page script and CSS: no imports here.
export const UI_HAND = String.raw`
/* ---------- do it now ---------- */
/**
 * What can be done with a phone right now. home: on its first page; the others only on the "Do it now" page. on: it is running, the button ends it.
 * about: one line; words: other names somebody may search for; b: the word on the button of its line.
 */
function quickActions(d){
 const c=d.config||{},now=Date.now(),out=[],phone=!d.isWindows&&!d.isBrowser;
 const save=async function(msg){try{await saveConfigFor(d,msg)}catch(e){snack(e.message,1)}render()};
 const send=async function(label,type,args){await call('POST','/api/devices/'+d.id+'/command',{type:type,args:args||{}});snack(label+' The phone does it '+pickupNext()+'.');load()};
 const add=function(perm,x){if(can(perm))out.push(x)};
 // ---- time ----
 add('time',{id:'more',home:1,n:'Give more time',about:'Extra minutes for today, on top of every limit.',words:'extra screen time bonus minutes',b:'Give',run:async function(){
  const v=await ask('Give more screen time',[{key:'minutes',label:'How much',options:[['15','15 minutes'],['30','30 minutes'],['60','1 hour'],['120','2 hours']],value:'15'}],'Give time','Added to today, on top of the daily limit and the limits on single apps and sites. It starts at the phone\'s next check-in.');
  if(!v)return;await send('Extra time is on its way.','addTime',{minutes:Number(v.minutes)})}});
 if(phone&&extraLeft(d))add('time',{id:'endextra',home:1,on:1,n:'End the extra time',about:'Until '+hl(extraLeft(d))+'.',b:'End it',run:function(){return send('The extra time ends.','endTime')}});
 if(phone&&onlyToday(d))add('time',{id:'todayback',home:1,on:1,n:'Today back to normal',about:'Only today: '+(onlyToday(d).limit?fmtMin(onlyToday(d).limit):'no limit')+'.',b:'Back to normal',run:async function(){c.screenTime.today=null;await save('Today has the usual limit again.')}});
 if(phone)add('time',{id:'today',home:1,n:onlyToday(d)?'Change today':'Different limit today',about:'More or less time, only today. Tomorrow is as usual.',words:'only today daily limit',b:'Set',run:async function(){
  const L=limitNow(d);
  const v=await ask('Only today',[{key:'limit',label:'Screen time today',options:[['0','No limit'],['15','15 minutes'],['30','30 minutes'],['60','1 hour'],['90','1 hour 30 minutes'],['120','2 hours'],['180','3 hours'],['240','4 hours'],['300','5 hours'],['360','6 hours']],value:['0','15','30','60','90','120','180','240','300','360'].includes(String(L))?String(L):'60'}],'Save','For the whole day, more or less than usual. Tomorrow the usual limit is back by itself. Bedtime stays.');
  if(!v)return;c.screenTime=c.screenTime||{};c.screenTime.today={day:phoneDay(d).day,limit:Number(v.limit)};
  await save(Number(v.limit)?'Today: '+fmtMin(Number(v.limit))+'.':'No limit today.')}});
 // ---- apps ----
 const resting=(d.packages||[]).filter(function(a){return pausedUntil(d,a.p)});
 if(phone)add('apps',{id:'pause',home:1,n:'Pause an app',about:'It closes now and opens again by itself.',words:'stop close an app for a few minutes break',b:'Pause',run:async function(){
  const used={};for(const u of ((todayUse(d)||{}).apps||[]))used[u.p]=u.m||0;
  const list=(d.packages||[]).filter(function(a){const m=((c.apps||{})[a.p]||{}).mode;return !a.prot&&a.p!=='com.familymdm.agent'&&m!=='block'&&m!=='broken'&&!pausedUntil(d,a.p)}).sort(function(x,y){return (used[y.p]||0)-(used[x.p]||0)||String(x.l||x.p).localeCompare(String(y.l||y.p))});
  if(!list.length){snack('There is no app to pause.');return}
  const v=await ask('Pause an app',[{key:'app',label:'Which app',options:list.map(function(a){return [a.p,(a.l||a.p)+(used[a.p]?' · '+fmtMin(used[a.p])+' today':'')]})},{key:'minutes',label:'For how long',options:[['5','5 minutes'],['10','10 minutes'],['15','15 minutes'],['30','30 minutes'],['60','1 hour']],value:'10',maxMinutes:1440}],'Pause','It closes right away, also when it is open. The phone shows a page that counts down, and the app opens again by itself.');
  if(!v)return;await pauseApps(d,[list.find(function(a){return a.p===v.app})],Math.min(1440,Number(v.minutes)))}});
 if(resting.length)add('apps',{id:'unpause',home:1,on:1,n:resting.length===1?'Open '+(resting[0].l||resting[0].p)+' again':'End all pauses',about:resting.map(function(a){return (a.l||a.p)+' is paused until '+hl(pausedUntil(d,a.p))}).join(', ')+'.',b:'Open',run:function(){return pauseApps(d,resting,0)}});
 // ---- internet and filter ----
 const off=(c.internetOffUntil||0)>now,paused=(c.pauseUntil||0)>now,alloff=(c.restrictionsOffUntil||0)>now;
 add('internet',{id:'net',home:1,on:off,n:off?'Internet back on':'Internet off',about:off?'Internet off until '+hl(c.internetOffUntil)+'.':'No app can go online for a while. Calls and texts still work.',words:'no internet wifi data cut off offline',b:off?'Turn on':'Turn off',run:async function(){
  if(off){c.internetOffUntil=0;await save('The internet comes back on at the next check-in.');return}
  const v=await ask('Turn the internet off',[{key:'minutes',label:'For how long',options:[['15','15 minutes'],['30','30 minutes'],['60','1 hour'],['120','2 hours'],['240','4 hours'],['1440','Until tomorrow']],value:'60'}],'Turn off','No app can use the internet for a while. Calls and texts still work, and apps under "Internet only for chosen apps" keep theirs. It comes back by itself.');
  if(!v)return;c.internetOffUntil=Date.now()+Number(v.minutes)*60000;await save('Internet off until '+hl(c.internetOffUntil)+'.')}});
 // ---- talk to whoever has the phone, or find it ----
 add('device',{id:'ring',home:1,n:'Make it ring',about:'Rings loud for a minute, also when it is on silent.',words:'ringer ringtone find my phone lost phone sound alarm beep',b:'Ring',run:function(){return send('It is going to ring.','ring',{})}});
 add('device',{id:'say',home:1,n:'Send a message',about:'Comes up on the phone over whatever is open, with a box to answer.',words:'text popup notification tell them',b:'Write',run:async function(){
  const v=await ask('Send a message to this phone',[{key:'text',label:'Message',placeholder:'Dinner is ready. Come home.',max:300}],'Send','It comes up on the phone at once, over whatever is open, with a box to answer. The answer shows under Messages.');
  if(!v||!String(v.text||'').trim())return;await send('The message is on its way.','message',{text:String(v.text).trim()})}});
 if(phone){
  const held=lockedNow(d);
  if(held)add('device',{id:'endlock',home:1,on:1,n:'End timed lock',about:'The phone is locked for a while.',b:'Unlock',run:function(){return send('The lock ends.','unlock',{})}});
  add('device',{id:'lock',home:1,n:'Lock the screen',about:'Just the screen, or nothing opens until the time is up.',words:'lock phone now freeze shut off',b:'Lock',run:async function(){
   const v=await ask('Lock this phone',[{key:'minutes',label:'How long',options:[['0','Just lock the screen'],['5','5 minutes'],['15','15 minutes'],['30','30 minutes'],['60','1 hour'],['120','2 hours'],['240','4 hours'],['480','8 hours']]},
    {key:'message',label:'Message shown on the phone (optional)',placeholder:'e.g. Back at 3 PM. Call me if urgent.',max:140}],'Lock','A timed lock shows your message and a countdown, and nothing else opens until time is up (or you unlock it). Emergency calls stay available.');
   if(!v)return;await send('It is going to lock.','lock',{minutes:parseInt(v.minutes,10),message:v.message})}});
  add('device',{id:'find',home:1,n:'Find the phone',about:'Where it is right now, on a map.',words:'location where is it gps lost map',b:'Find',run:async function(){await send('Asked where it is.','locate',{});goTo('device','location')}})}
 // ---- let go for a while ----
 add('internet',{id:'web',home:1,on:paused,n:paused?'Web filter back on':'Pause web filter',about:paused?'Web filter paused until '+hl(c.pauseUntil)+'.':'Every site opens for a while. Blocked apps stay blocked.',words:'filter off disable unblock all websites',b:paused?'Turn on':'Pause',run:async function(){
  if(paused){c.pauseUntil=0;await save('The web filter comes back on at the next check-in.');return}
  const v=await ask('Pause the web filter',[{key:'minutes',label:'For how long',options:[['15','15 minutes'],['60','1 hour'],['180','3 hours'],['1440','1 day'],['4320','3 days'],['10080','1 week'],['20160','2 weeks'],['43200','30 days']],value:'60',maxMinutes:43200}],'Pause','Every site opens for a while: blocked sites, kinds of site, blocked words, SafeSearch and YouTube Restricted Mode stand down. Blocked apps stay blocked. It comes back by itself, even if the phone is offline.');
  if(!v)return;c.pauseUntil=Date.now()+Number(v.minutes)*60000;await save('Paused until '+hl(c.pauseUntil)+'.')}});
 add('time',{id:'alloff',home:1,on:alloff,n:alloff?'Turn everything back on':'All restrictions off',about:alloff?'ALL restrictions are off until '+hl(c.restrictionsOffUntil)+'.':'Every rule stands down for a while and comes back by itself.',words:'disable everything unlock open phone free',b:alloff?'Turn on':'Turn off',run:async function(){
  if(alloff){c.restrictionsOffUntil=0;await save('Restrictions come back on at the phone\'s next check-in.');return}
  const v=await ask('Turn off ALL restrictions',[{key:'minutes',label:'For how long',options:[['15','15 minutes'],['30','30 minutes'],['60','1 hour'],['120','2 hours'],['240','4 hours'],['480','8 hours'],['1440','1 day'],['4320','3 days'],['10080','1 week'],['20160','2 weeks'],['43200','30 days']],value:'60',maxMinutes:43200}],'Turn off','The website filter, blocked apps, screen time and bedtime, blocked screens, YouTube limits and internet cut-offs all stand down. The phone stays managed and keeps reporting. Everything comes back by itself when the time is up, even with no internet.');
  if(!v)return;c.restrictionsOffUntil=Date.now()+Number(v.minutes)*60000;c.restrictionsOffSince=Date.now();await save('All restrictions off until '+hl(c.restrictionsOffUntil)+'.')}});
 if(!phone)return out;
 // ---- only on the page itself ----
 const open=storeOpen(d);
 add('apps',{id:'store',on:open,n:open?'Close the Play Store':'Open the Play Store',about:open?'It is open right now.':'For a while, then it closes again by itself.',words:'google play install apps',b:open?'Close':'Open',run:async function(){
  if(open)return send('The Play Store closes.','closeStore');
  const v=await ask('Open the Play Store',[{key:'minutes',label:'For how long',options:[['15','15 minutes'],['60','1 hour'],['120','2 hours'],['0','Until I close it']],value:'15'}],'Open');if(!v)return;await send('The Play Store opens.','openStore',{minutes:Number(v.minutes)})}});
 add('safety',{id:'shot',n:'Take a screenshot',about:'A picture of what is on the screen now.',words:'see screen spy watch picture',b:'Take',run:async function(){await send('Asked for a picture.','screenshot',{});goTo('safety','screenshots')}});
 add('device',{id:'sync',n:'Check in now',about:'The phone gets every change right away.',words:'sync refresh update settings apply',b:'Check in',run:function(){return send('Asked to check in.','sync',{})}});
 add('device',{id:'agent',n:'Update LockGuard',about:'Puts the newest LockGuard on the phone.',words:'new version upgrade app',b:'Update',run:function(){return send('The update starts.','updateAgent',{})}});
 add('device',{id:'boot',n:'Restart the phone',about:'It turns off and on again.',words:'reboot power off turn off',b:'Restart',run:async function(){if(!confirm('Restart '+d.name+' now?'))return;await send('It is going to restart.','reboot',{})}});
 return out}
/** The "Do it now" page: every one of them as an ordinary line with its own button. */
function renderActions(m,d){
 const card=h('div',{class:'card acts'});
 for(const a of quickActions(d))card.append(h('div',{class:'setting nowrap'+(a.on?' running':''),'data-index':a.n,'data-about':a.about+(a.words?' Also: '+a.words+'.':'')},h('div',{class:'grow'},h('div',{style:'font-weight:500'},a.n),h('div',{class:'mute'},a.about)),btn(a.b,a.on?'':'tonal',a.run)));
 m.append(card)}
/** The everyday ones as buttons: on the first page of a phone, in every look. */
function renderRightNow(col,d,few){
 const card=h('div',{class:'card quick'},h('h2',null,'Right now')),row=h('div',{class:'row nowgrid',style:'margin-top:8px'}),all=quickActions(d).filter(function(a){return a.home&&(few||['lock','find','endlock'].indexOf(a.id)<0)});
 const on=all.filter(function(a){return a.on});for(const a of on.concat(all.filter(function(a){return !a.on})))row.append(btn(a.n,a.on?'':'tonal',a.run));
 card.append(row);for(const a of on)card.append(h('div',{class:'mute small',style:'margin-top:8px;font-weight:500'},a.about));
 col.append(card)}
/** Websites load faster with the lighter filter. */
function renderFaster(m,d){
 if(d.isWindows||d.isBrowser)return;const c=d.config;
 m.append(h('div',{class:'card'},simpleSwitch('Faster internet (lighter filter)','Only site names go through the phone\'s filter; the rest goes straight out, so apps are not slowed down. Blocked sites stay blocked.',!!c.filterFast,async function(v){c.filterFast=v;try{await saveConfigFor(d,v?'Faster internet is on.':'The full filter is back.')}catch(e){snack(e.message,1)}render()})))}

/* ---------- one website ---------- */
const siteHost=function(x){return String(x&&x.host||x||'').toLowerCase().replace(/^www\./,'')};
/** What this phone does with a website you typed: 'block', 'allow', 'hours' or ''. */
function siteRule(c,host){
 const under=function(x){x=siteHost(x);return x&&(host===x||host.slice(-x.length-1)==='.'+x)};
 if((c.dnsBlocklist||[]).some(under))return 'block';
 if(Object.values(c.sites||{}).some(function(s){return s&&s.type==='domain'&&under(s.host||hostOfUrl(s.url||''))})||(c.dnsAllowlist||[]).some(under))return 'allow';
 return (c.siteSchedules||[]).some(under)?'hours':''}
/** Takes a website off every list of its own. */
function siteForget(c,host){
 const not=function(x){return siteHost(x)!==host};
 for(const k of ['dnsBlocklist','dnsAllowlist','dnsAllowTimed'])if(Array.isArray(c[k]))c[k]=c[k].filter(not);
 for(const k of Object.keys(c.sites||{})){const s=c.sites[k];if(s&&s.type!=='youtube'&&siteHost(s.host||hostOfUrl(s.url||''))===host)delete c.sites[k]}}
/** Type a website, then open or block it. */
function renderOneSite(m,d){
 if(d.isWindows||d.isBrowser)return;
 const c=d.config,card=h('div',{class:'card'},h('h2',null,'Open or block one website'),h('div',{class:'mute',style:'margin-bottom:10px'},'The whole site, in every browser and app.'));
 const inp=h('input',{type:'text',placeholder:'example.com',autocapitalize:'none',autocomplete:'off',style:'width:100%','aria-label':'Website'}),says=h('div',{class:'mute small',style:'margin-top:8px',role:'status'});
 const host=function(){const v=inp.value.trim().replace(/\s+/g,'');if(!v)return '';const x=siteHost(hostOfUrl(v));return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(x)?x:''};
 const paint=function(){const x=host(),r=x?siteRule(c,x):'';says.textContent=!x?'':r==='block'?x+' is blocked by you.':r==='allow'?x+' is allowed by you.':r==='hours'?x+' has set hours.':x+' has no rule of its own: the filter decides.'};
 const go=function(block){return async function(){
  const x=host();if(!x){snack('Type a website, like example.com.',1);inp.focus();return}
  if(/(^|\.)(youtube\.com|youtu\.be)$/.test(x)){snack('YouTube has its own page: choose there what plays.',1);goTo('youtube','yt');return}
  siteForget(c,x);if(!block){allowFor='always';await addSite(d,{type:'domain',url:x,label:x});render();return}
  c.dnsBlocklist=(c.dnsBlocklist||[]).concat([x]);try{await saveConfigFor(d,x+' is blocked. Phones pick it up '+pickup()+'.')}catch(e){snack(e.message,1)}render()}};
 inp.oninput=paint;
 card.append(inp,h('div',{class:'two',style:'margin-top:10px'},btn('Open it','tonal',go(false)),btn('Block it','',go(true))),says);m.append(card)}
/** The websites that were blocked one by one. */
function renderBlockedSites(m,d){
 if(d.isWindows||d.isBrowser)return;
 const c=d.config,list=(c.dnsBlocklist||[]).map(siteHost).filter(Boolean).sort();
 const card=h('div',{class:'card'},h('h2',null,'Sites I blocked ('+list.length+')'),h('div',{class:'mute'},'Closed in every browser and every app on this phone, whatever the filter says.'));
 if(!list.length)card.append(h('div',{class:'mute',style:'margin-top:10px'},'None yet. Type one above and press Block it.'));
 for(const x of list)card.append(h('div',{class:'setting nowrap'},h('div',{class:'grow',style:'font-weight:500;overflow-wrap:anywhere'},x),btn('Unblock','outline',async function(){siteForget(c,x);try{await saveConfigFor(d,x+' is not blocked any more.')}catch(e){snack(e.message,1)}render()})));
 m.append(card)}

/* ---------- planned for later ---------- */
/** What can be planned: [id, name, what it asks, how it is stored]. The phone runs them by itself (Plans.java), the same as the ones Abe makes. */
const PLAN_DO=[['block','Close an app','app'],['allow','Open an app','app'],['appnet','No internet for an app','app'],['net','No internet at all',''],['lock','Lock the phone',''],['time','Give extra screen time',''],['store','Open the Play Store',''],['gray','Black and white screen',''],['nopics','No pictures on web pages','']];
let planDraft=null;
function planMade(d,P,label){
 const t=function(s){const p=s.split(':');return Number(p[0])*60+Number(p[1])},mins=(t(P.to)-t(P.from)+1440)%1440||1440,secs=mins*60,a=(d.packages||[]).find(function(x){return x.p===P.app})||{},name=a.l||P.app;
 const when=P.once?{date:P.date}:{days:P.days.slice().sort()},base=Object.assign({id:Math.random().toString(36).slice(2,10),on:true,at:P.from},when),set=function(x){return {type:'setting',seconds:secs,set:x}};
 const what={block:function(){return set({apps:{[P.app]:{mode:'broken',label:name}}})},allow:function(){return {type:'allowApp',seconds:secs,pkg:P.app}},appnet:function(){return set({noInternetApps:[P.app]})},net:function(){return set({internetOff:true})},
  lock:function(){return {type:'lock',seconds:secs,message:''}},time:function(){return {type:'addTime',minutes:P.minutes}},store:function(){return {type:'openStore',seconds:secs}},gray:function(){return set({grayscale:true})},nopics:function(){return set({blockImages:true})}}[P.what]();
 const does={block:name+' closed',allow:name+' open',appnet:'No internet for '+name,net:'No internet',lock:'Phone locked',time:fmtMin(P.minutes)+' extra screen time',store:'Play Store open',gray:'Black and white screen',nopics:'No pictures on web pages'}[P.what];
 const day=P.once?'on '+new Date(P.date+'T12:00:00').toLocaleDateString([],{weekday:'long',month:'short',day:'numeric'}):P.days.length===7?'every day':'every '+P.days.slice().sort().map(function(i){return NIGHTS[i]}).join(', ');
 return Object.assign(base,what,{label:does+', '+day+(P.what==='time'?' at '+clock12(P.from):' '+clock12(P.from)+' to '+clock12(P.to))})}
function renderPlanner(m,d){
 if(d.isWindows||d.isBrowser)return;
 const c=d.config,list=c.plans||[],save=async function(msg){try{await saveConfigFor(d,msg)}catch(e){snack(e.message,1);await load()}render()};
 const card=h('div',{class:'card'},h('h2',null,'Planned ahead'),h('div',{class:'mute'},'Something that happens by itself, once or every week. Afterwards everything is as it was.'));
 for(const p of list)card.append(h('div',{class:'setting nowrap'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},p.label||p.type)),btn('Cancel','outline',function(){c.plans=(c.plans||[]).filter(function(x){return x.id!==p.id});return save('Cancelled.')})));
 if(!list.length)card.append(h('div',{class:'mute',style:'margin-top:10px'},'Nothing is planned.'));
 const P=planDraft&&planDraft.dev===d.id?planDraft:null;
 if(!P){card.append(h('div',{class:'row',style:'margin-top:12px'},btn('+ Plan something','',function(){
  if(list.length>=40){snack('40 is the most. Cancel one first.',1);return}
  planDraft={dev:d.id,what:'block',app:'',once:false,days:[0,1,2,3,4,5,6],date:phoneDay(d).day,from:'15:00',to:'18:00',minutes:30};render()})));m.append(card);return}
 const box=h('div',{class:'planform'}),field=function(t,el){return h('label',{class:'field'},h('span',{class:'mute small'},t),el)};
 const what=h('select',null);for(const o of PLAN_DO)what.append(new Option(o[1],o[0]));what.value=P.what;what.onchange=function(){P.what=what.value;render()};box.append(field('What should happen?',what));
 if(PLAN_DO.find(function(o){return o[0]===P.what})[2]==='app'){
  const app=h('select',null,new Option('Choose an app…',''));for(const a of simpleApps(d).slice().sort(function(x,y){return (x.l||x.p).localeCompare(y.l||y.p)}))app.append(new Option(a.l||a.p,a.p));app.value=P.app;app.onchange=function(){P.app=app.value};box.append(field('Which app?',app))}
 if(P.what==='time')box.append(h('div',{class:'field'},h('span',{class:'mute small'},'How much?'),timeSelect([[15,'15 minutes'],[30,'30 minutes'],[60,'1 hour'],[120,'2 hours']],P.minutes,function(n){P.minutes=n||30},1440)));
 const seg=h('div',{class:'seg'});for(const o of [[false,'Every week'],[true,'One time']]){const b=h('button',{type:'button',class:P.once===o[0]?'on':''},o[1]);b.onclick=function(){P.once=o[0];render()};seg.append(b)}box.append(seg);
 if(P.once){const day=h('input',{type:'date',value:P.date,min:phoneDay(d).day});day.onchange=function(){P.date=day.value};box.append(field('Which day?',day))}
 else{const days=h('div',{class:'days'});['Su','Mo','Tu','We','Th','Fr','Sa'].forEach(function(t,i){const b=h('button',{type:'button',class:P.days.indexOf(i)>=0?'on':'','aria-label':NIGHTS[i]},t);b.onclick=function(){const on=P.days.indexOf(i)>=0;P.days=on?P.days.filter(function(x){return x!==i}):P.days.concat([i]);b.className=on?'':'on'};days.append(b)});box.append(days)}
 const from=h('input',{type:'time',value:P.from,'aria-label':'From'}),to=h('input',{type:'time',value:P.to,'aria-label':'Until'});from.onchange=function(){P.from=from.value};to.onchange=function(){P.to=to.value};
 box.append(h('div',{class:'two'},field(P.what==='time'?'At':'From',from),P.what==='time'?null:field('Until',to)));
 box.append(h('div',{class:'row',style:'justify-content:flex-start;margin-top:4px'},btn('Save the plan','',function(){
  if(PLAN_DO.find(function(o){return o[0]===P.what})[2]==='app'&&!P.app){snack('Choose an app first.',1);return}
  if(!P.once&&!P.days.length){snack('Choose at least one day.',1);return}
  if(!P.from||!P.to||P.once&&!P.date){snack('Choose the day and the times.',1);return}
  if(P.what!=='time'&&P.from===P.to){snack('Choose two different times.',1);return}
  const made=planMade(d,P);c.plans=(c.plans||[]).concat([made]);planDraft=null;return save('Planned: '+made.label+'.')}),btn('Never mind','outline',function(){planDraft=null;render()})));
 card.append(box);m.append(card)}
`;
