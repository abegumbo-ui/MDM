// The New look: its home, tiles and modes. Part of the dashboard page (see ui.js, which puts the parts together). Plain page script and CSS: no imports here.
export const UI_NEW = String.raw`
/* ---------- New look (like Family Link): a simple home, simple pages, and a switch back to the old look ---------- */
// "New" is the default. "Legacy" is the old screen, unchanged. The choice is kept in this browser.
// Simple (ui-simple.js) unless another look was picked since it exists: five things to set, everything else one tap away. uiMode2 is the choice from before that.
const LOOKS=[['simple','Simple'],['new','New'],['legacy','Legacy']];
let uiMode='simple';try{const saved=localStorage.getItem('uiMode3');if(LOOKS.some(function(x){return x[0]===saved}))uiMode=saved}catch(e){}
/** Simple and New share everything but the first page of a phone. */
function newish(){return uiMode!=='legacy'}
function setUiMode(v){uiMode=v;simplePage='';try{localStorage.setItem('uiMode3',v)}catch(e){}if(v==='simple')setDeviceSection(null);render()}
Object.assign(ICONS,{
 pin:'M12,2C8.13,2 5,5.13 5,9c0,5.25 7,13 7,13s7,-7.75 7,-13c0,-3.87 -3.13,-7 -7,-7zM12,11.5c-1.38,0 -2.5,-1.12 -2.5,-2.5s1.12,-2.5 2.5,-2.5 2.5,1.12 2.5,2.5 -1.12,2.5 -2.5,2.5z',
 play:'M10,16.5l6,-4.5 -6,-4.5v9zM12,2C6.48,2 2,6.48 2,12s4.48,10 10,10 10,-4.48 10,-10S17.52,2 12,2zM12,20c-4.41,0 -8,-3.59 -8,-8s3.59,-8 8,-8 8,3.59 8,8 -3.59,8 -8,8z',
 bell:'M12,22c1.1,0 2,-0.9 2,-2h-4c0,1.1 0.89,2 2,2zM18,16v-5c0,-3.07 -1.64,-5.64 -4.5,-6.32L13.5,4c0,-0.83 -0.67,-1.5 -1.5,-1.5s-1.5,0.67 -1.5,1.5v0.68C7.63,5.36 6,7.92 6,11v5l-2,2v1h16v-1l-2,-2z',
 server:'M4,1h16c1.1,0 2,0.9 2,2v6c0,1.1 -0.9,2 -2,2H4c-1.1,0 -2,-0.9 -2,-2V3c0,-1.1 0.9,-2 2,-2zM6,7.5c0.83,0 1.5,-0.67 1.5,-1.5S6.83,4.5 6,4.5 4.5,5.17 4.5,6 5.17,7.5 6,7.5zM4,13h16c1.1,0 2,0.9 2,2v6c0,1.1 -0.9,2 -2,2H4c-1.1,0 -2,-0.9 -2,-2v-6c0,-1.1 0.9,-2 2,-2zM6,19.5c0.83,0 1.5,-0.67 1.5,-1.5s-0.67,-1.5 -1.5,-1.5 -1.5,0.67 -1.5,1.5 0.67,1.5 1.5,1.5z'});

/** The two things at the top of every page: which server shows this page, and the New / Legacy switch. */
/** The page you opened is Cloudflare's, the backup copy. When the Raspberry Pi answers, go to it (once per visit; add ?stay to the address to stay here). */
let piChecked=false;
function maybeGoToPi(){
 try{
  if(state&&state.session&&state.session.phone)return; // the phone app's screen stays on the server it signed in to
  if(piChecked||!state||!state.server)return;
  const s=state.server;
  if(s.runtime!=='cloudflare'||!s.primary||s.outage)return;
  piChecked=true;
  if(sessionStorage.getItem('stayOnCloudflare'))return;
  if(/[?&]stay\b/.test(location.search||'')){sessionStorage.setItem('stayOnCloudflare','1');return}
  const ctl=new AbortController();const to=setTimeout(function(){ctl.abort()},4000);
  fetch(s.primary+'/healthz',{mode:'no-cors',cache:'no-store',signal:ctl.signal}).then(function(){clearTimeout(to);location.replace(s.primary+(location.pathname||'/')+(location.hash||''))}).catch(function(){clearTimeout(to)})
 }catch(e){}}
function renderBar(){
 maybeGoToPi();
 const srv=document.getElementById('srv');
 if(srv){srv.textContent='';const s=state&&state.server;
  if(s){const pi=s.runtime==='pi';
   // The badge says what is RUNNING: the Raspberry Pi, even when this page is the Cloudflare copy of the dashboard.
   const piRuns=pi||(s.primary&&s.primaryUp);
   // The copy built into the phone app: the settings live on the phone itself (no dashboard, or no internet right now).
   if(s.runtime==='phone'){srv.append(h('span',{class:'srv ok',title:'These settings are kept and applied on this phone itself. A phone that has a dashboard sends changes made here to it when the internet is back.'},h('span',{class:'dot'}),'On this phone'))}
   const label=pi?'Raspberry Pi':s.primary?(s.primaryUp?'Raspberry Pi is running':'Raspberry Pi is off · using Cloudflare'):'Cloudflare';
   if(s.runtime!=='phone')srv.append(h('a',{class:'srv '+(piRuns?'ok':s.outage||s.primary?'warn':''),href:'#server',title:pi?'This page comes from your Raspberry Pi. Tap for details.':s.primary?(s.primaryUp?'The Raspberry Pi is running. This page is the Cloudflare copy of the dashboard. Tap for details.':'The Raspberry Pi does not answer, so phones use Cloudflare. Tap for details.'):'Cloudflare is the only server. Tap for details.'},h('span',{class:'dot'}),label))}}
 const md=document.getElementById('mode');
 if(md){md.textContent='';
  const seg=h('div',{class:'modeseg',title:'How this page looks'});
  for(const o of LOOKS){const b=h('button',{type:'button',class:uiMode===o[0]?'on':''},o[1]);b.onclick=function(){if(uiMode!==o[0])setUiMode(o[0])};seg.append(b)}
  md.append(seg)}}

/** "via Raspberry Pi" / "via Cloudflare": which server this phone talked to last (only when a Pi is set up). */
function viaChip(d){
 const s=state&&state.server;if(!s||!s.primary||!d.via)return null;
 const pi=d.via==='pi';
 return h('span',{class:'chip '+(pi?'':'warn'),title:pi?'The phone talks to your Raspberry Pi.':'This phone\'s last check-in went through Cloudflare, the backup, because the Raspberry Pi did not answer it in time (it can be up for everyone else). The phone goes back to the Pi by itself.'},pi?'via Raspberry Pi':'via Cloudflare (backup, last check-in)')}

/** One line for each part of a phone, shown on its home page. */
function homeSummary(d){
 const c=d.config||{},st=c.screenTime||{},i=d.info||{},now=Date.now(),out={};
 const sites=Object.values(c.sites||{});
 const nCh=sites.filter(function(x){return x.type==='youtube'}).length,nSites=sites.length-nCh;
 const lvl={off:'Approved sites only',moderate:'Moderate filter',strict:'Strict filter',custom:'Open: only chosen kinds closed'}[c.browserFilter||'off']||'Approved sites only';
 const blocked=Object.values(c.apps||{}).filter(function(a){return a.mode==='block'}).length,grp=(c.blockAppGroups||[]).length;
 out.time=st.dailyLimit?fmtMin(st.dailyLimit)+' a day'+(st.bedtime?' · bedtime '+st.bedtime.from:''):(st.bedtime?'Bedtime '+bedText(st.bedtime):'No limits set');
 out.apps=(d.plan?d.plan.open+' open, '+d.plan.closed+' closed':[blocked?blocked+(blocked===1?' app':' apps')+' blocked':'',grp?grp+(grp===1?' kind':' kinds')+' closed':''].filter(Boolean).join(' · ')||'No apps blocked')+(c.approveNew?' · new apps wait for you':'');
 out.browser=lvl+' · '+nSites+(nSites===1?' site':' sites')+' approved'+(c.safeSearchOff?'':c.safeSearch?' · SafeSearch on':'');
 const ytWords={free:'Regular, no filter',filtered:'Regular, filtered',ours:'Our own',off:'Off'};
 const nSongs=Object.values(c.sites||{}).filter(function(x){return isMusicUrl(x.url||'')}).length;
 out.youtube=ytSays(c)+(nCh&&ytModeOf({config:c})==='channels'?' · '+nCh+(nCh===1?' channel':' channels'):'');
 out.music=ytWords[ytWhich(c,'music')]+(nSongs?' · '+nSongs+(nSongs===1?' song':' songs'):'');
 const cin=c.callsIn||'all',cout=c.callsOut||'all';
 out.calls=cin==='all'&&cout==='all'?'Anyone can call and be called':(cin==='list'||cout==='list'?'Only the allowed numbers':'Contacts and allowed numbers');
 out.location=c.locationEvery?'Noted every '+c.locationEvery+' minutes':'Find it any time';
 out.internet=(c.internetOffUntil||0)>now?'Off until '+hl(c.internetOffUntil):(c.pauseUntil||0)>now?'Web filter paused until '+hl(c.pauseUntil):(c.internetOnlyApps?'Only '+(c.internetApps||[]).length+' chosen apps':'On');
 const pb=healthProblems(d),bad=pb.filter(function(x){return x.level==='bad'}).length;
 out.safety=(bad?bad+(bad===1?' thing needs fixing':' things need fixing'):pb.length?'Something to look at':'Everything works')+(c.messageAlerts?' · message alerts on':'');
 out.security=i.screenLock===undefined?'Lock, app lock, restrictions':'Screen lock '+(i.screenLock?'on':'off');
 out.device=[i.android?'Android '+i.android:'',i.versionCode?'build '+i.versionCode:'',needsUpdate(d)?'update available':''].filter(Boolean).join(' · ')||'Updates, menus, controls';
 out.status='Messages, activity and the phone\'s details';
 const cl=controlsList(d),onCount=cl.parental.concat(cl.filtering).filter(function(x){return x.on}).length;
 out.controls=onCount+' of '+(cl.parental.length+cl.filtering.length)+' switched on';
 return out}

/** What this account may use. The administrator may use everything; a client only the controls they were given (the server enforces it: this only hides what would be refused). */
function can(group){const s=state&&state.session;if(!s||s.role!=='client')return true;return (s.perms||[]).indexOf(group)>=0}
const ROW_PERM={time:'time',apps:'apps',browser:'browser',youtube:'youtube',music:'youtube',calls:'calls',location:'device',internet:'internet',safety:'safety',security:'security',device:'device'};
const HOME_ROWS=[
 ['controls','shield','Parental controls and filtering','controls',null],
 ['time','clock','Screen time','time',null],
 ['apps','apps','Apps','apps',null],
 ['browser','globe','Browser and web','browser',null],
 ['youtube','play','YouTube','youtube','yt'],
 ['music','play','YouTube Music','youtube','music'],
 ['calls','phone','Calls and texts','calls',null],
 ['location','pin','Location','device','location'],
 ['internet','wifi','Internet','internet',null],
 ['safety','bell','Safety and alerts','safety',null],
 ['security','lock','Lock and security','security',null],
 ['device','device','Phone settings','device',null],
 ['status','doc','Status and activity','overview',null],
 ['log','doc','Phone log: what it saw and did','overview','log']];

function backHome(){planUi=null;setDeviceSection(null);render();restoreScroll(scrollMem[viewKey()])}
/** What the pictures of search results may do (also used by the New look's YouTube page). hide = nothing shows; skin = shows with skin covered; show = as they are. */
const YT_SEARCH_PICS=[['hide','Hide their pictures'],['skin','Show with skin covered'],['show','Show them as they are']];
const YT_SEARCH_PICS_SAVED={hide:'Search pictures are hidden.',skin:'Search pictures show with skin covered.',show:'Search pictures show as they are.'};
/** Every parental control and every filter of one phone, with what is switched on now. Each item: {title, on, text, group (who may change it), go}. */
function controlsList(d){
 const c=d.config||{},st=c.screenTime||{},now=Date.now();
 const nApps=function(mode){return Object.values(c.apps||{}).filter(function(a){return a.mode===mode}).length};
 const nLimits=Object.keys(st.appLimits||{}).length,nSites=Object.keys(st.siteLimits||{}).length,nGroups=(c.blockAppGroups||[]).length;
 const nBlocked=nApps('block')+nGroups;
 const sites=Object.values(c.sites||{}),nSitesOk=sites.filter(function(x){return x.type!=='youtube'&&!isMusicUrl(x.url||'')}).length;
 const lvl={off:'Approved sites only',moderate:'Medium',strict:'Strict',custom:'Open, only chosen kinds closed'}[c.browserFilter||'off']||'Approved sites only';
 const ytWords={free:'Regular, no filter',filtered:'Regular, filtered',ours:'Our own',off:'Off'};
 const word=function(n,one,many){return n+' '+(n===1?one:many)};
 const g=function(sec,sub){return function(){goTo(sec,sub);window.scrollTo(0,0)}};
 const parental=[
  {title:'Screen time per day',on:!!st.dailyLimit,text:st.dailyLimit?fmtMin(st.dailyLimit)+' a day':'No daily limit',group:'time',go:g('time','limits')},
  {title:'Bedtime',on:!!st.bedtime,text:st.bedtime?'Locked '+bedText(st.bedtime):'Not set',group:'time',go:g('time','hours')},
  {title:'School time',on:!!st.schoolTime,text:st.schoolTime?'Only some apps '+bedText(st.schoolTime):'Not set',group:'time',go:g('time','hours')},
  {title:'Time limits for single apps',on:nLimits>0,text:nLimits?word(nLimits,'app has','apps have')+' a limit':'None set',group:'apps',go:g('apps')},
  {title:'Time on a site, every day',on:nSites>0,text:nSites?word(nSites,'site','sites'):'None set',group:'time',go:g('time','limits')},
  {title:'Apps blocked',on:nBlocked>0,text:nBlocked?[nApps('block')?word(nApps('block'),'app','apps'):'',nGroups?word(nGroups,'kind of app','kinds of apps'):''].filter(Boolean).join(' and ')+' blocked':'Nothing blocked',group:'apps',go:g('apps')},
  {title:'New apps wait for my approval',on:!!c.approveNew,text:c.approveNew?'A new app stays hidden until you allow it':'New apps appear by themselves',group:'apps',go:g('apps','rules')},
  {title:'Home screen mode',on:!!c.homeScreen,text:c.homeScreen?'Only allowed apps open':'Off',group:'apps',go:g('apps','kiosk')},
  {title:'YouTube',on:ytWhich(c,'yt')!=='free',text:ytSays(c),group:'youtube',go:g('youtube')},
  {title:'YouTube Music',on:ytWhich(c,'music')!=='free',text:ytWords[ytWhich(c,'music')],group:'youtube',go:g('music')},
  {title:'Who can call and be called',on:(c.callsIn||'all')!=='all'||(c.callsOut||'all')!=='all',text:(c.callsIn||'all')==='all'&&(c.callsOut||'all')==='all'?'Anyone':'Only allowed numbers or contacts',group:'calls',go:g('calls')},
  {title:'Call and text logs',on:!!(c.callLog||c.textLog),text:[c.callLog?'calls':'',c.textLog?'texts':''].filter(Boolean).join(' and ')||'Not kept',group:'calls',go:g('calls','calllog')},
  {title:'Location',on:!!c.locationEvery,text:c.locationEvery?'Noted every '+c.locationEvery+' minutes':'Find it any time',group:'device',go:g('device','location')},
  {title:'Message alerts',on:!!c.messageAlerts,text:c.messageAlerts?'Worrying words in chats are reported':'Off',group:'safety',go:g('safety','msgalerts')},
  {title:'Picture alerts',on:!!c.nudityAlerts,text:c.nudityAlerts?'Photos are checked on the phone':'Off',group:'safety',go:g('safety','msgalerts')},
  {title:'History of sites, searches and videos',on:!!(c.recordSites||c.recordSearches||c.recordVideos),text:[c.recordSites?'sites':'',c.recordSearches?'searches':'',c.recordVideos?'videos':''].filter(Boolean).join(', ')||'Not kept',group:'browser',go:g('browser','history')}];
 const filtering=[
  {title:'Website filter level',on:true,text:lvl,group:'browser',go:g('browser')},
  {title:'SafeSearch',on:!!c.safeSearch&&!c.safeSearchOff,text:c.safeSearch&&!c.safeSearchOff?'Forced on Google, Bing and DuckDuckGo':'Off',group:'browser',go:g('browser')},
  {title:'Ads blocked',on:!!c.blockAds,text:c.blockAds?'On':'Off',group:'browser',go:g('browser')},
  {title:'Pictures on web pages',on:!!(c.blockImages||(c.pictureGuard&&c.pictureGuard!=='off')),text:c.blockImages?'No pictures':(c.pictureGuard&&c.pictureGuard!=='off'?'Checked before they show':'All shown'),group:'browser',go:g('browser','pictures')},
  {title:'Blocked words',on:(c.blockedWords||[]).length>0,text:(c.blockedWords||[]).length?word((c.blockedWords||[]).length,'word','words'):'None',group:'browser',go:g('browser','words')},
  {title:'Allowed sites',on:nSitesOk>0,text:nSitesOk?word(nSitesOk,'site','sites'):'None',group:'browser',go:g('browser','sites')},
  {title:'YouTube Restricted Mode',on:(c.youtubeDns||'off')!=='off',text:(c.youtubeDns||'off')==='off'?'Off':(c.youtubeDns==='strict'?'Strict':'Moderate'),group:'youtube',go:g('youtube')},
  {title:'Blocked and allowed addresses',on:(c.dnsBlocklist||[]).length+(c.dnsAllowlist||[]).length>0,text:word((c.dnsBlocklist||[]).length,'blocked','blocked')+', '+word((c.dnsAllowlist||[]).length,'allowed','allowed'),group:'internet',go:g('internet','dns')},
  {title:'Internet only for chosen apps',on:!!c.internetOnlyApps,text:c.internetOnlyApps?word((c.internetApps||[]).length,'app','apps'):'Off',group:'internet',go:g('internet','appnet')},
  {title:'Web pages inside apps',on:!!(c.inAppBrowsers&&c.inAppBrowsers!=='off'),text:c.inAppBrowsers&&c.inAppBrowsers!=='off'?'Closed':'Open',group:'browser',go:g('browser','advanced')}];
 const rightNow=[];
 if((c.pauseUntil||0)>now)rightNow.push('Web filtering is paused until '+hl(c.pauseUntil));
 if((c.internetOffUntil||0)>now)rightNow.push('The internet is off until '+hl(c.internetOffUntil));
 if((c.restrictionsOffUntil||0)>now)rightNow.push('ALL restrictions are off until '+hl(c.restrictionsOffUntil));
 return {parental:parental,filtering:filtering,rightNow:rightNow}}
function renderControlsNew(m,d){
 const cl=controlsList(d);
 const back=h('button',{type:'button',class:'btn tonal'},'‹ Home');back.onclick=backHome;
 m.append(h('div',{class:'row',style:'margin-bottom:14px'},back,h('h1',{class:'ptitle'},'Parental controls and filtering')));
 m.append(h('div',{class:'mute',style:'margin-bottom:12px;max-width:720px'},'Everything this phone can do, and what is switched on now. Parental controls decide when and how much the phone and its apps are used. Filtering decides what content can be reached. Tap a line to change it.'));
 if(cl.rightNow.length){
  const rn=h('div',{class:'card',style:'border-color:var(--warn);max-width:720px'},h('h2',null,'Paused right now'));
  for(const t of cl.rightNow)rn.append(h('div',{style:'margin:4px 0;font-weight:500'},t));
  m.append(rn)}
 const block=function(title,list){
  const box=h('div',{class:'ctls',style:'margin-bottom:16px'});
  const visible=list.filter(function(x){return can(x.group)});
  for(const x of visible){
   const b=h('button',{type:'button',class:'ctl'},h('span',{class:'grow'},h('span',{class:'ct'},x.title),h('span',{class:'mute'},x.text)),h('span',{class:'chip '+(x.on?'ok':'')},x.on?'On':'Off'),h('span',{class:'mute'},'›'));
   b.onclick=x.go;box.append(b)}
  m.append(h('h2',{style:'margin:18px 0 8px;font-size:17px'},title+' ('+visible.filter(function(x){return x.on}).length+' of '+visible.length+' on)'),box)};
 block('Parental controls',cl.parental);
 block('Filtering',cl.filtering)}
function simpleSwitch(title,text,on,onchange){return h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},title),text?h('div',{class:'mute'},text):null),sw(on,onchange))}
/** A column of big choices (like a radio list). choices = [[value,title,text],...]. name: what the search index and Abe call this setting. */
function choiceList(choices,cur,onpick,name){
 const box=h('div',{class:'choices'});if(name)box.setAttribute('data-name',name);
 for(const o of choices){
  const b=h('button',{type:'button',class:'choice'+(String(o[0])===String(cur)?' on':'')},h('span',{class:'rb'}),h('span',{class:'grow'},h('span',{class:'ct'},o[1]),o[2]?h('span',{class:'mute'},o[2]):null));
  b.onclick=function(){if(String(o[0])!==String(cur))onpick(o[0])};box.append(b)}
 return box}
function siteRequestsCard(m,dv){
 renderAbeApproved(m,dv);renderRequestsCard(m,(dv.siteRequests||[]).map(function(r){return{path:'/api/devices/'+dv.id+'/site-requests',deviceName:dv.name,url:r.url,at:r.at,note:r.note,minutes:r.minutes,abe:r.abe}}),dv)}

function renderDeviceNew(m,d,body){
 const sec=(GROUPS.some(function(g){return g.key===deviceSection})||deviceSection==='controls')?deviceSection:null;
 if(!sec){if(uiMode==='simple')renderSimple(m,d);else renderHomeNew(m,d);return}
 if(sec==='controls'){renderControlsNew(m,d);return}
 renderGroupNew(m,d,sec,body)}

/** "Right now": the four things a parent reaches for in the moment, each asking for a time. In the New look they live only here. */
/** Today's use as the phone counts it: {total, apps}, or null when it has not reported today. */
function todayUse(d){const tz=Number((d.info||{}).tz),off=(d.info||{}).tz==null||!Number.isFinite(tz)?-new Date().getTimezoneOffset():tz;return (d.usage||{})[new Date(Date.now()+off*60000).toISOString().slice(0,10)]||null}
/** The phone's own date and day of the week: {day:'2026-12-27',dow:0}. */
function phoneDay(d){const tz=Number((d.info||{}).tz),off=(d.info||{}).tz==null||!Number.isFinite(tz)?-new Date().getTimezoneOffset():tz,t=new Date(Date.now()+off*60000);return {day:t.toISOString().slice(0,10),dow:t.getUTCDay()}}
/** "Only today": {day,limit}, while it is still that day on the phone; null when today is an ordinary day. */
function onlyToday(d){const t=((d.config||{}).screenTime||{}).today;return t&&t.day===phoneDay(d).day?t:null}
/** The minutes this phone gets today, as the phone works it out; 0 = no limit. */
function limitNow(d){
 const st=(d.config||{}).screenTime||{},t=onlyToday(d),dow=phoneDay(d).dow,v=(st.dayLimits||[])[dow];
 return t?t.limit:Number.isInteger(v)?v:st.weekendLimit>0&&(st.weekendDays||[]).includes(dow)?st.weekendLimit:st.dailyLimit||0}
function extraLeft(d){const u=todayUse(d);return u&&u.extraUntil>Date.now()?u.extraUntil:0}
/** The two buttons about today's time, for every look. after: what to do once it is saved. */
function todayButtons(d){
 const out=[],c=d.config,t=onlyToday(d);
 const save=async function(msg){try{await saveConfigFor(d,msg)}catch(e){snack(e.message,1)}render()};
 if(extraLeft(d))out.push(btn('End the extra time','tonal',async function(){await call('POST','/api/devices/'+d.id+'/command',{type:'endTime'});snack('The extra time ends at the phone\'s next check-in.');load()}));
 if(t)out.push(btn('Today back to normal','tonal',async function(){c.screenTime.today=null;await save('Today has the usual limit again.')}));
 out.push(btn(t?'Change today':'Different limit today','tonal',async function(){
  const now=limitNow(d);
  const v=await ask('Only today',[{key:'limit',label:'Screen time today',options:[['0','No limit'],['15','15 minutes'],['30','30 minutes'],['60','1 hour'],['90','1 hour 30 minutes'],['120','2 hours'],['180','3 hours'],['240','4 hours'],['300','5 hours'],['360','6 hours']],value:['0','15','30','60','90','120','180','240','300','360'].includes(String(now))?String(now):'60'}],'Save','For the whole day, more or less than usual. Tomorrow the usual limit is back by itself. Bedtime stays.');
  if(!v)return;c.screenTime=c.screenTime||{};c.screenTime.today={day:phoneDay(d).day,limit:Number(v.limit)};
  await save(Number(v.limit)?'Today: '+fmtMin(Number(v.limit))+'.':'No limit today.')}));
 return out}
/** few: the everyday buttons only, the others folded under them. */
function renderRightNow(col,d,few){
 const c=d.config||{},now=Date.now();
 const save=async function(msg){try{await saveConfigFor(d,msg)}catch(e){snack(e.message,1)}render()};
 const queue=async function(label,type,args){await call('POST','/api/devices/'+d.id+'/command',{type:type,args:args||{}});snack(label+' queued. The phone runs it at its next check-in.');load()};
 const card=h('div',{class:'card quick'},h('h2',null,'Right now'));
 const row=h('div',{class:'row',style:'margin-top:8px'}),rest=few?h('div',{class:'row',style:'margin-top:8px'}):row;
 const say=[];
 // 1. Pause the web filter.
 const paused=(c.pauseUntil||0)>now;
 if(paused)say.push('Web filter paused until '+hl(c.pauseUntil)+'.');
 if(can('internet'))(paused?row:rest).append(btn(paused?'Web filter back on':'Pause web filter','tonal',async function(){
  if(paused){c.pauseUntil=0;await save('The web filter comes back on at the next check-in.');return}
  const v=await ask('Pause the web filter',[{key:'minutes',label:'For how long',options:[['15','15 minutes'],['60','1 hour'],['180','3 hours'],['1440','1 day'],['4320','3 days'],['10080','1 week'],['20160','2 weeks'],['43200','30 days']],value:'60',maxMinutes:43200}],'Pause','Every site opens for a while: blocked sites, kinds of site, blocked words, SafeSearch and YouTube Restricted Mode stand down. Blocked apps stay blocked. It comes back by itself, even if the phone is offline.');
  if(!v)return;c.pauseUntil=Date.now()+Number(v.minutes)*60000;await save('Paused until '+hl(c.pauseUntil)+'.')}));
 // 2. All restrictions off.
 const alloff=(c.restrictionsOffUntil||0)>now;
 if(alloff)say.push('ALL restrictions are off until '+hl(c.restrictionsOffUntil)+'.');
 if(can('time'))(alloff?row:rest).append(btn(alloff?'Turn everything back on':'All restrictions off',alloff?'':'tonal',async function(){
  if(alloff){c.restrictionsOffUntil=0;await save('Restrictions come back on at the phone\'s next check-in.');return}
  const v=await ask('Turn off ALL restrictions',[{key:'minutes',label:'For how long',options:[['15','15 minutes'],['30','30 minutes'],['60','1 hour'],['120','2 hours'],['240','4 hours'],['480','8 hours'],['1440','1 day'],['4320','3 days'],['10080','1 week'],['20160','2 weeks'],['43200','30 days']],value:'60',maxMinutes:43200}],'Turn off','The website filter, blocked apps, screen time and bedtime, blocked screens, YouTube limits and internet cut-offs all stand down. The phone stays managed and keeps reporting. Everything comes back by itself when the time is up, even with no internet.');
  if(!v)return;c.restrictionsOffUntil=Date.now()+Number(v.minutes)*60000;c.restrictionsOffSince=Date.now();await save('All restrictions off until '+hl(c.restrictionsOffUntil)+'.')}));
 // 3. More time.
 if(can('time'))row.append(btn('Give more time','tonal',async function(){
  const v=await ask('Give more screen time',[{key:'minutes',label:'How much',options:[['15','15 minutes'],['30','30 minutes'],['60','1 hour'],['120','2 hours']],value:'15'}],'Give time','Added to today, on top of the daily limit and the limits on single apps and sites. It starts at the phone\'s next check-in.');
  if(!v)return;await queue('Extra screen time','addTime',{minutes:Number(v.minutes)})}));
 if(extraLeft(d))say.push('Extra time until '+hl(extraLeft(d))+'.');
 if(onlyToday(d))say.push('Only today: '+(onlyToday(d).limit?fmtMin(onlyToday(d).limit):'no limit')+'.');
 if(can('time')&&!d.isBrowser&&!d.isWindows)for(const b of todayButtons(d))(extraLeft(d)||onlyToday(d)?row:rest).append(b);
 // An app paused for a while.
 const resting=(d.packages||[]).filter(function(a){return pausedUntil(d,a.p)});
 for(const a of resting)say.push((a.l||a.p)+' is paused until '+hl(pausedUntil(d,a.p))+'.');
 if(can('apps')&&!d.isWindows&&!d.isBrowser)row.append(btn('Pause an app','tonal',async function(){
  const used={};for(const u of ((todayUse(d)||{}).apps||[]))used[u.p]=u.m||0;
  const list=(d.packages||[]).filter(function(a){const m=((c.apps||{})[a.p]||{}).mode;return !a.prot&&a.p!=='com.familymdm.agent'&&m!=='block'&&m!=='broken'&&!pausedUntil(d,a.p)}).sort(function(x,y){return (used[y.p]||0)-(used[x.p]||0)||String(x.l||x.p).localeCompare(String(y.l||y.p))});
  if(!list.length){snack('There is no app to pause.');return}
  const v=await ask('Pause an app',[{key:'app',label:'Which app',options:list.map(function(a){return [a.p,(a.l||a.p)+(used[a.p]?' · '+fmtMin(used[a.p])+' today':'')]})},{key:'minutes',label:'For how long',options:[['5','5 minutes'],['10','10 minutes'],['15','15 minutes'],['30','30 minutes'],['60','1 hour']],value:'10',maxMinutes:1440}],'Pause','It closes right away, also when it is open. The phone shows a page that counts down, and the app opens again by itself.');
  if(!v)return;await pauseApps(d,[list.find(function(a){return a.p===v.app})],Math.min(1440,Number(v.minutes)))}));
 if(resting.length&&can('apps'))row.append(btn(resting.length===1?'Open '+(resting[0].l||resting[0].p)+' again':'End all pauses','',function(){return pauseApps(d,resting,0)}));
 // 4. Internet off.
 const off=(c.internetOffUntil||0)>now;
 if(off)say.push('Internet off until '+hl(c.internetOffUntil)+'.');
 if(can('internet'))row.append(btn(off?'Internet back on':'Internet off','tonal',async function(){
  if(off){c.internetOffUntil=0;await save('The internet comes back on at the next check-in.');return}
  const v=await ask('Turn the internet off',[{key:'minutes',label:'For how long',options:[['15','15 minutes'],['30','30 minutes'],['60','1 hour'],['120','2 hours'],['240','4 hours'],['1440','Until tomorrow']],value:'60'}],'Turn off','No app can use the internet for a while. Calls and texts still work, and apps under "Internet only for chosen apps" keep theirs. It comes back by itself.');
  if(!v)return;c.internetOffUntil=Date.now()+Number(v.minutes)*60000;await save('Internet off until '+hl(c.internetOffUntil)+'.')}));
 // 5. Talk to whoever has the phone, or find it.
 if(can('device'))rest.append(btn('Send a message','tonal',async function(){
  const v=await ask('Send a message to this phone',[{key:'text',label:'Message',placeholder:'Dinner is ready. Come home.',max:300}],'Send','It comes up on the phone at once, over whatever is open, with a box to answer. The answer shows under Messages.');
  if(!v||!String(v.text||'').trim())return;await queue('Message','message',{text:String(v.text).trim()})}),
  btn('Make it ring','tonal',function(){return queue('Ringing','ring',{})}));
 card.append(row);
 const under=few?h('div'):card;
 for(const t of say)card.append(h('div',{class:'mute small',style:'margin-top:8px;font-weight:500'},t));
 if(few)under.append(rest);
 if(can('internet'))under.append(simpleSwitch('Faster internet (lighter filter)','Only site names go through the phone\'s filter; the rest goes straight out, so apps are not slowed down. Blocked sites stay blocked.',!!c.filterFast,function(v){c.filterFast=v;save(v?'Faster internet is on.':'The full filter is back.')}));
 if(few&&(rest.children.length||can('internet')))fold(card,'now-more','More',function(x){x.append(under)});
 col.append(card)}

/** One line saying what Pictures is set to (home tile, Websites page). */
function picturesLine(c){return ({none:'No pictures',off:'All pictures shown',nudity:'Nudity removed',swim:'Nudity and swimwear removed',short:'Short clothing removed too',women:'Pictures with women removed',people:'Pictures with people removed'}[pictureChoice(c)]+(c.pictureGuard==='skin'&&!c.blockImages&&pictureChoice(c)!=='people'?', '+(c.coverWhole?'whole people':'skin')+' covered'+({women:' (women)',men:' (men)'}[c.skinWho]||''):''))+(c.blockVideos?' · videos blocked':'')}
/** The home rows that are big tiles at the top instead (Pictures has no row: it is a tile only). */
const CORE_ROWS=['apps','browser','time'];
/** The four main controls of a phone as big tiles on its home: apps, websites, pictures, time. Each says in a few words what it is set to. */
function coreTiles(d){
 const c=d.config||{},sum=homeSummary(d);
 const grid=h('div',{class:'core'});
 for(const t of [['apps','apps','Apps',sum.apps||''],['browser','globe','Websites',sum.browser||''],['pictures','image','Pictures',picturesLine(c)],['time','clock','Time',sum.time||'']]){
  const perm=t[0]==='pictures'?'browser':ROW_PERM[t[0]];
  if(perm&&!can(perm))continue;
  const b=h('button',{type:'button'},h('span',{class:'avatar'},svgIcon(t[1],'currentColor')),h('span',{class:'ct'},t[2]),h('span',{class:'mute'},t[3]));
  b.onclick=function(){goTo(t[0]);window.scrollTo(0,0)};
  grid.append(b)}
 return grid}
/** Pictures and videos on web pages in one place: what is hidden, whose skin is covered, videos, the sites set differently, photo alerts. */
function essPictures(box,dv){
 const c=dv.config;
 const save=async function(msg){try{await saveConfigFor(dv,msg)}catch(e){snack(e.message,1)}render()};
 const cur=pictureChoice(c);
 const card=h('div',{class:'card'},h('h2',null,'Pictures on web pages'),h('div',{class:'mute',style:'margin-bottom:8px'},'Every picture is checked on the phone itself before it shows; nothing is sent anywhere. Works in our own Browser'+(c.tlsInspection?', Chrome, Samsung Internet and Edge.':'. For Chrome, Samsung Internet and Edge as well, Inspection has to be on (Websites → Advanced).')));
 card.append(h('div',{style:'font-weight:500;margin-bottom:4px'},'What goes away'),choiceList(PICTURE_CHOICES,cur,function(v){
  setPictureChoice(c,v);
  save(v==='off'?'All pictures shown.':v==='none'?'Web pages load without pictures.':'Saved. Pictures are checked on the phone from the next check-in.')},'Pictures on web pages'));
 if(cur!=='none'&&cur!=='people')card.append(h('div',{style:'font-weight:500;margin:16px 0 4px'},'Cover in the pictures that stay'),choiceList(COVER_CHOICES,coverChoice(c),function(v){setCoverChoice(c,v);save('Saved. From the next check-in.')},'Cover in the pictures that stay'));
 if(c.pictureGuard==='skin'&&cur!=='none'&&cur!=='people'){
  const wh=h('div',{class:'seg'});
  for(const o of COVER_WHO){const b=h('button',{type:'button',class:(c.skinWho||'all')===o[0]?'on':''},o[1]);b.onclick=function(){if((c.skinWho||'all')!==o[0]){c.skinWho=o[0];save('Saved. From the next check-in.')}};wh.append(b)}
  card.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Cover whom'),h('div',{class:'mute'},'When the phone cannot tell, it covers. Videos are covered for everyone.')),wh))}
 box.append(card);
 renderPictureLevel(box,dv);
 const vc=h('div',{class:'card'},h('h2',null,'Videos on web pages'));
 vc.append(choiceList([['allow','Play as they are',''],['block','Blocked','Videos do not play. YouTube has its own page.']],c.blockVideos?'block':'allow',function(v){c.blockVideos=v==='block';save(c.blockVideos?'Videos on web pages are blocked.':'Videos on web pages play.')},'Videos on web pages'));
 box.append(vc);
 const sites=c.sites||{},diff=Object.keys(sites).filter(function(k){const s=sites[k]||{};return s.type!=='youtube'&&(s.pictures||s.videos||s.blockImages)});
 const word=function(list,v){const o=list.find(function(x){return x[0]===v});return v&&o?o[1]:'normal'};
 const sc=h('div',{class:'card'},h('h2',null,'Sites set differently ('+diff.length+')'),h('div',{class:'mute'},'Any approved site can show its pictures or videos differently: set it next to the site on the Websites page.'));
 for(const k of diff){const s=sites[k];sc.append(h('div',{class:'app'},h('div',{class:'grow'},h('div',{style:'font-weight:500;word-break:break-all'},s.label||s.url),h('div',{class:'mute small'},'Pictures: '+word(SITE_PICTURE_CHOICES,s.pictures||(s.blockImages?'block':''))+' · Videos: '+word(SITE_VIDEO_CHOICES,s.videos||'')))))}
 sc.append(h('div',{class:'row',style:'margin-top:10px'},btn('Open the list of sites','tonal',function(){goTo('browser','sites');window.scrollTo(0,0)})));
 box.append(sc);
 renderNoPictureSites(box,dv);
 const older=(c.imagesAllow||[]).slice();
 if(older.length){const oc=h('div',{class:'card'},h('h2',null,'Older "show pictures anyway" sites'));
  for(const x of older)oc.append(h('div',{class:'row',style:'margin:6px 0'},h('span',{class:'grow'},x),btn('Remove','outline',function(){c.imagesAllow=(c.imagesAllow||[]).filter(function(y){return y!==x});save('Removed.')})));
  box.append(oc)}}
/** The apps a plan is about (a planned "allow WhatsApp", a scheduled block of TikTok, no internet for an app). */
function planApps(p){const s=p.set||{};return (p.pkg?[p.pkg]:[]).concat(Object.keys(s.apps||{})).concat(s.noInternetApps||[])}
/** A short title for a plan in the list of schedules: the app it's about, or what it changes. */
function planTitle(dv,p){
 const apps=planApps(p);if(apps.length)return apps.map(function(x){return appLabelOf(dv,x)}).join(', ');
 const s=p.set||{};
 return s.internetOff?'Internet':s.browserFilter?'Web filter':s.grayscale?'Black and white':s.youtubeMode?'YouTube':/Store$/.test(p.type)?'Play Store':p.type==='lock'||p.type==='unlock'?'Phone lock':p.type==='addTime'?'Extra time':'Planned'}
/** Every rule that runs on set days and hours, in one list (Time page): bedtime, apps open only at set times, apps online only at set hours. Tap one to change it. */
function renderSchedules(box,dv){
 const c=dv.config,st=c.screenTime||{},rows=[];
 const name=function(p){const a=(dv.packages||[]).find(function(x){return x.p===p});return (a&&(a.l||a.p))||((c.apps||{})[p]||{}).label||p};
 const hours=function(){goTo('time','limits');window.scrollTo(0,0)};
 if(st.bedtime)rows.push(['Bedtime','Locked '+bedText(st.bedtime),hours]);
 if(st.kindHours)rows.push([st.kindHours.kinds.map(kindName).join(', '),'Closed every night '+clock12(st.kindHours.from)+' to '+clock12(st.kindHours.to),hours]);
 if(st.schoolTime)rows.push(['School time','Only the basics '+bedText(st.schoolTime),hours]);
 for(const p of Object.keys(c.apps||{})){const a=c.apps[p];if(a&&a.schedule)rows.push([name(p),'Opens only '+hoursText(a.schedule),function(){appSel=p;goTo('apps');scrollToAppDetail()}])}
 for(const p of Object.keys(c.appInternet||{})){const r=c.appInternet[p];if(r&&r.mode==='hours')rows.push([name(p)+': internet','Online only '+hoursText(r.days?r:(r.hours||r)),function(){goTo('internet','appnet')}])}
 for(const s of (c.siteSchedules||[]))rows.push([s.host,(s.mode==='never'?'Closed ':'Open only ')+hoursText(s),function(){goTo('browser','sites');window.scrollTo(0,0)}]);
 for(const ft of (c.focusTimes||[]))if(ft.on!==false)rows.push([ft.name,'Only calls and chosen apps, '+hoursText(ft)+(ft.noInternet?', no internet':''),hours]);
 // Planned with Abe, the assistant (or here): each one, including the ones for single apps.
 for(const p of (c.plans||[]))if(p.on!==false)rows.push([planTitle(dv,p),p.label||p.type,function(){goHome();window.scrollTo(0,0)}]);
 const card=h('div',{class:'card'},h('h2',null,'Set days and hours ('+rows.length+')'),h('div',{class:'mute'},'Everything that only works at set times, in one list. Tap one to change it.'));
 for(const r of rows){
  const inner=[h('span',{class:'grow'},h('span',{class:'ct'},r[0]),h('span',{class:'mute'},r[1]))];
  if(r[2]){const b=h('button',{type:'button',class:'ctl slim'},inner[0],h('span',{class:'mute'},'›'));b.onclick=r[2];card.append(b)}
  else card.append(h('div',{class:'ctl slim'},inner[0]))}
 if(!rows.length)card.append(h('div',{class:'mute',style:'margin-top:8px'},'Nothing yet.'));
 card.append(h('div',{class:'row',style:'margin-top:10px'},btn('Give an app set hours','tonal',function(){goTo('apps');window.scrollTo(0,0);snack('Tap an app, then switch on "Only at set times".')})));
 box.append(card)}
/** The home of one phone: what is waiting for you, the quick buttons, and one line for each part. */`;
