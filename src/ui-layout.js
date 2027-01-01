// The pages of one phone: which cards are on which tab. Both looks (New and Legacy) use these same pages, and every setting is in one place only.
// Part of the dashboard page (see ui.js, which puts the parts together). Plain page script and CSS: no imports here.
export const UI_LAYOUT = String.raw`
/* ---------- the groups of a phone and their tabs ---------- */
const GROUPS=[
 {key:'overview',label:'Home',icon:'home',subs:[['status','Now'],['actions','Do it now'],['messages','Messages'],['log','Activity log'],['setup','Plan'],['phone','This phone']]},
 {key:'apps',label:'Apps',icon:'apps',subs:[['main','All apps'],['rules','Rules'],['get','Install'],['updates','Updates'],['appstore','App store'],['blocking','Block page and parts'],['kiosk','Home screen'],['addons','Our apps']]},
 {key:'time',label:'Screen time',icon:'clock',subs:[['main','Today'],['limits','Rules'],['modes','Modes']]},
 {key:'browser',label:'Websites',icon:'globe',subs:[['main','What opens'],['sites','Sites'],['pictures','Pictures'],['words','Words and hours'],['history','History'],['advanced','Advanced']]},
 {key:'youtube',label:'YouTube',icon:'play',subs:[['yt','YouTube'],['music','YouTube Music']]},
 {key:'calls',label:'Calls & texts',icon:'phone',subs:[['rules','Who can call'],['contacts','Contacts'],['calllog','Call log'],['texts','Texts']]},
 {key:'internet',label:'Internet',icon:'wifi',subs:[['network','Wi-Fi'],['appnet','Internet for apps'],['dns','Single addresses'],['traffic','Traffic log']]},
 {key:'safety',label:'Safety',icon:'message',subs:[['health','Health check'],['msgalerts','Alerts'],['screenshots','Screenshots'],['remote','Remote control']]},
 {key:'security',label:'Locks and codes',icon:'shield',subs:[['screen','Locks'],['admincode','Codes'],['restrictions','Restrictions'],['extra','Extra protection']]},
 {key:'device',label:'Phone settings',icon:'device',subs:[['device','Controls'],['location','Location'],['screen','Screen and sound'],['look','Customize'],['usermenu','Phone menu'],['menu','Settings menu']]}];
/** Tabs that were folded into another one: an old link, a saved place or an answer from Abe still opens the right page. */
const MOVED={
 apps:{regular:'main',store:'get',system:'blocking'},
 time:{report:'main',hours:'limits',shabbos:'limits'},
 browser:{summary:'main',access:'main',youtube:{g:'youtube',s:'yt'},apps:'advanced',inspect:'advanced'},
 youtube:{main:'yt'},
 music:{music:{g:'youtube',s:'music'}},
 security:{applock:'screen'},
 device:{updates:{g:'apps',s:'updates'}}};
/** [group, tab] as they are now, for any old or new name. */
function whereIs(g,s){
 if(g==='music')return ['youtube','music'];
 if(g==='pictures')return ['browser','pictures'];
 const t=s&&(MOVED[g]||{})[s];
 return t?(typeof t==='object'?[t.g,t.s]:[g,t]):[g,s]}
function getSub(g){const G=GROUPS.find(function(x){return x.key===g});const w=whereIs(g,subs[g]);const v=w[0]===g?w[1]:null;return G.subs.some(function(x){return x[0]===v})?v:G.subs[0][0]}
function goTo(g,sub,topic){rememberScroll();simpleTopic=topic||'';const w=whereIs(g,sub);if(planUi&&!(w[0]==='overview'&&w[1]==='setup'))planUi=null;setDeviceSection(w[0]);if(w[1]){subs[w[0]]=w[1];saveSubs()}render()}
/** One line under the tabs, only where the name alone does not say it. */
const PAGE_HELP={
 'apps/rules':'Rules for all apps together. For one app, tap it under All apps.',
 'apps/blocking':'What they see on a locked app, and single screens or buttons inside apps that are closed.',
 'time/modes':'Start one from Home whenever you like. It ends by itself.',
 'browser/words':'Words that close a page, and a different filter level at set hours.',
 'browser/advanced':'Rarely needed: our own browser, Chrome settings, web pages inside apps, the filter itself.',
 'internet/dns':'One address at a time, in every app. For whole kinds of site use Websites, What opens.',
 'security/extra':'What keeps LockGuard on the phone after a reset, and hides or locks its own screens.'};

/** "3 requests are waiting": one line where a request may belong; the requests themselves are on Home. */
function waitLine(box,d){
 const n=(d.appRequests||[]).length+(d.siteRequests||[]).length;if(!n)return;
 const b=h('button',{type:'button',class:'ctl slim wait'},h('span',{class:'grow'},h('span',{class:'ct'},n===1?'1 request is waiting for you':n+' requests are waiting for you')),h('span',{class:'mute'},'›'));
 b.onclick=function(){goHome();window.scrollTo(0,0)};box.append(b)}
function goHome(){if(newish())backHome();else goTo('overview','status')}
/** A folded part of a page; it stays open or closed as the person left it. */
function fold(box,key,title,fill){
 const det=h('details',{class:'more',open:open[key]?'':null});det.ontoggle=function(){open[key]=det.open};
 det.append(h('summary',null,h('span',{class:'grow'},title)));fill(det);box.append(det)}

/* ---------- which cards are on which tab ---------- */
const PAGES={
 'overview/actions':function(m,d){renderActions(m,d)},
 'apps/main':function(m,d){waitLine(m,d);essApps(m,d)},
 'apps/rules':function(m,d){renderAppsRule(m,d);if(!d.isWindows&&!d.isBrowser){renderAssistKey(m,d);renderFileApps(m,d)}renderAppGroups(m,d);renderChatAi(m,d);renderGboardBlock(m,d);renderStoreControl(m,d);renderWhatsApp(m,d);renderWholeAppBlocklist(m,d)},
 'apps/get':function(m,d){renderFileInstalls(m,d);renderPlayInstall(m,d);renderSiteApps(m,d);renderStore(m,d);renderApkInstall(m,d);renderGivePermissions(m,d)},
 'apps/updates':function(m,d){renderUpdatesSection(m,d)},
 'apps/appstore':function(m,d){renderAppStore(m,d)},
 'apps/blocking':function(m,d){
 if(!d.isWindows&&!d.isBrowser)renderAskRules(m,d);
  renderBlockedScreens(m,d);renderBlockedParts(m,d);
  fold(m,'sysapps','Hidden system apps (advanced)',function(x){renderSystemApps(x,d)})},
 'apps/kiosk':function(m,d){renderKiosk(m,d)},
 'apps/addons':function(m,d){renderAddons(m,d)},
 'time/main':function(m,d){waitLine(m,d);renderUsage(m,d)},
 'time/limits':function(m,d){renderTimeRules(m,d)},
 'time/modes':function(m,d){renderModes(m,d);renderModesSetup(m,d);renderPlanner(m,d)},
 'browser/main':function(m,d){waitLine(m,d);essWebLevel(m,d);essSafeBrowsing(m,d)},
 'browser/sites':function(m,d){waitLine(m,d);renderAbeApproved(m,d);renderOneSite(m,d);renderBlockedSites(m,d);essSites(m,d);renderSiteSchedules(m,d);renderAppSiteBlocks(m,d);renderSiteCode(m,d)},
 'browser/pictures':function(m,d){essPictures(m,d);if(!d.isWindows&&!d.isBrowser)renderAppPictures(m,d)},
 'browser/words':function(m,d){renderBlockedWords(m,d);renderFilterSchedule(m,d)},
 'browser/history':function(m,d){renderSitesVisited(m,d)},
 'browser/advanced':function(m,d){renderSites(m,d,'apps');renderInAppBrowsers(m,d);renderSafeSearch(m,d);renderNetworkFilterOff(m,d);renderInspection(m,d)},
 'youtube/yt':function(m,d){waitLine(m,d);renderYoutube(m,d)},
 'youtube/music':function(m,d){waitLine(m,d);renderYoutubeMusic(m,d)},
 'calls/rules':function(m,d){buildCallsGroup(m,d)},'calls/contacts':function(m,d){buildCallsGroup(m,d)},
 'calls/calllog':function(m,d){buildCallsGroup(m,d)},'calls/texts':function(m,d){buildCallsGroup(m,d)},
 'internet/network':function(m,d){renderNetworkSection(m,d)},
 'internet/appnet':function(m,d){renderFaster(m,d);renderAppFilterModes(m,d);renderInternetApps(m,d);renderDataLimits(m,d)},
 'internet/dns':function(m,d){renderDnsBlocklist(m,d);renderDnsAllowlist(m,d)},
 'internet/traffic':function(m,d){renderTrafficLog(m,d)},
 'safety/health':function(m,d){renderHealth(m,d);renderProtection(m,d)},
 'safety/msgalerts':function(m,d){renderMsgAlerts(m,d);renderNudityAlerts(m,d);renderAttempts(m,d)},
 'safety/screenshots':function(m,d){renderScreenshots(m,d)},
 'safety/remote':function(m,d){renderRemote(m,d)},
 'security/restrictions':function(m,d){renderPermissions(m,d)},
 'security/extra':function(m,d){m.append(resetCard(d));renderDeviceCard(m,d,'extra')},
 'overview/setup':function(m,d){renderPlanPage(m,d)},
 'device/device':function(m,d){renderDeviceCard(m,d,'phone')},
 'device/location':function(m,d){renderFindNow(m,d);renderLocation(m,d)},
 'device/screen':function(m,d){renderScreenSound(m,d)},
 'device/look':function(m,d){renderAppLook(m,d)},
 'device/usermenu':function(m,d){renderUserMenu(m,d)},
 'device/menu':function(m){phoneLocalNote(m,'The Settings screens the phone’s own menu opens. A few that only this maker has must be shown to it once on the phone: Settings, Settings Menu, Learn.')}};

/** One group of a phone: its tabs along the top, then the chosen page. The same in both looks. made = the pages drawn by renderDeviceDetail itself. */
function groupPage(d,sec,made){
 const G=GROUPS.find(function(g){return g.key===sec}),cur=getSub(sec),key=sec+'/'+cur;
 const box=h('div',{class:'content'}),pills=h('div',{class:'pills'});
 if(inPlan(d)){const page=h('section');PAGES[key](page,d);box.append(page);return box} // choosing a plan is a page of its own, with its own way back
 for(const s of G.subs){
  const n=key!=='' &&sec==='overview'&&s[0]==='messages'?(d.messages||[]).length:0;
  const b=h('button',{type:'button',class:s[0]===cur?'on':''},s[1]+(n?' ('+n+')':''));
  b.onclick=function(){subs[sec]=s[0];saveSubs();render()};pills.append(b)}
 box.append(pills);
 if(PAGE_HELP[key])box.append(h('div',{class:'mute small pagehelp'},PAGE_HELP[key]));
 misfitLines(box,d,function(g,s){return g===sec&&s===cur});
 const page=h('section');
 if(made&&made[key])page.append(made[key]);else if(PAGES[key])PAGES[key](page,d);
 box.append(page);return box}

/* ---------- cards that were part of the long Apps page ---------- */
/** Which apps can be used at all, and what happens to new ones. */
function renderAppsRule(m,dv){
 const c=dv.config,save=async function(msg){try{await saveConfigFor(dv,msg)}catch(e){snack(e.message,1)}render()};
 const card=h('div',{class:'card'},h('h2',null,'Which apps can be used?'));
 card.append(choiceList([['no','Every app, except what I block','New and existing apps work until you block them.'],['yes','Only the apps I allow','Everything else is closed. Phone, Settings and other protected parts always work.']],c.blockUnlisted?'yes':'no',function(v){
  if(v==='yes'&&!confirm('Block every app that is not set to Allow? Make sure Phone, Messages and Maps are set to Allow first (tap them under All apps).'))return;
  c.blockUnlisted=v==='yes';save(c.blockUnlisted?'Everything is blocked except the apps you allow.':'Everything is allowed except the apps you block.')}));
 card.append(simpleSwitch('New apps wait for my approval','A new app stays hidden until you allow it.',!!c.approveNew,function(on){c.approveNew=on;save(on?'New apps will wait for you.':'New apps appear by themselves.')}));
 card.append(simpleSwitch('Keep Settings closed','Opening Settings goes back to the home screen. To use it yourself, pause everything first.',!!c.lockSettings,function(on){c.lockSettings=on;save(on?'Settings is closed on the phone from the next check-in.':'Settings opens normally.')}));
 if(!dv.isWindows&&!dv.isBrowser)card.append(simpleSwitch('Blocked apps keep their place','They stay on the home screen, grey, and open our page. Off: they disappear, and come back somewhere else when you open them again.',!!c.keepPlace&&!(c.phonePlan&&c.phonePlan.look==='hide'),function(on){c.keepPlace=on;if(c.phonePlan)c.phonePlan=Object.assign({},c.phonePlan,{look:on?'page':'hide'});save(on?'Blocked apps stay in their place from now on. Ones that are hidden now come back once, grey.':'Blocked apps disappear from the phone.')}));
 if(!dv.isWindows&&!dv.isBrowser)card.append(simpleSwitch('Blocked apps can’t go online either',(c.blockNetworks!==false&&c.networkFilterOff?'Waits: this needs the website filter, and that is off. ':'')+'A blocked Instagram also closes Instagram’s website and servers, so a modded copy like Piko can be installed but won’t load.'+(((dv.applied||{}).netOff||[]).length?' Closed now: '+dv.applied.netOff.join(', ')+'.':''),c.blockNetworks!==false,function(on){c.blockNetworks=on;save(on?'The websites and servers of blocked apps are closed too.':'Only the apps themselves are blocked. Their websites and modded copies work.')}));
 m.append(card)}
/** An app file from this computer, or from a link; removing an app by its package name. */
function renderApkInstall(m,dv){
  const appBox=h('div',{class:'card'},h('h2',null,'Install an APK'));const ar=h('div',{class:'row',style:'margin-top:8px'});
  const file=h('input',{type:'file',accept:'.apk,application/vnd.android.package-archive',style:'display:none'});
  file.onchange=async function(){const f=file.files[0];file.value='';if(!f)return;
   try{const room=await call('GET','/api/apk/room');if(f.size>2*1024*1024*1024){snack('That app is '+Math.round(f.size/1048576)+' MB; the most the Pi takes is 2 GB.',1);return}if(typeof room.free==='number'&&f.size>room.free){snack('Not enough room on the Pi: the app is '+Math.round(f.size/1048576)+' MB and '+Math.max(0,Math.round(room.free/1048576))+' MB is free. Uploads older than a week are removed by themselves.',1);return}}catch(e){}
   const say=function(t,bad){note.textContent=t;note.style.color=bad?'var(--error)':'';snack(t,bad)};
   say('Uploading '+f.name+'… Keep this page open.');window.__sending=(window.__sending||0)+1;
   const put=function(){return new Promise(function(ok,bad){const x=new XMLHttpRequest();x.open('PUT','/api/apk?name='+encodeURIComponent(f.name));let shown=-1;
     x.upload.onprogress=function(e){if(!e.lengthComputable)return;const p=Math.floor(e.loaded*100/e.total);if(p>=shown+10||p===100){shown=p;say('Uploading '+f.name+': '+p+'%. Keep this page open.')}};
     x.onload=function(){let r={};try{r=JSON.parse(x.responseText)}catch(e){}if(x.status>=200&&x.status<300)ok(r);else bad(new Error(r.error||('Upload failed (HTTP '+x.status+')')))};
     x.onerror=function(){const e=new Error('Upload failed: the connection to the Pi dropped.');e.dropped=true;bad(e)};x.send(f)})};
   try{let j=null;for(let t=0;!j;t++){try{j=await put()}catch(e){if(!e.dropped||t>=3)throw e;say('The connection dropped. Trying again…');await new Promise(function(r){setTimeout(r,8000)})}}
    await call('POST','/api/devices/'+dv.id+'/command',{type:'install',args:{apkId:j.id,grantAll:grantChk.checked}});say(f.name+' was sent. The phone installs it '+pickupNext()+'.');load()}catch(e){say(f.name+' was not sent to the phone. '+e.message,1)}finally{window.__sending--}};
  const note=h('div',{class:'small',role:'status',style:'margin-top:8px'});
  const grantChk=h('input',{type:'checkbox'});grantChk.checked=true;
  const onPi=!state.server||state.server.runtime==='pi'||!state.server.primary;
  if(onPi)ar.append(file,btn('Upload APK from this computer…','',async function(){file.click()}));
  else appBox.append(h('div',{class:'mute',style:'margin-top:6px'},'Uploading an app (any size) works on the Raspberry Pi dashboard. Open the Pi from the Server page, or install from a link below.'));
  ar.append(btn('Install from link…','tonal',async function(){const url=prompt('Direct https:// link to an APK file');if(!url)return;await call('POST','/api/devices/'+dv.id+'/command',{type:'install',args:{url:url,grantAll:grantChk.checked}});snack('Install queued. The phone runs it '+pickupNext()+'.');load()}));
  ar.append(btn('Uninstall by package…','outline',async function(){const p=prompt('Package name to uninstall');if(!p)return;await call('POST','/api/devices/'+dv.id+'/command',{type:'uninstall',args:{packageName:p}});snack('Uninstall queued. The phone runs it '+pickupNext()+'.');load()}));
  appBox.append(ar,note,h('label',{class:'row',style:'margin-top:10px;gap:8px;align-items:center;cursor:pointer'},grantChk,h('span',null,'Give it every permission it asks for (nothing to tap on the phone)')),
   h('div',{class:'mute small',style:'margin-top:8px'},'Upload an app file (up to 2 GB) or paste a link. The phone installs it by itself. Uploads are kept for a week.'));
  m.append(appBox);
}
/** Every permission for an app that is already on the phone. */
function renderGivePermissions(m,dv){
  const permBox=h('div',{class:'card'},h('h2',null,'Give an app every permission'),
   h('div',{class:'mute'},'The app gets everything it can ask for, and it can’t be taken back on the phone. Some of it needs the screen on and unlocked; the phone finishes by itself. The result is in the activity log.'));
  const permSel=h('select',{style:'flex:1;min-width:200px'});permSel.append(new Option('Choose an app…',''));
  for(const a of (dv.packages||[]).filter(function(x){return x.p!==SELF_PACKAGE}).slice().sort(function(x,y){return String(x.l||x.p).localeCompare(String(y.l||y.p))}))permSel.append(new Option((a.l||a.p)+' ('+a.p+')',a.p));
  permBox.append(h('div',{class:'row',style:'margin-top:10px;gap:8px;flex-wrap:wrap'},permSel,btn('Give every permission','',async function(){
   const p=permSel.value;if(!p){snack('Choose an app first.',1);return}
   try{await call('POST','/api/devices/'+dv.id+'/command',{type:'grantAll',args:{packageName:p}});snack('Sent. The phone does it '+pickupNext()+'; the result shows in the activity log.')}catch(e){snack(e.message,1)}})));
  const lastGrant=(dv.results||[]).slice().reverse().find(function(r){return r.type==='grantAll'});
  if(lastGrant)permBox.append(h('div',{class:'mute small',style:'margin-top:8px'+(lastGrant.ok?'':';color:var(--error)')},'Last time: '+lastGrant.msg));
  m.append(permBox);
}
/** One-time codes tied to this phone: install one app, take LockGuard off, open one website. */
function renderPhoneCodes(m,dv){
  const codeBox=h('div',{class:'card'},h('h2',null,'Codes for this phone'),
   h('div',{class:'mute'},'Locked to this phone — giving the code to a different phone does nothing. Valid 1 hour, one use.'));
  const out=h('div',{style:'margin-top:10px'});
  const paintCode=function(c){out.textContent='';if(!c||c.at+3600e3<Date.now())return;
   out.append(h('div',{class:'code'},c.code),
    h('div',{class:'mute small'},(c.type==='freebrowse'?'Opens one blocked website for '+c.minutes+' minutes: typed in "I have a code" on the blocked page.':'Type on this phone: '+(c.type==='install'?'Install an app.':'Remove LockGuard.'))+' Made '+ago(c.at)+'. It works for one hour from then, one time.'))};
  const genCode=async function(type,minutes){
   const r=await call('POST','/api/codes',{type:type,deviceId:dv.id,minutes:minutes});
   const c={type:type,code:r.code,minutes:r.minutes,at:Date.now()};rememberCode(dv.id,c);paintCode(c);if(r.also){snack(r.also);load()}};
  paintCode(codeMemo[dv.id]);
  codeBox.append(h('div',{class:'row',style:'margin-top:8px'},
   btn('Install code','',function(){genCode('install')}),
   btn('Website code','outline',async function(){
    const v=await ask('Open one website for how long?',[{key:'minutes',label:'Duration',options:[['15','15 minutes'],['30','30 minutes'],['60','1 hour'],['120','2 hours'],['240','4 hours']],value:'60'}],'Generate');
    if(!v)return;genCode('freebrowse',parseInt(v.minutes,10))})),out);
  m.append(codeBox);
}
/** Home screen mode: only the allowed apps, on LockGuard's own home screen. */
function renderKiosk(m,dv){
  const hsCard=h('div',{class:'card'},h('h2',null,'Home screen mode'));
  hsCard.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Only allowed apps can be opened'),
   h('div',{class:'mute'},'Only the apps you allow show on the home screen, plus Settings. Calls and texts still work. An app you did not allow has no icon but stays installed. The master code on the phone can turn this off too.')),
   sw(dv.config.homeScreen,async function(on){
    if(on&&!confirm('Turn on Home screen mode on this phone? First make sure the apps the person needs (phone, messages, maps…) are set to Allow on the Apps tab, because only those will appear.')){render();return}
    dv.config.homeScreen=on;
    // Soft block only means anything while this switch is on; off a leftover "soft" app would be
    // stuck invisible in App rules (no button shows it as selected) instead of back at Default.
    if(!on)for(const pkg in dv.config.apps)if(dv.config.apps[pkg].mode==='soft')delete dv.config.apps[pkg];
    try{await saveConfigFor(dv,on?'Home screen mode on. The phone switches '+pickup()+'.':'Home screen mode off.')}catch(e){snack(e.message,1)}render()})));
  hsCard.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Hide the Administrator button'),
   h('div',{class:'mute'},'Takes the Administrator button off the home screen. To get back in, dial *#*#636#*#* on the phone, or turn this off here.')),
   sw(dv.config.hideKioskAdmin,async function(on){dv.config.hideKioskAdmin=on;try{await saveConfigFor(dv,'Saved. The phone applies it '+pickup()+'.')}catch(e){snack(e.message,1)}render()})));
  m.append(hsCard);
  const smCard=h('div',{class:'card'},h('h2',null,'Settings Menu'),
   h('div',{class:'mute'},'What opens under Settings on the home screen. It always shows, and it is the only way to Settings while this is on. Choose its parts on the phone itself.'));
  smCard.append(h('div',{style:'margin-top:8px'},btn('Open Phone settings → Settings menu','outline',function(){goTo('device','menu')})));
  m.append(smCard);
 if(!dv.config.homeScreen)return;
 // Only while it is on: "Soft block" (no icon, still installed) exists only here.
 const list=h('div',{class:'card'},h('h2',null,'Allowed apps'),h('div',{class:'mute'},'What shows on the home screen. Soft block: no icon there, but the app stays installed.'));
 for(const a of dv.packages.filter(function(x){return x.p!==SELF_PACKAGE}).sort(function(a,b){const f=function(x){return cur(dv,x.p).mode==='allow'?0:1};return f(a)-f(b)||(a.l||a.p).localeCompare(b.l||b.p)}))list.append(appRow({p:a.p,l:a.l,s:a.s,prot:a.protected,hiddenOn:a.h?1:0},dv));
 m.append(list)}
/** Where is the phone right now? */
function renderFindNow(m,d){
 const locCard=h('div',{class:'card'},h('h2',null,'Where is the phone now?'),
  h('div',{class:'mute'},'Finds the phone once, right now.'));
 locCard.append(h('div',{style:'margin-top:8px'},btn('Find now','tonal',async function(){
  await call('POST','/api/devices/'+d.id+'/command',{type:'locate',args:{}});
  snack('Asked the phone to find itself. It reports back '+pickupNext()+' -- tap Refresh after a moment.');load()})));
 const lastFix=d.results.slice().reverse().find(function(r){return r.type==='locate'});
 if(!lastFix)locCard.append(h('div',{class:'mute small',style:'margin-top:8px'},'Not found yet.'));
 else if(!lastFix.ok)locCard.append(h('div',{class:'mute small',style:'margin-top:8px'},'Last attempt failed: '+lastFix.msg));
 else{
  let fix=null;try{fix=JSON.parse(lastFix.msg)}catch(e){}
  if(fix)locCard.append(h('div',{style:'margin-top:8px'},
   h('div',null,fix.lat.toFixed(6)+', '+fix.lon.toFixed(6)+' (accurate to about '+Math.round(fix.accuracy)+'m)'),
   h('div',{class:'mute small'},'As of '+ago(lastFix.at)+'.'),
   h('a',{href:'https://maps.google.com/?q='+fix.lat+','+fix.lon,target:'_blank',rel:'noopener',style:'display:inline-block;margin-top:4px'},'Open in Google Maps ↗')));
  else locCard.append(h('div',{class:'mute small',style:'margin-top:8px'},'Could not read the last result.'))}
 m.append(locCard)
}
`;
