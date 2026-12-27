// The simple page of a phone: what is locked, and five things to set, each with a few plain choices. Part of the dashboard page (see ui.js, which puts
// the parts together). Plain page script and CSS: no imports here. It has no settings of its own: every choice fills in the ordinary settings, so the
// other two looks and Abe always show the same, and everything it does not show is under "All settings".
export const UI_SIMPLE = String.raw`
/* ---------- simple look ---------- */
let simplePage=''; // '' (the five lines), or 'apps', 'web', 'pics', 'yt', 'time', 'ask' (requests), 'all'
function openSimple(p){rememberScroll();planUi=null;simplePage=p;setDeviceSection(null);render();window.scrollTo(0,0)}
/** Where All settings, Apps, Time and Web go from the bar at the bottom: in the simple look to the simple pages. */
function goOrSimple(sec,p){if(uiMode==='simple')openSimple(p);else goTo(sec)}

/** What keeps someone from getting around LockGuard: the same list a new phone starts with (NEW_PHONE_LOCKS in policy.js). */
const SIMPLE_LOCKS=[['factoryResetDisabled','Factory reset'],['safeBootDisabled','Safe mode'],['debuggingDisabled','Developer options and debugging'],['vpnConfigDisabled','Another VPN'],['privateDnsDisabled','Private DNS'],
 ['dateTimeDisabled','Changing the date and time'],['addUserDisabled','Another user on the phone'],['addManagedProfileDisabled','A work profile'],['addCloneProfileDisabled','A second copy of an app'],['addPrivateProfileDisabled','A private space'],
 ['installUnknownSourcesDisabled','Apps from outside the Play Store'],['networkResetDisabled','Resetting the network'],['oemUnlockDisabled','Unlocking the phone’s software']];
function simpleLocks(col,d){
 const c=d.config,r=c.restrictions||{},files=!!d.plan&&d.plan.id==='porn',open_=SIMPLE_LOCKS.filter(function(x){return !r[x[0]]&&!(files&&x[0]==='installUnknownSourcesDisabled')}),n=open_.length; // that plan lets them install app files
 const paused=(c.restrictionsOffUntil||0)>Date.now(),bad=n||paused;
 const det=h('details',{class:'locks'+(bad?' part':''),open:open['simple-locks']?'':null});det.ontoggle=function(){open['simple-locks']=det.open};
 det.append(h('summary',null,svgIcon('lock','currentColor'),h('span',{class:'grow'},h('span',{class:'ct'},paused?'All rules are off right now':n?(n===1?'1 way around the filter is open':n+' ways around the filter are open'):'Locked'),
  h('span',null,paused?'Until '+hl(c.restrictionsOffUntil):n?'Tap to see and close '+(n===1?'it':'them'):'The known ways around the filter are closed'))));
 const list=h('ul');
 for(const x of SIMPLE_LOCKS)if(!(files&&x[0]==='installUnknownSourcesDisabled'))list.append(h('li',{class:r[x[0]]?'':'no'},x[1]));
 det.append(list);
 if(n&&can('security')){
  if(!r.debuggingDisabled)det.append(h('div',{class:'small'},'Locking debugging also stops a computer from working with this phone.'));
  det.append(btn(n===1?'Close it':'Close all '+n,'',async function(){c.restrictions=Object.assign({},c.restrictions);for(const x of open_)c.restrictions[x[0]]=true;await simpleSave(d,'Closed. The phone picks it up '+pickup()+'.')}))}
 col.append(det)}

async function simpleSave(d,msg){try{await saveConfigFor(d,msg)}catch(e){snack(e.message,1);await load();return false}render();return true}

/* ----- apps ----- */
const SIMPLE_APPS=[['pick','Only the ones I pick','Every other app is closed until you say yes.'],['some','Most apps, some kinds closed','You choose the kinds below.'],['all','All apps','']];
function simpleAppsNow(c){return c.blockUnlisted?'pick':(c.blockAppGroups||[]).length?'some':'all'}
function setSimpleApps(c,v){
 c.blockUnlisted=v==='pick';
 if(v==='all')c.blockAppGroups=[];
 if(v==='some'&&!(c.blockAppGroups||[]).length)c.blockAppGroups=['around','social','dating']}
function simpleAppsPage(box,d){
 const c=d.config,cur=simpleAppsNow(c);
 box.append(h('div',{class:'card'},choiceList(SIMPLE_APPS,cur,function(v){setSimpleApps(c,v);simpleSave(d,v==='pick'?'Only the apps you pick stay open. Pick them below.':v==='some'?'Choose the kinds below.':'All apps are open.')},'Apps'),
  simpleSwitch('New apps wait for my OK','',!!c.approveNew,function(on){c.approveNew=on;simpleSave(d,on?'New apps will wait for you.':'New apps open by themselves.')})));
 if(cur==='some')renderAppGroups(box,d);
 if(cur==='pick'){
  const list=(d.packages||[]).filter(function(a){return a.kind!=='basic'&&a.p!=='com.familymdm.agent'}),on=function(a){return ((c.apps||{})[a.p]||{}).mode==='allow'};
  list.sort(function(a,b){return (on(b)?1:0)-(on(a)?1:0)||String(a.l||a.p).localeCompare(String(b.l||b.p))});
  box.append(h('h2',{class:'planh'},'Apps they may use ('+list.filter(on).length+')'));
  const rows=h('div',{class:'papps'});
  if(list.length>12){const q=h('input',{type:'text',placeholder:'Find an app',class:'planfind'});q.oninput=function(){const w=q.value.trim().toLowerCase();for(const e of rows.children)e.style.display=e.getAttribute('data-find').indexOf(w)>=0?'':'none'};box.append(q)}
  for(const a of list)rows.append(h('div',{class:'papp','data-find':((a.l||'')+' '+a.p).toLowerCase()},appIconEl(a,40),h('div',{class:'grow'},h('div',{class:'ct'},a.l||a.p)),
   sw(on(a),function(v){c.apps=Object.assign({},c.apps);if(v)c.apps[a.p]={mode:'allow',label:a.l||a.p};else delete c.apps[a.p];saveConfigFor(d,(a.l||a.p)+(v?' is open.':' is closed.')).catch(function(e){snack(e.message,1);load()})})));
  box.append(rows,h('div',{class:'mute small planhint'},'Phone, messages, camera and clock always work.'))}
 renderFileInstalls(box,d);
 simpleMore(box,'What they can ask for',function(){goTo('apps','blocking')});
 simpleMore(box,'One app at a time, time limits, installing',function(){goTo('apps','main')})}

/* ----- internet ----- */
const SIMPLE_WEB=[['none','No websites','No browser and no web pages inside apps. The apps themselves keep working.'],['allow','Only sites I allow','Anything else can be asked for.'],['filter','Filtered','You choose which kinds of sites are closed.'],['open','Open','Only adult sites are closed.']];
/** The kinds of sites, as the plans name them (SITE_KINDS in plans.js). */
const SIMPLE_KINDS=[['adult','Adult'],['gambling','Gambling'],['drugs','Drugs'],['scams','Scams'],['piracy','Piracy'],['social','Social media'],['news','News'],['shopping','Shopping'],['games','Games'],['video','Video'],['dating','Dating']];
const SIMPLE_BAD=['adult','gambling','drugs','scams','piracy'];
/** The kinds that are closed now, whichever of the filter levels does it. */
function simpleKinds(c){const f=c.browserFilter||'off';if(f==='custom')return (c.filterKinds||['adult']).slice();
 return SIMPLE_KINDS.map(function(k){return k[0]}).filter(function(k){return SIMPLE_BAD.indexOf(k)>=0||(f==='strict'&&k==='social')||(c.filterExtras||[]).indexOf(k)>=0})}
function simpleWebNow(c){
 const f=c.browserFilter||'off';
 if(f==='off')return (c.blockAppGroups||[]).indexOf('browsers')>=0&&!c.browserAddonEnabled?'none':'allow';
 if(c.openWeb||c.networkFilterOff)return 'free';
 const k=simpleKinds(c);return !k.length?'free':k.length===1&&k[0]==='adult'?'open':'filter'}
function setSimpleWeb(c,v){
 const was=simpleWebNow(c),groups=(c.blockAppGroups||[]).filter(function(k){return k!=='browsers'});
 c.openWeb=false;c.networkFilterOff=false;c.adultListOff=false;c.safeSearch=true;c.safeSearchOff=false;
 if(v==='none'){c.browserFilter='off';c.inAppBrowsers='all';c.browserAddonEnabled=false;c.blockAppGroups=groups.concat(['browsers']);return}
 if(was==='none'){c.blockAppGroups=groups;c.inAppBrowsers='off';c.browserAddonEnabled=true}
 if(v==='allow'){c.browserFilter='off';return}
 const had=was==='filter'?simpleKinds(c):SIMPLE_BAD.concat(['dating']);
 c.browserFilter='custom';c.filterKinds=v==='open'?['adult']:had}
function simpleWebPage(box,d){
 const c=d.config,cur=simpleWebNow(c);
 box.append(h('div',{class:'card'},choiceList(cur==='free'?SIMPLE_WEB.concat([['free','No filter','Every site opens.']]):SIMPLE_WEB,cur,function(v){
  if((cur==='none'||cur==='allow')&&(v==='filter'||v==='open')&&!confirm('This opens the web, except the kinds of sites that are closed. No filter catches everything. Go on?'))return;
  setSimpleWeb(c,v);simpleSave(d,'Saved. The phone picks it up '+pickup()+'.')},'Internet')));
 if(cur==='filter'||cur==='open'){
  const shut=simpleKinds(c);
  box.append(h('div',{class:'card'},h('h2',null,'Kinds of sites'),h('div',{class:'mute',style:'margin-bottom:12px'},'Tap a kind to close or open it. A site you allowed yourself always opens.'),
   kindChips(SIMPLE_KINDS.map(function(k){return {id:k[0],name:k[1],n:0,closed:shut.indexOf(k[0])>=0}}),true,null,function(k){
    if(k.id==='adult'){snack('Adult sites stay closed.');return}
    const now=k.closed?shut.filter(function(x){return x!==k.id}):shut.concat([k.id]);
    c.browserFilter='custom';c.filterKinds=SIMPLE_KINDS.map(function(x){return x[0]}).filter(function(x){return now.indexOf(x)>=0});
    simpleSave(d,k.name+(k.closed?': open.':': closed.'))})))}
 const n=Object.values(c.sites||{}).filter(function(x){return x.type!=='youtube'&&!isMusicUrl(x.url||'')}).length;
 simpleMore(box,'Sites I allow ('+n+')',function(){goTo('browser','sites')});
 simpleMore(box,'Blocked words, history, ads',function(){goTo('browser','main')})}

/* ----- pictures ----- */
const SIMPLE_PICS=[['all','All pictures',''],['nudity','Nudity removed',''],['skin','Skin covered','A smooth grey shape over it. Nudity is removed.'],['swim','Skin covered, swimwear removed',''],['whole','People covered completely','Hair and clothes too: only the outline is left.'],['people','No pictures of people','Food, places and things stay.'],['none','No pictures','Text only.']];
function simplePicsNow(c){const p=pictureChoice(c),s=c.pictureGuard==='skin';
 return p==='none'?'none':p==='off'?'all':p==='people'?'people':s&&c.coverWhole?(p==='nudity'?'whole':'other'):p==='nudity'?(s?'skin':'nudity'):p==='swim'&&s?'swim':'other'}
function setSimplePics(c,v){
 if(v==='none'||v==='people'){setPictureChoice(c,v);return}
 setPictureChoice(c,v==='all'?'off':v==='swim'?'swim':'nudity');
 if(v!=='all')setCoverChoice(c,v==='nudity'?'off':v==='whole'?'whole':'skin')}
function simplePicsPage(box,d){
 const c=d.config,cur=simplePicsNow(c),opts=SIMPLE_PICS.slice();
 if(cur==='other')opts.unshift(['other',picturesLine(c),'Chosen under All settings.']);
 box.append(h('div',{class:'card'},choiceList(opts,cur,function(v){setSimplePics(c,v);simpleSave(d,'Saved. Pictures already open change when the page loads again.')},'Pictures on web pages'),
  h('div',{class:'mute small',style:'margin-top:10px'},'The phone checks every picture itself before it shows.')));
 if(c.pictureGuard==='skin'&&cur!=='none'&&cur!=='people'){
  const wh=h('div',{class:'seg'});for(const o of COVER_WHO){const b=h('button',{type:'button',class:(c.skinWho||'all')===o[0]?'on':''},o[1]);b.onclick=function(){if((c.skinWho||'all')!==o[0]){c.skinWho=o[0];simpleSave(d,'Saved.')}};wh.append(b)}
  box.append(h('div',{class:'card'},h('h2',null,'Cover whom'),wh,h('div',{class:'mute small',style:'margin-top:10px'},'It goes by the face. When the phone cannot tell, it covers.')))}
 if(cur!=='all'&&cur!=='none'&&!c.tlsInspection)box.append(h('div',{class:'card warnline'},h('div',null,'This works in our own browser. For Chrome and the others, Inspection has to be on too.'),h('div',{class:'row',style:'margin-top:10px'},btn('Open Inspection','tonal',function(){goTo('browser','advanced')}))));
 simpleMore(box,'Whose skin, videos, single sites',function(){goTo('pictures')})}

/* ----- YouTube ----- */
const SIMPLE_YT=[['off','Closed',''],['ours','Only what I allow','Our own YouTube, with the channels and videos you pick.'],['oursall','Our YouTube, everything','Every video plays. No ads, and they can download.'],['filtered','Regular app, filtered','The real app, with Google’s own filter. Good, not perfect.'],['free','Regular app, open','The real app, nothing filtered.']];
function simpleYtNow(c){const w=ytWhich(c,'yt');return w==='ours'&&ytModeOf({config:c})!=='channels'?'oursall':w}
/** One choice for all of YouTube, the browsers too: before, "Only what I allow" changed the app and left what plays as it was. */
function setSimpleYt(d,v){
 const c=d.config;ytChoose(d,v==='oursall'?'ours':v);
 if(v!=='off')c.youtubeMode={ours:'channels',oursall:'open',filtered:'restricted',free:'open'}[v];
 if(v==='oursall'){c.blockAds=true;c.adsYoutubeOff=false;c.downloadsOff=false}}
function simpleYtPage(box,d){
 const c=d.config,cur=simpleYtNow(c),mus=ytWhich(c,'music');
 box.append(h('div',{class:'card'},choiceList(SIMPLE_YT,cur,function(v){setSimpleYt(d,v);simpleSave(d,'Saved. The phone picks it up '+pickup()+'.')},'YouTube')));
 if(cur==='ours'){const n=Object.values(c.sites||{}).filter(function(x){return x.type==='youtube'}).length;simpleMore(box,'Channels and videos I allow ('+n+')',function(){goTo('youtube','yt')})}
 box.append(h('h2',{class:'planh'},'YouTube Music'),h('div',{class:'card'},choiceList([['off','Closed',''],['ours','Only songs I allow',''],['free','Open','']],mus==='filtered'?'free':mus,function(v){pickYtWhich(d,'music',v);simpleSave(d,'Saved. The phone picks it up '+pickup()+'.')},'YouTube Music')));
 simpleMore(box,'Ads, downloads, kinds of videos',function(){goTo('youtube','yt')})}

/* ----- time ----- */
function simpleTimePage(box,d){
 const c=d.config,st=c.screenTime||(c.screenTime={}),bed=st.bedtime;
 const card=h('div',{class:'card'});
 card.append(simpleSwitch('Bedtime','The phone closes. Calls still work.',!!bed,function(on){st.bedtime=on?{days:[0,1,2,3,4,5,6],from:'22:00',to:'07:00'}:null;simpleSave(d,on?'Bedtime is on: 10:00 PM to 7:00 AM.':'No bedtime.')}));
 if(bed){
  const from=h('input',{type:'time',value:bed.from,'aria-label':'Bedtime starts'}),to=h('input',{type:'time',value:bed.to,'aria-label':'Bedtime ends'});
  const put=function(){if(!from.value||!to.value||from.value===to.value||(from.value===bed.from&&to.value===bed.to))return;st.bedtime=Object.assign({},bed,{from:from.value,to:to.value});simpleSave(d,'Bedtime: '+from.value+' to '+to.value+'.')};
  from.onchange=put;to.onchange=put;
  card.append(h('div',{class:'row',style:'justify-content:flex-start;margin:4px 0 12px'},from,h('span',{class:'mute'},'to'),to),(bed.days||[]).length&&(bed.days||[]).length<7?h('div',{class:'mute small',style:'margin-bottom:8px'},'Only on some days: see All about time.'):'')}
 const lim=h('select',{'aria-label':'Time each day'}),have=[[0,'No limit'],[30,'30 minutes'],[60,'1 hour'],[90,'1.5 hours'],[120,'2 hours'],[180,'3 hours'],[240,'4 hours'],[300,'5 hours'],[360,'6 hours'],[480,'8 hours']];
 if(st.dailyLimit&&!have.some(function(x){return x[0]===st.dailyLimit}))have.push([st.dailyLimit,fmtMin(st.dailyLimit)]);
 for(const o of have)lim.append(new Option(o[1],o[0]));lim.value=String(st.dailyLimit||0);
 lim.onchange=function(){st.dailyLimit=Number(lim.value);simpleSave(d,st.dailyLimit?fmtMin(st.dailyLimit)+' a day.':'No daily limit.')};
 card.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Time each day'),h('div',{class:'mute'},'Then the phone closes until midnight.')),lim));
 box.append(card);
 simpleMore(box,'School time, single apps, other days',function(){goTo('time','limits')})}

function simpleMore(box,text,go){const b=h('button',{type:'button',class:'ctl slim more1'},h('span',{class:'grow'},text),h('span',{class:'mute'},'›'));b.onclick=function(){go();window.scrollTo(0,0)};box.append(b)}

/* ----- the page itself ----- */
const wordOf=function(list,v,other){const o=list.find(function(x){return x[0]===v});return o?o[1]:other};
const SIMPLE_ROWS=[
 ['apps','apps','Apps','apps',function(d){return wordOf(SIMPLE_APPS,simpleAppsNow(d.config),'')},simpleAppsPage,'Which apps open on this phone?'],
 ['web','globe','Internet','browser',function(d){return wordOf(SIMPLE_WEB,simpleWebNow(d.config),'No filter')},simpleWebPage,'Which websites open?'],
 ['pics','image','Pictures','browser',function(d){return wordOf(SIMPLE_PICS,simplePicsNow(d.config),picturesLine(d.config))},simplePicsPage,'What shows on web pages?'],
 ['yt','play','YouTube','youtube',function(d){return wordOf(SIMPLE_YT,simpleYtNow(d.config),'')},simpleYtPage,'What plays?'],
 ['time','clock','Time','time',function(d){const st=d.config.screenTime||{};return [st.bedtime?'Closed '+st.bedtime.from+' to '+st.bedtime.to:'',st.dailyLimit?fmtMin(st.dailyLimit)+' a day':''].filter(Boolean).join(' · ')||'Any time'},simpleTimePage,'When does the phone work?']];
/** What they asked for, in a word each: the app or the site. */
function simpleAsks(d){return (d.appRequests||[]).map(function(r){return r.label||r.l||r.p||r.pkg||'An app'}).concat((d.siteRequests||[]).map(function(r){return String(r.url||'').replace(/^https?:\/\/(www\.)?/,'').replace(/\/.*$/,'')||'A website'}))}
function renderSimple(m,d){
 const col=h('div',{class:'simple'});
 const back=function(){const b=h('button',{type:'button',class:'btn tonal'},'‹ '+d.name);b.onclick=function(){openSimple('')};return h('div',{class:'row',style:'margin-bottom:14px'},b)};
 if(simplePage==='all'){m.append(back());renderHomeNew(m,d);return}
 m.append(col);
 if(simplePage==='ask'){col.append(back(),h('h1',{class:'ptitle',style:'margin-bottom:14px'},'Requests'));renderAppRequests(col,d);siteRequestsCard(col,d);if(!simpleAsks(d).length)col.append(h('div',{class:'mute'},'Nothing is waiting for you.'));return}
 const page=SIMPLE_ROWS.find(function(r){return r[0]===simplePage});
 if(page&&can(page[3])){col.append(back(),h('h1',{class:'ptitle'},page[2]),h('div',{class:'mute',style:'margin:2px 0 14px'},page[6]));page[5](col,d);return}
 let seen=true;try{seen=!!localStorage.getItem('simpleSeen')}catch(e){}
 if(!seen){const done=function(){try{localStorage.setItem('simpleSeen','1')}catch(e){}};
  col.append(h('div',{class:'card'},h('h2',null,'This page is simpler now'),h('div',{class:'mute'},'Everything from before is still here, under All settings.'),
   h('div',{class:'row',style:'margin-top:12px;justify-content:flex-start'},btn('OK','',function(){done();render()}),btn('Go back to the old page','tonal',function(){done();let old='legacy';try{old=localStorage.getItem('uiMode2')==='new'?'new':'legacy'}catch(e){}setUiMode(old)}))))}
 renderSos(col,d);
 // Things that wait for the parent: one line each.
 const wait=h('div'),line=function(cls,title,text,go){const b=h('button',{type:'button',class:'ctl wait '+cls},h('span',{class:'grow'},h('span',{class:'ct'},title),h('span',{class:'mute'},text)),h('span',{class:'mute'},'›'));b.onclick=function(){go();window.scrollTo(0,0)};wait.append(b)};
 const asks=simpleAsks(d);
 if(asks.length)line('',asks.length===1?'1 request':asks.length+' requests',asks.slice(0,3).join(', ')+(asks.length>3?' and more':''),function(){openSimple('ask')});
 const msgs=d.messages||[];if(msgs.length)line('',msgs.length===1?'1 message':msgs.length+' messages',String(msgs[msgs.length-1].msg||'').slice(0,60),function(){goTo('overview','messages')});
 const pb=healthProblems(d),bad=pb.filter(function(x){return x.level==='bad'}).length;
 if(pb.length)line(bad?'bad':'',bad?bad+(bad===1?' thing needs fixing':' things need fixing'):'Something to look at',pb[0].what,function(){goTo('safety','health')});
 col.append(wait);
 simpleLocks(col,d);
 const list=h('div',{class:'ctls'});
 if(!d.isBrowser&&!d.isWindows&&(d.plan||canPlan())){
  const p=d.plan,n=p?p.changes.length+p.more:0;
  const b=h('button',{type:'button',class:'ctl'},h('span',{class:'avatar'},svgIcon('shield','currentColor')),h('span',{class:'grow'},h('span',{class:'ct'},'Plan'),h('span',{class:'mute'},p?p.name+(n?' · '+(n===1?'1 change':n+' changes')+' by you':''):'Choose one: it sets the whole phone')),h('span',{class:'mute'},'›'));
  b.onclick=function(){if(p){planUi=null;goTo('overview','setup');window.scrollTo(0,0)}else planOpen(d,'pick')};list.append(b)}
 for(const r of SIMPLE_ROWS){
  if(!can(r[3]))continue;
  const b=h('button',{type:'button',class:'ctl'},h('span',{class:'avatar'},svgIcon(r[1],'currentColor')),h('span',{class:'grow'},h('span',{class:'ct'},r[2]),h('span',{class:'mute'},r[4](d))),h('span',{class:'mute'},'›'));
  b.onclick=function(){openSimple(r[0])};list.append(b)}
 col.append(list);
 fold(col,'simple-now','Right now: pause, give time, lock',function(x){renderRightNow(x,d)});
 lastChangeLine(col,d);
 simpleMore(col,'All settings',function(){openSimple('all')})}

/* ---------- taking back ---------- */
/** The last thing changed here, with Undo, and the way to the older ones. In every look. */
function lastChangeLine(box,d){
 const u=undoList.slice().reverse().find(function(x){return x.dev===d.id});
 if(u)box.append(h('div',{class:'lastchange'},h('div',{class:'grow'},h('div',{class:'mute small'},'Last change, '+ago(u.at)),h('div',{class:'what'},u.text)),btn('Undo','tonal',function(){return takeBack(u)})));
 if(!d.isBrowser&&!d.isWindows&&can('device'))simpleMore(box,'Older changes, and going back',function(){goTo('overview','log')})}
`;
