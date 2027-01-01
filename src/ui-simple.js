// The simple page of a phone: what is locked, and five things to set, each with a few plain choices. Part of the dashboard page (see ui.js, which puts
// the parts together). Plain page script and CSS: no imports here. It has no settings of its own: every choice fills in the ordinary settings, so the
// other two looks and Abe always show the same, and everything it does not show is under "All settings".
export const UI_SIMPLE = String.raw`
/* ---------- simple look ---------- */
let simplePage=''; // '' (the five lines), or 'apps', 'web', 'pics', 'yt', 'time', 'ask' (requests), 'all'
function openSimple(p){rememberScroll();planUi=null;simplePage=p;simpleTopic='';setDeviceSection(null);render();window.scrollTo(0,0)}
/** Where All settings, Apps, Time and Web go from the bar at the bottom: in the simple look to the simple pages. */
function goOrSimple(sec,p){if(uiMode==='simple')openSimple(p);else goTo(sec)}

function simpleLocks(col,d){
 const c=d.config,ways=openWays(d),open_=ways[0],left=ways[1],n=open_.length;
 const paused=(c.restrictionsOffUntil||0)>Date.now(),bad=n||paused;
 const det=h('details',{class:'locks'+(bad?' part':''),open:open['simple-locks']?'':null});det.ontoggle=function(){open['simple-locks']=det.open};
 det.append(h('summary',null,svgIcon('lock','currentColor'),h('span',{class:'grow'},h('span',{class:'ct'},paused?'All rules are off right now':n?(n===1?'1 way around the filter is open':n+' ways around the filter are open'):'Locked'),
  h('span',null,paused?'Until '+hl(c.restrictionsOffUntil):n?open_.map(function(x){return x[1]}).join(', '):left.length?'You left '+left.length+' open on purpose':'The known ways around the filter are closed'))));
 const list=h('ul');
 for(const x of open_)list.append(h('li',{class:'no'},x[1]));
 for(const x of left)list.append(h('li',{class:'no'},x[1]+' (left open by you)'));
 for(const x of CORE_LOCKS)if(!open_.concat(left).some(function(y){return y[0]===x[0]}))if(!openByPlan(d,x[0]))list.append(h('li',null,x[1]));
 det.append(list);
 if(CORE_LOCKS.some(function(x){return openByPlan(d,x[0])}))det.append(h('div',{class:'small'},INSTALLS_OK));
 if((n||left.length)&&can('security')){
  if(n&&open_.some(function(x){return x[0]==='debuggingDisabled'}))det.append(h('div',{class:'small'},'Locking Developer options also stops a computer from working with this phone.'));
  det.append(h('div',{class:'row',style:'gap:8px;flex-wrap:wrap'},n?btn(n===1?'Close it':'Close all '+n,'',function(){return closeWays(d,open_)}):btn(left.length===1?'Close it after all':'Close them after all','tonal',function(){return closeWays(d,left)}),
   n?btn('Leave '+(n===1?'it':'them')+' open','outline',function(){return leaveWays(d,open_)}):null))}
 col.append(det)}

async function simpleSave(d,msg){try{await saveConfigFor(d,msg)}catch(e){snack(e.message,1);await load();return false}render();return true}

/* ----- apps ----- */
const SIMPLE_APPS=[['pick','Only the ones I pick','Every other app is closed until you say yes.'],['some','Most apps, some kinds closed','You choose the kinds below.'],['all','All apps','']];
function simpleAppsNow(c){return c.blockUnlisted?'pick':(c.blockAppGroups||[]).length?'some':'all'}
function setSimpleApps(c,v){
 c.blockUnlisted=v==='pick';
 if(v==='all')c.blockAppGroups=[];
 if(v==='some'&&!(c.blockAppGroups||[]).length)c.blockAppGroups=['around','social','messaging','dating']}
let simpleFind='',simpleBy='all'; // the search on the Apps page; 'all' (A to Z) or 'kind'
/** Is it closed, whatever closes it? What the parent chose for this app counts at once, before the phone has picked it up. */
function appShut(d,p){const r=d.applied||{},own=((d.config||{}).apps||{})[p]||{};if(own.mode==='block'||own.mode==='broken')return true;if(own.mode==='allow'&&!own.schedule&&!own.until)return false;return (r.hide||[]).indexOf(p)>=0||(r.crashApps||[]).indexOf(p)>=0}
/** Why, in a few words: "Closed by you", "New: waits for you", "Closed: Browsers". */
function appSays(d,a){
 const c=d.config,own=(c.apps||{})[a.p]||{},r=d.applied||{};
 if(pausedUntil(d,a.p))return 'Paused until '+hhmm(pausedUntil(d,a.p));
 if((r.pending||[]).indexOf(a.p)>=0)return 'New: waits for your OK';
 if(appShut(d,a.p))return own.mode==='block'||own.mode==='broken'?'Closed by you':(c.blockAppGroups||[]).indexOf(a.kind)>=0?'Closed: '+kindName(a.kind):'Closed';
 const t=appTimeWords(d,a.p);if(own.until)t.unshift('Open until '+hhmm(own.until));return t.length?t.join(' · '):'Open'}
/** The apps a parent can open and close, and how many are closed. */
function simpleApps(d){return (d.packages||[]).filter(function(a){return a.p!=='com.familymdm.agent'&&!a.prot&&!a.protected})}
function appsLine(d){const all=simpleApps(d),n=all.filter(function(a){return appShut(d,a.p)}).length;return simpleAppsNow(d.config)==='pick'?'Only the ones I pick':!all.length?'No apps reported yet':n?n+' closed, '+(all.length-n)+' open':'All open'}
/** Opens or closes one app. Closed = it stays where it is and shows our page. */
function setAppOpen(d,a,on){
 const c=d.config;c.apps=Object.assign({},c.apps);
 c.apps[a.p]=on?{mode:'allow',label:a.l||a.p}:{mode:'broken',onTap:'screen',label:a.l||a.p};if(on)ytLetThrough(d,a.p);
 return simpleSave(d,(a.l||a.p)+(on?' is open. The phone picks it up ':' is closed. The phone picks it up ')+pickup()+'.')}
function simpleAppLine(d,a){
 const b=h('button',{type:'button',class:'grow plain'},h('div',{class:'ct'},a.l||a.p),h('div',{class:'mute small'},appSays(d,a)));b.onclick=function(){appSel=a.p;sheetTop=0;render()};
 return h('div',{class:'papp','data-find':((a.l||'')+' '+a.p+' '+kindName(a.kind||'')).toLowerCase()},appIconEl(a,44),b,appEnd(d,a,b.onclick))}
/** The same app as a square: icon, name, and the same end as its line in the list: a switch while it opens, or how it is blocked. A tap on the icon opens everything about it. */
function simpleAppTile(d,a){
 const shut=appShut(d,a.p),says=appSays(d,a),b=h('button',{type:'button',class:'plain ptop',title:(a.l||a.p)+': '+says},h('span',{class:'lico'},appIconEl(a,60),shut?h('span',{class:'lbadge'},svgIcon('lock','currentColor')):null),h('span',{class:'lname'},a.l||a.p),says==='Open'||says==='Closed'?null:h('span',{class:'mute small'},says));
 b.onclick=function(){appSel=a.p;sheetTop=0;render()};
 return h('div',{class:'papp ptile'+(shut?' shut':''),'data-find':((a.l||'')+' '+a.p+' '+kindName(a.kind||'')).toLowerCase()},b,h('div',{class:'pend'},appEnd(d,a,b.onclick)))}
function appSquares(){try{return localStorage.getItem('appsAs')!=='list'}catch(e){return true}}
/** At the end of its line: a switch while it opens. A blocked app has no switch, it says what somebody sees who taps it. */
function appEnd(d,a,go){
 if(!appShut(d,a.p))return sw(true,function(on){return setAppOpen(d,a,on)});
 const b=h('button',{type:'button',class:'shuttag'},((d.applied||{}).crashApps||[]).indexOf(a.p)>=0||((d.config.apps||{})[a.p]||{}).mode==='broken'?'Blocked by our screen':'Hidden from the phone');b.onclick=go;return b}
function simpleAppsPage(box,d){
 const c=d.config,cur=simpleAppsNow(c),apps=simpleApps(d).sort(function(x,y){return (x.l||x.p).localeCompare(y.l||y.p)});
 const closed=apps.filter(function(a){return appShut(d,a.p)}).length;
 box.append(h('div',{class:'mute',style:'margin:2px 0 10px'},(apps.length-closed)+' open, '+closed+' closed. Tap an app to set its time or pause it.'));
 const q=h('input',{type:'text',class:'planfind',placeholder:'Find an app',value:simpleFind}),lists=h('div');
 const seg=h('div',{class:'seg'});for(const o of [['all','All apps'],['kind','By kind']]){const b=h('button',{type:'button',class:simpleBy===o[0]?'on':''},o[1]);b.onclick=function(){simpleBy=o[0];render()};seg.append(b)}
 const sq=appSquares(),view=h('button',{type:'button'},sq?'Show as a list':'Show as squares');view.onclick=function(){try{localStorage.setItem('appsAs',sq?'list':'squares')}catch(e){}render()};seg.append(view);
 const each=function(l,list){for(const a of list)l.append(sq?simpleAppTile(d,a):simpleAppLine(d,a));return l};
 if(inSimple(d)){const b=h('button',{type:'button'},'App settings');b.onclick=function(){openSimple('c:apps')};seg.append(b)}
 const hunt=function(){const w=simpleFind.trim().toLowerCase();for(const g of lists.children){let n=0;for(const e of (g.querySelectorAll?g.querySelectorAll('.papp'):[])){const hit=e.getAttribute('data-find').indexOf(w)>=0;e.style.display=hit?'':'none';if(hit)n++}g.style.display=n||!w?'':'none';if(w&&n&&g.tagName==='DETAILS')g.open=true}};
 const more=sysHits(d,function(){return simpleFind},function(l){const x=h('div',{class:'papps'});for(const a of l){const b=h('button',{type:'button',class:'papp plain approw'},appIconEl(a,44),h('span',{class:'grow'},h('span',{class:'ct'},a.l||a.p),h('span',{class:'mute small'},a.p)),h('span',{class:'chev'},'›'));b.onclick=function(){appSel=a.p;sheetTop=0;render()};x.append(b)}return x});
 q.oninput=function(){simpleFind=q.value;hunt();more.paint()};
 box.append(q,seg,lists,more.el);
 if(simpleBy==='all')lists.append(each(h('div',{class:sq?'ptiles':'papps'}),apps));
 else{
  const names=((state&&state.appKinds)||[]).concat([['basic','Parts of the phone'],['builtin','Came with the phone'],['','Not on any list']]);
  for(const k of names){
   const mine=apps.filter(function(a){return (a.kind||'')===k[0]});if(!mine.length)continue;
   const withGames=k[0]==='gambling'&&(c.blockAppGroups||[]).indexOf('games')>=0,shut=withGames||(c.blockAppGroups||[]).indexOf(k[0])>=0,n=mine.filter(function(a){return appShut(d,a.p)}).length,real=['basic','builtin',''].indexOf(k[0])<0;
   const det=h('details',{class:'trule kindbox',open:open['sk-'+k[0]]?'':null});det.ontoggle=function(){open['sk-'+k[0]]=det.open};
   const icons=h('span',{class:'kicons'});for(const a of mine.slice(0,4))icons.append(appIconEl(a,26));
   const s=real?sw(!shut,function(on){if(withGames){snack(GAMBLING_TOO,1);render();return}const set=new Set(c.blockAppGroups||[]);if(on)set.delete(k[0]);else set.add(k[0]);c.blockAppGroups=[...set];return simpleSave(d,k[1]+(on?' are open.':' are closed, new ones too.')+(k[0]==='ai'?aiSitesToo(c,!on):'')+' The phone picks it up '+pickup()+'.')}):null;
   if(s)s.onclick=function(e){e.stopPropagation()};
   det.append(h('summary',null,icons,h('span',{class:'grow'},h('span',{class:'ct'},k[1]),h('span',{class:'mute'},mine.length+(mine.length===1?' app':' apps')+(n?', '+n+' closed':'')+(real?shut?' · all closed, new ones too':'':''))),s,h('span',{class:'chev'},'›')));
   const l=each(h('div',{class:sq?'ptiles':''}),mine);det.append(h('div',{class:'tbody'},l));lists.append(det)}}
 setTimeout(function(){hunt();more.paint()},0);
 box.append(h('h2',{class:'planh'},'New apps and the rest'),h('div',{class:'card'},
  simpleSwitch('New apps wait for my OK','',!!c.approveNew,function(on){c.approveNew=on;simpleSave(d,on?'New apps will wait for you.':'New apps open by themselves.')}),
  simpleSwitch('Only the apps I switch on','Everything else is closed, also what is installed later.',cur==='pick',function(on){
   if(on&&!confirm('Close every app that you did not switch on yourself? Phone, messages, camera and clock keep working.')){render();return}
   setSimpleApps(c,on?'pick':(c.blockAppGroups||[]).length?'some':'all');simpleSave(d,on?'Only the apps you switch on stay open.':'Apps are open unless you close them.')})));
 const sel=pickedApp(d);
 if(sel)box.append(appSheet(appDetailCard(d,sel,function(msg){return simpleSave(d,msg)}),function(){appSel=null;sheetTop=0;render()}))}

/* ----- internet ----- */
const SIMPLE_WEB=[['none','No websites','No browser and no web pages inside apps. The apps themselves keep working.'],['allow','Only sites I allow','Anything else can be asked for.'],['filter','Filtered','You choose which kinds of sites are closed.'],['open','Open, except adult sites','']];
/** The kinds of sites, as the plans name them (SITE_KINDS in plans.js). */
const SIMPLE_KINDS=[['adult','Adult'],['gambling','Gambling'],['drugs','Drugs'],['scams','Scams'],['piracy','Piracy'],['social','Social media'],['news','News'],['shopping','Shopping'],['games','Games'],['video','Video'],['dating','Dating'],['ai','AI']];
/** AI apps closed or opened: AI websites go along, where the filter has kinds to close. */
function aiSitesToo(c,on){const f=c.browserFilter||'off';if(f==='off')return '';const key=f==='custom'?'filterKinds':'filterExtras',now=new Set(c[key]||(f==='custom'?['adult']:[]));if(now.has('ai')===on)return '';if(on)now.add('ai');else now.delete('ai');c[key]=[...now];return on?' AI websites are closed too.':' AI websites are open too.'}
/** What each kind is, in a few words. */
const KIND_SAYS={adult:'Nudity and other adult content. Always closed.',gambling:'Casinos, betting, lotteries',drugs:'Selling or promoting them, vaping too',scams:'Phishing, fraud and viruses',piracy:'Illegal downloads',social:'Facebook, Instagram, TikTok, X',news:'CNN, BBC and thousands more',shopping:'Amazon, Temu, eBay and thousands more',games:'Roblox, Steam, Fortnite and more',video:'Netflix, Disney+, Twitch and more',dating:'Dating sites',ai:'ChatGPT, Gemini, Claude and others'};
const SIMPLE_BAD=['adult','gambling','drugs','scams','piracy'];
/** The kinds that are closed now, whichever of the filter levels does it. */
function simpleKinds(c){const f=c.browserFilter||'off';if(f==='custom')return (c.filterKinds||['adult']).slice();
 return SIMPLE_KINDS.map(function(k){return k[0]}).filter(function(k){return SIMPLE_BAD.indexOf(k)>=0||(f==='strict'&&k==='social')||(c.filterExtras||[]).indexOf(k)>=0})}
function simpleWebNow(c){
 const f=c.browserFilter||'off';
 if(f==='off')return (c.blockAppGroups||[]).indexOf('browsers')>=0&&!c.browserAddonEnabled?'none':'allow';
 if(c.openWeb||c.networkFilterOff)return 'free';
 const k=simpleKinds(c);return !k.length?'free':k.length===1&&k[0]==='adult'?'open':'filter'}
function setSimpleWeb(c,v){
 const was=simpleWebNow(c),groups=(c.blockAppGroups||[]).filter(function(k){return k!=='browsers'});
 c.openWeb=false;c.networkFilterOff=false;c.adultListOff=false;c.safeSearch=true;c.safeSearchOff=false;
 if(v==='none'){c.browserFilter='off';c.inAppBrowsers='all';c.browserAddonEnabled=false;c.blockAppGroups=groups.concat(['browsers']);return}
 if(was==='none'){c.blockAppGroups=groups;c.inAppBrowsers='off';c.browserAddonEnabled=true}
 if(v==='allow'){c.browserFilter='off';return}
 const had=was==='filter'?simpleKinds(c):SIMPLE_BAD.concat(['dating']);
 c.browserFilter='custom';c.filterKinds=v==='open'?['adult']:had}
function simpleWebPage(box,d){
 const c=d.config,cur=simpleWebNow(c);
 box.append(h('div',{class:'card'},choiceList(cur==='free'?SIMPLE_WEB.concat([['free','No filter','Every site opens.']]):SIMPLE_WEB,cur,function(v){
  if((cur==='none'||cur==='allow')&&(v==='filter'||v==='open')&&!confirm('This opens the web, except the kinds of sites that are closed. No filter catches everything. Go on?'))return;
  setSimpleWeb(c,v);simpleSave(d,'Saved. The phone picks it up '+pickup()+'.')},'Internet')));
 if(cur==='filter'||cur==='open'){
  const shut=simpleKinds(c);
  box.append(h('div',{class:'card'},h('h2',null,'Kinds of sites'),h('div',{class:'mute',style:'margin-bottom:12px'},'Switch on what should be closed. A site you opened yourself always opens.'),
   h('div',{class:'kindlist'},...SIMPLE_KINDS.map(function(k){const on=shut.indexOf(k[0])>=0;
    return h('div',{class:'setting nowrap'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},k[1]),h('div',{class:'mute'},KIND_SAYS[k[0]])),h('span',{class:'kstate'+(on?' shut':'')},on?'Closed':'Open'),sw(on,function(v){const open=!v;
     if(k[0]==='adult'){snack('Adult sites stay closed.');render();return}
     const now=open?shut.filter(function(x){return x!==k[0]}):shut.concat([k[0]]);
     c.browserFilter='custom';c.filterKinds=SIMPLE_KINDS.map(function(x){return x[0]}).filter(function(x){return now.indexOf(x)>=0});
     simpleSave(d,k[1]+(open?': open.':': closed.'))}))}))))}
 const n=Object.values(c.sites||{}).filter(function(x){return x.type!=='youtube'&&!isMusicUrl(x.url||'')}).length;
 renderOneSite(box,d);
 if(inSimple(d))topicRows(box,d,'web');else{simpleMore(box,'Sites I allow ('+n+')',function(){goTo('browser','sites')});simpleMore(box,'Blocked words, history, ads',function(){goTo('browser','main')})}}

/* ----- pictures ----- */
const SIMPLE_PICS=[['all','All pictures',''],['nudity','Nudity removed',''],['skin','Skin covered','A smooth grey shape over it. Nudity is removed.'],['swim','Skin covered, swimwear removed',''],['whole','People covered completely','Hair and clothes too: only the outline is left.'],['people','No pictures of people','Food, places and things stay.'],['none','No pictures','Text only.']];
function simplePicsNow(c){const p=pictureChoice(c),s=c.pictureGuard==='skin';
 return p==='none'?'none':p==='off'?'all':p==='people'?'people':s&&c.coverWhole?(p==='nudity'?'whole':'other'):p==='nudity'?(s?'skin':'nudity'):p==='swim'&&s?'swim':'other'}
function setSimplePics(c,v){
 if(v==='none'||v==='people'){setPictureChoice(c,v);return}
 setPictureChoice(c,v==='all'?'off':v==='swim'?'swim':'nudity');
 if(v!=='all')setCoverChoice(c,v==='nudity'?'off':v==='whole'?'whole':'skin')}
function simplePicsPage(box,d){
 const c=d.config,cur=simplePicsNow(c),opts=SIMPLE_PICS.slice();
 if(cur==='other')opts.unshift(['other',picturesLine(c),'Chosen under All settings.']);
 box.append(h('div',{class:'card'},choiceList(opts,cur,function(v){setSimplePics(c,v);simpleSave(d,'Saved. Pictures already open change when the page loads again.')},'Pictures on web pages'),
  h('div',{class:'mute small',style:'margin-top:10px'},'The phone checks every picture itself before it shows.')));
 if(c.pictureGuard==='skin'&&cur!=='none'&&cur!=='people'){
  const wh=h('div',{class:'seg'});for(const o of COVER_WHO){const b=h('button',{type:'button',class:(c.skinWho||'all')===o[0]?'on':''},o[1]);b.onclick=function(){if((c.skinWho||'all')!==o[0]){c.skinWho=o[0];simpleSave(d,'Saved.')}};wh.append(b)}
  box.append(h('div',{class:'card'},h('h2',null,'Cover whom'),wh,h('div',{class:'mute small',style:'margin-top:10px'},'It goes by the face. When the phone cannot tell, it covers.')))}
 if(cur!=='all'&&cur!=='none'&&!c.tlsInspection)box.append(h('div',{class:'card warnline'},h('div',null,'This works in our own browser. For Chrome and the others, Inspection has to be on too.'),h('div',{class:'row',style:'margin-top:10px'},btn('Open Inspection','tonal',function(){goTo('browser','advanced')}))));
 if(inSimple(d))topicRows(box,d,'pics');else simpleMore(box,'Whose skin, videos, single sites',function(){goTo('pictures')})}

/* ----- YouTube ----- */
const SIMPLE_YT=[['off','Closed',''],['ours','Only what I allow','Our own YouTube, with the channels and videos you pick.'],['oursall','Our YouTube, everything','Every video plays. No ads, and they can download.'],['filtered','Regular app, filtered','The real app, with Google’s own filter. Good, not perfect.'],['free','Regular app, open','The real app, nothing filtered.']];
function simpleYtNow(c){const w=ytWhich(c,'yt');return w==='ours'&&ytModeOf({config:c})!=='channels'?'oursall':w}
/** One choice for all of YouTube, the browsers too: before, "Only what I allow" changed the app and left what plays as it was. */
function setSimpleYt(d,v){
 const c=d.config;ytChoose(d,v==='oursall'?'ours':v);
 if(v!=='off')c.youtubeMode={ours:'channels',oursall:'open',filtered:'restricted',free:'open'}[v];
 if(v==='oursall'){c.blockAds=true;c.adsYoutubeOff=false;c.downloadsOff=false}}
function simpleYtPage(box,d){
 const c=d.config,cur=simpleYtNow(c),mus=ytWhich(c,'music');
 box.append(h('div',{class:'card'},choiceList(SIMPLE_YT,cur,function(v){setSimpleYt(d,v);simpleSave(d,'Saved. The phone picks it up '+pickup()+'.')},'YouTube')));
 if(cur==='ours'){const n=Object.values(c.sites||{}).filter(function(x){return x.type==='youtube'}).length;simpleMore(box,'Channels and videos I allow ('+n+')',function(){goTo('youtube','yt')})}
 box.append(h('h2',{class:'planh'},'YouTube Music'),h('div',{class:'card'},choiceList([['off','Closed',''],['ours','Only songs I allow',''],['free','Open','']],mus==='filtered'?'free':mus,function(v){pickYtWhich(d,'music',v);simpleSave(d,'Saved. The phone picks it up '+pickup()+'.')},'YouTube Music')));
 if(inSimple(d))topicRows(box,d,'yt');else simpleMore(box,'Ads, downloads, kinds of videos',function(){goTo('youtube','yt')})}

/* ----- time ----- */
function simpleTimePage(box,d){
 timeRows(box,d,function(msg){return simpleSave(d,msg)});
 if(inSimple(d))topicRows(box,d,'time');else simpleMore(box,'Websites, shared time, focus times and chores',function(){goTo('time','limits')});
 const sel=appSel&&(d.packages||[]).find(function(x){return x.p===appSel});
 if(sel)box.append(appSheet(appDetailCard(d,sel,function(msg){return simpleSave(d,msg)}),function(){appSel=null;sheetTop=0;render()}))}

function simpleMore(box,text,go){const b=h('button',{type:'button',class:'ctl slim more1'},h('span',{class:'grow'},text),h('span',{class:'mute'},'›'));b.onclick=function(){go();window.scrollTo(0,0)};box.append(b)}

/* ----- the page itself ----- */
const wordOf=function(list,v,other){const o=list.find(function(x){return x[0]===v});return o?o[1]:other};
const SIMPLE_ROWS=[
 ['apps','apps','Apps','apps',appsLine,simpleAppsPage,'Which apps open on this phone?'],
 ['web','globe','Websites','browser',function(d){return wordOf(SIMPLE_WEB,simpleWebNow(d.config),'No filter')},simpleWebPage,'Which websites open?'],
 ['pics','image','Pictures','browser',function(d){return wordOf(SIMPLE_PICS,simplePicsNow(d.config),picturesLine(d.config))},simplePicsPage,'What shows on web pages?'],
 ['yt','play','YouTube','youtube',function(d){return wordOf(SIMPLE_YT,simpleYtNow(d.config),'')},simpleYtPage,'What plays?'],
 ['time','clock','Time','time',function(d){const st=d.config.screenTime||{};return [st.bedtime?'Closed '+bedText(st.bedtime):'',(d.config.appHours||[]).length?d.config.appHours.map(function(g){return g.name+' closed '+clock12(g.from)+' to '+clock12(g.to)}).join(', '):'',st.kindHours?'Some apps closed '+clock12(st.kindHours.from)+' to '+clock12(st.kindHours.to):'',st.dailyLimit?fmtMin(st.dailyLimit)+' a day':''].filter(Boolean).join(' · ')||'Any time'},simpleTimePage,'When does the phone work?']];
/** What they asked for, in a word each: the app or the site. */
function simpleAsks(d){return (d.appRequests||[]).map(function(r){return r.label||r.l||r.p||r.pkg||'An app'}).concat((d.siteRequests||[]).map(function(r){return String(r.url||'').replace(/^https?:\/\/(www\.)?/,'').replace(/\/.*$/,'')||'A website'}))}
/** How long the phone was used today and on what, and the buttons for right now. */
function simpleToday(col,d){
 const u=todayUse(d),limit=limitNow(d),box=h('div');renderRightNow(box,d,true);
 const hero=h('div',{class:'card herocard'}),rest=[...box.children[0].children].slice(1);
 if(!u&&can('time'))hero.append(h('div',{class:'mute'},'No screen time reported yet today'));
 if(u&&can('time')){
  const top=(u.apps||[]).slice(0,3),b=h('button',{type:'button',class:'todayuse'},h('span',{class:'mute'},'Used today'),h('span',{class:'hero'},fmtMin(u.total)),
   limit?h('span',{class:'mute'},'of '+fmtMin(limit)):null,limit?h('span',{class:'meter'},h('i',{style:'width:'+Math.min(100,Math.round(100*u.total/limit))+'%'})):null,
   top.length?h.apply(null,['span',{class:'topapps'}].concat(top.map(function(a){return h('span',{title:a.l||a.p},appIconEl(a,26),fmtMin(a.m))}))):null);
  b.onclick=function(){goTo('time','main');window.scrollTo(0,0)};hero.append(b)}
 const sh=shareOf(d);if(sh&&can('time')){const t=shareToday(sh);hero.append(h('div',{class:'mute',style:'margin:8px 0 12px'},'Together with '+devices.filter(function(x){return x.id!==d.id&&sh.phones.indexOf(x.id)>=0}).map(function(x){return x.name}).join(', ')+': '+t.text))}
 for(const x of rest)hero.append(x);col.append(hero)}
function renderSimple(m,d){
 const col=h('div',{class:'simple'});
 const back=function(){const b=h('button',{type:'button',class:'btn tonal'},'‹ '+d.name);b.onclick=function(){openSimple('')};return h('div',{class:'row',style:'margin-bottom:14px'},b)};
 if(simplePage==='all'&&!inSimple(d)){m.append(back());renderHomeNew(m,d);return}
 m.append(col);
 if(simplePage==='all'){allSettings(col,d);return}
 if(simplePage.indexOf('c:')===0&&catOf(simplePage.slice(2))){catPage(col,d,simplePage.slice(2));return}
 if(simplePage==='ask'){col.append(back(),h('h1',{class:'ptitle',style:'margin-bottom:14px'},'Requests'));renderAppRequests(col,d);siteRequestsCard(col,d);if(!simpleAsks(d).length)col.append(h('div',{class:'mute'},'Nothing is waiting for you.'));return}
 const page=SIMPLE_ROWS.find(function(r){return r[0]===simplePage});
 if(page&&can(page[3])){{const C=catOf(page[0]);col.append(back(),h('div',{class:'topichead'},colorIcon(C[1],C[3]),h('h1',{class:'ptitle'},page[2])))}col.append(h('div',{class:'mute',style:'margin:2px 0 14px'},page[6]));misfitLines(col,d,function(g,s,x){return g===page[3]&&!x.soft&&!(x.id==='inspect'&&page[0]==='pics')});page[5](col,d);return}
 let seen=true;try{seen=!!localStorage.getItem('simpleSeen')||['new','legacy'].indexOf(localStorage.getItem('uiMode2'))<0}catch(e){}
 if(!seen){const done=function(){try{localStorage.setItem('simpleSeen','1')}catch(e){}};
  col.append(h('div',{class:'card'},h('h2',null,'This page is simpler now'),h('div',{class:'mute'},'Everything from before is still here, under All settings.'),
   h('div',{class:'row',style:'margin-top:12px;justify-content:flex-start'},btn('OK','',function(){done();render()}),btn('Go back to the old page','tonal',function(){done();let old='legacy';try{old=localStorage.getItem('uiMode2')==='new'?'new':'legacy'}catch(e){}setUiMode(old)}))))}
 renderSos(col,d);
 if(d.released)releasedCard(col,d);
 // Things that wait for the parent: one line each.
 const wait=h('div'),line=function(cls,title,text,go){const b=h('button',{type:'button',class:'ctl wait '+cls},h('span',{class:'grow'},h('span',{class:'ct'},title),h('span',{class:'mute'},text)),h('span',{class:'mute'},'›'));b.onclick=function(){go();window.scrollTo(0,0)};wait.append(b)};
 const asks=simpleAsks(d);
 if(asks.length)line('',asks.length===1?'1 request':asks.length+' requests',asks.slice(0,3).join(', ')+(asks.length>3?' and more':''),function(){openSimple('ask')});
 const msgs=d.messages||[];if(msgs.length)line('',msgs.length===1?'1 message':msgs.length+' messages',String(msgs[msgs.length-1].msg||'').slice(0,60),function(){goTo('overview','messages')});
 const pb=healthProblems(d),bad=pb.filter(function(x){return x.level==='bad'}).length;
 if(pb.length)line(bad?'bad':'',bad?bad+(bad===1?' thing needs fixing':' things need fixing'):'Something to look at',pb[0].what,function(){goTo('safety','health')});
 if(modelNamed(d)&&canName())line('','Whose phone is this?','Give it a name and a picture',function(){editFace(d)});
 col.append(wait);
 simpleToday(col,d);
 simpleLocks(col,d);
 const list=h('div',{class:'ctls'});
 if(quickActions(d).length){const b=h('button',{type:'button',class:'ctl'},colorIcon('resume','#be123c'),h('span',{class:'grow'},h('span',{class:'ct'},'Do it now'),h('span',{class:'mute'},'Ring it, lock it, screenshot, restart and more')),h('span',{class:'mute'},'›'));b.onclick=function(){openSimple('c:now')};list.append(b)}
 if(!d.isBrowser&&!d.isWindows&&(d.plan||canPlan())){
  const p=d.plan,n=p?p.changes.length+p.more:0;
  const b=h('button',{type:'button',class:'ctl'},h('span',{class:'avatar'},svgIcon('shield','currentColor')),h('span',{class:'grow'},h('span',{class:'ct'},'Plan'),h('span',{class:'mute'},p?p.name+(n?' · '+(n===1?'1 change':n+' changes')+' by you':''):'Choose one: it sets the whole phone')),h('span',{class:'mute'},'›'));
  b.onclick=function(){if(p){planUi=null;goTo('overview','setup');window.scrollTo(0,0)}else planOpen(d,'pick')};list.append(b)}
 const tiles=h('div',{class:'stiles'});
 for(const r of SIMPLE_ROWS){
  if(!can(r[3]))continue;
  const b=h('button',{type:'button'},colorIcon(r[1],catOf(r[0])[3]),h('span',{class:'ct'},r[2]),h('span',{class:'mute'},r[4](d)));
  b.onclick=function(){openSimple(r[0])};tiles.append(b)}
 {const b=h('button',{type:'button'},colorIcon('more','#334155'),h('span',{class:'ct'},'All settings'),h('span',{class:'mute'},'Calls, locks, alerts and the rest'));b.onclick=function(){openSimple('all')};tiles.append(b)}
 col.append(tiles);if(list.children.length)col.append(list);
 lastChangeLine(col,d)}

/* ---------- taking back ---------- */
/** The last thing changed here, with Undo, and the way to the older ones. In every look. */
function lastChangeLine(box,d){
 const u=undoList.slice().reverse().find(function(x){return x.dev===d.id});
 if(u)box.append(h('div',{class:'lastchange'},h('div',{class:'grow'},h('div',{class:'mute small'},'Last change, '+ago(u.at)),h('div',{class:'what'},u.text)),btn('Undo','tonal',function(){return takeBack(u)})));
 if(!d.isBrowser&&!d.isWindows&&can('device'))simpleMore(box,'History: older changes, and going back',function(){goTo('overview','log')})}
`;
