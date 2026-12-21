// Screen time, requests, the Play Store, YouTube and YouTube Music. Part of the dashboard page (see ui.js, which puts the parts together). Plain page script and CSS: no imports here.
export const UI_TIME = String.raw`
/* ---------- Screen time: what he used, and the limits ---------- */
function buildTimeGroup(m,dv){
 const sub=getSub('time');
 if(sub==='limits'){renderTimeLimits(m,dv);renderFocusTimes(m,dv)}else if(sub==='shabbos')renderQuietMode(m,dv);else renderUsage(m,dv);
}
/** A button that, when pressed, asks for any length of time right there (minutes, hours or days) and then calls go(minutes). */
function timeBtn(label,go,max){
 const b=btn(label,'outline',function(){
  const num=h('input',{type:'number',min:'1',placeholder:'amount',style:'width:90px'}),unit=h('select',{style:'width:auto'});
  for(const u of [['1','minutes'],['60','hours'],['1440','days']])unit.append(new Option(u[1],u[0]));
  const ok=h('button',{type:'button',class:'btn'},'OK'),no=h('button',{type:'button',class:'btn outline'},'×');
  const box=h('span',{style:'display:inline-flex;gap:6px;align-items:center;flex-wrap:wrap'},num,unit,ok,no);
  b.replaceWith(box);num.focus();
  const done=async function(){const m=Math.min(Math.round(Number(num.value)*Number(unit.value)),max||43200);if(!(m>=1)){num.focus();return}ok.disabled=true;try{await go(m)}finally{if(box.isConnected)box.replaceWith(b)}};
  ok.onclick=done;no.onclick=function(){box.replaceWith(b)};
  num.onkeydown=function(e){if(e.key==='Enter')done();if(e.key==='Escape')box.replaceWith(b)}});
 return b}
/** Minutes written in a drop-down's text ("15 minutes", "1.5 hours", "A whole day", "1 week"), or null. */
function minutesOfText(s){const m=String(s).toLowerCase().match(/^(?:about |every )?(\d+(?:\.\d+)?|a|an|one)\s*(?:whole\s+)?(min|minutes?|hours?|hrs?|h|days?|weeks?)\b/);if(!m)return null;const n=/^\d/.test(m[1])?Number(m[1]):1;return Math.round(n*(/^w/.test(m[2])?10080:/^d/.test(m[2])?1440:/^h/.test(m[2])?60:1))}
/** Every drop-down whose choices are minutes ("15 minutes", "1 hour"...) also gets "Custom…": any amount, typed right there. */
function withCustomTime(sel){
 if(sel.__custom||sel.multiple)return;
 const opts=[...sel.options];let fits=0;
 for(const o of opts){if(!/^\d+$/.test(o.value)||o.value==='0')continue;const m=minutesOfText(o.text);if(m==null)return;if(m!==Number(o.value))return;fits++}
 if(fits<2)return;
 sel.__custom=true;
 const perDay=opts.some(function(o){return / a day\b/i.test(o.text)});
 sel.append(new Option('Custom…','__custom'));
 let prev=sel.value;
 sel.addEventListener('focus',function(){prev=sel.value});
 sel.addEventListener('change',function(e){
  if(sel.value!=='__custom'){prev=sel.value;return}
  e.stopImmediatePropagation();sel.value=prev;
  if(sel.nextSibling&&sel.nextSibling.__customBox)return;
  const num=h('input',{type:'number',min:'1',placeholder:'amount',style:'width:90px'}),unit=h('select',{style:'width:auto'});
  for(const u of [['1','minutes'],['60','hours'],['1440','days']])unit.append(new Option(u[1],u[0]));
  const ok=h('button',{type:'button',class:'btn tonal'},'Set');
  const box=h('span',{style:'display:inline-flex;gap:6px;align-items:center;margin:4px 0 0 6px'},num,unit,ok);box.__customBox=true;
  sel.after(box);num.focus();
  const go=function(){const m=Math.min(Math.round(Number(num.value)*Number(unit.value)),43200);if(!(m>=1)){num.focus();return}
   let o=[...sel.options].find(function(x){return x.value===String(m)});
   if(!o){o=new Option(fmtMin(m)+(perDay?' a day':''),String(m));sel.insertBefore(o,sel.lastChild)}
   sel.value=String(m);prev=sel.value;box.remove();sel.dispatchEvent(new Event('change'))};
  ok.onclick=go;num.onkeydown=function(ev){if(ev.key==='Enter')go();if(ev.key==='Escape')box.remove()}},true)}
if(typeof MutationObserver!=='undefined'&&typeof document!=='undefined'&&document.documentElement)new MutationObserver(function(list){for(const r of list)for(const n of r.addedNodes){if(n.nodeType!==1)continue;if(n.tagName==='SELECT')withCustomTime(n);else if(n.querySelectorAll)n.querySelectorAll('select').forEach(withCustomTime)}}).observe(document.documentElement,{childList:true,subtree:true});
function fmtMin(n){n=Math.max(0,Math.round(n||0));const dd=Math.floor(n/1440),hh=Math.floor((n%1440)/60),mm=n%60;if(dd)return dd+(dd===1?' day':' days')+(hh?' '+hh+' h':'')+(mm?' '+mm+' min':'');return hh?(hh+' h'+(mm?' '+mm+' min':'')):mm+' min'}
function dayName(key){const p=key.split('-');const d=new Date(+p[0],+p[1]-1,+p[2]);return d.toLocaleDateString([],{weekday:'long',month:'short',day:'numeric'})}
function usageRows(box,rows,max){
 for(const r of rows){
  const bar=h('div',{class:'bar',style:'width:'+Math.max(1,Math.round(100*r.m/(max||1)))+'%'});
  box.append(h('div',{class:'nm',title:r.title||r.name},r.name),h('div',{class:'track',title:r.name+': '+fmtMin(r.m)},bar),h('div',{class:'val'},fmtMin(r.m)+(r.extra||'')))}}
function renderUsage(m,dv){
 renderAppRequests(m,dv);
 const usage=dv.usage||{},days=Object.keys(usage).sort().reverse(),st=dv.config.screenTime||{};
 const send=function(minutes){return btn('Give '+minutes+' minutes','tonal',async function(){await call('POST','/api/devices/'+dv.id+'/command',{type:'addTime',args:{minutes:minutes}});snack('Extra time queued. It starts at the phone\'s next check-in ('+pickup()+').');load()})};
 if(!days.length){
  m.append(h('div',{class:'card'},h('h2',null,'Screen time'),h('div',{class:'mute'},'Nothing reported yet. The phone sends its screen time with each check-in once it is on a build that has this feature.')));
 }else{
  const today=usage[days[0]],limit=st.dailyLimit||0;
  const card=h('div',{class:'card'},h('h2',null,dayName(days[0])),h('div',{class:'hero'},fmtMin(today.total)),
   h('div',{class:'mute'},limit?'of '+fmtMin(limit)+' allowed today':'on screen so far. No daily limit is set.'));
  if(limit)card.append(h('div',{class:'meter',title:fmtMin(today.total)+' of '+fmtMin(limit)},h('i',{style:'width:'+Math.min(100,Math.round(100*today.total/limit))+'%'})));
  if(today.ok===false)card.append(h('div',{class:'chip warn',style:'margin-top:10px'},'The Agent cannot see app usage on this phone'),
   h('div',{class:'mute small',style:'margin-top:6px'},'On the phone open LockGuard → Administrator → Security → App access and turn on usage access. Until then limits cannot count anything.'));
  if(today.extraUntil&&today.extraUntil>Date.now())card.append(h('div',{class:'chip warn',style:'margin-top:10px'},'Extra time until '+new Date(today.extraUntil).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})));
  const apps=today.apps||[];
  if(apps.length){
   const box=h('div',{class:'usage'});
   usageRows(box,apps.map(function(a){const lim=(st.appLimits||{})[a.p];return{name:a.l||a.p,title:a.p,m:a.m,extra:lim?' of '+fmtMin(lim):''}}),apps[0].m);
   card.append(box)}
  else card.append(h('div',{class:'mute small',style:'margin-top:10px'},'No app has been used for a full minute yet today.'));
  m.append(card);
  if(days.length>1){
   const wk=h('div',{class:'card'},h('h2',null,'Earlier days'));
   const rows=days.slice(1,8).map(function(k){return{name:dayName(k),m:usage[k].total}});
   const box=h('div',{class:'usage'});usageRows(box,rows,Math.max.apply(null,rows.map(function(r){return r.m}).concat([1])));
   wk.append(box);m.append(wk)}
 }
 m.append(h('div',{class:'card'},h('h2',null,'Give extra time'),h('div',{class:'mute'},'Lifts bedtime and every time limit for that long, starting when the phone next checks in. Afterwards the limits apply again.'),
  h('div',{class:'row',style:'margin-top:8px'},send(15),send(30),send(60))))}
function renderTimeLimits(m,dv){
 const st=dv.config.screenTime=dv.config.screenTime||{dailyLimit:0,bedtime:null,appLimits:{},exempt:[]};
 st.appLimits=st.appLimits||{};st.exempt=st.exempt||[];
 const save=async function(msg){try{await saveConfigFor(dv,msg||'Saved. The phone applies it '+pickup()+'.')}catch(e){snack(e.message,1)}};
 const pick=function(value,options,onchange){const el=h('select');for(const o of options)el.append(new Option(o[1],String(o[0])));el.value=String(value);el.onchange=function(){onchange(parseInt(el.value,10))};return el};
 // daily limit
 const dl=h('div',{class:'card'},h('h2',null,'Daily limit'));
 dl.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Screen time allowed per day'),
  h('div',{class:'mute'},'When it is used up the phone shows a lock screen until midnight. Emergency calls still work, and he can ask you for more time from that screen.')),
  pick(st.dailyLimit||0,[[0,'No limit'],[30,'30 minutes'],[60,'1 hour'],[90,'1.5 hours'],[120,'2 hours'],[180,'3 hours'],[240,'4 hours'],[300,'5 hours'],[360,'6 hours'],[480,'8 hours']],function(v){st.dailyLimit=v;save().then(render)})));
 dl.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'A different limit on some days'),
  h('div',{class:'mute'},'For example more time on weekends. Choose the days below.')),
  pick(st.weekendLimit||0,[[0,'Same as every day'],[30,'30 minutes'],[60,'1 hour'],[90,'1.5 hours'],[120,'2 hours'],[180,'3 hours'],[240,'4 hours'],[300,'5 hours'],[360,'6 hours'],[480,'8 hours']],function(v){st.weekendLimit=v;save().then(render)})));
 if(st.weekendLimit){const wd=new Set(st.weekendDays||[0,6]);const row=h('div',{class:'days'});['S','M','T','W','T','F','S'].forEach(function(n,i){const b=h('button',{class:wd.has(i)?'on':''},n);b.onclick=function(){wd.has(i)?wd.delete(i):wd.add(i);st.weekendDays=[...wd].sort();save().then(render)};row.append(b)});dl.append(row)}
 m.append(dl);
 // school time
 const sch=st.schoolTime,son=!!sch;
 const sc=h('div',{class:'card'},h('h2',null,'School time'));
 sc.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Only the basics during school hours'),
  h('div',{class:'mute'},son?'From '+sch.from+' to '+sch.to+' on the days chosen below, only the phone, texts and the apps you mark as not counting (in Apps below) open.':'Off.')),
  sw(son,function(v){st.schoolTime=v?{days:[1,2,3,4,5],from:'08:00',to:'15:00'}:null;save().then(render)})));
 if(son){const sf=h('input',{type:'time',value:sch.from}),stt=h('input',{type:'time',value:sch.to});const chosenS=new Set(sch.days);const sdays=h('div',{class:'days'});
  ['S','M','T','W','T','F','S'].forEach(function(n,i){const b=h('button',{class:chosenS.has(i)?'on':''},n);b.onclick=function(){chosenS.has(i)?chosenS.delete(i):chosenS.add(i);b.className=chosenS.has(i)?'on':''};sdays.append(b)});
  sc.append(h('div',{class:'row',style:'margin-top:8px'},h('span',{class:'mute'},'From'),sf,h('span',{class:'mute'},'until'),stt),sdays,
   btn('Save school time','',function(){if(!sf.value||!stt.value||sf.value===stt.value||!chosenS.size){snack('Choose a start, an end and at least one day.',1);return}st.schoolTime={days:[...chosenS].sort(),from:sf.value,to:stt.value};save().then(render)}));
  const br=st.schoolBreak,bf=h('input',{type:'time',value:br?br.from:'12:00'}),bt=h('input',{type:'time',value:br?br.to:'12:45'});
  sc.append(h('div',{class:'setting',style:'margin-top:8px'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Break (lunch)'),h('div',{class:'mute small'},br?'The phone works normally from '+br.from+' to '+br.to+'.':'None.')),
   sw(!!br,function(v){st.schoolBreak=v?{from:'12:00',to:'12:45'}:null;save().then(render)})));
  if(br)sc.append(h('div',{class:'row'},h('span',{class:'mute'},'From'),bf,h('span',{class:'mute'},'until'),bt,btn('Save break','tonal',function(){if(!bf.value||!bt.value||bf.value>=bt.value){snack('The break has to end after it starts.',1);return}st.schoolBreak={from:bf.value,to:bt.value};save().then(render)})))}
 m.append(sc);
 // bedtime
 const bt=st.bedtime,on=!!bt;
 const bc=h('div',{class:'card'},h('h2',null,'Bedtime'));
 bc.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Lock the phone at night'),
  h('div',{class:'mute'},on?'Locked from '+bt.from+' to '+bt.to+' on the nights chosen below.':'Off. The phone can be used at any hour.')),
  sw(on,function(v){st.bedtime=v?{days:[0,1,2,3,4,5,6],from:'22:00',to:'07:00'}:null;save().then(render)})));
 if(on){
  const from=h('input',{type:'time',value:bt.from}),to=h('input',{type:'time',value:bt.to});
  const days=h('div',{class:'days'});const names=['S','M','T','W','T','F','S'],full=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
  const chosen=new Set(bt.days);
  names.forEach(function(n,i){const b=h('button',{class:chosen.has(i)?'on':'',title:full[i]+' night'},n);b.onclick=function(){chosen.has(i)?chosen.delete(i):chosen.add(i);b.className=chosen.has(i)?'on':''};days.append(b)});
  bc.append(h('div',{class:'row',style:'margin-top:8px'},h('span',{class:'mute'},'From'),from,h('span',{class:'mute'},'until'),to),
   h('div',{class:'mute small',style:'margin-top:8px'},'Nights it applies. A night belongs to the day it starts on: "S" on the left is Sunday night into Monday morning.'),days,
   btn('Save bedtime','',async function(){
    if(!from.value||!to.value||from.value===to.value){snack('Choose two different times.',1);return}
    if(!chosen.size){snack('Choose at least one night, or switch bedtime off.',1);return}
    st.bedtime={days:[...chosen].sort(),from:from.value,to:to.value};await save();render()}))}
 m.append(bc);
 // per app
 const ac=h('div',{class:'card'},h('h2',null,'Apps'),h('div',{class:'mute'},'Give one app its own daily limit: when it is used up, that app disappears until midnight. Or mark an app as not counting toward the daily limit (the phone app, maps).'));
 const apps=dv.packages.filter(function(p){return p.p!==SELF_PACKAGE&&(!p.s||st.appLimits[p.p]||st.exempt.includes(p.p))}).sort(function(a,b){return (a.l||a.p).localeCompare(b.l||b.p)});
 if(!apps.length)ac.append(h('div',{class:'mute small',style:'margin-top:8px'},'No apps reported by the phone yet.'));
 for(const a of apps){
  const cb=h('input',{type:'checkbox'});cb.checked=st.exempt.includes(a.p);
  cb.onchange=function(){const set=new Set(st.exempt);cb.checked?set.add(a.p):set.delete(a.p);st.exempt=[...set];save()};
  ac.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},a.l||a.p),h('label',{class:'row small mute',style:'margin-top:2px;cursor:pointer'},cb,'Does not count toward the daily limit')),
   pick(st.appLimits[a.p]||0,[[0,'No limit'],[15,'15 min a day'],[30,'30 min a day'],[45,'45 min a day'],[60,'1 hour a day'],[90,'1.5 hours a day'],[120,'2 hours a day'],[180,'3 hours a day']],function(v){if(v)st.appLimits[a.p]=v;else delete st.appLimits[a.p];save()})))}
 m.append(ac);
 renderSiteLimits(m,dv,st,function(msg){return save(msg).then(render)});
 renderSharedTime(m,dv);
 renderDayLimits(m,dv);
 renderChores(m,dv);
 m.append(h('div',{class:'card'},h('h2',null,'Good to know'),h('div',{class:'mute'},'Time is counted on the phone itself, so limits keep working with no internet. The count needs Android\'s "usage access" for the Agent: it asks for it by itself, and the Usage tab tells you if a phone refused. A lock you send yourself from Security always wins over these.')))}

/** "YouTube for 2 hours EVERY day": a daily time allowance per site. It starts again each morning; it is not 2 hours from when it was approved. */
function renderSiteLimits(m,dv,st,save){
 st.siteLimits=st.siteLimits||{};
 const used={};
 const today=Object.keys(dv.usage||{}).sort().pop();
 for(const s of ((dv.usage||{})[today]||{}).sites||[])used[s.h]=s.m;
 const card=h('div',{class:'card'},h('h2',null,'Time on a site, every day'),
  h('div',{class:'mute'},'Give a site an allowance that starts again every morning: for example YouTube for 2 hours every day (not 2 hours from when you approved it). When it is used up a full screen says "Your time is up", with a button to ask you for more, until midnight. Counted on the phone while the site is on screen in our YouTube icon, our Browser, Chrome, Samsung Internet, Firefox, Edge, Brave and Opera.'));
 const times=[[15,'15 minutes'],[30,'30 minutes'],[45,'45 minutes'],[60,'1 hour'],[90,'1.5 hours'],[120,'2 hours'],[180,'3 hours'],[240,'4 hours']];
 const words=function(mins){const t=times.find(function(x){return x[0]===mins});return t?t[1]:mins+' minutes'};
 // YouTube, everywhere: one allowance shared by the YouTube app, Morphe/ReVanced YouTube, our YouTube icon, our Browser and every browser above.
 const yt=h('select');yt.append(new Option('No limit','0'));for(const t of times)yt.append(new Option(t[1]+' a day',String(t[0])));
 if(st.siteLimits['youtube.com']&&!times.some(function(t){return t[0]===st.siteLimits['youtube.com']}))yt.append(new Option(words(st.siteLimits['youtube.com'])+' a day',String(st.siteLimits['youtube.com'])));
 yt.value=String(st.siteLimits['youtube.com']||0);
 yt.onchange=function(){const v=parseInt(yt.value,10);if(v)st.siteLimits['youtube.com']=v;else delete st.siteLimits['youtube.com'];save(v?'Saved. YouTube has '+words(v)+' a day, everywhere on the phone.':'Removed. YouTube has no daily limit now.')};
 const ytUsed=used['youtube.com'];
 card.append(h('div',{class:'setting',style:'margin-top:10px'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'YouTube, everywhere'),
  h('div',{class:'mute small'},'One shared allowance for the YouTube app, Morphe YouTube, our YouTube icon, our Browser and every browser on youtube.com.'+(ytUsed!=null&&st.siteLimits['youtube.com']?' Used today: '+words(ytUsed)+(ytUsed>=st.siteLimits['youtube.com']?' · time is up':''):''))),yt));
 const hosts=Object.keys(st.siteLimits).filter(function(x){return x!=='youtube.com'}).sort();
 if(!hosts.length)card.append(h('div',{class:'mute small',style:'margin-top:8px'},'No site has an allowance yet.'));
 for(const host of hosts){
  const sel=h('select');for(const t of times)sel.append(new Option(t[1]+' a day',String(t[0])));
  if(!times.some(function(t){return t[0]===st.siteLimits[host]}))sel.append(new Option(words(st.siteLimits[host])+' a day',String(st.siteLimits[host])));
  sel.value=String(st.siteLimits[host]);
  sel.onchange=function(){st.siteLimits[host]=parseInt(sel.value,10);save('Saved. The phone applies it '+pickup()+'.')};
  const u=used[host];
  card.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},host),
   h('div',{class:'mute small'},u==null?'Not used yet today, or the phone has not reported yet.':'Used today: '+words(u).replace(/^0 minutes$/,'0 minutes')+(u>=st.siteLimits[host]?' · time is up':''))),
   sel,btn('Remove','outline',function(){delete st.siteLimits[host];save('Removed. That site has no daily allowance now.')})));
 }
 const inp=h('input',{type:'text',placeholder:'youtube.com  or  music.youtube.com',style:'width:100%;margin-top:10px'});
 const amount=h('select');for(const t of times)amount.append(new Option(t[1]+' a day',String(t[0])));amount.value='120';
 card.append(inp,h('div',{class:'row',style:'margin-top:8px'},amount,btn('Add','',async function(){
  const host=inp.value.trim().toLowerCase().replace(/^[a-z]+:\/\//,'').replace(/^www\./,'').replace(/[\/?#:].*$/,'');
  if(!/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(host)){snack('Type a site name like youtube.com.',1);return}
  st.siteLimits[host]=parseInt(amount.value,10);inp.value='';await save('Saved. '+host+' has '+words(st.siteLimits[host])+' every day.')})));
 card.append(h('div',{class:'mute small',style:'margin-top:8px'},'YouTube Music is its own site: a limit on youtube.com does not count it, so give music.youtube.com its own. Extra time you give from the dashboard (or "turn off all restrictions") lifts the limit while it lasts.'));
 m.append(card)}

/** "Turn the web filter off completely": no VPN and no page checking on this phone, only the app controls. For a phone with no
 * browser and a few approved apps, where the filter only costs speed and battery. */
function renderNetworkFilterOff(m,dv){
 // Network, all in one place: the VPN, the proxy, and what runs on them, each its own switch with what the phone says is running.
 const c=dv.config,i=dv.info||{},vpnOn=c.networkFilterOff!==true,proxyOn=c.tlsInspectionOff!==true;
 const state=function(want,running){return running===undefined?'':want?(running?' · running now':' · not running yet'):(running?' · still running (goes off at the next check-in)':' · off now')};
 const save=async function(msg){try{await saveConfigFor(dv,msg)}catch(e){snack(e.message,1)}render()};
 const row=function(title,text,on,fn,disabled){const s=sw(on,fn);if(disabled){const inp=s.querySelector&&s.querySelector('input');if(inp)inp.disabled=true;s.style.opacity='.5'}
  return h('div',{class:'setting',style:disabled?'opacity:.6':''},h('div',{class:'grow'},h('div',{style:'font-weight:500'},title),h('div',{class:'mute small'},text)),s)};
 const card=h('div',{class:'card'},h('h2',null,'Network'),
  h('div',{class:'mute'},'Everything that sits between this phone and the internet, in one place. A phone with no browser and only apps you approved does not need any of it: turn the VPN and the proxy off and apps run at full speed. App blocking, approvals, time limits and every other control keep working either way.'));
 card.append(row('VPN (website filter)','Blocks bad sites by name for every app, and runs Safe Search, ad blocking, "internet off" and internet per app.'+state(vpnOn,i.filterRunning),vpnOn,function(on){
  if(!on&&!confirm('Turn the VPN off on this phone? No website will be blocked by name, and Safe Search, ad blocking, "internet off" and internet per app stop working until you turn it back on.')){render();return}
  c.networkFilterOff=!on;save(on?'Saved. The VPN comes back '+pickup()+'.':'Saved. The VPN goes off '+pickup()+'.')}));
 card.append(row('Proxy (page checking)','Looks inside pages in browsers (Restricted YouTube, pictures, words), with a certificate made on this phone. Only browsers go through it. Off removes the certificate.'+state(proxyOn,i.proxyRunning),proxyOn,function(on){
  c.tlsInspection=on;c.tlsInspectionOff=!on;save(on?'Saved. The proxy turns on '+pickup()+'.':'Saved. The proxy goes off and its certificate is removed '+pickup()+'.')}));
 card.append(row('Safe Search','Forces Safe Search on Google, Bing and YouTube.'+(vpnOn?'':' Needs the VPN.'),!!c.safeSearch,function(on){c.safeSearch=on;save('Saved.')},!vpnOn));
 card.append(row('Block ads','Blocks ad sites for every app.'+(vpnOn?'':' Needs the VPN.'),!!c.blockAds,function(on){c.blockAds=on;save('Saved.')},!vpnOn));
 m.append(card)}

/* ---------- Browser group: everything about what this phone can open on the web, in one place ---------- */
function buildBrowserGroup(m,dv){
 const sub=getSub('browser');
 if(sub==='summary')renderBrowserSummary(m,dv);
 else if(sub==='youtube')renderYoutube(m,dv);
 else if(sub==='access'){
  if(dv.isBrowser||dv.isWindows){renderSafeSearch(m,dv);renderWebAccess(m,dv);renderFilterSchedule(m,dv);renderSearchPictures(m,dv);renderNoPictureSites(m,dv);renderBlockAds(m,dv);renderAdsCovered(m,dv);renderImageSearch(m,dv);renderBlockedWords(m,dv)}
  else{renderNetworkFilterOff(m,dv);renderWebProtection(m,dv)}}
 else if(sub==='history')renderSitesVisited(m,dv);
 else if(sub==='sites')renderSites(m,dv,'sites');
 else if(sub==='apps'){renderInAppBrowsers(m,dv);renderSites(m,dv,'apps')}
 else if(sub==='inspect')renderInspection(m,dv);
 else if(sub==='advanced'){renderInAppBrowsers(m,dv);renderSites(m,dv,'apps');renderInspection(m,dv)}
}
/** One page for web protection on a phone: what is closed (the same in every browser), safe browsing, and the rarely used extras folded away. */
function renderWebProtection(m,dv){
 if(uiMode!=='new'){essWebLevel(m,dv);essSafeBrowsing(m,dv)}
 const more=h('details',{class:'more',open:(uiMode==='new'||open['wp-more'])?'':null});
 more.ontoggle=function(){open['wp-more']=more.open};
 more.append(h('summary',null,'More: filter schedule, pictures, ads on chosen sites, blocked words'));
 renderFilterSchedule(more,dv);renderSearchPictures(more,dv);renderNoPictureSites(more,dv);renderAdsCovered(more,dv);renderBlockedWords(more,dv);
 m.append(more)}
function ytModeOf(dv){const y=dv.config.youtubeMode||'auto';if(y==='channels'||y==='restricted'||y==='open'||y==='blocked')return y;const f=dv.config.browserFilter||'off';return f==='custom'?'open':f==='moderate'?'restricted':'channels'}
/** A plain-English picture of this phone's browsing, with a button to the tab that changes each line. */
function renderBrowserSummary(m,dv){
 const c=dv.config,level=c.browserFilter||'off',sites=Object.values(c.sites||{});
 const nCh=sites.filter(function(x){return x.type==='youtube'}).length,nSites=sites.length-nCh,nReq=(dv.siteRequests||[]).length;
 const card=h('div',{class:'card'},h('h2',null,'What this phone can open'),h('div',{class:'mute'},'A summary of the settings on the other tabs. Each line has a button to change it.'));
 const line=function(title,text,chipText,chipCls,sub){
  const go=h('button',{class:'btn outline'},'Change');go.onclick=function(){goTo('browser',sub)};
  card.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},title,' ',chipText?h('span',{class:'chip '+(chipCls||'')},chipText):null),h('div',{class:'mute'},text)),go))};
 line('Filter level',level==='off'?'Nothing opens in our browsers unless it is on the allowed list.':level==='custom'?('The whole web is open. Closed: '+((c.filterKinds||['adult']).join(', ')||'nothing')+'.'):level==='moderate'?'The web is open, except adult, gambling, drugs, scam and piracy sites.':'The web is open, except adult, gambling, drugs, scam, piracy and social media sites.',
  level==='off'?'Approved sites only':level==='custom'?'Open':level==='moderate'?'Moderate':'Strict',level==='off'?'ok':'warn','access');
 line('YouTube',ytModeOf(dv)==='open'?'YouTube opens as normal.':ytModeOf(dv)==='blocked'?'YouTube does not open.':ytModeOf(dv)==='restricted'?'He can search YouTube and watch. No home feed, Shorts, trending, suggestions or comments.':'Only the channels and videos on the allowed list open. No YouTube home page or search.',
  ytModeOf(dv)==='open'?'Open':ytModeOf(dv)==='blocked'?'Off':ytModeOf(dv)==='restricted'?'Restricted':'Allowed channels only','','access');
 line('Allowed sites',nSites+(nSites===1?' site':' sites')+' and '+nCh+(nCh===1?' YouTube channel':' YouTube channels')+' are always allowed.'+(nReq?' '+nReq+(nReq===1?' request is':' requests are')+' waiting for you.':''),
  nReq?nReq+' waiting':'',nReq?'warn':'','sites');
 line('Safe search',(c.safeSearch?'SafeSearch is forced on Google, Bing and DuckDuckGo in every browser and app.':'Not forced in Chrome and other browsers. Our own browser always forces it on Google.')+(c.youtubeDns&&c.youtubeDns!=='off'?' YouTube Restricted Mode ('+c.youtubeDns+') is forced everywhere, the YouTube app included.':''),
  c.safeSearch?'Forced':'Not forced',c.safeSearch?'ok':'','access');
 line('Pictures',c.blockImages?(c.tlsInspection?'Hidden on web pages in our browsers, in Chrome, and in other browsers.':'Hidden in our own browsers and in Chrome. Other browsers (Firefox, Samsung Internet...) still show them unless Inspection is on.'):'Shown as normal.',
  c.blockImages?'Hidden':'Shown','','access');
 line('Chrome and other browsers',level==='off'?'Approved sites only, the same in every browser: Chrome, Samsung Internet, Firefox, Edge and our own Browser all open only the approved sites.':'Filtered by site name through the Agent\'s site filter, with the same categories as above.',
  level==='off'?'Not filtered':'Filtered','','apps');
 line('Inspection (certificate)',c.tlsInspection?'On: the Agent can look inside pages in Chrome and other browsers, so Restricted YouTube applies there too.':'Off. Our own browsers do not need it. Only needed to apply page-level rules (Restricted YouTube) inside Chrome.',
  c.tlsInspection?'On':'Off',c.tlsInspection?'warn':'','inspect');
 m.append(card);
 const ev=(dv.events||[]).filter(function(e){return /filter|Browser|inspection|certificate|site/i.test(e.m||'')}).slice(-8).reverse();
 const log=h('div',{class:'card'},h('h2',null,'What the phone reported'),h('div',{class:'mute'},'The latest browser and filter lines from the phone\'s own log. Nothing here until a phone has checked in with these features.'));
 if(!ev.length)log.append(h('div',{class:'mute small',style:'margin-top:8px'},'Nothing yet.'));
 for(const e of ev)log.append(h('div',{class:'act'},e.m+' · '+ago(e.at)));
 m.append(log)}

/* ---------- requests from the phone's own menu: the Play Store, or one blocked app ---------- */
/** A request's buttons: the likely answer first, "Say no" beside it, and the other choices behind "More". */
function tidyRequest(row){
 const all=[...row.children];if(all.length<4)return;
 const no=all[all.length-1],rest=all.slice(1,-1),box=h('div',{class:'row',style:'display:none;flex:1 1 100%;margin-top:4px'});
 for(const b of rest){b.className='btn tonal';box.append(b)}
 const more=h('button',{type:'button',class:'btn outline'},'More');
 more.onclick=function(){const open=box.style.display==='none';box.style.display=open?'':'none';more.textContent=open?'Less':'More'};
 row.append(no,more,box)}
function renderAppRequests(m,dv){
 const reqs=dv.appRequests||[];if(!reqs.length)return;
 const rc=h('div',{class:'card',style:'border-color:var(--primary)'},h('h2',null,'Requests from the phone ('+reqs.length+')'),h('div',{class:'mute'},'Asked for from the phone\'s own menu.'));
 for(const r of reqs){
  const dismiss=async function(ans){await call('DELETE','/api/devices/'+dv.id+'/app-requests?key='+encodeURIComponent(r.key)+(ans==='yes'||ans==='no'?'&answer='+ans:''));load()};
  const row=h('div',{class:'row',style:'margin-top:8px'});
  if(r.kind==='time'){
   const more=function(minutes){return btn('Give '+minutes+' minutes','',async function(){await call('POST','/api/devices/'+dv.id+'/command',{type:'addTime',args:{minutes:minutes}});snack('He gets '+minutes+' more minutes from the phone\'s next check-in.');await dismiss('yes')})};
   row.append(more(15),more(30),more(60));
  }else if(r.kind==='selfinstall'){
   row.append(btn('Let it update itself','',async function(){const s=new Set(dv.config.selfUpdateApps||[]);s.add(r.pkg);dv.config.selfUpdateApps=[...s];
    await saveConfigFor(dv,r.label+' may update itself. Ask them to press its Update button again in a minute (Android asks them to confirm).');await dismiss()}));
  }else if(r.kind==='install'){
   row.append(btn('Approve: install it','',async function(){await call('POST','/api/devices/'+dv.id+'/command',{type:'installHeld',args:{id:r.pkg}});snack('Approved. The phone installs it '+pickupNext()+'.');await dismiss()}),
    btn('Say no','outline',async function(){await call('POST','/api/devices/'+dv.id+'/command',{type:'dropHeld',args:{id:r.pkg}});snack('Refused. The file is deleted from the phone.');await dismiss()}));
  }else if(r.kind==='storeapp'){
   const allow=function(install){return btn(install?'Allow and install it now':'Allow it',install?'':'tonal',async function(){const st=Object.assign({on:true,mode:'all',cats:['DATING'],maxAge:13,allowApps:[],blockApps:[],ask:false},dv.config.store||{});st.allowApps=[...new Set([...(st.allowApps||[]),r.pkg])];dv.config.store=st;
    await saveConfigFor(dv,(r.label||r.pkg)+' is allowed in the store.');if(install){await call('POST','/api/devices/'+dv.id+'/command',{type:'updateApp',args:{packageName:r.pkg}});snack('Allowed. The phone installs it '+pickupNext()+'.')}await dismiss('yes')})};
   row.append(allow(true),allow(false));
  }else if(r.kind==='chore'){
   row.append(btn('Approve: give '+fmtMin(r.minutes||0),'',async function(){await call('POST','/api/devices/'+dv.id+'/command',{type:'addTime',args:{minutes:r.minutes||0}});snack('Approved. '+fmtMin(r.minutes||0)+' extra from the phone\'s next check-in.');await dismiss()}));
  }else if(r.kind==='store'){
   const open=function(label,minutes){return btn(label,'',async function(){await call('POST','/api/devices/'+dv.id+'/command',{type:'openStore',args:{minutes:minutes}});snack('The Play Store opens at the phone\'s next check-in.');await dismiss('yes')})};
   // Asked to update one app: the phone can update just that app itself, without opening the Play Store at all.
   if(r.pkg)row.append(btn('Update '+(r.label||r.pkg)+' for them','',async function(){await call('POST','/api/devices/'+dv.id+'/command',{type:'updateApp',args:{packageName:r.pkg}});snack('The phone updates '+(r.label||r.pkg)+' at its next check-in.');await dismiss('yes')}));
   // From the Updates screen: let them update this app themselves from now on.
   if(r.pkg&&r.update)row.append(btn('Always let them update it','tonal',async function(){const au=Object.assign({user:'all',userApps:[],never:[],auto:'off'},dv.config.appUpdates||{});if(au.user!=='all'){au.user='chosen';au.userApps=[...new Set([...(au.userApps||[]),r.pkg])]}au.never=(au.never||[]).filter(function(p){return p!==r.pkg});dv.config.appUpdates=au;
    await saveConfigFor(dv,(r.label||r.pkg)+' can be updated on the phone from now on.');await call('POST','/api/devices/'+dv.id+'/command',{type:'updateApp',args:{packageName:r.pkg}});await dismiss('yes')}));
   row.append(open('Open for 1 hour',60),open('Open for 15 minutes',15),timeBtn('Open for…',async function(m){await call('POST','/api/devices/'+dv.id+'/command',{type:'openStore',args:{minutes:m}});snack('The Play Store opens for '+fmtMin(m)+' at the phone\'s next check-in.');await dismiss('yes')}),open('Open until I close it',0));
  }else{
   // Always, or for a while: after the time is up the phone blocks it again by itself (appsUntil).
   const allowApp=function(label,minutes){return btn(label,minutes?'tonal':'',async function(){
    dv.config.apps[r.pkg]=minutes?{mode:'allow',label:r.label||r.pkg,until:Date.now()+minutes*60000}:{mode:'allow',label:r.label||r.pkg};
    await saveConfigFor(dv,'Allowed'+(minutes?' for '+fmtMin(minutes):'')+'. It appears on the phone '+pickup()+'.');await dismiss('yes')})};
   if(r.minutes>0)row.append(allowApp('Allow for '+fmtMin(r.minutes)+' (what they asked)',r.minutes));
   row.append(allowApp('Allow always',0));
   if(r.minutes!==60)row.append(allowApp('Allow for 1 hour',60));
   row.append(timeBtn('Allow for…',async function(m){dv.config.apps[r.pkg]={mode:'allow',label:r.label||r.pkg,until:Date.now()+m*60000};await saveConfigFor(dv,'Allowed for '+fmtMin(m)+'. It appears on the phone '+pickup()+'.');await dismiss('yes')}));
  }
  row.append(btn(r.kind==='app'||r.kind==='store'||r.kind==='time'||r.kind==='storeapp'?'Say no':'Dismiss','outline',function(){return dismiss(r.kind==='app'||r.kind==='store'||r.kind==='time'||r.kind==='storeapp'?'no':undefined)}));
  tidyRequest(row);
  rc.append(h('div',{class:'app'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},r.kind==='time'?'More screen time':r.kind==='install'?'Wants to install: '+r.label:r.kind==='storeapp'?'Wants from the app store: '+r.label:r.kind==='selfinstall'?r.label+' tried to install by itself (refused)':r.kind==='chore'?'Did a chore: '+r.label+' (+'+fmtMin(r.minutes||0)+')':r.kind==='store'?(r.label?'Play Store, to update '+r.label+(r.minutes>0?' (asks for '+fmtMin(r.minutes)+')':''):'Open the Google Play Store'):'App: '+(r.label||r.pkg)+(r.minutes>0?' (asks for '+fmtMin(r.minutes)+')':'')),
   h('div',{class:'mute small'},(r.kind==='app'||r.kind==='storeapp'?r.pkg+' · ':'')+ago(r.at)),row)))}
 m.append(rc)}

/* ---------- whole groups of apps, one switch each ---------- */
function renderAppGroups(m,dv){
 const groups=state.appGroups||{};if(!Object.keys(groups).length)return;
 const card=h('div',{class:'card'},h('h2',null,'App groups'),h('div',{class:'mute'},'Block a whole kind of app with one switch. An app you set to Allow below stays allowed, so you can block the group and still leave one in.'));
 for(const g in groups){
  const on=(dv.config.blockAppGroups||[]).includes(g);
  const here=dv.packages.filter(function(p){return groups[g].packages.includes(p.p)||(groups[g].categories||[]).includes(p.c)}).map(function(p){return p.l||p.p});
  card.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Block '+groups[g].label.toLowerCase()),
   h('div',{class:'mute'},(here.length?'On this phone: '+here.join(', ')+'.':'None of them are installed on this phone right now. If one is installed later, it is blocked.')+((groups[g].categories||[]).length?' Also catches any app that tells Android it is one of these.':''))),
   sw(on,async function(v){
    const set=new Set(dv.config.blockAppGroups||[]);v?set.add(g):set.delete(g);dv.config.blockAppGroups=[...set];
    try{await saveConfigFor(dv,v?'Blocked. Applies '+pickup()+'.':'No longer blocked as a group.')}catch(e){snack(e.message,1)}render()})))}
 card.append(h('div',{class:'mute small',style:'margin-top:8px'},'Messaging apps such as WhatsApp are in none of these groups. Games and video apps are recognised by the kind of app they tell Android they are, plus a list of well-known names; other groups go by the list only.'));
 m.append(card)}

/* ---------- the Play Store: blocked or not, open for a while, codes ---------- */
function renderStore(m,dv){
 const PKG='com.android.vending',blocked=(dv.config.apps[PKG]||{}).mode==='block',open=storeOpen(dv);
 const card=h('div',{class:'card'},h('div',{class:'row'},h('h2',{class:'grow'},'Google Play Store'),h('span',{class:'chip '+(open?'warn':blocked?'ok':'')},open?'Open right now':blocked?'Blocked':'Not blocked')),
  h('div',{class:'mute'},'Keep the Play Store closed, and open it only when you choose: for a set time from here, when he asks from the phone, or with a one-time code you give him.'));
 card.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Keep the Play Store closed'),
  h('div',{class:'mute'},'Hides the Play Store on this phone. App updates you send from here still work.')),
  sw(blocked,async function(v){
   if(v)dv.config.apps[PKG]={mode:'block',label:'Google Play Store'};else delete dv.config.apps[PKG];
   try{await saveConfigFor(dv,v?'The Play Store closes '+pickup()+'.':'The Play Store is no longer blocked.')}catch(e){snack(e.message,1)}render()})));
 const send=function(label,type,args){return btn(label,'tonal',async function(){await call('POST','/api/devices/'+dv.id+'/command',{type:type,args:args||{}});snack(label+' queued. The phone does it '+pickupNext()+'.');load()})};
 card.append(h('div',{style:'font-weight:500;margin-top:12px'},'Open it for a while'),
  h('div',{class:'row',style:'margin-top:8px'},send('15 minutes','openStore',{minutes:15}),send('1 hour','openStore',{minutes:60}),send('2 hours','openStore',{minutes:120}),timeBtn('Other time…',async function(m){await call('POST','/api/devices/'+dv.id+'/command',{type:'openStore',args:{minutes:m}});snack('Play Store opens for '+fmtMin(m)+'. The phone does it '+pickupNext()+'.');load()}),send('Until I close it','openStore',{minutes:0}),send('Close now','closeStore')));
 const out=h('div',{style:'margin-top:10px'});
 const mins=h('select',null,new Option('15 minutes','15'),new Option('30 minutes','30'),new Option('1 hour','60'),new Option('2 hours','120'));mins.value='60';
 card.append(h('div',{style:'font-weight:500;margin-top:12px'},'One-time code'),h('div',{class:'mute'},'He taps "Open Google Play Store" on the phone and types it. Works once, on this phone only, within the next hour.'),
  h('div',{class:'row',style:'margin-top:8px'},mins,btn('Get a code','',async function(){
   const r=await call('POST','/api/codes',{type:'playstore',deviceId:dv.id,minutes:parseInt(mins.value,10)});
   out.textContent='';out.append(h('div',{class:'code'},r.code),h('div',{class:'mute small'},'Opens the Play Store for '+r.minutes+' minutes.'))})),out);
 card.append(h('div',{class:'mute small',style:'margin-top:10px'},'While it is open, the phone also lifts "block installing apps" if you had that on, and puts it back afterwards. With "approve new apps" on, anything he installs stays hidden until you approve it.'));
 m.append(card)}

/* ---------- which buttons the person sees on the phone's own menu ---------- */
function renderUserMenu(m,dv){
 const labels=state.userMenu||{};
 const card=h('div',{class:'card'},h('h2',null,'Phone menu'),h('div',{class:'mute'},'The buttons on the phone\'s own "User" screen (open the LockGuard app, then User). Switch off anything he should not see.'));
 for(const k in labels){
  const on=k==='help'||k==='codes'?!!(dv.config.userMenu&&dv.config.userMenu[k]===true):!dv.config.userMenu||dv.config.userMenu[k]!==false;
  card.append(h('div',{class:'setting'},h('div',{class:'grow'},labels[k]),sw(on,async function(v){
   dv.config.userMenu=dv.config.userMenu||{};dv.config.userMenu[k]=v;
   try{await saveConfigFor(dv,'Saved. The phone\'s menu changes '+pickup()+'.')}catch(e){snack(e.message,1)}})))}
 card.append(h('div',{class:'mute small',style:'margin-top:8px'},'"Refresh" always shows. Requests he sends arrive on this phone\'s Overview and, if alerts are set up, on your own phone.'));
 m.append(card)}

/** Optional: the phone gets its own certificate and a local proxy, so browsers' secure pages can be filtered by their content. */
function renderInspection(m,dv){
 if(dv.isBrowser){m.append(h('div',{class:'card'},h('div',{class:'mute'},'This only applies to phones managed by the Agent app.')));return}
 const on=dv.config.tlsInspectionOff!==true;
 const card=h('div',{class:'card'},h('div',{class:'row'},h('h2',{class:'grow'},'Browser inspection (advanced)'),h('span',{class:'chip '+(on?'warn':'')},on?'On':'Off')),
  h('div',{class:'mute'},'Lets this phone filter what is on a web page, not just which site it is, in Chrome and other browsers (not only our own). Today that means Restricted YouTube everywhere: set it under Browser → Filter level, and it then also applies in Chrome.'));
 const row=h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Look inside browsers\' secure pages on this phone'),
  h('div',{class:'mute'},'On by default, so the filter can always look inside browsers\' secure pages (what it does with them is set under Filter level). The Agent gives this phone its own certificate and runs a small filter inside the Agent. While it is on the child cannot remove the certificate (Android then also stops them changing their own screen lock: set it from Security → Screen lock). Android shows a "network may be monitored" notice; apps cannot hide it.')),
  sw(on,async function(v){
   if(v&&!confirm('Turn on browser inspection for this phone?\n\n• The Agent installs a certificate of its own, made on this phone. Its key cannot be copied off the phone.\n• While on, the filter can see everything in browsers on this phone, including passwords typed on web pages, except sites on the skip list below.\n• Some sites and apps may stop working or show certificate warnings. Apps other than browsers are mostly not affected.\n• Turning it off removes the certificate again.\n\nThis is untested on real phones so far: try it on one phone first.')){render();return}
   dv.config.tlsInspection=v;dv.config.tlsInspectionOff=!v;
   try{await saveConfigFor(dv,v?'Saved. The Agent turns it on at its next check-in.':'Saved. The Agent turns it off and removes the certificate at its next check-in.')}catch(e){snack(e.message,1)}
   render()}));
 card.append(row);
 card.append(h('div',{class:'setting',style:'margin-top:10px'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Do not look inside Google (stops "are you a robot?")'),
  h('div',{class:'mute small'},'Through the filter Google can think the phone is a robot and keep asking. With this on, Google (search, Gmail, Drive) is left alone. SafeSearch is still forced and a bad search is still caught on the phone\'s screen. Switch it off if you need the Images tab blocked in Chrome.')),
  sw(dv.config.inspectSkipGoogle!==false,async function(v){dv.config.inspectSkipGoogle=v;try{await saveConfigFor(dv,v?'Google is left alone.':'Google is looked inside again.')}catch(e){snack(e.message,1)}render()})));
 const ta=h('textarea',{rows:4,style:'width:100%;margin-top:8px',placeholder:'one site per line, e.g. mybank.com'});
 ta.value=(dv.config.inspectBypass||[]).join('\n');
 card.append(h('div',{style:'font-weight:500;margin-top:12px'},'Never look inside these sites'),
  h('div',{class:'mute'},'Banks, payment sites and anything that stops working when inspected. Common bank and payment sites (Chase, Bank of America, Wells Fargo, PayPal, Venmo, Zelle, IRS and others) are already skipped; add more here.'),ta,
  h('div',{style:'margin-top:8px'},btn('Save list','tonal',async function(){
   dv.config.inspectBypass=ta.value.split(/\s+/).map(function(x){return x.trim().toLowerCase()}).filter(Boolean);
   await saveConfigFor(dv,'Saved. The Agent picks it up at its next check-in.');render()})));
 card.append(h('div',{class:'mute small',style:'margin-top:10px'},'Needs the phone to be managed by the Agent (device owner). Check Activity → Phone log for "Browser inspection turned on". If browsing ever fails on the phone, turn this off.'));
 m.append(card)}
/** What can be chosen for the pictures and, separately, the videos of one allowed site. Filter = checked on the phone before it shows, skin covered. */
/** In plain words, how much of the web an allowed site opens. */
function siteScopeText(s){return s.type==='youtube'?'Only this channel\'s videos':s.type==='domain'?'This whole site and all its sub-sites':'Only this one page (nothing else on the site)'}
const SITE_PICTURE_CHOICES=[['','Normal (the phone\'s general setting)'],['allow','Show as they are'],['nudity','Filter nudity only'],['filter','Filter nudity and skin'],['block','Hide']];
const SITE_VIDEO_CHOICES=[['','Normal (the phone\'s general setting)'],['allow','Allow as they are'],['nudity','Filter nudity only'],['filter','Filter nudity and skin'],['block','Block']];
const SITE_FILTER_HELP='Filter nudity only: each picture or video is checked on the phone and only what may show nudity is covered. Filter nudity and skin: that, and every patch of skin is covered too. A video that cannot be checked is covered. Hide and Block show nothing. Pictures and videos are chosen separately.';
function renderSitesEditor(m,dv){
 const top=h('div',{class:'card'},h('h2',null,'Allowed sites'),
  h('div',{class:'mute'},'This device\'s own list — other phones and browsers are unaffected. Anything not here shows a "Request access" prompt instead. A domain covers its subpages and subdomains; an exact page covers only that one link.'));
 const url=h('input',{type:'text',placeholder:'Site or link, e.g. khanacademy.org or https://example.com/page',class:'grow'});
 const type=h('select',null,new Option('Whole site and all its sub-sites','domain'),new Option('Only this one page','exact'));
 top.append(h('div',{class:'row',style:'margin-top:8px'},url,type,btn('Add','tonal',async function(){
  const link=url.value.trim();if(!link)return;
  const channel=ytChannelOf(link);
  if(channel){await addSite(dv,{type:'youtube',url:'https://www.youtube.com/'+channel,id:channel,label:'YouTube channel '+channel});url.value='';return}
  if(isYoutubeUrl(link)&&type.value==='domain'&&!confirm('This would allow ALL of YouTube, including its home page, search and every video. To allow only one channel, paste the channel\'s @handle link instead; to allow one video, paste the video link and choose "Exact page only". Allow all of YouTube anyway?'))return;
  await addSite(dv,{type:type.value,url:link,label:hostOfUrl(link)});url.value=''})),allowForPicker());
 top.append(h('div',{class:'mute small',style:'margin-top:8px'},'YouTube: paste a channel link like youtube.com/@channelname to allow that channel\'s videos only, or a video link (with "Exact page only") to allow just that video. Anything else on YouTube stays blocked.'));
 m.append(top);

 const list=h('div',{class:'card'});
 const sites=dv.config.sites||{};
 const keys=Object.keys(sites);
 if(!keys.length)list.append(h('div',{class:'mute'},'No sites allowed yet. Add one above, or approve a request.'));
 for(const key of keys){
  const s=sites[key];
  const row=h('div',{class:'app'});
  row.append(h('div',{class:'grow'},h('div',{style:'font-weight:500'},s.label||s.url),
   h('div',{class:'mute small',style:'word-break:break-all'},s.url),
   h('div',null,h('span',{class:'chip ok'},siteScopeText(s)),
    s.until?h('span',{class:'chip warn'},'Allowed '+untilText(s.until)):h('span',{class:'chip'},'Allowed until you remove it'),
    s.installable===false?h('span',{class:'chip'},'no home-screen shortcut'):null)));
  const col=h('div',{style:'display:flex;flex-direction:column;gap:6px;align-items:flex-end'});
  if(s.type!=='youtube'){
   // One box for each choice, right here on the site: choosing "Allow" clears "Block" and the other way round.
   const media=function(field,label,opts){
    const cur=s[field]||(field==='pictures'&&s.blockImages?'block':'');
    const sel=h('select',null);
    opts.forEach(function(o){const op=new Option(o[1],o[0]);if(o[0]===cur)op.selected=true;sel.append(op)});
    sel.value=cur;
    sel.onchange=async function(){s[field]=sel.value;if(field==='pictures')s.blockImages=sel.value==='block';
     try{await saveConfigFor(dv,'Saved.')}catch(e){snack(e.message,1)}render()};
    return h('div',{style:'display:flex;flex-direction:column;align-items:flex-end;gap:2px'},h('span',{class:'mute small'},label),sel)};
   col.append(media('pictures','Pictures on this site',SITE_PICTURE_CHOICES),media('videos','Videos on this site',SITE_VIDEO_CHOICES),
    h('div',{class:'mute small',style:'max-width:260px;text-align:right'},SITE_FILTER_HELP))}
  if(s.type!=='youtube')col.append(h('label',{class:'row small'},h('input',{type:'checkbox',checked:s.installable===false?false:true,onchange:async function(e){s.installable=e.target.checked;await saveConfigFor(dv,'Saved.')}}),'Allow home-screen shortcut'));
  col.append(btn('Remove','danger',async function(){if(!confirm('Remove '+(s.label||s.url)+' from the allowlist?'))return;delete dv.config.sites[key];await saveConfigFor(dv,'Removed.')}));
  row.append(col);list.append(row)}
 m.append(list);
}
function renderSites(m,dv,part){
 if(part==='sites'){renderSitesPart(m,dv);return}
 m.append(h('div',{class:'card'},h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Browser add-on'),
  h('div',{class:'mute'},'A lighter Browser built right into the agent app, its own icon, nothing extra installed. Opens only the sites on this same allowlist. The separate standalone Browser app below is untouched either way.')),
  sw(dv.config.browserAddonEnabled,async function(on){dv.config.browserAddonEnabled=on;try{await saveConfigFor(dv,on?'Browser add-on on. Its icon is on the phone now.':'Browser add-on off.')}catch(e){snack(e.message,1)}}))));
 m.append(h('div',{class:'card'},h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Make this the only browser'),
  h('div',{class:'mute'},'Chrome, Samsung Internet and any other browser are taken off the phone (hidden, nothing to open), so every web link opens our Browser instead — the one that only opens sites from the list below. Switch this off and they come back. Nothing else to do.')),
  sw(dv.config.restrictBrowsing,async function(on){dv.config.restrictBrowsing=on;try{await saveConfigFor(dv,on?'This is now the only browser. Phones apply it '+pickup()+'.':'Chrome and other browsers can be used again.')}catch(e){snack(e.message,1)}}))));
 if(part==='apps'){renderChromeLock(m,dv);return}
 renderSitesPart(m,dv);
}
/** A one-time code that opens one blocked website for a while, typed in "I have a code" on the phone's blocked page. */
function renderSiteCode(m,dv){
 if(dv.isBrowser||dv.isWindows)return;
 const out=h('div',{style:'margin-top:10px'});
 const mins=h('select',null,...[['15','15 minutes'],['30','30 minutes'],['60','1 hour'],['120','2 hours'],['240','4 hours'],['1440','A whole day']].map(function(o){return h('option',{value:o[0],selected:o[0]==='60'},o[1])}));
 m.append(h('div',{class:'card'},h('h2',null,'Website code'),
  h('div',{class:'mute'},'Make a code that opens one blocked website for a while. On the phone they tap "I have a code" on the blocked page (or Ask → I have a code → Open a website) and type it. Works once, only on this phone, for one hour after you make it. Adult sites never open with a code.'),
  h('div',{class:'row',style:'margin-top:8px;align-items:center;gap:8px'},h('span',null,'Open for'),mins,
   btn('Make a website code','',async function(){
    try{const r=await call('POST','/api/codes',{type:'freebrowse',deviceId:dv.id,minutes:parseInt(mins.value,10)});
     out.textContent='';out.append(h('div',{class:'code'},r.code),h('div',{class:'mute small'},'Opens one site for '+mins.options[mins.selectedIndex].text+'. Good for one hour, one use.'))}catch(e){snack(e.message,1)}})),out))}
function renderSitesPart(m,dv){
 renderAbeApproved(m,dv);renderRequestsCard(m,(dv.siteRequests||[]).map(function(r){return{path:'/api/devices/'+dv.id+'/site-requests',deviceName:dv.name,url:r.url,at:r.at,note:r.note,minutes:r.minutes,abe:r.abe}}),dv);
 renderSiteCode(m,dv);
 renderCloneCard(m,dv);
 renderSitesEditor(m,dv);
}
/** Which YouTube do they use? The real app as it is, the real app with Restricted Mode, or our own icon. One choice for YouTube and one for YouTube Music.
 *  It only sets settings that already exist: the real app allowed or blocked (Apps), whether the phone's filter skips it (Internet for apps), Restricted Mode (Browser and web), and our icon. */
const YT_APPS={yt:{pkg:'com.google.android.youtube',label:'YouTube',addon:'youtubeAddon'},music:{pkg:'com.google.android.apps.youtube.music',label:'YouTube Music',addon:'youtubeMusicAddon'}};
/** 'free' (real app, no filter), 'filtered' (real app, Restricted Mode), 'ours' (real app off, our icon on) or 'off' (both off). */
function ytWhich(c,k){
 const a=YT_APPS[k],ap=(c.apps||{})[a.pkg];
 if(ap&&ap.mode==='block')return c[a.addon]===true?'ours':'off';
 const skipped=(c.filterSkipApps||[]).indexOf(a.pkg)>=0;
 return !skipped&&(c.youtubeDns||'off')!=='off'?'filtered':'free'}
function ytWhichShort(c,k){return {free:'regular',filtered:'regular, filtered',ours:'ours',off:'off'}[ytWhich(c,k)]}
/** Changes the settings in c (the caller saves). Restricted Mode is never turned down from here, because it is one setting for the whole phone. */
/** Every YouTube (or YouTube Music) app on the phone: the official one and modded ones like YouTube Morphe or ReVanced. */
function ytPkgs(dv,k){
 const a=YT_APPS[k],out=[a.pkg];
 for(const p of (dv&&dv.packages)||[]){const s=(p.p+' '+(p.l||'')).toLowerCase();
  if(p.p===a.pkg||p.p==='com.familymdm.agent'||!/youtube/.test(s))continue;
  if((k==='music')!==/music/.test(s))continue;
  if(/kids/.test(s)&&k==='yt')continue;
  out.push(p.p)}
 return out}
function setYtWhich(c,k,v,pkgs){
 const a=YT_APPS[k];
 c.apps=c.apps||{};
 const skip=new Set(c.filterSkipApps||[]),nb=Object.assign({},c.networkBlocklist||{});
 for(const pkg of pkgs||[a.pkg]){
  const old=(c.apps||{})[pkg]||{},label=old.label||(pkg===a.pkg?a.label:pkg);
  if(v==='ours'){c.apps[pkg]={mode:'block',label:label};skip.delete(pkg)}
  else{
   c.apps[pkg]=Object.assign({mode:'allow',label:label},old.schedule?{schedule:old.schedule}:{});
   delete nb[pkg];
   if(v==='free')skip.add(pkg);else skip.delete(pkg)}}
 if(v==='ours')c[a.addon]=true;
 else{c[a.addon]=false;if(v!=='free'&&(c.youtubeDns||'off')==='off')c.youtubeDns='moderate';
  // "YouTube only in the apps I allow" stays on; the regular apps chosen here are added to that list.
  if(c.youtubeOnlyApps&&c.youtubeOnlyApps.on)c.youtubeOnlyApps={on:true,allow:[...new Set((c.youtubeOnlyApps.allow||[]).concat(pkgs||[a.pkg]))]}}
 c.filterSkipApps=[...skip];c.networkBlocklist=nb}
function ytWhichCard(m,dv,k){
 if(dv.isBrowser||dv.isWindows)return;
 const c=dv.config,a=YT_APPS[k],cur=ytWhich(c,k),L=a.label;
 const save=async function(msg){try{await saveConfigFor(dv,msg)}catch(e){snack(e.message,1)}render()};
 const card=h('div',{class:'card'},h('h2',null,'Which '+L+' do they use?'));
 card.append(choiceList([
  ['free','Regular '+L+', no filter','The real '+L+' app as it is. Nothing is filtered or limited for it.'],
  ['filtered','Regular '+L+', filtered','The real '+L+' app, with YouTube\'s Restricted Mode turned on for the phone. YouTube itself hides what it thinks is unsuitable; it is not perfect.'],
  ['ours','Our '+L,'The real app is switched off. They use our '+L+' icon instead: '+(k==='yt'?'only the channels and videos you allow':'only the songs you approve')+', or whatever you choose below.']],cur==='off'?'':cur,function(v){
  setYtWhich(c,k,v,ytPkgs(dv,k));
  // Our YouTube chosen: nothing else on the phone may reach YouTube either (the other kind, if it's the regular app and allowed, still can).
  if(v==='ours'){const other=ytPkgs(dv,k==='yt'?'music':'yt').filter(function(p){const m=((c.apps||{})[p]||{}).mode;return m!=='block'&&(p===YT_APPS[k==='yt'?'music':'yt'].pkg||(dv.packages||[]).some(function(x){return x.p===p}))});
   const own=new Set(ytPkgs(dv,k));c.youtubeOnlyApps={on:true,allow:[...new Set(((c.youtubeOnlyApps||{}).allow||[]).filter(function(p){return !own.has(p)}).concat(other))]}}
  save(v==='ours'?'Our '+L+' icon goes on the phone and the real app is switched off, at its next check-in.':v==='filtered'?'The real '+L+' is on, with Restricted Mode. Phones apply it '+pickup()+'.':'The real '+L+' is on, with no filter. Phones apply it '+pickup()+'.')}));
 if(cur==='off')card.append(h('div',{class:'mute',style:'margin-top:8px'},'Right now the real '+L+' and our icon are both off, so they cannot use '+L+'. Pick one above.'));
 const mods=ytPkgs(dv,k).filter(function(p){return p!==a.pkg});
 if(mods.length){const lab=function(p){return ((dv.packages||[]).find(function(x){return x.p===p})||{}).l||p};
  card.append(h('div',{class:'mute small',style:'margin-top:8px'},'Other '+L+' apps on this phone, set the same way by the choice above: '+mods.map(function(p){return lab(p)+' ('+(((c.apps||{})[p]||{}).mode==='block'?'blocked':'allowed')+')'}).join(', ')+'.'))}
 if(k==='yt'){
  // YouTube only in the apps the parent allows: everything else (modded YouTube apps, other players) can't reach YouTube.
  const yo=c.youtubeOnlyApps||{on:false,allow:[]},allow=yo.allow||[];
  const lab=function(p){return ((dv.packages||[]).find(function(x){return x.p===p})||{}).l||((c.apps||{})[p]||{}).label||p};
  const box=h('div',{style:'margin-top:12px;border-top:1px solid var(--line,rgba(127,127,127,.25));padding-top:10px'});
  box.append(simpleSwitch('YouTube only works in the apps I allow','Every other app can’t reach YouTube at all: modded YouTube apps (Morphe, ReVanced), other video players, apps with YouTube inside. Our YouTube and YouTube Music (in LockGuard) always work. Needs the website filter on the phone.',yo.on===true,function(on){c.youtubeOnlyApps={on:on,allow:allow};save(on?'YouTube now works only in the apps you allow. Phones apply it '+pickup()+'.':'Any app can reach YouTube again (the choices above still apply).')}));
  if(yo.on){
   box.append(h('div',{class:'small',style:'margin-top:6px;font-weight:500'},'Allowed: '+(['Our YouTube (LockGuard)'].concat(allow.map(lab)).join(', '))));
   for(const p of allow)box.append(h('div',{class:'row',style:'margin-top:4px;gap:8px;align-items:center'},h('div',{class:'grow small'},lab(p)),btn('Remove','outline',function(){c.youtubeOnlyApps={on:true,allow:allow.filter(function(x){return x!==p})};save(lab(p)+' can’t reach YouTube any more.')})));
   const pick=h('select',{style:'flex:1;min-width:0'},h('option',{value:''},'Add an app…'));
   const cands=((dv.packages||[]).filter(function(x){return !x.s&&x.p!=='com.familymdm.agent'&&allow.indexOf(x.p)<0})).sort(function(x,y){const yx=/youtube/i.test(x.p+x.l)?0:1,yy=/youtube/i.test(y.p+y.l)?0:1;return yx-yy||String(x.l).localeCompare(String(y.l))});
   for(const x of cands)pick.append(h('option',{value:x.p},x.l||x.p));
   pick.onchange=function(){if(!pick.value)return;c.youtubeOnlyApps={on:true,allow:allow.concat(pick.value)};save(lab(pick.value)+' can reach YouTube.')};
   box.append(h('div',{class:'row',style:'margin-top:6px'},pick))}
  card.append(box)}
 if((cur==='free'||cur==='filtered')&&c[a.addon]===true)card.append(h('div',{class:'mute small',style:'margin-top:8px'},'Our '+L+' icon is also on the phone. Choosing one above turns the other off.'));
 if(cur==='filtered'){
  const rm=c.youtubeDns==='strict'?'strict':'moderate';
  const seg=h('div',{class:'choice'});
  for(const o of [['moderate','Moderate'],['strict','Strict']]){const b=h('button',{type:'button',class:rm===o[0]?'on':''},o[1]);b.onclick=function(){c.youtubeDns=o[0];save('Restricted Mode: '+o[1]+'.')};seg.append(b)}
  card.append(h('div',{class:'mute small',style:'margin-top:10px'},'How strict Restricted Mode is. It is one setting for the whole phone, so it also applies to Chrome and to the other YouTube app. Strict refuses the most videos.'),seg)}
 if(cur==='free'&&(c.youtubeDns||'off')!=='off')card.append(h('div',{class:'mute small',style:'margin-top:8px'},'Restricted Mode is on for the rest of the phone. This app is exempt from it.'));
 card.append(h('div',{class:'mute small',style:'margin-top:8px'},'The real '+L+' app has to be on the phone for the first two to work.'+(k==='music'?' How well YouTube Music follows Restricted Mode is up to Google; our YouTube Music with approved songs is the strict choice.':'')));
 m.append(card)}
/** YouTube: one choice for how it works, and the channels and videos that are allowed. */
const YT_CHOICES=[
 ['auto','Follow the web level','Moderate: restricted YouTube. Strict or Approved sites only: only the channels and videos below. Open: YouTube as it is.'],
 ['open','Open','YouTube as it is, with no limits from here.'],
 ['restricted','Restricted','Search and watch. No home feed, no Shorts, no suggestions or comments. YouTube\'s own filtering is not perfect.'],
 ['channels','Only what I allow','Only the channels and videos listed below. Everything else on YouTube is blocked.'],
 ['blocked','Off','YouTube does not open at all.']];
function renderYoutube(m,dv){
 const c=dv.config,cur=c.youtubeMode||'auto';
 const save=async function(msg){try{await saveConfigFor(dv,msg)}catch(e){snack(e.message,1)}render()};
 ytRequestsCard(m,dv,false,true);
 ytWhichCard(m,dv,'yt');
 const card=h('div',{class:'card'},h('h2',null,dv.isBrowser?'YouTube':'How our YouTube works'));
 const seg=h('div',{class:'seg'});
 for(const [v,label] of YT_CHOICES){const x=h('button',{class:v===cur?'on':''},label);x.onclick=function(){c.youtubeMode=v;save('YouTube: '+label+'.')};seg.append(x)}
 card.append(seg,h('div',{class:'mute',style:'margin-top:10px'},(YT_CHOICES.find(function(x){return x[0]===cur})||YT_CHOICES[0])[2]));
 card.append(h('div',{class:'mute small',style:'margin-top:8px'},dv.isBrowser?'In this Browser.':'In our Browser and our YouTube icon, and in Chrome, Samsung Internet and Edge when Inspection is on. Which YouTube they use (the real app or ours) is chosen in the card above.'));
 m.append(card);
 m.append(h('div',{class:'card'},h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Let them search YouTube and ask for videos'),
  h('div',{class:'mute'},'With "Only what I allow": YouTube search works. Videos that are not allowed show only their title, no picture, with an "Ask for access" button that sends you a request. Off: search is blocked.')),
  sw(!c.youtubeSearchOff,function(on){c.youtubeSearchOff=!on;save(on?'They can search YouTube and ask for videos.':'YouTube search is blocked.')})),
  c.youtubeSearchOff?null:(function(){const seg=h('div',{class:'choice'});
   for(const [v,l] of YT_SEARCH_PICS){const b=h('button',{type:'button',class:(c.youtubeSearchPictures||'hide')===v?'on':''},l);
    b.onclick=function(){c.youtubeSearchPictures=v;save(YT_SEARCH_PICS_SAVED[v])};seg.append(b)}
   return h('div',null,h('div',{class:'mute small',style:'margin-top:10px'},'Pictures (thumbnails) of the videos in search results that are not allowed yet:'),seg,
    h('div',{class:'mute small',style:'margin-top:6px'},'"Show them as they are" is plain YouTube search: every result shows its normal picture and title. A video that is not allowed still cannot be played; it has an "Ask for access" button.'))})()));
 if(!dv.isWindows&&!dv.isBrowser)m.append(h('div',{class:'card'},h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Let them download videos'),
  h('div',{class:'mute'},'A Download button on every YouTube video (in the Browser and the YouTube icon). The video is saved on the phone with yt-dlp, listed under "Downloaded" on YouTube\'s home page, and plays with no internet. Only YouTube videos; only while YouTube is not Off.')),
  sw(c.downloadsOff!==true,function(on){c.downloadsOff=!on;if(!on)offerDeleteDownloads(dv);save(on?'They can download videos.':'Downloads are off.')}))));
 renderDownloadedCard(m,dv,false);
 if(!dv.isWindows)m.append(h('div',{class:'card'},h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Allow signing in to YouTube'),
  h('div',{class:'mute'},'Off by default: the Sign in button leads to "This part of YouTube is not allowed". Turn it on only when the child may sign in with their account (in our Browser and the YouTube icon).')),
  sw(c.youtubeSignIn===true,function(on){c.youtubeSignIn=on;save(on?'Signing in to YouTube is allowed.':'Signing in to YouTube is not allowed.')}))));
 if(!dv.isBrowser&&!dv.isWindows)m.append(h('div',{class:'card'},h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'YouTube app on the phone'),
  h('div',{class:'mute'},'A YouTube icon on the phone, built into the LockGuard app, so YouTube works even when browsers are blocked. It follows everything on this page: the choice above, your channels and videos, ad blocking and picture covering. When YouTube is Off it shows your message below.')),
  sw(c.youtubeAddon,function(on){c.youtubeAddon=on;save(on?'The YouTube icon appears on the phone at its next check-in.':'The YouTube icon is removed at the next check-in.')}))));
 const msg=h('input',{type:'text',class:'grow',maxlength:'200',placeholder:'Sorry, YouTube is not available right now. Ask your administrator to open it.',value:c.youtubeOffMessage||''});
 m.append(h('div',{class:'card'},h('h2',null,'When YouTube is off'),h('div',{class:'mute'},'What the child sees instead of YouTube. Leave empty for the standard message.'),
  h('div',{class:'row',style:'margin-top:8px'},msg,btn('Save','tonal',function(){c.youtubeOffMessage=msg.value.trim();save('Saved.')}))));
 renderYoutubeSearch(m,dv);
 const sites=c.sites||{},keys=Object.keys(sites).filter(function(k){const s=sites[k];return s.type==='youtube'||(isYoutubeUrl(s.url||'')&&!isMusicUrl(s.url||''))});
 const lc=h('div',{class:'card'},h('h2',null,'Allowed channels and videos ('+keys.length+')'));
 lc.append(h('div',{class:'mute'},'Paste a channel link (youtube.com/@name), type @name, or paste a video link. Used when YouTube is on "Only what I allow" (or follows the level on Strict or Approved sites only).'));
 const inp=h('input',{type:'text',placeholder:'youtube.com/@channel, @channel or a video link',class:'grow'});
 const add=async function(){let v=inp.value.trim();if(!v)return;if(/^@[A-Za-z0-9._-]{3,30}$/.test(v))v='https://www.youtube.com/'+v;
  const ch=ytChannelOf(v);
  if(ch){await addSite(dv,{type:'youtube',url:'https://www.youtube.com/'+ch,id:ch,label:'YouTube channel '+ch});return}
  if(isYoutubeUrl(v)&&/[?&]v=|youtu\.be\//.test(v)){await addSite(dv,{type:'exact',url:v.includes('://')?v:'https://'+v,label:'YouTube video'});return}
  snack('That is not a YouTube channel or video link.',1)};
 lc.append(h('div',{class:'row',style:'margin-top:8px'},inp,btn('Add','tonal',add)),allowForPicker());
 for(const k of keys){const s=sites[k];
  lc.append(h('div',{class:'row',style:'margin:8px 0'},s.thumb?h('img',{src:s.thumb,alt:'',loading:'lazy',style:s.type==='youtube'?'width:40px;height:40px;border-radius:50%;object-fit:cover':'width:72px;height:40px;border-radius:6px;object-fit:cover'}):null,
   h('div',{class:'grow'},h('div',{style:'font-weight:500'},s.type==='youtube'?((s.label||'').replace(/^YouTube channel /,'')||s.id):(s.label&&s.label!=='YouTube video'?s.label:'Video')),h('div',{class:'mute small',style:'word-break:break-all'},(s.type==='youtube'?s.id:s.url)+(s.until?' · '+untilText(s.until):''))),
   btn('Remove','outline',async function(){delete c.sites[k];await save('Removed.')})))}
 if(!keys.length)lc.append(h('div',{class:'mute small',style:'margin-top:8px'},'None yet.'));
 m.append(lc)}
/** YouTube Music: approve songs, whole artists and albums; see what the phone asked for; whether song pictures show. */
let musicResults=null,musicQuery='',musicMode='songs',musicPanel=null;
function musicUrlFor(id){return 'https://music.youtube.com/watch?v='+id}
async function musicSearch(q,mode){
 musicQuery=q;musicMode=mode;musicPanel=null;musicResults='loading';render();
 const type=mode==='artists'?'artist':mode==='albums'?'playlist':'video';
 try{musicResults=(await call('GET','/api/youtube/search?type='+type+'&q='+encodeURIComponent(mode==='songs'?q+' official audio':q))).results}catch(e){musicResults=[]}
 render()}
/** From a request: open this phone's YouTube Music page and search for what the child asked for. */
async function findOnMusic(dv,text){goTo('youtube','music');await musicSearch(text,'songs')}
async function openMusicList(query,title,kind){
 const channel=kind==='artist'&&query.indexOf('channel=')===0?decodeURIComponent(query.slice(8)):null;
 musicPanel={title:title,kind:kind,channel:channel,loading:true,videos:[],albums:[]};render();
 try{const r=await call('GET','/api/youtube/videos?'+query);musicPanel={title:r.title||title,kind:kind,channel:channel,videos:r.videos||[],albums:r.albums||[]}}catch(e){musicPanel={title:title,kind:kind,channel:channel,videos:[],albums:[],failed:true}}
 render()}
function musicIds(dv){return new Set(Object.values(dv.config.sites||{}).filter(function(s){return isMusicUrl(s.url||'')}).map(function(s){return ytVideoIdOf(s.url||'')}))}
/** Allows many songs at once (one save). They are filed under the artist or album, so the list stays tidy and one tap removes them all. */
async function allowSongs(dv,songs,group){
 const until=allowUntil();if(until<0){snack('Choose how long to allow it (at least one minute).',1);return}
 allowFor='always';
 dv.config.sites=dv.config.sites||{};
 const have=musicIds(dv),stamp=Date.now();let n=0;
 for(const v of songs){
  if(!v||!v.id||have.has(v.id))continue;have.add(v.id);
  const e={type:'exact',url:musicUrlFor(v.id),label:v.title,blockImages:false,installable:true,thumb:v.thumb};
  if(group)e.group=group;if(until)e.until=until;
  dv.config.sites['exact:music.youtube.com:'+stamp+'-'+n]=e;n++}
 if(!n){snack('They are all allowed already.');return}
 try{await saveConfigFor(dv,'Allowed '+n+' song'+(n===1?'':'s')+(group?' from '+group:'')+(until?', '+untilText(until):'')+'. Phones pick it up '+pickup()+'.')}catch(e){snack(e.message,1)}
 render()}
function songRow(dv,r,have,group){
 return h('div',{class:'row',style:'margin:10px 0;align-items:flex-start'},h('img',{src:r.thumb,alt:'',loading:'lazy',style:'width:96px;height:54px;border-radius:8px;object-fit:cover;flex:none'}),
  h('div',{class:'grow'},h('div',{style:'font-weight:500'},r.title),h('div',{class:'mute small'},[r.channel,r.length].filter(Boolean).join(' · '))),
  have.has(r.id)?h('span',{class:'chip ok'},'Allowed'):btn('Allow','',function(){allowSongs(dv,[r],group||'')}))}
/** What is downloaded on the phone (songs for Music, videos for YouTube), with "Delete from the phone". */
function renderDownloadedCard(m,dv,music){
 if(dv.isBrowser||dv.isWindows)return;
 const all=(dv.downloads||[]).filter(function(x){return (x.k==='music')===music});
 const word=music?'song':'video';
 const card=h('div',{class:'card'},h('h2',null,'Downloaded on the phone ('+all.length+')'));
 card.append(h('div',{class:'mute'},dv.downloadsAt?'These '+word+'s are saved on the phone and play with no internet. Delete takes one off the phone the next time it checks in (seconds on the Raspberry Pi). Last reported '+ago(dv.downloadsAt)+'.':'The phone has not reported its downloads yet. It does at its next check-in, on a build from today or later.'));
 const queue=async function(args,msg){try{await call('POST','/api/devices/'+dv.id+'/command',{type:'deleteDownloads',args:args});snack(msg);load()}catch(e){snack(e.message,1)}};
 if(all.length)card.append(h('div',{class:'row',style:'margin:8px 0'},btn('Delete all '+all.length+' '+word+(all.length===1?'':'s')+' from the phone','danger',function(){if(confirm('Delete all '+all.length+' downloaded '+word+'s from '+dv.name+'? They cannot be played again until downloaded again.'))queue({kind:music?'music':'video'},'Queued. The phone deletes them at its next check-in.')})));
 for(const x of all.slice().sort(function(a,b){return (b.at||0)-(a.at||0)}))
  card.append(h('div',{class:'row',style:'margin:8px 0'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},x.t||'Untitled'),h('div',{class:'mute small'},((x.bytes||0)/1048576).toFixed(1)+' MB'+(x.at?' · '+new Date(x.at).toLocaleDateString([],{month:'short',day:'numeric'}):''))),
   btn('Delete from the phone','outline',function(){if(confirm('Delete "'+(x.t||'this download')+'" from the phone?'))queue({ids:[x.id]},'Queued. The phone deletes it at its next check-in.')})));
 if(!all.length)card.append(h('div',{class:'mute small',style:'margin-top:8px'},'Nothing downloaded yet.'));
 m.append(card)}
/** Turning downloads off can also delete what is already on the phone. */
function offerDeleteDownloads(dv){
 const n=(dv.downloads||[]).length;
 if(n&&confirm('Downloads are being turned off. Also delete the '+n+' downloaded song'+(n===1?'':'s')+' and video'+(n===1?'':'s')+' from the phone?'))
  call('POST','/api/devices/'+dv.id+'/command',{type:'deleteDownloads',args:{all:true}}).then(function(){snack('Queued. The phone deletes them at its next check-in.')}).catch(function(e){snack(e.message,1)})}
/** What the phone asked for in YouTube (music=false) or YouTube Music (music=true), with the buttons to approve it. */
function ytRequestList(dv,music){return (dv.siteRequests||[]).filter(function(r){const host=ytHostOf(r.url||'');return music?host==='music.youtube.com':(host==='youtube.com'||host==='m.youtube.com'||host==='youtu.be')})}
function ytRequestsCard(m,dv,music,showEmpty){
 if(dv.isBrowser||dv.isWindows)return;
 const reqs=ytRequestList(dv,music).map(function(r){return{path:'/api/devices/'+dv.id+'/site-requests',deviceName:dv.name,url:r.url,at:r.at,note:r.note,minutes:r.minutes}});
 const title=music?'Asked for in YouTube Music':'Asked for in YouTube';
 if(!reqs.length){
  if(showEmpty)m.append(h('div',{class:'card'},h('h2',null,title+' (0)'),h('div',{class:'mute'},'Nothing is waiting. When the phone asks for '+(music?'a song, an artist or an album':'a channel or a video')+', it shows up here with the message the child wrote.')));
  return}
 renderRequestsCard(m,reqs,dv,title,'What the phone asked to open, with the message the child wrote. Approve it here, or find it and approve it. Nothing opens until you do.')}
function renderYoutubeMusic(m,dv){
 if(dv.isWindows||dv.isBrowser)return;
 const c=dv.config;
 const save=async function(msg){try{await saveConfigFor(dv,msg)}catch(e){snack(e.message,1)}render()};
 const choice=(YT_CHOICES.find(function(x){return x[0]===((c.musicMode&&c.musicMode!=='auto')?c.musicMode:(c.youtubeMode||'auto'))})||YT_CHOICES[0]);
 ytWhichCard(m,dv,'music');
 m.append(h('div',{class:'card'},h('h2',null,'Our YouTube Music'),
  h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'YouTube Music icon on the phone'),
   h('div',{class:'mute'},'Its own icon, music only: no YouTube videos or channels in it. It follows the same choice as YouTube (now: '+choice[1]+'). With "Only what I allow", only the music approved below plays; anything else shows "Ask for this song" and sends you a request.')),
   sw(c.youtubeMusicAddon===true,function(on){c.youtubeMusicAddon=on;save(on?'The YouTube Music icon goes on the phone at its next check-in.':'The YouTube Music icon is removed at the next check-in.')})),
  h('div',{class:'row',style:'margin-top:8px'},btn('Change the YouTube choice','outline',function(){goTo('youtube','yt')}))));
 ytRequestsCard(m,dv,true,true);
 // ---- approve music: songs, artists, albums ----
 const card=h('div',{class:'card'},h('h2',null,'Approve music'),h('div',{class:'mute'},'Search for a song, an artist or an album. Allow one song, or every song of an artist or album in one tap. Downloads work for whatever is allowed here.'));
 const seg=h('div',{class:'seg',style:'margin-top:8px'});
 for(const o of [['songs','Songs'],['artists','Artists'],['albums','Albums and playlists']]){
  const b=h('button',{type:'button',class:musicMode===o[0]?'on':''},o[1]);
  b.onclick=function(){if(musicQuery)musicSearch(musicQuery,o[0]);else{musicMode=o[0];musicResults=null;render()}};seg.append(b)}
 const inp=h('input',{type:'text',placeholder:musicMode==='songs'?'A song title':musicMode==='artists'?'An artist or singer':'An album or playlist name',class:'grow',value:musicQuery});
 const go=function(){const q=inp.value.trim();if(q)musicSearch(q,musicMode)};
 inp.onkeydown=function(e){if(e.key==='Enter')go()};
 card.append(seg,h('div',{class:'row',style:'margin-top:8px;flex-wrap:wrap'},inp,btn('Search','tonal',go)),allowForPicker());
 const have=musicIds(dv);
 if(musicResults==='loading')card.append(h('div',{class:'mute',style:'margin-top:10px'},'Searching…'));
 else if(Array.isArray(musicResults)){
  if(!musicResults.length)card.append(h('div',{class:'mute',style:'margin-top:10px'},'Nothing found. Try another spelling, or paste a link below.'));
  for(const r of musicResults){
   if(musicMode==='songs'){if(r.type!=='channel'&&r.id)card.append(songRow(dv,r,have,''));continue}
   if(musicMode==='artists'){
    card.append(h('div',{class:'row',style:'margin:10px 0'},h('img',{src:r.thumb,alt:'',loading:'lazy',style:'width:48px;height:48px;border-radius:50%;object-fit:cover;flex:none'}),
     h('div',{class:'grow'},h('div',{style:'font-weight:500'},r.title),h('div',{class:'mute small'},r.subs||'')),
     btn('Songs and albums','',function(){openMusicList('channel='+encodeURIComponent(r.id),r.title,'artist')})));continue}
   card.append(h('div',{class:'row',style:'margin:10px 0'},h('img',{src:r.thumb,alt:'',loading:'lazy',style:'width:64px;height:48px;border-radius:8px;object-fit:cover;flex:none'}),
    h('div',{class:'grow'},h('div',{style:'font-weight:500'},r.title),h('div',{class:'mute small'},[r.channel,r.info].filter(Boolean).join(' · '))),
    btn('Show songs','',function(){openMusicList('playlist='+encodeURIComponent(r.id),r.title,'album')})))}}
 m.append(card);
 // the songs of the artist or album that was opened
 if(musicPanel){
  const p=musicPanel;
  const pc=h('div',{class:'card',style:'border-color:var(--primary)'},h('h2',null,(p.kind==='artist'?'Songs by ':'Songs in ')+p.title));
  if(p.loading)pc.append(h('div',{class:'mute'},'Loading…'));
  else{
   const fresh=p.videos.filter(function(v){return !have.has(v.id)});
   const row=h('div',{class:'row',style:'margin:8px 0'});
   if(p.videos.length)row.append(fresh.length?btn('Allow all '+fresh.length+' songs','',function(){if(confirm('Allow '+fresh.length+' songs from "'+p.title+'"? They appear in the Music icon and can be downloaded.'))allowSongs(dv,p.videos,p.title)}):h('span',{class:'chip ok'},'All of them are allowed'));
   row.append(btn('Close','outline',function(){musicPanel=null;render()}));
   pc.append(row);
   // Follow the artist: their new songs are allowed by themselves (checked about once a day by the server).
   if(p.kind==='artist'&&p.channel){
    const fol=(c.musicArtists||[]).some(function(a){return a.id===p.channel});
    pc.append(fol?h('div',{class:'row',style:'margin:4px 0;align-items:center'},h('span',{class:'chip ok'},'New songs are allowed by themselves'),btn('Stop','outline',function(){c.musicArtists=(c.musicArtists||[]).filter(function(a){return a.id!==p.channel});save('New songs by '+p.title+' are no longer allowed by themselves. The songs already allowed stay.')}))
     :h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Also allow their new songs'),h('div',{class:'mute small'},'Every song they put out later is allowed by itself (checked about once a day), and the songs above are allowed now.')),
      btn('Follow '+p.title,'tonal',function(){
       c.sites=c.sites||{};const stamp=Date.now();let n=0;
       for(const v of p.videos){if(!v||!v.id||have.has(v.id))continue;have.add(v.id);c.sites['exact:music.youtube.com:'+stamp+'-'+(n++)]={type:'exact',url:musicUrlFor(v.id),label:v.title,blockImages:false,installable:true,thumb:v.thumb,group:p.title}}
       c.musicArtists=(c.musicArtists||[]).concat([{id:p.channel,title:p.title}]);
       save('Following '+p.title+': '+(n?n+' songs allowed now, and ':'')+'new songs are allowed by themselves.')})))}
   if(p.failed)pc.append(h('div',{class:'mute'},'YouTube did not answer. Try again in a moment.'));
   else if(!p.videos.length&&!(p.albums&&p.albums.length))pc.append(h('div',{class:'mute'},'No songs are listed here. Try the Albums tab, or search the song names.'));
   if(p.albums&&p.albums.length){
    pc.append(h('div',{style:'font-weight:500;margin-top:10px'},'Albums'));
    for(const a of p.albums)pc.append(h('div',{class:'row',style:'margin:8px 0'},h('img',{src:a.thumb,alt:'',loading:'lazy',style:'width:48px;height:48px;border-radius:8px;object-fit:cover;flex:none'}),
     h('div',{class:'grow'},h('div',{style:'font-weight:500'},a.title),h('div',{class:'mute small'},[a.channel,a.info].filter(Boolean).join(' · '))),
     btn('Show songs','tonal',function(){openMusicList('playlist='+encodeURIComponent(a.id),a.title,'album')})))}
   if(p.videos.length)pc.append(h('div',{style:'font-weight:500;margin-top:10px'},'Songs ('+p.videos.length+')'));
   for(const v of p.videos)pc.append(songRow(dv,v,have,p.title))}
  m.append(pc)}
 // ---- what is allowed, tidy by artist or album ----
 const sites=c.sites||{};
 const keys=Object.keys(sites).filter(function(k){return isMusicUrl(sites[k].url||'')});
 const groups={},loose=[];
 for(const k of keys){const g=sites[k].group;if(g)(groups[g]=groups[g]||[]).push(k);else loose.push(k)}
 const lc=h('div',{class:'card'},h('h2',null,'Allowed music ('+keys.length+' song'+(keys.length===1?'':'s')+')'));
 const followed=c.musicArtists||[];
 if(followed.length){
  lc.append(h('div',{style:'font-weight:500;margin-top:4px'},'Artists you follow ('+followed.length+')'),h('div',{class:'mute small'},'Their new songs are allowed by themselves, about once a day.'));
  for(const a of followed)lc.append(h('div',{class:'row',style:'margin:6px 0;align-items:center'},h('span',{class:'grow'},a.title),
   btn('Stop','outline',function(){c.musicArtists=followed.filter(function(x){return x.id!==a.id});save('No longer following '+a.title+'. The songs already allowed stay.')})))}
 lc.append(h('div',{class:'mute'},'Paste a link from YouTube Music or YouTube (a song page) to add one by hand.'));
 const link=h('input',{type:'text',placeholder:'music.youtube.com/watch?v=… or a YouTube link',class:'grow'});
 const addLink=async function(){const v=link.value.trim();if(!v)return;const id=ytVideoIdOf(v);
  if(!id||!isYoutubeUrl(v)){snack('That is not a song or video link.',1);return}
  await addSite(dv,{type:'exact',url:musicUrlFor(id),label:'YouTube Music song'})};
 lc.append(h('div',{class:'row',style:'margin-top:8px'},link,btn('Add','tonal',addLink)));
 const songLine=function(k){const s=sites[k];
  return h('div',{class:'row',style:'margin:8px 0'},s.thumb?h('img',{src:s.thumb,alt:'',loading:'lazy',style:'width:72px;height:40px;border-radius:6px;object-fit:cover'}):null,
   h('div',{class:'grow'},h('div',{style:'font-weight:500'},s.label&&s.label!=='YouTube Music song'?s.label:'Song'),h('div',{class:'mute small',style:'word-break:break-all'},(s.until?untilText(s.until):''))),
   btn('Remove','outline',async function(){delete c.sites[k];await save('Removed.')}))};
 for(const g of Object.keys(groups).sort()){
  const det=h('details',{style:'margin:8px 0',open:open['mg-'+g]?'':null});det.ontoggle=function(){open['mg-'+g]=det.open};
  det.append(h('summary',{style:'cursor:pointer;font-weight:500'},g+' ('+groups[g].length+')'));
  det.append(h('div',{class:'row',style:'margin:6px 0'},btn('Remove all '+groups[g].length,'danger',async function(){if(!confirm('Stop allowing all '+groups[g].length+' songs from "'+g+'"?'))return;for(const k of groups[g])delete c.sites[k];await save('Removed.')})));
  for(const k of groups[g])det.append(songLine(k));
  lc.append(det)}
 for(const k of loose)lc.append(songLine(k));
 if(!keys.length)lc.append(h('div',{class:'mute small',style:'margin-top:8px'},'No music yet. Search above, or approve what the phone asked for.'));
 m.append(lc);
 // ---- downloads and pictures ----
 m.append(h('div',{class:'card'},h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Let them download songs'),
  h('div',{class:'mute'},'A Download button on every allowed song and a Downloads button on the Music home screen (progress, Cancel). A song is saved on the phone as sound only and plays with no internet.')),
  sw(c.downloadsOff!==true,function(on){c.downloadsOff=!on;if(!on)offerDeleteDownloads(dv);save(on?'They can download songs.':'Downloads are off.')}))));
 renderDownloadedCard(m,dv,true);
 const mpSel=h('select');
 for(const o of [['allowed','Only for songs you approved (recommended)'],['show','Always show'],['hide','Never show']])mpSel.append(new Option(o[1],o[0]));
 mpSel.value=c.musicPictures||'allowed';
 mpSel.onchange=function(){c.musicPictures=mpSel.value;save(mpSel.value==='allowed'?'Album art shows for approved songs only.':mpSel.value==='show'?'Song pictures are shown everywhere.':'Song pictures are hidden everywhere.')};
 m.append(h('div',{class:'card'},h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Song pictures'),
  h('div',{class:'mute'},'Album art and thumbnails in the Music icon. "Only for songs you approved": the songs you approved show their art, and everything else (search results, recommendations) shows no picture. "Never": no pictures at all, music-video frames included.')),mpSel)))}
/** Find a YouTube channel or video by name and allow it with one tap. */
let ytResults=null,ytQuery='',ytKind='channel';
/** From a request: open this device's YouTube section and search for what the child asked for. */
async function findOnYoutube(dv,text){
 ytQuery=text;ytKind='channel';ytResults='loading';
 if(dv.isBrowser){browserSection='youtube';try{sessionStorage.setItem('browserSection','youtube')}catch(e){}render()}else goTo('browser','youtube');
 try{ytResults=(await call('GET','/api/youtube/search?type=channel&q='+encodeURIComponent(text))).results}catch(e){ytResults=[]}render()}
function renderYoutubeSearch(m,dv){
 const card=h('div',{class:'card'},h('h2',null,'Find on YouTube'));
 const inp=h('input',{type:'text',placeholder:'Search YouTube, e.g. a channel or a topic',class:'grow',value:ytQuery});
 const go=async function(kind){const q=inp.value.trim();if(!q)return;ytQuery=q;ytKind=kind;ytResults='loading';render();
  try{ytResults=(await call('GET','/api/youtube/search?type='+kind+'&q='+encodeURIComponent(q))).results}catch(e){ytResults=[]}render()};
 inp.onkeydown=function(e){if(e.key==='Enter')go(ytKind)};
 card.append(h('div',{class:'row',style:'margin-top:8px;flex-wrap:wrap'},inp,btn('Channels',ytKind==='channel'?'':'tonal',function(){go('channel')}),btn('Videos',ytKind==='video'?'':'tonal',function(){go('video')})),allowForPicker());
 const have=new Set(Object.values(dv.config.sites||{}).map(function(s){return s.type==='youtube'?s.id:((/[?&]v=([A-Za-z0-9_-]{11})/.exec(s.url||'')||[])[1]||'')}));
 const allowCh=async function(r){if(!confirm('Allow the channel "'+r.title+'" ('+r.handle+')? Its videos will open.'))return;
  await addSite(dv,{type:'youtube',url:'https://www.youtube.com/'+r.handle,id:r.handle,label:r.title,thumb:r.thumb})};
 if(ytResults==='loading')card.append(h('div',{class:'mute',style:'margin-top:10px'},'Searching…'));
 else if(Array.isArray(ytResults)){
  if(!ytResults.length)card.append(h('div',{class:'mute',style:'margin-top:10px'},'Nothing found. You can also paste a link below.'));
  for(const r of ytResults){
   if(r.type==='channel'){const on=have.has(r.handle);
    card.append(h('div',{class:'row',style:'margin:10px 0'},h('img',{src:r.thumb,alt:'',loading:'lazy',style:'width:48px;height:48px;border-radius:50%;object-fit:cover'}),
     h('div',{class:'grow'},h('div',{style:'font-weight:500'},r.title),h('div',{class:'mute small'},r.handle+(r.subs?' · '+r.subs:''))),
     on?h('span',{class:'chip'},'Allowed'):btn('Allow','',function(){allowCh(r)})))}
   else{const on=have.has(r.id),chOn=r.handle&&have.has(r.handle);
    card.append(h('div',{class:'row',style:'margin:10px 0;align-items:flex-start'},h('img',{src:r.thumb,alt:'',loading:'lazy',style:'width:120px;height:68px;border-radius:8px;object-fit:cover'}),
     h('div',{class:'grow'},h('div',{style:'font-weight:500'},r.title),h('div',{class:'mute small'},[r.channel,r.length,r.views].filter(Boolean).join(' · ')),
      h('div',{class:'row',style:'margin-top:6px;flex-wrap:wrap'},
       on?h('span',{class:'chip'},'Video allowed'):btn('Allow this video','',async function(){if(!confirm('Allow the video "'+r.title+'"?'))return;
        await addSite(dv,{type:'exact',url:'https://www.youtube.com/watch?v='+r.id,label:r.title,thumb:r.thumb})}),
       r.handle?(chOn?h('span',{class:'chip'},'Channel allowed'):btn('Allow the whole channel','outline',function(){allowCh({handle:r.handle,title:r.channel,thumb:''})})):null))))}}}
 m.append(card)}
/** How long an allow lasts. Back to "Always" after each one, so a later allow is not short by mistake. */
let allowFor='always',customD=0,customH=1,customM=0;
const ALLOW_FOR=[['1h','1 hour'],['2h','2 hours'],['today','Rest of today'],['1d','1 day'],['1w','1 week'],['custom','Custom'],['always','Always']];
/** The end time for the chosen length: 0 = always, -1 = a custom length of nothing. */
function allowUntil(){const n=Date.now();if(allowFor==='1h')return n+3600e3;if(allowFor==='2h')return n+2*3600e3;if(allowFor==='1d')return n+86400e3;if(allowFor==='1w')return n+7*86400e3;
 if(allowFor==='today'){const d=new Date();d.setHours(24,0,0,0);return d.getTime()}
 if(allowFor==='custom'){const ms=((customD||0)*1440+(customH||0)*60+(customM||0))*60e3;return ms>0?n+ms:-1}
 return 0}
function repaintAllowFor(){document.querySelectorAll('.allow-for').forEach(function(x){if(x.__paint)x.__paint()})}
function allowForPicker(){const seg=h('div',{class:'seg'});
 const inputs=[];
 const num=function(get,set,max,label){const i=h('input',{type:'number',min:'0',max:String(max),inputmode:'numeric',style:'width:72px'});
  i.oninput=function(){let v=Math.floor(Number(i.value));if(!(v>=0))v=0;if(v>max)v=max;set(v);repaintAllowFor()};inputs.push([i,get]);
  return h('label',{class:'row small',style:'gap:6px;align-items:center'},i,label)};
 const custom=h('div',{class:'row',style:'margin-top:8px;flex-wrap:wrap;gap:14px'},
  num(function(){return customD},function(v){customD=v},365,'days'),num(function(){return customH},function(v){customH=v},23,'hours'),num(function(){return customM},function(v){customM=v},59,'minutes'));
 const until=h('div',{class:'mute small',style:'margin-top:6px'});
 const paint=function(){[...seg.children].forEach(function(b,i){b.className=ALLOW_FOR[i][0]===allowFor?'on':''});
  custom.style.display=allowFor==='custom'?'':'none';
  for(const [i,get] of inputs)if(document.activeElement!==i)i.value=String(get());
  const u=allowUntil();until.textContent=u>0?'Allowed '+untilText(u)+', then blocked again by itself.':u<0?'Choose how long: days can be 0, with some hours or minutes.':'Allowed with no end.'};
 for(const [v,label] of ALLOW_FOR){const b=h('button',{type:'button'},label);b.onclick=function(){allowFor=v;repaintAllowFor()};seg.append(b)}
 const wrap=h('div',{class:'allow-for',style:'margin-top:10px'},h('div',{class:'mute small',style:'margin-bottom:6px'},'How long to allow it'),seg,custom,until);
 wrap.__paint=paint;paint();return wrap}
function untilText(t){const d=new Date(t),now=new Date(),time=d.toLocaleTimeString([],{hour:'numeric',minute:'2-digit'});
 return 'until '+(d.toDateString()===now.toDateString()?time:d.toLocaleDateString([],{weekday:'short',month:'short',day:'numeric'})+' '+time)+leftTxt(t)}
async function addSite(dv,entry,extra){
 const until=allowUntil();if(until<0){snack('Choose how long to allow it (at least one minute).',1);return}allowFor='always';
 const key=entry.type==='youtube'?'youtube:'+entry.id:(entry.type)+':'+hostOfUrl(entry.url)+(entry.type==='exact'?':'+Date.now():'');
 dv.config.sites=dv.config.sites||{};
 dv.config.sites[key]=entry.type==='youtube'?{type:'youtube',kind:'channel',id:entry.id,url:entry.url,label:entry.label,blockImages:false,installable:false,thumb:entry.thumb}:{type:entry.type,url:entry.url,label:entry.label,blockImages:false,installable:true,thumb:entry.thumb};
 if(until)dv.config.sites[key].until=until;
 if(extra&&entry.type!=='youtube'){
  if(extra.pictures){dv.config.sites[key].pictures=extra.pictures;dv.config.sites[key].blockImages=extra.pictures==='block'}
  if(extra.videos)dv.config.sites[key].videos=extra.videos}
 await saveConfigFor(dv,'Added '+(entry.label||entry.url)+(until?', '+untilText(until):'')+'. Phones pick it up '+pickup()+'.');
}
/** Copies another device's (or browser's) whole config -- or just its sites, into a browser -- over this one's. */
function renderCloneCard(m,dv){
 const card=h('div',{class:'card'},h('h2',null,'Clone settings'),
  h('div',{class:'mute'},dv.isBrowser?'Copy another phone\'s or browser\'s allowed sites into this browser, replacing its own.':'Copy settings from another phone into this one. Pick the parts; everything else here stays as it is. (A browser only has sites to give.)'));
 const options=[...devices.filter(function(x){return x.id!==dv.id}).map(function(x){return [x.id,x.name]}),
  ...browsers.filter(function(x){return x.id!==dv.id}).map(function(x){return [x.id+'|browser',x.name+' (Browser)']})];
 if(!options.length){card.append(h('div',{class:'mute small',style:'margin-top:8px'},'No other device or browser to clone from yet.'));m.append(card);return}
 const sel=h('select',{style:'width:100%;margin-top:8px'},...options.map(function(o){return new Option(o[1],o[0])}));
 // Which parts to take.
 const PARTS=[['apps','Apps'],['time','Screen time'],['browser','Browser and web'],['youtube','YouTube'],['calls','Calls and texts'],['internet','Internet'],['safety','Safety and alerts'],['security','Restrictions and security'],['device','Phone settings']].filter(function(x){return can(x[0])}),take=new Set(PARTS.map(function(x){return x[0]}));
 const partBox=h('div',{class:'row',style:'margin-top:10px;gap:6px'});
 if(!dv.isBrowser)for(const x of PARTS){const b=h('button',{type:'button',class:'btn'},'✓ '+x[1]);b.onclick=function(){if(take.has(x[0]))take.delete(x[0]);else take.add(x[0]);const on=take.has(x[0]);b.className='btn '+(on?'':'tonal');b.textContent=(on?'✓ ':'')+x[1]};partBox.append(b)}
 card.append(sel,partBox,h('div',{style:'margin-top:12px'},btn('Copy into '+(dv.isBrowser?'this browser':dv.name),'outline',async function(){
  const [rawId,kind]=sel.value.split('|'),fromBrowser=kind==='browser',sites=dv.isBrowser||fromBrowser;
  if(!sites&&!take.size){snack('Choose at least one part.',1);return}
  if(!confirm(sites?'Replace the sites here with a copy of the selected one\'s?':'Replace these parts of '+dv.name+' with a copy: '+PARTS.filter(function(x){return take.has(x[0])}).map(function(x){return x[1]}).join(', ')+'? You can go back in Overview, Activity log, Settings history.'))return;
  const r=await call('POST',(dv.isBrowser?'/api/browsers/':'/api/devices/')+dv.id+'/clone-from',Object.assign({sourceId:rawId,browser:fromBrowser},sites?{}:{parts:[...take]}));
  snack(r.changes&&!r.changes.length?'Nothing was different.':'Copied. Phones pick up the change '+pickup()+'.');load()})));
 m.append(card);
}
const BROWSER_GROUPS=[
 {key:'overview',label:'Overview',icon:'home'},
 {key:'web',label:'Web',icon:'globe'},
 {key:'youtube',label:'YouTube',icon:'apps'},
 {key:'pictures',label:'Pictures & video',icon:'apps'},
 {key:'sites',label:'Allowed sites',icon:'shield'},
 {key:'settings',label:'Settings',icon:'device'}];
let browserSection=(function(){try{return sessionStorage.getItem('browserSection')||'overview'}catch(e){return 'overview'}})();
/** "At a glance": every rule in force on this Browser, one plain line each. */
function renderBrowserGlance(m,b){
 const c=b.config||{},fs=(b.info&&b.info.filter)||null,rows=[];
 const level=c.openWeb?'Open: no filter':{off:'Approved sites only',moderate:'Moderate filter',strict:'Strict filter',custom:'Open: only chosen kinds closed'}[c.browserFilter||'off'];
 rows.push(['Web',level+(fs&&(fs.tier==='moderate'||fs.tier==='strict')?(fs.ready?' · lists ready':' · lists not ready yet'):'')]);
 rows.push(['Search',c.searchOff?'Off':'Google'+(c.safeSearchOff?'':', SafeSearch on')]);
 rows.push(['Adult sites',c.adultListOff?'Built-in list off':'Built-in list blocks them']);
 const pics=c.blockImages?'No pictures at all':{off:'All shown',nudity:'Possible nudity hidden',skin:'Skin covered ('+({all:'everyone',women:'women only',men:'men only'}[c.skinWho||'all'])+'), possible nudity hidden'}[c.pictureGuard||'off'];
 rows.push(['Pictures',pics+((c.noPictureSites||[]).length?' · no pictures on '+c.noPictureSites.length+' site'+(c.noPictureSites.length===1?'':'s'):'')]);
 rows.push(['Videos',(c.pictureGuard==='skin'&&!c.blockImages)?'Skin covered':'Shown']);
 rows.push(['YouTube',{auto:'Follows the level',channels:'Allowed channels only',restricted:'Restricted (search, no feeds)'}[c.youtubeMode||'auto']]);
 if((c.blockedWords||[]).length)rows.push(['Blocked words',String(c.blockedWords.length)]);
 if(c.blockImageSearch)rows.push(['Image search','Off']);
 rows.push(['Allowed sites',String(Object.keys(c.sites||{}).length)]);
 const card=h('div',{class:'card'},h('h2',null,'At a glance'));
 for(const [k,v] of rows)card.append(kv(k,v));
 const line=fs?'Last check-in '+ago(b.lastSeen)+'.':'The Browser has not reported yet (it needs the newest version, opened once).';
 card.append(h('div',{class:'mute small',style:'margin-top:8px'},line));
 m.append(card)}
function renderBrowserDetail(m,b){
 m.append(h('div',{class:'pagehead'},h('div',{class:'avatar'},svgIcon('globe','currentColor')),h('div',{class:'grow'},h('h1',null,b.name),h('div',{class:'mute small'},'Browser · last check-in '+ago(b.lastSeen))),btn('Refresh','tonal',load)));
 const nReq=(b.siteRequests||[]).length;
 const sec=BROWSER_GROUPS.some(function(g){return g.key===browserSection})?browserSection:'overview';
 const side=h('nav',{class:'side'});
 for(const g of BROWSER_GROUPS){
  const x=h('button',{class:'nav'+(g.key===sec?' on':'')},svgIcon(g.icon,'currentColor'),g.label);
  const n=(g.key==='overview'||g.key==='sites')?nReq:0;if(n)x.append(h('span',{class:'badge'},String(n)));
  x.onclick=function(){browserSection=g.key;try{sessionStorage.setItem('browserSection',g.key)}catch(e){}render()};side.append(x)}
 const content=h('div',{class:'content'});
 const requests=function(){renderRequestsCard(content,(b.siteRequests||[]).map(function(r){return{path:'/api/browsers/'+b.id+'/site-requests',deviceName:b.name,url:r.url,at:r.at,note:r.note,minutes:r.minutes}}),b)};
 if(sec==='overview'){renderBrowserGlance(content,b);requests();renderBrowserSitesOpened(content,b)}
 else if(sec==='web'){renderWebAccess(content,b);renderBrowserSwitches(content,b);renderBlockAds(content,b);renderAdsCovered(content,b);renderBlockedWords(content,b);renderImageSearch(content,b)}
 else if(sec==='youtube')renderYoutube(content,b);
 else if(sec==='pictures'){renderSearchPictures(content,b);renderNoPictureSites(content,b)}
 else if(sec==='sites'){requests();renderSitesEditor(content,b)}
 else{
  renderBrowserLook(content,b);
  const controls=h('div',{class:'card'},h('h2',null,'This Browser'));
  controls.append(h('div',{class:'row',style:'margin-top:8px'},
   btn('Rename','outline',async function(){const name=prompt('Name for this browser',b.name);if(!name)return;await call('PUT','/api/browsers/'+b.id,{name:name});load()}),
   btn('Disconnect','danger',async function(){if(!confirm('Disconnect '+b.name+'? It goes back to needing a code, and opens nothing until then.'))return;await call('DELETE','/api/browsers/'+b.id);location.hash='devices'})));
  content.append(controls);
  if(state.session.role==='admin'){
   const ownerCard=h('div',{class:'card'},h('h2',null,'Owner'),h('div',{class:'mute'},'Which client account (if any) this browser belongs to. They see only their own devices; the administrator sees all.'));
   const sel=h('select',{style:'width:100%;margin-top:8px'});
   sel.append(h('option',{value:''},'Admin only (no client)'));
   for(const c of clients)sel.append(h('option',{value:c.id},c.name+' ('+c.id+')'));
   sel.value=b.ownerId||'';
   sel.onchange=async function(){try{await call('PUT','/api/browsers/'+b.id+'/owner',{ownerId:sel.value||null});b.ownerId=sel.value||null;snack('Saved.');load()}catch(e){snack(e.message,1);sel.value=b.ownerId||''}};
   ownerCard.append(sel);content.append(ownerCard)}
  renderCloneCard(content,b)}
 m.append(h('div',{class:'shell'},side,content));
}

let winTab='filter';
// Same as EMAIL_SERVICES in src/index.js: what each email service needs to load and sign in.
const EMAIL_HOSTS={gmail:['mail.google.com','accounts.google.com','apis.google.com','ogs.google.com','contacts.google.com','gstatic.com','googleusercontent.com','googleapis.com'],
 outlook:['outlook.live.com','outlook.office.com','outlook.office365.com','login.live.com','account.live.com','login.microsoftonline.com','office.net','msauth.net','msftauth.net','live.net'],
 yahoo:['mail.yahoo.com','login.yahoo.com','yimg.com']};
function adminWarning(w){
 const a0=(w.info&&w.info.accounts)||null;if(!a0||!a0.admins)return null;const a={users:a0.users||[],admins:a0.admins.filter(function(x){return !(a0.users||[]).length||(a0.users||[]).indexOf(x)>=0})};if(!a.admins.length)return null; // switched-off accounts (like the built-in Administrator) do not count
 const others=a.users.filter(function(u){return a.admins.indexOf(u)<0});
 return h('div',{class:'card',style:'border-color:var(--warn)'},h('h2',null,'Administrator accounts on this computer'),
  h('div',{class:'mute'},'These Windows accounts are administrators: '+a.admins.join(', ')+'. Anyone using one of them can remove any filter, this one included. The child\'s account should be a Standard user: on the computer, Settings → Accounts → Other users → the account → Change account type → Standard User. Keep the administrator password to yourself.'),
  others.length?h('div',{class:'mute small',style:'margin-top:6px'},'Standard accounts: '+others.join(', ')+'.'):null)}
/** "See the computer's screen": one picture, asked for here; the child is told on the computer. */
function renderWinScreenshots(m,w){
 const card=h('div',{class:'card'},h('h2',null,'See the computer\'s screen'),
  h('div',{class:'mute'},'Takes one picture of whatever is on the computer\'s screen and shows it here. The computer then shows "A picture of this screen was sent to your parent". Pictures are kept for 7 days (the last 10). Nothing is taken while the screen is locked or nobody is signed in.'));
 card.append(h('div',{style:'margin-top:10px'},btn('Take a screenshot now','',async function(){
  try{await call('POST','/api/windevices/'+w.id+'/command',{type:'screenshot'});snack('Asked the computer. The picture shows up here in a minute or two (tap Refresh).')}catch(e){snack(e.message,1)}load()})));
 const why=(w.events||[]).slice().reverse().find(function(e){return /^Screenshot/.test(e.m||'')});
 if(why)card.append(h('div',{class:'mute small',style:'margin-top:8px;color:var(--warn)'},why.m+' ('+ago(why.at)+')'));
 const shots=(w.shots||[]).slice().reverse();
 const grid=h('div',{style:'display:flex;flex-wrap:wrap;gap:12px;margin-top:10px'});
 for(const s of shots){const src='/api/windevices/'+w.id+'/shots/'+s.id;
  grid.append(h('a',{href:src,target:'_blank',rel:'noopener',style:'display:block;width:200px;text-decoration:none;color:inherit'},h('img',{src:src,alt:'Screenshot',loading:'lazy',style:'width:200px;border-radius:10px;border:1px solid var(--outline);display:block'}),h('div',{class:'mute small'},ago(s.at))))}
 if(shots.length)card.append(grid);
 m.append(card)}
/** Screen time on a computer: daily limit and bedtime for the child's (standard) Windows accounts. */
function renderWinScreenTime(m,w){
 const win=w.win,st=(w.info&&w.info.screenTime)||null,today=new Date().toISOString().slice(0,10);
 const save=async function(msg){try{await saveConfigFor(w,msg)}catch(e){snack(e.message,1)}render()};
 const used=h('div',{class:'card'},h('h2',null,'Today'));
 used.append(h('div',{style:'font-size:28px;font-weight:600;margin:4px 0'},st&&st.day?(st.minutes+' min'):'Not reported yet'),
  h('div',{class:'mute small'},'Time a child\'s account was signed in with the screen unlocked, by the computer\'s own clock. Administrator accounts (yours) are never counted or limited.'));
 if(w.info&&w.info.screenTimeError)used.append(h('div',{class:'mute small',style:'color:var(--warn)'},'Problem on the computer: '+w.info.screenTimeError));
 m.append(used);
 const card=h('div',{class:'card'},h('h2',null,'Daily limit'));
 card.append(h('div',{class:'mute'},'When the time is up, the child gets a message 5 minutes before, then the computer goes back to the Windows sign-in screen. Nothing is closed. Signing in again works only for an administrator account until tomorrow.'));
 const row=h('div',{class:'row',style:'margin-top:8px;flex-wrap:wrap'});
 for(const [mins,label] of [[0,'No limit'],[60,'1 hour'],[90,'1½ hours'],[120,'2 hours'],[180,'3 hours'],[240,'4 hours']])
  row.append(btn(label,(win.screenLimit||0)===mins?'':'tonal',function(){win.screenLimit=mins;save(mins?'Limit: '+label+' a day.':'No daily limit.')}));
 card.append(row);
 if(win.screenLimit>0){
  const ex=h('div',{class:'row',style:'margin-top:10px;flex-wrap:wrap'},h('span',{class:'mute small'},'Extra time today:'));
  for(const mins of [15,30,60])ex.append(btn('+'+mins+' min','outline',function(){const same=win.extraAt&&new Date(win.extraAt).toDateString()===new Date().toDateString();win.extraMinutes=(same?win.extraMinutes||0:0)+mins;win.extraAt=Date.now();save('+'+mins+' minutes for today.')}));
  if(win.extraAt&&new Date(win.extraAt).toDateString()===new Date().toDateString()&&win.extraMinutes)ex.append(h('span',{class:'mute small'},'(given today: '+win.extraMinutes+' min)'));
  card.append(ex)}
 m.append(card);
 const bed=h('div',{class:'card'},h('h2',null,'Bedtime'));
 bed.append(h('div',{class:'mute'},'Between these times the child\'s account cannot be used (a warning comes 5 minutes before). Leave both empty for no bedtime.'));
 const from=h('input',{type:'time',value:win.bedFrom||''}),to=h('input',{type:'time',value:win.bedTo||''});
 bed.append(h('div',{class:'row',style:'margin-top:8px'},h('span',null,'From'),from,h('span',null,'to'),to,
  btn('Save','',function(){win.bedFrom=from.value||'';win.bedTo=to.value||'';save(win.bedFrom&&win.bedTo?'Bedtime '+win.bedFrom+'–'+win.bedTo+'.':'No bedtime.')}),
  btn('No bedtime','outline',function(){win.bedFrom='';win.bedTo='';save('No bedtime.')})));
 m.append(bed)}
/** "What's on for this computer": every rule in force, one plain line each. */
function renderWinWhatsOn(m,w){
 const c=w.config||{},win=w.win||{},now=Date.now(),rows=[];
 if(!w.filterOn)rows.push('🌐  Web filter: off');
 else rows.push('🌐  Web filter: '+({off:'approved sites only',moderate:'Moderate',strict:'Strict',custom:'open web, chosen kinds closed'}[c.browserFilter||'off'])+(c.safeSearch?', SafeSearch forced':'')+(c.youtubeDns&&c.youtubeDns!=='off'?', YouTube restricted':''));
 if((c.pauseUntil||0)>now)rows.push('⏸  Paused until '+hl(c.pauseUntil));
 if((c.internetOffUntil||0)>now)rows.push('📵  Internet off until '+hl(c.internetOffUntil));
 const fs2=c.filterSchedule;if(fs2&&fs2.on)rows.push('🕘  '+fs2.level+' from '+fs2.from+' to '+fs2.to);
 const rules=Object.values(win.programRules||{}),noNet=rules.filter(function(x){return x==='noInternet'}).length,blk=rules.filter(function(x){return x==='blocked'}).length+(win.blockedPrograms||[]).length;
 if(blk)rows.push('🚫  '+blk+' program'+(blk===1?'':'s')+' closed when started');
 if(noNet)rows.push('🔌  '+noNet+' program'+(noNet===1?'':'s')+' with no internet');
 if(win.blockOtherBrowsers!==false)rows.push('🧭  Other browsers closed (Chrome, Edge, Brave, Firefox stay)');
 if(win.blockVpnApps!==false)rows.push('🛡  VPN programs closed');
 if(w.enabled)rows.push('🔒  Only chosen programs may use the internet');
 rows.push(win.protectFromAdmins!==false?'🔐  Administrators cannot remove LockGuard':'🔓  Administrators can manage LockGuard');
 if(win.screenLimit>0)rows.push('⏳  Screen time: '+(win.screenLimit>=60?(win.screenLimit/60)+' h':win.screenLimit+' min')+' a day for the child\'s account');
 if(win.bedFrom&&win.bedTo)rows.push('🌙  Bedtime '+win.bedFrom+'–'+win.bedTo);
 if(win.unlockName&&win.unlockText)rows.push('🗝  Unlock file set'+(w.info&&w.info.unlocked?' and IN USE right now: everything is off':''));
 const card=h('div',{class:'card'},h('h2',null,"What's on for this computer"));
 for(const r of rows)card.append(h('div',{class:'act'},r));
 m.append(card)}
function renderWinDetail(m,w){
 w.isWindows=true;w.packages=w.packages||[];w.config=w.config||{};w.win=w.win||{};
 const dv=w,f=(w.info&&w.info.filter)||null;
 const save=async function(msg){try{await saveConfigFor(dv,msg)}catch(e){snack(e.message,1)}render()};
 m.append(h('div',{class:'pagehead'},h('div',{class:'avatar'},svgIcon('device','currentColor')),h('div',{class:'grow'},h('h1',null,w.name),h('div',{class:'mute small'},(w.info.hostname||'Windows computer')+' · last check-in '+ago(w.lastSeen))),btn('Refresh','tonal',load)));
 if(state.session&&state.session.viewOnly)m.append(h('div',{class:'card',style:'border-color:var(--warn)'},h('div',{class:'mute'},'This login can only look. Changes have to be made from a full login.')));
 const tabs=h('div',{class:'row',style:'margin:0 0 12px;flex-wrap:wrap'});
 for(const [k,l] of [['filter','Web filter'],['programs','Programs & browsers'],['time','Screen time'],['history','Sites visited'],['computer','Computer']])tabs.append(btn(l,winTab===k?'':'tonal',function(){winTab=k;render()}));
 m.append(tabs);
 if(winTab==='filter'){
  renderWinWhatsOn(m,w);
  if((w.siteRequests||[]).length){
   const rq=h('div',{class:'card',style:'border-color:var(--primary)'},h('h2',null,'Asked for on the computer ('+w.siteRequests.length+')'),allowForPicker());
   for(const r of w.siteRequests.slice().reverse()){
    const host=hostOfUrl(r.url);
    rq.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},host||r.url),r.note?h('div',{style:'margin-top:2px'},'Their message: “'+r.note+'”'):null,h('div',{class:'mute small'},r.url+' · '+ago(r.at))),
     btn('Allow','',async function(){const until=allowUntil();if(until<0){snack('Choose how long to allow it (at least one minute).',1);return}allowFor='always';
      if(until)w.config.dnsAllowTimed=[...(w.config.dnsAllowTimed||[]).filter(function(t){return t.host!==host}),{host:host,until:until}];
      else w.config.dnsAllowlist=[...new Set([...(w.config.dnsAllowlist||[]),host])];
      await saveConfigFor(w,host+' allowed'+(until?' '+untilText(until):'')+'.');await call('DELETE','/api/windevices/'+w.id+'/site-requests?url='+encodeURIComponent(r.url));load()}),
     btn('Dismiss','outline',async function(){await call('DELETE','/api/windevices/'+w.id+'/site-requests?url='+encodeURIComponent(r.url));load()})))}
   m.append(rq)}
  let status='The filter is off: every website opens.';
  if(w.filterOn){
   if(!f)status='Waiting for the computer to check in (it needs the latest LockGuard).';
   else if(f.error)status='Problem on the computer: '+f.error;
   else if(!f.on)status='Waiting for the computer to switch the filter on (within a minute).';
   else if(!f.listsReady)status='On. Downloading the category lists (about 13 MB); until they are in, only essential sites open.';
   else status='On and working.';}
  const aw=adminWarning(w);if(aw)m.append(aw);
  m.append(h('div',{class:'card'},h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Filter websites on this computer'),h('div',{class:'mute small'},status)),
   sw(w.filterOn,function(on){w.filterOn=on;save(on?'The filter switches on within a minute.':'The filter switches off within a minute; the computer\'s network settings go back to how they were.')}))));
  if(w.filterOn){
   const lv=w.config.browserFilter||'moderate',card=h('div',{class:'card'},h('h2',null,'Filter level'));
   for(const [v,l,d] of [['moderate','Moderate','Blocks adult sites, gambling, drugs and vaping, scams and phishing, and piracy.'],['strict','Strict','Everything in Moderate, plus social media (Facebook, Instagram, TikTok, X).'],['off','Approved sites only','Nothing opens except the allowed sites below (and the dashboard). Many programs that need the internet will stop working; Windows updates too.']]){
    const r=h('input',{type:'radio',name:'winlevel'});r.checked=lv===v;r.onchange=function(){w.config.browserFilter=v;save('Saved. Applies within a minute.')};
    card.append(h('label',{class:'setting',style:'cursor:pointer'},r,h('div',{class:'grow',style:'margin-left:10px'},h('div',{style:'font-weight:500'},l),h('div',{class:'mute small'},d))))}
   m.append(card);
   const em=h('div',{class:'card'},h('h2',null,'Email only'),h('div',{class:'mute'},'One tap: nothing opens except the email services ticked here (and the sites in "Always allowed" below). The browsers open on a page with a big button for each.'));
   const picks={};
   for(const [k,l] of [['gmail','Gmail'],['outlook','Outlook / Hotmail'],['yahoo','Yahoo Mail']]){const cb=h('input',{type:'checkbox'});cb.checked=k!=='yahoo';picks[k]=cb;em.append(h('label',{class:'row',style:'cursor:pointer;margin:4px 0'},cb,l))}
   em.append(h('div',{style:'margin-top:8px'},btn('Switch to email only','',function(){
    const chosen=Object.keys(picks).filter(function(k){return picks[k].checked});if(!chosen.length){snack('Tick at least one.',1);return}
    if(!confirm('Switch '+w.name+' to email only? Every other website stops opening.'))return;
    const set=new Set(w.config.dnsAllowlist||[]);for(const k of chosen)for(const hh of EMAIL_HOSTS[k])set.add(hh);
    w.config.dnsAllowlist=[...set];w.config.browserFilter='off';save('Switched to email only. Applies within a minute.')})));
   if(lv==='off')em.append(h('div',{class:'mute small',style:'margin-top:8px'},'Approved sites only is on now. To open the web again choose Moderate or Strict above.'));
   m.append(em);
   renderPause(m,dv);renderInternetOff(m,dv);renderFilterSchedule(m,dv);
   const yt=h('select',null,new Option('Off','off'),new Option('Moderate','moderate'),new Option('Strict','strict'));yt.value=w.config.youtubeDns||'off';yt.onchange=function(){w.config.youtubeDns=yt.value;save('Saved.')};
   m.append(h('div',{class:'card'},h('h2',null,'Safe search and pictures'),
    h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Force SafeSearch'),h('div',{class:'mute small'},'Google, Bing and DuckDuckGo show filtered results only, in every browser.')),sw(w.config.safeSearch,function(on){w.config.safeSearch=on;save('Saved.')})),
    h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'YouTube Restricted Mode'),h('div',{class:'mute small'},'In every browser and the YouTube app. Strict hides more than Moderate; both hide comments.')),yt),
    h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Block pictures on web pages'),h('div',{class:'mute small'},'In Chrome, Edge and Brave.')),sw(w.config.blockImages,function(on){w.config.blockImages=on;save('Saved.')}))));
   const al=h('textarea',{rows:4,style:'width:100%',placeholder:'one site per line, e.g. chabad.org'});al.value=(w.config.dnsAllowlist||[]).join('\n');
   const bl=h('textarea',{rows:4,style:'width:100%',placeholder:'one site per line, e.g. tiktok.com'});bl.value=(w.config.dnsBlocklist||[]).join('\n');
   const lines=function(t){return t.value.split(/\n+/).map(function(x){return x.trim().toLowerCase().replace(/^https?:\/\//,'').replace(/\/.*$/,'')}).filter(Boolean)};
   m.append(h('div',{class:'card'},h('h2',null,'Sites'),h('div',{style:'font-weight:500;margin-top:6px'},'Always allowed'),h('div',{class:'mute small'},'Open whatever the level. A site includes everything under it (chabad.org also allows www.chabad.org).'),al,
    h('div',{style:'font-weight:500;margin-top:12px'},'Always blocked'),bl,h('div',{style:'margin-top:8px'},btn('Save sites','',function(){w.config.dnsAllowlist=lines(al);w.config.dnsBlocklist=lines(bl);save('Saved.')}))));
   const timed=(w.config.dnsAllowTimed||[]).filter(function(t){return t.until>Date.now()});
   const tc=h('div',{class:'card'},h('h2',null,'Allowed for a while'),h('div',{class:'mute small'},'Each one is blocked again by itself when its time is up (within a minute).'));
   const tin=h('input',{type:'text',class:'grow',placeholder:'a site, e.g. khanacademy.org'});
   tc.append(h('div',{class:'row',style:'margin-top:8px'},tin,btn('Allow','tonal',function(){const host=tin.value.trim().toLowerCase().replace(/^https?:\/\//,'').replace(/\/.*$/,'');if(!host)return;
    const until=allowUntil();if(until<=0){snack(until<0?'Choose how long to allow it (at least one minute).':'For no end, use "Always allowed" above. Choose how long here.',1);return}allowFor='always';
    w.config.dnsAllowTimed=[...timed.filter(function(t){return t.host!==host}),{host:host,until:until}];save(host+' allowed '+untilText(until)+'.')})),allowForPicker());
   for(const t of timed)tc.append(h('div',{class:'row',style:'margin:6px 0'},h('span',{class:'grow'},t.host),h('span',{class:'chip warn'},untilText(t.until)),
    btn('End now','outline',function(){w.config.dnsAllowTimed=timed.filter(function(x){return x.host!==t.host});save(t.host+' is blocked again.')})));
   if(!timed.length)tc.append(h('div',{class:'mute small',style:'margin-top:8px'},'Nothing right now.'));
   m.append(tc);
   renderBlockAds(m,dv);renderBlockPageLook(m,dv);
   renderBlockedWords(m,dv);
  }
 }
 else if(winTab==='programs'){
  const row=function(get,set,title,desc){return h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},title),h('div',{class:'mute small'},desc)),sw(get(),function(on){set(on);save('Saved. Applies within a minute.')}))};
  m.append(h('div',{class:'card'},h('h2',null,'Browsers'),
   row(function(){return !!(w.config.chromePolicy||{}).noIncognito},function(on){w.config.chromePolicy=Object.assign({},w.config.chromePolicy,{noIncognito:on})},'No incognito or private windows','Chrome, Edge, Brave and Firefox. Also turns off guest windows.'),
   row(function(){return !!w.win.blockExtensions},function(on){w.win.blockExtensions=on},'No browser extensions','Chrome, Edge and Brave. Extensions already installed are switched off too (VPN extensions get around filters).'),
   row(function(){return w.win.blockOtherBrowsers!==false},function(on){w.win.blockOtherBrowsers=on},'Close other browsers','Tor, Opera, Vivaldi and other browsers the filter cannot lock are closed the moment they start. Chrome, Edge, Brave and Firefox stay.'),
   row(function(){return w.win.blockVpnApps!==false},function(on){w.win.blockVpnApps=on},'Close VPN and proxy programs','About 50 known VPN programs (NordVPN, ProtonVPN, Psiphon, Cloudflare WARP...) are closed the moment they start.'),
   h('div',{class:'mute small',style:'margin-top:8px'},'Check what Chrome received by typing chrome://policy in its address bar (edge://policy in Edge).')));
  // Every program installed on the computer, each with its own choice (like the phones' app list).
  const rules=w.win.programRules=w.win.programRules||{};
  const progs=(w.programs||[]).slice().sort(function(a,b){return a.name.localeCompare(b.name)});
  const pc=h('div',{class:'card'},h('h2',null,'Programs on this computer ('+progs.length+')'),
   h('div',{class:'mute'},'Choose for each program: Allowed, No internet (it opens but cannot go online), or Blocked (it is closed the moment it starts). Applies within a minute.'+(w.programsAt?' List from '+ago(w.programsAt)+'.':' The list appears after the computer checks in with the latest LockGuard.')));
  const pq=h('input',{type:'text',placeholder:'Search programs…',style:'width:100%;margin:8px 0'});pc.append(pq);
  const plist=h('div');pc.append(plist);
  const drawProgs=function(){plist.textContent='';const q=pq.value.toLowerCase();
   for(const p of progs){if(q&&!fuzzyHit(q,p.name+' '+p.path.split(/[^A-Za-z0-9]+/).join(' ')))continue;
    const key=p.path.toLowerCase();const sel=h('select',null,new Option('Allowed',''),new Option('No internet','noInternet'),new Option('Blocked','blocked'));sel.value=rules[key]||'';
    sel.onchange=function(){if(sel.value)rules[key]=sel.value;else delete rules[key];save(sel.value==='blocked'?p.name+' is closed whenever it starts.':sel.value==='noInternet'?p.name+' has no internet.':p.name+' is allowed.')};
    plist.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},p.name),h('div',{class:'mute small'},p.path)),sel))}};
  pq.oninput=drawProgs;drawProgs();
  m.append(pc);
  const bp=h('textarea',{rows:4,style:'width:100%',placeholder:'one program per line, e.g. steam.exe'});bp.value=(w.win.blockedPrograms||[]).join('\n');
  m.append(h('div',{class:'card'},h('h2',null,'Other programs to close (by file name)'),h('div',{class:'mute'},'For programs that are not in the list above (portable programs, games without a Start menu entry). Use the program\'s file name: find it in Task Manager → Details.'),bp,
   h('div',{style:'margin-top:8px'},btn('Save programs','',function(){w.win.blockedPrograms=bp.value.split(/\n+/).map(function(x){return x.trim().toLowerCase()}).filter(Boolean);save('Saved.')}))));
  const controls=h('div',{class:'card'},h('h2',null,'Internet only for chosen programs'),h('div',{class:'mute'},'Stricter than the web filter: every program except the ones listed below is cut off from the internet altogether (they still open). Leave off unless you need it.'));
  controls.append(h('div',{class:'setting'},h('div',{class:'grow'},'Only the programs below may use the internet'),sw(w.enabled,async function(on){
   await call('PUT','/api/windevices/'+w.id+'/config',{enabled:on});snack(on?'Applies within a minute.':'Turned off.');load()})));
  if(w.enabled!==w.reportedEnabled)controls.append(h('div',{class:'mute small',style:'margin-top:4px'},'⏳ Waiting for the computer to apply this.'));
  m.append(controls);
  const progCard=h('div',{class:'card'},h('h2',null,'Allowed programs'),
  h('div',{class:'mute'},'Everything else on this computer stays installed and opens normally — it just can\'t reach the internet. Full path to the .exe, e.g. C:\\Program Files\\Outlook\\outlook.exe'));
 const list=h('div',{style:'margin-top:8px'});
 (w.allowedPrograms||[]).forEach(function(p,i){
  list.append(h('div',{class:'row',style:'align-items:center'},h('div',{class:'grow mono small'},p),
   btn('Remove','outline',async function(){const next=w.allowedPrograms.filter(function(_,j){return j!==i});await call('PUT','/api/windevices/'+w.id+'/config',{allowedPrograms:next});load()})))});
 if(!(w.allowedPrograms||[]).length)list.append(h('div',{class:'mute small'},'Nothing allowed yet.'));
 progCard.append(list,h('div',{style:'margin-top:10px'},btn('Add a program','',async function(){
  const path=prompt('Full path to the program\'s .exe on that computer');if(!path)return;
  const next=[...(w.allowedPrograms||[]),path];await call('PUT','/api/windevices/'+w.id+'/config',{allowedPrograms:next});load()})));
 m.append(progCard);
 }
 else if(winTab==='time')renderWinScreenTime(m,dv);
 else if(winTab==='history')renderSitesVisited(m,dv);
 else{
  renderWinScreenshots(m,w);
  const pr=w.win.protectFromAdmins!==false;
  m.append(h('div',{class:'card'},h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Protect LockGuard from administrators'),
   h('div',{class:'mute small'},'Even an administrator account on the computer cannot stop, change or uninstall LockGuard: only the code (in LockGuard Setup) or "Uninstall from this computer" below removes it. An expert could still get around it, as with any filter. '+(w.info.protectedFromAdmins?'Active on the computer.':w.info.protectError?'Problem on the computer: '+w.info.protectError:pr?'Waiting for the computer (it needs the latest LockGuard).':''))),
   sw(pr,function(on){w.win.protectFromAdmins=on;save(on?'Protection on within a minute.':'Protection off within a minute: administrators can manage LockGuard again.')}))));
  // A removal code for uninstalling on the computer itself, made here.
  const rc=h('div',{class:'card'},h('h2',null,'Removal code'),
   h('div',{class:'mute'},'To uninstall LockGuard on the computer itself (Windows Settings → Apps → LockGuard → Uninstall): it opens LockGuard, which asks for a code. Make one here; it works on this computer for 48 hours. The computer needs to have checked in once after you make it.'));
  const rcOut=h('div');
  rc.append(h('div',{style:'margin-top:8px'},btn('Make a removal code','tonal',async function(){
   if(!confirm('Make a code that removes LockGuard from '+w.name+'? Give it only to whoever should remove it.'))return;
   const r=await call('POST','/api/windevices/'+w.id+'/removal-code',{});rcOut.textContent='';
   rcOut.append(h('div',{class:'code',style:'margin-top:8px;font-size:22px;letter-spacing:2px'},r.code),h('div',{class:'mute small'},'Works until '+new Date(r.until).toLocaleString()+'. Shown only now.'))})),rcOut);
  m.append(rc);
  // The unlock file: everything off while a secret file is in Downloads.
  const un=h('div',{class:'card'},h('h2',null,'Unlock file'),
   h('div',{class:'mute'},'While a file with this name, holding this exact text, is in the Downloads folder on the computer, every restriction is off (the filter, blocked programs, everything). Delete the file and everything is back on within a few seconds. Keep the text secret: anyone with the file has a free computer.'));
  const unName=h('input',{type:'text',placeholder:'File name, e.g. lockguard-off.txt',value:w.win.unlockName||'',style:'width:100%;margin-top:8px'});
  const unText=h('input',{type:'text',placeholder:'Secret text inside the file',value:w.win.unlockText||'',style:'width:100%;margin-top:8px'});
  un.append(unName,unText,h('div',{class:'row',style:'margin-top:8px'},
   btn('Save','',function(){w.win.unlockName=unName.value.trim();w.win.unlockText=unText.value.trim();if(w.win.unlockName&&!/^[A-Za-z0-9 ._-]{3,60}$/.test(w.win.unlockName)){snack('Use 3 to 60 letters, numbers, spaces, dots, dashes or underscores for the file name.',1);return}save(w.win.unlockName&&w.win.unlockText?'Saved. The computer knows the file within a minute.':'Unlock file turned off.')}),
   btn('Turn off','outline',function(){w.win.unlockName='';w.win.unlockText='';unName.value='';unText.value='';save('Unlock file turned off.')})),
   w.info.unlocked?h('div',{style:'margin-top:8px;color:var(--warn);font-weight:500'},'The unlock file is on the computer right now: everything is off.'):null);
  m.append(un);
  const controls=h('div',{class:'card'},h('h2',null,'This computer'),kv('Name on the computer',w.info.hostname||'unknown'),kv('Last check-in',ago(w.lastSeen)),kv('LockGuard build',w.info.build?String(w.info.build):'not numbered (built on a computer)'));
  controls.append(h('div',{class:'row',style:'margin-top:12px;flex-wrap:wrap'},
   btn('Rename','outline',async function(){const name=prompt('Name for this computer',w.name);if(!name)return;await call('PUT','/api/windevices/'+w.id,{name:name});load()}),
   btn('Uninstall from this computer','danger',async function(){if(!confirm('Remove LockGuard from '+w.name+' entirely? It puts the network settings, firewall and browser settings back, next time it checks in.'))return;await call('POST','/api/windevices/'+w.id+'/command',{type:'uninstall'});snack('Queued.');load()}),
   btn('Remove from this list','outline',async function(){if(!confirm('Remove '+w.name+' from the dashboard? Only do this if it is already gone. Otherwise use "Uninstall from this computer" first.'))return;await call('DELETE','/api/windevices/'+w.id);load()})));
  m.append(controls);
  const ll=h('div',{class:'card'},h('h2',null,'Computer log'));
  if(!(w.events||[]).length)ll.append(h('div',{class:'mute small'},'Nothing logged yet.'));
  for(const e of (w.events||[]).slice().reverse())ll.append(h('div',{class:'act'},e.m+' · '+ago(e.at)));
  m.append(ll)}
}
`;
