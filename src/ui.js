// Dashboard pages. Material 3 styling with plain CSS and vanilla JS (no build step, no libraries).
import { STYLE } from "./ui-style.js";
import { UI_LAYOUT } from "./ui-layout.js";
import { UI_DEVICES } from "./ui-devices.js";
import { UI_APPS } from "./ui-apps.js";
import { UI_SITES } from "./ui-sites.js";
import { UI_INTERNET } from "./ui-internet.js";
import { UI_TIME } from "./ui-time.js";
import { UI_CODES } from "./ui-codes.js";
import { UI_LOOK } from "./ui-look.js";
import { UI_SAFETY } from "./ui-safety.js";
import { UI_SETTINGS } from "./ui-settings.js";
import { UI_NEW } from "./ui-new.js";
import { UI_ASSISTANT } from "./ui-assistant.js";
import { UI_NEW_PAGES } from "./ui-new-pages.js";
import { UI_PLANS } from "./ui-plans.js";
import { UI_SIMPLE } from "./ui-simple.js";
import { UI_TOPICS } from "./ui-topics.js";
import { UI_HAND } from "./ui-hand.js";
import { FUZZY_JS } from "./fuzzy.js";
import { ASSISTANT_JS } from "./assistant.js";
import { SETTINGS_INDEX, SETTINGS_SWITCHES, SETTINGS_CHOICES } from "./search-index.js";
import { ABE_MODEL } from "./abe-model.js";
import { ABE_READ_JS } from "./abe-read.js";
import { ABE_LEXICON } from "./abe-lexicon.js";
import { BLOCK_PAGE_COLORS, APP_GROUPS, BROWSER_PACKAGES, LOOK } from "./policy.js";


/** One form for everybody. Only a password: the main account. needCode: the password was right and the authenticator code is asked for. */
export const loginPage = (error = "", needCode = false) => `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#0E1016"><title>Sign in · LockGuard</title>
<link rel="manifest" href="/manifest.webmanifest"><link rel="apple-touch-icon" href="/icon-192.png">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap">
<style>${STYLE}
.lg{min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px 16px;box-sizing:border-box;
 background-image:radial-gradient(900px 500px at 50% -10%,rgba(99,102,241,.30),transparent 60%)}
.lg .box{width:100%;max-width:400px}
.lg .brand{display:flex;flex-direction:column;align-items:center;gap:12px;margin-bottom:22px;text-align:center}
.lg .shield{width:64px;height:64px;border-radius:20px;display:grid;place-items:center;background:linear-gradient(145deg,#1b62c4,#4338ca);box-shadow:0 10px 30px rgba(67,56,202,.4)}
.lg .brand h1{font-size:24px;font-weight:700;margin:0;letter-spacing:-.01em}
.lg .brand p{margin:0;color:var(--on-surface-variant);font-size:14px}
.lg .card{padding:22px;border-radius:20px}
.lg .field{display:block;margin-bottom:12px}
.lg .field span{display:block;font-size:13px;font-weight:500;margin-bottom:6px;color:var(--on-surface-variant)}
.lg .field input,.lg .field select{width:100%;box-sizing:border-box;height:48px;font-size:16px;border-radius:12px}
.lg .field select{background:var(--x-field,#0F1118);border:1px solid var(--x-line,#272B37);color:var(--x-text,#ECEEF3);padding:0 12px}
.lg .go{width:100%;height:50px;font-size:16px;font-weight:600;border-radius:14px;margin-top:6px}
.lg .more{background:none;border:0;color:var(--primary);font:inherit;font-size:13px;padding:6px 0;cursor:pointer}
.lg .err{display:flex;gap:8px;align-items:flex-start;background:rgba(239,68,68,.12);color:var(--error);border-radius:12px;padding:10px 12px;font-size:14px;margin-bottom:14px}
.lg .err.ask{background:rgba(99,102,241,.14);color:var(--x-text)}
.lg .foot{text-align:center;font-size:12px;color:var(--on-surface-variant);margin-top:16px}
.lg{--x-bg:#0E1016;--x-card:#161922;--x-line:#272B37;--x-text:#ECEEF3;--x-mute:#9AA1B2;--x-field:#0F1118;--x-tab:#0F1118;--x-on:#232736;color:var(--x-text);background-color:var(--x-bg)}
@media (prefers-color-scheme:light){.lg{--x-bg:#F3F4F8;--x-card:#FFFFFF;--x-line:#E3E5EC;--x-text:#141824;--x-mute:#5D6475;--x-field:#F7F8FB;--x-tab:#EEF0F5;--x-on:#FFFFFF}}
.lg *{box-sizing:border-box}
.lg .brand h1{color:var(--x-text)}.lg .brand p,.lg .field span,.lg .foot{color:var(--x-mute)}.lg .field em{font-style:normal;font-weight:400;opacity:.8}.lg .stay{display:flex;align-items:center;gap:12px;margin:14px 0}.lg .stay span{margin:0;flex:1}.lg .field.stay select{width:auto;height:40px;font-size:14px}.lg .go:disabled{opacity:.6}
.lg .card{background:var(--x-card);border:1px solid var(--x-line);width:100%;max-width:none;margin:0;box-shadow:0 20px 50px rgba(0,0,0,.35);color:var(--x-text)}
.lg .field input{background:var(--x-field);border:1px solid var(--x-line);color:var(--x-text);padding:0 14px;outline:none}
.lg .field input:focus{border-color:#6366F1;box-shadow:0 0 0 3px rgba(99,102,241,.25)}
.lg .go{background:linear-gradient(135deg,#1b62c4,#4338ca);color:#fff;border:0}
</style></head>
<body><div class="lg" id="lg" data-code="${needCode ? 1 : 0}"><div class="box">
<div class="brand"><div class="shield"><svg width="34" height="34" viewBox="0 0 24 24" fill="none"><path d="M12 2.5 4.5 5.3v6.1c0 4.7 3.2 8.9 7.5 10.1 4.3-1.2 7.5-5.4 7.5-10.1V5.3L12 2.5Z" fill="#fff" opacity=".95"/><path d="m8.6 12.2 2.4 2.4 4.6-4.8" stroke="#4338CA" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></div>
<h1>LockGuard</h1><p>Sign in to manage your phones</p></div>
<div class="card"><form method="post" action="/login" id="f">
<div class="err" id="err" role="alert"${error ? "" : ' style="display:none"'}><span id="errText">${error}</span></div>
<label class="field"><span>Name <em>(leave empty if you only have a password)</em></span><input type="text" name="loginName" id="ln" autocapitalize="off" autocorrect="off" autocomplete="username" spellcheck="false"></label>
<label class="field"><span>Password</span><input type="password" name="password" id="pw" autocomplete="current-password" required></label>
<label class="field" id="codeWrap"${needCode ? "" : ' style="display:none"'}><span>Code from your authenticator app</span><input type="text" name="code" id="cd" inputmode="numeric" autocomplete="one-time-code" maxlength="8"></label>
<label class="field stay"><span>Stay signed in</span><select name="stay" id="stay"><option value="">12 hours</option><option value="1d">1 day</option><option value="7d">7 days</option><option value="30d">30 days</option><option value="1y">1 year</option><option value="never">Until I sign out</option></select></label>
<button class="btn go" id="go">Sign in</button>
</form></div>
<p class="foot">Add this page to your home screen to open it like an app.</p>
</div></div>
<script>(function(){var g=function(i){return document.getElementById(i)},f=g('f'),ln=g('ln'),pw=g('pw'),go=g('go'),st=g('stay');
var keep=function(k,v){try{localStorage.setItem(k,v)}catch(e){}},kept=function(k){try{return localStorage.getItem(k)||''}catch(e){return ''}};
st.value=kept('lgStay');if(!ln.value)ln.value=kept('lgName');(g('lg').getAttribute('data-code')==='1'&&pw.value?g('cd'):pw).focus();
var say=function(t,code){g('errText').textContent=t;g('err').style.display=t?'':'none';g('err').className='err'+(/^Now /.test(t)?' ask':'');if(code)g('codeWrap').style.display='';go.disabled=false;go.textContent='Sign in';(code?g('cd'):pw).focus();(code?g('cd'):pw).select()};
// Signs in without leaving the page, so the password stays typed when the authenticator code is asked for.
f.onsubmit=function(e){keep('lgStay',st.value);e.preventDefault();go.disabled=true;go.textContent='Signing in…';
 fetch('/login',{method:'POST',body:new URLSearchParams(new FormData(f)),redirect:'manual',credentials:'same-origin'}).then(function(r){
  if(r.type==='opaqueredirect'||r.redirected||r.ok){keep('lgName',ln.value.trim());if(location.pathname==='/')location.reload();else location.href='/'+location.hash;return}
  return r.text().then(function(t){var d=new DOMParser().parseFromString(t,'text/html'),x=d.getElementById('errText'),l=d.getElementById('lg');say(x?x.textContent:'Something went wrong. Try again.',!!l&&l.getAttribute('data-code')==='1')})
 }).catch(function(){say('No connection. Check the internet and try again.')})}})();</script>
</body></html>`;

