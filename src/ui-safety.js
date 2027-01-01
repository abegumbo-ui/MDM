// Protection and health check, message alerts, screenshots, remote control. Part of the dashboard page (see ui.js, which puts the parts together). Plain page script and CSS: no imports here.
export const UI_SAFETY = String.raw`
/* ---------- Safety: health check, message alerts, screenshots ---------- */
const GROUP_HELP={
 overview:'How the phone is doing, a ready-made setup to start from, and messages the phone sent you.',
 safety:'Is everything working on the phone, alerts about worrying chats, and a look at the screen.',
 apps:'Which apps the phone can open, and the home screen.',
 time:'How long the phone was used, and limits like bedtime.',
 browser:'Which websites can open, and how strict the filter is.',
 calls:'Who can call the phone and whom it can call, contacts, and the call and text lists.',
 internet:'Wi-Fi, blocking or allowing single sites by name, and which apps may use the internet.',
 security:'Screen lock, a PIN for the LockGuard app, your administrator code, and restrictions so the phone cannot be changed or reset.',
 device:'Location, buttons on the phone, updates, and controls like restart.'};
/** What is not working on the phone, in plain words with how to fix it. level: bad (must fix) / warn (should fix). */
function healthProblems(d){
 const out=[],i=d.info||{},c=d.config||{};
 if(d.released)return out;
 const add=function(level,what,fix,act){out.push({level:level,what:what,fix:fix,act:act||null})};
 if(d.syncPaused)add('bad','The phone is not connected to the dashboard (turned off on the phone itself).','On the phone: open LockGuard → Administrator, and turn the connection back on.');
 else if(!isOnline(d)&&!withPi(d))add(d.lastSeen&&Date.now()-d.lastSeen<6*3600000?'warn':'bad','The phone has not checked in for '+ago(d.lastSeen).replace(' ago','')+'.','Make sure the phone is on and has Wi-Fi or mobile data. Everything you set keeps working on the phone meanwhile.');
 if(i.deviceOwner===false)add('bad','LockGuard is not in full control of the phone, so most settings cannot work.','Set the phone up again with the QR code (Add device → step by step).');
 if(d.genuine&&d.genuine.kind==='changed')add('bad','The LockGuard on this phone is not the real one.',d.genuine.why+' Remove it and install LockGuard again from Add device.');
 else if(d.genuine&&d.genuine.kind==='unproven')add('warn','This phone could not prove that its LockGuard is the real one, so the dashboard inside the phone stays off.',d.genuine.why+' Your settings keep working. Some older phones can never prove it.');
 const needFilter=(c.browserFilter&&c.browserFilter!=='off')||c.safeSearch||(c.youtubeDns&&c.youtubeDns!=='off')||c.internetOnlyApps;
 if(needFilter&&!c.networkFilterOff&&i.filterRunning===false)add('bad','The website filter is not running on the phone.','Restart the phone. If this stays red, update LockGuard (Apps → Updates).');
 const needA11y=c.messageAlerts||(c.inAppBrowsers&&c.inAppBrowsers!=='off')||c.blockWaStatus||c.blockWaChannels||(d.shots&&d.shots.length)||(d.config&&d.config.wholeAppBlocklist&&d.config.wholeAppBlocklist.length);
 // Accessibility is what blocks apps, counts screen time and switches usage access on: always worth a red line when it is off.
 if(i.accessibility===false)add('bad','LockGuard\'s accessibility is off, so blocked apps, screen time, usage access'+(needA11y?', message alerts, screenshots and WhatsApp controls':'')+' cannot work.','LockGuard switches it on by itself on phones set up with the Setup program. If not, the phone asks for it on a full screen. Quickest fix: run the Setup program again.','fix');
 if((c.locationEvery||c.speedAlert||(c.locationTimes||[]).length)&&i.locationPerm===false)add('bad','Location is not allowed for LockGuard yet, so it cannot tell where the phone is.','LockGuard gives itself Location and turns Location on by itself. Tap Fix now to make it try right away.','fix');
 const stc=c.screenTime||{};
 // Android has no way for an app to switch usage access on: LockGuard's accessibility presses that switch. With accessibility off, Fix now cannot work, so say why instead of offering it.
 if(i.secureSettings===false&&i.accessibility!==false)add('warn','LockGuard does not hold its special right yet, so if accessibility is switched off it cannot switch it back on by itself.','On Android 11 or newer it gives itself this right: the phone has to be unlocked and on Wi-Fi, and must not be touched for half a minute. Tap Fix now to do it right away.','fix');
 if(i.usageAccess===false&&i.accessibility===false)add('warn','Usage access is off on the phone, and LockGuard cannot switch it on while its accessibility is off (it uses accessibility to press that switch).','Fix accessibility first (the red line above); usage access then switches on by itself.');
 else if(i.usageAccess===false)add('warn','Usage access is off on the phone.','LockGuard switches it on by itself (its accessibility presses the switch while the phone is unlocked). Tap Fix now to make it try right away.','fix');
 if(i.batteryUnrestricted===false)add('warn','The phone\'s battery saver may put LockGuard to sleep, so it checks in late.','LockGuard sets its own battery to Unrestricted by itself. Tap Fix now to make it try right away.','fix');
 if(i.advancedProtection===true&&i.accessibility===false)add('warn','Android\'s Advanced Protection is on. From Android 17 on it keeps some apps from using Accessibility.','That may be why LockGuard\'s is off. On the phone: Settings, Security and privacy, Advanced Protection, switch it off.');
 if(needsUpdate(d))add('warn','A newer LockGuard is available.',(c.autoUpdate===true?'It will also update by itself. Tap Update now to do it right away.':'Tap Update now. It installs by itself. (Automatic updates are off for this phone: Apps → Updates.)'),'update');
 if(i.battery&&i.battery.pct<=15&&!i.battery.charging)add('warn','The battery is at '+i.battery.pct+'%.','Charge the phone.');
 if(i.screenLock===false)add('warn','The phone has no screen lock, so anyone who picks it up can use it.','Locks and codes → Locks → Set PIN.');
 if(i.pinControl===false&&i.screenLock!==false&&i.deviceOwner)add('warn','PIN control is not on, so Set PIN and Remove screen lock from here will not work yet.','Open this phone\'s Locks and codes → Locks and press "Turn on PIN control": a prompt appears on the phone and its current lock is entered once.');
 if(i.filterRunning===undefined&&i.deviceOwner)add('warn','This phone has an older LockGuard that does not report everything the health check looks at.','Tap Update now.','update');
 for(const x of d.misfits||[])if(!x.soft)out.push({level:'warn',what:x.what,fix:x.why,act:'mis',mis:x});
 return out}
/* ---------- settings that do nothing, or work against each other (fits.js finds them) ---------- */
/** One press puts it right; without one, the words say what to do. */
function misfitFix(d,x){return x.fix?btn(x.fix.label,'tonal',async function(){putPatch(d.config,JSON.parse(JSON.stringify(x.fix.patch)));try{await saveConfigFor(d,'Done.')}catch(e){snack(e.message,1)}render()}):null}
/** On the page of the setting itself, on top. where: (group, tab) => is it about this page? */
function misfitLines(box,d,where){
 for(const x of d.misfits||[])if((x.at||[]).some(function(a){return where(a[0],a[1],x)}))box.append(h('div',{class:'card warnline noindex misfit'},h('div',{style:'font-weight:500'},x.what),h('div',{class:'mute'},x.why),x.fix?h('div',{class:'row',style:'margin-top:10px;justify-content:flex-start'},misfitFix(d,x)):null))}
/** "What's on for this phone": every rule in force, one plain line each, each opening its own tab. */
function whatsOnRows(d){
 const c=d.config||{},st=c.screenTime||{},now=Date.now(),rows=[];
 const add=function(icon,text,g,s){rows.push([icon,text,g,s])};
 const lvl={off:'Approved sites only',moderate:'Moderate filter (adult, gambling, drugs, scams, piracy blocked)',strict:'Strict filter (Moderate plus social media)',custom:'Open web (only the chosen kinds of site are closed)'}[c.browserFilter||'off'];
 add('🌐','Websites: '+lvl+(c.safeSearch?', SafeSearch forced':'')+(c.youtubeDns&&c.youtubeDns!=='off'?', YouTube restricted':''),'browser','access');
 if((c.pauseUntil||0)>now)add('⏸','Web filtering paused until '+hl(c.pauseUntil),'overview','status');
 if((c.internetOffUntil||0)>now)add('📵','Internet off until '+hl(c.internetOffUntil),'overview','status');
 if(c.internetOnlyApps)add('🔌','Internet only for '+(c.internetApps||[]).length+' chosen apps','internet','appnet');
 if(st.dailyLimit)add('⏱','Daily screen time: '+fmtMin(st.dailyLimit)+(st.weekendLimit?' ('+fmtMin(st.weekendLimit)+' on chosen days)':''),'time','limits');
 if(st.bedtime)add('🌙','Bedtime '+bedText(st.bedtime),'time','hours');
 if(st.schoolTime)add('🏫','School time '+bedText(st.schoolTime),'time','hours');
 const al=Object.keys(st.appLimits||{}).length;if(al)add('⏳',al+' app'+(al===1?' has':'s have')+' its own time limit','time','limits');
 const groups=(c.blockAppGroups||[]).map(function(g){return kindName(g)});if(groups.length)add('🚫','Closed kinds of apps: '+groups.join(', '),'apps','rules');
 const blockedApps=Object.values(c.apps||{}).filter(function(a){return a.mode==='block'}).length;if(blockedApps)add('🚫',blockedApps+' app'+(blockedApps===1?'':'s')+' blocked one by one','apps','regular');
 if(c.approveNew)add('✋','New apps wait for you to allow them','apps','rules');
 const parts=(c.blockedParts||[]).length;if(parts)add('🧩',parts+' part'+(parts===1?'':'s')+' of apps blocked (Tap to block)','apps','blocking');
 if(c.blockWaStatus||c.blockWaChannels)add('💬','WhatsApp: '+[c.blockWaStatus?'Status closed':'',c.blockWaChannels?'Channels closed':''].filter(Boolean).join(', '),'apps','rules');
 if(c.inAppBrowsers&&c.inAppBrowsers!=='off')add('🔗','Web pages inside apps: '+(c.inAppBrowsers==='all'?'all closed':'browser pages closed'),'browser','apps');
 if(c.callsIn&&c.callsIn!=='all'||c.callsOut&&c.callsOut!=='all')add('📞','Calls limited to '+(c.callsIn==='list'||c.callsOut==='list'?'allowed numbers':'contacts and allowed numbers'),'calls','rules');
 if(c.messageAlerts)add('🔔','Message alerts on (the child is told)','safety','msgalerts');
 if(c.recordSearches)add('🔎','Searches are kept (the child is told)','browser','history');
 if(c.recordSites)add('📄','Sites visited are kept','browser','history');
 if(c.locationEvery)add('📍','Location noted every '+c.locationEvery+' minutes','device','location');
 if((c.locationTimes||[]).length)add('📍','Tells you where it is at '+c.locationTimes.map(function(x){return clock12(x.time)}).join(', '),'device','location');
 if(c.speedAlert)add('🚗','Tells you when it goes over '+c.speedAlert+' mph','device','location');
 return rows}
/** The New look's status page: five lines (Web, Apps, Time, Calls, Safety), each opens to what is set there. */
const STATUS_AREAS=[['web','Web'],['apps','Apps'],['time','Time'],['calls','Calls and texts'],['safety','Safety']];
const AREA_OF={browser:'web',internet:'web',overview:'web',apps:'apps',time:'time',calls:'calls',safety:'safety',device:'safety',security:'safety'};
function essStatus(box,d){
 const rows=whatsOnRows(d),sum=homeSummary(d);
 const line={web:sum.browser+(sum.internet&&sum.internet!=='On'?' · Internet: '+sum.internet:''),apps:sum.apps,time:sum.time,calls:sum.calls,safety:sum.safety};
 const card=h('div',{class:'card foldcard'},h('h2',null,'What is on for this phone'));
 for(const a of STATUS_AREAS){
  const mine=rows.filter(function(r){return AREA_OF[r[2]]===a[0]});
  const det=h('details',{class:'more',open:open['st-'+a[0]]?'':null});
  det.ontoggle=function(){open['st-'+a[0]]=det.open};
  det.append(h('summary',null,h('span',{class:'grow'},h('span',{style:'font-weight:600'},a[1]),h('span',{class:'mute small'},line[a[0]]||''))));
  if(!mine.length)det.append(h('div',{class:'mute small',style:'padding:4px 4px 10px'},'Nothing special is set here.'));
  for(const r of mine){const ln=signLine(r[0],r[1]);ln.style.cursor='pointer';ln.onclick=function(){goTo(r[2],r[3]);window.scrollTo(0,0)};det.append(ln)}
  card.append(det)}
 box.append(card)}
/** What keeps someone from getting around LockGuard: [setting, what it stops]. The same list a new phone starts with (NEW_PHONE_LOCKS). */
const CORE_LOCKS=[['factoryResetDisabled','Factory reset from Settings'],['safeBootDisabled','Safe mode'],['debuggingDisabled','Developer options and USB debugging'],['vpnConfigDisabled','Another VPN instead of the filter'],['installUnknownSourcesDisabled','Apps from outside the Play Store'],['addUserDisabled','A second user on the phone'],['networkResetDisabled','Resetting the network settings'],['oemUnlockDisabled','Unlocking the bootloader'],['privateDnsDisabled','Private DNS'],['dateTimeDisabled','Moving the clock to get more time'],['addManagedProfileDisabled','A work profile'],['addCloneProfileDisabled','A second copy of an app'],['addPrivateProfileDisabled','A private space']];
/**
 * Is this way around LockGuard shut on this phone, whatever our own switch says? The phone itself says what Android keeps shut (info.shut). Besides that:
 * a phone run by LockGuard can't have a work profile, app copies or a private space (Android sees to it); with Private DNS nothing opens at all, so it
 * is no way around the filter; the clock is locked by itself as soon as there is a time limit; the bootloader is unlocked in Developer options; and a network
 * reset leaves the filter alone when other VPNs are not allowed.
 */
function shutAnyway(d,k){
 const i=d.info||{},r=(d.config||{}).restrictions||{};
 if((i.shut||[]).indexOf(k)>=0)return true;
 if(k==='privateDnsDisabled'||k==='dateTimeDisabled')return true;
 if(k==='addManagedProfileDisabled'||k==='addCloneProfileDisabled'||k==='addPrivateProfileDisabled')return i.deviceOwner===true;
 if(k==='oemUnlockDisabled')return !!r.debuggingDisabled;
 if(k==='networkResetDisabled')return !!r.vpnConfigDisabled;
 return openByPlan(d,k)}
/** Said instead of a warning: on that plan it is meant to be so, and it is no lock that is missing. */
const INSTALLS_OK='They can install any app they want, also from outside the Play Store. That is how this plan works.';
/** Left open by the plan itself: "Only adult sites blocked" lets them install app files. Not a hole to warn about, but not closed either. */
function openByPlan(d,k){return k==='installUnknownSourcesDisabled'&&!!d.plan&&d.plan.id==='porn'&&!((d.config||{}).restrictions||{})[k]}
/** The ways that are open: [the ones to tell about, the ones the parent left open on purpose]. */
function openWays(d){
 const c=d.config||{},r=c.restrictions||{},left=c.waysLeft||[],all=CORE_LOCKS.filter(function(x){return !r[x[0]]&&!shutAnyway(d,x[0])});
 return [all.filter(function(x){return left.indexOf(x[0])<0}),all.filter(function(x){return left.indexOf(x[0])>=0})]}
/** Close the ones given, or leave them open and say no more about it. */
async function closeWays(d,list){d.config.restrictions=Object.assign({},d.config.restrictions);for(const x of list)d.config.restrictions[x[0]]=true;d.config.waysLeft=(d.config.waysLeft||[]).filter(function(k){return !d.config.restrictions[k]});await saveConfigFor(d,'Closed. The phone applies it '+pickup()+'.');render()}
async function leaveWays(d,list){d.config.waysLeft=[...new Set((d.config.waysLeft||[]).concat(list.map(function(x){return x[0]})))];await saveConfigFor(d,'OK. They stay open, and this is not brought up again.');render()}
/** Protection score: every way around LockGuard, whether it is closed, and one button that closes them. */
function renderProtection(m,d){
 if(d.isBrowser||d.isWindows)return;
 const i=d.info||{},r=(d.config||{}).restrictions||{};
 const parts=[['LockGuard is the phone\'s manager',i.deviceOwner===true],['Accessibility is on',i.accessibility===true],['It can switch accessibility back on by itself',i.secureSettings===true],['Usage access is on',i.usageAccess===true],['The website filter is running',i.filterRunning===true],['Battery saver leaves LockGuard alone',i.batteryUnrestricted===true],['The phone has a screen lock',i.screenLock===true],['An administrator code is set',!!d.masterSet]];
 const ways=openWays(d),openLocks=ways[0],isOpen=function(k){return ways[0].concat(ways[1]).some(function(x){return x[0]===k})};
 const all=parts.map(function(p){return p[1]}).concat(CORE_LOCKS.filter(function(x){return !openByPlan(d,x[0])}).map(function(x){return !openLocks.some(function(y){return y[0]===x[0]})}));
 const good=all.filter(Boolean).length,pct=Math.round(100*good/all.length);
 const col=pct>=90?'var(--ok)':pct>=60?'var(--warn)':'var(--error)';
 const card=h('div',{class:'card'},h('h2',null,'Protection'),
  h('div',{class:'row',style:'align-items:baseline;gap:10px'},h('span',{style:'font-size:30px;font-weight:600;color:'+col},pct+'%'),h('span',{class:'mute'},good+' of '+all.length+' checks are fine')),
  h('div',{style:'height:8px;border-radius:4px;background:var(--outline-variant);margin:8px 0 12px;overflow:hidden'},h('div',{style:'height:100%;width:'+pct+'%;background:'+col})));
 if(can('security')&&openLocks.length)card.append(h('div',{class:'row',style:'margin-bottom:8px'},
  btn(openLocks.length===1?'Close it':'Close all '+openLocks.length,'',function(){if(openLocks.some(function(x){return x[0]==='debuggingDisabled'})&&!confirm('This blocks Developer options too. USB debugging stops, so a computer can no longer install or fix anything on this phone. You can switch it back here.'))return;return closeWays(d,openLocks)}),
  btn('Leave '+(openLocks.length===1?'it':'them')+' open','outline',function(){return leaveWays(d,openLocks)})));
 const line=function(ok,t){return signLine(ok?'✅':'⚠️',t)};
 for(const x of openLocks)card.append(line(false,'Still possible: '+x[1]));
 for(const p of parts)if(!p[1])card.append(line(false,'Not yet: '+p[0]));
 const done=h('details',{class:'more',style:'margin-top:10px'},h('summary',null,'Closed ('+good+')'));
 for(const x of ways[1])done.append(line(true,x[1]+': left open by you'));
 for(const x of CORE_LOCKS)if(!isOpen(x[0])&&!openByPlan(d,x[0]))done.append(line(true,x[1]+(r[x[0]]?'':': nothing to do, the phone or LockGuard sees to it')));
 for(const p of parts)if(p[1])done.append(line(true,p[0]));
 if(CORE_LOCKS.some(function(x){return openByPlan(d,x[0])}))card.append(signLine('ℹ️',INSTALLS_OK));
 card.append(done);
 if(i.setupHold)card.append(h('div',{class:'mute small',style:'margin-top:8px'},'Setup is still finishing: Developer options are blocked 10 minutes after LockGuard was installed.'));
 if(can('internet'))card.append(simpleSwitch('Cut the internet if the filter stops','No internet at all without the filter, not even in the seconds it restarts. Apps set to Not filtered still connect.'+(d.config.filterLockdown&&i.filterLockdown===false?' The phone has not switched it on yet.':''),
  !!d.config.filterLockdown,async function(on){d.config.filterLockdown=on;try{await saveConfigFor(d,on?'Cut the internet if the filter stops: on.':'Internet keeps working if the filter stops.')}catch(e){snack(e.message,1)}render()}));
 m.append(card)}
/** The last changes to this phone's settings, each with a way back to how everything stood before it. */
function renderConfigHistory(m,d){
 if(d.isBrowser||d.isWindows)return;
 const card=h('div',{class:'card'},h('h2',null,'Settings history'),h('div',{class:'mute'},'The last 20 changes. Going back restores every setting of this phone to how it was just before that change, later changes included. Going back is itself a change, so you can undo it too.'));
 const box=h('div',{style:'margin-top:8px'});
 const show=async function(){box.replaceChildren(h('div',{class:'mute small'},'Loading...'));
  try{const j=await call('GET','/api/devices/'+d.id+'/config-history');box.replaceChildren();
   if(!j.history.length)box.append(h('div',{class:'mute small'},'No changes kept yet. They are kept from now on.'));
   for(const x of j.history)box.append(h('div',{class:'setting',style:'align-items:flex-start'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},ago(x.at)+' · '+(x.who||'')),(x.changes||[]).slice(0,4).map(function(t){return h('div',{class:'mute small'},t)}),(x.changes||[]).length>4?h('div',{class:'mute small'},'and '+(x.changes.length-4)+' more'):null),
    btn('Go back to before this','outline',async function(){if(!confirm('Put every setting of '+d.name+' back to how it was before this change ('+ago(x.at)+')?'))return;const res=await call('PUT','/api/devices/'+d.id+'/config-history',{at:x.at});snack(res.changes.length?'Went back: '+res.changes.length+' settings changed.':'Nothing was different.');load()})))
  }catch(e){box.replaceChildren(h('div',{class:'mute small'},e.message))}};
 card.append(btn('Show','tonal',show),box);m.append(card)}
/** A code that puts a phone back on its own record: the same settings and history. */
function reconnectButton(d,out){
 return btn(d.released?'Get a reconnect code':'Reconnect this phone','tonal',async function(){
  try{const r=await call('POST','/api/codes',{type:'enroll',reconnect:true,deviceId:d.id});
   out.textContent='';out.append(h('div',null,d.released?'Set the phone up with LockGuard like a new phone. When it asks for a code, type this one:':'On the phone, open LockGuard (dial *#*#636#*#* if its icon is hidden), press “Reconnect to the dashboard” if it shows it, and type this code:'),
    h('div',{style:'font-size:28px;font-weight:700;letter-spacing:3px;margin:6px 0'},r.code),h('div',null,'It works once, for 1 hour. The phone comes back to this same page, with its settings and history.'))}catch(e){snack(e.message,1)}})}
function deletePhoneButton(d){
 return btn(d.released?'Delete device':'I no longer have this phone','outline',async function(){
  if(!confirm(d.released?'Delete this phone from the dashboard? Its settings go with it. You can undo this for 30 days under Devices → Recently deleted.'
   :'Only for a phone that is lost or broken. Deleting does NOT free it: LockGuard stays on it and keeps its rules. If you still have the phone, press Cancel and use Release device. Delete it anyway? You can undo this for 30 days under Devices → Recently deleted.'))return;
  try{await call('DELETE','/api/devices/'+d.id+(d.released?'':'?lost=1'));location.hash='devices'}catch(e){snack(e.message,1)}})}
function releasedCard(box,d){
 const out=h('div',{class:'mute',style:'margin-top:8px'});
 box.append(h('div',{class:'card'},h('h2',null,'This phone was released'),h('div',{class:'mute'},'LockGuard let it go '+ago(d.released)+'. Nothing is blocked on it now. Its settings are kept here in case you want it back.'),
  can('dangerous')?h('div',{class:'row',style:'margin-top:12px;justify-content:flex-start'},reconnectButton(d,out),deletePhoneButton(d)):null,out))}
function renderHealthSummary(box,d){
 if(d.released){releasedCard(box,d);return}
 const p=healthProblems(d);if(!p.length)return;
 const bad=p.filter(function(x){return x.level==='bad'}).length;
 box.append(h('div',{class:'card',style:'border-color:var(--'+(bad?'error':'warn')+')'},h('h2',null,bad?bad+(bad===1?' thing needs fixing':' things need fixing'):'Something to look at'),
  h('div',{class:'mute'},p[0].what),h('div',{class:'row',style:'margin-top:8px'},btn('Open the health check','tonal',function(){goTo('safety','health')}),
   p.some(function(x){return x.act==='update'})&&can('device')&&!d.isBrowser?btn('Update now','',function(){updateNow(d)}):null,
   p.some(function(x){return x.act==='fix'})&&can('apps')&&!d.isBrowser&&!d.isWindows?btn('Fix now','',function(){fixSelf(d)}):null)))}
function renderHealth(m,d){
 const p=healthProblems(d);
 const card=h('div',{class:'card'},h('h2',null,'Health check'),h('div',{class:'mute'},'Everything that has to work on the phone for your settings to work. Anything red needs fixing; it says how.'));
 if(!p.length)card.append(signLine('✅','Everything is working.'));
 for(const x of p)card.append(h('div',{class:'setting',style:'align-items:flex-start'},stIcon(x.level==='bad'?'🔴':'🟡'),
  h('div',{class:'grow'},h('div',{style:'font-weight:500'},x.what),h('div',{class:'mute small'},x.fix),x.mis&&x.mis.fix?h('div',{class:'row',style:'margin-top:8px;justify-content:flex-start'},misfitFix(d,x.mis)):null),
  x.act==='update'&&can('device')&&!d.isBrowser?btn('Update now','',function(){updateNow(d)}):null,
  x.act==='fix'&&can('apps')&&!d.isBrowser&&!d.isWindows?btn('Fix now','',function(){fixSelf(d)}):null));
 const quiet=(d.misfits||[]).filter(function(x){return x.soft});
 if(quiet.length){card.append(h('div',{style:'margin-top:12px;font-weight:500'},'Set, but doing nothing now'));
  for(const x of quiet)card.append(h('div',{class:'setting',style:'align-items:flex-start'},h('div',{class:'grow'},h('div',null,x.what),h('div',{class:'mute small'},x.why),x.fix?h('div',{class:'row',style:'margin-top:8px;justify-content:flex-start'},misfitFix(d,x)):null)))}
 const i=d.info||{},okRow=function(on,label){if(on)card.append(signLine('✅',label))};
 card.append(h('div',{style:'margin-top:12px;font-weight:500'},'Working'));
 okRow(isOnline(d),'Connected (checked in '+ago(d.lastSeen)+')');okRow(i.deviceOwner,'LockGuard is in full control');okRow(i.filterRunning,'Website filter running');
 okRow((d.config||{}).autoUpdate===true,'Updates itself (automatic updates on)');okRow(i.accessibility,'Accessibility switch on');okRow(i.batteryUnrestricted,'Battery saver leaves it alone');okRow(i.screenLock,'Screen lock set');okRow(i.usageAccess,'Usage access on (screen time can count)');
 if(!d.isBrowser&&!d.isWindows)card.append(h('div',{style:'margin-top:14px;border-top:1px solid var(--outline-variant);padding-top:10px'},simpleSwitch('Update this phone by itself','New versions install by themselves soon after they come out. Off: the phone changes only when you press Update now.',(d.config||{}).autoUpdate===true,async function(on){d.config.autoUpdate=on;try{await saveConfigFor(d,on?'Automatic updates are on for this phone.':'Automatic updates are off for this phone. It updates only when you press Update now.')}catch(e){snack(e.message,1)}render()})));
 m.append(card)}

/** Photo alerts: new photos are checked on the phone; only a line of text comes here, never the photo. */
/** What somebody did against LockGuard itself: the phone stopped it, and here is when. */
function renderAttempts(m,dv){
 const list=(dv.attempts||[]).slice().reverse(),week=list.filter(function(x){return Date.now()-x.at<7*86400000}).reduce(function(n,x){return n+(x.n||1)},0);
 const card=h('div',{class:'card'},h('h2',null,'Tried to get around it'),h('div',{class:'mute'},list.length?(week?week+(week===1?' time':' times')+' in the last 7 days. LockGuard stopped it or put it back.':'Nothing in the last 7 days.'):'Nothing so far. Wrong codes, a changed clock and opened protected pages show here.'));
 for(const x of list.slice(0,40))card.append(h('div',{class:'act noindex'},x.m+(x.n>1?' ('+x.n+' times)':'')+' · '+ago(x.at)));
 m.append(card)}
function renderNudityAlerts(m,dv){
 const c=dv.config;
 const save=async function(msg){try{await saveConfigFor(dv,msg)}catch(e){snack(e.message,1)}render()};
 const card=h('div',{class:'card'},h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Photo and video alerts (nudity)'),
  h('div',{class:'mute small'},'New photos and videos are checked on the phone itself. If one may show nudity you are told when and which folder. It is never sent to anyone.')),
  sw(c.nudityAlerts,function(on){c.nudityAlerts=on;save(on?'Photo alerts on. The phone tells the child that this is on.':'Photo alerts off.')})));
 card.append(h('div',{class:'mute small',style:'margin-top:6px'},'The child is told this is on. It checks new ones only, looks at a few moments of each video, and like every checker it is sometimes wrong. A screenshot that may show nudity is never sent.'));
 card.append(simpleSwitch('Take away notifications with such pictures','A nude picture sent in a chat doesn’t show at the top of the screen or on the lock screen. The child is told this is on.',!!c.noteImages,function(on){c.noteImages=on;save(on?'Such notifications are taken away from now on.':'Notifications are left alone.')}));
 const list=(dv.nudityAlerts||[]).slice().reverse();
 if(list.length){card.append(h('div',{style:'margin-top:10px;font-weight:500'},'Alerts ('+list.length+')'));
  for(const x of list.slice(0,50))card.append(h('div',{class:'act'},(x.note?'A notification with a picture that may show nudity, taken away'+(x.folder?' ('+x.folder+')':''):(x.video?'A video':'A photo')+' that may show nudity'+(x.folder?' in '+x.folder:''))+' · '+ago(x.at)))}
 else if(c.nudityAlerts)card.append(h('div',{class:'mute small',style:'margin-top:8px'},'No alerts.'));
 m.append(card)}
function renderMsgAlerts(m,dv){
 const c=dv.config,groups=state.messageWordGroups||{};
 if(!Array.isArray(c.messageGroups))c.messageGroups=Object.keys(groups);
 const save=async function(msg){try{await saveConfigFor(dv,msg)}catch(e){snack(e.message,1)}render()};
 const card=h('div',{class:'card'},h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Message alerts'),
  h('div',{class:'mute small'},'You get the sentence with the worrying words, who wrote it when that can be told, and in which chat, from WhatsApp, Instagram, Snapchat, texts and other chats, and from chats with an AI like ChatGPT. No other messages are sent.')),
  sw(c.messageAlerts,function(on){c.messageAlerts=on;save(on?'Message alerts on. The phone tells the child that this is on.':'Message alerts off.')})));
 card.append(h('div',{class:'mute small',style:'margin-top:6px'},'The child sees a notice that this is on. It reads only chats that are opened on the screen, not pictures or voice notes.'));
 if(c.messageAlerts){
  card.append(h('div',{style:'margin-top:12px;font-weight:500'},'Look for'));
  for(const g of Object.keys(groups)){
   card.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',null,groups[g].label),h('div',{class:'mute small'},'For example: '+groups[g].words.slice(0,4).join(', '))),
    sw(c.messageGroups.includes(g),function(on){c.messageGroups=on?c.messageGroups.concat([g]):c.messageGroups.filter(function(x){return x!==g});save('Saved.')})))}
  const own=h('textarea',{rows:3,style:'width:100%;margin-top:8px',placeholder:'Your own words or phrases, separated by commas. For example: a name, a place, a word.'});own.value=(c.messageWords||[]).join(', ');
  card.append(h('div',{style:'margin-top:12px;font-weight:500'},'Your own words'),own,h('div',{style:'margin-top:8px'},btn('Save my words','tonal',function(){c.messageWords=own.value.split(/[,\n]/).map(function(x){return x.trim()}).filter(Boolean);save('Saved. The phone gets them at its next check-in.')})))}
 m.append(card);
 m.append(h('div',{class:'card'},simpleSwitch('Tell me when they write private details','A card number, a Social Security number, a home address or a password in a chat. You get which kind and in which chat, never the number itself. The phone warns them before they send it. The child is told this is on.',!!c.privateAlerts,function(on){c.privateAlerts=on;save(on?'You will be told when private details are written in a chat.':'Off.')})));
 const list=dv.msgAlerts||[];
 const lc=h('div',{class:'card'},h('h2',null,'Found ('+list.length+')'));
 if(!list.length)lc.append(h('div',{class:'mute'},c.messageAlerts||c.privateAlerts?'Nothing found yet.':'Message alerts are off.'));
 for(const a of list.slice().reverse())lc.append(h('div',{class:'act'},h('div',null,h('b',null,a.secret?a.word.charAt(0).toUpperCase()+a.word.slice(1):'"'+a.word+'"'),' in '+(CHAT_NAMES[a.app]||SEARCH_NAMES[a.app]||String(a.app).replace(/^site:/,''))+(a.who||a.chat?' ('+(a.who||a.chat)+')':'')+' · '+ago(a.at)),a.by?h('div',{class:'small'},a.by==='me'?'Written on this phone':a.by==='them'?'Written to this phone':'Written by '+a.by):null,h('div',{class:'mute small'},a.text)));
 if(list.length)lc.append(h('div',{style:'margin-top:8px'},btn('Clear the list','outline',async function(){if(!confirm('Clear the list of found messages?'))return;await call('DELETE','/api/devices/'+dv.id+'/msg-alerts');load()})));
 m.append(lc)}
const SEARCH_NAMES={'com.android.chrome':'Chrome','org.mozilla.firefox':'Firefox','com.sec.android.app.sbrowser':'Samsung Internet','com.brave.browser':'Brave','com.microsoft.emmx':'Edge','com.google.android.youtube':'YouTube','com.google.android.googlequicksearchbox':'Google','com.familymdm.browser':'our Browser','com.pinterest':'Pinterest'};
const CHAT_NAMES={'com.whatsapp':'WhatsApp','com.whatsapp.w4b':'WhatsApp Business','org.telegram.messenger':'Telegram','com.instagram.android':'Instagram','com.facebook.orca':'Messenger','com.snapchat.android':'Snapchat','org.thoughtcrime.securesms':'Signal','com.discord':'Discord','com.zhiliaoapp.musically':'TikTok','com.google.android.apps.messaging':'Messages','com.samsung.android.messaging':'Samsung Messages','com.viber.voip':'Viber','kik.android':'Kik','com.facebook.talk':'Messenger Kids','com.groupme.android':'GroupMe','com.justalk.kids.android':'JusTalk Kids','com.textmeinc.textme':'Text Me','com.enflick.android.TextNow':'TextNow','com.google.android.apps.googlevoice':'Google Voice','com.google.android.apps.tachyon':'Google Meet','com.microsoft.teams':'Teams','com.Slack':'Slack','com.tencent.mm':'WeChat','com.imo.android.imoim':'imo','info.wizzapp':'Wizz','co.yellw.yellowapp':'Yubo','com.exutech.chacha':'HOLLA','com.twitter.android':'X','com.reddit.frontpage':'Reddit','com.roblox.client':'Roblox','com.tumblr':'Tumblr','com.openai.chatgpt':'ChatGPT','com.google.android.apps.bard':'Gemini','com.anthropic.claude':'Claude','ai.character.app':'Character.AI','com.microsoft.copilot':'Copilot','com.deepseek.chat':'DeepSeek','ai.x.grok':'Grok','ai.perplexity.app.android':'Perplexity','com.poe.android':'Poe','ai.replika.app':'Replika',texts:'a text message'};

function renderScreenshots(m,dv){
 const i=dv.info||{};
 const card=h('div',{class:'card'},h('h2',null,'See the phone\'s screen'),
  h('div',{class:'mute'},'One picture of what is on the phone’s screen now. The phone shows nothing. Kept for 7 days.'));
 if(i.canScreenshot===false)card.append(h('div',{class:'mute small',style:'margin-top:6px;color:var(--warn)'},'This phone\'s Android is too old for this (it needs Android 11 or later).'));
 card.append(h('div',{style:'margin-top:10px'},btn('Take a screenshot now','',async function(){
  const lastId=function(x){const sh=(x&&x.shots)||[];return sh.length?sh[sh.length-1].id:''};const before=lastId(dv);
  await call('POST','/api/devices/'+dv.id+'/command',{type:'screenshot',args:{}});snack('Asked the phone. This page checks for the picture by itself: seconds on the Raspberry Pi, up to a couple of minutes on the backup.');
  for(let k=0;k<45;k++){await new Promise(function(r){setTimeout(r,k<15?2000:4000)});if(openId!==dv.id)return;await load();const now2=devices.find(function(x){return x.id===dv.id});if(lastId(now2)!==before){snack('The screenshot arrived.');return}}})));
 const last=(dv.results||[]).slice().reverse().find(function(r){return r.type==='screenshot'});
 if(last&&!last.ok)card.append(h('div',{class:'mute small',style:'margin-top:8px;color:var(--error)'},'Last try did not work: '+last.msg));
 card.append(h('div',{class:'mute small',style:'margin-top:8px'},'Uses LockGuard\'s accessibility, which it keeps on by itself. Some apps (banking, some video apps) block screenshots; then the picture is black.'));
 m.append(card);
 renderAutoShots(m,dv);
 const shots=(dv.shots||[]).slice().reverse();
 const g=h('div',{class:'card'},h('h2',null,'Pictures ('+shots.length+')'));
 if(!shots.length)g.append(h('div',{class:'mute'},'None yet.'));
 const grid=h('div',{style:'display:flex;flex-wrap:wrap;gap:12px;margin-top:8px'});
 for(const s of shots){const src='/api/devices/'+dv.id+'/shots/'+s.id;
  grid.append(h('a',{href:src,target:'_blank',rel:'noopener',style:'display:block;width:160px;text-decoration:none;color:inherit'},h('img',{src:src,alt:'Screenshot',loading:'lazy',style:'width:160px;border-radius:10px;border:1px solid var(--outline);display:block'}),
   h('div',{class:'mute small'},ago(s.at)+(s.app?' · '+(CHAT_NAMES[s.app]||s.app):''))))}
 g.append(grid);m.append(g)}

/** Automatic screenshots and the live view (both Raspberry Pi only). */
function renderAutoShots(m,dv){
 const c=dv.config;
 const card=h('div',{class:'card'},h('h2',null,'Automatic screenshots'),h('div',{class:'mute'},'A picture of the screen at random moments, only while it’s on. The phone shows nothing. Needs the Raspberry Pi. A screen that may show nudity is never sent.'));
 const sel=h('select',{style:'margin-top:8px'});
 for(const [v,l] of [[0,'Off'],[15,'About every 15 minutes'],[30,'About every 30 minutes'],[60,'About every hour'],[120,'About every 2 hours']])sel.append(new Option(l,String(v)));
 sel.value=String(c.autoShotEvery||0);
 sel.onchange=async function(){c.autoShotEvery=Number(sel.value);try{await saveConfigFor(dv,c.autoShotEvery?'Automatic screenshots are on.':'Automatic screenshots are off.')}catch(e){snack(e.message,1)}render()};
 card.append(sel);m.append(card);
 const lc=h('div',{class:'card'},h('h2',null,'Watch the screen live'),h('div',{class:'mute'},'As many pictures a second as the phone can take (Android allows a few a second at most), for one minute. The phone shows nothing. Raspberry Pi only; nothing is saved.'));
 const view=h('div',{style:'margin-top:10px'});
 lc.append(h('div',{style:'margin-top:10px'},btn('Watch live for 1 minute','',async function(){
  try{await call('POST','/api/devices/'+dv.id+'/command',{type:'live',args:{seconds:60}})}catch(e){snack(e.message,1);return}
  view.textContent='';const img=h('img',{alt:'Live screen',title:'Click for a bigger picture',style:'max-width:360px;width:100%;border-radius:12px;border:1px solid var(--outline);display:none;cursor:zoom-in'});const note=h('div',{class:'mute small'},'Waiting for the phone… (click the picture to make it bigger)');view.append(note,img);
  // Click: the picture fills the window (click again, or Esc, to go back).
  const smallLive=img.getAttribute('style');let liveBig=false;
  const setLiveBig=function(on){liveBig=on;img.setAttribute('style',on?'position:fixed;inset:0;z-index:9999;width:100vw;height:100vh;object-fit:contain;background:#000;cursor:zoom-out':smallLive.replace('display:none','display:block'))};
  img.onclick=function(){setLiveBig(!liveBig)};document.addEventListener('keydown',function(e){if(e.key==='Escape'&&liveBig)setLiveBig(false)});
  const end=Date.now()+75000;let seen=0,frames=0,since=Date.now();
  remoteOn=true; // the page's own refresh must not redraw this away
  try{
  while(Date.now()<end&&document.body.contains(img)){
   // Asks for the next picture right away; the Pi answers the moment the phone sends one.
   try{const r=await call('GET','/api/devices/'+dv.id+'/live?after='+seen);if(r.jpeg&&r.at!==seen){seen=r.at;frames++;img.src='data:image/jpeg;base64,'+r.jpeg;img.style.display='block';
     const fps=frames/Math.max(1,(Date.now()-since)/1000);note.textContent='● Live · '+(fps>=1?fps.toFixed(1)+' pictures a second':'about one picture every '+(1/fps).toFixed(1)+' s')+(r.app?' · '+r.app:'')}
    else await new Promise(function(res){setTimeout(res,200)})}catch(e){note.textContent=e.message;break}}
  }finally{remoteOn=false}
  note.textContent=seen?'Live view ended. Press the button again for another minute.':'No picture came. The phone may be on the Cloudflare backup or asleep.'})),view);
 m.append(lc)}

/* ---------- downloads (Raspberry Pi only: Cloudflare's free plan has a traffic limit) ---------- */
function renderDownloads(m){
 const card=h('div',{class:'card',id:'downloads'},h('h2',null,'Downloads'));
 m.append(card);
 const s=state.server||{};
 if(s.runtime!=='pi'&&s.primary){
  card.append(h('div',{class:'mute'},'The phone app and the installers download from the Raspberry Pi dashboard only, so Cloudflare\'s free plan never runs over its limit.'),
   h('div',{class:'row',style:'margin-top:10px'},h('a',{class:'btn tonal',href:s.primary+'/#codes',style:'text-decoration:none'},'Open the Raspberry Pi dashboard')));
  return}
 card.append(h('div',{class:'mute'},'Always the newest version, straight to this browser\'s Downloads folder.'));
 const item=function(key,title,about){return h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},title),h('div',{class:'mute small'},about)),
  h('a',{class:'btn',href:'/api/downloads/'+key,download:'',style:'text-decoration:none;white-space:nowrap'},'Download'))};
 card.append(
  item('phone-app','Phone app (LockGuard)','The app for Android phones and tablets'+(latest&&latest.versionCode?', build '+latest.versionCode:'')+'. For putting it back on a phone. Installed by itself it cannot protect a phone: Android gives it its special rights only through one of the two setup programs below.'),
  item('phone-setup','Set up a phone from another phone','No computer needed. Install this on your own phone, then connect the new phone with a cable or over Wi-Fi. It installs LockGuard, makes it the manager and gives it its special rights.'),
  item('windows-setup','Windows phone-setup installer (FamilyMdmSetup.exe)','Sets a phone up over a USB cable from a Windows PC, special rights included: make an enrollment code here first (it will not start without one, and it types the code into the phone for you), then run it with the phone plugged in and USB debugging on. Windows may warn that it is not signed: More info, then Run anyway.'),
  item('lockguard-windows','LockGuard for Windows','The filter for Windows computers. Run it on the computer you want filtered.'));
}

/* ---------- remote control (Raspberry Pi only) ---------- */
let remoteOn=false;
function renderRemote(m,dv){
 const card=h('div',{class:'card'},h('h2',null,'Remote control'),
  h('div',{class:'mute'},'See and use the phone from here. It says so on the phone the whole time, and can’t be stopped there. Closed apps open while you are in control. It ends when you press Stop or leave.'));
 m.append(card);
 const s=state.server||{};
 if(s.runtime!=='pi'&&s.primary){card.append(h('div',{class:'mute small',style:'margin-top:8px;color:var(--warn)'},'Remote control works on the Raspberry Pi dashboard (Cloudflare cannot carry a live screen).'),h('div',{class:'row',style:'margin-top:8px'},h('a',{class:'btn tonal',href:s.primary,style:'text-decoration:none'},'Open the Raspberry Pi dashboard')));return}
 if((dv.info||{}).canScreenshot===false){card.append(h('div',{class:'mute small',style:'margin-top:8px;color:var(--warn)'},'This phone\'s Android is too old for this (it needs Android 11 or later).'));return}
 const area=h('div',{style:'margin-top:10px'});
 // The child's screen black while you control it (Android 14 and newer): they see nothing and their touches do nothing.
 let blackWanted=false;try{blackWanted=localStorage.getItem('rcBlackout')==='1'}catch(e){}
 const blackSw=simpleSwitch('Black out the phone\'s screen while I control it','The phone shows only black and does not react to their touches; you still see and use everything here. Flip it any time, also while you are in control; their screen always comes back when you stop. Needs Android 14 or newer.',blackWanted,function(on){blackWanted=on;try{localStorage.setItem('rcBlackout',on?'1':'0')}catch(e){}if(running&&setBlackLive)setBlackLive(on)});
 // During a session the switch works at once too (and stays in step with the button below the picture).
 let setBlackLive=null;
 card.append(blackSw,h('div',{class:'row',style:'margin-top:10px'},btn('Take control','',function(){start()})),area);
 const last=(dv.results||[]).slice().reverse().find(function(r){return r.type==='control'});
 if(last&&!last.ok)card.append(h('div',{class:'mute small',style:'margin-top:8px;color:var(--error)'},'Last try did not work: '+last.msg));
 let running=false;
 async function send(list){try{await call('POST','/api/devices/'+dv.id+'/control',{actions:list})}catch(e){snack(e.message,1)}}
 async function start(){
  if(running)return;
  remoteOn=true; // before asking: a page refresh landing meanwhile would redraw this card away and end the session
  try{await call('POST','/api/devices/'+dv.id+'/command',{type:'control',args:{blackout:blackWanted}})}catch(e){remoteOn=false;snack(e.message,1);return}
  running=true;area.textContent='';
  // A clear state line at the top: Starting / Running / Stopped.
  const badge=h('div',{style:'font-weight:600;font-size:1.05em;margin-bottom:4px'},'◌ Starting…');
  const setBadge=function(text,color){badge.textContent=text;badge.style.color=color||''};
  const status=h('div',{class:'mute small'},'Waiting for the phone… (it gets the request within seconds when it is on the Pi)');
  const keyBtn=function(label,k){return btn(label,'outline',function(){send([{t:'key',k:k}])})};
  let blackNow=blackWanted;
  const blackBtn=btn(blackNow?'Show their screen again':'Black out their screen','outline',function(){setBlackLive(!blackNow)});
  const swInput=blackSw.querySelector('input');
  setBlackLive=function(on){blackNow=on;blackBtn.textContent=on?'Show their screen again':'Black out their screen';if(swInput)swInput.checked=on;
   setBadge(on?'◌ Blacking out their screen…':'◌ Showing their screen again…','var(--warn)');send([{t:'blackout',on:on}])};
  const keys=h('div',{class:'row',style:'flex-wrap:wrap;gap:6px;margin:8px 0'},blackBtn,keyBtn('◀ Back','back'),keyBtn('● Home','home'),keyBtn('▢ Recents','recents'),keyBtn('Notifications','notifications'),keyBtn('Quick settings','quicksettings'),keyBtn('Wake screen','wake'),keyBtn('Lock','lock'),keyBtn('Power menu','power'),
   btn('Stop','',function(){stop('Remote control stopped.')}));
  const openBtn=function(label,p){return btn(label,'outline',function(){send([{t:'open',p:p}])})};
  const pkg=h('input',{placeholder:'or an app\'s package name, e.g. com.android.chrome',style:'flex:1;min-width:180px'});
  const opens=h('div',{class:'row',style:'flex-wrap:wrap;gap:6px;margin-bottom:8px'},h('span',{class:'mute small'},'Open:'),openBtn('Settings','settings'),openBtn('Accessibility','accessibility'),openBtn('All apps','apps'),openBtn('Wi-Fi','wifi'),pkg,
   btn('Open','outline',function(){const p=pkg.value.trim();if(!p)return;send([{t:'open',p:p}])}));
  const wrap=h('div',{style:'position:relative;display:inline-block;max-width:100%;touch-action:none;user-select:none'});
  const img=h('img',{alt:'The phone\'s screen',draggable:'false',style:'display:block;max-width:min(420px,100%);max-height:78vh;border-radius:14px;border:1px solid var(--outline);cursor:pointer;background:#000;min-width:200px;min-height:360px'});
  const dot=h('div',{style:'position:absolute;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;background:rgba(80,140,255,.55);border:2px solid #fff;pointer-events:none;display:none'});
  wrap.append(img,dot);
  // Bigger: the picture fills the whole window (and the whole screen where the browser allows it). Taps and swipes work the
  // same; Back, Home, Recents and "Smaller" float on top.
  const bigBar=h('div',{style:'position:absolute;top:10px;left:50%;transform:translateX(-50%);display:none;gap:6px;z-index:2;background:rgba(0,0,0,.55);padding:6px;border-radius:12px'});
  const barBtn=function(label,fn){const b=h('button',{type:'button',class:'btn tonal',style:'padding:6px 12px'},label);b.onpointerdown=function(e){e.stopPropagation()};b.onpointerup=function(e){e.stopPropagation()};b.onclick=function(e){e.stopPropagation();fn()};return b};
  bigBar.append(barBtn('◀ Back',function(){send([{t:'key',k:'back'}])}),barBtn('● Home',function(){send([{t:'key',k:'home'}])}),barBtn('▢ Recents',function(){send([{t:'key',k:'recents'}])}),barBtn('✕ Smaller',function(){setBig(false)}));
  wrap.append(bigBar);
  let big=false;const smallImgStyle=img.getAttribute('style'),smallWrapStyle=wrap.getAttribute('style');
  function setBig(on){big=on;bigBtn.textContent=on?'✕ Smaller screen':'⛶ Bigger screen';bigBar.style.display=on?'flex':'none';
   if(on){wrap.setAttribute('style',smallWrapStyle+';position:fixed;inset:0;z-index:9999;background:#000;display:flex;align-items:center;justify-content:center;max-width:none');
    img.setAttribute('style','display:block;height:100vh;width:auto;max-width:100vw;object-fit:contain;cursor:pointer;background:#000');
    try{if(wrap.requestFullscreen&&!document.fullscreenElement)wrap.requestFullscreen().catch(function(){})}catch(e){}}
   else{wrap.setAttribute('style',smallWrapStyle);img.setAttribute('style',smallImgStyle);try{if(document.fullscreenElement)document.exitFullscreen()}catch(e){}}}
  document.addEventListener('fullscreenchange',function(){if(!document.fullscreenElement&&big)setBig(false)});
  document.addEventListener('keydown',function(e){if(e.key==='Escape'&&big)setBig(false)});
  const bigBtn=btn('⛶ Bigger screen','outline',function(){setBig(!big)});
  keys.prepend(bigBtn);
  const txt=h('input',{placeholder:'Type here, then Send (goes into the box the cursor is in on the phone)',style:'flex:1;min-width:200px'});
  const typing=h('div',{class:'row',style:'flex-wrap:wrap;gap:6px;margin-top:8px'},txt,
   btn('Send','outline',function(){sendText(false)}),btn('Send + Enter','outline',function(){sendText(true)}),btn('⌫','outline',function(){send([{t:'backspace'}])}),btn('Enter','outline',function(){send([{t:'enter'}])}));
  function sendText(enter){const v=txt.value;if(!v&&!enter)return;const l=[];if(v)l.push({t:'text',s:v});if(enter)l.push({t:'enter'});txt.value='';send(l)}
  txt.onkeydown=function(e){if(e.key==='Enter'){e.preventDefault();sendText(true)}};
  // Block the screen being shown, or its whole app, right from here (the phone's own blocks step aside while you are in control, so it takes effect when you stop).
  let curScreen='',curApp='',curLabel='';
  const scrText=h('span',{class:'mute small',style:'flex:1;min-width:160px'},'');
  const blockRow=h('div',{class:'row',style:'flex-wrap:wrap;gap:6px;margin-bottom:8px;align-items:center'},scrText,
   btn('Block this screen','danger',async function(){
    if(!curScreen){snack('There is no screen to block here: open the screen first (one with words at its top).',1);return}
    if(/launcher|systemui/i.test(curApp)){snack('That is the home screen (or the phone\'s own bar): blocking it would make the phone unusable.',1);return}
    const words=curScreen.split('\u001f').slice(1).join(' › ');
    if(!confirm('Block this screen on the phone?\n\n'+(curLabel||curApp)+': '+words+'\n\nEvery time it opens it closes at once; the rest of the app keeps working. It starts when you stop controlling. Remove it any time under Apps → Blocked screens.'))return;
    const list=(dv.config.blockedScreens||[]).slice();if(list.indexOf(curScreen)<0)list.push(curScreen);dv.config.blockedScreens=list;
    try{await saveConfigFor(dv,'Screen blocked: '+words+'. It closes on the phone once you stop controlling.')}catch(e){snack(e.message,1)}}),
   btn('Block the whole app','outline',async function(){
    if(!curApp||curApp===SELF_PACKAGE||/launcher|systemui/i.test(curApp)){snack('No app to block here (the home screen and the phone\'s own bar cannot be blocked).',1);return}
    if(!confirm('Block '+(curLabel||curApp)+' on the phone? It disappears from the phone until you allow it again.'))return;
    dv.config.apps=dv.config.apps||{};dv.config.apps[curApp]={mode:'block',label:curLabel||curApp};
    try{await saveConfigFor(dv,(curLabel||curApp)+' blocked. It goes when you stop controlling.')}catch(e){snack(e.message,1)};showRules(true)}));
  // More from here: pick one part (a button, a tab), the app's time or "locked", the website a browser shows.
  let pickMode=false,curHost='',pickData=null,pickAt=0,pickAsked=0;
  const pickBtn=btn('Pick a part to block','outline',function(){pickMode=!pickMode;pickBtn.textContent=pickMode?'Cancel picking':'Pick a part to block';pickBox.textContent='';if(pickMode)pickBox.append(h('div',{class:'mute small'},'Now tap (or click) the button, tab or feed on the picture. It is not tapped on the phone: the phone says what is there.'))});
  const appOf=function(){if(!curApp||curApp===SELF_PACKAGE||/launcher|systemui/i.test(curApp)){snack('Open the app on the phone first (the home screen cannot be changed).',1);return null}return curApp};
  const limSel=h('select');limSel.append(new Option('Time limit for this app…',''));for(const o of [[15,'15 min a day'],[30,'30 min a day'],[60,'1 hour a day'],[120,'2 hours a day'],[0,'No limit']])limSel.append(new Option(o[1],String(o[0])));
  limSel.onchange=async function(){const p=appOf();const v=limSel.value;limSel.value='';if(!p||v==='')return;const st=dv.config.screenTime=dv.config.screenTime||{};st.appLimits=st.appLimits||{};
   if(v==='0')delete st.appLimits[p];else st.appLimits[p]=parseInt(v,10);try{await saveConfigFor(dv,(curLabel||p)+(v==='0'?': no time limit.':': '+fmtMin(parseInt(v,10))+' a day.'))}catch(e){snack(e.message,1)}};
  const brokenBtn=btn('Lock the whole app','outline',async function(){const p=appOf();if(!p)return;if(!confirm('The WHOLE app '+(curLabel||p)+' will look broken (not just this screen): every time it opens it shows "keeps stopping" and closes. It starts when you stop controlling. To block only one screen or part, use Block this screen or Pick a part instead. Undo it here, or under Apps.'))return;
   dv.config.apps=dv.config.apps||{};dv.config.apps[p]={mode:'broken',label:curLabel||p};try{await saveConfigFor(dv,(curLabel||p)+' is locked now.')}catch(e){snack(e.message,1)};showRules(true)});
  const siteRow=h('div',{class:'row',style:'flex-wrap:wrap;gap:6px;margin-bottom:8px;align-items:center;display:none'});
  const siteText=h('span',{class:'mute small',style:'flex:1;min-width:140px'});
  siteRow.append(siteText,btn('Block this website','danger',async function(){if(!curHost)return;if(!confirm('Block '+curHost+' on the whole phone (every browser and app)?'))return;
    const l=(dv.config.dnsBlocklist||[]).slice();if(l.indexOf(curHost)<0)l.push(curHost);dv.config.dnsBlocklist=l;try{await saveConfigFor(dv,curHost+' is blocked on the phone.')}catch(e){snack(e.message,1)}}),
   btn('Only in this browser','outline',async function(){if(!curHost||!curApp)return;const m2=Object.assign({},dv.config.appSiteBlocks||{});const l=(m2[curApp]||[]).slice();if(l.indexOf(curHost)<0)l.push(curHost);m2[curApp]=l;dv.config.appSiteBlocks=m2;
    try{await saveConfigFor(dv,curHost+' is blocked in '+(curLabel||curApp)+'.')}catch(e){snack(e.message,1)}}));
  const moreRow=h('div',{class:'row',style:'flex-wrap:wrap;gap:6px;margin-bottom:8px'},pickBtn,brokenBtn,limSel);
  // What is already set for the app on the screen, each with Undo (the phone's own blocks step aside while you are in control,
  // so a blocked or "broken" app can be opened here and its rule taken back).
  const ruleRow=h('div',{style:'margin-bottom:8px'});let ruleSig='';
  function showRules(force){
   const c=dv.config||{},p=curApp,out=[];
   if(p&&p!==SELF_PACKAGE&&!/launcher/i.test(p)){
    const a=(c.apps||{})[p];
    if(a&&(a.mode==='block'||a.mode==='broken'))out.push([(curLabel||a.label||p)+(a.mode==='broken'?' is locked (the whole app)':' is blocked (the whole app)'),function(){dv.config.apps[p]={mode:'allow',label:a.label||curLabel||p};return (curLabel||p)+' works normally again.'}]);
    for(const s of (c.blockedScreens||[]))if(s.split('\u001f')[0]===p)out.push(['Blocked screen: '+s.split('\u001f').slice(1).join(' › '),function(){dv.config.blockedScreens=(dv.config.blockedScreens||[]).filter(function(x){return x!==s});return 'That screen opens again.'}]);
    for(const b of (c.blockedParts||[]))if(b.pkg===p)out.push([(b.mode==='close'?'Closes the app: "':'Covered: "')+(b.label||b.desc||b.text||'a part')+'"',function(){dv.config.blockedParts=(dv.config.blockedParts||[]).filter(function(x){return x!==b});return '"'+(b.label||'That part')+'" is back.'}]);
   }
   const sig=p+'|'+out.map(function(o){return o[0]}).join('|');if(!force&&sig===ruleSig)return;ruleSig=sig;
   ruleRow.textContent='';if(!out.length)return;
   ruleRow.append(h('div',{class:'mute small',style:'margin-bottom:4px'},'Already set for this app:'));
   for(const o of out)ruleRow.append(h('div',{class:'row',style:'gap:6px;align-items:center;margin-bottom:4px'},h('span',{style:'flex:1'},o[0]),
    btn('Undo','tonal',async function(){const msg=o[1]();try{await saveConfigFor(dv,msg)}catch(e){snack(e.message,1)}showRules(true)})));
  }
  const pickBox=h('div',{style:'margin-bottom:8px'});
  const outline=h('div',{style:'position:absolute;border:3px solid #ff3b30;background:rgba(255,59,48,.18);border-radius:6px;pointer-events:none;display:none'});
  wrap.append(outline);
  const showPick=function(){pickBox.textContent='';outline.style.display='none';if(!pickData)return;
   const parts=pickData.parts||[];if(!parts.length){pickBox.append(h('div',{class:'mute small'},'Nothing there can be told apart. Try a nearby spot, or block the whole screen or app.'));return}
   const p=parts[pickAt],r=img.getBoundingClientRect(),wr=wrap.getBoundingClientRect();
   outline.style.left=(r.left-wr.left+p.l*r.width)+'px';outline.style.top=(r.top-wr.top+p.t*r.height)+'px';outline.style.width=Math.max(4,(p.r-p.l)*r.width)+'px';outline.style.height=Math.max(4,(p.b-p.t)*r.height)+'px';outline.style.display='block';
   const what=p.desc||p.text||(p.viewId?p.viewId.split('/').pop():'')||'this part';
   const save=async function(mode){const list=(dv.config.blockedParts||[]).slice();list.push({pkg:pickData.pkg,viewId:p.viewId,desc:p.desc,text:p.text,cls:p.cls,mode:mode,label:what,at:Date.now()});dv.config.blockedParts=list;
    pickData=null;showPick();try{await saveConfigFor(dv,'"'+what+'" in '+(curLabel||pickData&&pickData.pkg||'the app')+(mode==='close'?' closes the app when it shows.':' is covered.')+' It starts when you stop controlling.')}catch(e){snack(e.message,1)}};
   pickBox.append(h('div',{style:'font-weight:500'},'Block this part? "'+what+'"'),h('div',{class:'mute small'},'The red box on the picture. Smaller or Bigger picks the part inside or around it.'),
    h('div',{class:'row',style:'flex-wrap:wrap;gap:6px;margin-top:6px'},btn('Smaller','outline',function(){if(pickAt>0){pickAt--;showPick()}}),btn('Bigger','outline',function(){if(pickAt<parts.length-1){pickAt++;showPick()}}),
     btn('Cover it','danger',function(){save('cover')}),btn('Close the app when it shows','outline',function(){save('close')}),btn('Cancel','outline',function(){pickData=null;showPick()})))};
  img.style.webkitTouchCallout='none';wrap.oncontextmenu=function(e){e.preventDefault()};
  area.append(badge,status,keys,opens,blockRow,moreRow,ruleRow,siteRow,pickBox,wrap,typing,h('div',{class:'mute small',style:'margin-top:6px'},'Tap or click = tap. Hold a moment = long press. Drag your finger or the mouse = swipe (scroll). Mouse wheel = scroll. In a password box the text replaces what is there.'));
  const pos=function(e){const r=img.getBoundingClientRect(),w=wrap.getBoundingClientRect();return{x:Math.min(1,Math.max(0,(e.clientX-r.left)/r.width)),y:Math.min(1,Math.max(0,(e.clientY-r.top)/r.height)),px:e.clientX-w.left,py:e.clientY-w.top}};
  const flash=function(p){dot.style.left=p.px+'px';dot.style.top=p.py+'px';dot.style.display='block';setTimeout(function(){dot.style.display='none'},350)};
  let down=null;
  wrap.onpointerdown=function(e){e.preventDefault();try{wrap.setPointerCapture(e.pointerId)}catch(x){}down={p:pos(e),at:Date.now()}};
  wrap.onpointerup=function(e){if(!down)return;const a=down.p,b=pos(e),ms=Date.now()-down.at;down=null;const r=img.getBoundingClientRect();
   const moved=Math.hypot(b.px-a.px,b.py-a.py)>Math.max(8,r.width*0.02);flash(b);
   if(pickMode&&!moved){pickMode=false;pickBtn.textContent='Pick a part to block';pickBox.textContent='';pickBox.append(h('div',{class:'mute small'},'Asking the phone what is there…'));pickAsked=1;send([{t:'pick',x:a.x,y:a.y}]);return}
   if(!moved)send([{t:ms>=500?'long':'tap',x:a.x,y:a.y}]);else send([{t:'swipe',x:a.x,y:a.y,x2:b.x,y2:b.y,ms:Math.min(3000,Math.max(120,ms))}])};
  wrap.onpointercancel=function(){down=null};
  let wheelAt=0;
  wrap.onwheel=function(e){e.preventDefault();const now=Date.now();if(now-wheelAt<350)return;wheelAt=now;const p=pos(e);const dy=e.deltaY>0?-0.3:0.3;
   send([{t:'swipe',x:p.x,y:Math.min(0.9,Math.max(0.1,p.y)),x2:p.x,y2:Math.min(0.95,Math.max(0.05,p.y+dy)),ms:250}])};
  let lastAt=0,missing=0,resumedAt=0;
  function stop(msg){if(!running)return;if(big)setBig(false);running=false;remoteOn=false;call('POST','/api/devices/'+dv.id+'/control',{stop:true}).catch(function(){});status.textContent=msg;setBadge('■ Stopped','var(--error)');keys.remove();opens.remove();typing.remove();blockRow.remove();moreRow.remove();siteRow.remove();pickBox.remove()}
  while(running&&document.body.contains(img)){
   try{const r=await call('GET','/api/devices/'+dv.id+'/control?after='+lastAt);
    if(r.at){lastAt=r.at;missing=0;setBadge(r.blackout?'● Running · their screen is black':'● Running','var(--good, #1e8e3e)');
     if(r.jpeg){img.src='data:image/jpeg;base64,'+r.jpeg}
     status.textContent=(r.held?'The picture was held back (the screen may show nudity); taps still work. ':r.problem?'No picture ('+r.problem+'); taps still work. ':'')+(r.app?r.app+' · ':'')+new Date(r.at).toLocaleTimeString();
      curApp=r.app||'';curScreen=r.screen||'';curLabel=r.appLabel||'';showRules();
      curHost=r.host||'';siteRow.style.display=curHost?'':'none';siteText.textContent=curHost?'Website: '+curHost:'';
      if(r.pick&&pickAsked){pickAsked=0;pickData=r.pick;pickAt=0;showPick()}scrText.textContent=curScreen?'This screen: '+(curLabel||curApp)+' › '+curScreen.split('\u001f').slice(1).join(' › '):(curApp?'App: '+(curLabel||curApp):'')}
    else{missing++;
     // The phone dropped out mid-session (the Pi restarted, or the phone lost its connection a moment): ask it to carry on.
     if(lastAt&&missing>=4&&!r.phoneHere&&Date.now()-resumedAt>20000){resumedAt=Date.now();setBadge('◌ Reconnecting…','var(--warn)');call('POST','/api/devices/'+dv.id+'/command',{type:'control',args:{blackout:blackNow}}).catch(function(){})}
     if(missing>30&&!r.phoneHere){stop('The phone stopped answering. It may be asleep or on the Cloudflare backup. Press Take control to try again.');break}}
   }catch(e){status.textContent=e.message;await new Promise(function(res){setTimeout(res,1500)})}}
  if(running){running=false;remoteOn=false;call('POST','/api/devices/'+dv.id+'/control',{stop:true}).catch(function(){})}
 }
}
/* ---------- notifications on this phone or computer (Web Push) ---------- */
// Notifications already on: the browser looks now whether the part that shows them is new.
if(typeof navigator!=='undefined'&&navigator.serviceWorker&&navigator.serviceWorker.getRegistration)navigator.serviceWorker.getRegistration('/sw.js').then(function(r){if(r)return r.update()}).catch(function(){});
async function enablePush(){
 try{
  if(!('serviceWorker' in navigator)||!('PushManager' in window)||!('Notification' in window)){snack(/iPhone|iPad/.test(navigator.userAgent)?'On an iPhone: Share → Add to Home Screen first, then open the dashboard from that icon.':'This window can’t show notifications. Open the dashboard in Chrome to switch them on.',1);return}
  const reg=await navigator.serviceWorker.register('/sw.js');await navigator.serviceWorker.ready;
  const perm=await Notification.requestPermission();
  if(perm!=='granted'){snack('Notifications were not allowed. Allow them for this site in the browser settings and try again.',1);return}
  const k=await call('GET','/api/push/key');let b=k.publicKey.replace(/-/g,'+').replace(/_/g,'/');while(b.length%4)b+='=';
  const key=Uint8Array.from(atob(b),function(ch){return ch.charCodeAt(0)});
  let sub=await reg.pushManager.getSubscription();
  if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key});
  await call('POST','/api/push/subscribe',{endpoint:sub.endpoint});
  snack('Notifications are on for this device. Press "Send a test" to try.');render()
 }catch(e){snack('Could not turn on notifications: '+(e.message||e),1)}}
async function disablePush(){
 try{const reg=await navigator.serviceWorker.getRegistration('/sw.js');const sub=reg&&await reg.pushManager.getSubscription();
  if(!sub){snack('This device was not getting notifications.');return}
  await call('POST','/api/push/unsubscribe',{endpoint:sub.endpoint});await sub.unsubscribe();snack('Notifications stopped on this device.');render()
 }catch(e){snack(e.message||String(e),1)}}
`;
