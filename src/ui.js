// Dashboard pages. Material 3 styling with plain CSS and vanilla JS (no build step, no libraries).
import { FUZZY_JS } from "./fuzzy.js";
import { ASSISTANT_JS } from "./assistant.js";
import { SETTINGS_INDEX, SETTINGS_SWITCHES, SETTINGS_CHOICES } from "./search-index.js";
import { ABE_MODEL } from "./abe-model.js";
import { ABE_READ_JS } from "./abe-read.js";
import { ABE_LEXICON } from "./abe-lexicon.js";
import { BLOCK_PAGE_COLORS, APP_GROUPS, BROWSER_PACKAGES } from "./policy.js";

const STYLE = String.raw`
/* Neutral, professional console look (light by default, dark when the device is set to dark).
   Every colour lives in these variables, so the whole dashboard can be re-themed from here. */
:root{
  color-scheme:light;
  --primary:#4F46E5;--on-primary:#fff;--primary-container:#EEF0FF;--on-primary-container:#3730A3;
  --secondary-container:#F2F4F7;--on-secondary-container:#1D2939;
  --surface:#F6F7F9;--surface-1:#FFFFFF;--surface-2:#FAFBFC;--surface-3:#F2F4F7;
  --on-surface:#101828;--on-surface-variant:#667085;--outline:#D0D5DD;--outline-variant:#E4E7EC;
  --error:#B42318;--error-container:#FEF3F2;--ok:#067647;--ok-container:#ECFDF3;--warn:#B54708;--warn-container:#FFFAEB;
  --shadow:0 1px 2px rgba(16,24,40,.05);
}
.core{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin:0 0 12px}
.daymins{display:grid;grid-template-columns:repeat(auto-fill,minmax(104px,1fr));gap:6px;margin-top:8px}
.daymin{display:flex;flex-direction:column;gap:2px}.daymin select{width:100%;min-width:0}
.core button{display:flex;flex-direction:column;align-items:flex-start;gap:6px;padding:14px;min-height:118px;border:1px solid var(--outline-variant);border-radius:16px;background:var(--surface-1);color:var(--on-surface);text-align:left;font:inherit;cursor:pointer;box-shadow:var(--shadow)}
.core button:hover{border-color:var(--primary)}
.core .avatar{width:40px;height:40px;border-radius:12px;background:var(--primary-container);color:var(--on-primary-container);display:flex;align-items:center;justify-content:center;flex:none}
.core .avatar svg{width:24px;height:24px}
.core .ct{font-weight:600;font-size:16px}
.core .mute{font-size:13px;line-height:1.35}
details.homemore{margin-top:12px}
@media (prefers-color-scheme:dark){:root{
  color-scheme:dark;
  --primary:#6366F1;--on-primary:#fff;--primary-container:#23264F;--on-primary-container:#C7D2FE;
  --secondary-container:#1D222C;--on-secondary-container:#E4E7EC;
  --surface:#0B0D12;--surface-1:#12151C;--surface-2:#161A22;--surface-3:#1D222C;
  --on-surface:#F2F4F7;--on-surface-variant:#98A2B3;--outline:#333A47;--outline-variant:#232833;
  --error:#F97066;--error-container:#3A1613;--ok:#47CD89;--ok-container:#0F2E20;--warn:#FDB022;--warn-container:#3A2A07;
  --shadow:none;
}}
*{box-sizing:border-box}
html{background:var(--surface)}
body{margin:0;background:var(--surface);color:var(--on-surface);font:14px/1.5 Inter,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;-webkit-font-smoothing:antialiased}
a{color:var(--primary)}
/* top bar */
header.bar{position:sticky;top:0;z-index:5;background:var(--surface-1);border-bottom:1px solid var(--outline-variant)}
.bar .top{display:flex;align-items:center;gap:14px;max-width:1180px;margin:0 auto;padding:0 20px;height:56px}
.brand{display:flex;align-items:center;gap:10px;font-weight:600;font-size:15px;color:var(--on-surface);text-decoration:none;cursor:pointer}
.brand .logo{width:28px;height:28px;border-radius:8px;background:var(--primary);display:flex;align-items:center;justify-content:center}
.brand .logo svg{width:16px;height:16px}
.crumbs{display:flex;align-items:center;gap:8px;color:var(--on-surface-variant);font-size:14px;min-width:0;flex:1;overflow:hidden;white-space:nowrap}
.crumbs .sep{opacity:.5}.crumbs a{color:var(--on-surface-variant);text-decoration:none;cursor:pointer}.crumbs a:hover{color:var(--on-surface)}
.crumbs b{color:var(--on-surface);font-weight:500;overflow:hidden;text-overflow:ellipsis}
.bar .who{color:var(--on-surface-variant);font-size:13px}
/* what stays on top while a phone is open: pause/play and the settings search */
#tools{display:flex;align-items:center;gap:8px;flex:0 1 auto;min-width:0}
#tools .search{position:relative;flex:0 1 260px;min-width:120px;margin:0}
#tools .search-results{position:absolute;left:0;right:0;top:100%;z-index:20;max-height:60vh;overflow:auto}
.pp{border:1px solid var(--outline-variant);background:var(--surface-3);color:var(--on-surface);border-radius:999px;padding:6px 12px;font:500 13px/1 inherit;cursor:pointer;white-space:nowrap}
.pp.on{background:var(--warn);border-color:var(--warn);color:#1b1b1b}
@media(max-width:720px){.pp .t{display:none}#tools .search{flex-basis:140px}}
.bar a.out{color:var(--on-surface-variant);text-decoration:none;font-size:13px;padding:6px 10px;border-radius:8px}
.bar a.out:hover{background:var(--surface-3);color:var(--on-surface)}
main{max-width:1180px;margin:0 auto;padding:24px 20px 60px}
/* page header */
.pagehead{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:20px}
.pagehead h1{font-size:24px;font-weight:600;margin:0;letter-spacing:-.01em}
.pagehead .sub{color:var(--on-surface-variant);font-size:14px}
h2{font-size:15px;font-weight:600;margin:0 0 4px}
.card{background:var(--surface-1);border:1px solid var(--outline-variant);border-radius:12px;padding:18px;margin-bottom:16px;box-shadow:var(--shadow)}
.row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.grow{flex:1;min-width:0}
.mute{color:var(--on-surface-variant);font-size:13px}.small{font-size:12px}
.mono{font-family:ui-monospace,Menlo,Consolas,monospace}
/* buttons */
button.btn{font:500 13px/1 Inter,system-ui,sans-serif;border:1px solid transparent;border-radius:8px;padding:10px 14px;cursor:pointer;background:var(--primary);color:var(--on-primary);transition:filter .12s,background .12s}
button.btn:hover{filter:brightness(1.08)}
button.btn.tonal{background:var(--surface-1);color:var(--on-surface);border-color:var(--outline);box-shadow:var(--shadow)}
button.btn.tonal:hover{background:var(--surface-3);filter:none}
button.btn.outline{background:transparent;color:var(--on-surface);border-color:var(--outline)}
button.btn.outline:hover{background:var(--surface-3);filter:none}
button.btn.danger{background:transparent;color:var(--error);border-color:var(--error)}
button.btn:disabled{opacity:.45;cursor:default}
input[type=text],input[type=time],input[type=password],select,textarea{font:inherit;color:inherit;background:var(--surface-1);border:1px solid var(--outline);border-radius:8px;padding:9px 12px;min-width:0}
input:focus,select:focus,textarea:focus{outline:2px solid color-mix(in srgb,var(--primary) 45%,transparent);border-color:var(--primary)}
/* status chips */
.chip{display:inline-flex;align-items:center;gap:5px;border-radius:999px;padding:2px 10px;font-size:12px;font-weight:500;background:var(--surface-3);color:var(--on-surface-variant);margin:0 6px 0 0}
.chip svg{width:13px;height:13px;flex:none}
.chip.ok{background:var(--ok-container);color:var(--ok)}.chip.bad{background:var(--error-container);color:var(--error)}.chip.warn{background:var(--warn-container);color:var(--warn)}
.dot{width:7px;height:7px;border-radius:50%;background:currentColor;display:inline-block}
.use{height:8px;border-radius:4px;background:var(--surface-3);overflow:hidden;margin:4px 0 10px}.use>i{display:block;height:100%;background:var(--primary)}.use.warn>i{background:var(--warn)}.use.bad>i{background:var(--error)}
.seg{display:inline-flex;border:1px solid var(--outline);border-radius:8px;overflow:hidden}
.seg button{background:var(--surface-1);border:0;border-right:1px solid var(--outline);padding:6px 12px;color:var(--on-surface);font:500 13px Inter,system-ui,sans-serif;cursor:pointer}
.seg button:last-child{border-right:0}
.seg button.on{background:var(--primary-container);color:var(--on-primary-container)}
.seg button.on.block{background:var(--error-container);color:var(--error)}
.app{display:flex;gap:12px;align-items:flex-start;padding:12px 0;border-top:1px solid var(--outline-variant)}
.app:first-child{border-top:0}
.app img,.app .ph{width:40px;height:40px;border-radius:10px;flex:none;background:var(--surface-3)}
/* toggle switch */
.sw{position:relative;width:40px;height:22px;flex:none}
.sw input{opacity:0;position:absolute;inset:0;margin:0;cursor:pointer;z-index:1}
.sw i{position:absolute;inset:0;border-radius:11px;background:var(--outline);transition:.15s}
.sw i::after{content:"";position:absolute;top:2px;left:2px;width:18px;height:18px;border-radius:50%;background:#fff;box-shadow:0 1px 2px rgba(0,0,0,.25);transition:.15s}
.sw input:checked+i{background:var(--primary)}
.sw input:checked+i::after{left:20px}
.setting{display:flex;gap:16px;align-items:center;padding:12px 0;border-top:1px solid var(--outline-variant)}
@media (max-width:640px){
.setting{flex-wrap:wrap;gap:10px}
.setting>.grow{flex:1 1 100%;min-width:0}
.setting>select,.setting>input[type=text],.setting>input[type=time],.setting>textarea{flex:1 1 100%;width:100%;max-width:100%}
.card{padding:14px}
select{max-width:100%}
}
.seg{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}.seg button{border:1px solid var(--outline-variant);background:transparent;color:inherit;border-radius:999px;padding:8px 14px;font:inherit;cursor:pointer}.seg button.on{background:var(--primary);border-color:var(--primary);color:var(--on-primary,#fff)}
.setting .grow>.mute,.card>.mute:first-of-type{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;cursor:pointer}
.setting .grow>.mute.open,.card>.mute:first-of-type.open{display:block;-webkit-line-clamp:unset;overflow:visible}
.setting:first-child{border-top:0}
.act{padding:8px 0;border-top:1px solid var(--outline-variant);font-size:13px}
.act:first-child{border-top:0}
.code{font:600 28px ui-monospace,Menlo,Consolas,monospace;letter-spacing:4px;background:var(--surface-3);border-radius:10px;padding:10px 16px;display:inline-block;margin:8px 0}
pre.cmd{background:var(--surface-3);border-radius:10px;padding:12px;white-space:pre-wrap;word-break:break-all;font:12px ui-monospace,Menlo,Consolas,monospace;margin:8px 0}
.days{display:flex;gap:4px;margin:8px 0}
.days button{width:34px;height:34px;border-radius:50%;border:1px solid var(--outline);background:none;color:var(--on-surface);cursor:pointer;font-weight:500}
.days button.on{background:var(--primary);color:var(--on-primary);border-color:var(--primary)}
.sched{background:var(--surface-3);border-radius:10px;padding:10px 12px;margin-top:8px}
#snack{position:fixed;left:12px;right:12px;bottom:20px;max-width:520px;margin:auto;background:#101828;color:#fff;border-radius:10px;padding:12px 16px;display:none;z-index:99;box-shadow:0 8px 24px rgba(16,24,40,.25)}
.m3dlg{border:1px solid var(--outline-variant);border-radius:14px;background:var(--surface-1);color:var(--on-surface);padding:24px;max-width:440px;width:calc(100% - 32px);box-shadow:0 20px 48px rgba(16,24,40,.25)}
.m3dlg::backdrop{background:rgba(16,24,40,.5)}
.m3dlg h2{font-size:18px;font-weight:600;margin-bottom:12px}
.m3dlg label{display:block;margin:12px 0 4px;font-size:12px;font-weight:500;color:var(--on-surface-variant)}
.m3dlg input,.m3dlg select{width:100%}
.m3dlg .row{justify-content:flex-end;margin-top:20px}
.kv{display:flex;justify-content:space-between;gap:12px;padding:9px 0;border-top:1px solid var(--outline-variant)}
.kv:first-child{border-top:0}.kv b{font-weight:500;text-align:right;word-break:break-word}
.login{max-width:380px;margin:14vh auto 0;padding:0 16px}
.login .card{padding:28px}
/* device list (table) */
.toolbar{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.table{background:var(--surface-1);border:1px solid var(--outline-variant);border-radius:12px;overflow:hidden;box-shadow:var(--shadow);margin-bottom:16px}
.trow{display:grid;grid-template-columns:28px minmax(200px,2.2fr) 1fr 1fr 1.2fr 24px;gap:12px;align-items:center;padding:14px 18px;border-top:1px solid var(--outline-variant);cursor:pointer}
.trow:first-child{border-top:0}
.trow.thead{cursor:default;background:var(--surface-2);color:var(--on-surface-variant);font-size:12px;font-weight:500;padding:10px 18px;text-transform:uppercase;letter-spacing:.04em}
.trow:not(.thead):hover{background:var(--surface-2)}
.trow .name{font-weight:500;font-size:14px}
.trow .who{display:flex;align-items:center;gap:12px;min-width:0}
.trow .who>div{min-width:0}
.avatar{width:36px;height:36px;border-radius:10px;background:var(--primary-container);color:var(--on-primary-container);display:flex;align-items:center;justify-content:center;flex:none}
.avatar svg{width:18px;height:18px}
.empty{padding:40px 20px;text-align:center}
.trow input[type=checkbox]{width:16px;height:16px;accent-color:var(--primary);cursor:pointer}
.filters{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:12px}
.filters input[type=text]{flex:1;min-width:180px}
.bulk{display:flex;gap:8px;align-items:center;flex-wrap:wrap;background:var(--primary-container);color:var(--on-primary-container);border-radius:10px;padding:10px 14px;margin-bottom:12px}
.bulk b{font-weight:600;margin-right:auto}
.usage{display:grid;grid-template-columns:minmax(90px,180px) minmax(60px,1fr) auto;gap:8px 12px;align-items:center;margin-top:12px}
.usage .nm{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.usage .track{height:8px;position:relative}
.usage .bar{height:8px;min-width:2px;background:var(--primary);border-radius:0 4px 4px 0}
.usage .val{font-variant-numeric:tabular-nums;color:var(--on-surface-variant);font-size:13px;text-align:right;white-space:nowrap}
.hero{font-size:34px;font-weight:600;letter-spacing:-.02em;line-height:1.1;margin-top:8px}
.meter{height:8px;background:var(--surface-3);border-radius:4px;overflow:hidden;margin-top:10px;max-width:420px}
.meter i{display:block;height:100%;background:var(--primary)}
.tbl{width:100%;border-collapse:collapse}
.tbl td,.tbl th{padding:10px 12px;border-top:1px solid var(--outline-variant);text-align:left;vertical-align:top;font-size:13px}
.tbl th{border-top:0;color:var(--on-surface-variant);font-weight:500;font-size:12px;text-transform:uppercase;letter-spacing:.04em}
/* device page: sidebar + content */
.shell{display:grid;grid-template-columns:220px minmax(0,1fr);gap:28px;align-items:start}
.side{position:sticky;top:76px;display:flex;flex-direction:column;gap:2px}
.side button.nav{display:flex;align-items:center;gap:10px;width:100%;text-align:left;background:none;border:0;border-radius:8px;padding:9px 12px;color:var(--on-surface-variant);font:500 14px Inter,system-ui,sans-serif;cursor:pointer}
.side button.nav svg{width:18px;height:18px;flex:none}
.side button.nav:hover{background:var(--surface-3);color:var(--on-surface)}
.side button.nav.on{background:var(--primary-container);color:var(--on-primary-container)}
.side .badge{margin-left:auto;background:var(--primary);color:#fff;border-radius:999px;font-size:11px;padding:1px 7px}
.pills{display:flex;gap:4px;overflow-y:hidden;border-bottom:1px solid var(--outline-variant);margin-bottom:20px;overflow-x:auto}
.pills button{background:none;border:0;border-bottom:2px solid transparent;margin-bottom:-1px;padding:10px 12px;color:var(--on-surface-variant);font:500 14px Inter,system-ui,sans-serif;cursor:pointer;white-space:nowrap}
.pills button:hover{color:var(--on-surface)}
.pills button.on{color:var(--primary);border-bottom-color:var(--primary)}
section.cols{display:grid;grid-template-columns:repeat(auto-fit,minmax(340px,1fr));gap:16px;align-items:start}
section.cols>.card{margin:0}
.search{position:relative;margin:12px 0}
.search input{width:100%;padding-left:34px}
.search .ico{position:absolute;left:10px;top:11px;pointer-events:none;color:var(--on-surface-variant);width:16px;height:16px}
.search .ico svg{width:16px;height:16px}
.search-results{position:absolute;left:0;right:0;top:100%;z-index:6;background:var(--surface-1);border:1px solid var(--outline);border-radius:10px;margin-top:4px;overflow:hidden;box-shadow:0 8px 24px rgba(16,24,40,.15);min-width:min(400px,calc(100vw - 32px))}
.search-results{max-height:min(70vh,520px);overflow-y:auto}
.search-results>div{padding:9px 14px;cursor:pointer;border-top:1px solid var(--outline-variant);font-size:13px}
.search-results>div .small{font-size:12px;margin-top:2px}
.alog{max-height:340px;overflow:auto;display:flex;flex-direction:column;gap:8px;margin-top:12px}
.amsg{padding:8px 12px;border-radius:14px;max-width:88%;white-space:pre-wrap;line-height:1.4}
.amsg.me{align-self:flex-end;background:var(--primary);color:var(--on-primary)}
.amsg.bot{align-self:flex-start;background:var(--secondary-container);color:var(--on-secondary-container)}
.adid{margin-top:8px;padding:8px 10px;border-radius:12px;background:var(--surface);color:var(--on-surface);border:1px solid var(--outline-variant,rgba(127,127,127,.25))}
.adid .it{display:flex;gap:8px;align-items:flex-start;padding:2px 0}
.adid .ok{color:var(--good,#1a7f37);font-weight:700}
.adid .ft{display:flex;align-items:center;gap:8px;margin-top:6px}
#abeFab{position:fixed;right:16px;top:64px;width:58px;height:58px;border-radius:50%;padding:0;border:0;background:#111;box-shadow:0 6px 18px rgba(0,0,0,.35);z-index:90;cursor:pointer;transition:transform .15s}
#abeFab:hover{transform:scale(1.06)}#abeFab.open{outline:3px solid var(--primary);outline-offset:2px}
#abeFab svg,.abeAv svg{width:100%;height:100%;display:block}
.abeAv{display:inline-block;width:34px;height:34px;border-radius:50%;overflow:hidden;flex:none}
#abePanel{position:fixed;top:0;right:0;bottom:0;width:min(460px,100vw);height:100vh;height:100dvh;overflow:auto;overscroll-behavior:contain;z-index:91;border-radius:0;box-shadow:-8px 0 30px rgba(0,0,0,.3);background:var(--surface,#fff)}
#abePanel{display:flex;flex-direction:column;overflow:hidden!important}
#abePanel .card.assistant{flex:1 1 auto;display:flex;flex-direction:column;min-height:0;height:100%;border-radius:0;box-sizing:border-box;padding-top:18px;padding-bottom:max(14px,env(safe-area-inset-bottom))}
#abePanel .alog{flex:1 1 auto;max-height:none;min-height:0;overflow:auto;overscroll-behavior:contain}
#abePanel .abePlans{max-height:30vh;overflow:auto;flex:none}
#abePanel .card.assistant>.row{flex:none}
#abeFab.open{display:none!important}
#abePanel .abeX{position:fixed;top:10px;right:14px;z-index:92;width:40px;height:40px;border-radius:50%;background:var(--surface,#fff)}
#abePanel .card{margin:0}.abeApps{margin-top:8px;display:flex;flex-direction:column;gap:6px}.abeApp{display:flex;align-items:center;gap:10px;padding:8px;border:1px solid var(--line,rgba(127,127,127,.25));border-radius:12px}.abeApp img{width:40px;height:40px;border-radius:10px;flex:none}.abeAppT{flex:1;min-width:0;display:flex;flex-direction:column}.abeAppT b,.abeAppT small{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.abeAppT small{opacity:.7}.abeAppB{display:flex;flex-direction:column;gap:4px;align-items:flex-end}.abeAppB button{padding:4px 10px;font-size:13px}
.abeX{position:absolute;top:10px;right:12px;z-index:1;border:0;background:transparent;font-size:24px;line-height:1;cursor:pointer;color:var(--on-surface-variant)}
@media (max-width:700px){#abeFab{right:12px;top:60px;width:50px;height:50px}#abePanel{width:100vw;box-shadow:none}}
.exp{display:inline-block;font-size:11px;font-weight:600;letter-spacing:.3px;text-transform:uppercase;padding:2px 8px;border-radius:999px;background:#f5a62333;color:#b26a00;margin-left:8px;vertical-align:middle}
.flash{outline:2px solid var(--primary);outline-offset:4px;border-radius:12px;animation:flashfade 2.2s ease-out forwards}
@keyframes flashfade{0%,60%{outline-color:var(--primary)}100%{outline-color:transparent}}
.search-results>div:first-child{border-top:0}
.in-app .out{display:none}
.search-results>div:hover{background:var(--surface-3)}
@media (max-width:820px){
  .shell{grid-template-columns:minmax(0,1fr);gap:12px}
  .side{position:static;flex-direction:row;overflow-x:auto;gap:4px;padding-bottom:4px}
  .side button.nav{width:auto;white-space:nowrap}
  .trow{grid-template-columns:28px minmax(0,1fr) auto 20px}
  .trow .c-batt,.trow .c-seen{display:none}
  .trow.thead{display:none}
  .bar .who{display:none}
  main{padding:16px 14px 60px}
  section.cols{grid-template-columns:minmax(0,1fr)}
}
.swatches{display:flex;flex-wrap:wrap;gap:10px;margin-top:12px}.swatches button{width:34px;height:34px;border-radius:50%;border:3px solid transparent;cursor:pointer;padding:0;box-shadow:0 0 0 1px var(--outline)}.swatches button.on{border-color:var(--surface-1);box-shadow:0 0 0 2px var(--on-surface)}
.bp-preview{margin-top:14px;border-radius:16px;padding:20px 16px;text-align:center;background:var(--surface-3)}.bp-badge{width:52px;height:52px;border-radius:15px;display:flex;align-items:center;justify-content:center;margin:0 auto 10px}.bp-badge svg{width:28px;height:28px}.bp-title{font-weight:600;font-size:17px}.bp-preview p{color:var(--on-surface-variant);margin:6px 0 0}
.choice{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}
.choice button{border:1px solid var(--outline);background:var(--surface-1);color:var(--on-surface);border-radius:999px;padding:9px 16px;font:500 14px Inter,system-ui,sans-serif;cursor:pointer;min-height:40px}
.choice button.on{background:var(--primary);border-color:var(--primary);color:var(--on-primary)}
.days{display:flex;gap:6px;margin-top:8px;flex-wrap:wrap}
.days button{width:40px;height:40px;border-radius:50%;border:1px solid var(--outline);background:var(--surface-1);color:var(--on-surface);font:600 14px Inter,system-ui,sans-serif;cursor:pointer;padding:0}
.days button.on{background:var(--primary);border-color:var(--primary);color:var(--on-primary)}
.notice{border-radius:12px;padding:14px;margin:6px 0 4px;background:var(--surface-3)}.notice.warn{background:var(--warn-container);border:1px solid var(--warn)}
.chip .x{border:0;background:none;color:inherit;font-size:15px;line-height:1;margin-left:2px;padding:0 2px;cursor:pointer;opacity:.7}.chip .x:hover{opacity:1}
/* Phones (and the phone app's own Administrator screen, which shows this page): a top bar in two rows (the search gets
   the whole width), a smaller title, and the sections as a swipeable row of chips that stays at the top while scrolling. */
@media (max-width:600px){
  .bar .top{flex-wrap:wrap;height:auto;padding:8px 12px;gap:8px 10px}
  .bar .crumbs{display:none}
  .brand{font-size:0;gap:0}
  #tools{order:10;flex:1 1 100%;gap:8px}
  #tools .search{flex:1 1 auto;min-width:0}
  #mode{margin-left:auto}
  .srv{padding:3px 8px;font-size:11px}
  .pagehead{margin-bottom:12px;gap:8px}
  .pagehead h1{font-size:19px;line-height:1.25;overflow-wrap:anywhere}
  .pagehead .btn{padding:6px 12px;font-size:13px}
  .side{position:sticky;top:0;z-index:4;background:var(--surface);margin:0 -14px;padding:8px 14px;scrollbar-width:none;box-shadow:0 1px 0 var(--outline-variant)}
  .side::-webkit-scrollbar,.pills::-webkit-scrollbar{display:none}
  .pills{scrollbar-width:none}
  .side button.nav{padding:8px 12px;border-radius:999px;background:var(--surface-3)}
  .side button.nav.on{background:var(--primary);color:var(--on-primary)}
  header.bar{position:static}
  .search-results{left:-4px;right:-4px}
  /* Sized for a finger, not a mouse: bigger text, buttons and switches at least about 44 px tall, fields at 16 px
     (smaller makes phones zoom in while typing). */
  body{font-size:15px}
  h2{font-size:16px}
  .mute{font-size:14px}.small{font-size:13px}.act{font-size:14px}
  .chip{font-size:13px;padding:3px 10px}
  button.btn,a.btn{font-size:15px;min-height:44px;padding:11px 16px}
  .seg button,.pills button{font-size:14px;min-height:42px}
  .side button.nav{font-size:15px;min-height:42px}
  input[type=text],input[type=time],input[type=password],input[type=number],input[type=email],input[type=search],select,textarea{font-size:16px;min-height:44px}
  .sw{width:50px;height:30px}
  .sw i{border-radius:15px}
  .sw i::after{width:26px;height:26px}
  .sw input:checked+i::after{left:22px}
  .setting{padding:14px 0}
  .search-results>div{padding:12px 14px;font-size:15px}
  /* The search results drop down under the whole top bar, the full width of the screen (they ran off its right edge). */
  .bar .top{position:relative}
  #tools .search{position:static}
  #tools .search-results{left:12px;right:12px;min-width:0;top:100%}
  /* A switch stays on the right of its setting, as in phone settings, instead of on a line of its own. */
  .setting:has(>.sw){flex-wrap:nowrap}
  .setting:has(>.sw)>.grow{flex:1 1 0}
}
/* Inside the phone app: Close is always there; no account pages to reach. */
.in-app .bar .who{display:block}
.in-app .brand{pointer-events:none}
/* New look */
.srv{display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:500;border-radius:999px;padding:4px 10px;text-decoration:none;background:var(--surface-3);color:var(--on-surface-variant);white-space:nowrap}
.srv.ok{background:var(--ok-container);color:var(--ok)}.srv.warn{background:var(--warn-container);color:var(--warn)}
.modeseg{display:inline-flex;border:1px solid var(--outline);border-radius:8px;overflow:hidden}
.modeseg button{background:var(--surface-1);border:0;border-right:1px solid var(--outline);padding:5px 10px;color:var(--on-surface-variant);font:500 12px Inter,system-ui,sans-serif;cursor:pointer}
.modeseg button:last-child{border-right:0}
.modeseg button.on{background:var(--primary-container);color:var(--on-primary-container)}
.ptitle{font-size:22px;font-weight:600;margin:0;letter-spacing:-.01em}
.homecol{max-width:720px}
.ctls{display:flex;flex-direction:column;background:var(--surface-1);border:1px solid var(--outline-variant);border-radius:14px;overflow:hidden;max-width:720px;box-shadow:var(--shadow)}
button.ctl{display:flex;align-items:center;gap:14px;width:100%;text-align:left;background:none;border:0;border-top:1px solid var(--outline-variant);padding:14px 16px;color:inherit;font:inherit;cursor:pointer}
button.ctl:first-child{border-top:0}
button.ctl:hover{background:var(--surface-2)}
button.ctl .grow{display:flex;flex-direction:column;gap:2px}
.ct{font-weight:500;font-size:15px;display:block}
button.ctl.slim{padding:12px 4px;border-top:1px solid var(--outline-variant)}
button.ctl.slim:first-child{border-top:0}
.ctl .badge{background:var(--primary);color:#fff;border-radius:999px;font-size:11px;padding:1px 8px}
.tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(104px,1fr));gap:10px;margin-top:12px}
button.tile{display:flex;flex-direction:column;align-items:center;gap:6px;padding:12px 6px;background:var(--surface-1);border:1px solid var(--outline-variant);border-radius:14px;color:inherit;font:inherit;cursor:pointer;text-align:center;min-width:0}
button.tile:hover{background:var(--surface-2)}
button.tile.sel{border-color:var(--primary);background:var(--primary-container)}
button.tile .nm{font-size:12.5px;font-weight:500;line-height:1.2;max-width:100%;overflow:hidden;text-overflow:ellipsis;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
button.tile .st{font-size:11px;color:var(--on-surface-variant);line-height:1.2}
/* quick buttons under an app: allow / block / schedule, so an app can be changed without opening it */
.tilewrap{display:flex;flex-direction:column;min-width:0}
.tilewrap button.tile{flex:1}
.qa{display:flex;gap:8px;justify-content:center;margin-top:6px}
.qa button{width:32px;height:32px;border-radius:50%;border:1px solid var(--outline-variant);background:var(--surface-3);color:var(--on-surface);font-size:15px;line-height:1;cursor:pointer;padding:0}
.qa button:hover{background:var(--surface-2)}
.qa button.ok{color:var(--ok);border-color:var(--ok)}
.qa button.no{color:var(--error);border-color:var(--error)}
.ctlrow{display:flex;align-items:center;gap:8px}
.ctlrow .ctl{flex:1;min-width:0}
.ctlrow .qa{margin-top:0;padding-right:6px}
@media(min-width:720px){.appsbar{position:sticky;top:64px;z-index:4}}
.appsheet{position:fixed;left:0;right:0;top:0;bottom:0;z-index:60;background:rgba(0,0,0,.5);display:flex;align-items:flex-end;justify-content:center}
.appsheet-in{width:100%;max-width:640px;max-height:88vh;overflow:auto;overscroll-behavior:contain;background:var(--surface-1,#fff);border-radius:20px 20px 0 0;padding:12px 12px 28px;box-shadow:0 -6px 24px rgba(0,0,0,.35)}
.appsheet-in .card{margin:0;box-shadow:none}
.appsheet-in .setting:has(>.seg){display:block}
.appsheet-in .setting:has(>.seg)>.seg{margin-top:10px;flex-wrap:wrap}
.st.bad{color:var(--error)!important}.st.ok{color:var(--primary)!important}
.choices{display:flex;flex-direction:column;gap:8px;margin-top:10px}
button.choice{display:flex;align-items:flex-start;gap:12px;text-align:left;background:var(--surface-1);border:1px solid var(--outline);border-radius:12px;padding:12px 14px;color:inherit;font:inherit;cursor:pointer}
button.choice .grow{display:flex;flex-direction:column;gap:2px}
button.choice .rb{width:18px;height:18px;border-radius:50%;border:2px solid var(--outline);flex:none;margin-top:2px}
button.choice.on{border-color:var(--primary);background:var(--primary-container)}
button.choice.on .rb{border-color:var(--primary);background:radial-gradient(var(--primary) 0 45%,transparent 50%)}
details.more{margin-top:8px}
details.more>summary{cursor:pointer;font-weight:500;padding:12px 4px;list-style:none;color:var(--primary)}
details.more>summary::-webkit-details-marker{display:none}
details.more>summary::before{content:'▸  '}
details.more[open]>summary::before{content:'▾  '}
.dcards{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:14px}
button.dcard{display:block;width:100%;text-align:left;background:var(--surface-1);border:1px solid var(--outline-variant);border-radius:14px;padding:16px;color:inherit;font:inherit;cursor:pointer;box-shadow:var(--shadow)}
button.dcard:hover{background:var(--surface-2)}
.quietlinks{display:flex;gap:18px;flex-wrap:wrap;margin-top:22px}
.quietlinks a{color:var(--on-surface-variant);text-decoration:none;font-size:13px}
.quietlinks a:hover{color:var(--on-surface);text-decoration:underline}
/* ---- on a phone: one slim bar on top, the main places as tabs at the bottom, everything else under More ---- */
#tabbar{display:none}
#abeFab{overflow:hidden}
.morelist button{display:flex;align-items:center;gap:14px;width:100%;padding:14px 4px;border:0;border-bottom:1px solid var(--outline-variant);background:none;color:var(--on-surface);font:500 16px Inter,system-ui,sans-serif;text-align:left;cursor:pointer}
.morelist button svg{width:22px;height:22px;flex:none;color:var(--on-surface-variant)}
.morelist button .badge{margin-left:auto}
.badge{background:var(--primary);color:var(--on-primary);border-radius:999px;font-size:11px;font-weight:600;padding:1px 7px}
@media (max-width:700px){
  body{padding-bottom:calc(68px + env(safe-area-inset-bottom,0px))}
  body.in-app #srv,#srv,#mode,.bar .out,body:not(.in-app) .bar .who{display:none}
  header.bar{position:sticky;top:0}
  .bar .top{flex-wrap:nowrap;height:54px;padding:0 14px;gap:10px}
  .bar .brand{font-size:0;gap:0;flex:none}
  .bar .crumbs{display:flex}
  #tools:not(:empty){order:0;flex:1 1 auto}
  .bar .top:has(#tools:not(:empty)) .crumbs{display:none}
  #tools .search{flex:1 1 auto;min-width:0}
  .shell>.side{display:none}
  .shell{grid-template-columns:minmax(0,1fr)}
  .pills{position:sticky;top:54px;z-index:3;background:var(--surface);margin:0 -14px 14px;padding:0 10px}
  .pagehead h1,.ptitle{font-size:22px}
  .bar .top{gap:10px}
  #tools .search{position:relative}
  #tools .search input{min-height:40px;padding-top:8px;padding-bottom:8px}
  #tools .search .ico{top:12px}
  /* the phone's name on its own line, its state in one row under it; inside a section only the name */
  .pagehead>.avatar{display:none}
  .pagehead>.grow{flex:1 1 100%;min-width:0}
  .pagehead .chip{margin-right:6px}
  body.insec .pagehead{margin-bottom:6px}
  body.insec .pagehead h1{font-size:18px;color:var(--on-surface-variant);font-weight:500}
  body.insec .pagehead .chip,body.insec .pagehead>.btn,body.insec .pagehead>.row{display:none}
  .toolbar .btn.tonal{display:none}
  main{padding:14px 14px 24px}
  #tabbar{display:flex;position:fixed;left:0;right:0;bottom:0;z-index:50;background:var(--surface-1);border-top:1px solid var(--outline-variant);padding:6px 4px calc(6px + env(safe-area-inset-bottom,0px))}
  #tabbar button{position:relative;flex:1 1 0;min-width:0;display:flex;flex-direction:column;align-items:center;gap:3px;padding:6px 2px;border:0;background:none;color:var(--on-surface-variant);font:500 12px Inter,system-ui,sans-serif;cursor:pointer}
  #tabbar button svg{width:24px;height:24px}
  #tabbar button.on{color:var(--primary)}
  #tabbar .badge{position:absolute;top:2px;left:calc(50% + 6px);padding:0 5px;font-size:10px;line-height:16px}
  #abeFab{top:auto;bottom:calc(80px + env(safe-area-inset-bottom,0px));right:12px;width:46px;height:46px}
  #abePanel{left:0;width:100%;max-width:100%}
  .appsheet-in{max-height:92vh;max-height:92dvh}
  #snack{bottom:calc(84px + env(safe-area-inset-bottom,0px))}
}
`;

export const loginPage = (error = "") => `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#0E1016"><title>Sign in · LockGuard</title>
<link rel="manifest" href="/manifest.webmanifest"><link rel="apple-touch-icon" href="/icon-192.png">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap">
<style>${STYLE}
.lg{min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px 16px;box-sizing:border-box;
 background-image:radial-gradient(900px 500px at 50% -10%,rgba(99,102,241,.30),transparent 60%)}
.lg .box{width:100%;max-width:400px}
.lg .brand{display:flex;flex-direction:column;align-items:center;gap:12px;margin-bottom:22px;text-align:center}
.lg .shield{width:64px;height:64px;border-radius:20px;display:grid;place-items:center;background:linear-gradient(145deg,#6366F1,#4338CA);box-shadow:0 10px 30px rgba(79,70,229,.45)}
.lg .brand h1{font-size:24px;font-weight:700;margin:0;letter-spacing:-.01em}
.lg .brand p{margin:0;color:var(--on-surface-variant);font-size:14px}
.lg .card{padding:22px;border-radius:20px}
.lg .tabs{display:grid;grid-template-columns:1fr 1fr;gap:4px;padding:4px;border-radius:14px;background:var(--surface-2);margin-bottom:18px}
.lg .tabs input{display:none}
.lg .tabs label{text-align:center;padding:10px 6px;border-radius:10px;font-weight:600;font-size:14px;cursor:pointer;color:var(--on-surface-variant);transition:background .15s,color .15s}
.lg .tabs input:checked+label{background:var(--surface-1);color:var(--on-surface);box-shadow:0 1px 3px rgba(0,0,0,.25)}
.lg .field{display:block;margin-bottom:12px}
.lg .field span{display:block;font-size:13px;font-weight:500;margin-bottom:6px;color:var(--on-surface-variant)}
.lg .field input,.lg .field select{width:100%;box-sizing:border-box;height:48px;font-size:16px;border-radius:12px}
.lg .field select{background:var(--x-field,#0F1118);border:1px solid var(--x-line,#272B37);color:var(--x-text,#ECEEF3);padding:0 12px}
.lg .who{font-size:13px;color:var(--on-surface-variant);margin:-6px 0 14px}
.lg .go{width:100%;height:50px;font-size:16px;font-weight:600;border-radius:14px;margin-top:6px}
.lg .more{background:none;border:0;color:var(--primary);font:inherit;font-size:13px;padding:6px 0;cursor:pointer}
.lg .err{display:flex;gap:8px;align-items:flex-start;background:rgba(239,68,68,.12);color:var(--error);border-radius:12px;padding:10px 12px;font-size:14px;margin-bottom:14px}
.lg .foot{text-align:center;font-size:12px;color:var(--on-surface-variant);margin-top:16px}
.lg[data-mode=admin] .fam{display:none}.lg[data-mode=family] .adm{display:none}
.lg{--x-bg:#0E1016;--x-card:#161922;--x-line:#272B37;--x-text:#ECEEF3;--x-mute:#9AA1B2;--x-field:#0F1118;--x-tab:#0F1118;--x-on:#232736;color:var(--x-text);background-color:var(--x-bg)}
@media (prefers-color-scheme:light){.lg{--x-bg:#F3F4F8;--x-card:#FFFFFF;--x-line:#E3E5EC;--x-text:#141824;--x-mute:#5D6475;--x-field:#F7F8FB;--x-tab:#EEF0F5;--x-on:#FFFFFF}}
.lg *{box-sizing:border-box}
.lg .brand h1{color:var(--x-text)}.lg .brand p,.lg .who,.lg .field span,.lg .foot{color:var(--x-mute)}
.lg .card{background:var(--x-card);border:1px solid var(--x-line);width:100%;max-width:none;margin:0;box-shadow:0 20px 50px rgba(0,0,0,.35);color:var(--x-text)}
.lg .tabs{background:var(--x-tab)}.lg .tabs label{color:var(--x-mute)}.lg .tabs input:checked+label{background:var(--x-on);color:var(--x-text)}
.lg .field input{background:var(--x-field);border:1px solid var(--x-line);color:var(--x-text);padding:0 14px;outline:none}
.lg .field input:focus{border-color:#6366F1;box-shadow:0 0 0 3px rgba(99,102,241,.25)}
.lg .go{background:#5B5FEF;color:#fff;border:0}.lg .more{color:#8B8EF7}
</style></head>
<body><div class="lg" id="lg" data-mode="admin"><div class="box">
<div class="brand"><div class="shield"><svg width="34" height="34" viewBox="0 0 24 24" fill="none"><path d="M12 2.5 4.5 5.3v6.1c0 4.7 3.2 8.9 7.5 10.1 4.3-1.2 7.5-5.4 7.5-10.1V5.3L12 2.5Z" fill="#fff" opacity=".95"/><path d="m8.6 12.2 2.4 2.4 4.6-4.8" stroke="#4338CA" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></div>
<h1>LockGuard</h1><p>Sign in to manage your phones</p></div>
<div class="card"><form method="post" action="/login" id="f">
<div class="tabs" role="tablist"><input type="radio" name="as" id="asA" value="admin" checked><label for="asA">Administrator</label><input type="radio" name="as" id="asF" value="family"><label for="asF">Family account</label></div>
${error ? `<div class="err" role="alert"><span>⚠</span><span>${error}</span></div>` : ""}
<p class="who adm">The main account: every phone and every setting.</p>
<p class="who fam">The login name and password your administrator gave you.</p>
<label class="field fam"><span>Login name</span><input type="text" name="loginName" id="ln" autocapitalize="off" autocorrect="off" autocomplete="username" spellcheck="false"></label>
<label class="field"><span>Password</span><input type="password" name="password" id="pw" autocomplete="current-password" required autofocus></label>
<div id="codeWrap" style="display:none"><label class="field"><span>Code from your authenticator app</span><input type="text" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="8"></label></div>
<button type="button" class="more" id="codeBtn">I use two-step sign-in (authenticator code)</button>
<label class="field"><span>Stay signed in</span><select name="stay" id="stay"><option value="">12 hours (default)</option><option value="1d">1 day</option><option value="7d">7 days</option><option value="30d">30 days</option><option value="1y">1 year</option><option value="never">Until I sign out (this device only)</option></select></label>
<button class="btn go">Sign in</button>
</form></div>
<p class="foot">Add this page to your home screen to open it like an app.</p>
</div></div>
<script>(function(){var lg=document.getElementById('lg'),ln=document.getElementById('ln'),pw=document.getElementById('pw');
function set(m){lg.setAttribute('data-mode',m);document.getElementById(m==='family'?'asF':'asA').checked=true;ln.required=m==='family';try{localStorage.setItem('lgAs',m)}catch(e){}(m==='family'&&!ln.value?ln:pw).focus()}
var saved='admin';try{saved=localStorage.getItem('lgAs')||'admin'}catch(e){}set(saved);
document.getElementById('asA').onchange=function(){set('admin')};document.getElementById('asF').onchange=function(){set('family')};
var cw=document.getElementById('codeWrap'),cb=document.getElementById('codeBtn');var codeOn=false;try{codeOn=localStorage.getItem('lgCode')==='1'}catch(e){}
function code(on){cw.style.display=on?'':'none';cb.textContent=on?'I don’t use an authenticator code':'I use two-step sign-in (authenticator code)';try{localStorage.setItem('lgCode',on?'1':'0')}catch(e){}}
code(codeOn);cb.onclick=function(){codeOn=!codeOn;code(codeOn);if(codeOn)cw.querySelector('input').focus()};
var st=document.getElementById('stay');try{st.value=localStorage.getItem('lgStay')||''}catch(e){}
document.getElementById('f').onsubmit=function(){if(lg.getAttribute('data-mode')==='admin')ln.value='';try{localStorage.setItem('lgStay',st.value)}catch(e){}};})();</script>
</body></html>`;

export const dashboardPage = () => String.raw`<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#F6F7F9"><title>LockGuard</title>
<link rel="manifest" href="/manifest.webmanifest"><link rel="apple-touch-icon" href="/icon-192.png">
<meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-capable" content="yes">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&display=swap">
<script src="https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.min.js"></script>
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
const BROWSER_PKGS=new Set(${JSON.stringify([...BROWSER_PACKAGES])});
/** A new app (or one installed with a code) held back by "new apps wait for you". */
function appWaiting(dv,p){return ((dv.applied&&dv.applied.pending)||[]).indexOf(p)>=0}
function isBrowserPkg(p){return BROWSER_PKGS.has(p)||/browser/i.test(p)}
/** Is this app's internet filtered? Apps are not, unless set to Filtered (browsers are, unless set to Not filtered). */
function appFiltered(c,p){if((c.filterSkipApps||[]).indexOf(p)>=0)return false;if(c.appsFilterDefault==='filter')return true;return (c.filterOnlyApps||[]).indexOf(p)>=0||isBrowserPkg(p)}
const GROUP_PRESETS=${JSON.stringify({ games: APP_GROUPS.games.packages, social: APP_GROUPS.social.packages, video: APP_GROUPS.video.packages })};
const DAYS=['S','M','T','W','T','F','S'];
// Which pager page a device's detail view is on, kept across re-renders (e.g. typing in a search
// box) -- and in sessionStorage too, because a phone browser backgrounded for a minute or so often
// throws this whole tab away and reloads it fresh when you switch back, which looked like "it just
// goes back to Overview on its own" with nothing actually wrong.
let deviceSection=sessionStorage.getItem('deviceSection')||null,lastOpenId=sessionStorage.getItem('lastOpenId')||null;
/** Where the page was scrolled in each view, so going back lands where you were instead of at the top. */
const scrollMem={};let curViewKey='';
function viewKey(){return (location.hash||'')+'|'+(deviceSection||'')+'|'+(deviceSection&&subs?subs[deviceSection]||'':'')+'|'+(typeof appSel!=='undefined'&&appSel?appSel:'')}
function rememberScroll(){try{scrollMem[viewKey()]=window.pageYOffset||0}catch(e){}}
function restoreScroll(y){const go=function(){try{window.scrollTo(0,y||0)}catch(e){}};go();setTimeout(go,60);setTimeout(go,250)}
function setDeviceSection(v){deviceSection=v;try{v?sessionStorage.setItem('deviceSection',v):sessionStorage.removeItem('deviceSection')}catch(e){}}
let deviceSearch='';
// A device page has 5 groups in a side menu, and each group has a few tabs along the top. Both the
// group and the tab are remembered (also in sessionStorage -- a phone browser backgrounded for a
// minute often throws the tab away and reloads it, which looked like "it goes back by itself").
let subs={};try{subs=JSON.parse(sessionStorage.getItem('subs')||'{}')||{}}catch(e){subs={}}
function saveSubs(){try{sessionStorage.setItem('subs',JSON.stringify(subs))}catch(e){}}
const GROUPS=[
 {key:'overview',label:'Overview',icon:'home',subs:[['status','Status'],['messages','Messages'],['log','Activity log']]},
 {key:'safety',label:'Safety',icon:'message',subs:[['health','Health check'],['msgalerts','Message alerts'],['screenshots','Screenshots'],['remote','Remote control']]},
 {key:'apps',label:'Apps',icon:'apps',subs:[['main','Main'],['regular','Apps'],['addons','Add-ons'],['kiosk','Home screen'],['blocking','Blocked'],['system','System apps'],['store','Play Store'],['appstore','App store'],['updates','Updates']]},
 {key:'youtube',label:'YouTube',icon:'apps',subs:[['main','Main'],['yt','YouTube'],['music','YouTube Music']]},
 {key:'time',label:'Screen time',icon:'clock',subs:[['main','Main'],['report','Usage'],['limits','Limits'],['shabbos','Shabbos mode']]},
 {key:'browser',label:'Browser',icon:'globe',subs:[['main','Main'],['summary','At a glance'],['access','Filter level'],['youtube','YouTube'],['history','Sites visited'],['sites','Allowed sites'],['apps','Browser apps'],['inspect','Inspection (advanced)']]},
 {key:'calls',label:'Calls & texts',icon:'phone',subs:[['rules','Who can call'],['contacts','Contacts'],['calllog','Call log'],['texts','Texts']]},
{key:'internet',label:'Internet',icon:'wifi',subs:[['network','Wi-Fi'],['dns','Website filter'],['appnet','Internet for apps'],['traffic','Traffic log']]},
 {key:'security',label:'Security',icon:'shield',subs:[['screen','Screen lock'],['applock','App lock'],['admincode','Admin code'],['restrictions','Restrictions']]},
 {key:'device',label:'Device',icon:'device',subs:[['screen','Screen and sound'],['location','Location'],['usermenu','Phone menu'],['menu','Settings menu'],['updates','Updates'],['device','Controls']]}];
/** The tabs of a group in the New look. Browser: the two rarely used tabs are one "Advanced", the YouTube tab (a copy of the YouTube group) is gone, and the filter-level tab no longer repeats the choices at the top of the page. Apps: hidden system apps live inside Blocked. Internet: the address lists say what they are. The Legacy look always uses GROUPS as written. */
const NEW_SUBS={
 apps:[['regular','Apps'],['addons','Add-ons'],['kiosk','Home screen'],['blocking','Blocked'],['store','Play Store'],['appstore','App store'],['updates','Updates']],
 browser:[['summary','At a glance'],['access','Schedule and words'],['history','Sites visited'],['sites','Allowed sites'],['advanced','Advanced']],
 youtube:[['yt','YouTube']],
 time:[['report','Usage'],['limits','Limits'],['shabbos','Shabbos mode']],
 internet:[['network','Wi-Fi'],['dns','Blocked and allowed addresses'],['appnet','Internet for apps'],['traffic','Traffic log']]};
// A link to a tab that the New look folded away goes to the tab that now holds it.
const NEW_SUB_MAP={browser:{apps:'advanced',inspect:'advanced',youtube:{g:'youtube',s:'yt'}},apps:{system:'blocking'},youtube:{music:{g:'music',s:'music'}}};
const NEW_SUB_HELP={
 'browser/access':'Which kinds of site are closed, SafeSearch, pictures and ads are at the top of this page. These are the extras: a different level at set times, pictures on chosen sites, ads, blocked words. To block or allow one single address in every app, use Internet, Blocked and allowed addresses.',
 'browser/advanced':'Rarely needed: web pages that open inside other apps, Chrome settings, and Inspection, which lets the filter look inside Chrome and other browsers.',
 'internet/dns':'Block or allow single addresses by name (like example.com) in every app, not only in browsers. To close whole kinds of site (adult, gambling and so on) use Browser and web, the level at the top of that page.'};
function subsFor(G){return uiMode==='new'&&NEW_SUBS[G.key]?NEW_SUBS[G.key]:G.subs}
function getSub(g){const G=GROUPS.find(function(x){return x.key===g});const v=subs[g];const L=subsFor(G);return L.some(function(x){return x[0]===v})?v:L[0][0]}
/** The settings a search finds, best first: [{t,g,s,d}] (t = setting, g/s = group and tab, d = what it is about). */
function searchSettings(q,extra,allowed){
 const seen=new Set(),scored=[];
 const all=SETTINGS_INDEX.map(function(e){return {t:e[0],g:e[1],s:e[2],d:e[3]||''}}).concat((extra||[]).map(function(e){return {t:e[0],g:e[1],s:e[2],d:''}}));
 for(const e of all){
  if(allowed&&!allowed(e.g))continue;
  const k=e.t+'|'+e.g+'|'+e.s;if(seen.has(k))continue;seen.add(k);
  const sc=Math.max(fuzzyScore(q,e.t,FUZZY_SYN),e.d?0.85*fuzzyScore(q,e.t+' '+e.d,FUZZY_SYN):0);
  if(sc>=0.6)scored.push([sc,e])}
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
  const nodes=document.querySelectorAll('#main h2, #main .setting .grow > div:first-child, #main .setting > div:first-child');
  for(const n of nodes){if(String(n.textContent||'').replace(/\s+/g,' ').trim().replace(/\s*\(\d+\)$/,'')!==want)continue;
   const box=n.closest('.setting')||n.closest('.card')||n;
   box.scrollIntoView({behavior:'smooth',block:'center'});box.classList.add('flash');setTimeout(function(){box.classList.remove('flash')},2200);return}
 }catch(e){}}
function goTo(g,sub){rememberScroll();if(uiMode==='new'&&sub){const t=(NEW_SUB_MAP[g]||{})[sub];if(t&&typeof t==='object'){g=t.g;sub=t.s}else if(t)sub=t}setDeviceSection(g);if(sub){subs[g]=sub;saveSubs()}render()}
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
function h(tag,attrs){const e=document.createElement(tag);attrs=attrs||{};
 for(const k in attrs){if(k==='class')e.className=attrs[k];else if(k.startsWith('on'))e[k]=attrs[k];else if(attrs[k]!==false&&attrs[k]!=null)e.setAttribute(k,attrs[k])}
 for(let i=2;i<arguments.length;i++){const c=arguments[i];if(c==null||c===false)continue;e.append(c.nodeType?c:document.createTextNode(String(c)))}
 return e}
// Same white-on-red icon tiles as the phone app itself: these are the exact vector paths from
// android/app/src/main/res/drawable/ic_*_tile.xml (and ic_shield.xml), not lookalikes, so the
// dashboard's icons are pixel-for-pixel the same glyphs the app uses for the same sections. "doc"
// is the one icon the phone has no equivalent for (the dashboard's own Log page).
const SVGNS='http://www.w3.org/2000/svg';
const ICONS={
 lock:'M18,8h-1L17,6c0,-2.76 -2.24,-5 -5,-5S7,3.24 7,6v2L6,8c-1.1,0 -2,0.9 -2,2v10c0,1.1 0.9,2 2,2h12c1.1,0 2,-0.9 2,-2L20,10c0,-1.1 -0.9,-2 -2,-2zM12,17c-1.1,0 -2,-0.9 -2,-2s0.9,-2 2,-2 2,0.9 2,2 -0.9,2 -2,2zM15.1,8L8.9,8L8.9,6c0,-1.71 1.39,-3.1 3.1,-3.1 1.71,0 3.1,1.39 3.1,3.1v2z',
 apps:'M4,8h4L8,4L4,4v4zM10,20h4v-4h-4v4zM4,20h4v-4L4,16v4zM4,14h4v-4L4,10v4zM10,14h4v-4h-4v4zM16,4v4h4L20,4h-4zM10,8h4L14,4h-4v4zM16,14h4v-4h-4v4zM16,20h4v-4h-4v4z',
 globe:'M12,2C6.48,2 2,6.48 2,12s4.48,10 10,10 10,-4.48 10,-10S17.52,2 12,2zM18.92,8h-2.95c-0.32,-1.25 -0.78,-2.45 -1.38,-3.56C16.57,5.14 18.03,6.35 18.92,8zM12,4.04c0.83,1.2 1.48,2.53 1.91,3.96h-3.82C10.52,6.57 11.17,5.24 12,4.04zM4.26,14C4.1,13.36 4,12.69 4,12s0.1,-1.36 0.26,-2h3.38C7.56,10.66 7.5,11.33 7.5,12s0.06,1.34 0.14,2L4.26,14zM5.08,16h2.95c0.32,1.25 0.78,2.45 1.38,3.56C7.43,18.86 5.97,17.65 5.08,16zM8.03,8L5.08,8c0.89,-1.65 2.35,-2.86 4.33,-3.56C8.81,5.55 8.35,6.75 8.03,8zM12,19.96c-0.83,-1.2 -1.48,-2.53 -1.91,-3.96h3.82C13.48,17.43 12.83,18.76 12,19.96zM14.34,14L9.66,14C9.57,13.34 9.5,12.68 9.5,12s0.07,-1.34 0.16,-2h4.68c0.09,0.66 0.16,1.32 0.16,2S14.43,13.34 14.34,14zM14.59,19.56c0.6,-1.11 1.06,-2.31 1.38,-3.56h2.95C18.03,17.65 16.57,18.86 14.59,19.56zM16.36,14c0.08,-0.66 0.14,-1.33 0.14,-2s-0.06,-1.34 -0.14,-2h3.38C19.9,10.64 20,11.31 20,12s-0.1,1.36 -0.26,2L16.36,14z',
 key:'M12.65,10C11.83,7.67 9.61,6 7,6c-3.31,0 -6,2.69 -6,6s2.69,6 6,6c2.61,0 4.83,-1.67 5.65,-4H17v4h4v-4h2v-4H12.65zM7,14c-1.1,0 -2,-0.9 -2,-2c0,-1.1 0.9,-2 2,-2s2,0.9 2,2C9,13.1 8.1,14 7,14z',
 message:'M20,2L4,2c-1.1,0 -2,0.9 -2,2v18l4,-4h14c1.1,0 2,-0.9 2,-2L22,4c0,-1.1 -0.9,-2 -2,-2zM6,9h12v2L6,11L6,9zM14,14L6,14v-2h8v2zM18,8L6,8L6,6h12v2z',
 device:'M17,19L7,19L7,5h10v14zM17,1L7,1c-1.1,0 -2,0.9 -2,2v18c0,1.1 0.9,2 2,2h10c1.1,0 2,-0.9 2,-2L19,3c0,-1.1 -0.9,-2 -2,-2z',
 home:'M10,20v-6h4v6h5v-8h3L12,3 2,12h3v8z',more:'M3,18h18v-2H3v2zM3,13h18v-2H3v2zM3,6v2h18V6H3z',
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
function snack(t,bad){const s=document.getElementById('snack');s.textContent=t;s.style.background=bad?'var(--error)':'';s.style.color=bad?'#fff':'';s.style.display='block';clearTimeout(snack.t);snack.t=setTimeout(function(){s.style.display='none'},4500)}
async function call(method,path,body){
 const r=await fetch(path,{method:method,headers:{'content-type':'application/json'},body:body&&JSON.stringify(body)});
 const d=await r.json().catch(function(){return{}});
 if(r.status===401)location.reload();
 if(!r.ok)throw new Error(d.error||r.statusText);return d}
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
async function load(){
 state=await call('GET','/api/state');devices=stampBase(await call('GET','/api/devices'));browsers=stampBase(await call('GET','/api/browsers'));windevices=await call('GET','/api/windevices');
 for(const b of browsers)b.isBrowser=true;
 if(state.session.role==='admin')clients=await call('GET','/api/clients');
 render();
 call('GET','/api/latest-agent').then(function(r){if(JSON.stringify(r.latest)!==JSON.stringify(latest)){latest=r.latest;render()}}).catch(function(){})}
async function saveConfigFor(d,msg){
 if(d.isWindows){const r=await call('PUT','/api/windevices/'+d.id+'/config',{config:d.config,filterOn:d.filterOn,win:d.win});snack(msg||'Saved. The computer applies it within a minute.');return r}
 // Only what was changed on this page goes to the server, on top of the newest settings: an older page never undoes a newer change.
 const now=JSON.parse(JSON.stringify(d.config)),base=d.__base?JSON.parse(d.__base):null;
 const r=await call('PUT',(d.isBrowser?'/api/browsers/':'/api/devices/')+d.id+'/config',base?{__mergePatch:mergePatch(base,now)}:now);d.__base=JSON.stringify(now);snack(msg||'Saved. Phones update '+pickup()+'.');return r}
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
  if(p[1]){const a=h('a',null,p[0]);a.onclick=function(){location.hash=p[1]};c.append(a)}else c.append(h('b',null,p[0]))})}
function pageHead(m,title,sub){m.append(h('div',{class:'pagehead'},h('div',{class:'grow'},h('h1',null,title),sub?h('div',{class:'sub'},sub):null)))}
function render(){renderPage();renderTabbar();keepTabsInView();switchTexts(document);abeFab()}
/** "Computer view" (More, on a phone): the page laid out as wide as on a computer and shrunk to fit. Remembered in this browser. */
function wideView(){try{return localStorage.getItem('wideView')==='1'}catch(e){return false}}
function applyWide(){try{const v=document.querySelector('meta[name=viewport]');if(v)v.content=wideView()?'width=1000':'width=device-width,initial-scale=1'}catch(e){}}
applyWide();
/** The bottom tabs on a phone: the places used most; the rest is one tap away under More. (Hidden on a computer.) */
function renderTabbar(){
 const el=document.getElementById('tabbar');if(!el||!state)return;el.textContent='';
 const d=tab==='devices'&&openId?devices.find(function(x){return x.id===openId}):null;
 try{document.body.classList.toggle('insec',!!d&&!!deviceSection&&deviceSection!=='overview')}catch(e){}
 const add=function(icon,label,on,n,go){const b=h('button',{type:'button',class:on?'on':''},svgIcon(icon,'currentColor'),h('span',null,label));if(n)b.append(h('span',{class:'badge'},String(n)));b.onclick=go;el.append(b)};
 if(d){
  const home=uiMode==='new'?!deviceSection:(!deviceSection||deviceSection==='overview');
  const nHome=(d.messages||[]).length+(d.appRequests||[]).length;
  add('home','Home',home,nHome,function(){if(uiMode==='new')backHome();else goTo('overview')});
  if(can('apps'))add('apps','Apps',deviceSection==='apps',0,function(){goTo('apps')});
  if(can('time'))add('clock','Time',deviceSection==='time',0,function(){goTo('time')});
  if(can('browser'))add('globe','Web',deviceSection==='browser',(d.siteRequests||[]).length,function(){goTo('browser')});
  add('more','More',!home&&['apps','time','browser'].indexOf(deviceSection)<0,0,function(){moreSheet(d)});
 }else{
  const nReq=devices.reduce(function(n,x){return n+(x.appRequests||[]).length+(x.siteRequests||[]).length+(x.messages||[]).length},0);
  add('device','Phones',tab==='devices',0,function(){location.hash='devices'});
  add('message','Requests',tab==='requests',nReq,function(){location.hash='requests'});
  if(state.session&&state.session.role==='admin')add('shield','Settings',tab==='settings',0,function(){location.hash='settings'});
  add('more','More',['devices','requests','settings'].indexOf(tab)<0,0,function(){moreSheet(null)});
 }}
/** Everything that has no tab of its own, as a list over the page. */
function moreSheet(d){
 const card=h('div',{class:'card'},h('h2',null,'More')),list=h('div',{class:'morelist'});card.append(list);
 const sheet=appSheet(card,function(){sheet.remove()});sheetTop=0;
 const row=function(icon,label,go){const b=h('button',{type:'button'},svgIcon(icon,'currentColor'),h('span',null,label));b.onclick=function(){sheet.remove();go()};list.append(b)};
 if(d){for(const g of GROUPS)if(['overview','apps','time','browser'].indexOf(g.key)<0&&can(g.key))row(g.icon,g.label,function(){goTo(g.key)});
  if(uiMode==='new'&&can('youtube'))row('apps','YouTube Music',function(){goTo('music')})}
 const admin=state.session&&state.session.role==='admin',inApp=state.session&&state.session.phone;
 if(!inApp){
  if(d)row('device','All phones',function(){location.hash='devices'});
  row('apps','Add a device',function(){location.hash='codes'});
  row('device','Recently deleted',function(){location.hash='deleted'});
  if(admin){row('message','Activity',function(){location.hash='audit'});row('apps','Templates',function(){location.hash='templates'});row('phone','Clients',function(){location.hash='clients'});if(d)row('shield','Settings',function(){location.hash='settings'})}
  row('wifi','Server',function(){location.hash='server'})}
 row('home',uiMode==='new'?'Switch to the Legacy look':'Switch to the New look',function(){setUiMode(uiMode==='new'?'legacy':'new')});
 row('device',wideView()?'Phone view':'Computer view (small, everything at once)',function(){try{localStorage.setItem('wideView',wideView()?'0':'1')}catch(e){}applyWide();render()});
 row('shield',inApp?'Close':'Sign out',function(){if(inApp&&window.LockGuardApp)window.LockGuardApp.close();else location.href='/logout'});
 document.body.append(sheet)}
/** Abe's face: a drawn likeness (short brown hair, clear glasses, smile, navy shirt) on black. */
const ABE_SVG='<svg viewBox="8 7 48 48" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><rect x="0" y="0" width="64" height="64" fill="#111"/><path d="M9 64c2-11 11-16 23-16s21 5 23 16z" fill="#22315f"/><path d="M24 49.5c2.4 1.6 5 2.3 8 2.3s5.6-.7 8-2.3" stroke="#1a254a" stroke-width="1.4" fill="none"/><rect x="27" y="39" width="10" height="10" rx="4" fill="#e3b08c"/><circle cx="20" cy="31" r="3.2" fill="#e9b896"/><circle cx="44" cy="31" r="3.2" fill="#e9b896"/><ellipse cx="32" cy="30" rx="12" ry="13.5" fill="#f0c4a2"/><path d="M19.6 27.5c-.6-9.5 5.4-15.3 12.6-15.3 7.6 0 13.3 5 12.2 14.6-1.6-3.6-5.4-6.4-12.3-6.4-6.4 0-10.4 2.6-12.5 7.1z" fill="#5b3a25"/><path d="M23.5 25.6c1.6-.7 3.5-.8 5.2-.3M35.3 25.3c1.7-.5 3.6-.4 5.2.3" stroke="#4a2f1f" stroke-width="1.3" stroke-linecap="round" fill="none"/><rect x="21.8" y="27" width="9" height="6.6" rx="2.4" fill="rgba(255,255,255,.12)" stroke="#e8eef3" stroke-width="1.05"/><rect x="33.2" y="27" width="9" height="6.6" rx="2.4" fill="rgba(255,255,255,.12)" stroke="#e8eef3" stroke-width="1.05"/><path d="M30.8 29.4h2.4" stroke="#eef3f7" stroke-width="1.3"/><circle cx="26.3" cy="30.4" r="1.1" fill="#2b1d14"/><circle cx="37.7" cy="30.4" r="1.1" fill="#2b1d14"/><path d="M31.2 33.2c-.4 1.3-.2 2.3.9 2.5" stroke="#d39c7b" stroke-width="1.1" fill="none" stroke-linecap="round"/><path d="M26.6 37.4c3.1 2.9 7.7 2.9 10.8 0" stroke="#8d4a3c" stroke-width="1.6" fill="#fff" stroke-linecap="round"/></svg>';
let abeOpen=!!window.AbeAiApp; // the Abe AI app opens straight to Abe
window.__abeToggle=function(){abeOpen=!abeOpen;abeFab()};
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
 curViewKey=viewKey();
 renderBar();
 const toolsBox=document.getElementById('tools');if(toolsBox)toolsBox.textContent=''; // the phone's page puts pause/play and the search here
 const m=document.getElementById('main');m.textContent='';
 const who=document.getElementById('who');if(who&&state&&state.session)who.textContent=state.session.helper?state.session.helper+(state.session.viewOnly?' (view only)':''):state.session.role==='admin'?'Administrator':'Client account';
 if(inApp&&who){who.textContent='';who.append(h('button',{class:'btn tonal',style:'padding:6px 14px',onclick:function(){if(window.LockGuardApp)window.LockGuardApp.close();else location.href='/logout'}},'Close'))}
 if(tab==='devices'&&openId){const d=devices.find(function(x){return x.id===openId});if(d){setCrumbs([['Devices','devices'],[d.name]]);renderDeviceDetail(m,d);return}openId=null}
 if(tab==='devices'&&openBrowserId){const b=browsers.find(function(x){return x.id===openBrowserId});if(b){setCrumbs([['Devices','devices'],[b.name]]);renderBrowserDetail(m,b);return}openBrowserId=null}
 if(tab==='devices'&&openWinId){const w=windevices.find(function(x){return x.id===openWinId});if(w){setCrumbs([['Devices','devices'],[w.name]]);renderWinDetail(m,w);return}openWinId=null}
 if(tab==='server'){setCrumbs([['Devices','devices'],['Server']]);pageHead(m,'Server','The computer that runs this dashboard');renderServer(m);return}
 if(tab==='requests'){setCrumbs([['Devices','devices'],['Requests']]);pageHead(m,'Requests','Everything the phones asked for, by phone. Unanswered requests go away by themselves after a week.');renderRequestsPage(m);return}
 if(tab==='codes'||tab==='settings'||tab==='clients'||tab==='audit'||tab==='templates'||tab==='deleted'){
  const T={codes:'Add a device',clients:'Clients',settings:'Settings',audit:'Activity',templates:'Templates',deleted:'Recently deleted'}[tab];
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

/* ---------- devices ---------- */
const NAMES={addTime:'Extra screen time',askPinControl:'Show PIN-control prompt',openStore:'Open Play Store',closeStore:'Close Play Store',lock:'Lock screen',reboot:'Reboot',wipe:'Wipe',release:'Release device',install:'Install APK',uninstall:'Uninstall app',sync:'Sync','install-result':'Install result','code:install':'Install code used','code:uninstall':'Removal code used',setPin:'Set screen PIN',clearPin:'Remove screen lock',unlock:'Unlock',addWifi:'Add Wi-Fi',resetAppCode:'Reset app code',updateAgent:'Update agent','uninstall-result':'Uninstall result',listSystemApps:'Scan for hidden system apps',locate:'Find location',checkUpdates:'Check for app updates',updateApp:'Update app',screenshot:'Screenshot'};
const ICON={hide:'🙈',show:'👁️',app:'📦',error:'⚠️',command:'▶️',restriction:'🔒',local:'🔑',security:'🛡️',update:'⬆️',lock:'🔒',watchdog:'👀'};
function isOnline(d){return d.lastSeen&&Date.now()-d.lastSeen<12*60000}
function lockedNow(d){const lk=d.info.lock;return lk&&lk.until>Date.now()}
function storeOpen(d){const u=d.info&&d.info.storeUntil;return u===-1||(u>0&&u>Date.now())}
function browsingFreely(d){return d.info.browseUntil&&d.info.browseUntil>Date.now()}
function needsUpdate(d){return latest&&d.info.versionCode&&d.info.versionCode<latest.versionCode}
/** How long until a phone has picked up a change, from the server's real numbers (the texts used to say "'+pickup()+'" everywhere).
 * On the Raspberry Pi a phone is waiting for news and is woken at once; on Cloudflare it checks in on its own timer. */
function pickup(){
 const p=(state&&state.polling)||{};
 if(p.instant)return 'within a few seconds';
 const s=p.idle||300;
 return 'within about '+(s<120?s+' seconds':Math.round(s/60)+' minutes')}
function pickupNext(){return (state&&state.polling&&state.polling.instant)?'within a few seconds':'at its next check-in ('+pickup()+')'}
/** Asks the phone to update LockGuard now (the same as Device → Updates → Update agent), for the Update button beside the health check's warning. */
/** Health check → Fix now: the phone gives itself everything it needs again (accessibility, location, usage access, battery) at once. */
async function fixSelf(d){try{await call('POST','/api/devices/'+d.id+'/command',{type:'grantAll',args:{packageName:SELF_PACKAGE}});snack('Sent. LockGuard gives itself everything it needs '+pickupNext()+'.')}catch(e){snack(e.message,1)}}
async function updateNow(d){
 try{await call('POST','/api/devices/'+d.id+'/command',{type:'updateAgent',args:{}});snack('Update started. The phone installs it '+pickup()+' and LockGuard restarts by itself.');load()}catch(e){snack(e.message,1)}}
function pendingApps(d){const want=new Set(d.applied.hide);return d.packages.filter(function(p){return want.has(p.p)!==p.h})}
function pendingCount(d){return pendingApps(d).length}
function chipsFor(d,full){
 const c=h('div',{style:'margin-top:6px;display:flex;flex-wrap:wrap;gap:6px 0'});
 if(d.syncPaused)c.append(h('span',{class:'chip warn'},'Not connected (paused on the phone)'));
 else c.append(h('span',{class:'chip '+(isOnline(d)?'ok':'bad')},h('span',{class:'dot'}),isOnline(d)?'Online':'Offline'));
 const bat=d.info.battery;
 if(bat)c.append(h('span',{class:'chip '+(bat.pct<=15&&!bat.charging?'bad':'')},svgIcon('battery','currentColor'),bat.pct+'%'+(bat.charging?' · charging':'')));
 const wf=d.info.wifi;
 if(wf)c.append(h('span',{class:'chip'},svgIcon(wf.transport==='wifi'?'wifi':'device','currentColor'),
  wf.transport==='wifi'?(wf.ssid||'Wi-Fi'):wf.transport==='mobile'?('SIM card'+(wf.carrier?' — '+wf.carrier:'')):'No connection'));
 if(d.inflight.some(function(x){return x.type==='lock'})||d.pending)c.append(h('span',{class:'chip warn'},'Command pending'));
 if(lockedNow(d))c.append(h('span',{class:'chip warn'},'Locked until '+hl(d.info.lock.until)));
 if(storeOpen(d))c.append(h('span',{class:'chip warn'},'Play Store open'+(d.info.storeUntil>0?' until '+new Date(d.info.storeUntil).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'}):'')));
 if(browsingFreely(d))c.append(h('span',{class:'chip warn'},'Free browsing until '+hl(d.info.browseUntil)));
 if(d.info.kiosk)c.append(h('span',{class:'chip ok'},'Home screen mode'));
 if(d.info.deviceOwner===false)c.append(h('span',{class:'chip bad'},'Not device owner!'));
 if(needsUpdate(d))c.append(h('span',{class:'chip warn'},'Update available'));
 if(full){const vc=viaChip(d);if(vc)c.append(vc)}
 const n=pendingCount(d);if(n&&full)c.append(h('span',{class:'chip warn',title:pendingApps(d).map(function(p){return p.l||p.p}).join(', ')},n+' changes pending'));
 return c}
let devSearch='',devFilter='all';
const bulkSel=new Set();
function trow(icon,name,subtitle,statusEl,batt,seen,hash,checkId){
 const r=h('div',{class:'trow'});
 r.onclick=function(){location.hash=hash};
 let box=h('div');
 if(checkId){
  const cb=h('input',{type:'checkbox',title:'Select'});cb.checked=bulkSel.has(checkId);
  cb.onclick=function(e){e.stopPropagation()};
  cb.onchange=function(){cb.checked?bulkSel.add(checkId):bulkSel.delete(checkId);r.dispatchEvent(new CustomEvent('selchange',{bubbles:true}))};
  box=cb}
 r.append(box,h('div',{class:'who'},h('div',{class:'avatar'},svgIcon(icon,'currentColor')),h('div',null,h('div',{class:'name'},name),h('div',{class:'mute small'},subtitle))),
  statusEl,h('div',{class:'c-batt mute'},batt),h('div',{class:'c-seen mute'},seen),h('div',{class:'mute'},'›'));
 return r}
function renderDevices(m){
 if(uiMode==='new'){renderDevicesNew(m);return}
 const total=devices.length+browsers.length+windevices.length;
 const head=h('div',{class:'pagehead'},h('div',{class:'grow'},h('h1',null,'Devices'),h('div',{class:'sub',id:'devcount'},total+(total===1?' device':' devices'))));
 const bar=h('div',{class:'toolbar'});
 bar.append(btn('Refresh','tonal',load));
 const codes=h('button',{class:'btn'},'Add device');codes.onclick=function(){location.hash='codes'};bar.append(codes);
 bar.append(btn('Downloads','tonal',function(){location.hash='codes';setTimeout(function(){const x=document.getElementById('downloads');if(x)x.scrollIntoView({behavior:'smooth'})},120)}));
 bar.append(btn('Recently deleted','tonal',function(){location.hash='deleted'}));
 if(state.session.role==='admin'){
  const act=h('button',{class:'btn tonal'},'Activity');act.onclick=function(){location.hash='audit'};
  const tp=h('button',{class:'btn tonal'},'Templates');tp.onclick=function(){location.hash='templates'};bar.append(tp);
  const clients=h('button',{class:'btn tonal'},'Clients');clients.onclick=function(){location.hash='clients'};
  const settings=h('button',{class:'btn tonal'},'Settings');settings.onclick=function(){location.hash='settings'};
  bar.append(act,clients,settings)}
 head.append(bar);m.append(head);
 if(!total){
  m.append(h('div',{class:'card empty'},h('h2',null,'No devices yet'),h('p',{class:'mute'},'Press "Add device" to get a code for a phone or a Browser.')));
  return}

 renderInboxLink(m);
 // search + filter (filters rows in place, so typing never loses its place)
 const q=h('input',{type:'text',placeholder:'Search devices…',value:devSearch});
 const f=h('select');
 for(const o of [['all','All devices'],['online','Online'],['offline','Offline'],['update','Needs an update'],['locked','Locked now']])f.append(new Option(o[1],o[0]));
 f.value=devFilter;
 m.append(h('div',{class:'filters'},q,f));
 const bulk=h('div',{class:'bulk'});bulk.style.display='none';m.append(bulk);

 const rows=[];
 const t=h('div',{class:'table'});
 t.append(h('div',{class:'trow thead'},h('div'),h('div',null,'Device'),h('div',null,'Status'),h('div',null,'Battery'),h('div',null,'Last seen'),h('div')));
 for(const d of devices){
  const st=h('div',null);
  if(d.syncPaused)st.append(h('span',{class:'chip warn'},'Paused'));
  else st.append(h('span',{class:'chip '+(isOnline(d)?'ok':'bad')},h('span',{class:'dot'}),isOnline(d)?'Online':'Offline'));
  if(lockedNow(d))st.append(h('span',{class:'chip warn'},'Locked'));
  if(needsUpdate(d))st.append(h('span',{class:'chip warn'},'Update'));
  {const vc=viaChip(d);if(vc)st.append(vc)}
  const bat=d.info.battery;
  const sub=(state.session.role==='admin'&&d.ownerId)?d.ownerId:'Android phone';
  const row=trow('device',d.name,sub,st,bat?bat.pct+'%'+(bat.charging?' · charging':''):'—',ago(d.lastSeen),'device/'+d.id,d.id);
  rows.push({el:row,text:(d.name+' '+sub).toLowerCase(),phone:d});t.append(row)}
 for(const b of browsers){
  const row=trow('globe','Browser',b.name+' · no LockGuard app on this phone',h('div',null,h('span',{class:'chip'},'Browser')),'—',b.lastSeen?ago(b.lastSeen):'—','browser/'+b.id);
  rows.push({el:row,text:('browser '+b.name).toLowerCase(),phone:null});t.append(row)}
 for(const w of windevices){
  const row=trow('device',w.name,(w.info.hostname||'LockGuard')+' · Windows',h('div',null,h('span',{class:'chip '+(w.filterOn||w.enabled?'ok':'')},w.filterOn?'Filter on':w.enabled?'Locked down':'No filter')),'—',w.lastSeen?ago(w.lastSeen):'—','win/'+w.id);
  rows.push({el:row,text:(w.name+' windows '+(w.info.hostname||'')).toLowerCase(),phone:null});t.append(row)}
 const none=h('div',{class:'empty mute'},'No devices match.');none.style.display='none';
 t.append(none);
 m.append(t);

 const visible=function(r){
  if(devSearch&&!fuzzyHit(devSearch,r.text))return false;
  if(devFilter==='all')return true;
  const d=r.phone;if(!d)return false;
  return devFilter==='online'?isOnline(d)&&!d.syncPaused:devFilter==='offline'?!isOnline(d):devFilter==='update'?needsUpdate(d):devFilter==='locked'?lockedNow(d):true};
 const drawBulk=function(){
  const ids=rows.filter(function(r){return r.phone&&bulkSel.has(r.phone.id)&&visible(r)}).map(function(r){return r.phone.id});
  bulk.textContent='';
  if(!ids.length){bulk.style.display='none';return}
  bulk.style.display='flex';
  bulk.append(h('b',null,ids.length+(ids.length===1?' phone selected':' phones selected')));
  const send=async function(label,type,args,confirmMsg){
   if(confirmMsg&&!confirm(confirmMsg))return;
   let ok=0,bad=0;
   for(const id of ids){try{await call('POST','/api/devices/'+id+'/command',{type:type,args:args||{}});ok++}catch(e){bad++}}
   snack(label+' queued for '+ok+(ok===1?' phone':' phones')+(bad?' ('+bad+' failed)':'')+'. Each runs it at its next check-in.',bad>0);load()};
  bulk.append(btn('Sync now','tonal',function(){return send('Sync','sync')}),
   btn('Lock screen','tonal',function(){return send('Lock','lock',{minutes:0},'Lock the screen on '+ids.length+(ids.length===1?' phone?':' phones?'))}),
   btn('Clear','outline',async function(){bulkSel.clear();for(const c of t.querySelectorAll('input[type=checkbox]'))c.checked=false;drawBulk()}))};
 const apply=function(){
  let n=0;
  for(const r of rows){const v=visible(r);r.el.style.display=v?'':'none';if(v)n++}
  none.style.display=n?'none':'block';
  document.getElementById('devcount').textContent=(n===total?total:n+' of '+total)+(total===1?' device':' devices');
  drawBulk()};
 q.oninput=function(){devSearch=q.value;apply()};
 f.onchange=function(){devFilter=f.value;apply()};
 t.addEventListener('selchange',drawBulk);
 apply();drawBulk();
}

function kv(k,v){return h('div',{class:'kv'},h('span',{class:'mute'},k),h('b',null,v))}
function resetCard(d){
 const i=d.info,rs=i.restrictions||[];
 const rows=[];
 rows.push(i.bootloader==='locked'?[1,'Bootloader locked','Nobody can flash or erase the phone from a computer.']
  :i.bootloader==='unlocked'?[0,'Bootloader is UNLOCKED','With an unlocked bootloader the protection can be erased from a computer. Use a phone whose bootloader stays locked.']
  :[2,'Bootloader state unknown','The phone did not report it.']);
 rows.push(i.frpSupported===false?[0,'Android is too old for reset protection','Android 11 or newer is needed.']
  :i.frpAccounts>0?[1,'Reset protection is set','After a reset from recovery mode, setup demands '+i.frpAccounts+' Google account(s) you chose.']
  :[0,'Reset protection is not set','Add your Google account ID under Device → Controls → Factory Reset Protection.']);
 rows.push(rs.indexOf('no_factory_reset')>=0?[1,'Reset from Settings is blocked','']:[0,'Reset from Settings is not blocked','Turn on "Block factory reset from Settings".']);
 rows.push(rs.indexOf('no_safe_boot')>=0?[1,'Safe Mode is blocked','']:[0,'Safe Mode is not blocked','Turn on "Block Safe Mode".']);
 rows.push(rs.indexOf('no_debugging_features')>=0?[1,'Developer options and USB debugging are blocked','']:[0,'Developer options / USB debugging are not blocked','Turn on "Block Developer options and USB debugging" when you are done setting up.']);
 if(i.securityPatch){const months=(Date.now()-new Date(i.securityPatch).getTime())/2629800000;
  rows.push(months<=12?[1,'Security patch '+i.securityPatch,'Recent enough.']:[2,'Security patch '+i.securityPatch+' is old','Old patches have known ways around reset protection. Install system updates.'])}
 const strong=rows.every(function(r){return r[0]===1});
 const card=h('div',{class:'card'},h('div',{class:'row'},h('h2',{class:'grow'},'Reset protection'),h('span',{class:'chip '+(strong?'ok':'warn')},strong?'Strong':'Not yet strong')));
 for(const r of rows)card.append(h('div',{class:'kv'},h('span',null,(r[0]===1?'✅ ':r[0]===0?'❌ ':'⚠️ ')+r[1]),h('span',{class:'mute small',style:'text-align:right;max-width:55%'},r[2])));
 card.append(h('div',{class:'mute small',style:'margin-top:8px'},'No phone protection is unbreakable. This checks the known ways around a reset: resetting from Settings, Safe Mode, USB debugging, an unlocked bootloader, an old system, and simply setting the phone up again.'));
 return card}

function phoneLocalNote(m,text){
 m.append(h('div',{class:'card'},h('div',{class:'mute'},text)))}

/* ---------- Apps hub: Regular Apps / Home Screen Mode / Blocking / System Apps ---------- */
/** Paste a Google Play link: the dashboard only passes it on; the phone finds the app in it, installs it, and holds it for approval unless ticked. */
function renderPlayInstall(m,dv){
 if(dv.isBrowser||dv.isWindows)return;
 const input=h('input',{type:'text',placeholder:'https://play.google.com/store/apps/details?id=…',style:'flex:1;min-width:220px'});
 const out=h('div',{class:'mute small',style:'margin-top:6px'});
 const approve=h('input',{type:'checkbox'});
 const queue=h('div',{style:'margin-top:12px'});
 let timer=null;
 const paintQueue=function(){
  queue.textContent='';const rows=installQueueRows(dv);
  if(rows.length){queue.append(h('div',{class:'mute small',style:'font-weight:600;margin-bottom:4px'},'Install queue'));for(const r of rows)queue.append(installRow(dv,r))}
  const busy=rows.some(function(r){return r.state==='queued'||r.state==='sent'||r.state==='downloading'||r.state==='installing'});
  clearTimeout(timer);
  if(busy)timer=setTimeout(async function(){if(!document.body.contains(queue))return;
   try{const j=await call('GET','/api/devices');const fresh=(j.devices||j).find(function(x){return x.id===dv.id});if(fresh){dv.queuedInstalls=fresh.queuedInstalls;dv.info=fresh.info;dv.results=fresh.results;dv.applied=fresh.applied}}catch(e){}
   paintQueue()},4000)};
 const go=async function(){const link=input.value.trim();if(!link){out.textContent='Paste the app\'s Google Play link first.';return}
  const ok=approve.checked;try{await call('POST','/api/devices/'+dv.id+'/command',{type:'installApp',args:{link:link,approve:ok}});input.value='';out.textContent='Sent. Follow it in the install queue below: the phone finds the app, installs it in the background, and '+(ok?'it opens right away (approved).':'then it waits for your OK.');snack('Sent to the phone.');
   dv.queuedInstalls=(dv.queuedInstalls||[]).concat([{id:'new'+Date.now(),link:link,approve:ok,at:Date.now()}]);paintQueue()}catch(e){out.textContent=e.message}};
 input.addEventListener('keydown',function(e){if(e.key==='Enter')go()});
 m.append(h('div',{class:'card'},h('h2',null,'Install from Google Play'),
  h('div',{class:'mute'},'Paste an app\'s Google Play link and the phone installs it by itself, in the background, with no Play Store and no Google account needed on the phone. It then waits for your OK like any new app, unless you tick Approve right away. Needs the phone to be online. Only free apps.'),
  h('div',{class:'row',style:'margin-top:8px;gap:8px;flex-wrap:wrap;align-items:center'},input,h('label',{class:'row small',style:'gap:6px;white-space:nowrap'},approve,'Approve right away'),btn('Install on this phone','',go)),out,queue));
 paintQueue();}
/** The install queue under "Install from Google Play": what the phone reported for each app sent from a link, refreshed every few seconds while anything is on its way. */
function installQueueRows(dv){
 const rows=[];
 for(const q of (dv.queuedInstalls||[]))rows.push({key:q.id,label:q.link,state:'queued',at:q.at});
 const tracked=new Set();
 for(const e of ((dv.info&&dv.info.installQueue)||[]).slice().reverse()){tracked.add(e.id);rows.push({key:e.id||e.pkg,pkg:e.pkg,label:e.label||e.pkg,state:e.state,pct:e.pct,size:e.size,error:e.error,approved:e.approved,at:e.updated||e.at})}
 for(const r of (dv.results||[]).slice().reverse())if(r.type==='installApp'&&r.ok===false&&!tracked.has(r.id)&&Date.now()-(r.at||0)<86400e3)rows.push({key:r.id,label:'A link',state:'failed',error:r.msg,at:r.at});
 return rows}
function installRow(dv,r){
 const words={queued:'Sent. Waiting for the phone to pick it up…',sent:'The phone got it. Starting…',downloading:'Downloading'+(r.pct!=null?' '+r.pct+'%':'…')+(r.size?' of '+(r.size/1048576).toFixed(1)+' MB':''),installing:'Installing…',installed:'Installed ✓'+(r.approved?' (approved)':''),waiting:'Installed. Waiting for your OK',failed:'Didn\'t install: '+(r.error||'unknown reason')};
 const color=r.state==='failed'?'var(--error)':r.state==='installed'?'var(--good,#2e7d32)':r.state==='waiting'?'var(--primary)':'';
 const img=r.pkg?h('img',{src:'/api/icon/'+r.pkg,alt:'',style:'width:36px;height:36px;border-radius:9px'}):h('div',{style:'width:36px;height:36px;border-radius:9px;background:var(--surface-3)'});
 if(r.pkg)img.onerror=function(){img.replaceWith(h('div',{style:'width:36px;height:36px;border-radius:9px;background:var(--surface-3)'}))};
 const body=h('div',{class:'grow',style:'min-width:0'},h('div',{style:'font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap'},r.label),h('div',{class:'small',style:color?'color:'+color:''},words[r.state]||r.state));
 if(r.state==='downloading'||r.state==='installing'){const pct=r.state==='installing'?100:(r.pct||0);body.append(h('div',{style:'height:6px;border-radius:3px;background:var(--surface-3);margin-top:6px;overflow:hidden'},h('div',{style:'height:100%;width:'+pct+'%;background:var(--primary);transition:width .4s'})))}
 if(r.state==='waiting'&&r.pkg)body.append(h('div',{class:'row',style:'margin-top:6px;gap:8px'},
  btn('Approve','',async function(){dv.config.apps[r.pkg]={mode:'allow',label:r.label};await saveConfigFor(dv,'Approved '+r.label+'. It appears on the phone '+pickup()+'.');render()}),
  btn('Block','danger',async function(){dv.config.apps[r.pkg]={mode:'block',label:r.label};await saveConfigFor(dv,'Blocked '+r.label+'.');render()})));
 return h('div',{class:'app',style:'align-items:flex-start'},img,body)}
function buildAppsHub(m,dv){
 const appsSub=getSub('apps');
 if(appsSub==='regular'){renderWhatsApp(m,dv);
  renderAppRequests(m,dv);renderPlayInstall(m,dv);
  renderAppGroups(m,dv);
  // Same gating as the phone's own Regular Apps section (AdminActivity.buildAppsSection): while
  // Home screen mode is on, app allow/block decisions only come from the Allowed Apps editor in
  // the Home Screen Mode tab -- showing the same editor here too would just be two controls
  // fighting over the same config.apps, with no way to tell here that Home screen mode is why an
  // app looks different than expected.
  if(dv.config.homeScreen){
   const note=h('div',{class:'card'},h('div',{class:'mute'},'Home screen mode is on. Apps can only be allowed or blocked from the Allowed Apps list in the Home screen tab while it\'s on.'));
   note.append(h('div',{style:'margin-top:10px'},btn('Turn off Home screen mode','outline',async function(){
    if(!confirm('Turn off Home screen mode on this phone?'))return;
    dv.config.homeScreen=false;
    for(const pkg in dv.config.apps)if(dv.config.apps[pkg].mode==='soft')delete dv.config.apps[pkg];
    try{await saveConfigFor(dv,'Home screen mode off.')}catch(e){snack(e.message,1)}render()})));
   m.append(note);
  } else {
   renderAppEditor(m,dv);
  }

  const appBox=h('div',{class:'card'},h('h2',null,'Install an APK'));const ar=h('div',{class:'row',style:'margin-top:8px'});
  const file=h('input',{type:'file',accept:'.apk,application/vnd.android.package-archive',style:'display:none'});
  file.onchange=async function(){const f=file.files[0];file.value='';if(!f)return;
   try{const room=await call('GET','/api/apk/room');if(f.size>2*1024*1024*1024){snack('That app is '+Math.round(f.size/1048576)+' MB; the most the Pi takes is 2 GB.',1);return}if(typeof room.free==='number'&&f.size>room.free){snack('Not enough room on the Pi: the app is '+Math.round(f.size/1048576)+' MB and '+Math.max(0,Math.round(room.free/1048576))+' MB is free. Uploads older than a week are removed by themselves.',1);return}}catch(e){}
   snack('Uploading '+f.name+'…');
   try{const j=await new Promise(function(ok,bad){const x=new XMLHttpRequest();x.open('PUT','/api/apk?name='+encodeURIComponent(f.name));let shown=-1;
     x.upload.onprogress=function(e){if(!e.lengthComputable)return;const p=Math.floor(e.loaded*100/e.total);if(p>=shown+10||p===100){shown=p;snack('Uploading '+f.name+': '+p+'%')}};
     x.onload=function(){let r={};try{r=JSON.parse(x.responseText)}catch(e){}if(x.status>=200&&x.status<300)ok(r);else bad(new Error(r.error||('Upload failed (HTTP '+x.status+')')))};
     x.onerror=function(){bad(new Error('Upload failed: the connection to the Pi dropped.'))};x.send(f)});
    await call('POST','/api/devices/'+dv.id+'/command',{type:'install',args:{apkId:j.id,grantAll:grantChk.checked}});snack('Install queued. The phone runs it '+pickupNext()+'.');load()}catch(e){snack(e.message,1)}};
  const grantChk=h('input',{type:'checkbox'});grantChk.checked=true;
  const onPi=!state.server||state.server.runtime==='pi'||!state.server.primary;
  if(onPi)ar.append(file,btn('Upload APK from this computer…','',async function(){file.click()}));
  else appBox.append(h('div',{class:'mute',style:'margin-top:6px'},'Uploading an app (any size) works on the Raspberry Pi dashboard. Open the Pi from the Server page, or install from a link below.'));
  ar.append(btn('Install from link…','',async function(){const url=prompt('Direct https:// link to an APK file');if(!url)return;await call('POST','/api/devices/'+dv.id+'/command',{type:'install',args:{url:url,grantAll:grantChk.checked}});snack('Install queued. The phone runs it '+pickupNext()+'.');load()}));
  ar.append(btn('Uninstall by package…','',async function(){const p=prompt('Package name to uninstall');if(!p)return;await call('POST','/api/devices/'+dv.id+'/command',{type:'uninstall',args:{packageName:p}});snack('Uninstall queued. The phone runs it '+pickupNext()+'.');load()}));
  appBox.append(ar,h('label',{class:'row',style:'margin-top:10px;gap:8px;align-items:center;cursor:pointer'},grantChk,h('span',null,'Give it every permission it asks for (nothing to tap on the phone)')),
   h('div',{class:'mute small',style:'margin-top:8px'},'Uploads go to the Raspberry Pi (up to 2 GB, as long as the Pi and the phone have the room). The phone installs it by itself, without a tap. Uploads are kept for a week. Or use a link, or let the person install from the Play Store with approval mode (Device → Controls).'));
  m.append(appBox);

  // Every permission for an app that is already on the phone.
  const permBox=h('div',{class:'card'},h('h2',null,'Give an app every permission'),
   h('div',{class:'mute'},'Camera, microphone, location, contacts, call log, notifications and the rest are given and locked (they cannot be taken back on the phone). Its accessibility service and notification access are switched on. Special access that Android lets no manager give directly (draw over other apps, usage access, all files, change settings, alarms, battery) is switched on by the phone itself: it opens that switch and flips it, so the screen needs to be on and unlocked; a locked phone does it the next time it is unlocked. The result shows in the activity log.'));
  const permSel=h('select',{style:'flex:1;min-width:200px'});permSel.append(new Option('Choose an app…',''));
  for(const a of (dv.packages||[]).filter(function(x){return x.p!==SELF_PACKAGE}).slice().sort(function(x,y){return String(x.l||x.p).localeCompare(String(y.l||y.p))}))permSel.append(new Option((a.l||a.p)+' ('+a.p+')',a.p));
  permBox.append(h('div',{class:'row',style:'margin-top:10px;gap:8px;flex-wrap:wrap'},permSel,btn('Give every permission','',async function(){
   const p=permSel.value;if(!p){snack('Choose an app first.',1);return}
   try{await call('POST','/api/devices/'+dv.id+'/command',{type:'grantAll',args:{packageName:p}});snack('Sent. The phone does it '+pickupNext()+'; the result shows in the activity log.')}catch(e){snack(e.message,1)}})));
  const lastGrant=(dv.results||[]).slice().reverse().find(function(r){return r.type==='grantAll'});
  if(lastGrant)permBox.append(h('div',{class:'mute small',style:'margin-top:8px'+(lastGrant.ok?'':';color:var(--error)')},'Last time: '+lastGrant.msg));
  m.append(permBox);

  const codeBox=h('div',{class:'card'},h('h2',null,'Codes for this phone'),
   h('div',{class:'mute'},'Locked to this phone — giving the code to a different phone does nothing. Valid 1 hour, one use.'));
  const out=h('div',{style:'margin-top:10px'});
  const paintCode=function(c){out.textContent='';if(!c||c.at+3600e3<Date.now())return;
   out.append(h('div',{class:'code'},c.code),
    h('div',{class:'mute small'},(c.type==='freebrowse'?'Opens one blocked website for '+c.minutes+' minutes: typed in "I have a code" on the blocked page.':'Type on this phone: '+(c.type==='install'?'Install an app.':'Remove agent.'))+' Made '+ago(c.at)+'. It works for one hour from then, one time.'))};
  const genCode=async function(type,minutes){
   const r=await call('POST','/api/codes',{type:type,deviceId:dv.id,minutes:minutes});
   const c={type:type,code:r.code,minutes:r.minutes,at:Date.now()};rememberCode(dv.id,c);paintCode(c)};
  paintCode(codeMemo[dv.id]);
  codeBox.append(h('div',{class:'row',style:'margin-top:8px'},
   btn('Install code','',function(){genCode('install')}),
   btn('Removal code','outline',function(){genCode('uninstall')}),
   btn('Website code','outline',async function(){
    const v=await ask('Open one website for how long?',[{key:'minutes',label:'Duration',options:[['15','15 minutes'],['30','30 minutes'],['60','1 hour'],['120','2 hours'],['240','4 hours']],value:'60'}],'Generate');
    if(!v)return;genCode('freebrowse',parseInt(v.minutes,10))})),out);
  m.append(codeBox);
 } else if(appsSub==='addons'){renderAddons(m,dv);
} else if(appsSub==='kiosk'){
  const hsCard=h('div',{class:'card'},h('h2',null,'Home screen mode'));
  hsCard.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Only allowed apps can be opened'),
   h('div',{class:'mute'},'The agent becomes this phone\'s home screen and shows only the apps you set to Allow, with your logo and your custom icons, plus a "Settings" tile that always shows regardless of the Allow list (see Settings Menu below -- it\'s the only way to reach any part of Settings while this is on). An app set to Block is fully switched off, same as always; one left at Default or set to Soft block just has no icon here and stays installed and running in the background. Calls and texts still work. On or off, nothing in between: the master code on the phone (Administrator) can turn it off there too, and that reaches this switch on the next sync, same as every other setting here.')),
   sw(dv.config.homeScreen,async function(on){
    if(on&&!confirm('Turn on Home screen mode on this phone? First make sure the apps the person needs (phone, messages, maps…) are set to Allow on the Apps tab, because only those will appear.')){render();return}
    dv.config.homeScreen=on;
    // Soft block only means anything while this switch is on; off a leftover "soft" app would be
    // stuck invisible in App rules (no button shows it as selected) instead of back at Default.
    if(!on)for(const pkg in dv.config.apps)if(dv.config.apps[pkg].mode==='soft')delete dv.config.apps[pkg];
    try{await saveConfigFor(dv,on?'Home screen mode on. The phone switches '+pickup()+'.':'Home screen mode off.')}catch(e){snack(e.message,1)}render()})));
  hsCard.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Hide the Administrator button'),
   h('div',{class:'mute'},'Home screen mode always shows an "Administrator" button below the allowed apps, to get back in. Hiding it removes that button for everyone who picks up the phone -- dialing *#*#636#*#* on the phone itself, or turning this back off from here, both still work.')),
   sw(dv.config.hideKioskAdmin,async function(on){dv.config.hideKioskAdmin=on;try{await saveConfigFor(dv,'Saved. The phone applies it '+pickup()+'.')}catch(e){snack(e.message,1)}render()})));
  m.append(hsCard);
  const smCard=h('div',{class:'card'},h('h2',null,'Settings Menu'),
   h('div',{class:'mute'},'The disguised "Settings" tile home screen mode always shows, whatever the Allow list says -- the only way to reach any part of Settings while it\'s on. Which categories it shows and where each one links to is set up on the phone itself (most need no setup at all; a few manufacturer-only screens need a one-time "Learn" there). Same place as Device → Settings menu, shown here too since it\'s part of how home screen mode actually works.'));
  smCard.append(h('div',{style:'margin-top:8px'},btn('Open Device → Settings menu','outline',function(){goTo('device','menu')})));
  m.append(smCard);
  m.append(h('div',{class:'card'},h('h2',null,'Allowed Apps'),h('div',{class:'mute'},'Same Default / Allow / Block / Schedule controls as the Apps tab -- set to Allow whatever should appear while Home screen mode is on, before turning it on above.')));
  renderAppEditor(m,dv);
 } else if(appsSub==='blocking'){
  const bCard=h('div',{class:'card'},h('h2',null,'Whole screens of apps'),
   h('div',{class:'mute'},'A single screen of an app, closed the moment it opens. Pick it on the phone: Administrator → Apps → Blocked → Tap to block → Start, open the app and the screen, press ✓. They are listed and removed on the phone.'));
  m.append(bCard);
  renderBlockedScreens(m,dv);
  renderBlockedParts(m,dv);
  renderWholeAppBlocklist(m,dv);
  if(uiMode==='new'){
   const sys=h('details',{class:'more',open:open['sysapps']?'':null});
   sys.ontoggle=function(){open['sysapps']=sys.open};
   sys.append(h('summary',null,'Hidden system apps (advanced)'));
   renderSystemApps(sys,dv);
   m.append(sys)}
 } else if(appsSub==='store'){
  renderAppRequests(m,dv);renderPlayInstall(m,dv);
  renderStore(m,dv);
 } else if(appsSub==='appstore'){
  renderAppRequests(m,dv);renderPlayInstall(m,dv);
  renderAppStore(m,dv);
 } else if(appsSub==='updates'){
  renderUpdatesSection(m,dv);
 } else if(appsSub==='system'){
  renderSystemApps(m,dv);
 }
}
function renderSystemApps(m,dv){
  const sal=h('div',{class:'card'},h('h2',null,'System apps'),
   h('div',{class:'mute'},'Apps built into the phone with no icon of their own -- not what shows in "Apps on this phone". Scanning asks the phone directly; it is not kept in sync automatically. Blocking one of these needs extra confirmation: it can break a part of the phone.'));
  sal.append(h('div',{style:'margin-top:8px'},btn('Scan for hidden system apps','tonal',async function(){
   await call('POST','/api/devices/'+dv.id+'/command',{type:'listSystemApps',args:{}});
   snack('Scanning. The phone reports back '+pickupNext()+' -- tap Refresh after a moment.');load()})));
  const lastScan=dv.results.slice().reverse().find(function(r){return r.type==='listSystemApps'});
  if(!lastScan)sal.append(h('div',{class:'mute small',style:'margin-top:8px'},'Not scanned yet.'));
  else if(!lastScan.ok)sal.append(h('div',{class:'mute small',style:'margin-top:8px'},'Last scan failed: '+lastScan.msg));
  else{
   let sysApps=[];try{sysApps=JSON.parse(lastScan.msg)}catch(e){}
   sal.append(h('div',{class:'mute small',style:'margin-top:8px'},sysApps.length+' found, as of '+ago(lastScan.at)+'.'));
   const sq=h('input',{type:'text',placeholder:'Search system apps',value:sysAppSearch,style:'width:100%;margin-top:8px'});
   sq.oninput=function(){sysAppSearch=sq.value;const pos=sq.selectionStart;render();const n=document.querySelector('#main input[placeholder="Search system apps"]');if(n){n.focus();n.setSelectionRange(pos,pos)}};
   sal.append(sq);
   const shown=sysApps.filter(function(a){return fuzzyHit(sysAppSearch,(a.l||'')+' '+a.p.split('.').join(' '))});
   for(const a of shown)sal.append(appRow({p:a.p,l:a.l,s:true,prot:false,hiddenOn:a.h?1:0},dv,{triple:true}));
   if(!sysApps.length)sal.append(h('div',{class:'mute'},'No hidden system apps found.'));
   else if(!shown.length)sal.append(h('div',{class:'mute'},'No system apps match.'))}
  m.append(sal);
}

/* ---------- Settings hub: Settings Menu / Permissions / Network / Updates / Device ---------- */
function buildInternetGroup(m,dv){
 const sub=getSub('internet');
 if(sub==='network')renderNetworkSection(m,dv);
 else if(sub==='dns'){renderDnsBlocklist(m,dv);renderDnsAllowlist(m,dv)}
 else if(sub==='traffic')renderTrafficLog(m,dv);
 else if(sub==='appnet'){renderAppFilterModes(m,dv);renderDataLimits(m,dv);renderInternetApps(m,dv)}
}
function buildDeviceGroup(m,dv){
 const sub=getSub('device');
 if(sub==='menu')phoneLocalNote(m,'Most of the 16 categories here already work with no setup at all -- they point at a standard Android settings screen (Wi-Fi, Bluetooth, sound, display…) that works the same on every phone, or (Android Auto) jump straight into that app itself. A handful are this phone brand\'s own screens with no standard Android way to open them by name (notably some Motorola-only ones), so for just those few, Settings → Settings Menu → Learn on the phone itself captures the exact screen once, by physically going there -- genuinely needs to happen on the phone, there is no remote equivalent for an unlisted manufacturer screen. Everything else needs nothing here.');
 else if(sub==='usermenu')renderUserMenu(m,dv);
 else if(sub==='location')renderLocation(m,dv);
 else if(sub==='screen')renderScreenSound(m,dv);
 else if(sub==='updates')renderUpdatesSection(m,dv);
 else if(sub==='device'){renderTemplateCard(m,dv);renderDeviceCard(m,dv)}
}

function renderDeviceDetail(m,d){
 if(d.id!==lastOpenId){lastOpenId=d.id;try{sessionStorage.setItem('lastOpenId',d.id)}catch(e){}setDeviceSection(null);subs={};saveSubs()}
 const headBox=h('div',{class:'pagehead'},h('div',{class:'avatar'},svgIcon('device','currentColor')),h('div',{class:'grow'},h('h1',null,d.name),chipsFor(d,true)),
   btn('Rename','tonal',async function(){const nm=prompt('Name for this phone, so you can tell whose it is (for example "Dovid\'s phone")',d.name);if(!nm||!nm.trim())return;try{await call('PUT','/api/devices/'+d.id+'/name',{name:nm.trim()});snack('Renamed.');load()}catch(e){snack(e.message,1)}}),btn('Refresh','tonal',load));
 m.append(headBox);
 if(state.session&&state.session.viewOnly)m.append(h('div',{class:'card',style:'border-color:var(--warn)'},h('div',{class:'mute'},'This login can only look. Changes have to be made from a full login.')));

 const queue=async function(label,type,args){await call('POST','/api/devices/'+d.id+'/command',{type:type,args:args||{}});snack(label+' queued. The phone runs it '+pickupNext()+'.');load()};
 const cmd=function(box,label,type,args,confirmMsg,cls){box.append(btn(label,cls||'tonal',async function(){
   if(confirmMsg&&!confirm(confirmMsg))return;let a=args;if(typeof args==='function'){a=args();if(!a)return}await queue(label,type,a)}))};

 // ----- Overview (status + location + activity; the phone app has no single tile for this, it's
 // the dashboard's own equivalent of AdminActivity's Overview toggle+status card) -----
 const ov=h('section',{class:'cols'});
 if(window.LockGuardApp&&state.session&&state.session.phone)ov.append(h('div',{class:'card'},h('h2',null,'Only on this phone'),h('div',{class:'mute'},'The master code, emergency unlock, handing the phone to another manager app, and teaching the Settings menu a screen are done on the phone itself.'),h('div',{class:'row',style:'margin-top:10px'},btn('Open the phone\'s own screen','tonal',function(){window.LockGuardApp.phoneScreen()}))));
 if(d.syncPaused)ov.append(h('div',{class:'card',style:'border-color:var(--warn)'},h('h2',null,'Not connected'),h('div',{class:'mute'},'This device is not connected to the dashboard because it was turned off (from this phone\'s own Admin screen, to save battery). It keeps enforcing whatever it had last. It reconnects only when someone turns it back on there — nothing here can reach it in the meantime.')));
 renderSos(ov,d);
 renderHealthSummary(ov,d);
 if(uiMode!=='new')renderWhatsOn(ov,d);
 renderAppRequests(ov,d);
 ytRequestsCard(ov,d,false);ytRequestsCard(ov,d,true);
 if(uiMode!=='new'){renderModes(ov,d);renderAllOff(ov,d);renderPause(ov,d);renderInternetOff(ov,d)}
 renderLevels(ov,d);
 const info=h('div',{class:'card'},h('h2',null,'Phone'));
 info.append(kv('Recovery code',fmtRecovery(d.fallbackCode)||'not seen yet (needs a check-in on a current build)'),
  kv('Android',d.info.android||'?'),kv('Agent build',(d.info.versionCode||'?')+(latest?' (latest '+latest.versionCode+')':'')),
  kv('Last check-in',ago(d.lastSeen)),kv('Battery',d.info.battery?d.info.battery.pct+'%'+(d.info.battery.charging?' (charging)':''):'unknown'),
  kv('Connection',d.info.wifi?(d.info.wifi.transport==='wifi'?'Wi-Fi '+(d.info.wifi.ssid||'(name hidden)')+(d.info.wifi.rssi?' · '+d.info.wifi.rssi+' dBm':''):d.info.wifi.transport==='mobile'?'SIM card'+(d.info.wifi.carrier?' — '+d.info.wifi.carrier:''):'None'):'unknown'),
  kv('Screen lock',d.info.screenLock===undefined?'unknown':d.info.screenLock?'On'+(d.info.lockStrength&&d.info.lockStrength!=='set'?' · '+d.info.lockStrength:''):'Off'),
  kv('PIN control',d.info.pinControl===undefined?'unknown':d.info.pinControl?'Ready: you can set or remove the lock':'Not active yet (see Lock)'),
  kv('Apps',d.packages.length+' ('+d.packages.filter(function(p){return p.h}).length+' hidden)'),
  kv('Sync',pendingCount(d)?pendingApps(d).map(function(p){const want=new Set(d.applied.hide);return (p.l||p.p)+(want.has(p.p)?' (hiding)':' (showing)')}).join(', ')+' — applies '+pickup()+'':'In sync'));
 if(d.adminPin&&d.adminPin.ok){
  const pinV=h('b',null,'••••');const showPin=h('button',{class:'btn outline',style:'padding:2px 10px;margin-left:8px'},'Show');showPin.onclick=function(){pinV.textContent=d.adminPin.pin};
  info.append(h('div',{class:'kv'},h('span',{class:'mute'},'PIN you set'),h('span',null,pinV,showPin)))}
 const nOv=Object.keys(d.overrides||{}).length;
 if(nOv)info.append(kv('Changed on the phone',nOv+' app(s)'));
 ov.append(info);
 ov.append(resetCard(d));
 const locCard=h('div',{class:'card'},h('h2',null,'Location'),
  h('div',{class:'mute'},'Finds the phone once, right now. For a history of where it has been, and alerts for places like home or school, see Device → Location.'));
 locCard.append(h('div',{style:'margin-top:8px'},btn('Find now','tonal',async function(){
  await call('POST','/api/devices/'+d.id+'/command',{type:'locate',args:{}});
  snack('Asked the phone to find itself. It reports back '+pickupNext()+' -- tap Refresh after a moment.');load()})));
 const lastFix=d.results.slice().reverse().find(function(r){return r.type==='locate'});
 if(!lastFix)locCard.append(h('div',{class:'mute small',style:'margin-top:8px'},'Not found yet.'));
 else if(!lastFix.ok)locCard.append(h('div',{class:'mute small',style:'margin-top:8px'},'Last attempt failed: '+lastFix.msg));
 else{
  let fix=null;try{fix=JSON.parse(lastFix.msg)}catch(e){}
  if(fix)locCard.append(h('div',{style:'margin-top:8px'},
   h('div',null,fix.lat.toFixed(6)+', '+fix.lon.toFixed(6)+' (accurate to about '+Math.round(fix.accuracy)+'m)'),
   h('div',{class:'mute small'},'As of '+ago(lastFix.at)+'.'),
   h('a',{href:'https://maps.google.com/?q='+fix.lat+','+fix.lon,target:'_blank',rel:'noopener',style:'display:inline-block;margin-top:4px'},'Open in Google Maps ↗')));
  else locCard.append(h('div',{class:'mute small',style:'margin-top:8px'},'Could not read the last result.'))}
 if(state.session.role==='admin'){
  const ownerCard=h('div',{class:'card'},h('h2',null,'Owner'),
   h('div',{class:'mute'},'Which client account (if any) this phone belongs to -- they see only their own devices and can manage this one from their own login. Admin always sees every device regardless.'));
  const sel=h('select',{style:'width:100%;margin-top:8px'});
  sel.append(h('option',{value:''},'Admin only (no client)'));
  for(const c of clients)sel.append(h('option',{value:c.id},c.name+' ('+c.id+')'));
  sel.value=d.ownerId||'';
  sel.onchange=async function(){
   try{await call('PUT','/api/devices/'+d.id+'/owner',{ownerId:sel.value||null});d.ownerId=sel.value||null;snack('Saved.');load()}catch(e){snack(e.message,1);sel.value=d.ownerId||''}};
  ownerCard.append(sel);
  {const nm=h('input',{type:'text',placeholder:'Their name (this is also what they log in with)',style:'width:100%;margin-top:12px'});const pw=h('input',{type:'password',placeholder:'A password for them (6+ characters)',style:'width:100%;margin-top:8px'});
   ownerCard.append(h('div',{style:'margin-top:14px;font-weight:500'},'Or give it to someone new'),h('div',{class:'mute small'},'Makes a login for them and gives them this phone, with full control of it. Tell them the name and password yourself.'),nm,pw,h('div',{style:'margin-top:8px'},btn('Create login and give this phone','tonal',async function(){
    try{const login=nm.value.trim().toLowerCase().replace(/[^a-z0-9_-]+/g,'-').replace(/^-+|-+$/g,'').slice(0,32);
     if(login.length<3){snack('Use a name of at least 3 letters or numbers.',1);return}
     const made=await call('POST','/api/clients',{loginName:login,name:nm.value.trim()||login,password:pw.value});
     const id=(made&&made.id)||login;const groups=(state&&state.permGroups)||[];
     if(groups.length)await call('PUT','/api/clients/'+id+'/perms',{perms:groups.map(function(g){return g.key})});
     await call('PUT','/api/devices/'+d.id+'/owner',{ownerId:id});
     snack('Done. They log in as "'+login+'" with the password you chose.');clients=await call('GET','/api/clients');load()
    }catch(e){snack(e.message,1)}})))}
  ov.append(ownerCard);
 }
 ov.append(locCard);
 const acts=h('div',{class:'card'},h('h2',null,'Activity'));
 if(d.pending)acts.append(h('div',{class:'act'},'⏳ '+d.pending+' command(s) waiting for the phone\'s next check-in'));
 for(const c of d.inflight)acts.append(h('div',{class:'act'},'⏳ '+(NAMES[c.type]||c.type)+' — sent '+ago(c.at)+', waiting for the phone to confirm'));
 for(const r of d.results.slice().reverse().slice(0,6).filter(function(r){return r.type!=='listSystemApps'&&r.type!=='locate'&&r.type!=='checkUpdates'&&r.type!=='findScreen'}))acts.append(h('div',{class:'act'},(r.ok?'✅ ':'❌ ')+(NAMES[r.type]||r.type)+(r.msg?' — '+r.msg:'')+' · '+ago(r.at)));
 if(acts.children.length===1)acts.append(h('div',{class:'mute'},'No activity yet.'));
 ov.append(acts);

 // ----- Lock (hub: Lock / App lock / Administrator code -- every kind of lock in one place) -----
 const lockSub=getSub('security');
 const lk=h('section');
 if(lockSub==='screen'){
  const lockBox=h('div',{class:'card'},h('h2',null,'Lock'),lockStatusRow(d));const lr=h('div',{class:'row',style:'margin-top:8px'});
  lr.append(btn('Lock…','',async function(){
    const v=await ask('Lock this phone',[
     {key:'minutes',label:'How long',options:[['0','Just lock the screen'],['5','5 minutes'],['15','15 minutes'],['30','30 minutes'],['60','1 hour'],['120','2 hours'],['240','4 hours'],['480','8 hours']]},
     {key:'message',label:'Message shown on the phone (optional)',placeholder:'e.g. Back at 3 PM. Call me if urgent.',max:140}],'Lock',
     'For a timed lock the phone shows your message and a countdown, and nothing else can be opened until time is up (or you unlock it). Emergency calls stay available.');
    if(!v)return;await queue('Lock','lock',{minutes:parseInt(v.minutes,10),message:v.message})}));
  cmd(lr,'End timed lock','unlock',{},null,lockedNow(d)?'':'outline');
  cmd(lr,'Set PIN or password','setPin',function(){const pin=prompt('New screen lock. Digits only (4 to 16) make a PIN; letters or symbols (4 to 64 characters) make a password. A pattern cannot be set from here.');return pin?{pin:pin}:null});
  cmd(lr,'Remove screen lock','clearPin',{},'Take the screen lock (PIN, pattern or password) off this phone?','outline');
  if(d.info.pinControl===false&&d.info.screenLock!==false)cmd(lr,'Turn on PIN control (shows a prompt on the phone)','askPinControl',{},'This makes a screen appear on the phone asking for its CURRENT lock. Whoever is holding the phone enters it once, and PIN control is on from then. Continue?','tonal');
  lockBox.append(lr);
  lockBox.append(h('div',{class:'mute small',style:'margin-top:8px'},'End timed lock only ends a lock you started with Lock… (the countdown with your message). It does NOT remove the phone\'s PIN or pattern: use Remove screen lock for that (PIN control must be ON).'));
  lockBox.append(h('div',{class:'mute small',style:'margin-top:10px'},(d.info.screenLock===false?'This phone has no screen lock. ':'The lock on it now: '+(d.info.lockStrength||'set')+'. ')+(d.info.pinControl?'PIN control is ready: Set PIN and Remove screen lock work.':'PIN control is not on yet. A phone with no lock gets it by itself. A phone that already has a lock needs its current lock entered ONCE (Android lets nobody else approve this): press "Turn on PIN control" above and the prompt appears on the phone, or on the phone go to LockGuard → Administrator → Security → Lock → Activate PIN Control.')));
  lockBox.append(h('div',{class:'mute small',style:'margin-top:10px'},'Nobody can read a PIN or pattern the person chose themselves, not even the phone\'s maker. What you can do: take it off (Remove screen lock) or replace it (Set PIN), which needs PIN control to be ready (Overview). A PIN you set here is shown on the Overview page. To make sure every lock is one you set, switch on \'Only the administrator can set the screen lock\' in Device → Controls.'));
  lk.append(lockBox);
 } else if(lockSub==='applock'){
  const appLockOn=!!d.info.appLock;
  const alBox=h('div',{class:'card'},h('h2',null,'App lock'),
   h('div',{class:'mute'},appLockOn?'On: opening LockGuard on the phone needs its own PIN.':'Off: anyone who opens LockGuard on the phone sees it with no extra check.'));
  const alRow=h('div',{class:'row',style:'margin-top:8px'});
  alRow.append(btn(appLockOn?'Change App PIN…':'Turn on App lock…','',async function(){
    const pin=prompt('New app-lock PIN (4+ characters). Needed to open LockGuard on the phone.');
    if(!pin)return;await queue('App lock','setAppLockPin',{pin:pin})}));
  if(appLockOn)alRow.append(btn('Turn off App lock','outline',async function(){
    if(!confirm('Turn off App lock on this phone?'))return;await queue('App lock','clearAppLockPin',{})}));
  alBox.append(alRow,h('div',{class:'mute small',style:'margin-top:10px'},'Nobody can read a PIN the person chose themselves, not even the phone\'s maker -- same as the screen lock PIN above. Setting one here replaces whatever was set on the phone itself. Needs an agent build that knows setAppLockPin/clearAppLockPin -- if the phone replies "unknown command", update the agent first (Device → Controls → Update agent) and try again once it has checked in. Applies '+pickup()+'.'));
  lk.append(alBox);
 } else if(lockSub==='restrictions'){
  renderPermissions(lk,d);
 } else if(lockSub==='admincode'){
  const mc=h('div',{class:'card'},h('h2',null,'Administrator code (master code)'),
   h('div',{class:'mute'},'Works on this phone with no internet (Agent → Administrator): lock, set PIN, install APKs, show/hide apps, release, erase. The phone only stores a scrambled version. Status: '+(d.masterSet?'set':'not set')+'.'));
  mc.append(shownCodeRow(d.masterSet,d.masterCode));
  const code=h('input',{type:'password',placeholder:'New administrator code (6+ characters, letters/numbers/symbols)',style:'width:100%;margin-top:8px'});
  mc.append(code,h('div',{class:'row',style:'margin-top:8px'},
   btn(d.masterSet?'Change administrator code':'Set administrator code','',async function(){
    const v=code.value;if(!/^[\x20-\x7e]{6,64}$/.test(v)){snack('Use 6 to 64 normal keyboard characters.',1);return}
    const salt=crypto.getRandomValues(new Uint8Array(16));
    const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(v),'PBKDF2',false,['deriveBits']);
    const bits=new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:salt,iterations:state.masterIterations},key,256));
    const hex=function(a){return [...a].map(function(b){return b.toString(16).padStart(2,'0')}).join('')};
    await call('PUT','/api/devices/'+d.id+'/master',{salt:hex(salt),hash:hex(bits),code:v});code.value='';d.masterSet=true;d.masterCode=v;snack('Administrator code saved. The phone receives it at its next check-in.');render()}),
   d.masterSet?btn('Remove','outline',async function(){if(!confirm('Remove this phone\'s administrator code? Its on-phone admin panel stops working.'))return;await call('DELETE','/api/devices/'+d.id+'/master');d.masterSet=false;snack('Administrator code removed.');render()}):null));
  lk.append(mc);
  // The user's code: not the administrator. Opens only what is allowed below, for a while, never adult sites.
  const uc=h('div',{class:'card'},h('h2',null,'User code (opens things for a while)'),
   h('div',{class:'mute'},'A second code, for the person using the phone or someone you trust. It is NOT the administrator code: it cannot change settings or remove LockGuard. Typed on a blocked page or on the phone\'s User screen, it opens what you allow here, for a while, then it closes again by itself. Adult sites never open with it. Status: '+(d.unlockCodeSet?'set':'not set')+'.'));
  uc.append(shownCodeRow(d.unlockCodeSet,d.unlockCodeShown));
  const ucode=h('input',{type:'password',placeholder:'New user code (4+ characters)',style:'width:100%;margin-top:8px'});
  uc.append(ucode,h('div',{class:'row',style:'margin-top:8px'},
   btn(d.unlockCodeSet?'Change user code':'Set user code','',async function(){
    const v=ucode.value;if(!/^[\x20-\x7e]{4,64}$/.test(v)){snack('Use 4 to 64 normal keyboard characters.',1);return}
    const salt=crypto.getRandomValues(new Uint8Array(16));
    const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(v),'PBKDF2',false,['deriveBits']);
    const bits=new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:salt,iterations:state.masterIterations},key,256));
    const hex=function(a){return [...a].map(function(b){return b.toString(16).padStart(2,'0')}).join('')};
    await call('PUT','/api/devices/'+d.id+'/unlock-code',{salt:hex(salt),hash:hex(bits),code:v});ucode.value='';d.unlockCodeSet=true;d.unlockCodeShown=v;snack('User code saved. The phone receives it at its next check-in.');render()}),
   d.unlockCodeSet?btn('Remove','outline',async function(){if(!confirm('Remove the user code? It stops working on the phone.'))return;await call('DELETE','/api/devices/'+d.id+'/unlock-code');d.unlockCodeSet=false;snack('User code removed.');render()}):null));
  const ur=Object.assign({sites:true,apps:true,store:true,maxMinutes:60,lockedKinds:['gambling','drugs','scams']},d.config.unlockCodeRules||{});
  const saveRules=async function(msg){d.config.unlockCodeRules=ur;try{await saveConfigFor(d,msg+' Applies '+pickup()+'.')}catch(e){snack(e.message,1)}render()};
  const ruleRow=function(key,title,help){return h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},title),h('div',{class:'mute'},help)),
   sw(ur[key]!==false,function(v){ur[key]=v;saveRules(title+(v?': on.':': off.'))}))};
  uc.append(h('div',{style:'margin-top:14px;font-weight:500'},'What the user code may open'),
   ruleRow('sites','Blocked websites','A blocked page shows "I have a code". The site opens for the time chosen.'),
   ruleRow('apps','Blocked apps','From the User screen: "I have a code", then pick the app.'),
   ruleRow('store','The Google Play Store','Opens it for the time chosen.'));
  const maxSel=h('select',null);[[15,'15 minutes'],[30,'30 minutes'],[60,'1 hour'],[120,'2 hours'],[240,'4 hours'],[1440,'A whole day']].forEach(function(o){const op=new Option(o[1],String(o[0]));if(o[0]===ur.maxMinutes)op.selected=true;maxSel.append(op)});
  maxSel.onchange=function(){ur.maxMinutes=Number(maxSel.value);saveRules('User code: at most '+maxSel.options[maxSel.selectedIndex].text+' at a time.')};
  uc.append(h('div',{class:'row',style:'margin-top:10px;gap:10px;align-items:center'},h('span',null,'Longest time at once'),maxSel));
  const KINDS=[['gambling','Gambling'],['drugs','Drugs'],['scams','Scams and harmful sites'],['piracy','Piracy'],['social','Social media'],['news','News'],['shopping','Shopping'],['games','Games'],['video','Video and streaming'],['dating','Dating']];
  const kindsBox=h('div',{style:'margin-top:10px'},h('div',{style:'font-weight:500'},'Never opens these kinds of site'),h('div',{class:'mute small'},'Adult sites are always closed to the user code. Sites on your own block list are too.'));
  KINDS.forEach(function(k){const cb=h('input',{type:'checkbox'});cb.checked=ur.lockedKinds.includes(k[0]);
   cb.onchange=function(){const s=new Set(ur.lockedKinds);cb.checked?s.add(k[0]):s.delete(k[0]);ur.lockedKinds=[...s];saveRules('User code: '+k[1]+(cb.checked?' locked.':' may be opened.'))};
   kindsBox.append(h('label',{class:'row small',style:'gap:8px;margin-top:6px;align-items:center'},cb,k[1]))});
  uc.append(kindsBox);
  lk.append(uc);
  lk.append(h('div',{class:'card'},h('h2',null,'Recovery code'),
   h('div',{class:'mute'},'This phone\'s own code, generated by the phone itself the first time it ran. Always works here, with no internet, even with no administrator code set — different from every other phone\'s.'),
   d.fallbackCode?h('div',{class:'code',style:'margin-top:8px;font-size:22px;letter-spacing:2px'},fmtRecovery(d.fallbackCode)):h('div',{class:'mute small',style:'margin-top:8px'},'Not seen yet — shows up after this phone\'s first check-in.')));
 }

 // ----- Apps (hub: Regular Apps / Home Screen Mode / Blocking / System Apps) -----
 const ap=h('section');buildAppsHub(ap,d);

 // ----- Add-ons (the allowed-sites list, the Browser add-on's own on/off switch, and "make
 // Browser the only browser" -- the phone's standalone-Browser install/open buttons are the only
 // part of its own Add-ons screen that stays phone-local, since "install" is a one-shot action
 // with nothing to mirror as a toggle) -----
 
 // ----- Settings (hub: Settings Menu / Permissions / Network / Updates / Device) -----
 
 // ----- Messages -----
 const msgs=h('section');
 if((d.messages||[]).length){
  const mc=h('div',{class:'card',style:'border-color:var(--primary)'},h('h2',null,'Messages from the phone ('+d.messages.length+')'));
  for(const msg of d.messages.slice().reverse()){
   mc.append(h('div',{class:'app'},h('div',{class:'grow'},h('div',null,msg.msg),h('div',{class:'mute small'},ago(msg.at))),
    btn('Dismiss','outline',async function(){await call('DELETE','/api/devices/'+d.id+'/messages?id='+encodeURIComponent(msg.id));load()})))}
  msgs.append(mc)
 } else msgs.append(h('div',{class:'card'},h('div',{class:'mute'},'No messages from the phone yet.')));

 // ----- Log (dashboard-only -- the phone app has no log viewer of its own) -----
 const lg=h('section');
 const pl=h('div',{class:'card'},h('h2',null,'Dashboard log'),h('div',{class:'mute'},'What was sent from here. Compare against Phone log below to see whether it actually arrived -- it should, '+pickup()+'.'));
 if(!d.pushLog.length)pl.append(h('div',{class:'mute small',style:'margin-top:8px'},'Nothing sent yet.'));
 for(const p of d.pushLog.slice().reverse()){
  const row=h('div',{class:'act'},'📤 '+ago(p.at));
  for(const c of p.changes)row.append(h('div',{class:'mute small',style:'margin-left:20px'},c));
  pl.append(row)}
 renderConfigHistory(lg,d);
 lg.append(pl);
 const ll=h('div',{class:'card'},h('h2',null,'Phone log'),h('div',{class:'mute'},'What the phone itself did and noticed.'));
 if(!d.events.length)ll.append(h('div',{class:'mute small',style:'margin-top:8px'},'Nothing logged yet.'));
 for(const e of d.events.slice().reverse())ll.append(h('div',{class:'act'},(ICON[e.k]||'•')+' '+e.m+' · '+ago(e.at)));
 lg.append(ll);


 const internet=h('section');buildInternetGroup(internet,d);
 const callsg=h('section');buildCallsGroup(callsg,d);
 const brg=h('section');buildBrowserGroup(brg,d);
 const ytg={yt:h('section'),music:h('section')};renderYoutube(ytg.yt,d);renderYoutubeMusic(ytg.music,d);
 const tmg=h('section');buildTimeGroup(tmg,d);
 const devg=h('section');buildDeviceGroup(devg,d);
 const safety={health:h('section'),msgalerts:h('section'),screenshots:h('section'),remote:h('section')};
 renderProtection(safety.health,d);renderHealth(safety.health,d);renderMsgAlerts(safety.msgalerts,d);renderNudityAlerts(safety.msgalerts,d);renderScreenshots(safety.screenshots,d);renderRemote(safety.remote,d);
 const body={overview:{status:ov,messages:msgs,log:lg},safety:safety,apps:ap,youtube:ytg,time:tmg,browser:brg,calls:callsg,internet:internet,security:lk,device:devg};

 // ----- search: every group and tab -----
 const searchIndex=[
   ['Remote control: see the screen and tap, swipe and type on the phone from here','safety','remote'],['Set days and hours: every schedule in one list (bedtime, apps at set times, internet hours, Shabbos mode)','time','limits'],['Pictures and videos: hide nudity, cover skin, no pictures, block videos, sites set differently, photo alerts','browser','access'],['Main page of Apps: every app with Allow, Block, Locked, time and internet (same as the New look)','apps','main'],['Main page of Screen time: daily limit, bedtime, every schedule, Shabbos mode','time','main'],['Main page of Browser: what can they open, safe browsing, approved sites, pictures and videos','browser','main'],['Main page of YouTube: what they can watch, YouTube Music','youtube','main'],['Focus times: school time, homework, dinner (only chosen apps at set hours, optionally no internet)','time','limits'],['Force stop an app every time it opens (close it for real): Locked','apps','regular'],['Make an app crash: Locked (it opens, shows keeps stopping and goes back home; it stays on the phone)','apps','regular'],['Fix the phone: LockGuard gives itself accessibility, usage access, location and battery again (Health check, Fix now)','safety','health'],['Shabbos mode: only calls from Friday before sunset to Saturday night (automatic sunset times), apps that stay open, no internet','time','shabbos'],['Daily data limit per app (MB a day, then no internet until midnight)','internet','appnet'],['Your not allowed page: your own message and colour (block page)','browser','access'],['Screen and sound: black and white (grey) screen at night, volume limit, never silent ringer, lock screen message','device','screen'],['Internet per app: Wi-Fi only, only at set hours, no internet (app still works offline), not filtered','internet','appnet'],['Pause ad blocking for a while, YouTube ads, apps that may show ads','browser','access'],['Approval mode: hold newly installed apps until I approve them','device','device'],['App groups: block social media, games, video, dating, shopping all at once','apps','regular'],
   ['Break (lunch): a time when the phone works normally, whatever the limits','time','limits'],['Update the LockGuard app (the agent) automatically','device','updates'],
   ['Also close these kinds of site in every browser (news, shopping, games...) / close only these kinds of site','browser','access'],['Ads covered in black: notice sites that refuse ad blocking automatically','browser','access'],
   ['Do not look inside Google (stops "are you a robot?")','browser','inspect'],['Turn the internet off, or let only email through','overview','status'],
   ['Alerts to my phone or email: a phone battery is low, new apps, worrying words (Settings page)','@page','settings'],
  ['YouTube Music: allow songs, find a song, the YouTube Music icon','youtube','music'],['Allow YouTube channels and videos (YouTube tab)','youtube','yt'],['Let them download songs','youtube','music'],['Status, location and activity','overview','status'],['Health check: is everything working on the phone?','safety','health'],['Message alerts: worrying words in chats (WhatsApp, Instagram, texts...)','safety','msgalerts'],['Screenshot: see what is on the phone\'s screen','safety','screenshots'],['Ready-made setups: young child, teen, kosher phone','overview','status'],['Messages from the phone','overview','messages'],['Activity log','overview','log'],
  ['Screen lock: lock, unlock, set PIN','security','screen'],['App lock','security','applock'],['Administrator code (master code)','security','admincode'],
  ['Restrictions (permissions)','security','restrictions'],
  ['Apps: allow, block, schedule','apps','regular'],['Home screen mode','apps','kiosk'],['Hide the Administrator button','apps','kiosk'],
  ['Blocked apps and screens','apps','blocking'],['Tap to block: block a button, tab or feed inside an app (Shorts, Reels...)','apps','blocking'],['Block YouTube Shorts','apps','blocking'],['Block Instagram Reels','apps','blocking'],['System apps','apps','system'],['Browser at a glance: what this phone can open','browser','summary'],['Browser filter level: Moderate, Strict, YouTube','browser','access'],['Safe search: force SafeSearch on Google, Bing, DuckDuckGo','browser','access'],['Blocked words in searches and site names','browser','access'],['Block image search (Google Images and others)','browser','access'],['Protection level: Strictest, Recommended, Light','overview','status'],['Pause web filtering for a while','overview','status'],['Turn off all restrictions for a while','overview','status'],['Turn the internet off for a while','overview','status'],['Different screen time limit on weekends','time','limits'],['SOS: the phone asked for help','overview','status'],['Internet only for chosen apps','internet','appnet'],['Per app: filtered, not filtered, or no internet','internet','appnet'],['Sites visited (browsing history)','browser','history'],['Searches typed on the phone (search history)','browser','history'],['Web pages inside apps (links in Instagram, Gmail...)','browser','apps'],['Filter schedule: a different level at set times','browser','access'],['Weekly report: sent Sunday evening (Settings page)','@page','settings'],['Who can call the phone, and who it can call','calls','rules'],['Allowed phone numbers','calls','rules'],['Call log','calls','calllog'],['Contacts on the phone','calls','contacts'],['WhatsApp Status and Channels','apps','regular'],['Other parents: more logins (Settings page)','@page','settings'],['Texts (SMS) log','calls','texts'],['Location history and places (arrive and leave alerts)','device','location'],['Templates: copy settings to other phones','device','device'],['Alerts: SIM card changed, phone restarted','device','device'],['Block pictures (images) on web pages','browser','access'],['YouTube Restricted Mode in the YouTube app','browser','access'],['Browser: allowed sites and site requests','browser','sites'],['Browser apps: built-in browser, only browser','browser','apps'],['Chrome: no incognito, adult-site filter, no sign-in','browser','apps'],['Block all games','apps','regular'],['Block video and streaming apps','apps','regular'],['Block dating apps','apps','regular'],['Block shopping apps','apps','regular'],['Play Store: block, open for a while, codes','apps','store'],['Screen time today and this week (usage report)','time','report'],['Daily screen time limit','time','limits'],['Bedtime','time','limits'],['School time: only the basics during school hours','time','limits'],['Time limit for one app','time','limits'],['Give extra time','time','report'],['Block all social media apps','apps','regular'],['Phone menu: which buttons he sees','device','usermenu'],
  ['Wi-Fi networks','internet','network'],['Website filter (DNS block and allow lists)','internet','dns'],['Traffic log','internet','traffic'],['Browser inspection (certificate): filter inside Chrome and other browsers','browser','inspect'],
  ['Settings menu','device','menu'],['App and system updates','device','updates'],['Device controls: sync, reboot, reset','device','device'],
  ['Turn the phone\'s own Administrator panel on or off','device','device'],['Disable fingerprint, face or biometric unlock','device','device'],
  ['SafeSearch on or off','browser','access'],['Filter level: Approved sites only, Moderate, Strict (every browser)','browser','access'],['Block ads','browser','access'],['Sites that refuse ad blocking (ads covered in black)','browser','access'],
  ['Pictures: hide nudity, cover skin (men, women), no pictures on some sites','browser','access'],['Blocked words','browser','access'],['Block image search','browser','access'],['Filter schedule','browser','access'],['YouTube Restricted Mode everywhere','browser','access'],
  ['YouTube: Only what I allow, Restricted, Open, Off','browser','youtube'],['Find a YouTube channel or video and allow it','browser','youtube'],['Let them search YouTube and ask for videos','browser','youtube'],['Allow signing in to YouTube','browser','youtube'],['Let them download videos (yt-dlp)','browser','youtube'],['Blocked screens: remove a screen that was blocked on the phone','apps','blocking'],['LockGuard protects itself: its accessibility switch, App info and its other rights can not be turned off or taken away (always on). Protect the certificate pages','apps','blocking'],['YouTube app on the phone (YouTube icon), message when YouTube is off','browser','youtube'],['Allowed YouTube channels and videos','browser','youtube'],
  ['Allowed sites, site requests, allow for a while (1 hour, 2 hours, custom)','browser','sites'],['Add-ons: put in or take out YouTube, the Browser add-on, the Browser app','apps','addons'],['YouTube icon on the phone','apps','addons'],['Uninstall an app','apps','regular'],['Browser add-on, make this the only browser, Chrome settings (no incognito)','browser','apps'],['Sites visited, searches list','browser','history'],['Release device, remove management','device','device'],['Check in every 15 seconds while the dashboard is open','device','device'],['App updates: who may update, never update, overnight updates, updates waiting','apps','updates'],['App store: kinds of app, age rating, always and never allowed apps','apps','appstore'],['Blocked app screen: appeal, ask, message, code','apps','blocking']];
 // The pages that are not part of one phone (they open their own page). Only what this login may open is offered.
  const pageIndex=function(){
   const ss=state&&state.session;if(!ss||ss.helper)return [];
   const p=[['Clients: give someone (a customer) their own login and page: add a client, sign-up link, what they may do','@page','clients'],['Server: Raspberry Pi, Cloudflare backup, Cloudflare free plan usage, outage history','@page','server'],['Templates: save settings and apply them to other phones','@page','templates'],['Activity: who changed what and when','@page','audit']].filter(function(x){return ss.role==='admin'});
   p.push(['Add a device: step by step, enrollment code, QR code to set up a phone','@page','codes'],['Settings: two-step sign-in, phone alerts, helper logins (view only)','@page','settings']);
   return p};
  const sWrap=h('div',{class:'search',style:'margin:0;flex:1 1 320px;min-width:220px;max-width:100%'});
 const sInput=h('input',{type:'text',placeholder:'Search every setting…',value:deviceSearch});
 const sResults=h('div',{class:'search-results'});
 const renderSResults=function(){
  sResults.textContent='';
  if(!deviceSearch.trim()){sResults.style.display='none';return}
  // Every setting on every tab (SETTINGS_INDEX, made from the pages themselves) plus the hand-written phrases and the
  // account pages, ranked by how well they match: other forms of a word, typos and words that mean the same count too.
  const hits=searchSettings(deviceSearch,pageIndex().concat(searchIndex),function(g){return g==='@page'||g==='overview'||can(g)});
  sResults.style.display='block';
  if(!hits.length){sResults.append(h('div',{class:'mute'},'Nothing like that. Try another word.'));return}
  for(const e of hits){const row=h('div',null,h('div',null,e.t),h('div',{class:'mute small'},searchWhere(e)));
   row.onclick=function(){deviceSearch='';if(e.g==='@page'){location.hash=e.s;return}if(uiMode==='new'&&/^(Pause web filtering|Turn the internet off|Turn off all restrictions)/.test(e.t)){backHome();return}goTo(e.g,e.s);setTimeout(function(){flashSetting(e.t)},80)};
   sResults.append(row)}};
 sInput.oninput=function(){deviceSearch=sInput.value;renderSResults()};
 renderSResults();
 sWrap.append(h('div',{class:'ico'},svgIcon('search','currentColor')),sInput,sResults);
 const toolsSlot=document.getElementById('tools');
 if(toolsSlot){sWrap.style.cssText='';toolsSlot.append(pauseButton(d),sWrap)}else headBox.insertBefore(sWrap,headBox.lastChild);

 if(uiMode==='new'){renderDeviceNew(m,d,body);return}
 // ----- side menu (5 groups) + tabs along the top of the chosen group -----
 const sec=GROUPS.some(function(g){return g.key===deviceSection})?deviceSection:'overview';
 const G=GROUPS.find(function(g){return g.key===sec});
 const nMsg=(d.messages||[]).length,nApp=(d.appRequests||[]).length,nSite=(d.siteRequests||[]).length;
 const side=h('nav',{class:'side'});
 for(const g of GROUPS){
  if(g.key!=='overview'&&!can(g.key))continue;
  const b=h('button',{class:'nav'+(g.key===sec?' on':'')},svgIcon(g.icon,'currentColor'),g.label);
  const nBadge=g.key==='overview'?nMsg+nApp+ytRequestList(d,false).length+ytRequestList(d,true).length:g.key==='youtube'?ytRequestList(d,false).length+ytRequestList(d,true).length:g.key==='browser'?nSite:g.key==='safety'?healthProblems(d).filter(function(x){return x.level==='bad'}).length+(d.msgAlerts||[]).length:0;
  if(nBadge)b.append(h('span',{class:'badge'},String(nBadge)));
  b.onclick=function(){goTo(g.key)};side.append(b)}
 const content=h('div',{class:'content'});
 const cur=getSub(sec);
 const pills=h('div',{class:'pills'});
 for(const sub of G.subs){
  const nYt=sec==='youtube'&&(sub[0]==='yt'||sub[0]==='music')?ytRequestList(d,sub[0]==='music').length:0;
  const b=h('button',{class:sub[0]===cur?'on':''},sub[1]+(sec==='overview'&&sub[0]==='messages'&&nMsg?' ('+nMsg+')':'')+(nYt?' ('+nYt+')':''));
  b.onclick=function(){subs[sec]=sub[0];saveSubs();render()};pills.append(b)}
 // Abe lives in the floating button (bottom right) on every page of this phone.
 content.append(pills);
 if(GROUP_HELP[sec])content.append(h('div',{class:'mute small',style:'margin:-4px 0 12px'},GROUP_HELP[sec]));
 if(cur==='main'){const mainBox=h('section');({apps:essApps,time:essTime,browser:function(b,x){essBrowser(b,x);b.append(h('h2',{style:'margin:22px 0 4px;font-size:17px'},'Pictures and videos'));essPictures(b,x)},youtube:function(b,x){essYoutube(b,x);b.append(h('h2',{style:'margin:22px 0 4px;font-size:17px'},'YouTube Music'));essMusic(b,x)}})[sec](mainBox,d);content.append(mainBox)}
 else content.append(typeof body[sec].nodeType==='number'?body[sec]:body[sec][cur]);
 m.append(h('div',{class:'shell'},side,content));
}

/* ---------- apps ---------- */
// The agent is always launchable (it has its own icon, unless hidden) so it always reports itself
// as an installed app -- nothing useful ever comes from seeing it in its own app list, and there's
// no sane action to take on it here (it can't be blocked off or uninstalled from itself).
const SELF_PACKAGE='com.familymdm.agent';
// What Abe may answer about this phone (read-only): when it checked in, battery, network, last location, screen time, what is blocked.
function abePhoneFacts(d){const i=d.info||{},ap=d.applied||{},loc=(d.locations||[]).slice(-1)[0]||null,us={};
 for(const k of Object.keys(d.usage||{}).sort().slice(-8)){const u=d.usage[k]||{};us[k]={total:u.total||0,apps:(u.apps||[]).map(function(a){return {p:a.p,l:a.l,m:a.m}})}}
 return {lastSeen:d.lastSeen||0,battery:i.battery||null,network:i.wifi||null,location:loc?{lat:loc.lat,lon:loc.lon,acc:loc.acc,at:loc.at}:null,usage:us,hidden:ap.hide||[],appsUntil:ap.appsUntil||{},model:[i.manufacturer,i.model].filter(Boolean).join(' '),android:i.android||'',build:i.versionCode||0,filterRunning:i.filterRunning,sites:(function(){const hs=d.siteHistory||{},dy=Object.keys(hs).sort().pop();if(!dy)return null;return {day:dy,top:Object.entries(hs[dy]||{}).map(function(e){const v=Array.isArray(e[1])?e[1]:[Number(e[1])||0,0];return [e[0],Number(v[0])||0,Number(v[1])||0]}).sort(function(x,y){return y[1]-x[1]}).slice(0,60)}})(),calls:(d.calls||[]).slice(-40).map(function(x){return {type:x.type,name:x.name||'',number:x.number||'',secs:x.secs||0,at:x.at||0}}),callLog:!!(d.config&&(d.config.callLog||d.config.strictComms))}}
function allApps(dv){
 const seen=new Map();
 for(const a of dv.packages){
  if(a.p===SELF_PACKAGE)continue;
  const o=seen.get(a.p)||{p:a.p,l:a.l,s:a.s,prot:a.protected,hiddenOn:0,c:a.c,k:a.k,i:a.i};if(a.h)o.hiddenOn++;seen.set(a.p,o)}
 for(const p in dv.config.apps)if(p!==SELF_PACKAGE&&!seen.has(p))seen.set(p,{p:p,l:dv.config.apps[p].label||p,s:false,prot:false,hiddenOn:0});
 // Allowed apps first (what you actually came here to check), then everything else alphabetically.
 return [...seen.values()].sort(function(a,b){
  const aa=cur(dv,a.p).mode==='allow'?0:1,ab=cur(dv,b.p).mode==='allow'?0:1;
  return aa!==ab?aa-ab:(a.l||a.p).localeCompare(b.l||b.p)})}
function cur(dv,pkg){const c=dv.config.apps[pkg];return c?{mode:c.mode,schedule:c.schedule||null,onTap:c.onTap}:{mode:'',schedule:null}}
// App rules + "Apps on this phone": the one editor for config.apps, shown from Regular Apps while
// Home screen mode is off, and from the Home Screen Mode tab (as "Allowed Apps") regardless of
// on/off -- same shared data, same split AdminActivity itself keeps (its own "Show / Hide Apps"
// vs "Allowed Apps" pickers), just reached from whichever tab actually applies right now.
function renderAppEditor(m,dv){
 renderApps(m,dv);
 const al=h('div',{class:'card'},h('h2',null,'Apps on this phone'),h('div',{class:'mute'},'Every app actually installed here, with the same Default / Allow / Block / Schedule controls as App rules.'));
 const installedSorted=dv.packages.filter(function(a){return a.p!==SELF_PACKAGE}).sort(function(a,b){
  const aa=cur(dv,a.p).mode==='allow'?0:1,ab=cur(dv,b.p).mode==='allow'?0:1;
  return aa!==ab?aa-ab:0});
 for(const a of installedSorted)al.append(appRow({p:a.p,l:a.l,s:a.s,prot:a.protected,hiddenOn:a.h?1:0},dv));
 if(!dv.packages.length)al.append(h('div',{class:'mute'},'The phone has not reported its apps yet.'));
 m.append(al);
}
// Whole-package hides (Android's setApplicationHidden, not the regular per-app Block mode) --
// same list the phone's own Blocking > Block Whole Apps screen edits.
function renderWholeAppBlocklist(m,dv){
 const wab=dv.config.wholeAppBlocklist||{};
 const card=h('div',{class:'card'},h('h2',null,'Block Whole Apps'),
  h('div',{class:'mute'},'Hides an entire app at the Android level -- it can\'t open or run at all, not just one screen inside it. Can hide something the phone or other apps depend on, so pick carefully.'));
 const installed=dv.packages.filter(function(a){return a.p!==SELF_PACKAGE}).sort(function(a,b){return (a.l||a.p).localeCompare(b.l||b.p)});
 const sel=h('select',null,new Option('Pick an installed app…',''));
 for(const a of installed)if(!wab[a.p])sel.append(new Option((a.l||a.p)+' ('+a.p+')',a.p));
 const free=h('input',{type:'text',placeholder:'Or type an exact package name',class:'grow'});
 card.append(h('div',{class:'row',style:'margin-top:8px'},sel,free,btn('Block it','tonal',async function(){
  const pkg=(sel.value||free.value.trim());
  if(!pkg)return;
  if(!confirm('Block "'+pkg+'" entirely? This hides the whole app at the Android level -- it won\'t open or run at all until you Pause or Remove it here.'))return;
  dv.config.wholeAppBlocklist=dv.config.wholeAppBlocklist||{};dv.config.wholeAppBlocklist[pkg]={paused:false};
  try{await saveConfigFor(dv,'Blocked. The phone applies it '+pickup()+'.')}catch(e){snack(e.message,1)}render()})));
 m.append(card);

 const list=h('div',{class:'card'});
 const keys=Object.keys(wab);
 if(!keys.length)list.append(h('div',{class:'mute'},'No whole apps blocked.'));
 for(const pkg of keys.sort()){
  const paused=!!wab[pkg].paused;
  const known=dv.packages.find(function(x){return x.p===pkg});
  const row=h('div',{class:'app'});
  row.append(h('div',{class:'grow'},h('div',{style:'font-weight:500'},(known&&known.l)||pkg),
   h('div',{class:'mute small mono'},pkg+(paused?'  (paused)':''))));
  row.append(h('div',{class:'row'},
   btn(paused?'Resume':'Pause','outline',async function(){dv.config.wholeAppBlocklist[pkg].paused=!paused;try{await saveConfigFor(dv,'Saved.')}catch(e){snack(e.message,1)}render()}),
   btn('Remove','danger',async function(){if(!confirm('Remove the whole-app block on '+pkg+'? This un-hides it.'))return;delete dv.config.wholeAppBlocklist[pkg];try{await saveConfigFor(dv,'Removed.')}catch(e){snack(e.message,1)}render()})));
  list.append(row)}
 m.append(list);
}
// A different thing from both Block Whole Apps above and the Browser's own site allowlist: this
// blocks a hostname for every app on the phone, device-wide, via the agent's own always-on local
// DNS filter (DnsFilterVpnService on the phone).
function renderDnsBlocklist(m,dv){
 const card=h('div',{class:'card'},h('h2',null,'DNS Hostname Block'),
  h('div',{class:'mute'},'Blocks specific hostnames for the whole phone at the network level -- not a per-app block, and not the Browser\'s own site allowlist. One hostname per line; each one also blocks every subdomain of it. Example, to block photos/Street View/video in Google Maps while leaving the map itself working: streetviewpixels-pa.googleapis.com blocks Street View imagery specifically (Maps-only, no side effects elsewhere). lh3.googleusercontent.com, lh4.googleusercontent.com, lh5.googleusercontent.com and lh6.googleusercontent.com block business/user photos -- but those same servers also serve images in Gmail, Drive and Photos, so this affects those too. googlevideo.com blocks in-app video -- but also every YouTube video on the phone, everywhere, not just inside Maps. Turning this on starts the agent\'s own local VPN (always-on, so it can\'t just be disconnected from Settings) -- the phone shows a permanent VPN notification icon the whole time any hostname is listed here. Takes effect '+pickup()+' of saving.'));
 const ta=h('textarea',{style:'width:100%;min-height:120px;font-family:monospace'},(dv.config.dnsBlocklist||[]).join('\n'));
 card.append(h('div',{style:'margin-top:8px'},ta));
 card.append(h('div',{style:'margin-top:8px'},btn('Save','tonal',async function(){
  const typed=ta.value.split('\n').map(function(s){return s.trim()}).filter(Boolean);
  dv.config.dnsBlocklist=typed;
  try{
   const r=await saveConfigFor(dv,'Saved. The phone applies it '+pickup()+'.');
   const acceptedCount=r&&Array.isArray(r.dnsBlocklist)?r.dnsBlocklist.length:null;
   // A hostname-looking regex silently drops anything that doesn't match -- a "*" wildcard, a
   // "https://" prefix, AdBlock-style "||...^" syntax -- with no error from the save itself, so a
   // whole pasted list rejected line-by-line looked exactly like saving nothing at all. This is
   // the only place that actually says so.
   if(acceptedCount!==null&&acceptedCount<typed.length){
    snack('Only '+acceptedCount+' of '+typed.length+' line(s) looked like plain hostnames and were kept -- the rest were dropped (no "*", "https://", or AdBlock-style syntax; just the bare hostname, one per line).',1)
   }
  }catch(e){snack(e.message,1)}
  render()})));
 m.append(card);
}
// Overrides DNS Hostname Block above for a hostname that matches both -- for when a block entry
// is deliberately broad (a whole CDN domain) but one specific host under it is still needed.
function renderDnsAllowlist(m,dv){
 const card=h('div',{class:'card'},h('h2',null,'DNS Hostname Allow'),
  h('div',{class:'mute'},'Overrides DNS Hostname Block above for whatever\'s listed here -- a hostname (or any subdomain of one) that matches both lists is let through. Use this when a block entry is deliberately broad but one specific host under it is still needed. Same format as the block list: one hostname per line. Takes effect '+pickup()+' of saving.'));
 const ta=h('textarea',{style:'width:100%;min-height:80px;font-family:monospace'},(dv.config.dnsAllowlist||[]).join('\n'));
 card.append(h('div',{style:'margin-top:8px'},ta));
 card.append(h('div',{style:'margin-top:8px'},btn('Save','tonal',async function(){
  const typed=ta.value.split('\n').map(function(s){return s.trim()}).filter(Boolean);
  dv.config.dnsAllowlist=typed;
  try{
   const r=await saveConfigFor(dv,'Saved. The phone applies it '+pickup()+'.');
   const acceptedCount=r&&Array.isArray(r.dnsAllowlist)?r.dnsAllowlist.length:null;
   if(acceptedCount!==null&&acceptedCount<typed.length){
    snack('Only '+acceptedCount+' of '+typed.length+' line(s) looked like plain hostnames and were kept -- the rest were dropped (no "*", "https://", or AdBlock-style syntax; just the bare hostname, one per line).',1)
   }
  }catch(e){snack(e.message,1)}
  render()})));
 m.append(card);
}
// Mirrors the phone's own Administrator panel (Blocking > Traffic Log) -- the phone uploads its
// newest entries on every sync, this just shows what's arrived. Read-only; there's nothing to
// configure here, and Clear is on the phone itself (clearing the phone's local log doesn't touch
// what already made it up here).
function renderTrafficLog(m,dv){
 const log=dv.trafficLog||[];
 const card=h('div',{class:'card'},h('h2',null,'Traffic Log'),
  h('div',{class:'mute'},'Every DNS lookup and every HTTPS connection\'s hostname the DNS filter has seen on the phone, newest first, with the app that made it and whether it was blocked. Uploaded from the phone\'s own Administrator panel (Blocking > Traffic Log) on each sync -- only fills in while the DNS Hostname Block list above is non-empty, since that\'s what keeps the filter running at all.'));
 if(!log.length)card.append(h('div',{class:'mute small',style:'margin-top:8px'},'Nothing logged yet.'));
 for(const e of log.slice().reverse()){
  const row=h('div',{class:'act'},(e.blocked?'⛔ ':'• ')+'['+(e.kind==='dns'?'DNS':'TLS')+'] '+(e.host||'(no hostname)')+' · '+ago(e.time));
  row.append(h('div',{class:'mute small',style:'margin-left:20px'},e.app||('uid '+e.uid)));
  card.append(row)}
 m.append(card);
}
function renderApps(m,dv){
 const pend=new Map();
 for(const p of dv.applied.pending||[]){const a=dv.packages.find(function(x){return x.p===p});pend.set(p,(a&&a.l)||p)}
 if(pend.size){
  const pc=h('div',{class:'card',style:'border-color:var(--primary)'},h('h2',null,'Waiting for your approval ('+pend.size+')'),h('div',{class:'mute'},'New apps stay hidden on the phone until you approve them.'));
  for(const [pkg,label] of pend){
   const img=h('img',{src:'/api/icon/'+pkg,alt:'',style:'width:40px;height:40px;border-radius:10px'});img.onerror=function(){img.replaceWith(h('div',{class:'ph',style:'width:40px;height:40px;border-radius:10px;background:var(--surface-3)'}))};
   pc.append(h('div',{class:'app'},img,h('div',{class:'grow'},h('div',{style:'font-weight:500'},label),h('div',{class:'mute small mono'},pkg),
    h('div',{class:'row',style:'margin-top:8px'},
     btn('Approve','',async function(){dv.config.apps[pkg]={mode:'allow',label:label};await saveConfigFor(dv,'Approved '+label+'. It appears on the phone '+pickup()+'.');render()}),
     btn('Block','danger',async function(){dv.config.apps[pkg]={mode:'block',label:label};await saveConfigFor(dv,'Blocked '+label+'.');render()})))))}
  m.append(pc)}
 const top=h('div',{class:'card'});
 const modeSeg=h('div',{class:'seg',style:'margin-top:10px'});
const setMode=async function(block){if(!!dv.config.blockUnlisted===block)return;
 if(block&&!confirm('Block every app that is not set to Allow? Make sure Phone, Messages and Maps are set to Allow first (tap them, or set them below).')){return}
 dv.config.blockUnlisted=block;try{await saveConfigFor(dv,block?'Everything is blocked except the apps you allow.':'Everything is allowed except the apps you block.')}catch(e){snack(e.message,1)}render()};
for(const [blk,label] of [[false,'Allow everything, block some'],[true,'Block everything, allow some']]){const b=h('button',{type:'button',class:!!dv.config.blockUnlisted===blk?'on':''},label);b.onclick=function(){setMode(blk)};modeSeg.append(b)}
top.append(h('h2',null,'Which apps can be used?'),modeSeg,h('div',{class:'mute',style:'margin-top:8px'},dv.config.blockUnlisted?'Every app is blocked unless you set it to Allow. New apps stay blocked until you allow them. Phone, Settings and other protected parts are never blocked.':'Every app works unless you block it.'+(dv.config.homeScreen?' Soft block only shows up while Home screen mode is on: the app has no icon there but keeps running.':'')));
 top.append(h('div',{class:'setting',style:'margin-top:12px'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Keep Settings closed'),h('div',{class:'mute'},'Opening Settings shows "Settings keeps stopping" and goes back to the home screen. To use it yourself, pause everything on the phone from the dashboard first. Needs the accessibility service turned on on the phone.')),sw(!!dv.config.lockSettings,async function(on){dv.config.lockSettings=on;try{await saveConfigFor(dv,on?'Settings is closed on the phone.':'Settings opens normally again.')}catch(e){snack(e.message,1)}render()})));
 const add=h('input',{type:'text',placeholder:'Add by package name, e.g. com.google.android.apps.maps',class:'grow'});
 top.append(h('div',{class:'row',style:'margin-top:8px'},add,btn('Add','tonal',async function(){
  const v=add.value.trim();if(!v)return;dv.config.apps[v]={mode:'allow'};await saveConfigFor(dv,'Added '+v);render()})));
 const q=h('input',{type:'text',placeholder:'Search apps',value:search,style:'width:100%;margin-top:8px'});
 q.oninput=function(){search=q.value;const pos=q.selectionStart;render();const n=document.querySelector('#main input[placeholder="Search apps"]');if(n){n.focus();n.setSelectionRange(pos,pos)}};
 top.append(q);
 const viewSeg=h('div',{class:'seg',style:'margin-top:8px'});
 for(const [v,label] of [['list','List'],['grid','Squares']]){const b=h('button',{type:'button',class:appView()===v?'on':''},label);b.onclick=function(){try{localStorage.setItem('appView',v)}catch(e){}render()};viewSeg.append(b)}
 top.append(viewSeg);m.append(top);

 const list=h('div',{class:'card'});
 const apps=allApps(dv).filter(function(a){return fuzzyHit(search,(a.l||'')+' '+a.p.split('.').join(' '))}).sort(function(a,b){return appRank(search,a)-appRank(search,b)});
  {const ex=typedApp(allApps(dv),search);if(ex)apps.unshift(ex)}
 if(!apps.length)list.append(h('div',{class:'mute'},devices.length?'No apps match.':'Apps appear here after a phone checks in.'));
 if(appView()==='grid'&&apps.length){
  const open=gridOpen&&allApps(dv).find(function(x){return x.p===gridOpen});
  if(open){const away=function(){gridOpen=null;sheetTop=0;render();restoreScroll(scrollMem[viewKey()])};const oc=h('div',{class:'card',id:'gridOpenCard'});oc.append(appRow(open,dv),h('div',{class:'row',style:'margin-top:8px'},btn('Close','outline',away)));list.append(appSheet(oc,away))}else gridOpen=null;
  list.append(appGrid(apps,dv))}else for(const a of apps)list.append(appRow(a,dv));
 m.append(list)}
/** After an app is tapped its settings card is somewhere down the Apps page: scroll to it (not to the top of the page, which shows nothing new). */
/** How well an app matches the search: 0 exact name, 1 name starts with it, 2 a word starts with it, 3 name contains it, 4 package contains it, 5 only a loose match. */
/** Phone-side services with no icon (Google Play services and friends) are not in an app list, so they could never be found by name.
 * A package name typed in full ("com.google.android.gms"), or a well-known short name ("gms", "play services"), is offered as its own row. */
const KNOWN_PACKAGES={'gms':['com.google.android.gms','Google Play services'],'play services':['com.google.android.gms','Google Play services'],'google play services':['com.google.android.gms','Google Play services'],'gsf':['com.google.android.gsf','Google Services Framework'],'play services for ar':['com.google.ar.core','Google Play Services for AR']};
function typedApp(known,q){q=String(q||'').trim().toLowerCase();if(!q)return null;
 let p=null,l=null;const k=KNOWN_PACKAGES[q];
 if(k){p=k[0];l=k[1]}else if(/^[a-z][a-z0-9_]*(\.[a-z0-9_]+)+$/.test(q)){p=q;l=q}
 if(!p||p===SELF_PACKAGE||known.some(function(a){return a.p===p}))return null;
 return {p:p,l:l,k:'OTHER',s:false,hiddenOn:0,typed:true}}
function appRank(q,a){q=String(q||'').trim().toLowerCase();if(!q)return 0;const n=(a.l||'').toLowerCase(),p=String(a.p||'').toLowerCase();
 if(n===q)return 0;if(n.indexOf(q)===0)return 1;if(n.split(/[^a-z0-9]+/).some(function(w){return w.indexOf(q)===0}))return 2;if(n.indexOf(q)>=0)return 3;if(p.indexOf(q)>=0)return 4;return 5}
/** A heads-up on the Google app's own page: Gemini, “Hey Google”, the home search bar and the voice in Android Auto all run through it. */
function googleNote(p){if(p!=='com.google.android.googlequicksearchbox')return null;
 return h('div',{class:'chip warn',style:'display:block;white-space:normal;margin:8px 0;padding:8px 10px;line-height:1.35'},'Heads up: Gemini, “Hey Google” and the voice in Android Auto run inside the Google app, but each follows its own setting. “Our block page” and “Android not allowed” stop only Google itself (its screens and search): Gemini keeps working unless you block Gemini too, and Google keeps running in the background for Android Auto. “Blocked” hides Google completely, so Gemini, “Hey Google” and Android Auto stop too.')}
function scrollToAppDetail(){} // the app's settings now open as a sheet over the page, where you are: nothing to scroll to
let sheetTop=0,sheetBack=0; // sheetBack: where the page was scrolled to when the sheet opened (the page's saved spot is keyed by the open app, so it is kept here)
/** An app's settings as a sheet over the page, right where you are: the page behind does not move. Tap outside the sheet (or Close) to put it away. */
function appSheet(card,onClose){
 const wrap=h('div',{class:'appsheet'}),inner=h('div',{class:'appsheet-in'});
 inner.append(card);wrap.append(inner);
 wrap.onclick=function(e){if(e.target===wrap)onClose()};
 inner.onscroll=function(){sheetTop=inner.scrollTop};
 setTimeout(function(){inner.scrollTop=sheetTop},0);
 return wrap}
function appView(){try{return localStorage.getItem('appView')==='grid'?'grid':'list'}catch(e){return 'list'}}
let appSaveTimer=null;
/** The square that was tapped in the Legacy look's Squares view: its full options (the same ones the list rows have) show above the squares. */
let gridOpen=null;
/** Apps as squares: tap one to switch it between the phone's default and the opposite (Allow when everything else is blocked, Block when everything else is allowed). Saved a moment after the last tap. */
function appGrid(apps,dv){
 const blockAll=!!dv.config.blockUnlisted;
 const grid=h('div',{style:'display:grid;grid-template-columns:repeat(auto-fill,minmax(92px,1fr));gap:10px;margin-top:4px'});
 grid.append(h('div',{class:'mute small',style:'grid-column:1/-1'},'Tap an app to open its settings. Tap the small '+(blockAll?'allowed/blocked':'allowed/blocked')+' label under it to switch it quickly. Faded = blocked.'));
 for(const a of apps){
  const tile=h('button',{type:'button',style:'display:flex;flex-direction:column;align-items:center;gap:6px;padding:10px 6px;border-radius:14px;background:var(--surface-2,var(--surface-3));border:2px solid transparent;cursor:pointer;color:inherit;font:inherit;text-align:center'});
  const img=h('img',{src:'/api/icon/'+a.p+'?v='+(iconVer[a.p]||0),alt:'',loading:'lazy',style:'width:48px;height:48px;border-radius:12px'});img.onerror=function(){img.replaceWith(h('div',{class:'ph',style:'width:48px;height:48px;border-radius:12px;background:var(--surface-3)'}))};
  const name=h('div',{style:'font-size:12px;line-height:1.2;word-break:break-word'},a.l||a.p);
  const tag=h('span',{role:'button',tabindex:'0',title:'Switch it between allowed and blocked',style:'font-size:11px;padding:3px 9px;border-radius:99px;border:1px solid var(--outline-variant,#888);color:var(--on-surface-variant,inherit)'});
  tile.append(img,name,tag);
  let busy=false;const paint=function(){const m=cur(dv,a.p).mode;const blocked=!a.prot&&(m==='block'||(!m&&blockAll));const allowed=m==='allow'||m==='force'||a.prot;
   tile.style.opacity=blocked?'0.45':'1';tile.style.borderColor=blocked?'var(--error)':(allowed&&blockAll?'var(--primary)':'transparent');
   tag.textContent=a.prot?'always on':busy?'saving…':m==='broken'?'locked':blocked?'blocked':(m==='allow'?'allowed':blockAll?'blocked':'allowed')};
  paint();
  tile.onclick=function(){rememberScroll();gridOpen=a.p;sheetTop=0;render();restoreScroll(scrollMem[viewKey()])};
  tag.onclick=function(ev){ev.stopPropagation();if(a.prot){snack('Protected: this part of the phone is never blocked.');return}
   if(busy){snack('Still saving…');return}
    const m=cur(dv,a.p).mode;const want=m==='broken'?(blockAll?'allow':''):blockAll?(m==='allow'?'':'allow'):(m==='block'?'':'block');
   if(want)dv.config.apps[a.p]={mode:want,label:a.l};else delete dv.config.apps[a.p];
   busy=true;paint();clearTimeout(appSaveTimer);appSaveTimer=setTimeout(async function(){try{await saveConfigFor(dv,'Saved. The phone applies it '+pickup()+'.');busy=false;paint()}catch(e){busy=false;snack(e.message,1);render()}},700)};
  grid.append(tile)}
 return grid}
function appRow(a,dv,opts){
 opts=opts||{};
 const saved=cur(dv,a.p);const d=draft[a.p]||(draft[a.p]={mode:saved.mode,schedule:saved.schedule,onTap:saved.onTap});
 const tapDefault=dv.config.blockAppeal===false?'plain':'screen';
 const dirty=function(){return JSON.stringify({mode:d.mode,schedule:d.schedule,onTap:d.mode==='broken'?(d.onTap||tapDefault):undefined})!==JSON.stringify({mode:saved.mode,schedule:saved.schedule,onTap:saved.mode==='broken'?(saved.onTap||tapDefault):undefined})};
 const row=h('div',{class:'app'});
 const img=h('img',{src:'/api/icon/'+a.p+'?v='+(iconVer[a.p]||0),alt:'',loading:'lazy'});img.onerror=function(){img.replaceWith(h('div',{class:'ph'}))};
 const body=h('div',{class:'grow'});
 const tags=h('div');
 if(a.s)tags.append(h('span',{class:'chip'},'system app · cannot be uninstalled, use Block to switch it off'));else tags.append(h('span',{class:'chip ok'},'can be uninstalled'));
 if(a.prot)tags.append(h('span',{class:'chip'},'protected'));
 if(a.hiddenOn)tags.append(h('span',{class:'chip warn'},'currently blocked on this phone'));
 if(!saved.mode&&dv.config.blockUnlisted&&!a.prot)tags.append(h('span',{class:'chip bad'},'will be hidden (default)'));
 const ov=(dv.overrides||{})[a.p];
 if(ov)tags.append(h('span',{class:'chip bad'},'set to "'+ov+'" on the phone itself — overrides this box until cleared in Controls'));
 body.append(h('div',{style:'font-weight:500'},a.l||a.p),h('div',{class:'mute small mono',style:'word-break:break-all'},a.p),tags);
 {const gnote=googleNote(a.p);if(gnote)body.append(gnote)}

 const saveBtn=btn('Save','',async function(){
  if(d.mode==='block'&&a.p==='com.google.android.googlequicksearchbox'&&!confirm("Block the Google app completely? It disappears from the phone, and Gemini, “Hey Google” and Android Auto need it, so they stop too. (To stop only Google and keep Gemini and Android Auto, choose “Our block page” or “Android not allowed” instead.)"))return;
  if(opts.triple&&d.mode&&d.mode!=='allow'){
   const name=a.l||a.p;
   if(!confirm('"'+name+'" is a hidden system app with no icon of its own -- it may be something the phone itself depends on. Blocking or hiding it can break a part of the phone (a crash, a broken Settings screen, even an unusable phone). Keep going?'))return;
   if(!confirm('Second check: if this breaks something, undoing it may need "Release device" or a factory reset. Still want to do this?'))return;
   if(!confirm('Final check: block "'+name+'" on '+dv.name+' now?'))return;}
  if(d.mode)dv.config.apps[a.p]={mode:d.mode,label:a.l,schedule:d.schedule||undefined,onTap:d.mode==='broken'?(d.onTap||tapDefault):undefined};else delete dv.config.apps[a.p];
  await saveConfigFor(dv,'Saved '+(a.l||a.p)+'. The phone applies it '+pickup()+'.');delete draft[a.p];render()});
 saveBtn.disabled=!dirty();
 const refresh=function(){saveBtn.disabled=!dirty()};
 const seg=h('div',{class:'seg'});
 const options=[['','Default',''],['allow','Allow','']];
 if(dv.config.homeScreen)options.push(['soft','Soft block','']); // only means anything while this phone's Home screen mode is on
 options.push(['broken:screen','Our block page','']);
 options.push(['broken:plain','Android “not allowed”','']);
 options.push(['block','Block','block']);
 for(const o of options){
  const lock=o[0].indexOf('broken:')===0,way=lock?o[0].slice(7):'';
  const on=lock?(d.mode==='broken'&&(d.onTap||tapDefault)===way):d.mode===o[0];
  const b=h('button',{class:(on?'on ':'')+o[2]},o[1]);
  b.onclick=function(){
   if(lock){d.mode='broken';d.onTap=way}else{d.mode=o[0];if(d.mode==='block'||d.mode==='soft')d.schedule=null}render2()};seg.append(b)}
 const render2=function(){render()};
 const ctl=h('div',{class:'row',style:'margin-top:8px'},seg);
 const installedHere=dv.packages.some(function(x){return x.p===a.p});
 // Never offer to uninstall a protected package (LockGuard itself included -- it blocks its own
 // uninstall at the Android level anyway, see PolicyApplier's setUninstallBlocked, so the button
 // would only ever fail) or a system app, which Android won't actually remove either.
 if(!a.s&&!a.prot&&installedHere)ctl.append(btn('Uninstall','danger',async function(){
  if(!confirm('Uninstall '+(a.l||a.p)+' from '+dv.name+'? This removes the app and its data from the phone.'))return;
  await call('POST','/api/devices/'+dv.id+'/command',{type:'uninstall',args:{packageName:a.p}});
  snack('Uninstall queued. The phone does it at its next check-in (within a minute).');load()}));
 const schedBtn=h('button',{class:'btn tonal'},d.schedule?'Schedule on':'Schedule');
 schedBtn.onclick=function(){open[a.p]=!open[a.p];render()};
 if(d.mode!=='block')ctl.append(schedBtn);
 ctl.append(saveBtn);
 body.append(ctl);
 // Internet for this app, right here: on (filtered), on (not filtered) or off.
 if(!a.prot&&a.p!==SELF_PACKAGE&&!dv.isWindows&&!dv.isBrowser){
  const nb0=(dv.config.networkBlocklist||{})[a.p],skip0=(dv.config.filterSkipApps||[]).indexOf(a.p)>=0;
  const lockedOff=((dv.config.apps||{})[a.p]||{}).mode==='broken'&&(dv.config.lockedInternet||[]).indexOf(a.p)<0;
  const curNet=lockedOff?'nonet':nb0?'nonet':skip0?'skip':'normal';
  const net=h('div',{class:'row',style:'margin-top:8px'},h('span',{class:'mute small'},'Internet for this app:'+(lockedOff?' off while it is locked':'')));
  const ns=h('div',{class:'seg'});
  for(const o of [['normal','On, filtered',''],['skip','On, not filtered',''],['nonet','Off','block']]){
   const nbtn=h('button',{class:(curNet===o[0]?'on ':'')+o[2]},o[1]);
   nbtn.onclick=async function(){
    if(lockedOff){snack((a.l||a.p)+' is locked, so it is offline. Unlock it, or turn on “Keep internet on while locked”, to change this.',1);return}
    if(curNet===o[0])return;
    const s2=new Set(dv.config.filterSkipApps||[]),nb=Object.assign({},dv.config.networkBlocklist||{});
    s2.delete(a.p);delete nb[a.p];if(o[0]==='skip')s2.add(a.p);if(o[0]==='nonet')nb[a.p]={paused:false};
    dv.config.filterSkipApps=[...s2];dv.config.networkBlocklist=nb;
    try{await saveConfigFor(dv,(o[0]==='nonet'?'Internet off for ':'Internet back on for ')+(a.l||a.p)+'. Applies at the next check-in.')}catch(e){snack(e.message,1)}render()};
   ns.append(nbtn)}
  net.append(ns);body.append(net)}

 if(open[a.p]&&d.mode!=='block'){
  const s=d.schedule||{days:[1,2,3,4,5],from:'08:00',to:'17:00'};
  const box=h('div',{class:'sched'},h('div',{class:'mute'},'Allowed only during this window (phone\'s local time); hidden otherwise.'));
  const days=h('div',{class:'days'});
  DAYS.forEach(function(L,i){const b=h('button',{class:s.days.includes(i)?'on':''},L);
   b.onclick=function(){const set=new Set(s.days);set.has(i)?set.delete(i):set.add(i);s.days=[...set].sort();d.schedule=s;if(!d.mode)d.mode='allow';render()};days.append(b)});
  const from=h('input',{type:'time',value:s.from}),to=h('input',{type:'time',value:s.to});
  from.onchange=function(){s.from=from.value;d.schedule=s;if(!d.mode)d.mode='allow';refresh()};
  to.onchange=function(){s.to=to.value;d.schedule=s;if(!d.mode)d.mode='allow';refresh()};
  box.append(days,h('div',{class:'row'},'From',from,'to',to,btn('Always allowed','outline',async function(){d.schedule=null;render()})));
  if(!d.schedule)box.append(h('div',{class:'mute small'},'Pick days or times to turn the schedule on, then Save.'));
  body.append(box)}
 row.append(img,body);return row}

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

/* ---------- Internet: per-app filter modes ---------- */
/** Sunset at a place on a day (the phone uses the same almanac formula: QuietMode.sunsetMs). A Date in this browser's time. */
function sunsetAt(day,lat,lon){
 const rad=Math.PI/180,sin=function(x){return Math.sin(x*rad)},norm=function(v,r){v%=r;return v<0?v+r:v};
 const y=day.getFullYear(),mo=day.getMonth()+1,d=day.getDate();
 const n=Math.floor(275*mo/9)-Math.floor((mo+9)/12)*(1+Math.floor((y-4*Math.floor(y/4)+2)/3))+d-30,lh=lon/15,t=n+(18-lh)/24,M=0.9856*t-3.289;
 const L=norm(M+1.916*sin(M)+0.020*sin(2*M)+282.634,360);let RA=norm(Math.atan(0.91764*Math.tan(L*rad))/rad,360);RA=(RA+Math.floor(L/90)*90-Math.floor(RA/90)*90)/15;
 const sd=0.39782*sin(L),cd=Math.cos(Math.asin(sd)),cosH=(Math.cos(90.833*rad)-sd*sin(lat))/(cd*Math.cos(lat*rad));if(cosH>1||cosH<-1)return null;
 const ut=norm(Math.acos(cosH)/rad/15+RA-0.06571*t-6.622-lh,24);let ms=Date.UTC(y,mo-1,d)+ut*3600e3;const noon=new Date(y,mo-1,d,12).getTime();
 while(ms<noon)ms+=86400e3;while(ms>noon+86400e3)ms-=86400e3;return new Date(ms)}
/** Where the phone was last seen (its location history), or the first saved place; null if neither. */
function phonePlace(dv){const l=(dv.locations||[])[(dv.locations||[]).length-1];if(l&&l.lat!=null)return {lat:l.lat,lon:l.lon,what:'where the phone was last'};
 const p=(dv.config.places||[])[0];return p?{lat:p.lat,lon:p.lon,what:p.name}:null}
/** "Fri 4:10 PM" */
function shortWhen(d){return d.toLocaleString([],{weekday:'short',hour:'numeric',minute:'2-digit'})}

/** Screen time → Shabbos mode: only calls and chosen apps from Friday before sunset to Saturday night. */
function renderQuietMode(m,dv){
 if(dv.isWindows||dv.isBrowser)return;
 const c=dv.config,q=Object.assign({on:false,how:'sunset',beforeMin:18,afterMin:50,fromDay:5,fromTime:'16:00',toDay:6,toTime:'18:30',allowApps:[],noInternet:false},c.quietMode||{});
 const save=async function(next,msg){c.quietMode=Object.assign({},q,next);try{await saveConfigFor(dv,msg)}catch(e){snack(e.message,1)}render()};
 const place=phonePlace(dv);
 const card=h('div',{class:'card'},h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:600;font-size:16px'},'Shabbos mode'),
  h('div',{class:'mute small'},'Only calls and the apps you choose open; everything else goes straight back to the home screen. Incoming calls, the alarm clock and the keyboard always work. It starts and ends by itself, even with no internet.')),
  sw(q.on,function(on){save({on:on,...(place&&!q.lat?{lat:place.lat,lon:place.lon}:{})},on?'Shabbos mode is on. It starts by itself each week.':'Shabbos mode is off.')})));
 // This week, worked out here the same way the phone does.
 const fri=new Date();fri.setDate(fri.getDate()+((5-fri.getDay()+7)%7));fri.setHours(12,0,0,0);const sat=new Date(fri.getTime()+86400e3);
 let preview='';
 if(q.how==='sunset'&&place){const a=sunsetAt(fri,place.lat,place.lon),b=sunsetAt(sat,place.lat,place.lon);
  if(a&&b)preview='This week: starts '+shortWhen(new Date(a.getTime()-q.beforeMin*60e3))+', ends '+shortWhen(new Date(b.getTime()+q.afterMin*60e3))+' (sunset near '+place.what+').'}
 else if(q.how==='sunset')preview='The phone works out sunset from where it is. Until it knows, it uses the set times below.';
 else preview='Every week from '+DAY_NAMES[q.fromDay]+' '+q.fromTime+' to '+DAY_NAMES[q.toDay]+' '+q.toTime+'.';
 card.append(h('div',{class:'notice',style:'margin-top:10px'},h('div',{style:'font-weight:500'},preview)));
 const how=h('div',{class:'choice'});
 for(const [v,l] of [['sunset','By sunset (automatic)'],['times','Set times']]){const b=h('button',{type:'button',class:q.how===v?'on':''},l);b.onclick=function(){save({how:v},v==='sunset'?'Shabbos mode follows sunset.':'Shabbos mode uses set times.')};how.append(b)}
 card.append(h('div',{style:'margin-top:12px;font-weight:500'},'When'),how);
 const minSel=function(vals,cur,label,key){const s=h('select');for(const v of vals)s.append(new Option(v+' minutes '+label,String(v)));if(!vals.includes(cur))s.append(new Option(cur+' minutes '+label,String(cur)));s.value=String(cur);
  s.onchange=function(){const o={};o[key]=Number(s.value);save(o,'Saved.')};return s};
 if(q.how==='sunset'){
  card.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Starts on Friday'),h('div',{class:'mute small'},'Before sunset (candle lighting is usually 18 minutes before).')),minSel([0,10,18,20,30,40],q.beforeMin,'before sunset','beforeMin')),
   h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Ends on Saturday night'),h('div',{class:'mute small'},'After sunset (42, 50 or 72 minutes, as your community keeps).')),minSel([42,50,60,72],q.afterMin,'after sunset','afterMin')))}
 const daySel=function(cur){const s=h('select');DAY_NAMES.forEach(function(n,i){s.append(new Option(n,String(i)))});s.value=String(cur);return s};
 const fd=daySel(q.fromDay),ft=h('input',{type:'time',value:q.fromTime}),td=daySel(q.toDay),tt=h('input',{type:'time',value:q.toTime});
 card.append(h('div',{style:'margin-top:12px;font-weight:500'},q.how==='times'?'Set times':'Set times (used until the phone knows where it is)'),
  h('div',{class:'row',style:'margin-top:6px;flex-wrap:wrap'},h('span',null,'From'),fd,ft,h('span',null,'to'),td,tt,btn('Save times','tonal',function(){save({fromDay:Number(fd.value),fromTime:ft.value||'16:00',toDay:Number(td.value),toTime:tt.value||'18:30'},'Times saved.')})));
 // Apps that stay open.
 const allowed=q.allowApps||[],labelOf=function(p){const a=(dv.packages||[]).find(function(x){return x.p===p});return a?(a.l||p):p};
 const chips=h('div',{style:'display:flex;flex-wrap:wrap;gap:6px;margin-top:8px'});
 for(const p of allowed)chips.append(h('span',{class:'chip'},labelOf(p),h('button',{type:'button',class:'x',title:'Close it on Shabbos',onclick:function(){save({allowApps:allowed.filter(function(x){return x!==p})},labelOf(p)+' closes on Shabbos again.')}},'×')));
 const pick=h('select',{style:'flex:1;min-width:180px'});pick.append(new Option('Choose an app…',''));
 for(const a of (dv.packages||[]).filter(function(x){return x.p!==SELF_PACKAGE&&!allowed.includes(x.p)}).sort(function(x,y){return (x.l||x.p).localeCompare(y.l||y.p)}))pick.append(new Option(a.l||a.p,a.p));
 card.append(h('div',{style:'margin-top:14px;font-weight:500'},'Apps that stay open'),h('div',{class:'mute small'},'Calls, contacts, the clock and the keyboard are always open. Add others (a siddur, a calculator, a torch…).'),chips,
  h('div',{class:'row',style:'margin-top:8px'},pick,btn('Keep open','tonal',function(){if(!pick.value){snack('Choose an app first.',1);return}save({allowApps:[...allowed,pick.value]},labelOf(pick.value)+' stays open on Shabbos.')})));
 card.append(h('div',{class:'setting',style:'margin-top:10px'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'No internet either'),h('div',{class:'mute small'},'Every app is offline too. Calls and texts still work.')),
  sw(!!q.noInternet,function(on){save({noInternet:on},on?'No internet on Shabbos.':'Internet stays on for the open apps.')})));
 m.append(card)}

/** Home → Modes: one tap puts the phone in School, Bedtime, Travel (or your own) until a time you pick. The phone keeps to it even offline. */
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
 row.append(btn('Set up','outline',function(){goMore('time','limits')}));
 card.append(row);col.append(card)}
/** Screen time → what each mode does. */
function renderModesSetup(m,dv){
 if(dv.isWindows||dv.isBrowser)return;
 const c=dv.config,list=(c.modes||[]).map(function(x){return Object.assign({},x)});
 const save=async function(next,msg){c.modes=next;try{await saveConfigFor(dv,msg)}catch(e){snack(e.message,1)}render()};
 const nameOf=function(p){const a=(dv.packages||[]).find(function(x){return x.p===p});return a?(a.l||p):p};
 const card=h('div',{class:'card'},h('h2',null,'One-tap modes'),h('div',{class:'mute'},'Start one from Home: only calls and the apps you pick here open until it ends. For the same hours every week, use Focus times below.'));
 list.forEach(function(x,i){
  const put=function(patch,msg){const n=list.slice();n[i]=Object.assign({},x,patch);return save(n,msg)};
  const box=h('div',{style:'border-top:1px solid var(--outline-variant);margin-top:14px;padding-top:12px'}),name=h('input',{type:'text',value:x.name,maxlength:'40',style:'flex:1;min-width:140px;font-weight:600'});
  name.onchange=function(){const v=name.value.trim();if(v&&v!==x.name)put({name:v},'Renamed to '+v+'.')};
  box.append(h('div',{class:'row',style:'align-items:center'},name,btn('Delete','outline',function(){if(!confirm('Delete "'+x.name+'"?'))return;return save(list.filter(function(y,j){return j!==i}),x.name+' deleted.')})));
  const chips=h('div',{style:'display:flex;flex-wrap:wrap;gap:6px;margin-top:8px'});
  for(const p of x.allowApps||[])chips.append(h('span',{class:'chip'},nameOf(p),h('button',{type:'button',class:'x',title:'Close it in this mode',onclick:function(){put({allowApps:x.allowApps.filter(function(q){return q!==p})},nameOf(p)+' closes in '+x.name+'.')}},'×')));
  const pick=h('select',{style:'flex:1;min-width:170px'});pick.append(new Option('Choose an app to keep open…',''));
  for(const a of (dv.packages||[]).filter(function(y){return y.p!==SELF_PACKAGE&&(x.allowApps||[]).indexOf(y.p)<0}).sort(function(y,z){return (y.l||y.p).localeCompare(z.l||z.p)}))pick.append(new Option(a.l||a.p,a.p));
  pick.onchange=function(){if(pick.value)put({allowApps:(x.allowApps||[]).concat([pick.value])},nameOf(pick.value)+' stays open in '+x.name+'.')};
  box.append(chips,h('div',{class:'row',style:'margin-top:8px'},pick),h('div',{class:'row',style:'margin-top:8px;align-items:center'},btn(x.noInternet?'Internet is off in this mode':'Internet stays on in this mode','tonal',function(){return put({noInternet:!x.noInternet},x.noInternet?'Internet stays on in '+x.name+'.':'No internet in '+x.name+'.')})));
  card.append(box)});
 if(list.length<8)card.append(h('div',{class:'row',style:'margin-top:14px'},btn('+ Add a mode','outline',function(){let n='My mode',k=2;while(list.some(function(y){return y.name===n}))n='My mode '+(k++);return save(list.concat([{name:n,allowApps:[],noInternet:false}]),n+' added. Name it and pick its apps.')})));
 m.append(card)}
/** Screen time → Focus times (like Family Link's School time): named weekly hours when only calls and the chosen apps open, optionally offline. */
function renderFocusTimes(m,dv){
 if(dv.isWindows||dv.isBrowser)return;
 renderModesSetup(m,dv);
 const c=dv.config,list=(c.focusTimes||[]).map(function(x){return Object.assign({},x)});
 const save=async function(next,msg){c.focusTimes=next;try{await saveConfigFor(dv,msg)}catch(e){snack(e.message,1)}render()};
 const labelOf=function(p){const a=(dv.packages||[]).find(function(x){return x.p===p});return a?(a.l||p):p};
 const card=h('div',{class:'card'},h('h2',null,'Focus times'),h('div',{class:'mute'},'Like school time: on the days and hours you pick, only calls and the apps you choose open; everything else goes back to the home screen. Optionally no internet. They start and end by themselves, even with no internet.'));
 list.forEach(function(ft,i){
  const box=h('div',{style:'border-top:1px solid var(--outline-variant);margin-top:14px;padding-top:12px'});
  const name=h('input',{type:'text',value:ft.name,maxlength:'40',style:'flex:1;min-width:140px;font-weight:600'});
  box.append(h('div',{class:'row',style:'align-items:center'},name,sw(ft.on!==false,function(on){const n=list.slice();n[i]=Object.assign({},ft,{on:on});save(n,ft.name+(on?' is on.':' is off.'))}),
   btn('Delete','outline',function(){if(!confirm('Delete "'+ft.name+'"?'))return;save(list.filter(function(x,j){return j!==i}),ft.name+' deleted.')})));
  const days=dayPicker(ft.days),from=h('input',{type:'time',value:ft.from}),to=h('input',{type:'time',value:ft.to});
  box.append(h('div',{style:'margin-top:8px'},days),h('div',{class:'row',style:'margin-top:6px;align-items:center;flex-wrap:wrap'},h('span',{class:'mute'},'From'),from,h('span',{class:'mute'},'to'),to,
   btn('Save','tonal',function(){const d=days.get();if(!d.length){snack('Pick at least one day.',1);return}if(!from.value||!to.value||from.value===to.value){snack('Pick a start and an end time.',1);return}
    const n=list.slice();n[i]=Object.assign({},ft,{name:name.value.trim()||'Focus time',days:d,from:from.value,to:to.value});save(n,(name.value.trim()||'Focus time')+' saved: '+hoursText({days:d,from:from.value,to:to.value})+'.')})));
  // Where: anywhere, or only while the phone is at one of the saved places (Device → Location).
  const places=c.places||[],where=h('select',{style:'flex:1;min-width:160px'});
  where.append(new Option('Anywhere',''));for(const p of places)where.append(new Option('Only at '+p.name,p.name));
  if(ft.place&&!places.some(function(p){return p.name===ft.place}))where.append(new Option('Only at '+ft.place+' (place not saved any more)',ft.place));
  where.value=ft.place||'';
  where.onchange=function(){const n=list.slice();const v=Object.assign({},ft);if(where.value)v.place=where.value;else delete v.place;n[i]=v;
   save(n,where.value?ft.name+' counts only while the phone is at '+where.value+'. The phone checks where it is every 5 minutes.':ft.name+' counts anywhere.')};
  box.append(h('div',{class:'row',style:'margin-top:8px;align-items:center;flex-wrap:wrap'},h('span',{class:'mute'},'Where'),where,
   places.length?null:btn('Save a place…','outline',function(){goMore('device','location')})));
  const allowed=ft.allowApps||[];
  const chips=h('div',{style:'display:flex;flex-wrap:wrap;gap:6px;margin-top:6px'});
  for(const p of allowed)chips.append(h('span',{class:'chip'},labelOf(p),h('button',{type:'button',class:'x',title:'Close it during this time',onclick:function(){const n=list.slice();n[i]=Object.assign({},ft,{allowApps:allowed.filter(function(x){return x!==p})});save(n,labelOf(p)+' closes during '+ft.name+' again.')}},'×')));
  const pick=h('select',{style:'flex:1;min-width:170px'});pick.append(new Option('Choose an app to keep open…',''));
  for(const a of (dv.packages||[]).filter(function(x){return x.p!==SELF_PACKAGE&&!allowed.includes(x.p)}).sort(function(x,y){return (x.l||x.p).localeCompare(y.l||y.p)}))pick.append(new Option(a.l||a.p,a.p));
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
 const labelOf=function(p){const a=(dv.packages||[]).find(function(x){return x.p===p});return a?(a.l||p):p};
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
 const card=h('div',{class:'card'},h('h2',null,'Shared time for app groups'),h('div',{class:'mute'},'Several apps share one allowance, for example all games together 1 hour a day. When the group has used it, every app in the group closes until midnight. An app can still have its own limit as well.'));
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
  for(const [k,label] of [['games','Games'],['social','Social media'],['video','Videos']])add.append(btn('+ '+label,'outline',function(){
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
 const card=h('div',{class:'card'},h('h2',null,'Website hours ('+list.length+')'),h('div',{class:'mute'},'A site that opens only at set hours (YouTube from 16:00 to 18:00), or one that is closed at set hours (no news in the morning). It works in every browser on the phone and in our Browser and YouTube, by the phone\'s own clock, also with no internet. Past midnight is fine: 22:00 to 06:00.'));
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
 const card=h('div',{class:'card'},h('h2',null,'Earn extra time ('+list.length+')'),h('div',{class:'mute'},'Chores worth some minutes. On the phone they tap "I did a chore" (also on the "time is up" screen); it comes here as a request, and one tap gives the time. Extra time lifts the daily limit, app limits and bedtime while it lasts.'));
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
 const labelOf=function(p){const a=(dv.packages||[]).find(function(x){return x.p===p});return a?(a.l||p):p};
 const card=h('div',{class:'card'},h('h2',null,'Sites blocked in single apps ('+pkgs.length+')'),h('div',{class:'mute'},'A site closed inside one app only, also in that app\'s built-in browser: for example youtube.com inside Instagram, while YouTube itself still works. The same lists are on each app\'s page under Apps.'));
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

/** Pictures → how strict the check is, for the whole phone and for single browsers. */
const PICTURE_LEVEL_CHOICES=[['strict','Strict','Hides more: also some pictures that are fine, like swimwear or close-ups of skin.'],['normal','Normal','The usual balance.'],['light','Light','Hides only what is clearly nudity. Fewer mistakes, but more gets through.']];
const PICTURE_LEVEL_APPS=[['com.familymdm.browser','Our Browser and YouTube'],['com.android.chrome','Chrome'],['com.sec.android.app.sbrowser','Samsung Internet'],['com.microsoft.emmx','Edge']];
function renderPictureLevel(m,dv){
 if(dv.isWindows||dv.isBrowser)return;
 const c=dv.config,lv=c.pictureLevel||'normal',per=Object.assign({},c.pictureLevelApps||{});
 const save=async function(msg){try{await saveConfigFor(dv,msg)}catch(e){snack(e.message,1)}render()};
 const word=function(v){const o=PICTURE_LEVEL_CHOICES.find(function(x){return x[0]===v});return o?o[1]:'Normal'};
 const card=h('div',{class:'card'},h('h2',null,'How strict the picture check is'),h('div',{class:'mute'},'How sure the phone has to be before it hides a picture.'+(c.blockImages||(c.pictureGuard||'off')==='off'?' It counts once pictures that may show nudity are hidden (above).':'')));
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
 const labelOf=function(p){const a=(dv.packages||[]).find(function(x){return x.p===p});return a?(a.l||p):p};
 const amount=function(mb){return mb>=1024?(Math.round(mb/102.4)/10)+' GB':mb+' MB'};
 const card=h('div',{class:'card'},h('h2',null,'Daily data limit per app'),h('div',{class:'mute'},'Wi-Fi and mobile data together. Once an app has used its amount for the day it has no internet until midnight; it still opens and works offline. A video app uses about 1 GB an hour.'));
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

/** Device → Screen and sound: black and white screen, volume limit, never silent, lock screen message. */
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

/** Internet for each app: filtered, not filtered, none (it still opens and works offline), Wi-Fi only, or only at set hours. */
function renderAppFilterModes(m,dv){
 const c=dv.config,save=async function(msg){try{await saveConfigFor(dv,msg)}catch(e){snack(e.message,1)}render()};
 const card=h('div',{class:'card'},h('h2',null,'Internet per app'),h('div',{class:'mute'},'Choose for each app. Whatever you choose, the app itself still opens and works offline: only its connection changes. "Not filtered" helps when the filter breaks an app you trust.'));
 const skip=new Set(c.filterSkipApps||[]),nonet=c.networkBlocklist||{},ai=c.appInternet||{};
 const OPTS=[['normal','Filtered'],['skip','Not filtered'],['nonet','No internet'],['wifi','Wi-Fi only'],['hours','Set hours…']];
 const modeOf=function(p){return nonet[p]?'nonet':ai[p]?ai[p].mode:!appFiltered(c,p)?'skip':'normal'};
 const setMode=function(p,mode,hours){const ns=new Set(c.filterSkipApps||[]),fo=new Set(c.filterOnlyApps||[]),nb=Object.assign({},c.networkBlocklist||{}),na=Object.assign({},c.appInternet||{});
  ns.delete(p);fo.delete(p);delete nb[p];delete na[p];
  if(mode==='normal')fo.add(p);else if(mode==='skip')ns.add(p);else if(mode==='nonet')nb[p]={paused:false};else if(mode==='wifi')na[p]={mode:'wifi'};else if(mode==='hours')na[p]=Object.assign({mode:'hours'},hours);
  c.filterSkipApps=[...ns];c.filterOnlyApps=[...fo];c.networkBlocklist=nb;c.appInternet=na};
 // No filter, no apps: off by default.
 card.append(simpleSwitch('Freeze apps if the filter stops','If the website filter stops for more than 20 seconds (turned off, crashed, or another VPN took its place), every app of their own is frozen until it\'s back: it stays on the phone but can\'t open. Calls, texts, Settings and LockGuard keep working, and so do the apps set to Not filtered below. Off: apps keep working while LockGuard starts the filter again.',
  !!c.freezeOnVpnDrop,function(on){c.freezeOnVpnDrop=on;save(on?'Apps freeze if the filter stops.':'Apps keep working if the filter stops.')}));
 // The default for apps with no choice of their own.
 card.append(simpleSwitch('Apps are not filtered unless you choose','Every app goes online without the site filter, except web browsers and the apps you set to Filtered below. Off: every app is filtered unless you set it to Not filtered.',c.appsFilterDefault!=='filter',
  function(on){c.appsFilterDefault=on?'skip':'filter';save(on?'Apps are not filtered unless you set them to Filtered (browsers still are).':'Every app is filtered unless you set it to Not filtered.')}));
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
 const changed=apps.filter(function(a){return modeOf(a.p)!=='normal'});
 if(changed.length){card.append(h('div',{style:'margin-top:10px;font-weight:500'},'Set differently ('+changed.length+')'));for(const a of changed)card.append(row(a))}
 const rest=apps.filter(function(a){return !changed.includes(a)});
 if(rest.length){const more=h('details',{style:'margin-top:10px'},h('summary',{style:'cursor:pointer;font-weight:500'},(changed.length?'Every other app':'All apps')+' ('+rest.length+')'));
  const q=h('input',{type:'text',placeholder:'Find an app',style:'width:100%;margin:8px 0'});const list=h('div');
  const draw=function(){list.textContent='';for(const a of rest)if(fuzzyHit(q.value,(a.l||'')+' '+a.p.split('.').join(' ')))list.append(row(a))};q.oninput=draw;draw();
  more.append(q,list);card.append(more)}
 if(!apps.length)card.append(h('div',{class:'mute'},'The phone has not reported its apps yet.'));
 m.append(card)}

/* ---------- Apps: WhatsApp Status and Channels ---------- */
function renderWhatsApp(m,dv){
 if(dv.isBrowser)return;
 const c=dv.config,on=(dv.info||{}).accessibility;
 const save=async function(msg){try{await saveConfigFor(dv,msg)}catch(e){snack(e.message,1)}render()};
 const row=function(key,title,desc){return h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},title),h('div',{class:'mute small'},desc)),sw(c[key],function(v){c[key]=v;save(v?'Saved. Applies at the next check-in.':'Allowed again.')}))};
 const card=h('div',{class:'card'},h('h2',null,'WhatsApp'),h('div',{class:'mute'},'Chats, groups and calls keep working. These close parts of WhatsApp the moment they open. They work by the name of WhatsApp\'s screens, so a WhatsApp update can stop them working until we adjust; the phone log says "Closed WhatsApp Status" each time it works.'),
  row('blockWaStatus','Close Status','Watching other people\'s statuses.'),row('blockWaChannels','Close Channels','Following and reading channels.'),row('waTextOnly','Text and calls only','No photos, videos or voice messages: WhatsApp\'s media servers are blocked. Test it on the phone first: send yourself a text and a photo.'));
 if((c.blockWaStatus||c.blockWaChannels)&&on===false)card.append(h('div',{class:'mute small',style:'margin-top:8px;color:var(--warn)'},'LockGuard switches its accessibility on by itself and has not managed yet on this phone. Safety → Health check → Fix now.'));
 m.append(card)}

/* ---------- Browser: web pages inside apps ---------- */
function renderInAppBrowsers(m,dv){
 if(dv.isBrowser)return;
 const c=dv.config,save=async function(msg){try{await saveConfigFor(dv,msg)}catch(e){snack(e.message,1)}render()};
 const mode=c.inAppBrowsers||'off',on=(dv.info||{}).accessibility;
 const card=h('div',{class:'card'},h('h2',null,'Web pages inside apps'),h('div',{class:'mute'},'When he taps a link inside an app like Instagram or Gmail, the page opens inside that app. Those pages are already filtered like Chrome; this closes them altogether, so links in apps do not open.'));
 const opts=[['off','Allowed','Links in apps open as usual (still filtered).'],['tabs','Close browser pages opened by apps','The page an app opens on top of itself (Chrome, Samsung Internet...). Chrome itself still works. Some apps\' "Sign in with Google" uses this page, so a sign-in may be stopped too.'],['all','Close every web page inside apps (strictest)','Also pages built into apps. Some apps show their own screens as web pages (logins, help, some whole apps): add those below so they keep working.']];
 for(const [v,l,d] of opts){const r=h('input',{type:'radio',name:'inapp'});r.checked=mode===v;r.onchange=function(){c.inAppBrowsers=v;save(v==='off'?'Links in apps open again.':'Saved. Applies at the next check-in.')};
  card.append(h('label',{class:'setting',style:'cursor:pointer'},r,h('div',{class:'grow',style:'margin-left:10px'},h('div',{style:'font-weight:500'},l),h('div',{class:'mute small'},d))))}
 if(mode!=='off'){
  if(on===false)card.append(h('div',{class:'card',style:'border-color:var(--warn);margin-top:10px'},h('div',{style:'font-weight:500'},'Not working yet'),h('div',{class:'mute small'},'LockGuard switches its accessibility on by itself and has not managed yet on this phone: Safety → Health check → Fix now. To stop it being switched off again, keep "Block changing apps in Settings" on (Security → Restrictions).')));
  else if(on===undefined)card.append(h('div',{class:'mute small',style:'margin-top:8px'},'The phone has not said yet whether this is switched on (it needs the latest Agent build).'));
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
  h('div',{class:'row',style:'margin-top:8px;flex-wrap:wrap'},h('span',null,'Level'),lv,h('span',null,'from'),from,h('span',null,'to'),to),days,
  h('div',{style:'margin-top:8px'},btn('Save schedule','tonal',function(){save(true)})));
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
   h('div',{class:'mute small'},'What is typed into search boxes in Google, YouTube, TikTok, Instagram and browsers. The child is told this is on. Uses LockGuard\'s accessibility, which it keeps on by itself.')),
   sw(c.recordSearches,async function(on){c.recordSearches=on;try{await saveConfigFor(dv,on?'From the next check-in searches are kept.':'Switched off.')}catch(e){snack(e.message,1)}render()})));
  const srch=(dv.searches||[]).slice().reverse();
  if(srch.length){sc.append(h('div',{style:'margin-top:10px;font-weight:500'},'Searches ('+srch.length+')'));
   for(const x of srch.slice(0,150))sc.append(h('div',{class:'act'},h('b',null,x.q),' · '+(CHAT_NAMES[x.app]||SEARCH_NAMES[x.app]||x.app)+' · '+ago(x.at)))}
  else if(c.recordSearches)sc.append(h('div',{class:'mute small',style:'margin-top:8px'},'No searches yet.'));
  m.append(sc);
  const vc=h('div',{class:'card'},h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Keep a list of YouTube videos watched'),
   h('div',{class:'mute small'},'The name of each video watched for at least 10 seconds in the YouTube app. The child is told this is on. Uses LockGuard\'s accessibility, which it keeps on by itself.')),
   sw(c.recordVideos,async function(on){c.recordVideos=on;try{await saveConfigFor(dv,on?'From the next check-in videos are listed.':'Switched off.')}catch(e){snack(e.message,1)}render()})));
  const vids=(dv.videos||[]).slice().reverse();
  if(vids.length){vc.append(h('div',{style:'margin-top:10px;font-weight:500'},'Videos ('+vids.length+')'));
   for(const x of vids.slice(0,150))vc.append(h('div',{class:'act'},h('b',null,x.title),' · '+ago(x.at)))}
  else if(c.recordVideos)vc.append(h('div',{class:'mute small',style:'margin-top:8px'},'No videos yet.'));
  m.append(vc)}
 const card=h('div',{class:'card'},h('h2',null,'Sites visited'));
 if(!daysList.length){card.append(h('div',{class:'mute'},'Nothing yet. Sites show up after the phone\'s next check-ins.'));m.append(card);return}
 if(!sitesDay||!hist[sitesDay])sitesDay=daysList[0];
 const sel=h('select',null);for(const d of daysList)sel.append(new Option(new Date(d+'T12:00:00Z').toLocaleDateString([],{weekday:'long',month:'short',day:'numeric'}),d));sel.value=sitesDay;sel.onchange=function(){sitesDay=sel.value;render()};
 const q=h('input',{type:'text',placeholder:'Search sites',value:sitesQuery,style:'flex:1;min-width:150px'});q.oninput=function(){sitesQuery=q.value;draw()};
 const bo=h('input',{type:'checkbox'});bo.checked=sitesBlockedOnly;bo.onchange=function(){sitesBlockedOnly=bo.checked;draw()};
 card.append(h('div',{class:'row',style:'flex-wrap:wrap;margin:8px 0'},sel,q,h('label',{class:'row',style:'cursor:pointer'},bo,'Only blocked')));
 const list=h('div');card.append(list);
 const draw=function(){list.textContent='';
  const rows=Object.entries(hist[sitesDay]||{}).filter(function(e){return fuzzyHit(sitesQuery,e[0].split('.').join(' '))&&(!sitesBlockedOnly||e[1][1])});
  if(!rows.length){list.append(h('div',{class:'mute'},'No sites match.'));return}
  for(const [site,r] of rows)list.append(h('div',{class:'row',style:'margin:4px 0'},h('span',{class:'grow'},site),r[2]?h('span',{class:'mute small'},r[2]):null,
   r[1]?h('span',{class:'chip bad'},'blocked'+(r[1]<r[0]?' '+r[1]+' of '+r[0]:'')):h('span',{class:'mute small'},r[0]+'×')))};
 draw();m.append(card)}

/* ---------- Internet: only chosen apps get internet ---------- */
function renderInternetApps(m,dv){
 const c=dv.config,save=async function(msg){try{await saveConfigFor(dv,msg)}catch(e){snack(e.message,1)}render()};
 const card=h('div',{class:'card'},h('h2',null,'Internet only for chosen apps'),h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Only the apps ticked below can use the internet'),
  h('div',{class:'mute small'},'Every other app still opens, but gets no internet. Calls and texts, notifications for the ticked apps, and Wi-Fi sign-in pages keep working. The phone shows a key (VPN) icon while this is on.')),
  sw(c.internetOnlyApps,function(on){c.internetOnlyApps=on;save(on?'From the next check-in only the ticked apps have internet.':'Every app has internet again from the next check-in.')})));
 const chosen=new Set(c.internetApps||[]),count=h('div',{style:'font-weight:500;margin-top:12px'},chosen.size+' app(s) ticked');
 const list=h('div',{style:'margin-top:6px'});
 const apps=dv.packages.filter(function(p){return p.p!==SELF_PACKAGE}).sort(function(a,b){return (a.s?1:0)-(b.s?1:0)||(a.l||a.p).localeCompare(b.l||b.p)});
 for(const a of apps){const cb=h('input',{type:'checkbox'});cb.checked=chosen.has(a.p);cb.onchange=function(){if(cb.checked)chosen.add(a.p);else chosen.delete(a.p);count.textContent=chosen.size+' app(s) ticked'};
  list.append(h('label',{class:'row',style:'cursor:pointer;margin:4px 0'},cb,(a.l||a.p)+(a.s?' (built in)':'')))}
 if(!apps.length)list.append(h('div',{class:'mute'},'The phone has not reported its apps yet.'));
 card.append(count,list,h('div',{style:'margin-top:8px'},btn('Save the ticked apps','',function(){c.internetApps=[...chosen];save('Saved.')})));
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
  h('div',{class:'mute small'},'The phone checks its location this often and sends it with its next check-in. It uses a little battery, and Location has to be on, on the phone. "Locate now" on the Overview still works either way.')),sel)));
 const hist=(dv.locations||[]).slice().reverse();
 const hc=h('div',{class:'card'},h('h2',null,'Where it was'));
 if(!hist.length)hc.append(h('div',{class:'mute'},c.locationEvery?'Nothing yet. The first location arrives within a few check-ins.':'Switch on location history above to see where the phone has been.'));
 for(const f of hist.slice(0,40)){const p=placeAt(c.places,f);
  hc.append(h('div',{class:'row',style:'margin:4px 0'},h('span',{class:'grow'},new Date(f.at).toLocaleString()+(p?' · '+p.name:'')+(f.why==='sos'?' · asked for help':'')),h('span',{class:'mute small'},f.acc?'within '+Math.round(f.acc)+' m':''),mapLink(f.lat,f.lon)))}
 m.append(hc);
 const pc=h('div',{class:'card'},h('h2',null,'Places'),h('div',{class:'mute'},'Save places like home or school. With location history on, you get an alert (Settings → Alerts) when the phone arrives at or leaves one. It is only as quick as the location history: with "every 30 minutes" an arrival can show up to 30 minutes late.'));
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
 m.append(pc)}

/** Words that block any site name, page or search containing them. */
function renderBlockedWords(m,dv){
 const c=dv.config,ta=h('textarea',{rows:5,style:'width:100%;margin-top:8px',placeholder:'one word or phrase per line, e.g. casino'});ta.value=(c.blockedWords||[]).join('\n');
 const card=h('div',{class:'card'},h('h2',null,'Blocked words'+((c.blockedWords||[]).length?' ('+c.blockedWords.length+')':'')),
  h('div',{class:'mute'},'Any site, page or search that contains one of these is blocked. Short words (1 to 3 letters) only count as a whole word, so "sex" does not block "Sussex"; longer words also count inside other words, so "casino" blocks "onlinecasinos". A phrase counts when its words appear in that order. Hebrew works too.'),ta,
  h('div',{style:'margin-top:8px'},btn('Save words','',async function(){c.blockedWords=ta.value.split(/\n+/).map(function(x){return x.trim()}).filter(Boolean);try{await saveConfigFor(dv,'Saved. Applies at the next check-in.')}catch(e){snack(e.message,1)}render()})));
 card.append(h('div',{class:'mute small',style:'margin-top:10px'},dv.isWindows?'On this computer: any website whose name contains one of these is blocked, in every browser and program.':dv.isBrowser?'Applies to this browser.':'In our own browsers: site names, pages and searches. In Chrome and every other app: site names (through the Agent\'s site filter). Words typed into a search in Chrome are only checked when Inspection is on.'));
 m.append(card)}

/* ---------- templates: one phone's settings, saved under a name, applied to others ---------- */
function renderTemplateCard(m,dv){
 const card=h('div',{class:'card'},h('h2',null,'Templates'),h('div',{class:'mute'},'Save everything set up for this phone (apps, filters, screen time, Chrome, safe search, menus...) under a name, then apply it to other phones in one go. Reset-protection accounts are never copied.'));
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
 const card=h('div',{class:'card'},h('h2',null,'Other parents'),h('div',{class:'mute'},'Give another parent their own login to the same phones. "Full" can change everything you can, except two-step login and other logins. "View only" can look but not change anything. Every change is recorded in Activity with who made it.'));
 const box=h('div',{style:'margin-top:10px'},h('div',{class:'mute'},'Loading…'));card.append(box);
 const draw=function(){call('GET','/api/helpers').then(function(list){box.textContent='';
  if(!list.length)box.append(h('div',{class:'mute small'},'No other logins yet.'));
  for(const x of list)box.append(h('div',{class:'row',style:'margin:6px 0'},h('span',{class:'grow'},x.name+' · login name '+x.id),h('span',{class:'chip'},x.viewOnly?'View only':'Full'),btn('Remove','danger',async function(){if(!confirm('Remove the login "'+x.id+'"? They are signed out at once.'))return;await call('DELETE','/api/helpers/'+x.id);draw()})));
 }).catch(function(e){box.textContent='';box.append(h('div',{class:'mute'},e.message))})};
 const name=h('input',{type:'text',placeholder:'Name, e.g. Sarah',style:'flex:1;min-width:120px'}),login=h('input',{type:'text',placeholder:'Login name',style:'flex:1;min-width:120px'}),pw=h('input',{type:'password',placeholder:'Password (8 or more)',style:'flex:1;min-width:140px'});
 const vo=h('input',{type:'checkbox'});
 card.append(h('div',{class:'row',style:'margin-top:12px;flex-wrap:wrap'},name,login,pw,h('label',{class:'row',style:'cursor:pointer'},vo,'View only'),btn('Add login','',async function(){
  try{await call('POST','/api/helpers',{name:name.value.trim(),loginName:login.value.trim().toLowerCase(),password:pw.value,viewOnly:vo.checked});snack('Added. They sign in at this same address with their login name and password.');name.value='';login.value='';pw.value='';draw()}catch(e){snack(e.message,1)}})));
 draw();m.append(card)}

function renderTemplates(m){
 const box=h('div',null,h('div',{class:'card'},h('div',{class:'mute'},'Loading…')));m.append(box);
 call('GET','/api/templates').then(function(list){
  box.textContent='';
  if(!list.length){box.append(h('div',{class:'card empty'},h('h2',null,'No templates yet'),h('p',{class:'mute'},'Set up one phone the way you want, then on that phone\'s page open Device → Controls → Templates → "Save as template".')));return}
  for(const t of list){
   const card=h('div',{class:'card'},h('div',{class:'row'},h('h2',{class:'grow'},t.name),h('span',{class:'mute small'},'from '+(t.from||'a phone')+' · '+ago(t.createdAt))));
   card.append(h('div',{class:'mute'},t.summary&&t.summary.length?'Differs from a fresh phone in: '+t.summary.slice(0,12).join('; ')+(t.summary.length>12?'; and '+(t.summary.length-12)+' more':''):'Same as a fresh phone.'));
   const picks=h('div',{style:'margin-top:10px'});
   for(const d of devices){const cb=h('input',{type:'checkbox',value:d.id});picks.append(h('label',{class:'row',style:'cursor:pointer;margin:4px 0'},cb,d.name))}
   card.append(h('div',{style:'font-weight:500;margin-top:12px'},'Apply to'),picks,h('div',{class:'row',style:'margin-top:8px'},
    btn('Apply to the chosen phones','',async function(){
     const ids=[...picks.querySelectorAll('input:checked')].map(function(x){return x.value});
     if(!ids.length){snack('Choose at least one phone.',1);return}
     if(!confirm('Replace the settings of '+ids.length+' phone(s) with "'+t.name+'"?'))return;
     const r=await call('POST','/api/templates/'+t.id+'/apply',{deviceIds:ids});snack('Applied to '+r.applied+' phone(s). They pick it up '+pickup()+'.');load()}),
    btn('Delete template','danger',async function(){if(!confirm('Delete the template "'+t.name+'"? Phones it was applied to keep their settings.'))return;await call('DELETE','/api/templates/'+t.id);render()})));
   box.append(card)}
 }).catch(function(e){box.textContent='';box.append(h('div',{class:'card'},h('div',{class:'mute'},e.message)))})}

/** Chrome's own settings, locked by the Agent (no certificate needed). */
function renderChromeLock(m,dv){
 const cp=dv.config.chromePolicy=dv.config.chromePolicy||{};
 const save=async function(){try{await saveConfigFor(dv,'Saved. Chrome picks it up '+pickup()+' (the next time it starts).')}catch(e){snack(e.message,1)}render()};
 const card=h('div',{class:'card'},h('h2',null,'Chrome'),h('div',{class:'mute'},'Locks settings inside Chrome itself, the way companies manage Chrome on work phones. He cannot change them in Chrome. To check on the phone, open chrome://policy in Chrome.'));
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
  h('div',{class:'mute small'},'A YouTube Music icon on the phone, built into the LockGuard app, under the same rules as YouTube (only what you allow, restricted, or off). Allow songs in the YouTube tab → YouTube Music.')),
  sw(c.youtubeMusicAddon===true,function(on){c.youtubeMusicAddon=on;save(on?'YouTube Music goes on the phone at its next check-in.':'YouTube Music comes off the phone at its next check-in.')}))));
 m.append(h('div',{class:'card'},h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Browser'),
  h('div',{class:'mute small'},'The full Browser (tabs, favorites, history, the Allow list), built into the LockGuard app with its own icon: not a second app, nothing to connect, nothing separate to uninstall. It follows every rule on this dashboard.')),
  sw(c.browserAddonEnabled,function(on){c.browserAddonEnabled=on;save(on?'Browser add-on goes on at the next check-in.':'Browser add-on comes off at the next check-in.')}))));
}
/** SafeSearch on or off, on its own (on unless switched off). */
function renderSafeSearch(m,dv){const c=dv.config;if(dv.isBrowser||dv.isWindows)return;
 m.append(h('div',{class:'card'},h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:600;font-size:17px'},'SafeSearch'),
  h('div',{class:'mute'},'Google, Bing and DuckDuckGo show filtered results only, in Chrome, every other browser and every app, on every filter level. On unless you switch it off here.')),
  sw(!c.safeSearchOff,async function(on){c.safeSearchOff=!on;c.safeSearch=on;try{await saveConfigFor(dv,on?'SafeSearch on.':'SafeSearch off.')}catch(e){snack(e.message,1)}render()}))))}
function renderSearchPictures(m,dv){
 const c=dv.config;
 const save=async function(msg){try{await saveConfigFor(dv,msg||'Saved. Applies at the next check-in.')}catch(e){snack(e.message,1)}render()};
 const card=h('div',{class:'card'},h('h2',null,'Safe search and pictures'));
 if(!dv.isBrowser){

  const yt=h('select',null,new Option('Off','off'),new Option('Moderate','moderate'),new Option('Strict','strict'));yt.value=c.youtubeDns||'off';
  yt.onchange=function(){c.youtubeDns=yt.value;save()};
  card.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'YouTube Restricted Mode everywhere'),
   h('div',{class:'mute'},'Turns on YouTube\'s own Restricted Mode in every browser and in the YouTube app itself, and locks it. Strict hides more than Moderate, and both hide comments. This is YouTube\'s filter, so it is good but not perfect.')),yt));
 }
 card.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Block pictures on web pages'),
  h('div',{class:'mute'},dv.isBrowser?'Pages load without any pictures in this browser.':'Pages load without pictures in our own browsers and in Chrome. Other browsers (Firefox, Samsung Internet...) only with Inspection (the last tab) on'+(c.tlsInspection?', which it is.':', which it is not right now.'))),
  sw(c.blockImages,function(v){c.blockImages=v;save()})));
 card.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Block videos on web pages'),
  h('div',{class:'mute'},'Videos do not play on web pages (YouTube has its own choice above). Allow one site\'s videos with its "Allow videos" box in the Allow list. Works in our own browsers, in Chrome, and in other browsers with Inspection (the last tab) on.')),
  sw(c.blockVideos,function(v){c.blockVideos=v;save()})));
 if(!c.blockImages){
  const pg=h('select',null);for(const [v,l] of [['off','Show all pictures'],['nudity','Hide pictures that may show nudity'],['skin','Hide those, and cover skin in every picture']])pg.append(new Option(l,v));
  if((c.pictureGuard||'off')==='skin'){
   const wh=h('select',null);for(const [v,l] of [['all','Everyone'],['women','Women only'],['men','Men only']])wh.append(new Option(l,v));
   wh.value=c.skinWho||'all';wh.onchange=function(){c.skinWho=wh.value;save('Saved. From the next check-in.')};
   card.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Cover skin of'),
    h('div',{class:'mute'},'Women only / men only: the phone tells men and women apart by their faces and bodies (NudeNet). When it cannot tell, it covers. Pictures only; videos are always covered for everyone.')),wh))}
  pg.value=c.pictureGuard||'off';pg.onchange=function(){c.pictureGuard=pg.value;save(pg.value==='off'?'All pictures shown.':'Saved. Pictures are checked on the phone from the next check-in.')};
  card.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Pictures on web pages (every browser)'),
   h('div',{class:'mute'},'Every picture on a web page is checked on the phone before it shows. "Hide" greys out a picture that may show nudity. "Cover skin" also paints grey blocks over every skin-coloured patch (faces and hands too; it goes by colour). Works in our own Browser, and in Chrome, Samsung Internet and Edge when Inspection (the last tab) is on'+(c.tlsInspection?' (it is).':' (it is not right now).')+' Videos are not covered; pages with many pictures load a little slower.')),pg))}
 if(!dv.isBrowser){
  card.append(h('div',{class:'mute small',style:'margin-top:12px'},'Pictures and videos are chosen per site: open the Allow list (Sites) and use the Allow / Block boxes next to each site. Nothing to type or copy here.'));
  const older=(c.imagesAllow||[]).slice();
  if(older.length){card.append(h('div',{style:'font-weight:500;margin-top:8px'},'Older "show pictures anyway" sites'));
   for(const x of older)card.append(h('div',{class:'row',style:'margin:6px 0'},h('span',{class:'grow'},x),btn('Remove','outline',function(){c.imagesAllow=(c.imagesAllow||[]).filter(function(y){return y!==x});save('Removed.')})))}
  card.append(h('div',{class:'mute small',style:'margin-top:10px'},'Safe search and YouTube Restricted Mode run through the Agent\'s site filter, so the phone shows a VPN (key) icon while either is on.'));
 }
 m.append(card)}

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
  const on=k==='help'?!!(dv.config.userMenu&&dv.config.userMenu[k]===true):!dv.config.userMenu||dv.config.userMenu[k]!==false;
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

/* ---------- codes ---------- */
const CODE_INFO={
 enroll:['With a computer instead (advanced)','Only if you set phones up with a computer and adb, or type a code into the LockGuard app by hand. The QR code above is easier. Valid 1 hour, one use.'],
 browser:['Browser connect code','Connects a standalone Browser app directly to this dashboard — no agent, no device owner, nothing else installed. Until it\'s connected (or set up on its own with a master code), that Browser allows nothing at all. Valid 1 hour, one use.']};
/** Phones deleted from the list in the last 30 days, with Restore (the phone keeps its login, so it simply carries on). */
function renderDeleted(m){
 const card=h('div',{class:'card'},h('div',{class:'mute'},'A phone deleted from the Devices list stays here for 30 days. Restore puts it back exactly as it was, with all its settings, and the phone connects again by itself.'));
 const list=h('div',{style:'margin-top:10px'},h('div',{class:'mute'},'Loading…'));card.append(list);m.append(card);
 call('GET','/api/deleted-devices').then(function(rows){list.textContent='';
  if(!rows.length){list.append(h('div',{class:'mute'},'Nothing deleted in the last 30 days.'));return}
  for(const r of rows)list.append(h('div',{class:'app'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},r.name),h('div',{class:'mute small'},'Deleted '+ago(r.deletedAt)+' · last seen '+ago(r.lastSeen))),
   btn('Restore','',async function(){try{await call('POST','/api/deleted-devices/'+r.id+'/restore',{});snack(r.name+' is back on the Devices list.');await load();location.hash='device/'+r.id}catch(e){snack(e.message,1)}})))
 }).catch(function(e){list.textContent=e.message})}
function renderCodes(m){
 renderDownloads(m);
 m.append(h('div',{class:'card',style:'border-color:var(--primary)'},h('h2',null,'Add a phone: step by step'),
  h('ol',{style:'margin:8px 0 0 18px;line-height:1.7'},
   h('li',null,'The phone must be new, or reset to factory settings (Settings → System → Reset → Erase all data). Back up anything on it first.'),
   h('li',null,'Turn it on. On the first "Welcome" screen, tap the same empty spot 6 times quickly. A camera opens to scan a QR code.'),
   h('li',null,'Below, under "Set up with a QR code", type your Wi-Fi name and password, then press "Generate enrollment QR".'),
   h('li',null,'Scan the QR code with the phone. It downloads LockGuard and sets itself up. Just tap Next / Accept on the phone.'),
   h('li',null,'When it is done, the phone shows up on the Devices list (Refresh). Open it, go to Overview → Ready-made setups, and pick one.'),
   h('li',null,'Open Safety → Health check on the dashboard and do anything it shows in red (usually one switch on the phone).')),
  h('div',{class:'mute small',style:'margin-top:8px'},'The tapping step works on almost every Android phone from Android 7 on. If no camera opens, the phone may need its own Wi-Fi first: some phones ask for Wi-Fi before the scanner appears.')));
 for(const type of ['enroll','browser']){
  const card=h('div',{class:'card'},h('h2',null,CODE_INFO[type][0]),h('div',{class:'mute'},CODE_INFO[type][1]));
  const out=h('div');
  card.append(h('div',{style:'margin-top:10px'},btn('Generate new code','',async function(){
   const r=await call('POST','/api/codes',{type:type});out.textContent='';
   out.append(h('div',{class:'code'},r.code),h('div',{class:'mute small'},'Valid for 1 hour. Shown once; generate another any time.'));
   if(type==='enroll'){
    out.append(h('div',{class:'mute',style:'margin-top:8px'},'Advanced, only if you set phones up with a computer. On the computer, with the phone connected and USB debugging on:'),
     h('pre',{class:'cmd'},'adb install mdm-agent-enroll.apk\nadb shell dpm set-device-owner com.familymdm.agent/.AdminReceiver\nadb shell am start -n com.familymdm.agent/.MainActivity --es code '+r.code),
     h('div',{class:'mute small'},'Get mdm-agent-enroll.apk from GitHub → Releases → "Latest agent build" (it\'s the same app with a couple of permissions it doesn\'t need yet left out, so it looks less suspicious to Play Protect on a first install — it switches itself to the full build right after enrolling). If this build has the dashboard address baked in, that\'s all you need to type — otherwise tap "Use a different dashboard" on the phone once and enter '+r.server+'. No Google account needed for either command.'),
     h('div',{class:'mute small',style:'margin-top:8px'},'Prefer no computer at all? Use the QR code below instead — scan it on a brand-new or freshly reset phone, nothing to type.'))}
   if(type==='browser'){
    out.append(h('div',{class:'mute',style:'margin-top:8px'},'In the Browser app (no agent needed), tap "Connect to a dashboard" and enter:'),
     h('pre',{class:'cmd'},'Dashboard address: '+r.server+'\nCode: '+r.code),
     h('div',{class:'mute small'},'Get mdm-browser.apk from GitHub → Releases → "Latest agent build", same place as the agent. It shows up on the Devices list once connected.'))}
  })),out);
  const later=card;
  if(type!=='enroll')m.append(card);
  if(type==='enroll'){
   const qrCard=h('div',{class:'card'},h('h2',null,'Set up with a QR code (no computer)'),
    h('div',{class:'mute'},'Works on a brand-new or freshly factory-reset phone, before it finishes its own setup wizard. Tap the Welcome screen 6 times, scan this, and the phone downloads the agent, becomes managed, and enrolls itself — nothing to type.'));
   const ssid=h('input',{type:'text',placeholder:'Wi-Fi network name (optional, so the phone can get online to download the app)',style:'width:100%;margin-top:10px'});
   const pass=h('input',{type:'text',placeholder:'Wi-Fi password (leave empty for an open network)',style:'width:100%;margin-top:8px'});
   const qrOut=h('div',{style:'margin-top:10px'});
   qrCard.append(ssid,pass,qrOut,h('div',{style:'margin-top:10px'},btn('Generate enrollment QR','',async function(){
    qrOut.textContent='';
    const r=await call('POST','/api/codes',{type:'enroll'});
    if(!r.apkUrl||!r.sha256){qrOut.append(h('div',{class:'mute',style:'color:var(--error)'},'The latest agent build has not finished publishing its checksum yet. Wait a minute for the build to finish, or use the adb command above instead.'));return}
    const payload={
     'android.app.extra.PROVISIONING_DEVICE_ADMIN_COMPONENT_NAME':'com.familymdm.agent/.AdminReceiver',
     'android.app.extra.PROVISIONING_DEVICE_ADMIN_PACKAGE_DOWNLOAD_LOCATION':r.apkUrl,
     'android.app.extra.PROVISIONING_DEVICE_ADMIN_PACKAGE_CHECKSUM':r.sha256,
     'android.app.extra.PROVISIONING_LEAVE_ALL_SYSTEM_APPS_ENABLED':true,
     'android.app.extra.PROVISIONING_ADMIN_EXTRAS_BUNDLE':{server:r.server,code:r.code}};
    if(ssid.value.trim()){
     payload['android.app.extra.PROVISIONING_WIFI_SSID']=ssid.value.trim();
     if(pass.value){payload['android.app.extra.PROVISIONING_WIFI_PASSWORD']=pass.value;payload['android.app.extra.PROVISIONING_WIFI_SECURITY_TYPE']='WPA'}}
    const qr=qrcode(0,'M');qr.addData(JSON.stringify(payload));qr.make();
    qrOut.append(h('img',{src:qr.createDataURL(6,8),alt:'Enrollment QR code',style:'background:#fff;padding:4px;border-radius:12px;display:block'}),
     h('div',{class:'mute small',style:'margin-top:8px'},'Valid for 1 hour, one use. On the new phone: tap the Welcome screen 6 times, then scan.'))})));
   m.append(qrCard,later)}}
 m.append(h('div',{class:'card'},h('div',{class:'mute small'},'Codes to install or remove apps, or to browse freely for a while, are made on each phone\'s own page, so they only work on that one phone.')))
}

/* ---------- activity: who changed what ---------- */
function renderAudit(m){
 if(state.session.role!=='admin'){m.append(h('div',{class:'card'},h('div',{class:'mute'},'Only the administrator can see this.')));return}
 const card=h('div',{class:'card'},h('h2',null,'Recent activity'),h('div',{class:'mute'},'Sign-ins and every change made from the dashboard, newest first. It records what was done, never PINs or codes.'));
 const box=h('div',{style:'margin-top:12px;overflow-x:auto'},h('div',{class:'mute'},'Loading…'));card.append(box);m.append(card);
 const nameOf=function(t){
  if(!t)return '';
  const list=t.kind==='browsers'?browsers:t.kind==='windevices'?windevices:devices;
  const x=list.find(function(d){return d.id===t.id});return x?x.name:'(removed device)'};
 call('GET','/api/audit').then(function(r){
  box.textContent='';
  if(!r.entries.length){box.append(h('div',{class:'mute'},'Nothing recorded yet.'));return}
  const tb=h('table',{class:'tbl'},h('tr',null,h('th',null,'When'),h('th',null,'Who'),h('th',null,'What'),h('th',null,'Device')));
  for(const e of r.entries.slice(0,150))tb.append(h('tr',null,h('td',{class:'mute',style:'white-space:nowrap'},new Date(e.at).toLocaleString([],{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'})),h('td',null,e.who||''),h('td',null,e.text||''),h('td',null,nameOf(e.target))));
  box.append(tb)}).catch(function(e){box.textContent='';box.append(h('div',{class:'mute'},e.message))})}

/* ---------- settings: two-step login + alerts ---------- */
function renderTwoStep(m){
 const card=h('div',{class:'card'},h('h2',null,'Two-step login'),
  h('div',{class:'mute'},'After your password, ask for a 6-digit code from an authenticator app (Google Authenticator, Authy, 1Password and similar). Strongly recommended: the dashboard can lock and wipe phones. If you ever lose the app there is deliberately no way around it from this page: the owner of the Cloudflare account has to delete the "admin:totp" entry from the STATE storage.'));
 const body=h('div',{style:'margin-top:12px'});card.append(body);m.append(card);
 const draw=async function(){
  body.textContent='';
  let st;try{st=await call('GET','/api/2fa')}catch(e){body.append(h('div',{class:'mute'},e.message));return}
  if(st.enabled){
   body.append(h('div',null,h('span',{class:'chip ok'},'On')));
   const code=h('input',{type:'text',placeholder:'Current 6-digit code',inputmode:'numeric',maxlength:7,style:'margin-top:10px;width:200px'});
   body.append(code,h('div',{style:'margin-top:8px'},btn('Turn off','danger',async function(){
    await call('POST','/api/2fa/disable',{code:code.value});snack('Two-step login is off.');draw()})))}
  else{
   body.append(h('div',null,h('span',{class:'chip'},'Off')),h('div',{style:'margin-top:10px'},btn('Set up…','',async function(){
    const r=await call('POST','/api/2fa/start',{});
    body.textContent='';
    const qr=qrcode(0,'M');qr.addData(r.uri);qr.make();
    body.append(h('div',{class:'mute'},'1. In your authenticator app, add an account by scanning this code (or typing the key).'),
     h('img',{src:qr.createDataURL(5,8),alt:'Two-step login QR code',style:'background:#fff;padding:4px;border-radius:10px;display:block;margin:10px 0'}),
     h('div',{class:'mute small'},'Key: '),h('div',{class:'mono',style:'word-break:break-all;margin-bottom:10px'},r.secret),
     h('div',{class:'mute'},'2. Type the 6-digit code it shows to turn two-step login on.'));
    const code=h('input',{type:'text',placeholder:'6-digit code',inputmode:'numeric',maxlength:7,style:'margin-top:8px;width:200px'});
    body.append(code,h('div',{style:'margin-top:8px'},btn('Turn on','',async function(){
     await call('POST','/api/2fa/enable',{code:code.value});snack('Two-step login is on. You will be asked for a code next time you sign in.');draw()})))})))}};
 draw()}
function renderAlerts(m){
 const card=h('div',{class:'card'},h('h2',null,'Alerts'),
  h('div',{class:'mute'},'Get told when something needs attention. Easiest: press "Get notifications on this device" on your own phone. You can also (or instead) paste a notification-service address below.'));
 const pushRow=h('div',{class:'row',style:'margin-top:10px'},btn('Get notifications on this device','',enablePush),btn('Stop them on this device','outline',disablePush));
 card.append(pushRow,h('div',{class:'mute small',style:'margin-top:6px'},'Android: works in Chrome; installing the dashboard to the home screen (browser menu → Add to Home screen) is best. iPhone: first tap Share → Add to Home Screen, open the dashboard from that new icon, then press the button. Each phone or computer signs up once.'),
  h('div',{class:'mute small',style:'margin-top:10px'},'Other ways, for advanced use: the free ntfy app (address https://ntfy.sh/your-private-topic) or a Discord, Slack or Teams webhook address.'));
 const body=h('div',{style:'margin-top:12px'},h('div',{class:'mute'},'Loading…'));card.append(body);m.append(card);
 call('GET','/api/alerts').then(function(a){
  body.textContent='';
  const save=async function(patch,msg){try{a=await call('PUT','/api/alerts',patch);snack(msg||'Saved.')}catch(e){snack(e.message,1)}};
  const url=h('input',{type:'text',placeholder:a.urlSet?'Saved ('+a.urlHint+'). Paste a new address to replace it':'https://ntfy.sh/your-private-topic',style:'width:100%'});
  body.append(url,h('div',{class:'row',style:'margin-top:8px'},
   btn('Save address','',async function(){if(!url.value.trim()){snack('Paste an address first.',1);return}await save({url:url.value.trim()},'Address saved.');url.value='';render()}),
   btn('Send a test','tonal',async function(){try{await call('POST','/api/alerts/test',{});snack('Test sent. Check your phone.')}catch(e){snack(e.message,1)}}),
   a.urlSet?btn('Remove address','outline',async function(){await save({url:''},'Address removed.');render()}):null));
  const opt=function(key,label,extra){
   const row=h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},label)),extra||null,sw(a[key],function(on){const p={};p[key]=on;save(p)}));
   body.append(row)};
  const hours=h('select');for(const n of [1,2,3,6,12,24])hours.append(new Option(n+(n===1?' hour':' hours'),n));hours.value=String(a.offlineHours);
  hours.onchange=function(){save({offlineHours:parseInt(hours.value,10)})};
  const pct=h('select');for(const n of [10,15,20,30])pct.append(new Option(n+'%',n));pct.value=String(a.batteryPct);
  pct.onchange=function(){save({batteryPct:parseInt(pct.value,10)})};
  opt('offline','A phone has not checked in for',hours);
  opt('battery','A phone battery is at or below',pct);
  opt('requests','A phone asks to open a site or sends you a message');
  opt('tamper','Something security related: a phone restarted, its SIM card removed or changed, or a blocked attempt');
  opt('places','A phone arrived at or left a place you saved (Device → Location)');
  opt('messages','Worrying words in a child\'s chats or searches (phones with Safety → Message alerts on)');
  opt('apps','A new app was installed on a phone');
  if(a.pushCount)body.prepend(h('div',{class:'mute small',style:'margin-bottom:8px'},a.pushCount+(a.pushCount===1?' phone or computer gets':' phones or computers get')+' notifications.'));
  opt('weekly','Weekly report, Sunday evening: screen time, sites, calls, requests for each phone');
  opt('daily','A short summary of today, every evening at 8: screen time, blocked sites, worrying words, requests');
  const qf=h('input',{type:'time',value:a.quietFrom||'22:00'}),qt=h('input',{type:'time',value:a.quietTo||'07:00'});
  const zone=function(){try{return Intl.DateTimeFormat().resolvedOptions().timeZone||''}catch(e){return ''}};
  qf.onchange=function(){save({quietFrom:qf.value,quietTz:zone()},'Quiet hours saved.')};qt.onchange=function(){save({quietTo:qt.value,quietTz:zone()},'Quiet hours saved.')};
  body.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Quiet hours'),h('div',{class:'mute small'},'Alerts wait, and come together as one message when the quiet hours end.')),sw(a.quiet,function(on){save({quiet:on,quietTz:zone()},on?'Quiet hours are on.':'Quiet hours are off.')})),
   h('div',{class:'row',style:'align-items:center'},h('span',{class:'mute'},'From'),qf,h('span',{class:'mute'},'to'),qt));
  card.append(h('div',{class:'mute small',style:'margin-top:8px'},'When someone taps "I need help" on a phone, you always get an alert.'));
 }).catch(function(e){body.textContent='';body.append(h('div',{class:'mute'},e.message))})}


/* ---------- tap to block: parts of apps picked on the phone ---------- */
/** "Block a screen by its name": the phone looks the name up in its apps and screens; only a name that exists can be blocked. */
function renderScreenByName(m,dv){
 const c=dv.config;
 const card=h('div',{class:'card'},h('h2',null,'Block a screen by its name'),
  h('div',{class:'mute'},'Type the name of a screen as it is written on the phone, for example Software update or Developer options. The phone looks the name up in its apps and in the screens it has shown. A name that does not exist cannot be blocked.'));
 const inp=h('input',{type:'text',placeholder:'Name of the screen',maxlength:60,style:'width:100%;margin-top:8px'});
 const out=h('div',{style:'margin-top:8px'});
 card.append(inp,h('div',{style:'margin-top:8px'},btn('Look it up','tonal',async function(){
  const name=inp.value.replace(/\s+/g,' ').trim();
  if(name.length<2){snack('Type the name of the screen first.',1);return}
  out.textContent='Asking the phone... this takes a few seconds.';
  const sent=await call('POST','/api/devices/'+dv.id+'/command',{type:'findScreen',args:{name:name}});
  let res=null;
  for(let i=0;i<30&&!res;i++){
   await new Promise(function(done){setTimeout(done,i<3?1500:3000)});
   const all=await call('GET','/api/devices');
   const now=all.find(function(x){return x.id===dv.id});
   res=(now&&(now.results||[]).find(function(r){return r.id===sent.id}))||null}
  out.textContent='';
  if(!res){out.append(h('div',{class:'mute'},'The phone has not answered yet (it may be off or have no internet). Try again in a moment.'));return}
  if(!res.ok){out.append(h('div',{class:'mute'},'The phone could not look it up: '+res.msg));return}
  let ans={};try{ans=JSON.parse(res.msg)}catch(e){}
  const found=ans.found||[];
  if(!found.length){
   out.append(h('div',{style:'font-weight:500'},'There is no screen or app with that name on this phone.'));
   const sim=(ans.similar||[]).map(function(s){return s.t}).filter(function(t,i,a){return a.indexOf(t)===i});
   if(sim.length)out.append(h('div',{class:'mute small'},'Names that are close: '+sim.join(', ')));
   return}
  for(const f of found){
   const sig=f.p+'\u001f'+f.t;
   const row=h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},f.t),h('div',{class:'mute small'},f.k==='app'?'This is an app. To block the whole app, use Block Whole Apps below.':'A screen of '+f.a)));
   if(f.k!=='app')row.append(btn('Block this screen','',async function(){
    const cur=c.blockedScreens||[];
    if(cur.indexOf(sig)>=0){snack('That screen is already blocked.');return}
    c.blockedScreens=cur.concat([sig]);
    await saveConfigFor(dv,'Blocked. It closes the moment it opens on the phone.');render()}));
   out.append(row)}
 })));
 card.append(out);
 m.append(card)}
/** The parent's own words on the screen a blocked app shows ("Sorry, it's after 7"): for every app, or one app. */
let blockDesignFor='*';
function renderBlockMessages(m,dv,only){
 if(dv.isWindows||dv.isBrowser)return;
 const c=dv.config,msgs=Object.assign({},c.blockMessages||{}),looks=JSON.parse(JSON.stringify(c.blockLooks||{}));
 const label=function(p){if(p==='*')return 'Every app';const a=(c.apps||{})[p];return (a&&a.label)||((dv.packages||[]).find(function(x){return x.p===p})||{}).l||p};
 const who=only||blockDesignFor||'*',L=Object.assign({},looks[who]||{});
 const card=h('div',{class:'card'},h('h2',null,only?'Block page for '+label(only):'Design the block page'),h('div',{class:'mute'},'What LockGuard shows when a blocked app is opened. '+(only?'What you leave empty follows the design for every app.':'Design it for every app, then change single apps where you like.')));
 if(!only){const sel=h('select',{style:'width:100%;margin-top:10px'});sel.append(new Option('Every app','*'));
  for(const a of (dv.packages||[]).filter(function(x){return x.p!==SELF_PACKAGE}).sort(function(x,y){return (x.l||x.p).localeCompare(y.l||y.p)}))sel.append(new Option((a.l||a.p)+(msgs[a.p]||looks[a.p]?' (own design)':''),a.p));
  sel.value=who;sel.onchange=function(){blockDesignFor=sel.value;render()};card.append(sel)}
 const title=h('input',{type:'text',maxlength:'60',placeholder:'{app} is blocked',value:L.title||'',style:'width:100%'}),text=h('input',{type:'text',maxlength:'200',placeholder:'e.g. Sorry, not now. Ask me later.',value:msgs[who]||'',style:'width:100%'});
 const field=function(name,el){return h('div',{style:'margin-top:12px'},h('div',{class:'small',style:'font-weight:500;margin-bottom:4px'},name),el)};
 const PIC=[['','App icon'],['none','No picture'],['🔒','🔒'],['⏰','⏰'],['📚','📚'],['🌙','🌙'],['✋','✋'],['🙂','🙂'],['⭐','⭐']],pics=h('div',{class:'row',style:'gap:6px'}),picBtns=[];
 const own=h('input',{type:'text',maxlength:'8',placeholder:'or your own emoji',value:L.icon&&!PIC.some(function(x){return x[0]===L.icon})?L.icon:'',style:'width:150px'});
 const swb=h('div',{class:'swatches'});
 const prev=h('div',{style:'border:1px solid var(--outline-variant);border-radius:14px;padding:22px 16px;margin-top:14px;text-align:center;background:var(--surface)'});
 const paint=function(){
  const v=Object.assign({},who==='*'?{}:(looks['*']||{}),L),app=who==='*'?'YouTube':label(who);
  prev.textContent='';
  if(v.icon!=='none')prev.append(h('div',{style:'font-size:40px;line-height:1.2'},v.icon||'📱'));
  prev.append(h('div',{style:'font-size:20px;font-weight:600;margin-top:6px'},(v.title||'{app} is blocked').split('{app}').join(app)),h('div',{class:'mute',style:'margin-top:4px'},text.value.trim()||(who==='*'?'':msgs['*']||'')||'Your parent closed this app on this phone. If you need it, you can ask them.'));
  if(!v.noAsk)prev.append(h('div',{style:'margin:14px auto 0;max-width:260px;padding:10px;border-radius:10px;font-weight:500;color:#fff;background:'+(v.color||'var(--primary)')},'Ask to open it'));
  prev.append(h('div',{class:'row',style:'justify-content:center;margin-top:8px'},v.noCode?null:h('span',{class:'chip'},'I have a code'),h('span',{class:'chip'},v.noAsk?'OK':'Close')));
  for(const x of picBtns)x[1].className='btn '+((L.icon||'')===x[0]?'':'tonal')};
 for(const x of PIC){const b=h('button',{type:'button',class:'btn tonal'},x[1]);picBtns.push([x[0],b]);b.onclick=function(){if(x[0])L.icon=x[0];else delete L.icon;own.value='';paint()};pics.append(b)}
 own.oninput=function(){const v=own.value.trim();if(v)L.icon=v;else delete L.icon;paint()};pics.append(own);
 const colBtns=[];for(const col of BLOCK_PAGE_COLORS){const b=h('button',{type:'button',class:col===L.color?'on':'',title:col,style:'background:'+col});colBtns.push(b);b.onclick=function(){L.color=col;for(const x of colBtns)x.className='';b.className='on';paint()};swb.append(b)}
 title.oninput=function(){const v=title.value.trim();if(v)L.title=v;else delete L.title;paint()};text.oninput=paint;
 card.append(field('Headline ({app} becomes the name of the app)',title),field('Your words on the blocked screen',text),field('Picture',pics),field('Color of the main button',swb),
  simpleSwitch('Show the "Ask to open it" button','They can ask you, and say why.',!L.noAsk,function(on){if(on)delete L.noAsk;else L.noAsk=true;paint()}),
  simpleSwitch('Show the "I have a code" button','They can type a code you gave them.',!L.noCode,function(on){if(on)delete L.noCode;else L.noCode=true;paint()}),prev);
 const save=async function(note){c.blockMessages=msgs;c.blockLooks=looks;try{await saveConfigFor(dv,note)}catch(e){snack(e.message,1)}render()};
 card.append(h('div',{class:'row',style:'margin-top:12px'},btn('Save','',function(){const w=text.value.trim();if(w)msgs[who]=w;else delete msgs[who];if(Object.keys(L).length)looks[who]=L;else delete looks[who];return save('Saved. '+(who==='*'?'Blocked apps show':label(who)+' shows')+' your block page '+pickup()+'.')}),
  msgs[who]||looks[who]?btn('Back to the usual','outline',function(){delete msgs[who];delete looks[who];return save('The usual block page again.')}):null));
 paint();m.append(card)}
/** Whole screens blocked with ✓ Block this screen: listed here, and removed here or on the phone. */
function renderBlockedScreens(m,dv){
 renderBlockMessages(m,dv);
 renderScreenByName(m,dv);
 const c=dv.config,list=c.blockedScreens||[];
 const card=h('div',{class:'card'},h('h2',null,'Blocked screens ('+list.length+')'),
  h('div',{class:'mute'},'Screens picked on the phone with ✓ Block this screen (a Settings page, a screen of an app), or added here by name. Each closes the moment it opens. Everything blocked on the phone shows up here, and removing one here (or on the phone) opens it again at the next check-in.'));
 card.append(h('div',{class:'setting',style:'margin-top:10px'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Protect the certificate pages'),
  h('div',{class:'mute small'},'LockGuard\'s own Settings pages (its accessibility switch, App info) always close the moment they open, and anything of its own that gets switched off is switched straight back on, so nobody can take its rights away. This switch also closes the pages that show or remove the phone\'s certificate. Not applied during an emergency unlock.')),
  sw(c.protectScreens!==false,async function(on){c.protectScreens=on;try{await saveConfigFor(dv,on?'The certificate pages are protected.':'The certificate pages open normally. LockGuard\'s own pages stay protected.')}catch(e){snack(e.message,1)}render()})));
 const comps=c.blockedComponents||[];
 if(!list.length&&!comps.length)card.append(h('div',{class:'mute small',style:'margin-top:8px'},'None yet.'));
 // Whole screens of apps blocked on the phone with the picker, by the name of the screen itself (package/ClassName).
 for(const comp of comps){const at=comp.indexOf('/'),pk=comp.slice(0,at),cls=comp.slice(at+1);
  const nice=cls.slice(cls.lastIndexOf('.')+1).replace(/(Activity|Fragment)$/,'').replace(/([a-z])([A-Z])/g,'$1 $2')||cls;
  card.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},nice),h('div',{class:'mute small'},appLabelOf(dv,pk)+' \u00b7 '+cls)),
   btn('Remove','outline',async function(){c.blockedComponents=comps.filter(function(x){return x!==comp});try{await saveConfigFor(dv,'Removed. The phone opens it again at its next check-in.')}catch(e){snack(e.message,1)}render()})))}
 for(const s of list){const p=s.split('\u001f');
  card.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},p.slice(1).join(' › ')),h('div',{class:'mute small'},appLabelOf(dv,p[0]))),
   btn('Remove','outline',async function(){c.blockedScreens=list.filter(function(x){return x!==s});try{await saveConfigFor(dv,'Removed. The phone opens it again at its next check-in.')}catch(e){snack(e.message,1)}render()})))}
 m.append(card)}
function renderBlockedParts(m,dv){
 const c=dv.config,list=c.blockedParts||[];
 const card=h('div',{class:'card'},h('h2',null,'Parts of apps ('+list.length+')'),
  h('div',{class:'mute'},'Block one part of an app instead of the whole app: a button, a tab, a feed (for example YouTube Shorts or Instagram Reels). You pick it on the phone itself: Administrator → Apps → Tap to block, open the app, tap the part. "Covered" puts a Blocked box over it so it cannot be seen or tapped; "Screen closed" leaves the screen whenever it appears. Uses LockGuard\'s accessibility, which it keeps on by itself.'));
 // Quick blocks: known parts of popular apps, found by the name of their button (English).
 const quick=[
  {key:'yt-shorts',label:'YouTube: Shorts',pkg:'com.google.android.youtube',desc:'Shorts',mode:'cover'},
  {key:'ig-reels',label:'Instagram: Reels',pkg:'com.instagram.android',desc:'Reels',mode:'cover'},
  {key:'ig-explore',label:'Instagram: Search and explore',pkg:'com.instagram.android',desc:'Search and explore',mode:'cover'},
  {key:'fb-reels',label:'Facebook: Reels',pkg:'com.facebook.katana',desc:'Reels',mode:'cover'},
  {key:'fb-video',label:'Facebook: Video',pkg:'com.facebook.katana',desc:'Video',mode:'cover'},
  {key:'maps-explore',label:'Google Maps: Explore',pkg:'com.google.android.apps.maps',desc:'Explore',mode:'cover'},
  {key:'snap-spotlight',label:'Snapchat: Spotlight',pkg:'com.snapchat.android',desc:'Spotlight',mode:'cover'}];
 const qrow=h('div',{class:'row',style:'margin-top:10px;flex-wrap:wrap'});
 for(const q of quick){const has=list.some(function(p){return p.pkg===q.pkg&&p.desc===q.desc});
  qrow.append(btn((has?'✓ ':'')+q.label,has?'outline':'tonal',async function(){
   if(has)c.blockedParts=list.filter(function(p){return !(p.pkg===q.pkg&&p.desc===q.desc)});
   else c.blockedParts=list.concat([{pkg:q.pkg,desc:q.desc,mode:q.mode,label:q.label}]);
   try{await saveConfigFor(dv,has?q.label+' allowed again.':q.label+' covered. If it still shows on the phone (another language or a new app version), use Tap to block on the phone instead.')}catch(e){snack(e.message,1)}render()}))}
 card.append(h('div',{style:'margin-top:10px;font-weight:500'},'Quick blocks'),h('div',{class:'mute small'},'One tap covers that tab in the app on this phone. They find the button by its English name; if one does not catch it, use Tap to block on the phone.'),qrow);
 if(!list.length)card.append(h('div',{class:'mute small',style:'margin-top:8px'},'Nothing picked yet.'));
 for(const p of list){
  card.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},p.label),
   h('div',{class:'mute small'},(appLabelOf(dv,p.pkg))+' · '+(p.mode==='close'?'Screen closed':'Covered')+(p.viewId?' · '+p.viewId.replace(/^.*:id\//,''):''))),
   btn(p.mode==='close'?'Cover instead':'Close screen instead','outline',async function(){p.mode=p.mode==='close'?'cover':'close';try{await saveConfigFor(dv,'Saved.')}catch(e){snack(e.message,1)}render()}),
   btn('Remove','outline',async function(){c.blockedParts=list.filter(function(x){return x.id!==p.id});try{await saveConfigFor(dv,'Removed. The phone stops blocking it at its next check-in.')}catch(e){snack(e.message,1)}render()})))}
 m.append(card)}
function appLabelOf(dv,pkg){const p=(dv.packages||[]).find(function(x){return x.p===pkg});return p?(p.l||pkg):pkg}

/* ---------- Safety: health check, message alerts, screenshots ---------- */
const GROUP_HELP={
 overview:'How the phone is doing, a ready-made setup to start from, and messages the phone sent you.',
 safety:'Is everything working on the phone, alerts about worrying chats, and a look at the screen.',
 apps:'Which apps the phone can open, and the home screen.',
 time:'How long the phone was used, and limits like bedtime.',
 browser:'Which websites can open, and how strict the filter is.',
 calls:'Who can call the phone and whom it can call, contacts, and the call and text lists.',
 internet:'Wi-Fi, blocking or allowing single sites by name, and which apps may use the internet.',
 security:'Screen lock, a PIN for the LockGuard app, your administrator code, and restrictions so the phone cannot be changed or reset.',
 device:'Location, buttons on the phone, updates, and controls like restart.'};
/** What is not working on the phone, in plain words with how to fix it. level: bad (must fix) / warn (should fix). */
function healthProblems(d){
 const out=[],i=d.info||{},c=d.config||{};
 const add=function(level,what,fix,act){out.push({level:level,what:what,fix:fix,act:act||null})};
 if(d.syncPaused)add('bad','The phone is not connected to the dashboard (turned off on the phone itself).','On the phone: open LockGuard → Administrator, and turn the connection back on.');
 else if(!isOnline(d))add(d.lastSeen&&Date.now()-d.lastSeen<6*3600000?'warn':'bad','The phone has not checked in for '+ago(d.lastSeen).replace(' ago','')+'.','Make sure the phone is on and has Wi-Fi or mobile data. Everything you set keeps working on the phone meanwhile.');
 if(i.deviceOwner===false)add('bad','LockGuard is not in full control of the phone, so most settings cannot work.','Set the phone up again with the QR code (Add device → step by step).');
 const needFilter=(c.browserFilter&&c.browserFilter!=='off')||c.safeSearch||(c.youtubeDns&&c.youtubeDns!=='off')||c.internetOnlyApps;
 if(needFilter&&!c.networkFilterOff&&i.filterRunning===false)add('bad','The website filter is not running on the phone.','Restart the phone. If this stays red, update LockGuard (Device → Updates).');
 const needA11y=c.messageAlerts||(c.inAppBrowsers&&c.inAppBrowsers!=='off')||c.blockWaStatus||c.blockWaChannels||(d.shots&&d.shots.length)||(d.config&&d.config.wholeAppBlocklist&&d.config.wholeAppBlocklist.length);
 // Accessibility is what blocks apps, counts screen time and switches usage access on: always worth a red line when it is off.
 if(i.accessibility===false)add('bad','LockGuard\'s accessibility is off, so blocked apps, screen time, usage access'+(needA11y?', message alerts, screenshots and WhatsApp controls':'')+' cannot work.','LockGuard switches it on by itself when the phone-setup program gave it the right to (it does on every new setup). Otherwise the phone shows a full screen asking for it and cannot be used until it is on. Quickest fix: plug the phone into the computer and run the phone-setup program again.','fix');
 if(c.locationEvery&&i.locationPerm===false)add('bad','Location is not allowed for LockGuard yet, so location history cannot work.','LockGuard gives itself Location and turns Location on by itself. Tap Fix now to make it try right away.','fix');
 const stc=c.screenTime||{};
 // Android has no way for an app to switch usage access on: LockGuard's accessibility presses that switch. With accessibility off, Fix now cannot work, so say why instead of offering it.
 if(i.usageAccess===false&&i.accessibility===false)add('warn','Usage access is off on the phone, and LockGuard cannot switch it on while its accessibility is off (it uses accessibility to press that switch).','Fix accessibility first (the red line above); usage access then switches on by itself.');
 else if(i.usageAccess===false)add('warn','Usage access is off on the phone.','LockGuard switches it on by itself (its accessibility presses the switch while the phone is unlocked). Tap Fix now to make it try right away.','fix');
 if(i.batteryUnrestricted===false)add('warn','The phone\'s battery saver may put LockGuard to sleep, so it checks in late.','LockGuard sets its own battery to Unrestricted by itself. Tap Fix now to make it try right away.','fix');
 if(needsUpdate(d))add('warn','A newer LockGuard is available.',(c.autoUpdate===true?'It will also update by itself. Tap Update now to do it right away.':'Tap Update now. It installs by itself. (Automatic updates are off for this phone: Device → Updates.)'),'update');
 if(i.battery&&i.battery.pct<=15&&!i.battery.charging)add('warn','The battery is at '+i.battery.pct+'%.','Charge the phone.');
 if(i.screenLock===false)add('warn','The phone has no screen lock, so anyone who picks it up can use it.','Security → Screen lock → Set PIN.');
 if(i.pinControl===false&&i.screenLock!==false&&i.deviceOwner)add('warn','PIN control is not on, so Set PIN and Remove screen lock from here will not work yet.','Open this phone\'s Security → Lock page and press "Turn on PIN control": a prompt appears on the phone and its current lock is entered once.');
 if(i.filterRunning===undefined&&i.deviceOwner)add('warn','This phone has an older LockGuard that does not report everything the health check looks at.','Tap Update now.','update');
 return out}
/** "What's on for this phone": every rule in force, one plain line each, each opening its own tab. */
function renderWhatsOn(box,d){
 const rows=whatsOnRows(d);
 const card=h('div',{class:'card'},h('h2',null,"What's on for this phone"));
 for(const r of rows){const line=h('div',{class:'act',style:'cursor:pointer'},r[0]+'  '+r[1]);line.onclick=function(){goTo(r[2],r[3])};card.append(line)}
 card.append(h('div',{class:'mute small',style:'margin-top:6px'},'Tap a line to change it.'));
 box.append(card)}
function whatsOnRows(d){
 const c=d.config||{},st=c.screenTime||{},now=Date.now(),rows=[];
 const add=function(icon,text,g,s){rows.push([icon,text,g,s])};
 const lvl={off:'Approved sites only',moderate:'Moderate filter (adult, gambling, drugs, scams, piracy blocked)',strict:'Strict filter (Moderate plus social media)',custom:'Open web (only the chosen kinds of site are closed)'}[c.browserFilter||'off'];
 add('🌐','Websites: '+lvl+(c.safeSearch?', SafeSearch forced':'')+(c.youtubeDns&&c.youtubeDns!=='off'?', YouTube restricted':''),'browser','access');
 if((c.pauseUntil||0)>now)add('⏸','Web filtering paused until '+hl(c.pauseUntil),'overview','status');
 if((c.internetOffUntil||0)>now)add('📵','Internet off until '+hl(c.internetOffUntil),'overview','status');
 if(c.internetOnlyApps)add('🔌','Internet only for '+(c.internetApps||[]).length+' chosen apps','internet','appnet');
 if(st.dailyLimit)add('⏱','Daily screen time: '+fmtMin(st.dailyLimit)+(st.weekendLimit?' ('+fmtMin(st.weekendLimit)+' on chosen days)':''),'time','limits');
 if(st.bedtime)add('🌙','Bedtime '+st.bedtime.from+' to '+st.bedtime.to,'time','limits');
 if(st.schoolTime)add('🏫','School time '+st.schoolTime.from+' to '+st.schoolTime.to,'time','limits');
 const al=Object.keys(st.appLimits||{}).length;if(al)add('⏳',al+' app'+(al===1?' has':'s have')+' its own time limit','time','limits');
 const groups=(c.blockAppGroups||[]).map(function(g){return ((state.appGroups||{})[g]||{}).label||g});if(groups.length)add('🚫','Blocked groups: '+groups.join(', '),'apps','regular');
 const blockedApps=Object.values(c.apps||{}).filter(function(a){return a.mode==='block'}).length;if(blockedApps)add('🚫',blockedApps+' app'+(blockedApps===1?'':'s')+' blocked one by one','apps','regular');
 if(c.approveNew)add('✋','New apps wait for you to allow them','apps','regular');
 const parts=(c.blockedParts||[]).length;if(parts)add('🧩',parts+' part'+(parts===1?'':'s')+' of apps blocked (Tap to block)','apps','blocking');
 if(c.blockWaStatus||c.blockWaChannels)add('💬','WhatsApp: '+[c.blockWaStatus?'Status closed':'',c.blockWaChannels?'Channels closed':''].filter(Boolean).join(', '),'apps','regular');
 if(c.inAppBrowsers&&c.inAppBrowsers!=='off')add('🔗','Web pages inside apps: '+(c.inAppBrowsers==='all'?'all closed':'browser pages closed'),'browser','apps');
 if(c.callsIn&&c.callsIn!=='all'||c.callsOut&&c.callsOut!=='all')add('📞','Calls limited to '+(c.callsIn==='list'||c.callsOut==='list'?'allowed numbers':'contacts and allowed numbers'),'calls','rules');
 if(c.messageAlerts)add('🔔','Message alerts on (the child is told)','safety','msgalerts');
 if(c.recordSearches)add('🔎','Searches are kept (the child is told)','browser','history');
 if(c.recordSites)add('📄','Sites visited are kept','browser','history');
 if(c.locationEvery)add('📍','Location noted every '+c.locationEvery+' minutes','device','location');
 return rows}
/** The New look's status page: five lines (Web, Apps, Time, Calls, Safety), each opens to what is set there. */
const STATUS_AREAS=[['web','Web'],['apps','Apps'],['time','Time'],['calls','Calls and texts'],['safety','Safety']];
const AREA_OF={browser:'web',internet:'web',overview:'web',apps:'apps',time:'time',calls:'calls',safety:'safety',device:'safety',security:'safety'};
function essStatus(box,d){
 const rows=whatsOnRows(d),sum=homeSummary(d);
 const line={web:sum.browser+(sum.internet&&sum.internet!=='On'?' · Internet: '+sum.internet:''),apps:sum.apps,time:sum.time,calls:sum.calls,safety:sum.safety};
 const card=h('div',{class:'card'},h('h2',null,'What is on for this phone'),h('div',{class:'mute small'},'Tap a heading to see what is set. Tap a line inside to change it.'));
 for(const a of STATUS_AREAS){
  const mine=rows.filter(function(r){return AREA_OF[r[2]]===a[0]});
  const det=h('details',{class:'more',open:open['st-'+a[0]]?'':null});
  det.ontoggle=function(){open['st-'+a[0]]=det.open};
  det.append(h('summary',null,a[1]+' · '+(line[a[0]]||'')));
  if(!mine.length)det.append(h('div',{class:'mute small',style:'padding:4px 4px 10px'},'Nothing special is set here.'));
  for(const r of mine){const ln=h('div',{class:'act',style:'cursor:pointer'},r[0]+'  '+r[1]);ln.onclick=function(){goTo(r[2],r[3]);window.scrollTo(0,0)};det.append(ln)}
  card.append(det)}
 box.append(card)}
/** What keeps someone from getting around LockGuard: [setting, what it stops]. The same list a new phone starts with (NEW_PHONE_LOCKS). */
const CORE_LOCKS=[['factoryResetDisabled','Factory reset from Settings'],['safeBootDisabled','Safe mode'],['vpnConfigDisabled','Another VPN instead of the filter'],['privateDnsDisabled','Private DNS'],['dateTimeDisabled','Moving the clock to get more time'],['addUserDisabled','A second user on the phone'],['addManagedProfileDisabled','A work profile'],['addCloneProfileDisabled','Cloned apps'],['addPrivateProfileDisabled','A private space'],['installUnknownSourcesDisabled','Apps from unknown places'],['networkResetDisabled','Resetting the network settings'],['oemUnlockDisabled','Unlocking the bootloader'],['debuggingDisabled','Developer options and USB debugging']];
/** Protection score: every way around LockGuard, whether it is closed, and one button that closes them. */
function renderProtection(m,d){
 if(d.isBrowser||d.isWindows)return;
 const i=d.info||{},r=(d.config||{}).restrictions||{};
 const parts=[['LockGuard is the phone\'s manager',i.deviceOwner===true],['Accessibility is on',i.accessibility===true],['Usage access is on',i.usageAccess===true],['The website filter is running',i.filterRunning===true],['Battery saver leaves LockGuard alone',i.batteryUnrestricted===true],['The phone has a screen lock',i.screenLock===true],['An administrator code is set',!!d.masterSet]];
 const all=parts.map(function(p){return p[1]}).concat(CORE_LOCKS.map(function(x){return !!r[x[0]]}));
 const good=all.filter(Boolean).length,pct=Math.round(100*good/all.length);
 const col=pct>=90?'var(--ok)':pct>=60?'var(--warn)':'var(--error)';
 const card=h('div',{class:'card'},h('h2',null,'Protection'),
  h('div',{class:'row',style:'align-items:baseline;gap:10px'},h('span',{style:'font-size:30px;font-weight:600;color:'+col},pct+'%'),h('span',{class:'mute'},good+' of '+all.length+' ways around LockGuard are closed')),
  h('div',{style:'height:8px;border-radius:4px;background:var(--outline-variant);margin:8px 0 12px;overflow:hidden'},h('div',{style:'height:100%;width:'+pct+'%;background:'+col})));
 const openLocks=CORE_LOCKS.filter(function(x){return !r[x[0]]}),easy=openLocks.filter(function(x){return x[0]!=='debuggingDisabled'});
 const lock=async function(keys,msg){d.config.restrictions=Object.assign({},r);for(const k of keys)d.config.restrictions[k]=true;await saveConfigFor(d,msg);render()};
 if(can('security')&&openLocks.length)card.append(h('div',{class:'row',style:'margin-bottom:8px'},
  easy.length?btn('Close all '+easy.length,'',function(){return lock(easy.map(function(x){return x[0]}),'Closed. The phone applies it '+pickup()+'.')}):null,
  r.debuggingDisabled?null:btn('Block developer options','outline',function(){if(!confirm('Block Developer options? USB debugging stops too, so a computer can no longer install or fix anything on this phone. You can switch it back here.'))return;return lock(['debuggingDisabled'],'Developer options are blocked.')})));
 const line=function(ok,t){return h('div',{class:'mute small',style:'margin-top:5px'+(ok?'':';color:var(--on-surface)')},(ok?'✅ ':'⚠️ ')+t)};
 for(const x of openLocks)card.append(line(false,'Still possible: '+x[1]));
 for(const p of parts)if(!p[1])card.append(line(false,'Not yet: '+p[0]));
 const done=h('details',{class:'more',style:'margin-top:10px'},h('summary',null,'Closed ('+good+')'));
 for(const x of CORE_LOCKS)if(r[x[0]])done.append(line(true,x[1]));
 for(const p of parts)if(p[1])done.append(line(true,p[0]));
 card.append(done);
 if(i.setupHold)card.append(h('div',{class:'mute small',style:'margin-top:8px'},'Setup is still finishing: Developer options are blocked 10 minutes after LockGuard was installed.'));
 if(can('internet'))card.append(simpleSwitch('Cut the internet if the filter stops','Android itself refuses every connection that does not go through the filter, even in the seconds it restarts. Apps set to Not filtered still connect. Off: if the filter ever stops, the internet keeps working while LockGuard starts it again.'+(d.config.filterLockdown&&i.filterLockdown===false?' The phone has not switched it on yet.':''),
  !!d.config.filterLockdown,async function(on){d.config.filterLockdown=on;try{await saveConfigFor(d,on?'Cut the internet if the filter stops: on.':'Internet keeps working if the filter stops.')}catch(e){snack(e.message,1)}render()}));
 m.append(card)}
/** The last changes to this phone's settings, each with a way back to how everything stood before it. */
function renderConfigHistory(m,d){
 if(d.isBrowser||d.isWindows)return;
 const card=h('div',{class:'card'},h('h2',null,'Settings history'),h('div',{class:'mute'},'The last 20 changes. Going back restores every setting of this phone to how it was just before that change, later changes included. Going back is itself a change, so you can undo it too.'));
 const box=h('div',{style:'margin-top:8px'});
 const show=async function(){box.replaceChildren(h('div',{class:'mute small'},'Loading...'));
  try{const j=await call('GET','/api/devices/'+d.id+'/config-history');box.replaceChildren();
   if(!j.history.length)box.append(h('div',{class:'mute small'},'No changes kept yet. They are kept from now on.'));
   for(const x of j.history)box.append(h('div',{class:'setting',style:'align-items:flex-start'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},ago(x.at)+' · '+(x.who||'')),(x.changes||[]).slice(0,4).map(function(t){return h('div',{class:'mute small'},t)}),(x.changes||[]).length>4?h('div',{class:'mute small'},'and '+(x.changes.length-4)+' more'):null),
    btn('Go back to before this','outline',async function(){if(!confirm('Put every setting of '+d.name+' back to how it was before this change ('+ago(x.at)+')?'))return;const res=await call('PUT','/api/devices/'+d.id+'/config-history',{at:x.at});snack(res.changes.length?'Went back: '+res.changes.length+' settings changed.':'Nothing was different.');load()})))
  }catch(e){box.replaceChildren(h('div',{class:'mute small'},e.message))}};
 card.append(btn('Show','tonal',show),box);m.append(card)}
function renderHealthSummary(box,d){
 const p=healthProblems(d);if(!p.length)return;
 const bad=p.filter(function(x){return x.level==='bad'}).length;
 box.append(h('div',{class:'card',style:'border-color:var(--'+(bad?'error':'warn')+')'},h('h2',null,bad?bad+(bad===1?' thing needs fixing':' things need fixing'):'Something to look at'),
  h('div',{class:'mute'},p[0].what),h('div',{class:'row',style:'margin-top:8px'},btn('Open the health check','tonal',function(){goTo('safety','health')}),
   p.some(function(x){return x.act==='update'})&&can('device')&&!d.isBrowser?btn('Update now','',function(){updateNow(d)}):null,
   p.some(function(x){return x.act==='fix'})&&can('apps')&&!d.isBrowser&&!d.isWindows?btn('Fix now','',function(){fixSelf(d)}):null)))}
function renderHealth(m,d){
 const p=healthProblems(d);
 const card=h('div',{class:'card'},h('h2',null,'Health check'),h('div',{class:'mute'},'Everything that has to work on the phone for your settings to work. Anything red needs fixing; it says how.'));
 if(!p.length)card.append(h('div',{style:'margin-top:10px;font-weight:500;color:var(--ok)'},'✅ Everything is working.'));
 for(const x of p)card.append(h('div',{class:'setting',style:'align-items:flex-start'},h('div',{style:'font-size:20px;margin-right:8px'},x.level==='bad'?'🔴':'🟡'),
  h('div',{class:'grow'},h('div',{style:'font-weight:500'},x.what),h('div',{class:'mute small'},'How to fix: '+x.fix)),
  x.act==='update'&&can('device')&&!d.isBrowser?btn('Update now','',function(){updateNow(d)}):null,
  x.act==='fix'&&can('apps')&&!d.isBrowser&&!d.isWindows?btn('Fix now','',function(){fixSelf(d)}):null));
 const i=d.info||{},okRow=function(on,label){if(on)card.append(h('div',{class:'mute small',style:'margin-top:4px'},'✅ '+label))};
 card.append(h('div',{style:'margin-top:12px;font-weight:500'},'Working'));
 okRow(isOnline(d),'Connected (checked in '+ago(d.lastSeen)+')');okRow(i.deviceOwner,'LockGuard is in full control');okRow(i.filterRunning,'Website filter running');
 okRow((d.config||{}).autoUpdate===true,'Updates itself (automatic updates on)');okRow(i.accessibility,'Accessibility switch on');okRow(i.batteryUnrestricted,'Battery saver leaves it alone');okRow(i.screenLock,'Screen lock set');okRow(i.usageAccess,'Usage access on (screen time can count)');
 if(!d.isBrowser&&!d.isWindows)card.append(h('div',{style:'margin-top:14px;border-top:1px solid var(--outline-variant);padding-top:10px'},simpleSwitch('Update this phone by itself','New LockGuard versions (security fixes too) install on their own within a few hours, even if nobody presses Update. Switch this off for a phone you do not want updated: it then changes only when you press Update now.',(d.config||{}).autoUpdate===true,async function(on){d.config.autoUpdate=on;try{await saveConfigFor(d,on?'Automatic updates are on for this phone.':'Automatic updates are off for this phone. It updates only when you press Update now.')}catch(e){snack(e.message,1)}render()})));
 m.append(card)}

/** Photo alerts: new photos are checked on the phone; only a line of text comes here, never the photo. */
function renderNudityAlerts(m,dv){
 const c=dv.config;
 const save=async function(msg){try{await saveConfigFor(dv,msg)}catch(e){snack(e.message,1)}render()};
 const card=h('div',{class:'card'},h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Photo alerts (nudity)'),
  h('div',{class:'mute small'},'Every new photo saved on the phone (camera, WhatsApp and other chats, downloads, screenshots) is checked on the phone itself. If one may show nudity you get an alert saying when and in which folder. The photo is never sent to you or anyone: sending it would mean sending a nude picture of a child.')),
  sw(c.nudityAlerts,function(on){c.nudityAlerts=on;save(on?'Photo alerts on. The phone tells the child that this is on.':'Photo alerts off.')})));
 card.append(h('div',{class:'mute small',style:'margin-top:6px'},'Good to know: the child is told this is on. Only photos saved from now on are checked, not videos, and not photos that are only looked at without being saved. Like every such checker it is sometimes wrong both ways. A dashboard screenshot that may show nudity is never sent, whether this is on or not.'));
 const list=(dv.nudityAlerts||[]).slice().reverse();
 if(list.length){card.append(h('div',{style:'margin-top:10px;font-weight:500'},'Alerts ('+list.length+')'));
  for(const x of list.slice(0,50))card.append(h('div',{class:'act'},'A photo that may show nudity'+(x.folder?' in '+x.folder:'')+' · '+ago(x.at)))}
 else if(c.nudityAlerts)card.append(h('div',{class:'mute small',style:'margin-top:8px'},'No alerts.'));
 m.append(card)}
function renderMsgAlerts(m,dv){
 const c=dv.config,groups=state.messageWordGroups||{};
 if(!Array.isArray(c.messageGroups))c.messageGroups=Object.keys(groups);
 const save=async function(msg){try{await saveConfigFor(dv,msg)}catch(e){snack(e.message,1)}render()};
 const card=h('div',{class:'card'},h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Message alerts'),
  h('div',{class:'mute small'},'You get an alert when worrying words show up in a chat on the phone, with the sentence they were in. It looks at chats in WhatsApp, Instagram, Snapchat, Messenger, Telegram, Signal, Discord, TikTok, Viber and text messages. Nothing else is sent: not the other messages, not other apps.')),
  sw(c.messageAlerts,function(on){c.messageAlerts=on;save(on?'Message alerts on. The phone tells the child that this is on.':'Message alerts off.')})));
 card.append(h('div',{class:'mute small',style:'margin-top:6px'},'Good to know: the child sees a notice on the phone that message alerts are on. It only sees messages that appear on the screen (a chat that is opened), not pictures or voice notes. Uses LockGuard\'s accessibility, which it keeps on by itself. Alerts reach you by notification if you set that up (Settings → Alerts).'));
 if(c.messageAlerts){
  card.append(h('div',{style:'margin-top:12px;font-weight:500'},'Look for'));
  for(const g of Object.keys(groups)){
   card.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',null,groups[g].label),h('div',{class:'mute small'},'For example: '+groups[g].words.slice(0,4).join(', '))),
    sw(c.messageGroups.includes(g),function(on){c.messageGroups=on?c.messageGroups.concat([g]):c.messageGroups.filter(function(x){return x!==g});save('Saved.')})))}
  const own=h('textarea',{rows:3,style:'width:100%;margin-top:8px',placeholder:'Your own words or phrases, separated by commas. For example: a name, a place, a word.'});own.value=(c.messageWords||[]).join(', ');
  card.append(h('div',{style:'margin-top:12px;font-weight:500'},'Your own words'),own,h('div',{style:'margin-top:8px'},btn('Save my words','tonal',function(){c.messageWords=own.value.split(/[,\n]/).map(function(x){return x.trim()}).filter(Boolean);save('Saved. The phone gets them at its next check-in.')})))}
 m.append(card);
 const list=dv.msgAlerts||[];
 const lc=h('div',{class:'card'},h('h2',null,'Found ('+list.length+')'));
 if(!list.length)lc.append(h('div',{class:'mute'},c.messageAlerts?'Nothing found yet.':'Message alerts are off.'));
 for(const a of list.slice().reverse())lc.append(h('div',{class:'act'},h('div',null,h('b',null,'"'+a.word+'"'),' in '+(CHAT_NAMES[a.app]||SEARCH_NAMES[a.app]||a.app)+(a.who?' ('+a.who+')':'')+' · '+ago(a.at)),h('div',{class:'mute small'},a.text)));
 if(list.length)lc.append(h('div',{style:'margin-top:8px'},btn('Clear the list','outline',async function(){if(!confirm('Clear the list of found messages?'))return;await call('DELETE','/api/devices/'+dv.id+'/msg-alerts');load()})));
 m.append(lc)}
const SEARCH_NAMES={'com.android.chrome':'Chrome','org.mozilla.firefox':'Firefox','com.sec.android.app.sbrowser':'Samsung Internet','com.brave.browser':'Brave','com.microsoft.emmx':'Edge','com.google.android.youtube':'YouTube','com.google.android.googlequicksearchbox':'Google','com.familymdm.browser':'our Browser','com.pinterest':'Pinterest'};
const CHAT_NAMES={'com.whatsapp':'WhatsApp','com.whatsapp.w4b':'WhatsApp Business','org.telegram.messenger':'Telegram','com.instagram.android':'Instagram','com.facebook.orca':'Messenger','com.snapchat.android':'Snapchat','org.thoughtcrime.securesms':'Signal','com.discord':'Discord','com.zhiliaoapp.musically':'TikTok','com.google.android.apps.messaging':'Messages','com.samsung.android.messaging':'Samsung Messages','com.viber.voip':'Viber',texts:'a text message'};

function renderScreenshots(m,dv){
 const i=dv.info||{};
 const card=h('div',{class:'card'},h('h2',null,'See the phone\'s screen'),
  h('div',{class:'mute'},'Takes one picture of whatever is on the phone\'s screen right now and shows it here. The phone shows nothing. Pictures are kept for 7 days (the last 30 when the phone is on the Raspberry Pi, the last 10 on the backup).'));
 if(i.canScreenshot===false)card.append(h('div',{class:'mute small',style:'margin-top:6px;color:var(--warn)'},'This phone\'s Android is too old for this (it needs Android 11 or later).'));
 card.append(h('div',{style:'margin-top:10px'},btn('Take a screenshot now','',async function(){
  const lastId=function(x){const sh=(x&&x.shots)||[];return sh.length?sh[sh.length-1].id:''};const before=lastId(dv);
  await call('POST','/api/devices/'+dv.id+'/command',{type:'screenshot',args:{}});snack('Asked the phone. This page checks for the picture by itself: seconds on the Raspberry Pi, up to a couple of minutes on the backup.');
  for(let k=0;k<45;k++){await new Promise(function(r){setTimeout(r,k<15?2000:4000)});if(openId!==dv.id)return;await load();const now2=devices.find(function(x){return x.id===dv.id});if(lastId(now2)!==before){snack('The screenshot arrived.');return}}})));
 const last=(dv.results||[]).slice().reverse().find(function(r){return r.type==='screenshot'});
 if(last&&!last.ok)card.append(h('div',{class:'mute small',style:'margin-top:8px;color:var(--error)'},'Last try did not work: '+last.msg));
 card.append(h('div',{class:'mute small',style:'margin-top:8px'},'Uses LockGuard\'s accessibility, which it keeps on by itself. Some apps (banking, some video apps) block screenshots; then the picture is black.'));
 m.append(card);
 renderAutoShots(m,dv);
 const shots=(dv.shots||[]).slice().reverse();
 const g=h('div',{class:'card'},h('h2',null,'Pictures ('+shots.length+')'));
 if(!shots.length)g.append(h('div',{class:'mute'},'None yet.'));
 const grid=h('div',{style:'display:flex;flex-wrap:wrap;gap:12px;margin-top:8px'});
 for(const s of shots){const src='/api/devices/'+dv.id+'/shots/'+s.id;
  grid.append(h('a',{href:src,target:'_blank',rel:'noopener',style:'display:block;width:160px;text-decoration:none;color:inherit'},h('img',{src:src,alt:'Screenshot',loading:'lazy',style:'width:160px;border-radius:10px;border:1px solid var(--outline);display:block'}),
   h('div',{class:'mute small'},ago(s.at)+(s.app?' · '+(CHAT_NAMES[s.app]||s.app):''))))}
 g.append(grid);m.append(g)}

/** Automatic screenshots and the live view (both Raspberry Pi only). */
function renderAutoShots(m,dv){
 const c=dv.config;
 const card=h('div',{class:'card'},h('h2',null,'Automatic screenshots'),h('div',{class:'mute'},'A picture of the screen at a random moment, about as often as you choose, only while the screen is on. The phone shows nothing. Works while the phone is on the Raspberry Pi (not on the Cloudflare backup). A screen that may show nudity is never sent.'));
 const sel=h('select',{style:'margin-top:8px'});
 for(const [v,l] of [[0,'Off'],[15,'About every 15 minutes'],[30,'About every 30 minutes'],[60,'About every hour'],[120,'About every 2 hours']])sel.append(new Option(l,String(v)));
 sel.value=String(c.autoShotEvery||0);
 sel.onchange=async function(){c.autoShotEvery=Number(sel.value);try{await saveConfigFor(dv,c.autoShotEvery?'Automatic screenshots are on.':'Automatic screenshots are off.')}catch(e){snack(e.message,1)}render()};
 card.append(sel);m.append(card);
 const lc=h('div',{class:'card'},h('h2',null,'Watch the screen live'),h('div',{class:'mute'},'As many pictures a second as the phone can take (Android allows a few a second at most), for one minute. The phone shows nothing. Raspberry Pi only; nothing is saved.'));
 const view=h('div',{style:'margin-top:10px'});
 lc.append(h('div',{style:'margin-top:10px'},btn('Watch live for 1 minute','',async function(){
  try{await call('POST','/api/devices/'+dv.id+'/command',{type:'live',args:{seconds:60}})}catch(e){snack(e.message,1);return}
  view.textContent='';const img=h('img',{alt:'Live screen',title:'Click for a bigger picture',style:'max-width:360px;width:100%;border-radius:12px;border:1px solid var(--outline);display:none;cursor:zoom-in'});const note=h('div',{class:'mute small'},'Waiting for the phone… (click the picture to make it bigger)');view.append(note,img);
  // Click: the picture fills the window (click again, or Esc, to go back).
  const smallLive=img.getAttribute('style');let liveBig=false;
  const setLiveBig=function(on){liveBig=on;img.setAttribute('style',on?'position:fixed;inset:0;z-index:9999;width:100vw;height:100vh;object-fit:contain;background:#000;cursor:zoom-out':smallLive.replace('display:none','display:block'))};
  img.onclick=function(){setLiveBig(!liveBig)};document.addEventListener('keydown',function(e){if(e.key==='Escape'&&liveBig)setLiveBig(false)});
  const end=Date.now()+75000;let seen=0,frames=0,since=Date.now();
  remoteOn=true; // the page's own refresh must not redraw this away
  try{
  while(Date.now()<end&&document.body.contains(img)){
   // Asks for the next picture right away; the Pi answers the moment the phone sends one.
   try{const r=await call('GET','/api/devices/'+dv.id+'/live?after='+seen);if(r.jpeg&&r.at!==seen){seen=r.at;frames++;img.src='data:image/jpeg;base64,'+r.jpeg;img.style.display='block';
     const fps=frames/Math.max(1,(Date.now()-since)/1000);note.textContent='● Live · '+(fps>=1?fps.toFixed(1)+' pictures a second':'about one picture every '+(1/fps).toFixed(1)+' s')+(r.app?' · '+r.app:'')}
    else await new Promise(function(res){setTimeout(res,200)})}catch(e){note.textContent=e.message;break}}
  }finally{remoteOn=false}
  note.textContent=seen?'Live view ended. Press the button again for another minute.':'No picture came. The phone may be on the Cloudflare backup or asleep.'})),view);
 m.append(lc)}

/* ---------- downloads (Raspberry Pi only: Cloudflare's free plan has a traffic limit) ---------- */
function renderDownloads(m){
 const card=h('div',{class:'card',id:'downloads'},h('h2',null,'Downloads'));
 m.append(card);
 const s=state.server||{};
 if(s.runtime!=='pi'&&s.primary){
  card.append(h('div',{class:'mute'},'The phone app and the installers download from the Raspberry Pi dashboard only, so Cloudflare\'s free plan never runs over its limit.'),
   h('div',{class:'row',style:'margin-top:10px'},h('a',{class:'btn tonal',href:s.primary+'/#codes',style:'text-decoration:none'},'Open the Raspberry Pi dashboard')));
  return}
 card.append(h('div',{class:'mute'},'Always the newest version, straight to this browser\'s Downloads folder.'));
 const item=function(key,title,about){return h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},title),h('div',{class:'mute small'},about)),
  h('a',{class:'btn',href:'/api/downloads/'+key,download:'',style:'text-decoration:none;white-space:nowrap'},'Download'))};
 card.append(
  item('phone-app','Phone app (LockGuard)','The app for Android phones and tablets'+(latest&&latest.versionCode?', build '+latest.versionCode:'')+'. Install it on a phone to set it up by hand or to put it back.'),
  item('windows-setup','Windows phone-setup installer (FamilyMdmSetup.exe)','Sets a phone up over a USB cable from a Windows PC: make an enrollment code here first (it will not start without one, and it types the code into the phone for you), then run it with the phone plugged in and USB debugging on. Windows may warn that it is not signed: More info, then Run anyway.'),
  item('lockguard-windows','LockGuard for Windows','The filter for Windows computers. Run it on the computer you want filtered.'));
}

/* ---------- remote control (Raspberry Pi only) ---------- */
let remoteOn=false;
function renderRemote(m,dv){
 const card=h('div',{class:'card'},h('h2',null,'Remote control'),
  h('div',{class:'mute'},'See the phone\'s screen here and use it: tap, hold, swipe, type, Back, Home. Nothing has to be accepted on the phone and it cannot be switched off there. While you are in control the phone\'s own blocks step aside (closed apps, Settings kept closed), so you can open anything, for example Settings → Accessibility. While you are in control the phone keeps its "Remote control is on" notification, and shows no pop-up. It ends when you press Stop or leave this page.'));
 m.append(card);
 const s=state.server||{};
 if(s.runtime!=='pi'&&s.primary){card.append(h('div',{class:'mute small',style:'margin-top:8px;color:var(--warn)'},'Remote control works on the Raspberry Pi dashboard (Cloudflare cannot carry a live screen).'),h('div',{class:'row',style:'margin-top:8px'},h('a',{class:'btn tonal',href:s.primary,style:'text-decoration:none'},'Open the Raspberry Pi dashboard')));return}
 if((dv.info||{}).canScreenshot===false){card.append(h('div',{class:'mute small',style:'margin-top:8px;color:var(--warn)'},'This phone\'s Android is too old for this (it needs Android 11 or later).'));return}
 const area=h('div',{style:'margin-top:10px'});
 // The child's screen black while you control it (Android 14 and newer): they see nothing and their touches do nothing.
 let blackWanted=false;try{blackWanted=localStorage.getItem('rcBlackout')==='1'}catch(e){}
 const blackSw=simpleSwitch('Black out the phone\'s screen while I control it','The phone shows only black and does not react to their touches; you still see and use everything here. Flip it any time, also while you are in control; their screen always comes back when you stop. Needs Android 14 or newer.',blackWanted,function(on){blackWanted=on;try{localStorage.setItem('rcBlackout',on?'1':'0')}catch(e){}if(running&&setBlackLive)setBlackLive(on)});
 // During a session the switch works at once too (and stays in step with the button below the picture).
 let setBlackLive=null;
 card.append(blackSw,h('div',{class:'row',style:'margin-top:10px'},btn('Take control','',function(){start()})),area);
 const last=(dv.results||[]).slice().reverse().find(function(r){return r.type==='control'});
 if(last&&!last.ok)card.append(h('div',{class:'mute small',style:'margin-top:8px;color:var(--error)'},'Last try did not work: '+last.msg));
 let running=false;
 async function send(list){try{await call('POST','/api/devices/'+dv.id+'/control',{actions:list})}catch(e){snack(e.message,1)}}
 async function start(){
  if(running)return;
  remoteOn=true; // before asking: a page refresh landing meanwhile would redraw this card away and end the session
  try{await call('POST','/api/devices/'+dv.id+'/command',{type:'control',args:{blackout:blackWanted}})}catch(e){remoteOn=false;snack(e.message,1);return}
  running=true;area.textContent='';
  // A clear state line at the top: Starting / Running / Stopped.
  const badge=h('div',{style:'font-weight:600;font-size:1.05em;margin-bottom:4px'},'◌ Starting…');
  const setBadge=function(text,color){badge.textContent=text;badge.style.color=color||''};
  const status=h('div',{class:'mute small'},'Waiting for the phone… (it gets the request within seconds when it is on the Pi)');
  const keyBtn=function(label,k){return btn(label,'outline',function(){send([{t:'key',k:k}])})};
  let blackNow=blackWanted;
  const blackBtn=btn(blackNow?'Show their screen again':'Black out their screen','outline',function(){setBlackLive(!blackNow)});
  const swInput=blackSw.querySelector('input');
  setBlackLive=function(on){blackNow=on;blackBtn.textContent=on?'Show their screen again':'Black out their screen';if(swInput)swInput.checked=on;
   setBadge(on?'◌ Blacking out their screen…':'◌ Showing their screen again…','var(--warn)');send([{t:'blackout',on:on}])};
  const keys=h('div',{class:'row',style:'flex-wrap:wrap;gap:6px;margin:8px 0'},blackBtn,keyBtn('◀ Back','back'),keyBtn('● Home','home'),keyBtn('▢ Recents','recents'),keyBtn('Notifications','notifications'),keyBtn('Quick settings','quicksettings'),keyBtn('Wake screen','wake'),keyBtn('Lock','lock'),keyBtn('Power menu','power'),
   btn('Stop','',function(){stop('Remote control stopped.')}));
  const openBtn=function(label,p){return btn(label,'outline',function(){send([{t:'open',p:p}])})};
  const pkg=h('input',{placeholder:'or an app\'s package name, e.g. com.android.chrome',style:'flex:1;min-width:180px'});
  const opens=h('div',{class:'row',style:'flex-wrap:wrap;gap:6px;margin-bottom:8px'},h('span',{class:'mute small'},'Open:'),openBtn('Settings','settings'),openBtn('Accessibility','accessibility'),openBtn('All apps','apps'),openBtn('Wi-Fi','wifi'),pkg,
   btn('Open','outline',function(){const p=pkg.value.trim();if(!p)return;send([{t:'open',p:p}])}));
  const wrap=h('div',{style:'position:relative;display:inline-block;max-width:100%;touch-action:none;user-select:none'});
  const img=h('img',{alt:'The phone\'s screen',draggable:'false',style:'display:block;max-width:min(420px,100%);max-height:78vh;border-radius:14px;border:1px solid var(--outline);cursor:pointer;background:#000;min-width:200px;min-height:360px'});
  const dot=h('div',{style:'position:absolute;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;background:rgba(80,140,255,.55);border:2px solid #fff;pointer-events:none;display:none'});
  wrap.append(img,dot);
  // Bigger: the picture fills the whole window (and the whole screen where the browser allows it). Taps and swipes work the
  // same; Back, Home, Recents and "Smaller" float on top.
  const bigBar=h('div',{style:'position:absolute;top:10px;left:50%;transform:translateX(-50%);display:none;gap:6px;z-index:2;background:rgba(0,0,0,.55);padding:6px;border-radius:12px'});
  const barBtn=function(label,fn){const b=h('button',{type:'button',class:'btn tonal',style:'padding:6px 12px'},label);b.onpointerdown=function(e){e.stopPropagation()};b.onpointerup=function(e){e.stopPropagation()};b.onclick=function(e){e.stopPropagation();fn()};return b};
  bigBar.append(barBtn('◀ Back',function(){send([{t:'key',k:'back'}])}),barBtn('● Home',function(){send([{t:'key',k:'home'}])}),barBtn('▢ Recents',function(){send([{t:'key',k:'recents'}])}),barBtn('✕ Smaller',function(){setBig(false)}));
  wrap.append(bigBar);
  let big=false;const smallImgStyle=img.getAttribute('style'),smallWrapStyle=wrap.getAttribute('style');
  function setBig(on){big=on;bigBtn.textContent=on?'✕ Smaller screen':'⛶ Bigger screen';bigBar.style.display=on?'flex':'none';
   if(on){wrap.setAttribute('style',smallWrapStyle+';position:fixed;inset:0;z-index:9999;background:#000;display:flex;align-items:center;justify-content:center;max-width:none');
    img.setAttribute('style','display:block;height:100vh;width:auto;max-width:100vw;object-fit:contain;cursor:pointer;background:#000');
    try{if(wrap.requestFullscreen&&!document.fullscreenElement)wrap.requestFullscreen().catch(function(){})}catch(e){}}
   else{wrap.setAttribute('style',smallWrapStyle);img.setAttribute('style',smallImgStyle);try{if(document.fullscreenElement)document.exitFullscreen()}catch(e){}}}
  document.addEventListener('fullscreenchange',function(){if(!document.fullscreenElement&&big)setBig(false)});
  document.addEventListener('keydown',function(e){if(e.key==='Escape'&&big)setBig(false)});
  const bigBtn=btn('⛶ Bigger screen','outline',function(){setBig(!big)});
  keys.prepend(bigBtn);
  const txt=h('input',{placeholder:'Type here, then Send (goes into the box the cursor is in on the phone)',style:'flex:1;min-width:200px'});
  const typing=h('div',{class:'row',style:'flex-wrap:wrap;gap:6px;margin-top:8px'},txt,
   btn('Send','outline',function(){sendText(false)}),btn('Send + Enter','outline',function(){sendText(true)}),btn('⌫','outline',function(){send([{t:'backspace'}])}),btn('Enter','outline',function(){send([{t:'enter'}])}));
  function sendText(enter){const v=txt.value;if(!v&&!enter)return;const l=[];if(v)l.push({t:'text',s:v});if(enter)l.push({t:'enter'});txt.value='';send(l)}
  txt.onkeydown=function(e){if(e.key==='Enter'){e.preventDefault();sendText(true)}};
  // Block the screen being shown, or its whole app, right from here (the phone's own blocks step aside while you are in control, so it takes effect when you stop).
  let curScreen='',curApp='',curLabel='';
  const scrText=h('span',{class:'mute small',style:'flex:1;min-width:160px'},'');
  const blockRow=h('div',{class:'row',style:'flex-wrap:wrap;gap:6px;margin-bottom:8px;align-items:center'},scrText,
   btn('Block this screen','danger',async function(){
    if(!curScreen){snack('There is no screen to block here: open the screen first (one with words at its top).',1);return}
    if(/launcher|systemui/i.test(curApp)){snack('That is the home screen (or the phone\'s own bar): blocking it would make the phone unusable.',1);return}
    const words=curScreen.split('\u001f').slice(1).join(' › ');
    if(!confirm('Block this screen on the phone?\n\n'+(curLabel||curApp)+': '+words+'\n\nEvery time it opens it closes at once; the rest of the app keeps working. It starts when you stop controlling. Remove it any time under Apps → Blocked screens.'))return;
    const list=(dv.config.blockedScreens||[]).slice();if(list.indexOf(curScreen)<0)list.push(curScreen);dv.config.blockedScreens=list;
    try{await saveConfigFor(dv,'Screen blocked: '+words+'. It closes on the phone once you stop controlling.')}catch(e){snack(e.message,1)}}),
   btn('Block the whole app','outline',async function(){
    if(!curApp||curApp===SELF_PACKAGE||/launcher|systemui/i.test(curApp)){snack('No app to block here (the home screen and the phone\'s own bar cannot be blocked).',1);return}
    if(!confirm('Block '+(curLabel||curApp)+' on the phone? It disappears from the phone until you allow it again.'))return;
    dv.config.apps=dv.config.apps||{};dv.config.apps[curApp]={mode:'block',label:curLabel||curApp};
    try{await saveConfigFor(dv,(curLabel||curApp)+' blocked. It goes when you stop controlling.')}catch(e){snack(e.message,1)};showRules(true)}));
  // More from here: pick one part (a button, a tab), the app's time or "locked", the website a browser shows.
  let pickMode=false,curHost='',pickData=null,pickAt=0,pickAsked=0;
  const pickBtn=btn('Pick a part to block','outline',function(){pickMode=!pickMode;pickBtn.textContent=pickMode?'Cancel picking':'Pick a part to block';pickBox.textContent='';if(pickMode)pickBox.append(h('div',{class:'mute small'},'Now tap (or click) the button, tab or feed on the picture. It is not tapped on the phone: the phone says what is there.'))});
  const appOf=function(){if(!curApp||curApp===SELF_PACKAGE||/launcher|systemui/i.test(curApp)){snack('Open the app on the phone first (the home screen cannot be changed).',1);return null}return curApp};
  const limSel=h('select');limSel.append(new Option('Time limit for this app…',''));for(const o of [[15,'15 min a day'],[30,'30 min a day'],[60,'1 hour a day'],[120,'2 hours a day'],[0,'No limit']])limSel.append(new Option(o[1],String(o[0])));
  limSel.onchange=async function(){const p=appOf();const v=limSel.value;limSel.value='';if(!p||v==='')return;const st=dv.config.screenTime=dv.config.screenTime||{};st.appLimits=st.appLimits||{};
   if(v==='0')delete st.appLimits[p];else st.appLimits[p]=parseInt(v,10);try{await saveConfigFor(dv,(curLabel||p)+(v==='0'?': no time limit.':': '+fmtMin(parseInt(v,10))+' a day.'))}catch(e){snack(e.message,1)}};
  const brokenBtn=btn('Lock the whole app','outline',async function(){const p=appOf();if(!p)return;if(!confirm('The WHOLE app '+(curLabel||p)+' will look broken (not just this screen): every time it opens it shows "keeps stopping" and closes. It starts when you stop controlling. To block only one screen or part, use Block this screen or Pick a part instead. Undo it here, or under Apps.'))return;
   dv.config.apps=dv.config.apps||{};dv.config.apps[p]={mode:'broken',label:curLabel||p};try{await saveConfigFor(dv,(curLabel||p)+' is locked now.')}catch(e){snack(e.message,1)};showRules(true)});
  const siteRow=h('div',{class:'row',style:'flex-wrap:wrap;gap:6px;margin-bottom:8px;align-items:center;display:none'});
  const siteText=h('span',{class:'mute small',style:'flex:1;min-width:140px'});
  siteRow.append(siteText,btn('Block this website','danger',async function(){if(!curHost)return;if(!confirm('Block '+curHost+' on the whole phone (every browser and app)?'))return;
    const l=(dv.config.dnsBlocklist||[]).slice();if(l.indexOf(curHost)<0)l.push(curHost);dv.config.dnsBlocklist=l;try{await saveConfigFor(dv,curHost+' is blocked on the phone.')}catch(e){snack(e.message,1)}}),
   btn('Only in this browser','outline',async function(){if(!curHost||!curApp)return;const m2=Object.assign({},dv.config.appSiteBlocks||{});const l=(m2[curApp]||[]).slice();if(l.indexOf(curHost)<0)l.push(curHost);m2[curApp]=l;dv.config.appSiteBlocks=m2;
    try{await saveConfigFor(dv,curHost+' is blocked in '+(curLabel||curApp)+'.')}catch(e){snack(e.message,1)}}));
  const moreRow=h('div',{class:'row',style:'flex-wrap:wrap;gap:6px;margin-bottom:8px'},pickBtn,brokenBtn,limSel);
  // What is already set for the app on the screen, each with Undo (the phone's own blocks step aside while you are in control,
  // so a blocked or "broken" app can be opened here and its rule taken back).
  const ruleRow=h('div',{style:'margin-bottom:8px'});let ruleSig='';
  function showRules(force){
   const c=dv.config||{},p=curApp,out=[];
   if(p&&p!==SELF_PACKAGE&&!/launcher/i.test(p)){
    const a=(c.apps||{})[p];
    if(a&&(a.mode==='block'||a.mode==='broken'))out.push([(curLabel||a.label||p)+(a.mode==='broken'?' is locked (the whole app)':' is blocked (the whole app)'),function(){dv.config.apps[p]={mode:'allow',label:a.label||curLabel||p};return (curLabel||p)+' works normally again.'}]);
    for(const s of (c.blockedScreens||[]))if(s.split('\u001f')[0]===p)out.push(['Blocked screen: '+s.split('\u001f').slice(1).join(' › '),function(){dv.config.blockedScreens=(dv.config.blockedScreens||[]).filter(function(x){return x!==s});return 'That screen opens again.'}]);
    for(const b of (c.blockedParts||[]))if(b.pkg===p)out.push([(b.mode==='close'?'Closes the app: "':'Covered: "')+(b.label||b.desc||b.text||'a part')+'"',function(){dv.config.blockedParts=(dv.config.blockedParts||[]).filter(function(x){return x!==b});return '"'+(b.label||'That part')+'" is back.'}]);
   }
   const sig=p+'|'+out.map(function(o){return o[0]}).join('|');if(!force&&sig===ruleSig)return;ruleSig=sig;
   ruleRow.textContent='';if(!out.length)return;
   ruleRow.append(h('div',{class:'mute small',style:'margin-bottom:4px'},'Already set for this app:'));
   for(const o of out)ruleRow.append(h('div',{class:'row',style:'gap:6px;align-items:center;margin-bottom:4px'},h('span',{style:'flex:1'},o[0]),
    btn('Undo','tonal',async function(){const msg=o[1]();try{await saveConfigFor(dv,msg)}catch(e){snack(e.message,1)}showRules(true)})));
  }
  const pickBox=h('div',{style:'margin-bottom:8px'});
  const outline=h('div',{style:'position:absolute;border:3px solid #ff3b30;background:rgba(255,59,48,.18);border-radius:6px;pointer-events:none;display:none'});
  wrap.append(outline);
  const showPick=function(){pickBox.textContent='';outline.style.display='none';if(!pickData)return;
   const parts=pickData.parts||[];if(!parts.length){pickBox.append(h('div',{class:'mute small'},'Nothing there can be told apart. Try a nearby spot, or block the whole screen or app.'));return}
   const p=parts[pickAt],r=img.getBoundingClientRect(),wr=wrap.getBoundingClientRect();
   outline.style.left=(r.left-wr.left+p.l*r.width)+'px';outline.style.top=(r.top-wr.top+p.t*r.height)+'px';outline.style.width=Math.max(4,(p.r-p.l)*r.width)+'px';outline.style.height=Math.max(4,(p.b-p.t)*r.height)+'px';outline.style.display='block';
   const what=p.desc||p.text||(p.viewId?p.viewId.split('/').pop():'')||'this part';
   const save=async function(mode){const list=(dv.config.blockedParts||[]).slice();list.push({pkg:pickData.pkg,viewId:p.viewId,desc:p.desc,text:p.text,cls:p.cls,mode:mode,label:what,at:Date.now()});dv.config.blockedParts=list;
    pickData=null;showPick();try{await saveConfigFor(dv,'"'+what+'" in '+(curLabel||pickData&&pickData.pkg||'the app')+(mode==='close'?' closes the app when it shows.':' is covered.')+' It starts when you stop controlling.')}catch(e){snack(e.message,1)}};
   pickBox.append(h('div',{style:'font-weight:500'},'Block this part? "'+what+'"'),h('div',{class:'mute small'},'The red box on the picture. Smaller or Bigger picks the part inside or around it.'),
    h('div',{class:'row',style:'flex-wrap:wrap;gap:6px;margin-top:6px'},btn('Smaller','outline',function(){if(pickAt>0){pickAt--;showPick()}}),btn('Bigger','outline',function(){if(pickAt<parts.length-1){pickAt++;showPick()}}),
     btn('Cover it','danger',function(){save('cover')}),btn('Close the app when it shows','outline',function(){save('close')}),btn('Cancel','outline',function(){pickData=null;showPick()})))};
  img.style.webkitTouchCallout='none';wrap.oncontextmenu=function(e){e.preventDefault()};
  area.append(badge,status,keys,opens,blockRow,moreRow,ruleRow,siteRow,pickBox,wrap,typing,h('div',{class:'mute small',style:'margin-top:6px'},'Tap or click = tap. Hold a moment = long press. Drag your finger or the mouse = swipe (scroll). Mouse wheel = scroll. In a password box the text replaces what is there.'));
  const pos=function(e){const r=img.getBoundingClientRect(),w=wrap.getBoundingClientRect();return{x:Math.min(1,Math.max(0,(e.clientX-r.left)/r.width)),y:Math.min(1,Math.max(0,(e.clientY-r.top)/r.height)),px:e.clientX-w.left,py:e.clientY-w.top}};
  const flash=function(p){dot.style.left=p.px+'px';dot.style.top=p.py+'px';dot.style.display='block';setTimeout(function(){dot.style.display='none'},350)};
  let down=null;
  wrap.onpointerdown=function(e){e.preventDefault();try{wrap.setPointerCapture(e.pointerId)}catch(x){}down={p:pos(e),at:Date.now()}};
  wrap.onpointerup=function(e){if(!down)return;const a=down.p,b=pos(e),ms=Date.now()-down.at;down=null;const r=img.getBoundingClientRect();
   const moved=Math.hypot(b.px-a.px,b.py-a.py)>Math.max(8,r.width*0.02);flash(b);
   if(pickMode&&!moved){pickMode=false;pickBtn.textContent='Pick a part to block';pickBox.textContent='';pickBox.append(h('div',{class:'mute small'},'Asking the phone what is there…'));pickAsked=1;send([{t:'pick',x:a.x,y:a.y}]);return}
   if(!moved)send([{t:ms>=500?'long':'tap',x:a.x,y:a.y}]);else send([{t:'swipe',x:a.x,y:a.y,x2:b.x,y2:b.y,ms:Math.min(3000,Math.max(120,ms))}])};
  wrap.onpointercancel=function(){down=null};
  let wheelAt=0;
  wrap.onwheel=function(e){e.preventDefault();const now=Date.now();if(now-wheelAt<350)return;wheelAt=now;const p=pos(e);const dy=e.deltaY>0?-0.3:0.3;
   send([{t:'swipe',x:p.x,y:Math.min(0.9,Math.max(0.1,p.y)),x2:p.x,y2:Math.min(0.95,Math.max(0.05,p.y+dy)),ms:250}])};
  let lastAt=0,missing=0,resumedAt=0;
  function stop(msg){if(!running)return;if(big)setBig(false);running=false;remoteOn=false;call('POST','/api/devices/'+dv.id+'/control',{stop:true}).catch(function(){});status.textContent=msg;setBadge('■ Stopped','var(--error)');keys.remove();opens.remove();typing.remove();blockRow.remove();moreRow.remove();siteRow.remove();pickBox.remove()}
  while(running&&document.body.contains(img)){
   try{const r=await call('GET','/api/devices/'+dv.id+'/control?after='+lastAt);
    if(r.at){lastAt=r.at;missing=0;setBadge(r.blackout?'● Running · their screen is black':'● Running','var(--good, #1e8e3e)');
     if(r.jpeg){img.src='data:image/jpeg;base64,'+r.jpeg}
     status.textContent=(r.held?'The picture was held back (the screen may show nudity); taps still work. ':r.problem?'No picture ('+r.problem+'); taps still work. ':'')+(r.app?r.app+' · ':'')+new Date(r.at).toLocaleTimeString();
      curApp=r.app||'';curScreen=r.screen||'';curLabel=r.appLabel||'';showRules();
      curHost=r.host||'';siteRow.style.display=curHost?'':'none';siteText.textContent=curHost?'Website: '+curHost:'';
      if(r.pick&&pickAsked){pickAsked=0;pickData=r.pick;pickAt=0;showPick()}scrText.textContent=curScreen?'This screen: '+(curLabel||curApp)+' › '+curScreen.split('\u001f').slice(1).join(' › '):(curApp?'App: '+(curLabel||curApp):'')}
    else{missing++;
     // The phone dropped out mid-session (the Pi restarted, or the phone lost its connection a moment): ask it to carry on.
     if(lastAt&&missing>=4&&!r.phoneHere&&Date.now()-resumedAt>20000){resumedAt=Date.now();setBadge('◌ Reconnecting…','var(--warn)');call('POST','/api/devices/'+dv.id+'/command',{type:'control',args:{blackout:blackNow}}).catch(function(){})}
     if(missing>30&&!r.phoneHere){stop('The phone stopped answering. It may be asleep or on the Cloudflare backup. Press Take control to try again.');break}}
   }catch(e){status.textContent=e.message;await new Promise(function(res){setTimeout(res,1500)})}}
  if(running){running=false;remoteOn=false;call('POST','/api/devices/'+dv.id+'/control',{stop:true}).catch(function(){})}
 }
}
/* ---------- notifications on this phone or computer (Web Push) ---------- */
async function enablePush(){
 try{
  if(!('serviceWorker' in navigator)||!('PushManager' in window)||!('Notification' in window)){snack('This browser cannot show notifications. On iPhone: Share → Add to Home Screen first, then open the dashboard from that icon.',1);return}
  const reg=await navigator.serviceWorker.register('/sw.js');await navigator.serviceWorker.ready;
  const perm=await Notification.requestPermission();
  if(perm!=='granted'){snack('Notifications were not allowed. Allow them for this site in the browser settings and try again.',1);return}
  const k=await call('GET','/api/push/key');let b=k.publicKey.replace(/-/g,'+').replace(/_/g,'/');while(b.length%4)b+='=';
  const key=Uint8Array.from(atob(b),function(ch){return ch.charCodeAt(0)});
  let sub=await reg.pushManager.getSubscription();
  if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key});
  await call('POST','/api/push/subscribe',{endpoint:sub.endpoint});
  snack('Notifications are on for this device. Press "Send a test" to try.');render()
 }catch(e){snack('Could not turn on notifications: '+(e.message||e),1)}}
async function disablePush(){
 try{const reg=await navigator.serviceWorker.getRegistration('/sw.js');const sub=reg&&await reg.pushManager.getSubscription();
  if(!sub){snack('This device was not getting notifications.');return}
  await call('POST','/api/push/unsubscribe',{endpoint:sub.endpoint});await sub.unsubscribe();snack('Notifications stopped on this device.');render()
 }catch(e){snack(e.message||String(e),1)}}

/* ---------- settings ---------- */
/** The only things left that aren't a specific phone's own: branding shown on every phone. */
function renderSettings(m){
 const logoCard=h('div',{class:'card'},h('h2',null,'Logo on the phones'),
  h('div',{class:'mute'},'Shown on the timed-lock screen and at the top of the agent app, on every phone. A square or wide PNG/JPG works; it is shrunk automatically.'));
 const prev=h('img',{src:'/api/logo?v='+(iconVer.__logo||0),alt:'',style:'max-height:80px;max-width:100%;margin-top:10px;border-radius:8px;display:block'});prev.onerror=function(){prev.replaceWith(h('div',{class:'mute small',style:'margin-top:10px'},'No logo set.'))};
 logoCard.append(prev,h('div',{class:'row',style:'margin-top:10px'},
  btn('Upload logo…','',async function(){const blob=await pickImage(256,false);if(!blob)return;await putImage('/api/logo',blob);iconVer.__logo=Date.now();snack('Logo saved. Phones pick it up '+pickup()+'.');render()}),
  btn('Remove logo','outline',async function(){await call('DELETE','/api/logo');iconVer.__logo=Date.now();snack('Logo removed.');render()})));
 m.append(logoCard);
 if(state.session.role==='admin'){if(!state.session.helper)renderTwoStep(m);renderAlerts(m)}
 if(!state.session.helper)renderHelpers(m);
 m.append(h('div',{class:'card'},h('h2',null,'Everything else moved'),
  h('div',{class:'mute'},'New-apps approval, Factory Reset Protection, Home screen mode, auto-update, Wi-Fi reporting, the master code, and every restriction switch are now each phone\'s own — open a phone and look for its Settings box.')));
}
/* ---------- clients (admin-only: each owns a slice of devices/browsers, created here) ---------- */
function renderClients(m){
 m.append(h('div',{class:'card'},h('h2',null,'Clients'),
  h('div',{class:'mute'},'Each client logs in on their own, sees only their own phones and browsers, and generates their own codes to enroll them. You (the administrator) still see everything, from every client, right here.')));
 // Sign-ups: people ask for their own portal on a page you can switch on; nothing exists until you approve it here.
 if(state&&state.session&&state.session.role==='admin'&&!state.session.helper){
  const su=h('div',{class:'card'},h('h2',null,'Sign-ups'));
  const suBody=h('div',{class:'mute'},'Loading…');su.append(suBody);m.append(su);
  const fill=function(r){
   suBody.textContent='';suBody.className='';
   suBody.append(simpleSwitch('Open the sign-up page','Anyone who has the link can ask for their own portal. Nothing is created until you approve it below. Switch it off when you are not expecting anyone.',r.open,async function(on){
    try{await call('PUT','/api/signups/settings',{open:on});snack(on?'The sign-up page is open.':'The sign-up page is closed.');render()}catch(e){snack(e.message,1)}}));
   if(r.open){
    const link=((state&&state.origin)||location.origin)+'/signup';
    const box=h('input',{type:'text',readonly:'readonly',value:link,class:'grow',style:'width:100%'});
    suBody.append(h('div',{class:'mute small',style:'margin-top:10px'},'Give people this address:'),h('div',{class:'row',style:'margin-top:6px'},box,btn('Copy','tonal',function(){try{navigator.clipboard.writeText(link);snack('Copied.')}catch(e){box.select&&box.select()}})))}
   suBody.append(h('div',{style:'font-weight:500;margin-top:14px'},'Waiting for you ('+r.pending.length+')'));
   if(!r.pending.length)suBody.append(h('div',{class:'mute small',style:'margin-top:4px'},'Nobody is waiting.'));
   for(const p of r.pending){
    suBody.append(h('div',{class:'app'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},p.name),
     h('div',{class:'mute small'},'Login name: '+p.id+(p.email?' · '+p.email:'')+' · '+ago(p.createdAt))),
     btn('Approve','',async function(){
      if(!confirm('Approve '+p.name+'? They get their own portal and can sign in with the password they chose. They only ever see their own phones.'))return;
      try{await call('POST','/api/signups/'+p.id+'/approve',{});snack(p.name+' can sign in now.');clients=await call('GET','/api/clients');render()}catch(e){snack(e.message,1)}}),
     btn('Deny','outline',async function(){
      if(!confirm('Deny the request from '+p.name+'?'))return;
      try{await call('DELETE','/api/signups/'+p.id);snack('Denied.');render()}catch(e){snack(e.message,1)}})))}};
  call('GET','/api/signups').then(fill).catch(function(e){suBody.textContent=e.message})}
 const addCard=h('div',{class:'card'},h('h2',null,'Add a client'));
 const loginName=h('input',{type:'text',placeholder:'Login name (3-32 letters/numbers/-/_, what they log in with)',style:'width:100%;margin-top:8px'});
 const name=h('input',{type:'text',placeholder:'Display name (optional, defaults to the login name)',style:'width:100%;margin-top:8px'});
 const password=h('input',{type:'password',placeholder:'Password (6+ characters) -- give this to them yourself',style:'width:100%;margin-top:8px'});
 addCard.append(loginName,name,password,h('div',{style:'margin-top:8px'},btn('Add client','tonal',async function(){
  try{
   await call('POST','/api/clients',{loginName:loginName.value.trim(),name:name.value.trim(),password:password.value});
   snack('Client added. Give them the login name and password to sign in.');
   loginName.value='';name.value='';password.value='';
   clients=await call('GET','/api/clients');render()
  }catch(e){snack(e.message,1)}})));
 m.append(addCard);

 const list=h('div',{class:'card'});
 if(!clients.length)list.append(h('div',{class:'mute'},'No clients yet.'));
 for(const c of clients){
  const n=devices.filter(function(d){return d.ownerId===c.id}).length+browsers.filter(function(d){return d.ownerId===c.id}).length;
  const have=new Set(c.perms||[]);
  const groups=(state&&state.permGroups)||[];
  const ctl=h('div',{class:'mute small',style:'margin-top:4px'},have.size>=groups.length?'May control everything':have.size?'May control: '+groups.filter(function(g){return have.has(g.key)}).map(function(g){return g.label}).join(', '):'May not control anything yet');
  list.append(h('div',{class:'app'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},c.name),
   h('div',{class:'mute small'},'Login: '+c.id+(c.email?' · '+c.email:'')+' · '+n+' device(s)'+(c.via==='signup'?' · signed up':'')),ctl,
   open['perm-'+c.id]?(function(){
    const box=h('div',{style:'margin-top:10px'});const boxes={};
    box.append(h('div',{class:'mute small'},'Tick what '+c.name+' may do on their own phones. The server refuses everything else, even if they try.'));
    for(const g of groups){
     const cb=h('input',{type:'checkbox'});cb.checked=have.has(g.key);boxes[g.key]=cb;
     box.append(h('label',{style:'display:flex;gap:10px;align-items:flex-start;margin:8px 0;cursor:pointer'},cb,h('span',null,h('span',{style:'font-weight:500'},g.label),h('div',{class:'mute small'},g.help))))}
    box.append(h('div',{class:'row',style:'margin-top:8px'},btn('Save','',async function(){
     try{await call('PUT','/api/clients/'+c.id+'/perms',{perms:groups.filter(function(g){return boxes[g.key].checked}).map(function(g){return g.key})});snack('Saved. It applies to '+c.name+' at once.');open['perm-'+c.id]=false;clients=await call('GET','/api/clients');render()}catch(e){snack(e.message,1)}}),
     btn('Cancel','outline',function(){open['perm-'+c.id]=false;render()})));
    return box})():null),
   btn('Controls','tonal',function(){open['perm-'+c.id]=!open['perm-'+c.id];render()}),
   btn('Delete','danger',async function(){
    if(!confirm('Delete client "'+c.name+'"? They can no longer log in. Their devices stay exactly as they are -- not deleted, not reassigned -- just invisible to every client until you hand them to a new or recreated account.'))return;
    await call('DELETE','/api/clients/'+c.id);clients=await call('GET','/api/clients');render()})))}
 m.append(list);
}
/** Everything that used to be shared by every phone, now that specific phone's own. */
/* ---------- Settings hub: Permissions / Network / Updates / Device (Settings Menu is phone-only) ---------- */
/** The restrictions in groups: [title, what it is about, keys]. A key in no group shows under "Rarely needed". */
const RESTRICTION_GROUPS=[
 ['Getting around LockGuard','Close all of these on any phone you want to stay protected.',['factoryResetDisabled','safeBootDisabled','debuggingDisabled','vpnConfigDisabled','privateDnsDisabled','dateTimeDisabled','networkResetDisabled','oemUnlockDisabled','addUserDisabled','addManagedProfileDisabled','addCloneProfileDisabled','addPrivateProfileDisabled']],
 ['Apps and accounts','What may be installed, removed or changed.',['installAppsDisabled','installUnknownSourcesDisabled','unknownSourcesGloballyDisabled','uninstallAppsDisabled','appsControlDisabled','defaultAppsDisabled','modifyAccountsDisabled','runInBackgroundDisabled','createWindowsDisabled']],
 ['Internet and connections','Wi-Fi, mobile data, hotspot, Bluetooth and cables.',['wifiConfigDisabled','wifiStateDisabled','addWifiConfigDisabled','wifiDirectDisabled','sharingAdminWifiDisabled','tetheringDisabled','wifiTetheringDisabled','mobileNetworksDisabled','dataRoamingDisabled','cellular2gDisabled','airplaneModeDisabled','bluetoothDisabled','configBluetoothDisabled','bluetoothSharingDisabled','nfcDisabled','changeNfcDisabled','usbFileTransferDisabled','physicalMediaDisabled']],
 ['Calls, camera and microphone','',['outgoingCallsDisabled','smsDisabled','simGloballyDisabled','cameraDisabled','cameraToggleDisabled','recordAudioDisabled','unmuteMicDisabled','micToggleDisabled','cellBroadcastsDisabled']],
 ['Screen, sound and lock','',['configCredentialsDisabled','biometricDisabled','screenTimeoutDisabled','brightnessDisabled','ambientDisplayDisabled','adjustVolumeDisabled','unmuteDeviceDisabled','wallpaperDisabled','setWallpaperDisabled','localeDisabled']],
 ['Privacy','',['locationConfigDisabled','shareLocationDisabled','autofillDisabled','contentCaptureDisabled','contentSuggestionsDisabled','assistContentDisabled','printingDisabled']]];
const RESTRICTION_WHY={factoryResetDisabled:'A reset would remove LockGuard and every rule.',safeBootDisabled:'Safe mode starts the phone without LockGuard.',debuggingDisabled:'Also stops a computer from installing or fixing anything on this phone.',vpnConfigDisabled:'Another VPN would take the place of the website filter.',privateDnsDisabled:'Private DNS can hide which sites are opened.',dateTimeDisabled:'Moving the clock would give more screen time.',addUserDisabled:'A second user would have none of these rules.',addPrivateProfileDisabled:'Apps in a private space are hidden from view.',installAppsDisabled:'Also stops updates from the Play Store.',modifyAccountsDisabled:'They cannot sign in to a new Google account either.',tetheringDisabled:'Stops sharing this phone\'s internet with other devices.',configCredentialsDisabled:'You set the screen lock from the dashboard.',smsDisabled:'Codes sent by text will not arrive.',simGloballyDisabled:'No calls, texts or mobile data at all.',recordAudioDisabled:'Voice messages and calls in apps stop working too.',runInBackgroundDisabled:'Messages may arrive late.',createWindowsDisabled:'Chat bubbles stop working.'};
const RESTRICTION_LEVELS=[['Light','Only the ways around LockGuard, developer options left open.',[]],['Medium','Also: no removing apps, no unknown apps, no new accounts, no hotspot.',['uninstallAppsDisabled','installUnknownSourcesDisabled','modifyAccountsDisabled','tetheringDisabled','defaultAppsDisabled']],
 ['Strict','Also: no new apps at all, no Wi-Fi or mobile network changes, no developer options, no files over USB.',['uninstallAppsDisabled','installUnknownSourcesDisabled','modifyAccountsDisabled','tetheringDisabled','defaultAppsDisabled','appsControlDisabled','installAppsDisabled','debuggingDisabled','wifiConfigDisabled','mobileNetworksDisabled','airplaneModeDisabled','usbFileTransferDisabled','physicalMediaDisabled','locationConfigDisabled']]];
let restrictionSearch='';
function renderPermissions(m,dv){
 const r=dv.config.restrictions,all=state.restrictions;
 const top=h('div',{class:'card'},h('h2',null,'Restrictions'),h('div',{class:'mute'},'Each switch saves immediately. The phone picks changes up '+pickup()+'.'));
 // A level switches its own list on and the rest of the levels' switches off; everything else on this page stays as it is.
 const base=RESTRICTION_GROUPS[0][2].filter(function(k){return k!=='debuggingDisabled'}),union=new Set(base);for(const l of RESTRICTION_LEVELS)for(const k of l[2])union.add(k);
 const lv=h('div',{class:'row',style:'margin-top:12px'});
 for(const l of RESTRICTION_LEVELS){const want=new Set(base.concat(l[2])),same=[...union].every(function(k){return !!r[k]===want.has(k)});
  lv.append(btn(l[0]+(same?' ✓':''),same?'':'tonal',async function(){
   const on=[...union].filter(function(k){return want.has(k)&&!r[k]}),off=[...union].filter(function(k){return !want.has(k)&&r[k]});
   if(!on.length&&!off.length){snack('Already set.');return}
   const names=function(a){return a.map(function(k){return '• '+all[k].label.split(' (')[0]}).join('\n')};
   if(!confirm(l[0]+': '+l[1]+'\n'+(on.length?'\nSwitches on:\n'+names(on)+'\n':'')+(off.length?'\nSwitches off:\n'+names(off):'')))return;
   for(const k of union)r[k]=want.has(k);await saveConfigFor(dv,l[0]+' is set.');render()}))}
 top.append(lv,h('div',{class:'mute small',style:'margin-top:8px'},'Ready-made levels. You see what changes before it is saved, and can undo it in Overview, Activity log, Settings history.'));
 const q=h('input',{type:'text',placeholder:'Search restrictions',value:restrictionSearch,style:'width:100%;margin-top:12px'});top.append(q);m.append(top);
 const box=h('div');m.append(box);
 const draw=function(){box.textContent='';const s=restrictionSearch.trim().toLowerCase(),used=new Set();let shown=0;
  const group=function(title,about,keys,shut){keys=keys.filter(function(k){return all[k]});for(const k of keys)used.add(k);
   const hit=keys.filter(function(k){return !s||(all[k].label+' '+(RESTRICTION_WHY[k]||'')).toLowerCase().indexOf(s)>=0});if(!hit.length)return;
   const on=keys.filter(function(k){return r[k]}).length;
   const card=h('div',{class:'card'},h('h2',null,title),h('div',{class:'mute'},(about?about+' ':'')+on+' of '+keys.length+' on.'));
   const into=shut&&!s?h('details',{class:'more'},h('summary',null,'Show')):card;if(into!==card)card.append(into);
   for(const k of hit)into.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',null,all[k].label),RESTRICTION_WHY[k]?h('div',{class:'mute small'},RESTRICTION_WHY[k]):null),
    sw(r[k],async function(v){r[k]=v;try{await saveConfigFor(dv,'Saved.')}catch(e){snack(e.message,1)}})));
   box.append(card);shown++};
  for(const g of RESTRICTION_GROUPS)group(g[0],g[1],g[2],false);
  group('Rarely needed','For phones with a second user or a work profile, and other odd cases.',Object.keys(all).filter(function(k){return !used.has(k)}),true);
  if(!shown)box.append(h('div',{class:'card'},h('div',{class:'mute'},'Nothing matches.')))};
 q.oninput=function(){restrictionSearch=q.value;draw()};draw();
}
function renderNetworkSection(m,dv){
 const wl=h('div',{class:'card'},h('h2',null,'Wi-Fi'));
 wl.append(kv('Now',dv.info.wifi?(dv.info.wifi.transport==='wifi'?(dv.info.wifi.ssid||'(name hidden: Location is off)'):dv.info.wifi.transport==='mobile'?'SIM card'+(dv.info.wifi.carrier?' — '+dv.info.wifi.carrier:''):'No connection'):'unknown'));
 for(const n of dv.wifiNetworks){const pw=h('span',{class:'mono'},n.password?'••••••••':'(open)');
  const show=h('button',{class:'btn outline',style:'padding:2px 10px;margin-left:8px'},'Show');show.onclick=function(){pw.textContent=n.password||'(open)'};
  wl.append(h('div',{class:'kv'},h('span',null,n.ssid),h('span',null,pw,n.password?show:null)))}
 wl.append(h('div',{class:'mute small',style:'margin-top:8px'},'Android does not let apps read saved Wi-Fi passwords, so networks you add here are remembered for you.'));
 wl.append(h('div',{style:'margin-top:8px'},btn('Add Wi-Fi network…','',async function(){
   const v=await ask('Add a Wi-Fi network',[{key:'ssid',label:'Network name',max:32},{key:'password',label:'Password (leave empty for an open network)',max:63}],'Add to phone');
   if(!v||!v.ssid)return;await call('POST','/api/devices/'+dv.id+'/command',{type:'addWifi',args:{ssid:v.ssid,password:v.password}});snack('Add Wi-Fi queued. The phone runs it '+pickupNext()+'.');load()})));
 m.append(wl);
}
/** LockGuard's own app store: what the person may find and install on the phone. */
const STORE_CATS=[['COMMUNICATION','Messaging'],['EDUCATION','Education'],['BOOKS_AND_REFERENCE','Books'],['PRODUCTIVITY','Productivity'],['TOOLS','Tools'],['MAPS_AND_NAVIGATION','Maps'],['TRAVEL_AND_LOCAL','Travel'],['WEATHER','Weather'],['FINANCE','Finance'],['BUSINESS','Business'],['HEALTH_AND_FITNESS','Health'],['MEDICAL','Medical'],['FOOD_AND_DRINK','Food'],['SHOPPING','Shopping'],['MUSIC_AND_AUDIO','Music'],['PHOTOGRAPHY','Photos'],['NEWS_AND_MAGAZINES','News'],['SPORTS','Sports'],['LIFESTYLE','Lifestyle'],['HOUSE_AND_HOME','Home'],['PARENTING','Parenting'],['AUTO_AND_VEHICLES','Cars'],['ART_AND_DESIGN','Art'],['BEAUTY','Beauty'],['EVENTS','Events'],['PERSONALIZATION','Personalization'],['LIBRARIES_AND_DEMO','Libraries'],['SOCIAL','Social media'],['ENTERTAINMENT','Entertainment'],['VIDEO_PLAYERS','Video'],['COMICS','Comics'],['DATING','Dating'],['GAME','Games']];
function renderAppStore(m,dv){
 const c=dv.config,st=Object.assign({on:true,mode:'all',cats:['DATING'],maxAge:13,allowApps:[],blockApps:[],ask:false},c.store||{});
 const save=async function(msg){c.store=st;try{await saveConfigFor(dv,msg)}catch(e){snack(e.message,1)}render()};
 const card=h('div',{class:'card'},h('h2',null,'App store'),
  h('div',{class:'mute'},'LockGuard\'s own store on the phone (Ask → App store, and Apps). They search Google Play and install apps with no Google account, only within these rules. Anything outside them can be asked for, and you decide here.'));
 card.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'App store on this phone'),h('div',{class:'mute'},'Off: the store is hidden on the phone.')),
  sw(st.on,function(on){st.on=on;save(on?'The app store is on.':'The app store is off on this phone.')})));
 {// Open it for a while: the store is off, and a plan turns it on for that long (the phone closes it again by itself).
  const plans=(c.plans||[]).filter(function(p){return p&&p.type==='setting'&&p.set&&p.set.storeOn});
  const openFor=async function(m){const d=new Date();const at=String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0');
   const ymd=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
   st.on=false;c.plans=(c.plans||[]).filter(function(p){return !(p&&p.type==='setting'&&p.set&&p.set.storeOn&&p.date)}).concat([{id:Math.random().toString(36).slice(2,10),on:true,type:'setting',date:ymd,at:at,seconds:Math.min(m,10080)*60,set:{storeOn:true},label:'Our App store open for '+fmtMin(m)}]);
   await save('The app store is open for '+fmtMin(m)+', then it closes by itself. Phones apply it '+pickup()+'.')};
  const row=h('div',{class:'row',style:'margin-top:6px;flex-wrap:wrap;gap:6px'});
  for(const o of [[60,'1 hour'],[180,'3 hours'],[1440,'1 day']])row.append(btn(o[1],'tonal',function(){return openFor(o[0])}));
  row.append(timeBtn('Other time…',openFor,10080));
  card.append(h('div',{style:'font-weight:500;margin-top:12px'},'Open it for a while'),h('div',{class:'mute small'},'The store stays off, then opens for this long and closes again by itself.'),row);
  for(const p of plans)card.append(h('div',{class:'row',style:'margin-top:6px;gap:8px;align-items:center'},h('div',{class:'grow small'},'Planned: '+(p.label||'store open')+(p.date?' (from '+p.at+' on '+p.date+')':p.days?' at '+p.at+', '+p.days.map(function(x){return ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][x]}).join(', '):'')),
   btn('Cancel','outline',function(){c.plans=(c.plans||[]).filter(function(x){return x!==p});return save('That store plan is cancelled.')})))}
 {// "What happens now": every way an app can get onto this phone, worked out from the settings as they are now.
  const ageName=({0:'any age',3:'Everyone',7:'Everyone',10:'Everyone 10+',12:'Teen',13:'Teen (13+)',16:'Mature',17:'Mature 17+',18:'Adults only'})[st.maxAge]||('age '+st.maxAge);
  const kinds=st.mode==='chosen'?'the kinds you ticked':'every kind except the ones you ticked';
  const store=!st.on?'Off: there is no store on the phone.'
   :(st.ask?'Every app: '+(st.anyHeld?'it installs, then stays hidden until you approve it.':'they ask, and it installs once you say yes.')
    :'Apps in '+kinds+': install and open straight away. Other apps: '+(st.anyHeld?'they install, then stay hidden until you approve them.':'they ask, and it installs once you say yes.'))
   +' Always hidden: apps rated above '+ageName+' and your Never list. Your Always list installs straight away.';
  const rows=[['From the App store on the phone',store],
   ['From a Play Store link you paste on this dashboard','Installs by itself. It waits for your OK unless you tick "Approve right away".'],
   ['From the Google Play Store app','Only while you or a code opens it. New apps installed then wait for your OK (not when your administrator code opened it).'],
   ['From an APK file','Needs an install code from you, or you install it from this dashboard.']];
  const box=h('div',{style:'margin-top:12px;padding:12px 14px;border-radius:12px;background:var(--surface-2,var(--surface-3))'},h('div',{style:'font-weight:600;margin-bottom:6px'},'What happens now, by how the app is installed'));
  for(const r of rows)box.append(h('div',{style:'margin-top:6px'},h('div',{style:'font-weight:500'},r[0]),h('div',{class:'mute small'},r[1])));
  card.append(box)}
 if(st.on){
  // Which kinds of app
  const modes=[['all','Every kind, except the ones ticked','Tick the kinds that need your OK first.'],['chosen','Only the kinds ticked','Everything else needs your OK first.']];
  const seg=h('div',{class:'row',style:'margin-top:10px;flex-wrap:wrap'});
  for(const md of modes)seg.append(btn(md[1],st.mode===md[0]?'':'outline',function(){if(st.mode===md[0])return;st.mode=md[0];st.cats=md[0]==='chosen'?['COMMUNICATION','EDUCATION','BOOKS_AND_REFERENCE','TOOLS','MAPS_AND_NAVIGATION','WEATHER']:['DATING'];save(md[0]==='chosen'?'Only the kinds you tick are open in the store.':'Every kind is open except the ones you tick.')}));
  card.append(h('div',{style:'font-weight:500;margin-top:14px'},'Which kinds of app'),seg,h('div',{class:'mute small',style:'margin-top:4px'},(modes.find(function(x){return x[0]===st.mode})||modes[0])[2]));
  const grid=h('div',{style:'display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:4px;margin-top:8px'});
  for(const cat of STORE_CATS){const on=st.cats.includes(cat[0]);
   const cb=h('input',{type:'checkbox'});cb.checked=on;
   cb.onchange=function(){st.cats=cb.checked?[...st.cats,cat[0]]:st.cats.filter(function(x){return x!==cat[0]});save(cat[1]+(st.mode==='chosen'?(cb.checked?' is open in the store.':' now needs your OK.'):(cb.checked?' now needs your OK.':' is open in the store.')))};
   grid.append(h('label',{style:'display:flex;gap:6px;align-items:center'},cb,cat[1]))}
  card.append(grid);
  // Age rating
  const ages=[[0,'No limit'],[3,'Everyone (3+)'],[10,'Everyone 10+'],[13,'Teen (13+)'],[17,'Mature 17+'],[18,'Adults 18+']];
  const sel=h('select',null);for(const a of ages){const o=new Option(a[1],a[0]);if(st.maxAge===a[0])o.selected=true;sel.append(o)}
  sel.onchange=function(){st.maxAge=+sel.value;save('Apps rated above '+sel.options[sel.selectedIndex].text+' are hidden in the store.')};
  card.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Highest age rating'),h('div',{class:'mute'},'Apps rated higher (for example Mature 17+ or adult apps) never show in the store at all, and can\'t be asked for.')),sel));
  card.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Ask me before every install'),h('div',{class:'mute'},'Even apps in the open kinds wait for your OK. Off: those install straight away.')),
   sw(st.ask,function(on){st.ask=on;save(on?'Every app from the store waits for your OK.':'Apps in the open kinds install straight away.')})));
  card.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Any app can be installed, then waits for my OK'),h('div',{class:'mute'},'They can search for any app (or paste a Play Store link in the store\'s search box) and install it straight away. It stays hidden until you approve it here. Off: apps outside the open kinds can only be asked for. The age rating limit and your Never list still apply.')),
   sw(st.anyHeld,function(on){st.anyHeld=on;save(on?'Any app can be installed; each one waits for your OK.':'Apps outside the open kinds can only be asked for.')})));
  card.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Show app pages'),h('div',{class:'mute'},'On: tapping an app opens its page (description, rating, downloads). Off: the store only lists each app\'s icon and name with Install, Update or Open.')),
   sw(st.details,function(on){st.details=on;save(on?'Apps in the store open their own page.':'The store only lists apps with Install, Update or Open.')})));
  // Always / never lists (by package name; requests add to "always")
  const list=function(key,title,help,removed){
   const l=st[key]||[],labelOf=function(p){const a=(dv.packages||[]).find(function(x){return x.p===p});return a?(a.l||p):p};
   const box=h('div',{class:'setting',style:'flex-wrap:wrap'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},title),h('div',{class:'mute small'},help)));
   const chips=h('div',{style:'flex:1 1 100%;display:flex;flex-wrap:wrap;gap:6px'});
   if(!l.length)chips.append(h('span',{class:'mute small'},'None yet.'));
   for(const p of l)chips.append(h('span',{class:'chip'},labelOf(p),h('button',{type:'button',class:'x',title:'Remove',onclick:function(){st[key]=l.filter(function(x){return x!==p});save(labelOf(p)+removed)}},'×')));
   const inp=h('input',{type:'text',placeholder:'App id, like com.whatsapp',style:'flex:1;min-width:180px'});
   box.append(chips,h('div',{class:'row',style:'flex:1 1 100%;margin-top:6px'},inp,btn('Add','tonal',function(){const v=(inp.value||'').trim();if(!/^[A-Za-z0-9_]+(\.[A-Za-z0-9_]+)+$/.test(v)){snack('Type the app id, like com.whatsapp (it is in the app\'s Play Store link after id=).',1);return}st[key]=[...new Set([...l,v])];save(v+' added.')})));
   return box};
  card.append(list('allowApps','Always allowed','These can be installed whatever the kinds and ask setting say. An app you approve from a request is added here.',' is no longer always allowed.'));
  card.append(list('blockApps','Never allowed','These show as "Not allowed" in the store and can\'t be asked for.',' can be found again.'));
 }
 m.append(card);
}
function renderUpdatesSection(m,dv){
 const c=dv.config,au=Object.assign({user:'all',userApps:[],never:[],auto:'off'},c.appUpdates||{});
 const save=async function(msg){c.appUpdates=au;try{await saveConfigFor(dv,msg)}catch(e){snack(e.message,1)}render()};
 const labelOf=function(p){const a=(dv.packages||[]).find(function(x){return x.p===p});return a?(a.l||p):p};
 const userApps=(dv.packages||[]).filter(function(x){return x.p!==SELF_PACKAGE&&!x.s}).sort(function(x,y){return (x.l||x.p).localeCompare(y.l||y.p)});
 // An editable list of apps: chips with × plus a picker.
 const appList=function(key,title,help,addLabel,addedMsg,removedMsg){
  const list=au[key]||[];
  const box=h('div',{class:'setting',style:'flex-wrap:wrap'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},title),h('div',{class:'mute small'},help)));
  const chips=h('div',{style:'flex:1 1 100%;display:flex;flex-wrap:wrap;gap:6px'});
  if(!list.length)chips.append(h('span',{class:'mute small'},'None yet.'));
  for(const p of list)chips.append(h('span',{class:'chip'},labelOf(p),h('button',{type:'button',class:'x',title:'Remove',onclick:function(){au[key]=list.filter(function(x){return x!==p});save(labelOf(p)+removedMsg)}},'×')));
  const pick=h('select',{style:'flex:1;min-width:180px'});pick.append(new Option('Choose an app…',''));
  for(const a of userApps.filter(function(x){return !list.includes(x.p)}))pick.append(new Option(a.l||a.p,a.p));
  box.append(chips,h('div',{class:'row',style:'flex:1 1 100%;margin-top:6px'},pick,btn(addLabel,'tonal',function(){if(!pick.value){snack('Choose an app first.',1);return}au[key]=[...list,pick.value];save(labelOf(pick.value)+addedMsg)})));
  return box};

 // 1. What the person may update themselves.
 const rules=h('div',{class:'card'},h('h2',null,'App updates: who may update'),
  h('div',{class:'mute'},'What this phone\'s user may update themselves on the Apps screen in LockGuard. You can always update any app from here, whatever is chosen.'));
 const modes=[['all','Every app','They can update any of their apps.'],['chosen','Only chosen apps','Only the apps you pick below show on their Apps screen.'],['off','Nothing','Updates are hidden on the phone; only you update, from here.']];
 const seg=h('div',{class:'row',style:'margin-top:8px;flex-wrap:wrap'});
 for(const md of modes)seg.append(btn(md[1],au.user===md[0]?'':'outline',function(){if(au.user===md[0])return;au.user=md[0];save(md[0]==='all'?'They can update every app now.':md[0]==='chosen'?'They can update only the apps you choose.':'Updates are hidden on the phone; you update from here.')}));
 rules.append(seg,h('div',{class:'mute small',style:'margin-top:6px'},(modes.find(function(x){return x[0]===au.user})||modes[0])[2]));
 if(au.user==='chosen')rules.append(appList('userApps','Apps they may update','Only these show on their Apps screen.','Let them update it',' can be updated on the phone now.',' is no longer updated on the phone.'));
 rules.append(appList('ask','Ask me first','They can\'t update these themselves: they show with an Ask button, and the request comes to you (or Abe, if he may approve). Overnight updates still include them.','Ask me first',' updates need your OK now.',' updates as the other apps do again.'));
 rules.append(appList('never','Never update','These stay on the version they have now: hidden from their list and skipped by overnight updates. You can still update one by hand below.','Keep it as it is',' stays on its current version.',' updates normally again.'));
 rules.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Update overnight by themselves'),
  h('div',{class:'mute'},'Between 1 and 5 AM, while the phone is charging and on Wi-Fi, every app with an update installs by itself (except the "Never update" ones). Nobody has to tap anything.')),
  sw(au.auto==='night',function(on){au.auto=on?'night':'off';save(on?'Apps update by themselves overnight.':'Overnight updates are off.')})));
 if(au.user!=='all')rules.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Show the other apps with an Ask button'),
  h('div',{class:'mute'},'On: apps they may not update still show on their Apps screen, grayed, with Ask. Tapping it says you restricted that update and sends you a request. Off: those apps are left out of their list.')),
  sw(au.others!=='hide',function(on){au.others=on?'ask':'hide';save(on?'The other apps show with an Ask button.':'The other apps are hidden from their list.')})));
 rules.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Abe approves safe update requests by himself'),
  h('div',{class:'mute'},'When they ask to update an app they may not update, Abe updates it straight away if it\'s safe: the same app they already have, getting a newer version, and not on your "Never update" list. Anything else comes to you. You see what Abe approved in the phone\'s log.')),
  sw(au.abeApproves===true,function(on){au.abeApproves=on;save(on?'Abe approves safe update requests by himself.':'Every update request comes to you.')})));
 m.append(rules);

 // 2. What is waiting on the phone (it checks by itself every 12 hours and reports here).
 const card=h('div',{class:'card'},h('h2',null,'Updates waiting on the phone'));
 const rep=(dv.info&&dv.info.appUpdates)||null;
 let list=rep&&Array.isArray(rep.list)?rep.list.slice():null,at=rep?rep.at:0;
 const lastCheck=dv.results.slice().reverse().find(function(r){return r.type==='checkUpdates'});
 if(!list&&lastCheck&&lastCheck.ok){try{list=JSON.parse(lastCheck.msg).map(function(u){return {p:u.p,l:u.l,i:u.installed,a:u.available}});at=lastCheck.at}catch(e){}}
 const top=h('div',{class:'row',style:'margin-top:4px;flex-wrap:wrap'});
 top.append(btn('Check now','tonal',async function(){await call('POST','/api/devices/'+dv.id+'/command',{type:'checkUpdates',args:{}});snack('Checking. The phone reports back '+pickupNext()+'.');load()}));
 const nUp=list?list.filter(function(u){return !(au.never||[]).includes(u.p)}).length:0;
 if(nUp)top.append(btn('Update all ('+nUp+')','',async function(){
  await call('POST','/api/devices/'+dv.id+'/command',{type:'updateApp',args:{packageName:'*'}});snack('Updating everything waiting (except "Never update" apps). It starts '+pickupNext()+'.');load()}));
 card.append(top);
 if(lastCheck&&!lastCheck.ok&&(!at||lastCheck.at>at))card.append(h('div',{class:'mute small',style:'margin-top:8px'},'Last check failed: '+lastCheck.msg));
 if(!list)card.append(h('div',{class:'mute small',style:'margin-top:8px'},'The phone hasn\'t reported yet. It checks by itself every 12 hours (from LockGuard build 1087 on), or tap Check now.'));
 else{
  const day=86400000,now=Date.now();
  list.sort(function(x,y){return (x.since||now)-(y.since||now)});
  const old=list.filter(function(u){return u.since&&now-u.since>=7*day}).length;
  card.append(h('div',{class:'mute small',style:'margin-top:8px'},(list.length?list.length+(list.length===1?' app has':' apps have')+' an update waiting':'Everything is up to date')+', as of '+ago(at)+'.'+(old?' '+old+(old===1?' has':' have')+' been waiting a week or more.':'')));
  for(const u of list){
   const days=u.since?Math.floor((now-u.since)/day):0,nev=(au.never||[]).includes(u.p);
   const wait=h('span',{style:days>=7?'color:#c62828;font-weight:500':''},!u.since?'':days<1?'new today':'waiting '+days+(days===1?' day':' days'));
   const bits=[(u.i&&u.a?'build '+u.i+' → '+u.a:''),(u.s?(u.s/1048576).toFixed(u.s<10485760?1:0)+' MB':'')].filter(Boolean).join(' · ');
   card.append(h('div',{class:'app',style:'gap:12px'},appIconEl({p:u.p},40),h('div',{class:'grow'},h('div',{style:'font-weight:500'},(u.l||u.p)+(nev?' (never update)':'')),
    h('div',{class:'mute small'},bits,bits&&u.since?' · ':'',wait)),
    btn('Update','tonal',async function(){
     await call('POST','/api/devices/'+dv.id+'/command',{type:'updateApp',args:{packageName:u.p}});
     snack('Updating '+(u.l||u.p)+'. It starts '+pickupNext()+'.');load()})))}}
 m.append(card);
 m.append(h('div',{class:'card'},h('h2',null,'Agent updates'),h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Update the agent automatically'),
  h('div',{class:'mute'},'The phone checks GitHub for a newer build every 6 hours and installs it itself. You can always update it yourself from Device → Controls, or from the phone\'s admin panel.')),
  sw(dv.config.autoUpdate===true,async function(on){dv.config.autoUpdate=on;try{await saveConfigFor(dv,on?'Automatic updates are on for this phone.':'Automatic updates are off for this phone.')}catch(e){snack(e.message,1)}}))));
 m.append(h('div',{class:'card'},h('h2',null,'System updates'),h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Freeze Android system updates'),
  h('div',{class:'mute'},'Android will not let any app block OTA updates completely -- a freeze can only last up to 90 days at a time, with a mandatory 60-day gap before the next one. This sets the most freeze Android allows, back to back, which covers most of the year but leaves about two months of it open to an update landing. There is no setting that closes that gap; this is a limit of Android itself, not this app.')),
  sw(dv.config.freezeUpdates,async function(on){dv.config.freezeUpdates=on;try{await saveConfigFor(dv,on?'Freeze scheduled. The phone applies it '+pickup()+'.':'Freeze removed; the phone can update normally again.')}catch(e){snack(e.message,1)}}))));
}
function renderDeviceCard(m,dv){
 const nOv=Object.keys(dv.overrides||{}).length;
 const dr=h('div',{class:'row'});
 const cmdHere=function(label,type,args,confirmMsg,cls){dr.append(btn(label,cls||'tonal',async function(){
  if(confirmMsg&&!confirm(confirmMsg))return;let a=args;if(typeof args==='function'){a=args();if(!a)return}
  await call('POST','/api/devices/'+dv.id+'/command',{type:type,args:a||{}});snack(label+' queued. The phone runs it '+pickupNext()+'.');load()}))};
 const devBox=h('div',{class:'card'},h('h2',null,'Phone'));
 cmdHere('Sync now','sync');cmdHere('Reboot','reboot');
 const reOut=h('div',{class:'mute',style:'margin-top:8px'});
 dr.append(btn('Reconnect this phone','tonal',async function(){
  try{const r=await call('POST','/api/codes',{type:'enroll',reconnect:true,deviceId:dv.id});
   reOut.textContent='';reOut.append(h('div',null,'On the phone, open LockGuard (dial *#*#636#*#* if its icon is hidden), and under “Connect to the dashboard” type this code:'),h('div',{style:'font-size:28px;font-weight:700;letter-spacing:3px;margin:6px 0'},r.code),h('div',null,'It works once, for 1 hour, and puts the phone back on this same record: its settings and history stay. Use it when the phone lost its connection to the dashboard (it shows “Connect to the dashboard” again).'))}catch(e){snack(e.message,1)}}));
 if(needsUpdate(dv))cmdHere('Update agent to build '+latest.versionCode,'updateAgent',{});else cmdHere('Update agent','updateAgent',{},null,'outline');
 if(nOv)cmdHere('Clear phone-side changes','clearOverrides',{},'Forget the app changes made on the phone with the master code?','outline');
 devBox.append(dr,reOut);
 const dd=h('div',{class:'row',style:'margin-top:12px'});
 const cmdDd=function(label,type,args,confirmMsg,cls){dd.append(btn(label,cls||'tonal',async function(){
  if(confirmMsg&&!confirm(confirmMsg))return;let a=args;if(typeof args==='function'){a=args();if(!a)return}
  await call('POST','/api/devices/'+dv.id+'/command',{type:type,args:a||{}});snack(label+' queued. The phone runs it '+pickupNext()+'.');load()}))};
 cmdDd('Release device','release',{uninstall:false},'Release this device? It stops being managed and every restriction is removed.','outline');
 cmdDd('Release & remove app','release',{uninstall:true},'Release the device AND start removing the agent app? The phone will ask to confirm.','outline');
 cmdDd('Wipe','wipe',null,'ERASE this device completely?','danger');
 dd.append(btn('Delete device','outline',async function(){if(!confirm('Delete this device from the dashboard? Its settings go with it. The phone stays managed; use Release first if you want to actually free the phone. You can undo this for 30 days under Devices → Recently deleted.'))return;await call('DELETE','/api/devices/'+dv.id);location.hash='devices'}));
 devBox.append(h('details',{class:'more',style:'margin-top:14px'},h('summary',null,'Release, erase or delete this phone'),h('div',{class:'mute small',style:'margin-top:8px'},'These cannot be undone from here, except Delete device (30 days).'),dd));m.append(devBox);

 const appr=h('div',{class:'card'},h('h2',null,'New apps'));
 appr.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Hold newly installed apps until I approve them'),
  h('div',{class:'mute'},'Lets the person keep the Play Store: anything they install afterwards stays hidden (it cannot be opened) until you approve it on the App rules box above. Apps already on the phone when you switch this on are treated as approved.')),
  sw(dv.config.approveNew,async function(on){dv.config.approveNew=on;try{await saveConfigFor(dv,on?'New apps will wait for your approval.':'New apps are no longer held.')}catch(e){snack(e.message,1)}})));
 m.append(appr);
 const frp=h('div',{class:'card'},h('h2',null,'Factory Reset Protection'),
  h('div',{class:'mute'},'If someone resets this phone from recovery mode, setup will demand the Google account(s) you enter here, so the phone is useless to them. No account has to be signed in on the phone. Needs Android 11 or newer. For this to hold, the phone\'s bootloader must be locked (the Overview box shows a Reset protection check).'));
 const ids=h('input',{type:'text',placeholder:'Google account ID (about 21 digits)',value:(dv.config.frpAccounts||[]).join(', '),style:'width:100%;margin-top:8px'});
 frp.append(ids,h('div',{class:'row',style:'margin-top:8px'},
  btn('Save','',async function(){
   const list=ids.value.split(/[ ,\n]+/).filter(Boolean);
   if(list.some(function(x){return !/^(people\/)?[0-9]{15,25}$/.test(x)})){snack('That is not a Google account ID. It is a number of about 21 digits (see the steps below), not an email address.',1);return}
   dv.config.frpAccounts=list;await saveConfigFor(dv,'Saved. The phone applies it '+pickup()+'.');await load()}),
  btn('Turn off','outline',async function(){dv.config.frpAccounts=[];await saveConfigFor(dv,'Reset protection removed.');await load()})));
 frp.append(h('div',{class:'mute small',style:'margin-top:10px'},'How to get your Google account ID:'),
  h('ol',{class:'mute small',style:'margin:4px 0 0 18px;padding:0'},
   h('li',null,'Open ',h('a',{href:'https://developers.google.com/people/api/rest/v1/people/get',target:'_blank',rel:'noopener'},'the Google People API page'),' and click "Try it".'),
   h('li',null,'Set resourceName to people/me and personFields to metadata, then click Execute and sign in with the Google account you control.'),
   h('li',null,'In the result, copy the long number (about 21 digits) next to "id" or after "people/". Paste it above.')),
  h('div',{class:'mute small',style:'margin-top:8px'},'Keep that Google account safe: whoever can sign in to it can set the phone up again after a reset.'));
 m.append(frp);
 m.append(h('div',{class:'card'},h('h2',null,'Accessibility'),h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Block accessibility services'),
  h('div',{class:'mute'},'A sideloaded app can ask for an accessibility service and use it to read the screen and tap things on the person\'s behalf -- a known way around app controls. Turning this on locks the phone\'s Accessibility settings: LockGuard\'s own switch is grayed out (it cannot be turned off), and every other app\'s accessibility service is switched off, including ones used for real accessibility needs (apps you gave every permission to keep theirs).')),
  sw(dv.config.blockAccessibility,async function(on){
   if(on&&!confirm('Lock Accessibility on this phone? LockGuard\'s switch is grayed out and other apps\' accessibility services are switched off.'))return;
   dv.config.blockAccessibility=on;try{await saveConfigFor(dv,'Saved. The phone applies it '+pickup()+'.')}catch(e){snack(e.message,1)}render()})),
  h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Ask for Accessibility full screen'),
   h('div',{class:'mute'},'When LockGuard\'s accessibility is off and it cannot switch it back on by itself, the phone shows a full screen asking for it and cannot be used (except calls) until it is on. Turn this off to stop that screen on this phone.')),
   sw(dv.config.accessGate!==false,async function(on){dv.config.accessGate=on;try{await saveConfigFor(dv,on?'Saved. The phone asks for Accessibility when it is off.':'Saved. The phone no longer shows that screen.')}catch(e){snack(e.message,1)}render()}))));
 m.append(h('div',{class:'card'},h('h2',null,'Fingerprint / face unlock'),h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Disable fingerprint/face at the lock screen'),
  h('div',{class:'mute'},'The "Block enrolling fingerprint or face unlock" restriction (App rules) only stops a new one from being set up -- it does nothing to a fingerprint or face already enrolled, which keeps right on working. This is the actual off switch: forces PIN/pattern/password at the lock screen, whatever is already enrolled.')),
  sw(dv.config.disableBiometricUnlock,async function(on){
   dv.config.disableBiometricUnlock=on;try{await saveConfigFor(dv,'Saved. The phone applies it '+pickup()+'.')}catch(e){snack(e.message,1)}render()}))));
 m.append(h('div',{class:'card'},h('h2',null,'Phone info'),h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Show which Wi-Fi the phone is on'),
  h('div',{class:'mute'},'Android only reveals the network name when its Location setting is on, so this switch turns that on for the phone. The dashboard shows the network name and signal, never where the phone is. Battery level is always shown.')),
  sw(dv.config.reportWifi,async function(on){dv.config.reportWifi=on;try{await saveConfigFor(dv,'Saved.')}catch(e){snack(e.message,1)}}))));
 m.append(h('div',{class:'card'},h('h2',null,'Only control from the dashboard'),h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Turn off the phone\'s own Administrator panel'),
  h('div',{class:'mute'},'While this is on, entering the master code on the phone itself does nothing -- every change has to come from here instead. Turning it back off also has to happen from here, so only use this if you expect the phone to stay able to reach this dashboard.')),
  sw(dv.config.phoneAdminLocked,async function(on){
   if(on&&!confirm('Turn off this phone\'s own Administrator panel? You\'ll only be able to turn it back on from this dashboard -- make sure the phone can still reach it.'))return;
   dv.config.phoneAdminLocked=on;try{await saveConfigFor(dv,'Saved. The phone applies it '+pickup()+'.')}catch(e){snack(e.message,1)}render()}))));
 m.append(h('div',{class:'card'},h('h2',null,'App icon'),h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Hide the app icon'),
  h('div',{class:'mute'},'Removes the agent\'s icon from the launcher and app drawer. Nothing else changes -- it keeps running and enforcing everything exactly the same. Two ways back: turn this off here again, or dial *#*#636#*#* right on the phone (works even offline; a few phone brands\' own dialer apps don\'t support this standard Android feature).')),
  sw(dv.config.hideAppIcon,async function(on){
   if(on&&!confirm('Hide the app icon on this phone? Turn it back on here, or dial *#*#636#*#* on the phone itself.'))return;
   dv.config.hideAppIcon=on;try{await saveConfigFor(dv,'Saved. The phone applies it '+pickup()+'.')}catch(e){snack(e.message,1)}render()}))));
 const notif=h('div',{class:'card'},h('h2',null,'Notification text'),
  h('div',{class:'mute'},'The DNS filter\'s notification (required by Android for any running foreground service -- it can\'t be hidden entirely). Can also be changed right on the phone (Settings → Device); whichever was changed more recently wins.'));
 const notifTitle=h('input',{type:'text',placeholder:'Title',value:dv.config.dnsFilterNotifTitle||'',style:'width:100%;margin-top:8px'});
 const notifText=h('input',{type:'text',placeholder:'Text',value:dv.config.dnsFilterNotifText||'',style:'width:100%;margin-top:8px'});
 notif.append(notifTitle,notifText,h('div',{class:'row',style:'margin-top:8px'},
  btn('Save','',async function(){
   const t=notifTitle.value.trim(),x=notifText.value.trim();
   if(!t||!x){snack('Fill in both fields.',1);return}
   dv.config.dnsFilterNotifTitle=t;dv.config.dnsFilterNotifText=x;
   try{await saveConfigFor(dv,'Saved. The phone applies it within about a minute.')}catch(e){snack(e.message,1)}render()})));
 m.append(notif);
 // The administrator (master) code and the phone's own recovery code moved to the Lock tile's
 // "Administrator code" row -- every kind of lock lives together there now, not scattered.
}

/* ---------- New look (like Family Link): a simple home, simple pages, and a switch back to the old look ---------- */
// "New" is the default. "Legacy" is the old screen, unchanged. The choice is kept in this browser.
let uiMode='legacy';try{const saved=localStorage.getItem('uiMode2');if(saved==='new')uiMode='new'}catch(e){} // Legacy unless New was picked, in the phone app's screen too (same as the browser)
function setUiMode(v){uiMode=v;try{localStorage.setItem('uiMode2',v)}catch(e){}render()}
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
  const seg=h('div',{class:'modeseg',title:'New look, or the old look'});
  for(const o of [['new','New'],['legacy','Legacy']]){const b=h('button',{type:'button',class:uiMode===o[0]?'on':''},o[1]);b.onclick=function(){if(uiMode!==o[0])setUiMode(o[0])};seg.append(b)}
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
 out.time=st.dailyLimit?fmtMin(st.dailyLimit)+' a day'+(st.bedtime?' · bedtime '+st.bedtime.from:''):(st.bedtime?'Bedtime '+st.bedtime.from+' to '+st.bedtime.to:'No limits set');
 out.apps=([blocked?blocked+(blocked===1?' app':' apps')+' blocked':'',grp?grp+(grp===1?' group':' groups')+' blocked':''].filter(Boolean).join(' · ')||'No apps blocked')+(c.approveNew?' · new apps wait for you':'');
 out.browser=lvl+' · '+nSites+(nSites===1?' site':' sites')+' approved'+(c.safeSearchOff?'':c.safeSearch?' · SafeSearch on':'');
 const ytWords={free:'Regular, no filter',filtered:'Regular, filtered',ours:'Our own',off:'Off'};
 const nSongs=Object.values(c.sites||{}).filter(function(x){return isMusicUrl(x.url||'')}).length;
 out.youtube=ytWords[ytWhich(c,'yt')]+(nCh?' · '+nCh+(nCh===1?' channel':' channels'):'');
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
 ['youtube','play','YouTube','youtube',null],
 ['music','play','YouTube Music','music',null],
 ['calls','phone','Calls and texts','calls',null],
 ['location','pin','Location','device','location'],
 ['internet','wifi','Internet','internet',null],
 ['safety','bell','Safety and alerts','safety',null],
 ['security','lock','Lock and security','security',null],
 ['device','device','Phone settings','device',null],
 ['status','doc','Status and activity','overview',null],
 ['log','doc','Phone log: what it saw and did','overview','log']];
const NEW_TITLES={overview:'Status and activity',safety:'Safety and alerts',apps:'Apps',youtube:'YouTube',music:'YouTube Music',time:'Screen time',browser:'Browser and web',calls:'Calls and texts',internet:'Internet',security:'Lock and security',device:'Phone settings'};

/** Opens a group on one of its "more settings" tabs (the old tabs live inside "More settings" in the new look). */
function goMore(sec,sub){open['more-'+sec]=true;goTo(sec,sub)}
function backHome(){setDeviceSection(null);render();restoreScroll(scrollMem[viewKey()])}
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
 const more=function(sec,sub){return function(){goMore(sec,sub);window.scrollTo(0,0)}};
 const parental=[
  {title:'Screen time per day',on:!!st.dailyLimit,text:st.dailyLimit?fmtMin(st.dailyLimit)+' a day':'No daily limit',group:'time',go:g('time')},
  {title:'Bedtime',on:!!st.bedtime,text:st.bedtime?'Locked '+st.bedtime.from+' to '+st.bedtime.to:'Not set',group:'time',go:g('time')},
  {title:'School time',on:!!st.schoolTime,text:st.schoolTime?'Only the basics '+st.schoolTime.from+' to '+st.schoolTime.to:'Not set',group:'time',go:g('time','limits')},
  {title:'Time limits for single apps',on:nLimits>0,text:nLimits?word(nLimits,'app has','apps have')+' a limit':'None set',group:'apps',go:g('apps')},
  {title:'Time on a site, every day',on:nSites>0,text:nSites?word(nSites,'site','sites'):'None set',group:'time',go:g('time')},
  {title:'Apps blocked',on:nBlocked>0,text:nBlocked?[nApps('block')?word(nApps('block'),'app','apps'):'',nGroups?word(nGroups,'group','groups'):''].filter(Boolean).join(' and ')+' blocked':'Nothing blocked',group:'apps',go:g('apps')},
  {title:'New apps wait for my approval',on:!!c.approveNew,text:c.approveNew?'A new app stays hidden until you allow it':'New apps appear by themselves',group:'apps',go:g('apps')},
  {title:'Home screen mode',on:!!c.homeScreen,text:c.homeScreen?'Only allowed apps open':'Off',group:'apps',go:more('apps','kiosk')},
  {title:'YouTube',on:ytWhich(c,'yt')!=='free',text:ytWords[ytWhich(c,'yt')],group:'youtube',go:g('youtube')},
  {title:'YouTube Music',on:ytWhich(c,'music')!=='free',text:ytWords[ytWhich(c,'music')],group:'youtube',go:g('music')},
  {title:'Who can call and be called',on:(c.callsIn||'all')!=='all'||(c.callsOut||'all')!=='all',text:(c.callsIn||'all')==='all'&&(c.callsOut||'all')==='all'?'Anyone':'Only allowed numbers or contacts',group:'calls',go:g('calls')},
  {title:'Call and text logs',on:!!(c.callLog||c.textLog),text:[c.callLog?'calls':'',c.textLog?'texts':''].filter(Boolean).join(' and ')||'Not kept',group:'calls',go:g('calls')},
  {title:'Location',on:!!c.locationEvery,text:c.locationEvery?'Noted every '+c.locationEvery+' minutes':'Find it any time',group:'device',go:g('device','location')},
  {title:'Message alerts',on:!!c.messageAlerts,text:c.messageAlerts?'Worrying words in chats are reported':'Off',group:'safety',go:g('safety')},
  {title:'Picture alerts',on:!!c.nudityAlerts,text:c.nudityAlerts?'Photos are checked on the phone':'Off',group:'safety',go:g('safety')},
  {title:'History of sites, searches and videos',on:!!(c.recordSites||c.recordSearches||c.recordVideos),text:[c.recordSites?'sites':'',c.recordSearches?'searches':'',c.recordVideos?'videos':''].filter(Boolean).join(', ')||'Not kept',group:'browser',go:g('browser','history')}];
 const filtering=[
  {title:'Website filter level',on:true,text:lvl,group:'browser',go:g('browser')},
  {title:'SafeSearch',on:!!c.safeSearch&&!c.safeSearchOff,text:c.safeSearch&&!c.safeSearchOff?'Forced on Google, Bing and DuckDuckGo':'Off',group:'browser',go:g('browser')},
  {title:'Ads blocked',on:!!c.blockAds,text:c.blockAds?'On':'Off',group:'browser',go:g('browser')},
  {title:'Pictures on web pages',on:!!(c.blockImages||(c.pictureGuard&&c.pictureGuard!=='off')),text:c.blockImages?'No pictures':(c.pictureGuard&&c.pictureGuard!=='off'?'Checked before they show':'All shown'),group:'browser',go:g('browser')},
  {title:'Blocked words',on:(c.blockedWords||[]).length>0,text:(c.blockedWords||[]).length?word((c.blockedWords||[]).length,'word','words'):'None',group:'browser',go:g('browser','access')},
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
/** A column of big choices (like a radio list). choices = [[value,title,text],...] */
function choiceList(choices,cur,onpick){
 const box=h('div',{class:'choices'});
 for(const o of choices){
  const b=h('button',{type:'button',class:'choice'+(String(o[0])===String(cur)?' on':'')},h('span',{class:'rb'}),h('span',{class:'grow'},h('span',{class:'ct'},o[1]),o[2]?h('span',{class:'mute'},o[2]):null));
  b.onclick=function(){if(String(o[0])!==String(cur))onpick(o[0])};box.append(b)}
 return box}
function siteRequestsCard(m,dv){
 renderAbeApproved(m,dv);renderRequestsCard(m,(dv.siteRequests||[]).map(function(r){return{path:'/api/devices/'+dv.id+'/site-requests',deviceName:dv.name,url:r.url,at:r.at,note:r.note,minutes:r.minutes,abe:r.abe}}),dv)}

function renderDeviceNew(m,d,body){
 const sec=(GROUPS.some(function(g){return g.key===deviceSection})||deviceSection==='music'||deviceSection==='controls'||deviceSection==='pictures')?deviceSection:null;
 if(!sec){renderHomeNew(m,d);return}
 if(sec==='controls'){renderControlsNew(m,d);return}
 if(sec==='pictures'){renderPicturesNew(m,d);return}
 renderGroupNew(m,d,sec,body)}

/** "Right now": the four things a parent reaches for in the moment, each asking for a time. In the New look they live only here. */
function renderRightNow(col,d){
 const c=d.config||{},now=Date.now();
 const save=async function(msg){try{await saveConfigFor(d,msg)}catch(e){snack(e.message,1)}render()};
 const queue=async function(label,type,args){await call('POST','/api/devices/'+d.id+'/command',{type:type,args:args||{}});snack(label+' queued. The phone runs it at its next check-in.');load()};
 const card=h('div',{class:'card quick'},h('h2',null,'Right now'));
 const row=h('div',{class:'row',style:'margin-top:8px'});
 const say=[];
 // 1. Pause the web filter.
 const paused=(c.pauseUntil||0)>now;
 if(paused)say.push('Web filter paused until '+hl(c.pauseUntil)+'.');
 if(can('internet'))row.append(btn(paused?'Web filter back on':'Pause web filter','tonal',async function(){
  if(paused){c.pauseUntil=0;await save('The web filter comes back on at the next check-in.');return}
  const v=await ask('Pause the web filter',[{key:'minutes',label:'For how long',options:[['15','15 minutes'],['60','1 hour'],['180','3 hours'],['1440','1 day'],['4320','3 days'],['10080','1 week'],['20160','2 weeks'],['43200','30 days']],value:'60',maxMinutes:43200}],'Pause','Every site opens for a while: blocked sites, kinds of site, blocked words, SafeSearch and YouTube Restricted Mode stand down. Blocked apps stay blocked. It comes back by itself, even if the phone is offline.');
  if(!v)return;c.pauseUntil=Date.now()+Number(v.minutes)*60000;await save('Paused until '+hl(c.pauseUntil)+'.')}));
 // 2. All restrictions off.
 const alloff=(c.restrictionsOffUntil||0)>now;
 if(alloff)say.push('ALL restrictions are off until '+hl(c.restrictionsOffUntil)+'.');
 if(can('time'))row.append(btn(alloff?'Turn everything back on':'All restrictions off',alloff?'':'tonal',async function(){
  if(alloff){c.restrictionsOffUntil=0;await save('Restrictions come back on at the phone\'s next check-in.');return}
  const v=await ask('Turn off ALL restrictions',[{key:'minutes',label:'For how long',options:[['15','15 minutes'],['30','30 minutes'],['60','1 hour'],['120','2 hours'],['240','4 hours'],['480','8 hours'],['1440','1 day'],['4320','3 days'],['10080','1 week'],['20160','2 weeks'],['43200','30 days']],value:'60',maxMinutes:43200}],'Turn off','The website filter, blocked apps, screen time and bedtime, blocked screens, YouTube limits and internet cut-offs all stand down. The phone stays managed and keeps reporting. Everything comes back by itself when the time is up, even with no internet.');
  if(!v)return;c.restrictionsOffUntil=Date.now()+Number(v.minutes)*60000;c.restrictionsOffSince=Date.now();await save('All restrictions off until '+hl(c.restrictionsOffUntil)+'.')}));
 // 3. More time.
 if(can('time'))row.append(btn('Give more time','tonal',async function(){
  const v=await ask('Give more screen time',[{key:'minutes',label:'How much',options:[['15','15 minutes'],['30','30 minutes'],['60','1 hour'],['120','2 hours']],value:'15'}],'Give time','Added to today, on top of the daily limit and the limits on single apps and sites. It starts at the phone\'s next check-in.');
  if(!v)return;await queue('Extra screen time','addTime',{minutes:Number(v.minutes)})}));
 // 4. Internet off.
 const off=(c.internetOffUntil||0)>now;
 if(off)say.push('Internet off until '+hl(c.internetOffUntil)+'.');
 if(can('internet'))row.append(btn(off?'Internet back on':'Internet off','tonal',async function(){
  if(off){c.internetOffUntil=0;await save('The internet comes back on at the next check-in.');return}
  const v=await ask('Turn the internet off',[{key:'minutes',label:'For how long',options:[['15','15 minutes'],['30','30 minutes'],['60','1 hour'],['120','2 hours'],['240','4 hours'],['1440','Until tomorrow']],value:'60'}],'Turn off','No app can use the internet for a while. Calls and texts still work, and apps under "Internet only for chosen apps" keep theirs. It comes back by itself.');
  if(!v)return;c.internetOffUntil=Date.now()+Number(v.minutes)*60000;await save('Internet off until '+hl(c.internetOffUntil)+'.')}));
 card.append(row);
 for(const t of say)card.append(h('div',{class:'mute small',style:'margin-top:8px;font-weight:500'},t));
 if(can('internet'))card.append(simpleSwitch('Faster internet (lighter filter)','Only site names go through the phone\'s filter; the rest goes straight out, so apps are not slowed down. Blocked sites stay blocked.',!!c.filterFast,function(v){c.filterFast=v;save(v?'Faster internet is on.':'The full filter is back.')}));
 col.append(card)}

/** One line saying what Pictures is set to (home tile, Websites page). */
function picturesLine(c){return (c.blockImages?'No pictures':({nudity:'Possible nudity hidden',skin:'Nudity hidden, skin covered'}[c.pictureGuard]||'All pictures shown'))+(c.blockVideos?' · videos blocked':'')}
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
/** Pictures, a page of its own in the new look. */
function renderPicturesNew(m,d){
 const back=h('button',{type:'button',class:'btn tonal'},'‹ Home');back.onclick=backHome;
 m.append(h('div',{class:'row',style:'margin-bottom:14px'},back,h('h1',{class:'ptitle'},'Pictures and videos')));
 const content=h('div',{class:'content'});
 if(!can('browser'))content.append(h('div',{class:'card mute'},'You do not have access to this part.'));
 else essPictures(content,d);
 m.append(content)}
/** Pictures and videos on web pages in one place: what is hidden, whose skin is covered, videos, the sites set differently, photo alerts. */
function essPictures(box,dv){
 const c=dv.config;
 const save=async function(msg){try{await saveConfigFor(dv,msg)}catch(e){snack(e.message,1)}render()};
 const cur=c.blockImages?'none':(c.pictureGuard||'off');
 const card=h('div',{class:'card'},h('h2',null,'Pictures on web pages'),h('div',{class:'mute',style:'margin-bottom:8px'},'Every picture is checked on the phone itself before it shows; nothing is sent anywhere. Works in our own Browser'+(c.tlsInspection?', Chrome, Samsung Internet and Edge.':'. For Chrome, Samsung Internet and Edge as well, Inspection has to be on (Websites → More settings).')));
 card.append(choiceList([
  ['off','Show all pictures',''],
  ['nudity','Hide pictures that may show nudity','Everything else shows as it is.'],
  ['skin','Hide those, and cover skin','Grey blocks over skin in every picture.'],
  ['none','No pictures at all','Pages load with text only.']],cur,function(v){
  if(v==='none')c.blockImages=true;else{c.blockImages=false;c.pictureGuard=v}
  save(v==='off'?'All pictures shown.':v==='none'?'Web pages load without pictures.':'Saved. Pictures are checked on the phone from the next check-in.')}));
 if(cur==='skin'){
  const wh=h('div',{class:'seg'});
  for(const o of [['all','Everyone'],['women','Women only'],['men','Men only']]){const b=h('button',{type:'button',class:(c.skinWho||'all')===o[0]?'on':''},o[1]);b.onclick=function(){if((c.skinWho||'all')!==o[0]){c.skinWho=o[0];save('Saved. From the next check-in.')}};wh.append(b)}
  card.append(h('div',{class:'setting'},h('div',{class:'grow'},h('div',{style:'font-weight:500'},'Cover skin of'),h('div',{class:'mute'},'When the phone cannot tell, it covers. Videos are covered for everyone.')),wh))}
 box.append(card);
 renderPictureLevel(box,dv);
 const vc=h('div',{class:'card'},h('h2',null,'Videos on web pages'));
 vc.append(choiceList([['allow','Play as they are',''],['block','Blocked','Videos do not play. YouTube has its own page.']],c.blockVideos?'block':'allow',function(v){c.blockVideos=v==='block';save(c.blockVideos?'Videos on web pages are blocked.':'Videos on web pages play.')}));
 box.append(vc);
 const sites=c.sites||{},diff=Object.keys(sites).filter(function(k){const s=sites[k]||{};return s.type!=='youtube'&&(s.pictures||s.videos||s.blockImages)});
 const word=function(list,v){const o=list.find(function(x){return x[0]===v});return v&&o?o[1]:'normal'};
 const sc=h('div',{class:'card'},h('h2',null,'Sites set differently ('+diff.length+')'),h('div',{class:'mute'},'Any approved site can show its pictures or videos differently: set it next to the site on the Websites page.'));
 for(const k of diff){const s=sites[k];sc.append(h('div',{class:'app'},h('div',{class:'grow'},h('div',{style:'font-weight:500;word-break:break-all'},s.label||s.url),h('div',{class:'mute small'},'Pictures: '+word(SITE_PICTURE_CHOICES,s.pictures||(s.blockImages?'block':''))+' · Videos: '+word(SITE_VIDEO_CHOICES,s.videos||'')))))}
 sc.append(h('div',{class:'row',style:'margin-top:10px'},btn('Open the Websites page','tonal',function(){goTo('browser');window.scrollTo(0,0)})));
 box.append(sc);
 if(!dv.isWindows&&!dv.isBrowser)renderNudityAlerts(box,dv)}
/** The apps a plan is about (a planned "allow WhatsApp", a scheduled block of TikTok, no internet for an app). */
function planApps(p){const s=p.set||{};return (p.pkg?[p.pkg]:[]).concat(Object.keys(s.apps||{})).concat(s.noInternetApps||[])}
/** A short title for a plan in the list of schedules: the app it's about, or what it changes. */
function planTitle(dv,p){
 const apps=planApps(p);if(apps.length)return apps.map(function(x){return appLabelOf(dv,x)}).join(', ');
 const s=p.set||{};
 return s.internetOff?'Internet':s.browserFilter?'Web filter':s.grayscale?'Black and white':s.youtubeMode?'YouTube':/Store$/.test(p.type)?'Play Store':p.type==='lock'||p.type==='unlock'?'Phone lock':p.type==='addTime'?'Extra time':'Planned'}
/** Every rule that runs on set days and hours, in one list (Time page): bedtime, apps open only at set times, apps online only at set hours, Shabbos mode. Tap one to change it. */
function renderSchedules(box,dv){
 const c=dv.config,st=c.screenTime||{},rows=[];
 const name=function(p){const a=(dv.packages||[]).find(function(x){return x.p===p});return (a&&(a.l||a.p))||((c.apps||{})[p]||{}).label||p};
 if(st.bedtime)rows.push(['Bedtime','Locked '+hoursText(st.bedtime),null]);
 for(const p of Object.keys(c.apps||{})){const a=c.apps[p];if(a&&a.schedule)rows.push([name(p),'Opens only '+hoursText(a.schedule),function(){appSel=p;goTo('apps');scrollToAppDetail()}])}
 for(const p of Object.keys(c.appInternet||{})){const r=c.appInternet[p];if(r&&r.mode==='hours')rows.push([name(p)+': internet','Online only '+hoursText(r.days?r:(r.hours||r)),function(){goMore('internet','appnet')}])}
 for(const s of (c.siteSchedules||[]))rows.push([s.host,(s.mode==='never'?'Closed ':'Open only ')+hoursText(s),function(){goTo('browser');window.scrollTo(0,0)}]);
 for(const ft of (c.focusTimes||[]))if(ft.on!==false)rows.push([ft.name,'Only calls and chosen apps, '+hoursText(ft)+(ft.noInternet?', no internet':''),null]);
 const q=c.quietMode||{};if(q.on)rows.push(['Shabbos mode',q.how==='times'?'Set times every week':'By sunset, every week',null]);
 // Planned with Abe, the assistant (or here): each one, including the ones for single apps.
 for(const p of (c.plans||[]))if(p.on!==false)rows.push([planTitle(dv,p),p.label||p.type,function(){backHome&&uiMode==='new'?backHome():goTo('overview');window.scrollTo(0,0)}]);
 const card=h('div',{class:'card'},h('h2',null,'Set days and hours ('+rows.length+')'),h('div',{class:'mute'},'Everything that only works at set times, in one list. Tap one to change it.'));
 for(const r of rows){
  const inner=[h('span',{class:'grow'},h('span',{class:'ct'},r[0]),h('span',{class:'mute'},r[1]))];
  if(r[2]){const b=h('button',{type:'button',class:'ctl slim'},inner[0],h('span',{class:'mute'},'›'));b.onclick=r[2];card.append(b)}
  else card.append(h('div',{class:'ctl slim'},inner[0]))}
 if(!rows.length)card.append(h('div',{class:'mute',style:'margin-top:8px'},'Nothing yet.'));
 card.append(h('div',{class:'row',style:'margin-top:10px'},btn('Give an app set hours','tonal',function(){goTo('apps');window.scrollTo(0,0);snack('Tap an app, then switch on "Only at set times".')})));
 box.append(card)}
/** The home of one phone: what is waiting for you, the quick buttons, and one line for each part. */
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
 for(const r of d.appRequests||[])out.push({kind:r.kind,pkg:r.pkg,label:r.label,key:'a:'+r.key,rkey:r.key,at:r.at,minutes:r.minutes,note:r.note});
 for(const r of d.siteRequests||[]){let host='';try{host=new URL(r.url).hostname.replace(/^www\./,'')}catch(e){}out.push({kind:'site',host:host,url:r.url,key:'s:'+r.url,at:r.at,minutes:r.minutes,note:r.note,abe:r.abe||null})}
 return out.sort(function(a,b){return (a.at||0)-(b.at||0)})}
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
  else if(a.type==='app'){c.apps=c.apps||{};c.apps[a.pkg]=a.mode==='allow'?(a.until?{mode:'allow',label:a.label,until:a.until}:{mode:'allow',label:a.label}):{mode:a.mode==='broken'||a.mode==='soft'?a.mode:'block',label:a.label};save=true}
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
    if(q.kind==='app'){c.apps=c.apps||{};c.apps[q.pkg]=a.secs?{mode:'allow',label:q.label||q.pkg,until:Date.now()+a.secs*1000}:{mode:'allow',label:q.label||q.pkg};save=true}
    else if(q.kind==='site'&&q.host){const strip=function(list){return (list||[]).filter(function(x){x=String(x&&x.host||x);return x!==q.host})};c.dnsBlocklist=strip(c.dnsBlocklist);c.dnsAllowTimed=strip(c.dnsAllowTimed);c.dnsAllowlist=strip(c.dnsAllowlist);
     if(a.secs)c.dnsAllowTimed.push({host:q.host,until:Date.now()+a.secs*1000});else c.dnsAllowlist.push(q.host);save=true}
    else if(q.kind==='store')await call('POST','/api/devices/'+d.id+'/command',{type:'openStore',args:{minutes:a.secs?mins:0}});
    else if(q.kind==='time')await call('POST','/api/devices/'+d.id+'/command',{type:'addTime',args:{minutes:mins}})}
   if(q.kind==='site')await call('DELETE','/api/devices/'+d.id+'/site-requests?url='+encodeURIComponent(q.url)+'&answer='+a.answer);
   else await call('DELETE','/api/devices/'+d.id+'/app-requests?key='+encodeURIComponent(q.rkey)+'&answer='+a.answer)}
  else if(a.type==='plan'){c.plans=(c.plans||[]).concat([a.plan]);save=true}
  else if(a.type==='removePlans'){c.plans=(c.plans||[]).filter(function(p){return a.ids.indexOf(p.id)<0});save=true}}
 if(save)await saveConfigFor(d,'Saved. The phone gets it '+pickup()+'.');
 return done.length||save}
/** Undo for what Abe sent straight to the phone. */
const ABE_OPPOSITE={openStore:'closeStore',closeStore:'openStore',lock:'unlock',unlock:'lock'};
/** One line per change Abe made, for the "Done" box. */
function abeDescribe(a){
 const m={allow:'allowed',block:'blocked',broken:'locked',soft:'shows "not allowed, ask a parent"'};
 if(a.type==='command')return {openStore:'Play Store opened'+(a.args&&a.args.minutes?' for '+fmtMin(a.args.minutes):''),closeStore:'Play Store closed',lock:'Phone locked',unlock:'Phone unlocked',addTime:'Extra time given'+(a.args&&a.args.minutes?': '+fmtMin(a.args.minutes):''),download:'Video download started on the phone',installApp:'Installing '+(a.args&&(a.args.name||a.args.link)||'the app')+' from Google Play'+(a.args&&a.args.approve?'':' (waits for your OK)'),locate:'Asked the phone where it is',screenshot:'Asked the phone for a screenshot'}[a.cmd]||'Sent to the phone';
 if(a.type==='app')return (a.label||a.pkg)+' '+(m[a.mode]||a.mode)+(a.until?' until '+new Date(a.until).toLocaleTimeString([], {hour:'numeric',minute:'2-digit'}):'');
 if(a.type==='appNet'||a.type==='noInternet')return (a.label||a.pkg)+(a.on?': internet back on':': no internet');
 if(a.type==='appLimit')return (a.pkg)+(a.minutes?': '+fmtMin(a.minutes)+' a day':': no daily limit');
 if(a.type==='dailyLimit')return a.minutes?'Screen time: '+fmtMin(a.minutes)+' a day':'No daily screen-time limit';
 if(a.type==='bedtime')return a.schedule?'Bedtime '+a.schedule.from+' to '+a.schedule.to:'Bedtime off';
 if(a.type==='site')return (a.host||a.url||'Site')+' '+(a.allow===false||a.mode==='block'?'blocked':'allowed');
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
  if('appUpdates' in p){const u=p.appUpdates||{};const n=(l)=>(l||[]).length;return 'Updates: '+(u.user==='off'?'he can’t update apps himself':u.user==='chosen'?'only '+n(u.userApps)+' chosen app'+(n(u.userApps)===1?'':'s')+' update by himself':'he updates his apps himself')+(n(u.ask)?', '+n(u.ask)+' need your OK':'')+(n(u.never)?', '+n(u.never)+' never update':'')+(u.auto==='night'?', overnight updates on':'')+(u.abeApproves?', Abe approves safe requests':'')}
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
   if(x.text)b.append(h('div',null,x.text));
   if(x.why)b.append(h('div',{class:'mute small',style:'margin-top:4px;font-style:italic'},'How I got there: '+x.why));
   if(x.did&&x.did.length){const box=h('div',{class:'adid'},h('div',{style:'font-weight:600;margin-bottom:2px'},x.undone?'Undone':'Done'));
    for(const t of x.did)box.append(h('div',{class:'it'},h('span',{class:'ok'},x.undone?'↺':'✓'),h('span',{style:x.undone?'text-decoration:line-through;opacity:.6':''},t)));
    const ft=h('div',{class:'ft'},h('span',{class:'mute small grow'},new Date(x.at).toLocaleTimeString([], {hour:'numeric',minute:'2-digit'})));
    if(x.undo&&!x.undone)ft.append(btn('Undo','outline',async function(){try{await x.undo();x.undone=true;x.text=(x.text?x.text+'\n':'')+'Undone.'}catch(e){snack('Couldn’t undo: '+e.message,1)}draw();drawPlans();keep()}));
    else if(x.noUndo&&!x.undone)ft.append(h('span',{class:'mute small'},x.noUndo));
    box.append(ft);b.append(box)}
   if(x.links&&x.links.length){const lr=h('div',{class:'row',style:'margin-top:6px;gap:6px;flex-wrap:wrap'});for(const l of x.links)lr.append(l.href?h('a',{href:l.href,target:'_blank',rel:'noopener noreferrer',class:'btn outline',style:'text-decoration:none'},l.label):btn(l.label,'outline',function(){abeOpen=false;if(l.p)appSel=l.p;goTo(l.g,l.s);if(l.p)scrollToAppDetail()}));b.append(lr)}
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
  const history=mem.log.slice();
  mem.log.push({me:1,text:shown||text,at:Date.now()});
  let r,abeCtx=null;
  try{r=pre?JSON.parse(JSON.stringify(pre)):assistantReply(text,abeCtx={apps:allApps(d).map(function(a){return {p:a.p,l:a.l,c:a.c,k:a.k,s:a.s,i:a.i}}),plans:d.config.plans||[],last:mem.last,history:history,requests:assistantRequests(d),abeApproved:d.abeApproved||[],deviceName:d.name||'',phone:abePhoneFacts(d),appGroups:Object.keys(state.appGroups||{}),findSettings:assistantSettings,findSwitches:assistantSwitches,config:d.config||{},catalog:{index:SETTINGS_INDEX,switches:SETTINGS_SWITCHES.filter(function(e){return e[1]==='overview'||can(e[1])}),choices:SETTINGS_CHOICES.filter(function(e){return can(e[1])}),model:ABE_MODEL},status:function(q){return assistantStatus(d,q)},agent:{build:(d.info&&d.info.versionCode)||0,latest:(latest&&latest.versionCode)||0}})}
  catch(e){r={say:'Something went wrong understanding that: '+e.message,actions:[]}}
  if(r.last)mem.last=r.last;
  const acts=r.actions||[];
  // The phone is off or out of reach: say so, and that it happens the moment it's back.
  if(acts.length&&!isOnline(d))r.say=(r.say?r.say+'\n\n':'')+'Heads-up: '+(d.name||'the phone')+' is offline right now (last seen '+ago(d.lastSeen)+'), maybe off or without internet. This is saved and takes effect as soon as it’s back online.'+(acts.some(function(a){return a.type==='command'})?' Anything timed (like “for 30 minutes”) starts counting when the phone gets it.':'');
  // Where to see what changed: a button to the page that shows it.
  const links=[];
  {const seen={};const ap=acts.filter(function(a){return(a.type==='app'||a.type==='noInternet')&&a.pkg&&!seen[a.pkg]&&(seen[a.pkg]=1)});
  if(ap.length===1)links.push({label:'See '+(ap[0].label||'it')+' in Apps',g:'apps',p:ap[0].pkg});
  else if(ap.length>1){for(const a of ap.slice(0,4))links.push({label:'See '+(a.label||a.pkg)+' in Apps',g:'apps',p:a.pkg})}
  else if(acts.some(function(a){return a.type==='app'||a.type==='noInternet'}))links.push({label:'See it in Apps',g:'apps'})}
  if(acts.some(function(a){return a.type==='site'||a.type==='siteMedia'}))links.push({label:'See it in Browser',g:'browser'});
  if(acts.some(function(a){return a.type==='config'&&('internetOffUntil' in a.patch)}))links.push({label:'See it in Internet',g:'internet'});
  const entry={text:r.say||'',ask:r.ask||null,links:links,why:r.why||'',at:Date.now()};mem.log.push(entry);draw();
  // Abe's rules weren't sure: ask Abe AI (if it's on this phone) to reword it, then Abe's own rules check the result.
  // Nothing it suggests happens until the parent taps Yes.
  if(!pre&&abeCtx&&!acts.length&&!r.lookup&&abeUnsure(r)&&abeAiBridge()){
   const keepA={text:entry.text,ask:entry.ask,why:entry.why};
   entry.text='Thinking it over…';entry.ask=null;entry.why='my rules weren’t sure, so I’m asking Abe AI, here on this phone';draw();
   const res=await abeAiAsk(text,(abeCtx.apps||[]).map(function(a){return a.l}).filter(Boolean).slice(0,150).join(', '));
   const secs=res&&res.ms?' ('+(res.ms/1000).toFixed(1)+' s)':'';
   if(res&&res.text==='REFUSE'){entry.text='I can’t do that one. The filter and the phone’s protections always stay on, and codes are never shown here.';entry.ask=null;entry.why='Abe AI read it as touching the ground rules'+secs;draw();return}
   const outs=[];
   for(const l of String(res&&res.text||'').split('\n').map(function(s){return s.trim()}).filter(Boolean).slice(0,6)){
    try{const x=assistantReply(l,Object.assign({},abeCtx,{history:[]}));outs.push({l:l,x:x})}catch(e){}}
   const good=outs.filter(function(o){return (o.x.actions&&o.x.actions.length)||(o.x.say&&!o.x.ask&&!abeUnsure(o.x))});
   if(!good.length){Object.assign(entry,keepA);if(res&&res.error==='no-model'&&window.AbeAiApp&&!mem.abeAiHint){mem.abeAiHint=1;entry.text+=(entry.text?'\n\n':'')+'Tip: download a model (the AI model button at the top) and I’ll understand almost any wording.'}
   else if(res&&res.error==='not-installed'&&!mem.abeAiHint){mem.abeAiHint=1;entry.text+=(entry.text?'\n\n':'')+'Tip: the free Abe AI app lets me understand almost any wording. It runs on this phone only: no account, nothing sent anywhere.';entry.links=(entry.links||[]).concat([{label:'Get Abe AI',href:'https://github.com/abegumbo-ui/MDM/releases/latest/download/mdm-abe-ai.apk'}])}draw();keep();return}
   const doActs=[].concat.apply([],good.map(function(o){return o.x.actions||[]}));
   const says=good.map(function(o){return o.x.say}).filter(Boolean).join('\n\n');
   if(!doActs.length){entry.text='I took that as “'+good.map(function(o){return o.l}).join('”, “')+'”:\n\n'+says;entry.why='Abe AI on this phone reworded it'+secs+', then my rules answered';draw();keep();return}
   entry.text='Did you mean:\n'+good.map(function(o){return '• '+o.l}).join('\n');
   entry.ask={question:'Do it?',options:[{label:'Yes, do it',shown:'Yes, do it',reply:{say:says||'Done.',actions:doActs}},
    {label:'No',shown:'No',reply:{say:keepA.text||'OK, nothing changed. Could you say it another way?',ask:keepA.ask,actions:[]}}]};
   entry.why='my rules weren’t sure, so Abe AI on this phone reworded it'+secs+'; nothing changes until you tap Yes';draw();keep();return}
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
    try{await runAssistant(d,acts);entry.text+='\n\nIt’s fine, so I approved '+(whole?'all of '+host:'this page')+'.';entry.did=acts.map(abeDescribe);
     entry.undo=async function(){for(const k of Object.keys(d.config))delete d.config[k];Object.assign(d.config,before);await saveConfigFor(d,'Undone. The phone gets it '+pickup()+'.')}}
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
  if(r.undoLast){const prev=mem.log.slice(0,-1).reverse().find(function(x){return x.undo&&!x.undone});
   if(prev){try{await prev.undo();prev.undone=true;draw()}catch(e){entry.text='Sorry, I couldn’t undo the last change: '+e.message;draw()}}
   else entry.text=entry.text.replace('Sorry about that. I’ve undone it.','Sorry about that. There was nothing left to undo.');draw()}
  // Undo: put this phone's settings back exactly as they were, and send the opposite of anything sent to the phone.
  const before=JSON.parse(JSON.stringify(d.config||{}));
  try{if(acts.length){await runAssistant(d,acts);drawPlans();
    entry.did=acts.map(abeDescribe);
    const cannot=acts.filter(function(a){return a.type==='answerRequest'||(a.type==='command'&&!ABE_OPPOSITE[a.cmd])});
    if(acts.some(function(a){return a.type==='command'&&a.cmd==='download'}))entry.did.push('Downloaded videos are removed under YouTube, Downloads');
    const cfgChanged=acts.some(function(a){return a.type!=='command'&&a.type!=='answerRequest'});
    if(cannot.length===acts.length)entry.noUndo='Can’t be undone (already on the phone).';
    else{entry.undo=async function(){
      if(cfgChanged){for(const k of Object.keys(d.config))delete d.config[k];Object.assign(d.config,before);await saveConfigFor(d,'Undone. The phone gets it '+pickup()+'.')}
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
 plansBox.className='abePlans';card.append(plansBox,log,row);draw();drawPlans();
 if(!mem.loaded){mem.loaded=true;mem.ready=false;call('GET','/api/devices/'+d.id+'/assistant').then(function(r){mem.ready=true;if(r&&Array.isArray(r.log)&&r.log.length){mem.log=r.log.concat(mem.log);draw();if(abeOpen)abeFab()}}).catch(function(){mem.ready=true})}
 return card}

/** The cards of a phone's Home page (New look), in the order chosen on this device. What waits for an answer always stays on top. */
const HOME_PARTS=[['tiles','Apps, websites, pictures, time'],['modes','Modes'],['now','Right now'],['quick','Quick actions'],['today','Screen time today']];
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
 const parts={};parts.tiles=coreTiles(d);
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
 const usage=d.usage||{},days=Object.keys(usage).sort().reverse(),st=(d.config||{}).screenTime||{};
 if(days.length){
  const today=usage[days[0]],limit=st.dailyLimit||0;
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
  if(CORE_ROWS.indexOf(r[0])>=0)continue; // they are the big tiles at the top
  if(ROW_PERM[r[0]]&&!can(ROW_PERM[r[0]]))continue;
  let badge=0;
  if(r[0]==='status')badge=(d.messages||[]).length;
  if(r[0]==='browser')badge=(d.siteRequests||[]).length;
  if(r[0]==='safety')badge=healthProblems(d).filter(function(x){return x.level==='bad'}).length+(d.msgAlerts||[]).length;
  waiting+=badge;
  const row=h('button',{type:'button',class:'ctl'},h('span',{class:'avatar'},svgIcon(r[1],'currentColor')),h('span',{class:'grow'},h('span',{class:'ct'},r[2]),h('span',{class:'mute'},sum[r[0]]||'')),badge?h('span',{class:'badge'},String(badge)):null,h('span',{class:'mute'},'›'));
  row.onclick=function(){if(r[0]==='log')goMore(r[3],r[4]);else goTo(r[3],r[4]);window.scrollTo(0,0)};
  list.append(row)}
 const more=h('details',{class:'more homemore',open:open['home-more']?'':null});
 more.ontoggle=function(){open['home-more']=more.open};
 more.append(h('summary',null,'Everything else'+(waiting?' ('+waiting+' waiting)':'')),list);
 m.append(more);
 m.append(h('div',{class:'row',style:'margin-top:14px'},btn('Arrange this page','outline',arrangeHome)));
 m.append(h('div',{class:'mute small',style:'margin-top:14px'},'Want the old screen? Use the New / Legacy switch at the top.'))}

/** One part of a phone, in the new look: the few things that matter on top, everything else under "More settings". */
function renderGroupNew(m,d,sec,body){
 const real=sec==='music'?'youtube':sec; // YouTube Music has its own page in the new look (its tabs live in the YouTube group)
 const G=GROUPS.find(function(g){return g.key===real});
 const back=h('button',{type:'button',class:'btn tonal'},'‹ Home');back.onclick=backHome;
 m.append(h('div',{class:'row',style:'margin-bottom:14px'},back,h('h1',{class:'ptitle'},NEW_TITLES[sec]||G.label)));
 const ess={overview:essStatus,browser:essBrowser,apps:essApps,time:essTime,youtube:essYoutube,music:essMusic}[sec];
 const cur=sec==='music'?'music':getSub(sec);
 const content=h('div',{class:'content'});
 const old=h('div');
 const pills=h('div',{class:'pills'});
 for(const sub of (sec==='music'?[['music','YouTube Music']]:subsFor(G))){
  const b=h('button',{class:sub[0]===cur?'on':''},sub[1]);
  b.onclick=function(){subs[sec]=sub[0];saveSubs();render()};pills.append(b)}
 old.append(pills);
 if(GROUP_HELP[sec])old.append(h('div',{class:'mute small',style:'margin:-4px 0 12px'},GROUP_HELP[sec]));
 if(NEW_SUB_HELP[sec+'/'+cur])old.append(h('div',{class:'mute small',style:'margin:-4px 0 12px'},NEW_SUB_HELP[sec+'/'+cur]));
 old.append(typeof body[real].nodeType==='number'?body[real]:body[real][cur]);
 if(ess){
  ess(content,d);
  const det=h('details',{class:'more',open:open['more-'+sec]?'':null});
  det.style.scrollMarginTop='72px';
  const sum=h('summary',null,'More settings');
  sum.onclick=function(){det.__user=true}; // only a press by the person scrolls, never the page painting itself open again
  det.ontoggle=function(){open['more-'+sec]=det.open;
   if(det.open&&det.__user&&det.scrollIntoView)setTimeout(function(){try{det.scrollIntoView({behavior:'smooth',block:'start'})}catch(e){}},60);
   det.__user=false};
  det.append(sum,old);
  content.append(det)}
 else content.append(old);
 m.append(content)}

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
 if((c.networkBlocklist||{})[a.p])out.push(['No internet','bad']);else if(!appFiltered(c,a.p))out.push(['Not filtered','']);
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
 else box.append(mk('✕','no','Block '+(a.l||a.p),'block'));
 if(appCategory(dv,a)!=='broken')box.append(mk('🔒','','Lock '+(a.l||a.p)+': it stays on the phone but can’t be opened','lock'));
 box.append(mk('🕐','','Allow only at set times: '+(a.l||a.p),'schedule'));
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
 renderPlayInstall(box,dv);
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
 const chips=h('div',{class:'seg',style:'flex-wrap:wrap;margin-top:10px'});
 const chipDefs=[['all','All',apps.length]].concat(APP_GROUPS_SHOWN.map(function(g){return [g[0],g[1],(cats[g[0]]||[]).length]}));
 for(const o of chipDefs){
  if(o[0]==='soft'&&!o[2]&&appsShow!=='soft')continue;
  const b=h('button',{type:'button',class:appsShow===o[0]?'on':''},o[1]+' ('+o[2]+')');
  b.onclick=function(){if(appsShow!==o[0])setAppsShow(o[0])};chips.append(b)}
 bar.append(h('div',{class:'row',style:'flex-wrap:wrap'},q,seg),chips,h('div',{class:'mute small',style:'margin-top:8px'},'Tap an app to see and change everything for it. The round buttons under an app allow or block it, or allow it only at set hours, without opening it.'));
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
     h('span',{class:'mute small'},f.length?f.map(function(x){return x[0]}).join(' · '):'Default')),h('span',{class:'mute'},'›'));
    row.onclick=function(){rememberScroll();sheetBack=scrollMem[viewKey()]||0;appSel=a.p;sheetTop=0;render();restoreScroll(sheetBack)};
    list.append(h('div',{class:'ctlrow'},row,appQuickButtons(dv,a,qsave)))}
   into.append(list)}};
 if(!apps.length){
  box.append(h('div',{class:'card'},h('div',{class:'mute'},dv.packages.length?'No apps match.':'The phone has not reported its apps yet.')))}
 if(s&&apps.length){const holder=h('div',{class:'card'},h('h2',null,'Best matches ('+apps.length+')'),h('div',{class:'mute small',style:'margin-bottom:8px'},'The closest match is first.'));drawApps(apps,holder);box.append(holder)}
 else for(const g of APP_GROUPS_SHOWN){
  if(appsShow!=='all'&&appsShow!==g[0])continue;
  const mine=cats[g[0]]||[];
  if(!mine.length&&appsShow==='all')continue;
  const holder=h('div',{class:'card'},h('h2',null,g[1]+' ('+mine.length+')'),h('div',{class:'mute small',style:'margin-bottom:8px'},g[2]));
  if(!mine.length)holder.append(h('div',{class:'mute'},'No apps here.'));else drawApps(mine,holder);
  box.append(holder)}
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
setInterval(liveRefresh,5000);
</script></body></html>`;
