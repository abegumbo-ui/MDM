// Settings, clients, restrictions, updates and the phone's controls. Part of the dashboard page (see ui.js, which puts the parts together). Plain page script and CSS: no imports here.
export const UI_SETTINGS = String.raw`
/* ---------- settings ---------- */
/** The only things left that aren't a specific phone's own: branding shown on every phone. */
function renderSettings(m){
 const logoCard=h('div',{class:'card'},h('h2',null,'Logo on the phones'),
  h('div',{class:'mute'},'Shown on the timed-lock screen and at the top of the agent app, on every phone. A square or wide PNG/JPG works; it is shrunk automatically.'));
 const prev=h('img',{src:'/api/logo?v='+(iconVer.__logo||0),alt:'',style:'max-height:80px;max-width:100%;margin-top:10px;border-radius:8px;display:block'});prev.onerror=function(){prev.replaceWith(h('div',{class:'mute small',style:'margin-top:10px'},'No logo set.'))};
 logoCard.append(prev,h('div',{class:'row',style:'margin-top:10px'},
  btn('Upload logo…','',async function(){const blob=await pickImage(256,false);if(!blob)return;await putImage('/api/logo',blob);iconVer.__logo=Date.now();snack('Logo saved. Phones pick it up '+pickup()+'.');render()}),
  btn('Remove logo','outline',async function(){await call('DELETE','/api/logo');iconVer.__logo=Date.now();snack('Logo removed.');render()})));
 m.append(logoCard);
 if(state.session.role==='admin'){if(!state.session.helper)renderTwoStep(m);renderAlerts(m)}
 if(!state.session.helper)renderHelpers(m);
 m.append(h('div',{class:'card'},h('h2',null,'Everything else moved'),
  h('div',{class:'mute'},'New-apps approval, Factory Reset Protection, Home screen mode, auto-update, Wi-Fi reporting, the master code, and every restriction switch are now each phone\'s own — open a phone and look for its Settings box.')));
}
/* ---------- clients (admin-only: each owns a slice of devices/browsers, created here) ---------- */
function renderClients(m){
 m.append(h('div',{class:'card'},h('h2',null,'Clients'),
  h('div',{class:'mute'},'Each client logs in on their own, sees only their own phones and browsers, and generates their own codes to enroll them. You (the administrator) still see everything, from every client, right here.')));
 // Sign-ups: people ask for their own portal on a page you can switch on; nothing exists until you approve it here.
 if(state&&state.session&&state.session.role==='admin'&&!state.session.helper){
  const su=h('div',{class:'card'},h('h2',null,'Sign-ups'));
  const suBody=h('div',{class:'mute'},'Loading…');su.append(suBody);m.append(su);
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
 const addCard=h('div',{class:'card'},h('h2',null,'Add a client'));
 const loginName=h('input',{type:'text',placeholder:'Login name (3-32 letters/numbers/-/_, what they log in with)',style:'width:100%;margin-top:8px'});
 const name=h('input',{type:'text',placeholder:'Display name (optional, defaults to the login name)',style:'width:100%;margin-top:8px'});
 const password=h('input',{type:'password',placeholder:'Password (6+ characters) -- give this to them yourself',style:'width:100%;margin-top:8px'});
 addCard.append(loginName,name,password,h('div',{style:'margin-top:8px'},btn('Add client','tonal',async function(){
  try{
   await call('POST','/api/clients',{loginName:loginName.value.trim(),name:name.value.trim(),password:password.value});
   snack('Client added. Give them the login name and password to sign in.');
   loginName.value='';name.value='';password.value='';
   clients=await call('GET','/api/clients');render()
  }catch(e){snack(e.message,1)}})));
 m.append(addCard);

 const list=h('div',{class:'card'});
 if(!clients.length)list.append(h('div',{class:'mute'},'No clients yet.'));
 for(const c of clients){
  const n=devices.filter(function(d){return d.ownerId===c.id}).length+browsers.filter(function(d){return d.ownerId===c.id}).length;
  const have=new Set(c.perms||[]);
  const groups=(state&&state.permGroups)||[];
  const ctl=h('div',{class:'mute small',style:'margin-top:4px'},have.size>=groups.length?'May control everything':have.size?'May control: '+groups.filter(function(g){return have.has(g.key)}).map(function(g){return g.label}).join(', '):'May not control anything yet');
  list.append(h('div',{class:'app'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},c.name),
   h('div',{class:'mute small'},'Login: '+c.id+(c.email?' · '+c.email:'')+' · '+n+' device(s)'+(c.via==='signup'?' · signed up':'')),ctl,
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
    if(!confirm('Delete client "'+c.name+'"? They can no longer log in. Their devices stay exactly as they are -- not deleted, not reassigned -- just invisible to every client until you hand them to a new or recreated account.'))return;
    await call('DELETE','/api/clients/'+c.id);clients=await call('GET','/api/clients');render()})))}
 m.append(list);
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
 const r=dv.config.restrictions,all=state.restrictions;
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
 top.append(lv,h('div',{class:'mute small',style:'margin-top:8px'},'Ready-made levels. You see what changes before it is saved, and can undo it in Overview, Activity log, Settings history.'));
 const q=h('input',{type:'text',placeholder:'Search restrictions',value:restrictionSearch,style:'width:100%;margin-top:12px'});top.append(q);m.append(top);
 const box=h('div');m.append(box);
 const draw=function(){box.textContent='';const s=restrictionSearch.trim().toLowerCase(),used=new Set();let shown=0;
  const group=function(title,about,keys,shut){keys=keys.filter(function(k){return all[k]});for(const k of keys)used.add(k);
   const hit=keys.filter(function(k){return !s||(all[k].label+' '+(RESTRICTION_WHY[k]||'')).toLowerCase().indexOf(s)>=0});if(!hit.length)return;
   const on=keys.filter(function(k){return r[k]}).length;
   const card=h('div',{class:'card'},h('h2',null,title),h('div',{class:'mute'},(about?about+' ':'')+on+' of '+keys.length+' on.'));
   const into=shut&&!s?h('details',{class:'more'},h('summary',null,'Show')):card;if(into!==card)card.append(into);
   for(const k of hit)into.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',null,all[k].label),RESTRICTION_WHY[k]?h('div',{class:'mute small'},RESTRICTION_WHY[k]):null),
    sw(r[k],async function(v){r[k]=v;try{await saveConfigFor(dv,'Saved.')}catch(e){snack(e.message,1)}})));
   box.append(card);shown++};
  for(const g of RESTRICTION_GROUPS)group(g[0],g[1],g[2],false);
  group('Rarely needed','For phones with a second user or a work profile, and other odd cases.',Object.keys(all).filter(function(k){return !used.has(k)}),true);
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
 const c=dv.config,st=Object.assign({on:true,mode:'all',cats:['DATING'],maxAge:13,allowApps:[],blockApps:[],ask:false},c.store||{});
 const save=async function(msg){c.store=st;try{await saveConfigFor(dv,msg)}catch(e){snack(e.message,1)}render()};
 const card=h('div',{class:'card'},h('h2',null,'App store'),
  h('div',{class:'mute'},'LockGuard\'s own store on the phone (Ask → App store, and Apps). They search Google Play and install apps with no Google account, only within these rules. Anything outside them can be asked for, and you decide here.'));
 card.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'App store on this phone'),h('div',{class:'mute'},'Off: the store is hidden on the phone.')),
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
  card.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Any app can be installed, then waits for my OK'),h('div',{class:'mute'},'They can search for any app (or paste a Play Store link in the store\'s search box) and install it straight away. It stays hidden until you approve it here. Off: apps outside the open kinds can only be asked for. The age rating limit and your Never list still apply.')),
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
 rules.append(appList('ask','Ask me first','They can\'t update these themselves: they show with an Ask button, and the request comes to you (or Abe, if he may approve). Overnight updates still include them.','Ask me first',' updates need your OK now.',' updates as the other apps do again.'));
 rules.append(appList('never','Never update','These stay on the version they have now: hidden from their list and skipped by overnight updates. You can still update one by hand below.','Keep it as it is',' stays on its current version.',' updates normally again.'));
 rules.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Update overnight by themselves'),
  h('div',{class:'mute'},'Between 1 and 5 AM, while the phone is charging and on Wi-Fi, every app with an update installs by itself (except the "Never update" ones). Nobody has to tap anything.')),
  sw(au.auto==='night',function(on){au.auto=on?'night':'off';save(on?'Apps update by themselves overnight.':'Overnight updates are off.')})));
 if(au.user!=='all')rules.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Show the other apps with an Ask button'),
  h('div',{class:'mute'},'On: apps they may not update still show on their Apps screen, grayed, with Ask. Tapping it says you restricted that update and sends you a request. Off: those apps are left out of their list.')),
  sw(au.others!=='hide',function(on){au.others=on?'ask':'hide';save(on?'The other apps show with an Ask button.':'The other apps are hidden from their list.')})));
 rules.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Abe approves safe update requests by himself'),
  h('div',{class:'mute'},'When they ask to update an app they may not update, Abe updates it straight away if it\'s safe: the same app they already have, getting a newer version, and not on your "Never update" list. Anything else comes to you. You see what Abe approved in the phone\'s log.')),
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
 m.append(h('div',{class:'card'},h('h2',null,'Agent updates'),h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Update the agent automatically'),
  h('div',{class:'mute'},'The phone checks GitHub for a newer build every 6 hours and installs it itself. You can always update it yourself from Device → Controls, or from the phone\'s admin panel.')),
  sw(dv.config.autoUpdate===true,async function(on){dv.config.autoUpdate=on;try{await saveConfigFor(dv,on?'Automatic updates are on for this phone.':'Automatic updates are off for this phone.')}catch(e){snack(e.message,1)}}))));
 m.append(h('div',{class:'card'},h('h2',null,'System updates'),h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Freeze Android system updates'),
  h('div',{class:'mute'},'Android will not let any app block OTA updates completely -- a freeze can only last up to 90 days at a time, with a mandatory 60-day gap before the next one. This sets the most freeze Android allows, back to back, which covers most of the year but leaves about two months of it open to an update landing. There is no setting that closes that gap; this is a limit of Android itself, not this app.')),
  sw(dv.config.freezeUpdates,async function(on){dv.config.freezeUpdates=on;try{await saveConfigFor(dv,on?'Freeze scheduled. The phone applies it '+pickup()+'.':'Freeze removed; the phone can update normally again.')}catch(e){snack(e.message,1)}}))));
}
function renderDeviceCard(m,dv){
 const nOv=Object.keys(dv.overrides||{}).length;
 const dr=h('div',{class:'row'});
 const cmdHere=function(label,type,args,confirmMsg,cls){dr.append(btn(label,cls||'tonal',async function(){
  if(confirmMsg&&!confirm(confirmMsg))return;let a=args;if(typeof args==='function'){a=args();if(!a)return}
  await call('POST','/api/devices/'+dv.id+'/command',{type:type,args:a||{}});snack(label+' queued. The phone runs it '+pickupNext()+'.');load()}))};
 const devBox=h('div',{class:'card'},h('h2',null,'Phone'));
 cmdHere('Sync now','sync');cmdHere('Reboot','reboot');
 const reOut=h('div',{class:'mute',style:'margin-top:8px'});
 dr.append(btn('Reconnect this phone','tonal',async function(){
  try{const r=await call('POST','/api/codes',{type:'enroll',reconnect:true,deviceId:dv.id});
   reOut.textContent='';reOut.append(h('div',null,'On the phone, open LockGuard (dial *#*#636#*#* if its icon is hidden), and under “Connect to the dashboard” type this code:'),h('div',{style:'font-size:28px;font-weight:700;letter-spacing:3px;margin:6px 0'},r.code),h('div',null,'It works once, for 1 hour, and puts the phone back on this same record: its settings and history stay. Use it when the phone lost its connection to the dashboard (it shows “Connect to the dashboard” again).'))}catch(e){snack(e.message,1)}}));
 if(needsUpdate(dv))cmdHere('Update agent to build '+latest.versionCode,'updateAgent',{});else cmdHere('Update agent','updateAgent',{},null,'outline');
 if(nOv)cmdHere('Clear phone-side changes','clearOverrides',{},'Forget the app changes made on the phone with the master code?','outline');
 devBox.append(dr,reOut);
 const dd=h('div',{class:'row',style:'margin-top:12px'});
 const cmdDd=function(label,type,args,confirmMsg,cls){dd.append(btn(label,cls||'tonal',async function(){
  if(confirmMsg&&!confirm(confirmMsg))return;let a=args;if(typeof args==='function'){a=args();if(!a)return}
  await call('POST','/api/devices/'+dv.id+'/command',{type:type,args:a||{}});snack(label+' queued. The phone runs it '+pickupNext()+'.');load()}))};
 cmdDd('Release device','release',{uninstall:false},'Release this device? It stops being managed and every restriction is removed.','outline');
 cmdDd('Release & remove app','release',{uninstall:true},'Release the device AND start removing the agent app? The phone will ask to confirm.','outline');
 cmdDd('Wipe','wipe',null,'ERASE this device completely?','danger');
 dd.append(btn('Delete device','outline',async function(){if(!confirm('Delete this device from the dashboard? Its settings go with it. The phone stays managed; use Release first if you want to actually free the phone. You can undo this for 30 days under Devices → Recently deleted.'))return;await call('DELETE','/api/devices/'+dv.id);location.hash='devices'}));
 devBox.append(h('details',{class:'more',style:'margin-top:14px'},h('summary',null,'Release, erase or delete this phone'),h('div',{class:'mute small',style:'margin-top:8px'},'These cannot be undone from here, except Delete device (30 days).'),dd));m.append(devBox);

 const appr=h('div',{class:'card'},h('h2',null,'New apps'));
 appr.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Hold newly installed apps until I approve them'),
  h('div',{class:'mute'},'Lets the person keep the Play Store: anything they install afterwards stays hidden (it cannot be opened) until you approve it on the App rules box above. Apps already on the phone when you switch this on are treated as approved.')),
  sw(dv.config.approveNew,async function(on){dv.config.approveNew=on;try{await saveConfigFor(dv,on?'New apps will wait for your approval.':'New apps are no longer held.')}catch(e){snack(e.message,1)}})));
 m.append(appr);
 const frp=h('div',{class:'card'},h('h2',null,'Factory Reset Protection'),
  h('div',{class:'mute'},'If someone resets this phone from recovery mode, setup will demand the Google account(s) you enter here, so the phone is useless to them. No account has to be signed in on the phone. Needs Android 11 or newer. For this to hold, the phone\'s bootloader must be locked (the Overview box shows a Reset protection check).'));
 const ids=h('input',{type:'text',placeholder:'Google account ID (about 21 digits)',value:(dv.config.frpAccounts||[]).join(', '),style:'width:100%;margin-top:8px'});
 frp.append(ids,h('div',{class:'row',style:'margin-top:8px'},
  btn('Save','',async function(){
   const list=ids.value.split(/[ ,\n]+/).filter(Boolean);
   if(list.some(function(x){return !/^(people\/)?[0-9]{15,25}$/.test(x)})){snack('That is not a Google account ID. It is a number of about 21 digits (see the steps below), not an email address.',1);return}
   dv.config.frpAccounts=list;await saveConfigFor(dv,'Saved. The phone applies it '+pickup()+'.');await load()}),
  btn('Turn off','outline',async function(){dv.config.frpAccounts=[];await saveConfigFor(dv,'Reset protection removed.');await load()})));
 frp.append(h('div',{class:'mute small',style:'margin-top:10px'},'How to get your Google account ID:'),
  h('ol',{class:'mute small',style:'margin:4px 0 0 18px;padding:0'},
   h('li',null,'Open ',h('a',{href:'https://developers.google.com/people/api/rest/v1/people/get',target:'_blank',rel:'noopener'},'the Google People API page'),' and click "Try it".'),
   h('li',null,'Set resourceName to people/me and personFields to metadata, then click Execute and sign in with the Google account you control.'),
   h('li',null,'In the result, copy the long number (about 21 digits) next to "id" or after "people/". Paste it above.')),
  h('div',{class:'mute small',style:'margin-top:8px'},'Keep that Google account safe: whoever can sign in to it can set the phone up again after a reset.'));
 m.append(frp);
 m.append(h('div',{class:'card'},h('h2',null,'Accessibility'),h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Block accessibility services'),
  h('div',{class:'mute'},'A sideloaded app can ask for an accessibility service and use it to read the screen and tap things on the person\'s behalf -- a known way around app controls. Turning this on locks the phone\'s Accessibility settings: LockGuard\'s own switch is grayed out (it cannot be turned off), and every other app\'s accessibility service is switched off, including ones used for real accessibility needs (apps you gave every permission to keep theirs).')),
  sw(dv.config.blockAccessibility,async function(on){
   if(on&&!confirm('Lock Accessibility on this phone? LockGuard\'s switch is grayed out and other apps\' accessibility services are switched off.'))return;
   dv.config.blockAccessibility=on;try{await saveConfigFor(dv,'Saved. The phone applies it '+pickup()+'.')}catch(e){snack(e.message,1)}render()})),
  h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Ask for Accessibility full screen'),
   h('div',{class:'mute'},'When LockGuard\'s accessibility is off and it cannot switch it back on by itself, the phone shows a full screen asking for it and cannot be used (except calls) until it is on. Turn this off to stop that screen on this phone.')),
   sw(dv.config.accessGate!==false,async function(on){dv.config.accessGate=on;try{await saveConfigFor(dv,on?'Saved. The phone asks for Accessibility when it is off.':'Saved. The phone no longer shows that screen.')}catch(e){snack(e.message,1)}render()}))));
 m.append(h('div',{class:'card'},h('h2',null,'Fingerprint / face unlock'),h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Disable fingerprint/face at the lock screen'),
  h('div',{class:'mute'},'The "Block enrolling fingerprint or face unlock" restriction (App rules) only stops a new one from being set up -- it does nothing to a fingerprint or face already enrolled, which keeps right on working. This is the actual off switch: forces PIN/pattern/password at the lock screen, whatever is already enrolled.')),
  sw(dv.config.disableBiometricUnlock,async function(on){
   dv.config.disableBiometricUnlock=on;try{await saveConfigFor(dv,'Saved. The phone applies it '+pickup()+'.')}catch(e){snack(e.message,1)}render()}))));
 m.append(h('div',{class:'card'},h('h2',null,'Phone info'),h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Show which Wi-Fi the phone is on'),
  h('div',{class:'mute'},'Android only reveals the network name when its Location setting is on, so this switch turns that on for the phone. The dashboard shows the network name and signal, never where the phone is. Battery level is always shown.')),
  sw(dv.config.reportWifi,async function(on){dv.config.reportWifi=on;try{await saveConfigFor(dv,'Saved.')}catch(e){snack(e.message,1)}}))));
 m.append(h('div',{class:'card'},h('h2',null,'Only control from the dashboard'),h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Turn off the phone\'s own Administrator panel'),
  h('div',{class:'mute'},'While this is on, entering the master code on the phone itself does nothing -- every change has to come from here instead. Turning it back off also has to happen from here, so only use this if you expect the phone to stay able to reach this dashboard.')),
  sw(dv.config.phoneAdminLocked,async function(on){
   if(on&&!confirm('Turn off this phone\'s own Administrator panel? You\'ll only be able to turn it back on from this dashboard -- make sure the phone can still reach it.'))return;
   dv.config.phoneAdminLocked=on;try{await saveConfigFor(dv,'Saved. The phone applies it '+pickup()+'.')}catch(e){snack(e.message,1)}render()}))));
 m.append(h('div',{class:'card'},h('h2',null,'App icon'),h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Hide the app icon'),
  h('div',{class:'mute'},'Removes the agent\'s icon from the launcher and app drawer. Nothing else changes -- it keeps running and enforcing everything exactly the same. Two ways back: turn this off here again, or dial *#*#636#*#* right on the phone (works even offline; a few phone brands\' own dialer apps don\'t support this standard Android feature).')),
  sw(dv.config.hideAppIcon,async function(on){
   if(on&&!confirm('Hide the app icon on this phone? Turn it back on here, or dial *#*#636#*#* on the phone itself.'))return;
   dv.config.hideAppIcon=on;try{await saveConfigFor(dv,'Saved. The phone applies it '+pickup()+'.')}catch(e){snack(e.message,1)}render()}))));
 const notif=h('div',{class:'card'},h('h2',null,'Notification text'),
  h('div',{class:'mute'},'The DNS filter\'s notification (required by Android for any running foreground service -- it can\'t be hidden entirely). Can also be changed right on the phone (Settings → Device); whichever was changed more recently wins.'));
 const notifTitle=h('input',{type:'text',placeholder:'Title',value:dv.config.dnsFilterNotifTitle||'',style:'width:100%;margin-top:8px'});
 const notifText=h('input',{type:'text',placeholder:'Text',value:dv.config.dnsFilterNotifText||'',style:'width:100%;margin-top:8px'});
 notif.append(notifTitle,notifText,h('div',{class:'row',style:'margin-top:8px'},
  btn('Save','',async function(){
   const t=notifTitle.value.trim(),x=notifText.value.trim();
   if(!t||!x){snack('Fill in both fields.',1);return}
   dv.config.dnsFilterNotifTitle=t;dv.config.dnsFilterNotifText=x;
   try{await saveConfigFor(dv,'Saved. The phone applies it within about a minute.')}catch(e){snack(e.message,1)}render()})));
 m.append(notif);
 // The administrator (master) code and the phone's own recovery code moved to the Lock tile's
 // "Administrator code" row -- every kind of lock lives together there now, not scattered.
}
`;
