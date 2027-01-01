// Abe's chat. Part of the dashboard page (see ui.js, which puts the parts together). Plain page script and CSS: no imports here.
export const UI_ASSISTANT = String.raw`
/* ---------- assistant ---------- */
// Type (or say) what you want for this phone in your own words. assistantReply (src/assistant.js) works out what
// it means in the browser; this runs the result with the same calls the buttons use. Plans ("every Thursday at
// 2 PM") are kept in the phone's settings and the phone runs them itself on time.
const assistantMem={};
/** Every switch Abe can set, best match first: [setting, group, tab, when on, when off, card] (SETTINGS_SWITCHES). */
function assistantSwitches(q){
 const desc={};for(const e of SETTINGS_INDEX)desc[e[0]+"|"+e[1]+"|"+e[2]]=e[3]||"";
 const out=[];
 for(const e of SETTINGS_SWITCHES){if(e[1]!=='overview'&&!can(e[1]))continue;
  const d=desc[e[0]+"|"+e[1]+"|"+e[2]]||"";
  const sc=Math.max(fuzzyScore(q,e[0],FUZZY_SYN),e[5]?0.97*fuzzyScore(q,e[5]+' '+e[0],FUZZY_SYN):0,d?0.8*fuzzyScore(q,e[0]+' '+d,FUZZY_SYN):0);
  if(sc>=0.55)out.push({t:e[0],g:e[1],s:e[2],on:e[3],off:e[4],card:e[5]||'',sc:sc,where:searchWhere({g:e[1],s:e[2]})})}
 out.sort(function(a,b){return b.sc-a.sc||a.t.length-b.t.length});
 return out.slice(0,6)}
function assistantSettings(q){
 const seen=new Set(),out=[];
 for(const e of SETTINGS_INDEX){
  if(e[1]!=='overview'&&!can(e[1]))continue;
  if(seen.has(e[0]))continue;
  const sc=Math.max(fuzzyScore(q,e[0],FUZZY_SYN),e[3]?0.85*fuzzyScore(q,e[0]+' '+e[3],FUZZY_SYN):0);
  if(sc>=0.6){seen.add(e[0]);out.push({t:e[0],g:e[1],s:e[2],d:e[3]||'',sc:sc,where:searchWhere({g:e[1],s:e[2]})})}}
 out.sort(function(a,b){return b.sc-a.sc||a.t.length-b.t.length});
 return out.slice(0,4)}
function assistantStatus(d,q){
 const c=d.config||{},now=Date.now(),hm=function(t){return new Date(t).toLocaleString([],{weekday:'short',hour:'numeric',minute:'2-digit'})};
 if(q.kind==='store'){const u=d.info&&d.info.storeUntil;return storeOpen(d)?'The Play Store is open'+(u>0?' until '+hm(u):' until it’s closed')+'.':'The Play Store is closed now.'}
 if(q.kind==='app'){
  const a=c.apps&&c.apps[q.pkg],p=(d.packages||[]).find(function(x){return x.p===q.pkg});
  const on=p?(p.h?' On the phone it’s hidden right now.':' On the phone it’s showing right now.'):' It isn’t on the phone.';
  if(!a)return q.label+' has no rule of its own, so it follows “new apps”: '+(c.approveNew?'it waits for your OK.':c.blockUnlisted?'blocked unless you allow it.':'allowed.')+on;
  const m=a.mode==='allow'?(a.until?'allowed until '+hm(a.until):'allowed'+(a.schedule?' at set hours':'')):a.mode==='block'?'blocked':a.mode==='soft'?'blocked (shows a “not allowed” screen)':a.mode;
  return q.label+' is '+m+'.'+on}
 if(q.kind==='site'){
  const host=q.host,match=function(list){return (list||[]).some(function(x){x=String(x&&x.host||x);return host===x||host.endsWith('.'+x)})};
  const timed=(c.dnsAllowTimed||[]).find(function(x){return x.until>now&&(host===x.host||host.endsWith('.'+x.host))});
  if(timed)return host+' is allowed until '+hm(timed.until)+'.';
  if(match(c.dnsAllowlist))return host+' is on your allowed list, so it opens in every app (adult sites stay blocked by the filter).';
  if(match(c.dnsBlocklist))return host+' is on your blocked list, so it’s blocked in every app.';
  return host+' isn’t on your own lists, so the web filter decides (level: '+(c.browserFilter||'off')+'). Say “allow '+host+'” or “block '+host+'” to decide yourself.'}
 if(q.kind==='lock')return lockedNow(d)?'The phone is locked until '+hm(d.info.lock.until)+'.':'The phone isn’t locked (as of its last check-in, '+(d.lastSeen?Math.max(1,Math.round((Date.now()-d.lastSeen)/60000))+' min ago':'a while ago')+').';
 if(q.kind==='internet')return (c.internetOffUntil||0)>now?'The internet is off until '+hm(c.internetOffUntil)+'.':'The internet is on.';
 if(q.kind==='restrictions')return (c.restrictionsOffUntil||0)>now?'All restrictions are off until '+hm(c.restrictionsOffUntil)+'.':'Restrictions are on.';
 if(q.kind==='filter')return (c.pauseUntil||0)>now?'The web filter is paused until '+hm(c.pauseUntil)+'.':'The web filter is on (level: '+(c.browserFilter||'off')+').';
 return null}
/** The phone's waiting requests, oldest first, as the assistant reads them. */
function assistantRequests(d){
 const out=[];
 for(const r of d.appRequests||[])out.push({kind:r.kind,pkg:r.pkg,label:r.label+(r.kind==='fileapp'?' (not from an app store) going online':''),key:'a:'+r.key,rkey:r.key,group:r.group,at:r.at,minutes:r.minutes,note:r.note});
 for(const r of d.siteRequests||[]){let host='';try{host=new URL(r.url).hostname.replace(/^www\./,'')}catch(e){}out.push({kind:'site',host:host,url:r.url,key:'s:'+r.url,at:r.at,minutes:r.minutes,note:r.note,abe:r.abe||null})}
 return out.sort(function(a,b){return (a.at||0)-(b.at||0)})}
/** Undo: puts back only what this change touched, so anything changed by hand since then stays. */
function abeRevert(cfg,before,after){
 const obj=function(x){return !!x&&typeof x==='object'&&!Array.isArray(x)};
 for(const k of new Set([...Object.keys(before),...Object.keys(after)])){
  if(JSON.stringify(before[k])===JSON.stringify(after[k]))continue;
  if(obj(before[k])&&obj(after[k])&&obj(cfg[k]))abeRevert(cfg[k],before[k],after[k]);
  else if(before[k]===undefined)delete cfg[k];
  else cfg[k]=JSON.parse(JSON.stringify(before[k]))}}
/** Asked to block what is blocked, or to open what is open: Abe says so and changes nothing. Closed only for now (hours, a pause, waiting for an OK) is not "already blocked". */
function abeAlready(d,r,text){
 const c=d.config||{},was=[],isOpen=[],hide=/\b(?:hide|hidden|disappear)\b/i.test(text||'');
 const left=(r.actions||[]).filter(function(a){if(a.type!=='app'||a.until)return true;
  const own=(c.apps||{})[a.pkg]||{},app=(d.packages||[]).find(function(x){return x.p===a.pkg})||{},shutKind=(c.blockAppGroups||[]).indexOf(app.kind)>=0||app.kind==='gambling'&&(c.blockAppGroups||[]).indexOf('games')>=0;
  if(a.mode==='allow'){if(own.mode==='allow'&&!own.until&&!own.schedule&&!appShut(d,a.pkg)&&!pausedUntil(d,a.pkg)&&!(c.appHours||[]).some(function(g){return groupClosedNow(d,g)&&groupApps(d,g).indexOf(a.pkg)>=0})){isOpen.push(a.label||app.l||a.pkg);return false}return true}
  if(a.mode==='soft'||hide&&own.mode!=='block'||a.mode==='broken'&&own.mode==='block')return true;
  if(own.mode==='block'||own.mode==='broken'||!own.mode&&shutKind){was.push((a.label||app.l||a.pkg)+(own.mode?'':' (all '+kindName(app.kind)+' are closed)'));return false}
  return true});
 if(!was.length&&!isOpen.length)return r;
 const say=(was.length?was.join(', ')+(was.length===1?' is':' are')+' blocked already.':'')+(was.length&&isOpen.length?' ':'')+(isOpen.length?isOpen.join(', ')+(isOpen.length===1?' is':' are')+' open already.':'');
 r.say=left.length?(r.say||'')+'\n'+say:say+' Nothing changed.';r.actions=left;return r}
async function runAssistant(d,actions){
 const c=d.config;let save=false;const done=[];
 for(const a of actions||[]){
  if(a.type==='command'){await call('POST','/api/devices/'+d.id+'/command',{type:a.cmd,args:a.args||{}});done.push('sent')}
  else if(a.type==='allowPage'){
   c.sites=c.sites||{};const host=a.host||hostOfUrl(a.url);
   if(a.whole)c.sites['domain:'+host]={type:'domain',url:host,label:host,blockImages:false,installable:true};
   else c.sites['exact:'+host+':'+Date.now()]={type:'exact',url:/^https?:/.test(a.url)?a.url:'https://'+a.url,label:host,blockImages:false,installable:true};
   save=true;
   if(a.req&&a.req.url)await call('DELETE','/api/devices/'+d.id+'/site-requests?url='+encodeURIComponent(a.req.url)+'&answer=yes')}
  else if(a.type==='config'){for(const k of Object.keys(a.patch||{})){const ps=k.split('/'),v=a.patch[k];let o=c;for(let i=0;i<ps.length-1;i++){if(!o[ps[i]]||typeof o[ps[i]]!=='object')o[ps[i]]={};o=o[ps[i]]}if(v===null)delete o[ps[ps.length-1]];else o[ps[ps.length-1]]=v}save=true}
  else if(a.type==='app'){c.apps=c.apps||{};if(a.mode==='allow'&&!a.until&&(c.appPauses||{})[a.pkg])delete c.appPauses[a.pkg];c.apps[a.pkg]=a.mode==='allow'?(a.until?{mode:'allow',label:a.label,until:a.until}:{mode:'allow',label:a.label}):Object.assign({mode:a.mode==='broken'||a.mode==='soft'?a.mode:'block',label:a.label},a.mode==='broken'&&a.onTap?{onTap:a.onTap}:{});save=true}
  else if(a.type==='appLimit'){c.screenTime=c.screenTime||{};c.screenTime.appLimits=c.screenTime.appLimits||{};if(a.minutes)c.screenTime.appLimits[a.pkg]=a.minutes;else delete c.screenTime.appLimits[a.pkg];save=true}
  else if(a.type==='dailyLimit'){c.screenTime=c.screenTime||{};c.screenTime.dailyLimit=a.minutes||0;save=true}
  else if(a.type==='bedtime'){c.screenTime=c.screenTime||{};if(a.schedule)c.screenTime.bedtime=a.schedule;else delete c.screenTime.bedtime;save=true}
  else if(a.type==='appNet'){c.networkBlocklist=c.networkBlocklist||{};if(a.on)delete c.networkBlocklist[a.pkg];else c.networkBlocklist[a.pkg]={paused:false};save=true}
  else if(a.type==='noInternet'){c.networkBlocklist=c.networkBlocklist||{};c.networkBlocklist[a.pkg]={paused:false};save=true}
  else if(a.type==='site'){
   const strip=function(list){return (list||[]).filter(function(x){x=String(x&&x.host||x);return x!==a.host})};
   c.dnsBlocklist=strip(c.dnsBlocklist);c.dnsAllowlist=strip(c.dnsAllowlist);c.dnsAllowTimed=strip(c.dnsAllowTimed);
   if(a.mode==='block')c.dnsBlocklist.push(a.host);else if(a.until)c.dnsAllowTimed.push({host:a.host,until:a.until});else c.dnsAllowlist.push(a.host);
   save=true}
  else if(a.type==='siteMedia'){
   // Pictures and videos on one site: allow, filter or block each. Only that site's own entry changes; a site that
   // isn't allowed as a whole gets an entry for that one page (it never opens more than was already allowed).
   let host='';try{host=new URL(/^https?:/.test(a.url)?a.url:'https://'+a.url).hostname.replace(/^www\./,'')}catch(e){}
   c.sites=c.sites||{};let key=Object.keys(c.sites).find(function(k){const s=c.sites[k];return s&&(s.host===host||String(s.url||'').indexOf(host)>=0)&&(s.type==='domain'||s.url===a.url)});
   if(!key){const whole=(c.dnsAllowlist||[]).some(function(x){return String(x&&x.host||x)===host});key='abe-'+Date.now().toString(36);c.sites[key]=whole?{type:'domain',url:'https://'+host,label:a.label||host}:{type:'exact',url:a.url,label:a.label||host}}
   if(a.pictures)c.sites[key].pictures=a.pictures;if(a.videos)c.sites[key].videos=a.videos;save=true}
  else if(a.type==='answerRequest'){
   // The same as the buttons on the request's card: allowed (for a while: blocked again by itself after), then answered.
   const q=a.req,mins=Math.max(1,Math.ceil((a.secs||0)/60));
   if(a.answer==='yes'){
    if(q.kind==='app'&&q.group){c.appHoursMore=Object.assign({},c.appHoursMore,{[q.group]:groupMoreUntil(d,q.group,a.secs?mins:q.minutes||15)});save=true}
    else if(q.kind==='app'){c.apps=c.apps||{};c.apps[q.pkg]=a.secs?{mode:'allow',label:q.label||q.pkg,until:Date.now()+a.secs*1000}:{mode:'allow',label:q.label||q.pkg};if(!a.secs)ytLetThrough(d,q.pkg);save=true}
    else if(q.kind==='site'&&q.host){const strip=function(list){return (list||[]).filter(function(x){x=String(x&&x.host||x);return x!==q.host})};c.dnsBlocklist=strip(c.dnsBlocklist);c.dnsAllowTimed=strip(c.dnsAllowTimed);c.dnsAllowlist=strip(c.dnsAllowlist);
     if(a.secs)c.dnsAllowTimed.push({host:q.host,until:Date.now()+a.secs*1000});else c.dnsAllowlist.push(q.host);save=true}
    else if(q.kind==='store')await call('POST','/api/devices/'+d.id+'/command',{type:'openStore',args:{minutes:a.secs?mins:0}});
    else if(q.kind==='time')await call('POST','/api/devices/'+d.id+'/command',{type:'addTime',args:{minutes:mins}})}
   if(q.kind==='site')await call('DELETE','/api/devices/'+d.id+'/site-requests?url='+encodeURIComponent(q.url)+'&answer='+a.answer);
   else await call('DELETE','/api/devices/'+d.id+'/app-requests?key='+encodeURIComponent(q.rkey)+'&answer='+a.answer+(a.answer==='yes'&&a.secs&&(q.kind==='time'||q.kind==='store')?'&minutes='+mins:''))}
  else if(a.type==='hoursMore'){c.appHoursMore=Object.assign({},c.appHoursMore,{[a.id]:groupMoreUntil(d,a.id,a.minutes)});save=true}
  else if(a.type==='plan'){c.plans=(c.plans||[]).concat([a.plan]);save=true}
  else if(a.type==='removePlans'){c.plans=(c.plans||[]).filter(function(p){return a.ids.indexOf(p.id)<0});save=true}}
 if(save)await saveConfigFor(d,'Saved. The phone gets it '+pickup()+'.');
 return done.length||save}
/** Undo for what Abe sent straight to the phone. */
const ABE_OPPOSITE={addTime:'endTime',openStore:'closeStore',closeStore:'openStore',lock:'unlock',unlock:'lock'};
/** One line per change Abe made, for the "Done" box. */
function abeDescribe(a){
 const m={allow:'allowed',block:'blocked',broken:'locked',soft:'shows "not allowed, ask a parent"'};
 if(a.type==='command')return {openStore:'Play Store opened'+(a.args&&a.args.minutes?' for '+fmtMin(a.args.minutes):''),closeStore:'Play Store closed',lock:'Phone locked',unlock:'Phone unlocked',addTime:'Extra time given'+(a.args&&a.args.minutes?': '+fmtMin(a.args.minutes):''),download:'Video download started on the phone',installApp:'Installing '+(a.args&&(a.args.name||a.args.link)||'the app')+' from Google Play'+(a.args&&a.args.approve?'':' (waits for your OK)'),locate:'Asked the phone where it is',message:'Message sent: '+(a.args&&a.args.text||''),ring:'The phone rings for up to a minute',screenshot:'Asked the phone for a screenshot'}[a.cmd]||'Sent to the phone';
 if(a.type==='app')return (a.label||a.pkg)+' '+(m[a.mode]||a.mode)+(a.until?' until '+new Date(a.until).toLocaleTimeString([], {hour:'numeric',minute:'2-digit'}):'');
 if(a.type==='appNet'||a.type==='noInternet')return (a.label||a.pkg)+(a.on?': internet back on':': no internet');
 if(a.type==='appLimit')return (a.pkg)+(a.minutes?': '+fmtMin(a.minutes)+' a day':': no daily limit');
 if(a.type==='dailyLimit')return a.minutes?'Screen time: '+fmtMin(a.minutes)+' a day':'No daily screen-time limit';
 if(a.type==='bedtime')return a.schedule?'Bedtime '+a.schedule.from+' to '+a.schedule.to:'Bedtime off';
 if(a.type==='site')return (a.host||a.url||'Site')+' '+(a.allow===false||a.mode==='block'?'blocked':'allowed');
 if(a.type==='hoursMore')return a.name+': '+fmtMin(a.minutes)+' more tonight';
 if(a.type==='config'&&a.patch&&a.patch.appHours)return 'App groups: '+(a.patch.appHours.map(function(g){return g.name+', closed '+clock12(g.from)+' to '+clock12(g.to)}).join('; ')||'none');
 if(a.type==='plan')return 'Planned: '+(a.plan&&a.plan.label||'a plan');
 if(a.type==='removePlans')return 'Plan cancelled';
 if(a.type==='answerRequest')return 'Request answered: '+(a.answer==='yes'?'yes':'no');
 if(a.type==='allowPage')return a.whole?'Allowed all of '+a.host:'Allowed just this page: '+a.url;
 if(a.type==='siteMedia'){const w={allow:'shown',filter:'filtered',block:'blocked'};return (a.label||a.url)+': '+[a.pictures?'pictures '+w[a.pictures]:'',a.videos?'videos '+w[a.videos]:''].filter(Boolean).join(', ')}
 if(a.type==='config'){const k=Object.keys(a.patch||{});const p=a.patch||{};
  if('internetOffUntil' in p)return p.internetOffUntil?'Internet off until '+new Date(p.internetOffUntil).toLocaleTimeString([], {hour:'numeric',minute:'2-digit'}):'Internet back on';
  if('browserFilter' in p)return 'Web filter: '+p.browserFilter;
  if('youtubeMode' in p)return 'YouTube: '+p.youtubeMode;
  if('safeSearch' in p)return 'SafeSearch on';
  if('grayscale' in p)return p.grayscale&&p.grayscale.mode!=='off'?'Black-and-white screen on':'Colours back on';
  if('restrictionsOffUntil' in p)return 'Restrictions back on';
  if('pauseUntil' in p)return 'Filter back on';
  if('appUpdates' in p){const u=p.appUpdates||{};const n=(l)=>(l||[]).length;return 'Updates: '+(u.user==='off'?'they can’t update apps themselves':u.user==='chosen'?'only '+n(u.userApps)+' chosen app'+(n(u.userApps)===1?'':'s')+' can be updated on the phone':'they update their apps themselves')+(n(u.ask)?', '+n(u.ask)+' need your OK':'')+(n(u.never)?', '+n(u.never)+' never update':'')+(u.auto==='night'?', overnight updates on':'')+(u.abeApproves?', Abe approves safe requests':'')}
  if('store' in p){const s=p.store||{};return 'App store '+(s.on===false?'off':'on')+(s.mode==='chosen'?' (only '+(s.cats||[]).length+' kind'+((s.cats||[]).length===1?'':'s')+' of apps)':'')+(s.anyHeld?', new apps wait for your OK':'')}
  if('hideAppIcon' in p)return p.hideAppIcon?'LockGuard’s icon hidden (dial *#*#636#*#* to open it)':'LockGuard’s icon shown again';
  // Any other setting: its name on the dashboard, from the settings list Abe learned.
  const names=[];try{for(const key of k){const hit=(typeof SETTINGS_SWITCHES!=='undefined'?SETTINGS_SWITCHES:[]).find((x)=>x[3]&&Object.keys(x[3])[0]===key);names.push(hit?hit[0]+(p[key]===hit[3][key]?' on':' off'):key)}}catch(e){}
  return names.length?names.join(', '):'Settings changed'}
 return 'Done'}
// Abe AI: an optional app with a language model that runs on the parent's phone (no API key, nothing sent anywhere).
// Only inside the LockGuard app, and only when Abe's own rules weren't sure what was meant.
function abeUnsure(r){const s=(r.say||'')+' '+(r.ask&&r.ask.question||'');return /I’m not sure what|I don’t know that as|Did you mean|Is it about one of|Could you say it another way/.test(s)}
/** Where the on-phone model is: LockGuard's bridge (it asks the Abe AI app), or the Abe AI app itself. */
function abeAiBridge(){return window.LockGuardApp&&window.LockGuardApp.abeAiRewrite?window.LockGuardApp:window.AbeAiApp&&window.AbeAiApp.abeAiRewrite?window.AbeAiApp:null}
function abeAiAsk(text,apps){return new Promise(function(res){
 if(!abeAiBridge())return res(null);
 const id='a'+Date.now()+Math.random().toString(36).slice(2,6);window.__abeAiCbs=window.__abeAiCbs||{};
 window.__abeAi=window.__abeAi||function(k,j){const f=window.__abeAiCbs&&window.__abeAiCbs[k];if(f)f(j)};
 const t=setTimeout(function(){delete window.__abeAiCbs[id];res(null)},100000);
 window.__abeAiCbs[id]=function(j){clearTimeout(t);delete window.__abeAiCbs[id];res(j)};
 try{abeAiBridge().abeAiRewrite(text,apps,id)}catch(e){clearTimeout(t);res(null)}})}
function assistantCard(d){
 const mem=assistantMem[d.id]||(assistantMem[d.id]={log:[],last:null,loaded:false});
 // Its memory for this phone lives on the dashboard (what was asked, what it did), so it's there another day too.
 const keep=function(){if(mem.ready===false)return;const out=mem.log.filter(function(x){return x.text||x.ask}).slice(-120).map(function(x){return {at:x.at||Date.now(),me:!!x.me,text:x.text||(x.ask&&x.ask.question)||''}});
  call('PUT','/api/devices/'+d.id+'/assistant',{log:out}).catch(function(){})};
 const av=h('span',{class:'abeAv'});av.innerHTML=ABE_SVG;
 const card=h('div',{class:'card assistant'},h('h2',{style:'display:flex;align-items:center;gap:10px'},av,h('span',null,'Abe, your assistant'),h('span',{class:'exp'},'Experimental')),
  h('div',{class:'mute small'},'Experimental: after each answer you see exactly what it changed, with Undo. Tell it what to do on this phone, in your own words: “open the Play Store for 10 minutes and 30 seconds”, “every Thursday at 2 PM open the Play Store for an hour”, “is WhatsApp blocked?”, “what does SafeSearch mean?”. Type help for more.'));
 const log=h('div',{class:'alog'}),plansBox=h('div');
 const drawPlans=function(){
  plansBox.textContent='';const list=(d.config.plans||[]);if(!list.length)return;
  plansBox.append(h('div',{style:'font-weight:500;margin-top:10px'},'Planned for this phone ('+list.length+')'));
  for(const p of list){plansBox.append(h('div',{class:'row',style:'align-items:center;gap:8px;margin-top:4px'},h('div',{class:'grow small'},p.label||p.type),
   btn('Cancel','outline',async function(){d.config.plans=d.config.plans.filter(function(x){return x.id!==p.id});try{await saveConfigFor(d,'Cancelled. The phone gets it '+pickup()+'.')}catch(e){snack(e.message,1)}drawPlans()})))}};
 const draw=function(){drawNow();clearTimeout(mem.kt);if(mem.ready!==false)mem.kt=setTimeout(function(){keep()},600)};
 const drawNow=function(){
  log.textContent='';
  for(const x of mem.log.slice(-14)){
   const b=h('div',{class:'amsg '+(x.me?'me':'bot')});
   const icons=x.ask&&x.ask.groupList;
   // A saved chat has only the words: then the app is found by its name, so the icons are there after a reload too.
   const named=function(l){const n=l.replace(/^\d+\. /,'').replace(/ ✓.*$/,'').replace(/ \(in .*\)$/,'').trim(),a=(d.packages||[]).find(function(y){return y.l===n});return a?a.p:''};
   if(x.text&&!x.me&&/^\d+\. /m.test(x.text))for(const l of x.text.split('\n')){const m=/^(\d+)\. /.exec(l),p=m&&(icons&&icons[m[1]-1]||named(l));if(!p){b.append(h('div',null,l));continue}
    const im=h('img',{src:'/api/icon/'+p,alt:'',loading:'lazy',style:'width:24px;height:24px;border-radius:6px'});im.onerror=function(){im.style.visibility='hidden'};b.append(h('div',{style:'display:flex;align-items:center;gap:8px;margin:3px 0'},im,h('span',null,l)))}
   else if(x.text)b.append(h('div',null,x.text));
   if(x.why)b.append(h('div',{class:'mute small',style:'margin-top:4px;font-style:italic'},'How I got there: '+x.why));
   if(x.did&&x.did.length){const box=h('div',{class:'adid'},h('div',{style:'font-weight:600;margin-bottom:2px'},x.undone?'Undone':'Done'));
    for(const t of x.did)box.append(h('div',{class:'it'},h('span',{class:'ok'},x.undone?'↺':'✓'),h('span',{style:x.undone?'text-decoration:line-through;opacity:.6':''},t)));
    const ft=h('div',{class:'ft'},h('span',{class:'mute small grow'},new Date(x.at).toLocaleTimeString([], {hour:'numeric',minute:'2-digit'})));
    if(x.undo&&!x.undone)ft.append(btn('Undo','outline',async function(){try{await x.undo();x.undone=true;x.text=(x.text?x.text+'\n':'')+'Undone.'}catch(e){snack('Couldn’t undo: '+e.message,1)}draw();drawPlans();keep()}));
    else if(x.noUndo&&!x.undone)ft.append(h('span',{class:'mute small'},x.noUndo));
    box.append(ft);b.append(box)}
   if(x.links&&x.links.length){const lr=h('div',{class:'row',style:'margin-top:6px;gap:6px;flex-wrap:wrap'});for(const l of x.links)lr.append(l.href?h('a',{href:l.href,target:'_blank',rel:'noopener noreferrer',class:'btn outline',style:'text-decoration:none'},l.label):btn(l.label,'outline',function(){abeOpen=false;if(l.plan){planOpen(d,l.plan==='pick'?'pick':'see',l.plan==='pick'?'':l.plan);return}if(l.find){(l.find.kind==='music'?findOnMusic:findOnYoutube)(d,l.find.q);return}if(l.p)appSel=l.p;goTo(l.g,l.s);if(l.p)scrollToAppDetail()}));b.append(lr)}
   if(x.apps&&x.apps.length){const box=h('div',{class:'abeApps'});
    for(const a of x.apps){const row=h('div',{class:'abeApp'});
     const ic=h('img',{src:a.icon||'',alt:'',loading:'lazy'});ic.onerror=function(){ic.style.visibility='hidden'};row.append(ic);
     const meta=[a.dev,a.rating?('★ '+a.rating):'',a.age,a.downloads].filter(Boolean).join(' · ');
     row.append(h('div',{class:'abeAppT'},h('b',null,a.name||a.pkg),h('small',null,meta)));
     const go=h('div',{class:'abeAppB'});
     if(x.picked===a.pkg)go.append(h('small',null,x.pickedText||'Sent'));
     else if(a.installed)go.append(h('small',null,'Already on the phone'));
     else if(!a.free)go.append(h('small',null,'Not free'));
     else if(!x.picked){const pick=async function(approve){x.picked=a.pkg;x.pickedText='Sending…';draw();
       try{await runAssistant(d,[{type:'command',cmd:'installApp',args:{packageName:a.pkg,approve:approve}}]);
        x.pickedText=approve?'Installing, allowed':'Installing, waits for your OK'}catch(e){x.pickedText='Didn’t send: '+e.message;x.picked=null}draw()};
      go.append(btn('Install','tonal',function(){pick(true)}),btn('Wait for OK','outline',function(){pick(false)}))}
     row.append(go);box.append(row)}
    b.append(box)}
   if(x.ask){b.append(h('div',{style:x.text?'margin-top:6px;font-weight:500':'font-weight:500'},x.ask.question));
    if(!x.used&&x.ask.multi){const mu=x.ask.multi;x.picks=x.picks||{};const list=h('div',{style:'margin-top:6px;display:grid;gap:4px;max-height:260px;overflow:auto'});
     for(const o of x.ask.options){const cb=h('input',{type:'checkbox'});cb.checked=!!x.picks[o.value];cb.onchange=function(){x.picks[o.value]=cb.checked};
      const lab=h('label',{style:'display:flex;align-items:center;gap:8px;cursor:pointer'},cb);
      if(o.pkg){const im=h('img',{src:'/api/icon/'+o.pkg,alt:'',style:'width:22px;height:22px;border-radius:6px'});im.onerror=function(){im.remove()};lab.append(im)}
      lab.append(h('span',null,o.label));list.append(lab)}
     b.append(list,h('div',{class:'row',style:'margin-top:6px;gap:6px;flex-wrap:wrap'},btn(mu.done||'Done','',function(){const ch=x.ask.options.filter(function(o){return x.picks[o.value]});x.used=true;
      if(!ch.length){send(mu.none,null,mu.noneLabel||'None');return}
      send(mu.text.replace('{list}',ch.map(function(o){return o.value}).join('|')),null,(mu.done||'Done')+': '+ch.map(function(o){return o.label}).join(', '))}),mu.none!=null?btn(mu.noneLabel||'None','outline',function(){x.used=true;send(mu.none,null,mu.noneLabel||'None')}):''))}
    else if(!x.used){const row=h('div',{class:'row',style:'margin-top:6px;gap:6px;flex-wrap:wrap'});
     for(const o of x.ask.options){const ob=btn(o.label,'tonal',function(){x.used=true;if(o.go){abeOpen=false;goTo(o.go.g,o.go.s);setTimeout(function(){flashSetting(o.go.t)},400);return}send(o.text||o.label,o.reply||null,o.shown||null)});if(o.info)ob.title=o.info;
      if(o.pkg){const im=h('img',{src:'/api/icon/'+o.pkg,alt:'',style:'width:22px;height:22px;border-radius:6px;vertical-align:middle;margin-right:6px'});im.onerror=function(){im.remove()};ob.prepend(im)}row.append(ob)}
     b.append(row)}}
   log.append(b)}
  log.style.display=mem.log.length||log.closest('#abePanel')?'':'none';
  const place=function(){if(mem.atEnd===false&&typeof mem.top==='number')log.scrollTop=mem.top;else log.scrollTop=log.scrollHeight};
  place();requestAnimationFrame(place)};
 log.addEventListener('scroll',function(){mem.top=log.scrollTop;mem.atEnd=log.scrollHeight-log.scrollTop-log.clientHeight<40});
 const input=h('input',{type:'text',placeholder:'Type what you want…',style:'flex:1;min-width:0'});
 input.value=mem.draft||'';input.addEventListener('input',function(){mem.draft=input.value});
 const send=async function(text,pre,shown){
  text=String(text||'').trim();if(!text)return;input.value='';mem.draft='';mem.atEnd=true;
  if(!pre&&!shown&&!window.__sending&&await pageIsOld()){stash('abeSay',JSON.stringify([d.id,text]));location.reload();return} // answered by the newest Abe
  const history=mem.log.slice();
  mem.log.push({me:1,text:shown||text,at:Date.now()});
  let r,abeCtx=null;
  try{if(!pre)await needAbe()}catch(e){}
  try{if(!pre&&typeof assistantReply!=='function')throw new Error('no connection, try again');r=pre?JSON.parse(JSON.stringify(pre)):assistantReply(text,abeCtx={plan:d.plan||null,planList:state.plans||[],kindNames:state.appKinds||[],videoKinds:state.videoKinds||[],siteKinds:state.siteKinds||[],noAskByPlan:d.noAskByPlan||null,apps:allApps(d).map(function(a){return {p:a.p,l:a.l,c:a.c,k:a.k,s:a.s,i:a.i,kind:a.kind}}),plans:d.config.plans||[],last:mem.last,history:history,requests:assistantRequests(d),waiting:((d.applied&&d.applied.pending)||[]).map(function(p){const a=(d.packages||[]).find(function(x){return x.p===p});return {p:p,l:(a&&a.l)||p}}),abeApproved:d.abeApproved||[],deviceName:d.name||'',phone:abePhoneFacts(d),appGroups:Object.keys(state.appGroups||{}),findSettings:assistantSettings,findSwitches:assistantSwitches,config:d.config||{},catalog:{index:SETTINGS_INDEX,switches:SETTINGS_SWITCHES.filter(function(e){return e[1]==='overview'||can(e[1])}),choices:SETTINGS_CHOICES.filter(function(e){return can(e[1])}),model:ABE_MODEL},status:function(q){return assistantStatus(d,q)},agent:{build:(d.info&&d.info.versionCode)||0,latest:(latest&&latest.versionCode)||0}})}
  catch(e){r={say:'Something went wrong understanding that: '+e.message,actions:[]}}
  // Never just "I don't understand": the closest things it can do, to pick from.
  if(abeCtx&&!(r.actions||[]).length&&!(r.ask&&r.ask.options&&r.ask.options.length)&&!abeAiBridge()&&/I’m not sure what you mean|I didn’t understand|say it another way/.test(r.say||''))try{
   // First what the practised model thinks it means, then the closest things about the same apps.
   const q=abeGroups(text,abeCtx,true)||{say:'',actions:[],ask:{question:'I want to get this right. Did you mean one of these?',options:[]}},s=abeSense(text,abeCtx,ABE_SENSE).list.map(function(x){return {label:x.label,text:x.text}});
   q.ask.options=s.concat(q.ask.options.filter(function(o){return !s.some(function(x){return x.text.toLowerCase()===o.text.toLowerCase()})})).slice(0,6);if(q.ask.options.length)r=q}catch(e){}
  // Half a sentence understood is not enough to send something to the phone: first the question.
  if((r.actions||[]).length&&r.actions.every(function(a){return a.type==='command'&&a.cmd==='addTime'})&&r.ask&&r.ask.question&&!r.ask.optional){r.actions=[];r.say=(r.say||'').split('\n').filter(function(l){return l.indexOf('Gave ')!==0}).join('\n')+'\nI changed nothing yet.'}
  if(!pre)abeAlready(d,r,text);
  if(r.last)mem.last=r.last;
  const acts=r.actions||[];
  // The phone is off or out of reach: say so, and that it happens the moment it's back.
  if(acts.length&&!isOnline(d)&&!withPi(d))r.say=(r.say?r.say+'\n\n':'')+'Heads-up: '+(d.name||'the phone')+' is offline right now (last seen '+ago(d.lastSeen)+'), maybe off or without internet. This is saved and takes effect as soon as it’s back online.'+(acts.some(function(a){return a.type==='command'})?' Anything timed (like “for 30 minutes”) starts counting when the phone gets it.':'');
  // Where to see what changed: a button to the page that shows it.
  const links=[];
  {const seen={};const ap=acts.filter(function(a){return(a.type==='app'||a.type==='noInternet')&&a.pkg&&!seen[a.pkg]&&(seen[a.pkg]=1)});
  if(ap.length===1)links.push({label:'See '+(ap[0].label||'it')+' in Apps',g:'apps',p:ap[0].pkg});
  else if(ap.length>1){for(const a of ap.slice(0,4))links.push({label:'See '+(a.label||a.pkg)+' in Apps',g:'apps',p:a.pkg})}
  else if(acts.some(function(a){return a.type==='app'||a.type==='noInternet'}))links.push({label:'See it in Apps',g:'apps'})}
  if(acts.some(function(a){return a.type==='site'||a.type==='siteMedia'}))links.push({label:'See it in Browser',g:'browser'});
  if(acts.some(function(a){return a.type==='config'&&('internetOffUntil' in a.patch)}))links.push({label:'See it in Internet',g:'internet'});
  const entry={text:r.say||'',ask:r.ask||null,links:links,why:r.why||'',at:Date.now(),asked:r.asked||text,acts:acts.slice(0,6).map(function(a){return a.type}),list:r.list||null};mem.log.push(entry);draw();
  if(r.open)setTimeout(function(){abeOpen=false;goTo(r.open.g,r.open.s);window.scrollTo(0,0)},900);
  // Abe's rules weren't sure: ask Abe AI (if it's on this phone) to reword it, then Abe's own rules check the result.
  // Nothing it suggests happens until the parent taps Yes.
  if(!pre&&abeCtx&&!acts.length&&!r.lookup&&abeUnsure(r)&&abeAiBridge()){
   const keepA={text:entry.text,ask:entry.ask,why:entry.why};
   entry.text='Thinking it over…';entry.ask=null;entry.why='my rules weren’t sure, so I’m asking the AI on this phone';draw();
   const res=await abeAiAsk(text,(abeCtx.apps||[]).map(function(a){return a.l}).filter(Boolean).slice(0,150).join(', ')+(window.LockGuardApp?' ## '+((abeCtx.catalog&&abeCtx.catalog.switches)||[]).map(function(s){return s[0]}).filter(function(n){return n.length<60}).join(', '):''));
   const who=res&&res.model==='Gemini Nano'?'Gemini Nano':'Abe AI';
   const secs=res&&res.ms?' ('+(res.ms/1000).toFixed(1)+' s)':'';
   if(res&&res.text==='REFUSE'){entry.text='I can’t do that one. The filter and the phone’s protections always stay on, and codes are never shown here.';entry.ask=null;entry.why=who+' read it as touching the ground rules'+secs;draw();return}
   const outs=[];
   for(const l of String(res&&res.text||'').split('\n').map(function(s){return s.trim()}).filter(Boolean).slice(0,6)){
    try{const x=assistantReply(l,Object.assign({},abeCtx,{history:[]}));outs.push({l:l,x:x})}catch(e){}}
   const good=outs.filter(function(o){return (o.x.actions&&o.x.actions.length)||(o.x.say&&!o.x.ask&&!abeUnsure(o.x))});
   if(!good.length){Object.assign(entry,keepA);if(res&&res.error==='no-model'&&window.AbeAiApp&&!mem.abeAiHint){mem.abeAiHint=1;entry.text+=(entry.text?'\n\n':'')+'Tip: download a model (the AI model button at the top) and I’ll understand almost any wording.'}
   else if(res&&res.error==='nano-soon')entry.text+=(entry.text?'\n\n':'')+'This phone has Google’s own small AI (Gemini Nano) and is getting it ready. Ask me again in a while and I’ll understand almost any wording.';
   else if(res&&res.error==='not-installed'&&!mem.abeAiHint){mem.abeAiHint=1;entry.text+=(entry.text?'\n\n':'')+'Tip: the free Abe AI app lets me understand almost any wording. It runs on this phone only: no account, nothing sent anywhere.';entry.links=(entry.links||[]).concat([{label:'Get Abe AI',href:'https://github.com/abegumbo-ui/MDM/releases/latest/download/mdm-abe-ai.apk'}])}draw();keep();return}
   const doActs=[].concat.apply([],good.map(function(o){return o.x.actions||[]}));
   const says=good.map(function(o){return o.x.say}).filter(Boolean).join('\n\n');
   if(!doActs.length){entry.text='I took that as “'+good.map(function(o){return o.l}).join('”, “')+'”:\n\n'+says;entry.why=who+', on this phone, reworded it'+secs+', then my rules answered';draw();keep();return}
   entry.text='Did you mean:\n'+good.map(function(o){return '• '+o.l}).join('\n');
   entry.ask={question:'Do it?',options:[{label:'Yes, do it',shown:'Yes, do it',reply:{say:says||'Done.',actions:doActs}},
    {label:'No',shown:'No',reply:{say:keepA.text||'OK, nothing changed. Could you say it another way?',ask:keepA.ask,actions:[]}}]};
   entry.why='my rules weren’t sure, so '+who+', on this phone, reworded it'+secs+'; nothing changes until you tap Yes';draw();keep();return}
  // Not in Abe's notes: a short description from Wikipedia (read-only; nothing is changed by it).
  if(r.lookup){
   // A web search, done by the Raspberry Pi (Abe never sends anything about the family; it only reads results).
   entry.text='Looking that up…';entry.why='a question about something outside the phone, so I searched the web (Bing and Wikipedia) and summed up what I found, here on '+(window.LockGuardApp?'the phone':'this computer');draw();
   const tail=r.web?'':'\nTo block it: “block '+r.lookup+'”.';
   let found=false;
   try{const j=await ABE_KIT.lookup(r.webQuery||r.lookup,abeGet);
    if(j&&j.say){entry.text=j.say+tail;entry.links=(entry.links||[]).concat((j.results||[]).slice(0,3).map(function(x){return {label:x.title.slice(0,48),href:x.url}}));found=true}}catch(e){}
   if(!found)try{const j=await (await fetch('/api/abe/lookup?q='+encodeURIComponent(r.webQuery||r.lookup))).json();
    if(j&&j.say){entry.text=j.say+tail;entry.links=(entry.links||[]).concat((j.results||[]).slice(0,3).map(function(x){return {label:x.title.slice(0,48),href:x.url}}));found=true}}catch(e){}
   if(!found){
    // Not on the Raspberry Pi (or it found nothing): the encyclopedia, straight from the page.
    try{const q=encodeURIComponent(r.lookup.replace(/\s+/g,' ').trim());
     let s=await (await fetch('https://en.wikipedia.org/w/api.php?action=query&list=search&format=json&origin=*&srlimit=1&srsearch='+q+(r.web?'':'%20app'))).json();
     const title=s&&s.query&&s.query.search&&s.query.search[0]&&s.query.search[0].title;
     if(!title)throw new Error('none');
     const sum=await (await fetch('https://en.wikipedia.org/api/rest_v1/page/summary/'+encodeURIComponent(title))).json();
     entry.text=title+' (from Wikipedia): '+String(sum.extract||'').slice(0,600)+(r.web?'':'\nIt isn’t in my own notes, so check its age rating on Google Play.')+tail}
    catch(e){entry.text='I couldn’t find “'+r.lookup+'” online'+(r.web?'.':', and it isn’t in my notes. Its page on Google Play shows the age rating.')}}
   draw()}
  // "What's in that page", "approve it if it's fine": Abe reads the page here (or on the phone), says what it is, and
  // approves it only when it is clearly harmless; otherwise the parent decides with one tap.
  if(r.pageCheck){
   const pc=r.pageCheck;entry.text='Reading '+(ABE_KIT.hostOf(pc.url)||pc.url)+'…';draw();
   let res=null;try{res=await ABE_KIT.checkPage(pc.url,abeGet)}catch(e){}
   if(!res){entry.text='I couldn’t read that page.';draw();keep();return}
   const j=res.judgement,host=j.host||ABE_KIT.hostOf(pc.url);
   entry.text=res.say;entry.why=(entry.why?entry.why+'. ':'')+'Read on '+(window.LockGuardApp?'the phone':'this computer')+'; judged by the words on it'+(j.risky.length?' (worries: '+j.risky.join(', ')+')':'');
   entry.links=[{label:'Open the page',href:pc.url}];
   const whole=j.kind==='education'||j.kind==='government';
   const allowAsk={question:pc.approve?'I didn’t approve it. Your call:':'Allow it?',options:[{label:'Allow just this page',text:'allow page: '+pc.url},{label:'Allow all of '+host,text:'allow site: '+host},...(pc.req?[{label:'No, keep it blocked',text:'say no'}]:[])]};
   if(pc.approve&&j.verdict==='safe'){
    const acts=[{type:'allowPage',url:pc.url,host:host,whole:whole,req:pc.req}];
    const before=JSON.parse(JSON.stringify(d.config||{}));
    try{await runAssistant(d,acts);const after=JSON.parse(JSON.stringify(d.config||{}));entry.text+='\n\nIt’s fine, so I approved '+(whole?'all of '+host:'this page')+'.';entry.did=acts.map(abeDescribe);
     entry.undo=async function(){const cur=devices.find(function(x){return x.id===d.id})||d;abeRevert(cur.config,before,after);await saveConfigFor(cur,'Undone. The phone gets it '+pickup()+'.')}}
    catch(e){entry.text+='\nCouldn’t approve it: '+e.message}}
   else{if(pc.approve)entry.text+='\n\nSo I didn’t approve it.';if(j.verdict!=='unsafe'||!pc.approve)entry.ask=j.verdict==='unsafe'?{question:'Your call:',options:[...(pc.req?[{label:'Keep it blocked',text:'say no'}]:[]),{label:'Allow it anyway',text:'allow page: '+pc.url}]}:allowAsk;
    else entry.ask={question:'Your call:',options:[...(pc.req?[{label:'Keep it blocked',text:'say no'}]:[]),{label:'Allow it anyway',text:'allow page: '+pc.url}]}}
   draw();keep();return}
  // "Install chess": in the app, the phone searches Google Play and the matches are shown to pick from.
  if(r.storeSearch&&window.LockGuardApp&&typeof window.LockGuardApp.searchStore==='function'){
   const fallback=entry.ask;entry.ask=null;entry.text='Looking on Google Play for “'+r.storeSearch+'”…';draw();
   const cb='s'+Date.now();window.__abeStoreCb=window.__abeStoreCb||{};
   window.__abeStore=window.__abeStore||function(id,list,err){const f=window.__abeStoreCb[id];if(f){delete window.__abeStoreCb[id];f(list,err)}};
   window.__abeStoreCb[cb]=function(list,err){
    if(err||!list||!list.length){entry.text=err?'Google Play didn’t answer ('+err+'). I can still let the phone pick the best match:':'Google Play has nothing called “'+r.storeSearch+'”.';entry.ask=err?fallback:null;draw();return}
    entry.text='Here’s what Google Play has for “'+r.storeSearch+'”. Pick one:';entry.apps=list;draw()};
   window.LockGuardApp.searchStore(r.storeSearch,cb)}
  // "That isn't what I meant": undo the last change first (then do what was meant, if it was said).
  if(r.undoLast){const prev=mem.log.slice(0,-1).reverse().find(function(x){return x.did&&x.did.length&&!x.undone});
   if(prev&&prev.undo){try{await prev.undo();prev.undone=true;draw()}catch(e){entry.text='Sorry, I couldn’t undo the last change: '+e.message;draw()}}
   else entry.text=entry.text.replace('Sorry about that. I’ve undone it.',prev?'Sorry about that. That one is already on the phone, so I can’t take it back.':'Sorry about that. There was nothing left to undo.').replace('Done: I’ve undone that.',prev?'That one is already on the phone, so I can’t take it back.':'There’s nothing to undo.');draw()}
  // Undo: put this phone's settings back exactly as they were, and send the opposite of anything sent to the phone.
  const before=JSON.parse(JSON.stringify(d.config||{}));
  try{if(acts.length){d.also=[];await runAssistant(d,acts);if(d.also&&d.also.length)entry.text=(entry.text?entry.text+'\n':'')+d.also.join(' ');const after=JSON.parse(JSON.stringify(d.config||{}));drawPlans();
    entry.did=acts.map(abeDescribe);
    const cannot=acts.filter(function(a){return a.type==='answerRequest'||(a.type==='command'&&!ABE_OPPOSITE[a.cmd])});
    if(acts.some(function(a){return a.type==='command'&&a.cmd==='download'}))entry.did.push('Downloaded videos are removed under YouTube, Downloads');
    const cfgChanged=acts.some(function(a){return a.type!=='command'&&a.type!=='answerRequest'});
    if(cannot.length===acts.length)entry.noUndo='Can’t be undone (already on the phone).';
    else{entry.undo=async function(){
      if(cfgChanged){const cur=devices.find(function(x){return x.id===d.id})||d;abeRevert(cur.config,before,after);await saveConfigFor(cur,'Undone. The phone gets it '+pickup()+'.')}
      for(const a of acts)if(a.type==='command'&&ABE_OPPOSITE[a.cmd])await call('POST','/api/devices/'+d.id+'/command',{type:ABE_OPPOSITE[a.cmd],args:{}})};
     if(cannot.length)entry.noUndo='Some of it can’t be undone.'}
    draw()}}
  catch(e){entry.text=(entry.text?entry.text+'\n':'')+'Couldn’t do it: '+e.message;entry.links=[];draw()}
  keep();
  // Everything on the dashboard shows the change right away (the Apps list, the status chips...).
  if(acts.length)try{await load()}catch(e){}};
 input.onkeydown=function(e){if(e.key==='Enter'){e.preventDefault();send(input.value)}};
 const row=h('div',{class:'row',style:'gap:8px;margin-top:10px;align-items:center'},input);
 const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
 if(SR)row.append(btn('🎤 Say it','outline',function(){try{const rec=new SR();rec.lang='en-US';rec.interimResults=false;rec.onresult=function(ev){send(ev.results[0][0].transcript)};rec.onerror=function(ev){snack('Didn’t hear that ('+ev.error+').',1)};rec.start();snack('Listening…')}catch(e){snack(e.message,1)}}));
 row.append(btn('Send','',function(){send(input.value)}));
 const sayKept=function(){let k=null;try{k=JSON.parse(stash('abeSay')||'null')}catch(e){}if(k&&k[0]===d.id){stash('abeSay','');send(k[1])}};
 plansBox.className='abePlans';card.append(plansBox,log,row);draw();drawPlans();
 if(!mem.loaded){mem.loaded=true;mem.ready=false;call('GET','/api/devices/'+d.id+'/assistant').then(function(r){mem.ready=true;if(r&&Array.isArray(r.log)&&r.log.length){mem.log=r.log.concat(mem.log);draw();if(abeOpen)abeFab()}sayKept()}).catch(function(){mem.ready=true;sayKept()})}
 return card}

/** The cards of a phone's Home page (New look), in the order chosen on this device. What waits for an answer always stays on top. */
const HOME_PARTS=[['tiles','Plan, apps, websites, time'],['modes','Modes'],['now','Right now'],['quick','Quick actions'],['today','Screen time today']];
function homeArrange(){let v={};try{v=JSON.parse(localStorage.getItem('homeParts')||'{}')||{}}catch(e){}
 const all=HOME_PARTS.map(function(x){return x[0]}),order=(Array.isArray(v.order)?v.order:[]).filter(function(x){return all.indexOf(x)>=0});
 for(const x of all)if(order.indexOf(x)<0)order.push(x);
 return {order:order,off:Array.isArray(v.off)?v.off:[]}}
function arrangeHome(){
 const card=h('div',{class:'card'}),sheet=appSheet(card,function(){sheet.remove();render()});sheetTop=0;
 const put=function(a){try{localStorage.setItem('homeParts',JSON.stringify(a))}catch(e){}draw()};
 const draw=function(){const a=homeArrange();card.textContent='';card.append(h('h2',null,'Arrange this page'),h('div',{class:'mute'},'For this device. Requests and problems always stay on top.'));
  a.order.forEach(function(id,i){const move=function(by){const o=a.order.slice(),j=i+by;if(j<0||j>=o.length)return;o[i]=o[j];o[j]=id;put({order:o,off:a.off})};
   card.append(h('div',{class:'setting',style:'flex-wrap:nowrap'},h('div',{class:'grow'},HOME_PARTS.find(function(x){return x[0]===id})[1]),btn('↑','tonal',function(){move(-1)}),btn('↓','tonal',function(){move(1)}),
    sw(a.off.indexOf(id)<0,function(on){put({order:a.order,off:on?a.off.filter(function(x){return x!==id}):a.off.concat([id])})})))});
  card.append(h('div',{class:'row',style:'margin-top:12px'},btn('Done','',function(){sheet.remove();render()}),btn('Back to the usual','outline',function(){try{localStorage.removeItem('homeParts')}catch(e){}draw()})))};
 draw();document.body.append(sheet)}
function renderHomeNew(m,d){
 const sum=homeSummary(d);
 const col=h('div',{class:'homecol'});
 // 1. Things waiting for you (each card shows only when there is something).
 renderSos(col,d);renderAppRequests(col,d);siteRequestsCard(col,d);renderHealthSummary(col,d);
 if((d.messages||[]).length){
  const last=d.messages[d.messages.length-1];
  col.append(h('div',{class:'card',style:'border-color:var(--primary)'},h('h2',null,'Message from the phone'+(d.messages.length>1?' ('+d.messages.length+')':'')),h('div',null,last.msg),h('div',{class:'row',style:'margin-top:8px'},btn('Open messages','tonal',function(){goTo('overview','messages')}))))}
 // The assistant: say what you want in your own words.
 // Abe: the floating button (bottom right).
 // The main controls first: apps, websites, pictures, time.
 const parts={};parts.tiles=h('div');planHome(parts.tiles,d);if(!d.plan)parts.tiles.append(coreTiles(d));
 // 2. Modes, Right now, then the other quick buttons: in the order chosen under "Arrange this page".
 parts.modes=h('div');renderModes(parts.modes,d);parts.now=h('div');renderRightNow(parts.now,d);
 const q=h('div',{class:'card quick'});
 const queue=async function(label,type,args){await call('POST','/api/devices/'+d.id+'/command',{type:type,args:args||{}});snack(label+' queued. The phone runs it at its next check-in.');load()};
 q.append(h('h2',null,'Quick actions'));
 const qr=h('div',{class:'row',style:'margin-top:8px'});
 if(can('device'))qr.append(btn('Lock screen','tonal',async function(){
  const v=await ask('Lock this phone',[
   {key:'minutes',label:'How long',options:[['0','Just lock the screen'],['5','5 minutes'],['15','15 minutes'],['30','30 minutes'],['60','1 hour'],['120','2 hours'],['240','4 hours'],['480','8 hours']]},
   {key:'message',label:'Message shown on the phone (optional)',placeholder:'e.g. Back at 3 PM. Call me if urgent.',max:140}],'Lock',
   'A timed lock shows your message and a countdown, and nothing else opens until time is up (or you unlock it). Emergency calls stay available.');
  if(!v)return;await queue('Lock','lock',{minutes:parseInt(v.minutes,10),message:v.message})}));
 if(can('device')&&lockedNow(d))qr.append(btn('End timed lock','tonal',function(){return queue('End timed lock','unlock',{})}));
 if(can('device'))qr.append(btn('Find phone','tonal',function(){return queue('Find phone','locate',{})}));
 q.append(qr);
 // The last place the phone was found, if it has been found.
 const lastFix=(d.results||[]).slice().reverse().find(function(r){return r.type==='locate'&&r.ok});
 if(lastFix){let fix=null;try{fix=JSON.parse(lastFix.msg)}catch(e){}
  if(fix)q.append(h('div',{class:'mute small',style:'margin-top:8px'},'Last found '+ago(lastFix.at)+': ',h('a',{href:'https://maps.google.com/?q='+fix.lat+','+fix.lon,target:'_blank',rel:'noopener'},'open the map ↗')))}
 parts.quick=q;
 // 3. Today.
 const today=todayUse(d),st=(d.config||{}).screenTime||{};
 if(today){
  const limit=st.dailyLimit||0;
  const t=h('div',{class:'card'},h('h2',null,'Screen time today'),h('div',{class:'hero'},fmtMin(today.total)),h('div',{class:'mute'},limit?'of '+fmtMin(limit)+' allowed':'No daily limit set'));
  if(limit)t.append(h('div',{class:'meter'},h('i',{style:'width:'+Math.min(100,Math.round(100*today.total/limit))+'%'})));
  const top=(today.apps||[]).slice(0,3);
  if(top.length)t.append(h('div',{class:'mute small',style:'margin-top:10px'},'Most used: '+top.map(function(a){return (a.l||a.p)+' '+fmtMin(a.m)}).join(' · ')));
  parts.today=t}
 const arr=homeArrange();for(const id of arr.order)if(parts[id]&&arr.off.indexOf(id)<0)col.append(parts[id]);
 m.append(col);
 // 4. The parts, one line each.
 const list=h('div',{class:'ctls'});
 let waiting=0;
 for(const r of HOME_ROWS){
  if(CORE_ROWS.indexOf(r[0])>=0&&!d.plan)continue; // they are the big tiles at the top
  if(ROW_PERM[r[0]]&&!can(ROW_PERM[r[0]]))continue;
  let badge=0;
  if(r[0]==='status')badge=(d.messages||[]).length;
  if(r[0]==='browser')badge=(d.siteRequests||[]).length;
  if(r[0]==='safety')badge=healthProblems(d).filter(function(x){return x.level==='bad'}).length+(d.msgAlerts||[]).length;
  waiting+=badge;
  const row=h('button',{type:'button',class:'ctl'},h('span',{class:'avatar'},svgIcon(r[1],'currentColor')),h('span',{class:'grow'},h('span',{class:'ct'},r[2]),h('span',{class:'mute'},sum[r[0]]||'')),badge?h('span',{class:'badge'},String(badge)):null,h('span',{class:'mute'},'›'));
  row.onclick=function(){goTo(r[3],r[4]);window.scrollTo(0,0)};
  list.append(row)}
 const more=h('div',{class:'homemore'},h('h2',{class:'planh'},'All settings'+(waiting?' ('+waiting+' waiting)':'')),list);
 m.append(more);
 if(uiMode==='new')lastChangeLine(m,d);
 m.append(h('div',{class:'row',style:'margin-top:14px'},btn('Arrange this page','outline',arrangeHome)));
 m.append(h('div',{class:'mute small',style:'margin-top:14px'},'Want another screen? Use the switch at the top.'))}

/** One part of a phone, in the New look: a way back to Home, then the same tabs and pages as the Legacy look. */
function renderGroupNew(m,d,sec,made){
 const G=GROUPS.find(function(g){return g.key===sec});
 if(inPlan(d)){m.append(groupPage(d,sec,made));return}
 if(inSimple(d)){topicPage(m,d,sec,made);return}
 const back=h('button',{type:'button',class:'btn tonal'},'‹ Home');back.onclick=backHome;
 m.append(h('div',{class:'row',style:'margin-bottom:14px'},back,h('h1',{class:'ptitle'},sec==='overview'?'Status and activity':G.label)),groupPage(d,sec,made))}
`;
