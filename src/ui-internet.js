// Internet per app, the block pages' look, the browser's rules, location, templates. Part of the dashboard page (see ui.js, which puts the parts together). Plain page script and CSS: no imports here.
export const UI_INTERNET = String.raw`
/* ---------- Internet: per-app filter modes ---------- */
function renderModes(col,d){
 if(d.isWindows||d.isBrowser||!can('time'))return;
 const c=d.config,list=c.modes||[],on=c.modeNow&&c.modeNow.until>Date.now()?c.modeNow:null;if(!list.length&&!on)return;
 const save=async function(msg){try{await saveConfigFor(d,msg)}catch(e){snack(e.message,1)}render()};
 const count=function(n){return n?' and '+n+(n===1?' app':' apps'):''};
 const card=h('div',{class:'card quick'},h('h2',null,'Modes'));
 if(on)card.append(h('div',{style:'font-weight:500;margin-top:4px'},on.name+' is on until '+hl(on.until)+'.'),h('div',{class:'mute small'},'Only calls'+count((on.allowApps||[]).length)+' open'+(on.noInternet?', with no internet':'')+'.'));
 else card.append(h('div',{class:'mute small'},'Only calls and the apps you chose open, until the time you pick.'));
 const row=h('div',{class:'row',style:'margin-top:8px'});
 if(on)row.append(btn('End '+on.name+' now','',function(){c.modeNow=null;return save(on.name+' ends '+pickup()+'.')}));
 for(const x of list)if(!on||on.name!==x.name)row.append(btn(x.name,'tonal',async function(){
  const v=await ask(x.name,[{key:'minutes',label:'For how long',options:[['30','30 minutes'],['60','1 hour'],['120','2 hours'],['240','4 hours'],['480','8 hours'],['1440','1 day'],['43200','Until I end it']],value:'120',maxMinutes:43200}],'Start','Only calls'+count((x.allowApps||[]).length)+' open'+(x.noInternet?', and there is no internet':'')+'. It ends by itself.');
  if(!v)return;c.modeNow={name:x.name,until:Date.now()+Number(v.minutes)*60000,allowApps:x.allowApps||[],noInternet:!!x.noInternet};await save(x.name+' is on until '+hl(c.modeNow.until)+'.')}));
 row.append(btn('Set up','outline',function(){goTo('time','modes')}));
 card.append(row);col.append(card)}
/** Screen time → what each mode does. */
function renderModesSetup(m,dv){
 if(dv.isWindows||dv.isBrowser)return;
 const c=dv.config,list=(c.modes||[]).map(function(x){return Object.assign({},x)});
 const save=async function(next,msg){c.modes=next;try{await saveConfigFor(dv,msg)}catch(e){snack(e.message,1)}render()};
 const nameOf=function(p){const a=modeApps(dv).find(function(x){return x.p===p});return a?(a.l||p):p};
 const card=h('div',{class:'card'},h('h2',null,'One-tap modes'),h('div',{class:'mute'},'Start one from Home: only calls and the apps you pick here open until it ends. For the same hours every week, use Set times.'));
 list.forEach(function(x,i){
  const put=function(patch,msg){const n=list.slice();n[i]=Object.assign({},x,patch);return save(n,msg)};
  const box=h('div',{style:'border-top:1px solid var(--outline-variant);margin-top:14px;padding-top:12px'}),name=h('input',{type:'text',value:x.name,maxlength:'40',style:'flex:1;min-width:140px;font-weight:600'});
  name.onchange=function(){const v=name.value.trim();if(v&&v!==x.name)put({name:v},'Renamed to '+v+'.')};
  box.append(h('div',{class:'row',style:'align-items:center'},name,btn('Delete','outline',function(){if(!confirm('Delete "'+x.name+'"?'))return;return save(list.filter(function(y,j){return j!==i}),x.name+' deleted.')})));
  const chips=h('div',{style:'display:flex;flex-wrap:wrap;gap:6px;margin-top:8px'});
  for(const p of x.allowApps||[])chips.append(h('span',{class:'chip'},nameOf(p),h('button',{type:'button',class:'x',title:'Close it in this mode',onclick:function(){put({allowApps:x.allowApps.filter(function(q){return q!==p})},nameOf(p)+' closes in '+x.name+'.')}},'×')));
  const pick=h('select',{style:'flex:1;min-width:170px'});pick.append(new Option('Choose an app to keep open…',''));
  for(const a of modeApps(dv).filter(function(y){return (x.allowApps||[]).indexOf(y.p)<0}).sort(function(y,z){return (y.l||y.p).localeCompare(z.l||z.p)}))pick.append(new Option(a.l||a.p,a.p));
  pick.onchange=function(){if(pick.value)put({allowApps:(x.allowApps||[]).concat([pick.value])},nameOf(pick.value)+' stays open in '+x.name+'.')};
  box.append(chips,h('div',{class:'row',style:'margin-top:8px'},pick),h('div',{class:'row',style:'margin-top:8px;align-items:center'},btn(x.noInternet?'Internet is off in this mode':'Internet stays on in this mode','tonal',function(){return put({noInternet:!x.noInternet},x.noInternet?'Internet stays on in '+x.name+'.':'No internet in '+x.name+'.')})));
  card.append(box)});
 if(list.length<8)card.append(h('div',{class:'row',style:'margin-top:14px'},btn('+ Add a mode','outline',function(){let n='My mode',k=2;while(list.some(function(y){return y.name===n}))n='My mode '+(k++);return save(list.concat([{name:n,allowApps:[],noInternet:false}]),n+' added. Name it and pick its apps.')})));
 m.append(card)}
/** Screen time → Focus times (like Family Link's School time): named weekly hours when only calls and the chosen apps open, optionally offline. */
function renderFocusTimes(m,dv){
 if(dv.isWindows||dv.isBrowser)return;
 const c=dv.config,list=(c.focusTimes||[]).map(function(x){return Object.assign({},x)});
 const save=async function(next,msg){c.focusTimes=next;try{await saveConfigFor(dv,msg)}catch(e){snack(e.message,1)}render()};
 const labelOf=function(p){const a=modeApps(dv).find(function(x){return x.p===p});return a?(a.l||p):p};
 const card=h('div',{class:'card'},h('h2',null,'Focus times'),h('div',{class:'mute'},'On the days and hours you pick, only calls and the apps you choose open. It starts and ends by itself, with or without internet.'));
 list.forEach(function(ft,i){
  const box=h('div',{style:'border-top:1px solid var(--outline-variant);margin-top:14px;padding-top:12px'});
  const name=h('input',{type:'text',value:ft.name,maxlength:'40',style:'flex:1;min-width:140px;font-weight:600'});
  box.append(h('div',{class:'row',style:'align-items:center'},name,sw(ft.on!==false,function(on){const n=list.slice();n[i]=Object.assign({},ft,{on:on});save(n,ft.name+(on?' is on.':' is off.'))}),
   btn('Delete','outline',function(){if(!confirm('Delete "'+ft.name+'"?'))return;save(list.filter(function(x,j){return j!==i}),ft.name+' deleted.')})));
  const days=dayPicker(ft.days),from=h('input',{type:'time',value:ft.from}),to=h('input',{type:'time',value:ft.to});
  box.append(h('div',{style:'margin-top:8px'},days),h('div',{class:'row',style:'margin-top:6px;align-items:center;flex-wrap:wrap'},h('span',{class:'mute'},'From'),from,h('span',{class:'mute'},'to'),to,
   btn('Save','tonal',function(){const d=days.get();if(!d.length){snack('Pick at least one day.',1);return}if(!from.value||!to.value||from.value===to.value){snack('Pick a start and an end time.',1);return}
    const n=list.slice();n[i]=Object.assign({},ft,{name:name.value.trim()||'Focus time',days:d,from:from.value,to:to.value});save(n,(name.value.trim()||'Focus time')+' saved: '+hoursText({days:d,from:from.value,to:to.value})+'.')})));
  // Where: anywhere, or only while the phone is at one of the saved places (Phone settings → Location).
  const places=c.places||[],where=h('select',{style:'flex:1;min-width:160px'});
  where.append(new Option('Anywhere',''));for(const p of places)where.append(new Option('Only at '+p.name,p.name));
  if(ft.place&&!places.some(function(p){return p.name===ft.place}))where.append(new Option('Only at '+ft.place+' (place not saved any more)',ft.place));
  where.value=ft.place||'';
  where.onchange=function(){const n=list.slice();const v=Object.assign({},ft);if(where.value)v.place=where.value;else delete v.place;n[i]=v;
   save(n,where.value?ft.name+' counts only while the phone is at '+where.value+'. The phone checks where it is every 5 minutes.':ft.name+' counts anywhere.')};
  box.append(h('div',{class:'row',style:'margin-top:8px;align-items:center;flex-wrap:wrap'},h('span',{class:'mute'},'Where'),where,
   places.length?null:btn('Save a place…','outline',function(){goTo('device','location')})));
  const allowed=ft.allowApps||[];
  const chips=h('div',{style:'display:flex;flex-wrap:wrap;gap:6px;margin-top:6px'});
  for(const p of allowed)chips.append(h('span',{class:'chip'},labelOf(p),h('button',{type:'button',class:'x',title:'Close it during this time',onclick:function(){const n=list.slice();n[i]=Object.assign({},ft,{allowApps:allowed.filter(function(x){return x!==p})});save(n,labelOf(p)+' closes during '+ft.name+' again.')}},'×')));
  const pick=h('select',{style:'flex:1;min-width:170px'});pick.append(new Option('Choose an app to keep open…',''));
  for(const a of modeApps(dv).filter(function(x){return !allowed.includes(x.p)}).sort(function(x,y){return (x.l||x.p).localeCompare(y.l||y.p)}))pick.append(new Option(a.l||a.p,a.p));
  box.append(h('div',{class:'mute small',style:'margin-top:8px'},'Open during this time: calls, contacts, the clock, the keyboard'+(allowed.length?', and:':'.')),chips,
   h('div',{class:'row',style:'margin-top:6px'},pick,btn('Keep open','tonal',function(){if(!pick.value){snack('Choose an app first.',1);return}const n=list.slice();n[i]=Object.assign({},ft,{allowApps:allowed.concat([pick.value])});save(n,labelOf(pick.value)+' stays open during '+ft.name+'.')})));
  box.append(simpleSwitch('No internet during this time','Every app is offline too. Calls and texts still work.',!!ft.noInternet,function(on){const n=list.slice();n[i]=Object.assign({},ft,{noInternet:on});save(n,on?'No internet during '+ft.name+'.':'Internet stays on during '+ft.name+'.')}));
  card.append(box)});
 if(list.length<10){
  const presets=[['School time',[1,2,3,4,5],'08:00','15:00',false],['Homework',[0,1,2,3,4],'16:00','18:00',false],['Dinner',[0,1,2,3,4,5,6],'18:30','19:15',true],['Custom',[1,2,3,4,5],'09:00','10:00',false]];
  const add=h('div',{class:'row',style:'margin-top:14px;flex-wrap:wrap;gap:6px'},h('span',{class:'mute small'},'Add:'));
  for(const p of presets)add.append(btn('+ '+p[0],'outline',function(){save(list.concat([{name:p[0]==='Custom'?'Focus time':p[0],on:true,days:p[1],from:p[2],to:p[3],allowApps:[],noInternet:p[4]}]),p[0]+' added: '+hoursText({days:p[1],from:p[2],to:p[3]})+'. Change it below.')}));
  card.append(add)}
 m.append(card)}

/** Minutes for each day of the week, Sunday first: "Usual" (null) keeps the normal limit, "No limit" is 0. .get() gives the list back, or null when every day is usual. */
const DAY_MIN_CHOICES=[[15,'15 min'],[30,'30 min'],[45,'45 min'],[60,'1 hour'],[90,'1.5 hours'],[120,'2 hours'],[180,'3 hours'],[240,'4 hours'],[300,'5 hours'],[360,'6 hours'],[480,'8 hours']];
function dayMinutes(vals){
 const box=h('div',{class:'daymins'}),sels=[];
 for(let i=0;i<7;i++){
  const s=h('select');s.append(new Option('Usual',''),new Option('No limit','0'));for(const o of DAY_MIN_CHOICES)s.append(new Option(o[1],String(o[0])));
  const v=vals&&vals[i]!=null?vals[i]:null;
  if(v!=null&&v!==0&&!DAY_MIN_CHOICES.some(function(o){return o[0]===v}))s.append(new Option(fmtMin(v),String(v)));
  s.value=v==null?'':String(v);sels.push(s);
  box.append(h('label',{class:'daymin'},h('span',{class:'mute small'},DAY_NAMES[i]),s))}
 box.get=function(){const a=sels.map(function(s){return s.value===''?null:parseInt(s.value,10)});return a.some(function(x){return x!==null})?a:null};
 return box}
function dayMinutesText(a){return (a||[]).map(function(v,i){return v==null?null:DAY_NAMES[i]+' '+(v===0?'no limit':fmtMin(v))}).filter(Boolean).join(' · ')}

/** Time → a different limit on single days of the week, for the whole phone and for single apps. */
function renderDayLimits(m,dv){
 if(dv.isWindows||dv.isBrowser)return;
 const c=dv.config,st=c.screenTime=c.screenTime||{dailyLimit:0,bedtime:null,appLimits:{},exempt:[]};
 st.appLimits=st.appLimits||{};const adl=st.appDayLimits=st.appDayLimits||{};
 const save=async function(msg){try{await saveConfigFor(dv,msg)}catch(e){snack(e.message,1)}render()};
 const labelOf=function(p){const a=modeApps(dv).find(function(x){return x.p===p});return a?(a.l||p):p};
 const card=h('div',{class:'card'},h('h2',null,'Limits for each day of the week'),h('div',{class:'mute'},'Give some days a different amount: more on Sunday, less on school nights. "Usual" keeps the normal limit that day; "No limit" means no limit at all that day.'));
 const whole=dayMinutes(st.dayLimits);
 card.append(h('div',{style:'font-weight:500;margin-top:12px'},'The whole phone'),
  h('div',{class:'mute small'},'Usual: '+(st.dailyLimit?fmtMin(st.dailyLimit)+' a day':'no daily limit')+(st.weekendLimit?', '+fmtMin(st.weekendLimit)+' on the chosen days':'')+'.'),whole,
  h('div',{class:'row',style:'margin-top:8px'},btn('Save','tonal',function(){st.dayLimits=whole.get();save(st.dayLimits?'Saved: '+dayMinutesText(st.dayLimits)+'.':'Every day has the usual limit again.')})));
 card.append(h('div',{style:'font-weight:500;margin-top:16px'},'Single apps'));
 const sel=h('select',{style:'flex:1;min-width:170px'}),holder=h('div');
 const open=function(p){sel.value=p;holder.textContent='';if(!p)return;const ed=dayMinutes(adl[p]);
  holder.append(h('div',{class:'mute small',style:'margin-top:8px'},'Usual for '+labelOf(p)+': '+(st.appLimits[p]?fmtMin(st.appLimits[p])+' a day':'no limit')+'.'),ed,
   h('div',{class:'row',style:'margin-top:8px'},btn('Save','tonal',function(){const v=ed.get();if(v)adl[p]=v;else delete adl[p];save(labelOf(p)+(v?': '+dayMinutesText(v)+'.':': the usual limit every day.'))})))};
 for(const p of Object.keys(adl))card.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},labelOf(p)),h('div',{class:'mute small'},dayMinutesText(adl[p]))),
  btn('Change','outline',function(){open(p)}),btn('Remove','outline',function(){delete adl[p];save(labelOf(p)+': the usual limit every day.')})));
 sel.append(new Option('Choose an app…',''));
 for(const a of (dv.packages||[]).filter(function(x){return x.p!==SELF_PACKAGE&&(!x.s||st.appLimits[x.p]||adl[x.p])}).sort(function(x,y){return (x.l||x.p).localeCompare(y.l||y.p)}))sel.append(new Option(a.l||a.p,a.p));
 sel.onchange=function(){open(sel.value)};
 card.append(h('div',{class:'row',style:'margin-top:8px'},sel),holder);
 m.append(card)}

/** Time → one daily limit for several phones of the same child. */
function shareOf(d){return ((state&&state.shares)||[]).find(function(s){return s.phones.indexOf(d.id)>=0})}
/** {used, limit, text}: what the phones used together today. */
function shareToday(s){
 const w=new Date().getDay(),limit=s.days&&s.days[w]!=null?s.days[w]:s.minutes,list=devices.filter(function(x){return s.phones.indexOf(x.id)>=0}).map(function(x){return {n:x.name,m:(todayUse(x)||{}).total||0}});
 const used=list.reduce(function(n,x){return n+x.m},0);
 return {used:used,limit:limit,text:fmtMin(used)+(limit?' of '+fmtMin(limit):', no limit today'),each:list.map(function(x){return x.n+' '+fmtMin(x.m)}).join(' · ')}}
function renderPhoneShare(m,dv){
 if(dv.isWindows||dv.isBrowser||state.session&&state.session.phone)return;
 const now=shareOf(dv),card=h('div',{class:'card'},h('h2',null,'One limit for several phones'),h('div',{class:'mute'},'The minutes count together. When they are used up, all of them lock.'));
 const rest=devices.filter(function(x){return x.id!==dv.id&&(!oldPhone(x)||now&&now.phones.indexOf(x.id)>=0)});
 if(!rest.length){card.append(h('div',{class:'mute small',style:'margin-top:10px'},'This needs a second phone or tablet here.'));m.append(card);return}
 if(now){const t=shareToday(now);card.append(h('div',{style:'margin-top:12px;font-weight:500'},'Today: '+t.text),t.limit?h('div',{class:'meter'},h('i',{style:'width:'+Math.min(100,Math.round(100*t.used/t.limit))+'%'})):h('span'),h('div',{class:'mute small',style:'margin-top:6px'},t.each))}
 const save=async function(list,msg){const r=await call('PUT','/api/time-shares',{list:list});state.shares=r.shares;snack(msg);render()};
 const picked=new Set(now?now.phones:[]);let minutes=now?now.minutes:120;
 card.append(h('h3',null,dv.name+' shares its time with'));
 const grid=h('div',{class:'ckgrid'});
 for(const x of rest){const other=shareOf(x),busy=other&&other!==now,cb=h('input',{type:'checkbox'});cb.checked=picked.has(x.id);cb.disabled=!!busy;cb.onchange=function(){if(cb.checked)picked.add(x.id);else picked.delete(x.id)};
  grid.append(h('label',null,cb,h('span',null,x.name,busy?h('span',{class:'mute small'},' (shares with another)'):null)))}
 card.append(grid);
 const dm=dayMinutes(now&&now.days);
 card.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Together, each day'),h('div',{class:'mute small'},'A phone’s own limit still counts too.')),
   timeSelect([[30,'30 minutes'],[60,'1 hour'],[90,'1.5 hours'],[120,'2 hours'],[180,'3 hours'],[240,'4 hours'],[300,'5 hours']],minutes,function(v){minutes=v},1440)),
  h('details',{class:'more',style:'margin-top:8px'},h('summary',null,'Different on some days'+(now&&now.days?': '+dayMinutesText(now.days):'')),dm));
 card.append(h('div',{class:'row',style:'margin-top:14px'},btn(now?'Save':'Share the time','',async function(){
   const phones=[dv.id].concat([...picked].filter(function(x){return x!==dv.id}));if(phones.length<2){snack('Tick at least one other phone.',1);return}
   const days=dm.get(),w=new Date().getDay(),limit=days&&days[w]!=null?days[w]:minutes,used=devices.filter(function(x){return phones.indexOf(x.id)>=0}).reduce(function(n,x){return n+((todayUse(x)||{}).total||0)},0);
   if(limit&&used>=limit&&!confirm('Together they were already used '+fmtMin(used)+' today, so they lock right away until midnight. Go on?'))return;
   await save((state.shares||[]).filter(function(s){return s!==now}).concat([{id:now?now.id:'',phones:phones,minutes:minutes,days:days}]),fmtMin(minutes)+' a day together. The phones pick it up '+pickup()+'.')}),
  now?btn('Stop sharing','outline',function(){return save((state.shares||[]).filter(function(s){return s!==now}),'Each phone counts for itself again.')}):null));
 card.append(h('div',{class:'mute small',style:'margin-top:10px'},'The phones hear about each other when they check in, so used at the same time they can run a few minutes over.'));
 m.append(card)}
/** Time → apps that share one allowance: "all games together 1 hour a day". */
function renderSharedTime(m,dv){
 if(dv.isWindows||dv.isBrowser)return;
 const c=dv.config,st=c.screenTime=c.screenTime||{dailyLimit:0,bedtime:null,appLimits:{},exempt:[]};
 const list=(st.groups||[]).map(function(g){return Object.assign({},g)});
 const save=async function(next,msg){st.groups=next;try{await saveConfigFor(dv,msg)}catch(e){snack(e.message,1)}render()};
 const pkgs=(dv.packages||[]).filter(function(x){return x.p!==SELF_PACKAGE}).sort(function(x,y){return (x.l||x.p).localeCompare(y.l||y.p)});
 const labelOf=function(p){const a=pkgs.find(function(x){return x.p===p});return a?(a.l||p):p};
 const usage=dv.usage||{},dk=Object.keys(usage).sort().reverse(),today=dk.length?usage[dk[0]]:null;
 const usedOf=function(apps){if(!today||!today.apps)return null;let t=0;for(const a of today.apps)if(apps.includes(a.p))t+=a.m||0;return t};
 const minSel=function(v,onpick){const s=h('select');for(const o of DAY_MIN_CHOICES)s.append(new Option(o[1]+' a day',String(o[0])));
  if(v&&!DAY_MIN_CHOICES.some(function(o){return o[0]===v}))s.append(new Option(fmtMin(v)+' a day',String(v)));s.value=String(v||60);if(onpick)s.onchange=function(){onpick(parseInt(s.value,10))};return s};
 const appSel=function(skip){const s=h('select',{style:'flex:1;min-width:170px'});s.append(new Option('Choose an app…',''));for(const a of pkgs.filter(function(x){return !skip.includes(x.p)&&!x.s}))s.append(new Option(a.l||a.p,a.p));return s};
 const card=h('div',{class:'card'},h('h2',null,'Shared time for app groups'),h('div',{class:'mute'},'For example all games together, 1 hour a day. When it is used up they all close until midnight.'));
 list.forEach(function(g,i){
  const set=function(patch,msg){const n=list.slice();n[i]=Object.assign({},g,patch);save(n,msg)};
  const box=h('div',{style:'border-top:1px solid var(--outline-variant);margin-top:14px;padding-top:12px'});
  const name=h('input',{type:'text',value:g.name,maxlength:'40',style:'flex:1;min-width:140px;font-weight:600'});
  name.onchange=function(){const v=name.value.trim()||g.name;set({name:v},'Renamed to '+v+'.')};
  box.append(h('div',{class:'row',style:'align-items:center;flex-wrap:wrap'},name,minSel(g.minutes,function(v){set({minutes:v},g.name+': '+fmtMin(v)+' a day together.')}),
   btn('Delete','outline',function(){if(!confirm('Delete the group "'+g.name+'"? Its apps keep their own limits.'))return;save(list.filter(function(x,j){return j!==i}),g.name+' deleted.')})));
  const dayLim=g.days&&g.days[new Date().getDay()]!=null?g.days[new Date().getDay()]:g.minutes,used=usedOf(g.apps);
  if(used!=null&&dayLim)box.append(h('div',{class:'mute small',style:'margin-top:6px'},'Used today: '+fmtMin(used)+' of '+fmtMin(dayLim)+(used>=dayLim?'. Closed until midnight.':'')),
   h('div',{class:'meter'},h('i',{style:'width:'+Math.min(100,Math.round(100*used/dayLim))+'%'})));
  const chips=h('div',{style:'display:flex;flex-wrap:wrap;gap:6px;margin-top:8px'});
  for(const p of g.apps)chips.append(h('span',{class:'chip'},labelOf(p),h('button',{type:'button',class:'x',title:'Take it out of the group',onclick:function(){
   if(g.apps.length<2){snack('A group needs at least one app. Delete the group instead.',1);return}set({apps:g.apps.filter(function(x){return x!==p})},labelOf(p)+' is out of '+g.name+'.')}},'×')));
  const pick=appSel(g.apps);
  box.append(chips,h('div',{class:'row',style:'margin-top:6px'},pick,btn('Add to group','tonal',function(){if(!pick.value){snack('Choose an app first.',1);return}set({apps:g.apps.concat([pick.value])},labelOf(pick.value)+' now shares '+g.name+'\'s time.')})));
  const dm=dayMinutes(g.days);
  box.append(h('details',{class:'more',style:'margin-top:8px'},h('summary',null,'Different on some days'+(g.days?': '+dayMinutesText(g.days):'')),dm,
   h('div',{class:'row',style:'margin-top:8px'},btn('Save','tonal',function(){const v=dm.get();set({days:v},v?g.name+': '+dayMinutesText(v)+'.':g.name+': the same every day.')}))));
  card.append(box)});
 if(list.length<20){
  const add=h('div',{class:'row',style:'margin-top:14px;flex-wrap:wrap;gap:6px'},h('span',{class:'mute small'},'Add:'));
  for(const [k,label] of [['games','Games'],['social','Social media'],['messaging','Messaging'],['video','Videos']])add.append(btn('+ '+label,'outline',function(){
   const apps=pkgs.filter(function(x){return GROUP_PRESETS[k].includes(x.p)}).map(function(x){return x.p});
   if(!apps.length){snack('None of the usual '+label.toLowerCase()+' apps is on this phone. Use "+ Your own" and choose them.',1);return}
   save(list.concat([{name:label,apps:apps,minutes:60,days:null}]),label+': '+apps.length+' app'+(apps.length===1?'':'s')+' share 1 hour a day. Change it below.')}));
  const own=h('div',{style:'display:none;margin-top:10px'});
  add.append(btn('+ Your own','outline',function(){own.style.display=own.style.display==='none'?'':'none'}));
  const gname=h('input',{type:'text',maxlength:'40',placeholder:'Name, for example Games',style:'flex:1;min-width:140px'}),gmin=minSel(60),gapp=appSel([]);
  own.append(h('div',{class:'row',style:'flex-wrap:wrap'},gname,gmin),h('div',{class:'row',style:'margin-top:6px;flex-wrap:wrap'},gapp,btn('Make the group','',function(){
   if(!gapp.value){snack('Choose the first app. You can add more after.',1);return}const nm=gname.value.trim()||'Group '+(list.length+1);
   save(list.concat([{name:nm,apps:[gapp.value],minutes:parseInt(gmin.value,10),days:null}]),nm+' made. Add more apps to it below.')})));
  card.append(add,own)}
 m.append(card)}

/** Websites → hours for single sites: open only at set hours, or closed at set hours. */
function renderSiteSchedules(m,dv){
 if(dv.isWindows||dv.isBrowser)return;
 const c=dv.config,list=(c.siteSchedules||[]).slice();
 const save=async function(next,msg){c.siteSchedules=next;try{await saveConfigFor(dv,msg)}catch(e){snack(e.message,1)}render()};
 const card=h('div',{class:'card'},h('h2',null,'Website hours ('+list.length+')'),h('div',{class:'mute'},'A site that opens only at set hours, or one that closes at set hours. It works in every browser and with no internet. Past midnight is fine: 22:00 to 06:00.'));
 list.forEach(function(s,i){card.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500;word-break:break-all'},s.host),h('div',{class:'mute small'},(s.mode==='never'?'Closed ':'Open only ')+hoursText(s))),
  btn('Remove','outline',function(){save(list.filter(function(x,j){return j!==i}),s.host+': no set hours now.')})))});
 if(list.length<40){
  const host=h('input',{type:'text',placeholder:'youtube.com',style:'flex:2;min-width:160px'});
  const mode=h('select',{style:'flex:1;min-width:170px'});mode.append(new Option('Open only at these hours','only'),new Option('Closed at these hours','never'));
  const days=dayPicker([0,1,2,3,4,5,6]),from=h('input',{type:'time',value:'16:00'}),to=h('input',{type:'time',value:'18:00'});
  mode.onchange=function(){if(mode.value==='never'&&from.value==='16:00'&&to.value==='18:00'){from.value='08:00';to.value='15:00'}};
  card.append(h('div',{style:'margin-top:14px;font-weight:500'},'Add hours for a site'),h('div',{class:'row',style:'margin-top:6px;flex-wrap:wrap'},host,mode),h('div',{style:'margin-top:6px'},days),
   h('div',{class:'row',style:'margin-top:6px;align-items:center;flex-wrap:wrap'},h('span',{class:'mute'},'From'),from,h('span',{class:'mute'},'to'),to,
    btn('Add','',function(){
     const hv=(hostOfUrl(host.value.trim())||'').toLowerCase(),d=days.get();
     if(!hv||hv.indexOf('.')<0||hv.indexOf(' ')>=0){snack('Type a site, like youtube.com.',1);return}
     if(!d.length){snack('Pick at least one day.',1);return}
     if(!from.value||!to.value||from.value===to.value){snack('Pick two different times.',1);return}
     const e={host:hv,mode:mode.value,days:d,from:from.value,to:to.value};
     save(list.concat([e]),hv+(e.mode==='never'?' is closed ':' opens only ')+hoursText(e)+'. The phone follows it '+pickup()+'.')})))}
 m.append(card)}

/** Time → earn screen time: chores the child can say they did on the phone; you approve and they get the minutes. */
function renderChores(m,dv){
 if(dv.isWindows||dv.isBrowser)return;
 const c=dv.config,list=(c.chores||[]).map(function(x){return Object.assign({},x)});
 const save=async function(next,msg){c.chores=next;try{await saveConfigFor(dv,msg)}catch(e){snack(e.message,1)}render()};
 const mins=[[10,'10 min'],[15,'15 min'],[20,'20 min'],[30,'30 min'],[45,'45 min'],[60,'1 hour'],[90,'1.5 hours'],[120,'2 hours']];
 const minSel=function(v,on){const s=h('select');for(const o of mins)s.append(new Option(o[1],String(o[0])));if(v&&!mins.some(function(o){return o[0]===v}))s.append(new Option(fmtMin(v),String(v)));s.value=String(v||30);if(on)s.onchange=function(){on(parseInt(s.value,10))};return s};
 const newId=function(){return 'c'+Date.now().toString(36).slice(-8)};
 const card=h('div',{class:'card'},h('h2',null,'Earn extra time ('+list.length+')'),h('div',{class:'mute'},'Chores worth some minutes. They tap “I did a chore” on the phone, it comes here as a request, and one tap gives the time.'));
 list.forEach(function(ch,i){
  const name=h('input',{type:'text',value:ch.name,maxlength:'40',style:'flex:1;min-width:140px'});
  name.onchange=function(){const n=list.slice();n[i]=Object.assign({},ch,{name:name.value.trim()||ch.name});save(n,'Saved.')};
  card.append(h('div',{class:'row',style:'margin-top:10px;align-items:center;flex-wrap:wrap'},name,minSel(ch.minutes,function(v){const n=list.slice();n[i]=Object.assign({},ch,{minutes:v});save(n,ch.name+': '+fmtMin(v)+'.')}),
   btn('Delete','outline',function(){save(list.filter(function(x,j){return j!==i}),ch.name+' deleted.')})))});
 if(list.length<30){
  const add=h('div',{class:'row',style:'margin-top:14px;flex-wrap:wrap;gap:6px'},h('span',{class:'mute small'},'Add:'));
  for(const p of [['Cleaned my room',30],['Homework done',30],['Read a book',30],['Helped with the dishes',15]])
   if(!list.some(function(x){return x.name===p[0]}))add.append(btn('+ '+p[0],'outline',function(){save(list.concat([{id:newId(),name:p[0],minutes:p[1]}]),p[0]+' added: '+fmtMin(p[1])+'.')}));
  const own=h('input',{type:'text',maxlength:'40',placeholder:'Your own, for example Walked the dog',style:'flex:1;min-width:160px'}),om=minSel(30);
  card.append(add,h('div',{class:'row',style:'margin-top:8px;flex-wrap:wrap'},own,om,btn('Add','tonal',function(){if(!own.value.trim()){snack('Type the chore first.',1);return}
   save(list.concat([{id:newId(),name:own.value.trim(),minutes:parseInt(om.value,10)}]),own.value.trim()+' added.')})))}
 m.append(card)}

/** The sites blocked inside one app: chips with ×, and a box to add one. Used on the app's page and on the Websites page (one list, appSiteBlocks). */
function appSitesEditor(dv,pkg,name,save){
 const c=dv.config,box=h('div');
 const list=((c.appSiteBlocks||{})[pkg]||[]).slice();
 const put=function(next,msg){const m=Object.assign({},c.appSiteBlocks||{});if(next.length)m[pkg]=next;else delete m[pkg];c.appSiteBlocks=m;save(msg)};
 const chips=h('div',{style:'display:flex;flex-wrap:wrap;gap:6px;margin-top:6px'});
 for(const s of list)chips.append(h('span',{class:'chip bad'},s,h('button',{type:'button',class:'x',title:'Open it in '+name+' again',onclick:function(){put(list.filter(function(x){return x!==s}),s+' opens in '+name+' again.')}},'×')));
 if(!list.length)chips.append(h('span',{class:'mute small'},'None.'));
 const inp=h('input',{type:'text',placeholder:'youtube.com',style:'flex:1;min-width:150px'});
 const add=function(){const v=(hostOfUrl(inp.value.trim())||'').toLowerCase();
  if(!v||v.indexOf('.')<0||v.indexOf(' ')>=0){snack('Type a site, like youtube.com.',1);return}
  if(list.includes(v)){snack(v+' is already blocked in '+name+'.',1);return}
  put(list.concat([v]),v+' is blocked in '+name+'. The phone follows it '+pickup()+'.')};
 inp.onkeydown=function(e){if(e.key==='Enter')add()};
 box.append(chips,h('div',{class:'row',style:'margin-top:6px'},inp,btn('Block in this app','tonal',add)));
 return box}

/** Websites → every site blocked inside a single app, in one place (the same lists as on each app's page). */
function renderAppSiteBlocks(m,dv){
 if(dv.isWindows||dv.isBrowser)return;
 const c=dv.config,save=async function(msg){try{await saveConfigFor(dv,msg)}catch(e){snack(e.message,1)}render()};
 const map=c.appSiteBlocks||{},pkgs=Object.keys(map);
 const labelOf=function(p){const a=modeApps(dv).find(function(x){return x.p===p});return a?(a.l||p):p};
 const card=h('div',{class:'card'},h('h2',null,'Sites blocked in single apps ('+pkgs.length+')'),h('div',{class:'mute'},'For example youtube.com inside Instagram, while YouTube itself still works.'));
 for(const p of pkgs){
  const open=btn('App settings','outline',function(){appSel=p;goTo('apps');scrollToAppDetail()});
  card.append(h('div',{style:'border-top:1px solid var(--outline-variant);margin-top:12px;padding-top:10px'},h('div',{class:'row',style:'align-items:center'},h('div',{class:'grow',style:'font-weight:500'},labelOf(p)),open),appSitesEditor(dv,p,labelOf(p),save)))}
 const pick=h('select',{style:'flex:1;min-width:160px'});pick.append(new Option('Choose an app…',''));
 for(const a of (dv.packages||[]).filter(function(x){return x.p!==SELF_PACKAGE&&!map[x.p]&&!x.prot}).sort(function(x,y){return (x.l||x.p).localeCompare(y.l||y.p)}))pick.append(new Option(a.l||a.p,a.p));
 const site=h('input',{type:'text',placeholder:'youtube.com',style:'flex:1;min-width:140px'});
 card.append(h('div',{style:'margin-top:14px;font-weight:500'},'Block a site in one app'),h('div',{class:'row',style:'margin-top:6px;flex-wrap:wrap'},pick,site,btn('Block','',function(){
  const v=(hostOfUrl(site.value.trim())||'').toLowerCase();
  if(!pick.value){snack('Choose the app first.',1);return}
  if(!v||v.indexOf('.')<0||v.indexOf(' ')>=0){snack('Type a site, like youtube.com.',1);return}
  const m2=Object.assign({},map);m2[pick.value]=(m2[pick.value]||[]).concat([v]);c.appSiteBlocks=m2;save(v+' is blocked in '+labelOf(pick.value)+'.')})));
 m.append(card)}

/** Pictures on web pages: what goes away completely. Each choice also removes what the ones before it do (the phone decides, PictureKind.java). */
const PICTURE_CHOICES=[['off','Show all pictures',''],['nudity','Remove nudity','Pictures that may show nudity.'],['swim','Nudity and swimwear','Underwear and no shirt too.'],['short','Nudity, swimwear and short clothing','Shorts, short skirts and bare shoulders. Some pictures that are fine go with them.'],['women','Any picture with a woman','Swimwear too. Pictures of men stay when their faces are clear; when the phone can’t tell, the picture goes.'],['people','Any picture with a person','Food, places and things stay.'],['none','No pictures at all','Pages load with text only.']];
const pictureChoice=function(c){return c.blockImages?'none':(c.pictureGuard||'off')==='off'?'off':(c.pictureRemove||'nudity')};
const setPictureChoice=function(c,v){c.blockImages=v==='none';if(v==='none')return;if(v==='off'){c.pictureGuard='off';return}c.pictureRemove=v;if((c.pictureGuard||'off')==='off')c.pictureGuard='nudity'};
/** "Cover skin in the pictures that stay" is its own switch: it can go with any choice. */
/** What is covered in the pictures that stay. */
const COVER_CHOICES=[['off','Nothing',''],['skin','Skin','One smooth grey shape over faces, arms and legs.'],['whole','The whole person','Hair and clothes too: only the outline is left.']];
const COVER_WHO=[['all','Everyone'],['women','Women only'],['men','Men only']];
const coverChoice=function(c){return c.pictureGuard!=='skin'?'off':c.coverWhole?'whole':'skin'};
const setCoverChoice=function(c,v){setCoverSkin(c,v!=='off');c.coverWhole=v==='whole'};
const setCoverSkin=function(c,on){if(on&&(c.pictureGuard||'off')==='off')c.pictureRemove='nudity';c.pictureGuard=on?'skin':'nudity'};

/** Pictures → how strict the check is, for the whole phone and for single browsers. */
const PICTURE_LEVEL_CHOICES=[['strict','Strict','Hides more, and also some pictures that are fine.'],['normal','Normal','The usual balance.'],['light','Light','Hides only what is clearly nudity. Fewer mistakes, but more gets through.']];
const PICTURE_LEVEL_APPS=[['com.familymdm.browser','Our Browser and YouTube'],['com.android.chrome','Chrome'],['com.sec.android.app.sbrowser','Samsung Internet'],['com.microsoft.emmx','Edge']];
function renderPictureLevel(m,dv){
 if(dv.isWindows||dv.isBrowser)return;
 const c=dv.config,lv=c.pictureLevel||'normal',per=Object.assign({},c.pictureLevelApps||{});
 const save=async function(msg){try{await saveConfigFor(dv,msg)}catch(e){snack(e.message,1)}render()};
 const word=function(v){const o=PICTURE_LEVEL_CHOICES.find(function(x){return x[0]===v});return o?o[1]:'Normal'};
 const card=h('div',{class:'card'},h('h2',null,'How sure the nudity check has to be'),h('div',{class:'mute'},'How sure the phone has to be before it hides a picture.'+(c.blockImages||(c.pictureGuard||'off')==='off'?' It counts once pictures that may show nudity are hidden (above).':'')));
 card.append(choiceList(PICTURE_LEVEL_CHOICES,lv,function(v){c.pictureLevel=v;save('Picture check: '+word(v)+'. From the next check-in.')}));
 const installed=new Set((dv.packages||[]).map(function(x){return x.p}));
 const rows=PICTURE_LEVEL_APPS.filter(function(a){return a[0]==='com.familymdm.browser'||installed.has(a[0])});
 card.append(h('div',{style:'font-weight:500;margin-top:14px'},'A different level for one browser'));
 for(const a of rows){
  const s=h('select');s.append(new Option('Same as above ('+word(lv)+')',''));for(const o of PICTURE_LEVEL_CHOICES)s.append(new Option(o[1],o[0]));s.value=per[a[0]]||'';
  s.onchange=function(){if(s.value)per[a[0]]=s.value;else delete per[a[0]];c.pictureLevelApps=per;save(a[1]+': '+(s.value?word(s.value):'the same as everywhere')+'.')};
  card.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},a[1])),s))}
 card.append(h('div',{class:'mute small',style:'margin-top:8px'},'Photo alerts use the level above. A picture of the screen that may show nudity is never sent to you, whatever the level.'));
 m.append(card)}

/** Internet → daily data limit per app. */
function renderDataLimits(m,dv){
 if(dv.isWindows||dv.isBrowser)return;
 const c=dv.config,lim=c.dataLimits||{},save=async function(msg){try{await saveConfigFor(dv,msg)}catch(e){snack(e.message,1)}render()};
 const labelOf=function(p){const a=modeApps(dv).find(function(x){return x.p===p});return a?(a.l||p):p};
 const amount=function(mb){return mb>=1024?(Math.round(mb/102.4)/10)+' GB':mb+' MB'};
 const card=h('div',{class:'card'},h('h2',null,'Daily data limit per app'),h('div',{class:'mute'},'When an app has used its amount it has no internet until midnight. Video uses about 1 GB an hour.'));
 for(const p of Object.keys(lim))card.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},labelOf(p)),h('div',{class:'mute small'},amount(lim[p])+' a day')),
  btn('Remove','outline',function(){const n=Object.assign({},lim);delete n[p];c.dataLimits=n;save(labelOf(p)+': no data limit.')})));
 const pick=h('select',{style:'flex:2;min-width:160px'});pick.append(new Option('Choose an app…',''));
 for(const a of (dv.packages||[]).filter(function(x){return x.p!==SELF_PACKAGE&&!lim[x.p]}).sort(function(x,y){return (x.l||x.p).localeCompare(y.l||y.p)}))pick.append(new Option(a.l||a.p,a.p));
 const mb=h('select',{style:'flex:1;min-width:110px'});for(const v of [100,250,500,1024,2048,5120])mb.append(new Option(amount(v)+' a day',String(v)));mb.value='500';
 card.append(h('div',{class:'row',style:'margin-top:10px;flex-wrap:wrap'},pick,mb,btn('Add limit','',function(){if(!pick.value){snack('Choose an app first.',1);return}
  c.dataLimits=Object.assign({},lim,{[pick.value]:Number(mb.value)});save(labelOf(pick.value)+': '+amount(Number(mb.value))+' a day.')})));
 m.append(card)}

/** Browser → the "not allowed" page: your own words and colour, with a live preview. */
function renderBlockPageLook(m,dv){
 if(dv.isWindows)return;
 const c=dv.config,save=async function(msg){try{await saveConfigFor(dv,msg)}catch(e){snack(e.message,1)}render()};
 let color=c.blockPageColor||BLOCK_PAGE_COLORS[0];
 const msg=h('input',{type:'text',maxlength:'200',placeholder:'Contact your administrator if you have any questions.',style:'width:100%;margin-top:10px'});msg.value=c.blockPageMessage||'';
 const pv=h('div',{class:'bp-preview'}),badge=h('div',{class:'bp-badge'},svgIcon('shield','#fff')),pmsg=h('p',null);
 pv.append(badge,h('div',{class:'bp-title'},'This site is not allowed'),pmsg);
 const paint=function(){badge.style.background=color;pmsg.textContent=msg.value.trim()||'Contact your administrator if you have any questions.'};msg.oninput=paint;
 const sw2=h('div',{class:'swatches'});
 for(const col of BLOCK_PAGE_COLORS){const b=h('button',{type:'button',class:col===color?'on':'',title:col,style:'background:'+col});b.onclick=function(){color=col;for(const x of sw2.children)x.className='';b.className='on';paint()};sw2.append(b)}
 paint();
 m.append(h('div',{class:'card'},h('h2',null,'Your "not allowed" page'),h('div',{class:'mute'},'What the phone shows when a site is closed: in the Browser, in YouTube and in Chrome. Say it your way.'),
  msg,sw2,pv,h('div',{class:'row',style:'margin-top:10px'},btn('Save','',function(){c.blockPageMessage=msg.value.trim();c.blockPageColor=color;save('Saved. The phone shows it from the next check-in.')}),
   (c.blockPageMessage||c.blockPageColor)?btn('Back to the usual','outline',function(){c.blockPageMessage='';c.blockPageColor='';save('The usual page again.')}):null)))}

/** Phone settings → Screen and sound: black and white screen, volume limit, never silent, lock screen message. */
function renderScreenSound(m,dv){
 if(dv.isWindows||dv.isBrowser)return;
 const c=dv.config,save=async function(msg){try{await saveConfigFor(dv,msg)}catch(e){snack(e.message,1)}render()};
 // Black and white.
 const g=c.grayscale||{mode:'off'};
 const gc=h('div',{class:'card'},h('h2',null,'Black and white screen'),h('div',{class:'mute'},'A grey screen makes games, videos and feeds much less tempting, while the phone works as usual. Many parents use it at night.'));
 const seg=h('div',{class:'choice'});
 const editor=h('div',{style:'margin-top:10px'});
 const showHours=function(){const hs=g.mode==='hours'?g:{days:[0,1,2,3,4,5,6],from:'21:00',to:'07:00'};
  const dp=dayPicker(hs.days),from=h('input',{type:'time',value:hs.from}),to=h('input',{type:'time',value:hs.to});
  editor.textContent='';editor.append(h('div',{class:'mute small'},'Black and white on these days, from the first time to the second (past midnight is fine: 21:00 to 07:00).'),dp,
   h('div',{class:'row',style:'margin-top:8px'},h('span',null,'From'),from,h('span',null,'to'),to,btn('Save','',function(){const d=dp.get();if(!d.length||!from.value||!to.value||from.value===to.value){snack('Pick days and two different times.',1);return}
    c.grayscale={mode:'hours',days:d,from:from.value,to:to.value};save('Black and white '+hoursText(c.grayscale)+'.')})))};
 for(const [v,l] of [['off','Off'],['always','Always'],['hours','At set hours']]){const b=h('button',{type:'button',class:g.mode===v?'on':''},l);
  b.onclick=function(){if(v==='hours'){for(const x of seg.children)x.className='';b.className='on';showHours();return}c.grayscale={mode:v};save(v==='off'?'Colours are back.':'The screen is black and white from the next check-in.')};seg.append(b)}
 gc.append(seg,editor);if(g.mode==='hours'){gc.append(h('div',{class:'mute small',style:'margin-top:6px'},'Now: '+hoursText(g)+'.'));showHours()}
 m.append(gc);
 // Sound.
 const sc=h('div',{class:'card'},h('h2',null,'Sound'));
 const vol=h('select');for(const [v,l] of [[0,'No limit'],[30,'Quiet (30%)'],[50,'Half (50%)'],[70,'70%'],[85,'85%']])vol.append(new Option(l,String(v)));vol.value=String(c.maxVolume||0);
 if(!['0','30','50','70','85'].includes(vol.value)){vol.append(new Option(c.maxVolume+'%',String(c.maxVolume)));vol.value=String(c.maxVolume)}
 vol.onchange=function(){c.maxVolume=Number(vol.value);save(c.maxVolume?'Music and videos never go louder than '+c.maxVolume+'%.':'No volume limit.')};
 sc.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Volume limit'),h('div',{class:'mute small'},'The loudest music, videos and games may go, in headphones too (protects hearing). Turned straight back down if it goes higher.')),vol),
  h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Never silent'),h('div',{class:'mute small'},'The ringer cannot be put on silent or vibrate, and never goes below a third of its volume, so your calls always ring.')),
   sw(!!c.neverSilent,function(on){c.neverSilent=on;save(on?'The phone always rings.':'The ringer can be silenced again.')})));
 m.append(sc);
 // Lock screen message.
 const lc=h('div',{class:'card'},h('h2',null,'Lock screen message'),h('div',{class:'mute'},'Shown on the lock screen, even when the phone is locked. For example: "If found, please call 555-123-4567".'));
 const inp=h('input',{type:'text',maxlength:'140',placeholder:'If found, please call …',style:'flex:1;min-width:200px'});inp.value=c.lockScreenMessage||'';
 lc.append(h('div',{class:'row',style:'margin-top:10px'},inp,btn('Save','',function(){c.lockScreenMessage=inp.value.trim();save(c.lockScreenMessage?'The lock screen shows it from the next check-in.':'Lock screen message removed.')}),
  c.lockScreenMessage?btn('Remove','outline',function(){c.lockScreenMessage='';save('Lock screen message removed.')}):null));
 m.append(lc)}

/** Day buttons (S M T W T F S) that toggle; .get() gives the chosen days (0 = Sunday). */
function dayPicker(days){
 const box=h('div',{class:'days'});const on=new Set(days||[]);
 ['S','M','T','W','T','F','S'].forEach(function(n,i){const b=h('button',{type:'button',class:on.has(i)?'on':'',title:DAY_NAMES[i]},n);b.onclick=function(){if(on.has(i))on.delete(i);else on.add(i);b.className=on.has(i)?'on':''};box.append(b)});
 box.get=function(){return [...on].sort()};return box}
/** "Mon–Fri 8:00–20:00": a schedule in a few words. */
function hoursText(s){if(!s||!s.days)return '';const d=s.days.slice().sort().join(',');
 const days=d==='1,2,3,4,5'?'Mon–Fri':d==='0,1,2,3,4,5,6'?'Every day':d==='0,6'?'Weekends':s.days.slice().sort().map(function(i){return DAY_NAMES[i]}).join(' ');
 return days+' '+s.from+'–'+s.to}

const ANDROID_AUTO='com.google.android.projection.gearhead';
/** The switch on every app's page. On: the app goes around the filter (Android calls that split tunneling), the rest of the phone stays in it. */
function splitRow(dv,a,save){
 const c=dv.config,name=a.l||a.p,on=a.sys&&a.p!==ANDROID_AUTO?(c.filterSkipApps||[]).indexOf(a.p)>=0:!appFiltered(c,a.p),browser=isBrowserPkg(a.p)||a.kind==='browsers',held=(c.networkBlocklist||{})[a.p]||(c.appInternet||{})[a.p];
 return simpleSwitch('Split tunneling',a.p===ANDROID_AUTO?'On: it reaches the car without the filter in between. Off: it may say “Turn off VPN”.':held?'Waits: this app has an internet rule of its own, and that needs the filter.':browser?'On: this browser is NOT filtered. Keep it off.':'On: this app goes around the filter. Off: the filter checks it.',on,function(v){
  if(v&&browser&&!confirm('Split tunneling lets '+name+' open every website, also the bad ones. Turn it on anyway?')){render();return}
  const s=new Set(c.filterSkipApps||[]),f=new Set(c.filterOnlyApps||[]);s.delete(a.p);f.delete(a.p);if(v)s.add(a.p);else f.add(a.p);
  c.filterSkipApps=[...s];c.filterOnlyApps=[...f];save(name+(v?': split tunneling is on. It goes around the filter.':': split tunneling is off. The filter checks it.'))})}
/** Internet for each app: filtered, not filtered, none (it still opens and works offline), Wi-Fi only, or only at set hours. */
function renderAppFilterModes(m,dv){
 const c=dv.config,save=async function(msg){try{await saveConfigFor(dv,msg)}catch(e){snack(e.message,1)}render()};
 const card=h('div',{class:'card'},h('h2',null,'Internet per app'),h('div',{class:'mute'},'Only the app’s internet changes. The app itself still opens.'));
 const skip=new Set(c.filterSkipApps||[]),nonet=c.networkBlocklist||{},ai=c.appInternet||{};
 const OPTS=[['normal','Filtered'],['skip','Split tunneling (not filtered)'],['nonet','No internet'],['wifi','Wi-Fi only'],['hours','Set hours…']];
 const modeOf=function(p){return nonet[p]?'nonet':ai[p]?ai[p].mode:!appFiltered(c,p)?'skip':'normal'};
 const setMode=function(p,mode,hours){const ns=new Set(c.filterSkipApps||[]),fo=new Set(c.filterOnlyApps||[]),nb=Object.assign({},c.networkBlocklist||{}),na=Object.assign({},c.appInternet||{});
  ns.delete(p);fo.delete(p);delete nb[p];delete na[p];
  if(mode==='normal')fo.add(p);else if(mode==='skip')ns.add(p);else if(mode==='nonet')nb[p]={paused:false};else if(mode==='wifi')na[p]={mode:'wifi'};else if(mode==='hours')na[p]=Object.assign({mode:'hours'},hours);
  c.filterSkipApps=[...ns];c.filterOnlyApps=[...fo];c.networkBlocklist=nb;c.appInternet=na};
 // No filter, no apps: off by default.
 card.append(simpleSwitch('Freeze apps if the filter stops','Their apps close until the filter is back. Calls, texts, Settings and apps set to Not filtered keep working.',
  !!c.freezeOnVpnDrop,function(on){c.freezeOnVpnDrop=on;save(on?'Apps freeze if the filter stops.':'Apps keep working if the filter stops.')}));
 // The default for apps with no choice of their own.
 card.append(simpleSwitch('Split tunneling for all apps','On: apps go around the filter, except browsers and YouTube. Off: every app is filtered unless you turn it on for that app.',c.appsFilterDefault!=='filter',
  function(on){c.appsFilterDefault=on?'skip':'filter';save(on?'Split tunneling is on for apps. Browsers are still filtered.':'Every app is filtered, unless you turn on split tunneling for it.')}));
 card.append(h('div',{style:'margin-top:10px;font-weight:500'},'Android Auto'),splitRow(dv,{p:ANDROID_AUTO,l:'Android Auto'},save));
 const apps=dv.packages.filter(function(p){return p.p!==SELF_PACKAGE&&!p.s}).sort(function(a,b){return (a.l||a.p).localeCompare(b.l||b.p)});
 const row=function(a){
  const cur=modeOf(a.p),s=h('select',{style:'max-width:220px'});for(const o of OPTS)s.append(new Option(o[1],o[0]));s.value=cur;
  const wrap=h('div',{class:'setting',style:'flex-wrap:wrap'});
  const name=h('div',{class:'grow'},h('div',{style:'font-weight:500'},a.l||a.p),cur==='hours'?h('div',{class:'mute small'},'Internet '+hoursText(ai[a.p])+'; offline the rest of the time'):cur==='wifi'?h('div',{class:'mute small'},'No internet on mobile data'):cur==='nonet'?h('div',{class:'mute small'},'Never goes online; still opens and works offline'):cur==='skip'?h('div',{class:'mute small'},'The site filter leaves it alone'):null);
  const editor=h('div',{style:'flex:1 1 100%;display:none;margin-top:6px'});
  const openHours=function(){const hs=ai[a.p]&&ai[a.p].mode==='hours'?ai[a.p]:{days:[1,2,3,4,5],from:'08:00',to:'20:00'};
   const dp=dayPicker(hs.days),from=h('input',{type:'time',value:hs.from}),to=h('input',{type:'time',value:hs.to});
   editor.textContent='';editor.append(h('div',{class:'mute small'},'Internet only on these days, between these times. Outside them the app still opens, offline.'),dp,
    h('div',{class:'row',style:'margin-top:8px'},h('span',null,'From'),from,h('span',null,'to'),to,btn('Save','',function(){const d=dp.get();if(!d.length){snack('Pick at least one day.',1);return}
     if(!from.value||!to.value||from.value===to.value){snack('Pick a start and an end time.',1);return}
     setMode(a.p,'hours',{days:d,from:from.value,to:to.value});save((a.l||a.p)+': internet '+hoursText({days:d,from:from.value,to:to.value})+'.')}),
     btn('Cancel','outline',function(){s.value=cur;editor.style.display='none'})));editor.style.display='block'};
  s.onchange=function(){if(s.value==='hours'){openHours();return}editor.style.display='none';setMode(a.p,s.value);
   save((a.l||a.p)+': '+({normal:'filtered as usual',skip:'not filtered',nonet:'no internet (it still works offline)',wifi:'internet on Wi-Fi only'}[s.value]||s.value)+'.')};
  wrap.append(name,s,editor);
  if(cur==='hours'){const edit=btn('Change hours','outline',openHours);edit.style.marginLeft='auto';name.append(edit)}
  return wrap};
 const usual=function(p){return c.appsFilterDefault==='filter'||isBrowserPkg(p)?'normal':'skip'};
 const changed=apps.filter(function(a){return modeOf(a.p)!==usual(a.p)});
 if(changed.length){card.append(h('div',{style:'margin-top:10px;font-weight:500'},'Set differently ('+changed.length+')'));for(const a of changed)card.append(row(a))}
 const rest=apps.filter(function(a){return !changed.includes(a)});
 if(rest.length){const more=h('details',{style:'margin-top:10px'},h('summary',{style:'cursor:pointer;font-weight:500'},(changed.length?'Every other app':'All apps')+' ('+rest.length+')'));
  const q=h('input',{type:'text',placeholder:'Find an app',style:'width:100%;margin:8px 0'});const list=h('div');
  const draw=function(){list.textContent='';for(const a of rest)if(fuzzyHit(q.value,(a.l||'')+' '+a.p.split('.').join(' ')))list.append(row(a))};q.oninput=draw;draw();
  more.append(q,list);card.append(more)}
 if(!apps.length)card.append(h('div',{class:'mute'},'The phone has not reported its apps yet.'));
 m.append(card)}

/* ---------- Apps: Gemini in Google Messages, Meta AI in WhatsApp ---------- */
function chatAiNow(c){return typeof c.blockChatAi==='boolean'?c.blockChatAi:(c.blockAppGroups||[]).indexOf('ai')>=0}
function renderChatAi(m,dv){
 if(dv.isBrowser||dv.isWindows)return;
 const c=dv.config,byKind=typeof c.blockChatAi!=='boolean'&&chatAiNow(c);
 m.append(h('div',{class:'card'},h('h2',null,'AI inside chat apps'),
  h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Close Gemini and Meta AI'),h('div',{class:'mute small'},'Gemini inside Google Messages, Meta AI inside WhatsApp. Chats with people keep working.'+(byKind?' On because AI chats are closed.':''))),
   sw(chatAiNow(c),async function(v){c.blockChatAi=v;try{await saveConfigFor(dv,v?'AI inside chat apps is closed.':'AI inside chat apps is allowed.')}catch(e){snack(e.message,1)}render()}))))}

/* ---------- Keyboard: Gboard search and GIFs ---------- */
function renderGboardBlock(m,dv){
 if(dv.isBrowser||dv.isWindows)return;
 const c=dv.config;
 m.append(h('div',{class:'card'},h('h2',null,'Keyboard'),
  h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Block search and GIFs in Gboard'),h('div',{class:'mute small'},'The search, GIF and sticker panels inside Gboard are closed as soon as they open. Normal typing is not affected.')),
   sw(c.blockGboardSearch,async function(v){c.blockGboardSearch=v;try{await saveConfigFor(dv,v?'Gboard search and GIFs are blocked.':'Gboard search and GIFs are allowed.')}catch(e){snack(e.message,1)}render()}))))}

/* ---------- Play Store control ---------- */
function renderStoreControl(m,dv){
 if(dv.isBrowser||dv.isWindows)return;
 const c=dv.config,mode=c.storeControl||'open';
 const save=async function(msg){try{await saveConfigFor(dv,msg)}catch(e){snack(e.message,1)}render()};
 m.append(h('div',{class:'card'},h('h2',null,'Play Store'),
  h('div',{class:'mute'},'Control what can be installed or bought from the Play Store.'),
  h('div',{class:'setting'},h('div',{class:'grow'},
   h('select',{value:mode,onchange:function(){c.storeControl=this.value;save({open:'Play Store: no restriction.',noPaid:'Play Store: free apps only.',noInstall:'Play Store: no installing.'}[this.value])}},
    h('option',{value:'open',selected:mode==='open'},'No restriction'),
    h('option',{value:'noPaid',selected:mode==='noPaid'},'Free apps only'),
    h('option',{value:'noInstall',selected:mode==='noInstall'},'No installing'))))))}

/* ---------- SafeSearch on Google ---------- */
function renderSafeSearch(m,dv){
 if(dv.isBrowser||dv.isWindows)return;
 const c=dv.config;
 m.append(h('div',{class:'card'},h('h2',null,'SafeSearch on Google'),
  h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Force SafeSearch'),h('div',{class:'mute small'},'Every Google search in Chrome and other browsers is redirected to include SafeSearch. The phone must have its accessibility on.')),
   sw(c.safesearch,async function(v){c.safesearch=v;try{await saveConfigFor(dv,v?'SafeSearch is forced on Google.':'SafeSearch is no longer forced.')}catch(e){snack(e.message,1)}render()}))))}

/* ---------- Apps: WhatsApp Status and Channels ---------- */
function renderWhatsApp(m,dv){
 if(dv.isBrowser)return;
 const c=dv.config,on=(dv.info||{}).accessibility;
 const save=async function(msg){try{await saveConfigFor(dv,msg)}catch(e){snack(e.message,1)}render()};
 const row=function(key,title,desc){return h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},title),h('div',{class:'mute small'},desc)),sw(c[key],function(v){c[key]=v;save(v?'Saved. Applies at the next check-in.':'Allowed again.')}))};
 const card=h('div',{class:'card'},h('h2',null,'WhatsApp'),h('div',{class:'mute'},'Chats, groups and calls keep working. A WhatsApp update can stop these until we adjust them.'),
  row('blockWaStatus','Close Status','Watching other people\'s statuses.'),row('blockWaChannels','Close Channels','Following and reading channels.'),row('waTextOnly','Text and calls only','No photos, videos or voice messages: WhatsApp\'s media servers are blocked. Test it on the phone first: send yourself a text and a photo.'));
 if((c.blockWaStatus||c.blockWaChannels)&&on===false)card.append(h('div',{class:'mute small',style:'margin-top:8px;color:var(--warn)'},'LockGuard switches its accessibility on by itself and has not managed yet on this phone. Safety → Health check → Fix now.'));
 m.append(card)}

/* ---------- Browser: web pages inside apps ---------- */
function renderInAppBrowsers(m,dv){
 if(dv.isBrowser)return;
 const c=dv.config,save=async function(msg){try{await saveConfigFor(dv,msg)}catch(e){snack(e.message,1)}render()};
 const mode=c.inAppBrowsers||'off',on=(dv.info||{}).accessibility;
 const card=h('div',{class:'card'},h('h2',null,'Web pages inside apps'),h('div',{class:'mute'},'A link in Instagram or Gmail opens inside that app. It is filtered like Chrome; this closes it altogether.'));
 const opts=[['off','Allowed','Links in apps open as usual (still filtered).'],['tabs','Close browser pages opened by apps','The page an app opens on top of itself (Chrome, Samsung Internet...). Chrome itself still works. Some apps\' "Sign in with Google" uses this page, so a sign-in may be stopped too.'],['all','Close every web page inside apps (strictest)','Also pages built into apps. Some apps show their own screens as web pages (logins, help, some whole apps): add those below so they keep working.']];
 for(const [v,l,d] of opts){const r=h('input',{type:'radio',name:'inapp'});r.checked=mode===v;r.onchange=function(){c.inAppBrowsers=v;save(v==='off'?'Links in apps open again.':'Saved. Applies at the next check-in.')};
  card.append(h('label',{class:'setting',style:'cursor:pointer'},r,h('div',{class:'grow',style:'margin-left:10px'},h('div',{style:'font-weight:500'},l),h('div',{class:'mute small'},d))))}
 if(mode!=='off'){
  if(on===false)card.append(h('div',{class:'card',style:'border-color:var(--warn);margin-top:10px'},h('div',{style:'font-weight:500'},'Not working yet'),h('div',{class:'mute small'},'LockGuard switches its accessibility on by itself and has not managed yet on this phone: Safety → Health check → Fix now. To stop it being switched off again, keep "Block changing apps in Settings" on (Locks and codes → Restrictions).')));
  else if(on===undefined)card.append(h('div',{class:'mute small',style:'margin-top:8px'},'The phone has not said yet whether this is switched on (it needs the newest LockGuard).'));
  else card.append(h('div',{class:'mute small',style:'margin-top:8px'},'Active on the phone.'));
 }
 if(mode==='all'){
  const ex=new Set(c.inAppExceptions||[]);const apps=dv.packages.filter(function(p){return p.p!==SELF_PACKAGE&&!p.s}).sort(function(a,b){return (a.l||a.p).localeCompare(b.l||b.p)});
  const box=h('details',{style:'margin-top:10px'},h('summary',{style:'cursor:pointer'},'Apps whose web pages stay allowed ('+ex.size+')'));
  for(const a of apps){const cb=h('input',{type:'checkbox'});cb.checked=ex.has(a.p);cb.onchange=function(){if(cb.checked)ex.add(a.p);else ex.delete(a.p)};box.append(h('label',{class:'row',style:'cursor:pointer;margin:4px 0'},cb,a.l||a.p))}
  box.append(h('div',{style:'margin-top:6px'},btn('Save','tonal',function(){c.inAppExceptions=[...ex];save('Saved.')})));
  card.append(box)}
 m.append(card)}

/* ---------- Browser: filter schedule ---------- */
const DAY_NAMES=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
function renderFilterSchedule(m,dv){
 if(dv.isBrowser)return;
 const c=dv.config,s=Object.assign({on:false,level:'strict',days:[0,1,2,3,4],from:'08:00',to:'15:00'},c.filterSchedule||{});
 const LV=[['off','Approved sites only'],['strict','Strict'],['moderate','Moderate']];
 const lv=h('select',null);for(const [v,l] of LV)lv.append(new Option(l,v));lv.value=s.level;
 const days=h('div',{class:'row',style:'flex-wrap:wrap;margin-top:6px'});const boxes=[];
 DAY_NAMES.forEach(function(n,i){const cb=h('input',{type:'checkbox'});cb.checked=s.days.includes(i);boxes.push(cb);days.append(h('label',{class:'row',style:'cursor:pointer;margin-right:10px'},cb,n))});
 const from=h('input',{type:'time',value:s.from}),to=h('input',{type:'time',value:s.to});
 const save=async function(on){c.filterSchedule={on:on,level:lv.value,days:boxes.map(function(b,i){return b.checked?i:-1}).filter(function(i){return i>=0}),from:from.value||'08:00',to:to.value||'15:00'};
  try{await saveConfigFor(dv,on?'Schedule saved.':'Schedule off.')}catch(e){snack(e.message,1)}render()};
 const card=h('div',{class:'card'},h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Filter schedule'),
  h('div',{class:'mute small'},'A different level at set times, for example Strict on school days from 8:00 to 15:00. Uses the '+(dv.isWindows?'computer':'phone')+'\'s own clock; a change takes effect at its next check-in (within '+(dv.isWindows?'a minute':'about 5 minutes')+'). Outside these hours the level above applies.'+(s.on?' Now on: '+(LV.find(function(x){return x[0]===s.level})||[0,''])[1]+' '+s.from+' to '+s.to+'.':''))),
  sw(s.on,function(on){save(on)})),
  // The hours only matter while it is on: switching it on shows them.
  s.on?h('div',{class:'row',style:'margin-top:8px;flex-wrap:wrap'},h('span',null,'Level'),lv,h('span',null,'from'),from,h('span',null,'to'),to):null,s.on?days:null,
  s.on?h('div',{style:'margin-top:8px'},btn('Save schedule','tonal',function(){save(true)})):null);
 m.append(card)}

/* ---------- Browser: sites visited ---------- */
let sitesDay=null,sitesQuery='',sitesBlockedOnly=false;
function renderSitesVisited(m,dv){
 const c=dv.config,hist=dv.siteHistory||{},daysList=Object.keys(hist).sort().reverse();
 m.append(h('div',{class:'card'},h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Keep a list of the sites this phone opens'),
  h('div',{class:'mute small'},(dv.isWindows?'Every website looked up on this computer, by any browser or program; background services are left out. Kept for two weeks.':'From every app, not only browsers; background services are left out. Kept for two weeks. The phone shows a key (VPN) icon while it runs.')+' The level filters (Strict, Moderate, safe search, blocked words) also fill this list when they are on.')),
  sw(c.recordSites,async function(on){c.recordSites=on;try{await saveConfigFor(dv,on?'From the next check-in the phone keeps the list.':'Switched off.')}catch(e){snack(e.message,1)}render()}))));
 if(!dv.isWindows){
  const sc=h('div',{class:'card'},h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Keep a list of searches'),
   h('div',{class:'mute small'},'What they type to search in Google, YouTube, TikTok, Instagram and browsers. The child is told this is on.')),
   sw(c.recordSearches,async function(on){c.recordSearches=on;try{await saveConfigFor(dv,on?'From the next check-in searches are kept.':'Switched off.')}catch(e){snack(e.message,1)}render()})));
  const srch=(dv.searches||[]).slice().reverse();
  if(srch.length){sc.append(h('div',{style:'margin-top:10px;font-weight:500'},'Searches ('+srch.length+')'));
   for(const x of srch.slice(0,150))sc.append(h('div',{class:'act'},h('b',null,x.q),' · '+(CHAT_NAMES[x.app]||SEARCH_NAMES[x.app]||x.app)+' · '+ago(x.at)))}
  else if(c.recordSearches)sc.append(h('div',{class:'mute small',style:'margin-top:8px'},'No searches yet.'));
  m.append(sc);
  const vc=h('div',{class:'card'},h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Keep a list of videos watched'),
   h('div',{class:'mute small'},'YouTube and TikTok: the name of each video watched for at least 10 seconds in the app. The child is told this is on. Uses LockGuard\'s accessibility, which it keeps on by itself.')),
   sw(c.recordVideos,async function(on){c.recordVideos=on;try{await saveConfigFor(dv,on?'From the next check-in videos are listed.':'Switched off.')}catch(e){snack(e.message,1)}render()})));
  const vids=(dv.videos||[]).slice().reverse();
  if(vids.length){vc.append(h('div',{style:'margin-top:10px;font-weight:500'},'Videos ('+vids.length+')'));
   for(const x of vids.slice(0,150))vc.append(h('div',{class:'act'},h('b',null,x.title),(x.app==='tiktok'?' · TikTok':' · YouTube')+(x.by?' · '+x.by:'')+' · '+ago(x.at)))}
  else if(c.recordVideos)vc.append(h('div',{class:'mute small',style:'margin-top:8px'},'No videos yet.'));
  m.append(vc)}
 const card=h('div',{class:'card'},h('h2',null,'Sites visited'));
 if(!daysList.length){card.append(h('div',{class:'mute'},'Nothing yet. Sites show up after the phone\'s next check-ins.'));m.append(card);return}
 if(!sitesDay||!hist[sitesDay])sitesDay=daysList[0];
 const sel=h('select',null);for(const d of daysList)sel.append(new Option(new Date(d+'T12:00:00Z').toLocaleDateString([],{weekday:'long',month:'short',day:'numeric'}),d));sel.value=sitesDay;sel.onchange=function(){sitesDay=sel.value;render()};
 const q=h('input',{type:'text',placeholder:'Search sites',value:sitesQuery,style:'flex:1;min-width:150px'});q.oninput=function(){sitesQuery=q.value;draw()};
 const bo=h('input',{type:'checkbox'});bo.checked=sitesBlockedOnly;bo.onchange=function(){sitesBlockedOnly=bo.checked;draw()};
 card.append(h('div',{class:'row',style:'flex-wrap:wrap;margin:8px 0'},sel,q,h('label',{class:'row',style:'cursor:pointer'},bo,'Only blocked')));
 const byWifi=Object.values(hist[sitesDay]).map(function(r){return r[4]}).filter(Boolean);
 if(byWifi.length)card.append(h('div',{class:'chip warn',style:'display:block;white-space:normal;margin:8px 0;padding:8px 10px;line-height:1.35'},'Your Wi-Fi blocked '+byWifi.slice(0,3).join(', ')+(byWifi.length>3?' and '+(byWifi.length-3)+' more':'')+', not LockGuard. The browser then shows “Privacy error”. To open '+(byWifi.length>1?'them':'it')+', allow '+(byWifi.length>1?'these names':'that name')+' in the filter of your router or internet company.'));
 const list=h('div');card.append(list);
 const draw=function(){list.textContent='';
  const rows=Object.entries(hist[sitesDay]||{}).filter(function(e){return fuzzyHit(sitesQuery,e[0].split('.').join(' '))&&(!sitesBlockedOnly||e[1][1]||e[1][4])});
  if(!rows.length){list.append(h('div',{class:'mute'},'No sites match.'));return}
  for(const [site,r] of rows)list.append(h('div',{class:'row',style:'margin:4px 0'},h('span',{class:'grow'},site),r[2]?h('span',{class:'mute small'},r[2]):null,
   r[1]?h('span',{class:'chip bad'},'blocked'+(r[1]<r[0]?' '+r[1]+' of '+r[0]:'')):r[4]?h('span',{class:'chip warn'},'blocked by the Wi-Fi'):h('span',{class:'mute small'},r[0]+'×')))};
 draw();m.append(card)}

/* ---------- Internet: only chosen apps get internet ---------- */
function renderInternetApps(m,dv){
 const c=dv.config,save=async function(msg){try{await saveConfigFor(dv,msg)}catch(e){snack(e.message,1)}render()};
 const chosen=new Set(c.internetApps||[]),nm=function(a){return a.l||a.p};
 const card=h('div',{class:'card'},h('h2',null,'Internet only for chosen apps'),simpleSwitch('Only the apps switched on below can use the internet','Every other app opens without internet. Calls and texts keep working. The phone shows a key icon.',c.internetOnlyApps,function(on){
  if(on&&!chosen.size&&!confirm('No app is switched on below, so no app will have internet. Go on?')){render();return}
  c.internetOnlyApps=on;save(on?'From the next check-in only the chosen apps have internet.':'Every app has internet again from the next check-in.')}));
 const row=function(a){return h('div',{class:'papp'},appIconEl(a,36),h('div',{class:'grow'},h('div',{class:'ct'},nm(a))),sw(chosen.has(a.p),function(on){if(on)chosen.add(a.p);else chosen.delete(a.p);c.internetApps=[...chosen];save(nm(a)+(on?' may go online.':' is off the list.'))}))};
 const apps=dv.packages.filter(function(p){return p.p!==SELF_PACKAGE}).sort(function(a,b){return nm(a).localeCompare(nm(b))}),own=apps.filter(function(a){return !a.s}),sys=apps.filter(function(a){return a.s});
 const on=chosen.size;card.append(h('div',{style:'font-weight:500;margin:14px 0 4px'},on?on+(on===1?' app':' apps')+' may go online':'No app chosen yet'));
 for(const a of own)card.append(row(a));
 if(sys.length)fold(card,'inetsys','Apps that came with the phone ('+sys.filter(function(a){return chosen.has(a.p)}).length+' of '+sys.length+' on)',function(det){for(const a of sys)det.append(row(a))});
 if(!apps.length)card.append(h('div',{class:'mute'},'The phone has not reported its apps yet.'));
 m.append(card)}
/* ---------- Device: location history and places ---------- */
function distM(a,b,c,d){const r=Math.PI/180,x=Math.sin((c-a)*r/2)**2+Math.cos(a*r)*Math.cos(c*r)*Math.sin((d-b)*r/2)**2;return 2*6371000*Math.asin(Math.min(1,Math.sqrt(x)))}
function placeAt(places,f){for(const p of places||[])if(distM(p.lat,p.lon,f.lat,f.lon)<=p.r)return p;return null}
function mapLink(lat,lon,label){return h('a',{href:'https://maps.google.com/?q='+lat+','+lon,target:'_blank',rel:'noopener'},label||'Map')}
function renderLocation(m,dv){
 const c=dv.config,save=async function(msg){try{await saveConfigFor(dv,msg)}catch(e){snack(e.message,1)}render()};
 const sel=h('select',null);for(const [v,l] of [[0,'Off'],[15,'Every 15 minutes'],[30,'Every 30 minutes'],[60,'Every hour']]){const o=new Option(l,v);if((c.locationEvery||0)===v)o.selected=true;sel.append(o)}
 sel.onchange=function(){c.locationEvery=Number(sel.value);save(c.locationEvery?'The phone notes its location every '+c.locationEvery+' minutes from the next check-in.':'Location history is off.')};
 m.append(h('div',{class:'card'},h('h2',null,'Location history'),h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Note where the phone is'),
  h('div',{class:'mute small'},'How often the phone notes where it is. Location has to be on. It uses a little battery.')),sel)));
 const hist=(dv.locations||[]).slice().reverse();
 const hc=h('div',{class:'card'},h('h2',null,'Where it was'));
 if(!hist.length)hc.append(h('div',{class:'mute'},c.locationEvery?'Nothing yet. The first location arrives within a few check-ins.':'Switch on location history above to see where the phone has been.'));
 for(const f of hist.slice(0,40)){const p=placeAt(c.places,f);
  hc.append(h('div',{class:'row',style:'margin:4px 0'},h('span',{class:'grow'},new Date(f.at).toLocaleString()+(p?' · '+p.name:'')+(f.why==='sos'?' · asked for help':String(f.why||'').indexOf('at:')===0?' · your set time':'')),h('span',{class:'mute small'},f.acc?'within '+Math.round(f.acc)+' m':''),mapLink(f.lat,f.lon)))}
 m.append(hc);
 const pc=h('div',{class:'card'},h('h2',null,'Places'),h('div',{class:'mute'},'Get an alert when the phone arrives at or leaves a place. It can be late by as long as the location check takes to come round.'));
 (c.places||[]).forEach(function(p,i){pc.append(h('div',{class:'row',style:'margin:6px 0'},h('span',{class:'grow'},p.name+' · within '+p.r+' m'),mapLink(p.lat,p.lon),btn('Remove','danger',function(){c.places.splice(i,1);save('Place removed.')})))});
 const name=h('input',{type:'text',placeholder:'Name, e.g. Home',style:'flex:1;min-width:140px'});
 const where=h('input',{type:'text',placeholder:'Paste a Google Maps link or coordinates; empty = where the phone was last',style:'flex:2;min-width:240px'});
 const rad=h('select',null);for(const r of [100,200,500,1000])rad.append(new Option('within '+r+' m',r));rad.value='200';
 pc.append(h('div',{class:'row',style:'margin-top:10px;flex-wrap:wrap'},name,where,rad,btn('Add place','',function(){
  if(!name.value.trim()){snack('Give the place a name.',1);return}
  let lat,lon;const mm=where.value.match(/(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)/);
  if(mm){lat=Number(mm[1]);lon=Number(mm[2])}
  else if(where.value.trim()){snack('No coordinates found in that. In Google Maps, press and hold the spot and copy the numbers that appear (like 40.6782, -73.9442).',1);return}
  else{if(!hist[0]){snack('No location from the phone yet. Paste coordinates instead.',1);return}lat=hist[0].lat;lon=hist[0].lon}
  c.places=(c.places||[]).concat([{name:name.value.trim(),lat:lat,lon:lon,r:Number(rad.value)}]);save('Place saved.')})));
 m.append(pc);renderLocationTimes(m,dv,save);renderSpeed(m,dv,save)}
/** "Tell me where the phone is at 3:30." */
function renderLocationTimes(m,dv,save){
 const c=dv.config,list=c.locationTimes||[];
 const card=h('div',{class:'card'},h('h2',null,'Where is it at a set time?'),h('div',{class:'mute'},'You get a message with the place, every time. For example 3:30, to see that they left school.'));
 list.forEach(function(x,i){card.append(h('div',{class:'row',style:'margin:6px 0'},h('span',{class:'grow'},clock12(x.time)+' · '+hoursText({days:x.days,from:'',to:''}).replace(' –','')),btn('Remove','danger',function(){c.locationTimes=list.filter(function(y,j){return j!==i});save('Removed.')})))});
 if(list.length<6){const days=dayPicker([1,2,3,4,5]),at=h('input',{type:'time',value:'15:30'});
  card.append(h('div',{style:'margin-top:10px'},days),h('div',{class:'row',style:'margin-top:6px;flex-wrap:wrap'},at,btn('Add time','',function(){
   const d=days.get();if(!d.length){snack('Pick at least one day.',1);return}if(!at.value){snack('Pick a time.',1);return}
   if(list.some(function(x){return x.time===at.value})){snack('That time is already on the list.',1);return}
   c.locationTimes=list.concat([{time:at.value,days:d}]);save('Saved. You get a message at '+clock12(at.value)+'.')})))}
 m.append(card)}
/** "Tell me when it goes over 70." */
function renderSpeed(m,dv,save){
 const c=dv.config,sel=h('select',null);for(const v of [0,45,55,65,70,75,80,90])sel.append(new Option(v?'Over '+v+' mph':'Off',v));sel.value=String(c.speedAlert||0);
 sel.onchange=function(){c.speedAlert=Number(sel.value);save(c.speedAlert?'You will be told when the phone goes over '+c.speedAlert+' mph.':'Speed alert is off.')};
 m.append(h('div',{class:'card'},h('h2',null,'Driving speed'),h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Tell me when it goes too fast'),
  h('div',{class:'mute small'},'With the speed and a map. It can’t tell who is driving: a ride in someone else’s car counts too. GPS is only on during a ride, so the battery lasts.')),sel)))}

/** Words that block any site name, page or search containing them. */
function renderBlockedWords(m,dv){
 const c=dv.config,ta=h('textarea',{rows:5,style:'width:100%;margin-top:8px',placeholder:'one word or phrase per line, e.g. casino'});ta.value=(c.blockedWords||[]).join('\n');
 const card=h('div',{class:'card'},h('h2',null,'Blocked words'+((c.blockedWords||[]).length?' ('+c.blockedWords.length+')':'')),
  h('div',{class:'mute'},'Any site, page or search with one of these is blocked. Short words count only as a whole word, so “sex” doesn’t block “Sussex”. Hebrew works too.'),ta,
  h('div',{style:'margin-top:8px'},btn('Save words','',async function(){c.blockedWords=ta.value.split(/\n+/).map(function(x){return x.trim()}).filter(Boolean);try{await saveConfigFor(dv,'Saved. Applies at the next check-in.')}catch(e){snack(e.message,1)}render()})));
 card.append(h('div',{class:'mute small',style:'margin-top:10px'},dv.isWindows?'On this computer: any website whose name contains one of these is blocked, in every browser and program.':dv.isBrowser?'Applies to this browser.':'In our Browser: site names, pages and searches. In Chrome and other apps: site names, and searches only when Inspection is on.'));
 m.append(card)}

/* ---------- templates: one phone's settings, saved under a name, applied to others ---------- */
function renderTemplateCard(m,dv){
 const card=h('div',{class:'card'},h('h2',null,'Templates'),h('div',{class:'mute'},'Save this phone’s settings under a name and use them on other phones. Reset accounts are never copied.'));
 const name=h('input',{type:'text',placeholder:'Template name, e.g. Teen phone',style:'flex:1;min-width:180px'});
 card.append(h('div',{class:'row',style:'margin-top:10px'},name,btn('Save as template','',async function(){
  if(!name.value.trim()){snack('Give it a name first.',1);return}
  await call('POST','/api/templates',{name:name.value.trim(),deviceId:dv.id});snack('Saved. Apply it to other phones from the Templates page.');name.value=''})));
 const pick=h('select',{style:'flex:1;min-width:180px'},new Option('Loading templates…',''));
 const apply=btn('Apply to this phone','tonal',async function(){
  if(!pick.value){snack('Choose a template first.',1);return}
  if(!confirm('Replace this phone\'s settings with the template "'+pick.options[pick.selectedIndex].text+'"? Its current settings are overwritten.'))return;
  await call('POST','/api/templates/'+pick.value+'/apply',{deviceIds:[dv.id]});snack('Applied. The phone picks it up '+pickup()+'.');load()});
 card.append(h('div',{class:'row',style:'margin-top:10px'},pick,apply));
 call('GET','/api/templates').then(function(list){pick.textContent='';
  if(!list.length){pick.append(new Option('No templates yet',''));return}
  pick.append(new Option('Choose a template…',''));for(const t of list)pick.append(new Option(t.name,t.id))}).catch(function(){pick.textContent='';pick.append(new Option('Could not load templates',''))});
 m.append(card)}
/* ---------- Settings: other parents ---------- */
function renderHelpers(m){
 const card=h('div',{class:'card'},h('h2',null,'Other parents'),h('div',{class:'mute'},'Give another parent their own login to the same phones. Every change shows who made it.'));
 const box=h('div',{style:'margin-top:10px'},h('div',{class:'mute'},'Loading…'));card.append(box);
 const draw=function(){call('GET','/api/helpers').then(function(list){box.textContent='';
  if(!list.length)box.append(h('div',{class:'mute small'},'No other logins yet.'));
  for(const x of list)box.append(h('div',{class:'row',style:'margin:6px 0'},h('span',{class:'grow'},x.name+' · login name '+x.id),h('span',{class:'chip'},x.viewOnly?'Only looks':x.answerOnly?'Only answers requests':'Everything'),btn('Remove','danger',async function(){if(!confirm('Remove the login "'+x.id+'"? They are signed out at once.'))return;await call('DELETE','/api/helpers/'+x.id);draw()})));
 }).catch(function(e){box.textContent='';box.append(h('div',{class:'mute'},e.message))})};
 const name=h('input',{type:'text',placeholder:'Name, e.g. Sarah',style:'flex:1;min-width:120px'}),login=h('input',{type:'text',placeholder:'Login name',style:'flex:1;min-width:120px'}),pw=h('input',{type:'password',placeholder:'Password (8 or more)',style:'flex:1;min-width:140px'});
 let may='full';const kinds=h('div',{style:'margin-top:12px'}),paintKinds=function(){kinds.textContent='';kinds.append(choiceList([['full','Everything','Sees and changes everything you do, except these logins and two-step sign-in.'],['answer','Only answers requests','Sees only what the children ask for, and says yes or no. No settings, no history. For phones, not computers.'],['look','Only looks','Sees everything, changes nothing.']],may,function(v){may=v;paintKinds()},'What may they do?'))};paintKinds();
 card.append(h('h3',null,'Add a login'),h('div',{class:'row',style:'margin-top:12px;flex-wrap:wrap'},name,login,pw),kinds,h('div',{class:'row',style:'margin-top:12px'},btn('Add login','',async function(){
  try{await call('POST','/api/helpers',{name:name.value.trim(),loginName:login.value.trim().toLowerCase(),password:pw.value,viewOnly:may==='look',answerOnly:may==='answer'});snack('Added. They sign in at this same address with their login name and password.');name.value='';login.value='';pw.value='';draw()}catch(e){snack(e.message,1)}})));
 draw();m.append(card)}

function renderTemplates(m){
 const box=h('div',null,h('div',{class:'card'},h('div',{class:'mute'},'Loading…')));m.append(box);
 call('GET','/api/templates').then(function(list){
  box.textContent='';
  if(!list.length){box.append(h('div',{class:'card empty'},h('div',{class:'bigic'},colorIcon('doc','#2563eb')),h('h2',null,'No templates yet'),h('p',{class:'mute'},'Set up one phone the way you want it. Then open its Plan page and press “Save as template”.')));return}
  box.append(h('div',{class:'mute',style:'margin:0 0 12px'},'One phone’s settings, ready to put on other phones.'));
  for(const t of list){
   const n=(t.summary||[]).length,card=h('div',{class:'card',style:'max-width:760px'},h('div',{class:'row',style:'flex-wrap:nowrap;gap:14px'},colorIcon('doc','#2563eb'),h('div',{class:'grow'},h('div',{class:'askt'},t.name),h('div',{class:'mute small'},'From '+(t.from||'a phone')+' · '+ago(t.createdAt)))));
   const picks=h('div',{class:'ckgrid'});
   for(const d of devices)picks.append(h('label',null,h('input',{type:'checkbox',value:d.id}),h('span',null,d.name)));
   card.append(h('div',{style:'font-weight:500;margin-top:16px'},'Put it on'),picks,h('div',{class:'row',style:'margin-top:14px'},
    btn('Apply','',async function(){
     const ids=[...picks.querySelectorAll('input:checked')].map(function(x){return x.value});
     if(!ids.length){snack('Choose at least one phone.',1);return}
     if(!confirm('Replace the settings of '+(ids.length===1?'this phone':ids.length+' phones')+' with "'+t.name+'"?'))return;
     const r=await call('POST','/api/templates/'+t.id+'/apply',{deviceIds:ids});snack('Applied to '+r.applied+(r.applied===1?' phone':' phones')+'. Picked up '+pickup()+'.');load()}),
    btn('Delete','outline',async function(){if(!confirm('Delete the template "'+t.name+'"? Phones it was applied to keep their settings.'))return;await call('DELETE','/api/templates/'+t.id);render()})));
   if(!n)card.append(h('div',{class:'mute small',style:'margin-top:10px'},'Same as a fresh phone.'));
   else fold(card,'tpl-'+t.id,'What is in it ('+n+')',function(det){det.append(h('div',{class:'mute small'},'Differs from a fresh phone in: '));const ul=h('ul',{class:'plainlist'});for(const x of t.summary)ul.append(h('li',null,x));det.append(ul)});
   box.append(card)}
 }).catch(function(e){box.textContent='';box.append(h('div',{class:'card'},h('div',{class:'mute'},e.message)))})}
/** Chrome's own settings, locked by the Agent (no certificate needed). */
function renderChromeLock(m,dv){
 const cp=dv.config.chromePolicy=dv.config.chromePolicy||{};
 const save=async function(){try{await saveConfigFor(dv,'Saved. Chrome picks it up '+pickup()+' (the next time it starts).')}catch(e){snack(e.message,1)}render()};
 const card=h('div',{class:'card'},h('h2',null,'Chrome'),h('div',{class:'mute'},'Locks these inside Chrome, so they can’t be changed on the phone.'));
 const row=function(k,title,text){card.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},title),h('div',{class:'mute'},text)),sw(cp[k],function(v){cp[k]=v;save()})))};
 row('noIncognito','No incognito tabs','Removes "New incognito tab", so everything opened in Chrome stays in its history.');
 row('adultFilter','Google\'s adult-site filter','Chrome checks each site with Google and blocks adult ones, on top of the filter level.');
 row('noSignin','No signing in to Chrome','Stops signing in to Chrome with a Google account (so no syncing in bookmarks and history from elsewhere).');
 const c=dv.config,auto=[];
 if(c.safeSearch)auto.push('SafeSearch');if(c.youtubeDns&&c.youtubeDns!=='off')auto.push('YouTube Restricted Mode');if(c.blockImages)auto.push('no pictures');
 card.append(h('div',{class:'mute small',style:'margin-top:8px'},auto.length?'Also locked in Chrome from the settings above: '+auto.join(', ')+'. Hiding pictures this way needs no certificate.':'SafeSearch, YouTube Restricted Mode and "Block pictures" from the card above are also locked inside Chrome when you switch them on. Hiding pictures this way needs no certificate.'));
 m.append(card)}

/** Safe search, YouTube's own Restricted Mode, and hiding pictures. */
/** Add-ons: put in or take out YouTube, the Browser add-on and the Browser app. */
function renderAddons(m,dv){const c=dv.config;
 const save=async function(msg){try{await saveConfigFor(dv,msg)}catch(e){snack(e.message,1)}render()};
 const has=function(p){return (dv.packages||[]).some(function(x){return x.p===p})};
 const cmd=async function(type,args,msg){try{await call('POST','/api/devices/'+dv.id+'/command',{type:type,args:args});snack(msg)}catch(e){snack(e.message,1)}load()};
 m.append(h('div',{class:'card'},h('h2',null,'Add-ons'),h('div',{class:'mute'},'Put in or take out the extras on this phone. Each works with the same rules as everything else here.')));
 m.append(h('div',{class:'card'},h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'YouTube'),
  h('div',{class:'mute small'},'A YouTube icon on the phone, built into the LockGuard app. Choose what is allowed in the YouTube tab (left menu): only what you allow, restricted, or off.')),
  sw(c.youtubeAddon,function(on){c.youtubeAddon=on;save(on?'YouTube goes on the phone at its next check-in.':'YouTube comes off the phone at its next check-in.')}))));
 m.append(h('div',{class:'card'},h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'YouTube Music'),
  h('div',{class:'mute small'},'Our YouTube Music, with the same rules as YouTube. Allow songs under YouTube Music.')),
  sw(c.youtubeMusicAddon===true,function(on){c.youtubeMusicAddon=on;save(on?'YouTube Music goes on the phone at its next check-in.':'YouTube Music comes off the phone at its next check-in.')}))));
 m.append(h('div',{class:'card'},h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Browser'),
  h('div',{class:'mute small'},'Our Browser, with tabs, favorites and history, as its own icon on the phone. It follows every rule here.')),
  sw(c.browserAddonEnabled,function(on){c.browserAddonEnabled=on;save(on?'Browser add-on goes on at the next check-in.':'Browser add-on comes off at the next check-in.')}))));
 m.append(h('div',{class:'card'},h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'LockGuard Browser'),
  h('div',{class:'mute small'},'A full browser of its own, new. Websites can send notifications in it, also when it is closed. It follows the rules here, and updates by itself. Covering pictures in it needs Inspection on. About 95 MB.')),
  sw(c.webBrowser===true,function(on){const P='com.familymdm.web';c.webBrowser=on;c.apps=c.apps||{};if(on&&!c.apps[P])c.apps[P]={mode:'allow',label:'LockGuard Browser'};if(!on)delete c.apps[P];save(on?'LockGuard Browser goes on the phone in a few minutes.':'LockGuard Browser comes off the phone at its next check-in.')}))));
}
function renderSearchPictures(m,dv){
 const c=dv.config;
 const save=async function(msg){try{await saveConfigFor(dv,msg||'Saved. Applies at the next check-in.')}catch(e){snack(e.message,1)}render()};
 const card=h('div',{class:'card'},h('h2',null,'Safe search and pictures'));
 if(!dv.isBrowser){

  const yt=h('select',null,new Option('Off','off'),new Option('Moderate','moderate'),new Option('Strict','strict'));yt.value=c.youtubeDns||'off';
  yt.onchange=function(){c.youtubeDns=yt.value;save()};
  card.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'YouTube Restricted Mode everywhere'),
   h('div',{class:'mute'},'YouTube’s own filter, locked on in the app and every browser. It hides comments. Good, not perfect.')),yt));
 }
 card.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Block pictures on web pages'),
  h('div',{class:'mute'},dv.isBrowser?'Pages load without any pictures in this browser.':'Pages load without pictures in our own browsers and in Chrome. Other browsers (Firefox, Samsung Internet...) only with Inspection (the last tab) on'+(c.tlsInspection?', which it is.':', which it is not right now.'))),
  sw(c.blockImages,function(v){c.blockImages=v;save()})));
 card.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Block videos on web pages'),
  h('div',{class:'mute'},'Videos don’t play on web pages. Allow one site’s videos with “Allow videos” in its row. In Chrome this needs Inspection on.')),
  sw(c.blockVideos,function(v){c.blockVideos=v;save()})));
 if(!c.blockImages){
  const pg=h('select',null);for(const o of PICTURE_CHOICES)if(o[0]!=='none')pg.append(new Option(o[1],o[0]));
  const cv=h('select',null);for(const o of COVER_CHOICES)cv.append(new Option(o[1],o[0]));cv.value=coverChoice(c);cv.onchange=function(){setCoverChoice(c,cv.value);save('Saved. From the next check-in.')};
  const skinRow=pictureChoice(c)==='people'?null:h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Cover in the pictures that stay'),h('div',{class:'mute'},(COVER_CHOICES.find(function(o){return o[0]===coverChoice(c)})||['','',''])[2]||'Skin, or the whole person with hair and clothes.')),cv);
  if((c.pictureGuard||'off')==='skin'&&skinRow){
   const wh=h('select',null);for(const [v,l] of COVER_WHO)wh.append(new Option(l,v));
   wh.value=c.skinWho||'all';wh.onchange=function(){c.skinWho=wh.value;save('Saved. From the next check-in.')};
   card.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Cover whom'),
    h('div',{class:'mute'},'The phone tells men and women apart by their faces. When it cannot tell, it covers. Pictures only; videos are always covered for everyone.')),wh))}
  pg.value=pictureChoice(c);pg.onchange=function(){setPictureChoice(c,pg.value);save(pg.value==='off'?'All pictures shown.':'Saved. Pictures are checked on the phone from the next check-in.')};
  card.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Pictures on web pages (every browser)'),
   h('div',{class:'mute'},'Every picture on a web page is checked on the phone before it shows; what you choose here goes away. '+(PICTURE_CHOICES.find(function(o){return o[0]===pictureChoice(c)})||['','',''])[2]+' Works in our own Browser, and in Chrome, Samsung Internet and Edge when Inspection (the last tab) is on'+(c.tlsInspection?' (it is).':' (it is not right now).')+' In videos skin is covered by its colour; nothing else is removed from them. Pages with many pictures load slower.')),pg));
  if(skinRow)card.append(skinRow);
  if(c.pictureGuard==='skin'){const det=h('details',{class:'more',open:open['pic-more']?'':null},h('summary',null,'If pictures give trouble'),
   h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Use the phone’s graphics chip'),h('div',{class:'mute'},'Checks pictures several times faster. Turn this off if pages freeze or pictures look wrong.')),
    sw(!c.pictureChipOff,function(v){c.pictureChipOff=!v;save(v?'The graphics chip is used again.':'Pictures are checked without the graphics chip.')})));
   det.ontoggle=function(){open['pic-more']=det.open};card.append(det)}}
 if(!dv.isBrowser){
  card.append(h('div',{class:'mute small',style:'margin-top:12px'},'Pictures and videos are chosen per site: open the Allow list (Sites) and use the Allow / Block boxes next to each site. Nothing to type or copy here.'));
  const older=(c.imagesAllow||[]).slice();
  if(older.length){card.append(h('div',{style:'font-weight:500;margin-top:8px'},'Older "show pictures anyway" sites'));
   for(const x of older)card.append(h('div',{class:'row',style:'margin:6px 0'},h('span',{class:'grow'},x),btn('Remove','outline',function(){c.imagesAllow=(c.imagesAllow||[]).filter(function(y){return y!==x});save('Removed.')})))}
  card.append(h('div',{class:'mute small',style:'margin-top:10px'},'Safe search and YouTube Restricted Mode run through LockGuard\'s site filter, so the phone shows a VPN (key) icon while either is on.'));
 }
 m.append(card)}
`;
