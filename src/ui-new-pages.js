// The New look's own pages and the Server page. Part of the dashboard page (see ui.js, which puts the parts together). Plain page script and CSS: no imports here.
export const UI_NEW_PAGES = String.raw`
/* ----- Browser and web, in the new look ----- */
function essWebLevel(box,dv){
 const c=dv.config;
 const save=async function(msg){try{await saveConfigFor(dv,msg)}catch(e){snack(e.message,1)}render()};
 // 1. What can they open?
 const cur=c.browserFilter||'off';
 const lvl=h('div',{class:'card'},h('h2',null,'What can they open on the web?'));
 lvl.append(choiceList([
  ['custom','Open: close only what I choose','The whole web is open in every browser, YouTube included. Only the kinds of site you tick below are closed (adult sites are ticked to begin with). Nothing else is filtered.'],
  ['strict','Strict','Closed in every browser: adult sites, gambling, drugs and vaping, scams and malware, piracy and torrents, social media.'],
  ['moderate','Medium','Closed in every browser: adult sites, gambling, drugs and vaping, scams and malware, piracy and torrents. Social media stays open.'],
  ['off','Approved sites only','Nothing opens unless it is on your list below. The safest choice.']],cur,function(v){
  if(v!=='off'&&cur==='off'&&!confirm((v==='custom'?'This opens the whole web. Only the kinds you tick are closed. ':'This opens the whole web, except the closed kinds of sites. ')+'Filters only know sites that are already on public lists, so they cannot catch everything. Continue?'))return;
  c.browserFilter=v;if(v==='custom'&&!Array.isArray(c.filterKinds))c.filterKinds=['adult'];save(v==='off'?'Approved sites only.':'Saved. The phone downloads the lists at its next check-in and stays on approved sites only until it has them.')}));
 lvl.append(h('div',{class:'mute small',style:'margin-top:8px'},'The same in Chrome, Samsung Internet, Firefox, Edge and our own Browser. The lists are rebuilt every week from public lists, so new sites are added by themselves. Sites on your approved list below always open.'));
 box.append(lvl);
 if(cur==='custom')renderOpenKinds(box,dv);
 else if(cur!=='off'){
  const ex=h('div',{class:'card'},h('h2',null,'Also close these in every browser'),h('div',{class:'mute'},'Tick what you want closed on top of '+(cur==='strict'?'Strict':'Medium')+'. These lists are kept up to date by themselves too.'));
  const have=new Set(c.filterExtras||[]);
  const kinds=[['social','Social media','Facebook, Instagram, TikTok, X'],['news','News','Wall Street Journal, CNN, BBC, Fox News and thousands more'],['shopping','Shopping','Temu, Amazon, eBay, Shein, Walmart and thousands more'],['games','Games','Roblox, Steam, Fortnite, Minecraft and thousands more'],['video','Video and streaming','Netflix, Hulu, Disney+, Twitch and more'],['dating','Dating','Dating sites']];
  for(const k of kinds){
   if(k[0]==='social'&&cur==='strict')continue; // Strict already closes it
   ex.append(simpleSwitch(k[1],k[2],have.has(k[0]),function(on){const set=new Set(c.filterExtras||[]);if(on)set.add(k[0]);else set.delete(k[0]);c.filterExtras=[...set];save((on?'Closing ':'Opening ')+k[1].toLowerCase()+' in every browser. Phones download the list at their next check-in.')}))}
  box.append(ex)}
}
/** "Open: close only what I choose": one switch per kind of site. Everything not ticked stays open. */
function renderOpenKinds(box,dv){
 const c=dv.config;
 const save=async function(msg){try{await saveConfigFor(dv,msg)}catch(e){snack(e.message,1)}render()};
 if(!Array.isArray(c.filterKinds))c.filterKinds=['adult'];
 const have=new Set(c.filterKinds);
 const card=h('div',{class:'card'},h('h2',null,'Close only these kinds of site'),
  h('div',{class:'mute'},'Everything that is not ticked stays open: Facebook, YouTube, WhatsApp Web, news, shopping, all of it. The lists are kept up to date by themselves every week. A site you put on the approved list always opens.'));
 const kinds=[['adult','Adult sites','Porn and other adult sites'],['gambling','Gambling','Casinos, betting, lotteries'],['drugs','Drugs and vaping','Selling or promoting them'],['scams','Scams and malware','Phishing, fraud, ransomware'],['piracy','Piracy and torrents','Illegal downloads'],['social','Social media','Facebook, Instagram, TikTok, X'],['news','News','CNN, BBC, Wall Street Journal and thousands more'],['shopping','Shopping','Amazon, Temu, eBay and thousands more'],['games','Games','Roblox, Steam, Fortnite and thousands more'],['video','Video and streaming','Netflix, Hulu, Disney+, Twitch and more'],['dating','Dating','Dating sites']];
 for(const k of kinds){
  card.append(simpleSwitch(k[1],k[2],have.has(k[0]),function(on){const set=new Set(c.filterKinds);if(on)set.add(k[0]);else set.delete(k[0]);c.filterKinds=[...set];save((on?'Closing ':'Opening ')+k[1].toLowerCase()+' in every browser. The phone downloads the list at its next check-in.')}))}
 card.append(h('div',{class:'mute small',style:'margin-top:8px'},'Adult, gambling, drugs and scam sites are closed on the whole phone, in every app. Social media, news, shopping, games, video and dating are closed only in browsers, so the apps for them keep working.'));
 box.append(card)}
function essSafeBrowsing(box,dv,simple){
 const c=dv.config;
 const save=async function(msg){try{await saveConfigFor(dv,msg)}catch(e){snack(e.message,1)}render()};
 // 2. Safe browsing.
 const sf=h('div',{class:'card'},h('h2',null,'Safe browsing'));
 sf.append(simpleSwitch('SafeSearch','Google, Bing and DuckDuckGo show filtered results only, in every browser and app.',!c.safeSearchOff,function(on){c.safeSearchOff=!on;c.safeSearch=on;save(on?'SafeSearch on.':'SafeSearch off.')}));
 sf.append(simpleSwitch('Block image search','The Images tab of Google, Bing and DuckDuckGo is refused.',!!c.blockImageSearch,function(on){c.blockImageSearch=on;save(on?'Image search will be blocked.':'Image search is allowed again.')}));
 sf.append(simpleSwitch('Block ads','No ads on web pages or in YouTube.',!!c.blockAds,function(on){c.blockAds=on;save(on?'Ads blocked from the next check-in.':'Ads allowed again.')}));
 sf.append(simpleSwitch('Abe approves safe pages by himself','Experimental. When a page is asked for, the phone reads it. A clearly harmless learning, reference or government page opens right away, and you see it under Requests with Undo. Anything else still waits for you.',!!c.abeAutoApprove,function(on){c.abeAutoApprove=on;save(on?'Abe approves clearly harmless pages by himself.':'Every page waits for you again.')}));
 sf.append(simpleSwitch('No incognito tabs','Chrome cannot open a private tab, so everything stays in its history.',!!(c.chromePolicy&&c.chromePolicy.noIncognito),function(on){c.chromePolicy=Object.assign({},c.chromePolicy||{},{noIncognito:on});save(on?'Incognito is off in Chrome.':'Incognito is allowed in Chrome.')}));
 if(simple){const pl=h('button',{type:'button',class:'ctl slim'},h('span',{class:'grow'},h('span',{class:'ct'},'Pictures and videos'),h('span',{class:'mute'},picturesLine(c))),h('span',{class:'mute'},'›'));pl.onclick=function(){if(uiMode==='new'){goTo('pictures');window.scrollTo(0,0)}else goTo('browser','main')};sf.append(pl)}else{
 const picVal=c.blockImages?'none':(c.pictureGuard||'off');
 const pic=h('select');for(const o of [['off','Show all pictures'],['nudity','Hide pictures that may show nudity'],['skin','Hide those, and cover skin'],['none','No pictures at all']])pic.append(new Option(o[1],o[0]));
 pic.value=picVal;
 pic.onchange=function(){if(pic.value==='none'){c.blockImages=true}else{c.blockImages=false;c.pictureGuard=pic.value}save(pic.value==='off'?'All pictures shown.':pic.value==='none'?'Web pages load without pictures.':'Saved. Pictures are checked on the phone from the next check-in.')};
 sf.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Pictures on web pages'),h('div',{class:'mute'},'Checked on the phone before they show. Each site can be set differently below.')),pic));
 sf.append(simpleSwitch('Block videos on web pages','Videos do not play. Allow one site\'s videos in the list below. YouTube has its own page.',!!c.blockVideos,function(on){c.blockVideos=on;save(on?'Videos on web pages are blocked.':'Videos on web pages are allowed.')}));
 }
 box.append(sf);
 if(simple){const det=h('details',{class:'more',open:open['web-extras']?'':null});det.ontoggle=function(){open['web-extras']=det.open};det.append(h('summary',null,'Ads and the "not allowed" page'));renderAdsTuning(det,dv);renderBlockPageLook(det,dv);box.append(det)}
 else{renderAdsTuning(box,dv);renderBlockPageLook(box,dv)}}
function essBrowser(box,dv){
 const c=dv.config;
 const save=async function(msg){try{await saveConfigFor(dv,msg)}catch(e){snack(e.message,1)}render()};
 essWebLevel(box,dv);essSafeBrowsing(box,dv,true);
 // 3. Requests waiting.
 siteRequestsCard(box,dv);
 // 4. Approved sites.
 const sites=c.sites||{},keys=Object.keys(sites).filter(function(k){return sites[k].type!=='youtube'});
 const ap=h('div',{class:'card'},h('h2',null,'Approved sites ('+keys.length+')'),h('div',{class:'mute'},'Type a site like khanacademy.org: the whole site opens, with all its pages and sub-sites. Paste the link of one page instead and only that page opens. Each line below says which, and for how long.'));
 const url=h('input',{type:'text',placeholder:'khanacademy.org',class:'grow'});
 const add=async function(){
  const link=url.value.trim();if(!link)return;
  const channel=ytChannelOf(link);
  if(channel){await addSite(dv,{type:'youtube',url:'https://www.youtube.com/'+channel,id:channel,label:'YouTube channel '+channel});url.value='';return}
  if(isYoutubeUrl(link)&&!/[?&]v=|youtu\.be\//.test(link)){snack('To allow YouTube, use the YouTube page: it allows channels and videos one by one.',1);return}
  const exact=/^https?:\/\/[^/]+\/.+/.test(link);
  await addSite(dv,{type:exact?'exact':'domain',url:link,label:hostOfUrl(link)});url.value=''};
 url.onkeydown=function(e){if(e.key==='Enter')add()};
 ap.append(h('div',{class:'row',style:'margin-top:8px'},url,btn('Add','',add)),allowForPicker());
 if(!keys.length)ap.append(h('div',{class:'mute',style:'margin-top:10px'},'No sites yet. Add one above, or approve a request.'));
 for(const k of keys){
  const s=sites[k];
  const pics=h('select');for(const o of SITE_PICTURE_CHOICES)pics.append(new Option('Pictures: '+(o[0]?o[1]:'as set above'),o[0]));
  pics.value=s.pictures||(s.blockImages?'block':'');
  pics.onchange=async function(){s.pictures=pics.value;s.blockImages=pics.value==='block';await save('Saved.')};
  const vids=h('select');for(const o of SITE_VIDEO_CHOICES)vids.append(new Option('Videos: '+(o[0]?o[1]:'as set above'),o[0]));
  vids.value=s.videos||'';
  vids.onchange=async function(){s.videos=vids.value;await save('Saved.')};
  ap.append(h('div',{class:'app'},h('div',{class:'grow'},h('div',{style:'font-weight:500;word-break:break-all'},s.label||s.url),
   h('div',{class:'mute small',style:'word-break:break-all'},s.url),
   h('div',{style:'margin-top:6px'},h('span',{class:'chip ok'},siteScopeText(s)),s.until?h('span',{class:'chip warn'},'Allowed '+untilText(s.until)):h('span',{class:'chip'},'Allowed until you remove it')),
   h('div',{class:'row',style:'margin-top:8px'},pics,vids),
   h('div',{class:'mute small',style:'margin-top:6px'},SITE_FILTER_HELP)),
   btn('Remove','outline',async function(){if(!confirm('Remove '+(s.label||s.url)+'?'))return;delete c.sites[k];await save('Removed.')})))}
 box.append(ap);
 renderSiteSchedules(box,dv);
 renderAppSiteBlocks(box,dv);
 // 5. Our own browser, and the other parts.
 const ob=h('div',{class:'card'},h('h2',null,'Our browser on the phone'));
 ob.append(simpleSwitch('Browser icon in the LockGuard app','A light browser that opens only the sites on your list.',!!c.browserAddonEnabled,function(on){c.browserAddonEnabled=on;save(on?'The Browser icon is on the phone now.':'The Browser icon is off.')}));
 ob.append(simpleSwitch('Make it the only browser','Chrome, Samsung Internet and every other browser disappear from the phone, so every link opens in this one. Off brings them back.',!!c.restrictBrowsing,function(on){c.restrictBrowsing=on;save(on?'This is now the only browser.':'Chrome and other browsers can be used again.')}));
 box.append(ob);
 const more=h('div',{class:'card'});
 for(const r of [['YouTube settings','Channels, videos, YouTube Music, downloads',function(){goTo('youtube')}],['Sites visited','What they opened and searched',function(){goMore('browser','history')}],['Filter schedule and blocked words','A different level at set times; words that are refused',function(){goMore('browser','access')}]]){
  const b=h('button',{type:'button',class:'ctl slim'},h('span',{class:'grow'},h('span',{class:'ct'},r[0]),h('span',{class:'mute'},r[1])),h('span',{class:'mute'},'›'));b.onclick=r[2];more.append(b)}
 box.append(more)}

/* ----- Apps, in the new look ----- */
/* ----- Apps, in the new look: a list or tiles (switch at the top), and every setting of one app when you tap it ----- */
let appsView='list';try{if(localStorage.getItem('appsView')==='tiles')appsView='tiles'}catch(e){}
let appSel=null;
function setAppsView(v){appsView=v;try{localStorage.setItem('appsView',v)}catch(e){}render()}
function appIconEl(a,size){
 const st='width:'+size+'px;height:'+size+'px;border-radius:'+Math.round(size/4)+'px;object-fit:cover;flex:none;background:var(--surface-3)';
 const img=h('img',{src:'/api/icon/'+a.p+'?v='+(iconVer[a.p]||0),alt:'',loading:'lazy',style:st});
 img.onerror=function(){img.replaceWith(h('div',{class:'ph',style:st}))};return img}
/** A few words about what is set for this app: [[text, 'bad'|'ok'|'']]. */
function appFacts(dv,a){
 const c=dv.config,st=c.screenTime||{},mode=cur(dv,a.p),out=[];
 // What the phone itself reports first: an app hidden there is never shown as just "allowed".
 if(!mode.mode&&appWaiting(dv,a.p))out.push(['Hidden: waiting for you to allow it','bad']);else if(a.h&&mode.mode!=='block')out.push(['Hidden on the phone now','bad']);
 if(mode.mode==='block')out.push(['Blocked','bad']);else if(mode.mode==='allow')out.push(['Allowed','ok']);else if(mode.mode==='soft')out.push(['Soft block','']);
 else if(mode.mode==='broken')out.push([(mode.onTap||(c.blockAppeal===false?'plain':'screen'))==='plain'?'Locked: Android “not allowed”':'Locked: our block page','bad']);
 if((st.appLimits||{})[a.p])out.push([fmtMin(st.appLimits[a.p])+' a day','']);
 if(mode.schedule)out.push(['At set times','']);
 if((c.networkBlocklist||{})[a.p])out.push(['No internet','bad']);else if((c.filterSkipApps||[]).indexOf(a.p)>=0)out.push(['Not filtered','']);
 return out}
/** The quick buttons on an app's tile or row. kind: 'allow' | 'block' | 'schedule'. Schedule = allowed only at set hours (08:00 to 17:00 on weekdays to start with), and its settings open so the days and hours can be changed. */
function appQuick(dv,a,kind,save){
 const c=dv.config;c.apps=c.apps||{};
 const name=a.l||a.p,now=cur(dv,a.p);
 if(kind==='allow'){c.apps[a.p]={mode:'allow',label:name};return save(name+': allowed.')}
 if(kind==='block'){if(a.p==='com.google.android.googlequicksearchbox'&&!confirm("Block the Google app completely? It disappears from the phone, and Gemini, “Hey Google” and Android Auto need it, so they stop too. (To stop only Google and keep Gemini and Android Auto, choose “Our block page” or “Android not allowed” instead.)"))return;c.apps[a.p]={mode:'block',label:name};appSel=a.p;sheetTop=0;return save(name+': blocked. Want it to stay on the phone but not open? Choose “Our block page” or “Android not allowed” below.')}
 if(kind==='lock'){c.apps[a.p]={mode:'broken',label:name};appSel=a.p;sheetTop=0;return save(name+': locked (the icon stays, it can’t be opened). Choose below what they see when they tap it.')}
 const sched=now.schedule||{days:[1,2,3,4,5],from:'08:00',to:'17:00'};
 c.apps[a.p]={mode:'allow',label:name,schedule:sched};
 appSel=a.p;
 return save(name+': allowed only at set times ('+sched.from+' to '+sched.to+'). Change the days and hours below.')}
/** The little round buttons for one app: a blocked app gets "allow" and "schedule", every other app gets "block" and "schedule". */
function appQuickButtons(dv,a,save){
 const box=h('div',{class:'qa'});
 const mk=function(glyph,cls,title,kind){const b=h('button',{type:'button',class:cls,title:title},glyph);b.onclick=function(){rememberScroll();sheetBack=scrollMem[viewKey()]||0;appQuick(dv,a,kind,save)};return b};
 if(appCategory(dv,a)==='block')box.append(mk('✓','ok','Allow '+(a.l||a.p),'allow'));
 else box.append(mk('✕','','Block '+(a.l||a.p),'block'));
 if(appCategory(dv,a)!=='broken')box.append(mk(svgIcon('lock','currentColor'),'','Lock '+(a.l||a.p)+': it stays on the phone but can’t be opened','lock'));
 box.append(mk(svgIcon('clock','currentColor'),'','Allow only at set times: '+(a.l||a.p),'schedule'));
 return box}
/** Which group an app is in on the Apps page: block / time (a daily limit or set hours) / allow / soft / default (no rule of its own). */
function appCategory(dv,a){
 const c=dv.config,st=c.screenTime||{},m=cur(dv,a.p);
 if(!m.mode&&appWaiting(dv,a.p))return 'waiting';
 if(m.mode==='block')return 'block';
 if(m.mode==='broken')return 'broken';
 if((st.appLimits||{})[a.p]||m.schedule)return 'time';
 if(m.mode==='allow')return 'allow';
 if(m.mode==='soft')return 'soft';
 return 'default'}
/** The groups, in the order they are shown. */
const APP_GROUPS_SHOWN=[['waiting','Waiting for you','Hidden on the phone until you allow them (new apps, or apps installed with a code).'],['allow','Allowed','Apps you allowed.'],['time','Time controlled','Apps with a daily limit or set hours.'],['block','Blocked','Apps that are switched off on the phone.'],['soft','Soft blocked','Not shown on the home screen, but still there.'],['broken','Locked','They stay on the phone but can’t be opened. For each one you choose what the child sees when they tap it.'],['default','No rule of their own','The general rules decide.']];
let appsShow='all';try{appsShow=localStorage.getItem('appsShow')||'all'}catch(e){}
function setAppsShow(v){appsShow=v;try{localStorage.setItem('appsShow',v)}catch(e){}render()}
const APP_LIMITS=[[0,'No limit'],[15,'15 minutes'],[30,'30 minutes'],[45,'45 minutes'],[60,'1 hour'],[90,'1.5 hours'],[120,'2 hours'],[180,'3 hours']];
/** Every setting of one app, in one card. Each change is saved at once. */
function appDetailCard(dv,a,save){
 const c=dv.config,st=c.screenTime=c.screenTime||{dailyLimit:0,bedtime:null,appLimits:{},exempt:[]};st.appLimits=st.appLimits||{};c.apps=c.apps||{};
 const name=a.l||a.p,now=cur(dv,a.p),mode=now.mode,sched=now.schedule;
 const card=h('div',{class:'card',style:'border-color:var(--primary)'});
 card.append(h('div',{class:'row',style:'flex-wrap:nowrap;align-items:center'},appIconEl(a,48),
  h('div',{class:'grow'},h('h2',{style:'margin:0'},name),h('div',{class:'mute small mono',style:'word-break:break-all'},a.p)),
  btn('Close','outline',function(){appSel=null;sheetTop=0;render();restoreScroll(scrollMem[viewKey()])})));
 const chips=h('div',{style:'margin-top:8px'});let anyChip=false;
 if(a.h){chips.append(h('span',{class:'chip warn'},'hidden on the phone now'));anyChip=true}
 const ov=(dv.overrides||{})[a.p];if(ov){chips.append(h('span',{class:'chip bad'},'set to "'+ov+'" on the phone itself: it overrides this until cleared in Controls'));anyChip=true}
 if(anyChip)card.append(chips);
 const gnote=googleNote(a.p);if(gnote)card.append(gnote);
 // 1. Can they open it?
 const setMode=function(v){
  if(v==='block'&&a.p==='com.google.android.googlequicksearchbox'&&!confirm("Block the Google app completely? It disappears from the phone, and Gemini, “Hey Google” and Android Auto need it, so they stop too. (To stop only Google and keep Gemini and Android Auto, choose “Our block page” or “Android not allowed” instead.)"))return;
  if(v==='')delete c.apps[a.p];
  else if(v==='allow')c.apps[a.p]={mode:'allow',label:name,schedule:sched||undefined};
  else c.apps[a.p]={mode:v,label:name};
  save(name+(v===''?': back to the default.':v==='allow'?': allowed.':v==='block'?': blocked.':v==='broken'?': locked now (the icon stays, it can’t be opened).':': soft blocked.'))};
 const seg=h('div',{class:'seg'});
 const tapNow=(c.apps[a.p]&&c.apps[a.p].onTap)||(c.blockAppeal===false?'plain':'screen');
 const modes=[['','Default',''],['allow','Allowed','']];if(c.homeScreen)modes.push(['soft','Soft block','']);modes.push(['broken:screen','Our block page','']);modes.push(['broken:plain','Android “not allowed”','']);modes.push(['block','Blocked','block']);
 for(const o of modes){
  const lock=o[0].indexOf('broken:')===0,way=lock?o[0].slice(7):'';
  const on=lock?(mode==='broken'&&tapNow===way):mode===o[0];
  const b=h('button',{type:'button',class:(on?'on ':'')+o[2]},o[1]);
  b.onclick=function(){if(on)return;
   if(lock){c.apps[a.p]={mode:'broken',label:name,onTap:way};save(name+(way==='screen'?': locked. Tapping it shows LockGuard’s own block page (they can ask you, say why, or use a code).':': locked. Tapping it only shows Android’s “not allowed” box. Our page never shows.'))}
   else setMode(o[0])};
  seg.append(b)}
 card.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Can they open it?'),h('div',{class:'mute'},'Blocked: it disappears from the phone. Our block page: it stays, but tapping it shows LockGuard’s page. Android “not allowed”: it stays, but only Android’s own box shows. Default: whatever your general rules say.')),seg));
 if(mode==='broken'&&tapNow==='screen')card.append(h('div',{class:'row',style:'margin-top:8px'},btn('Design its block page','tonal',function(){blockDesignFor=a.p;appSel=null;sheetTop=0;goMore('apps','blocking')})));
 // Its schedule: everything planned for this app (with Abe or here), each with a way to cancel it.
 const mine=(c.plans||[]).filter(function(p){return p.on!==false&&planApps(p).indexOf(a.p)>=0});
 if(mine.length){const sb=h('div',{class:'setting',style:'display:block'},h('div',{style:'font-weight:500'},'Its schedule ('+mine.length+')'));
  for(const p of mine)sb.append(h('div',{class:'row',style:'align-items:center;gap:8px;margin-top:6px'},h('div',{class:'grow small'},p.label||p.type),btn('Cancel','outline',function(){c.plans=c.plans.filter(function(x){return x.id!==p.id});save('Cancelled: '+(p.label||p.type)+'.')})));
  card.append(sb)}
 if(mode!=='block'&&mode!=='broken'){
  // 2. Time per day, with a custom amount.
  card.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Time per day'),h('div',{class:'mute'},'When it is used up the app closes until tomorrow. Pick a time or choose Custom.')),
   timeSelect(APP_LIMITS,st.appLimits[a.p]||0,function(m){if(m)st.appLimits[a.p]=m;else delete st.appLimits[a.p];save('Time limit for '+name+(m?': '+fmtMin(m)+' a day.':' removed.'))},1440)));
  // 3. Only at set times.
  card.append(simpleSwitch('Only at set times','Allowed only on these days and hours (the phone\'s own time). Hidden the rest of the time.',!!sched,function(on){
   if(on)c.apps[a.p]={mode:'allow',label:name,schedule:{days:[1,2,3,4,5],from:'08:00',to:'17:00'}};
   else c.apps[a.p]={mode:'allow',label:name};
   save(on?name+': allowed Monday to Friday 08:00 to 17:00. Change the days and hours below.':name+': no schedule.')}));
  if(sched){
   const days=h('div',{class:'days'});
   DAYS.forEach(function(L,i){const b=h('button',{type:'button',class:(sched.days||[]).includes(i)?'on':''},L);
    b.onclick=function(){const set=new Set(sched.days||[]);set.has(i)?set.delete(i):set.add(i);sched.days=[...set].sort();save('Days saved.')};days.append(b)});
   const from=h('input',{type:'time',value:sched.from||'08:00'}),to=h('input',{type:'time',value:sched.to||'17:00'});
   from.onchange=function(){sched.from=from.value||'08:00';save('Hours saved.')};to.onchange=function(){sched.to=to.value||'17:00';save('Hours saved.')};
   card.append(days,h('div',{class:'row',style:'margin:6px 0 10px'},h('span',{class:'mute'},'From'),from,h('span',{class:'mute'},'to'),to))}}
 else{
  // Blocked or looks broken: the settings that can't do anything now are shown grayed, with why and a one-tap fix.
  const why=mode==='block'?'blocked':'locked';
  const greyed=function(title,text){return h('div',{class:'setting',style:'opacity:.45;pointer-events:none'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},title),h('div',{class:'mute'},text)),h('span',{class:'chip'},'Off'))};
  const g=h('div',{style:'border:1px dashed var(--outline);border-radius:12px;padding:6px 10px;margin:8px 0'});
  g.append(greyed('Time per day','A daily time limit.'),greyed('Only at set times','Open only on chosen days and hours.'));
  g.append(h('div',{class:'row',style:'align-items:center;gap:8px;margin:6px 0 4px'},h('div',{class:'grow small'},'These don’t apply: '+name+' is '+why+', so it can’t be opened at all. Allow it first to use them.'),
   btn('Allow '+name,'tonal',function(){setMode('allow')})));
  g.onclick=function(e){if(!e.target.closest('button'))snack(name+' is '+why+'. Tap “Allow '+name+'” to use time limits and set times.')};
  card.append(g)}
 // 4. Internet for this app.
 if(!a.prot&&a.p!==SELF_PACKAGE&&!dv.isWindows&&!dv.isBrowser){
  const ai0=(c.appInternet||{})[a.p],nb0=(c.networkBlocklist||{})[a.p],skip0=!appFiltered(c,a.p);
  // A locked app is offline on the phone unless "Keep internet on while locked" is on: show what really applies.
  const lockedOff=((c.apps||{})[a.p]||{}).mode==='broken'&&(c.lockedInternet||[]).indexOf(a.p)<0;
  const curNet=lockedOff?'nonet':nb0?'nonet':ai0?ai0.mode:skip0?'skip':'normal';
  const ns=h('div',{class:'seg'});
  for(const o of [['normal','On, filtered',''],['skip','On, not filtered',''],['wifi','Wi-Fi only','']].concat(curNet==='hours'?[['hours','Set hours','']]:[]).concat([['nonet','Off','block']])){
   const b=h('button',{type:'button',class:(curNet===o[0]?'on ':'')+o[2]},o[1]);
   b.onclick=function(){
    if(lockedOff){snack(name+' is locked, so it is offline. Turn on “Keep internet on while locked” below to let it online.',1);return}
    if(curNet===o[0])return;
    if(o[0]==='hours'){goMore('internet','appnet');return}
    const s2=new Set(c.filterSkipApps||[]),nb=Object.assign({},c.networkBlocklist||{}),na=Object.assign({},c.appInternet||{});
    const fo=new Set(c.filterOnlyApps||[]);fo.delete(a.p);if(o[0]==='normal')fo.add(a.p);
    s2.delete(a.p);delete nb[a.p];delete na[a.p];if(o[0]==='skip')s2.add(a.p);if(o[0]==='nonet')nb[a.p]={paused:false};if(o[0]==='wifi')na[a.p]={mode:'wifi'};
    c.filterSkipApps=[...s2];c.filterOnlyApps=[...fo];c.networkBlocklist=nb;c.appInternet=na;
    save(o[0]==='nonet'?'Internet off for '+name+' (it still works offline).':o[0]==='wifi'?name+': internet on Wi-Fi only.':'Internet on for '+name+'.')};
   ns.append(b)}
  card.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Internet for this app'),h('div',{class:'mute'},'Filtered: the web filter applies to it. Not filtered: it skips the filter. Wi-Fi only: no mobile data. Off: it cannot go online but still works offline. Set hours: Internet → Internet for apps.'+(lockedOff?' Locked, so it is offline now: turn on “Keep internet on while locked” below to change this.':''))),ns))}
 // 4a. A locked app is offline by default (so nothing can load in it); this keeps one online (Google, for Android Auto and the Assistant).
 if(!a.prot&&a.p!==SELF_PACKAGE&&!dv.isWindows&&!dv.isBrowser&&((c.apps||{})[a.p]||{}).mode==='broken')card.append(simpleSwitch('Keep internet on while locked','A locked app is offline by default, so nothing can load in it, even something already on its way. Turn this on for an app that must stay online while locked, for example Google, so Android Auto and the Assistant keep working.',
  (c.lockedInternet||[]).indexOf(a.p)>=0,function(on){const s=new Set(c.lockedInternet||[]);if(on)s.add(a.p);else s.delete(a.p);c.lockedInternet=[...s];save(name+(on?' keeps its internet while locked.':' goes offline while locked.'))}));
 // 4b. Its own Update button: the new version it hands to LockGuard goes in at once (otherwise it waits for you).
 if(!a.s&&!a.prot&&a.p!==SELF_PACKAGE&&!dv.isWindows&&!dv.isBrowser)card.append(simpleSwitch('May update itself','When '+name+'\'s own Update button downloads a new version, it installs at once. Off: the new version waits for you (you get a request here, or they enter a one-time code). Only a real update of this same app is let through.',
  (c.selfUpdateApps||[]).indexOf(a.p)>=0,function(on){const s=new Set(c.selfUpdateApps||[]);if(on)s.add(a.p);else s.delete(a.p);c.selfUpdateApps=[...s];save(name+(on?' may update itself.':': updates wait for you.'))}));
 // 5. Websites blocked inside this app (the same list as Websites → Sites blocked in single apps).
 if(!a.prot&&a.p!==SELF_PACKAGE&&!dv.isWindows&&!dv.isBrowser)card.append(h('div',{class:'setting',style:'display:block'},h('div',{style:'font-weight:500'},'Websites blocked in this app'),
  h('div',{class:'mute'},'Sites '+name+' may not open, also inside its own built-in browser (for example youtube.com). Every other app keeps them. The same list is on the Websites page.'),appSitesEditor(dv,a.p,name,save)));
 // 6. Uninstall.
 if(!a.s&&!a.prot&&dv.packages.some(function(x){return x.p===a.p}))card.append(h('div',{class:'row',style:'margin-top:10px'},btn('Uninstall','danger',async function(){
  if(!confirm('Uninstall '+name+' from '+dv.name+'? This removes the app and its data from the phone.'))return;
  await call('POST','/api/devices/'+dv.id+'/command',{type:'uninstall',args:{packageName:a.p}});
  snack('Uninstall queued. The phone does it at its next check-in.');load()})));
 return card}
function essApps(box,dv){
 const c=dv.config;
 const save=async function(msg){try{await saveConfigFor(dv,msg)}catch(e){snack(e.message,1)}render();if(appSel)restoreScroll(sheetBack)};
 const s=search.toLowerCase();
 // Every app the phone shows an icon for, built-in ones too (YouTube, Chrome and so on are built in on most phones).
 const apps=dv.packages.filter(function(a){return a.p!==SELF_PACKAGE&&fuzzyHit(s,(a.l||'')+' '+a.p.split('.').join(' '))}).sort(function(a,b){return appRank(s,a)-appRank(s,b)||(a.l||a.p).localeCompare(b.l||b.p)});
  {const ex=typedApp(dv.packages,s);if(ex)apps.unshift(ex)}
 const cats={};for(const a of apps)(cats[appCategory(dv,a)]=cats[appCategory(dv,a)]||[]).push(a);
 // At the very top: search, and how to show the apps.
 const bar=h('div',{class:'card appsbar'},h('h2',null,'Apps on this phone ('+apps.length+')'));
 const q=h('input',{type:'text',placeholder:'Search this phone\'s apps',value:search,style:'flex:1;min-width:160px'});
 q.oninput=function(){search=q.value;const pos=q.selectionStart;render();const n=document.querySelector('#main input[placeholder="Search this phone\'s apps"]');if(n){n.focus();n.setSelectionRange(pos,pos)}};
 const seg=h('div',{class:'seg',style:'margin:0'});
 for(const o of [['list','List'],['tiles','Tiles']]){const b=h('button',{type:'button',class:appsView===o[0]?'on':''},o[1]);b.onclick=function(){if(appsView!==o[0])setAppsView(o[0])};seg.append(b)}
 // Sort: all apps in groups, or just one group. Always visible, with how many apps are in each.
 if(appsShow!=='all'&&!APP_GROUPS_SHOWN.some(function(g){return g[0]===appsShow}))appsShow='all';
 const chips=h('div',{class:'seg chipline'});
 const chipDefs=[['all','All',apps.length]].concat(APP_GROUPS_SHOWN.map(function(g){return [g[0],g[1],(cats[g[0]]||[]).length]}));
 for(const o of chipDefs){
  if(o[0]==='soft'&&!o[2]&&appsShow!=='soft')continue;
  const b=h('button',{type:'button',class:appsShow===o[0]?'on':''},o[1]+' ('+o[2]+')');
  b.onclick=function(){if(appsShow!==o[0])setAppsShow(o[0])};chips.append(b)}
 bar.append(h('div',{class:'row',style:'flex-wrap:wrap'},q,seg),chips,h('div',{class:'mute small',style:'margin-top:8px'},'Tap an app to change anything about it. The buttons beside it are shortcuts.'));
 box.append(bar);
 // New apps waiting for you.
 const pend=new Map();
 for(const p of ((dv.applied&&dv.applied.pending)||[])){const a=dv.packages.find(function(x){return x.p===p});pend.set(p,(a&&a.l)||p)}
 if(pend.size){
  const pc=h('div',{class:'card',style:'border-color:var(--primary)'},h('h2',null,'Waiting for your approval ('+pend.size+')'),h('div',{class:'mute'},'New apps stay hidden on the phone until you decide.'));
  for(const [pkg,label] of pend){
   pc.append(h('div',{class:'app'},appIconEl({p:pkg},40),h('div',{class:'grow'},h('div',{style:'font-weight:500'},label),h('div',{class:'mute small mono'},pkg),
    h('div',{class:'row',style:'margin-top:8px'},
     btn('Allow','',async function(){c.apps[pkg]={mode:'allow',label:label};await save('Allowed '+label+'. It appears on the phone '+pickup()+'.')}),
     btn('Block','danger',async function(){c.apps[pkg]={mode:'block',label:label};await save('Blocked '+label+'.')})))))}
  box.append(pc)}
 // The app that was tapped: all its settings.
 const sel=appSel&&dv.packages.find(function(x){return x.p===appSel});
 if(sel){const away=function(){appSel=null;sheetTop=0;render();restoreScroll(scrollMem[viewKey()])};box.append(appSheet(appDetailCard(dv,sel,save),away))}else appSel=null;
 // The apps themselves, in groups (or one group), as tiles or a list.
 const qsave=function(msg){return save(msg)};
 const drawApps=function(list0,into){
  if(appsView==='tiles'){
   const grid=h('div',{class:'tiles',style:'margin-top:0'});
   for(const a of list0){
    const f=appFacts(dv,a),first=f[0];
    const t=h('button',{type:'button',class:'tile'+(appSel===a.p?' sel':'')},appIconEl(a,52),h('span',{class:'nm'},a.l||a.p),
     h('span',{class:'st '+(first?first[1]:'')},first?first[0]+(f.length>1?' +'+(f.length-1):''):'\u00a0'));
    t.onclick=function(){rememberScroll();sheetBack=scrollMem[viewKey()]||0;appSel=a.p;sheetTop=0;render();restoreScroll(sheetBack)};
    grid.append(h('div',{class:'tilewrap'},t,appQuickButtons(dv,a,qsave)))}
   into.append(grid)}
  else{
   const list=h('div',{class:'ctls',style:'max-width:none;box-shadow:none'});
   for(const a of list0){
    const f=appFacts(dv,a);
    const row=h('button',{type:'button',class:'ctl'},appIconEl(a,40),h('span',{class:'grow'},h('span',{class:'ct'},a.l||a.p),
     h('span',{class:'mute small'},f.length?f.map(function(x){return x[0]}).join(' · '):'No rule of its own')),h('span',{class:'mute'},'›'));
    row.onclick=function(){rememberScroll();sheetBack=scrollMem[viewKey()]||0;appSel=a.p;sheetTop=0;render();restoreScroll(sheetBack)};
    list.append(h('div',{class:'ctlrow'},row,appQuickButtons(dv,a,qsave)))}
   into.append(list)}};
 if(!apps.length){
  box.append(h('div',{class:'card'},h('div',{class:'mute'},dv.packages.length?'No apps match.':'The phone has not reported its apps yet.')))}
 if(s&&apps.length){const holder=h('div',{class:'card'},h('h2',null,'Best matches ('+apps.length+')'),h('div',{class:'mute small',style:'margin-bottom:8px'},'The closest match is first.'));drawApps(apps,holder);box.append(holder)}
 else for(const g of APP_GROUPS_SHOWN){
  if(appsShow!=='all'&&appsShow!==g[0])continue;
  if(g[0]==='waiting'&&appsShow==='all'&&pend.size)continue; // already at the top, with Allow and Block
  const mine=cats[g[0]]||[];
  if(!mine.length&&appsShow==='all')continue;
  const holder=h('div',{class:'card'},h('h2',null,g[1]+' ('+mine.length+')'),h('div',{class:'mute small',style:'margin-bottom:8px'},g[2]));
  if(!mine.length)holder.append(h('div',{class:'mute'},'No apps here.'));else drawApps(mine,holder);
  box.append(holder)}
 renderPlayInstall(box,dv);
 // The general rules, below the apps.
 const rules=h('div',{class:'card'},h('h2',null,'Rules'));
 rules.append(simpleSwitch('New apps wait for my approval','A new app stays hidden until you allow it.',!!c.approveNew,function(on){c.approveNew=on;save(on?'New apps will wait for you.':'New apps appear by themselves.')}));
 box.append(rules);
 renderAppGroups(box,dv);
 box.append(h('div',{class:'card'},h('div',{class:'row'},btn('Other built-in packages (no icon on the phone)','outline',function(){goMore('apps','system')}))))}

/** A drop-down of times with a Custom choice: type any amount in minutes, hours or days. presets = [[minutes,label],...]; onset gets minutes. */
function timeSelect(presets,value,onset,maxMin){
 const wrap=h('span',{style:'display:inline-flex;flex-wrap:wrap;gap:6px;align-items:center'});
 const sel=h('select');for(const o of presets)sel.append(new Option(o[1],String(o[0])));
 sel.append(new Option('Custom…','__custom'));
 const v=Number(value)||0;
 if(!presets.some(function(o){return Number(o[0])===v})){sel.insertBefore(new Option(fmtMin(v),String(v)),sel.lastChild)}
 sel.value=String(v);
 const num=h('input',{type:'number',min:'1',placeholder:'amount',style:'width:90px;display:none'}),unit=h('select',{style:'width:auto;display:none'});
 for(const u of [['1','minutes'],['60','hours'],['1440','days']])unit.append(new Option(u[1],u[0]));
 const go=btn('Set','tonal',function(){const m=Math.round(Number(num.value)*Number(unit.value));if(!(m>=1)){num.focus();return}onset(Math.min(m,maxMin||1440))});go.style.display='none';
 sel.onchange=function(){
  if(sel.value==='__custom'){num.style.display=unit.style.display=go.style.display='';num.focus()}
  else{num.style.display=unit.style.display=go.style.display='none';onset(parseInt(sel.value,10))}};
 wrap.append(sel,num,unit,go);return wrap}

/* ----- Screen time, in the new look ----- */
function essTime(box,dv){
 renderUsage(box,dv);
 const st=dv.config.screenTime=dv.config.screenTime||{dailyLimit:0,bedtime:null,appLimits:{},exempt:[]};
 const save=async function(msg){try{await saveConfigFor(dv,msg||'Saved. The phone applies it '+pickup()+'.')}catch(e){snack(e.message,1)}render()};
 const card=h('div',{class:'card'},h('h2',null,'Limits'));
 const dl=timeSelect([[0,'No limit'],[30,'30 minutes'],[60,'1 hour'],[90,'1.5 hours'],[120,'2 hours'],[180,'3 hours'],[240,'4 hours'],[300,'5 hours'],[360,'6 hours'],[480,'8 hours']],st.dailyLimit||0,function(m){st.dailyLimit=m;save()},1440);
 card.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Screen time per day'),h('div',{class:'mute'},'When it is used up the phone locks until midnight. Emergency calls still work.')),dl));
 const bt=st.bedtime;
 card.append(simpleSwitch('Bedtime','The phone locks at night.',!!bt,function(on){st.bedtime=on?{days:[0,1,2,3,4,5,6],from:'21:00',to:'07:00'}:null;save(on?'Bedtime 21:00 to 07:00. Change the times below.':'Bedtime is off.')}));
 if(bt){
  const from=h('input',{type:'time',value:bt.from||'21:00'}),to=h('input',{type:'time',value:bt.to||'07:00'});
  from.onchange=function(){bt.from=from.value||'21:00';save()};to.onchange=function(){bt.to=to.value||'07:00';save()};
  card.append(h('div',{class:'row',style:'margin:4px 0 8px'},h('span',{class:'mute'},'Locked from'),from,h('span',{class:'mute'},'until'),to));
  const days=h('div',{class:'days'});
  ['S','M','T','W','T','F','S'].forEach(function(l,i){const on=(bt.days||[]).includes(i);const b=h('button',{type:'button',class:on?'on':''},l);
   b.onclick=function(){const set=new Set(bt.days||[]);on?set.delete(i):set.add(i);bt.days=[...set].sort();save()};days.append(b)});
  card.append(days)}
 box.append(card);
 renderSchedules(box,dv);
 renderSiteLimits(box,dv,st,save);
 renderSharedTime(box,dv);
 renderDayLimits(box,dv);
 renderChores(box,dv);
 const ml=h('button',{type:'button',class:'ctl slim'},h('span',{class:'grow'},h('span',{class:'ct'},'More limits'),h('span',{class:'mute'},'A different limit on some days, school time, apps that do not count')),h('span',{class:'mute'},'›'));
 ml.onclick=function(){goMore('time','limits')};
 box.append(h('div',{class:'card'},ml));
 renderFocusTimes(box,dv);
 renderQuietMode(box,dv)}

/* ----- YouTube, in the new look ----- */
function essYoutube(box,dv){
 const c=dv.config,cur=c.youtubeMode||'auto';
 const save=async function(msg){try{await saveConfigFor(dv,msg)}catch(e){snack(e.message,1)}render()};
 ytRequestsCard(box,dv,false,false);
 ytWhichCard(box,dv,'yt');
 const card=h('div',{class:'card'},h('h2',null,'What can they watch on YouTube?'),h('div',{class:'mute small'},'For our YouTube and for the browsers. Which YouTube they use (the real app or ours) is chosen above.'));
 card.append(choiceList([
  ['channels','Only what I allow','Only the channels and videos you pick. Everything else is blocked.'],
  ['restricted','Search and watch, restricted','No home feed, Shorts, suggestions or comments.'],
  ['auto','Follow the web level','Restricted on Moderate; only what you allow on the other levels.'],
  ['open','Open','YouTube as it is.'],
  ['blocked','Off','YouTube does not open at all.']],cur,function(v){c.youtubeMode=v;save('YouTube: '+(YT_CHOICES.find(function(x){return x[0]===v})||[0,v])[1]+'.')}));
 box.append(card);
 const rm=c.youtubeDns||'off';
 if(rm!=='off'){
  const note=h('div',{class:'card',style:'border-color:var(--warn)'},h('h2',null,'YouTube Restricted Mode is on ('+rm+')'),
   h('div',{class:'mute'},'It is forced on the whole phone (Browser and web, Safe browsing). YouTube itself then refuses some videos, even ones you allowed: they do not play and cannot be downloaded ("This video is restricted").'+(rm==='strict'?' Strict refuses the most.':'')));
  const row=h('div',{class:'row',style:'margin-top:8px'});
  if(rm==='strict')row.append(btn('Use Moderate instead','tonal',function(){c.youtubeDns='moderate';return save('YouTube Restricted Mode is now Moderate. Phones apply it '+pickup()+'.')}));
  row.append(btn('Turn Restricted Mode off','outline',function(){c.youtubeDns='off';return save('YouTube Restricted Mode is off. Allowed videos play normally.')}));
  note.append(row);box.append(note)}
 const sw2=h('div',{class:'card'},h('h2',null,'On the phone'));
 sw2.append(simpleSwitch('YouTube icon','A YouTube built into the LockGuard app. It follows the choice above.',!!c.youtubeAddon,function(on){c.youtubeAddon=on;save(on?'The YouTube icon appears at the next check-in.':'The YouTube icon is removed at the next check-in.')}));
 sw2.append(simpleSwitch('Let them search and ask','With "Only what I allow", search works and they can ask for a video or song.',!c.youtubeSearchOff,function(on){c.youtubeSearchOff=!on;save(on?'They can search and ask.':'Search is blocked.')}));
 if(!c.youtubeSearchOff){
  const pic=h('div',{class:'card'},h('h2',null,'Pictures in search results'),h('div',{class:'mute small'},'Search results are videos that are not allowed yet. They show a title and an "Ask for access" button. Choose what their picture (thumbnail) does.'));
  pic.append(choiceList([['hide','Hide the picture','A plain placeholder instead of the picture.'],['skin','Show it with skin covered','The picture shows, with any skin covered.'],['show','Show it as it is','Plain YouTube search: every result shows its normal picture. Nothing is covered.']],c.youtubeSearchPictures||'hide',function(v){c.youtubeSearchPictures=v;save(YT_SEARCH_PICS_SAVED[v])}));
  box.append(pic)}
 sw2.append(simpleSwitch('Let them download','Videos are saved on the phone and play with no internet. The same switch is on the YouTube Music page: it covers songs too.',c.downloadsOff!==true,function(on){c.downloadsOff=!on;save(on?'Downloads are on.':'Downloads are off.')}));
 sw2.append(simpleSwitch('Allow signing in to YouTube','Only if the child may use their own account.',c.youtubeSignIn===true,function(on){c.youtubeSignIn=on;save(on?'Signing in is allowed.':'Signing in is not allowed.')}));
 box.append(sw2);
 const sites=c.sites||{},nCh=Object.values(sites).filter(function(x){return x.type==='youtube'}).length;
 const more=h('div',{class:'card'});
 for(const r of [['Allowed channels and videos',nCh+(nCh===1?' channel':' channels')+' · find one and allow it',function(){goMore('youtube','yt')}]]){
  const b=h('button',{type:'button',class:'ctl slim'},h('span',{class:'grow'},h('span',{class:'ct'},r[0]),h('span',{class:'mute'},r[1])),h('span',{class:'mute'},'›'));b.onclick=r[2];more.append(b)}
 box.append(more)}

/* ----- YouTube Music, in the new look: its own page ----- */
const MUSIC_CHOICES=[
 ['auto','Same as YouTube','Follows the choice on the YouTube page.'],
 ['channels','Only the songs I approve','Only the music you approve plays. Anything else shows "Ask for this song" and sends you a request.'],
 ['restricted','Search and play, restricted','Search and play with YouTube\'s own filtering. Music only: no videos or channels.'],
 ['open','Open','Our YouTube Music as it is, with no limits from here.'],
 ['blocked','Off','Our YouTube Music does not open at all.']];
function essMusic(box,dv){
 const c=dv.config,cur=c.musicMode||'auto';
 const save=async function(msg){try{await saveConfigFor(dv,msg)}catch(e){snack(e.message,1)}render()};
 ytRequestsCard(box,dv,true,false);
 ytWhichCard(box,dv,'music');
 const card=h('div',{class:'card'},h('h2',null,'What can they play in our YouTube Music?'),h('div',{class:'mute small'},'Only for our YouTube Music icon. Which YouTube Music they use (the real app or ours) is chosen above. Needs the latest LockGuard on the phone.'));
 card.append(choiceList(MUSIC_CHOICES,cur,function(v){c.musicMode=v;save('YouTube Music: '+(MUSIC_CHOICES.find(function(x){return x[0]===v})||[0,v])[1]+'.')}));
 box.append(card);
 const sw2=h('div',{class:'card'},h('h2',null,'On the phone'));
 sw2.append(simpleSwitch('YouTube Music icon','Our own music-only icon.',c.youtubeMusicAddon===true,function(on){c.youtubeMusicAddon=on;save(on?'The YouTube Music icon appears at the next check-in.':'The YouTube Music icon is removed at the next check-in.')}));
 sw2.append(simpleSwitch('Let them download songs','Songs are saved on the phone as sound only and play with no internet. The same switch is on the YouTube page: it covers videos too.',c.downloadsOff!==true,function(on){c.downloadsOff=!on;save(on?'Downloads are on.':'Downloads are off.')}));
 box.append(sw2);
 const mpSel=h('select');
 for(const o of [['allowed','Only for songs you approved (recommended)'],['show','Always show'],['hide','Never show']])mpSel.append(new Option(o[1],o[0]));
 mpSel.value=c.musicPictures||'allowed';
 mpSel.onchange=function(){c.musicPictures=mpSel.value;save(mpSel.value==='allowed'?'Album art shows for approved songs only.':mpSel.value==='show'?'Song pictures are shown everywhere.':'Song pictures are hidden everywhere.')};
 box.append(h('div',{class:'card'},h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Song pictures'),h('div',{class:'mute'},'Album art in our YouTube Music icon.')),mpSel)));
 const nSongs=Object.values(c.sites||{}).filter(function(x){return isMusicUrl(x.url||'')}).length;
 const more=h('div',{class:'card'});
 for(const r of [['Approve music',nSongs+(nSongs===1?' song':' songs')+' allowed · find a song, an artist or an album',function(){goMore('music','music')}]]){
  const b=h('button',{type:'button',class:'ctl slim'},h('span',{class:'grow'},h('span',{class:'ct'},r[0]),h('span',{class:'mute'},r[1])),h('span',{class:'mute'},'›'));b.onclick=r[2];more.append(b)}
 box.append(more)}

/* ----- The front page, in the new look: one card for each device ----- */
function deviceCardNew(icon,name,sub,hash,chips,lines){
 const c=h('button',{type:'button',class:'dcard'},h('div',{class:'row',style:'flex-wrap:nowrap'},h('div',{class:'avatar'},svgIcon(icon,'currentColor')),h('div',{class:'grow'},h('div',{class:'ct'},name),h('div',{class:'mute small'},sub)),h('div',{class:'mute'},'›')));
 const ch=h('div',{style:'margin-top:10px;display:flex;flex-wrap:wrap;gap:6px 0'});for(const x of chips)if(x)ch.append(x);c.append(ch);
 for(const l of lines)if(l)c.append(h('div',{class:'mute small',style:'margin-top:8px'},l));
 c.onclick=function(){location.hash=hash};return c}
/**
 * Top of the Devices page: everything waiting for you, from every phone, in one place. Requests (sites, apps, YouTube, more time,
 * Play Store, messages, calls for help) have their own Approve / Dismiss buttons right here; below them, what needs your attention
 * (the last two days of tamper alerts and the phone problems that are still open). Nothing waiting shows one calm line.
 */
function renderInbox(m,only){
 const when=Date.now(),many=devices.length+browsers.length>1,groups=[];
 let nReq=0;
 for(const d of devices){
  if(only&&d.id!==only)continue;
  const col=h('div'),nMsg=(d.messages||[]).length;
  nReq+=(d.appRequests||[]).length+(d.siteRequests||[]).length+nMsg;
  renderSos(col,d);renderAppRequests(col,d);siteRequestsCard(col,d);
  if(nMsg){
   const mc=h('div',{class:'card',style:'border-color:var(--primary)'},h('h2',null,'Messages from the phone ('+nMsg+')'));
   for(const msg of d.messages.slice().reverse())mc.append(h('div',{class:'app'},h('div',{class:'grow'},h('div',null,msg.msg),h('div',{class:'mute small'},ago(msg.at))),
    btn('Dismiss','outline',async function(){await call('DELETE','/api/devices/'+d.id+'/messages?id='+encodeURIComponent(msg.id));load()})));
   col.append(mc)}
  if(col.children.length)groups.push([d.name,col])}
 for(const b of browsers){
  if(only&&b.id!==only)continue;
  const col=h('div');nReq+=(b.siteRequests||[]).length;
  renderRequestsCard(col,(b.siteRequests||[]).map(function(r){return{path:'/api/browsers/'+b.id+'/site-requests',deviceName:b.name,url:r.url,at:r.at,note:r.note,minutes:r.minutes}}),b);
  if(col.children.length)groups.push([b.name,col])}
 const notes=[];
 for(const d of devices){
  if(only&&d.id!==only)continue;
  for(const e of (d.events||[]))if((e.k==='security'||e.k==='watchdog')&&when-e.at<48*3600000)notes.push({d:d,at:e.at,text:String(e.m||'')});
  for(const p of healthProblems(d))if(p.level==='bad')notes.push({d:d,at:when,text:p.what})}
 notes.sort(function(a,b){return b.at-a.at});
 const n=nReq+notes.length;
 const head=h('div',{class:'card',style:n?'border-color:var(--primary)':''},h('h2',null,'Requests and notifications'+(n?' ('+n+')':'')));
 if(!n)head.append(h('div',{class:'mute'},'Nothing is waiting for you. When a phone asks for a website, an app, YouTube or more time, or something needs your attention, it shows up here.'));
 const wrap=h('div',{class:'inbox',style:'margin-bottom:14px'},head);
 for(const g of groups){if(many)wrap.append(h('div',{style:'font-weight:600;margin:12px 0 4px'},g[0]));wrap.append(g[1])}
 if(notes.length){
  const nc=h('div',{class:'card'},h('h2',null,'Needs your attention ('+notes.length+')'));
  for(const x of notes.slice(0,8)){
   const row=h('div',{class:'setting'},h('div',{class:'grow'},h('div',null,x.text),h('div',{class:'mute small'},(many?x.d.name+' · ':'')+(x.at===when?'right now':ago(x.at)))),btn('Open','tonal',function(){location.hash='device/'+x.d.id}));
   nc.append(row)}
  if(notes.length>8)nc.append(h('div',{class:'mute small',style:'margin-top:6px'},'and '+(notes.length-8)+' more, on each phone\'s page.'));
  wrap.append(nc)}
 m.append(wrap)}
/** How many things one phone (or Browser) has waiting: its requests and messages, plus its alerts from the last two days. */
function waitingFor(x){
 const when=Date.now();let n=(x.appRequests||[]).length+(x.siteRequests||[]).length+(x.messages||[]).length;
 if(x.events)for(const e of x.events)if((e.k==='security'||e.k==='watchdog')&&when-e.at<48*3600000)n++;
 if(x.events)for(const p of healthProblems(x))if(p.level==='bad')n++;
 return n}
/** Top of the Devices page: one short line to the Requests tab, instead of every request piled up above the phones. */
function renderInboxLink(m){
 let n=0;for(const d of devices)n+=waitingFor(d);for(const b of browsers)n+=(b.siteRequests||[]).length;
 const open=btn(n?'Open requests':'Open','tonal',function(){location.hash='requests'});
 m.append(h('div',{class:'card',style:(n?'border-color:var(--primary);':'')+'display:flex;align-items:center;gap:12px;margin-bottom:14px'},
  h('div',{class:'grow'},h('h2',{style:'margin:0'},'Requests'+(n?' ('+n+')':'')),h('div',{class:'mute small'},n?'Websites, apps, more time and messages waiting for you, by phone.':'Nothing is waiting for you.')),open))}
/** The Requests tab: a row of phones to pick from (with how many each has waiting), then that phone's requests, or all of them. */
let reqOnly=null;
function renderRequestsPage(m){
 const seg=h('div',{class:'seg',style:'margin:0 0 14px'});let all=0;const rows=[];
 for(const d of devices){const k=waitingFor(d);all+=k;if(k)rows.push([d.id,d.name,k])}
 for(const b of browsers){const k=(b.siteRequests||[]).length;all+=k;if(k)rows.push([b.id,b.name,k])}
 if(reqOnly&&!rows.some(function(r){return r[0]===reqOnly}))reqOnly=null;
 const pick=function(id,label){const b=h('button',{class:reqOnly===id?'on':''},label);b.onclick=function(){reqOnly=id;render()};seg.append(b)};
 pick(null,'All phones ('+all+')');
 for(const r of rows)pick(r[0],r[1]+' ('+r[2]+')');
 m.append(seg);
 renderInbox(m,reqOnly)}
function renderDevicesNew(m){
 const total=devices.length+browsers.length+windevices.length;
 const head=h('div',{class:'pagehead'},h('div',{class:'grow'},h('h1',null,'Devices'),h('div',{class:'sub'},total+(total===1?' device':' devices'))));
 const bar=h('div',{class:'toolbar'});
 const add=h('button',{class:'btn'},'Add device');add.onclick=function(){location.hash='codes'};
 bar.append(add,btn('Refresh','tonal',load),btn('Downloads','tonal',function(){location.hash='codes';setTimeout(function(){const x=document.getElementById('downloads');if(x)x.scrollIntoView({behavior:'smooth'})},120)}),btn('Recently deleted','tonal',function(){location.hash='deleted'}));head.append(bar);m.append(head);
 if(!total){m.append(h('div',{class:'card empty'},h('h2',null,'No devices yet'),h('p',{class:'mute'},'Press "Add device" to get a code for a phone or a Browser.')));return}
 renderInboxLink(m);
 const grid=h('div',{class:'dcards'});
 for(const d of devices){
  const reqs=(d.appRequests||[]).length+(d.siteRequests||[]).length;
  const bad=healthProblems(d).filter(function(x){return x.level==='bad'}).length;
  const bat=d.info&&d.info.battery;
  const st=(d.config||{}).screenTime||{},usage=d.usage||{},days=Object.keys(usage).sort().reverse();
  const today=days.length?usage[days[0]].total:null;
  grid.append(deviceCardNew('device',d.name,[((d.info&&[d.info.manufacturer,d.info.model].filter(Boolean).join(' '))||'Android phone'),(state.session.role==='admin'&&d.ownerId)?d.ownerId:''].filter(Boolean).join(' · '),'device/'+d.id,[
   d.syncPaused?h('span',{class:'chip warn'},'Paused'):h('span',{class:'chip '+(isOnline(d)?'ok':'bad')},h('span',{class:'dot'}),isOnline(d)?'Online':'Offline'),
   bat?h('span',{class:'chip '+(bat.pct<=15&&!bat.charging?'bad':'')},bat.pct+'%'+(bat.charging?' · charging':'')):null,
   lockedNow(d)?h('span',{class:'chip warn'},'Locked'):null,
   reqs?h('span',{class:'chip warn'},reqs+(reqs===1?' request':' requests')):null,
   bad?h('span',{class:'chip bad'},bad+(bad===1?' problem':' problems')):null,
   needsUpdate(d)?h('span',{class:'chip warn'},'Update'):null,
   viaChip(d)],[
   today!=null?'Screen time today: '+fmtMin(today)+(st.dailyLimit?' of '+fmtMin(st.dailyLimit):''):null,
   'Last seen '+ago(d.lastSeen)]))}
 for(const b of browsers)grid.append(deviceCardNew('globe','Browser',b.name+' · no LockGuard app on this phone','browser/'+b.id,[h('span',{class:'chip'},'Browser')],[b.lastSeen?'Last seen '+ago(b.lastSeen):null]));
 for(const w of windevices)grid.append(deviceCardNew('device',w.name,(w.info.hostname||'LockGuard')+' · Windows','win/'+w.id,[h('span',{class:'chip '+(w.filterOn||w.enabled?'ok':'')},w.filterOn?'Filter on':w.enabled?'Locked down':'No filter')],[w.lastSeen?'Last seen '+ago(w.lastSeen):null]));
 // Search: by name, owner or model; hides cards in place so typing never loses its place.
 const dq=h('input',{type:'text',placeholder:'Search devices by name, owner or model…',value:devSearch,style:'flex:1;min-width:200px'});
 const applyDq=function(){const w=dq.value.trim();for(const el of grid.children){const hit=!w||fuzzyHit(w,String(el.textContent||''));el.style.display=hit?'':'none'}};
 dq.oninput=function(){devSearch=dq.value;applyDq()};
 if(total>1)m.append(h('div',{class:'filters',style:'margin-bottom:12px'},dq));
 m.append(grid);
 applyDq();
 // Less used pages: quiet links, not buttons.
 const links=h('div',{class:'quietlinks'});
 const link=function(label,hash){const a=h('a',{href:'#'+hash},label);links.append(a)};
 if(state.session.role==='admin'){link('Server','server');link('Templates','templates');link('Activity','audit');link('Clients','clients');link('Settings','settings')}
 m.append(links)}

/* ---------- Server: the computer that runs this dashboard (the Raspberry Pi), and the Cloudflare backup ---------- */
let piInfo=null,piWifi=null,piLog='',piLoading=false,piOutages=null;
function fmtUp(sec){sec=Math.round(sec||0);const dd=Math.floor(sec/86400),hh=Math.floor(sec%86400/3600),mm=Math.floor(sec%3600/60);return dd?dd+' d '+hh+' h':hh?hh+' h '+mm+' min':mm+' min'}
async function loadServerPage(){
 if(piLoading)return;piLoading=true;
 piInfo=null;piWifi=null;piOutages=null;
 try{piInfo=await call('GET','/api/pi/status')}catch(e){piInfo={error:e.message}}
 if(piInfo&&!piInfo.error){try{piWifi=await call('GET','/api/pi/wifi')}catch(e){piWifi={error:e.message}}
  try{piOutages=await call('GET','/api/pi/outages')}catch(e){piOutages={error:e.message}}}
 piLoading=false;
 if(tab==='server')render()}
function renderServer(m){
 const s=state.server||{};
 const nPi=devices.filter(function(d){return d.via==='pi'}).length,nCf=devices.filter(function(d){return d.via==='cloudflare'}).length;
 // Which server is this page from.
 const top=h('div',{class:'card'},h('h2',null,s.runtime==='pi'?'This page comes from your Raspberry Pi':'This page comes from Cloudflare'));
 if(s.runtime==='pi')top.append(h('div',{class:'mute'},'The Pi is the main server. Cloudflare keeps a backup copy and takes over by itself if the Pi stops answering.'));
 else top.append(h('div',{class:'mute'},s.primary?(s.outage?'The phones could not reach the Raspberry Pi, so Cloudflare is saving their changes until the Pi is back.':'This is the backup copy. Your phones use the Raspberry Pi; Cloudflare takes over only if the Pi stops answering.'):'Cloudflare is the only server (no Raspberry Pi is set up).'));
 if(s.runtime!=='pi'&&s.primary)top.append(h('div',{class:'row',style:'margin-top:8px'},h('a',{class:'btn tonal',href:s.primary,style:'text-decoration:none'},'Open the Raspberry Pi dashboard')));
 m.append(top);
 if(s.primary){
  const ph=h('div',{class:'card'},h('h2',null,'Where the phones are connected'),h('div',{class:'mute'},nPi+(nPi===1?' phone is':' phones are')+' using the Raspberry Pi'+(nCf?', '+nCf+(nCf===1?' is':' are')+' using Cloudflare':'')+'. Phones on an older app version use Cloudflare until they update.'));
  for(const d of devices)ph.append(h('div',{class:'kv'},h('span',null,d.name),h('span',null,viaChip(d)||h('span',{class:'mute'},'not seen yet'),h('span',{class:'mute small',style:'margin-left:8px'},ago(d.lastSeen)))));
  m.append(ph)}
 if(s.runtime!=='pi'){return}
 if(!piInfo){m.append(h('div',{class:'card'},h('div',{class:'mute'},'Loading the Pi…')));loadServerPage();return}
 if(piInfo.error){m.append(h('div',{class:'card',style:'border-color:var(--error)'},h('div',null,'Could not read the Pi: '+piInfo.error),h('div',{class:'row',style:'margin-top:8px'},btn('Try again','tonal',loadServerPage))));return}
 const p=piInfo,hl=p.health||{};
 const pi=(p.polling||{});
 const hc=h('div',{class:'card'},h('h2',null,'Raspberry Pi'),
  h('div',{class:'row',style:'margin:6px 0'},btn('Refresh','tonal',loadServerPage)));
 hc.append(h('div',{class:'kv'},h('span',{class:'mute'},'Model'),h('b',null,hl.model||'unknown')),
  h('div',{class:'kv'},h('span',{class:'mute'},'Running for'),h('b',null,fmtUp(hl.uptimeSeconds)+' (server '+fmtUp(p.serverUptimeSeconds)+')')),
  h('div',{class:'kv'},h('span',{class:'mute'},'Temperature'),h('b',null,hl.cpuTempC!=null?hl.cpuTempC+' °C':'unknown')),
  h('div',{class:'kv'},h('span',{class:'mute'},'Memory free'),h('b',null,hl.memoryFreeMB+' of '+hl.memoryTotalMB+' MB')),
  h('div',{class:'kv'},h('span',{class:'mute'},'Storage free'),h('b',null,hl.diskFreeGB!=null?hl.diskFreeGB+' of '+hl.diskTotalGB+' GB':'unknown')),
  h('div',{class:'kv'},h('span',{class:'mute'},'Power'),h('b',{style:hl.power&&hl.power.ok?'':'color:var(--warn)'},hl.power&&hl.power.raw?(hl.power.ok?(hl.power.underVoltageSinceStart?'OK now (too low earlier since it started)':'Good'):'Too low right now: use the wall charger'):'unknown')),
  h('div',{class:'kv'},h('span',{class:'mute'},'Saved items'),h('b',null,String(p.entries))),
  h('div',{class:'kv'},h('span',{class:'mute'},'Version'),h('b',null,p.version||'unknown')));
 m.append(hc);
 m.append(h('div',{class:'card'},h('h2',null,'How often phones check in'),
  h('div',{class:'kv'},h('span',{class:'mute'},'While this dashboard is open'),h('b',null,'every '+pi.dashboardOpenSeconds+' seconds')),
  h('div',{class:'kv'},h('span',{class:'mute'},'Just after you change something'),h('b',null,'every '+pi.afterChangeSeconds+' seconds')),
  h('div',{class:'kv'},h('span',{class:'mute'},'Otherwise'),h('b',null,'every '+Math.round(pi.idleSeconds/60)+' minutes'))));
 // Wi-Fi.
 const w=piWifi||{};
 const wc=h('div',{class:'card'},h('h2',null,'Wi-Fi'));
 const now=p.wifi||{};
 wc.append(h('div',{class:'kv'},h('span',{class:'mute'},'Connected to'),h('b',null,now.state==='connected'?(now.ssid||now.connection)+(now.signal!=null?' · signal '+now.signal+'%':''):'not connected')),
  h('div',{class:'kv'},h('span',{class:'mute'},'Address on the network'),h('b',null,now.ip||'none')));
 wc.append(h('div',{style:'font-weight:500;margin-top:12px'},'Networks the Pi remembers'),h('div',{class:'mute small'},'It joins the highest one it can reach. If that one is gone, it moves to the next by itself.'));
 for(const n of (w.saved||[])){
  const row=h('div',{class:'app'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},n.name,n.active?h('span',{class:'chip ok',style:'margin-left:8px'},'connected'):null),h('div',{class:'mute small'},'priority '+n.priority)),
   h('div',{class:'row'},
    n.active?null:btn('Connect now','tonal',async function(){if(!confirm('Move the Pi to "'+n.name+'" now? If it cannot join, it goes back to a network it knows.'))return;await call('POST','/api/pi/wifi/connect',{name:n.name});snack('Switching… the dashboard may pause for a moment.');setTimeout(loadServerPage,8000)}),
    btn('Prefer','outline',async function(){const top=Math.max.apply(null,(w.saved||[]).map(function(x){return x.priority}).concat([0]));await call('POST','/api/pi/wifi/priority',{name:n.name,priority:top+10});snack('"'+n.name+'" is now the first choice.');loadServerPage()}),
    btn('Forget','danger',async function(){if(!confirm('Forget "'+n.name+'"?'))return;try{await call('DELETE','/api/pi/wifi?name='+encodeURIComponent(n.name));snack('Forgotten.');loadServerPage()}catch(e){snack(e.message,1)}})));
  wc.append(row)}
 if(!(w.saved||[]).length)wc.append(h('div',{class:'mute small',style:'margin-top:6px'},'None.'));
 wc.append(h('div',{style:'font-weight:500;margin-top:14px'},'Add a network'));
 const ssid=h('input',{type:'text',placeholder:'Network name',class:'grow'});
 const pw=h('input',{type:'password',placeholder:'Password (leave empty for an open network)',class:'grow'});
 const hid=h('input',{type:'checkbox'});const conn=h('input',{type:'checkbox'});
 wc.append(h('div',{class:'row',style:'margin-top:8px'},ssid,pw),
  h('label',{class:'row small',style:'margin-top:8px'},hid,'Hidden network'),
  h('label',{class:'row small',style:'margin-top:4px'},conn,'Switch to it now (otherwise the Pi uses it when it cannot reach a network it prefers)'),
  h('div',{class:'row',style:'margin-top:8px'},btn('Save network','',async function(){
   if(!ssid.value.trim()){snack('Type the network name.',1);return}
   if(conn.checked&&!confirm('Move the Pi to "'+ssid.value.trim()+'" now? If the password is wrong, it goes back to a network it knows.'))return;
   const r=await call('POST','/api/pi/wifi',{ssid:ssid.value.trim(),password:pw.value,hidden:hid.checked,connect:conn.checked});
   pw.value='';snack(r.message||'Saved.');setTimeout(loadServerPage,conn.checked?9000:500)})));
 const vis=(w.visible||[]).filter(function(v){return !(w.saved||[]).some(function(n){return n.name===v.ssid})}).slice(0,8);
 if(vis.length){wc.append(h('div',{style:'font-weight:500;margin-top:14px'},'Networks in range'));
  for(const v of vis){const b=h('div',{class:'row',style:'margin:4px 0'},h('span',{class:'grow'},v.ssid+'  ·  '+v.signal+'%  ·  '+(v.security||'open')),btn('Use this name','outline',function(){ssid.value=v.ssid;pw.focus()}));wc.append(b)}}
 wc.append(h('div',{class:'row',style:'margin-top:10px'},btn('Look for networks again','tonal',async function(){try{piWifi=await call('GET','/api/pi/wifi?rescan=1')}catch(e){snack(e.message,1)}render()})));
 m.append(wc);
 // Cloudflare backup.
 const r=p.replication||{};
 const bk=h('div',{class:'card'},h('h2',null,'Cloudflare backup'));
 if(!r.configured)bk.append(h('div',{class:'mute'},'The copy to Cloudflare is not set up.'));
 else{
  bk.append(h('div',{class:'kv'},h('span',{class:'mute'},'Last copy'),h('b',null,r.lastCopyAt?ago(r.lastCopyAt)+(r.lastCopyCount?' ('+r.lastCopyCount+' changes)':''):'not yet')),
   h('div',{class:'kv'},h('span',{class:'mute'},'Waiting to be copied'),h('b',null,String(r.pending||0)+' changes')),
   h('div',{class:'mute small',style:'margin:-2px 0 6px'},'Real changes (settings, codes, new phones) are copied within about 2 minutes. A phone\'s routine check-in ('+(r.routineWaiting||0)+' waiting) is copied only every few hours, because Cloudflare allows just 1,000 saves a day.'),
   h('div',{class:'kv'},h('span',{class:'mute'},'Cloudflare reachable'),h('b',null,r.backupReachable==null?'not checked yet':r.backupReachable?'yes':'no')),
   h('div',{class:'kv'},h('span',{class:'mute'},'Times Cloudflare was needed'),h('b',null,String(r.outagesRecovered||0))));
  if(r.lastError)bk.append(h('div',{class:'mute small',style:'margin-top:8px;color:var(--error)'},r.lastError));
  bk.append(h('div',{class:'row',style:'margin-top:10px'},btn('Copy now','tonal',async function(){const x=await call('POST','/api/pi/copy-now',{});snack(x.ok?'Copied.':'It did not work: '+JSON.stringify(x.result||x),!x.ok);loadServerPage()})))}
 m.append(bk);
 // How much of Cloudflare's free allowance is used, and what happens when it runs out.
 const u=r.usage;
 if(r.configured&&u&&u.limits){
  const dayEnd=Date.parse(u.day+'T00:00:00Z')+86400000;
  const uc=h('div',{class:'card'},h('h2',null,'Cloudflare free plan: today'),
   h('div',{class:'mute'},'What this Raspberry Pi has used on Cloudflare since its day began. Cloudflare\'s day ends at '+hhmm(dayEnd)+leftTxt(dayEnd)+' (midnight UTC); everything starts again from zero then.'));
  if(u.since&&u.since>Date.parse(u.day+'T00:00:00Z')+120000)uc.append(h('div',{class:'mute small',style:'color:var(--warn);margin-top:4px'},'This Pi started counting at '+hhmm(u.since)+', so what it used on Cloudflare earlier today is not in these numbers. Cloudflare\'s own count is higher.'));
  const use=function(label,used,limit,help){
   const pct=Math.min(100,Math.round(used*100/limit));
   uc.append(h('div',{class:'kv'},h('span',null,label),h('b',null,used.toLocaleString()+' of '+limit.toLocaleString()+' ('+pct+'%)')),
    h('div',{class:'use'+(pct>=90?' bad':pct>=50?' warn':'')},h('i',{style:'width:'+pct+'%'})));
   if(help)uc.append(h('div',{class:'mute small',style:'margin:-6px 0 10px'},help))};
  use('Saves (writes)',u.writes,u.limits.writes,'This is the one that runs out first.');
  use('Requests',u.requests,u.limits.requests);
  use('Reads',u.reads,u.limits.reads);
  use('Deletes',u.deletes,u.limits.deletes);
  use('Lists',u.lists,u.limits.lists);
  uc.append(h('div',{style:'font-weight:500;margin-top:8px'},'What makes Cloudflare stop?'),
   h('div',{class:'mute small'},'When one of these reaches its limit, Cloudflare refuses that kind of action until its day ends. The first to go is saves, at 1,000 a day. Then the backup copy stops being updated, and a phone that had to use Cloudflare (because the Pi did not answer it) cannot get the changes you make on the dashboard. While the Raspberry Pi is working, phones using it are not affected.'),
   h('div',{class:'mute small',style:'margin-top:6px'},'Cloudflare\'s own warning email can show a higher number than this page: phones that fell back to Cloudflare use it too, and only Cloudflare counts those.'));
  m.append(uc)}
 // When the Raspberry Pi was off or restarted, and when phones could not reach it.
 const oc=h('div',{class:'card'},h('h2',null,'Outage history'),
  h('div',{class:'mute'},'When the Raspberry Pi was off or restarted, and when a phone could not reach it and used Cloudflare, with the likeliest reason. The last 100 are kept on the Pi.'));
 if(!piOutages)oc.append(h('div',{class:'mute small',style:'margin-top:8px'},'Loading…'));
 else if(piOutages.error)oc.append(h('div',{class:'mute small',style:'margin-top:8px;color:var(--error)'},'Could not read it: '+piOutages.error));
 else if(!(piOutages.outages||[]).length)oc.append(h('div',{class:'mute small',style:'margin-top:8px'},'Nothing yet. Every restart and every time a phone had to use Cloudflare shows up here from now on.'));
 else for(const e of piOutages.outages){
  const span=Math.max(0,Math.round(((e.to||e.from)-e.from)/1000));
  oc.append(h('div',{class:'app'},h('div',{class:'grow'},
   h('div',{style:'font-weight:500'},e.title,e.planned?h('span',{class:'chip',style:'margin-left:8px'},'planned'):null),
   h('div',{class:'mute small'},new Date(e.from).toLocaleString([],{weekday:'short',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})+' · '+(span<90?'a moment':fmtUp(span))),
   h('div',{class:'small',style:'margin-top:4px'},e.detail||''),
   e.phonesUsedCloudflare&&e.kind!=='network'?h('div',{class:'mute small',style:'margin-top:2px'},'Phones used Cloudflare during this.'):null)))}
 m.append(oc);
 // Public address.
 const ts=p.tailscale||{};
 m.append(h('div',{class:'card'},h('h2',null,'Address'),
  h('div',{class:'kv'},h('span',{class:'mute'},'Public address'),h('b',null,p.publicUrl||s.primary||'not set')),
  h('div',{class:'kv'},h('span',{class:'mute'},'Tailscale'),h('b',null,ts.installed?(ts.state||'unknown')+(ts.name?' · '+ts.name:''):'not installed')),
  h('div',{class:'kv'},h('span',{class:'mute'},'Cloudflare address'),h('b',null,p.backupUrl||'not set'))));
 // Restart + log.
 const rc=h('div',{class:'card'},h('h2',null,'Restart'),h('div',{class:'mute'},'Restarting the server takes a few seconds. Restarting the Pi takes about a minute. Phones keep their rules meanwhile, and use Cloudflare if they need to.'));
 rc.append(h('div',{class:'row',style:'margin-top:8px'},
  btn('Restart the server','tonal',async function(){if(!confirm('Restart the dashboard server now?'))return;await call('POST','/api/pi/restart',{});snack('Restarting. This page comes back in a few seconds.')}),
  btn('Restart the Pi','danger',async function(){if(!confirm('Restart the whole Raspberry Pi? It is back in about a minute.'))return;await call('POST','/api/pi/reboot',{});snack('Restarting the Pi…')})));
 m.append(rc);
 const lg=h('div',{class:'card'},h('h2',null,'Log'));
 lg.append(h('div',{class:'row',style:'margin-top:6px'},btn(piLog?'Refresh the log':'Show the log','tonal',async function(){try{piLog=(await call('GET','/api/pi/log?lines=120')).text||'(empty)'}catch(e){piLog='Could not read the log: '+e.message}render()})));
 if(piLog)lg.append(h('pre',{class:'cmd',style:'max-height:360px;overflow:auto'},piLog));
 m.append(lg)}

/** A quiet refresh for the Raspberry Pi: no limits there, so the dashboard keeps itself up to date every few seconds,
 *  but only while nothing is being typed or edited, so it never gets in the way. */
async function liveRefresh(){
 if(document.hidden||!state||!state.server||state.server.runtime!=='pi')return;
 if(tab!=='devices'&&tab!=='server')return;
 if(remoteOn)return; // redrawing would end a remote-control session
 const ae=document.activeElement;
 if(ae&&/^(INPUT|SELECT|TEXTAREA)$/.test(ae.tagName||''))return;
 if(document.querySelector&&document.querySelector('dialog[open]'))return;
 try{
  const d=await call('GET','/api/devices');
  const same=JSON.stringify(d)===JSON.stringify(devices);
  if(same)return;
  const ae2=document.activeElement;if(ae2&&/^(INPUT|SELECT|TEXTAREA)$/.test(ae2.tagName||''))return;
  if(remoteOn)return; // remote control may have started while this was on its way: redrawing now would end it at once
  devices=stampBase(d);if(tab==='devices')render()}catch(e){}}

load().catch(function(e){snack(e.message,1);document.getElementById('main').textContent='Could not load: '+e.message});
// Every 5 minutes, not 60 seconds -- each of these three calls reads every device from Workers KV
// (one get() per device), and a dashboard tab left open all day was the main thing actually burning
// through the free tier's ~100,000 reads/day cap. Any action you take still reloads immediately on
// its own, so this interval is only about catching changes from elsewhere (another tab, a phone).
// Never while remote control runs: redrawing the page would end the session.
setInterval(function(){if(document.hidden||remoteOn)return;
 call('GET','/api/devices').then(function(d){if(remoteOn)return;devices=stampBase(d);if(tab==='devices')render()}).catch(function(){});
 call('GET','/api/browsers').then(function(b){if(remoteOn)return;for(const x of b)x.isBrowser=true;browsers=stampBase(b);if(tab==='devices')render()}).catch(function(){});
 call('GET','/api/windevices').then(function(w){if(remoteOn)return;windevices=w;if(tab==='devices')render()}).catch(function(){});
},300000);
// The Raspberry Pi has no limits, so there the dashboard keeps itself fresh every few seconds (see liveRefresh).
setInterval(liveRefresh,5000);`;
