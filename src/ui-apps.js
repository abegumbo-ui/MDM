// App rules in the Legacy look. Part of the dashboard page (see ui.js, which puts the parts together). Plain page script and CSS: no imports here.
export const UI_APPS = String.raw`
/* ---------- apps ---------- */
// The agent is always launchable (it has its own icon, unless hidden) so it always reports itself
// as an installed app -- nothing useful ever comes from seeing it in its own app list, and there's
// no sane action to take on it here (it can't be blocked off or uninstalled from itself).
const SELF_PACKAGE='com.familymdm.agent';
// Our own screens, picked like apps in modes, focus times and Shabbos mode.
const OUR_APPS=[{p:SELF_PACKAGE+'.browser',l:'Our Browser'},{p:SELF_PACKAGE+'.youtube',l:'Our YouTube'},{p:SELF_PACKAGE+'.music',l:'Our YouTube Music'}];
function modeApps(dv){return OUR_APPS.concat((dv.packages||[]).filter(function(x){return x.p!==SELF_PACKAGE}))}
// What Abe may answer about this phone (read-only): when it checked in, battery, network, last location, screen time, what is blocked.
function abePhoneFacts(d){const i=d.info||{},ap=d.applied||{},loc=(d.locations||[]).slice(-1)[0]||null,us={};
 for(const k of Object.keys(d.usage||{}).sort().slice(-14)){const u=d.usage[k]||{};us[k]={total:u.total||0,apps:(u.apps||[]).map(function(a){return {p:a.p,l:a.l,m:a.m}})}}
 return {lastSeen:d.lastSeen||0,battery:i.battery||null,network:i.wifi||null,location:loc?{lat:loc.lat,lon:loc.lon,acc:loc.acc,at:loc.at}:null,usage:us,hidden:ap.hide||[],appsUntil:ap.appsUntil||{},model:[i.manufacturer,i.model].filter(Boolean).join(' '),android:i.android||'',build:i.versionCode||0,filterRunning:i.filterRunning,sites:(function(){const hs=d.siteHistory||{},dy=Object.keys(hs).sort().pop();if(!dy)return null;return {day:dy,top:Object.entries(hs[dy]||{}).map(function(e){const v=Array.isArray(e[1])?e[1]:[Number(e[1])||0,0];return [e[0],Number(v[0])||0,Number(v[1])||0]}).sort(function(x,y){return y[1]-x[1]}).slice(0,60)}})(),calls:(d.calls||[]).slice(-40).map(function(x){return {type:x.type,name:x.name||'',number:x.number||'',secs:x.secs||0,at:x.at||0}}),callLog:!!(d.config&&(d.config.callLog||d.config.strictComms))}}
function allApps(dv){
 const seen=new Map();
 for(const a of dv.packages){
  if(a.p===SELF_PACKAGE)continue;
  const o=seen.get(a.p)||{p:a.p,l:a.l,s:a.s,prot:a.protected,hiddenOn:0,c:a.c,k:a.k,i:a.i};if(a.h)o.hiddenOn++;seen.set(a.p,o)}
 for(const p in dv.config.apps)if(p!==SELF_PACKAGE&&!seen.has(p))seen.set(p,{p:p,l:dv.config.apps[p].label||p,s:false,prot:false,hiddenOn:0});
 // Allowed apps first (what you actually came here to check), then everything else alphabetically.
 return [...seen.values()].sort(function(a,b){
  const aa=cur(dv,a.p).mode==='allow'?0:1,ab=cur(dv,b.p).mode==='allow'?0:1;
  return aa!==ab?aa-ab:(a.l||a.p).localeCompare(b.l||b.p)})}
function cur(dv,pkg){const c=dv.config.apps[pkg];return c?{mode:c.mode,schedule:c.schedule||null,onTap:c.onTap}:{mode:'',schedule:null}}
// App rules + "Apps on this phone": the one editor for config.apps, shown from Regular Apps while
// Home screen mode is off, and from the Home Screen Mode tab (as "Allowed Apps") regardless of
// on/off -- same shared data, same split AdminActivity itself keeps (its own "Show / Hide Apps"
// vs "Allowed Apps" pickers), just reached from whichever tab actually applies right now.
// Whole-package hides (Android's setApplicationHidden, not the regular per-app Block mode) --
// same list the phone's own Blocking > Block Whole Apps screen edits.
function renderWholeAppBlocklist(m,dv){
 const wab=dv.config.wholeAppBlocklist||{};
 const card=h('div',{class:'card'},h('h2',null,'Block Whole Apps'),
  h('div',{class:'mute'},'The whole app disappears and can’t run. Careful with system apps: the phone may need them.'));
 const installed=dv.packages.filter(function(a){return a.p!==SELF_PACKAGE}).sort(function(a,b){return (a.l||a.p).localeCompare(b.l||b.p)});
 const sel=h('select',null,new Option('Pick an installed app…',''));
 for(const a of installed)if(!wab[a.p])sel.append(new Option((a.l||a.p)+' ('+a.p+')',a.p));
 const free=h('input',{type:'text',placeholder:'Or type an exact package name',class:'grow'});
 card.append(h('div',{class:'row',style:'margin-top:8px'},sel,free,btn('Block it','tonal',async function(){
  const pkg=(sel.value||free.value.trim());
  if(!pkg)return;
  if(!confirm('Block "'+pkg+'"? The whole app disappears and can’t run until you put it back here.'))return;
  dv.config.wholeAppBlocklist=dv.config.wholeAppBlocklist||{};dv.config.wholeAppBlocklist[pkg]={paused:false};
  try{await saveConfigFor(dv,'Blocked. The phone applies it '+pickup()+'.')}catch(e){snack(e.message,1)}render()})));
 m.append(card);

 const list=h('div',{class:'card'});
 const keys=Object.keys(wab);
 if(!keys.length)list.append(h('div',{class:'mute'},'No whole apps blocked.'));
 for(const pkg of keys.sort()){
  const paused=!!wab[pkg].paused;
  const known=dv.packages.find(function(x){return x.p===pkg});
  const row=h('div',{class:'app'});
  row.append(h('div',{class:'grow'},h('div',{style:'font-weight:500'},(known&&known.l)||pkg),
   h('div',{class:'mute small mono'},pkg+(paused?'  (paused)':''))));
  row.append(h('div',{class:'row'},
   btn(paused?'Resume':'Pause','outline',async function(){dv.config.wholeAppBlocklist[pkg].paused=!paused;try{await saveConfigFor(dv,'Saved.')}catch(e){snack(e.message,1)}render()}),
   btn('Remove','danger',async function(){if(!confirm('Remove the whole-app block on '+pkg+'? This un-hides it.'))return;delete dv.config.wholeAppBlocklist[pkg];try{await saveConfigFor(dv,'Removed.')}catch(e){snack(e.message,1)}render()})));
  list.append(row)}
 m.append(list);
}
// A different thing from both Block Whole Apps above and the Browser's own site allowlist: this
// blocks a hostname for every app on the phone, device-wide, via the agent's own always-on local
// DNS filter (DnsFilterVpnService on the phone).
function renderDnsBlocklist(m,dv){
 const card=h('div',{class:'card'},h('h2',null,'Addresses to block'),
  h('div',{class:'mute'},'For experts: addresses no app on the phone can reach, one per line. Everything under an address is blocked too. Example: streetviewpixels-pa.googleapis.com takes the photos out of Google Maps and leaves the map. Takes effect '+pickup()+' of saving.'));
 const ta=h('textarea',{style:'width:100%;min-height:120px;font-family:monospace'},(dv.config.dnsBlocklist||[]).join('\n'));
 card.append(h('div',{style:'margin-top:8px'},ta));
 card.append(h('div',{style:'margin-top:8px'},btn('Save','tonal',async function(){
  const typed=ta.value.split('\n').map(function(s){return s.trim()}).filter(Boolean);
  dv.config.dnsBlocklist=typed;
  try{
   const r=await saveConfigFor(dv,'Saved. The phone applies it '+pickup()+'.');
   const acceptedCount=r&&Array.isArray(r.dnsBlocklist)?r.dnsBlocklist.length:null;
   // A hostname-looking regex silently drops anything that doesn't match -- a "*" wildcard, a
   // "https://" prefix, AdBlock-style "||...^" syntax -- with no error from the save itself, so a
   // whole pasted list rejected line-by-line looked exactly like saving nothing at all. This is
   // the only place that actually says so.
   if(acceptedCount!==null&&acceptedCount<typed.length){
    snack('Only '+acceptedCount+' of '+typed.length+' line(s) looked like plain hostnames and were kept -- the rest were dropped (no "*", "https://", or AdBlock-style syntax; just the bare hostname, one per line).',1)
   }
  }catch(e){snack(e.message,1)}
  render()})));
 m.append(card);
}
// Overrides DNS Hostname Block above for a hostname that matches both -- for when a block entry
// is deliberately broad (a whole CDN domain) but one specific host under it is still needed.
function renderDnsAllowlist(m,dv){
 const card=h('div',{class:'card'},h('h2',null,'Addresses to keep open'),
  h('div',{class:'mute'},'Addresses that stay open even when the list above covers them, one per line. Takes effect '+pickup()+' of saving.'));
 const ta=h('textarea',{style:'width:100%;min-height:80px;font-family:monospace'},(dv.config.dnsAllowlist||[]).join('\n'));
 card.append(h('div',{style:'margin-top:8px'},ta));
 card.append(h('div',{style:'margin-top:8px'},btn('Save','tonal',async function(){
  const typed=ta.value.split('\n').map(function(s){return s.trim()}).filter(Boolean);
  dv.config.dnsAllowlist=typed;
  try{
   const r=await saveConfigFor(dv,'Saved. The phone applies it '+pickup()+'.');
   const acceptedCount=r&&Array.isArray(r.dnsAllowlist)?r.dnsAllowlist.length:null;
   if(acceptedCount!==null&&acceptedCount<typed.length){
    snack('Only '+acceptedCount+' of '+typed.length+' line(s) looked like plain hostnames and were kept -- the rest were dropped (no "*", "https://", or AdBlock-style syntax; just the bare hostname, one per line).',1)
   }
  }catch(e){snack(e.message,1)}
  render()})));
 m.append(card);
}
// Mirrors the phone's own Administrator panel (Blocking > Traffic Log) -- the phone uploads its
// newest entries on every sync, this just shows what's arrived. Read-only; there's nothing to
// configure here, and Clear is on the phone itself (clearing the phone's local log doesn't touch
// what already made it up here).
function renderTrafficLog(m,dv){
 const log=dv.trafficLog||[];
 const card=h('div',{class:'card'},h('h2',null,'Traffic Log'),
  h('div',{class:'mute'},'Every address the phone’s apps asked for, newest first: which app, and whether it was blocked. It fills in only while the list above has something in it.'));
 if(!log.length)card.append(h('div',{class:'mute small',style:'margin-top:8px'},'Nothing logged yet.'));
 for(const e of log.slice().reverse()){
  const row=h('div',{class:'act'},(e.blocked?'⛔ ':'• ')+'['+(e.kind==='dns'?'DNS':'TLS')+'] '+(e.host||'(no hostname)')+' · '+ago(e.time));
  row.append(h('div',{class:'mute small',style:'margin-left:20px'},e.app||('uid '+e.uid)));
  card.append(row)}
 m.append(card);
}
let allAppsShown=false;
/** After an app is tapped its settings card is somewhere down the Apps page: scroll to it (not to the top of the page, which shows nothing new). */
/** How well an app matches the search: 0 exact name, 1 name starts with it, 2 a word starts with it, 3 name contains it, 4 package contains it, 5 only a loose match. */
/** Phone-side services with no icon (Google Play services and friends) are not in an app list, so they could never be found by name.
 * A package name typed in full ("com.google.android.gms"), or a well-known short name ("gms", "play services"), is offered as its own row. */
const KNOWN_PACKAGES={'gms':['com.google.android.gms','Google Play services'],'play services':['com.google.android.gms','Google Play services'],'google play services':['com.google.android.gms','Google Play services'],'gsf':['com.google.android.gsf','Google Services Framework'],'play services for ar':['com.google.ar.core','Google Play Services for AR']};
function typedApp(known,q){q=String(q||'').trim().toLowerCase();if(!q)return null;
 let p=null,l=null;const k=KNOWN_PACKAGES[q];
 if(k){p=k[0];l=k[1]}else if(/^[a-z][a-z0-9_]*(\.[a-z0-9_]+)+$/.test(q)){p=q;l=q}
 if(!p||p===SELF_PACKAGE||known.some(function(a){return a.p===p}))return null;
 return {p:p,l:l,k:'OTHER',s:false,hiddenOn:0,typed:true}}
function appRank(q,a){q=String(q||'').trim().toLowerCase();if(!q)return 0;const n=(a.l||'').toLowerCase(),p=String(a.p||'').toLowerCase();
 if(n===q)return 0;if(n.indexOf(q)===0)return 1;if(n.split(/[^a-z0-9]+/).some(function(w){return w.indexOf(q)===0}))return 2;if(n.indexOf(q)>=0)return 3;if(p.indexOf(q)>=0)return 4;return 5}
/** A heads-up on the Google app's own page: Gemini, “Hey Google”, the home search bar and the voice in Android Auto all run through it. */
function googleNote(p){if(p!=='com.google.android.googlequicksearchbox')return null;
 return h('div',{class:'chip warn',style:'display:block;white-space:normal;margin:8px 0;padding:8px 10px;line-height:1.35'},'Gemini, “Hey Google” and the voice in Android Auto run inside the Google app. “Our block page” freezes it. Gemini still opens (Google wakes up only while Gemini is on the screen), and Android Auto works, but without voice. “Closed, stays on for the car” only closes Google when somebody opens it, so the voice keeps working too; it is a weaker lock. “Block” hides Google, and Android Auto and Gemini stop.')}
function scrollToAppDetail(){} // the app's settings now open as a sheet over the page, where you are: nothing to scroll to
let sheetTop=0,sheetBack=0; // sheetBack: where the page was scrolled to when the sheet opened (the page's saved spot is keyed by the open app, so it is kept here)
/** "Pause": the app closes for some minutes, also when it is open right now, with a page that counts down. It opens again by itself. */
function pausedUntil(d,p){const x=(d.config.appPauses||{})[p];return x&&x.until>Date.now()?x.until:0}
async function pauseApps(d,list,minutes){
 const now=Date.now(),all={};for(const p of Object.keys(d.config.appPauses||{}))if(pausedUntil(d,p))all[p]=d.config.appPauses[p];
 for(const a of list)if(minutes)all[a.p]={until:now+minutes*60000,from:now};else delete all[a.p];
 d.config.appPauses=all;const names=list.map(function(a){return a.l||a.p}).join(', ');
 try{await saveConfigFor(d,minutes?names+(list.length===1?' is':' are')+' paused for '+fmtMin(minutes)+'. It closes on the phone '+pickup()+'.':names+(list.length===1?' is':' are')+' open again '+pickup()+'.')}catch(e){snack(e.message,1)}render()}
function pauseRow(d,a){
 const until=pausedUntil(d,a.p),row=h('div',{class:'row',style:'margin-top:8px;flex-wrap:wrap'},h('span',{class:'mute small'},until?'Paused until '+hl(until):'Pause it for'));
 if(until)row.append(btn('Open it now','tonal',function(){return pauseApps(d,[a],0)}),btn('10 minutes more','outline',function(){return pauseApps(d,[a],Math.ceil((until-Date.now())/60000)+10)}));
 else{for(const m of [10,30,60])row.append(btn(fmtMin(m),'tonal',function(){return pauseApps(d,[a],m)}));row.append(timeBtn('Other…',function(m){return pauseApps(d,[a],m)},1440))}
 return row}
/** An app's settings as a sheet over the page, right where you are: the page behind does not move. Tap outside the sheet (or Close) to put it away. */
function appSheet(card,onClose){
 const wrap=h('div',{class:'appsheet'}),inner=h('div',{class:'appsheet-in'});
 inner.append(card);wrap.append(inner);
 wrap.onclick=function(e){if(e.target===wrap)onClose()};
 inner.onscroll=function(){sheetTop=inner.scrollTop};
 setTimeout(function(){inner.scrollTop=sheetTop},0);
 return wrap}
function appView(){try{return localStorage.getItem('appView')==='grid'?'grid':'list'}catch(e){return 'list'}}
let appSaveTimer=null;
/** The square that was tapped in the Legacy look's Squares view: its full options (the same ones the list rows have) show above the squares. */
let gridOpen=null;
function appRow(a,dv,opts){
 opts=opts||{};
 const saved=cur(dv,a.p);const d=draft[a.p]||(draft[a.p]={mode:saved.mode,schedule:saved.schedule,onTap:saved.onTap});
 const tapDefault='screen';
 const dirty=function(){return JSON.stringify({mode:d.mode,schedule:d.schedule,onTap:d.mode==='broken'?(d.onTap||tapDefault):undefined})!==JSON.stringify({mode:saved.mode,schedule:saved.schedule,onTap:saved.mode==='broken'?(saved.onTap||tapDefault):undefined})};
 const row=h('div',{class:'app'});
 const img=h('img',{src:'/api/icon/'+a.p+'?v='+(iconVer[a.p]||0),alt:'',loading:'lazy'});img.onerror=function(){img.replaceWith(h('div',{class:'ph'}))};
 const body=h('div',{class:'grow'});
 const tags=h('div');
 if(a.s)tags.append(h('span',{class:'chip'},'system app · cannot be uninstalled, use Block to switch it off'));else tags.append(h('span',{class:'chip ok'},'can be uninstalled'));
 if(a.prot)tags.append(h('span',{class:'chip'},'protected'));
 if(a.hiddenOn)tags.append(h('span',{class:'chip warn'},'currently blocked on this phone'));
 if(!saved.mode&&dv.config.blockUnlisted&&!a.prot)tags.append(h('span',{class:'chip bad'},'will be hidden (default)'));
 const ov=(dv.overrides||{})[a.p];
 if(ov)tags.append(h('span',{class:'chip bad'},'set to "'+ov+'" on the phone itself — overrides this box until cleared in Controls'));
 body.append(h('div',{style:'font-weight:500'},a.l||a.p),h('div',{class:'mute small mono',style:'word-break:break-all'},a.p),tags);
 {const gnote=googleNote(a.p);if(gnote)body.append(gnote)}

 const saveBtn=btn('Save','',async function(){
  if(d.mode==='block'&&a.p==='com.google.android.googlequicksearchbox'&&!confirm("Block the Google app completely? It disappears from the phone, and Gemini, “Hey Google” and Android Auto need it, so they stop too. (To stop only Google, choose “Our block page” instead: Gemini and Android Auto keep working.)"))return;
  if(opts.triple&&d.mode&&d.mode!=='allow'){
   const name=a.l||a.p;
   if(!confirm('"'+name+'" is part of the phone’s own system. Blocking it can break something, even the whole phone. Keep going?'))return;
   if(!confirm('Second check: if this breaks something, undoing it may need "Release device" or a factory reset. Still want to do this?'))return;
   if(!confirm('Final check: block "'+name+'" on '+dv.name+' now?'))return;}
  if(d.mode)dv.config.apps[a.p]={mode:d.mode,label:a.l,schedule:d.schedule||undefined,onTap:d.mode==='broken'?(d.onTap||tapDefault):undefined};else delete dv.config.apps[a.p];
  await saveConfigFor(dv,'Saved '+(a.l||a.p)+'. The phone applies it '+pickup()+'.');delete draft[a.p];render()});
 saveBtn.disabled=!dirty();
 const refresh=function(){saveBtn.disabled=!dirty()};
 const seg=h('div',{class:'seg'});
 const options=[['','Default',''],['allow','Allow','']];
 if(dv.config.homeScreen)options.push(['soft','Soft block','']); // only means anything while this phone's Home screen mode is on
 options.push(['broken:screen','Our block page','']);
 if(a.p==='com.google.android.googlequicksearchbox')options.push(['broken:close','Closed, stays on for the car','']);
 options.push(['block','Block','block']);
 for(const o of options){
  const lock=o[0].indexOf('broken:')===0,way=lock?o[0].slice(7):'';
  const on=lock?(d.mode==='broken'&&(d.onTap||tapDefault)===way):d.mode===o[0];
  const b=h('button',{class:(on?'on ':'')+o[2]},o[1]);
  b.onclick=function(){
   if(lock){d.mode='broken';d.onTap=way}else{d.mode=o[0];if(d.mode==='block'||d.mode==='soft')d.schedule=null}render2()};seg.append(b)}
 const render2=function(){render()};
 const ctl=h('div',{class:'row',style:'margin-top:8px'},seg);
 const installedHere=dv.packages.some(function(x){return x.p===a.p});
 // Never offer to uninstall a protected package (LockGuard itself included -- it blocks its own
 // uninstall at the Android level anyway, see PolicyApplier's setUninstallBlocked, so the button
 // would only ever fail) or a system app, which Android won't actually remove either.
 if(!a.s&&!a.prot&&installedHere)ctl.append(btn('Uninstall','danger',async function(){
  if(!confirm('Uninstall '+(a.l||a.p)+' from '+dv.name+'? This removes the app and its data from the phone.'))return;
  await call('POST','/api/devices/'+dv.id+'/command',{type:'uninstall',args:{packageName:a.p}});
  snack('Uninstall queued. The phone does it at its next check-in (within a minute).');load()}));
 const schedBtn=h('button',{class:'btn tonal'},d.schedule?'Schedule on':'Schedule');
 schedBtn.onclick=function(){open[a.p]=!open[a.p];render()};
 if(d.mode!=='block')ctl.append(schedBtn);
 ctl.append(saveBtn);
 body.append(ctl);
 if(!a.prot&&a.p!==SELF_PACKAGE&&!dv.isWindows&&!dv.isBrowser&&saved.mode!=='block'&&saved.mode!=='broken')body.append(pauseRow(dv,a));
 // Internet for this app, right here: on (filtered), on (not filtered) or off.
 if(!a.prot&&a.p!==SELF_PACKAGE&&!dv.isWindows&&!dv.isBrowser){
  const nb0=(dv.config.networkBlocklist||{})[a.p],skip0=(dv.config.filterSkipApps||[]).indexOf(a.p)>=0;
  const lockedOff=((dv.config.apps||{})[a.p]||{}).mode==='broken'&&(dv.config.lockedInternet||[]).indexOf(a.p)<0;
  const curNet=lockedOff?'nonet':nb0?'nonet':skip0?'skip':'normal';
  const net=h('div',{class:'row',style:'margin-top:8px'},h('span',{class:'mute small'},'Internet for this app:'+(lockedOff?' off while it is locked':'')));
  const ns=h('div',{class:'seg'});
  for(const o of [['normal','On, filtered',''],['skip','On, not filtered',''],['nonet','Off','block']]){
   const nbtn=h('button',{class:(curNet===o[0]?'on ':'')+o[2]},o[1]);
   nbtn.onclick=async function(){
    if(lockedOff){snack((a.l||a.p)+' is locked, so it is offline. Unlock it, or turn on “Keep internet on while locked”, to change this.',1);return}
    if(curNet===o[0])return;
    const s2=new Set(dv.config.filterSkipApps||[]),nb=Object.assign({},dv.config.networkBlocklist||{});
    s2.delete(a.p);delete nb[a.p];if(o[0]==='skip')s2.add(a.p);if(o[0]==='nonet')nb[a.p]={paused:false};
    dv.config.filterSkipApps=[...s2];dv.config.networkBlocklist=nb;
    try{await saveConfigFor(dv,(o[0]==='nonet'?'Internet off for ':'Internet back on for ')+(a.l||a.p)+'. Applies at the next check-in.')}catch(e){snack(e.message,1)}render()};
   ns.append(nbtn)}
  net.append(ns);body.append(net)}

 if(open[a.p]&&d.mode!=='block'){
  const s=d.schedule||{days:[1,2,3,4,5],from:'08:00',to:'17:00'};
  const box=h('div',{class:'sched'},h('div',{class:'mute'},'Allowed only during this window (phone\'s local time); hidden otherwise.'));
  const days=h('div',{class:'days'});
  DAYS.forEach(function(L,i){const b=h('button',{class:s.days.includes(i)?'on':''},L);
   b.onclick=function(){const set=new Set(s.days);set.has(i)?set.delete(i):set.add(i);s.days=[...set].sort();d.schedule=s;if(!d.mode)d.mode='allow';render()};days.append(b)});
  const from=h('input',{type:'time',value:s.from}),to=h('input',{type:'time',value:s.to});
  from.onchange=function(){s.from=from.value;d.schedule=s;if(!d.mode)d.mode='allow';refresh()};
  to.onchange=function(){s.to=to.value;d.schedule=s;if(!d.mode)d.mode='allow';refresh()};
  box.append(days,h('div',{class:'row'},'From',from,'to',to,btn('Always allowed','outline',async function(){d.schedule=null;render()})));
  if(!d.schedule)box.append(h('div',{class:'mute small'},'Pick days or times to turn the schedule on, then Save.'));
  body.append(box)}
 row.append(img,body);return row}
`;
