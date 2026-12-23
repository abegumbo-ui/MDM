// The list of devices and one phone's page. Part of the dashboard page (see ui.js, which puts the parts together). Plain page script and CSS: no imports here.
export const UI_DEVICES = String.raw`
/* ---------- devices ---------- */
const NAMES={message:'Message to the phone',ring:'Ring the phone',addTime:'Extra screen time',askPinControl:'Show PIN-control prompt',openStore:'Open Play Store',closeStore:'Close Play Store',lock:'Lock screen',reboot:'Reboot',wipe:'Wipe',release:'Release device',install:'Install APK',uninstall:'Uninstall app',sync:'Sync','install-result':'Install result','code:install':'Install code used','code:uninstall':'Removal code used',setPin:'Set screen PIN',clearPin:'Remove screen lock',unlock:'Unlock',addWifi:'Add Wi-Fi',resetAppCode:'Reset app code',updateAgent:'Update agent','uninstall-result':'Uninstall result',listSystemApps:'Scan for hidden system apps',locate:'Find location',checkUpdates:'Check for app updates',updateApp:'Update app',screenshot:'Screenshot'};
const ICON={hide:'🙈',show:'👁️',app:'📦',error:'⚠️',command:'▶️',restriction:'🔒',local:'🔑',security:'🛡️',update:'⬆️',lock:'🔒',watchdog:'👀'};
function isOnline(d){return d.lastSeen&&Date.now()-d.lastSeen<12*60000}
function lockedNow(d){const lk=d.info.lock;return lk&&lk.until>Date.now()}
function storeOpen(d){const u=d.info&&d.info.storeUntil;return u===-1||(u>0&&u>Date.now())}
function browsingFreely(d){return d.info.browseUntil&&d.info.browseUntil>Date.now()}
function needsUpdate(d){return latest&&d.info.versionCode&&d.info.versionCode<latest.versionCode}
/** How long until a phone has picked up a change, from the server's real numbers (the texts used to say "'+pickup()+'" everywhere).
 * On the Raspberry Pi a phone is waiting for news and is woken at once; on Cloudflare it checks in on its own timer. */
function pickup(){
 const p=(state&&state.polling)||{};
 if(p.instant)return 'within a few seconds';
 const s=p.idle||300;
 return 'within about '+(s<120?s+' seconds':Math.round(s/60)+' minutes')}
function pickupNext(){return (state&&state.polling&&state.polling.instant)?'within a few seconds':'at its next check-in ('+pickup()+')'}
/** Asks the phone to update LockGuard now (the same as Apps → Updates → Update agent), for the Update button beside the health check's warning. */
/** Health check → Fix now: the phone gives itself everything it needs again (accessibility, location, usage access, battery) at once. */
async function fixSelf(d){try{await call('POST','/api/devices/'+d.id+'/command',{type:'grantAll',args:{packageName:SELF_PACKAGE}});snack('Sent. LockGuard gives itself everything it needs '+pickupNext()+'.')}catch(e){snack(e.message,1)}}
async function updateNow(d){
 try{await call('POST','/api/devices/'+d.id+'/command',{type:'updateAgent',args:{}});snack('Update started. The phone installs it '+pickup()+' and LockGuard restarts by itself.');load()}catch(e){snack(e.message,1)}}
function pendingApps(d){const want=new Set(d.applied.hide);return d.packages.filter(function(p){return want.has(p.p)!==p.h})}
function pendingCount(d){return pendingApps(d).length}
function chipsFor(d,full){
 const c=h('div',{style:'margin-top:6px;display:flex;flex-wrap:wrap;gap:6px 0'});
 if(d.syncPaused)c.append(h('span',{class:'chip warn'},'Not connected (paused on the phone)'));
 else c.append(h('span',{class:'chip '+(isOnline(d)?'ok':'bad')},h('span',{class:'dot'}),isOnline(d)?'Online':'Offline'));
 const bat=d.info.battery;
 if(bat)c.append(h('span',{class:'chip '+(bat.pct<=15&&!bat.charging?'bad':'')},svgIcon('battery','currentColor'),bat.pct+'%'+(bat.charging?' · charging':'')));
 const wf=d.info.wifi;
 if(wf)c.append(h('span',{class:'chip'},svgIcon(wf.transport==='wifi'?'wifi':'device','currentColor'),
  wf.transport==='wifi'?(wf.ssid||'Wi-Fi'):wf.transport==='mobile'?('SIM card'+(wf.carrier?' — '+wf.carrier:'')):'No connection'));
 if(d.inflight.some(function(x){return x.type==='lock'})||d.pending)c.append(h('span',{class:'chip warn'},'Command pending'));
 if(lockedNow(d))c.append(h('span',{class:'chip warn'},'Locked until '+hl(d.info.lock.until)));
 if(storeOpen(d))c.append(h('span',{class:'chip warn'},'Play Store open'+(d.info.storeUntil>0?' until '+new Date(d.info.storeUntil).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'}):'')));
 if(browsingFreely(d))c.append(h('span',{class:'chip warn'},'Free browsing until '+hl(d.info.browseUntil)));
 if(d.info.kiosk)c.append(h('span',{class:'chip ok'},'Home screen mode'));
 if(d.info.deviceOwner===false)c.append(h('span',{class:'chip bad'},'Not device owner!'));
 if(needsUpdate(d))c.append(h('span',{class:'chip warn'},'Update available'));
 if(full){const vc=viaChip(d);if(vc)c.append(vc)}
 const n=pendingCount(d);if(n&&full)c.append(h('span',{class:'chip warn',title:pendingApps(d).map(function(p){return p.l||p.p}).join(', ')},n+' changes pending'));
 return c}
let devSearch='',devFilter='all';
const bulkSel=new Set();
function trow(icon,name,subtitle,statusEl,batt,seen,hash,checkId){
 const r=h('div',{class:'trow'});
 r.onclick=function(){location.hash=hash};
 let box=h('div');
 if(checkId){
  const cb=h('input',{type:'checkbox',title:'Select'});cb.checked=bulkSel.has(checkId);
  cb.onclick=function(e){e.stopPropagation()};
  cb.onchange=function(){cb.checked?bulkSel.add(checkId):bulkSel.delete(checkId);r.dispatchEvent(new CustomEvent('selchange',{bubbles:true}))};
  box=cb}
 r.append(box,h('div',{class:'who'},h('div',{class:'avatar'},svgIcon(icon,'currentColor')),h('div',null,h('div',{class:'name'},name),h('div',{class:'mute small'},subtitle))),
  statusEl,h('div',{class:'c-batt mute'},batt),h('div',{class:'c-seen mute'},seen),h('div',{class:'mute'},'›'));
 return r}
function renderDevices(m){
 if(uiMode==='new'){renderDevicesNew(m);return}
 const total=devices.length+browsers.length+windevices.length;
 const head=h('div',{class:'pagehead'},h('div',{class:'grow'},h('h1',null,'Devices'),h('div',{class:'sub',id:'devcount'},total+(total===1?' device':' devices'))));
 const bar=h('div',{class:'toolbar'});
 bar.append(btn('Refresh','tonal',load));
 const codes=h('button',{class:'btn'},'Add device');codes.onclick=function(){location.hash='codes'};bar.append(codes);
 bar.append(btn('Downloads','tonal',function(){location.hash='codes';setTimeout(function(){const x=document.getElementById('downloads');if(x)x.scrollIntoView({behavior:'smooth'})},120)}));
 bar.append(btn('Recently deleted','tonal',function(){location.hash='deleted'}));
 if(state.session.role==='admin'){
  const act=h('button',{class:'btn tonal'},'Activity');act.onclick=function(){location.hash='audit'};
  const tp=h('button',{class:'btn tonal'},'Templates');tp.onclick=function(){location.hash='templates'};bar.append(tp);
  const clients=h('button',{class:'btn tonal'},'Clients');clients.onclick=function(){location.hash='clients'};
  const settings=h('button',{class:'btn tonal'},'Settings');settings.onclick=function(){location.hash='settings'};
  bar.append(act,clients,settings)}
 head.append(bar);m.append(head);
 if(!total){
  m.append(h('div',{class:'card empty'},h('h2',null,'No devices yet'),h('p',{class:'mute'},'Press "Add device" to get a code for a phone or a Browser.')));
  return}

 renderInboxLink(m);
 // search + filter (filters rows in place, so typing never loses its place)
 const q=h('input',{type:'text',placeholder:'Search devices…',value:devSearch});
 const f=h('select');
 for(const o of [['all','All devices'],['online','Online'],['offline','Offline'],['update','Needs an update'],['locked','Locked now']])f.append(new Option(o[1],o[0]));
 f.value=devFilter;
 m.append(h('div',{class:'filters'},q,f));
 const bulk=h('div',{class:'bulk'});bulk.style.display='none';m.append(bulk);

 const rows=[];
 const t=h('div',{class:'table'});
 t.append(h('div',{class:'trow thead'},h('div'),h('div',null,'Device'),h('div',null,'Status'),h('div',null,'Battery'),h('div',null,'Last seen'),h('div')));
 for(const d of devices){
  const st=h('div',null);
  if(d.syncPaused)st.append(h('span',{class:'chip warn'},'Paused'));
  else st.append(h('span',{class:'chip '+(isOnline(d)?'ok':'bad')},h('span',{class:'dot'}),isOnline(d)?'Online':'Offline'));
  if(lockedNow(d))st.append(h('span',{class:'chip warn'},'Locked'));
  if(needsUpdate(d))st.append(h('span',{class:'chip warn'},'Update'));
  {const vc=viaChip(d);if(vc)st.append(vc)}
  const bat=d.info.battery;
  const sub=(state.session.role==='admin'&&d.ownerId)?d.ownerId:'Android phone';
  const row=trow('device',d.name,sub,st,bat?bat.pct+'%'+(bat.charging?' · charging':''):'—',ago(d.lastSeen),'device/'+d.id,d.id);
  rows.push({el:row,text:(d.name+' '+sub).toLowerCase(),phone:d});t.append(row)}
 for(const b of browsers){
  const row=trow('globe','Browser',b.name+' · no LockGuard app on this phone',h('div',null,h('span',{class:'chip'},'Browser')),'—',b.lastSeen?ago(b.lastSeen):'—','browser/'+b.id);
  rows.push({el:row,text:('browser '+b.name).toLowerCase(),phone:null});t.append(row)}
 for(const w of windevices){
  const row=trow('device',w.name,(w.info.hostname||'LockGuard')+' · Windows',h('div',null,h('span',{class:'chip '+(w.filterOn||w.enabled?'ok':'')},w.filterOn?'Filter on':w.enabled?'Locked down':'No filter')),'—',w.lastSeen?ago(w.lastSeen):'—','win/'+w.id);
  rows.push({el:row,text:(w.name+' windows '+(w.info.hostname||'')).toLowerCase(),phone:null});t.append(row)}
 const none=h('div',{class:'empty mute'},'No devices match.');none.style.display='none';
 t.append(none);
 m.append(t);

 const visible=function(r){
  if(devSearch&&!fuzzyHit(devSearch,r.text))return false;
  if(devFilter==='all')return true;
  const d=r.phone;if(!d)return false;
  return devFilter==='online'?isOnline(d)&&!d.syncPaused:devFilter==='offline'?!isOnline(d):devFilter==='update'?needsUpdate(d):devFilter==='locked'?lockedNow(d):true};
 const drawBulk=function(){
  const ids=rows.filter(function(r){return r.phone&&bulkSel.has(r.phone.id)&&visible(r)}).map(function(r){return r.phone.id});
  bulk.textContent='';
  if(!ids.length){bulk.style.display='none';return}
  bulk.style.display='flex';
  bulk.append(h('b',null,ids.length+(ids.length===1?' phone selected':' phones selected')));
  const send=async function(label,type,args,confirmMsg){
   if(confirmMsg&&!confirm(confirmMsg))return;
   let ok=0,bad=0;
   for(const id of ids){try{await call('POST','/api/devices/'+id+'/command',{type:type,args:args||{}});ok++}catch(e){bad++}}
   snack(label+' queued for '+ok+(ok===1?' phone':' phones')+(bad?' ('+bad+' failed)':'')+'. Each runs it at its next check-in.',bad>0);load()};
  bulk.append(btn('Sync now','tonal',function(){return send('Sync','sync')}),
   btn('Lock screen','tonal',function(){return send('Lock','lock',{minutes:0},'Lock the screen on '+ids.length+(ids.length===1?' phone?':' phones?'))}),
   btn('Clear','outline',async function(){bulkSel.clear();for(const c of t.querySelectorAll('input[type=checkbox]'))c.checked=false;drawBulk()}))};
 const apply=function(){
  let n=0;
  for(const r of rows){const v=visible(r);r.el.style.display=v?'':'none';if(v)n++}
  none.style.display=n?'none':'block';
  document.getElementById('devcount').textContent=(n===total?total:n+' of '+total)+(total===1?' device':' devices');
  drawBulk()};
 q.oninput=function(){devSearch=q.value;apply()};
 f.onchange=function(){devFilter=f.value;apply()};
 t.addEventListener('selchange',drawBulk);
 apply();drawBulk();
}

function kv(k,v){return h('div',{class:'kv'},h('span',{class:'mute'},k),h('b',null,v))}
function resetCard(d){
 const i=d.info,rs=i.restrictions||[];
 const rows=[];
 rows.push(i.bootloader==='locked'?[1,'Bootloader locked','Nobody can flash or erase the phone from a computer.']
  :i.bootloader==='unlocked'?[0,'Bootloader is UNLOCKED','With an unlocked bootloader the protection can be erased from a computer. Use a phone whose bootloader stays locked.']
  :[2,'Bootloader state unknown','The phone did not report it.']);
 rows.push(i.frpSupported===false?[0,'Android is too old for reset protection','Android 11 or newer is needed.']
  :i.frpAccounts>0?[1,'Reset protection is set','After a reset from recovery mode, setup demands '+i.frpAccounts+' Google account(s) you chose.']
  :[0,'Reset protection is not set','Add your Google account ID below.']);
 rows.push(rs.indexOf('no_factory_reset')>=0?[1,'Reset from Settings is blocked','']:[0,'Reset from Settings is not blocked','Turn on "Block factory reset from Settings".']);
 rows.push(rs.indexOf('no_safe_boot')>=0?[1,'Safe Mode is blocked','']:[0,'Safe Mode is not blocked','Turn on "Block Safe Mode".']);
 rows.push(rs.indexOf('no_debugging_features')>=0?[1,'Developer options and USB debugging are blocked','']:[0,'Developer options / USB debugging are not blocked','Turn on "Block Developer options and USB debugging" when you are done setting up.']);
 if(i.securityPatch){const months=(Date.now()-new Date(i.securityPatch).getTime())/2629800000;
  rows.push(months<=12?[1,'Security patch '+i.securityPatch,'Recent enough.']:[2,'Security patch '+i.securityPatch+' is old','Old patches have known ways around reset protection. Install system updates.'])}
 const strong=rows.every(function(r){return r[0]===1});
 const card=h('div',{class:'card'},h('div',{class:'row'},h('h2',{class:'grow'},'Reset protection'),h('span',{class:'chip '+(strong?'ok':'warn')},strong?'Strong':'Not yet strong')));
 for(const r of rows)card.append(h('div',{class:'kv'},h('span',null,(r[0]===1?'✅ ':r[0]===0?'❌ ':'⚠️ ')+r[1]),h('span',{class:'mute small',style:'text-align:right;max-width:55%'},r[2])));
 card.append(h('div',{class:'mute small',style:'margin-top:8px'},'No phone protection is unbreakable. This checks the known ways around a reset: resetting from Settings, Safe Mode, USB debugging, an unlocked bootloader, an old system, and simply setting the phone up again.'));
 return card}

function phoneLocalNote(m,text){
 m.append(h('div',{class:'card'},h('div',{class:'mute'},text)))}

/** Paste a Google Play link: the dashboard only passes it on; the phone finds the app in it, installs it, and holds it for approval unless ticked. */
function renderPlayInstall(m,dv){
 if(dv.isBrowser||dv.isWindows)return;
 const input=h('input',{type:'text',placeholder:'https://play.google.com/store/apps/details?id=…',style:'flex:1;min-width:220px'});
 const out=h('div',{class:'mute small',style:'margin-top:6px'});
 const approve=h('input',{type:'checkbox'});
 const queue=h('div',{style:'margin-top:12px'});
 let timer=null;
 const paintQueue=function(){
  queue.textContent='';const rows=installQueueRows(dv);
  if(rows.length){queue.append(h('div',{class:'mute small',style:'font-weight:600;margin-bottom:4px'},'Install queue'));for(const r of rows)queue.append(installRow(dv,r))}
  const busy=rows.some(function(r){return r.state==='queued'||r.state==='sent'||r.state==='downloading'||r.state==='installing'});
  clearTimeout(timer);
  if(busy)timer=setTimeout(async function(){if(!document.body.contains(queue))return;
   try{const j=await call('GET','/api/devices');const fresh=(j.devices||j).find(function(x){return x.id===dv.id});if(fresh){dv.queuedInstalls=fresh.queuedInstalls;dv.info=fresh.info;dv.results=fresh.results;dv.applied=fresh.applied}}catch(e){}
   paintQueue()},4000)};
 const go=async function(){const link=input.value.trim();if(!link){out.textContent='Paste the app\'s Google Play link first.';return}
  const ok=approve.checked;try{await call('POST','/api/devices/'+dv.id+'/command',{type:'installApp',args:{link:link,approve:ok}});input.value='';out.textContent='Sent. Follow it in the install queue below: the phone finds the app, installs it in the background, and '+(ok?'it opens right away (approved).':'then it waits for your OK.');snack('Sent to the phone.');
   dv.queuedInstalls=(dv.queuedInstalls||[]).concat([{id:'new'+Date.now(),link:link,approve:ok,at:Date.now()}]);paintQueue()}catch(e){out.textContent=e.message}};
 input.addEventListener('keydown',function(e){if(e.key==='Enter')go()});
 m.append(h('div',{class:'card'},h('h2',null,'Install from Google Play'),
  h('div',{class:'mute'},'Paste an app\'s Google Play link and the phone installs it by itself, in the background, with no Play Store and no Google account needed on the phone. It then waits for your OK like any new app, unless you tick Approve right away. Needs the phone to be online. Only free apps.'),
  h('div',{class:'row',style:'margin-top:8px;gap:8px;flex-wrap:wrap;align-items:center'},input,h('label',{class:'row small',style:'gap:6px;white-space:nowrap'},approve,'Approve right away'),btn('Install on this phone','',go)),out,queue));
 paintQueue();}
/** The install queue under "Install from Google Play": what the phone reported for each app sent from a link, refreshed every few seconds while anything is on its way. */
function installQueueRows(dv){
 const rows=[];
 for(const q of (dv.queuedInstalls||[]))rows.push({key:q.id,label:q.link,state:'queued',at:q.at});
 const tracked=new Set();
 for(const e of ((dv.info&&dv.info.installQueue)||[]).slice().reverse()){tracked.add(e.id);rows.push({key:e.id||e.pkg,pkg:e.pkg,label:e.label||e.pkg,state:e.state,pct:e.pct,size:e.size,error:e.error,approved:e.approved,at:e.updated||e.at})}
 for(const r of (dv.results||[]).slice().reverse())if(r.type==='installApp'&&r.ok===false&&!tracked.has(r.id)&&Date.now()-(r.at||0)<86400e3)rows.push({key:r.id,label:'A link',state:'failed',error:r.msg,at:r.at});
 return rows}
function installRow(dv,r){
 const words={queued:'Sent. Waiting for the phone to pick it up…',sent:'The phone got it. Starting…',downloading:'Downloading'+(r.pct!=null?' '+r.pct+'%':'…')+(r.size?' of '+(r.size/1048576).toFixed(1)+' MB':''),installing:'Installing…',installed:'Installed ✓'+(r.approved?' (approved)':''),waiting:'Installed. Waiting for your OK',failed:'Didn\'t install: '+(r.error||'unknown reason')};
 const color=r.state==='failed'?'var(--error)':r.state==='installed'?'var(--good,#2e7d32)':r.state==='waiting'?'var(--primary)':'';
 const img=r.pkg?h('img',{src:'/api/icon/'+r.pkg,alt:'',style:'width:36px;height:36px;border-radius:9px'}):h('div',{style:'width:36px;height:36px;border-radius:9px;background:var(--surface-3)'});
 if(r.pkg)img.onerror=function(){img.replaceWith(h('div',{style:'width:36px;height:36px;border-radius:9px;background:var(--surface-3)'}))};
 const body=h('div',{class:'grow',style:'min-width:0'},h('div',{style:'font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap'},r.label),h('div',{class:'small',style:color?'color:'+color:''},words[r.state]||r.state));
 if(r.state==='downloading'||r.state==='installing'){const pct=r.state==='installing'?100:(r.pct||0);body.append(h('div',{style:'height:6px;border-radius:3px;background:var(--surface-3);margin-top:6px;overflow:hidden'},h('div',{style:'height:100%;width:'+pct+'%;background:var(--primary);transition:width .4s'})))}
 if(r.state==='waiting'&&r.pkg)body.append(h('div',{class:'row',style:'margin-top:6px;gap:8px'},
  btn('Approve','',async function(){dv.config.apps[r.pkg]={mode:'allow',label:r.label};await saveConfigFor(dv,'Approved '+r.label+'. It appears on the phone '+pickup()+'.');render()}),
  btn('Block','danger',async function(){dv.config.apps[r.pkg]={mode:'block',label:r.label};await saveConfigFor(dv,'Blocked '+r.label+'.');render()})));
 return h('div',{class:'app',style:'align-items:flex-start'},img,body)}
function renderSystemApps(m,dv){
  const sal=h('div',{class:'card'},h('h2',null,'System apps'),
   h('div',{class:'mute'},'Apps built into the phone with no icon of their own -- not what shows in "Apps on this phone". Scanning asks the phone directly; it is not kept in sync automatically. Blocking one of these needs extra confirmation: it can break a part of the phone.'));
  sal.append(h('div',{style:'margin-top:8px'},btn('Scan for hidden system apps','tonal',async function(){
   await call('POST','/api/devices/'+dv.id+'/command',{type:'listSystemApps',args:{}});
   snack('Scanning. The phone reports back '+pickupNext()+' -- tap Refresh after a moment.');load()})));
  const lastScan=dv.results.slice().reverse().find(function(r){return r.type==='listSystemApps'});
  if(!lastScan)sal.append(h('div',{class:'mute small',style:'margin-top:8px'},'Not scanned yet.'));
  else if(!lastScan.ok)sal.append(h('div',{class:'mute small',style:'margin-top:8px'},'Last scan failed: '+lastScan.msg));
  else{
   let sysApps=[];try{sysApps=JSON.parse(lastScan.msg)}catch(e){}
   sal.append(h('div',{class:'mute small',style:'margin-top:8px'},sysApps.length+' found, as of '+ago(lastScan.at)+'.'));
   const sq=h('input',{type:'text',placeholder:'Search system apps',value:sysAppSearch,style:'width:100%;margin-top:8px'});
   sq.oninput=function(){sysAppSearch=sq.value;const pos=sq.selectionStart;render();const n=document.querySelector('#main input[placeholder="Search system apps"]');if(n){n.focus();n.setSelectionRange(pos,pos)}};
   sal.append(sq);
   const shown=sysApps.filter(function(a){return fuzzyHit(sysAppSearch,(a.l||'')+' '+a.p.split('.').join(' '))});
   for(const a of shown)sal.append(appRow({p:a.p,l:a.l,s:true,prot:false,hiddenOn:a.h?1:0},dv,{triple:true}));
   if(!sysApps.length)sal.append(h('div',{class:'mute'},'No hidden system apps found.'));
   else if(!shown.length)sal.append(h('div',{class:'mute'},'No system apps match.'))}
  m.append(sal);
}

function renderDeviceDetail(m,d){
 if(deviceSection==='music'||deviceSection==='pictures'){const w=whereIs(deviceSection);deviceSection=w[0];subs[w[0]]=w[1]} // kept from before these were tabs
 if(d.id!==lastOpenId){lastOpenId=d.id;try{sessionStorage.setItem('lastOpenId',d.id)}catch(e){}setDeviceSection(null);subs={};saveSubs()}
 const headBox=h('div',{class:'pagehead'},h('div',{class:'avatar'},svgIcon('device','currentColor')),h('div',{class:'grow'},h('h1',null,d.name),chipsFor(d,true)),
   btn('Rename','tonal',async function(){const nm=prompt('Name for this phone, so you can tell whose it is (for example "Dovid\'s phone")',d.name);if(!nm||!nm.trim())return;try{await call('PUT','/api/devices/'+d.id+'/name',{name:nm.trim()});snack('Renamed.');load()}catch(e){snack(e.message,1)}}),btn('Refresh','tonal',load));
 m.append(headBox);
 if(state.session&&state.session.viewOnly)m.append(h('div',{class:'card',style:'border-color:var(--warn)'},h('div',{class:'mute'},'This login can only look. Changes have to be made from a full login.')));

 const queue=async function(label,type,args){await call('POST','/api/devices/'+d.id+'/command',{type:type,args:args||{}});snack(label+' queued. The phone runs it '+pickupNext()+'.');load()};
 const cmd=function(box,label,type,args,confirmMsg,cls){box.append(btn(label,cls||'tonal',async function(){
   if(confirmMsg&&!confirm(confirmMsg))return;let a=args;if(typeof args==='function'){a=args();if(!a)return}await queue(label,type,a)}))};

 // ----- Overview (status + location + activity; the phone app has no single tile for this, it's
 // the dashboard's own equivalent of AdminActivity's Overview toggle+status card) -----
 const ov=h('section',{class:'cols'});
 if(window.LockGuardApp&&state.session&&state.session.phone)ov.append(h('div',{class:'card'},h('h2',null,'Only on this phone'),h('div',{class:'mute'},'The master code, emergency unlock, handing the phone to another manager app, and teaching the Settings menu a screen are done on the phone itself.'),h('div',{class:'row',style:'margin-top:10px'},btn('Open the phone\'s own screen','tonal',function(){window.LockGuardApp.phoneScreen()}))));
 if(d.syncPaused)ov.append(h('div',{class:'card',style:'border-color:var(--warn)'},h('h2',null,'Not connected'),h('div',{class:'mute'},'This device is not connected to the dashboard because it was turned off (from this phone\'s own Admin screen, to save battery). It keeps enforcing whatever it had last. It reconnects only when someone turns it back on there — nothing here can reach it in the meantime.')));
 renderSos(ov,d);
 if(uiMode==='new')waitLine(ov,d);else{renderAppRequests(ov,d);siteRequestsCard(ov,d)} // the New look has them on its own home
 renderHealthSummary(ov,d);
 renderRightNow(ov,d);renderModes(ov,d);
 essStatus(ov,d);
 // What the phone is, and whose it is: its own tab.
 const about=h('section');
 const info=h('div',{class:'card'},h('h2',null,'Phone'));
 info.append(kv('Recovery code',fmtRecovery(d.fallbackCode)||'not seen yet (needs a check-in on a current build)'),
  kv('Android',d.info.android||'?'),kv('Agent build',(d.info.versionCode||'?')+(latest?' (latest '+latest.versionCode+')':'')),
  kv('Last check-in',ago(d.lastSeen)),kv('Battery',d.info.battery?d.info.battery.pct+'%'+(d.info.battery.charging?' (charging)':''):'unknown'),
  kv('Connection',d.info.wifi?(d.info.wifi.transport==='wifi'?'Wi-Fi '+(d.info.wifi.ssid||'(name hidden)')+(d.info.wifi.rssi?' · '+d.info.wifi.rssi+' dBm':''):d.info.wifi.transport==='mobile'?'SIM card'+(d.info.wifi.carrier?' — '+d.info.wifi.carrier:''):'None'):'unknown'),
  kv('Screen lock',d.info.screenLock===undefined?'unknown':d.info.screenLock?'On'+(d.info.lockStrength&&d.info.lockStrength!=='set'?' · '+d.info.lockStrength:''):'Off'),
  kv('PIN control',d.info.pinControl===undefined?'unknown':d.info.pinControl?'Ready: you can set or remove the lock':'Not active yet (see Lock)'),
  kv('Apps',d.packages.length+' ('+d.packages.filter(function(p){return p.h}).length+' hidden)'),
  kv('Sync',pendingCount(d)?pendingApps(d).map(function(p){const want=new Set(d.applied.hide);return (p.l||p.p)+(want.has(p.p)?' (hiding)':' (showing)')}).join(', ')+' — applies '+pickup()+'':'In sync'));
 if(d.adminPin&&d.adminPin.ok){
  const pinV=h('b',null,'••••');const showPin=h('button',{class:'btn outline',style:'padding:2px 10px;margin-left:8px'},'Show');showPin.onclick=function(){pinV.textContent=d.adminPin.pin};
  info.append(h('div',{class:'kv'},h('span',{class:'mute'},'PIN you set'),h('span',null,pinV,showPin)))}
 const nOv=Object.keys(d.overrides||{}).length;
 if(nOv)info.append(kv('Changed on the phone',nOv+' app(s)'));
 about.append(info);
 if(state.session.role==='admin'){
  const ownerCard=h('div',{class:'card'},h('h2',null,'Owner'),
   h('div',{class:'mute'},'Which client account (if any) this phone belongs to -- they see only their own devices and can manage this one from their own login. Admin always sees every device regardless.'));
  const sel=h('select',{style:'width:100%;margin-top:8px'});
  sel.append(h('option',{value:''},'Admin only (no client)'));
  for(const c of clients)sel.append(h('option',{value:c.id},c.name+' ('+c.id+')'));
  sel.value=d.ownerId||'';
  sel.onchange=async function(){
   try{await call('PUT','/api/devices/'+d.id+'/owner',{ownerId:sel.value||null});d.ownerId=sel.value||null;snack('Saved.');load()}catch(e){snack(e.message,1);sel.value=d.ownerId||''}};
  ownerCard.append(sel);
  {const nm=h('input',{type:'text',placeholder:'Their name (this is also what they log in with)',style:'width:100%;margin-top:12px'});const pw=h('input',{type:'password',placeholder:'A password for them (6+ characters)',style:'width:100%;margin-top:8px'});
   ownerCard.append(h('div',{style:'margin-top:14px;font-weight:500'},'Or give it to someone new'),h('div',{class:'mute small'},'Makes a login for them and gives them this phone, with full control of it. Tell them the name and password yourself.'),nm,pw,h('div',{style:'margin-top:8px'},btn('Create login and give this phone','tonal',async function(){
    try{const login=nm.value.trim().toLowerCase().replace(/[^a-z0-9_-]+/g,'-').replace(/^-+|-+$/g,'').slice(0,32);
     if(login.length<3){snack('Use a name of at least 3 letters or numbers.',1);return}
     const made=await call('POST','/api/clients',{loginName:login,name:nm.value.trim()||login,password:pw.value});
     const id=(made&&made.id)||login;const groups=(state&&state.permGroups)||[];
     if(groups.length)await call('PUT','/api/clients/'+id+'/perms',{perms:groups.map(function(g){return g.key})});
     await call('PUT','/api/devices/'+d.id+'/owner',{ownerId:id});
     snack('Done. They log in as "'+login+'" with the password you chose.');clients=await call('GET','/api/clients');load()
    }catch(e){snack(e.message,1)}})))}
  about.append(ownerCard);
 }
 const acts=h('div',{class:'card'},h('h2',null,'Activity'));
 if(d.pending)acts.append(h('div',{class:'act'},'⏳ '+d.pending+' command(s) waiting for the phone\'s next check-in'));
 for(const c of d.inflight)acts.append(h('div',{class:'act'},'⏳ '+(NAMES[c.type]||c.type)+' — sent '+ago(c.at)+', waiting for the phone to confirm'));
 for(const r of d.results.slice().reverse().slice(0,6).filter(function(r){return r.type!=='listSystemApps'&&r.type!=='locate'&&r.type!=='checkUpdates'&&r.type!=='findScreen'}))acts.append(h('div',{class:'act'},(r.ok?'✅ ':'❌ ')+(NAMES[r.type]||r.type)+(r.msg?' — '+r.msg:'')+' · '+ago(r.at)));
 if(acts.children.length===1)acts.append(h('div',{class:'mute'},'No activity yet.'));

 // ----- Lock (hub: Lock / App lock / Administrator code -- every kind of lock in one place) -----
 const lockSub=getSub('security');
 const lk=h('section');
 if(lockSub==='screen'){
  const lockBox=h('div',{class:'card'},h('h2',null,'Lock'),lockStatusRow(d));const lr=h('div',{class:'row',style:'margin-top:8px'});
  lr.append(btn('Lock…','',async function(){
    const v=await ask('Lock this phone',[
     {key:'minutes',label:'How long',options:[['0','Just lock the screen'],['5','5 minutes'],['15','15 minutes'],['30','30 minutes'],['60','1 hour'],['120','2 hours'],['240','4 hours'],['480','8 hours']]},
     {key:'message',label:'Message shown on the phone (optional)',placeholder:'e.g. Back at 3 PM. Call me if urgent.',max:140}],'Lock',
     'For a timed lock the phone shows your message and a countdown, and nothing else can be opened until time is up (or you unlock it). Emergency calls stay available.');
    if(!v)return;await queue('Lock','lock',{minutes:parseInt(v.minutes,10),message:v.message})}));
  cmd(lr,'End timed lock','unlock',{},null,lockedNow(d)?'':'outline');
  cmd(lr,'Set PIN or password','setPin',function(){const pin=prompt('New screen lock. Digits only (4 to 16) make a PIN; letters or symbols (4 to 64 characters) make a password. A pattern cannot be set from here.');return pin?{pin:pin}:null});
  cmd(lr,'Remove screen lock','clearPin',{},'Take the screen lock (PIN, pattern or password) off this phone?','outline');
  if(d.info.pinControl===false&&d.info.screenLock!==false)cmd(lr,'Turn on PIN control (shows a prompt on the phone)','askPinControl',{},'This makes a screen appear on the phone asking for its CURRENT lock. Whoever is holding the phone enters it once, and PIN control is on from then. Continue?','tonal');
  lockBox.append(lr);
  lockBox.append(h('div',{class:'mute small',style:'margin-top:8px'},'End timed lock only ends a lock you started with Lock… (the countdown with your message). It does NOT remove the phone\'s PIN or pattern: use Remove screen lock for that (PIN control must be ON).'));
  lockBox.append(h('div',{class:'mute small',style:'margin-top:10px'},(d.info.screenLock===false?'This phone has no screen lock. ':'The lock on it now: '+(d.info.lockStrength||'set')+'. ')+(d.info.pinControl?'PIN control is ready: Set PIN and Remove screen lock work.':'PIN control is not on yet. A phone with no lock gets it by itself. A phone that already has a lock needs its current lock entered ONCE (Android lets nobody else approve this): press "Turn on PIN control" above and the prompt appears on the phone, or on the phone go to LockGuard → Administrator → Security → Lock → Activate PIN Control.')));
  lockBox.append(h('div',{class:'mute small',style:'margin-top:10px'},'Nobody can read a PIN or pattern the person chose themselves, not even the phone\'s maker. What you can do: take it off (Remove screen lock) or replace it (Set PIN), which needs PIN control to be ready (Overview). A PIN you set here is shown under Home → This phone. To make sure every lock is one you set, switch on \'Only the administrator can set the screen lock\' in Locks and codes → Restrictions.'));
  lk.append(lockBox);
  const appLockOn=!!d.info.appLock;
  const alBox=h('div',{class:'card'},h('h2',null,'App lock'),
   h('div',{class:'mute'},appLockOn?'On: opening LockGuard on the phone needs its own PIN.':'Off: anyone who opens LockGuard on the phone sees it with no extra check.'));
  const alRow=h('div',{class:'row',style:'margin-top:8px'});
  alRow.append(btn(appLockOn?'Change App PIN…':'Turn on App lock…','',async function(){
    const pin=prompt('New app-lock PIN (4+ characters). Needed to open LockGuard on the phone.');
    if(!pin)return;await queue('App lock','setAppLockPin',{pin:pin})}));
  if(appLockOn)alRow.append(btn('Turn off App lock','outline',async function(){
    if(!confirm('Turn off App lock on this phone?'))return;await queue('App lock','clearAppLockPin',{})}));
  alBox.append(alRow,h('div',{class:'mute small',style:'margin-top:10px'},'Nobody can read a PIN the person chose themselves, not even the phone\'s maker -- same as the screen lock PIN above. Setting one here replaces whatever was set on the phone itself. Needs an agent build that knows setAppLockPin/clearAppLockPin -- if the phone replies "unknown command", update the agent first (Phone settings → Controls → Update agent) and try again once it has checked in. Applies '+pickup()+'.'));
  lk.append(alBox);
 } else if(lockSub==='admincode'){
  const mc=h('div',{class:'card'},h('h2',null,'Administrator code (master code)'),
   h('div',{class:'mute'},'Works on this phone with no internet (Agent → Administrator): lock, set PIN, install APKs, show/hide apps, release, erase. The phone only stores a scrambled version. Status: '+(d.masterSet?'set':'not set')+'.'));
  mc.append(shownCodeRow(d.masterSet,d.masterCode));
  const code=h('input',{type:'password',placeholder:'New administrator code (6+ characters, letters/numbers/symbols)',style:'width:100%;margin-top:8px'});
  mc.append(code,h('div',{class:'row',style:'margin-top:8px'},
   btn(d.masterSet?'Change administrator code':'Set administrator code','',async function(){
    const v=code.value;if(!/^[\x20-\x7e]{6,64}$/.test(v)){snack('Use 6 to 64 normal keyboard characters.',1);return}
    const salt=crypto.getRandomValues(new Uint8Array(16));
    const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(v),'PBKDF2',false,['deriveBits']);
    const bits=new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:salt,iterations:state.masterIterations},key,256));
    const hex=function(a){return [...a].map(function(b){return b.toString(16).padStart(2,'0')}).join('')};
    await call('PUT','/api/devices/'+d.id+'/master',{salt:hex(salt),hash:hex(bits),code:v});code.value='';d.masterSet=true;d.masterCode=v;snack('Administrator code saved. The phone receives it at its next check-in.');render()}),
   d.masterSet?btn('Remove','outline',async function(){if(!confirm('Remove this phone\'s administrator code? Its on-phone admin panel stops working.'))return;await call('DELETE','/api/devices/'+d.id+'/master');d.masterSet=false;snack('Administrator code removed.');render()}):null));
  lk.append(mc);
  // The user's code: not the administrator. Opens only what is allowed below, for a while, never adult sites.
  const uc=h('div',{class:'card'},h('h2',null,'User code (opens things for a while)'),
   h('div',{class:'mute'},'A second code, for the person using the phone or someone you trust. It is NOT the administrator code: it cannot change settings or remove LockGuard. Typed on a blocked page or on the phone\'s User screen, it opens what you allow here, for a while, then it closes again by itself. Adult sites never open with it. Status: '+(d.unlockCodeSet?'set':'not set')+'.'));
  uc.append(shownCodeRow(d.unlockCodeSet,d.unlockCodeShown));
  const ucode=h('input',{type:'password',placeholder:'New user code (4+ characters)',style:'width:100%;margin-top:8px'});
  uc.append(ucode,h('div',{class:'row',style:'margin-top:8px'},
   btn(d.unlockCodeSet?'Change user code':'Set user code','',async function(){
    const v=ucode.value;if(!/^[\x20-\x7e]{4,64}$/.test(v)){snack('Use 4 to 64 normal keyboard characters.',1);return}
    const salt=crypto.getRandomValues(new Uint8Array(16));
    const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(v),'PBKDF2',false,['deriveBits']);
    const bits=new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:salt,iterations:state.masterIterations},key,256));
    const hex=function(a){return [...a].map(function(b){return b.toString(16).padStart(2,'0')}).join('')};
    await call('PUT','/api/devices/'+d.id+'/unlock-code',{salt:hex(salt),hash:hex(bits),code:v});ucode.value='';d.unlockCodeSet=true;d.unlockCodeShown=v;snack('User code saved. The phone receives it at its next check-in.');render()}),
   d.unlockCodeSet?btn('Remove','outline',async function(){if(!confirm('Remove the user code? It stops working on the phone.'))return;await call('DELETE','/api/devices/'+d.id+'/unlock-code');d.unlockCodeSet=false;snack('User code removed.');render()}):null));
  const ur=Object.assign({sites:true,apps:true,store:true,maxMinutes:60,lockedKinds:['gambling','drugs','scams']},d.config.unlockCodeRules||{});
  const saveRules=async function(msg){d.config.unlockCodeRules=ur;try{await saveConfigFor(d,msg+' Applies '+pickup()+'.')}catch(e){snack(e.message,1)}render()};
  const ruleRow=function(key,title,help){return h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},title),h('div',{class:'mute'},help)),
   sw(ur[key]!==false,function(v){ur[key]=v;saveRules(title+(v?': on.':': off.'))}))};
  uc.append(h('div',{style:'margin-top:14px;font-weight:500'},'What the user code may open'),
   ruleRow('sites','Blocked websites','A blocked page shows "I have a code". The site opens for the time chosen.'),
   ruleRow('apps','Blocked apps','From the User screen: "I have a code", then pick the app.'),
   ruleRow('store','The Google Play Store','Opens it for the time chosen.'));
  const maxSel=h('select',null);[[15,'15 minutes'],[30,'30 minutes'],[60,'1 hour'],[120,'2 hours'],[240,'4 hours'],[1440,'A whole day']].forEach(function(o){const op=new Option(o[1],String(o[0]));if(o[0]===ur.maxMinutes)op.selected=true;maxSel.append(op)});
  maxSel.onchange=function(){ur.maxMinutes=Number(maxSel.value);saveRules('User code: at most '+maxSel.options[maxSel.selectedIndex].text+' at a time.')};
  uc.append(h('div',{class:'row',style:'margin-top:10px;gap:10px;align-items:center'},h('span',null,'Longest time at once'),maxSel));
  const KINDS=[['gambling','Gambling'],['drugs','Drugs'],['scams','Scams and harmful sites'],['piracy','Piracy'],['social','Social media'],['news','News'],['shopping','Shopping'],['games','Games'],['video','Video and streaming'],['dating','Dating']];
  const kindsBox=h('div',{style:'margin-top:10px'},h('div',{style:'font-weight:500'},'Never opens these kinds of site'),h('div',{class:'mute small'},'Adult sites are always closed to the user code. Sites on your own block list are too.'));
  KINDS.forEach(function(k){const cb=h('input',{type:'checkbox'});cb.checked=ur.lockedKinds.includes(k[0]);
   cb.onchange=function(){const s=new Set(ur.lockedKinds);cb.checked?s.add(k[0]):s.delete(k[0]);ur.lockedKinds=[...s];saveRules('User code: '+k[1]+(cb.checked?' locked.':' may be opened.'))};
   kindsBox.append(h('label',{class:'row small',style:'gap:8px;margin-top:6px;align-items:center'},cb,k[1]))});
  uc.append(kindsBox);
  lk.append(uc);
  lk.append(h('div',{class:'card'},h('h2',null,'Recovery code'),
   h('div',{class:'mute'},'This phone\'s own code, generated by the phone itself the first time it ran. Always works here, with no internet, even with no administrator code set — different from every other phone\'s.'),
   d.fallbackCode?h('div',{class:'code',style:'margin-top:8px;font-size:22px;letter-spacing:2px'},fmtRecovery(d.fallbackCode)):h('div',{class:'mute small',style:'margin-top:8px'},'Not seen yet — shows up after this phone\'s first check-in.')));
  renderPhoneCodes(lk,d);
 }

 // ----- Messages -----
 const msgs=h('section');
 if((d.messages||[]).length){
  const mc=h('div',{class:'card',style:'border-color:var(--primary)'},h('h2',null,'Messages from the phone ('+d.messages.length+')'));
  for(const msg of d.messages.slice().reverse()){
   mc.append(h('div',{class:'app'},h('div',{class:'grow'},h('div',null,msg.msg),h('div',{class:'mute small'},ago(msg.at))),
    btn('Dismiss','outline',async function(){await call('DELETE','/api/devices/'+d.id+'/messages?id='+encodeURIComponent(msg.id));load()})))}
  msgs.append(mc)
 } else msgs.append(h('div',{class:'card'},h('div',{class:'mute'},'No messages from the phone yet.')));

 // ----- Log (dashboard-only -- the phone app has no log viewer of its own) -----
 const lg=h('section');
 const pl=h('div',{class:'card'},h('h2',null,'Dashboard log'),h('div',{class:'mute'},'What was sent from here. Compare against Phone log below to see whether it actually arrived -- it should, '+pickup()+'.'));
 if(!d.pushLog.length)pl.append(h('div',{class:'mute small',style:'margin-top:8px'},'Nothing sent yet.'));
 for(const p of d.pushLog.slice().reverse()){
  const row=h('div',{class:'act'},'📤 '+ago(p.at));
  for(const c of p.changes)row.append(h('div',{class:'mute small',style:'margin-left:20px'},c));
  pl.append(row)}
 renderConfigHistory(lg,d);
 lg.append(acts,pl);
 const ll=h('div',{class:'card'},h('h2',null,'Phone log'),h('div',{class:'mute'},'What the phone itself did and noticed.'));
 if(!d.events.length)ll.append(h('div',{class:'mute small',style:'margin-top:8px'},'Nothing logged yet.'));
 for(const e of d.events.slice().reverse())ll.append(h('div',{class:'act'},(ICON[e.k]||'•')+' '+e.m+' · '+ago(e.at)));
 lg.append(ll);


 // Drawn here because they share the code above; every other page is in ui-layout.js and is drawn only when it is opened.
 const made={'overview/status':ov,'overview/messages':msgs,'overview/log':lg,'overview/phone':about,'security/screen':lk,'security/admincode':lk};

 // ----- search: every group and tab -----
 const searchIndex=[
   ['Remote control: see the screen and tap, swipe and type on the phone from here','safety','remote'],['Set days and hours: every schedule in one list (bedtime, apps at set times, internet hours, Shabbos mode)','time','main'],['Pictures and videos: hide nudity, cover skin, no pictures, block videos, sites set differently, photo alerts','browser','pictures'],['Main page of Apps: every app with Allow, Block, Locked, time and internet (same as the New look)','apps','main'],['Main page of Screen time: daily limit, bedtime, every schedule, Shabbos mode','time','main'],['Main page of Browser: what can they open, safe browsing, approved sites, pictures and videos','browser','main'],['Main page of YouTube: what they can watch, YouTube Music','youtube','yt'],['Focus times: school time, homework, dinner (only chosen apps at set hours, optionally no internet)','time','hours'],['Force stop an app every time it opens (close it for real): Locked','apps','main'],['Make an app crash: Locked (it opens, shows keeps stopping and goes back home; it stays on the phone)','apps','main'],['Fix the phone: LockGuard gives itself accessibility, usage access, location and battery again (Health check, Fix now)','safety','health'],['Shabbos mode: only calls from Friday before sunset to Saturday night (automatic sunset times), apps that stay open, no internet','time','shabbos'],['Daily data limit per app (MB a day, then no internet until midnight)','internet','appnet'],['Your not allowed page: your own message and colour (block page)','browser','main'],['Screen and sound: black and white (grey) screen at night, volume limit, never silent ringer, lock screen message','device','screen'],['Internet per app: Wi-Fi only, only at set hours, no internet (app still works offline), not filtered','internet','appnet'],['Pause ad blocking for a while, YouTube ads, apps that may show ads','browser','main'],['Approval mode: hold newly installed apps until I approve them','apps','rules'],['App groups: block social media, games, video, dating, shopping all at once','apps','rules'],
   ['Break (lunch): a time when the phone works normally, whatever the limits','time','hours'],['Update the LockGuard app (the agent) automatically','apps','updates'],
   ['Also close these kinds of site in every browser (news, shopping, games...) / close only these kinds of site','browser','main'],['Ads covered in black: notice sites that refuse ad blocking automatically','browser','main'],
   ['Do not look inside Google (stops "are you a robot?")','browser','advanced'],['Turn the internet off, or let only email through','overview','status'],
   ['Alerts to my phone or email: a phone battery is low, new apps, worrying words (Settings page)','@page','settings'],
  ['YouTube Music: allow songs, find a song, the YouTube Music icon','youtube','music'],['Allow YouTube channels and videos (YouTube tab)','youtube','yt'],['Let them download songs','youtube','yt'],['Status, location and activity','overview','status'],['Health check: is everything working on the phone?','safety','health'],['Message alerts: worrying words in chats (WhatsApp, Instagram, texts...)','safety','msgalerts'],['Screenshot: see what is on the phone\'s screen','safety','screenshots'],['Ready-made setups: young child, teen, kosher phone','overview','setup'],['Messages from the phone','overview','messages'],['Activity log','overview','log'],
  ['Screen lock: lock, unlock, set PIN','security','screen'],['App lock','security','screen'],['Administrator code (master code)','security','admincode'],
  ['Restrictions (permissions)','security','restrictions'],
  ['Apps: allow, block, schedule','apps','main'],['Home screen mode','apps','kiosk'],['Hide the Administrator button','apps','kiosk'],
  ['Blocked apps and screens','apps','blocking'],['Tap to block: block a button, tab or feed inside an app (Shorts, Reels...)','apps','blocking'],['Block YouTube Shorts','apps','blocking'],['Block Instagram Reels','apps','blocking'],['System apps','apps','blocking'],['Browser at a glance: what this phone can open','browser','main'],['Browser filter level: Moderate, Strict, YouTube','browser','main'],['Safe search: force SafeSearch on Google, Bing, DuckDuckGo','browser','main'],['Blocked words in searches and site names','browser','words'],['Block image search (Google Images and others)','browser','main'],['Protection level: Strictest, Recommended, Light','overview','setup'],['Pause web filtering for a while','overview','status'],['Turn off all restrictions for a while','overview','status'],['Turn the internet off for a while','overview','status'],['Different screen time limit on weekends','time','limits'],['SOS: the phone asked for help','overview','status'],['Internet only for chosen apps','internet','appnet'],['Per app: filtered, not filtered, or no internet','internet','appnet'],['Sites visited (browsing history)','browser','history'],['Searches typed on the phone (search history)','browser','history'],['Web pages inside apps (links in Instagram, Gmail...)','browser','advanced'],['Filter schedule: a different level at set times','browser','words'],['Weekly report: sent Sunday evening (Settings page)','@page','settings'],['Who can call the phone, and who it can call','calls','rules'],['Allowed phone numbers','calls','rules'],['Call log','calls','calllog'],['Contacts on the phone','calls','contacts'],['WhatsApp Status and Channels','apps','rules'],['Other parents: more logins (Settings page)','@page','settings'],['Texts (SMS) log','calls','texts'],['Location history and places (arrive and leave alerts)','device','location'],['Templates: copy settings to other phones','overview','setup'],['Alerts: SIM card changed, phone restarted','device','device'],['Block pictures (images) on web pages','browser','pictures'],['YouTube Restricted Mode in the YouTube app','youtube','yt'],['Browser: allowed sites and site requests','browser','sites'],['Browser apps: built-in browser, only browser','browser','advanced'],['Chrome: no incognito, adult-site filter, no sign-in','browser','advanced'],['Block all games','apps','rules'],['Block video and streaming apps','apps','rules'],['Block dating apps','apps','rules'],['Block shopping apps','apps','rules'],['Play Store: block, open for a while, codes','apps','get'],['Screen time today and this week (usage report)','time','main'],['Daily screen time limit','time','limits'],['Bedtime','time','hours'],['School time: only the basics during school hours','time','hours'],['Time limit for one app','time','limits'],['Give extra time','time','main'],['Block all social media apps','apps','rules'],['Phone menu: which buttons he sees','device','usermenu'],
  ['Wi-Fi networks','internet','network'],['Website filter (DNS block and allow lists)','internet','dns'],['Traffic log','internet','traffic'],['Browser inspection (certificate): filter inside Chrome and other browsers','browser','advanced'],
  ['Settings menu','device','menu'],['App and system updates','apps','updates'],['Device controls: sync, reboot, reset','device','device'],
  ['Turn the phone\'s own Administrator panel on or off','security','extra'],['Disable fingerprint, face or biometric unlock','security','extra'],
  ['SafeSearch on or off','browser','main'],['Filter level: Approved sites only, Moderate, Strict (every browser)','browser','main'],['Block ads','browser','main'],['Sites that refuse ad blocking (ads covered in black)','browser','main'],
  ['Pictures: hide nudity, cover skin (men, women), no pictures on some sites','browser','pictures'],['Blocked words','browser','words'],['Block image search','browser','main'],['Filter schedule','browser','words'],['YouTube Restricted Mode everywhere','youtube','yt'],
  ['YouTube: Only what I allow, Restricted, Open, Off','youtube','yt'],['Find a YouTube channel or video and allow it','youtube','yt'],['Let them search YouTube and ask for videos','youtube','yt'],['Allow signing in to YouTube','youtube','yt'],['Let them download videos (yt-dlp)','youtube','yt'],['Blocked screens: remove a screen that was blocked on the phone','apps','blocking'],['LockGuard protects itself: its accessibility switch, App info and its other rights can not be turned off or taken away (always on). Protect the certificate pages','security','extra'],['YouTube app on the phone (YouTube icon), message when YouTube is off','youtube','yt'],['Allowed YouTube channels and videos','youtube','yt'],
  ['Allowed sites, site requests, allow for a while (1 hour, 2 hours, custom)','browser','sites'],['Add-ons: put in or take out YouTube, the Browser add-on, the Browser app','apps','addons'],['YouTube icon on the phone','youtube','yt'],['Uninstall an app','apps','main'],['Browser add-on, make this the only browser, Chrome settings (no incognito)','browser','advanced'],['Sites visited, searches list','browser','history'],['Release device, remove management','device','device'],['Check in every 15 seconds while the dashboard is open','device','device'],['App updates: who may update, never update, overnight updates, updates waiting','apps','updates'],['App store: kinds of app, age rating, always and never allowed apps','apps','appstore'],['Blocked app screen: appeal, ask, message, code','apps','blocking'],['One-tap modes: School, Bedtime, Travel, or your own','time','modes'],['This phone: recovery code, Android, battery, Wi-Fi, who it belongs to','overview','phone'],['Extra protection: factory reset protection, hide the app icon, block accessibility services','security','extra'],['Install an app from Google Play, from a file (APK) or a link; give an app every permission','apps','get'],['One-time codes: install an app, remove LockGuard, open a website','security','admincode']];
 // The pages that are not part of one phone (they open their own page). Only what this login may open is offered.
  const pageIndex=function(){
   const ss=state&&state.session;if(!ss||ss.helper)return [];
   const p=[['Clients: give someone (a customer) their own login and page: add a client, sign-up link, what they may do','@page','clients'],['Server: Raspberry Pi, Cloudflare backup, Cloudflare free plan usage, outage history','@page','server'],['Templates: save settings and apply them to other phones','@page','templates'],['Activity: who changed what and when','@page','audit']].filter(function(x){return ss.role==='admin'});
   p.push(['Add a device: step by step, enrollment code, QR code to set up a phone','@page','codes'],['Settings: two-step sign-in, phone alerts, helper logins (view only)','@page','settings']);
   return p};
  const sWrap=h('div',{class:'search',style:'margin:0;flex:1 1 320px;min-width:220px;max-width:100%'});
 const sInput=h('input',{type:'text',placeholder:'Search every setting…',value:deviceSearch});
 const sResults=h('div',{class:'search-results'});
 const renderSResults=function(){
  sResults.textContent='';
  if(!deviceSearch.trim()){sResults.style.display='none';return}
  // Every setting on every tab (SETTINGS_INDEX, made from the pages themselves) plus the hand-written phrases and the
  // account pages, ranked by how well they match: other forms of a word, typos and words that mean the same count too.
  const hits=searchSettings(deviceSearch,pageIndex().concat(searchIndex),function(g){return g==='@page'||g==='overview'||can(g)});
  sResults.style.display='block';
  if(!hits.length){sResults.append(h('div',{class:'mute'},'Nothing like that. Try another word.'));return}
  for(const e of hits){const row=h('div',null,h('div',null,e.t),h('div',{class:'mute small'},searchWhere(e)));
   row.onclick=function(){deviceSearch='';if(e.g==='@page'){location.hash=e.s;return}goTo(e.g,e.s);setTimeout(function(){flashSetting(e.t)},80)};
   sResults.append(row)}};
 sInput.oninput=function(){deviceSearch=sInput.value;renderSResults()};
 renderSResults();
 sWrap.append(h('div',{class:'ico'},svgIcon('search','currentColor')),sInput,sResults);
 const toolsSlot=document.getElementById('tools');
 if(toolsSlot){sWrap.style.cssText='';toolsSlot.append(pauseButton(d),sWrap)}else headBox.insertBefore(sWrap,headBox.lastChild);

 if(uiMode==='new'){renderDeviceNew(m,d,made);return}
 // ----- side menu (the groups) + tabs along the top of the chosen group -----
 const sec=GROUPS.some(function(g){return g.key===deviceSection})?deviceSection:'overview';
 const nWait=(d.messages||[]).length+(d.appRequests||[]).length+(d.siteRequests||[]).length;
 const side=h('nav',{class:'side'});
 for(const g of GROUPS){
  if(g.key!=='overview'&&!can(g.key))continue;
  const b=h('button',{class:'nav'+(g.key===sec?' on':'')},svgIcon(g.icon,'currentColor'),g.label);
  const nBadge=g.key==='overview'?nWait:g.key==='safety'?healthProblems(d).filter(function(x){return x.level==='bad'}).length+(d.msgAlerts||[]).length:0;
  if(nBadge)b.append(h('span',{class:'badge'},String(nBadge)));
  b.onclick=function(){goTo(g.key)};side.append(b)}
 // Abe lives in the floating button (bottom right) on every page of this phone.
 const content=groupPage(d,sec,made);
 m.append(h('div',{class:'shell'},side,content));
}
`;
