// Every style of the dashboard and the sign-in page. Part of the dashboard page (see ui.js, which puts the parts together). Plain page script and CSS: no imports here.
export const STYLE = String.raw`
/* Neutral, professional console look (light by default, dark when the device is set to dark).
   Every colour lives in these variables, so the whole dashboard can be re-themed from here. */
:root{
  color-scheme:light;
  --primary:#1B62C4;--on-primary:#fff;--primary-container:#E7F0FC;--on-primary-container:#134588;
  --secondary-container:#F2F4F7;--on-secondary-container:#1D2939;
  --surface:#F4F5F6;--surface-1:#FFFFFF;--surface-2:#F8F9FA;--surface-3:#EEF0F2;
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
  --primary:#7AB2F5;--on-primary:#0A1B2E;--primary-container:#1D3146;--on-primary-container:#CFE4FC;
  --secondary-container:#1D222C;--on-secondary-container:#E4E7EC;
  --surface:#0E1012;--surface-1:#17191C;--surface-2:#1C1F22;--surface-3:#25282C;
  --on-surface:#ECEEF0;--on-surface-variant:#9BA1A8;--outline:#3A3F45;--outline-variant:#282B2F;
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
.pp{display:inline-flex;align-items:center;gap:6px}.pp svg{width:18px;height:18px}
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
input[type=text],input[type=time],input[type=password],input[type=tel],input[type=number],input[type=email],input[type=search],input[type=date],select,textarea{font:inherit;color:inherit;background:var(--surface-1);border:1px solid var(--outline);border-radius:8px;padding:9px 12px;min-width:0}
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
.setting .grow>.mute,.card>div.mute:first-of-type{display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden;cursor:pointer}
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
.usage .whenbtn{font:inherit;color:inherit;background:none;border:0;padding:4px 0;margin:-4px 0;text-align:left;cursor:pointer;text-decoration:underline;text-decoration-style:dotted;text-underline-offset:4px;text-decoration-color:var(--on-surface-variant)}
.usage .whenline{grid-column:1/-1;display:flex;flex-wrap:wrap;gap:6px;margin:-2px 0 6px}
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
.side .badge{margin-left:auto;background:var(--primary);color:var(--on-primary);border-radius:999px;font-size:11px;padding:1px 7px}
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
.lookarea{display:flex;gap:28px;align-items:flex-start;margin-top:14px}.lookarea>.grow{min-width:0}
.lookprev{position:sticky;top:70px;flex:none}@media (max-width:760px){.lookarea{flex-direction:column-reverse;align-items:stretch;gap:12px}.lookprev{position:static;display:flex;justify-content:center}}
.looks{display:flex;gap:14px;overflow-x:auto;padding:4px 4px 12px;scrollbar-width:thin}.looks button{flex:none;border:0;background:none;color:var(--on-surface-variant);font:500 13px Inter,system-ui,sans-serif;padding:0;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:8px}
.looks button.on{color:var(--on-surface);font-weight:600}.looks button.on .lookphone{box-shadow:0 0 0 2px var(--surface-1),0 0 0 5px var(--on-surface)}
.lookphone{position:relative;display:block;overflow:hidden;box-shadow:0 0 0 1px var(--outline);text-align:left}.lookphone i{position:absolute;display:block}.lookphone b{position:absolute;white-space:nowrap;letter-spacing:-.03em;font-style:normal}
.lookpart{margin-top:18px}.blockprev{display:flex;flex-direction:column;width:260px;max-width:100%;min-height:430px;margin-top:16px;padding:44px 18px 14px;border-radius:26px;box-shadow:0 0 0 1px var(--outline)}
.blockprev .bp{border-radius:12px;padding:12px;margin-top:8px;text-align:center;font-weight:600}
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
  input[type=text],input[type=time],input[type=password],input[type=tel],input[type=number],input[type=email],input[type=search],select,textarea{font-size:16px;min-height:44px}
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
.ctl .badge{background:var(--primary);color:var(--on-primary);border-radius:999px;font-size:11px;padding:1px 8px}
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
details.more{margin-top:8px;border-top:1px solid var(--outline-variant)}
details.more>summary,details:not([class])>summary{display:flex;align-items:center;gap:10px;min-height:52px;cursor:pointer;font-weight:500;padding:8px 0;list-style:none;color:var(--on-surface)}
details.more>summary>.grow{flex:1;min-width:0}
details.more>summary::-webkit-details-marker,details:not([class])>summary::-webkit-details-marker{display:none}
details.more>summary::after,details:not([class])>summary::after{content:'›';margin-left:auto;color:var(--on-surface-variant);font-size:20px;transition:transform .15s}
details.more[open]>summary::after,details:not([class])[open]>summary::after{transform:rotate(90deg)}
.content>section>details.more,.simple>details.more,.simple>section>details.more,.planpage>details.more{background:var(--surface-1);border:1px solid var(--outline-variant);border-radius:14px;padding:4px 16px;margin:12px 0}
.setting.nowrap{flex-wrap:nowrap}.setting.nowrap>.grow{flex:1 1 0}.setting.nowrap>.btn{flex:none;min-width:84px}
.setting.running{color:var(--primary)}
.kindlist .kstate{font-size:13px;color:var(--on-surface-variant);min-width:46px;text-align:right}.kindlist .kstate.shut{color:var(--error);font-weight:600}
.two{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.herocard .nowgrid{display:grid;grid-template-columns:1fr 1fr}.herocard .nowgrid .btn:last-child:nth-child(odd){grid-column:1/-1}
@media (min-width:900px){.herocard .nowgrid{grid-template-columns:repeat(4,1fr)}.herocard .nowgrid .btn:last-child:nth-child(odd){grid-column:auto}}
.planform{display:grid;gap:14px;margin-top:14px;padding-top:14px;border-top:1px solid var(--outline-variant)}.planform .field{display:grid;gap:4px}.planform .field>select,.planform .field>input{width:100%}
.search-results .hit{display:grid;grid-template-columns:1fr auto;align-items:center;column-gap:12px}.search-results .hit .btn{grid-column:2;grid-row:1/3}
.dcards{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:14px}
button.dcard{display:block;width:100%;text-align:left;background:var(--surface-1);border:1px solid var(--outline-variant);border-radius:14px;padding:16px;color:inherit;font:inherit;cursor:pointer;box-shadow:var(--shadow)}
button.dcard:hover{background:var(--surface-2)}
.quietlinks{display:flex;gap:18px;flex-wrap:wrap;margin-top:22px}
.quietlinks a{color:var(--on-surface-variant);text-decoration:none;font-size:13px}
.quietlinks a:hover{color:var(--on-surface);text-decoration:underline}
/* ---- calmer: flat cards, no box inside a box, plain icons ---- */
.card{box-shadow:none;border-radius:14px}
.card .ctls{border:0;border-radius:0;box-shadow:none;background:none;margin:0 -4px}
.card .ctls button.ctl{padding:12px 4px}
.card .ctlrow{border-top:1px solid var(--outline-variant)}.card .ctlrow:first-child{border-top:0}.card .ctlrow button.ctl{border-top:0}
.avatar,.core .avatar{background:none;color:var(--on-surface-variant);width:28px;height:28px}
.avatar svg{width:24px;height:24px}
.core button{min-height:104px;border-radius:14px;box-shadow:none}
.qa button{border:0;background:none;color:var(--on-surface-variant);width:38px;height:38px;display:inline-flex;align-items:center;justify-content:center}
.qa button svg{width:20px;height:20px}
.qa button:hover{background:var(--surface-3);color:var(--on-surface)}
button.btn.tonal{box-shadow:none;background:var(--surface-3);border-color:transparent}
.seg.chipline{display:flex;flex-wrap:nowrap;gap:6px;overflow-x:auto;border:0;border-radius:0;margin-top:12px;scrollbar-width:none}.seg.chipline::-webkit-scrollbar{display:none}
.seg.chipline button{flex:none;white-space:nowrap;border:0;border-radius:999px;background:var(--surface-3);padding:8px 14px}
.seg.chipline button.on{background:var(--primary);color:var(--on-primary)}
@media (max-width:700px){.seg:not(.chipline){border:0;border-radius:0}.ctlrow .qa button:nth-child(n+2){display:none}.ctlrow button.ctl>.mute:last-child{display:none}}
@media (max-width:700px){.card,.ctls,.core button,button.dcard,.table{border-color:transparent}.card{padding:16px;margin-bottom:12px}.card.warnline{border-color:var(--warn)}}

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
/* ---- one calm list instead of a box around every choice; the waiting line stands out ---- */
.choices{gap:0;margin-top:6px}
button.choice{border:0;border-top:1px solid var(--outline-variant);border-radius:0;background:none;padding:13px 2px;margin-top:0;flex-wrap:nowrap}
.card>.choices:first-child{margin-top:-10px}.card>.choices:last-child{margin-bottom:-10px}
button.choice:first-child{border-top:0}
button.choice.on{background:none;border-color:var(--outline-variant)}
button.choice.on .ct{color:var(--primary);font-weight:600}
button.choice:hover .ct{color:var(--primary)}
.card.unused{background:transparent;border-style:dashed;box-shadow:none}
.card.unused>h2{color:var(--on-surface-variant);font-weight:500}
.card.unused .setting{opacity:.5}
.card.unused .sw{pointer-events:none}
button.choice .rb{width:20px;height:20px;margin-top:1px}
button.ctl.wait{background:var(--primary-container);color:var(--on-primary-container);border:0;border-radius:12px;padding:12px 16px;margin-bottom:12px}
button.ctl.wait .mute{color:inherit}
.pagehelp{margin:-6px 0 14px;max-width:720px}
.content>section>.card,.content>section>details{max-width:860px}
.card>details.more{margin-top:0}
.foldcard>details.more>summary{display:flex;align-items:center;gap:10px;color:var(--on-surface);padding:2px 0}
.foldcard>details.more{border-top:0}.foldcard>details.more>summary{min-height:0}
.foldcard>details.more>summary .grow{display:flex;flex-direction:column;gap:2px}
.foldcard>details.more>summary::after{content:'›';color:var(--on-surface-variant);font-size:20px;transition:transform .15s}
.foldcard>details.more[open]>summary::after{transform:rotate(90deg)}
.foldcard>details.more[open]>summary{margin-bottom:8px}
.foldcard>details.more+details.more{border-top:1px solid var(--outline-variant);margin-top:12px;padding-top:12px}
.foldcard>h2+details.more{margin-top:10px}
.content>section>.ctl.wait{max-width:860px}
.seg:not(.chipline){border:0;border-radius:0;overflow:visible}
@media (min-width:1000px){section.cols{display:block;columns:2;column-gap:16px}section.cols>.card,section.cols>div{break-inside:avoid;margin:0 0 16px}}
/* ----- plans: the picker, what a plan would do, the short page of a phone that has one ----- */
.planq{font-size:24px;font-weight:700;letter-spacing:-.01em;line-height:1.2;margin:4px 0 16px}
.planpick{display:flex;flex-direction:column;gap:10px;max-width:560px}
.planpick button{display:flex;align-items:center;gap:14px;width:100%;text-align:left;padding:18px 16px;border:0;border-radius:16px;background:var(--surface-1);box-shadow:var(--shadow);color:inherit;font:inherit;cursor:pointer}
.planpick button:hover{box-shadow:0 0 0 2px var(--primary)}
.planpick button.on{box-shadow:0 0 0 2px var(--primary)}
.planpick .avatar{width:44px;height:44px;border-radius:13px;background:var(--primary-container);color:var(--on-primary-container)}
.planpick .grow{display:flex;flex-direction:column;gap:2px}
.planpick .ct{font-size:17px;font-weight:600}
.planhint{margin:14px 0;max-width:560px}
.planpage{max-width:620px}
.planpage .ptitle{font-size:26px;font-weight:700}
.planh{font-size:17px;font-weight:600;margin:26px 0 8px}
.nums{display:flex;gap:34px;margin:18px 0 4px}
.nums div{display:flex;flex-direction:column}
.nums b{font-size:32px;font-weight:700;line-height:1.1;letter-spacing:-.02em}
.nums span{color:var(--on-surface-variant);font-size:13px}
.kchips{display:flex;flex-wrap:wrap;gap:8px}
.kchips button{display:inline-flex;align-items:center;gap:6px;min-height:40px;padding:8px 15px;border:0;border-radius:999px;background:var(--surface-1);box-shadow:inset 0 0 0 1px var(--outline-variant);color:var(--on-surface);font:500 14px Inter,system-ui,sans-serif;cursor:pointer}
.kchips button .n{opacity:.6;font-weight:400}
.kchips button svg{width:15px;height:15px;margin-left:-3px}
.kchips button.shut{background:var(--on-surface);color:var(--surface-1);box-shadow:none}
.kchips button.more{background:none;box-shadow:none;color:var(--primary);padding:8px 6px}
.card .kchips button{background:var(--surface-2)}.card .kchips button.shut{background:var(--on-surface)}.card .kchips button.more{background:none}
.papps{background:var(--surface-1);border-radius:16px;box-shadow:var(--shadow);padding:0 16px;margin:8px 0;max-width:620px}
.papp{display:flex;align-items:center;gap:14px;padding:12px 0;border-top:1px solid var(--outline-variant)}
.papp:first-child{border-top:0}
.papp .grow{min-width:0}
.trules{background:var(--surface-1);border:1px solid var(--outline-variant);border-radius:16px;box-shadow:var(--shadow);overflow:hidden;max-width:720px;margin:8px 0}
details.trule+details.trule{border-top:1px solid var(--outline-variant)}
details.trule>summary{display:flex;align-items:center;gap:14px;padding:14px 16px;cursor:pointer;list-style:none}
details.trule>summary::-webkit-details-marker{display:none}
details.trule .grow{display:flex;flex-direction:column;gap:2px;min-width:0;flex:1}
details.trule .ct{font-weight:600;font-size:16px}
.tico{width:40px;height:40px;border-radius:12px;display:grid;place-items:center;background:var(--surface-3);color:var(--on-surface-variant);flex:none}
.tico svg{width:22px;height:22px}.tico.on{background:var(--primary);color:var(--on-primary)}
.chev{color:var(--on-surface-variant);font-size:20px;transition:transform .15s}
details.trule[open]>summary .chev{transform:rotate(90deg)}
.tbody{padding:0 16px 16px}.tbody>.card{border:0;box-shadow:none;margin:0;padding:0;background:none}.tbody>.card>h2{display:none}
button.plain.approw{width:100%;padding:12px 0;border-top:1px solid var(--outline-variant)}button.approw:first-child{border-top:0}
button.approw .grow{display:flex;flex-direction:column;gap:2px;flex:1}
.taddapp,.taddapp .papps{max-width:720px}
details.kindbox{background:var(--surface-1);border:1px solid var(--outline-variant)!important;border-radius:14px;margin:8px 0;max-width:720px;overflow:hidden}
details.kindbox>summary{padding:12px 14px}
.kicons{display:flex;flex:none}.kicons>*{margin-left:-8px;border-radius:8px}.kicons>*:first-child{margin-left:0}
.ltiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(84px,1fr));gap:14px 8px;margin-top:14px}
.ltile{background:none;border:0;padding:6px 2px;color:inherit;font:inherit;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:8px;min-width:0}
.lico{position:relative;width:60px;height:60px;display:grid;place-items:center;opacity:.45}
.ltile.on .lico,.ltile.lplus .lico{opacity:1}
.ptiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(112px,1fr));gap:10px;margin:12px 0}
.ptop{display:flex;flex-direction:column;align-items:center;gap:7px;width:100%;min-width:0;text-align:center}.ptile .pend{margin-top:auto;padding-top:4px;display:flex;justify-content:center;max-width:100%}.ptile .shuttag{max-width:100%;font-size:11.5px;padding:6px 8px}
.papp.ptile{flex-direction:column;justify-content:flex-start;gap:7px;padding:14px 8px 10px;border:0;border-radius:16px;background:var(--surface-1);box-shadow:var(--shadow);color:inherit;font:inherit;text-align:center;min-width:0;min-height:150px}
.ptile .lico{opacity:1}.ptile.shut .lico>:first-child{opacity:.4}.ptile .lname{white-space:normal;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;line-height:1.25}.ptile .small{font-size:11.5px;line-height:1.2}
.tbody .ptile{background:var(--surface-2,var(--surface-1));box-shadow:none}
.beds{margin:2px 0 12px}.bedrow{padding:2px 0 12px}.bedrow+.bedrow{border-top:1px solid var(--outline);padding-top:10px}.bedrow .days{margin:4px 0 10px}.bedadd{margin-top:8px}
.shuttag{border:0;background:var(--surface-2,rgba(120,130,150,.14));color:var(--on-surface);font:500 12.5px Inter,system-ui,sans-serif;border-radius:10px;padding:7px 10px;max-width:112px;text-align:center;line-height:1.25;cursor:pointer;flex:none}
.tico.big{width:56px;height:56px;border-radius:16px;font-size:28px}.tico.big svg{width:28px;height:28px}
.lbadge{position:absolute;right:-4px;bottom:-4px;width:26px;height:26px;border-radius:50%;background:var(--surface-1);display:grid;place-items:center;color:var(--on-surface-variant);box-shadow:0 1px 3px rgba(0,0,0,.25)}.lbadge svg{width:15px;height:15px}.ltile.on .lbadge{background:var(--primary);color:var(--on-primary);box-shadow:0 0 0 2px var(--surface-1)}
.trule .tbody h3{font:600 15px Inter,system-ui,sans-serif;margin:18px 0 4px}.trule .tbody h3:first-child{margin-top:2px}.tlimits .papp select{max-width:128px}.schedbox{padding:4px 0 10px}
.lname{font-size:13px;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
button.plain{background:none;border:0;padding:0;margin:0;text-align:left;color:inherit;font:inherit;cursor:pointer}
.papp .ct{font-weight:500;font-size:15px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.planfind{width:100%;margin-top:14px;border-radius:999px;padding:12px 18px}
.also{padding:7px 0}
.planpage details.more>summary{font-size:15px}
.planbar{position:sticky;bottom:0;z-index:4;display:flex;gap:10px;margin-top:24px;padding:12px 0;background:linear-gradient(to top,var(--surface) 78%,transparent)}
.planbar .btn{padding:15px 22px;border-radius:14px;font-size:15px;font-weight:600}
.planbar .btn:first-child{flex:1 1 auto}
.plan{background:#1B62C4;color:#fff;border-radius:20px;padding:20px 22px;margin:0 0 12px;max-width:720px}
.plan .pk{font-size:13px;opacity:.85}
.plan .pn{font-size:26px;font-weight:700;letter-spacing:-.015em;line-height:1.2;margin-top:2px}
.plan .row{margin-top:16px;justify-content:flex-start}
.plan button{border:0;border-radius:999px;padding:10px 16px;background:rgba(255,255,255,.17);color:#fff;font:600 14px Inter,system-ui,sans-serif;cursor:pointer}
.plan button:hover{background:rgba(255,255,255,.27)}
.planrows{margin-bottom:16px}
.planrows .setting.inlist{padding:12px 16px;border-top:1px solid var(--outline-variant);flex-wrap:nowrap}
.planrows .setting.inlist .grow{flex:1 1 0}
@media (max-width:700px){.planbar{bottom:calc(62px + env(safe-area-inset-bottom,0px))}.planpage{padding-bottom:12px}}
/* the simple look, and Undo */
#snack button{background:none;border:0;color:#9cc2ff;font:600 15px Inter,system-ui,sans-serif;padding:4px 6px;margin-left:14px;cursor:pointer;float:right}
.simple{max-width:620px}
.cic{width:40px;height:40px;border-radius:12px;display:flex;align-items:center;justify-content:center;flex:none}.cic svg{width:22px;height:22px}
.topichead{display:flex;align-items:center;gap:12px;margin:0 0 14px}.topichead .ptitle{font-size:24px}
.simple .topics .cic{width:38px;height:38px}.simple .topics button.ctl{min-height:66px;padding:12px 16px}
.herocard{background:linear-gradient(135deg,#1b62c4,#4338ca);color:#fff;border:0;border-radius:20px;padding:20px}
.herocard .mute,.herocard .todayuse,.herocard details.more>summary{color:#fff}.herocard .mute{opacity:.88}
.herocard .hero{font-size:42px;font-weight:700}
.herocard .meter{display:block;width:100%;max-width:none;background:rgba(255,255,255,.28);margin:8px 0}.herocard .meter i{background:#fff}
.herocard .topapps{display:flex;flex-wrap:wrap;gap:14px;margin-top:8px;font-weight:500}.herocard .topapps>span{display:inline-flex;align-items:center;gap:6px}
.herocard .row{gap:8px;margin-top:14px!important}.herocard .row .btn{background:rgba(255,255,255,.18);color:#fff;border:0;flex:1 1 auto;padding:10px 12px}.herocard .row .btn:hover{background:rgba(255,255,255,.28)}
.stiles{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin:12px 0}
.stiles button{display:flex;flex-direction:column;align-items:flex-start;gap:4px;min-height:124px;padding:16px;border:0;border-radius:18px;background:var(--surface-1);color:var(--on-surface);font:inherit;text-align:left;cursor:pointer;box-shadow:var(--shadow)}
@media (min-width:900px){.simple,.simple .ctls{max-width:1040px}.stiles{grid-template-columns:repeat(3,minmax(0,1fr))}.simple .topics{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}.simple .topics button.ctl:nth-child(2){border-top:0}.simple .topics button.ctl:nth-child(even){border-left:1px solid var(--outline-variant)}}
.stiles button:hover{background:var(--surface-2)}.stiles .cic{margin-bottom:8px}.stiles .ct{font-weight:600;font-size:16px}.stiles .mute{font-size:13px;line-height:1.35}
.sect{max-width:760px}.sect summary .ct{font-weight:600;font-size:16px}.sect .sectbody>.card,.sect .sectbody>div>.card{padding:0;border:0;box-shadow:none;background:none;margin:12px 0 0;max-width:none}.sect .sectbody>.card>h2:first-child{display:none}.sect .sectbody>div>.card+.card{margin-top:22px;padding-top:18px;border-top:1px solid var(--outline-variant);border-radius:0}
.steps{list-style:none;counter-reset:s;margin:10px 0 0;padding:0}.steps li{counter-increment:s;display:flex;gap:12px;margin:12px 0}.steps li::before{content:counter(s);flex:none;width:26px;height:26px;border-radius:50%;background:var(--primary-container);color:var(--on-primary-container);font-weight:600;font-size:13px;display:grid;place-items:center}
.logrow{display:flex;align-items:center;gap:14px;padding:12px 16px;border-top:1px solid var(--outline-variant)}.logrow:first-child{border-top:0}.logrow .grow{display:flex;flex-direction:column;gap:2px}.logrow .ct{font-weight:500}
.dcard .avatar{width:42px;height:42px;border-radius:12px;background:linear-gradient(135deg,#1b62c4,#4338ca);color:#fff}
.morepart{font-size:14px;font-weight:600;color:var(--on-surface-variant);margin:22px 0 2px}
.openseg{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.openseg button{min-height:48px;border:1px solid var(--outline-variant);border-radius:12px;background:none;color:var(--on-surface);font:600 16px Inter,system-ui,sans-serif;cursor:pointer}
.openseg button.on{background:#1a7f43;border-color:#1a7f43;color:#fff}.openseg button.shut.on{background:#b3261e;border-color:#b3261e}
.todayuse{display:grid;gap:2px;width:100%;padding:0;border:0;background:none;color:var(--on-surface);font:inherit;text-align:left;cursor:pointer}.todayuse .hero{margin:2px 0}
.pagehead.lean .btn{display:none}
.simple .ctl.wait{margin-bottom:10px}.simple .ctl.wait.bad{background:#fbe4e4;color:#8a1c1c}
@media (prefers-color-scheme:dark){.simple .ctl.wait.bad{background:#3a1d20;color:#ffb3b6}}
.simple .ctls{margin:12px 0}
.simple .ctls button.ctl{padding:16px;min-height:72px}
.simple .ctls .ct{font-weight:600;font-size:16px}
.simple button.more1{width:100%;background:var(--surface-1);border:0;border-radius:18px;box-shadow:var(--shadow);margin:12px 0;padding:16px;min-height:60px;color:var(--on-surface);font-weight:600;font-size:16px}
.locks{background:#e3f4ea;color:#125c36;border-radius:16px;margin:12px 0;padding:0 16px}
.locks>summary{display:flex;align-items:center;gap:14px;padding:15px 0;cursor:pointer;list-style:none}
.locks>summary::-webkit-details-marker{display:none}
.locks>summary .grow{display:flex;flex-direction:column;gap:1px;font-size:14px}
.locks>summary .ct{font-weight:600;font-size:16px}
.locks>summary svg{width:24px;height:24px;flex:none}
.locks>summary::after{content:'›';font-size:20px;transition:transform .15s}
.locks[open]>summary::after{transform:rotate(90deg)}
.locks ul{list-style:none;margin:0;padding:0 0 14px;display:grid;gap:8px;font-size:15px}
.locks li::before{content:'✓';font-weight:700;display:inline-block;width:26px}
.locks li.no{font-weight:600}.locks li.no::before{content:'✕'}
.locks>.btn{margin:4px 0 16px}.locks>.small{margin-bottom:8px}
.locks.part{background:#fdefd8;color:#7a4600}
@media (prefers-color-scheme:dark){.locks{background:#15301f;color:#9fe0b8}.locks.part{background:#38280f;color:#f4c987}}
.lastchange{display:flex;align-items:center;gap:14px;padding:12px 16px;max-width:620px}
.lastchange .grow{flex:1;min-width:0;overflow-wrap:anywhere}
.lastchange .what{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
@media (prefers-reduced-motion:reduce){.locks>summary::after{transition:none}}
/* ticks and round choices, the same everywhere */
input[type=checkbox],input[type=radio]{appearance:none;-webkit-appearance:none;width:22px;height:22px;margin:0;flex:none;border:2px solid var(--on-surface-variant);border-radius:7px;background:var(--surface-1);cursor:pointer;display:inline-grid;place-items:center;transition:background .12s}
input[type=radio]{border-radius:50%}
.sw input[type=checkbox]{width:100%;height:100%;border:0}
input[type=checkbox]:checked,input[type=radio]:checked{border-color:var(--primary);background:var(--primary)}
input[type=checkbox]:checked::after{content:'';width:5px;height:10px;border:solid var(--on-primary);border-width:0 2.5px 2.5px 0;transform:translateY(-1px) rotate(45deg)}
input[type=radio]:checked::after{content:'';width:8px;height:8px;border-radius:50%;background:var(--on-primary)}
input[type=radio]:checked+.grow>div:first-child{color:var(--primary)}
label.setting:has(>input[type=radio]){flex-wrap:nowrap;align-items:flex-start;gap:12px}label.setting:has(>input[type=radio])>.grow{flex:1 1 0;margin-left:0!important}
.card>.setting:first-child{padding-top:0}.card>.setting:last-child{padding-bottom:0}
label.row:has(>input[type=checkbox]){flex-wrap:nowrap;align-items:flex-start;gap:10px}
.ckgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:4px 14px;margin-top:8px}.ckgrid label{display:flex;align-items:center;gap:10px;min-height:44px;cursor:pointer}
.card>.mute+.setting{margin-top:10px}
/* a line with a small sign in front */
.icl{display:flex;align-items:flex-start;gap:12px}.icl>.grow{min-width:0;flex:1;overflow-wrap:anywhere}
.sti{flex:none;display:inline-flex;color:var(--on-surface-variant)}.sti svg{width:20px;height:20px}.sti.ok{color:var(--ok)}.sti.bad{color:var(--error)}.sti.warn{color:var(--warn)}
.setting>.sti{align-self:flex-start}.setting:has(>.sti){flex-wrap:nowrap;gap:12px}.setting:has(>.sti)>.grow{flex:1 1 0}
/* requests */
.askt{font-weight:600;font-size:16px;line-height:1.35;overflow-wrap:anywhere}
.bubble{display:table;margin-top:8px;padding:9px 14px;border-radius:4px 16px 16px 16px;background:var(--surface-3);font-size:15px;overflow-wrap:anywhere}
.asklist{display:grid;gap:10px;max-width:760px;margin:0 0 10px}
.asklist>.app{border:0;border-radius:18px;background:var(--surface-1);box-shadow:var(--shadow);padding:16px}
.asks .app .row,.asklist .app .row{gap:8px}
.app>.cic{width:44px;height:44px}.asks>.app,.asklist>.app{gap:14px}
.inbox{max-width:760px}.bigic{display:flex;justify-content:center;margin-bottom:12px}.bigic .cic{width:56px;height:56px;border-radius:18px}
.plainlist{margin:6px 0 0;padding:0 0 0 18px;display:grid;gap:5px;font-size:14px}
.sect summary h2{font-size:16px;font-weight:600;margin:0}.sect summary .grow{min-width:0}.sect summary .mute{display:-webkit-box;-webkit-line-clamp:1;-webkit-box-orient:vertical;overflow:hidden}
.sect .sectbody>.mute:first-child{margin-top:4px}
.simple .sect{max-width:none}
.face{display:inline-flex;align-items:center;justify-content:center;flex:none;color:#fff;font-weight:600;object-fit:cover;line-height:1}.face svg{width:56%;height:56%}
.facebtn{border:0;background:none;padding:0;cursor:pointer;flex:none;display:flex;border-radius:14px}.facebtn:focus-visible{outline:2px solid var(--primary);outline-offset:3px}
.pagehead>.facebtn+.grow,.pagehead>.face+.grow{flex:1 1 0;min-width:180px}
.facepick{display:flex;justify-content:center;margin:14px 0}.facedots{display:flex;flex-wrap:wrap;gap:12px;justify-content:center;margin:4px 0 12px}.facedots button{width:32px;height:32px;border-radius:50%;border:0;cursor:pointer;padding:0}.facedots button.on{box-shadow:0 0 0 3px var(--surface-1),0 0 0 5px var(--primary)}
.whoh{display:flex;align-items:center;gap:10px}
`;