export const dashboardPage = () => String.raw`<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#F6F7F9"><title>LockGuard</title>
<link rel="manifest" href="/manifest.webmanifest"><link rel="apple-touch-icon" href="/icon-192.png">
<meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-capable" content="yes">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&display=swap" media="print" onload="this.media='all'">
<script async src="https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.min.js"></script>
<style>${STYLE}</style></head>
<body>
<header class="bar"><div class="top"><a class="brand" href="#devices"><span class="logo"><svg viewBox="0 0 24 24" fill="#fff"><path d="M12,1L3,5v6c0,5.55 3.84,10.74 9,12 5.16,-1.26 9,-6.45 9,-12L21,5l-9,-4z"/></svg></span>LockGuard</a><div class="crumbs" id="crumbs"></div><span id="tools"></span><span id="srv"></span><span id="mode"></span><span class="who" id="who"></span><a class="out" href="/logout">Sign out</a></div></header><nav id="tabbar" aria-label="Main places"></nav>
<main id="main">Loading…</main>
<div id="snack"></div>
<script>
// Cloudflare's packer names functions with __name(...); the copies below need it here too (the Pi has none).
var __name=window.__name||function(f){return f};
${FUZZY_JS}
${ASSISTANT_JS}
const SETTINGS_INDEX=${JSON.stringify(SETTINGS_INDEX)};
const SETTINGS_SWITCHES=${JSON.stringify(SETTINGS_SWITCHES)};
const SETTINGS_CHOICES=${JSON.stringify(SETTINGS_CHOICES)};const ABE_MODEL=${JSON.stringify(ABE_MODEL)};
// Abe reading web pages, here in the browser (or the phone app): the Pi only passes the raw page along.
const ABE_KIT=(${ABE_READ_JS})(${JSON.stringify(ABE_LEXICON)});
// A public page's raw text: through the phone itself in the LockGuard app, or through the dashboard's server here.
function abeGet(url){
 if(window.LockGuardApp&&typeof window.LockGuardApp.abeFetch==='function')return new Promise(function(res){
  const id='f'+Date.now()+Math.floor(Math.random()*1e6);window.__abeFetchCb=window.__abeFetchCb||{};
  window.__abeFetched=window.__abeFetched||function(i,text){const f=window.__abeFetchCb[i];if(f){delete window.__abeFetchCb[i];f(text||'')}};
  window.__abeFetchCb[id]=res;setTimeout(function(){if(window.__abeFetchCb[id]){delete window.__abeFetchCb[id];res('')}},20000);
  try{window.LockGuardApp.abeFetch(url,id)}catch(e){delete window.__abeFetchCb[id];res('')}});
 if(/^https:\/\/en\.wikipedia\.org\//.test(url))return fetch(url).then(function(r){return r.ok?r.text():''}).catch(function(){return ''});
 return fetch('/api/abe/fetch?url='+encodeURIComponent(url),{credentials:'same-origin'}).then(function(r){return r.ok?r.json():{}}).then(function(j){return (j&&j.text)||''}).catch(function(){return ''})}
const BLOCK_PAGE_COLORS=${JSON.stringify(BLOCK_PAGE_COLORS)};
const LOOK=${JSON.stringify(LOOK)};
const BROWSER_PKGS=new Set(${JSON.stringify([...BROWSER_PACKAGES])});
/** A new app (or one installed with a code) held back by "new apps wait for you". */
function appWaiting(dv,p){return ((dv.applied&&dv.applied.pending)||[]).indexOf(p)>=0}
function isBrowserPkg(p){return BROWSER_PKGS.has(p)||/browser/i.test(p)}
/** Is this app's internet filtered? Apps are not, unless set to Filtered (browsers are, unless set to Not filtered). */
function appFiltered(c,p){if((c.filterSkipApps||[]).indexOf(p)>=0)return false;if(c.appsFilterDefault==='filter')return true;return (c.filterOnlyApps||[]).indexOf(p)>=0||isBrowserPkg(p)||/^com\.google\.android\.(youtube|apps\.youtube\.(music|kids))$/.test(p)}
const GROUP_PRESETS=${JSON.stringify({ games: APP_GROUPS.games.packages, social: APP_GROUPS.social.packages, messaging: APP_GROUPS.messaging.packages, video: APP_GROUPS.video.packages })};
const DAYS=['S','M','T','W','T','F','S'];
// Which pager page a device's detail view is on, kept across re-renders (e.g. typing in a search
// box) -- and in sessionStorage too, because a phone browser backgrounded for a minute or so often
// throws this whole tab away and reloads it fresh when you switch back, which looked like "it just
// goes back to Overview on its own" with nothing actually wrong.
let deviceSection=sessionStorage.getItem('deviceSection')||null,lastOpenId=sessionStorage.getItem('lastOpenId')||null;
/** Where the page was scrolled in each view, so going back lands where you were instead of at the top. */
const scrollMem={};let curViewKey='';
function viewKey(){return (location.hash||'')+'|'+(deviceSection||'')+'|'+(deviceSection&&subs?subs[deviceSection]||'':'')+'|'+(typeof appSel!=='undefined'&&appSel?appSel:'')+(uiMode==='simple'?'|'+(deviceSection?simpleTopic:simplePage):'')}
function rememberScroll(){try{scrollMem[viewKey()]=window.pageYOffset||0}catch(e){}}
function restoreScroll(y){const go=function(){try{window.scrollTo(0,y||0)}catch(e){}};go();setTimeout(go,60);setTimeout(go,250)}
function setDeviceSection(v){deviceSection=v;try{v?sessionStorage.setItem('deviceSection',v):sessionStorage.removeItem('deviceSection')}catch(e){}}
let deviceSearch='';
// A device page has 5 groups in a side menu, and each group has a few tabs along the top. Both the
// group and the tab are remembered (also in sessionStorage -- a phone browser backgrounded for a
// minute often throws the tab away and reloads it, which looked like "it goes back by itself").
let subs={};try{subs=JSON.parse(sessionStorage.getItem('subs')||'{}')||{}}catch(e){subs={}}
function saveSubs(){try{sessionStorage.setItem('subs',JSON.stringify(subs))}catch(e){}}
${UI_LAYOUT}
/** The settings a search finds, best first: [{t,g,s,d}] (t = setting, g/s = group and tab, d = what it is about). */
function searchSettings(q,extra,allowed){
 const seen=new Set(),scored=[];
 const all=SETTINGS_INDEX.map(function(e){return {t:e[0],g:e[1],s:e[2],d:e[3]||''}}).concat((extra||[]).map(function(e){return {t:e[0],g:e[1],s:e[2],d:''}}));
 for(const e of all){
  if(allowed&&!allowed(e.g))continue;
  const k=e.t+'|'+e.g+'|'+e.s;if(seen.has(k))continue;seen.add(k);
  const sc=Math.max(fuzzyScore(q,e.t,FUZZY_SYN),e.d?0.85*fuzzyScore(q,e.t+' '+e.d,FUZZY_SYN):0);
  if(sc>=0.6)scored.push([sc+(e.g==='overview'&&e.s==='actions'&&sc>=0.8?0.3:0),e])} // what can be done right now comes first
 scored.sort(function(a,b){return b[0]-a[0]||a[1].t.length-b[1].t.length});
 return scored.slice(0,14).map(function(x){return x[1]})}
/** "Browser › Filter level": where a search result lives. */
/** 1234567890 -> "12345 67890": a long recovery code, easier to read out and type. */
function fmtRecovery(c){return c&&/^\d{10}$/.test(c)?c.slice(0,5)+' '+c.slice(5):c}
function searchWhere(e){
 if(e.g==='@page')return 'Page';
 const G=GROUPS.find(function(x){return x.key===e.g});if(!G)return '';
 const S=(G.subs||[]).find(function(x){return x[0]===e.s});
 return G.label+(S?' › '+S[1]:'')}
/** After a search result opens its tab: scrolls to that setting and lights it up for a moment. */
function flashSetting(title){
 try{
  const want=String(title).trim();
  const own=[...document.querySelectorAll('#main [data-index]')].find(function(n){return n.getAttribute('data-index')===want});
  if(own){own.scrollIntoView({behavior:'smooth',block:'center'});own.classList.add('flash');setTimeout(function(){own.classList.remove('flash')},2200);return}
  const nodes=document.querySelectorAll('#main h2, #main .setting .grow > div:first-child, #main .setting > div:first-child');
  for(const n of nodes){if(String(n.textContent||'').replace(/\s+/g,' ').trim().replace(/\s*\(\d+\)$/,'')!==want)continue;
   for(let p=n.closest('details');p;p=p.parentElement&&p.parentElement.closest('details'))p.open=true; // folded: open it first
   const box=n.closest('.setting')||n.closest('.card')||n;
   box.scrollIntoView({behavior:'smooth',block:'center'});box.classList.add('flash');setTimeout(function(){box.classList.remove('flash')},2200);return}
 }catch(e){}}

let state=null,devices=[],browsers=[],windevices=[],clients=[],latest=null,tab='devices',openId=null,openBrowserId=null,openWinId=null,search='',sysAppSearch='';
function route(){const x=(location.hash||'#devices').slice(1);
 if(x.indexOf('device/')===0){tab='devices';openId=x.slice(7);openBrowserId=null;openWinId=null}
 else if(x.indexOf('browser/')===0){tab='devices';openBrowserId=x.slice(8);openId=null;openWinId=null}
 else if(x.indexOf('win/')===0){tab='devices';openWinId=x.slice(4);openId=null;openBrowserId=null}
 else{tab=x||'devices';openId=null;openBrowserId=null;openWinId=null}}
route();
// Explanations show two lines; tapping one shows the rest (and tapping again folds it).
document.addEventListener('click',function(e){const t=e.target&&e.target.closest?e.target.closest('.setting .grow>.mute,.card>.mute'):null;if(t&&!e.target.closest('a,button,input,select,textarea'))t.classList.toggle('open')});
const draft={},open={};

/* ---------- tiny DOM helpers (text only, never innerHTML) ---------- */
// append(nothing) writes the word "null" on the page; here it adds nothing.
if(typeof Element!=='undefined'){const add=Element.prototype.append;Element.prototype.append=function(){return add.apply(this,[...arguments].filter(function(x){return x!=null&&x!==false}))}}
function h(tag,attrs){const e=document.createElement(tag);attrs=attrs||{};
 for(const k in attrs){if(k==='class')e.className=attrs[k];else if(k.startsWith('on'))e[k]=attrs[k];else if(attrs[k]!==false&&attrs[k]!=null)e.setAttribute(k,attrs[k])}
 for(let i=2;i<arguments.length;i++){const c=arguments[i];if(c==null||c===false)continue;if(Array.isArray(c)){for(const x of c)if(x!=null&&x!==false)e.append(x);continue}e.append(c.nodeType?c:document.createTextNode(String(c)))}
 return e}
// Same white-on-red icon tiles as the phone app itself: these are the exact vector paths from
// android/app/src/main/res/drawable/ic_*_tile.xml (and ic_shield.xml), not lookalikes, so the
// dashboard's icons are pixel-for-pixel the same glyphs the app uses for the same sections. "doc"
// is the one icon the phone has no equivalent for (the dashboard's own Log page).
const SVGNS='http://www.w3.org/2000/svg';
const ICONS={
 lock:'M18,8h-1L17,6c0,-2.76 -2.24,-5 -5,-5S7,3.24 7,6v2L6,8c-1.1,0 -2,0.9 -2,2v10c0,1.1 0.9,2 2,2h12c1.1,0 2,-0.9 2,-2L20,10c0,-1.1 -0.9,-2 -2,-2zM12,17c-1.1,0 -2,-0.9 -2,-2s0.9,-2 2,-2 2,0.9 2,2 -0.9,2 -2,2zM15.1,8L8.9,8L8.9,6c0,-1.71 1.39,-3.1 3.1,-3.1 1.71,0 3.1,1.39 3.1,3.1v2z',
 unlock:'M12,17c1.1,0 2,-0.9 2,-2s-0.9,-2 -2,-2 -2,0.9 -2,2 0.9,2 2,2zM18,8h-1L17,6c0,-2.76 -2.24,-5 -5,-5S7,3.24 7,6h1.9c0,-1.71 1.39,-3.1 3.1,-3.1 1.71,0 3.1,1.39 3.1,3.1v2L6,8c-1.1,0 -2,0.9 -2,2v10c0,1.1 0.9,2 2,2h12c1.1,0 2,-0.9 2,-2L20,10c0,-1.1 -0.9,-2 -2,-2z',
  moon:'M12,3c-4.97,0 -9,4.03 -9,9s4.03,9 9,9 9,-4.03 9,-9c0,-0.46 -0.04,-0.92 -0.1,-1.36 -0.98,1.37 -2.58,2.26 -4.4,2.26 -2.98,0 -5.4,-2.42 -5.4,-5.4 0,-1.81 0.89,-3.42 2.26,-4.4C12.92,3.04 12.46,3 12,3z',
  school:'M5,13.18v4L12,21l7,-3.82v-4L12,17l-7,-3.82zM12,3L1,9l11,6 9,-4.91V17h2V9L12,3z',
  pausebars:'M6,19h4L10,5L6,5v14zM14,5v14h4L18,5h-4z',
  resume:'M8,5v14l11,-7z',
  apps:'M4,8h4L8,4L4,4v4zM10,20h4v-4h-4v4zM4,20h4v-4L4,16v4zM4,14h4v-4L4,10v4zM10,14h4v-4h-4v4zM16,4v4h4L20,4h-4zM10,8h4L14,4h-4v4zM16,14h4v-4h-4v4zM16,20h4v-4h-4v4z',
 globe:'M12,2C6.48,2 2,6.48 2,12s4.48,10 10,10 10,-4.48 10,-10S17.52,2 12,2zM18.92,8h-2.95c-0.32,-1.25 -0.78,-2.45 -1.38,-3.56C16.57,5.14 18.03,6.35 18.92,8zM12,4.04c0.83,1.2 1.48,2.53 1.91,3.96h-3.82C10.52,6.57 11.17,5.24 12,4.04zM4.26,14C4.1,13.36 4,12.69 4,12s0.1,-1.36 0.26,-2h3.38C7.56,10.66 7.5,11.33 7.5,12s0.06,1.34 0.14,2L4.26,14zM5.08,16h2.95c0.32,1.25 0.78,2.45 1.38,3.56C7.43,18.86 5.97,17.65 5.08,16zM8.03,8L5.08,8c0.89,-1.65 2.35,-2.86 4.33,-3.56C8.81,5.55 8.35,6.75 8.03,8zM12,19.96c-0.83,-1.2 -1.48,-2.53 -1.91,-3.96h3.82C13.48,17.43 12.83,18.76 12,19.96zM14.34,14L9.66,14C9.57,13.34 9.5,12.68 9.5,12s0.07,-1.34 0.16,-2h4.68c0.09,0.66 0.16,1.32 0.16,2S14.43,13.34 14.34,14zM14.59,19.56c0.6,-1.11 1.06,-2.31 1.38,-3.56h2.95C18.03,17.65 16.57,18.86 14.59,19.56zM16.36,14c0.08,-0.66 0.14,-1.33 0.14,-2s-0.06,-1.34 -0.14,-2h3.38C19.9,10.64 20,11.31 20,12s-0.1,1.36 -0.26,2L16.36,14z',
 key:'M12.65,10C11.83,7.67 9.61,6 7,6c-3.31,0 -6,2.69 -6,6s2.69,6 6,6c2.61,0 4.83,-1.67 5.65,-4H17v4h4v-4h2v-4H12.65zM7,14c-1.1,0 -2,-0.9 -2,-2c0,-1.1 0.9,-2 2,-2s2,0.9 2,2C9,13.1 8.1,14 7,14z',
 message:'M20,2L4,2c-1.1,0 -2,0.9 -2,2v18l4,-4h14c1.1,0 2,-0.9 2,-2L22,4c0,-1.1 -0.9,-2 -2,-2zM6,9h12v2L6,11L6,9zM14,14L6,14v-2h8v2zM18,8L6,8L6,6h12v2z',
 device:'M17,19L7,19L7,5h10v14zM17,1L7,1c-1.1,0 -2,0.9 -2,2v18c0,1.1 0.9,2 2,2h10c1.1,0 2,-0.9 2,-2L19,3c0,-1.1 -0.9,-2 -2,-2z',
 home:'M10,20v-6h4v6h5v-8h3L12,3 2,12h3v8z',lock:'M18,8h-1V6c0,-2.76 -2.24,-5 -5,-5S7,3.24 7,6v2H6c-1.1,0 -2,0.9 -2,2v10c0,1.1 0.9,2 2,2h12c1.1,0 2,-0.9 2,-2V10c0,-1.1 -0.9,-2 -2,-2zM9,6c0,-1.66 1.34,-3 3,-3s3,1.34 3,3v2H9V6z',more:'M3,18h18v-2H3v2zM3,13h18v-2H3v2zM3,6v2h18V6H3z',
 phone:'M6.62,10.79c1.44,2.83 3.76,5.14 6.59,6.59l2.2,-2.2c0.27,-0.27 0.67,-0.36 1.02,-0.24 1.12,0.37 2.33,0.57 3.57,0.57 0.55,0 1,0.45 1,1V20c0,0.55 -0.45,1 -1,1 -9.39,0 -17,-7.61 -17,-17 0,-0.55 0.45,-1 1,-1h3.5c0.55,0 1,0.45 1,1 0,1.25 0.2,2.45 0.57,3.57 0.11,0.35 0.03,0.74 -0.25,1.02l-2.2,2.2z',
 shield:'M12,1L3,5v6c0,5.55 3.84,10.74 9,12 5.16,-1.26 9,-6.45 9,-12L21,5l-9,-4z',
 wifi:'M1,9l2,2c4.97,-4.97 13.03,-4.97 18,0l2,-2C16.93,2.93 7.08,2.93 1,9zM9,17l3,3 3,-3C13.35,15.34 10.66,15.34 9,17zM5,13l2,2c2.76,-2.76 7.24,-2.76 10,0l2,-2C15.14,9.14 8.87,9.14 5,13z',
 update:'M19,13c0,3.87 -3.13,7 -7,7 -3.87,0 -7,-3.13 -7,-7 0,-3.83 3.08,-6.94 6.9,-7l0,2.02c-2.7,0.07 -4.9,2.3 -4.9,4.98 0,2.76 2.24,5 5,5 2.76,0 5,-2.24 5,-5 0,-1.27 -0.49,-2.42 -1.27,-3.3l-1.48,1.48 0,-5.5 5.5,0 -1.69,1.69c1.17,1.28 1.94,2.96 1.94,4.63z',
 doc:'M14,2H6c-1.1,0 -1.99,0.9 -1.99,2L4,20c0,1.1 0.89,2 1.99,2H18c1.1,0 2,-0.9 2,-2L20,8l-6,-6zM13,9L13,3.5L18.5,9L13,9z',
 clock:'M11.99,2C6.47,2 2,6.48 2,12s4.47,10 9.99,10C17.52,22 22,17.52 22,12S17.52,2 11.99,2zM12,20c-4.42,0 -8,-3.58 -8,-8s3.58,-8 8,-8 8,3.58 8,8 -3.58,8 -8,8zM12.5,7H11v6l5.25,3.15 0.75,-1.23 -4.5,-2.67z',
 image:'M21,19V5c0,-1.1 -0.9,-2 -2,-2H5c-1.1,0 -2,0.9 -2,2v14c0,1.1 0.9,2 2,2h14c1.1,0 2,-0.9 2,-2zM8.5,13.5l2.5,3.01L14.5,12l4.5,6H5l3.5,-4.5z',
 search:'M15.5,14h-0.79l-0.28,-0.27C15.41,12.59 16,11.11 16,9.5 16,5.91 13.09,3 9.5,3S3,5.91 3,9.5 5.91,16 9.5,16c1.61,0 3.09,-0.59 4.23,-1.57l0.27,0.28v0.79l5,4.99L20.49,19l-4.99,-5zM9.5,14C7.01,14 5,11.99 5,9.5S7.01,5 9.5,5 14,7.01 14,9.5 11.99,14 9.5,14z',
 battery:'M15.67,4H14V2h-4v2H8.33C7.6,4,7,4.6,7,5.33v15.33C7,21.4,7.6,22,8.33,22h7.33c0.74,0,1.34,-0.6,1.34,-1.33V5.33C17,4.6,16.4,4,15.67,4z'};
function svgIcon(name,fill){const s=document.createElementNS(SVGNS,'svg');s.setAttribute('viewBox','0 0 24 24');s.setAttribute('fill',fill||'#fff');
 const p=document.createElementNS(SVGNS,'path');p.setAttribute('d',ICONS[name]||'');s.append(p);return s}
/** act: ['Undo', what it does]. */
function snack(t,bad,act){const s=document.getElementById('snack');s.textContent=t;if(act){const b=h('button',{type:'button'},act[0]);b.onclick=function(){s.style.display='none';act[1]()};s.append(b)}s.style.background=bad?'var(--error)':'';s.style.color=bad?'#fff':'';s.style.display='block';clearTimeout(snack.t);snack.t=setTimeout(function(){s.style.display='none'},act?10000:4500)}
/** The small first page asks for these lists while the rest of it is still on its way (see dashboardShell). */
function early(path){const E=window.__early,p=E&&E[path];if(!p)return null;delete E[path];return p.catch(function(){return fetch(path)})}
async function call(method,path,body){
 const r=await (method==='GET'&&early(path))||await fetch(path,{method:method,headers:{'content-type':'application/json'},body:body&&JSON.stringify(body)});
 const d=await r.json().catch(function(){return{}});
 if(r.status===401)location.reload();
 if(!r.ok){const e=new Error(d.error||r.statusText);e.conflict=!!d.conflict;throw e}return d}
function btn(label,cls,fn){const b=h('button',{class:'btn '+(cls||'')},label);
 b.onclick=async function(){b.disabled=true;try{await fn()}catch(e){snack(e.message,1)}b.disabled=false};return b}
function ago(t){if(!t)return 'never';const m=Math.round((Date.now()-t)/60000);return m<1?'just now':m<60?m+' min ago':m<1440?Math.round(m/60)+' h ago':Math.round(m/1440)+' d ago'}
function sw(checked,onchange){const i=h('input',{type:'checkbox'});i.checked=!!checked;i.onchange=function(){onchange(i.checked)};return h('label',{class:'sw'},i,h('i'))}

/* ---------- pick an image and shrink it to a small PNG (so uploads stay tiny) ---------- */
const iconVer={};
function pickImage(maxSide,square){
 return new Promise(function(resolve){
  const inp=h('input',{type:'file',accept:'image/*',style:'display:none'});document.body.append(inp);
  inp.onchange=async function(){
   const f=inp.files[0];inp.remove();if(!f){resolve(null);return}
   try{
    const bmp=await createImageBitmap(f);
    let w=bmp.width,hh=bmp.height;const k=Math.min(1,maxSide/Math.max(w,hh));
    const c=document.createElement('canvas');
    if(square){c.width=maxSide;c.height=maxSide;const g=c.getContext('2d');const sc=Math.min(maxSide/w,maxSide/hh);const dw=w*sc,dh=hh*sc;g.drawImage(bmp,(maxSide-dw)/2,(maxSide-dh)/2,dw,dh)}
    else{c.width=Math.max(1,Math.round(w*k));c.height=Math.max(1,Math.round(hh*k));c.getContext('2d').drawImage(bmp,0,0,c.width,c.height)}
    c.toBlob(function(b){resolve(b)},'image/png')
   }catch(e){snack('Could not read that image.',1);resolve(null)}};
  inp.click()})}
async function putImage(path,blob){const r=await fetch(path,{method:'PUT',body:blob});const j=await r.json().catch(function(){return{}});if(!r.ok)throw new Error(j.error||'Upload failed')}

/* ---------- dialog (resolves to the typed values, or null if cancelled) ---------- */
function ask(title,fields,okLabel,note){
 return new Promise(function(resolve){
  const dlg=h('dialog',{class:'m3dlg'});const inputs={},customs={};
  dlg.append(h('h2',null,title));if(note)dlg.append(h('div',{class:'mute small'},note));
  for(const f of fields){
   dlg.append(h('label',null,f.label));let el;
   if(f.options){el=h('select');for(const o of f.options)el.append(new Option(o[1],o[0]));el.value=String(f.value==null?f.options[0][0]:f.value)}
   else{el=h('input',{type:f.type||'text',placeholder:f.placeholder||'',maxlength:f.max||null});el.value=f.value||''}
   inputs[f.key]=el;dlg.append(el);
   // A drop-down that asks "how long" also lets you type any amount (minutes, hours or days).
   if(f.options&&f.custom!==false&&/how long|duration|how much/i.test(f.label||'')){
    el.append(new Option('Custom…','__custom'));
    const num=h('input',{type:'number',min:'1',placeholder:'amount',style:'width:110px'}),unit=h('select',{style:'width:auto'});
    for(const u of [['1','minutes'],['60','hours'],['1440','days']])unit.append(new Option(u[1],u[0]));
    const cbox=h('div',{class:'row',style:'display:none;justify-content:flex-start;margin-top:8px'},num,unit);dlg.append(cbox);
    el.onchange=function(){cbox.style.display=el.value==='__custom'?'flex':'none';if(el.value==='__custom')num.focus()};
    customs[f.key]={num:num,unit:unit,max:f.maxMinutes||10080}}}
  let done=false;const finish=function(v){if(done)return;done=true;dlg.close();dlg.remove();resolve(v)};
  const ok=h('button',{class:'btn'},okLabel||'OK');
  ok.onclick=function(){const v={};for(const k in inputs){
   if(customs[k]&&inputs[k].value==='__custom'){const mins=Math.round(Number(customs[k].num.value)*Number(customs[k].unit.value));if(!(mins>=1)){customs[k].num.focus();return}v[k]=String(Math.min(mins,customs[k].max))}
   else v[k]=inputs[k].value}finish(v)};
  const cancel=h('button',{class:'btn outline'},'Cancel');cancel.onclick=function(){finish(null)};
  dlg.addEventListener('cancel',function(e){e.preventDefault();finish(null)});
  dlg.append(h('div',{class:'row'},cancel,ok));document.body.append(dlg);dlg.showModal();
  const first=dlg.querySelector('input,select');if(first)first.focus()})}

/* ---------- data ---------- */
// The server needs a moment to answer, a Raspberry Pi over a slow line a second or more. An answer that was asked for before the last change made
// here is older than the page: taken over, the change would vanish from the page, and the next change to the same list would then undo it on the
// server too ("I had to press it ten times").
const saving={},changedAt={},answered={},tags={};
/** Asks for a list. old: what the page has of it now; what was changed here meanwhile stays as it is on the page. */
async function askList(path,old){
 const asked=Date.now(),r=await early(path)||await fetch(path,{headers:tags[path]?{'if-none-match':tags[path]}:{}});
 if(r.status===304)return old(); // nothing new
 const got=await r.json().catch(function(){return {}});
 if(r.status===401)location.reload();
 if(!r.ok)throw new Error(got.error||r.statusText);
 const have=old();
 if(!Array.isArray(got)||asked<(answered[path]||0))return have; // a later question was answered first
 answered[path]=asked;let kept=false;
 const list=got.map(function(x){const mine=saving[x.id]||(changedAt[x.id]||0)>=asked?have.find(function(y){return y.id===x.id}):null;if(mine)kept=true;return mine||x});
 tags[path]=kept?'':(r.headers&&r.headers.get('etag'))||'';
 return stampBase(list.filter(function(x){return !x.__base})),list}
/** Is there something new to see? When a phone was last heard from counts by the minute, whether it is online at once. */
function looks(list){return JSON.stringify(list,function(k,v){return k==='__base'||k==='lastSeen'?undefined:v})+(list||[]).map(function(x){return x.lastSeen?(isOnline(x)?'on':'off')+ago(x.lastSeen):''}).join()}
// Never redraw between pressing and letting go: the press would be lost.
let pressing=false,pressedAt=0;
if(document.addEventListener){
 document.addEventListener('pointerdown',function(){pressing=true;pressedAt=Date.now()},true);
 for(const t of ['pointerup','pointercancel'])document.addEventListener(t,function(){pressing=false;pressedAt=Date.now()},true)}
function busyHand(){return pressing&&Date.now()-pressedAt<8000||Date.now()-pressedAt<700}
const DEVICES=function(){return devices},BROWSERS=function(){return browsers},WINDEVICES=function(){return windevices};
async function load(){
 const got=await Promise.all([call('GET','/api/state'),askList('/api/devices',DEVICES),askList('/api/browsers',BROWSERS),askList('/api/windevices',WINDEVICES)]);
 state=got[0];devices=got[1];browsers=got[2];windevices=got[3];
 for(const b of browsers)b.isBrowser=true;
 if(state.session.role==='admin'&&!state.session.answerOnly)clients=await call('GET','/api/clients');
 render();
 call('GET','/api/latest-agent').then(function(r){if(JSON.stringify(r.latest)!==JSON.stringify(latest)){latest=r.latest;render()}}).catch(function(){})}
async function saveConfigFor(d,msg){
 saving[d.id]=(saving[d.id]||0)+1;
 try{const r=await sendConfig(d,msg);changedAt[d.id]=Date.now();
  for(const x of devices.concat(browsers))if(x.id===d.id&&x!==d&&x.config===d.config)x.__base=d.__base;
  return r}
 catch(e){changedAt[d.id]=0;for(const k in tags)tags[k]='';throw e} // not saved: the page gets the real settings back
 finally{saving[d.id]--}}
/** Two rules that contradict each other: said in a box, because it has to be read. */
function conflictBox(text){
 const dlg=h('dialog',{class:'m3dlg'}),ok=btn('OK','',function(){dlg.close();dlg.remove()});
 dlg.append(h('h2',null,'These don’t go together'),h('div',{class:'mute',style:'margin:4px 0 16px;line-height:1.45'},text.replace(/^Not saved\. /,'')+' Nothing was saved. Change one of the two first.'),h('div',{class:'row',style:'justify-content:flex-end'},ok));
 document.body.append(dlg);if(dlg.showModal)dlg.showModal()}
/** Puts a change {key: value, key: null = take out} into these settings. */
function putPatch(o,p){for(const k of Object.keys(p||{})){const v=p[k];if(v===null)delete o[k];else if(v&&typeof v==='object'&&!Array.isArray(v)){if(!o[k]||typeof o[k]!=='object'||Array.isArray(o[k]))o[k]={};putPatch(o[k],v)}else o[k]=v}return o}
async function sendConfig(d,msg){
 if(d.isWindows){const r=await call('PUT','/api/windevices/'+d.id+'/config',{config:d.config,filterOn:d.filterOn,win:d.win});snack(msg||'Saved. The computer applies it within a minute.');return r}
 // Only what was changed on this page goes to the server, on top of the newest settings: an older page never undoes a newer change.
 const now=JSON.parse(JSON.stringify(d.config)),base=d.__base?JSON.parse(d.__base):null;
 let r;
 try{r=await call('PUT',(d.isBrowser?'/api/browsers/':'/api/devices/')+d.id+'/config',base?{__mergePatch:mergePatch(base,now)}:now)}
 catch(e){if(e.conflict){if(base)d.config=base;conflictBox(e.message);e.message='Not saved.'}throw e}
 // What had to change along with it (fits.js) is on this page too, and Undo takes both back.
 if(r&&r.patch){putPatch(d.config,r.patch);putPatch(now,r.patch)}
 if(r&&r.misfits)d.misfits=r.misfits;
 const also=d.also=r&&r.also||[];if(also.length)msg=(msg||'Saved.')+' '+also.join(' ');
 d.__base=JSON.stringify(now);
 const u=base?keepUndo(d,(r&&r.changes||[]).join(' · ')||msg||'Saved',base,now):null;
 snack(msg||'Saved. Phones update '+pickup()+'.',0,u?['Undo',function(){takeBack(u)}]:null);return r}
/** What was changed on this page, newest last, with what puts the old values back. Kept until the browser is closed; older ones are in the history of the phone. */
let undoList=[];try{undoList=JSON.parse(sessionStorage.getItem('undoList')||'[]')}catch(e){}
function keepUndo(d,text,base,now){
 const back=mergePatch(now,base);if(!back||!Object.keys(back).length)return null;
 const u={dev:d.id,path:(d.isBrowser?'/api/browsers/':'/api/devices/')+d.id+'/config',text:String(text).slice(0,200),back:back,at:Date.now()};
 undoList=undoList.concat([u]).slice(-15);saveUndo();return u}
function saveUndo(){try{sessionStorage.setItem('undoList',JSON.stringify(undoList))}catch(e){}}
/** Puts back what one change changed; anything changed since on something else stays. */
async function takeBack(u){
 try{await call('PUT',u.path,{__mergePatch:u.back});undoList=undoList.filter(function(x){return x.at!==u.at||x.dev!==u.dev});saveUndo();snack('Taken back. The phone picks it up '+pickup()+'.')}catch(e){snack(e.message,1)}
 await load()}
/** The settings as the page got them, to send only what changes (see saveConfigFor). */
function stampBase(list){for(const x of list||[])if(x&&x.config)x.__base=JSON.stringify(x.config);return list}
/** A JSON merge patch from a to b: changed keys, null for removed ones, objects key by key. */
function mergePatch(a,b){if(!b||typeof b!=='object'||Array.isArray(b))return b;const isObj=function(x){return x&&typeof x==='object'&&!Array.isArray(x)};const out={};
 for(const k of Object.keys(a||{}))if(!(k in b))out[k]=null;
 for(const k of Object.keys(b)){const x=(a||{})[k],y=b[k];if(JSON.stringify(x)===JSON.stringify(y))continue;out[k]=isObj(x)&&isObj(y)?mergePatch(x,y):y}
 return out}

/* ---------- shell ---------- */
// Everything is sandboxed to its own thing: the top bar only ever says "Devices". Apps and Sites
// live inside each device's (or Browser's) own page, scoped to it. Codes and Settings are the only
// truly account-wide things with nowhere specific to live, so they're reached from a button on the
// bare list instead of a permanent tab.
function setCrumbs(parts){
 if(state&&state.session&&state.session.phone)parts=parts.filter(function(p){return p[1]!=='devices'}); // the phone app shows one phone: no list to go back to
 const c=document.getElementById('crumbs');c.textContent='';
 parts.forEach(function(p,i){
  if(i)c.append(h('span',{class:'sep'},'/'));
  if(p[1]){const a=h('a',{href:typeof p[1]==='string'?'#'+p[1]:'#devices'},p[0]);a.onclick=function(e){if(e&&e.preventDefault)e.preventDefault();if(typeof p[1]==='function')p[1]();else location.hash=p[1]};c.append(a)}else c.append(h('b',null,p[0]))})}
function pageHead(m,title,sub){m.append(h('div',{class:'pagehead'},h('div',{class:'grow'},h('h1',null,title),sub?h('div',{class:'sub'},sub):null)))}
function render(){renderPage();renderTabbar();keepTabsInView();switchTexts(document);abeFab()}
/** "Computer view" (More, on a phone): the page laid out as wide as on a computer and shrunk to fit. Remembered in this browser. */
function wideView(){try{return localStorage.getItem('wideView')==='1'}catch(e){return false}}
function applyWide(){try{const v=document.querySelector('meta[name=viewport]');if(v)v.content=wideView()?'width=1000':'width=device-width,initial-scale=1'}catch(e){}}
applyWide();
/** The bottom tabs on a phone: the places used most; the rest is one tap away under More. (Hidden on a computer.) */
function renderTabbar(){
 const el=document.getElementById('tabbar');if(!el||!state)return;el.textContent='';if(state.session&&state.session.answerOnly){el.style.display='none';return}
 const d=tab==='devices'&&openId?devices.find(function(x){return x.id===openId}):null;
 try{document.body.classList.toggle('insec',!!d&&!!deviceSection&&deviceSection!=='overview')}catch(e){}
 const add=function(icon,label,on,n,go){const b=h('button',{type:'button',class:on?'on':''},svgIcon(icon,'currentColor'),h('span',null,label));if(n)b.append(h('span',{class:'badge'},String(n)));b.onclick=go;el.append(b)};
 if(d){
  const simple=uiMode==='simple',on=function(sec,p){return simple&&!deviceSection?simplePage===p:deviceSection===sec},listed=simple&&!deviceSection&&(simplePage==='all'||simplePage.indexOf('c:')===0),home=newish()?!deviceSection&&!listed&&!(simple&&['apps','time','web'].indexOf(simplePage)>=0):(!deviceSection||deviceSection==='overview');
  const nHome=(d.messages||[]).length+(d.appRequests||[]).length+(d.siteRequests||[]).length;
  add('home','Home',home,nHome,function(){if(simple)openSimple('');else if(newish())backHome();else goTo('overview')});
  if(can('apps'))add('apps','Apps',on('apps','apps')||listed&&simplePage==='c:apps',0,function(){goOrSimple('apps','apps')});
  if(can('time'))add('clock','Time',on('time','time'),0,function(){goOrSimple('time','time')});
  if(can('browser'))add('globe','Websites',on('browser','web'),0,function(){goOrSimple('browser','web')});
  add('more','More',!home&&(listed?simplePage!=='c:apps':!(simple&&!deviceSection))&&!on('apps')&&!on('time')&&!on('browser'),0,function(){moreSheet(d)});
 }else{
  const nReq=devices.concat(browsers,windevices).reduce(function(n,x){return n+(x.appRequests||[]).length+(x.siteRequests||[]).length+(x.messages||[]).length},0);
  add('device','Phones',tab==='devices',0,function(){location.hash='devices'});
  add('message','Requests',tab==='requests',nReq,function(){location.hash='requests'});
  if(state.session&&state.session.role==='admin')add('shield','Settings',tab==='settings',0,function(){location.hash='settings'});
  add('more','More',['devices','requests','settings'].indexOf(tab)<0,0,function(){moreSheet(null)});
 }}
/** Everything that has no tab of its own, as a list over the page. */
function moreSheet(d){
 const card=h('div',{class:'card'},h('h2',null,'More'));let list=null;const part=function(t){list=h('div',{class:'morelist'});card.append(h('h3',{class:'morepart'},t),list)};
 const sheet=appSheet(card,function(){sheet.remove()});sheetTop=0;
 const row=function(icon,label,go){const b=h('button',{type:'button'},svgIcon(icon,'currentColor'),h('span',null,label));b.onclick=function(){sheet.remove();go()};list.append(b)};
 if(d){part(d.name||'This phone');if(inSimple(d)){for(const C of CATS)if(['apps','time','web'].indexOf(C[0])<0&&TOPICS.some(function(t){return t[0]===C[0]&&topicOpen(t)}))row(C[1],C[2],function(){openSimple(C[4])});row('more','All settings',function(){openSimple('all')})}
  else for(const g of GROUPS)if(['overview','apps','time','browser'].indexOf(g.key)<0&&can(g.key))row(g.icon,g.label,function(){goTo(g.key)});}
 const admin=state.session&&state.session.role==='admin',inApp=state.session&&state.session.phone;
 if(!inApp){
  part('Every phone');
  if(d)row('device','All phones',function(){location.hash='devices'});
  row('apps','Add a device',function(){location.hash='codes'});
  row('update','Downloads',function(){location.hash='codes';setTimeout(function(){const x=document.getElementById('downloads');if(x)x.scrollIntoView({behavior:'smooth'})},120)});
  row('device','Recently deleted',function(){location.hash='deleted'});
  if(admin){row('message','Activity',function(){location.hash='audit'});row('apps','Templates',function(){location.hash='templates'});row('device','Families',function(){location.hash='clients'});if(d)row('shield','Settings',function(){location.hash='settings'})}
  row('wifi','Server',function(){location.hash='server'})}
 part('This dashboard');
 for(const o of LOOKS)if(o[0]!==uiMode)row('home','Switch to the '+o[1]+' look',function(){setUiMode(o[0])});
 row('device',wideView()?'Phone view':'Computer view (small, everything at once)',function(){try{localStorage.setItem('wideView',wideView()?'0':'1')}catch(e){}applyWide();render()});
 row('shield',inApp?'Close':'Sign out',function(){if(inApp&&window.LockGuardApp)window.LockGuardApp.close();else location.href='/logout'});
 document.body.append(sheet)}
/** Abe's face: a drawn likeness (short brown hair, clear glasses, smile, navy shirt) on black. */
const ABE_SVG='<svg viewBox="8 7 48 48" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><rect x="0" y="0" width="64" height="64" fill="#111"/><path d="M9 64c2-11 11-16 23-16s21 5 23 16z" fill="#22315f"/><path d="M24 49.5c2.4 1.6 5 2.3 8 2.3s5.6-.7 8-2.3" stroke="#1a254a" stroke-width="1.4" fill="none"/><rect x="27" y="39" width="10" height="10" rx="4" fill="#e3b08c"/><circle cx="20" cy="31" r="3.2" fill="#e9b896"/><circle cx="44" cy="31" r="3.2" fill="#e9b896"/><ellipse cx="32" cy="30" rx="12" ry="13.5" fill="#f0c4a2"/><path d="M19.6 27.5c-.6-9.5 5.4-15.3 12.6-15.3 7.6 0 13.3 5 12.2 14.6-1.6-3.6-5.4-6.4-12.3-6.4-6.4 0-10.4 2.6-12.5 7.1z" fill="#5b3a25"/><path d="M23.5 25.6c1.6-.7 3.5-.8 5.2-.3M35.3 25.3c1.7-.5 3.6-.4 5.2.3" stroke="#4a2f1f" stroke-width="1.3" stroke-linecap="round" fill="none"/><rect x="21.8" y="27" width="9" height="6.6" rx="2.4" fill="rgba(255,255,255,.12)" stroke="#e8eef3" stroke-width="1.05"/><rect x="33.2" y="27" width="9" height="6.6" rx="2.4" fill="rgba(255,255,255,.12)" stroke="#e8eef3" stroke-width="1.05"/><path d="M30.8 29.4h2.4" stroke="#eef3f7" stroke-width="1.3"/><circle cx="26.3" cy="30.4" r="1.1" fill="#2b1d14"/><circle cx="37.7" cy="30.4" r="1.1" fill="#2b1d14"/><path d="M31.2 33.2c-.4 1.3-.2 2.3.9 2.5" stroke="#d39c7b" stroke-width="1.1" fill="none" stroke-linecap="round"/><path d="M26.6 37.4c3.1 2.9 7.7 2.9 10.8 0" stroke="#8d4a3c" stroke-width="1.6" fill="#fff" stroke-linecap="round"/></svg>';
let abeOpen=!!window.AbeAiApp||!!stash('abeSay'); // the Abe AI app opens straight to Abe
/** A few words kept over a reload of this tab. Read without a second value. */
function stash(k,v){try{if(v===undefined)return sessionStorage.getItem(k)||'';if(v)sessionStorage.setItem(k,v);else sessionStorage.removeItem(k)}catch(e){}return ''}
/** Is there a newer version of this page on the server? A page left open for hours kept the old Abe. Once per version, so it can never go round and round. */
async function pageIsOld(){
 if(!window.__page||typeof fetch!=='function')return false;
 try{const r=await Promise.race([fetch('/app/now',{cache:'no-store'}),new Promise(function(x){setTimeout(function(){x(null)},1500)})]);if(!r||!r.ok)return false;
  const now=(await r.text()).trim();if(!now||now===window.__page||stash('pageFor')===now)return false;stash('pageFor',now);return true}catch(e){return false}}
window.__abeToggle=function(){abeOpen=!abeOpen;abeFab()};
/** Abe's own script is a third of everything and only needed for talking to him: fetched when his chat is opened. */
function needAbe(){return typeof assistantReply==='function'||!window.__late?Promise.resolve():window.__late()}
/** The floating Abe button on a phone's pages, and its chat panel. */
function abeFab(){
 // Abe: on the Pi, and inside the LockGuard app (on the phone) whichever server answered; not in a browser on Cloudflare.
 const abeHere=state&&(state.assistant||typeof window.LockGuardApp!=='undefined'||!!window.AbeAiApp);
 const d=tab==='devices'&&openId&&abeHere?devices.find(function(x){return x.id===openId}):null;
 let fab=document.getElementById('abeFab'),panel=document.getElementById('abePanel');
 if(!fab){fab=document.createElement('button');fab.id='abeFab';fab.type='button';fab.title='Ask Abe';fab.setAttribute('aria-label','Ask Abe, your assistant');fab.innerHTML=ABE_SVG;
  abeDrag(fab);document.body.append(fab)}
 if(!panel){panel=document.createElement('div');panel.id='abePanel';document.body.append(panel)}
 // In the Abe AI app Abe is everywhere: with no phone open, he first asks which phone it's about.
 const pick=!d&&!!window.AbeAiApp&&Array.isArray(devices)&&devices.length>0;
 if(pick&&abeOpen&&devices.length===1){location.hash='#device/'+devices[0].id;return}
 fab.style.display=d||pick?'':'none';fab.classList.toggle('open',abeOpen&&(!!d||pick));
 abePlace(fab,panel);
 if(pick&&abeOpen){panel.textContent='';panel.style.display='';
  const x=h('button',{type:'button',class:'abeX','aria-label':'Close'},'×');x.onclick=function(){abeOpen=false;abeFab()};
  const list=h('div',{class:'card'},h('h2',null,'Which phone is this about?'),h('div',{class:'mute'},'Pick a phone and tell me what you need. You can switch phones any time.'));
  devices.forEach(function(x2){const b=h('button',{type:'button',class:'btn tonal',style:'display:block;width:100%;margin-top:8px;text-align:left'},x2.name||x2.id);b.onclick=function(){location.hash='#device/'+x2.id};list.append(b)});
  panel.append(x,list);return}
 if(!d||!abeOpen){panel.style.display='none';panel.textContent='';return}
 // Rebuilt with the phone's latest settings; what was being typed (and the cursor) stays.
 const typing=document.activeElement&&panel.contains(document.activeElement)&&document.activeElement.tagName==='INPUT';
 const wasOpen=panel.style.display!=='none'&&panel.childNodes.length>0,oldTop=panel.scrollTop,atEnd=panel.scrollHeight-panel.scrollTop-panel.clientHeight<60;
 panel.textContent='';panel.style.display='';
 const close=h('button',{type:'button',class:'abeX','aria-label':'Close'},'×');close.onclick=function(){abeOpen=false;abeFab()};
 panel.append(close);
 if(window.AbeAiApp&&devices.length>1){const sw=h('button',{type:'button',class:'btn tonal',style:'margin:0 0 8px;padding:4px 12px'},'About: '+(d.name||d.id)+' · switch phone');sw.onclick=function(){location.hash='#devices'};panel.append(sw)}
 needAbe().catch(function(){}); // his words start coming while you type
 panel.append(assistantCard(d));
 if(typing){const inp=panel.querySelector('input');if(inp){inp.focus();inp.setSelectionRange(inp.value.length,inp.value.length)}}}
/** Abe's button can be dragged anywhere; a tap (no drag) opens or closes the chat. The spot is remembered. */
function abeDrag(fab){
 let start=null,moved=false;
 fab.addEventListener('pointerdown',function(e){start={x:e.clientX,y:e.clientY,l:fab.offsetLeft,t:fab.offsetTop};moved=false;fab.setPointerCapture(e.pointerId)});
 fab.addEventListener('pointermove',function(e){if(!start)return;const dx=e.clientX-start.x,dy=e.clientY-start.y;
  if(!moved&&Math.abs(dx)+Math.abs(dy)<8)return;moved=true;
  const w=fab.offsetWidth,hh=fab.offsetHeight;
  const x=Math.min(Math.max(4,start.l+dx),window.innerWidth-w-4),y=Math.min(Math.max(4,start.t+dy),window.innerHeight-hh-4);
  fab.style.left=x+'px';fab.style.top=y+'px';fab.style.right='auto';fab.style.bottom='auto';
  abePlace(fab,document.getElementById('abePanel'),true)});
 const end=function(){if(!start)return;start=null;
  if(moved){try{localStorage.setItem('abePos',JSON.stringify({x:fab.offsetLeft/window.innerWidth,y:fab.offsetTop/window.innerHeight}))}catch(e){}}
  else{abeOpen=!abeOpen;abeFab()}};
 fab.addEventListener('pointerup',end);fab.addEventListener('pointercancel',function(){start=null});
 fab.style.touchAction='none'}
/** Puts the button where it was left, and the chat next to it (below it if there's room, otherwise above). */
function abePlace(fab,panel,live){
 if(!live){let pos=null;try{pos=JSON.parse(localStorage.getItem('abePos')||'null')}catch(e){}
  if(pos&&typeof pos.x==='number'){const w=fab.offsetWidth||58,hh=fab.offsetHeight||58;
   fab.style.left=Math.min(Math.max(4,pos.x*window.innerWidth),window.innerWidth-w-4)+'px';
   fab.style.top=Math.min(Math.max(4,pos.y*window.innerHeight),window.innerHeight-hh-4)+'px';fab.style.right='auto';fab.style.bottom='auto'}}
 return; // The chat is a full-height panel now, not placed next to the button.
 const r=fab.getBoundingClientRect(),pw=Math.min(430,window.innerWidth-24);
 panel.style.left=Math.min(Math.max(12,r.left+r.width-pw),window.innerWidth-pw-12)+'px';panel.style.right='auto';
 const below=r.bottom+10,roomBelow=window.innerHeight-below-12,roomAbove=r.top-22;
 if(roomBelow>=Math.min(420,roomAbove)){panel.style.top=below+'px';panel.style.bottom='auto';panel.style.maxHeight=roomBelow+'px'}
 else{panel.style.top='auto';panel.style.bottom=(window.innerHeight-r.top+10)+'px';panel.style.maxHeight=roomAbove+'px'}}
/** A switch's text says what it does now: of its "On: …" and "Off: …" parts only the one that matches the switch shows
 * (the parts for the other position read as if they were true, which was confusing). Updates as the switch is flipped. */
function switchText(set){
 const inp=set.querySelector('label.sw input');if(!inp)return;
 const d=[].find.call(set.querySelectorAll('.mute'),function(x){return !x.closest('label.sw')});if(!d)return;
 if(d.dataset.orig===undefined)d.dataset.orig=d.textContent;
 const t=d.dataset.orig,re=/(^|[\s.(])(On|Off): /g,parts=[];let mm;
 while((mm=re.exec(t)))parts.push({at:mm.index+mm[1].length,key:mm[2],start:mm.index+mm[0].length});
 if(!parts.length)return;
 let base=t.slice(0,parts[0].at).trim(),mine=null;
 parts.forEach(function(p,i){const s=t.slice(p.start,i+1<parts.length?parts[i+1].at:t.length).trim();if((p.key==='On')===inp.checked)mine=s});
 d.textContent=(base?base+' ':'')+(inp.checked?'On now':'Off now')+(mine?': '+mine:'.')}
function switchTexts(root){try{root.querySelectorAll('.setting').forEach(switchText)}catch(e){}}
document.addEventListener('change',function(e){const s=e.target&&e.target.closest&&e.target.closest('label.sw');if(s){const set=s.closest('.setting');if(set)switchText(set)}});
/** Redrawing rebuilds the tab bars scrolled back to their start; bring the chosen tab back into view (it jumped to the first one on phones). */
function keepTabsInView(){try{document.querySelectorAll('.pills,.side').forEach(function(el){const on=el.querySelector('.on');if(!on||el.scrollWidth<=el.clientWidth)return;const a=el.getBoundingClientRect(),b=on.getBoundingClientRect();el.scrollLeft+=b.left-a.left-(a.width-b.width)/2})}catch(e){}}
function renderPage(){
 if(!state)return; // still loading: load() draws the page once the data is in
 // Inside the phone app (its Administrator screen): just this phone, nothing else, and Close instead of Sign out.
 const inApp=state.session&&state.session.phone;
 if(inApp){tab='devices';openId=inApp;openBrowserId=null;openWinId=null;document.body.classList.add('in-app')}
 if(state.session&&state.session.answerOnly){renderAnswerPage(document.getElementById('main'));return}
 curViewKey=viewKey();
 renderBar();
 const toolsBox=document.getElementById('tools');if(toolsBox)toolsBox.textContent=''; // the phone's page puts pause/play and the search here
 const m=document.getElementById('main');m.textContent='';
 const who=document.getElementById('who');if(who&&state&&state.session)who.textContent=state.session.helper?state.session.helper+(state.session.viewOnly?' (view only)':''):'';
 if(inApp&&who){who.textContent='';who.append(h('button',{class:'btn tonal',style:'padding:6px 14px',onclick:function(){if(window.LockGuardApp)window.LockGuardApp.close();else location.href='/logout'}},'Close'))}
 if(tab==='devices'&&openId){const d=devices.find(function(x){return x.id===openId});if(d){renderDeviceDetail(m,d);setCrumbs(deviceCrumbs(d));return}openId=null}
 if(tab==='devices'&&openBrowserId){const b=browsers.find(function(x){return x.id===openBrowserId});if(b){setCrumbs([['Devices','devices'],[b.name]]);renderBrowserDetail(m,b);return}openBrowserId=null}
 if(tab==='devices'&&openWinId){const w=windevices.find(function(x){return x.id===openWinId});if(w){setCrumbs([['Devices','devices'],[w.name]]);renderWinDetail(m,w);return}openWinId=null}
 if(tab==='server'){setCrumbs([['Devices','devices'],['Server']]);pageHead(m,'Server','The computer that runs this dashboard');renderServer(m);return}
 if(tab==='requests'){setCrumbs([['Devices','devices'],['Requests']]);pageHead(m,'Requests','What they asked for. Anything you don’t answer goes away after a day.');renderRequestsPage(m);return}
 if(tab==='codes'||tab==='settings'||tab==='clients'||tab==='audit'||tab==='templates'||tab==='deleted'){
  const T={codes:'Add a device',clients:'Families',settings:'Settings',audit:'Activity',templates:'Templates',deleted:'Recently deleted'}[tab];
  setCrumbs([['Devices','devices'],[T]]);
  pageHead(m,T);
  if(tab==='codes')renderCodes(m);
  else if(tab==='deleted')renderDeleted(m);
  else if(tab==='clients')renderClients(m);
  else if(tab==='audit')renderAudit(m);
  else if(tab==='templates')renderTemplates(m);
  else renderSettings(m);
  return}
 setCrumbs([['Devices']]);
 renderDevices(m)}
window.addEventListener('hashchange',function(){if(curViewKey)scrollMem[curViewKey]=window.pageYOffset||0;route();if(tab==='server'){piInfo=null;piWifi=null}render();restoreScroll(scrollMem[viewKey()])});
${UI_DEVICES}${UI_APPS}${UI_SITES}${UI_INTERNET}${UI_TIME}${UI_CODES}${UI_LOOK}${UI_SAFETY}${UI_SETTINGS}${UI_NEW}${UI_ASSISTANT}${UI_PLANS}${UI_NEW_PAGES}${UI_SIMPLE}${UI_TOPICS}${UI_HAND}
</script></body></html>`;

