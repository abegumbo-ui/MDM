// The simple look's settings: every setting of a phone as a page about one thing, in ten subjects. Part of the dashboard page (see ui.js, which puts
// the parts together). Plain page script and CSS: no imports here. The cards themselves are the ones the other looks use (PAGES in ui-layout.js).
export const UI_TOPICS = String.raw`
/* ---------- simple look: settings by subject ---------- */
/** key, icon, name, color, the page it opens, what is in it. */
const CATS=[
 ['now','resume','Do it now','#be123c','c:now','Ring it, lock it, screenshot, restart, give time'],
 ['apps','apps','Apps','#2563eb','c:apps','Kinds of apps, installing, updates, the block page'],
 ['web','globe','Websites','#0f766e','web','What opens, allowed sites, words, history'],
 ['pics','image','Pictures','#c2410c','pics','What shows on web pages'],
 ['yt','play','YouTube','#dc2626','yt','What plays, ads, downloads, music'],
 ['time','clock','Time','#7c3aed','time','Bedtime, limits, focus times, chores'],
 ['calls','phone','Calls and texts','#15803d','c:calls','Who can call, contacts, logs'],
 ['net','wifi','Internet and Wi-Fi','#0369a1','c:net','Wi-Fi, internet for each app, data'],
 ['alerts','bell','Alerts and health','#b45309','c:alerts','Worrying words, photos, screenshots, remote control'],
 ['locks','lock','Locks and codes','#475569','c:locks','Screen lock, codes, restrictions, reset'],
 ['phone','device','This phone','#4f46e5','c:phone','Location, sound, restart, the log']];
Object.assign(ICONS,{okc:'M12,2A10,10 0,1 0,12 22A10,10 0,0 0,12 2zM10,17l-5,-5 1.41,-1.41L10,14.17l7.59,-7.59L19,8z',badc:'M12,2A10,10 0,1 0,12 22A10,10 0,0 0,12 2zM17,15.59L15.59,17 12,13.41 8.41,17 7,15.59 10.59,12 7,8.41 8.41,7 12,10.59 15.59,7 17,8.41 13.41,12z',warnt:'M1,21h22L12,2zM13,18h-2v-2h2zM13,14h-2v-4h2z',keyboard:'M20,5H4c-1.1,0 -2,0.9 -2,2v10c0,1.1 0.9,2 2,2h16c1.1,0 2,-0.9 2,-2V7c0,-1.1 -0.9,-2 -2,-2zM11,8h2v2h-2V8zM11,11h2v2h-2v-2zM8,8h2v2H8V8zM8,11h2v2H8v-2zM7,13H5v-2h2v2zM7,10H5V8h2v2zM16,17H8v-2h8v2zM16,13h-2v-2h2v2zM16,10h-2V8h2v2zM19,13h-2v-2h2v2zM19,10h-2V8h2v2z',store:'M20,4H4v2h16V4zM21,14v-2l-1,-5H4l-1,5v2h1v6h10v-6h4v6h2v-6h1zM12,18H6v-4h6v4z',block:'M12,2C6.48,2 2,6.48 2,12s4.48,10 10,10 10,-4.48 10,-10S17.52,2 12,2zM4,12c0,-4.42 3.58,-8 8,-8 1.85,0 3.55,0.63 4.9,1.69L5.69,16.9C4.63,15.55 4,13.85 4,12zM12,20c-1.85,0 -3.55,-0.63 -4.9,-1.69L18.31,7.1C19.37,8.45 20,10.15 20,12c0,4.42 -3.58,8 -8,8z'});
/** The small sign in front of a line: right, wrong, careful, or what the line is about. */
const LINE_SIGNS={'✅':'okc','❌':'badc','⚠️':'warnt','🔴':'badc','🟡':'warnt','⏳':'clock','📤':'update','🌐':'globe','⏸':'pausebars','📵':'wifi','🔌':'wifi','🕘':'clock','🚫':'lock','🧭':'globe','🛡':'shield','🛡️':'shield','🔒':'lock','🔐':'lock','🔓':'unlock','🗝':'key','🔑':'key','🌙':'moon','🏫':'school','🧩':'apps','📦':'apps','💬':'message','🔗':'globe','📞':'phone','🔔':'bell','🔎':'search','📄':'doc','📍':'pin','🙈':'lock','👁️':'unlock','▶️':'play','⬆️':'update'};
function stIcon(mark){const n=LINE_SIGNS[mark]||'doc';return h('span',{class:'sti'+(n==='okc'?' ok':n==='badc'?' bad':n==='warnt'?' warn':'')},svgIcon(n,'currentColor'))}
function signLine(mark){const box=h('span',{class:'grow'});for(let i=1;i<arguments.length;i++)if(arguments[i]!=null)box.append(arguments[i]);return h('div',{class:'act icl'},stIcon(mark),box)}
/** Long pages: the cards named here start folded, each with a color icon, its name and what is chosen in it. list: [name, icon, color, a few words]. */
function foldIn(page,key,list){
 const cards=[],walk=function(n){for(const c of [...(n.children||[])]){if(/(^| )card( |$)/.test(c.className||'')&&!/foldcard|herocard/.test(c.className))cards.push(c);else walk(c)}};walk(page);
 for(const c of cards){
  const top=c.children[0];if(!top)continue;
  const title=top.tagName==='H2'?top:top.querySelector?top.querySelector('h2'):null;if(!title||title!==top&&title.parentNode!==top)continue;
  const name=String(title.textContent).trim().replace(/\s*\(\d+\)$/,''),x=list.find(function(y){return y[0]===name});if(!x)continue;
  const pick=c.querySelector('.choice.on .ct'),first=c.querySelector('.mute'),about=x[3]||(pick||first||{}).textContent||'';
  const k='sect-'+key+'-'+name,det=h('details',{class:'more',open:open[k]?'':null}),body=h('div',{class:'sectbody'});det.ontoggle=function(){open[k]=det.open};
  const rest=[...c.childNodes].filter(function(n){return n!==top}),chips=top===title?[]:[...top.childNodes].filter(function(n){return n!==title});
  for(const n of rest)body.append(n);
  title.className='';const sum=h('summary',null,colorIcon(x[1],x[2]),h('span',{class:'grow'},title,h('span',{class:'mute small'},about)));for(const n of chips)sum.append(n);if(top!==title)top.remove();
  det.append(sum,body);c.className+=' foldcard sect';c.append(det)}}
/** Which cards start folded on the longest pages. */
const FOLDS={'yt.yt':[['Kinds of videos','apps'],['In our YouTube','play'],['Downloaded on the phone','update']],
 'yt.music':[['Allowed music','check'],['Our YouTube Music','play'],['Downloaded on the phone','update']],
 'pics.more':[['How sure the nudity check has to be','shield'],['Videos on web pages','play'],['Sites set differently','globe'],['No pictures on these sites','image']],
 'apps.updates':[['LockGuard updates','shield'],['System updates','device']],
 'locks.codes':[['User code (opens things for a while)','clock'],['Recovery code','key'],['Codes for this phone','doc']]};
const catOf=function(k){return CATS.find(function(x){return x[0]===k})};
const manyOf=function(n,one,many,none){return n?n+' '+(n===1?one:many):none};
/** Only some cards of a page that draws several: those whose title starts with one of these; not = all the others. */
function cardsFrom(m,draw,titles,not){
 const t=h('div');draw(t);
 for(const x of [...t.children]){const s=String(x.textContent||'');if(titles.some(function(y){return s.indexOf(y)===0})!==!!not)m.append(x)}}
/** subject, id, icon, name, group and tab it belongs to, what it is set to (or what it is for), its cards (none = that whole tab). */
const TOPICS=[
 ['now','all','resume','Do it now','overview','actions','Ring it, lock it, give time'],

 ['apps','kinds','apps','Kinds of apps','apps','rules',function(c){return manyOf((c.blockAppGroups||[]).length,'kind closed','kinds closed','None closed')},function(m,d){renderAppGroups(m,d)}],
 ['apps','rules','shield','New apps and general rules','apps','rules',function(c){return c.approveNew?'New apps wait for your OK':'New apps open by themselves'},function(m,d){renderAppsRule(m,d)}],
 ['apps','ask','message','What they can ask for','apps','blocking',function(c){return c.blockAppeal===false?'They can’t ask':'They can ask you'},function(m,d){renderAskRules(m,d)}],
 ['apps','look','image','The page on a closed app','apps','blocking','Its words, picture and color',function(m,d){renderBlockMessages(m,d)}],
 ['apps','parts','unlock','Close a part of an app','apps','blocking',function(c){return manyOf((c.blockedScreens||[]).length+(c.blockedComponents||[]).length,'screen closed','screens closed','Shorts, Reels, a button or a screen')},function(m,d){renderBlockedParts(m,d);renderBlockedScreens(m,d,true)}],
 ['apps','install','resume','Install an app','apps','get','From Google Play, a link or a file',function(m,d){renderPlayInstall(m,d);renderApkInstall(m,d);renderFileInstalls(m,d)}],
 ['apps','siteapps','globe','Websites as apps','apps','get',function(c){return manyOf((c.siteApps||[]).length,'website','websites','Give a website its own icon')},function(m,d){renderSiteApps(m,d)}],
 ['apps','updates','update','App updates','apps','updates','Who may update, and what is waiting'],
 ['apps','play','play','Google Play Store','apps','get','Keep it closed, or open it for a while',function(m,d){renderStore(m,d)}],
 ['apps','store','apps','LockGuard’s app store','apps','appstore','A store with only what you allow'],
 ['apps','files','doc','Apps not from a store','apps','rules',function(c){return c.fileAppsOpen?'They go online by themselves':'No internet until you say so'},function(m,d){renderFileApps(m,d)}],
 ['apps','chatai','message','AI inside chat apps','apps','rules',function(c){return chatAiNow(c)?'Closed':'Allowed'},function(m,d){renderChatAi(m,d)}],
 ['apps','gboard','keyboard','Keyboard search and GIFs','apps','rules',function(c){return c.blockGboardSearch?'Blocked':'Allowed'},function(m,d){renderGboardBlock(m,d)}],
 ['apps','store','store','Play Store control','apps','rules',function(c){return{open:'No restriction',noPaid:'Free only',noInstall:'No installing'}[c.storeControl||'open']},function(m,d){renderStoreControl(m,d)}],
 ['apps','whatsapp','message','WhatsApp','apps','rules','Status and Channels',function(m,d){renderWhatsApp(m,d)}],
 ['apps','side','device','Side button','apps','rules',function(c){return c.assistKey==='off'?'Does nothing':c.assistKey==='gemini'?'Always Gemini':'The phone’s own assistant'},function(m,d){renderAssistKey(m,d)}],
 ['apps','perms','key','Give an app every permission','apps','get','Nothing to tap on the phone',function(m,d){renderGivePermissions(m,d)}],
 ['apps','kiosk','home','Home screen mode','apps','kiosk',function(c){return c.homeScreen?'On: only allowed apps':'Off'}],
 ['apps','addons','shield','LockGuard’s own apps','apps','addons','Our YouTube and Browser'],
 ['apps','hidden','more','Hidden system apps','apps','blocking','Rarely needed',function(m,d){renderSystemApps(m,d);renderWholeAppBlocklist(m,d)}],

 ['web','sites','globe','Sites I allow','browser','sites',function(c){return manyOf(Object.values(c.sites||{}).filter(function(x){return x.type!=='youtube'&&!isMusicUrl(x.url||'')}).length,'site','sites','None yet')},function(m,d){renderAbeApproved(m,d);essSites(m,d)}],
 ['web','blocked','block','Sites I block','browser','sites',function(c){return manyOf((c.dnsBlocklist||[]).length,'site','sites','None yet')},function(m,d){renderOneSite(m,d);renderBlockedSites(m,d)}],
 ['web','safe','search','Safe search and ads','browser','main',function(c){return 'Safe search '+(c.safeSearch&&!c.safeSearchOff?'on':'off')+', ads '+(c.blockAds?'blocked':'shown')},function(m,d){essSafeBrowsing(m,d)}],
 ['web','words','doc','Blocked words','browser','words',function(c){return manyOf((c.blockedWords||[]).length,'word','words','None yet')},function(m,d){renderBlockedWords(m,d)}],
 ['web','history','clock','History','browser','history',function(c){return [c.recordSites?'sites':'',c.recordSearches?'searches':'',c.recordVideos?'videos':''].filter(Boolean).join(', ').replace(/^./,function(x){return x.toUpperCase()})||'Not kept'}],
 ['web','hours','clock','Hours for a site','browser','sites','Open only at set times',function(m,d){renderSiteSchedules(m,d)}],
 ['web','fhours','moon','Stricter at set hours','browser','words','For example during school',function(m,d){renderFilterSchedule(m,d)}],
 ['web','oneapp','apps','Close a site in one app','browser','sites','Every other app keeps it',function(m,d){renderAppSiteBlocks(m,d)}],
 ['web','code','key','A code for one site','browser','sites','Opens it for a while',function(m,d){renderSiteCode(m,d)}],
 ['web','inside','device','Web pages inside apps','browser','advanced',function(c){return c.inAppBrowsers&&c.inAppBrowsers!=='off'?'Closed':'Open'},function(m,d){renderInAppBrowsers(m,d)}],
 ['web','safesearch','search','SafeSearch on Google','browser','advanced',function(c){return c.safesearch?'Forced':'Off'},function(m,d){renderSafeSearch(m,d)}],
 ['web','chrome','globe','Chrome and other browsers','browser','advanced','Incognito, signing in, one browser only',function(m,d){renderSites(m,d,'apps')}],
 ['web','kinds','shield','Ready-made filters','browser','main','Strict or Medium with one tap',function(m,d){essWebLevel(m,d)}],
 ['web','engine','lock','How the filter works','browser','advanced','Rarely needed',function(m,d){renderNetworkFilterOff(m,d);renderInspection(m,d)}],

 ['pics','more','image','Videos, and sites set differently','browser','pictures',function(c){return c.blockVideos?'Videos blocked':'Videos play'},function(m,d){essPictures(m,d)}],
 ['pics','maps','pin','Pictures in Maps and Waze','browser','pictures',function(c){return c.mapsNoPictures?'Hidden':'Shown'},function(m,d){renderAppPictures(m,d)}],

 ['yt','yt','play','Channels, ads and downloads','youtube','yt','Everything about YouTube'],
 ['yt','music','play','YouTube Music','youtube','music','Songs, and its app'],

 ['time','report','doc','Where the time went','time','main','Today and the days before'],
 ['time','limits','apps','Apps and sites with a limit','time','limits',function(c){const s=c.screenTime||{};return manyOf(Object.keys(s.appLimits||{}).length+Object.keys(s.siteLimits||{}).length,'limit','limits','None yet')}],
 ['time','planned','clock','Planned ahead','time','modes',function(c){return manyOf((c.plans||[]).length,'plan','plans','Once, or every week')},function(m,d){renderPlanner(m,d)}],
 ['time','modes','moon','Modes','time','modes','School, Bedtime, Travel: start one with a tap',function(m,d){renderModes(m,d);renderModesSetup(m,d)}],
 ['time','focus','school','Focus times','time','limits','Only calls and a few apps, every week',function(m,d){renderFocusTimes(m,d)}],
 ['time','days','clock','A limit for each day','time','limits','More on Sunday, less on school nights',function(m,d){renderDayLimits(m,d)}],
 ['time','groups','apps','App groups with hours','time','limits',function(c){return (c.appHours||[]).length?c.appHours.map(function(g){return g.name}).join(', '):'Close a few apps together at night'},function(m,d){renderAppHours(m,d)}],
 ['time','shared','apps','One limit for several apps','time','limits','They share the same minutes',function(m,d){renderSharedTime(m,d)}],
 ['time','phones','device','One limit for several phones','time','limits','A phone and a tablet share the same minutes',function(m,d){renderPhoneShare(m,d)}],
 ['time','exempt','resume','Apps that don’t count','time','limits',function(c){return manyOf(((c.screenTime||{}).exempt||[]).length,'app','apps','None')},function(m,d){renderExempt(m,d)}],
 ['time','chores','shield','Earn extra time','time','limits','Chores worth some minutes',function(m,d){renderChores(m,d)}],
 ['time','plans','doc','Every schedule in one list','time','limits','Everything planned on this phone',function(m,d){renderSchedules(m,d)}],

 ['calls','rules','phone','Who can call','calls','rules',function(c){return (c.callsIn||'all')==='all'&&(c.callsOut||'all')==='all'?'Anyone':'Only allowed numbers'}],
 ['calls','contacts','device','Contacts','calls','contacts','The phone’s contacts'],
 ['calls','calllog','clock','Call log','calls','calllog',function(c){return c.callLog?'Kept':'Not kept'}],
 ['calls','texts','message','Texts','calls','texts',function(c){return c.textLog?'Kept':'Not kept'}],

 ['net','wifi','wifi','Wi-Fi networks','internet','network','Which ones it may join'],
 ['net','perapp','apps','Internet for each app','internet','appnet','Filtered, Wi-Fi only, or none',function(m,d){renderAppFilterModes(m,d)}],
 ['net','fast','update','Faster internet','internet','appnet',function(c){return c.filterFast?'On: lighter filter':'Off: full filter'},function(m,d){renderFaster(m,d)}],
 ['net','only','lock','Internet only for chosen apps','internet','appnet',function(c){return c.internetOnlyApps?manyOf((c.internetApps||[]).length,'app','apps','No app'):'Off'},function(m,d){renderInternetApps(m,d)}],
 ['net','data','battery','Data limits','internet','appnet','For each app, every day',function(m,d){renderDataLimits(m,d)}],
 ['net','address','globe','Block or allow one address','internet','dns',function(c){return (c.dnsBlocklist||[]).length+' blocked, '+(c.dnsAllowlist||[]).length+' allowed'}],
 ['net','traffic','doc','Traffic log','internet','traffic','Which app went where'],

 ['alerts','health','shield','Is everything working?','safety','health','A check of the whole phone'],
 ['alerts','words','message','Worrying words in chats','safety','msgalerts',function(c){return c.messageAlerts?'On':'Off'},function(m,d){renderMsgAlerts(m,d)}],
 ['alerts','photos','image','Nude photos','safety','msgalerts',function(c){return c.nudityAlerts?'On':'Off'},function(m,d){renderNudityAlerts(m,d)}],
 ['alerts','attempts','lock','Tried to get around it','safety','msgalerts','Wrong codes, the clock, protected pages',function(m,d){renderAttempts(m,d)}],
 ['alerts','shots','image','Screenshots','safety','screenshots','See what is on the screen'],
 ['alerts','remote','device','Remote control','safety','remote','Use the phone from here'],

 ['locks','screen','lock','Screen lock','security','screen','Lock it, or set its PIN'],
 ['locks','codes','key','Codes','security','admincode','Yours, and theirs'],
 ['locks','limits','shield','Restrictions','security','restrictions',function(c){return Object.values(c.restrictions||{}).filter(Boolean).length+' on'}],
 ['locks','reset','update','If someone resets the phone','security','extra','What keeps LockGuard on it',function(m,d){m.append(resetCard(d));cardsFrom(m,function(x){renderDeviceCard(x,d,'extra')},['Factory Reset Protection'])}],
 ['locks','extra','unlock','Fingerprint, Parent tab and icon','security','extra','LockGuard’s own screens',function(m,d){cardsFrom(m,function(x){renderDeviceCard(x,d,'extra')},['Factory Reset Protection'],true)}],

 ['phone','location','pin','Location','device','location',function(c){return c.locationEvery?'Noted every '+c.locationEvery+' minutes':'Find it any time'}],
 ['phone','sound','bell','Screen and sound','device','screen','Black and white, volume, lock screen'],
 ['phone','controls','resume','Restart, reconnect or remove','device','device','For this phone',function(m,d){cardsFrom(m,function(x){renderDeviceCard(x,d,'phone')},['Phone info','Notification text','Messages from Android'],true)}],
 ['phone','notes','message','Notifications and Wi-Fi name','device','device','What LockGuard shows',function(m,d){cardsFrom(m,function(x){renderDeviceCard(x,d,'phone')},['Phone info','Notification text','Messages from Android'])}],
 ['phone','look','image','How LockGuard looks','device','look','Its colors on the phone'],
 ['phone','menu','apps','Buttons on the phone','device','usermenu','What they see under Ask'],
 ['phone','setmenu','device','Settings menu','device','menu','For Home screen mode'],
 ['phone','messages','message','Messages','overview','messages','From whoever has the phone'],
 ['phone','log','doc','Activity log','overview','log','What changed, and going back'],
 ['phone','about','device','About, name and owner','overview','phone','Rename it, or give it to someone']];
/** A heading above the line it names, in the long lists. */
const TOPIC_HEADS={'apps.kinds':'What opens','apps.install':'Getting apps','apps.whatsapp':'One thing at a time','web.sites':'Used the most','web.hours':'At set times, or in one app','web.inside':'Rarely needed','time.report':'Used the most','time.focus':'Special limits'};
let simpleTopic='';
const inSimple=function(d){return uiMode==='simple'&&!d.isBrowser&&!d.isWindows};
/** The path at the top of a phone's page: Devices / the phone / Apps / Rules. Every part before the last one is a way back to it. */
function deviceCrumbs(d){
 const out=[['Devices','devices'],[d.name,function(){simplePage='';simpleTopic='';backHome();window.scrollTo(0,0)}]],all=['All settings',function(){openSimple('all')}],cat=function(id){const C=catOf(id);if(C[4].indexOf('c:')===0)out.push(all);out.push([C[2],function(){openSimple(C[4])}])};
 const sec=deviceSection,G=sec&&GROUPS.find(function(g){return g.key===sec});
 if(G){const sub=getSub(sec),tab=(G.subs.find(function(x){return x[0]===sub})||['',''])[1];
  if(inSimple(d)){const same=TOPICS.filter(function(t){return t[4]===sec&&t[5]===sub}),t=same.find(function(x){return topicId(x)===simpleTopic})||(same.length===1?same[0]:null);
   if(t||same.length)cat((t||same[0])[0]);if(!t||t[0]!=='now')out.push([t?t[3]:tab])}
  else{out.push([G.label,function(){goTo(sec,G.subs[0][0]);window.scrollTo(0,0)}]);if(G.subs.length>1)out.push([tab])}}
 else if(uiMode==='simple'&&simplePage){
  if(simplePage==='all')out.push(all);else if(simplePage==='ask')out.push(['Requests']);
  else if(simplePage.indexOf('c:')===0&&catOf(simplePage.slice(2)))cat(simplePage.slice(2));
  else{const r=SIMPLE_ROWS.find(function(x){return x[0]===simplePage});if(r)out.push([r[2]])}}
 const last=out[out.length-1];out[out.length-1]=[last[0]];return out}
const topicOpen=function(t){return t[4]==='overview'||can(t[4])};
const topicId=function(t){return t[0]+'.'+t[1]};
/** The topic a setting is in, by its name (a search result); none when the whole tab is one topic or it cannot be told. */
function topicWith(d,g,s,title){
 const w=whereIs(g,s),same=TOPICS.filter(function(t){return t[4]===w[0]&&t[5]===w[1]});if(same.length<2)return '';
 for(const t of same){if(!t[7])continue;const x=h('div');try{t[7](x,d)}catch(e){continue}if(String(x.textContent||'').indexOf(title)>=0)return topicId(t)}
 return ''}
function colorIcon(icon,color){return h('span',{class:'cic',style:'background:'+color},svgIcon(icon,'#fff'))}
/** A website with its own icon on the phone: opens by itself, only that website, also while Chrome is closed. */
function renderSiteApps(m,d){
 if(d.isBrowser||d.isWindows)return;
 const c=d.config,list=c.siteApps||[],there=(d.info&&d.info.siteApps)||null;
 const save=async function(next,msg){c.siteApps=next;try{await saveConfigFor(d,msg)}catch(e){snack(e.message,1)}render()};
 const card=h('div',{class:'card'},h('h2',null,'Websites as apps'),h('div',{class:'mute'},'The website gets its own icon on the phone and opens without a browser. It keeps working while Chrome is closed.'));
 for(const x of list){
  const on=there&&there.indexOf(x.id)>=0;
  card.append(h('div',{class:'setting',style:'align-items:center;gap:12px'},colorIcon('globe','#1b5fc1'),h('div',{class:'grow'},h('div',{style:'font-weight:500'},x.name),h('div',{class:'mute small',style:'word-break:break-all'},hostOfUrl(x.url)+' · '+(on?'on the phone':'goes on when the phone is at its home screen'))),
   h('div',{class:'row',style:'gap:8px'},on?null:btn('Try again','tonal',function(){return save(list.map(function(y){return y.id===x.id?Object.assign({},y,{at:Date.now()}):y}),x.name+' goes on at the next check-in.')}),
    btn('Remove','outline',function(){return save(list.filter(function(y){return y.id!==x.id}),x.name+' is taken off. The icon stops opening; hold it to remove it.')}))))}
 const url=h('input',{type:'text',class:'grow',placeholder:'Website, like app.example.com'}),name=h('input',{type:'text',placeholder:'Name under the icon',maxlength:30});
 card.append(h('div',{class:'row',style:'margin-top:12px;gap:8px;flex-wrap:wrap'},url,name,btn('Install','',function(){
  let u;try{const t=url.value.trim();u=new URL(/^https?:/i.test(t)?t:'https://'+t);u.protocol='https:'}catch(e){u=null}
  if(!u||u.hostname.indexOf('.')<0){snack('Type the website, like app.example.com.',1);return}
  const n=name.value.trim();if(!n){snack('Give it a name.',1);return}
  if(list.length>=20){snack('At most 20 websites.',1);return}
  return save(list.concat({id:'s'+Date.now().toString(36),url:u.href,name:n,at:Date.now()}),n+' goes on the phone.')})),
  h('div',{class:'mute small',style:'margin-top:8px'},'Signing in with a Google account does not work inside it, and it cannot send notifications.'));
 m.append(card)}
/** only: just these topics (one tab's), with no headings. */
function topicRows(box,d,cat,only){
 const C=catOf(cat);let list=null;
 for(const t of TOPICS){if(t[0]!==cat||!topicOpen(t)||only&&only.indexOf(t)<0)continue;
  const head=only?'':TOPIC_HEADS[topicId(t)];if(head)box.append(h('h2',{class:'planh'},head));if(head||!list){list=h('div',{class:'ctls topics'});box.append(list)}
  const b=h('button',{type:'button',class:'ctl'},colorIcon(t[2],C[3]),h('span',{class:'grow'},h('span',{class:'ct'},t[3]),h('span',{class:'mute'},typeof t[6]==='function'?t[6](d.config):t[6])),h('span',{class:'mute'},'›'));
  b.onclick=function(){goTo(t[4],t[5],topicId(t));window.scrollTo(0,0)};list.append(b)}}
function topicHead(m,backTo,name,go,color,icon){
 const b=h('button',{type:'button',class:'btn tonal'},'‹ '+backTo);b.onclick=function(){go();window.scrollTo(0,0)};
 m.append(h('div',{class:'row',style:'margin-bottom:14px'},b),h('div',{class:'topichead'},icon?colorIcon(icon,color):null,h('h1',{class:'ptitle'},name)))}
/** All settings: the ten subjects. */
function allSettings(col,d){
 topicHead(col,d.name,'All settings',function(){openSimple('')});
 const list=h('div',{class:'ctls topics'});
 for(const C of CATS){if(!TOPICS.some(function(t){return t[0]===C[0]&&topicOpen(t)}))continue;
  const b=h('button',{type:'button',class:'ctl'},colorIcon(C[1],C[3]),h('span',{class:'grow'},h('span',{class:'ct'},C[2]),h('span',{class:'mute'},C[5])),h('span',{class:'mute'},'›'));
  b.onclick=function(){openSimple(C[4])};list.append(b)}
 col.append(list)}
/** One subject that has no page of its own: its lines. */
function catPage(col,d,cat){if(cat==='now'){topicHead(col,d.name,'Do it now',function(){openSimple('')},catOf(cat)[3],'resume');renderActions(col,d);return}const C=catOf(cat);topicHead(col,'All settings',cat==='apps'?'App settings':C[2],function(){openSimple('all')},C[3],C[1]);topicRows(col,d,cat)}
/** One topic, or the few topics of a tab when nothing says which: no row of tabs, and one way back. */
function topicPage(m,d,sec,made){
 const sub=getSub(sec),same=TOPICS.filter(function(t){return t[4]===sec&&t[5]===sub}),t=same.find(function(x){return topicId(x)===simpleTopic})||(same.length===1?same[0]:null);
 const col=h('div',{class:'simple'}),page=h('section'),G=GROUPS.find(function(g){return g.key===sec}),key=sec+'/'+sub;
 if(t||same.length){const C=catOf((t||same[0])[0]);if(C[0]==='now'){catPage(m.appendChild(col),d,'now');return}topicHead(col,C[0]==='apps'?'App settings':C[2],t?t[3]:G.subs.find(function(x){return x[0]===sub})[1],function(){openSimple(C[4])},C[3],t?t[2]:C[1])}
 else topicHead(col,d.name,G.subs.find(function(x){return x[0]===sub})[1],function(){openSimple('')});
 if(!t&&same.length){for(const c of same.map(function(x){return x[0]}).filter(function(c,i,a){return a.indexOf(c)===i}))topicRows(page,d,c,same)}
 else if(t&&t[7])t[7](page,d);else if(made&&made[key])page.append(made[key]);else PAGES[key](page,d);
 misfitLines(col,d,function(g,s){return g===sec&&s===sub});
 // The page's name is said once.
 const first=page.querySelector('h2');if(t&&first&&first.textContent.trim()===t[3]&&first.parentNode.children.length>1)first.remove();
 if(t&&FOLDS[topicId(t)])foldIn(page,topicId(t),FOLDS[topicId(t)].map(function(x){return [x[0],x[1],catOf(t[0])[3]]}));
 col.append(page);m.append(col)}
`;