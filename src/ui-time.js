// Screen time, requests, the Play Store, YouTube and YouTube Music. Part of the dashboard page (see ui.js, which puts the parts together). Plain page script and CSS: no imports here.
export const UI_TIME = String.raw`
/* ---------- Screen time: what he used, and the limits ---------- */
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
/** r.w: when it was used, [[minute of the day, minutes], ...]; then the name can be pressed to see it. */
let usageOpen='';
function usageRows(box,rows,max){
 for(const r of rows){
  const bar=h('div',{class:'bar',style:'width:'+Math.max(1,Math.round(100*r.m/(max||1)))+'%'}),has=(r.w||[]).length>0;
  const nm=has?h('button',{class:'nm whenbtn',title:'When was it used?','aria-expanded':String(usageOpen===r.title)},r.name):h('div',{class:'nm',title:r.title||r.name},r.name);
  box.append(nm,h('div',{class:'track',title:r.name+': '+fmtMin(r.m)},bar),h('div',{class:'val'},fmtMin(r.m)+(r.extra||'')));
  if(!has)continue;
  const at=function(n){return new Date(2000,0,1,Math.floor(n/60),n%60).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})};
  const line=h('div',{class:'whenline',style:usageOpen===r.title?'':'display:none'},r.w.map(function(x){return h('span',{class:'chip'},at(x[0])+' · '+fmtMin(x[1]))}));
  nm.onclick=function(){const show=line.style.display==='none';line.style.display=show?'':'none';nm.setAttribute('aria-expanded',String(show));usageOpen=show?r.title:''};
  box.append(line)}}
/** The seven days before today: the average, against the week before, each day, and where the time went. */
function renderWeek(m,usage,days){
 const past=days.slice(1,8);if(!past.length)return;
 const avg=function(l){return Math.round(l.reduce(function(s,k){return s+(usage[k].total||0)},0)/l.length)};
 const a=avg(past),before=days.slice(8,15),diff=past.length>=5&&before.length>=4?a-avg(before):0;
 const wk=h('div',{class:'card'},h('h2',null,past.length===7?'Last 7 days':'Earlier days'),h('div',{class:'hero'},fmtMin(a)),
  h('div',{class:'mute'},'a day on average'+(Math.abs(diff)>=5?', '+fmtMin(Math.abs(diff))+(diff>0?' more':' less')+' than the week before':'')));
 const rows=past.map(function(k){return{name:dayName(k),m:usage[k].total}});
 const box=h('div',{class:'usage'});usageRows(box,rows,Math.max.apply(null,rows.map(function(r){return r.m}).concat([1])));wk.append(box);
 const sum=new Map();for(const k of past)for(const x of usage[k].apps||[]){const e=sum.get(x.p)||{name:x.l||x.p,title:x.p,m:0};e.m+=x.m||0;sum.set(x.p,e)}
 const top=[...sum.values()].filter(function(x){return x.m>0}).sort(function(x,y){return y.m-x.m}).slice(0,5);
 if(top.length){wk.append(h('div',{style:'font-weight:500;margin-top:18px'},'Where the time went'));const b2=h('div',{class:'usage'});usageRows(b2,top,top[0].m);wk.append(b2)}
 m.append(wk)}
function renderUsage(m,dv){
 const usage=dv.usage||{},days=Object.keys(usage).sort().reverse(),st=dv.config.screenTime||{};
 const send=function(minutes){return btn('Give '+minutes+' minutes','tonal',async function(){await call('POST','/api/devices/'+dv.id+'/command',{type:'addTime',args:{minutes:minutes}});snack('Extra time queued. It starts at the phone\'s next check-in ('+pickup()+').');load()})};
 if(!days.length){
  m.append(h('div',{class:'card'},h('h2',null,'Screen time'),h('div',{class:'mute'},'Nothing reported yet. The phone sends its screen time with each check-in once it is on a build that has this feature.')));
 }else{
  const today=usage[days[0]],limit=days[0]===phoneDay(dv).day?limitNow(dv):st.dailyLimit||0;
  const card=h('div',{class:'card'},h('h2',null,dayName(days[0])),h('div',{class:'hero'},fmtMin(today.total)),
   h('div',{class:'mute'},limit?'of '+fmtMin(limit)+' allowed today':'on screen so far. No daily limit is set.'));
  if(limit)card.append(h('div',{class:'meter',title:fmtMin(today.total)+' of '+fmtMin(limit)},h('i',{style:'width:'+Math.min(100,Math.round(100*today.total/limit))+'%'})));
  if(today.ok===false)card.append(h('div',{class:'chip warn',style:'margin-top:10px'},'LockGuard cannot see app usage on this phone'),
   h('div',{class:'mute small',style:'margin-top:6px'},'LockGuard switches usage access on by itself while the phone is unlocked (Safety, Health check, Fix now). Until then the time is counted less exactly.'));
  if(today.extraUntil&&today.extraUntil>Date.now())card.append(h('div',{class:'chip warn',style:'margin-top:10px'},'Extra time until '+new Date(today.extraUntil).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})));
  const apps=today.apps||[];
  if(apps.length){
   const box=h('div',{class:'usage'});
   usageRows(box,apps.map(function(a){const lim=(st.appLimits||{})[a.p];return{name:a.l||a.p,title:a.p,m:a.m,w:a.w,extra:lim?' of '+fmtMin(lim):''}}),apps[0].m);
   card.append(box);if(apps.some(function(a){return (a.w||[]).length}))card.append(h('div',{class:'mute small',style:'margin-top:10px'},'Press an app to see when it was used.'))}
  else card.append(h('div',{class:'mute small',style:'margin-top:10px'},'No app has been used for a full minute yet today.'));
  m.append(card);
  renderWeek(m,usage,days);
 }
 m.append(h('div',{class:'card'},h('h2',null,'Give extra time'),h('div',{class:'mute'},'Lifts bedtime and every time limit for that long, starting when the phone next checks in. Afterwards the limits apply again.'),
  h('div',{class:'row',style:'margin-top:8px'},send(15),send(30),send(60))));
 if(dv.isBrowser||dv.isWindows)return;
 const only=onlyToday(dv);
 m.append(h('div',{class:'card'},h('h2',null,'Only today'),h('div',{class:'mute'},only?'Today: '+(only.limit?fmtMin(only.limit):'no limit')+'. Tomorrow the usual limit is back.':'More or less screen time than usual, just for today.'),
  h('div',{class:'row',style:'margin-top:8px'},...quickActions(dv).filter(function(a){return a.id==='today'||a.id==='todayback'||a.id==='endextra'}).map(function(a){return btn(a.n,a.on?'':'tonal',a.run)}))))}
/** "45 min a day", "Open 16:00 to 18:00, every day", "Paused": every time rule of one app, in words. */
function appTimeWords(dv,p){
 const c=dv.config,st=c.screenTime||{},out=[],a=(c.apps||{})[p]||{};
 if(pausedUntil(dv,p))out.push('Paused until '+hhmm(pausedUntil(dv,p)));
 if(a.schedule&&a.mode!=='block'&&a.mode!=='broken')out.push('Open '+hoursText(a.schedule));
 if((st.appLimits||{})[p])out.push(fmtMin(st.appLimits[p])+' a day');
 if((st.appDayLimits||{})[p])out.push('another limit on some days');
 return out}
/** One line of the Rules page: a picture, a name, what is set now, and everything about it when it is opened. */
const RULE_ABOUT={'tr-groups':'Your own rules: a name, the apps, their hours, and if they can ask for more minutes.','tr-bed':'Locks the phone at night. Every night can have its own hours; choose the apps that still open.','tr-school':'Only the basics and the apps you choose open during school hours.','tr-daily':'A daily limit for the whole phone and for each app.','tr-sites':'A daily limit for a website.'};
function timeRule(box,key,icon,title,text,on,fill,flip){
 const s=flip?sw(on,flip):null;if(s)s.onclick=function(e){e.stopPropagation()}; // the switch itself does not open the line
 const det=h('details',{class:'trule','data-rule':title,'data-about':RULE_ABOUT[key]||'',open:open[key]?'':null});det.ontoggle=function(){open[key]=det.open};
 det.append(h('summary',null,h('span',{class:'tico'+(on?' on':'')},svgIcon(icon,'currentColor')),h('span',{class:'grow'},h('span',{class:'ct'},title),h('span',{class:'mute'},text)),s,h('span',{class:'chev'},'›')));
 const body=h('div',{class:'tbody'});fill(body);det.append(body);box.append(det)}
/** "22:00" as "10:00 PM". */
function clock12(s){const p=String(s||'0:0').split(':'),n=Number(p[0]);return (n%12||12)+':'+(p[1]||'00')+(n<12?' AM':' PM')}
/** Bedtime as a list: the usual hours first, then the nights that have their own. */
function bedGroups(b){return b?[{days:b.days||[],from:b.from,to:b.to}].concat(b.more||[]):[]}
/** "10:00 PM to 7:00 AM", or with the nights: "Sun Mon Tue 9:00 PM to 7:00 AM, Fri 11:00 PM to 8:00 AM". */
function bedText(b){return bedGroups(b).map(function(g){return (g.days.length===7?'':g.days.map(function(i){return DAY_NAMES[i]}).join(' ')+' ')+clock12(g.from)+' to '+clock12(g.to)}).join(', ')}
const NIGHTS=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
/** Is it that time now? bed: hours that begin after midnight belong to the night before. */
function inHours(g,bed){
 const n=new Date(),m=n.getHours()*60+n.getMinutes(),t=function(s){const p=String(s).split(':');return Number(p[0])*60+Number(p[1])},f=t(g.from),e=t(g.to),sh=bed&&f<300&&f<e?1:0;
 const has=function(x){return (g.days||[]).some(function(y){return (y+sh)%7===(x+7)%7})};
 return f<e?m>=f&&m<e&&has(n.getDay()):m>=f?has(n.getDay()):m<e&&has(n.getDay()-1)}
/** When these hours begin next: "tomorrow at 8:00 AM", "Monday at 8:00 AM". */
function nextOpen(g){
 const n=new Date(),now=String(n.getHours()).padStart(2,'0')+':'+String(n.getMinutes()).padStart(2,'0');
 for(let i=0;i<8;i++){const d=(n.getDay()+i)%7;if((g.days||[]).indexOf(d)<0||(!i&&g.from<=now))continue;return (i===0?'today':i===1?'tomorrow':NIGHTS[d])+' at '+clock12(g.from)}
 return ''}
/** The nights and hours of bedtime (key 'bedtime') or the days and hours of school time ('schoolTime'). Each night is in one row; a tap on it in another row moves it there. Saved with each tap. */
function bedEditor(x,dv,save,key){
 key=key||'bedtime';const bed=key==='bedtime',what=bed?'bedtime':'school time';
 const st=dv.config.screenTime,groups=bedGroups(st[key]).map(function(g){return {days:g.days.slice(),from:g.from,to:g.to}});
 const put=function(msg){const l=groups.filter(function(g){return g.days.length}),is=function(g){return inHours(g,bed)};
  if(l.some(is)&&!bedGroups(st[key]).some(is)&&!startsNow(bed)){render();return}
  st[key]=l.length>1?Object.assign({},l[0],{more:l.slice(1)}):l[0];return save(msg)};
 const box=h('div',{class:'beds'});
 for(const g of groups){
  const days=h('div',{class:'days'});
  ['Su','Mo','Tu','We','Th','Fr','Sa'].forEach(function(t,i){
   const on=g.days.indexOf(i)>=0,b=h('button',{type:'button',class:on?'on':'','aria-pressed':on?'true':'false','aria-label':NIGHTS[i]+(bed?' night':'')},t);
   b.onclick=function(){
    if(on&&groups.length===1&&g.days.length===1){snack('That is the last '+(bed?'night':'day')+'. Switch '+(bed?'Bedtime':'School time')+' off instead.',1);return}
    if(on)g.days=g.days.filter(function(d){return d!==i});
    else{for(const o of groups)o.days=o.days.filter(function(d){return d!==i});g.days=g.days.concat(i).sort()}
    put(NIGHTS[i]+(on?': no '+what+'.':': '+clock12(g.from)+' to '+clock12(g.to)+'.'))};
   days.append(b)});
  const from=h('input',{type:'time',value:g.from,'aria-label':(bed?'Bedtime':'School time')+' starts'}),to=h('input',{type:'time',value:g.to,'aria-label':(bed?'Bedtime':'School time')+' ends'});
  from.onchange=to.onchange=function(){if(!from.value||!to.value||from.value===to.value||(from.value===g.from&&to.value===g.to))return;g.from=from.value;g.to=to.value;put((bed?'Bedtime: ':'School time: ')+clock12(g.from)+' to '+clock12(g.to)+'.')};
  box.append(h('div',{class:'bedrow'},days,h('div',{class:'row',style:'justify-content:flex-start'},from,h('span',{class:'mute'},'to'),to)))}
 const used=[].concat.apply([],groups.map(function(g){return g.days})),free=[0,1,2,3,4,5,6].filter(function(i){return used.indexOf(i)<0});
 if(free.length&&(bed||free.join()!=='0,6'))box.append(h('div',{class:'mute small'},'No '+what+' on '+free.map(function(i){return NIGHTS[i]}).join(', ')+'.'));
 if(groups.length<7&&(free.length||used.length>groups.length)){
  const add=h('button',{type:'button',class:'ctl slim bedadd'},bed?'+ Other hours on some nights':'+ Other hours on some days');
  add.onclick=function(){
   const big=groups.slice().sort(function(a,b){return b.days.length-a.days.length})[0],week=big.days.filter(function(i){return i===5||i===6});
   const mine=free.length&&bed?free:week.length&&week.length<big.days.length?week:big.days.slice(-1);
   for(const o of groups)o.days=o.days.filter(function(d){return mine.indexOf(d)<0});
   const g=bed?{days:mine,from:big.from==='23:00'?'22:00':'23:00',to:big.to}:{days:mine,from:big.from,to:big.to==='14:00'?'13:00':'14:00'};groups.push(g);
   put(mine.map(function(i){return NIGHTS[i]}).join(', ')+': '+clock12(g.from)+' to '+clock12(g.to)+'. Change it below.')};
  box.append(add)}
 x.append(box)}
/** "phone" and "messages" stand for whichever app does that on the phone. */
function lockName(dv,p){return p==='phone'?'Phone':p==='messages'?'Messages':((dv.packages||[]).find(function(a){return a.p===p})||{}).l||p}
/** Which apps still open: at night (and when the parent locks the phone), when the time of the day is used up, in school time. */
const STAY={
 bed:{now:function(d){return d.config.lockApps||['phone']},put:function(d,l){d.config.lockApps=l},says:'Tap one to lock or unlock it. The unlocked ones are on the locked screen, and only they open.'},
 day:{now:function(d){return d.config.limitApps||d.config.lockApps||['phone']},put:function(d,l){d.config.limitApps=l},says:'Tap one to lock or unlock it. The unlocked ones are on the locked screen, and only they open.'},
 school:{now:function(d){const st=d.config.screenTime||{};return st.schoolApps||st.exempt||[]},put:function(d,l){d.config.screenTime.schoolApps=l},says:'Phone, Messages, Contacts, Clock and Calculator always open then. Add what they need for school.'}};
function stayWords(dv,kind){const l=STAY[kind].now(dv);return l.length?l.map(function(p){return lockName(dv,p)}).join(', '):kind==='school'?'Only the basics':'None, only emergency calls'}
/** Those apps as they are on the locked screen. Tap = locked or unlocked. */
function lockPicker(x,dv,save,kind){
 const c=dv.config,chosen=STAY[kind].now(dv),key='tr-lockmore-'+kind;
 x.append(h('div',{class:'mute'},STAY[kind].says));
 const set=function(p,on){const l=chosen.filter(function(y){return y!==p});if(on)l.push(p);STAY[kind].put(dv,l);save(lockName(dv,p)+(on?' stays open then.':' is closed then.'))};
 const tile=function(p,icon){const on=chosen.indexOf(p)>=0,b=h('button',{type:'button',class:'ltile'+(on?' on':''),'data-find':(lockName(dv,p)+' '+p).toLowerCase(),'aria-pressed':on?'true':'false'},h('span',{class:'lico'},icon,h('span',{class:'lbadge'},svgIcon(on?'unlock':'lock','currentColor'))),h('span',{class:'lname'},lockName(dv,p)));b.onclick=function(){set(p,!on)};return b};
 const pic=function(n){return h('span',{class:'tico on big'},svgIcon(n,'currentColor'))};
 const others=(dv.packages||[]).filter(function(a){return a.p!==SELF_PACKAGE&&((c.apps||{})[a.p]||{}).mode!=='block'&&((c.apps||{})[a.p]||{}).mode!=='broken'}).sort(function(a,b){return (a.l||a.p).localeCompare(b.l||b.p)});
 const grid=h('div',{class:'ltiles'});
 if(kind!=='school')grid.append(tile('phone',pic('phone')),tile('messages',pic('message')));
 for(const a of others.filter(function(a){return chosen.indexOf(a.p)>=0}))grid.append(tile(a.p,appIconEl(a,56)));
 const more=open[key],plus=h('button',{type:'button',class:'ltile lplus'},h('span',{class:'lico'},h('span',{class:'tico big'},more?'✓':'+')),h('span',{class:'lname'},more?'Done':'Add apps'));plus.onclick=function(){open[key]=!more;render()};
 grid.append(plus);x.append(grid);
 if(!more)return;
 const box=h('div',{class:'ltiles'}),q=h('input',{type:'text',class:'planfind',style:'margin-top:14px',placeholder:'Find an app'});q.oninput=function(){const w=q.value.trim().toLowerCase();for(const e of box.children)e.style.display=e.getAttribute('data-find').indexOf(w)>=0?'':'none'};
 for(const a of others.filter(function(a){return chosen.indexOf(a.p)<0}))box.append(tile(a.p,appIconEl(a,56)));
 x.append(q,box)}
/** Before hours that have begun already: they work at once, and this may be the phone in the parent's own hand. */
function startsNow(bed){return confirm(bed?'By these hours it is bedtime right now: the phone locks at once. Go on?':'By these hours it is school time right now: the other apps close at once. Go on?')}
/* ---------- groups of apps that close together ---------- */
function plusMin(t,n){const m=(Number(t.slice(0,2))*60+Number(t.slice(3,5))+n)%1440;return String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0')}
let grpEdit=null; // the group being made or changed: {dev, id, name, apps, from, to, ask, auto}
/** When this group closes again with some more minutes tonight, by the phone's own clock (the same as groupUntil in policy.js). */
function groupMoreUntil(d,id,minutes){
 const g=(d.config.appHours||[]).find(function(x){return x.id===id}),now=Date.now();if(!g)return 0;
 const n=function(s){return Number(s.slice(0,2))*60+Number(s.slice(3,5))},tz=Number((d.info||{}).tz)||0,m=(((Math.floor(now/60000)+tz)%1440)+1440)%1440,f=n(g.from),len=(n(g.to)-f+1440)%1440,since=(m-f+1440)%1440;
 const had=(d.config.appHoursMore||{})[id]||0,start=Math.floor(now/60000)*60000-since*60000+86400000;
 const end=(since<len?start-86400000:start)+g.ask*60000;if(g.askTo&&minutes===g.ask&&end>now)return Math.max(had,end); // "open till 1:00"
 return Math.max(since<len?now:start,had>now?had:0)+minutes*60000}
/** What giving this group its extra time is called right now: "Open till 1:00 AM", or "15 more minutes" (also when that moment is over tonight). */
function groupMoreWord(d,g){const n=function(s){return Number(s.slice(0,2))*60+Number(s.slice(3,5))},tz=Number((d.info||{}).tz)||0,m=(((Math.floor(Date.now()/60000)+tz)%1440)+1440)%1440,since=(m-n(g.from)+1440)%1440;
 return g.askTo&&(since<g.ask||!groupClosedNow(d,g))?'Open till '+clock12(g.askTo):(g.ask||15)+' more minutes'}
/** Does this group close at night? Otherwise its words are "every day" and "today" (the same as groupAtNight in policy.js). */
function groupNightly(g){return g.from>='18:00'||g.from<'05:00'||g.to<=g.from}
function groupEach(g){return groupNightly(g)?'every night':'every day'}
function groupToday(g){return groupNightly(g)?'tonight':'today'}
/** The apps of a group, with the ones that were named before they were on the phone and are there now. */
function groupWaiting(d,g){const w=function(s){return String(s||'').toLowerCase().replace(/[^a-z0-9\u0590-\u05ff]+/g,' ').trim()};return (g.later||[]).filter(function(n){return !(d.packages||[]).some(function(a){const l=w(a.l);return l===w(n)||!a.s&&w(n).length>3&&l.indexOf(w(n)+' ')===0})})}
/** Every app of a group: the chosen ones, and the ones of its kinds that are in no other group. */
function groupApps(d,g){const k=g.kinds||[],else_={};for(const y of d.config.appHours||[])for(const p of y.apps)else_[p]=1;
 return g.apps.concat(!k.length?[]:(d.packages||[]).filter(function(a){return !else_[a.p]&&g.apps.indexOf(a.p)<0&&(k.indexOf(a.kind)>=0||a.kind==='gambling'&&k.indexOf('games')>=0)&&(g.not||[]).indexOf(a.p)<0}).map(function(a){return a.p}))}
function groupClosedNow(d,g){const n=function(s){return Number(s.slice(0,2))*60+Number(s.slice(3,5))},tz=Number((d.info||{}).tz)||0,m=(((Math.floor(Date.now()/60000)+tz)%1440)+1440)%1440;return (m-n(g.from)+1440)%1440<(n(g.to)-n(g.from)+1440)%1440}
function groupAskWords(g){return !g.ask?'They can’t ask for more time':g.askTo?'From '+clock12(g.from)+' to '+clock12(g.askTo)+' they can ask for “open till '+clock12(g.askTo)+'”'+(g.auto?', and get it by itself':', and you answer')+'. After that there is no asking':g.auto?'Once a '+(groupNightly(g)?'night ':'day ')+g.ask+' more minutes by itself, then they ask you':'They can ask for '+g.ask+' more minutes'}
function renderAppHours(x,dv){
 const c=dv.config,list=c.appHours||[],save=async function(msg){try{await saveConfigFor(dv,msg)}catch(e){snack(e.message,1)}render()};
 const app=function(p){return (dv.packages||[]).find(function(a){return a.p===p})||{p:p,l:((c.apps||{})[p]||{}).label||p}};
 const edit=function(g){grpEdit=Object.assign({dev:dv.id,step:0,id:'',name:'',apps:[],from:'00:45',to:'07:00',ask:15,auto:false},g||{});grpEdit.apps=g?groupApps(dv,g):[];grpEdit.kinds=(grpEdit.kinds||[]).slice();grpEdit.later=(grpEdit.later||[]).slice();open['tr-groups']=true;render()};
 if(grpEdit&&grpEdit.dev===dv.id){groupEditor(x,dv,save);return}
 x.append(h('div',{class:'mute'},'Give it a name, pick the apps, and set their hours. They close and open together; the rest of the phone keeps working.'));
 for(const g of list){
  const icons=h('div',{class:'row',style:'gap:6px;flex-wrap:wrap;justify-content:flex-start;margin:8px 0'});const has=groupApps(dv,g);for(const p of has.slice(0,14))icons.append(h('span',{title:app(p).l||p},appIconEl(app(p),30)));if(has.length>14)icons.append(h('span',{class:'mute small'},'and '+(has.length-14)+' more'));
  const unsure=(g.kinds||[]).length?(dv.packages||[]).filter(function(a){return !a.s&&!a.kind&&a.p!==SELF_PACKAGE&&!list.some(function(y){return y.apps.indexOf(a.p)>=0})}).map(function(a){return a.l||a.p}):[];
  const wait=groupWaiting(dv,g);
  const more=(c.appHoursMore||{})[g.id]||0,extra=g.ask||15;
  x.append(h('div',{class:'card',style:'margin-top:12px'},h('div',{class:'ct'},g.name),h('div',{class:'mute'},'Closed '+clock12(g.from)+' to '+clock12(g.to)+', '+groupEach(g)+'. '+groupAskWords(g)+'.'),(g.kinds||[]).length?h('div',{class:'mute small',style:'margin-top:4px'},'Every app of these kinds, new ones too: '+g.kinds.map(kindName).join(', ')+'.'):null,icons,unsure.length?h('div',{class:'mute small',style:'margin-bottom:8px'},'LockGuard doesn’t know what these are, so they stay open: '+unsure.slice(0,8).join(', ')+(unsure.length>8?' and '+(unsure.length-8)+' more':'')+'. Tap Change to add them.'):null,wait.length?h('div',{class:'mute small',style:'margin-bottom:8px'},'Saved for when they are installed: '+wait.join(', ')):null,
   more>Date.now()?h('div',{class:'mute small',style:'margin-bottom:8px'},(groupNightly(g)?'Tonight':'Today')+' open until '+new Date(more).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})+' (this computer’s time).'):null,
   h('div',{class:'row',style:'gap:8px;flex-wrap:wrap;justify-content:flex-start'},btn('Change','',function(){edit(g)}),
    btn(groupMoreWord(dv,g)+' '+groupToday(g),'tonal',function(){c.appHoursMore=Object.assign({},c.appHoursMore,{[g.id]:groupMoreUntil(dv,g.id,extra)});return save(g.name+': more time '+groupToday(g)+'.')}),
    btn('Delete','outline',function(){if(!confirm('Delete the group '+g.name+'? Its apps stay open at those hours then.'))return;c.appHours=list.filter(function(y){return y.id!==g.id});return save(g.name+' is gone.')}))))}
 x.append(h('div',{class:'row',style:'margin-top:12px;justify-content:flex-start'},btn('+ Add one','',function(){edit(null)})))}
/** Everything about one group in one place; nothing goes to the phone before Save. */
function groupEditor(x,dv,save){
 const c=dv.config,g=grpEdit,list=c.appHours||[];g.kinds=g.kinds||[];const nameOf=function(a){return a.l||a.p};
 const other=function(p){return list.find(function(y){return y.id!==g.id&&y.apps.indexOf(p)>=0})};
 const all=(dv.packages||[]).filter(function(a){return a.p!==SELF_PACKAGE&&!a.prot&&(!a.s||(a.kind&&a.kind!=='basic')||g.apps.indexOf(a.p)>=0)}).sort(function(a,b){return nameOf(a).localeCompare(nameOf(b))});
 const name=h('input',{type:'text',maxlength:40,placeholder:'Name, like Social at night',value:g.name,'aria-label':'Name of the group'});name.oninput=function(){g.name=name.value};name.onkeydown=function(e){if(e.key==='Enter'){e.preventDefault();go(1)}};
 const p1=h('div',null),p2=h('div',null),p3=h('div',null),parts=[p1,p2,p3],tabs=h('div',{class:'kchips',style:'margin:10px 0'}),foot=h('div',{class:'row',style:'margin-top:16px;gap:8px;flex-wrap:wrap;justify-content:flex-start'});let next=null,back=null,saveB=null;
 const from=h('input',{type:'time',value:g.from,'aria-label':'Closed from'}),to=h('input',{type:'time',value:g.to,'aria-label':'Open again at'});from.onchange=function(){g.from=from.value};to.onchange=function(){g.to=to.value};
 const ask=h('select',{'aria-label':'More time'});for(const o of [['no','No, never'],['ask','Yes, they ask and I answer'],['auto','Yes, once a day by itself, then they ask me']])ask.append(new Option(o[1],o[0]));ask.value=!g.ask?'no':g.auto?'auto':'ask';
 const mins=h('select',{'aria-label':'How many minutes'}),opts=[1,3,5,10,15,20,30,45,60];if(g.ask&&opts.indexOf(g.ask)<0)opts.push(g.ask);for(const n of opts)mins.append(new Option(n+(n===1?' minute':' minutes'),String(n)));mins.append(new Option('Open till a set time','to'));mins.value=g.askTo?'to':String(g.ask||15);
 const till=h('input',{type:'time',value:g.askTo||plusMin(g.from,15),'aria-label':'Open till'}),tillWhy=h('div',{class:'mute small',style:'margin-top:6px'},'They can ask only from closing time until then, with that one choice.');
 const setAsk=function(){const fixed=mins.value==='to';g.ask=ask.value==='no'?0:fixed?15:Number(mins.value);g.askTo=g.ask&&fixed?till.value:'';g.auto=ask.value==='auto';mins.style.display=g.ask?'':'none';till.style.display=tillWhy.style.display=g.askTo!==''||g.ask&&fixed?'':'none'};ask.onchange=mins.onchange=till.onchange=setAsk;setAsk();
 const soon=h('input',{type:'text',maxlength:300,value:(g.later||[]).join(', '),placeholder:'Names, like Roblox, Clash Royale','aria-label':'Apps that are not on the phone yet'});soon.oninput=function(){g.later=soon.value.split(',').map(function(s){return s.trim()}).filter(function(s){return s.length>1})};
 p1.append(h('div',{style:'font-weight:500;margin-bottom:6px'},'What do you want to call it?'),name);p3.append(
  h('div',{class:'row',style:'justify-content:flex-start;margin-top:12px'},h('span',null,'Closed from'),from,h('span',{class:'mute'},'to'),to,h('span',{class:'mute'},'every day')),
  h('div',{class:'row',style:'justify-content:flex-start;margin-top:12px;flex-wrap:wrap'},h('span',null,'Can they get more time?'),ask,mins,till),tillWhy);
 const count=h('h3',null,''),grid=h('div',{class:'ltiles noindex'}),q=h('input',{type:'text',class:'planfind',style:'margin:10px 0',placeholder:'Find an app'}),chips=h('div',{class:'kchips'});let kind='';
 const tiles=[];
 const paint=function(){count.textContent=g.apps.length?g.apps.length+(g.apps.length===1?' app':' apps')+' in the group':'Tap the apps that go in it';
  const w=q.value.trim().toLowerCase();for(const t of tiles){const on=g.apps.indexOf(t.a.p)>=0;t.b.className='ltile'+(on?' on':'');t.b.setAttribute('aria-pressed',on?'true':'false');t.mark.textContent=on?'✓':'+';t.show=(nameOf(t.a)+' '+t.a.p).toLowerCase().indexOf(w)>=0&&(!kind||(kind==='in'?on:t.a.kind===kind));t.b.style.display=t.show?'':'none'}
  for(const b of chips.children)if(b.getAttribute('data-k')!==null)b.className=b.getAttribute('data-k')===kind?'shut':''};
 for(const a of all){const mark=h('span',{class:'lbadge'},'+'),o=other(a.p),b=h('button',{type:'button',class:'ltile'},h('span',{class:'lico'},appIconEl(a,56),mark),h('span',{class:'lname'},nameOf(a)),o?h('span',{class:'mute small'},'in '+o.name):null);
  b.onclick=function(){g.apps=g.apps.indexOf(a.p)>=0?g.apps.filter(function(p){return p!==a.p}):g.apps.concat(a.p);paint()};tiles.push({a:a,b:b,mark:mark});grid.append(b)}
 const chip=function(k,label){const b=h('button',{type:'button','data-k':k},label);b.onclick=function(){kind=k;paint()};chips.append(b)};
 chip('','All');chip('in','In the group');for(const k of (state&&state.appKinds)||[])if(all.some(function(a){return a.kind===k[0]}))chip(k[0],k[1]);
 const kbox=h('div',{class:'kchips'}),paintK=function(){for(const b of kbox.children){const on=g.kinds.indexOf(b.getAttribute('data-k'))>=0;b.className=on?'shut':'';b.setAttribute('aria-pressed',on?'true':'false')}};
 for(const k of (state&&state.appKinds)||[]){const b=h('button',{type:'button','data-k':k[0]},k[1]),of=function(a){return a.kind===k[0]||k[0]==='games'&&a.kind==='gambling'};b.onclick=function(){const on=g.kinds.indexOf(k[0])<0;g.kinds=on?g.kinds.concat(k[0]):g.kinds.filter(function(y){return y!==k[0]});for(const a of all)if(of(a)){const at=g.apps.indexOf(a.p);if(on&&at<0)g.apps.push(a.p);if(!on&&at>=0)g.apps.splice(at,1)}paintK();paint()};kbox.append(b)}paintK();
 p2.append(h('div',{style:'font-weight:500'},'Whole kinds'),h('div',{class:'mute small',style:'margin:2px 0 6px'},'Every app of the kind, also ones that are installed later.'),kbox);
 const shown=btn('Add all that are shown','tonal',function(){for(const t of tiles)if(t.show&&g.apps.indexOf(t.a.p)<0)g.apps.push(t.a.p);paint()});
 q.oninput=paint;p2.append(count,chips,q,shown,grid,h('div',{style:'margin-top:14px;font-weight:500'},'Not on the phone yet?'),h('div',{class:'mute small',style:'margin:2px 0 6px'},'Write the names, with commas. They join the group the moment they are installed.'),soon);
 saveB=btn('Save','',function(){
   if(!g.apps.length&&!(g.later||[]).length&&!g.kinds.length){go(1);snack('Tap at least one app.',1);return}if(!from.value||!to.value||from.value===to.value){snack('Choose two different times.',1);return}const byKind=function(p){const a=all.find(function(y){return y.p===p});return !!a&&(g.kinds.indexOf(a.kind)>=0||a.kind==='gambling'&&g.kinds.indexOf('games')>=0)},own=g.apps.filter(function(p){return !byKind(p)||other(p)}),not=(g.not||[]).filter(function(p){return !all.some(function(a){return a.p===p})}).concat(all.filter(function(a){return byKind(a.p)&&g.apps.indexOf(a.p)<0&&!other(a.p)}).map(function(a){return a.p}));
   if(own.length>100){snack('At most 100 apps in a group.',1);return}
   const mm=function(t){return Number(t.slice(0,2))*60+Number(t.slice(3,5))},far=function(t){return (mm(t)-mm(from.value)+1440)%1440};
   if(g.ask&&mins.value==='to'){g.askTo=till.value;if(!till.value||!far(till.value)||far(till.value)>Math.min(180,far(to.value))){snack('“Open till” has to be after '+clock12(from.value)+', at most 3 hours later.',1);return}g.ask=far(till.value)}
   const one={id:g.id||'g'+Date.now().toString(36),name:name.value.trim()||(groupNightly({from:from.value,to:to.value})?'Night apps':own.length===1&&!g.kinds.length?nameOf(all.find(function(a){return a.p===own[0]})||{p:own[0]})+' hours':'Daytime apps'),apps:own,kinds:g.kinds.length?g.kinds:undefined,not:not.length?not:undefined,from:from.value,to:to.value,ask:g.ask,auto:g.auto,askTo:g.askTo||undefined,later:(g.later||[]).length?g.later:undefined};
   if(groupClosedNow(dv,one)&&!confirm('By these hours it is their closing time right now: these apps close at once. Go on?'))return;
   const rest=list.map(function(y){return y.id===one.id?one:Object.assign({},y,{apps:y.apps.filter(function(p){return one.apps.indexOf(p)<0}),kinds:(y.kinds||[]).filter(function(k){return g.kinds.indexOf(k)<0})})}).filter(function(y){return y.apps.length||(y.later||[]).length||(y.kinds||[]).length});
   c.appHours=g.id?rest:rest.concat(one);grpEdit=null;return save(one.name+': closed '+clock12(one.from)+' to '+clock12(one.to)+', '+groupEach(one)+'.')});
 next=btn('Next','',function(){go((g.step||0)+1)});back=btn('Back','tonal',function(){go((g.step||0)-1)});
 ['Name','Apps','Hours'].forEach(function(t,i){const b=h('button',{type:'button'},(i+1)+'. '+t);b.onclick=function(){go(i)};tabs.append(b)});
 // One step at a time for a new one; when it is changed, any step can be tapped and saved right away.
 function go(i){
  if(i>0&&!g.id&&!g.name.trim()){snack('Give it a name first.',1);i=0}
  if(i>1&&!g.id&&!g.apps.length&&!(g.later||[]).length&&!g.kinds.length){snack('Tap at least one app.',1);i=1}
  g.step=i;parts.forEach(function(p,k){p.style.display=k===i?'':'none'});for(let k=0;k<3;k++){tabs.children[k].className=k===i?'shut':'';tabs.children[k].setAttribute('aria-pressed',k===i?'true':'false')}
  back.style.display=i?'':'none';next.style.display=i<2?'':'none';next.className=g.id?'btn tonal':'btn';saveB.style.display=i===2||g.id?'':'none';if(i===0&&!g.id)setTimeout(function(){if(name.isConnected)name.focus({preventScroll:true})},50)}
 foot.append(back,next,saveB,btn('Cancel','outline',function(){grpEdit=null;render()}));
 x.append(h('h3',null,g.id?'Change '+(g.name||'the group'):'New group'),tabs,p1,p2,p3,foot);paint();go(g.step||0)}
/** The three rules of the whole phone: Bedtime, School time, Time each day. A tap opens one with everything about it, also which apps still open then. */
function timeRows(m,dv,save){
 const c=dv.config,st=c.screenTime=c.screenTime||{dailyLimit:0,bedtime:null,appLimits:{},exempt:[]};st.appLimits=st.appLimits||{};
 // ---- the parent's own groups first: a name, the apps, the hours
 const own=h('div',{class:'card owngroups',style:'max-width:720px','data-rule':'App groups','data-about':RULE_ABOUT['tr-groups']},h('h2',null,'App groups'));renderAppHours(own,dv);m.append(own);
 const box=h('div',{class:'trules'});
 const hours=function(key,id,icon,name,first,fill){
  const on=!!st[key],last=st[key+'Last'],bed=key==='bedtime';
  timeRule(box,id,icon,name,on?(bed?'Locked ':'Only some apps ')+bedText(st[key]):last?'Off. Was '+bedText(last):'Off',on,function(x){
   if(!on){x.append(h('div',{class:'mute'},bed?'Switch it on, then choose the nights, the hours and the apps that still open.':'Switch it on, then choose the days, the hours and the apps that still open.'));return}
   bedEditor(x,dv,save,key);fill(x)},
  function(yes){
   if(yes){const want=last||first;if(bedGroups(want).some(function(g){return inHours(g,bed)})&&!startsNow(bed)){render();return}st[key]=want;open[id]=true}
   else{st[key+'Last']=st[key];st[key]=null}
   save(name+(yes?': '+bedText(st[key])+'.':' is off. Its hours are kept.'))})};
 hours('bedtime','tr-bed','moon','Bedtime',{days:[0,1,2,3,4,5,6],from:'22:00',to:'07:00'},function(x){
  x.append(h('h3',null,'Apps on the locked screen'));lockPicker(x,dv,save,'bed');
  x.append(simpleSwitch('Black and white at bedtime','The screen loses its colors while the phone is locked for the night.',c.bedGray!==false,function(v){c.bedGray=v;save(v?'Black and white at bedtime: on.':'The screen keeps its colors at bedtime.')}))});
 hours('schoolTime','tr-school','school','School time',{days:[1,2,3,4,5],from:'08:00',to:'15:00'},function(x){
  x.append(h('h3',null,'Apps that open in school time'));lockPicker(x,dv,save,'school');
  const br=st.schoolBreak;
  x.append(simpleSwitch('Break (lunch)',br?'The phone works normally then.':'None.',!!br,function(v){st.schoolBreak=v?{from:'12:00',to:'12:45'}:null;save(v?'Break: 12:00 PM to 12:45 PM.':'No break.')}));
  if(br){const f=h('input',{type:'time',value:br.from,'aria-label':'Break starts'}),t=h('input',{type:'time',value:br.to,'aria-label':'Break ends'});
   f.onchange=t.onchange=function(){if(!f.value||!t.value||(f.value===br.from&&t.value===br.to))return;if(f.value>=t.value){snack('The break has to end after it starts.',1);return}st.schoolBreak={from:f.value,to:t.value};save('Break: '+clock12(f.value)+' to '+clock12(t.value)+'.')};
   x.append(h('div',{class:'row',style:'justify-content:flex-start'},f,h('span',{class:'mute'},'to'),t))}});
 // ---- some kinds of apps closed every night, while the rest of the phone works
 const nh=st.kindHours,nhl=st.kindHoursLast,nhText=function(v){return v.kinds.map(kindName).join(', ')+' · '+clock12(v.from)+' to '+clock12(v.to)};
 timeRule(box,'tr-kinds','lock','Close some apps at night',nh?nhText(nh):nhl?'Off. Was '+nhText(nhl):'Off',!!nh,function(x){
  if(!nh){x.append(h('div',{class:'mute'},'Switch it on, then choose the hours and which kinds of apps close. The rest of the phone keeps working.'));return}
  const f=h('input',{type:'time',value:nh.from,'aria-label':'Closed from'}),t=h('input',{type:'time',value:nh.to,'aria-label':'Open again at'});
  f.onchange=t.onchange=function(){if(!f.value||!t.value||(f.value===nh.from&&t.value===nh.to))return;if(f.value===t.value){snack('The two times have to be different.',1);return}nh.from=f.value;nh.to=t.value;save('Closed every night '+clock12(nh.from)+' to '+clock12(nh.to)+'.')};
  x.append(h('div',{class:'row',style:'justify-content:flex-start'},h('span',null,'Closed from'),f,h('span',{class:'mute'},'to'),t));
  const mine=function(k){return (dv.packages||[]).filter(function(a){return a.kind===k&&a.p!==SELF_PACKAGE&&!a.prot&&!appShut(dv,a.p)&&!((c.apps||{})[a.p]||{}).schedule})},stays=nh.stay||[];
  x.append(h('h3',null,'Which apps'));
  const kinds=((state&&state.appKinds)||[]).map(function(k){return [k,mine(k[0])]}).filter(function(k){return k[1].length||nh.kinds.indexOf(k[0][0])>=0});
  for(const k of kinds){const id=k[0][0],list=k[1],on=nh.kinds.indexOf(id)>=0,icons=h('span',{class:'kicons',style:'min-width:44px'});for(const a of list.slice(0,4))icons.append(appIconEl(a,26));
   x.append(h('div',{class:'setting',style:'align-items:center;gap:12px'+(on&&list.length?';border-bottom:0':'')},icons,h('div',{class:'grow'},h('div',{style:'font-weight:500'},k[0][1]),h('div',{class:'mute small'},list.length?list.slice(0,3).map(function(a){return a.l||a.p}).join(', ')+(list.length>3?' and '+(list.length-3)+' more':''):'None on this phone')),
    sw(on,function(v){const now=v?nh.kinds.concat(id):nh.kinds.filter(function(y){return y!==id});if(!now.length){snack('Keep at least one kind, or switch the whole rule off.',1);render();return}nh.kinds=now;save(k[0][1]+(v?' close at night.':' stay open at night.'))})));
   if(on&&list.length){const chips=h('div',{class:'kchips',style:'margin:0 0 10px 56px'});
    for(const a of list){const stay=stays.indexOf(a.p)>=0,b=h('button',{type:'button',class:stay?'':'shut','aria-pressed':stay?'false':'true',title:stay?'Stays open at night':'Closes at night'},appIconEl(a,20),h('span',null,a.l||a.p),h('span',{class:'n'},stay?'stays open':'closes'));
     b.onclick=function(){const now=stay?stays.filter(function(y){return y!==a.p}):stays.concat(a.p);if(now.length)nh.stay=now;else delete nh.stay;save((a.l||a.p)+(stay?' closes at night.':' stays open at night.'))};chips.append(b)}
    x.append(chips)}}
  x.append(h('div',{class:'mute small',style:'margin-top:8px'},'Tap an app to leave it open at night. New apps of these kinds are included. An app with set hours of its own keeps those. Websites on the home screen that run in a browser close with it.'))},
  function(yes){if(yes){st.kindHours=nhl||{kinds:['browsers','social'],from:'01:00',to:'07:00'};open['tr-kinds']=true}else{st.kindHoursLast=nh;delete st.kindHours}
   save('Close some apps at night'+(yes?': '+nhText(st.kindHours)+'.':' is off. Its hours are kept.'))});
 // ---- time each day: the whole phone, then every app
 const DAILY=[[0,'No limit'],[30,'30 minutes'],[60,'1 hour'],[90,'1.5 hours'],[120,'2 hours'],[180,'3 hours'],[240,'4 hours'],[300,'5 hours'],[360,'6 hours'],[480,'8 hours']];
 const used={},day=Object.keys(dv.usage||{}).sort().pop();if(usedToday(dv))for(const a of ((dv.usage[day]||{}).apps||[]))used[a.p]=a.m;
 const open_=(dv.packages||[]).filter(function(a){return a.p!==SELF_PACKAGE&&!a.prot&&!appShut(dv,a.p)||st.appLimits[a.p]});
 const limited=open_.filter(function(a){return st.appLimits[a.p]}),nameOf=function(a){return a.l||a.p};
 timeRule(box,'tr-daily','clock','Time each day',[st.dailyLimit?'Whole phone '+fmtMin(st.dailyLimit):'',limited.slice(0,3).map(function(a){return nameOf(a)+' '+fmtMin(st.appLimits[a.p])}).join(', ')+(limited.length>3?' and '+(limited.length-3)+' more':'')].filter(Boolean).join(' · ')||'No limit',!!(st.dailyLimit||limited.length),function(x){
  x.append(h('h3',null,'The whole phone'));
  x.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Screen time allowed per day'),h('div',{class:'mute'},(usedToday(dv)?'Used today: '+fmtMin(usedToday(dv))+'. ':'')+'Used up: the phone locks until midnight.')),
   timeSelect(DAILY,st.dailyLimit||0,function(v){if(!limitOk(dv,v)){render();return}st.dailyLimit=v;save(v?fmtMin(v)+' a day.':'No daily limit.')},1440)));
  if(st.dailyLimit||st.weekendLimit){
   x.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'A different limit on some days'),h('div',{class:'mute'},'More time on weekends, for example.')),
    timeSelect([[0,'Same as every day']].concat(DAILY.slice(1)),st.weekendLimit||0,function(v){st.weekendLimit=v;save(v?'On those days: '+fmtMin(v)+'.':'The same every day.')},1440)));
   if(st.weekendLimit){const wd=st.weekendDays||[0,6],row=h('div',{class:'days'});['Su','Mo','Tu','We','Th','Fr','Sa'].forEach(function(n,i){const on=wd.indexOf(i)>=0,b=h('button',{type:'button',class:on?'on':'','aria-label':NIGHTS[i]},n);b.onclick=function(){st.weekendDays=(on?wd.filter(function(y){return y!==i}):wd.concat(i)).sort();save('Days saved.')};row.append(b)});x.append(row)}
   x.append(h('h3',null,'Apps that open when it is used up'));lockPicker(x,dv,save,'day')}
  x.append(h('h3',null,'Each app'),h('div',{class:'mute'},'When its time is used up, our page comes over the app, with a countdown until it opens again.'));
  const list=h('div',{class:'tlimits noindex'}),q=h('input',{type:'text',class:'planfind',style:'margin-top:10px',placeholder:'Find an app'});
  q.oninput=function(){const w=q.value.trim().toLowerCase();for(const e of list.children)e.style.display=e.getAttribute('data-find').indexOf(w)>=0?'':'none'};
  for(const a of open_.sort(function(p,r){return (st.appLimits[r.p]?1:0)-(st.appLimits[p.p]?1:0)||(used[r.p]||0)-(used[p.p]||0)||nameOf(p).localeCompare(nameOf(r))})){
   const b=h('button',{type:'button',class:'grow plain'},h('div',{class:'ct'},nameOf(a)),used[a.p]?h('div',{class:'mute small'},fmtMin(used[a.p])+' today'):null);b.onclick=function(){appSel=a.p;sheetTop=0;render()};
   list.append(h('div',{class:'papp','data-find':(nameOf(a)+' '+a.p).toLowerCase()},appIconEl(a,40),b,timeSelect(APP_LIMITS,st.appLimits[a.p]||0,function(v){
    if(v&&(used[a.p]||0)>=v&&!confirm(nameOf(a)+' was already used '+fmtMin(used[a.p])+' today, so it closes right away until midnight. Go on?')){render();return}
    if(v)st.appLimits[a.p]=v;else delete st.appLimits[a.p];save(nameOf(a)+(v?': '+fmtMin(v)+' a day.':': no limit.'))},1440)))}
  if(open_.length>8)x.append(q);x.append(list)});
 m.append(box)}
/** Minutes the phone was used today, as it last said. */
function usedToday(dv){const u=dv.usage||{},day=Object.keys(u).filter(function(k){return /^\d{4}-/.test(k)}).sort().pop(),t=u[day];if(!t)return 0;
 const now=new Date(),iso=now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0')+'-'+String(now.getDate()).padStart(2,'0');return day===iso?t.total||0:0}
/** Before a daily limit that is used up already: it locks the phone right now, and that has to be said first. */
function limitOk(dv,minutes){const u=usedToday(dv);return !minutes||u<minutes||confirm('The phone was already used '+fmtMin(u)+' today. With '+fmtMin(minutes)+' a day it locks right away, until midnight. Go on?')}
/** Screen time, Rules: the phone, then the apps that have a rule (with their icons), then websites. Everything that is rarely needed is under "More". */
function renderTimeRules(m,dv){
 const c=dv.config,st=c.screenTime=c.screenTime||{dailyLimit:0,bedtime:null,appLimits:{},exempt:[]};st.appLimits=st.appLimits||{};
 const save=async function(msg){try{await saveConfigFor(dv,msg)}catch(e){snack(e.message,1)}render()};
 m.append(h('h2',{class:'planh'},'The phone'));timeRows(m,dv,save);
 // ---- the apps ----
 const all=(dv.packages||[]).filter(function(a){return a.p!==SELF_PACKAGE&&!a.prot}),has=all.filter(function(a){return appTimeWords(dv,a.p).length}),byName=function(x,y){return (x.l||x.p).localeCompare(y.l||y.p)};
 const openApp=function(p){appSel=p;sheetTop=0;render()};
 const row=function(a,text){const b=h('button',{type:'button',class:'papp plain approw','data-find':((a.l||'')+' '+a.p).toLowerCase()},appIconEl(a,44),h('span',{class:'grow'},h('span',{class:'ct'},a.l||a.p),text?h('span',{class:'mute small'},text):null),h('span',{class:'chev'},'›'));b.onclick=function(){openApp(a.p)};return b};
 const list=h('div',{class:'papps'});for(const a of has.sort(byName))list.append(row(a,appTimeWords(dv,a.p).join(' · ')));
 m.append(h('h2',{class:'planh'},'Apps'));if(has.length)m.append(list);
 const add=h('details',{class:'more taddapp',open:open['tr-add']?'':null});add.ontoggle=function(){open['tr-add']=add.open};
 add.append(h('summary',null,has.length?'Add another app':'Give an app a limit or set hours'));
 const rest=all.filter(function(a){return has.indexOf(a)<0&&((c.apps||{})[a.p]||{}).mode!=='block'}).sort(byName),grid=h('div',{class:'papps'});
 if(rest.length>8){const q=h('input',{type:'text',class:'planfind',placeholder:'Find an app'});q.oninput=function(){const w=q.value.trim().toLowerCase();for(const e of grid.children)e.style.display=e.getAttribute('data-find').indexOf(w)>=0?'':'none'};add.append(q)}
 for(const a of rest)grid.append(row(a,(st.exempt||[]).indexOf(a.p)>=0?'Does not count toward the daily limit':''));
 add.append(grid);m.append(add);
 // ---- websites ----
 const sites=st.siteLimits||{},hosts=Object.keys(sites).sort(),web=h('div',{class:'trules'});
 timeRule(web,'tr-sites','globe','Websites',hosts.length?hosts.map(function(x){return (x==='youtube.com'?'YouTube':x)+' '+fmtMin(sites[x])}).join(', ')+' a day':'No limit',hosts.length>0,function(x){renderSiteLimits(x,dv,st,function(msg){return save(msg)})});
 m.append(h('h2',{class:'planh'},'Websites'),web);
 m.append(h('h2',{class:'planh'},'Special limits'));
 {const x=h('div');renderPlanner(x,dv);renderSchedules(x,dv);renderExempt(x,dv);renderSharedTime(x,dv);renderPhoneShare(x,dv);renderDayLimits(x,dv);renderFocusTimes(x,dv);renderChores(x,dv);foldIn(x,'tr',[['Planned ahead','clock'],['Set days and hours','doc'],['Apps that do not count','resume'],['Shared time for app groups','apps'],['One limit for several phones','device'],['Limits for each day of the week','clock'],['Focus times','school'],['Earn extra time','shield']].map(function(l){return [l[0],l[1],'#7c3aed']}));m.append(x)}
 const sel=appSel&&(dv.packages||[]).find(function(x){return x.p===appSel});
 if(sel)m.append(appSheet(appDetailCard(dv,sel,save),function(){appSel=null;sheetTop=0;render()}))}
/** The apps whose time does not count. */
function renderExempt(m,dv){
 const st=dv.config.screenTime=dv.config.screenTime||{dailyLimit:0,bedtime:null,appLimits:{},exempt:[]};st.exempt=st.exempt||[];
 const save=async function(msg){try{await saveConfigFor(dv,msg||'Saved. The phone applies it '+pickup()+'.')}catch(e){snack(e.message,1)}};
 // the apps that do not count
 const ac=h('div',{class:'card'},h('h2',null,'Apps that do not count'),h('div',{class:'mute'},'Their time is not taken off the daily limit: maps, for example.'));
 const apps=dv.packages.filter(function(p){return p.p!==SELF_PACKAGE&&(!p.s||st.exempt.includes(p.p))}).sort(function(a,b){return (st.exempt.includes(b.p)?1:0)-(st.exempt.includes(a.p)?1:0)||(a.l||a.p).localeCompare(b.l||b.p)});
 if(!apps.length)ac.append(h('div',{class:'mute small',style:'margin-top:8px'},'No apps reported by the phone yet.'));
 for(const a of apps)ac.append(h('div',{class:'papp'},appIconEl(a,36),h('div',{class:'grow'},h('div',{class:'ct'},a.l||a.p)),sw(st.exempt.includes(a.p),function(on){const set=new Set(st.exempt);on?set.add(a.p):set.delete(a.p);st.exempt=[...set];save((a.l||a.p)+(on?' does not count any more.':' counts again.'))})));
 m.append(ac)}

/** "YouTube for 2 hours EVERY day": a daily time allowance per site. It starts again each morning; it is not 2 hours from when it was approved. */
function renderSiteLimits(m,dv,st,save){
 st.siteLimits=st.siteLimits||{};
 const used={};
 const today=Object.keys(dv.usage||{}).sort().pop();
 for(const s of ((dv.usage||{})[today]||{}).sites||[])used[s.h]=s.m;
 const card=h('div',{class:'card'},h('h2',null,'Time on a site, every day'),
  h('div',{class:'mute'},'For example YouTube, 2 hours every day (not 2 hours from when you approved it). Then it closes until midnight, and they can ask for more. Counted in our apps, Chrome, Samsung Internet, Firefox, Edge, Brave and Opera.'));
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
 card.append(h('div',{class:'mute small',style:'margin-top:8px'},'YouTube Music counts separately: give music.youtube.com its own limit. Extra time you give lifts the limit while it lasts.'));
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
  h('div',{class:'mute'},'Everything between this phone and the internet. A phone with only apps you approved and no browser can do without it and runs faster; blocking, approvals and time limits keep working.'));
 card.append(row('VPN (website filter)','Blocks bad sites by name for every app, and runs Safe Search, ad blocking, "internet off" and internet per app.'+state(vpnOn,i.filterRunning),vpnOn,function(on){
  if(!on&&!confirm('Turn the VPN off on this phone? No website will be blocked by name, and Safe Search, ad blocking, "internet off" and internet per app stop working until you turn it back on.')){render();return}
  c.networkFilterOff=!on;save(on?'Saved. The VPN comes back '+pickup()+'.':'Saved. The VPN goes off '+pickup()+'.')}));
 card.append(row('Proxy (page checking)','Looks inside pages in browsers (Restricted YouTube, pictures, words), with a certificate made on this phone. Only browsers go through it. Off removes the certificate.'+state(proxyOn,i.proxyRunning),proxyOn,function(on){
  c.tlsInspection=on;c.tlsInspectionOff=!on;save(on?'Saved. The proxy turns on '+pickup()+'.':'Saved. The proxy goes off and its certificate is removed '+pickup()+'.')}));
 m.append(card)}

function ytModeOf(dv){const y=dv.config.youtubeMode||'auto';if(y==='channels'||y==='restricted'||y==='open'||y==='blocked')return y;const f=dv.config.browserFilter||'off';return f==='custom'?'open':f==='moderate'?'restricted':'channels'}
/* ---------- requests from the phone's own menu: the Play Store, or one blocked app ---------- */
/** A request's buttons: the likely answer first, "Say no" beside it, and the other choices behind "More". */
function tidyRequest(row){
 const all=[...row.children];if(all.length<4)return;
 const no=all[all.length-1],rest=all.slice(1,-1),box=h('div',{class:'row',style:'display:none;flex:1 1 100%;margin-top:4px'});
 for(const b of rest){b.className='btn tonal';box.append(b)}
 const more=h('button',{type:'button',class:'btn outline'},'More');
 more.onclick=function(){const open=box.style.display==='none';box.style.display=open?'':'none';more.textContent=open?'Less':'More'};
 row.append(no,more,box)}
/** On the Requests page every request is a card of its own; elsewhere they are lines in one card. */
let askBare=false;
function askNote(t){return t?h('div',{class:'bubble'},'“'+t+'”'):null}
function askIcon(dv,r){
 const k=r.kind,a=r.pkg&&(dv.packages||[]).find(function(p){return p.p===r.pkg});
 if(a&&k!=='time'&&k!=='chore')return appIconEl(a,44);
 return k==='time'?colorIcon('clock','#7c3aed'):k==='chore'?colorIcon('check','#15803d'):k==='store'?colorIcon('play','#0369a1'):colorIcon('apps','#2563eb')}
/** The button "For a while…" on a site or video: how long, and it is allowed until then. */
function allowAwhile(go){return timeBtn('For a while…',async function(m){allowFor='custom';customD=Math.floor(m/1440);customH=Math.floor((m%1440)/60);customM=m%60;await go()})}
function renderAppRequests(m,dv){
 const reqs=dv.appRequests||[];if(!reqs.length)return;
 const rc=askBare?h('div',{class:'asklist'}):h('div',{class:'card asks',style:'border-color:var(--primary)'},h('h2',null,'Requests from the phone ('+reqs.length+')'));
 for(const r of reqs){
  const dismiss=async function(ans,minutes){await call('DELETE','/api/devices/'+dv.id+'/app-requests?key='+encodeURIComponent(r.key)+(ans==='yes'||ans==='no'?'&answer='+ans:'')+(minutes>0?'&minutes='+minutes:''));load()};
  const row=h('div',{class:'row',style:'margin-top:8px'});
  if(r.kind==='time'){
   const more=function(minutes){return btn('Give '+fmtMin(minutes)+(minutes===r.minutes?' (what they asked)':''),minutes===r.minutes||!r.minutes?'':'tonal',async function(){await call('POST','/api/devices/'+dv.id+'/command',{type:'addTime',args:{minutes:minutes}});snack('They get '+fmtMin(minutes)+' more from the phone\'s next check-in.');await dismiss('yes',minutes)})};
   if(r.minutes>0)row.append(more(r.minutes));
   for(const n of [15,30,60])if(n!==r.minutes)row.append(more(n));
  }else if(r.kind==='filein'){
   row.append(btn('Let it in','',async function(){
    if(r.named&&!(dv.config.apps[r.pkg]&&dv.config.apps[r.pkg].mode)){dv.config.apps[r.pkg]={mode:'allow',label:r.label||r.pkg};await saveConfigFor(dv,(r.label||r.pkg)+' is allowed.')}
    await call('POST','/api/devices/'+dv.id+'/command',{type:'letIn',args:{app:r.named?r.pkg:'',name:r.label||''}});
    snack('They have 15 minutes to open the file again.'+(r.named?'':' It then waits for you once more, under its real name.'));await dismiss('yes')}));
  }else if(r.kind==='selfinstall'){
   row.append(btn('Let it update itself','',async function(){const s=new Set(dv.config.selfUpdateApps||[]);s.add(r.pkg);dv.config.selfUpdateApps=[...s];
    await saveConfigFor(dv,r.label+' may update itself. Ask them to press its Update button again in a minute (Android asks them to confirm).');await dismiss()}));
  }else if(r.kind==='fileapp'){
   const a={p:r.pkg,l:r.label,f:r.f,s:r.s};
   row.append(btn('Let it online','',async function(){await letOnline(dv,a,false);await dismiss()}));
   if(r.s)row.append(btn('Always, updates too','tonal',async function(){await letOnline(dv,a,true);await dismiss()}));
  }else if(r.kind==='install'){
   row.append(btn('Approve: install it','',async function(){await call('POST','/api/devices/'+dv.id+'/command',{type:'installHeld',args:{id:r.pkg}});snack('Approved. The phone installs it '+pickupNext()+'.');await dismiss()}),
    btn('Say no','outline',async function(){await call('POST','/api/devices/'+dv.id+'/command',{type:'dropHeld',args:{id:r.pkg}});snack('Refused. The file is deleted from the phone.');await dismiss()}));
  }else if(r.kind==='storeapp'){
   const allow=function(install){return btn(install?'Allow and install it now':'Allow it',install?'':'tonal',async function(){const st=Object.assign({v:2,on:false,mode:'all',cats:['DATING'],maxAge:13,allowApps:[],blockApps:[],ask:false},dv.config.store||{});st.allowApps=[...new Set([...(st.allowApps||[]),r.pkg])];dv.config.store=st;
    await saveConfigFor(dv,(r.label||r.pkg)+' is allowed in the store.');if(install){await call('POST','/api/devices/'+dv.id+'/command',{type:'updateApp',args:{packageName:r.pkg}});snack('Allowed. The phone installs it '+pickupNext()+'.')}await dismiss('yes')})};
   row.append(allow(true),allow(false));
  }else if(r.kind==='chore'){
   row.append(btn('Approve: give '+fmtMin(r.minutes||0),'',async function(){await call('POST','/api/devices/'+dv.id+'/command',{type:'addTime',args:{minutes:r.minutes||0}});snack('Approved. '+fmtMin(r.minutes||0)+' extra from the phone\'s next check-in.');await dismiss()}));
  }else if(r.kind==='store'){
   const open=function(label,minutes){return btn(label,'',async function(){await call('POST','/api/devices/'+dv.id+'/command',{type:'openStore',args:{minutes:minutes}});snack('The Play Store opens at the phone\'s next check-in.');await dismiss('yes',minutes)})};
   // Asked to update one app: the phone can update just that app itself, without opening the Play Store at all.
   if(r.pkg)row.append(btn('Update '+(r.label||r.pkg)+' for them','',async function(){await call('POST','/api/devices/'+dv.id+'/command',{type:'updateApp',args:{packageName:r.pkg}});snack('The phone updates '+(r.label||r.pkg)+' at its next check-in.');await dismiss('yes')}));
   // From the Updates screen: let them update this app themselves from now on.
   if(r.pkg&&r.update)row.append(btn('Always let them update it','tonal',async function(){const au=Object.assign({user:'all',userApps:[],never:[],auto:'off'},dv.config.appUpdates||{});if(au.user!=='all'){au.user='chosen';au.userApps=[...new Set([...(au.userApps||[]),r.pkg])]}au.never=(au.never||[]).filter(function(p){return p!==r.pkg});dv.config.appUpdates=au;
    await saveConfigFor(dv,(r.label||r.pkg)+' can be updated on the phone from now on.');await call('POST','/api/devices/'+dv.id+'/command',{type:'updateApp',args:{packageName:r.pkg}});await dismiss('yes')}));
   if(r.minutes>0&&r.minutes!==60&&r.minutes!==15)row.append(open('Open for '+fmtMin(r.minutes)+' (what they asked)',r.minutes));
   row.append(open('Open for 1 hour'+(r.minutes===60?' (what they asked)':''),60),open('Open for 15 minutes'+(r.minutes===15&&!r.pkg?' (what they asked)':''),15),timeBtn('Open for…',async function(m){await call('POST','/api/devices/'+dv.id+'/command',{type:'openStore',args:{minutes:m}});snack('The Play Store opens for '+fmtMin(m)+' at the phone\'s next check-in.');await dismiss('yes',m)}),open('Open until I close it',0));
  }else if(r.group){
   // Closed by its group's hours: the minutes are for the whole group, tonight.
   const give=function(n){return btn(r.askTo&&n===r.minutes?'Open till '+clock12(r.askTo):'Give '+n+' minutes',n===r.minutes?'':'tonal',async function(){dv.config.appHoursMore=Object.assign({},dv.config.appHoursMore,{[r.group]:groupMoreUntil(dv,r.group,n)});await saveConfigFor(dv,(r.groupName||'The group')+': '+(r.askTo&&n===r.minutes?'open till '+clock12(r.askTo):n+' more minutes')+'. The phone gets it '+pickup()+'.');await dismiss('yes',n)})};
   row.append(give(r.minutes||15));for(const n of [15,30,60])if(n!==(r.minutes||15))row.append(give(n));
  }else{
   // Always, or for a while: after the time is up the phone blocks it again by itself (appsUntil).
   const allowApp=function(label,minutes){return btn(label,minutes?'tonal':'',async function(){
    dv.config.apps[r.pkg]=minutes?{mode:'allow',label:r.label||r.pkg,until:Date.now()+minutes*60000}:{mode:'allow',label:r.label||r.pkg};
    if(!minutes)ytLetThrough(dv,r.pkg);
    await saveConfigFor(dv,'Allowed'+(minutes?' for '+fmtMin(minutes):'')+'. It appears on the phone '+pickup()+'.');await dismiss('yes')})};
   if(r.minutes>0)row.append(allowApp('Allow for '+fmtMin(r.minutes)+' (what they asked)',r.minutes));
   row.append(allowApp('Allow always',0));
   if(r.minutes!==60)row.append(allowApp('Allow for 1 hour',60));
   row.append(timeBtn('Allow for…',async function(m){dv.config.apps[r.pkg]={mode:'allow',label:r.label||r.pkg,until:Date.now()+m*60000};await saveConfigFor(dv,'Allowed for '+fmtMin(m)+'. It appears on the phone '+pickup()+'.');await dismiss('yes')}));
  }
  row.append(btn(r.kind==='fileapp'?'Keep it offline':r.kind==='app'||r.kind==='store'||r.kind==='time'||r.kind==='storeapp'||r.kind==='filein'?'Say no':'Dismiss','outline',function(){return dismiss(r.kind==='app'||r.kind==='store'||r.kind==='time'||r.kind==='storeapp'||r.kind==='filein'?'no':undefined)}));
  tidyRequest(row);
  rc.append(h('div',{class:'app'},askIcon(dv,r),h('div',{class:'grow'},h('div',{class:'askt'},r.kind==='time'?'More screen time'+(r.minutes>0?' (asks for '+fmtMin(r.minutes)+')':''):r.kind==='install'?'Wants to install: '+r.label:r.kind==='storeapp'?'Wants from the app store: '+r.label:r.kind==='filein'?'Wants to install: '+r.label:r.kind==='fileapp'?r.label+' isn’t from an app store':r.kind==='selfinstall'?r.label+' tried to install by itself (refused)':r.kind==='chore'?'Did a chore: '+r.label+' (+'+fmtMin(r.minutes||0)+')':r.kind==='store'?(r.label?'Play Store, to update '+r.label+(r.minutes>0?' (asks for '+fmtMin(r.minutes)+')':''):'Open the Google Play Store'+(r.minutes>0?' (asks for '+fmtMin(r.minutes)+')':'')):'Open '+(r.label||r.pkg)+(r.minutes>0?' (asks for '+fmtMin(r.minutes)+')':'')),
   h('div',{class:'mute small'},(r.kind==='filein'?(r.named?r.pkg+' · opened in '+r.by:'Opened in '+r.by+'. The phone couldn’t read the app’s name')+' · ':r.kind==='fileapp'?'It has no internet. '+fileFrom(r.by)+' · '+r.pkg+' · ':r.kind==='storeapp'||r.kind==='app'&&!r.label?r.pkg+' · ':'')+ago(r.at)+goesAway(r)),askNote(r.note),row)))}
 m.append(rc)}
/** Where an app that is not from a store came from, in words (AppOrigin.java says which). */
function fileFrom(by){return by==='computer'?'Put on from a computer':by==='phone'?'Copied from another phone':!by||by==='file'?'Put on from a file':'Put on by '+by}
/** An app from a file may go online: this very version, or every version from whoever made it. */
async function letOnline(dv,a,always){
 const l=Object.assign({},dv.config.fileAppsLet||{});l[a.p]=always&&a.s?{s:a.s}:{f:a.f};dv.config.fileAppsLet=l;
 await saveConfigFor(dv,(a.l||a.p)+' may go online '+pickup()+'.')}
/** A phone that does not say what it has from a file runs a LockGuard from before this. */
function needsNewest(dv){return dv.info&&dv.info.build&&!Array.isArray(dv.info.fileApps)?h('div',{class:'mute small',style:'margin-top:8px;color:var(--warn)'},'Works once this phone has the newest LockGuard.'):null}
/** The side button held down (or a swipe from the corner): whose is it? */
function renderAssistKey(m,dv){
 const c=dv.config,save=async function(msg){try{await saveConfigFor(dv,msg)}catch(e){snack(e.message,1)}render()};
 const pick=h('select',{'aria-label':'Side button (assistant)'});
 for(const o of [['','The phone’s own assistant'],['gemini','Always Gemini'],['off','Nothing']])pick.append(h('option',{value:o[0]},o[1]));
 pick.value=c.assistKey||'';
 pick.onchange=function(){c.assistKey=pick.value;save(pick.value==='off'?'Holding the side button does nothing.':pick.value==='gemini'?'Holding the side button always opens Gemini.':'The side button opens the assistant that is set on the phone.')};
 m.append(h('div',{class:'card'},h('h2',null,'Side button (assistant)'),
  h('div',{class:'mute',style:'margin-bottom:10px'},'What opens when the side button is held down. An assistant you blocked never opens, whichever one is chosen on the phone.'),
  h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Holding the side button opens')),pick)))}
/** Apps that did not come from an app store, and the browsers this phone's filter cannot look inside. */
/** May they install apps from a file: alone, after a yes, or not at all. The first is a phone without the "unknown sources" lock. */
const FILE_INSTALLS=[['self','They install them themselves','Like on any phone. If adult sites are blocked, LockGuard looks into every new app.'],['ask','They ask, you say yes','You see the app’s name first.'],['off','Not at all','']];
function fileInstallsNow(c){const r=c.restrictions||{};return r.installAppsDisabled?'off':!r.installUnknownSourcesDisabled&&!r.unknownSourcesGloballyDisabled?'self':c.fileNoAsk?'off':'ask'}
function setFileInstalls(c,v){c.restrictions=Object.assign({},c.restrictions,{installUnknownSourcesDisabled:v!=='self'});if(v==='self')c.restrictions.unknownSourcesGloballyDisabled=false;c.fileNoAsk=v==='off';if(v!=='off')c.restrictions.installAppsDisabled=false}
function renderFileInstalls(m,dv){
 if(dv.isWindows||dv.isBrowser||!can('security'))return;
 const c=dv.config,all=(c.restrictions||{}).installAppsDisabled;
 const card=h('div',{class:'card'},h('h2',null,'Installing an APK (app file)'),choiceList(FILE_INSTALLS,fileInstallsNow(c),async function(v){
  if(all&&v!=='off'&&!confirm('“Block all app installs” is on. Switch it off? The Play Store can install apps again then, too.')){render();return}
  setFileInstalls(c,v);try{await saveConfigFor(dv,v==='self'?'They can install app files themselves.':v==='ask'?'App files wait for your yes.':'App files are refused.')}catch(e){snack(e.message,1)}render()},'Installing an APK'),
  h('div',{class:'mute small',style:'margin-top:10px'},all?'“Block all app installs” is on, so nothing can be installed, not from the Play Store either.':'On the phone: LockGuard → Apps → Install an app file (APK), or simply open the file.'));
 m.append(card)}
function renderFileApps(m,dv){
 const c=dv.config,i=dv.info||{},all=Array.isArray(i.fileApps)?i.fileApps:[],bad=Array.isArray(i.badBrowsers)?i.badBrowsers:[];
 const save=async function(msg){try{await saveConfigFor(dv,msg)}catch(e){snack(e.message,1)}render()};
 const card=h('div',{class:'card'},h('h2',null,'Apps not from an app store'),
  h('div',{class:'mute',style:'margin-bottom:10px'},'An app from a file can be anything, even a browser somebody built at home that goes around the filter.'));
 card.append(simpleSwitch('No internet until I say so','It opens, but stays offline until you let it online. Apps from an app store and the ones you send from here are not touched.',!c.fileAppsOpen,function(on){
  if(!on&&!confirm('Let every app from a file go online? A browser somebody built at home could then open any website, without the filter.')){render();return}
  c.fileAppsOpen=!on;save(on?'Apps from a file have no internet until you say so.':'Apps from a file go online by themselves.')}));
 if(needsNewest(dv))card.append(needsNewest(dv));
 const nonet=c.networkBlocklist||{};
 const line=function(a,text,btns){const row=h('div',{class:'row',style:'margin-top:8px'});for(const b of btns)row.append(b);
  return h('div',{class:'app'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},a.l||a.p),h('div',{class:'mute small'},text),btns.length?row:null))};
 const shut=all.filter(function(a){return a.st==='closed'&&!(c.fileAppsLet||{})[a.p]}),on=all.filter(function(a){return a.st==='let'||(a.st==='closed'&&(c.fileAppsLet||{})[a.p])}),old=all.filter(function(a){return a.st==='old'});
 for(const a of shut)card.append(line(a,(c.fileAppsOpen?'Online. ':'No internet. ')+fileFrom(a.by)+(a.at?' '+ago(a.at):'')+' · '+a.p,c.fileAppsOpen?[]:[
  btn('Let it online','',async function(){await letOnline(dv,a,false);render()}),a.s?btn('Always, updates too','tonal',async function(){await letOnline(dv,a,true);render()}):null].filter(Boolean)));
 for(const a of on)card.append(line(a,'Online, because you said so'+((c.fileAppsLet||{})[a.p]&&c.fileAppsLet[a.p].s?', updates too':' (a changed version asks again)')+' · '+a.p,[
  btn('Take it offline','outline',async function(){const l=Object.assign({},c.fileAppsLet||{});delete l[a.p];c.fileAppsLet=l;save((a.l||a.p)+' goes offline '+pickup()+'.')})]));
 if(old.length)fold(card,'oldfiles','On the phone since before ('+old.length+')',function(x){
  x.append(h('div',{class:'mute small'},'These were here already, so they keep their internet.'));
  for(const a of old)x.append(line(a,(nonet[a.p]?'No internet · ':'')+a.p,[nonet[a.p]?btn('Give it internet','outline',async function(){const n=Object.assign({},c.networkBlocklist||{});delete n[a.p];c.networkBlocklist=n;save((a.l||a.p)+' may go online '+pickup()+'.')})
   :btn('Take its internet away','outline',async function(){const n=Object.assign({},c.networkBlocklist||{});n[a.p]={paused:false};c.networkBlocklist=n;save((a.l||a.p)+' has no internet '+pickup()+'.')})]))});
 for(const p of bad){const a=(dv.packages||[]).find(function(x){return x.p===p});
  card.append(h('div',{class:'app'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},((a&&a.l)||p)+' can’t be filtered'),h('div',{class:'mute small'},'It doesn’t accept the filter’s certificate, so no website opens in it. Chrome, Samsung Internet and our own Browser work.'))))}
 m.append(card)}
/** Photos inside Google Maps and Waze. */
function renderAppPictures(m,dv){
 const c=dv.config,save=async function(msg){try{await saveConfigFor(dv,msg)}catch(e){snack(e.message,1)}render()};
 const card=h('div',{class:'card'},h('h2',null,'Pictures in Maps and Waze'),h('div',{class:'mute',style:'margin-bottom:10px'},'Photos of places, people and ads. The map, the search and the directions keep working.'));
 card.append(simpleSwitch('No pictures in Google Maps','Photos, videos of places and Street View.',!!c.mapsNoPictures,function(on){c.mapsNoPictures=on;save(on?'Google Maps shows no pictures '+pickup()+'.':'Google Maps shows its pictures again.')}));
 card.append(simpleSwitch('No pictures in Waze','Photos of places and people, and pictures in ads.',!!c.wazeNoPictures,function(on){c.wazeNoPictures=on;save(on?'Waze shows no pictures '+pickup()+'.':'Waze shows its pictures again.')}));
 if(needsNewest(dv))card.append(needsNewest(dv));
 m.append(card)}
/** ' · goes away at 12:00 AM', for a request that ends before its day is over. */
function goesAway(r){return r.until&&r.until-r.at<86340000?' · goes away at '+new Date(r.until).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'}):''}

/* ---------- the Play Store: blocked or not, open for a while, codes ---------- */
function renderStore(m,dv){
 const PKG='com.android.vending',blocked=(dv.config.apps[PKG]||{}).mode==='block',open=storeOpen(dv);
 const card=h('div',{class:'card'},h('div',{class:'row'},h('h2',{class:'grow'},'Google Play Store'),h('span',{class:'chip '+(open?'warn':blocked?'ok':'')},open?'Open right now':blocked?'Blocked':'Not blocked')),
  h('div',{class:'mute'},'Keep the Play Store closed, and open it only when you choose: for a set time from here, when they ask from the phone, or with a one-time code you give them.'));
 card.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Keep the Play Store closed'),
  h('div',{class:'mute'},'Hides the Play Store on this phone. App updates you send from here still work.')),
  sw(blocked,async function(v){
   if(v)dv.config.apps[PKG]={mode:'block',label:'Google Play Store'};else delete dv.config.apps[PKG];
   try{await saveConfigFor(dv,v?'The Play Store closes '+pickup()+'.':'The Play Store is no longer blocked.')}catch(e){snack(e.message,1)}render()})));
 if(blocked)card.append(simpleSwitch('Keep it working in the background','For apps that say “Something went wrong” without the Play Store, like some bank apps. The store itself stays closed.',!!dv.config.storeBackground,async function(on){dv.config.storeBackground=on;try{await saveConfigFor(dv,on?'The closed Play Store keeps working in the background.':'The closed Play Store is completely off again.')}catch(e){snack(e.message,1)}render()}));
 const send=function(label,type,args){return btn(label,'tonal',async function(){await call('POST','/api/devices/'+dv.id+'/command',{type:type,args:args||{}});snack(label+' queued. The phone does it '+pickupNext()+'.');load()})};
 card.append(h('div',{style:'font-weight:500;margin-top:12px'},'Open it for a while'),
  h('div',{class:'row',style:'margin-top:8px'},send('15 minutes','openStore',{minutes:15}),send('1 hour','openStore',{minutes:60}),send('2 hours','openStore',{minutes:120}),timeBtn('Other time…',async function(m){await call('POST','/api/devices/'+dv.id+'/command',{type:'openStore',args:{minutes:m}});snack('Play Store opens for '+fmtMin(m)+'. The phone does it '+pickupNext()+'.');load()}),send('Until I close it','openStore',{minutes:0}),send('Close now','closeStore')));
 const out=h('div',{style:'margin-top:10px'});
 const mins=h('select',null,new Option('15 minutes','15'),new Option('30 minutes','30'),new Option('1 hour','60'),new Option('2 hours','120'));mins.value='60';
 card.append(h('div',{style:'font-weight:500;margin-top:12px'},'One-time code'),h('div',{class:'mute'},'They press Play Store under Ask on the phone and type it. Works once, on this phone only, within the next hour.'),
  h('div',{class:'row',style:'margin-top:8px'},mins,btn('Get a code','',async function(){
   const r=await call('POST','/api/codes',{type:'playstore',deviceId:dv.id,minutes:parseInt(mins.value,10)});
   out.textContent='';out.append(h('div',{class:'code'},r.code),h('div',{class:'mute small'},'Opens the Play Store for '+r.minutes+' minutes.'+(r.also?' '+r.also:'')))})),out);
 card.append(h('div',{class:'mute small',style:'margin-top:10px'},'Installing apps works while it is open. With “approve new apps” on, what they install waits for you.'));
 m.append(card)}

/* ---------- which buttons the person sees on the phone's own menu ---------- */
function renderUserMenu(m,dv){
 const labels=state.userMenu||{};
 const card=h('div',{class:'card'},h('h2',null,'Phone menu'),h('div',{class:'mute'},'The buttons in the LockGuard app on the phone, under Ask. Switch off anything they should not see.'));
 for(const k in labels){
  const on=k==='help'||k==='codes'?!!(dv.config.userMenu&&dv.config.userMenu[k]===true):!dv.config.userMenu||dv.config.userMenu[k]!==false;
  card.append(h('div',{class:'setting'},h('div',{class:'grow'},labels[k]),sw(on,async function(v){
   if(k==='codes'&&!v&&dv.unlockCodeSet&&!confirm('There is a user code on this phone. Without these buttons it can’t be typed. Switch them off anyway?')){render();return}
   dv.config.userMenu=dv.config.userMenu||{};dv.config.userMenu[k]=v;
   try{await saveConfigFor(dv,'Saved. The phone\'s menu changes '+pickup()+'.')}catch(e){snack(e.message,1)}render()})))}
 card.append(h('div',{class:'mute small',style:'margin-top:8px'},'Requests they send arrive on this phone\'s Home here and, if alerts are set up, on your own phone.'));
 m.append(card);renderHelpTexts(m,dv)}
/** "I need help": the people the phone texts by itself. */
function renderHelpTexts(m,dv){
 if(dv.isBrowser||dv.isWindows)return;
 const c=dv.config,list=c.helpTexts||[],on=!!(c.userMenu&&c.userMenu.help===true);
 const save=async function(msg){try{await saveConfigFor(dv,msg)}catch(e){snack(e.message,1)}render()};
 const card=h('div',{class:'card'},h('h2',null,'Text family when they ask for help'),
  h('div',{class:'mute'},'You are always told. The phone can also text up to 5 people that it needs help, and where it is. It works without internet, but needs phone service.'));
 list.forEach(function(p,i){card.append(h('div',{class:'row',style:'margin:6px 0'},h('span',{class:'grow'},(p.name?p.name+' · ':'')+p.number),btn('Remove','danger',function(){c.helpTexts=list.filter(function(x,k){return k!==i});save('Removed.')})))});
 if(list.length<5){
  const name=h('input',{placeholder:'Name',style:'flex:1;min-width:110px'}),num=h('input',{placeholder:'Phone number',type:'tel',style:'flex:1;min-width:140px'});
  card.append(h('div',{class:'row',style:'margin-top:10px'},name,num,btn('Add','tonal',function(){
   if(num.value.replace(/\D/g,'').length<7){snack('Type the whole phone number.',1);return}
   c.helpTexts=list.concat([{name:name.value.trim(),number:num.value.trim()}]);
   if(!on){c.userMenu=c.userMenu||{};c.userMenu.help=true}
   save(on?'Added.':'Added. The “I need help” button is on the phone now.')})))}
 if(list.length&&!on)card.append(h('div',{class:'chip warn',style:'margin-top:10px'},'The “I need help” button is off. Turn it on above.'));
 m.append(card)}

/** Next to Inspection: an app that does not work is set to Not filtered with one switch. Browsers are not in it: that would open every site there. */
function inspectionApps(dv){
 const c=dv.config,box=h('div',null,h('div',{style:'font-weight:500;margin-top:14px'},'An app does not work?'),
  h('div',{class:'mute small'},'Inspection only looks inside browsers, never inside other apps. If an app still has trouble, switch it on here: the filter then leaves that app alone completely.'));
 const apps=(dv.packages||[]).filter(function(a){return a.p!==SELF_PACKAGE&&!a.s&&!isBrowserPkg(a.p)&&a.kind!=='browsers'}).sort(function(a,b){return (a.l||a.p).localeCompare(b.l||b.p)});
 const row=function(a){return h('div',{class:'setting',style:'align-items:center;gap:12px'},appIconEl(a,36),h('div',{class:'grow'},h('div',{style:'font-weight:500'},a.l||a.p),h('div',{class:'mute small'},appFiltered(c,a.p)?'Filtered':'Left alone')),sw(!appFiltered(c,a.p),async function(v){
  const skip=new Set(c.filterSkipApps||[]),only=new Set(c.filterOnlyApps||[]);
  if(v){skip.add(a.p);only.delete(a.p)}else{skip.delete(a.p);only.add(a.p)}
  c.filterSkipApps=[...skip];c.filterOnlyApps=[...only];
  try{await saveConfigFor(dv,(a.l||a.p)+(v?': the filter leaves it alone.':': filtered.'))}catch(e){snack(e.message,1)}render()}))};
 if(!apps.length){box.append(h('div',{class:'mute small'},'No apps reported yet.'));return box}
 const q=h('input',{type:'text',placeholder:'Find an app',style:'width:100%;margin:8px 0'}),list=h('div');
 const draw=function(){list.textContent='';for(const a of apps)if(fuzzyHit(q.value,(a.l||'')+' '+a.p.split('.').join(' ')))list.append(row(a))};q.oninput=draw;draw();
 const alone=apps.filter(function(a){return !appFiltered(c,a.p)}).length,det=h('details',{class:'more',style:'margin-top:6px',open:open['inspect-apps']?'':null},h('summary',null,'Apps left alone: '+alone+' of '+apps.length),q,list);
 det.ontoggle=function(){open['inspect-apps']=det.open};
 box.append(det);return box}
/** Optional: the phone gets its own certificate and a local proxy, so browsers' secure pages can be filtered by their content. */
function renderInspection(m,dv){
 if(dv.isBrowser){m.append(h('div',{class:'card'},h('div',{class:'mute'},'This only applies to phones with LockGuard.')));return}
 const on=dv.config.tlsInspectionOff!==true;
 const card=h('div',{class:'card'},h('div',{class:'row'},h('h2',{class:'grow'},'Browser inspection (advanced)'),h('span',{class:'chip '+(on?'warn':'')},on?'On':'Off')),
  h('div',{class:'mute'},'Filters what is on a page, not just which site it is, in Chrome and other browsers.'));
 const row=h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Look inside browsers\' secure pages on this phone'),
  h('div',{class:'mute'},'On by itself. Only you can turn it off, here. It puts LockGuard’s own certificate on the phone, so Android says the “network may be monitored”, and the child can’t change the screen lock there: set it under Locks and codes.')),
  sw(on,async function(v){
   if(v&&!confirm('Turn on browser inspection for this phone?\n\n• LockGuard installs a certificate of its own, made on this phone. Its key cannot be copied off the phone.\n• While on, the filter can see everything in browsers on this phone, including passwords typed on web pages, except sites on the skip list below.\n• Some sites and apps may stop working or show certificate warnings. Apps other than browsers are mostly not affected.\n• Turning it off removes the certificate again.\n\nThis is untested on real phones so far: try it on one phone first.')){render();return}
   dv.config.tlsInspection=v;dv.config.tlsInspectionOff=!v;
   try{await saveConfigFor(dv,v?'Saved. The phone turns it on at its next check-in.':'Saved. The phone turns it off and removes the certificate at its next check-in.')}catch(e){snack(e.message,1)}
   render()}));
 card.append(row);
 card.append(h('div',{class:'setting',style:'margin-top:10px'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Do not look inside Google (stops "are you a robot?")'),
  h('div',{class:'mute small'},'Google is left alone, so it stops asking. SafeSearch stays on. Switch this off to block the Images tab in Chrome.')),
  sw(dv.config.inspectSkipGoogle!==false,async function(v){dv.config.inspectSkipGoogle=v;try{await saveConfigFor(dv,v?'Google is left alone.':'Google is looked inside again.')}catch(e){snack(e.message,1)}render()})));
 // A website that does not work: left closed (never looked inside). A blocked site stays blocked all the same.
 const site=h('input',{type:'text',class:'grow',placeholder:'e.g. mybank.com'}),sites=dv.config.inspectBypass||[];
 const saveSites=async function(list,msg){dv.config.inspectBypass=list;try{await saveConfigFor(dv,msg)}catch(e){snack(e.message,1)}render()};
 card.append(h('div',{style:'font-weight:500;margin-top:14px'},'Never look inside these sites'),
  h('div',{class:'mute small'},'For a website that does not work. If it is a blocked site, it stays blocked. The big banks and payment sites are on the list by themselves.'),
  h('div',{class:'row',style:'margin-top:8px'},site,btn('Add','tonal',function(){const v=hostOfUrl(site.value.trim().toLowerCase());
   if(!v||v.indexOf('.')<0){snack('Type the site, like mybank.com.',1);return}
   return saveSites([...new Set([...sites,v])],v+' is left alone.')})));
 for(const x of sites)card.append(h('div',{class:'setting',style:'align-items:center;gap:12px'},svgIcon('globe','currentColor'),h('div',{class:'grow',style:'font-weight:500'},x),btn('Remove','outline',function(){return saveSites(sites.filter(function(y){return y!==x}),x+' is looked inside again.')})));
 card.append(inspectionApps(dv));
 card.append(h('div',{class:'mute small',style:'margin-top:10px'},'If pages stop opening on the phone, turn this off.'));
 m.append(card)}
/** What can be chosen for the pictures and, separately, the videos of one allowed site. Filter = checked on the phone before it shows, skin covered. */
/** In plain words, how much of the web an allowed site opens. */
function siteScopeText(s){return s.type==='youtube'?'Only this channel\'s videos':s.type==='domain'?'This whole site and all its sub-sites':'Only this one page (nothing else on the site)'}
const SITE_PICTURE_CHOICES=[['','Normal (the phone\'s general setting)'],['allow','Show as they are'],['nudity','Filter nudity only'],['filter','Filter nudity and skin'],['block','Hide']];
const SITE_VIDEO_CHOICES=[['','Normal (the phone\'s general setting)'],['allow','Allow as they are'],['nudity','Filter nudity only'],['filter','Filter nudity and skin'],['block','Block']];
const SITE_FILTER_HELP='Filter nudity only: each picture or video is checked on the phone and only what may show nudity is covered. Filter nudity and skin: that, and every patch of skin is covered too. A video that cannot be checked is covered. Hide and Block show nothing. Pictures and videos are chosen separately.';
function renderSitesEditor(m,dv){
 const top=h('div',{class:'card'},h('h2',null,'Allowed sites'),
  h('div',{class:'mute'},'Only this phone’s list. Anything not on it shows “Request access”. An address covers everything under it; an exact page covers just that link.'));
 const url=h('input',{type:'text',placeholder:'Site or link, e.g. khanacademy.org or https://example.com/page',class:'grow'});
 const type=h('select',null,new Option('Whole site and all its sub-sites','domain'),new Option('Only this one page','exact'));
 top.append(h('div',{class:'row',style:'margin-top:8px'},url,type,btn('Add','tonal',async function(){
  const link=url.value.trim();if(!link)return;
  const channel=ytChannelOf(link);
  if(channel){await addSite(dv,{type:'youtube',url:'https://www.youtube.com/'+channel,id:channel,label:'YouTube channel '+channel});url.value='';return}
  if(isYoutubeUrl(link)&&type.value==='domain'&&!confirm('This would allow ALL of YouTube, including its home page, search and every video. To allow only one channel, paste the channel\'s @handle link instead; to allow one video, paste the video link and choose "Exact page only". Allow all of YouTube anyway?'))return;
  await addSite(dv,{type:type.value,url:link,label:hostOfUrl(link)});url.value=''})),allowForPicker());
 top.append(h('div',{class:'mute small',style:'margin-top:8px'},'For YouTube, paste a channel link to allow the channel, or a video link with “Exact page only” for one video.'));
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
  col.append(btn('Remove','danger',async function(){if(!confirm('Remove '+(s.label||s.url)+' from the allowed sites?'))return;delete dv.config.sites[key];await saveConfigFor(dv,'Removed.')}));
  row.append(col);list.append(row)}
 m.append(list);
}
function renderSites(m,dv,part){
 if(part==='sites'){renderSitesPart(m,dv);return}
 m.append(h('div',{class:'card'},h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Browser add-on'),
  h('div',{class:'mute'},'Our Browser inside LockGuard, with its own icon. It opens only the sites on this list.')),
  sw(dv.config.browserAddonEnabled,async function(on){dv.config.browserAddonEnabled=on;try{await saveConfigFor(dv,on?'Browser add-on on. Its icon is on the phone now.':'Browser add-on off.')}catch(e){snack(e.message,1)}}))));
 m.append(h('div',{class:'card'},h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Make this the only browser'),
  h('div',{class:'mute'},'Chrome and every other browser disappear, and every link opens our Browser instead. Switch it off and they come back.')),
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
  h('div',{class:'mute'},'They type it on the blocked page. It works once, on this phone, within an hour. Adult sites never open with a code.'),
  h('div',{class:'row',style:'margin-top:8px;align-items:center;gap:8px'},h('span',null,'Open for'),mins,
   btn('Make a website code','',async function(){
    try{const r=await call('POST','/api/codes',{type:'freebrowse',deviceId:dv.id,minutes:parseInt(mins.value,10)});
     out.textContent='';out.append(h('div',{class:'code'},r.code),h('div',{class:'mute small'},'Opens one site for '+mins.options[mins.selectedIndex].text+'. Good for one hour, one use.'+(r.also?' '+r.also:'')))}catch(e){snack(e.message,1)}})),out))}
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
 // Closed by a choice of its own, or with its whole kind (a plan, or the Apps page).
 if(ap?ap.mode==='block'||ap.mode==='broken':(c.blockAppGroups||[]).indexOf(k==='music'?'music':'video')>=0||!!c.blockUnlisted)return c[a.addon]===true&&(k==='music'&&c.musicMode&&c.musicMode!=='auto'?c.musicMode:c.youtubeMode)!=='blocked'?'ours':'off';
 const skipped=(c.filterSkipApps||[]).indexOf(a.pkg)>=0;
 return !skipped&&(c.youtubeDns||'off')!=='off'?'filtered':'free'}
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
/** One of the choices for YouTube or YouTube Music, for every such app on the phone (the caller saves). 'off': the real app and our icon are both off. */
function pickYtWhich(dv,k,v){
 const c=dv.config,own=ytPkgs(dv,k);
 if(v==='off'){setYtWhich(c,k,'ours',own);c[YT_APPS[k].addon]=false;return}
 setYtWhich(c,k,v,own);
 // Our YouTube chosen: nothing else on the phone may reach YouTube either (the other kind, if it's the regular app and allowed, still can).
 if(v==='ours'){const other=ytPkgs(dv,k==='yt'?'music':'yt').filter(function(p){const m=((c.apps||{})[p]||{}).mode;return m!=='block'&&(p===YT_APPS[k==='yt'?'music':'yt'].pkg||(dv.packages||[]).some(function(x){return x.p===p}))});
  const mine=new Set(own);c.youtubeOnlyApps={on:true,allow:[...new Set(((c.youtubeOnlyApps||{}).allow||[]).filter(function(p){return !mine.has(p)}).concat(other))]}}}
function ytWhichCard(m,dv,k){
 if(dv.isBrowser||dv.isWindows)return;
 const c=dv.config,a=YT_APPS[k],cur=ytWhich(c,k),L=a.label;
 const save=async function(msg){try{await saveConfigFor(dv,msg)}catch(e){snack(e.message,1)}render()};
 const card=h('div',{class:'card'},h('h2',null,'Which '+L+' do they use?'));
 card.append(choiceList([
  ['free','Regular '+L+', no filter','The real '+L+' app, with nothing filtered.'],
  ['filtered','Regular '+L+', filtered','The real '+L+' app, with YouTube\'s own Restricted Mode. Good, not perfect.'],
  ['ours','Our '+L,'The real app is off and our '+L+' icon takes its place: '+(k==='yt'?'the channels and videos you allow':'the songs you approve')+', or whatever you choose below.']],cur==='off'?'':cur,function(v){
  pickYtWhich(dv,k,v);
  save(v==='ours'?'Our '+L+' icon goes on the phone and the real app is switched off, at its next check-in.':v==='filtered'?'The real '+L+' is on, with Restricted Mode. Phones apply it '+pickup()+'.':'The real '+L+' is on, with no filter. Phones apply it '+pickup()+'.')}));
 if(cur==='off')card.append(h('div',{class:'mute',style:'margin-top:8px'},'Right now the real '+L+' and our icon are both off, so they cannot use '+L+'. Pick one above.'));
 const mods=ytPkgs(dv,k).filter(function(p){return p!==a.pkg});
 if(mods.length){const lab=function(p){return ((dv.packages||[]).find(function(x){return x.p===p})||{}).l||p};
  card.append(h('div',{class:'mute small',style:'margin-top:8px'},'Other '+L+' apps on this phone, set the same way by the choice above: '+mods.map(function(p){return lab(p)+' ('+(((c.apps||{})[p]||{}).mode==='block'?'blocked':'allowed')+')'}).join(', ')+'.'))}
 if((cur==='free'||cur==='filtered')&&c[a.addon]===true)card.append(h('div',{class:'mute small',style:'margin-top:8px'},'Our '+L+' icon is also on the phone. Choosing one above turns the other off.'));
 if(cur==='filtered'&&k==='music')card.append(h('div',{class:'mute small',style:'margin-top:8px'},'How strict it is: YouTube tab, YouTube Restricted Mode.'));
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
/** What YouTube is set to, in a few words (home page, plans). */
function ytSays(c){
 const w=ytWhich(c,'yt');if(w!=='ours')return {free:'Regular, no filter',filtered:'Regular, filtered',off:'Closed'}[w];
 return {channels:'Ours, only what you allow',restricted:'Ours, search and watch',open:'Ours, everything'}[ytModeOf({config:c})]||'Ours'}
/** Our YouTube ('ours'), the real app ('free' or 'filtered') or closed ('off'), with the browsers going along where the old choice would say the opposite (the caller saves). */
function ytChoose(dv,v){
 const c=dv.config,eff=ytModeOf(dv);
 if(v==='off'){
  if(c.youtubeMusicAddon===true&&(c.musicMode||'auto')==='auto')c.musicMode=eff; // our YouTube Music keeps what it plays
  pickYtWhich(dv,'yt','off');c.youtubeMode='blocked';return}
 pickYtWhich(dv,'yt',v);
 if(eff==='blocked')c.youtubeMode=v==='ours'?'channels':'restricted'}
/** The other YouTube apps on this phone (Morphe, ReVanced...), by the names people know. */
function ytMods(dv){
 return ytPkgs(dv,'yt').slice(1).map(function(p){
  const l=((dv.packages||[]).find(function(x){return x.p===p})||{}).l||p;
  return [p,/morphe/i.test(p)&&!/morphe/i.test(l)?'YouTube Morphe':/revanced/i.test(p)&&!/revanced/i.test(l)?'YouTube ReVanced':l]})}
/** Does this one work: opened, and let through to YouTube? */
function ytModOn(c,p){const m=((c.apps||{})[p]||{}).mode,yo=c.youtubeOnlyApps||{};return m!=='block'&&m!=='broken'&&(!yo.on||(yo.allow||[]).indexOf(p)>=0)}
/** Both at once: opening alone was not enough (it opened, and nothing played). */
function setYtMod(c,p,label,on){
 c.apps=c.apps||{};c.apps[p]=Object.assign({},c.apps[p]||{},{mode:on?'allow':'block',label:label});
 const yo=c.youtubeOnlyApps||{on:false,allow:[]},allow=(yo.allow||[]).filter(function(x){return x!==p});
 c.youtubeOnlyApps={on:yo.on===true,allow:on?allow.concat(p):allow};
 if(on&&c.networkBlocklist&&c.networkBlocklist[p]){const nb=Object.assign({},c.networkBlocklist);delete nb[p];c.networkBlocklist=nb}}
/** An app was allowed for good: a YouTube app is let through to YouTube too (allowed for a while: the policy does that by itself, for as long). */
function ytLetThrough(dv,p){
 const yo=dv.config.youtubeOnlyApps;if(!yo||!yo.on||(yo.allow||[]).indexOf(p)>=0||ytPkgs(dv,'yt').concat(ytPkgs(dv,'music')).indexOf(p)<0)return;
 dv.config.youtubeOnlyApps={on:true,allow:(yo.allow||[]).concat(p)}}
/** The settings that do nothing with what is chosen now: grey, at the bottom, each with the reason. rows = [[title, why, on or off (none: no switch)],...] */
function ytUnused(m,rows){
 if(!rows.length)return;
 const card=h('div',{class:'card unused'},h('h2',null,'Not used with this choice'));
 for(const r of rows){
  const s=typeof r[2]==='boolean'?sw(r[2],function(){}):null;if(s)s.firstChild.disabled=true;
  card.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},r[0]),h('div',{class:'mute'},r[1])),s))}
 m.append(card)}
/** Which other apps may reach YouTube: modded ones and players are shut out. */
function renderYtOtherApps(m,dv){
 const c=dv.config,yo=c.youtubeOnlyApps||{on:false,allow:[]},allow=yo.allow||[];
 const save=async function(msg){try{await saveConfigFor(dv,msg)}catch(e){snack(e.message,1)}render()};
 const lab=function(p){return ((dv.packages||[]).find(function(x){return x.p===p})||{}).l||((c.apps||{})[p]||{}).label||p};
 const card=h('div',{class:'card'});
 card.append(simpleSwitch('YouTube only works in the apps I allow','Browsers, video and music apps and modded ones like Morphe and ReVanced can’t reach YouTube. Our YouTube and Music always work.',yo.on===true,function(on){c.youtubeOnlyApps={on:on,allow:allow};save(on?'YouTube now works only in the apps you allow. Phones apply it '+pickup()+'.':'Any app can reach YouTube again (the choices above still apply).')}));
 if(yo.on){
  for(const p of allow)card.append(h('div',{class:'row',style:'margin-top:4px;gap:8px;align-items:center'},h('div',{class:'grow small'},lab(p)),btn('Remove','outline',function(){c.youtubeOnlyApps={on:true,allow:allow.filter(function(x){return x!==p})};save(lab(p)+' can’t reach YouTube any more.')})));
  const pick=h('select',{style:'flex:1;min-width:0'},h('option',{value:''},'Add an app…'));
  const cands=((dv.packages||[]).filter(function(x){return !x.s&&x.p!=='com.familymdm.agent'&&allow.indexOf(x.p)<0})).sort(function(x,y){const yx=/youtube/i.test(x.p+x.l)?0:1,yy=/youtube/i.test(y.p+y.l)?0:1;return yx-yy||String(x.l).localeCompare(String(y.l))});
  for(const x of cands)pick.append(h('option',{value:x.p},x.l||x.p));
  pick.onchange=function(){if(!pick.value)return;c.youtubeOnlyApps={on:true,allow:allow.concat(pick.value)};save(lab(pick.value)+' can reach YouTube.')};
  card.append(h('div',{class:'row',style:'margin-top:6px'},pick))}
 m.append(card)}
/** YouTube on a phone, all on one page: which one, what they can watch, and only the settings that do something with that. The others are grey at the bottom. */
function renderYoutube(m,dv){
 if(dv.isBrowser||dv.isWindows){renderYoutubeBrowser(m,dv);return}
 const c=dv.config,eff=ytModeOf(dv),which=ytWhich(c,'yt'),ours=which==='ours',app=which==='free'||which==='filtered',off=which==='off';
 const save=async function(msg){try{await saveConfigFor(dv,msg)}catch(e){snack(e.message,1)}render()};
 const nAllowed=Object.values(c.sites||{}).filter(function(s){return s.type==='youtube'||(isYoutubeUrl(s.url||'')&&!isMusicUrl(s.url||''))}).length;
 const ONLY='Only used with "Only what I allow".',OURS='Only in our YouTube.',unused=[];
 // 1. which one
 const first=h('div',{class:'card'},h('h2',null,'Which YouTube do they use?'));
 first.append(choiceList([
  ['ours','Our YouTube','Looks like the real one, but you decide: what plays, ads, downloads.'],
  ['app','Regular YouTube','The real app from Google. Only Google’s own filter works in it.'],
  ['off','Closed','No YouTube on this phone.']],app?'app':which,function(v){
   ytChoose(dv,v==='app'?'filtered':v);
   if(v==='app'&&eff==='channels')c.youtubeMode='restricted'; // the browsers go along: else this page would still ask for channels
   const too=ytMods(dv).map(function(x){return x[1]}).join(', ');save(v==='ours'?'Our YouTube goes on the phone and the regular app is closed'+(too?', and so is '+too:'')+'.':v==='app'?'Regular YouTube is on, with Google’s filter. Phones apply it '+pickup()+'.':'YouTube is closed. Phones apply it '+pickup()+'.')}));
 if(app&&c.youtubeAddon===true)first.append(simpleSwitch('Our YouTube is on the phone too','Its icon is next to the regular one.',true,function(){c.youtubeAddon=false;save('Our YouTube icon is removed at the next check-in.')}));
 if(!off)for(const x of ytMods(dv))first.append(simpleSwitch(x[1],'Another YouTube app on this phone.'+(ours?' What you choose here does not reach inside it.':''),ytModOn(c,x[0]),function(on){setYtMod(c,x[0],x[1],on);save(x[1]+(on?' opens and plays. Phones apply it ':' is closed. Phones apply it ')+pickup()+'.')}));
 m.append(first);
 // 2. what plays
 const WATCH=[['channels','Only what I allow','The channels and videos you pick. Nothing else opens.'],['restricted','Search and watch','Everything can be searched. No home feed, Shorts, suggestions or comments.'],['open','Everything','YouTube as it is.']];
 if(ours){
  const card=h('div',{class:'card'},h('h2',null,'What can they watch?'),h('div',{class:'mute'},'The same goes for YouTube in the browsers.'));
  card.append(choiceList(WATCH,eff,function(v){c.youtubeMode=v;save('YouTube: '+WATCH.find(function(x){return x[0]===v})[1]+'.')}));
  if((c.youtubeMode||'auto')==='auto')card.append(h('div',{class:'mute small',style:'margin-top:8px'},'This follows how strict Websites is, until you pick one here.'));
  m.append(card)}
 else{
  if(app){
   const level=h('div',{class:'card'},h('h2',null,'How much is filtered?'));
   level.append(choiceList([['free','Nothing','Every video plays.'],['moderate','Moderate','Google hides most adult videos. Good, not perfect.'],['strict','Strict','Hides more, and sometimes good videos too.']],which==='free'?'free':c.youtubeDns,function(v){
    if(v!=='free')c.youtubeDns=v;ytChoose(dv,v==='free'?'free':'filtered');
    save(v==='free'?'Regular YouTube is not filtered. Phones apply it '+pickup()+'.':'Google’s filter: '+v+'. Phones apply it '+pickup()+'.')}));
   m.append(level)}
  const web=h('select');for(const o of WATCH.concat([['blocked','Closed']]))web.append(new Option(o[1],o[0]));web.value=eff;
  web.onchange=function(){c.youtubeMode=web.value;save('YouTube in the browsers: '+WATCH.concat([['blocked','Closed']]).find(function(x){return x[0]===web.value})[1]+'.')};
  m.append(h('div',{class:'card noindex'},h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'YouTube in the browsers'),h('div',{class:'mute'},off&&eff!=='blocked'?'The app is closed, but the website still opens.':'What opens there.')),web)))}
 // 3. what is allowed: only when only that plays
 if(eff==='channels'){renderYtAllowed(m,dv);renderYoutubeSearch(m,dv)}
 else unused.push(['Allowed channels and videos ('+nAllowed+')',ONLY]);
 // 4. the switches of our YouTube
 if(ours){
  const box=h('div',{class:'card'},h('h2',null,'In our YouTube'));
  const noAds=!c.adsYoutubeOff&&(eff==='channels'||c.blockAds===true);
  box.append(simpleSwitch('No ads in our YouTube',eff==='channels'||c.blockAds?'YouTube’s ads are taken out.':'YouTube’s ads are taken out. This also turns on "Block ads" for the whole phone.',noAds,function(on){
   if(on){c.adsYoutubeOff=false;if(eff!=='channels')c.blockAds=true}else c.adsYoutubeOff=true;save(on?'No more ads in our YouTube.':'Ads show in our YouTube again.')}));
  box.append(simpleSwitch('They can download','On the phone it is the arrow under the video, next to Share. Downloads play with no internet.',c.downloadsOff!==true,function(on){c.downloadsOff=!on;if(!on)offerDeleteDownloads(dv);save(on?'Downloads are on.':'Downloads are off.')}));
  box.append(simpleSwitch('They can sign in','Only if they may use their own account.',c.youtubeSignIn===true,function(on){c.youtubeSignIn=on;save(on?'Signing in to YouTube is allowed.':'Signing in to YouTube is not allowed.')}));
  if(eff==='channels'){
   box.append(simpleSwitch('They can search and ask','A video that is not allowed shows an "Ask for access" button. You get the request.',!c.youtubeSearchOff,function(on){c.youtubeSearchOff=!on;save(on?'They can search YouTube and ask for videos.':'YouTube search is blocked.')}));
   if(!c.youtubeSearchOff){
    const pic=h('select');for(const o of YT_SEARCH_PICS)pic.append(new Option(o[1],o[0]));pic.value=c.youtubeSearchPictures||'hide';
    pic.onchange=function(){c.youtubeSearchPictures=pic.value;save(YT_SEARCH_PICS_SAVED[pic.value])};
    box.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Pictures in search results'),h('div',{class:'mute'},'Only for videos that are not allowed yet.')),pic))}}
  else unused.push(['They can search and ask',ONLY,!c.youtubeSearchOff]);
  m.append(box)}
 else unused.push(['No ads in our YouTube',OURS,!c.adsYoutubeOff&&c.blockAds===true],['They can download',OURS,c.downloadsOff!==true],['They can sign in',OURS,c.youtubeSignIn===true],['They can search and ask',OURS,!c.youtubeSearchOff]);
 // 5. kinds of videos: when more plays than what was picked
 if(eff==='open'||eff==='restricted')renderVideoKinds(m,dv);
 else unused.push(['Kinds of videos',eff==='channels'?'Only what you allow plays anyway.':'YouTube is closed.']);
 // 6. what they see when it is closed
 if(eff==='blocked'){
  const msg=h('input',{type:'text',class:'grow',maxlength:'200',placeholder:'Sorry, YouTube is not available right now.',value:c.youtubeOffMessage||''});
  m.append(h('div',{class:'card'},h('h2',null,'What they see instead'),h('div',{class:'row',style:'margin-top:8px'},msg,btn('Save','tonal',function(){c.youtubeOffMessage=msg.value.trim();save('Saved.')}))))}
 else unused.push(['What they see instead','Only when YouTube is closed.']);
 if(ours||(dv.downloads||[]).some(function(x){return x.k!=='music'}))renderDownloadedCard(m,dv,false);
 // 7. rarely needed. Google's filter is said up here when it is on, because it closes videos the parent allowed.
 const google=!app&&(c.youtubeDns||'off')!=='off';
 if(google)renderRestrictedMode(m,dv);
 {const x=m;if(!app&&!google)renderRestrictedMode(x,dv);
  x.append(h('div',{class:'card'},(c.youtubeDns||'off')==='off'?simpleSwitch('Ignore the Wi-Fi’s YouTube filter','Some networks force Restricted Mode on everybody: no comments, and videos missing. On: this phone gets the full YouTube there. What you closed here stays closed.',c.youtubeReal===true,function(on){c.youtubeReal=on;save(on?'The full YouTube, also on a Wi-Fi that filters it. Close and open YouTube again after a minute.':'YouTube is as the Wi-Fi gives it.')})
   :h('div',{class:'setting',style:'opacity:.5'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Ignore the Wi-Fi’s YouTube filter'),h('div',{class:'mute'},'Not used while your own Restricted Mode is on.')))));renderYtOtherApps(x,dv)}
 ytUnused(m,unused)}
/** YouTube's own kinds of videos (Music, Sports, Education...), closed or open with one tap. YouTube writes the kind into every video, so the phone reads it itself. */
function renderVideoKinds(m,dv){
 const c=dv.config,all=state.videoKinds||[],off=new Set(c.youtubeKindsOff||[]);if(!all.length)return;
 const save=async function(msg){try{await saveConfigFor(dv,msg)}catch(e){snack(e.message,1)}render()};
 const card=h('div',{class:'card'},h('h2',null,'Kinds of videos'),h('div',{class:'mute',style:'margin-bottom:12px'},'Tap a kind to close or open it.'));
 card.append(kindChips(all.map(function(k){return {id:k[0],name:k[1],n:0,closed:off.has(k[0])}}),true,null,function(k){
  if(k.closed)off.delete(k.id);else off.add(k.id);
  c.youtubeKindsOff=all.map(function(x){return x[0]}).filter(function(x){return off.has(x)});
  save(k.name+' videos: '+(k.closed?'open again.':'closed.')+' Phones pick it up '+pickup()+'.')},'YouTube videos: '));
 // Where it does not reach, said only when it matters, with the way to fix it.
 if(off.size&&!dv.isBrowser){
  const line=function(text,label,go){card.append(h('div',{class:'setting'},h('div',{class:'grow'},text),btn(label,'tonal',go)))};
  if(ytPkgs(dv,'yt').some(function(p){const mode=((c.apps||{})[p]||{}).mode;return mode!=='block'&&mode!=='broken'&&(dv.packages||[]).some(function(x){return x.p===p&&!x.h})})&&ytWhich(c,'yt')!=='off')line('The YouTube app itself plays every kind.','Use our YouTube',function(){if(!confirm('Switch this phone to our YouTube? The YouTube app closes, and our YouTube icon takes its place.'))return;setYtWhich(c,'yt','ours',ytPkgs(dv,'yt'));return save('Our YouTube takes the place of the YouTube app. Phones pick it up '+pickup()+'.')});
  if(c.tlsInspectionOff)line('Chrome and other browsers need Inspection for this.','Show me',function(){goTo('browser','advanced');window.scrollTo(0,0)})}
 m.append(card)}
/** YouTube's own filter, forced on the whole phone. */
function renderRestrictedMode(m,dv){
 const c=dv.config,rm=c.youtubeDns||'off',sel=h('select',null,new Option('Off','off'),new Option('Moderate','moderate'),new Option('Strict','strict'));sel.value=rm;
 sel.onchange=async function(){c.youtubeDns=sel.value;try{await saveConfigFor(dv,sel.value==='off'?'YouTube Restricted Mode is off.':'YouTube Restricted Mode: '+sel.value+'. Phones apply it '+pickup()+'.')}catch(e){snack(e.message,1)}render()};
 const card=h('div',{class:'card'},h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'YouTube Restricted Mode'),h('div',{class:'mute'},'YouTube\'s own filter, for the whole phone: the real app, every browser, ours too. Good, not perfect.')),sel));
 if(rm!=='off')card.append(h('div',{class:'mute small',style:'color:var(--warn)'},'YouTube also refuses some videos you allowed yourself ("This video is restricted").'+(rm==='strict'?' Strict refuses the most: try Moderate if that happens.':' Turn it off if that happens.')));
 m.append(card)}
/** The channels and videos that are allowed, and a box to add one by its link. */
function renderYtAllowed(m,dv){
 const c=dv.config;
 const save=async function(msg){try{await saveConfigFor(dv,msg)}catch(e){snack(e.message,1)}render()};
 const sites=c.sites||{},keys=Object.keys(sites).filter(function(k){const s=sites[k];return s.type==='youtube'||(isYoutubeUrl(s.url||'')&&!isMusicUrl(s.url||''))});
 const lc=h('div',{class:'card'},h('h2',null,'Allowed channels and videos ('+keys.length+')'));
 lc.append(h('div',{class:'mute'},'Paste a channel link, type @name, or paste a video link. Or search below.'));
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
function renderYoutubeBrowser(m,dv){
 const c=dv.config,cur=c.youtubeMode||'auto';
 const save=async function(msg){try{await saveConfigFor(dv,msg)}catch(e){snack(e.message,1)}render()};
 ytRequestsCard(m,dv,false,true);
 const card=h('div',{class:'card'},h('h2',null,dv.isBrowser?'YouTube':'How our YouTube works'));
 const seg=h('div',{class:'seg'}),eff=ytModeOf(dv),picks=eff==='channels';
 for(const [v,label] of YT_CHOICES){const x=h('button',{class:v===cur?'on':''},label);x.onclick=function(){c.youtubeMode=v;save('YouTube: '+label+'.')};seg.append(x)}
 card.append(seg,h('div',{class:'mute',style:'margin-top:10px'},(YT_CHOICES.find(function(x){return x[0]===cur})||YT_CHOICES[0])[2]));
 card.append(h('div',{class:'mute small',style:'margin-top:8px'},dv.isBrowser?'In this Browser.':'In our Browser and our YouTube icon, and in Chrome, Samsung Internet and Edge when Inspection is on. Which YouTube they use (the real app or ours) is chosen in the card above.'));
 m.append(card);
 if(picks){renderYtAllowed(m,dv);renderYoutubeSearch(m,dv)}
 if(picks)m.append(h('div',{class:'card'},h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Let them search YouTube and ask for videos'),
  h('div',{class:'mute'},'Search shows only the titles of videos you did not allow, with a button to ask. Off: no search.')),
  sw(!c.youtubeSearchOff,function(on){c.youtubeSearchOff=!on;save(on?'They can search YouTube and ask for videos.':'YouTube search is blocked.')})),
  c.youtubeSearchOff?null:(function(){const seg=h('div',{class:'choice'});
   for(const [v,l] of YT_SEARCH_PICS){const b=h('button',{type:'button',class:(c.youtubeSearchPictures||'hide')===v?'on':''},l);
    b.onclick=function(){c.youtubeSearchPictures=v;save(YT_SEARCH_PICS_SAVED[v])};seg.append(b)}
   return h('div',null,h('div',{class:'mute small',style:'margin-top:10px'},'Pictures (thumbnails) of the videos in search results that are not allowed yet:'),seg,
    h('div',{class:'mute small',style:'margin-top:6px'},'Every result shows its picture and title. A video you did not allow still can’t be played.'))})()));
 if(!dv.isWindows)m.append(h('div',{class:'card'},h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Allow signing in to YouTube'),
  h('div',{class:'mute'},'Off: signing in is closed. Turn it on only if the child may use their own account.')),
  sw(c.youtubeSignIn===true,function(on){c.youtubeSignIn=on;save(on?'Signing in to YouTube is allowed.':'Signing in to YouTube is not allowed.')}))));
 const msg=h('input',{type:'text',class:'grow',maxlength:'200',placeholder:'Sorry, YouTube is not available right now. Ask your administrator to open it.',value:c.youtubeOffMessage||''});
 if(eff==='blocked')m.append(h('div',{class:'card'},h('h2',null,'When YouTube is off'),h('div',{class:'mute'},'What the child sees instead of YouTube. Leave empty for the standard message.'),
  h('div',{class:'row',style:'margin-top:8px'},msg,btn('Save','tonal',function(){c.youtubeOffMessage=msg.value.trim();save('Saved.')}))));
 const wide=eff==='open'||eff==='restricted',un=[];if(wide)renderVideoKinds(m,dv);
 if(!picks)un.push(['Allowed channels and videos','Only used with "Only what I allow".'],['Let them search YouTube and ask for videos','Only used with "Only what I allow".',!c.youtubeSearchOff]);
 if(!wide)un.push(['Kinds of videos',picks?'Only what you allow plays anyway.':'YouTube is closed.']);
 if(eff!=='blocked')un.push(['When YouTube is off','Only when YouTube is closed.']);
 ytUnused(m,un)}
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
 ytWhichCard(m,dv,'music');
 const play=h('div',{class:'card'},h('h2',null,'What can they play?'),h('div',{class:'mute'},'In our YouTube Music.'));
 play.append(choiceList(MUSIC_CHOICES,c.musicMode||'auto',function(v){c.musicMode=v;save('YouTube Music: '+(MUSIC_CHOICES.find(function(x){return x[0]===v})||[0,v])[1]+'.')}));
 m.append(play);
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
 // ---- the icon, downloads and pictures ----
 const mpSel=h('select');
 for(const o of [['allowed','Only for approved songs'],['show','Always'],['hide','Never']])mpSel.append(new Option(o[1],o[0]));
 mpSel.value=c.musicPictures||'allowed';
 mpSel.onchange=function(){c.musicPictures=mpSel.value;save(mpSel.value==='allowed'?'Album art shows for approved songs only.':mpSel.value==='show'?'Song pictures are shown everywhere.':'Song pictures are hidden everywhere.')};
 m.append(h('div',{class:'card'},h('h2',null,'Our YouTube Music'),
  simpleSwitch('Music icon on the phone','Music only: no videos and no channels in it.',c.youtubeMusicAddon===true,function(on){c.youtubeMusicAddon=on;save(on?'The YouTube Music icon goes on the phone at its next check-in.':'The YouTube Music icon is removed at the next check-in.')}),
  h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Song pictures'),h('div',{class:'mute'},'Album art and thumbnails.')),mpSel),
  h('div',{class:'mute small',style:'margin-top:8px'},'Downloads are switched on or off on the YouTube page, for videos and songs together.')));
 renderDownloadedCard(m,dv,true)}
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
  if(!confirm(sites?'Replace the sites here with a copy of the selected one\'s?':'Replace these parts of '+dv.name+' with a copy: '+PARTS.filter(function(x){return take.has(x[0])}).map(function(x){return x[1]}).join(', ')+'? You can go back in Home → Activity log.'))return;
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
 const pics=c.blockImages?'No pictures at all':((c.pictureGuard||'off')==='off'?'All shown':{nudity:'Nudity removed',swim:'Nudity and swimwear removed',short:'Nudity, swimwear and short clothing removed',women:'Any picture with a woman removed',people:'Any picture with a person removed'}[c.pictureRemove||'nudity']+(c.pictureGuard==='skin'?(c.coverWhole?', whole people covered (':', skin covered (')+({all:'everyone',women:'women only',men:'men only'}[c.skinWho||'all'])+')':''));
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
/** On a phone screen and in the simple look a browser's or computer's pages open from a list. */
function leanPages(){return uiMode==='simple'||window.innerWidth<=700}
function pageRows(m,rows,go){
 const list=h('div',{class:'ctls topics'});
 for(const r of rows){const b=h('button',{type:'button',class:'ctl'},colorIcon(r[1],r[2]),h('span',{class:'grow'},h('span',{class:'ct'},r[3]),h('span',{class:'mute'},r[4])),h('span',{class:'mute'},'›'));
  b.onclick=function(){go(r[0]);window.scrollTo(0,0)};list.append(b)}
 m.append(list)}
const BROWSER_ROWS=[['sites','check','#15803d','Allowed sites','What always opens'],['web','globe','#0f766e','Web','How much of the web opens, safe search, ads'],['youtube','play','#dc2626','YouTube','What plays'],['pictures','image','#c2410c','Pictures and video','What shows on web pages'],['settings','device','#475569','This browser','Its look, name and owner']];
function renderBrowserDetail(m,b){
 const goSec=function(k){browserSection=k;try{sessionStorage.setItem('browserSection',k)}catch(e){}render()},lean=leanPages();
 if(lean&&browserSection!=='overview'){const r=BROWSER_ROWS.find(function(x){return x[0]===browserSection});if(r)topicHead(m,b.name,r[3],function(){goSec('overview')},r[2],r[1])}else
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
 if(sec==='overview'&&lean){requests();pageRows(content,BROWSER_ROWS,goSec);renderBrowserGlance(content,b);renderBrowserSitesOpened(content,b)}
 else if(sec==='overview'){renderBrowserGlance(content,b);requests();renderBrowserSitesOpened(content,b)}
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
   const ownerCard=h('div',{class:'card'},h('h2',null,'Owner'),h('div',{class:'mute'},'Who else can manage this browser. They see only their own devices. You always see all of them.'));
   const sel=h('select',{style:'width:100%;margin-top:8px'});
   sel.append(h('option',{value:''},'Only me'));
   for(const c of clients)sel.append(h('option',{value:c.id},c.name+' ('+c.id+')'));
   sel.value=b.ownerId||'';
   sel.onchange=async function(){try{await call('PUT','/api/browsers/'+b.id+'/owner',{ownerId:sel.value||null});b.ownerId=sel.value||null;snack('Saved.');load()}catch(e){snack(e.message,1);sel.value=b.ownerId||''}};
   ownerCard.append(sel);content.append(ownerCard)}
  renderCloneCard(content,b)}
 if(lean){content.className='simple';foldIn(content,'br',[['Blocked words','doc','#0f766e'],['No pictures on these sites','image','#c2410c'],['Clone settings','update','#475569'],['Owner','key','#475569']]);m.append(content)}
 else m.append(h('div',{class:'shell'},side,content));
}

let winTab='home',winShown='';
const WIN_ROWS=[['filter','globe','#0f766e','Web filter','What opens, sites, words, safe search'],['programs','apps','#2563eb','Programs and browsers','What may run, and what may go online'],['time','clock','#7c3aed','Screen time','Daily limit and bedtime'],['history','doc','#0369a1','Sites visited','What was opened, by day'],['computer','device','#475569','This computer','See its screen, protection, remove LockGuard']];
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
 for(const r of rows){const i=r.indexOf('  ');card.append(signLine(r.slice(0,i),r.slice(i+2)))}
 m.append(card)}
/** Websites asked for on a computer: here and on the Requests page. */
function winAsks(m,w){
 const reqs=w.siteRequests||[];if(!reqs.length)return;
 const rc=askBare?h('div',{class:'asklist'}):h('div',{class:'card asks',style:'border-color:var(--primary)'},h('h2',null,'Asked for on the computer ('+reqs.length+')'));
 for(const r of reqs.slice().reverse()){
  const host=hostOfUrl(r.url),gone=async function(){await call('DELETE','/api/windevices/'+w.id+'/site-requests?url='+encodeURIComponent(r.url));load()};
  const go=async function(){const until=allowUntil();if(until<0){snack('Choose how long to allow it (at least one minute).',1);return}allowFor='always';
   if(until)w.config.dnsAllowTimed=[...(w.config.dnsAllowTimed||[]).filter(function(t){return t.host!==host}),{host:host,until:until}];
   else w.config.dnsAllowlist=[...new Set([...(w.config.dnsAllowlist||[]),host])];
   await saveConfigFor(w,host+' allowed'+(until?' '+untilText(until):'')+'.');await gone()};
  rc.append(h('div',{class:'app'},colorIcon('globe','#0f766e'),h('div',{class:'grow'},h('div',{class:'askt'},host||r.url),h('div',{class:'mute small',style:'overflow-wrap:anywhere'},r.url+' · '+ago(r.at)),askNote(r.note),
   h('div',{class:'row',style:'margin-top:8px'},btn('Allow '+host,'',function(){allowFor='always';return go()}),btn('Say no','outline',gone),allowAwhile(go)))))}
 m.append(rc)}
function renderWinDetail(m,w){
 w.isWindows=true;w.packages=w.packages||[];w.config=w.config||{};w.win=w.win||{};
 const dv=w,f=(w.info&&w.info.filter)||null,lean=leanPages();
 if(lean&&winShown&&winShown!==w.id)winTab='home';winShown=w.id;if(!lean&&winTab==='home')winTab='filter';
 const inside=lean&&winTab!=='home'&&WIN_ROWS.find(function(x){return x[0]===winTab});
 const save=async function(msg){try{await saveConfigFor(dv,msg)}catch(e){snack(e.message,1)}render()};
 if(inside)topicHead(m,w.name,inside[3],function(){winTab='home';render()},inside[2],inside[1]);
 else m.append(h('div',{class:'pagehead'},h('div',{class:'avatar'},svgIcon('device','currentColor')),h('div',{class:'grow'},h('h1',null,w.name),h('div',{class:'mute small'},(w.info.hostname||'Windows computer')+' · last check-in '+ago(w.lastSeen))),btn('Refresh','tonal',load)));
 if(state.session&&state.session.viewOnly)m.append(h('div',{class:'card',style:'border-color:var(--warn)'},h('div',{class:'mute'},'This login can only look. Changes have to be made from a full login.')));
 const tabs=h('div',{class:'row',style:'margin:0 0 12px;flex-wrap:wrap'});
 for(const [k,l] of [['filter','Web filter'],['programs','Programs & browsers'],['time','Screen time'],['history','Sites visited'],['computer','Computer']])tabs.append(btn(l,winTab===k?'':'tonal',function(){winTab=k;render()}));
 if(!lean)m.append(tabs);
 const outer=m;if(lean){m=h('div',{class:'simple'});outer.append(m)}
 if(winTab==='home'){winAsks(m,w);const aw=adminWarning(w);if(aw)m.append(aw);pageRows(m,WIN_ROWS,function(k){winTab=k;render()});renderWinWhatsOn(m,w)}
 else if(winTab==='filter'){
  if(!lean){renderWinWhatsOn(m,w);winAsks(m,w)}
  let status='The filter is off: every website opens.';
  if(w.filterOn){
   if(!f)status='Waiting for the computer to check in (it needs the latest LockGuard).';
   else if(f.error)status='Problem on the computer: '+f.error;
   else if(!f.on)status='Waiting for the computer to switch the filter on (within a minute).';
   else if(!f.listsReady)status='On. Downloading the category lists (about 13 MB); until they are in, only essential sites open.';
   else status='On and working.';}
  const aw=lean?null:adminWarning(w);if(aw)m.append(aw);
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
  if(w.enabled!==w.reportedEnabled)controls.append(h('div',{class:'mute small',style:'margin-top:4px'},'Waiting for the computer to apply this.'));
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
   w.info.unlocked?h('div',{style:'margin-top:8px;color:var(--warn);font-weight:500'},'The unlock file is on the computer right now: everything is off.'):'');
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
 if(lean){const g='#0f766e',b='#2563eb',s='#475569';foldIn(m,'win',[['Email only','message',g],['Pause web filtering','pausebars',g,'For a while'],['Turn the internet off','wifi',g,'For a while'],['Safe search and pictures','search',g,'Safe search, YouTube, pictures'],['Sites','globe',g,'Always allowed, always blocked'],['Allowed for a while','clock',g],['Blocked words','doc',g],
  ['Other programs to close (by file name)','lock',b],['Internet only for chosen programs','wifi',b],['Allowed programs','check',b],['Removal code','key',s],['Unlock file','unlock',s],['Computer log','doc',s,'What it did']])}
}
`;