/* ---------- the same page in pieces ----------
 * All of it at once was 360 KB packed, and the way out of a house through Tailscale's public address carries about 14 KB a second: 25 seconds, again
 * after every update. Now the address answers with a small page that fetches the pieces. A piece is named after what is in it, so a browser keeps it for
 * good and an update brings only the pieces that changed. The backup server (Cloudflare, quick) has the same pieces: they are taken from there when it
 * has them, checked against their name, and from this server otherwise. Nothing in them is about anybody. */
let pieces = null;
async function makePieces() {
  const page = dashboardPage().replace(/\r\n/g, "\n"), a = page.indexOf("<script>\n// Cloudflare"), b = page.lastIndexOf("</script></body>");
  const all = page.slice(a + 8, b), abe = ASSISTANT_JS.replace(/\r\n/g, "\n"), at = all.indexOf(abe), js = all.slice(0, at) + all.slice(at + abe.length);
  const starts = ["const SETTINGS_INDEX=", "const ABE_KIT=", "// A public page's raw text", UI_DEVICES, UI_INTERNET, UI_CODES, UI_NEW, UI_NEW_PAGES].map((s) => js.indexOf(s.replace(/\r\n/g, "\n")));
  if (a < 0 || at < 0 || starts.some((x, i) => x <= (i ? starts[i - 1] : 0))) throw new Error("The dashboard page could not be put together");
  const cut = [0, ...starts, js.length], parts = cut.slice(1).map((end, i) => js.slice(cut[i], end));
  const name = async (text) => btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const files = {}, add = async (text, ext) => { const n = (await name(text)) + ext; files["/app/" + n] = { text, type: ext === ".css" ? "text/css;charset=utf-8" : "text/javascript;charset=utf-8" }; return n; };
  const style = await add(STYLE.replace(/\r\n/g, "\n"), ".css"), late = await add(abe, ".js"), list = [];
  for (const p of parts) list.push(await add(p, ".js"));
  return { files, list, style, late, head: page.slice(0, page.indexOf("<style>")), body: page.slice(page.indexOf("<body>") + 6, a) };
}
/** Made once. A failed try is not kept. */
const getPieces = () => (pieces = pieces || makePieces().catch((e) => { pieces = null; throw e; }));
/** Which version of the page this is: an open page compares it with its own, and loads itself again after an update. */
export async function dashboardTag() {
  const p = await getPieces();
  return p.late.slice(0, 12) + p.list.map((x) => x.slice(0, 6)).join("") + p.style.slice(0, 6);
}
/** One piece by its address, or null. */
export async function dashboardPiece(path) {
  return (await getPieces()).files[path] || null;
}
/** The small page. cdn: the backup server's address, or "". */
export async function dashboardShell(cdn = "") {
  const p = await getPieces();
  return p.head + `<style>#boot{position:fixed;inset:0;z-index:99;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;background:#F3F4F6;color:#4b5563;font:15px system-ui,sans-serif}
#boot i{width:120px;height:4px;border-radius:4px;background:#d6dae1;overflow:hidden}#boot i:before{content:"";display:block;width:40%;height:100%;border-radius:4px;background:#1b62c4;animation:bt 1.1s ease-in-out infinite alternate}@keyframes bt{to{transform:translateX(150%)}}
#boot svg{width:56px;height:56px;padding:12px;border-radius:18px;background:#1b62c4;box-sizing:border-box}#boot button{font:inherit;padding:10px 20px;border:0;border-radius:10px;background:#1b62c4;color:#fff}
@media (prefers-color-scheme:dark){#boot{background:#0f1113;color:#a8adb7}#boot i{background:#2b2f36}}</style></head>
<body><div id="boot"><svg viewBox="0 0 24 24" fill="#fff"><path d="M12,1L3,5v6c0,5.55 3.84,10.74 9,12 5.16,-1.26 9,-6.45 9,-12L21,5l-9,-4z"/></svg><i></i><span></span></div>${p.body}
<script>window.__page=${JSON.stringify(await dashboardTag())};(function(){var CDN=${JSON.stringify(cdn)},LIST=${JSON.stringify(p.list)},E=window.__early={};
['/api/state','/api/devices','/api/browsers','/api/windevices'].forEach(function(u){E[u]=fetch(u);E[u].catch(function(){})});
var text=function(r){if(!r.ok)throw new Error(r.status);return r.text()};
function get(n){var u='/app/'+n,own=function(){return fetch(u).then(text)};if(!CDN)return own();
 var c=new AbortController(),t=setTimeout(function(){c.abort()},5000),sum=n.replace(/\\.\\w+$/,'').replace(/-/g,'+').replace(/_/g,'/')+'=';
 return fetch(CDN+u,{credentials:'omit',integrity:'sha256-'+sum,signal:c.signal}).then(text).then(function(x){clearTimeout(t);return x},function(){clearTimeout(t);return own()})}
function run(x){var s=document.createElement('script');s.textContent=x;document.body.append(s)}
var late=null;window.__late=function(){return late=late||get('${p.late}').then(run,function(e){late=null;throw e})};
Promise.all([get('${p.style}')].concat(LIST.map(get))).then(function(x){var s=document.createElement('style');s.textContent=x.shift();document.head.append(s);
 try{sessionStorage.removeItem('bootTry')}catch(e){}document.getElementById('boot').remove();run(x.join(''))}).catch(function(){
 // An update came in between: the new page knows the new pieces. Once by itself, then it says so.
 var tried='1';try{tried=sessionStorage.getItem('bootTry');sessionStorage.setItem('bootTry','1')}catch(e){}if(!tried){location.reload();return}
 var b=document.getElementById('boot');b.querySelector('i').remove();b.querySelector('span').textContent='The page did not load. Check the internet.';var k=document.createElement('button');k.textContent='Try again';k.onclick=function(){location.reload()};b.append(k)})})();</script></body></html>`;
}
