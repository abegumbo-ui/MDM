// Settings, clients, restrictions, updates and the phone's controls. Part of the dashboard page (see ui.js, which puts the parts together). Plain page script and CSS: no imports here.
export const UI_SETTINGS = String.raw`
/* ---------- settings ---------- */
/** One closed part of a page: a colored icon, its name, what it is for. start: open the first time. */
function sect(m,key,icon,color,title,text,fill,start){
 const k='sect-'+key;if(open[k]===undefined)open[k]=!!start;
 const det=h('details',{class:'more',id:'sect-'+key,open:open[k]?'':null}),body=h('div',{class:'sectbody'});det.ontoggle=function(){open[k]=det.open};
 det.append(h('summary',null,colorIcon(icon,color),h('span',{class:'grow'},h('span',{class:'ct'},title),h('span',{class:'mute small'},text))),body);fill(body);
 m.append(h('div',{class:'card foldcard sect'},det))}
/** The only things left that aren't a specific phone's own: branding shown on every phone. */
function renderSettings(m){
 const logoCard=h('div',{class:'card'},h('h2',null,'Logo on the phones'),
  h('div',{class:'mute'},'Shown on every phone: on the lock screen and at the top of LockGuard. A square or wide PNG or JPG.'));
 const prev=h('img',{src:'/api/logo?v='+(iconVer.__logo||0),alt:'',style:'max-height:80px;max-width:100%;margin-top:10px;border-radius:8px;display:block'});prev.onerror=function(){prev.replaceWith(h('div',{class:'mute small',style:'margin-top:10px'},'No logo set.'))};
 logoCard.append(prev,h('div',{class:'row',style:'margin-top:10px'},
  btn('Upload logo…','',async function(){const blob=await pickImage(256,false);if(!blob)return;await putImage('/api/logo',blob);iconVer.__logo=Date.now();snack('Logo saved. Phones pick it up '+pickup()+'.');render()}),
  btn('Remove logo','outline',async function(){await call('DELETE','/api/logo');iconVer.__logo=Date.now();snack('Logo removed.');render()})));
 const admin=state.session.role==='admin',main=!state.session.helper;
 if(admin)sect(m,'alerts','bell','#b45309','Notifications','What you are told about, and when',function(x){renderAlerts(x)},true);
 if(main)sect(m,'parents','key','#7c3aed','Other parents','Their own login to the same phones',function(x){renderHelpers(x)});
 if(admin&&main)sect(m,'twostep','lock','#475569','Two-step sign-in','A code from your phone, on top of the password',function(x){renderTwoStep(x)});
 sect(m,'logo','image','#c2410c','Logo on the phones','Your picture on the lock screen and in LockGuard',function(x){x.append(logoCard)});
 m.append(h('div',{class:'mute small',style:'margin:14px 4px'},'Settings of one phone are on that phone’s own page.'));
}
/* ---------- clients (admin-only: each owns a slice of devices/browsers, created here) ---------- */
function renderClients(m){
 m.append(h('div',{class:'mute',style:'margin:-6px 0 14px'},'Each family signs in with its own name and password, and sees only its own phones. You see all of them.'));
 const listAt=h('div');m.append(listAt);
 // Sign-ups: people ask for their own portal on a page you can switch on; nothing exists until you approve it here.
 if(state&&state.session&&state.session.role==='admin'&&!state.session.helper){
  const suBody=h('div',{class:'mute'},'Loading…');sect(m,'signups','globe','#0f766e','Sign-ups','Let people ask for their own login',function(x){x.append(suBody)});
  const fill=function(r){
   suBody.textContent='';suBody.className='';
   suBody.append(simpleSwitch('Open the sign-up page','Anyone who has the link can ask for their own portal. Nothing is created until you approve it below. Switch it off when you are not expecting anyone.',r.open,async function(on){
    try{await call('PUT','/api/signups/settings',{open:on});snack(on?'The sign-up page is open.':'The sign-up page is closed.');render()}catch(e){snack(e.message,1)}}));
   if(r.open){
    const link=((state&&state.origin)||location.origin)+'/signup';
    const box=h('input',{type:'text',readonly:'readonly',value:link,class:'grow',style:'width:100%'});
    suBody.append(h('div',{class:'mute small',style:'margin-top:10px'},'Give people this address:'),h('div',{class:'row',style:'margin-top:6px'},box,btn('Copy','tonal',function(){try{navigator.clipboard.writeText(link);snack('Copied.')}catch(e){box.select&&box.select()}})))}
   suBody.append(h('div',{style:'font-weight:500;margin-top:14px'},'Waiting for you ('+r.pending.length+')'));
   if(!r.pending.length)suBody.append(h('div',{class:'mute small',style:'margin-top:4px'},'Nobody is waiting.'));
   for(const p of r.pending){
    suBody.append(h('div',{class:'app'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},p.name),
     h('div',{class:'mute small'},'Login name: '+p.id+(p.email?' · '+p.email:'')+' · '+ago(p.createdAt))),
     btn('Approve','',async function(){
      if(!confirm('Approve '+p.name+'? They get their own portal and can sign in with the password they chose. They only ever see their own phones.'))return;
      try{await call('POST','/api/signups/'+p.id+'/approve',{});snack(p.name+' can sign in now.');clients=await call('GET','/api/clients');render()}catch(e){snack(e.message,1)}}),
     btn('Deny','outline',async function(){
      if(!confirm('Deny the request from '+p.name+'?'))return;
      try{await call('DELETE','/api/signups/'+p.id);snack('Denied.');render()}catch(e){snack(e.message,1)}})))}};
  call('GET','/api/signups').then(fill).catch(function(e){suBody.textContent=e.message})}
 const addCard=h('div');
 const loginName=h('input',{type:'text',placeholder:'Name to sign in with, e.g. cohen',style:'width:100%;margin-top:8px'});
 const name=h('input',{type:'text',placeholder:'Family name, e.g. The Cohens (if you like)',style:'width:100%;margin-top:8px'});
 const password=h('input',{type:'password',placeholder:'Password (6 or more characters)',style:'width:100%;margin-top:8px'});
 addCard.append(loginName,name,password,h('div',{class:'mute small',style:'margin-top:8px'},'The sign-in name: 3 to 32 small letters, numbers, - or _. Tell them the name and password yourself.'),h('div',{style:'margin-top:8px'},btn('Add family','',async function(){
  try{
   await call('POST','/api/clients',{loginName:loginName.value.trim(),name:name.value.trim(),password:password.value});
   snack('Added. Give them the name and password.');
   loginName.value='';name.value='';password.value='';
   clients=await call('GET','/api/clients');render()
  }catch(e){snack(e.message,1)}})));
 sect(m,'addfamily','unlock','#2563eb','Add a family','A name and a password for them',function(x){x.append(addCard)},!clients.length);

 const list=h('div',{class:'card'});
 if(!clients.length)list.append(h('div',{class:'mute'},'No families yet.'));
 for(const c of clients){
  const n=devices.filter(function(d){return d.ownerId===c.id}).length+browsers.filter(function(d){return d.ownerId===c.id}).length;
  const have=new Set(c.perms||[]);
  const groups=(state&&state.permGroups)||[];
  const ctl=h('div',{class:'mute small',style:'margin-top:4px'},have.size>=groups.length?'May control everything':have.size?'May control: '+groups.filter(function(g){return have.has(g.key)}).map(function(g){return g.label}).join(', '):'May not control anything yet');
  list.append(h('div',{class:'app'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},c.name),
   h('div',{class:'mute small'},'Signs in as '+c.id+(c.email?' · '+c.email:'')+' · '+n+(n===1?' phone':' phones')+(c.via==='signup'?' · signed up':'')),ctl,
   open['perm-'+c.id]?(function(){
    const box=h('div',{style:'margin-top:10px'});const boxes={};
    box.append(h('div',{class:'mute small'},'Tick what '+c.name+' may do on their own phones. The server refuses everything else, even if they try.'));
    for(const g of groups){
     const cb=h('input',{type:'checkbox'});cb.checked=have.has(g.key);boxes[g.key]=cb;
     box.append(h('label',{style:'display:flex;gap:10px;align-items:flex-start;margin:8px 0;cursor:pointer'},cb,h('span',null,h('span',{style:'font-weight:500'},g.label),h('div',{class:'mute small'},g.help))))}
    box.append(h('div',{class:'row',style:'margin-top:8px'},btn('Save','',async function(){
     try{await call('PUT','/api/clients/'+c.id+'/perms',{perms:groups.filter(function(g){return boxes[g.key].checked}).map(function(g){return g.key})});snack('Saved. It applies to '+c.name+' at once.');open['perm-'+c.id]=false;clients=await call('GET','/api/clients');render()}catch(e){snack(e.message,1)}}),
     btn('Cancel','outline',function(){open['perm-'+c.id]=false;render()})));
    return box})():null),
   btn('Controls','tonal',function(){open['perm-'+c.id]=!open['perm-'+c.id];render()}),
   btn('Delete','danger',async function(){
    if(!confirm('Delete "'+c.name+'"? They can no longer sign in. Their phones stay as they are, and only you see them until you give them to someone else.'))return;
    await call('DELETE','/api/clients/'+c.id);clients=await call('GET','/api/clients');render()})))}
 listAt.append(list);
}
/** Everything that used to be shared by every phone, now that specific phone's own. */
/* ---------- Settings hub: Permissions / Network / Updates / Device (Settings Menu is phone-only) ---------- */
/** The restrictions in groups: [title, what it is about, keys]. A key in no group shows under "Rarely needed". */
const RESTRICTION_GROUPS=[
 ['Getting around LockGuard','Close all of these on any phone you want to stay protected.',['factoryResetDisabled','safeBootDisabled','debuggingDisabled','vpnConfigDisabled','privateDnsDisabled','dateTimeDisabled','networkResetDisabled','oemUnlockDisabled','addUserDisabled','addManagedProfileDisabled','addCloneProfileDisabled','addPrivateProfileDisabled']],
 ['Apps and accounts','What may be installed, removed or changed.',['installAppsDisabled','installUnknownSourcesDisabled','unknownSourcesGloballyDisabled','uninstallAppsDisabled','appsControlDisabled','defaultAppsDisabled','modifyAccountsDisabled','runInBackgroundDisabled','createWindowsDisabled']],
 ['Internet and connections','Wi-Fi, mobile data, hotspot, Bluetooth and cables.',['wifiConfigDisabled','wifiStateDisabled','addWifiConfigDisabled','wifiDirectDisabled','sharingAdminWifiDisabled','tetheringDisabled','wifiTetheringDisabled','mobileNetworksDisabled','dataRoamingDisabled','cellular2gDisabled','airplaneModeDisabled','bluetoothDisabled','configBluetoothDisabled','bluetoothSharingDisabled','nfcDisabled','changeNfcDisabled','usbFileTransferDisabled','physicalMediaDisabled']],
 ['Calls, camera and microphone','',['outgoingCallsDisabled','smsDisabled','simGloballyDisabled','cameraDisabled','cameraToggleDisabled','recordAudioDisabled','unmuteMicDisabled','micToggleDisabled','cellBroadcastsDisabled']],
 ['Screen, sound and lock','',['configCredentialsDisabled','biometricDisabled','screenTimeoutDisabled','brightnessDisabled','ambientDisplayDisabled','adjustVolumeDisabled','unmuteDeviceDisabled','wallpaperDisabled','setWallpaperDisabled','localeDisabled']],
 ['Privacy','',['locationConfigDisabled','shareLocationDisabled','autofillDisabled','contentCaptureDisabled','contentSuggestionsDisabled','assistContentDisabled','printingDisabled']]];
const RESTRICTION_WHY={factoryResetDisabled:'A reset would remove LockGuard and every rule.',safeBootDisabled:'Safe mode starts the phone without LockGuard.',debuggingDisabled:'Also stops a computer from installing or fixing anything on this phone.',vpnConfigDisabled:'Another VPN would take the place of the website filter.',privateDnsDisabled:'Private DNS can hide which sites are opened.',dateTimeDisabled:'Moving the clock would give more screen time.',addUserDisabled:'A second user would have none of these rules.',addPrivateProfileDisabled:'Apps in a private space are hidden from view.',installAppsDisabled:'Also stops updates from the Play Store.',modifyAccountsDisabled:'They cannot sign in to a new Google account either.',tetheringDisabled:'Stops sharing this phone\'s internet with other devices.',configCredentialsDisabled:'You set the screen lock from the dashboard.',smsDisabled:'Codes sent by text will not arrive.',simGloballyDisabled:'No calls, texts or mobile data at all.',recordAudioDisabled:'Voice messages and calls in apps stop working too.',runInBackgroundDisabled:'Messages may arrive late.',createWindowsDisabled:'Chat bubbles stop working.'};
const RESTRICTION_LEVELS=[['Light','Only the ways around LockGuard, developer options left open.',[]],['Medium','Also: no removing apps, no unknown apps, no new accounts, no hotspot.',['uninstallAppsDisabled','installUnknownSourcesDisabled','modifyAccountsDisabled','tetheringDisabled','defaultAppsDisabled']],
 ['Strict','Also: no new apps at all, no Wi-Fi or mobile network changes, no developer options, no files over USB.',['uninstallAppsDisabled','installUnknownSourcesDisabled','modifyAccountsDisabled','tetheringDisabled','defaultAppsDisabled','appsControlDisabled','installAppsDisabled','debuggingDisabled','wifiConfigDisabled','mobileNetworksDisabled','airplaneModeDisabled','usbFileTransferDisabled','physicalMediaDisabled','locationConfigDisabled']]];
let restrictionSearch='';
function renderPermissions(m,dv){
 const r=dv.config.restrictions,all=state.restrictions,forced=dv.forced||{}; // forced: on by itself, because something else needs it
 const top=h('div',{class:'card'},h('h2',null,'Restrictions'),h('div',{class:'mute'},'Each switch saves immediately. The phone picks changes up '+pickup()+'.'));
 // A level switches its own list on and the rest of the levels' switches off; everything else on this page stays as it is.
 const base=RESTRICTION_GROUPS[0][2].filter(function(k){return k!=='debuggingDisabled'}),union=new Set(base);for(const l of RESTRICTION_LEVELS)for(const k of l[2])union.add(k);
 const lv=h('div',{class:'row',style:'margin-top:12px'});
 for(const l of RESTRICTION_LEVELS){const want=new Set(base.concat(l[2])),same=[...union].every(function(k){return !!r[k]===want.has(k)});
  lv.append(btn(l[0]+(same?' ✓':''),same?'':'tonal',async function(){
   const on=[...union].filter(function(k){return want.has(k)&&!r[k]}),off=[...union].filter(function(k){return !want.has(k)&&r[k]});
   if(!on.length&&!off.length){snack('Already set.');return}
   const names=function(a){return a.map(function(k){return '• '+all[k].label.split(' (')[0]}).join('\n')};
   if(!confirm(l[0]+': '+l[1]+'\n'+(on.length?'\nSwitches on:\n'+names(on)+'\n':'')+(off.length?'\nSwitches off:\n'+names(off):'')))return;
   for(const k of union)r[k]=want.has(k);await saveConfigFor(dv,l[0]+' is set.');render()}))}
 top.append(lv,h('div',{class:'mute small',style:'margin-top:8px'},'Ready-made levels. You see what changes before it is saved, and can undo it in Home, Activity log.'));
 const q=h('input',{type:'text',placeholder:'Search restrictions',value:restrictionSearch,style:'width:100%;margin-top:12px'});top.append(q);m.append(top);
 const box=h('div');m.append(box);
 const draw=function(){box.textContent='';const s=restrictionSearch.trim().toLowerCase(),used=new Set();let shown=0;
  const group=function(title,about,keys){keys=keys.filter(function(k){return all[k]});for(const k of keys)used.add(k);
   const hit=keys.filter(function(k){return !s||(all[k].label+' '+(RESTRICTION_WHY[k]||'')).toLowerCase().indexOf(s)>=0});if(!hit.length)return;
   const on=keys.filter(function(k){return r[k]||forced[k]}).length;
   // Folded, with how many are on; a search opens them all.
   const key='rs-'+title,into=h('details',{class:'more',open:s||open[key]?'':null});into.ontoggle=function(){if(!restrictionSearch.trim())open[key]=into.open};
   into.append(h('summary',null,h('span',{class:'grow'},h('span',{style:'font-weight:600'},title),about?h('span',{class:'mute small'},about):null),h('span',{class:'chip '+(on?'ok':'')},on+' of '+keys.length)));
   const card=h('div',{class:'card foldcard'},into);
   for(const k of hit)into.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',null,all[k].label),RESTRICTION_WHY[k]?h('div',{class:'mute small'},RESTRICTION_WHY[k]):null,forced[k]?h('div',{class:'mute small',style:'margin-top:4px'},forced[k]):null),
    sw(r[k]||forced[k],async function(v){if(forced[k]){snack(forced[k],1);draw();return}r[k]=v;try{await saveConfigFor(dv,'Saved.')}catch(e){snack(e.message,1)}if(dv.also&&dv.also.length)render()})));
   box.append(card);shown++};
  for(const g of RESTRICTION_GROUPS)group(g[0],g[1],g[2]);
  group('Rarely needed','For phones with a second user or a work profile, and other odd cases.',Object.keys(all).filter(function(k){return !used.has(k)}));
  if(!shown)box.append(h('div',{class:'card'},h('div',{class:'mute'},'Nothing matches.')))};
 q.oninput=function(){restrictionSearch=q.value;draw()};draw();
}
function renderNetworkSection(m,dv){
 const wl=h('div',{class:'card'},h('h2',null,'Wi-Fi'));
 wl.append(kv('Now',dv.info.wifi?(dv.info.wifi.transport==='wifi'?(dv.info.wifi.ssid||'(name hidden: Location is off)'):dv.info.wifi.transport==='mobile'?'SIM card'+(dv.info.wifi.carrier?' — '+dv.info.wifi.carrier:''):'No connection'):'unknown'));
 for(const n of dv.wifiNetworks){const pw=h('span',{class:'mono'},n.password?'••••••••':'(open)');
  const show=h('button',{class:'btn outline',style:'padding:2px 10px;margin-left:8px'},'Show');show.onclick=function(){pw.textContent=n.password||'(open)'};
  wl.append(h('div',{class:'kv'},h('span',null,n.ssid),h('span',null,pw,n.password?show:null)))}
 wl.append(h('div',{class:'mute small',style:'margin-top:8px'},'Android does not let apps read saved Wi-Fi passwords, so networks you add here are remembered for you.'));
 wl.append(h('div',{style:'margin-top:8px'},btn('Add Wi-Fi network…','',async function(){
   const v=await ask('Add a Wi-Fi network',[{key:'ssid',label:'Network name',max:32},{key:'password',label:'Password (leave empty for an open network)',max:63}],'Add to phone');
   if(!v||!v.ssid)return;await call('POST','/api/devices/'+dv.id+'/command',{type:'addWifi',args:{ssid:v.ssid,password:v.password}});snack('Add Wi-Fi queued. The phone runs it '+pickupNext()+'.');load()})));
 m.append(wl);
}
/** LockGuard's own app store: what the person may find and install on the phone. */
const STORE_CATS=[['COMMUNICATION','Messaging'],['EDUCATION','Education'],['BOOKS_AND_REFERENCE','Books'],['PRODUCTIVITY','Productivity'],['TOOLS','Tools'],['MAPS_AND_NAVIGATION','Maps'],['TRAVEL_AND_LOCAL','Travel'],['WEATHER','Weather'],['FINANCE','Finance'],['BUSINESS','Business'],['HEALTH_AND_FITNESS','Health'],['MEDICAL','Medical'],['FOOD_AND_DRINK','Food'],['SHOPPING','Shopping'],['MUSIC_AND_AUDIO','Music'],['PHOTOGRAPHY','Photos'],['NEWS_AND_MAGAZINES','News'],['SPORTS','Sports'],['LIFESTYLE','Lifestyle'],['HOUSE_AND_HOME','Home'],['PARENTING','Parenting'],['AUTO_AND_VEHICLES','Cars'],['ART_AND_DESIGN','Art'],['BEAUTY','Beauty'],['EVENTS','Events'],['PERSONALIZATION','Personalization'],['LIBRARIES_AND_DEMO','Libraries'],['SOCIAL','Social media'],['ENTERTAINMENT','Entertainment'],['VIDEO_PLAYERS','Video'],['COMICS','Comics'],['DATING','Dating'],['GAME','Games']];
function renderAppStore(m,dv){
 const c=dv.config,st=Object.assign({v:2,on:false,mode:'all',cats:['DATING'],maxAge:13,allowApps:[],blockApps:[],ask:false},c.store||{});
 const save=async function(msg){c.store=st;try{await saveConfigFor(dv,msg)}catch(e){snack(e.message,1)}render()};
 const card=h('div',{class:'card'},h('h2',null,'App store'),
  h('div',{class:'mute'},'LockGuard’s own app store on the phone. They search and install with no Google account, within these rules. Anything else they can ask for.'));
 card.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'App store on this phone'),h('div',{class:'mute'},'Off: the store is hidden on the phone. That is how a new phone starts.')),
  sw(st.on,function(on){st.on=on;save(on?'The app store is on.':'The app store is off on this phone.')})));
 {// Open it for a while: the store is off, and a plan turns it on for that long (the phone closes it again by itself).
  const plans=(c.plans||[]).filter(function(p){return p&&p.type==='setting'&&p.set&&p.set.storeOn});
  const openFor=async function(m){const d=new Date();const at=String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0');
   const ymd=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
   st.on=false;c.plans=(c.plans||[]).filter(function(p){return !(p&&p.type==='setting'&&p.set&&p.set.storeOn&&p.date)}).concat([{id:Math.random().toString(36).slice(2,10),on:true,type:'setting',date:ymd,at:at,seconds:Math.min(m,10080)*60,set:{storeOn:true},label:'Our App store open for '+fmtMin(m)}]);
   await save('The app store is open for '+fmtMin(m)+', then it closes by itself. Phones apply it '+pickup()+'.')};
  const row=h('div',{class:'row',style:'margin-top:6px;flex-wrap:wrap;gap:6px'});
  for(const o of [[60,'1 hour'],[180,'3 hours'],[1440,'1 day']])row.append(btn(o[1],'tonal',function(){return openFor(o[0])}));
  row.append(timeBtn('Other time…',openFor,10080));
  card.append(h('div',{style:'font-weight:500;margin-top:12px'},'Open it for a while'),h('div',{class:'mute small'},'The store stays off, then opens for this long and closes again by itself.'),row);
  for(const p of plans)card.append(h('div',{class:'row',style:'margin-top:6px;gap:8px;align-items:center'},h('div',{class:'grow small'},'Planned: '+(p.label||'store open')+(p.date?' (from '+p.at+' on '+p.date+')':p.days?' at '+p.at+', '+p.days.map(function(x){return ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][x]}).join(', '):'')),
   btn('Cancel','outline',function(){c.plans=(c.plans||[]).filter(function(x){return x!==p});return save('That store plan is cancelled.')})))}
 {// "What happens now": every way an app can get onto this phone, worked out from the settings as they are now.
  const ageName=({0:'any age',3:'Everyone',7:'Everyone',10:'Everyone 10+',12:'Teen',13:'Teen (13+)',16:'Mature',17:'Mature 17+',18:'Adults only'})[st.maxAge]||('age '+st.maxAge);
  const kinds=st.mode==='chosen'?'the kinds you ticked':'every kind except the ones you ticked';
  const store=!st.on?'Off: there is no store on the phone.'
   :(st.ask?'Every app: '+(st.anyHeld?'it installs, then stays hidden until you approve it.':'they ask, and it installs once you say yes.')
    :'Apps in '+kinds+': install and open straight away. Other apps: '+(st.anyHeld?'they install, then stay hidden until you approve them.':'they ask, and it installs once you say yes.'))
   +' Always hidden: apps rated above '+ageName+' and your Never list. Your Always list installs straight away.';
  const rows=[['From the App store on the phone',store],
   ['From a Play Store link you paste on this dashboard','Installs by itself. It waits for your OK unless you tick "Approve right away".'],
   ['From the Google Play Store app','Only while you or a code opens it. New apps installed then wait for your OK (not when your administrator code opened it).'],
   ['From an APK file','Needs an install code from you, or you install it from this dashboard.']];
  const box=h('div',{style:'margin-top:12px;padding:12px 14px;border-radius:12px;background:var(--surface-2,var(--surface-3))'},h('div',{style:'font-weight:600;margin-bottom:6px'},'What happens now, by how the app is installed'));
  for(const r of rows)box.append(h('div',{style:'margin-top:6px'},h('div',{style:'font-weight:500'},r[0]),h('div',{class:'mute small'},r[1])));
  card.append(box)}
 if(st.on){
  // Which kinds of app
  const modes=[['all','Every kind, except the ones ticked','Tick the kinds that need your OK first.'],['chosen','Only the kinds ticked','Everything else needs your OK first.']];
  const seg=h('div',{class:'row',style:'margin-top:10px;flex-wrap:wrap'});
  for(const md of modes)seg.append(btn(md[1],st.mode===md[0]?'':'outline',function(){if(st.mode===md[0])return;st.mode=md[0];st.cats=md[0]==='chosen'?['COMMUNICATION','EDUCATION','BOOKS_AND_REFERENCE','TOOLS','MAPS_AND_NAVIGATION','WEATHER']:['DATING'];save(md[0]==='chosen'?'Only the kinds you tick are open in the store.':'Every kind is open except the ones you tick.')}));
  card.append(h('div',{style:'font-weight:500;margin-top:14px'},'Which kinds of app'),seg,h('div',{class:'mute small',style:'margin-top:4px'},(modes.find(function(x){return x[0]===st.mode})||modes[0])[2]));
  const grid=h('div',{style:'display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:4px;margin-top:8px'});
  for(const cat of STORE_CATS){const on=st.cats.includes(cat[0]);
   const cb=h('input',{type:'checkbox'});cb.checked=on;
   cb.onchange=function(){st.cats=cb.checked?[...st.cats,cat[0]]:st.cats.filter(function(x){return x!==cat[0]});save(cat[1]+(st.mode==='chosen'?(cb.checked?' is open in the store.':' now needs your OK.'):(cb.checked?' now needs your OK.':' is open in the store.')))};
   grid.append(h('label',{style:'display:flex;gap:6px;align-items:center'},cb,cat[1]))}
  card.append(grid);
  // Age rating
  const ages=[[0,'No limit'],[3,'Everyone (3+)'],[10,'Everyone 10+'],[13,'Teen (13+)'],[17,'Mature 17+'],[18,'Adults 18+']];
  const sel=h('select',null);for(const a of ages){const o=new Option(a[1],a[0]);if(st.maxAge===a[0])o.selected=true;sel.append(o)}
  sel.onchange=function(){st.maxAge=+sel.value;save('Apps rated above '+sel.options[sel.selectedIndex].text+' are hidden in the store.')};
  card.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Highest age rating'),h('div',{class:'mute'},'Apps rated higher (for example Mature 17+ or adult apps) never show in the store at all, and can\'t be asked for.')),sel));
  card.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Ask me before every install'),h('div',{class:'mute'},'Even apps in the open kinds wait for your OK. Off: those install straight away.')),
   sw(st.ask,function(on){st.ask=on;save(on?'Every app from the store waits for your OK.':'Apps in the open kinds install straight away.')})));
  card.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Any app can be installed, then waits for my OK'),h('div',{class:'mute'},'They can install any app from the store, but it stays hidden until you approve it. Your age limit and Never list still apply.')),
   sw(st.anyHeld,function(on){st.anyHeld=on;save(on?'Any app can be installed; each one waits for your OK.':'Apps outside the open kinds can only be asked for.')})));
  card.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Show app pages'),h('div',{class:'mute'},'On: tapping an app opens its page (description, rating, downloads). Off: the store only lists each app\'s icon and name with Install, Update or Open.')),
   sw(st.details,function(on){st.details=on;save(on?'Apps in the store open their own page.':'The store only lists apps with Install, Update or Open.')})));
  // Always / never lists (by package name; requests add to "always")
  const list=function(key,title,help,removed){
   const l=st[key]||[],labelOf=function(p){const a=(dv.packages||[]).find(function(x){return x.p===p});return a?(a.l||p):p};
   const box=h('div',{class:'setting',style:'flex-wrap:wrap'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},title),h('div',{class:'mute small'},help)));
   const chips=h('div',{style:'flex:1 1 100%;display:flex;flex-wrap:wrap;gap:6px'});
   if(!l.length)chips.append(h('span',{class:'mute small'},'None yet.'));
   for(const p of l)chips.append(h('span',{class:'chip'},labelOf(p),h('button',{type:'button',class:'x',title:'Remove',onclick:function(){st[key]=l.filter(function(x){return x!==p});save(labelOf(p)+removed)}},'×')));
   const inp=h('input',{type:'text',placeholder:'App id, like com.whatsapp',style:'flex:1;min-width:180px'});
   box.append(chips,h('div',{class:'row',style:'flex:1 1 100%;margin-top:6px'},inp,btn('Add','tonal',function(){const v=(inp.value||'').trim();if(!/^[A-Za-z0-9_]+(\.[A-Za-z0-9_]+)+$/.test(v)){snack('Type the app id, like com.whatsapp (it is in the app\'s Play Store link after id=).',1);return}st[key]=[...new Set([...l,v])];save(v+' added.')})));
   return box};
  card.append(list('allowApps','Always allowed','These can be installed whatever the kinds and ask setting say. An app you approve from a request is added here.',' is no longer always allowed.'));
  card.append(list('blockApps','Never allowed','These show as "Not allowed" in the store and can\'t be asked for.',' can be found again.'));
 }
 m.append(card);
}
function renderUpdatesSection(m,dv){
 const c=dv.config,au=Object.assign({user:'all',userApps:[],never:[],auto:'off'},c.appUpdates||{});
 const save=async function(msg){c.appUpdates=au;try{await saveConfigFor(dv,msg)}catch(e){snack(e.message,1)}render()};
 const labelOf=function(p){const a=(dv.packages||[]).find(function(x){return x.p===p});return a?(a.l||p):p};
 const userApps=(dv.packages||[]).filter(function(x){return x.p!==SELF_PACKAGE&&!x.s}).sort(function(x,y){return (x.l||x.p).localeCompare(y.l||y.p)});
 // An editable list of apps: chips with × plus a picker.
 const appList=function(key,title,help,addLabel,addedMsg,removedMsg){
  const list=au[key]||[];
  const box=h('div',{class:'setting',style:'flex-wrap:wrap'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},title),h('div',{class:'mute small'},help)));
  const chips=h('div',{style:'flex:1 1 100%;display:flex;flex-wrap:wrap;gap:6px'});
  if(!list.length)chips.append(h('span',{class:'mute small'},'None yet.'));
  for(const p of list)chips.append(h('span',{class:'chip'},labelOf(p),h('button',{type:'button',class:'x',title:'Remove',onclick:function(){au[key]=list.filter(function(x){return x!==p});save(labelOf(p)+removedMsg)}},'×')));
  const pick=h('select',{style:'flex:1;min-width:180px'});pick.append(new Option('Choose an app…',''));
  for(const a of userApps.filter(function(x){return !list.includes(x.p)}))pick.append(new Option(a.l||a.p,a.p));
  box.append(chips,h('div',{class:'row',style:'flex:1 1 100%;margin-top:6px'},pick,btn(addLabel,'tonal',function(){if(!pick.value){snack('Choose an app first.',1);return}au[key]=[...list,pick.value];save(labelOf(pick.value)+addedMsg)})));
  return box};

 // 1. What the person may update themselves.
 const rules=h('div',{class:'card'},h('h2',null,'App updates: who may update'),
  h('div',{class:'mute'},'What this phone\'s user may update themselves on the Apps screen in LockGuard. You can always update any app from here, whatever is chosen.'));
 const modes=[['all','Every app','They can update any of their apps.'],['chosen','Only chosen apps','Only the apps you pick below show on their Apps screen.'],['off','Nothing','Updates are hidden on the phone; only you update, from here.']];
 const seg=h('div',{class:'row',style:'margin-top:8px;flex-wrap:wrap'});
 for(const md of modes)seg.append(btn(md[1],au.user===md[0]?'':'outline',function(){if(au.user===md[0])return;au.user=md[0];save(md[0]==='all'?'They can update every app now.':md[0]==='chosen'?'They can update only the apps you choose.':'Updates are hidden on the phone; you update from here.')}));
 rules.append(seg,h('div',{class:'mute small',style:'margin-top:6px'},(modes.find(function(x){return x[0]===au.user})||modes[0])[2]));
 if(au.user==='chosen')rules.append(appList('userApps','Apps they may update','Only these show on their Apps screen.','Let them update it',' can be updated on the phone now.',' is no longer updated on the phone.'));
 rules.append(appList('ask','Ask me first','They can\'t update these themselves: they show with an Ask button, and the request comes to you (or Abe, if it may approve). Overnight updates still include them.','Ask me first',' updates need your OK now.',' updates as the other apps do again.'));
 rules.append(appList('never','Never update','These stay on the version they have now: hidden from their list and skipped by overnight updates. You can still update one by hand below.','Keep it as it is',' stays on its current version.',' updates normally again.'));
 rules.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Update overnight by themselves'),
  h('div',{class:'mute'},'Between 1 and 5 AM, while the phone is charging and on Wi-Fi, every app with an update installs by itself (except the "Never update" ones). Nobody has to tap anything.')),
  sw(au.auto==='night',function(on){au.auto=on?'night':'off';save(on?'Apps update by themselves overnight.':'Overnight updates are off.')})));
 if(au.user!=='all')rules.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Show the other apps with an Ask button'),
  h('div',{class:'mute'},'They stay on the Apps screen, grey, and can be asked for. Off: they are left out of the list.')),
  sw(au.others!=='hide',function(on){au.others=on?'ask':'hide';save(on?'The other apps show with an Ask button.':'The other apps are hidden from their list.')})));
 rules.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Abe approves safe update requests by himself'),
  h('div',{class:'mute'},'When they ask for an update, Abe does it if it’s safe: the same app, a newer version, and not on your “Never update” list. The rest comes to you.')),
  sw(au.abeApproves===true,function(on){au.abeApproves=on;save(on?'Abe approves safe update requests by himself.':'Every update request comes to you.')})));
 m.append(rules);

 // 2. What is waiting on the phone (it checks by itself every 12 hours and reports here).
 const card=h('div',{class:'card'},h('h2',null,'Updates waiting on the phone'));
 const rep=(dv.info&&dv.info.appUpdates)||null;
 let list=rep&&Array.isArray(rep.list)?rep.list.slice():null,at=rep?rep.at:0;
 const lastCheck=dv.results.slice().reverse().find(function(r){return r.type==='checkUpdates'});
 if(!list&&lastCheck&&lastCheck.ok){try{list=JSON.parse(lastCheck.msg).map(function(u){return {p:u.p,l:u.l,i:u.installed,a:u.available}});at=lastCheck.at}catch(e){}}
 const top=h('div',{class:'row',style:'margin-top:4px;flex-wrap:wrap'});
 top.append(btn('Check now','tonal',async function(){await call('POST','/api/devices/'+dv.id+'/command',{type:'checkUpdates',args:{}});snack('Checking. The phone reports back '+pickupNext()+'.');load()}));
 const nUp=list?list.filter(function(u){return !(au.never||[]).includes(u.p)}).length:0;
 if(nUp)top.append(btn('Update all ('+nUp+')','',async function(){
  await call('POST','/api/devices/'+dv.id+'/command',{type:'updateApp',args:{packageName:'*'}});snack('Updating everything waiting (except "Never update" apps). It starts '+pickupNext()+'.');load()}));
 card.append(top);
 if(lastCheck&&!lastCheck.ok&&(!at||lastCheck.at>at))card.append(h('div',{class:'mute small',style:'margin-top:8px'},'Last check failed: '+lastCheck.msg));
 if(!list)card.append(h('div',{class:'mute small',style:'margin-top:8px'},'The phone hasn\'t reported yet. It checks by itself every 12 hours (from LockGuard build 1087 on), or tap Check now.'));
 else{
  const day=86400000,now=Date.now();
  list.sort(function(x,y){return (x.since||now)-(y.since||now)});
  const old=list.filter(function(u){return u.since&&now-u.since>=7*day}).length;
  card.append(h('div',{class:'mute small',style:'margin-top:8px'},(list.length?list.length+(list.length===1?' app has':' apps have')+' an update waiting':'Everything is up to date')+', as of '+ago(at)+'.'+(old?' '+old+(old===1?' has':' have')+' been waiting a week or more.':'')));
  for(const u of list){
   const days=u.since?Math.floor((now-u.since)/day):0,nev=(au.never||[]).includes(u.p);
   const wait=h('span',{style:days>=7?'color:#c62828;font-weight:500':''},!u.since?'':days<1?'new today':'waiting '+days+(days===1?' day':' days'));
   const bits=[(u.i&&u.a?'build '+u.i+' → '+u.a:''),(u.s?(u.s/1048576).toFixed(u.s<10485760?1:0)+' MB':'')].filter(Boolean).join(' · ');
   card.append(h('div',{class:'app',style:'gap:12px'},appIconEl({p:u.p},40),h('div',{class:'grow'},h('div',{style:'font-weight:500'},(u.l||u.p)+(nev?' (never update)':'')),
    h('div',{class:'mute small'},bits,bits&&u.since?' · ':'',wait)),
    btn('Update','tonal',async function(){
     await call('POST','/api/devices/'+dv.id+'/command',{type:'updateApp',args:{packageName:u.p}});
     snack('Updating '+(u.l||u.p)+'. It starts '+pickupNext()+'.');load()})))}}
 m.append(card);
 m.append(h('div',{class:'card'},h('h2',null,'LockGuard updates'),h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Update LockGuard by itself'),
  h('div',{class:'mute'},'The phone looks for a new version every 6 hours.')),
  sw(dv.config.autoUpdate===true,async function(on){dv.config.autoUpdate=on;try{await saveConfigFor(dv,on?'Automatic updates are on for this phone.':'Automatic updates are off for this phone.')}catch(e){snack(e.message,1)}}))));
 m.append(h('div',{class:'card'},h('h2',null,'System updates'),h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Freeze Android system updates'),
  h('div',{class:'mute'},'Holds back Android’s own updates. Android allows 90 days at a time with 60 days between, so an update can still come in.')),
  sw(dv.config.freezeUpdates,async function(on){dv.config.freezeUpdates=on;try{await saveConfigFor(dv,on?'Freeze scheduled. The phone applies it '+pickup()+'.':'Freeze removed; the phone can update normally again.')}catch(e){snack(e.message,1)}}))));
}
/** part 'phone': restart, update, how it reports. part 'extra': what keeps LockGuard on the phone. */
function renderDeviceCard(m,dv,part){
 if(dv.released&&part!=='extra'){releasedCard(m,dv);return}
 if(part==='extra'){renderExtraLocks(m,dv);return}
 const nOv=Object.keys(dv.overrides||{}).length;
 const dr=h('div',{class:'row'});
 const cmdHere=function(label,type,args,confirmMsg,cls){dr.append(btn(label,cls||'tonal',async function(){
  if(confirmMsg&&!confirm(confirmMsg))return;let a=args;if(typeof args==='function'){a=args();if(!a)return}
  await call('POST','/api/devices/'+dv.id+'/command',{type:type,args:a||{}});snack(label+' queued. The phone runs it '+pickupNext()+'.');load()}))};
 const devBox=h('div',{class:'card'},h('h2',null,'Phone'));
 cmdHere('Sync now','sync');cmdHere('Reboot','reboot');
 const reOut=h('div',{class:'mute',style:'margin-top:8px'});
 dr.append(reconnectButton(dv,reOut));
 if(needsUpdate(dv))cmdHere('Update LockGuard to '+latest.versionCode,'updateAgent',{});else cmdHere('Update LockGuard','updateAgent',{},null,'outline');
 if(nOv)cmdHere('Clear phone-side changes','clearOverrides',{},'Forget the app changes made on the phone with the master code?','outline');
 devBox.append(dr,reOut);
 const dd=h('div',{class:'row',style:'margin-top:12px'});
 const cmdDd=function(label,type,args,confirmMsg,cls){dd.append(btn(label,cls||'tonal',async function(){
  if(confirmMsg&&!confirm(confirmMsg))return;let a=args;if(typeof args==='function'){a=args();if(!a)return}
  await call('POST','/api/devices/'+dv.id+'/command',{type:type,args:a||{}});snack(label+' queued. The phone runs it '+pickupNext()+'.');load()}))};
 cmdDd('Release device','release',{uninstall:false},'Release this device? It stops being managed and every restriction is removed. It stays on the dashboard with its settings, so you can reconnect it with a code.','outline');
 cmdDd('Release & remove app','release',{uninstall:true},'Free this phone and remove LockGuard from it? The phone asks to confirm.','outline');
 cmdDd('Wipe','wipe',null,'ERASE this device completely?','danger');
 dd.append(deletePhoneButton(dv));
 devBox.append(h('details',{class:'more',style:'margin-top:14px'},h('summary',null,'Release, erase or delete this phone'),h('div',{class:'mute small',style:'margin-top:8px'},'Release first: the phone is freed and stays on the dashboard. Then you can delete it, or bring it back with a reconnect code. Wipe cannot be undone.'),dd));m.append(devBox);

 m.append(h('div',{class:'card'},h('h2',null,'Phone info'),h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Show which Wi-Fi the phone is on'),
  h('div',{class:'mute'},'Shows the Wi-Fi name and signal here. Android gives the name only while Location is on, so this turns Location on. It never shows where the phone is.')),
  sw(dv.config.reportWifi,async function(on){dv.config.reportWifi=on;try{await saveConfigFor(dv,'Saved.')}catch(e){snack(e.message,1)}}))));
 if(!dv.isWindows&&!dv.isBrowser)m.append(h('div',{class:'card'},h('h2',null,'Google backup'),simpleSwitch('Let the phone back itself up','Android closes backup on every managed phone. This opens it again. Then turn it on once on the phone: Settings, Google, Backup.',dv.config.phoneBackup!==false,async function(on){
  dv.config.phoneBackup=on;try{await saveConfigFor(dv,on?'The phone can be backed up.':'Google backup is off on this phone.')}catch(e){snack(e.message,1)}render()})));
 if(!dv.isWindows&&!dv.isBrowser){const box=function(v,ph,max){const x=h('input',{type:'text',maxlength:String(max),placeholder:ph,style:'width:100%;margin-top:6px'});x.value=v||'';return x},c=dv.config;
  const core=box(c.coreWords,'This is part of LockGuard’s protection. It always stays on.',190),cw=box(c.closedWords,'This is set by your parent. You can ask in LockGuard.',190),link=box(c.infoLink,'https://',300);
  const keep=async function(a,b,l){c.coreWords=a;c.closedWords=b;c.infoLink=l;try{await saveConfigFor(dv,'Saved. The phone shows it within about a minute.')}catch(e){snack(e.message,1)}render()};
  const line=function(t,sub,inp){return h('div',{style:'margin-top:14px'},h('div',{style:'font-weight:500'},t),h('div',{class:'mute small'},sub),inp)};
  m.append(h('div',{class:'card'},h('h2',null,'Words on closed settings'),h('div',{class:'mute'},'What the phone says when someone opens a setting you closed. Leave a box empty for LockGuard’s own words.'),
   line('Protection','VPN, factory reset, developer options, the clock, adding users. They can’t ask for these.',core),
   line('Everything else','Wi-Fi, accounts and so on. They can ask you.',cw),
   line('“More info” link','Opens this page when they press More info.',link),
   h('div',{class:'row',style:'margin-top:12px'},btn('Save','',function(){const l=link.value.trim();if(l&&!/^https:\/\/[^\s/]+\.[^\s]+$/.test(l)){snack('The link has to start with https://',1);return}keep(core.value.trim(),cw.value.trim(),l)}),
    c.coreWords||c.closedWords||c.infoLink?btn('Use LockGuard’s words','outline',function(){keep('','','')}):null)))}
 const notif=h('div',{class:'card'},h('h2',null,'Notification text'),
  h('div',{class:'mute'},'What LockGuard’s own notification says. Android doesn’t let a running filter hide it completely.'));
 const notifTitle=h('input',{type:'text',placeholder:'Title',value:dv.config.dnsFilterNotifTitle||'',style:'width:100%;margin-top:8px'});
 const notifText=h('input',{type:'text',placeholder:'Text',value:dv.config.dnsFilterNotifText||'',style:'width:100%;margin-top:8px'});
 notif.append(notifTitle,notifText,h('div',{class:'row',style:'margin-top:8px'},
  btn('Save','',async function(){
   const t=notifTitle.value.trim(),x=notifText.value.trim();
   if(!t||!x){snack('Fill in both fields.',1);return}
   dv.config.dnsFilterNotifTitle=t;dv.config.dnsFilterNotifText=x;
   try{await saveConfigFor(dv,'Saved. The phone applies it within about a minute.')}catch(e){snack(e.message,1)}render()})));
 m.append(notif);
 if(!dv.isWindows&&!dv.isBrowser)m.append(h('div',{class:'card'},h('h2',null,'Messages from Android itself'),
  simpleSwitch('Clear Android’s own messages','Hides “Installed by your admin” and the certificate message. LockGuard switches on the notification access it needs.',!!dv.config.clearSystemNotes,async function(on){
   dv.config.clearSystemNotes=on;try{await saveConfigFor(dv,on?'Cleared away from now on. The phone picks it up '+pickup()+'.':'Off. LockGuard gives notification access back.')}catch(e){snack(e.message,1)}render()})));
 // The administrator (master) code and the phone's own recovery code moved to the Lock tile's
 // "Administrator code" row -- every kind of lock lives together there now, not scattered.
}
/** Reset protection, accessibility, fingerprint, the phone's own admin panel, the icon. */
function renderExtraLocks(m,dv){
 if(!dv.isWindows&&!dv.isBrowser)m.append(h('div',{class:'card'},h('h2',null,'USB port'),simpleSwitch('Only charge over USB','Nothing gets in or out through the cable: no files, no computer, no USB stick, no wired mouse or earphones. It still charges.'+(dv.info&&dv.info.usbCan===false?' This phone doesn’t support it.':''),!!dv.config.usbChargeOnly,async function(on){
  dv.config.usbChargeOnly=on;try{await saveConfigFor(dv,on?'The USB port only charges from now on.':'The USB port works normally again.')}catch(e){snack(e.message,1)}render()})));
 const frp=h('div',{class:'card'},h('h2',null,'Factory Reset Protection'),
  h('div',{class:'mute'},'After a reset, the phone can only be set up with the Google account you enter here. Needs Android 11 or newer and a locked bootloader (Reset protection above checks it).'));
 const ids=h('input',{type:'text',placeholder:'Google account ID (about 21 digits)',value:(dv.config.frpAccounts||[]).join(', '),style:'width:100%;margin-top:8px'});
 frp.append(ids,h('div',{class:'row',style:'margin-top:8px'},
  btn('Save','',async function(){
   const list=ids.value.split(/[ ,\n]+/).filter(Boolean);
   if(list.some(function(x){return !/^(people\/)?[0-9]{15,25}$/.test(x)})){snack('That is not a Google account ID. It is a number of about 21 digits (see the steps below), not an email address.',1);return}
   dv.config.frpAccounts=list;await saveConfigFor(dv,'Saved. The phone applies it '+pickup()+'.');await load()}),
  btn('Turn off','outline',async function(){dv.config.frpAccounts=[];await saveConfigFor(dv,'Reset protection removed.');await load()})));
 fold(frp,'frpid','Where do I find that number?',function(det){det.append(h('ol',{class:'steps'},
   h('li',null,h('div',null,'Open ',h('a',{href:'https://developers.google.com/people/api/rest/v1/people/get',target:'_blank',rel:'noopener'},'this Google page'),' and press “Try it”.')),
   h('li',null,h('div',null,'Type people/me next to resourceName and metadata next to personFields.')),
   h('li',null,h('div',null,'Press Execute and sign in with your own Google account.')),
   h('li',null,h('div',null,'Copy the long number next to "id" (about 21 digits) and paste it above.'))))});
 frp.append(h('div',{class:'mute small',style:'margin-top:8px'},'Keep that Google account safe: whoever can sign in to it can set the phone up again after a reset.'));
 if(state.session.role==='admin'&&!state.session.helper){
  const usual=h('div',{style:'margin-top:12px'});frp.append(usual);
  const draw=function(list){usual.textContent='';usual.append(h('div',{style:'font-weight:500'},'For every new phone'),
   h('div',{class:'mute small'},list.length?'Each phone you set up from now on starts with '+list.join(', ')+'.':'Off. New phones start without reset protection.'),
   h('div',{class:'row',style:'margin-top:8px'},btn('Use the number above for every new phone','tonal',function(){
     const l=ids.value.split(/[ ,\n]+/).filter(Boolean);if(!l.length){snack('Type the Google account ID above first.',1);return}return put(l)}),
    list.length?btn('Stop doing that','outline',function(){return put([])}):null))};
  const put=async function(l){try{draw((await call('PUT','/api/reset-account',{accounts:l})).accounts);snack(l.length?'Every new phone starts with it.':'New phones start without it.')}catch(e){snack(e.message,1)}};
  call('GET','/api/reset-account').then(function(r){draw(r.accounts)}).catch(function(){})}
 m.append(frp);
 m.append(h('div',{class:'card'},h('h2',null,'Accessibility'),h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Block accessibility services'),
  h('div',{class:'mute'},'Stops apps that read the screen and tap by themselves, a known way around. It also stops accessibility apps someone needs, unless you gave that app every permission.')),
  sw(dv.config.blockAccessibility,async function(on){
   if(on&&!confirm('Lock Accessibility on this phone? LockGuard\'s switch is grayed out and other apps\' accessibility services are switched off.'))return;
   dv.config.blockAccessibility=on;try{await saveConfigFor(dv,'Saved. The phone applies it '+pickup()+'.')}catch(e){snack(e.message,1)}render()})),
  h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Ask for Accessibility full screen'),
   h('div',{class:'mute'},'If LockGuard’s accessibility is off and it can’t switch it on by itself, the phone shows a full screen asking for it. Only calls work until then.')),
   sw(dv.config.accessGate!==false,async function(on){dv.config.accessGate=on;try{await saveConfigFor(dv,on?'Saved. The phone asks for Accessibility when it is off.':'Saved. The phone no longer shows that screen.')}catch(e){snack(e.message,1)}render()}))));
 m.append(h('div',{class:'card'},h('h2',null,'Fingerprint / face unlock'),h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Disable fingerprint/face at the lock screen'),
  h('div',{class:'mute'},'Only the PIN, pattern or password opens the phone, also when a fingerprint or face was saved before.')),
  sw(dv.config.disableBiometricUnlock,async function(on){
   dv.config.disableBiometricUnlock=on;try{await saveConfigFor(dv,'Saved. The phone applies it '+pickup()+'.')}catch(e){snack(e.message,1)}render()}))));
 m.append(h('div',{class:'card'},h('h2',null,'The dashboard inside the phone'),h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Show the Parent tab on this phone'),
  h('div',{class:'mute'},'This dashboard inside LockGuard on the phone, behind your code. Off: nothing can be changed on the phone. It comes back by itself if the phone can’t reach the dashboard for a week.')),
  sw(dv.config.phoneDashboard,async function(on){
   dv.config.phoneDashboard=on;try{await saveConfigFor(dv,on?'The Parent tab appears on the phone '+pickup()+'.':'The Parent tab goes off the phone '+pickup()+'.')}catch(e){snack(e.message,1)}render()}))));
 m.append(h('div',{class:'card'},h('h2',null,'App icon'),h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Hide the app icon'),
  h('div',{class:'mute'},'Everything keeps working. To open LockGuard, dial *#*#636#*#* on the phone. A few phones can’t do that.')),
  sw(dv.config.hideAppIcon,async function(on){
   if(on&&!confirm('Hide the app icon on this phone? Turn it back on here, or dial *#*#636#*#* on the phone itself.'))return;
   dv.config.hideAppIcon=on;try{await saveConfigFor(dv,'Saved. The phone applies it '+pickup()+'.')}catch(e){snack(e.message,1)}render()}))));
}
`;
