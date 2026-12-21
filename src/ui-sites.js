// Allowed sites, pausing, calls and texts. Part of the dashboard page (see ui.js, which puts the parts together). Plain page script and CSS: no imports here.
export const UI_SITES = String.raw`
/* ---------- sites (browser allowlist) ---------- */
function ytHostOf(u){try{return new URL(u.includes('://')?u:'https://'+u).hostname.toLowerCase().replace(/^www\./,'')}catch(e){return null}}
function isYoutubeUrl(u){const h=ytHostOf(u);return h==='youtube.com'||h==='m.youtube.com'||h==='music.youtube.com'||h==='youtu.be'||h==='youtube-nocookie.com'}
function isMusicUrl(u){return ytHostOf(u)==='music.youtube.com'}
function ytVideoIdOf(u){try{const x=new URL(u.includes('://')?u:'https://'+u);const h=x.hostname.toLowerCase().replace(/^www\./,'');let id=null;if(h==='youtu.be')id=x.pathname.split('/')[1]||null;else if(h==='youtube.com'||h==='m.youtube.com'||h==='music.youtube.com'||h==='youtube-nocookie.com'){if(x.pathname==='/watch')id=x.searchParams.get('v');else{const m=/^\/(?:shorts|embed|live|v)\/([^/?#]+)/.exec(x.pathname);if(m)id=m[1]}}return id&&/^[A-Za-z0-9_-]{11}$/.test(id)?id:null}catch(e){return null}}
function ytChannelOf(u){try{const x=new URL(u.includes('://')?u:'https://'+u);const h=x.hostname.toLowerCase().replace(/^www\./,'');if(h!=='youtube.com'&&h!=='m.youtube.com')return null;const m=/^\/(@[A-Za-z0-9._-]{3,30})(?:\/|$)/.exec(x.pathname);return m?m[1].toLowerCase():null}catch(e){return null}}
function hostOfUrl(u){try{return new URL(u.includes('://')?u:'https://'+u).hostname.replace(/^www\./,'')}catch(e){return u}}
/** The code as it is now, hidden until "Show" is pressed; or why it can't be shown. */
function shownCodeRow(isSet,value){
 if(!isSet)return h('div',{class:'mute small',style:'margin-top:8px'},'No code set yet.');
 if(!value)return h('div',{class:'mute small',style:'margin-top:8px'},'This code was set before codes were kept here, so it can\'t be shown. Set it again below (it can be the same code) and it shows here from then on.');
 const box=h('div',{class:'code',style:'font-size:22px;letter-spacing:2px'},'••••••');let shown=false;
 const b=btn('Show','outline',function(){shown=!shown;box.textContent=shown?value:'••••••';b.textContent=shown?'Hide':'Show'});
 return h('div',{class:'row',style:'margin-top:8px;gap:12px;align-items:center'},h('span',null,'Current code:'),box,b)}
// What Abe made of a requested page when the phone read it (shown on its request).
function abeLine(a){
 if(!a||!a.v)return null;
 const col=a.v==='safe'?'var(--good,#1b7f3b)':a.v==='unsafe'?'var(--bad,#b3261e)':'var(--mute,#666)';
 return h('div',{class:'small',style:'margin-top:4px;color:'+col},'Abe read it: '+(a.v==='safe'?'looks fine. ':a.v==='unsafe'?'not OK. ':'not sure. ')+(a.w||''))}
// Pages Abe approved by himself (the "Abe approves safe pages by himself" switch), each with Undo.
function renderAbeApproved(m,dv){
 const list=(dv.abeApproved||[]).filter(function(a){return dv.config&&dv.config.sites&&dv.config.sites[a.key]});
 if(!list.length)return;
 const card=h('div',{class:'card'},h('h2',null,'Approved by Abe ('+list.length+')'),h('div',{class:'mute'},'Pages Abe read and found clearly harmless, so they opened without waiting for you. Undo blocks them again.'));
 for(const a of list.slice().reverse()){
  card.append(h('div',{class:'app'},h('div',{class:'grow'},h('div',{style:'font-weight:500;word-break:break-all'},a.whole?'All of '+a.host:(a.title||a.url)),
   h('div',{class:'mute small',style:'word-break:break-all'},a.whole?'':a.url),
   h('div',{class:'small',style:'margin-top:4px'},a.why||''),
   h('div',{class:'mute small'},ago(a.at))),
   btn('Undo','outline',async function(){delete dv.config.sites[a.key];try{await saveConfigFor(dv,(a.whole?a.host:a.url)+' is blocked again.')}catch(e){snack(e.message,1)}render()})))}
 m.append(card)}
function renderRequestsCard(m,reqs,dv,title,help){
 if(!reqs.length)return;
 const rc=h('div',{class:'card',style:'border-color:var(--primary)'},h('h2',null,(title||'Site requests')+' ('+reqs.length+')'),
  h('div',{class:'mute'},help||'Pages tried on this device that weren\'t on its allowlist.'),allowForPicker());
  for(const r of reqs){
   const dismiss=async function(ans){await call('DELETE',r.path+'?url='+encodeURIComponent(r.url)+(ans==='yes'||ans==='no'?'&answer='+ans:''));load()};
   const asked=r.minutes>0?h('div',{style:'margin-top:4px;font-weight:500'},'They ask for it for '+fmtMin(r.minutes)+'.'):null;
   const isVideo=!!ytVideoIdOf(r.url),ytCh=ytChannelOf(r.url),ytFind=(/^https:\/\/(www\.|m\.)?youtube\.com\/results\?search_query=([^&]*)/.exec(r.url)||[])[2];
   const detail=h('div',{class:'mute small'},isVideo?'Looking up the video…':'');
   const titleEl=h('div',{style:'font-weight:500;word-break:break-all'},ytFind!==undefined?'YouTube: "'+decodeURIComponent(ytFind.replace(/\+/g,' '))+'"':ytCh?'YouTube channel '+ytCh:r.url);
   let info=null;
   const buttons=h('div',{class:'row',style:'margin-top:8px'});
   if(ytFind!==undefined){
    buttons.append(btn('Find it','',function(){findOnYoutube(dv,decodeURIComponent(ytFind.replace(/\+/g,' ')))}),btn('Dismiss','outline',dismiss));
    rc.append(h('div',{class:'app'},h('div',{class:'grow'},titleEl,r.note?h('div',{style:'margin-top:4px'},'Their message: “'+r.note+'”'):null,asked,h('div',{class:'mute small'},r.deviceName+' · '+ago(r.at)),buttons)));
    continue}
   const musicFind=(/^https:\/\/music\.youtube\.com\/search\?q=([^&]*)/.exec(r.url)||[])[1];
   if(musicFind!==undefined){const qtext=decodeURIComponent(musicFind.replace(/\+/g,' '));
    buttons.append(btn('Find it','',function(){findOnMusic(dv,qtext)}),btn('Dismiss','outline',dismiss));
    rc.append(h('div',{class:'app'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'YouTube Music: "'+qtext+'"'),r.note?h('div',{style:'margin-top:4px'},'Their message: “'+r.note+'”'):null,asked,h('div',{class:'mute small'},r.deviceName+' · '+ago(r.at)),buttons)));
    continue}
   const mNote=(String(r.note||'').match(/^Asked from YouTube Music: (.+)$/)||[])[1];
   if(mNote&&/^https:\/\/music\.youtube\.com\/(browse|playlist)/.test(r.url)){
    buttons.append(btn('Find it','',function(){findOnMusic(dv,mNote)}),btn('Dismiss','outline',dismiss));
    rc.append(h('div',{class:'app'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'YouTube Music album or playlist: '+mNote),h('div',{class:'mute small'},r.deviceName+' · '+ago(r.at)),buttons)));
    continue}
   const musicCh=(/^https:\/\/music\.youtube\.com\/channel\/(UC[A-Za-z0-9_-]{22})/.exec(r.url)||[])[1];
   if(musicCh){
    buttons.append(btn('Show their songs and albums','',function(){goTo('youtube','music');openMusicList('channel='+encodeURIComponent(musicCh),'this artist','artist')}),btn('Dismiss','outline',dismiss));
    rc.append(h('div',{class:'app'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'YouTube Music artist'),r.note?h('div',{style:'margin-top:4px'},'Their message: “'+r.note+'”'):null,asked,h('div',{class:'mute small'},r.deviceName+' · '+ago(r.at)),buttons)));
    continue}
   if(ytCh){
    buttons.append(btn('Allow this channel','',async function(){await addSite(dv,{type:'youtube',url:'https://www.youtube.com/'+ytCh,id:ytCh,label:ytCh});await dismiss('yes')}),btn('Dismiss','outline',dismiss));
    rc.append(h('div',{class:'app'},h('div',{class:'grow'},titleEl,r.note?h('div',{style:'margin-top:4px'},'Their message: “'+r.note+'”'):null,asked,h('div',{class:'mute small'},r.deviceName+' · '+ago(r.at)),buttons)));
    continue}
   if(isVideo){
    buttons.append(btn('Allow this video','',async function(){
     const label=info&&info.title?info.title+(info.author?' — '+info.author:''):hostOfUrl(r.url);
     await addSite(dv,{type:'exact',url:r.url,label:label});await dismiss('yes')}));
    buttons.append(btn('Dismiss','outline',dismiss));
    rc.append(h('div',{class:'app'},h('div',{class:'grow'},titleEl,detail,r.note?h('div',{style:'margin-top:4px'},'Their message: “'+r.note+'”'):null,asked,
     h('div',{class:'mute small'},r.deviceName+' · '+ago(r.at)),buttons)))}
   else{
    // A page or a site: three plain choices, each with one line saying what it lets them open, and the pictures / videos choice right here.
    const host=hostOfUrl(r.url),pick={pictures:'',videos:''};
    const choice=function(label,help,fn,cls){return h('div',{style:'margin-top:10px'},btn(label,cls||'',fn),h('div',{class:'mute small',style:'margin-top:3px'},help))};
    const one=function(label,field,opts){
     const sel=h('select',null);
     opts.forEach(function(o){sel.append(new Option(o[1],o[0]))});
     sel.onchange=function(){pick[field]=sel.value};
     return h('div',{class:'row',style:'margin-top:8px;gap:10px;align-items:center'},h('span',{class:'small',style:'min-width:64px'},label),sel)};
    const settle=function(type){return async function(){
     await addSite(dv,type==='exact'?{type:'exact',url:r.url,label:host}:{type:'domain',url:host,label:host},pick);await dismiss('yes')}};
    // What the child asked for: allow all of the site for exactly that long, whatever the picker above says.
    const asAsked=function(){return async function(){const m=r.minutes;allowFor='custom';customD=Math.floor(m/1440);customH=Math.floor((m%1440)/60);customM=m%60;await settle('domain')()}};
    rc.append(h('div',{class:'app'},h('div',{class:'grow'},titleEl,r.note?h('div',{style:'margin-top:4px'},'Their message: “'+r.note+'”'):null,asked,
     abeLine(r.abe),
     h('div',{class:'mute small'},r.deviceName+' tried to open this · '+ago(r.at)),
     choice('Allow just this page','Only this one link opens. Every other page on '+host+' stays blocked. (This works in our Browser. Chrome and other browsers only see the site name, so for them choose Allow all of '+host+'.)',settle('exact')),
     choice('Allow all of '+host,'Every page on '+host+' opens, and its sub-sites too (like news.'+host+').',settle('domain')),
     r.minutes>0?choice('Allow all of '+host+' for '+fmtMin(r.minutes),'What they asked for. After that it is blocked again by itself.',asAsked()):null,
     choice('No, keep it blocked','Takes this request away. They can ask again.',function(){return dismiss('no')},'outline'),
     h('div',{class:'mute small',style:'margin-top:12px'},'On the site you allow:'),
     one('Pictures','pictures',SITE_PICTURE_CHOICES),
     one('Videos','videos',SITE_VIDEO_CHOICES),
     h('div',{class:'mute small',style:'margin-top:6px'},'Pictures and videos are separate: you can filter the pictures and block the videos on the same site. '+SITE_FILTER_HELP))))}
   if(isVideo){
    call('GET','/api/youtube-info?url='+encodeURIComponent(r.url)).then(function(i){
     info=i;
     if(i.title){titleEl.textContent=i.title;detail.textContent=(i.author?'Channel: '+i.author:'')+' · '+r.url}
     else detail.textContent=i.error||'';
     if(i.handle){
      const all=btn('Allow all videos from '+(i.author||i.handle),'tonal',async function(){
       await addSite(dv,{type:'youtube',url:'https://www.youtube.com/'+i.handle,id:i.handle,label:'YouTube channel '+i.handle+(i.author?' — '+i.author:'')});await dismiss()});
      buttons.insertBefore(all,buttons.children[1]||null)}
    }).catch(function(){detail.textContent=''})}
  }
 m.append(rc)}
/** How much of the web this browser may open: only the allowlist (default), or the open web minus blocked categories. */
/** Pictures off on chosen sites: the page works, only its pictures are gone. */
function renderNoPictureSites(m,dv){
 const c=dv.config,list=(c.noPictureSites||[]).slice();
 const save=async function(msg){try{await saveConfigFor(dv,msg)}catch(e){snack(e.message,1)}render()};
 const card=h('div',{class:'card'},h('h2',null,'No pictures on these sites'),
  h('div',{class:'mute'},'The site works as usual, only its pictures are not shown. '+(dv.isBrowser?'In this Browser.':'In our Browser, and in Chrome, Samsung Internet and Edge when Inspection (the last tab) is on.')));
 const inp=h('input',{type:'text',placeholder:'e.g. amazon.com',class:'grow'});
 const add=function(){const host=hostOfUrl(inp.value.trim()).replace(/^www\./,'');if(!host){snack('Type a site, e.g. amazon.com',1);return}
  c.noPictureSites=[...new Set([...(c.noPictureSites||[]),host])];save('Pictures off on '+host+'.')};
 card.append(h('div',{class:'row',style:'margin-top:8px'},inp,btn('Add','tonal',add)));
 for(const s of list)card.append(h('div',{class:'row',style:'margin:6px 0'},h('span',{class:'grow'},s),btn('Pictures back','outline',function(){c.noPictureSites=(c.noPictureSites||[]).filter(function(x){return x!==s});save('Pictures back on '+s+'.')})));
 if(!list.length)card.append(h('div',{class:'mute small',style:'margin-top:8px'},'None yet. Add a site above, or press "No pictures" next to a site in "Sites opened" below.'));
 m.append(card)}
/** Sites opened in our Browser (last 7 days), each with a "No pictures" button. */
function renderBrowserSitesOpened(m,b){
 const hist=b.siteHistory||{},days=Object.keys(hist).sort().reverse(),c=b.config;
 const card=h('div',{class:'card'},h('h2',null,'Sites opened'),h('div',{class:'mute'},'What was opened in this Browser, by day (the last 7 days). Blocked ones are marked.'));
 if(!days.length){card.append(h('div',{class:'mute small',style:'margin-top:8px'},'Nothing yet. Sites show up a minute after they are opened (needs the newest Browser).'));m.append(card);return}
 const off=new Set(c.noPictureSites||[]);
 for(const day of days.slice(0,7)){
  card.append(h('div',{style:'margin-top:12px;font-weight:500'},new Date(day+'T12:00:00Z').toLocaleDateString([],{weekday:'long',month:'short',day:'numeric'})));
  for(const [site,r] of Object.entries(hist[day])){
   const isOff=off.has(site);
   card.append(h('div',{class:'row',style:'margin:4px 0'},h('span',{class:'grow'},site+(r[1]?' (blocked)':'')),h('span',{class:'mute small'},r[0]+'×'),
    btn(isOff?'Pictures back':'No pictures',isOff?'outline':'tonal',async function(){c.noPictureSites=isOff?(c.noPictureSites||[]).filter(function(x){return x!==site}):[...new Set([...(c.noPictureSites||[]),site])];
     try{await saveConfigFor(b,isOff?'Pictures back on '+site+'.':'Pictures off on '+site+'.')}catch(e){snack(e.message,1)}render()})))}}
 m.append(card)}
/** How the (old) Browser looks; the new Browser follows the phone's light/dark setting. */
function renderBrowserLook(m,b){
 const c=b.config;
 const look=h('select',null,new Option('Classic (dark, tabs on top)','classic'),new Option('Like Chrome (white bar, tab count)','chrome'));look.value=c.browserLook||'classic';
 look.onchange=async function(){c.browserLook=look.value;try{await saveConfigFor(b,'Saved.')}catch(e){snack(e.message,1)}render()};
 m.append(h('div',{class:'card'},h('h2',null,'Look'),h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Style'),h('div',{class:'mute'},'For the older Browser app. The new Browser follows the phone\'s light or dark setting.')),look)))}
/** Our Browser's own on/off switches: everything can be switched off. */
function renderBrowserSwitches(m,b){
 const c=b.config;
 const save=async function(msg){try{await saveConfigFor(b,msg||'Saved. The Browser picks it up within a minute.')}catch(e){snack(e.message,1)}render()};
 const card=h('div',{class:'card'},h('h2',null,'Search and safety'));
 const row=function(title,desc,on,set){card.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},title),h('div',{class:'mute'},desc)),sw(on,function(v){set(v);save()})))};
 row('Search from the address bar','Typing words (not an address) searches Google. Not on "Approved sites only".',!c.searchOff,function(v){c.searchOff=!v});
 row('SafeSearch on Google','Google shows filtered results only.',!c.safeSearchOff,function(v){c.safeSearchOff=!v});
 row('Built-in adult site block','A short built-in list of adult sites that never open, whatever the level.',!c.adultListOff,function(v){c.adultListOff=!v});
 m.append(card)}
function renderWebAccess(m,dv){
 const cur=dv.isBrowser&&dv.config.openWeb?'open':(dv.config.browserFilter||'off');
 const card=h('div',{class:'card'},h('h2',null,'Web access'),
  h('div',{class:'mute'},'Choose what this browser may open. Sites on the allowed list below are always allowed, whichever you pick. This applies to the separate Browser app and the Browser add-on built into the Agent app. On phones managed by the Agent, Moderate and Strict also apply to Chrome, Firefox, Samsung Internet and other browsers, through the Agent\'s site filter (no certificate needed): adult, gambling, drugs, scam and piracy sites are blocked for every app, and Strict\'s social media only in browsers, so WhatsApp and similar apps keep working.'));
 const opts=[
  ['off','Approved sites only','Nothing opens unless it is on the allowed list below. The strictest setting, and what every browser starts with.'],
  ['moderate','Moderate filter','Opens the rest of the web, but blocks adult sites, gambling, drugs and vaping, scams and phishing, and piracy.'],
  ['strict','Strict filter','Everything in Moderate, plus social media (Facebook, Instagram, TikTok, X).']];
 if(dv.isBrowser)opts.push(['open','Open: no filter','Every site opens, like a normal browser. The switches below still apply.']);
 for(const o of opts){
  const r=h('input',{type:'radio',name:'webaccess-'+dv.id,value:o[0]});r.checked=cur===o[0];
  r.onchange=async function(){
   if(o[0]!=='off'&&cur==='off'&&!confirm('This opens the whole web on this browser, except the blocked categories. Filters only know about sites that are already on public lists, so they cannot catch everything. Continue?')){render();return}
   if(dv.isBrowser)dv.config.openWeb=o[0]==='open';
   if(o[0]!=='open')dv.config.browserFilter=o[0];
   try{await saveConfigFor(dv,'Saved. '+(o[0]==='off'?'Approved sites only.':'The browser downloads the lists the next time it checks in, and stays on approved sites only until it has them.'))}catch(e){snack(e.message,1)}
   render()};
  card.append(h('label',{class:'setting',style:'cursor:pointer'},r,h('div',{class:'grow'},h('div',{style:'font-weight:500'},o[1]),h('div',{class:'mute'},o[2]))))}
 card.append(h('div',{class:'mute small',style:'margin-top:8px'},'The lists are public, regularly updated, and about 13 MB the first time. They catch sites already known to them, so they will not cover everything: brand-new sites, and many chat, video and forum sites (for example Reddit, Snapchat, Discord, Telegram and YouTube) are not in them. Until a phone has downloaded the lists, our own browsers stay on approved sites only, but Chrome and other browsers are not filtered yet (the phone cannot cut off the whole internet to wait for them). In Chrome the filter works on site names, not pages, and while it is on QUIC (a faster web protocol) is switched off so browsers use the kind of connection the filter can see. A browser using its own encrypted DNS can sometimes get around the name lookup, though the connection itself is still checked.'));
 m.append(card)}
/* ---------- Overview: SOS, pause, protection level ---------- */
function renderSos(box,d){
 const ev=(d.events||[]).filter(function(e){return e.k==='sos'&&Date.now()-e.at<48*3600000});if(!ev.length)return;
 const card=h('div',{class:'card',style:'border-color:var(--error)'},h('h2',null,'Asked for help'));
 for(const e of ev.slice().reverse()){const link=(String(e.m).match(/https:\/\/maps\.google\.com\/\?q=[-0-9.,]+/)||[])[0];
  card.append(h('div',{class:'row',style:'margin:4px 0'},h('span',{class:'grow'},link?'Where the phone was':e.m),h('span',{class:'mute small'},ago(e.at)),link?h('a',{href:link,target:'_blank',rel:'noopener'},'Open map'):null))}
 box.append(card)}
function hhmm(t){return new Date(t).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})}
/** " (23 min left)" for a time still to come, "" for one that has passed. */
function leftTxt(t){const m=Math.ceil((t-Date.now())/60000);if(!(m>0))return '';return ' ('+(m<60?m+' min':Math.floor(m/60)+' h'+(m%60?' '+(m%60)+' min':''))+' left)'}
/** A time to come with how long is left: "03:40 PM (23 min left)". */
function hl(t){return hhmm(t)+leftTxt(t)}
/** The last code made on the Codes box for each phone, kept so a refresh of the page does not make it vanish (it is good for an hour). */
var codeMemo=(function(){try{return JSON.parse(sessionStorage.getItem('codeMemo')||'{}')||{}}catch(e){return {}}})();
function rememberCode(id,m){codeMemo[id]=m;try{sessionStorage.setItem('codeMemo',JSON.stringify(codeMemo))}catch(e){}}
function renderPause(box,d){
 const c=d.config,on=(c.pauseUntil||0)>Date.now();
 const save=async function(msg){try{await saveConfigFor(d,msg)}catch(e){snack(e.message,1)}render()};
 const card=h('div',{class:'card'},h('h2',null,on?'Web filtering is paused':'Pause web filtering'));
 if(on){card.append(h('div',{class:'mute'},'Until '+hl(c.pauseUntil)+'. It comes back by itself then, even if the phone is offline.'),h('div',{style:'margin-top:8px'},btn('Turn filtering back on now','',function(){c.pauseUntil=0;save('Filtering comes back on at the next check-in.')})))}
 else{card.append(h('div',{class:'mute'},(d.isWindows?'Lets every site through for a while, for example while you use the computer yourself: blocked sites, categories, blocked words, SafeSearch and YouTube Restricted Mode stand down. Blocked programs stay blocked. Starts within a minute.':'Lets every site through for a while, for example while you use the phone yourself: blocked sites, categories, blocked words, SafeSearch and YouTube Restricted Mode stand down. Blocked apps stay blocked, and our own browsers keep their allowed-sites list. Starts at the phone\'s next check-in.')));
  const row=h('div',{class:'row',style:'margin-top:8px'});
  for(const [mins,label] of [[15,'15 minutes'],[60,'1 hour'],[180,'3 hours'],[1440,'1 day'],[10080,'1 week'],[20160,'2 weeks']])row.append(btn(label,'tonal',function(){c.pauseUntil=Date.now()+mins*60000;save('Paused until '+hl(c.pauseUntil)+'.')}));
  card.append(row)}
 box.append(card);
 // Faster internet: the phone's filter only looks at site names, not at every connection (see DnsFilterVpnService).
 box.append(h('div',{class:'card'},h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Faster internet (lighter filter)'),
  h('div',{class:'mute'},'Apps are not slowed down: only site names go through the phone\'s filter, the rest goes straight out. Blocked sites and kinds of sites stay blocked, but an app that hides its site names (its own secure DNS) can get past, and the traffic list shows less. Cut-off apps and "internet only for chosen apps" keep the full filter. While a pause or "all restrictions off" is on, the phone uses this lighter filter by itself.')),
  sw(!!c.filterFast,function(v){c.filterFast=v;save(v?'Faster internet is on.':'The full filter is back.')}))))}
/** "Turn off all restrictions for a while": asks how long, shows what is going on, and turns everything back on from here. */
function renderAllOff(box,d){
 if(d.isBrowser||d.isWindows)return;
 const c=d.config,now=Date.now(),on=(c.restrictionsOffUntil||0)>now;
 const save=async function(msg){try{await saveConfigFor(d,msg)}catch(e){snack(e.message,1)}render()};
 const words=function(mins){return mins>=2880?Math.round(mins/1440)+' days':mins>=120?Math.round(mins/60)+' hours':mins===60?'1 hour':mins+' minutes'};
 const card=h('div',{class:'card',style:on?'border:2px solid var(--error)':''},h('h2',null,on?'All restrictions are OFF':'Turn off all restrictions for a while'));
 if(on){
  const left=Math.max(1,Math.round((c.restrictionsOffUntil-now)/60000));
  const heard=(d.events||[]).filter(function(e){return String(e.m).indexOf('All restrictions are OFF')===0&&e.at>=(c.restrictionsOffSince||0)}).pop();
  card.append(h('div',{class:'mute'},'Until '+hhmm(c.restrictionsOffUntil)+' ('+words(left)+' left). Everything comes back by itself then, even if the phone has no internet.'),
   h('div',{class:'mute',style:'margin-top:4px'},heard?'The phone confirmed it at '+hhmm(heard.at)+'.':'Waiting for the phone to pick this up. A phone on the Raspberry Pi does it within seconds, one on Cloudflare at its next check-in.'));
  const row=h('div',{class:'row',style:'margin-top:10px'});
  row.append(btn('Turn everything back on now','',function(){c.restrictionsOffUntil=0;save('Restrictions come back on right away (at the phone\'s next check-in).')}));
  row.append(btn('+ 30 minutes','tonal',function(){c.restrictionsOffUntil=Math.min(c.restrictionsOffUntil+30*60000,Date.now()+30*86400000);save('Extended until '+hl(c.restrictionsOffUntil)+'.')}));
  card.append(row)}
 else{
  card.append(h('div',{class:'mute'},'Everything on this phone stands down for the time you choose: the website filter, blocked apps, screen time and bedtime, blocked screens, YouTube limits and internet cut-offs. The phone stays managed, protects itself and keeps reporting. Everything comes back by itself when the time is up, even with no internet, or you turn it back on here yourself.'));
  const sel=h('select');
  for(const o of [[15,'15 minutes'],[30,'30 minutes'],[60,'1 hour'],[120,'2 hours'],[240,'4 hours'],[480,'8 hours'],[1440,'1 day'],[4320,'3 days'],[10080,'1 week'],[20160,'2 weeks'],[43200,'30 days']])sel.append(new Option(o[1],o[0]));
  sel.value='60';
  const custom=h('input',{type:'number',min:'1',max:'43200',placeholder:'or minutes',style:'width:110px'});
  const go=btn('Turn off all restrictions','danger',function(){
   const mins=custom.value?Math.max(1,Math.min(43200,Math.round(Number(custom.value)))):Number(sel.value);
   if(!confirm('Turn off ALL restrictions on '+d.name+' for '+words(mins)+'? Nothing is filtered or blocked until then.'))return;
   c.restrictionsOffUntil=Date.now()+mins*60000;c.restrictionsOffSince=Date.now();
   save('All restrictions off until '+hl(c.restrictionsOffUntil)+'.')});
  card.append(h('div',{class:'row',style:'margin-top:10px'},h('span',{class:'mute'},'For how long?'),sel,custom,go))}
 box.append(card)}
/** The pause/play button on the top bar, next to the search: pauses EVERYTHING on this phone (web filter, blocked apps, screen time, bedtime, internet cut-offs) for a time you pick, or turns it all back on. */
function pauseButton(d){
 const c=d.config,now=Date.now();
 const paused=(c.restrictionsOffUntil||0)>now||(c.pauseUntil||0)>now;
 const left=Math.max(c.restrictionsOffUntil||0,c.pauseUntil||0);
 const b=h('button',{type:'button',class:'pp'+(paused?' on':''),title:paused?'Everything is paused until '+hhmm(left)+'. Tap to turn it all back on.':'Pause every restriction on this phone for a while'},
  paused?'▶':'⏸',h('span',{class:'t'},paused?' Resume (until '+hhmm(left)+')':' Pause'));
 if(!can('time')&&!can('internet'))return h('span');
 b.onclick=async function(){
  try{
   if(paused){c.restrictionsOffUntil=0;c.pauseUntil=0;await saveConfigFor(d,'Everything is back on. The phone applies it '+pickup()+'.');render();return}
   const v=await ask('Pause everything on '+d.name,[{key:'minutes',label:'For how long',options:[['15','15 minutes'],['30','30 minutes'],['60','1 hour'],['120','2 hours'],['240','4 hours'],['480','8 hours'],['1440','1 day'],['4320','3 days'],['10080','1 week'],['20160','2 weeks'],['43200','30 days']],value:'60',maxMinutes:43200}],'Pause',
    'The website filter, blocked apps, screen time, bedtime and internet cut-offs all stand down. The phone stays managed and keeps reporting. Everything comes back by itself when the time is up.');
   if(!v)return;
   const mins=Math.max(1,Math.min(43200,parseInt(v.minutes,10)||60));
   c.restrictionsOffUntil=Date.now()+mins*60000;c.restrictionsOffSince=Date.now();c.pauseUntil=c.restrictionsOffUntil;
   await saveConfigFor(d,'Paused until '+hl(c.restrictionsOffUntil)+'. The phone applies it '+pickup()+'.');render()
  }catch(e){snack(e.message,1)}};
 return b}
/** PIN control ON or OFF, and what the lock on the phone is, in words. Android only tells how strong the lock is (not pattern vs PIN vs password); a lock set from here is always a PIN or a password. */
function lockStatusRow(d){
 const i=d.info||{},row=h('div',{class:'row',style:'margin:2px 0 10px;flex-wrap:wrap'});
 row.append(h('span',{class:'chip '+(i.pinControl?'ok':'warn')},'PIN control: '+(i.pinControl?'ON':'OFF')));
 let now;
 if(i.screenLock===false)now='No screen lock';
 else if(i.lockByAgent)now='Lock now: a PIN or password you set from here'+(d.adminPin&&d.adminPin.ok?' ('+d.adminPin.pin+')':'');
 else now='Lock now: set on the phone, '+(i.lockStrength||'a lock')+' (Android does not say if it is a pattern, a PIN or a password)';
 row.append(h('span',{class:'chip'},now));
 return row}
function renderInternetOff(box,d){
 if(d.isBrowser)return;
 const c=d.config,on=(c.internetOffUntil||0)>Date.now();
 const save=async function(msg){try{await saveConfigFor(d,msg)}catch(e){snack(e.message,1)}render()};
 const card=h('div',{class:'card'},h('h2',null,on?'The internet is off':'Turn the internet off'));
 if(on){card.append(h('div',{class:'mute'},'Until '+hl(c.internetOffUntil)+'. Calls and texts still work. It comes back by itself.'),h('div',{style:'margin-top:8px'},btn('Turn the internet back on','',function(){c.internetOffUntil=0;save('The internet comes back on at the next check-in.')})))}
 else{card.append(h('div',{class:'mute'},'No app can use the internet for a while (homework, dinner, a punishment). Calls and texts still work, and apps you put under "Internet only for chosen apps" keep theirs. The phone itself stays usable.'));
  const row=h('div',{class:'row',style:'margin-top:8px'});
  if(d.isWindows)card.querySelector('.mute').textContent='No website opens for a while (homework, dinner, a punishment), except the dashboard. Programs that do not look up websites by name are not affected.';
  for(const [mins,label] of [[30,'30 minutes'],[60,'1 hour'],[120,'2 hours'],[1440,'Until tomorrow']])row.append(btn(label,'tonal',function(){c.internetOffUntil=Date.now()+mins*60000;save('Internet off until '+hl(c.internetOffUntil)+'.')}));
  card.append(row)}
 box.append(card)}
const LEVELS={
 email:{label:'Email only',desc:'Only email apps (Gmail, Outlook, Yahoo Mail, Samsung Email) can use the internet. Calls and texts work as usual. Browsers open approved sites only; new apps wait for you.',
  set:{browserFilter:'off',safeSearch:true,youtubeDns:'strict',blockImages:false,blockImageSearch:true,blockAppGroups:[],approveNew:true,noIncognito:true,internetOnlyApps:true,internetApps:['com.google.android.gm','com.microsoft.office.outlook','com.yahoo.mobile.client.android.mail','com.samsung.android.email.provider','com.android.email']}},
 young:{label:'Young child (under 10)',desc:'Only sites you approve. No pictures on web pages, no image search, no web pages inside apps. Every app group blocked; new apps wait for you. WhatsApp Status and Channels closed. Message alerts on.',
  set:{browserFilter:'off',safeSearch:true,youtubeDns:'strict',blockImages:true,blockImageSearch:true,blockAppGroups:'all',approveNew:true,noIncognito:true,blockWaStatus:true,blockWaChannels:true,inAppBrowsers:'all',messageAlerts:true}},
 teen:{label:'Teen',desc:'Strict filter (adult, gambling, drugs, scam, piracy sites blocked). SafeSearch, YouTube Restricted Mode, no image search. Dating apps blocked, new apps wait for you. Browser pages that apps open are closed. Message alerts on. Ads blocked.',
  set:{browserFilter:'strict',safeSearch:true,youtubeDns:'moderate',blockImages:false,blockImageSearch:true,blockAppGroups:['dating'],approveNew:true,noIncognito:true,inAppBrowsers:'tabs',messageAlerts:true,blockAds:true}},
 kosher:{label:'Kosher phone',desc:'Only sites you approve, no pictures on web pages, no image search, no web pages inside apps. Social media, video, games, dating and shopping apps blocked; new apps wait for you. WhatsApp chats and calls work; Status and Channels closed.',
  set:{browserFilter:'off',safeSearch:true,youtubeDns:'strict',blockImages:true,blockImageSearch:true,blockAppGroups:'all',approveNew:true,noIncognito:true,blockWaStatus:true,blockWaChannels:true,inAppBrowsers:'all'}},
 strictest:{label:'Strictest',desc:'Approved sites only. SafeSearch on, strict YouTube Restricted Mode, no pictures on web pages, no image search. Every app group blocked (social media, games, video, dating, shopping). New apps wait for you. No incognito in Chrome.',
  set:{browserFilter:'off',safeSearch:true,youtubeDns:'strict',blockImages:true,blockImageSearch:true,blockAppGroups:'all',approveNew:true,noIncognito:true}},
 recommended:{label:'Recommended',desc:'Strict filter: adult, gambling, drugs, scam, piracy and social media sites blocked. SafeSearch on, YouTube Restricted Mode, no image search. Social media and dating apps blocked. New apps wait for you. No incognito in Chrome. Ads blocked.',
  set:{browserFilter:'strict',safeSearch:true,youtubeDns:'moderate',blockImages:false,blockImageSearch:true,blockAppGroups:['social','dating'],approveNew:true,noIncognito:true,blockAds:true}},
 light:{label:'Light',desc:'Moderate filter: adult, gambling, drugs, scam and piracy sites blocked. SafeSearch on, YouTube Restricted Mode. Dating apps blocked. Everything else open.',
  set:{browserFilter:'moderate',safeSearch:true,youtubeDns:'moderate',blockImages:false,blockImageSearch:false,blockAppGroups:['dating'],approveNew:false,noIncognito:false}}};
function applyLevel(c,s){const groups=Object.keys(state.appGroups||{});
 c.browserFilter=s.browserFilter;c.safeSearch=s.safeSearch;c.youtubeDns=s.youtubeDns;c.blockImages=s.blockImages;c.blockImageSearch=s.blockImageSearch;
 c.blockAppGroups=s.blockAppGroups==='all'?groups:s.blockAppGroups.filter(function(g){return groups.includes(g)});
 c.approveNew=s.approveNew;c.chromePolicy=Object.assign({},c.chromePolicy||{},{noIncognito:s.noIncognito});
 for(const k of ['blockWaStatus','blockWaChannels','inAppBrowsers','messageAlerts','blockAds'])if(s[k]!==undefined)c[k]=s[k];
 // Only "Email only" limits the internet to chosen apps; every other setup switches that off again.
 c.internetOnlyApps=!!s.internetOnlyApps;if(s.internetApps)c.internetApps=s.internetApps.slice()}
function renderLevels(box,d){
 const card=h('div',{class:'card'},h('h2',null,'Ready-made setups'),h('div',{class:'mute'},'Not sure what to switch on? Pick the one that fits. One tap sets many settings at once; you can still change any single setting afterwards. Your allowed sites, and apps you set to Allow, are kept.'));
 for(const k of Object.keys(LEVELS)){const L=LEVELS[k];
  card.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},L.label),h('div',{class:'mute small'},L.desc)),btn('Use this','tonal',async function(){
   if(!confirm('Set this phone to "'+L.label+'"?\n\n'+L.desc))return;
   applyLevel(d.config,L.set);try{await saveConfigFor(d,'Set to '+L.label+'. The phone picks it up '+pickup()+'.')}catch(e){snack(e.message,1)}render()})))}
 box.append(card)}

/** "Images" tab of Google, Bing and DuckDuckGo. */
/** Ad servers blocked phone-wide (with Moderate or Strict). */
function renderBlockAds(m,dv){const c=dv.config;
 m.append(h('div',{class:'card'},h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Block ads'),
  h('div',{class:'mute small'},dv.isWindows?'Ad servers are blocked in every browser and program on this computer (on Moderate and Strict). Needs LockGuard from November 13 or later; it updates itself.':dv.isBrowser?'No ads on web pages in this Browser, and no ads on YouTube (before or during videos, banners, promoted videos). Best effort on YouTube: it changes its pages from time to time.':'Ad servers are blocked in every app and browser on the phone, on every level (Chrome, Samsung Internet and the rest too). YouTube\'s own ads are removed in our Browser, the YouTube app, and Chrome with Inspection. A few apps may show empty boxes where ads were; switch it off if one stops working.')),
  sw(c.blockAds,async function(on){c.blockAds=on;try{await saveConfigFor(dv,on?'Ads blocked from the next check-in.':'Ads allowed again.')}catch(e){snack(e.message,1)}render()}))));
 renderAdsTuning(m,dv)}
/**
 * "Block ads", one part at a time: pause all ad blocking for a while when something stops working, YouTube's ads on or
 * off, and apps that may show ads (an app that breaks with its ads blocked). Shown under the Block ads switch while it is on.
 */
function renderAdsTuning(m,dv){
 const c=dv.config;if(dv.isWindows||dv.isBrowser||!c.blockAds)return;
 const save=async function(msg){try{await saveConfigFor(dv,msg)}catch(e){snack(e.message,1)}render()};
 const card=h('div',{class:'card'},h('h2',null,'Ad blocking: fine-tune'));
 const paused=(c.adsOffUntil||0)>Date.now();
 if(paused){
  const t=new Date(c.adsOffUntil);
  card.append(h('div',{class:'notice warn'},h('div',{style:'font-weight:600'},'Ad blocking is paused'),h('div',{class:'mute'},'Ads show everywhere until '+t.toLocaleString([],{weekday:'short',hour:'numeric',minute:'2-digit'})+', then blocking comes back by itself.'),
   h('div',{style:'margin-top:10px'},btn('Turn ad blocking back on now','',function(){c.adsOffUntil=0;save('Ad blocking is back on.')}))));
 }else{
  const until=function(ms){return function(){c.adsOffUntil=Date.now()+ms;save('Ad blocking paused. It comes back by itself.')}};
  const tonight=new Date();tonight.setHours(23,59,0,0);
  card.append(h('div',{class:'setting',style:'flex-wrap:wrap'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Something not working with ads blocked?'),
   h('div',{class:'mute small'},'Pause all ad blocking for a while. It comes back by itself, even if you forget.')),
   h('div',{class:'row',style:'flex:1 1 100%;margin-top:8px'},btn('1 hour','outline',until(3600e3)),btn('Until tonight','outline',function(){c.adsOffUntil=tonight.getTime();save('Ad blocking paused until tonight.')}),btn('1 day','outline',until(86400e3)),btn('1 week','outline',until(7*86400e3)))));
 }
 card.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Remove YouTube ads'),h('div',{class:'mute small'},'In YouTube on the web and in the YouTube icon. Switch off if videos will not play.')),
  sw(!c.adsYoutubeOff,function(on){c.adsYoutubeOff=!on;save(on?'YouTube ads are removed.':'YouTube shows its ads again; the rest stay blocked.')})));
 // Apps that may show ads.
 const allowed=c.adsAllowedApps||[],labelOf=function(p){const a=(dv.packages||[]).find(function(x){return x.p===p});return a?(a.l||p):p};
 const ap=h('div',{class:'setting',style:'flex-wrap:wrap'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Apps that may show ads'),h('div',{class:'mute small'},'For an app that breaks or will not load with its ads blocked (some games and free apps). Every other app stays ad-free.')));
 const chips=h('div',{style:'flex:1 1 100%;display:flex;flex-wrap:wrap;gap:6px'});
 for(const p of allowed)chips.append(h('span',{class:'chip'},labelOf(p),h('button',{type:'button',class:'x',title:'Block its ads again',onclick:function(){c.adsAllowedApps=allowed.filter(function(x){return x!==p});save(labelOf(p)+': ads blocked again.')}},'×')));
 const pick=h('select',{style:'flex:1;min-width:180px'});pick.append(new Option('Choose an app…',''));
 for(const a of (dv.packages||[]).filter(function(x){return x.p!==SELF_PACKAGE&&!x.s&&!allowed.includes(x.p)}).sort(function(x,y){return (x.l||x.p).localeCompare(y.l||y.p)}))pick.append(new Option(a.l||a.p,a.p));
 ap.append(chips,h('div',{class:'row',style:'flex:1 1 100%;margin-top:6px'},pick,btn('Allow its ads','tonal',function(){if(!pick.value){snack('Choose an app first.',1);return}c.adsAllowedApps=[...allowed,pick.value];save(labelOf(pick.value)+' may show ads now.')})));
 card.append(ap);
 m.append(card)}
/** Sites that will not open with ads blocked: their ads load, covered in black (our Browser). */
function renderAdsCovered(m,dv){const c=dv.config;if(dv.isWindows||!c.blockAds)return;
 const save=async function(msg){try{await saveConfigFor(dv,msg)}catch(e){snack(e.message,1)}render()};
 const card=h('div',{class:'card'},h('h2',null,'Sites that refuse ad blocking'),
  h('div',{class:'mute'},'Some sites will not open while ads are blocked. On these, the ads load so the site works, but every ad is covered in black and cannot be tapped. In our Browser; the ⋮ menu there also has "Show ads on this page (covered)".'));
 card.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Notice them automatically'),
  h('div',{class:'mute'},'When a page says "turn off your ad blocker", the Browser switches that site to covered ads and reloads it by itself.')),
  sw(!c.adsAutoCoverOff,function(on){c.adsAutoCoverOff=!on;save(on?'The Browser notices such sites by itself.':'Only the sites listed here.')})));
 const inp=h('input',{type:'text',class:'grow',placeholder:'e.g. example-news.com'});
 card.append(h('div',{class:'row',style:'margin-top:8px'},inp,btn('Add','tonal',function(){const host=hostOfUrl(inp.value.trim()).replace(/^www\./,'');if(!host)return;
  c.adsCoveredSites=[...new Set([...(c.adsCoveredSites||[]),host])];save('Ads on '+host+' load, covered.')})));
 for(const s of (c.adsCoveredSites||[]))card.append(h('div',{class:'row',style:'margin:6px 0'},h('span',{class:'grow'},s),btn('Block ads again','outline',function(){c.adsCoveredSites=(c.adsCoveredSites||[]).filter(function(x){return x!==s});save('Ads on '+s+' are blocked again.')})));
 const local=(dv.info&&dv.info.adsCovered)||[];
 if(local.length){card.append(h('div',{style:'margin-top:12px;font-weight:500'},'Switched on the phone'),h('div',{class:'mute small'},'Noticed by the Browser, or chosen in its ⋮ menu. They can be switched back from the same menu.'));
  for(const s of local)card.append(h('div',{class:'row',style:'margin:6px 0'},h('span',{class:'grow'},s),(c.adsCoveredSites||[]).includes(s)?null:btn('Keep on the list','outline',function(){c.adsCoveredSites=[...new Set([...(c.adsCoveredSites||[]),s])];save('Kept.')})))}
 m.append(card)}
function renderImageSearch(m,dv){const c=dv.config;
 m.append(h('div',{class:'card'},h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Block image search'),
  h('div',{class:'mute small'},'The "Images" tab of Google, Bing and DuckDuckGo is refused; normal searches keep working. '+(dv.isBrowser?'Applies to this browser.':'In our own browsers always. In Chrome and other browsers only with Inspection on (the last tab).'))),
  sw(c.blockImageSearch,async function(on){c.blockImageSearch=on;try{await saveConfigFor(dv,on?'Image search will be blocked.':'Image search is allowed again.')}catch(e){snack(e.message,1)}}))))}

/* ---------- Calls & texts ---------- */
function buildCallsGroup(m,dv){
 const sub=getSub('calls');
 if(sub==='rules')renderCallRules(m,dv);
 else if(sub==='calllog')renderCallLog(m,dv);
 else if(sub==='contacts')renderContacts(m,dv);
 else if(sub==='texts')renderTexts(m,dv);
}
const CALL_MODE_OPTS=[['all','Anyone'],['contacts','Only the phone\'s contacts and the numbers below'],['list','Only the numbers below']];
function renderCallRules(m,dv){
 const c=dv.config,save=async function(msg){try{await saveConfigFor(dv,msg)}catch(e){snack(e.message,1)}render()};
 const cc=(dv.info||{}).callControl;
 const wantIn=(c.callsIn||'all')!=='all',wantOut=(c.callsOut||'all')!=='all';
 if(wantIn||wantOut){
  let msg=null;
  if(!cc)msg='The phone has not reported yet whether call controls are ready (it needs the latest Agent build).';
  else if(cc.supported===false)msg='This phone\'s Android version is too old for call controls (Android 10 or newer is needed).';
  else if((wantIn&&!cc.screening)||(wantOut&&!cc.redirection))msg='One step left on the phone: tap the notification "Finish setting up call controls" and choose Allow (Android asks once; nobody can do this from here). Until then calls are not checked.';
  if(msg)m.append(h('div',{class:'card',style:'border-color:var(--warn)'},h('h2',null,'Not active yet'),h('div',{class:'mute'},msg)));
  else m.append(h('div',{class:'card'},h('div',{class:'mute'},'Call controls are active on the phone.')));
 }
 const sel=function(val,on){const s=h('select',{style:'max-width:100%'});for(const [v,l] of CALL_MODE_OPTS){const o=new Option(l,v);if((val||'all')===v)o.selected=true;s.append(o)}s.onchange=function(){on(s.value)};return s};
 m.append(h('div',{class:'card'},h('h2',null,'Who can call'),
  h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Incoming calls'),h('div',{class:'mute small'},'Calls from anyone else are rejected without ringing. Calls from hidden or private numbers cannot be blocked here; turn on "Block unknown callers" in the phone\'s own Phone app for those.')),
   sel(c.callsIn,function(v){c.callsIn=v;save('Saved. Applies at the next check-in.')})),
  h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Outgoing calls'),h('div',{class:'mute small'},'Calls to other numbers are stopped with a message. Emergency calls (911, 112 and so on) and voicemail always work.')),
   sel(c.callsOut,function(v){c.callsOut=v;save('Saved. Applies at the next check-in.')})),
  h('div',{class:'mute small',style:'margin-top:8px'},'"Contacts" lets through anyone saved in the phone\'s contacts, and he can add contacts himself. For full control choose "Only the numbers below". To stop call controls being switched off in Settings, turn on "Block changing default apps" (Security → Restrictions).'),
  !(c.restrictions||{}).defaultAppsDisabled&&(wantIn||wantOut)?h('div',{style:'margin-top:8px'},btn('Turn on "Block changing default apps"','tonal',function(){c.restrictions=Object.assign({},c.restrictions,{defaultAppsDisabled:true});save('Turned on.')})):null));
 const nc=h('div',{class:'card'},h('h2',null,'Allowed numbers ('+(c.callNumbers||[]).length+')'),h('div',{class:'mute'},'Used by both settings above. A number matches however it is written (with or without the country code, spaces or dashes).'));
 (c.callNumbers||[]).forEach(function(n,i){nc.append(h('div',{class:'row',style:'margin:6px 0'},h('span',{class:'grow'},(n.name?n.name+' · ':'')+n.number),btn('Remove','danger',function(){c.callNumbers.splice(i,1);save('Removed.')})))});
 const name=h('input',{type:'text',placeholder:'Name, e.g. Mom',style:'flex:1;min-width:140px'}),num=h('input',{type:'tel',placeholder:'Phone number',style:'flex:1;min-width:160px'});
 nc.append(h('div',{class:'row',style:'margin-top:10px;flex-wrap:wrap'},name,num,btn('Add number','',function(){
  if(num.value.replace(/\D/g,'').length<3){snack('Type a phone number.',1);return}
  c.callNumbers=(c.callNumbers||[]).concat([{name:name.value.trim(),number:num.value.trim()}]);save('Number added.')})));
 const calls=dv.calls||[],seen=new Set(),recent=[];
 for(const x of calls.slice().reverse()){const k=x.number.replace(/\D/g,'').slice(-9);if(!k||seen.has(k)||(c.callNumbers||[]).some(function(n){return n.number.replace(/\D/g,'').slice(-9)===k}))continue;seen.add(k);recent.push(x);if(recent.length>=8)break}
 if(recent.length){nc.append(h('div',{style:'font-weight:500;margin-top:14px'},'Add from recent calls'));
  for(const x of recent)nc.append(h('div',{class:'row',style:'margin:4px 0'},h('span',{class:'grow'},(x.name?x.name+' · ':'')+x.number),btn('Add','tonal',function(){c.callNumbers=(c.callNumbers||[]).concat([{name:x.name||'',number:x.number}]);save('Number added.')})))}
 m.append(nc);
 m.append(h('div',{class:'card'},h('div',{class:'mute small'},'Also in Security → Restrictions: "Block making calls" (all calls except emergency) and "Block sending and receiving SMS" (all texts). Android does not let an app block texts from just some numbers.')))}
function renderContacts(m,dv){
 const c=dv.config,save=async function(msg){try{await saveConfigFor(dv,msg)}catch(e){snack(e.message,1)}render()};
 const sw2=function(key,title,desc,on,off){return h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},title),h('div',{class:'mute small'},desc)),sw(c[key],function(v){c[key]=v;save(v?on:off)}))};
 m.append(h('div',{class:'card'},h('h2',null,'Contacts'),
  sw2('reportContacts','Show the phone\'s contacts here','The list is sent whenever it changes on the phone.','The list arrives with the next check-in.','Switched off.'),
  sw2('syncContacts','Put the allowed numbers into the phone\'s contacts','Every number under Who can call → Allowed numbers shows up by name in the phone app. Only contacts added this way are ever changed or removed. Android has no way to stop him adding contacts himself; for full control set calls to "Only the numbers below".','Allowed numbers go into the phone\'s contacts at the next check-in.','The contacts added this way are removed at the next check-in.')));
 const list=dv.contacts||[],allowed=(c.callNumbers||[]).map(function(n){return n.number.replace(/\D/g,'').slice(-9)});
 const card=h('div',{class:'card'},h('h2',null,'On the phone ('+list.length+')'));
 if(dv.contactsAt)card.append(h('div',{class:'mute small'},'Updated '+ago(dv.contactsAt)));
 if(!list.length)card.append(h('div',{class:'mute'},c.reportContacts?'Nothing yet. The list arrives with the phone\'s next check-in.':'Switch on "Show the phone\'s contacts here" above.'));
 for(const x of list){const k=x.number.replace(/\D/g,'').slice(-9),ok=k&&allowed.includes(k);
  card.append(h('div',{class:'row',style:'margin:4px 0'},h('span',{class:'grow'},(x.name||'(no name)')+' · '+x.number),ok?h('span',{class:'chip'},'allowed to call'):btn('Allow calls','tonal',function(){c.callNumbers=(c.callNumbers||[]).concat([{name:x.name,number:x.number}]);save('Added to the allowed numbers.')})))}
 m.append(card)}
/** The strictest option: read every text and call. It forces the two logs below it on, so they say so and cannot be switched off from under it. */
function strictCommsCard(m,dv){
 const c=dv.config,viaCf=dv.via==='cloudflare';
 m.append(h('div',{class:'card',style:c.strictComms?'border-color:var(--primary)':''},h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Read every text and call (the strictest option)'),
  h('div',{class:'mute small'},'Reads every text and every call on the phone, sent and received, with the words of each text. It switches on the call log and the texts log below. On the Raspberry Pi the phone sends what it reads at every check-in, and within seconds of a new text or call. If the phone is using Cloudflare it sends them only every 5 minutes, to stay inside Cloudflare\'s free plan. The person using the phone is shown on the phone that their texts and calls are read.'),
  c.strictComms&&viaCf?h('div',{class:'mute small',style:'margin-top:4px;color:var(--warn)'},'This phone is using Cloudflare right now, so its texts and calls arrive every 5 minutes.'):null),
  sw(c.strictComms,async function(on){
   if(on&&!confirm('Read every text and call on '+dv.name+'? The call log and the texts log (with the words) switch on, and the person using the phone is told on the phone.')){render();return}
   c.strictComms=on;
   try{await saveConfigFor(dv,on?'Reading every text and call. The past week arrives first, then everything new.':'Switched off. The call log and the texts log go back to their own switches.')}catch(e){snack(e.message,1)}render()}))))}
function logToggle(m,dv,title,desc,key,extra){
 const c=dv.config,forced=!!c.strictComms&&(key==='callLog'||key==='textLog');
 m.append(h('div',{class:'card'},h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},title),h('div',{class:'mute small'},desc),forced?h('div',{class:'mute small',style:'margin-top:4px'},'On because "Read every text and call" is on. Switch that off first to change this.'):null),
  sw(forced||c[key],async function(on){if(forced){snack('It is on because "Read every text and call" is on.',1);render();return}c[key]=on;try{await saveConfigFor(dv,on?'Switched on. Entries arrive with the phone\'s next check-ins (the past week first).':'Switched off.')}catch(e){snack(e.message,1)}render()})),extra||null))}
const CALL_TYPE_WORDS={in:'Incoming',out:'Outgoing',missed:'Missed',voicemail:'Voicemail',rejected:'Rejected',blocked:'Blocked',other:'Call'};
function dur(s){if(!s)return '';const m=Math.floor(s/60);return m?m+' min '+(s%60)+' s':s+' s'}
function renderCallLog(m,dv){
 strictCommsCard(m,dv);
 logToggle(m,dv,'Send the call log to the dashboard','Who the phone called, who called it, missed and blocked calls, and how long each call took.','callLog');
 const list=(dv.calls||[]).slice().reverse(),card=h('div',{class:'card'},h('h2',null,'Calls'));
 if(!list.length)card.append(h('div',{class:'mute'},dv.config.callLog?'Nothing yet. Calls show up after the phone\'s next check-in.':'Switch on the call log above.'));
 for(const x of list.slice(0,150))card.append(h('div',{class:'row',style:'margin:4px 0'},h('span',{style:'width:90px'},h('span',{class:'chip'+(x.type==='blocked'||x.type==='missed'?' bad':'')},CALL_TYPE_WORDS[x.type]||'Call')),h('span',{class:'grow'},(x.name?x.name+' · ':'')+(x.number||'hidden number')),h('span',{class:'mute small'},dur(x.secs)),h('span',{class:'mute small',style:'min-width:130px;text-align:right'},new Date(x.at).toLocaleString())));
 m.append(card)}
function renderTexts(m,dv){
 const c=dv.config;
 strictCommsCard(m,dv);
 logToggle(m,dv,'Send the texts (SMS) log to the dashboard','Who texted the phone and whom it texted, and when. Only ordinary text messages: not WhatsApp or other chat apps.','textLog',
  c.textLog?h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Include what the messages say'),h('div',{class:'mute small'},'Off: only who and when. On: the first 300 letters of each message are stored on the dashboard.')),sw(c.textContent,async function(on){c.textContent=on;try{await saveConfigFor(dv,on?'Message words included from now on.':'Only who and when from now on.')}catch(e){snack(e.message,1)}render()})):null);
 const list=(dv.texts||[]).slice().reverse(),card=h('div',{class:'card'},h('h2',null,'Texts'));
 if(!list.length)card.append(h('div',{class:'mute'},c.textLog?'Nothing yet. Texts show up after the phone\'s next check-in.':'Switch on the texts log above.'));
 for(const x of list.slice(0,150))card.append(h('div',{style:'margin:6px 0'},h('div',{class:'row'},h('span',{class:'chip'},x.type==='in'?'From':'To'),h('span',{class:'grow'},(x.name?x.name+' · ':'')+x.number),h('span',{class:'mute small'},new Date(x.at).toLocaleString())),x.text?h('div',{class:'mute',style:'margin:2px 0 0 8px;white-space:pre-wrap'},x.text):null));
 m.append(card)}
`;
