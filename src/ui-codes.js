// Codes, activity, alerts, tap to block and the block page. Part of the dashboard page (see ui.js, which puts the parts together). Plain page script and CSS: no imports here.
export const UI_CODES = String.raw`
/* ---------- codes ---------- */
const CODE_INFO={
 enroll:['With a computer instead (advanced)','Only if you set phones up with a computer and adb, or type a code into the LockGuard app by hand. The QR code above is easier. Valid 1 hour, one use.'],
 browser:['Browser connect code','Connects a standalone Browser app directly to this dashboard — no agent, no device owner, nothing else installed. Until it\'s connected (or set up on its own with a master code), that Browser allows nothing at all. Valid 1 hour, one use.']};
/** Phones deleted from the list in the last 30 days, with Restore (the phone keeps its login, so it simply carries on). */
function renderDeleted(m){
 const card=h('div',{class:'card'},h('div',{class:'mute'},'A phone deleted from the Devices list stays here for 30 days. Restore puts it back exactly as it was, with all its settings, and the phone connects again by itself.'));
 const list=h('div',{style:'margin-top:10px'},h('div',{class:'mute'},'Loading…'));card.append(list);m.append(card);
 call('GET','/api/deleted-devices').then(function(rows){list.textContent='';
  if(!rows.length){list.append(h('div',{class:'mute'},'Nothing deleted in the last 30 days.'));return}
  for(const r of rows)list.append(h('div',{class:'app'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},r.name),h('div',{class:'mute small'},'Deleted '+ago(r.deletedAt)+' · last seen '+ago(r.lastSeen))),
   btn('Restore','',async function(){try{await call('POST','/api/deleted-devices/'+r.id+'/restore',{});snack(r.name+' is back on the Devices list.');await load();location.hash='device/'+r.id}catch(e){snack(e.message,1)}})))
 }).catch(function(e){list.textContent=e.message})}
function renderCodes(m){
 renderDownloads(m);
 m.append(h('div',{class:'card',style:'border-color:var(--primary)'},h('h2',null,'Add a phone: step by step'),
  h('ol',{style:'margin:8px 0 0 18px;line-height:1.7'},
   h('li',null,'The phone must be new, or reset to factory settings (Settings → System → Reset → Erase all data). Back up anything on it first.'),
   h('li',null,'Turn it on. On the first "Welcome" screen, tap the same empty spot 6 times quickly. A camera opens to scan a QR code.'),
   h('li',null,'Below, under "Set up with a QR code", type your Wi-Fi name and password, then press "Generate enrollment QR".'),
   h('li',null,'Scan the QR code with the phone. It downloads LockGuard and sets itself up. Just tap Next / Accept on the phone.'),
   h('li',null,'When it is done, the phone shows up on the Devices list (Refresh). Open it, tap Choose a plan, and pick one.'),
   h('li',null,'Open Safety → Health check on the dashboard and do anything it shows in red (usually one switch on the phone).')),
  h('div',{class:'mute small',style:'margin-top:8px'},'The tapping step works on almost every Android phone from Android 7 on. If no camera opens, the phone may need its own Wi-Fi first: some phones ask for Wi-Fi before the scanner appears.')));
 for(const type of ['enroll','browser']){
  const card=h('div',{class:'card'},h('h2',null,CODE_INFO[type][0]),h('div',{class:'mute'},CODE_INFO[type][1]));
  const out=h('div');
  card.append(h('div',{style:'margin-top:10px'},btn('Generate new code','',async function(){
   const r=await call('POST','/api/codes',{type:type});out.textContent='';
   out.append(h('div',{class:'code'},r.code),h('div',{class:'mute small'},'Valid for 1 hour. Shown once; generate another any time.'));
   if(type==='enroll'){
    out.append(h('div',{class:'mute',style:'margin-top:8px'},'Advanced, only if you set phones up with a computer. On the computer, with the phone connected and USB debugging on:'),
     h('pre',{class:'cmd'},'adb install mdm-agent-enroll.apk\nadb shell dpm set-device-owner com.familymdm.agent/.AdminReceiver\nadb shell am start -n com.familymdm.agent/.MainActivity --es code '+r.code),
     h('div',{class:'mute small'},'Get mdm-agent-enroll.apk from GitHub → Releases → "Latest agent build" (it\'s the same app with a couple of permissions it doesn\'t need yet left out, so it looks less suspicious to Play Protect on a first install — it switches itself to the full build right after enrolling). If this build has the dashboard address baked in, that\'s all you need to type — otherwise tap "Use a different dashboard" on the phone once and enter '+r.server+'. No Google account needed for either command.'),
     h('div',{class:'mute small',style:'margin-top:8px'},'Prefer no computer at all? Use the QR code below instead — scan it on a brand-new or freshly reset phone, nothing to type.'))}
   if(type==='browser'){
    out.append(h('div',{class:'mute',style:'margin-top:8px'},'In the Browser app (no agent needed), tap "Connect to a dashboard" and enter:'),
     h('pre',{class:'cmd'},'Dashboard address: '+r.server+'\nCode: '+r.code),
     h('div',{class:'mute small'},'Get mdm-browser.apk from GitHub → Releases → "Latest agent build", same place as the agent. It shows up on the Devices list once connected.'))}
  })),out);
  const later=card;
  if(type!=='enroll')m.append(card);
  if(type==='enroll'){
   const qrCard=h('div',{class:'card'},h('h2',null,'Set up with a QR code (no computer)'),
    h('div',{class:'mute'},'Works on a brand-new or freshly factory-reset phone, before it finishes its own setup wizard. Tap the Welcome screen 6 times, scan this, and the phone downloads the agent, becomes managed, and enrolls itself — nothing to type.'));
   const ssid=h('input',{type:'text',placeholder:'Wi-Fi network name (optional, so the phone can get online to download the app)',style:'width:100%;margin-top:10px'});
   const pass=h('input',{type:'text',placeholder:'Wi-Fi password (leave empty for an open network)',style:'width:100%;margin-top:8px'});
   const qrOut=h('div',{style:'margin-top:10px'});
   qrCard.append(ssid,pass,qrOut,h('div',{style:'margin-top:10px'},btn('Generate enrollment QR','',async function(){
    qrOut.textContent='';
    const r=await call('POST','/api/codes',{type:'enroll'});
    if(!r.apkUrl||!r.sha256){qrOut.append(h('div',{class:'mute',style:'color:var(--error)'},'The latest agent build has not finished publishing its checksum yet. Wait a minute for the build to finish, or use the adb command above instead.'));return}
    const payload={
     'android.app.extra.PROVISIONING_DEVICE_ADMIN_COMPONENT_NAME':'com.familymdm.agent/.AdminReceiver',
     'android.app.extra.PROVISIONING_DEVICE_ADMIN_PACKAGE_DOWNLOAD_LOCATION':r.apkUrl,
     'android.app.extra.PROVISIONING_DEVICE_ADMIN_PACKAGE_CHECKSUM':r.sha256,
     'android.app.extra.PROVISIONING_LEAVE_ALL_SYSTEM_APPS_ENABLED':true,
     'android.app.extra.PROVISIONING_ADMIN_EXTRAS_BUNDLE':{server:r.server,code:r.code}};
    if(ssid.value.trim()){
     payload['android.app.extra.PROVISIONING_WIFI_SSID']=ssid.value.trim();
     if(pass.value){payload['android.app.extra.PROVISIONING_WIFI_PASSWORD']=pass.value;payload['android.app.extra.PROVISIONING_WIFI_SECURITY_TYPE']='WPA'}}
    const qr=qrcode(0,'M');qr.addData(JSON.stringify(payload));qr.make();
    qrOut.append(h('img',{src:qr.createDataURL(6,8),alt:'Enrollment QR code',style:'background:#fff;padding:4px;border-radius:12px;display:block'}),
     h('div',{class:'mute small',style:'margin-top:8px'},'Valid for 1 hour, one use. On the new phone: tap the Welcome screen 6 times, then scan.'))})));
   m.append(qrCard,later)}}
 m.append(h('div',{class:'card'},h('div',{class:'mute small'},'Codes to install or remove apps, or to browse freely for a while, are made on each phone\'s own page, so they only work on that one phone.')))
}

/* ---------- activity: who changed what ---------- */
function renderAudit(m){
 if(state.session.role!=='admin'){m.append(h('div',{class:'card'},h('div',{class:'mute'},'Only the administrator can see this.')));return}
 const card=h('div',{class:'card'},h('h2',null,'Recent activity'),h('div',{class:'mute'},'Sign-ins and every change made from the dashboard, newest first. It records what was done, never PINs or codes.'));
 const box=h('div',{style:'margin-top:12px;overflow-x:auto'},h('div',{class:'mute'},'Loading…'));card.append(box);m.append(card);
 const nameOf=function(t){
  if(!t)return '';
  const list=t.kind==='browsers'?browsers:t.kind==='windevices'?windevices:devices;
  const x=list.find(function(d){return d.id===t.id});return x?x.name:'(removed device)'};
 call('GET','/api/audit').then(function(r){
  box.textContent='';
  if(!r.entries.length){box.append(h('div',{class:'mute'},'Nothing recorded yet.'));return}
  const tb=h('table',{class:'tbl'},h('tr',null,h('th',null,'When'),h('th',null,'Who'),h('th',null,'What'),h('th',null,'Device')));
  for(const e of r.entries.slice(0,150))tb.append(h('tr',null,h('td',{class:'mute',style:'white-space:nowrap'},new Date(e.at).toLocaleString([],{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'})),h('td',null,e.who||''),h('td',null,e.text||''),h('td',null,nameOf(e.target))));
  box.append(tb)}).catch(function(e){box.textContent='';box.append(h('div',{class:'mute'},e.message))})}

/* ---------- settings: two-step login + alerts ---------- */
function renderTwoStep(m){
 const card=h('div',{class:'card'},h('h2',null,'Two-step login'),
  h('div',{class:'mute'},'Ask for a 6-digit code from an authenticator app after your password. Strongly recommended: this dashboard can lock and wipe phones. Keep the app safe, because there is no way around it from this page.'));
 const body=h('div',{style:'margin-top:12px'});card.append(body);m.append(card);
 const draw=async function(){
  body.textContent='';
  let st;try{st=await call('GET','/api/2fa')}catch(e){body.append(h('div',{class:'mute'},e.message));return}
  if(st.enabled){
   body.append(h('div',null,h('span',{class:'chip ok'},'On')));
   const code=h('input',{type:'text',placeholder:'Current 6-digit code',inputmode:'numeric',maxlength:7,style:'margin-top:10px;width:200px'});
   body.append(code,h('div',{style:'margin-top:8px'},btn('Turn off','danger',async function(){
    await call('POST','/api/2fa/disable',{code:code.value});snack('Two-step login is off.');draw()})))}
  else{
   body.append(h('div',null,h('span',{class:'chip'},'Off')),h('div',{style:'margin-top:10px'},btn('Set up…','',async function(){
    const r=await call('POST','/api/2fa/start',{});
    body.textContent='';
    const qr=qrcode(0,'M');qr.addData(r.uri);qr.make();
    body.append(h('div',{class:'mute'},'1. In your authenticator app, add an account by scanning this code (or typing the key).'),
     h('img',{src:qr.createDataURL(5,8),alt:'Two-step login QR code',style:'background:#fff;padding:4px;border-radius:10px;display:block;margin:10px 0'}),
     h('div',{class:'mute small'},'Key: '),h('div',{class:'mono',style:'word-break:break-all;margin-bottom:10px'},r.secret),
     h('div',{class:'mute'},'2. Type the 6-digit code it shows to turn two-step login on.'));
    const code=h('input',{type:'text',placeholder:'6-digit code',inputmode:'numeric',maxlength:7,style:'margin-top:8px;width:200px'});
    body.append(code,h('div',{style:'margin-top:8px'},btn('Turn on','',async function(){
     await call('POST','/api/2fa/enable',{code:code.value});snack('Two-step login is on. You will be asked for a code next time you sign in.');draw()})))})))}};
 draw()}
function renderAlerts(m){
 const card=h('div',{class:'card'},h('h2',null,'Alerts'),
  h('div',{class:'mute'},'Get told when something needs attention. Easiest: press "Get notifications on this device" on your own phone. You can also (or instead) paste a notification-service address below.'));
 const pushRow=h('div',{class:'row',style:'margin-top:10px'},btn('Get notifications on this device','',enablePush),btn('Stop them on this device','outline',disablePush));
 card.append(pushRow,h('div',{class:'mute small',style:'margin-top:6px'},'Android: works in Chrome; installing the dashboard to the home screen (browser menu → Add to Home screen) is best. iPhone: first tap Share → Add to Home Screen, open the dashboard from that new icon, then press the button. Each phone or computer signs up once.'),
  h('div',{class:'mute small',style:'margin-top:10px'},'Other ways, for advanced use: the free ntfy app (address https://ntfy.sh/your-private-topic) or a Discord, Slack or Teams webhook address.'));
 const body=h('div',{style:'margin-top:12px'},h('div',{class:'mute'},'Loading…'));card.append(body);m.append(card);
 call('GET','/api/alerts').then(function(a){
  body.textContent='';
  const save=async function(patch,msg){try{a=await call('PUT','/api/alerts',patch);snack(msg||'Saved.')}catch(e){snack(e.message,1)}};
  const url=h('input',{type:'text',placeholder:a.urlSet?'Saved ('+a.urlHint+'). Paste a new address to replace it':'https://ntfy.sh/your-private-topic',style:'width:100%'});
  body.append(url,h('div',{class:'row',style:'margin-top:8px'},
   btn('Save address','',async function(){if(!url.value.trim()){snack('Paste an address first.',1);return}await save({url:url.value.trim()},'Address saved.');url.value='';render()}),
   btn('Send a test','tonal',async function(){try{await call('POST','/api/alerts/test',{});snack('Test sent. Check your phone.')}catch(e){snack(e.message,1)}}),
   a.urlSet?btn('Remove address','outline',async function(){await save({url:''},'Address removed.');render()}):null));
  const opt=function(key,label,extra){
   const row=h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},label)),extra||null,sw(a[key],function(on){const p={};p[key]=on;save(p)}));
   body.append(row)};
  const hours=h('select');for(const n of [1,2,3,6,12,24])hours.append(new Option(n+(n===1?' hour':' hours'),n));hours.value=String(a.offlineHours);
  hours.onchange=function(){save({offlineHours:parseInt(hours.value,10)})};
  const pct=h('select');for(const n of [10,15,20,30])pct.append(new Option(n+'%',n));pct.value=String(a.batteryPct);
  pct.onchange=function(){save({batteryPct:parseInt(pct.value,10)})};
  opt('offline','A phone has not checked in for',hours);
  opt('battery','A phone battery is at or below',pct);
  opt('requests','A phone asks to open a site or sends you a message');
  opt('tamper','Something security related: a phone restarted, its SIM card removed or changed, or a blocked attempt');
  opt('places','A phone arrived at or left a place you saved (Phone settings → Location)');
  opt('messages','Worrying words in a child\'s chats or searches (phones with Safety → Alerts on)');
  opt('apps','A new app was installed on a phone');
  if(a.pushCount)body.prepend(h('div',{class:'mute small',style:'margin-bottom:8px'},a.pushCount+(a.pushCount===1?' phone or computer gets':' phones or computers get')+' notifications.'));
  opt('weekly','Weekly report, Sunday evening: screen time, sites, calls, requests for each phone');
  opt('daily','A short summary of today, every evening at 8: screen time, blocked sites, worrying words, requests');
  const qf=h('input',{type:'time',value:a.quietFrom||'22:00'}),qt=h('input',{type:'time',value:a.quietTo||'07:00'});
  const zone=function(){try{return Intl.DateTimeFormat().resolvedOptions().timeZone||''}catch(e){return ''}};
  qf.onchange=function(){save({quietFrom:qf.value,quietTz:zone()},'Quiet hours saved.')};qt.onchange=function(){save({quietTo:qt.value,quietTz:zone()},'Quiet hours saved.')};
  body.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Quiet hours'),h('div',{class:'mute small'},'Alerts wait, and come together as one message when the quiet hours end.')),sw(a.quiet,function(on){save({quiet:on,quietTz:zone()},on?'Quiet hours are on.':'Quiet hours are off.')})),
   h('div',{class:'row',style:'align-items:center'},h('span',{class:'mute'},'From'),qf,h('span',{class:'mute'},'to'),qt));
  card.append(h('div',{class:'mute small',style:'margin-top:8px'},'When someone taps "I need help" on a phone, you always get an alert.'));
 }).catch(function(e){body.textContent='';body.append(h('div',{class:'mute'},e.message))})}


/* ---------- tap to block: parts of apps picked on the phone ---------- */
/** "Block a screen by its name": the phone looks the name up in its apps and screens; only a name that exists can be blocked. */
function renderScreenByName(m,dv){
 const c=dv.config;
 const card=h('div',{class:'card'},h('h2',null,'Block a screen by its name'),
  h('div',{class:'mute'},'Type the name of a screen as it is written on the phone, for example Software update or Developer options. The phone looks the name up in its apps and in the screens it has shown. A name that does not exist cannot be blocked.'));
 const inp=h('input',{type:'text',placeholder:'Name of the screen',maxlength:60,style:'width:100%;margin-top:8px'});
 const out=h('div',{style:'margin-top:8px'});
 card.append(inp,h('div',{style:'margin-top:8px'},btn('Look it up','tonal',async function(){
  const name=inp.value.replace(/\s+/g,' ').trim();
  if(name.length<2){snack('Type the name of the screen first.',1);return}
  out.textContent='Asking the phone... this takes a few seconds.';
  const sent=await call('POST','/api/devices/'+dv.id+'/command',{type:'findScreen',args:{name:name}});
  let res=null;
  for(let i=0;i<30&&!res;i++){
   await new Promise(function(done){setTimeout(done,i<3?1500:3000)});
   const all=await call('GET','/api/devices');
   const now=all.find(function(x){return x.id===dv.id});
   res=(now&&(now.results||[]).find(function(r){return r.id===sent.id}))||null}
  out.textContent='';
  if(!res){out.append(h('div',{class:'mute'},'The phone has not answered yet (it may be off or have no internet). Try again in a moment.'));return}
  if(!res.ok){out.append(h('div',{class:'mute'},'The phone could not look it up: '+res.msg));return}
  let ans={};try{ans=JSON.parse(res.msg)}catch(e){}
  const found=ans.found||[];
  if(!found.length){
   out.append(h('div',{style:'font-weight:500'},'There is no screen or app with that name on this phone.'));
   const sim=(ans.similar||[]).map(function(s){return s.t}).filter(function(t,i,a){return a.indexOf(t)===i});
   if(sim.length)out.append(h('div',{class:'mute small'},'Names that are close: '+sim.join(', ')));
   return}
  for(const f of found){
   const sig=f.p+'\u001f'+f.t;
   const row=h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},f.t),h('div',{class:'mute small'},f.k==='app'?'This is an app. To block the whole app, use Block Whole Apps below.':'A screen of '+f.a)));
   if(f.k!=='app')row.append(btn('Block this screen','',async function(){
    const cur=c.blockedScreens||[];
    if(cur.indexOf(sig)>=0){snack('That screen is already blocked.');return}
    c.blockedScreens=cur.concat([sig]);
    await saveConfigFor(dv,'Blocked. It closes the moment it opens on the phone.');render()}));
   out.append(row)}
 })));
 card.append(out);
 m.append(card)}
/** The parent's own words on the screen a blocked app shows ("Sorry, it's after 7"): for every app, or one app. */
let blockDesignFor='*';
function renderBlockMessages(m,dv,only){
 if(dv.isWindows||dv.isBrowser)return;
 const c=dv.config,msgs=Object.assign({},c.blockMessages||{}),looks=JSON.parse(JSON.stringify(c.blockLooks||{}));
 const label=function(p){if(p==='*')return 'Every app';const a=(c.apps||{})[p];return (a&&a.label)||((dv.packages||[]).find(function(x){return x.p===p})||{}).l||p};
 const who=only||blockDesignFor||'*',L=Object.assign({},looks[who]||{});
 const card=h('div',{class:'card'},h('h2',null,only?'Block page for '+label(only):'Design the block page'),h('div',{class:'mute'},'What LockGuard shows when a blocked app is opened. '+(only?'What you leave empty follows the design for every app.':'Design it for every app, then change single apps where you like.')));
 if(!only){const sel=h('select',{style:'width:100%;margin-top:10px'});sel.append(new Option('Every app','*'));
  for(const a of (dv.packages||[]).filter(function(x){return x.p!==SELF_PACKAGE}).sort(function(x,y){return (x.l||x.p).localeCompare(y.l||y.p)}))sel.append(new Option((a.l||a.p)+(msgs[a.p]||looks[a.p]?' (own design)':''),a.p));
  sel.value=who;sel.onchange=function(){blockDesignFor=sel.value;render()};card.append(sel)}
 const title=h('input',{type:'text',maxlength:'60',placeholder:'{app} is blocked',value:L.title||'',style:'width:100%'}),text=h('input',{type:'text',maxlength:'200',placeholder:'e.g. Sorry, not now. Ask me later.',value:msgs[who]||'',style:'width:100%'});
 const field=function(name,el){return h('div',{style:'margin-top:12px'},h('div',{class:'small',style:'font-weight:500;margin-bottom:4px'},name),el)};
 const PIC=[['','App icon'],['none','No picture'],['🔒','🔒'],['⏰','⏰'],['📚','📚'],['🌙','🌙'],['✋','✋'],['🙂','🙂'],['⭐','⭐']],pics=h('div',{class:'row',style:'gap:6px'}),picBtns=[];
 const own=h('input',{type:'text',maxlength:'8',placeholder:'or your own emoji',value:L.icon&&!PIC.some(function(x){return x[0]===L.icon})?L.icon:'',style:'width:150px'});
 const swb=h('div',{class:'swatches'});
 const prev=h('div',{class:'blockprev'});
 const paint=function(){
  const v=Object.assign({},who==='*'?{}:(looks['*']||{}),L),app=who==='*'?'YouTube':label(who);
  prev.textContent='';
  const look=c.appLook||readyLook('forest'),fill=v.color||lookColors(look).hero,ink=v.color?lookInk(v.color):lookColors(look).onHero;
  prev.style.background=fill;prev.style.color=ink;
  if(v.icon!=='none')prev.append(h('div',{style:'font-size:44px;line-height:1.1'},v.icon||'📱'));
  prev.append(h('div',{style:'font-size:24px;line-height:1.1;font-weight:600;letter-spacing:-.02em;margin-top:14px'},(v.title||'{app} is blocked').split('{app}').join(app)),
   h('div',{style:'margin-top:8px;opacity:.86'},text.value.trim()||(who==='*'?'':msgs['*']||'')||'Your parent closed this app. If you need it, ask them.'),h('div',{style:'flex:1;min-height:36px'}));
  const press=function(t,strong){return h('div',{class:'bp',style:strong?'background:'+ink+';color:'+fill:'background:'+lookMix(ink,fill,0.13)},t)};
  const askOk=!v.noAsk&&c.blockAppeal!==false&&(who==='*'||askNow(dv).apps.indexOf(((dv.packages||[]).find(function(x){return x.p===who})||{}).kind)<0);
  if(askOk)prev.append(press('Ask to open it',true));
  if(!v.noCode)prev.append(press('I have a code'));
  prev.append(h('div',{class:'bp'},askOk?'Close':'OK'));
  for(const x of picBtns)x[1].className='btn '+((L.icon||'')===x[0]?'':'tonal')};
 for(const x of PIC){const b=h('button',{type:'button',class:'btn tonal'},x[1]);picBtns.push([x[0],b]);b.onclick=function(){if(x[0])L.icon=x[0];else delete L.icon;own.value='';paint()};pics.append(b)}
 own.oninput=function(){const v=own.value.trim();if(v)L.icon=v;else delete L.icon;paint()};pics.append(own);
 const colBtns=[],pickCol=function(col,b){if(col)L.color=col;else delete L.color;for(const x of colBtns)x.className='';if(b)b.className='on';paint()};
 for(const col of LOOK.colors){const b=h('button',{type:'button',class:col===L.color?'on':'',title:col,style:'background:'+col});colBtns.push(b);b.onclick=function(){pickCol(col,b)};swb.append(b)}
 const anyCol=h('input',{type:'color',value:(L.color||'#0a6847').toLowerCase(),title:'Any other color'});anyCol.onchange=function(){if(/^#[0-9a-f]{6}$/i.test(anyCol.value))pickCol(anyCol.value.toUpperCase())};
 const cols=h('div',null,swb,h('div',{class:'row',style:'margin-top:10px;gap:10px'},anyCol,h('span',{class:'mute'},'Any other color'),btn('Same as LockGuard\'s look','outline',function(){pickCol('')})));
 title.oninput=function(){const v=title.value.trim();if(v)L.title=v;else delete L.title;paint()};text.oninput=paint;
 card.append(field('Headline ({app} becomes the name of the app)',title),field('Your words on the blocked screen',text),field('Picture',pics),field('Color of the page',cols),
  simpleSwitch('Show the "Ask to open it" button','They can ask you, and say why. Kinds that can’t be asked for never show it (see What they can ask for).',!L.noAsk,function(on){if(on)delete L.noAsk;else L.noAsk=true;paint()}),
  simpleSwitch('Show the "I have a code" button','They can type a code you gave them. Only shows when codes are switched on under Phone settings, Phone menu.',!L.noCode,function(on){if(on)delete L.noCode;else L.noCode=true;paint()}),prev);
 const save=async function(note){c.blockMessages=msgs;c.blockLooks=looks;try{await saveConfigFor(dv,note)}catch(e){snack(e.message,1)}render()};
 card.append(h('div',{class:'row',style:'margin-top:12px'},btn('Save','',function(){const w=text.value.trim();if(w)msgs[who]=w;else delete msgs[who];if(Object.keys(L).length)looks[who]=L;else delete looks[who];return save('Saved. '+(who==='*'?'Blocked apps show':label(who)+' shows')+' your block page '+pickup()+'.')}),
  msgs[who]||looks[who]?btn('Back to the usual','outline',function(){delete msgs[who];delete looks[who];return save('The usual block page again.')}):null));
 paint();m.append(card)}
/** Whole screens blocked with ✓ Block this screen: listed here, and removed here or on the phone. */
/** bare: without the design of the block page, which then has a page of its own. */
function renderBlockedScreens(m,dv,bare){
 if(!bare)renderBlockMessages(m,dv);
 renderScreenByName(m,dv);
 const c=dv.config,list=c.blockedScreens||[];
 const card=h('div',{class:'card'},h('h2',null,'Blocked screens ('+list.length+')'),
  h('div',{class:'mute'},'Screens you picked on the phone with “Block this screen”, or added here by name. Each one closes the moment it opens.'));
 card.append(h('div',{class:'setting',style:'margin-top:10px'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Protect the certificate pages'),
  h('div',{class:'mute small'},'LockGuard’s own Settings pages always close by themselves, so nobody can take its rights away. This switch also closes the pages that show or remove its certificate.')),
  sw(c.protectScreens!==false,async function(on){c.protectScreens=on;try{await saveConfigFor(dv,on?'The certificate pages are protected.':'The certificate pages open normally. LockGuard\'s own pages stay protected.')}catch(e){snack(e.message,1)}render()})));
 const comps=c.blockedComponents||[];
 if(!list.length&&!comps.length)card.append(h('div',{class:'mute small',style:'margin-top:8px'},'None yet.'));
 // Whole screens of apps blocked on the phone with the picker, by the name of the screen itself (package/ClassName).
 for(const comp of comps){const at=comp.indexOf('/'),pk=comp.slice(0,at),cls=comp.slice(at+1);
  const nice=cls.slice(cls.lastIndexOf('.')+1).replace(/(Activity|Fragment)$/,'').replace(/([a-z])([A-Z])/g,'$1 $2')||cls;
  card.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},nice),h('div',{class:'mute small'},appLabelOf(dv,pk)+' \u00b7 '+cls)),
   btn('Remove','outline',async function(){c.blockedComponents=comps.filter(function(x){return x!==comp});try{await saveConfigFor(dv,'Removed. The phone opens it again at its next check-in.')}catch(e){snack(e.message,1)}render()})))}
 for(const s of list){const p=s.split('\u001f');
  card.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},p.slice(1).join(' › ')),h('div',{class:'mute small'},appLabelOf(dv,p[0]))),
   btn('Remove','outline',async function(){c.blockedScreens=list.filter(function(x){return x!==s});try{await saveConfigFor(dv,'Removed. The phone opens it again at its next check-in.')}catch(e){snack(e.message,1)}render()})))}
 m.append(card)}
function renderBlockedParts(m,dv){
 const c=dv.config,list=c.blockedParts||[];
 const card=h('div',{class:'card'},h('h2',null,'Parts of apps ('+list.length+')'),
  h('div',{class:'mute'},'Close one part of an app: a button, a tab, a feed like YouTube Shorts. Pick it on the phone: Parent → Apps → Tap to block, then open the app and tap the part.'+(c.phoneDashboard?'':' The Parent tab is off on this phone: switch it on under Locks and codes, Extra protection.')));
 // Quick blocks: known parts of popular apps, found by the name of their button (English).
 const quick=[
  {key:'yt-shorts',label:'YouTube: Shorts',pkg:'com.google.android.youtube',desc:'Shorts',mode:'cover'},
  {key:'ig-reels',label:'Instagram: Reels',pkg:'com.instagram.android',desc:'Reels',mode:'cover'},
  {key:'ig-explore',label:'Instagram: Search and explore',pkg:'com.instagram.android',desc:'Search and explore',mode:'cover'},
  {key:'fb-reels',label:'Facebook: Reels',pkg:'com.facebook.katana',desc:'Reels',mode:'cover'},
  {key:'fb-video',label:'Facebook: Video',pkg:'com.facebook.katana',desc:'Video',mode:'cover'},
  {key:'maps-explore',label:'Google Maps: Explore',pkg:'com.google.android.apps.maps',desc:'Explore',mode:'cover'},
  {key:'snap-spotlight',label:'Snapchat: Spotlight',pkg:'com.snapchat.android',desc:'Spotlight',mode:'cover'}];
 const qrow=h('div',{class:'row',style:'margin-top:10px;flex-wrap:wrap'});
 for(const q of quick){const has=list.some(function(p){return p.pkg===q.pkg&&p.desc===q.desc});
  qrow.append(btn((has?'✓ ':'')+q.label,has?'outline':'tonal',async function(){
   if(has)c.blockedParts=list.filter(function(p){return !(p.pkg===q.pkg&&p.desc===q.desc)});
   else c.blockedParts=list.concat([{pkg:q.pkg,desc:q.desc,mode:q.mode,label:q.label}]);
   try{await saveConfigFor(dv,has?q.label+' allowed again.':q.label+' covered. If it still shows on the phone (another language or a new app version), use Tap to block on the phone instead.')}catch(e){snack(e.message,1)}render()}))}
 card.append(h('div',{style:'margin-top:10px;font-weight:500'},'Quick blocks'),h('div',{class:'mute small'},'One tap covers that tab in the app on this phone. They find the button by its English name; if one does not catch it, use Tap to block on the phone.'),qrow);
 if(!list.length)card.append(h('div',{class:'mute small',style:'margin-top:8px'},'Nothing picked yet.'));
 for(const p of list){
  card.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},p.label),
   h('div',{class:'mute small'},(appLabelOf(dv,p.pkg))+' · '+(p.mode==='close'?'Screen closed':'Covered')+(p.viewId?' · '+p.viewId.replace(/^.*:id\//,''):''))),
   btn(p.mode==='close'?'Cover instead':'Close screen instead','outline',async function(){p.mode=p.mode==='close'?'cover':'close';try{await saveConfigFor(dv,'Saved.')}catch(e){snack(e.message,1)}render()}),
   btn('Remove','outline',async function(){c.blockedParts=list.filter(function(x){return x.id!==p.id});try{await saveConfigFor(dv,'Removed. The phone stops blocking it at its next check-in.')}catch(e){snack(e.message,1)}render()})))}
 m.append(card)}
function appLabelOf(dv,pkg){const p=(dv.packages||[]).find(function(x){return x.p===pkg});return p?(p.l||pkg):pkg}
`;
