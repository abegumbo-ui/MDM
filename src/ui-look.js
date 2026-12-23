// How LockGuard itself looks on the phone: ready-made looks, any color, the page behind it, letters, corners, and what its Home shows. The phone has
// the same choices under Customize (LookActivity.java); here the parent can set them, and keep them from being changed.
// Part of the dashboard page (see ui.js, which puts the parts together). Plain page script and CSS: no imports here.
export const UI_LOOK = String.raw`
/* ---------- LockGuard's own look: the colors are worked out the way the phone does it (Theme.java) ---------- */
function lookRgb(x){return [1,3,5].map(function(i){return parseInt(x.slice(i,i+2),16)})}
function lookMix(a,b,part){const x=lookRgb(a),y=lookRgb(b);return '#'+x.map(function(v,i){return Math.round(v*part+y[i]*(1-part)).toString(16).padStart(2,'0')}).join('')}
function lookLum(x){const c=lookRgb(x).map(function(v){v/=255;return v<=0.04045?v/12.92:Math.pow((v+0.055)/1.055,2.4)});return 0.2126*c[0]+0.7152*c[1]+0.0722*c[2]}
function lookContrast(a,b){const x=lookLum(a),y=lookLum(b);return (Math.max(x,y)+0.05)/(Math.min(x,y)+0.05)}
function lookToward(c,to,behind,want){for(let p=0;p<=1;p+=0.04){const x=lookMix(to,c,p);if(lookContrast(x,behind)>=want)return x}return to}
function lookInk(c){return lookLum(c)>0.27?'#17181a':'#ffffff'}
function lookColors(L){
 const c=L.color,W='#ffffff',K='#000000',light=L.base!=='dark'&&L.base!=='black',quiet=L.top==='quiet',o={};
 if(light){
  let p=0.06;if(L.base==='tint'){while(p<0.34&&lookContrast(lookMix(c,W,p),W)<1.1)p+=0.02;o.bg=lookMix(c,W,p);o.surface=W}
  else{o.bg=W;o.surface=lookMix(c,'#f3f3f3',0.035)}
  o.text='#131416';o.muted='#63666a';const strong=lookContrast(c,o.bg)>=4;o.accent=strong?c:'#17181a';o.link=strong?c:lookToward(c,K,o.bg,4.6);
 }else{
  o.bg=L.base==='black'?K:lookMix(c,'#0b0c0f',0.03);o.surface=lookMix(W,o.bg,0.09);o.text='#f3f5f8';o.muted=lookMix(W,o.bg,0.6);
  o.link=lookToward(c,W,o.bg,7.5);o.accent=L.base==='black'?W:o.link}
 o.onAccent=lookInk(o.accent);o.hero=quiet?(light?o.surface:lookMix(W,o.bg,0.08)):c;o.onHero=quiet?o.text:lookInk(c);o.bar=quiet?o.link:o.onHero;
 o.r=L.corners==='round'?16:L.corners==='square'?2:7;
 o.font=L.letters==='phone'?'system-ui,sans-serif':L.letters==='serif'?'Georgia,serif':L.letters==='typewriter'?'ui-monospace,monospace':L.letters==='hand'?'"Comic Sans MS",cursive':'Inter,system-ui,sans-serif';
 return o}
/** Home in this look, small. big: the preview next to the choices. */
function lookPhone(L,big){
 const c=lookColors(L),u=big?2.1:1,px=function(n){return Math.round(n*u*10)/10+'px'};
 const at=function(x,y,w,hi,r,col){return h('i',{style:'left:'+px(x)+';top:'+px(y)+';width:'+px(w)+';height:'+px(hi)+';border-radius:'+px(r)+';background:'+col})};
 const words=function(x,y,size,weight,col,t){return h('b',{style:'left:'+px(x)+';top:'+px(y)+';font:'+weight+' '+px(size)+'/1.15 '+c.font+';color:'+col},t)};
 const box=h('span',{class:'lookphone',style:'width:'+px(98)+';height:'+px(174)+';border-radius:'+px(14)+';background:'+c.bg});
 const plain=L.chart==='none',clock=L.chart==='clock',top=plain?64:clock?98:86;
 box.append(h('i',{style:'left:0;top:0;width:100%;height:'+px(top)+';background:'+c.hero}));
 box.append(words(9,7,7,600,c.onHero,(L.sign?L.sign+' ':'')+(L.name||'LockGuard')));
 if(clock){
  for(let i=0;i<24;i++){const v=[0,0,0,0,0,0,0,2,5,9,7,10,8,6,4,0,0,0,0,0,0,0,0,0][i],a=(i*15+187.5)*Math.PI/180,r=26+v/2,x=49+Math.sin(a)*r,y=57-Math.cos(a)*r;
   box.append(h('i',{style:'left:'+px(x-1.3)+';top:'+px(y-1.3-v/2)+';width:'+px(2.6)+';height:'+px(2.6+v)+';border-radius:'+px(2)+';background:'+(v?lookMix(c.bar,c.hero,0.65):lookMix(c.onHero,c.hero,0.35))+';transform:rotate('+(i*15+187.5)+'deg)'}))}
  box.append(h('b',{style:'left:0;width:100%;text-align:center;top:'+px(51)+';font:600 '+px(10.5)+'/1.15 '+c.font+';color:'+c.onHero},'2h 10m'));
 }else{
  box.append(words(9,20,19,600,c.onHero,'2h 10m'),at(9,45,52,3.4,2,lookMix(c.onHero,c.hero,0.6)));
  if(!plain)[2,2,2,6,10,17,26,19,22,14,2,2,2].forEach(function(v,i){box.append(at(9+i*6.2,80-v,v>2?4:2,v,2,v>2?(i===9?c.bar:lookMix(c.bar,c.hero,0.5)):lookMix(c.onHero,c.hero,0.4)))})}
 const app=['#ff3b30','#3d8bff','#34b56a'],n=plain?5:clock?3:4;
 for(let i=0;i<n;i++){const y=top+9+i*16;box.append(at(9,y,11,11,L.corners==='square'?1:3.5,app[i%3]),at(25,y+3.6,34-i*5,3.8,2,lookMix(c.text,c.bg,0.75)),at(75,y+3.6,14,3.8,2,lookMix(c.muted,c.bg,0.6)))}
 for(let i=0;i<4;i++)box.append(at(8.75+i*24.5,161,7,7,2,i===0?c.text:lookMix(c.muted,c.bg,0.6)));
 return box}

const LOOK_NAMES={base:['Background',{auto:'Like the phone (day and night)',light:'White',tint:'A little of the color',dark:'Dark',black:'Black'}],
 top:['Top of Home',{full:'Full color',quiet:'Quiet'}],chart:['Hours of the day',{bars:'As bars',clock:'As a clock',none:'Only the time'}],
 icons:['Icons',{one:'One color',colored:'Many colors'}],corners:['Corners',{soft:'Soft',round:'Round',square:'Square'}],
 letters:['Letters',{app:'LockGuard\'s own',phone:'The phone\'s',serif:'Book',typewriter:'Typewriter',hand:'Handwriting'}]};
const LOOK_SIZES=[[90,'Small'],[100,'Normal'],[112,'Large'],[125,'Largest']];
const LOOK_PARTS={most:'Most used apps',next:'Coming up (school, bedtime, limits)',ask:'Ask your parent',asked:'Their requests, with your answers'};
/** What is being chosen, until Save: one per phone, so opening another tab does not lose it. */
const lookDraft={};
function readyLook(id){const r=LOOK.ready.find(function(x){return x[0]===id})||LOOK.ready[0];
 return {id:r[0],base:r[2],color:r[3],top:r[4],chart:'bars',icons:r[5],corners:'soft',text:100,letters:'app',name:'',sign:'',home:LOOK.parts.slice()}}
function renderAppLook(m,dv){
 if(dv.isWindows||dv.isBrowser)return;
 const c=dv.config,on=!!c.appLook,card=h('div',{class:'card'},h('h2',null,'LockGuard\'s own look'),
  h('div',{class:'mute'},'The colors, letters and corners of the LockGuard app on this phone, and what its first screen shows. They can also choose it themselves on the phone: LockGuard, the three dots, Customize.'));
 const save=async function(note){try{await saveConfigFor(dv,note)}catch(e){snack(e.message,1)}render()};
 card.append(simpleSwitch('I choose how LockGuard looks on this phone','Off: it looks the way they chose on the phone.',on,function(v){delete lookDraft[dv.id];c.appLook=v?readyLook('forest'):null;save(v?'Pick a look below. The phone already has the first one.':'They choose it on the phone.')}));
 if(!on){m.append(card);return}
 card.append(simpleSwitch('They cannot change it','The Customize page on the phone only shows your choice.',!!c.appLook.lock,function(v){c.appLook.lock=v;if(lookDraft[dv.id])lookDraft[dv.id].lock=v;save(v?'Only you can change the look now.':'They can change the look on the phone.')}));
 const L=lookDraft[dv.id]=lookDraft[dv.id]||JSON.parse(JSON.stringify(c.appLook));
 const area=h('div',{class:'lookarea'}),picks=h('div',{class:'grow'}),prev=h('div',{class:'lookprev'});
 const paint=function(){
  picks.textContent='';prev.textContent='';prev.append(lookPhone(L,true));
  const own=function(){L.id='own'},line=h('div',{class:'looks'});
  if(L.id==='own'){const b=h('button',{type:'button',class:'on'},lookPhone(L),h('span',null,'Yours'));line.append(b)}
  for(const r of LOOK.ready){const x=readyLook(r[0]);x.corners=L.corners;x.chart=L.chart;const b=h('button',{type:'button',class:L.id===r[0]?'on':'','data-look':r[0]},lookPhone(x),h('span',null,r[1]));
   b.onclick=function(){const n=readyLook(r[0]);for(const k of ['id','base','color','top','icons'])L[k]=n[k];paint()};line.append(b)}
  picks.append(line);
  const part=function(name,el){picks.append(h('div',{class:'lookpart'},h('div',{class:'small',style:'font-weight:600'},name),el))};
  const swb=h('div',{class:'swatches'});
  for(const col of LOOK.colors){const b=h('button',{type:'button',class:col.toLowerCase()===L.color.toLowerCase()?'on':'',title:col,style:'background:'+col});b.onclick=function(){L.color=col;own();paint()};swb.append(b)}
  const any=h('input',{type:'color',value:L.color.toLowerCase(),title:'Any other color'});any.onchange=function(){if(/^#[0-9a-f]{6}$/i.test(any.value)){L.color=any.value;own();paint()}};
  part('Color',h('div',null,swb,h('label',{class:'row',style:'margin-top:10px;gap:10px'},any,h('span',{class:'mute'},'Any other color'))));
  for(const k in LOOK_NAMES){const row=h('div',{class:'choice',style:'margin-top:6px'});
   for(const v in LOOK_NAMES[k][1]){const b=h('button',{type:'button',class:L[k]===v?'on':''},LOOK_NAMES[k][1][v]);b.onclick=function(){L[k]=v;if(k!=='letters'&&k!=='corners'&&k!=='chart')own();paint()};row.append(b)}
   part(LOOK_NAMES[k][0],row)}
  const sizes=h('div',{class:'choice',style:'margin-top:6px'});
  for(const s of LOOK_SIZES){const b=h('button',{type:'button',class:Number(L.text)===s[0]?'on':''},s[1]);b.onclick=function(){L.text=s[0];paint()};sizes.append(b)}
  part('Size of the words',sizes);
  const name=h('input',{type:'text',maxlength:'24',placeholder:'LockGuard',value:L.name||'',style:'flex:1;min-width:140px'}),sign=h('input',{type:'text',maxlength:'8',placeholder:'🦁',value:L.sign||'',style:'width:72px;text-align:center'});
  name.onchange=function(){L.name=name.value.trim();paint()};sign.onchange=function(){L.sign=sign.value.trim();paint()};
  part('Name on their Home, with an emoji in front if you like',h('div',{class:'row',style:'margin-top:6px;gap:8px'},sign,name));
  const list=h('div'),order=L.home.concat(LOOK.parts.filter(function(p){return L.home.indexOf(p)<0}));
  for(const p of order){const i=L.home.indexOf(p),up=i>0?h('button',{type:'button',class:'btn outline',title:'Move up'},'↑'):null;
   if(up)up.onclick=function(){L.home.splice(i,1);L.home.splice(i-1,0,p);paint()};
   list.append(h('div',{class:'setting'},h('div',{class:'grow'},LOOK_PARTS[p]),up,sw(i>=0,function(v){if(v)L.home.push(p);else L.home.splice(L.home.indexOf(p),1);paint()})))}
  part('What their Home shows, in this order',list)};
 paint();area.append(picks,prev);card.append(area,
  h('div',{class:'row',style:'margin-top:16px'},btn('Save this look','',function(){c.appLook=JSON.parse(JSON.stringify(L));delete lookDraft[dv.id];return save('Saved. LockGuard changes on the phone '+pickup()+'.')}),
   btn('Undo my changes','outline',function(){delete lookDraft[dv.id];render()})));
 m.append(card)}
`;
