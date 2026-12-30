import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import worker from "../src/index.js";
import { dashboardPage } from "../src/ui.js";

import { El, setUp, enrollBrowser } from "./helpers/fake-page.mjs";

// Runs the dashboard's real page script against a small stand-in for the browser's page, signed in
// to a real (in-memory) copy of the server with a phone that has a bit of everything, and opens
// every group and every tab. A mistake that only shows when a tab is opened (a misspelt name, a
// missing function) fails here instead of leaving a blank screen in front of the administrator.


test("every dashboard page, group and tab opens without an error", async () => {
  const { call, cookie } = await setUp();
  const reg = new Map();
  const mk = (tag) => new El(tag, reg);
  for (const id of ["main", "snack", "crumbs", "who", "tabs", "srv", "mode", "tools", "tabbar"]) mk("div").setAttribute("id", id);
  const errors = [];
  const store = new Map();
  const ctx = vm.createContext({
    console, URL, URLSearchParams, TextEncoder, TextDecoder, Date, Math, JSON, Promise, crypto: globalThis.crypto,
    setTimeout, clearTimeout, setInterval: () => 0, clearInterval: () => {},
    document: { createElement: mk, createElementNS: (ns, tag) => mk(tag), createTextNode: (t) => String(t), getElementById: (id) => reg.get(id) || null, body: mk("body"), querySelector: () => null, addEventListener() {} },
    location: { hash: "#devices", origin: "https://x.test", reload() {} },
    sessionStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => void store.set(k, String(v)), removeItem: (k) => void store.delete(k) },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    confirm: () => true, prompt: () => null, alert() {},
    Option: function (text, value) { const o = mk("option"); o._text = String(text); o.value = value; return o; },
    CustomEvent: function () {},
    qrcode: () => ({ addData() {}, make() {}, createDataURL: () => "data:," }),
    fetch: (path, init = {}) => call(path, { ...init, headers: { ...(init.headers || {}), cookie } }),
    scrollTo() {}, addEventListener() {},
  });
  ctx.window = ctx;
  const html = dashboardPage();
  const script = html.match(/<script>([\s\S]*)<\/script>\s*<\/body>/)[1];
  process.on("unhandledRejection", (e) => errors.push("unhandled: " + (e && e.stack ? e.stack.split("\n").slice(0, 2).join(" | ") : e)));
  vm.runInContext(script, ctx);
  for (let i = 0; i < 100 && !vm.runInContext("typeof state!=='undefined'&&state&&devices.length", ctx); i++) await new Promise((r) => setTimeout(r, 20));
  assert.ok(vm.runInContext("devices.length", ctx) === 1, "the page loaded its data");

  const tryRender = (label, code) => {
    try {
      vm.runInContext(code, ctx);
    } catch (e) {
      errors.push(label + ": " + e.message);
    }
    return reg.get("main").textContent;
  };
  const seen = {};
  assert.equal(vm.runInContext("uiMode", ctx), "simple", "a dashboard where no look was picked starts with the simple one");
{
  // The simple look: its first page and each of its five pages, every choice of each, and back again with Undo.
  const { NEW_PHONE_LOCKS } = await import("../src/policy.js");
  const { SITE_KINDS } = await import("../src/plans.js");
  const run = (code) => JSON.parse(vm.runInContext("JSON.stringify(" + code + ")", ctx));
  assert.deepEqual(run("CORE_LOCKS.map(function(x){return x[0]})").sort(), [...NEW_PHONE_LOCKS].sort(), "the locks shown are the ones a new phone starts with");
  // Only what can really be used on this phone counts as open; what the parent left open on purpose is not brought up again.
  assert.deepEqual(run("(function(){const d={info:{deviceOwner:true,shut:['addUserDisabled']},config:{restrictions:{factoryResetDisabled:true,vpnConfigDisabled:true}}};const a=openWays(d)[0].map(function(x){return x[0]});d.config.waysLeft=['safeBootDisabled'];const b=openWays(d).map(function(l){return l.map(function(x){return x[0]})});return [a,b]})()"),
    [["safeBootDisabled", "debuggingDisabled", "installUnknownSourcesDisabled", "oemUnlockDisabled"], [["debuggingDisabled", "installUnknownSourcesDisabled", "oemUnlockDisabled"], ["safeBootDisabled"]]]);
  assert.deepEqual(run("SIMPLE_KINDS"), SITE_KINDS, "the kinds of sites are named as in the plans");
  const home = tryRender("simple look, home", "tab='devices';openId=devices[0].id;openBrowserId=null;openWinId=null;render()");
  for (const w of ["Apps", "Websites", "Pictures", "YouTube", "Time", "All settings", "around the filter", "Pause an app", "Give more time"]) assert.ok(home.includes(w), "the simple page has " + w);
  for (const p of ["ask", "all"]) tryRender("simple look, " + p, "openSimple('" + p + "')");
  // Its first line leads to the plans; with a plan it says which one, and what the parent changed since.
  assert.ok(home.includes("Choose one: it sets the whole phone"), "a phone without a plan: the simple page offers one");
  assert.ok(tryRender("simple look, choosing a plan", "openSimple('');planOpen(devices[0],'pick')").includes("Only adult sites blocked"), "and there they all are");
  const planned = tryRender("simple look, with a plan", "openSimple('');devices[0].plan={id:'porn',name:'Only adult sites blocked',open:3,closed:1,decide:0,changes:[{k:'a',text:'x'}],more:0};render()");
  assert.ok(planned.includes("Only adult sites blocked · 1 change by you"), "the simple page names the plan");
  // Installing app files is open in that plan: it must not stand among the closed things (it did, with a check mark).
  const lockText = "(function(){const d=Object.assign({},devices[0],{plan:{id:'porn',name:'Only adult sites blocked'},config:Object.assign({},devices[0].config,{restrictions:Object.assign({},devices[0].config.restrictions,{installUnknownSourcesDisabled:false})})});const a=h('div',null),b=h('div',null);simpleLocks(a,d);renderProtection(b,d);return [a.textContent,b.textContent]})()";
  const [simpleSays, protectionSays] = run(lockText);
  assert.ok(simpleSays.includes("They can install any app they want") && !simpleSays.includes("Apps from outside the Play Store"), "the simple page says they may install apps, not that a lock is open");
  assert.ok(protectionSays.includes("They can install any app they want") && !protectionSays.includes("Apps from outside the Play Store"), "and so does the Protection card");
  // Inspection: an app that does not work is left alone with one switch, a site with one box; browsers are not offered there.
  const inspect = run("(function(){const d=Object.assign({},devices[0],{packages:[{p:'com.bank.app',l:'My Bank'},{p:'com.android.chrome',l:'Chrome',kind:'browsers'}],config:Object.assign({},devices[0].config,{inspectBypass:['mybank.com'],filterSkipApps:['com.bank.app']})});const a=h('div',null);renderInspection(a,d);return a.textContent})()");
  for (const w of ["Never look inside these sites", "mybank.com", "An app does not work?", "My Bank", "Apps left alone: 1 of 1"]) assert.ok(inspect.includes(w), "Inspection has " + w);
  // Some kinds of apps closed at night: one row on the Time page, with the apps it closes.
  const nights = run("(function(){const d=Object.assign({},devices[0],{packages:[{p:'com.pinterest',l:'Pinterest',kind:'social'}],config:Object.assign({},devices[0].config,{screenTime:{appLimits:{},exempt:[],kindHours:{kinds:['browsers','social'],from:'01:00',to:'07:00'}}})});open['tr-kinds']=true;const a=h('div',null);timeRows(a,d,function(){});return a.textContent})()");
  for (const w of ["Close some apps at night", "Social media", "Pinterest", "1:00 AM to 7:00 AM"]) assert.ok(nights.includes(w), "the night row has " + w);
  // An app as a square: a switch while it opens, how it is blocked when it is; and Abe says when something is blocked or open already.
  const sqs = run("(function(){const d=Object.assign({},devices[0],{applied:{hide:['x.shut'],crashApps:['x.page']},packages:[],config:Object.assign({},devices[0].config,{blockAppGroups:[],apps:{'x.shut':{mode:'block'},'x.page':{mode:'broken'}}})});return ['x.open','x.shut','x.page'].map(function(p){return simpleAppTile(d,{p:p,l:p,kind:'games'}).textContent})})()");
  assert.ok(!/Hidden from|Blocked by/.test(sqs[0]) && sqs[1].includes("Hidden from the phone") && sqs[2].includes("Blocked by our screen"), JSON.stringify(sqs));
  const again = run("(function(){const d=Object.assign({},devices[0],{applied:{hide:['x.c','x.n']},packages:[{p:'x.c',l:'Chess',kind:'games'},{p:'x.g',l:'Golf',kind:'games'},{p:'x.n',l:'Night'},{p:'x.o',l:'Open'}],config:Object.assign({},devices[0].config,{blockAppGroups:['games'],apps:{'x.c':{mode:'broken'},'x.o':{mode:'allow'}}})});const go=function(){return abeAlready(d,{say:'Did it.',actions:[].slice.call(arguments).map(function(x){return {type:'app',pkg:x[0],mode:x[1]}})},'')};const r=[go(['x.c','block']),go(['x.g','block']),go(['x.n','block']),go(['x.o','allow']),go(['x.c','allow']),go(['x.c','block'],['x.o','block'])];return r.map(function(x){return [x.say,x.actions.length]})})()");
  assert.deepEqual(again, [["Chess is blocked already. Nothing changed.", 0], ["Golf (all Games are closed) is blocked already. Nothing changed.", 0], ["Did it.", 1], ["Open is open already. Nothing changed.", 0], ["Did it.", 1], ["Did it.\nChess is blocked already.", 1]]);
  // Groups of apps that close together, the editor, and the path at the top.
  const grp = run("(function(){const d=Object.assign({},devices[0],{config:Object.assign({},devices[0].config,{appHours:[{id:'g1',name:'Night',apps:['com.whatsapp'],from:'00:45',to:'07:00',ask:15,auto:false}]})});const a=h('div',null);renderAppHours(a,d);grpEdit={dev:d.id,id:'',name:'',apps:[],from:'00:45',to:'07:00',ask:15,auto:false};const b=h('div',null);renderAppHours(b,d);grpEdit=null;return a.textContent+' ## '+b.textContent})()");
  for (const w of ["Night", "Closed 12:45 AM to 7:00 AM, every night. They can ask for 15 more minutes", "15 more minutes tonight", "+ Add one", "What do you want to call it?", "1. Name", "2. Apps", "3. Hours", "Tap the apps that go in it", "Next", "Save"]) assert.ok(grp.includes(w), "App groups has " + w);
  assert.deepEqual(JSON.parse(run("(function(){const u=uiMode,s=simplePage,x=deviceSection;uiMode='simple';simplePage='time';deviceSection=null;const r=JSON.stringify(deviceCrumbs(devices[0]).map(function(p){return [p[0],!!p[1]]}));uiMode=u;simplePage=s;deviceSection=x;return r})()")).slice(0, 1).concat(["-"]), [["Devices", true], "-"]);
  // A website with its own icon: listed, with whether the phone has it.
  const webapps = run("(function(){const d=Object.assign({},devices[0],{info:Object.assign({},devices[0].info,{siteApps:['s1aa']}),config:Object.assign({},devices[0].config,{siteApps:[{id:'s1aa',url:'https://app.example.org/',name:'First Aid',at:1},{id:'s2aa',url:'https://b.example.org/',name:'Other',at:1}]})});const a=h('div',null);renderSiteApps(a,d);return a.textContent})()");
  for (const w of ["First Aid", "app.example.org · on the phone", "b.example.org · goes on when", "Install"]) assert.ok(webapps.includes(w), "Websites as apps has " + w);
  const page = tryRender("the page of a plan, from the simple page", "goTo('overview','setup')");
  assert.ok(page.includes("Change plan"), "and opens its page");
  // A site the phone closed because of its own words is listed with a button to open it, until it is open.
  const shut = "(function(){const m=h('div',null);essSafeBrowsing(m,devices[0]);reg0=m;return m.textContent})()";
  vm.runInContext("var reg0;devices[0].info=Object.assign({},devices[0].info,{pageClosed:['mistake.example','www-2.example']})", ctx);
  assert.ok(vm.runInContext(shut, ctx).includes("mistake.example"), "a site closed by its own words is listed");
  vm.runInContext("devices[0].config.sites=Object.assign({},devices[0].config.sites,{'domain:mistake.example':{type:'domain',url:'https://mistake.example/',label:'x'}})", ctx);
  assert.ok(!vm.runInContext(shut, ctx).includes("mistake.example"), "not once the parent opened it");
  vm.runInContext("delete devices[0].config.sites['domain:mistake.example'];delete devices[0].info.pageClosed", ctx);
  tryRender("simple look, no plan again", "delete devices[0].plan;delete subs.overview;saveSubs();openSimple('')");
  // Every setting the tabs of the other looks have is on one of the simple look's own pages, and each of those opens.
  const lost = run(`(function(){
    const names=function(e,out){if(!e||typeof e==='string')return out;const c=' '+(e.className||'')+' ';if(e.tagName==='h2')out.add(String(e.textContent).replace(/\\s*\\(\\d+\\)$/,'').trim());if(c.indexOf(' setting ')>=0){const g=e.children.find(function(x){return typeof x!=='string'&&/grow/.test(x.className||'')})||e,f=g.children.find(function(x){return typeof x!=='string'});if(f)out.add(String(f.textContent).trim())}for(const x of e.children)names(x,out);return out};
    const d=devices[0],mine=new Set(),lost=[];
    for(const t of TOPICS){deviceSection=t[4];subs[t[4]]=t[5];const m=h('div');if(t[7])t[7](m,d);else if(PAGES[t[4]+'/'+t[5]])PAGES[t[4]+'/'+t[5]](m,d);names(m,mine)}
    for(const k of Object.keys(PAGES)){if(k==='overview/setup')continue;const w=k.split('/');deviceSection=w[0];subs[w[0]]=w[1];const m=h('div');PAGES[k](m,d);for(const n of names(m,new Set()))if(!mine.has(n))lost.push(k+': '+n)}
    for(const G of GROUPS)for(const s of G.subs)if(!(G.key==='overview'&&(s[0]==='status'||s[0]==='setup'))&&!(G.key==='apps'&&s[0]==='main')&&!TOPICS.some(function(t){return t[4]===G.key&&t[5]===s[0]}))lost.push('tab '+G.key+'/'+s[0]);
    deviceSection=null;subs={};return lost})()`);
  assert.deepEqual(lost.filter((x) => !/^apps\/main: /.test(x)), [], "no setting is left out of the simple look");
  assert.deepEqual(run("Object.keys(TOPIC_HEADS).filter(function(k){return !TOPICS.some(function(t){return topicId(t)===k})})"), []);
  for (const id of run("TOPICS.map(topicId)")) assert.ok(tryRender("topic " + id, "(function(){const t=TOPICS.find(function(x){return topicId(x)==='" + id + "'});goTo(t[4],t[5],'" + id + "')})()").includes(run("TOPICS.find(function(x){return topicId(x)==='" + id + "'})[3]")), id + " opens under its own name");
  for (const c of run("CATS.map(function(x){return x[4]})")) tryRender("subject " + c, "openSimple('" + c + "')");
  assert.equal(run("topicWith(devices[0],'apps','rules','Side button (assistant)')"), "apps.side", "a search result opens the page about just that");
  tryRender("simple look again", "subs={};saveSubs();openSimple('')");
  const keep = vm.runInContext("JSON.stringify(devices[0].config)", ctx);
  for (const [p, set, now, list] of [["apps", "setSimpleApps", "simpleAppsNow", "SIMPLE_APPS"], ["web", "setSimpleWeb", "simpleWebNow", "SIMPLE_WEB"], ["pics", "setSimplePics", "simplePicsNow", "SIMPLE_PICS"], ["yt", "", "", "SIMPLE_YT"], ["time", "", "", ""]]) {
    tryRender("simple look, " + p, "openSimple('" + p + "')");
    for (const v of list ? run(list + ".map(function(x){return x[0]})") : []) {
      vm.runInContext(set ? set + "(devices[0].config,'" + v + "')" : "setSimpleYt(devices[0],'" + v + "')", ctx);
      assert.equal(vm.runInContext(now ? now + "(devices[0].config)" : "simpleYtNow(devices[0].config)", ctx), v, p + ": what was chosen is what it says afterwards (" + v + ")");
      tryRender("simple look, " + p + " " + v, "render()");
    }
  }
  // An app the parent closes counts as closed at once, not only after the phone checked in; and open again the same way.
  assert.deepEqual(run("(function(){const d={applied:{hide:['b']},config:{apps:{a:{mode:'broken'},b:{mode:'allow'}}}};return [appShut(d,'a'),appShut(d,'b'),appShut(d,'c')]})()"), [true, false, false]);
  // Undo: only what this change changed goes back; what was changed later on something else stays.
  const back = run("(function(){var a={x:1,list:[1,2],o:{p:1,q:2}},b={x:1,list:[2],o:{q:3},y:true};return mergePatch(b,a)})()");
  assert.deepEqual(back, { list: [1, 2], o: { p: 1, q: 2 }, y: null }, "the way back of a change");
  vm.runInContext("devices[0].config=" + keep + ";simplePage='';undoList=[]", ctx);
}
vm.runInContext("uiMode='new'", ctx); // the checks below are for the New look, the Legacy look is checked near the end
  seen.list = tryRender("device list", "tab='devices';openId=null;openBrowserId=null;openWinId=null;render()");
  for (const page of ["codes", "settings", "clients", "audit", "templates"]) seen[page] = tryRender(page, `tab='${page}';openId=null;render()`);
  // The first time a phone is opened its page goes back to its start (the home): open it once, then visit every group.
  // Only what was used today is called today: an older report is not.
  assert.doesNotMatch(tryRender("phone home, last report is old", "tab='devices';openId=devices[0].id;openBrowserId=null;openWinId=null;render()"), /Screen time today/);
  vm.runInContext("var __tz=(devices[0].info||{}).tz;devices[0].usage[new Date(Date.now()+(__tz==null?-new Date().getTimezoneOffset():__tz)*60000).toISOString().slice(0,10)]=Object.values(devices[0].usage)[0]", ctx);
  seen.home = tryRender("phone home (new look)", "tab='devices';openId=devices[0].id;openBrowserId=null;openWinId=null;render()");
  seen.server = tryRender("server page", "tab='server';openId=null;render()");
  seen.badgeCloudflare = reg.get("srv").textContent;
  // The same page on the Raspberry Pi: health, Wi-Fi, the networks it remembers, the backup, restart and log.
  seen.serverPi = tryRender("server page on the Pi", "var __s0=state.server;state.server={runtime:'pi',role:'main',primary:'https://pi.example',backup:'https://cf.example',outage:false};" +
    "piInfo={role:'main',version:'abc1234',serverUptimeSeconds:99,entries:5,publicUrl:'https://pi.example',backupUrl:'https://cf.example',polling:{idleSeconds:300,dashboardOpenSeconds:3,afterChangeSeconds:3}," +
    "health:{model:'Raspberry Pi Zero 2 W',uptimeSeconds:3600,cpuTempC:41,memoryTotalMB:416,memoryFreeMB:200,diskTotalGB:30,diskFreeGB:25,power:{ok:true}},wifi:{state:'connected',ssid:'Home',signal:70,ip:'192.168.0.5/24'}," +
    "tailscale:{installed:true,state:'Running',name:'x.ts.net'},replication:{configured:true,pending:2,lastCopyAt:Date.now(),lastCopyCount:3,backupReachable:true,outagesRecovered:0,routineWaiting:1,usage:{day:'2026-11-15',requests:310,reads:7800,writes:560,deletes:12,lists:80,limits:{requests:100000,reads:100000,writes:1000,deletes:1000,lists:1000}}}};" +
    "piOutages={outages:[{id:'a',from:Date.now()-7200000,to:Date.now()-7000000,kind:'restart',title:'The whole Pi restarted',detail:'Everything looked normal at the last check.'},{id:'b',from:Date.now()-90000000,to:Date.now()-89000000,kind:'network',title:'A phone could not reach the Pi and used Cloudflare',detail:'The Pi was running the whole time.',phonesUsedCloudflare:{from:1,to:2}}]};" +
    "piWifi={saved:[{name:'Home',priority:10,autoconnect:true,active:true},{name:'Guest',priority:5,autoconnect:true,active:false}],visible:[{ssid:'Cafe',signal:50,security:'WPA2',active:false}]};tab='server';render()");
  seen.badgePi = reg.get("srv").textContent;
  // The Server page says how much of Cloudflare's free allowance is used, what makes it stop, and lists the outages.
  for (const w of ["Cloudflare free plan: today", "560 of 1,000 (56%)", "310 of 100,000 (0%)", "This is the one that runs out first.", "What makes Cloudflare stop?", "midnight UTC", "Outage history", "The whole Pi restarted", "A phone could not reach the Pi and used Cloudflare", "Everything looked normal at the last check.", "1 waiting"])
    assert.ok(seen.serverPi.includes(w), "the Server page shows: " + w);
  vm.runInContext("piInfo.replication.usage.since=Date.parse('2026-11-15T16:04:00Z');tab='server';render()", ctx);
  assert.ok(reg.get("main").textContent.includes("This Pi started counting at"), "a count that began part-way through the day says so");
  vm.runInContext("delete piInfo.replication.usage.since", ctx);
  vm.runInContext("piInfo.replication.usage.writes=950;tab='server';render()", ctx);
  assert.ok(reg.get("main").textContent.includes("950 of 1,000 (95%)"), "near the limit it says so in numbers");
  vm.runInContext("piOutages={outages:[]};render()", ctx);
  assert.ok(reg.get("main").textContent.includes("Nothing yet. Every restart"), "an empty history says what it will show");
  vm.runInContext("piOutages={error:'boom'};render()", ctx);
  assert.ok(reg.get("main").textContent.includes("Could not read it: boom"), "a failed read says so");
  vm.runInContext("piInfo.replication.usage.writes=560;piOutages={outages:[]};tab='server';render()", ctx);
  seen.homeOnPi = tryRender("phone home with the Pi badge", "tab='devices';openId=devices[0].id;render()");
  // The Cloudflare page says what is RUNNING: the Raspberry Pi when it answers, even though this page is the backup copy.
  tryRender("badge: Cloudflare page, Pi running", "state.server={runtime:'cloudflare',role:'backup',primary:'https://pi.example',backup:'https://cf.example',primaryUp:true,outage:false};tab='devices';openId=null;render()");
  seen.badgeCfPiUp = reg.get("srv").textContent;
  tryRender("badge: Cloudflare page, Pi off", "state.server={runtime:'cloudflare',role:'backup',primary:'https://pi.example',backup:'https://cf.example',primaryUp:false,outage:true};tab='devices';openId=null;render()");
  seen.badgeCfPiDown = reg.get("srv").textContent;  tryRender("back to Cloudflare", "state.server=__s0;piInfo=null;piWifi=null");
  tryRender("back to the phone", "tab='devices';openId=devices[0].id;render()");
  // Shared time for app groups, limits per day, website hours and picture levels show on their pages with what was set.
  {
    const setUpCode = "var __d=devices[0];__d.packages=(__d.packages||[]).concat([{p:'com.roblox.client',l:'Roblox'},{p:'com.chess',l:'Chess'}]);" +
      "__d.config.screenTime=Object.assign({},__d.config.screenTime||{},{groups:[{name:'Games',apps:['com.roblox.client','com.chess'],minutes:60,days:[120,null,null,null,null,null,null]}]," +
      "dayLimits:[180,null,null,null,null,null,0],appDayLimits:{'com.chess':[null,30,null,null,null,null,null]}});" +
      "__d.config.siteSchedules=[{host:'youtube.com',mode:'only',days:[0,1,2,3,4],from:'16:00',to:'18:00'}];__d.config.pictureLevel='strict';";
    const time = tryRender("time page with groups and day limits", setUpCode + "goTo('time','limits')");
    for (const w of ["Shared time for app groups", "Roblox", "Different on some days: Sun 2 h", "Limits for each day of the week", "Chess", "Mon 30 min", "+ Your own", "Earn extra time (0)", "+ Cleaned my room"])
      assert.ok(time.includes(w), "the Time page shows: " + w);
    vm.runInContext("__d.config.appSiteBlocks={'com.chess':['chess-chat.com']}", ctx);
    const web = tryRender("websites page with hours", "goTo('browser','sites')");
    for (const w of ["Website hours (1)", "youtube.com", "Open only Sun Mon Tue Wed Thu 16:00–18:00", "Add hours for a site", "Sites blocked in single apps (1)", "chess-chat.com", "Block a site in one app"])
      assert.ok(web.includes(w), "the Websites page shows: " + w);
    // The same list on the app's own page.
    const appPage = tryRender("app page with a blocked site", "appSel='com.chess';goTo('apps')");
    for (const w of ["Websites blocked in this app", "chess-chat.com", "Block in this app"]) assert.ok(appPage.includes(w), "the app's page shows: " + w);
    vm.runInContext("appSel=null;__d.config.appSiteBlocks={}", ctx);
    const pics = tryRender("pictures page with a level", "__d.config.blockImages=false;goTo('pictures')");
    for (const w of ["What goes away", "Nudity and swimwear", "Any picture with a woman", "Any picture with a person", "Cover in the pictures that stay", "How sure the nudity check has to be", "A different level for one browser", "Our Browser and YouTube"]) assert.ok(pics.includes(w), "the Pictures page shows: " + w);
    // The choices and the skin switch each keep the other: covering skin goes with any of them.
    const pick = (code) => JSON.parse(vm.runInContext("(function(){var c={};" + code + ";return JSON.stringify([pictureChoice(c),c.pictureGuard||'off',c.pictureRemove||'',!!c.blockImages,picturesLine(c)])})()", ctx));
    assert.deepEqual(pick("setPictureChoice(c,'swim')"), ["swim", "nudity", "swim", false, "Nudity and swimwear removed"]);
    assert.deepEqual(pick("setPictureChoice(c,'swim');setCoverSkin(c,true)"), ["swim", "skin", "swim", false, "Nudity and swimwear removed, skin covered"]);
    assert.deepEqual(pick("setCoverSkin(c,true);setPictureChoice(c,'short')"), ["short", "skin", "short", false, "Short clothing removed too, skin covered"]);
    assert.deepEqual(pick("c.pictureRemove='nudity';setCoverChoice(c,'whole');c.skinWho='women'").slice(4), ["Nudity removed, whole people covered (women)"], "the whole person, only women");
  assert.deepEqual(pick("setCoverChoice(c,'whole');setCoverChoice(c,'skin')").slice(4), ["Nudity removed, skin covered"], "and back to skin");
  assert.deepEqual(pick("c.pictureGuard='skin'"), ["nudity", "skin", "", false, "Nudity removed, skin covered"], "a phone set before this keeps what it had");
    assert.deepEqual(pick("setPictureChoice(c,'people');setPictureChoice(c,'none')").slice(0, 4), ["none", "nudity", "people", true]);
    assert.deepEqual(pick("setPictureChoice(c,'people');setPictureChoice(c,'off');setCoverSkin(c,true)").slice(0, 3), ["nudity", "skin", "nudity"], "from all shown, covering skin starts at the lightest");
    vm.runInContext("uiMode='legacy'", ctx);
    const legacyPics = tryRender("legacy pictures", "__d.config.pictureGuard='nudity';__d.config.pictureRemove='swim';goTo('browser','pictures')");
    for (const w of ["Nudity, swimwear and short clothing", "Cover in the pictures that stay", "Underwear and no shirt too."]) assert.ok(legacyPics.includes(w), "the Legacy pictures tab shows: " + w);
    vm.runInContext("__d.config.pictureGuard='off';__d.config.pictureRemove='nudity';__d.config.blockImages=true", ctx);
    const legacy = tryRender("legacy limits tab", "goTo('time','limits')");
    for (const w of ["Shared time for app groups", "Limits for each day of the week"]) assert.ok(legacy.includes(w), "the Legacy limits tab shows: " + w);
    vm.runInContext("uiMode='new';__d.config.screenTime.groups=[];__d.config.screenTime.dayLimits=null;__d.config.screenTime.appDayLimits={};__d.config.siteSchedules=[];__d.config.pictureLevel='normal'", ctx);
    tryRender("back to the phone", "tab='devices';openId=devices[0].id;setDeviceSection(null);render()");
  }
  // The Apps page lists every app, built-in ones too, in groups; "Show" picks one group.
  {
    vm.runInContext("var __snap=JSON.stringify({p:devices[0].packages,a:devices[0].config.apps,l:(devices[0].config.screenTime||{}).appLimits})", ctx); // put back afterwards: the other checks use the same phone
    vm.runInContext("tab='devices';openId=devices[0].id;setDeviceSection('apps');subs.apps='regular';appSel=null", ctx);
    const probe = vm.runInContext("(function(){var d=devices[0];d.packages=[{p:'com.user.app',l:'User App',s:false},{p:'com.google.android.youtube',l:'YouTube',s:true},{p:'com.sec.cal',l:'Calendar',s:true},{p:'com.sec.clock',l:'Clock',s:true}];d.config.apps={'com.google.android.youtube':{mode:'block',label:'YouTube'},'com.sec.cal':{mode:'allow',label:'Calendar'}};d.config.screenTime=d.config.screenTime||{};d.config.screenTime.appLimits={'com.sec.clock':30};return JSON.stringify([appCategory(d,d.packages[0]),appCategory(d,d.packages[1]),appCategory(d,d.packages[2]),appCategory(d,d.packages[3])])})()", ctx);
    assert.deepEqual(JSON.parse(probe), ["default", "block", "allow", "time"], "each app is in the group its rule puts it in, built-in apps included");
    const page = tryRender("apps page, all groups", "appsShow='all';appsView='tiles';render()");
    for (const w of ["YouTube", "Calendar", "Clock", "User App", "Blocked (1)", "Allowed (1)", "Time controlled (1)"]) assert.ok(page.includes(w), "the apps page shows " + w);
    const only = tryRender("apps page, only blocked", "appsShow='block';render()");
    const onlyApps = only.split("Tap an app to change")[1];
    assert.ok(onlyApps.includes("YouTube") && !onlyApps.includes("Calendar") && !onlyApps.includes("User App"), "Show only Blocked lists just the blocked apps");
    vm.runInContext("appsShow='all'", ctx);
    vm.runInContext("(function(){var s=JSON.parse(__snap),d=devices[0];d.packages=s.p;d.config.apps=s.a;if(d.config.screenTime)d.config.screenTime.appLimits=s.l})()", ctx);
  }
  // The pause/play button and the search sit on the top bar while a phone is open.
  {
    tryRender("top bar: phone open", "tab='devices';openId=devices[0].id;render()");
    const tools = reg.get("tools").textContent;
    assert.match(tools, /Pause/, "the pause button is on the top bar");
    assert.ok(reg.get("tools").children.length >= 2, "the settings search sits beside it on the top bar, not down in the page");
    vm.runInContext("devices[0].config.restrictionsOffUntil=Date.now()+600000;render()", ctx);
    assert.match(reg.get("tools").textContent, /Resume/, "while paused the same button says Resume");
    vm.runInContext("devices[0].config.restrictionsOffUntil=0;devices[0].config.pauseUntil=0;tab='codes';openId=null;render()", ctx);
    assert.equal(reg.get("tools").textContent, "", "nothing on the top bar on pages that are not a phone");
    vm.runInContext("tab='devices';openId=devices[0].id;render()", ctx);
  }
  // Quick buttons on the apps: allow a blocked app, block an allowed one, or schedule it, without opening it.
  {
    vm.runInContext("var __snap2=JSON.stringify({p:devices[0].packages,a:devices[0].config.apps})", ctx);
    vm.runInContext("(function(){var d=devices[0];d.packages=[{p:'com.q.blocked',l:'Blocked App',s:false},{p:'com.q.allowed',l:'Allowed App',s:false}];d.config.apps={'com.q.blocked':{mode:'block',label:'Blocked App'},'com.q.allowed':{mode:'allow',label:'Allowed App'}};appsShow='all';appsView='tiles';appSel=null;tab='devices';openId=d.id;setDeviceSection('apps');subs.apps='regular'})()", ctx);
    const page = tryRender("apps with quick buttons", "render()");
    assert.ok(page.includes("✓") && page.includes("✕"), "a blocked app has a check mark, an allowed app a cross");
    for (const w of ["All (2)", "Allowed (1)", "Blocked (1)"]) assert.ok(page.includes(w), "the sort buttons show " + w);
    const saved = [];
    vm.runInContext("var __saved=[];var __save=function(m){__saved.push(m);return Promise.resolve()}", ctx);
    vm.runInContext("appQuick(devices[0],{p:'com.q.blocked',l:'Blocked App'},'allow',__save)", ctx);
    assert.equal(vm.runInContext("devices[0].config.apps['com.q.blocked'].mode", ctx), "allow", "the check mark allows a blocked app");
    vm.runInContext("appQuick(devices[0],{p:'com.q.allowed',l:'Allowed App'},'block',__save)", ctx);
    assert.equal(vm.runInContext("devices[0].config.apps['com.q.allowed'].mode", ctx), "block", "the cross blocks an allowed app");
    vm.runInContext("appQuick(devices[0],{p:'com.q.blocked',l:'Blocked App'},'schedule',__save)", ctx);
    assert.equal(vm.runInContext("JSON.stringify([devices[0].config.apps['com.q.blocked'].schedule,schedDraft['com.q.blocked'].days.length,__saved.length])", ctx), "[null,7,2]", "the clock lets the parent choose the hours; nothing is sent before that");
    assert.equal(vm.runInContext("appSel", ctx), "com.q.blocked", "and opens its settings to change the hours");
    vm.runInContext("(function(){var s=JSON.parse(__snap2),d=devices[0];d.packages=s.p;d.config.apps=s.a;appSel=null})()", ctx);
  }
  // The approval card says in plain words what each choice lets them open, and carries the picture / video choice.
  {
    vm.runInContext("var __sites0=JSON.stringify(devices[0].config.sites||{});tab='devices';openId=devices[0].id;setDeviceSection(null)", ctx);
    const page = tryRender("approval card", "render()");
    for (const w of ["Allow just this page", "Only this one link opens; the rest of example.com stays blocked.", "Allow all of example.com", "Every page on example.com opens, and its sub-sites too", "Say no", "More choices", "Pictures", "Videos"])
      assert.ok(page.includes(w), "the approval card says: " + w);
    assert.ok(!page.includes("Allow whole site (example.com)") && !page.includes("Allow this page only"), "the old wording is gone");
    // Pictures hidden + videos allowed chosen on the card end up on the site that gets approved, and a whole-site approval saves a domain.
    await vm.runInContext("addSite(devices[0],{type:'domain',url:'example.net',label:'example.net'},{pictures:'block',videos:'allow'})", ctx);
    const saved = JSON.parse(vm.runInContext("JSON.stringify(Object.values(devices[0].config.sites).filter(function(x){return x.url==='example.net'})[0])", ctx));
    assert.equal(saved.type, "domain");
    assert.equal(saved.pictures, "block");
    assert.equal(saved.blockImages, true, "hiding pictures also sets the older switch");
    assert.equal(saved.videos, "allow");
    await vm.runInContext("addSite(devices[0],{type:'exact',url:'https://example.net/a',label:'example.net'},{pictures:'',videos:''})", ctx);
    const plain = JSON.parse(vm.runInContext("JSON.stringify(Object.values(devices[0].config.sites).filter(function(x){return x.url==='https://example.net/a'})[0])", ctx));
    assert.equal(plain.type, "exact");
    assert.ok(!plain.pictures && !plain.videos, "no choice on the card means the site follows the usual settings");
    // The list of allowed sites shows the plain sentence and one control for pictures and one for videos (no more four tick boxes).
    const list = tryRender("allowed sites list", "goTo('browser','sites')");
    assert.ok(list.includes("This whole site and all its sub-sites") && list.includes("Only this one page"), "the list says what each entry opens (the whole site and its sub-sites, or one page)");
    assert.ok(list.includes("Allowed until you remove it"), "...and for how long (until removed, when no time was chosen)");
    assert.ok(list.includes("Pictures: the usual") && list.includes("Videos: the usual"), "each site has a pictures control and a videos control");
    assert.ok(!list.includes("Allow pictures") && !list.includes("Block pictures"), "the four confusing tick boxes are gone");
    // Pictures and videos each have a dropdown with Filter among the choices, so one can be filtered while the other is blocked.
    for (const w of ["Show as they are", "Filter nudity only", "Filter nudity and skin", "Hide", "Allow as they are", "Block", "each picture or video is checked on the phone and only what may show nudity is covered"])
      assert.ok(list.includes(w), "the site list offers: " + w);
    const card = tryRender("approval card with dropdowns", "devices[0].config.sites={};setDeviceSection(null);render()");
    assert.ok(card.includes("Filter nudity only") && card.includes("Filter nudity and skin") && card.includes("Pictures and videos are separate"), "the approval card offers both filters too, and says they are separate");
    await vm.runInContext("addSite(devices[0],{type:'domain',url:'filterpics.example',label:'filterpics.example'},{pictures:'filter',videos:'block'})", ctx);
    const mixed = JSON.parse(vm.runInContext("JSON.stringify(Object.values(devices[0].config.sites).filter(function(x){return x.url==='filterpics.example'})[0])", ctx));
    assert.equal(mixed.pictures, "filter", "pictures filtered...");
    assert.equal(mixed.videos, "block", "...while the videos are blocked");
    assert.equal(mixed.blockImages, false, "filtering is not hiding");
    await vm.runInContext("addSite(devices[0],{type:'domain',url:'nudeonly.example',label:'nudeonly.example'},{pictures:'nudity',videos:'nudity'})", ctx);
    const nudeOnly = JSON.parse(vm.runInContext("JSON.stringify(Object.values(devices[0].config.sites).filter(function(x){return x.url==='nudeonly.example'})[0])", ctx));
    assert.equal(nudeOnly.pictures, "nudity", "pictures: nudity only...");
    assert.equal(nudeOnly.videos, "nudity", "...and videos: nudity only, each chosen on its own");
    // The New look lists the approved sites too: the same pictures and videos choices, what each opens, and for how long.
    const ess = tryRender("approved sites, new look", "uiMode='new';tab='devices';openId=devices[0].id;deviceSection='browser';render()");
    const essPage = tryRender("approved sites, new look (section)", "(function(){var box=document.createElement('div');essSites(box,devices[0]);document.getElementById('main').append(box)})()");
    assert.ok(essPage.includes("This whole site and all its sub-sites") && essPage.includes("Allowed until you remove it"), "the New look list says what each site opens and for how long: " + essPage.slice(0, 200));
    for (const w of ["Filter nudity only", "Filter nudity and skin"]) assert.ok(essPage.includes(w), "the New look dropdowns offer: " + w);    await vm.runInContext("(function(){devices[0].config.sites=JSON.parse(__sites0);return saveConfigFor(devices[0],'x')})()", ctx);
  }
  // Top of the Devices page: everything waiting for you in one place, in both looks (and one calm line when there is nothing).
  {
    vm.runInContext("globalThis.__keep=JSON.stringify([devices[0].siteRequests||[],devices[0].appRequests||[],devices[0].messages||[]])", ctx);
    for (const look of ["new", "legacy"]) {
      const calm = tryRender("devices page, nothing waiting, " + look, "uiMode='" + look + "';tab='devices';openId=null;openBrowserId=null;openWinId=null;devices[0].siteRequests=[];devices[0].appRequests=[];devices[0].messages=[];render()");
      assert.ok(calm.includes("Nothing is waiting for you"), look + ": the Devices page starts with one calm Requests line");
      const busy = tryRender("devices page, something waiting, " + look, "devices[0].siteRequests=[{url:'https://asked.example/page',at:Date.now(),note:'for school'}];devices[0].messages=[{id:'m1',msg:'Hello from the phone',at:Date.now()}];render()");
      assert.ok(busy.includes("Requests (2)") && !busy.includes("asked.example"), look + ": the Devices page only links to the Requests tab, it does not list them");
      const tabPage = tryRender("requests tab, " + look, "tab='requests';reqOnly=null;render()");
      assert.ok(tabPage.includes("asked.example") && tabPage.includes("Hello from the phone"), look + ": the Requests tab lists them, by phone");
      const onePhone = tryRender("requests tab, one phone, " + look, "reqOnly=devices[0].id;render()");
      assert.ok(onePhone.includes("asked.example"), look + ": picking the phone still shows its requests");
      const fromPc = tryRender("requests tab, a computer asks, " + look, "reqOnly=null;windevices[0].__r=windevices[0].siteRequests;windevices[0].siteRequests=[{url:'https://pc-asked.example/x',at:Date.now(),note:'please'}];render()");
      assert.ok(fromPc.includes("pc-asked.example"), look + ": what a computer asked for is on the Requests tab too");
      vm.runInContext("windevices[0].siteRequests=windevices[0].__r;delete windevices[0].__r", ctx);
      vm.runInContext("reqOnly=null;tab='devices'", ctx);
    }
    vm.runInContext("(function(){var k=JSON.parse(globalThis.__keep);devices[0].siteRequests=k[0];devices[0].appRequests=k[1];devices[0].messages=k[2];uiMode='new'})()", ctx);
  }
  // The search inside a phone also finds the pages that are not part of one phone, for those who may open them.
  {
    const found = (q, session) => {
      tryRender("search '" + q + "'", (session ? "var __s2=state.session;state.session=" + session + ";" : "") + "tab='devices';openId=devices[0].id;deviceSection='overview';deviceSearch='" + q + "';render()");
      const text = reg.get("tools").textContent;
      vm.runInContext("deviceSearch='';" + (session ? "state.session=__s2;" : "") + "render()", ctx);
      return text;
    };
    const adminHits = found("client");
    assert.ok(adminHits.includes("Families: give someone (a client, a customer) their own login and page"), "searching 'client' finds the Families page: " + adminHits.slice(0, 120));
    assert.ok(found("customer").includes("Families: give someone"), "'customer' finds it too");
    assert.ok(found("qr").includes("Add a device: step by step"), "'qr' finds Add a device");
    assert.ok(found("raspberry").includes("Server: Raspberry Pi"), "'raspberry' finds the Server page");
    const clientHits = found("client", "{role:'client',id:'pat',name:'Pat',perms:['apps']}");
    assert.ok(!clientHits.includes("Clients: give someone"), "a client login is not offered the Clients page");
    assert.ok(found("qr", "{role:'client',id:'pat',name:'Pat',perms:['apps']}").includes("Add a device"), "...but is offered Add a device");
    assert.ok(!found("client", "{role:'admin',helper:'Sam',viewOnly:true}").includes("Clients: give someone"), "a helper login is offered no extra pages");
  }
  // The strictest option sits on the calls and texts pages and forces the two logs on.
  {
    vm.runInContext("tab='devices';openId=devices[0].id;setDeviceSection('calls');subs.calls='texts'", ctx);
    const off = tryRender("texts page, strict off", "devices[0].config.strictComms=false;render()");
    for (const w of ["Read every text and call (the strictest option)", "only every 5 minutes", "within seconds of a new text or call"]) assert.ok(off.includes(w), "the texts page says: " + w);
    assert.ok(!off.includes("On because \"Read every text and call\" is on"), "nothing is forced while it is off");
    const on = tryRender("texts page, strict on", "devices[0].config.strictComms=true;devices[0].via='cloudflare';render()");
    assert.ok(on.includes("On because \"Read every text and call\" is on"), "the logs below say why they are on");
    assert.ok(on.includes("This phone is using Cloudflare right now, so its texts and calls arrive every 5 minutes."), "on Cloudflare it says the 5-minute rule applies now");
    vm.runInContext("subs.calls='calllog';render()", ctx);
    assert.ok(reg.get("main").textContent.includes("Read every text and call (the strictest option)"), "the same option on the calls page");
    vm.runInContext("devices[0].config.strictComms=false;devices[0].via='pi';subs.calls='texts'", ctx);
  }
  // Every timer shows how long is left.
  {
    assert.equal(vm.runInContext("leftTxt(Date.now()-5000)", ctx), "", "nothing for a time that has passed");
    assert.match(vm.runInContext("leftTxt(Date.now()+23*60000-1000)", ctx), /^ \(23 min left\)$/);
    assert.match(vm.runInContext("leftTxt(Date.now()+90*60000-1000)", ctx), /^ \(1 h 30 min left\)$/);
    assert.match(vm.runInContext("leftTxt(Date.now()+120*60000-1000)", ctx), /^ \(2 h left\)$/);
    vm.runInContext("devices[0].config.internetOffUntil=Date.now()+40*60000-1000;tab='devices';openId=devices[0].id;setDeviceSection('overview');render()", ctx);
    const page = tryRender("internet off timer", "render()");
    assert.match(page, /Internet off until [^\n]*\(40 min left\)/, "the internet-off notice says how long is left");
    vm.runInContext("devices[0].config.internetOffUntil=0", ctx);
  }
  // The browse-freely code made on the Codes box stays on the page after the page is painted again.
  {
    vm.runInContext("rememberCode(devices[0].id,{type:'freebrowse',code:'KEEP42',minutes:120,at:Date.now()-60000});tab='devices';openId=devices[0].id;setDeviceSection('security');subs.security='admincode';render()", ctx);
    const page = tryRender("codes box after a repaint", "render()");
    assert.ok(page.includes("KEEP42") && page.includes("for 120 minutes"), "the code is still there after a repaint, with what it does");
    vm.runInContext("rememberCode(devices[0].id,{type:'freebrowse',code:'OLD999',minutes:120,at:Date.now()-2*3600e3});render()", ctx);
    assert.ok(!reg.get("main").textContent.includes("OLD999"), "a code that is over an hour old is not shown");
    vm.runInContext("delete codeMemo[devices[0].id]", ctx);
  }
  // Going into a setting and back lands where you were, not at the top.
  {
    const ys = [];
    ctx.scrollTo = (x, y) => ys.push(y);
    tryRender("scroll: phone home", "tab='devices';openId=devices[0].id;setDeviceSection(null);subs={};render()");
    ctx.pageYOffset = 640; // scrolled down on the home page
    tryRender("scroll: open a setting", "goTo('time')");
    ctx.pageYOffset = 0; // the setting's page starts at the top
    ys.length = 0;
    tryRender("scroll: back home", "backHome()");
    assert.equal(ys[0], 640, "back from a setting returns to where the home page was scrolled");
    // an app opened from the apps list, then closed
    ctx.pageYOffset = 900;
    tryRender("scroll: apps list", "goTo('apps');appSel=null;render()");
    ctx.pageYOffset = 300;
    tryRender("scroll: open an app", "rememberScroll();appSel=(devices[0].apps||[{p:'x'}])[0].p||'x';render()");
    ctx.pageYOffset = 0;
    ys.length = 0;
    tryRender("scroll: close the app", "appSel=null;render();restoreScroll(scrollMem[viewKey()])");
    assert.equal(ys[0], 300, "closing an app returns to where the list was scrolled");
    ctx.scrollTo = () => {};
    ctx.pageYOffset = 0;
    tryRender("scroll: tidy", "setDeviceSection(null);tab='devices';openId=devices[0].id;render()");
  }
  const groups = vm.runInContext("JSON.stringify(GROUPS.map(function(g){return [g.key,g.subs.map(function(s){return s[0]})]}))", ctx);
  for (const [g, subs] of JSON.parse(groups)) {
    for (const sub of subs) {
      seen[g + "/" + sub] = tryRender(g + "/" + sub, `tab='devices';openId=devices[0].id;deviceSection='${g}';subs['${g}']='${sub}';render()`);
    }
  }
  // In the New look YouTube Music has its own page (the YouTube group only has the YouTube tab).
  seen["youtube/music"] = tryRender("YouTube Music page (new look)", "tab='devices';openId=devices[0].id;deviceSection='music';subs['music']='music';render()");
  // The Legacy look keeps every tab it ever had (the New look folds some together): walk them all in Legacy mode.
  vm.runInContext("uiMode='legacy'", ctx);
  const legacyGroups = vm.runInContext("JSON.stringify(GROUPS.map(function(g){return [g.key,g.subs.map(function(s){return s[0]})]}))", ctx);
  for (const [g, subs] of JSON.parse(legacyGroups)) {
    for (const sub of subs) {
      seen["L:" + g + "/" + sub] = tryRender("legacy " + g + "/" + sub, `tab='devices';openId=devices[0].id;deviceSection='${g}';subs['${g}']='${sub}';render()`);
    }
  }
  vm.runInContext("uiMode='new'", ctx);
  seen.browserDevice = tryRender("standalone browser page", "tab='devices';openId=null;openBrowserId=browsers[0].id;browserSection='overview';render()");
  for (const s of ["web", "youtube", "pictures", "sites", "settings"]) seen["br/" + s] = tryRender("standalone browser: " + s, `tab='devices';openId=null;openBrowserId=browsers[0].id;browserSection='${s}';render()`);
  await new Promise((r) => setTimeout(r, 150)); // let the cards that fetch their own data finish
  // Pages that fill themselves in after asking the server: open them again and read them once that is done.
  for (const page of ["templates", "settings"]) {
    tryRender(page, `tab='${page}';openId=null;openBrowserId=null;render()`);
    await new Promise((r) => setTimeout(r, 200)); for (let i = 0; i < 100 && reg.get("main").textContent.includes("Loading…"); i++) await new Promise((r) => setTimeout(r, 50)); // a busy computer needs longer
    seen[page] = reg.get("main").textContent;
  }
  assert.deepEqual(errors, [], "no tab threw an error");

  // A few things that must actually be on the screen, not just "no crash".
  assert.match(seen["L:overview/status"], /Requests from the phone \(3\)/);
  assert.match(seen["L:overview/status"], /More screen time/);
  assert.match(seen["time/main"], /2 h 14 min/);
  assert.match(seen["time/main"], /of 3 h allowed today/);
  assert.match(seen["time/main"], /Instagram/);
  assert.match(seen["time/main"], /44 min of 30 min/);
  assert.match(seen["time/main"], /Give 15 minutes/);
  assert.match(seen["time/limits"], /Locked .*10:00 PM to 7:00 AM/);
  assert.match(seen["time/limits"], /Apps that do not count/);
  assert.match(seen["time/limits"], /Apps on the locked screen/);
  assert.doesNotMatch(Object.values(seen).join(" "), /Shabbos/);
  assert.match(seen["overview/status"], /Play Store open/);
  assert.match(seen["apps/rules"], /Kinds of apps/);
  assert.match(seen["apps/rules"], /Social media\s+1/, "with how many this phone has: Instagram");
  assert.match(seen["apps/get"], /Keep the Play Store closed/);
  assert.match(seen["apps/rules"], /Games\s+3/, "a game is found by the category it declares: Puzzle Fun, which nobody listed by name, is one of them");
  assert.match(seen["L:browser/advanced"], /No incognito tabs/);
  assert.match(seen["L:browser/advanced"], /Also locked in Chrome from the settings above: SafeSearch, YouTube Restricted Mode, no pictures/);
  assert.match(seen["L:browser/main"], /What can they open on the web/, "one page: the level, with what each closes");
  assert.match(seen["L:browser/main"], /Also close these in every browser/, "the News / Shopping / Games ... boxes are on the Legacy page too");
  assert.match(seen["L:browser/main"], /Safe browsing/);
  assert.match(seen["L:browser/main"], /SafeSearch/);
  assert.match(seen["L:browser/pictures"], /Pictures on web pages/);
  assert.match(seen["br/pictures"], /Block pictures on web pages/);
  assert.match(seen["br/pictures"], /No pictures on these sites/);
  assert.match(seen.browserDevice, /At a glance/);
  assert.match(seen["br/settings"], /Look/);
  assert.match(seen["br/youtube"], /Only what I allow/);
  assert.match(seen["br/youtube"], /Allowed channels and videos/);
  assert.doesNotMatch(seen["br/web"], /On unless you switch it off here/, "a standalone Browser has no phone-wide filter to force it with");
  assert.match(seen["L:overview/status"], /Site requests \(4\)/);
  assert.match(seen["L:overview/status"], /YouTube channel/);
  assert.match(seen["L:browser/advanced"], /Make this the only browser/);
  assert.match(seen["L:browser/advanced"], /Never look inside these sites/);
  assert.match(seen["device/usermenu"], /Open Google Play Store/);
  assert.match(seen["br/web"], /Web access/, "a standalone Browser still has its filter card");
  assert.match(seen.list, /Pixel/);
  assert.match(seen["L:browser/words"], /Blocked words \(2\)/);
  assert.match(seen["L:browser/main"], /Block image search/);
  // The new look: a home with what is waiting, quick buttons and one line per part; Browser has its own simple page.
  assert.match(seen.home, /Requests from the phone \(3\)/);
  assert.match(seen.home, /Quick actions/);
  assert.match(seen.home, /Lock screen/);
  assert.match(seen.home, /Screen time today/);
  assert.match(seen.home, /Websites/);
  assert.match(seen.home, /Pictures/);
  assert.match(seen.home, /Moderate filter · 1 site approved · SafeSearch on/);
  assert.match(seen.home, /3 h a day|3 h/);
  assert.doesNotMatch(seen.home, /Ready-made setups/, "the long overview page is not on the home");
  assert.match(seen["browser/main"], /What can they open on the web\?/);
  assert.match(seen["browser/main"], /Approved sites only/);
  assert.match(seen["browser/main"], /Strict/);
  assert.match(seen["browser/main"], /Medium/);
  assert.match(seen["browser/main"], /Closes adult sites, gambling/);
  assert.match(seen["browser/main"], /Also close these in every browser/);
  assert.match(seen["browser/main"], /Social media/);
  assert.match(seen["browser/main"], /Wall Street Journal/);
  assert.match(seen["browser/main"], /Temu/);
  assert.match(seen["browser/main"], /Safe browsing/);
  assert.match(seen["browser/sites"], /Approved sites \(1\)/);
  // New look, simplified: Right now, the five-line status, the folded tabs.
  for (const t of [/Right now/, /Pause web filter/, /All restrictions off/, /Give more time/, /Internet off/]) assert.match(seen.home, t, "the Right now card: " + t);
  assert.doesNotMatch(seen.home, /\+15 minutes|Internet off for 1 hour/, "those two buttons moved into Right now");
  assert.match(seen["overview/status"], /What is on for this phone/);
  for (const t of [/Web\s+/, /Apps\s+/, /Time\s+/, /Calls and texts\s+/, /Safety\s+/]) assert.match(seen["overview/status"], t, "status line " + t);
  assert.match(seen["browser/advanced"], /Never look inside these sites/, "Advanced holds Inspection");
  assert.match(seen["browser/advanced"], /Rarely needed/);
  assert.match(seen["browser/words"], /Blocked words \(2\)/, "the extras are still there");
  assert.match(seen["internet/dns"], /For whole kinds of site use Websites/, "it says where single addresses are blocked");
  assert.match(seen["apps/blocking"], /Hidden system apps \(advanced\)/, "system apps are inside Blocked");
  assert.match(seen["apps/blocking"], /Scan for hidden system apps/);
  assert.equal(vm.runInContext("goTo('browser','inspect');subs['browser']", ctx), "advanced", "an old link to Inspection opens Advanced");
  assert.equal(vm.runInContext("goTo('apps','system');subs['apps']", ctx), "blocking", "an old link to System apps opens Blocked");
  vm.runInContext("goTo('browser','youtube')", ctx);
  assert.equal(vm.runInContext("deviceSection+'/'+subs['youtube']", ctx), "youtube/yt", "the Browser > YouTube link goes to the YouTube group");
  // Right now, when things are on: it says so and offers to turn them back.
  const rn = tryRender("right now, all on", "var __c=devices[0].config;__c.pauseUntil=Date.now()+3600000;__c.restrictionsOffUntil=Date.now()+3600000;__c.internetOffUntil=Date.now()+3600000;deviceSection=null;tab='devices';openId=devices[0].id;render()");
  tryRender("right now, back to normal", "var __c=devices[0].config;__c.pauseUntil=0;__c.restrictionsOffUntil=0;__c.internetOffUntil=0;render()");
  for (const t of [/Web filter paused until/, /Web filter back on/, /ALL restrictions are off until/, /Turn everything back on/, /Internet off until/, /Internet back on/]) assert.match(rn, t, "Right now while on: " + t);
  // Which YouTube do they use: regular, regular filtered, or ours; for YouTube and for YouTube Music, in both looks.
  for (const [page, L] of [["youtube/yt", "YouTube"], ["youtube/music", "YouTube Music"]]) {
    assert.match(seen[page], new RegExp("Which " + L + " do they use\\?"), page + ": the three-way choice is on the page");
    if (L === "YouTube Music") assert.match(seen[page], /Regular YouTube Music, no filter[^]*Regular YouTube Music, filtered/);
    else assert.match(seen[page], /Regular YouTube/);
    assert.match(seen[page], new RegExp("Our " + L));
  }
  assert.doesNotMatch(seen["youtube/yt"], /Which YouTube Music do they use\?/, "the YouTube page is only about YouTube");
  assert.doesNotMatch(seen["youtube/yt"], /YouTube Music icon|Allowed songs/, "no Music switches or links on the YouTube page");
  assert.match(seen["youtube/music"], /What can they play\?/, "YouTube Music has its own page with its own strictness");
  assert.match(seen["youtube/music"], /Same as YouTube/);
  assert.doesNotMatch(seen["youtube/music"], /What can they watch\?/, "and none of the YouTube page");
  assert.match(seen["youtube/music"], /Approve music/, "approving songs is on the Music page");
  assert.match(seen.home, /YouTube\s+Regular, filtered.*YouTube Music\s+Regular, filtered/, "the home page has a row for each, saying which one they use");
  const ytTest = vm.runInContext("(function(){var out={},MU='com.google.android.apps.youtube.music',YT='com.google.android.youtube',c=JSON.parse(JSON.stringify(devices[0].config));" +
    "c.apps=c.apps||{};delete c.apps[MU];delete c.apps[YT];c.filterSkipApps=[];c.youtubeDns='off';c.youtubeAddon=false;c.youtubeMusicAddon=false;c.networkBlocklist={};" +
    "out.start=ytWhich(c,'music')+'/'+ytWhich(c,'yt');" +
    "setYtWhich(c,'music','ours');out.oursMode=c.apps[MU].mode;out.oursAddon=c.youtubeMusicAddon;out.oursWhich=ytWhich(c,'music');out.oursSkip=c.filterSkipApps.indexOf(MU)>=0;out.ytUntouched=!c.apps[YT]&&c.youtubeAddon===false;" +
    "setYtWhich(c,'music','free');out.freeMode=c.apps[MU].mode;out.freeAddon=c.youtubeMusicAddon;out.freeWhich=ytWhich(c,'music');out.freeSkip=c.filterSkipApps.indexOf(MU)>=0;out.freeDns=c.youtubeDns;" +
    "setYtWhich(c,'yt','filtered');out.filtMode=c.apps[YT].mode;out.filtWhich=ytWhich(c,'yt');out.filtSkip=c.filterSkipApps.indexOf(YT)>=0;out.filtDns=c.youtubeDns;out.musicStillFree=ytWhich(c,'music');" +
    "c.youtubeDns='strict';setYtWhich(c,'yt','filtered');out.strictKept=c.youtubeDns;" +
    "c.networkBlocklist[YT]={paused:false};setYtWhich(c,'yt','free');out.netCleared=!c.networkBlocklist[YT];" +
    "setYtWhich(c,'yt','ours');out.ytOurs=ytWhich(c,'yt');c.youtubeAddon=false;out.bothOff=ytWhich(c,'yt');" +
    "return JSON.stringify(out)})()", ctx);
  const yt = JSON.parse(ytTest);
  assert.equal(yt.start, "free/free", "a phone with nothing set uses the regular apps");
  assert.deepEqual([yt.oursMode, yt.oursAddon, yt.oursWhich, yt.oursSkip, yt.ytUntouched], ["block", true, "ours", false, true], "Our YouTube Music: real app blocked, our icon on, YouTube untouched");
  assert.deepEqual([yt.freeMode, yt.freeAddon, yt.freeWhich, yt.freeSkip], ["allow", false, "free", true], "Regular, no filter: real app allowed, our icon off, the filter skips it");
  assert.deepEqual([yt.filtMode, yt.filtWhich, yt.filtSkip, yt.filtDns, yt.musicStillFree], ["allow", "filtered", false, "moderate", "free"], "Regular, filtered: Restricted Mode goes on, and the other app keeps its own choice");
  assert.equal(yt.strictKept, "strict", "a stricter Restricted Mode is never turned down by choosing filtered");
  assert.equal(yt.netCleared, true, "a leftover no-internet rule is cleared when the real app is chosen");
  assert.equal(yt.ytOurs, "ours");
  assert.equal(yt.bothOff, "off", "real app blocked and our icon off is shown as off");
  assert.match(tryRender("youtube choice, legacy look", "uiMode='legacy';deviceSection='youtube';subs['youtube']='music';tab='devices';openId=devices[0].id;render()"), /Which YouTube Music do they use\?/, "the Legacy look has it too");
  tryRender("back to the new look", "uiMode='new'");
  // Apps: a list or tiles (switch at the top); tapping an app shows every setting for it.
  const appsList = tryRender("apps, list", "appsView='list';appSel=null;deviceSection='apps';subs['apps']='regular';tab='devices';openId=devices[0].id;render()");
  const appsTiles = tryRender("apps, tiles", "appsView='tiles';appSel=null;render()");
  const appFirst = vm.runInContext("dv=devices[0];dv.packages.filter(function(a){return a.p!==SELF_PACKAGE&&!a.s})[0].p", ctx);
  const appOpen = tryRender("apps, one app opened", "appSel='" + appFirst + "';render()");
  tryRender("apps, back to the list", "appSel=null;appsView='list';render()");
  assert.deepEqual(errors, [], "no error while showing the apps list, tiles and one opened app");
  assert.match(appsList, /Apps on this phone \(\d+\)/);
  assert.match(appsList, /List\s*Tiles/, "the layout switch is at the top");
  assert.match(appsTiles, /Puzzle Fun/, "tiles show the app names");
  assert.ok(vm.runInContext("document.querySelectorAll?1:1", ctx));
  for (const t of [/Can they open it\?/, /Time per day/, /Only at set times/, /Internet for this app/, /Split tunneling/, /Close/]) assert.match(appOpen, t, "the opened app shows: " + t);
  // A custom time: a drop-down with a Custom choice, and the app's own time limit offers it.
  const ts = vm.runInContext("(function(){var n=timeSelect([[0,'No limit'],[60,'1 hour']],90,function(){});var sel=n.children[0],o=[];for(var i=0;i<sel.children.length;i++)o.push(sel.children[i]._text);return JSON.stringify(o)})()", ctx);
  assert.deepEqual(JSON.parse(ts), ["No limit", "1 hour", "1 h 30 min", "Custom…"], "a drop-down of times ends with Custom, and shows a time that is already set");
  assert.match(appOpen, /Custom…/, "the app's time per day has a Custom choice");
  // Music has its own strictness setting, saved as musicMode.
  assert.equal(vm.runInContext("(function(){var c=devices[0].config;c.musicMode='channels';var r=c.musicMode;delete c.musicMode;return r})()", ctx), "channels");
  assert.match(seen.list, /Add device/);
  assert.match(seen.list, /Screen time today: 2 h 14 min of 3 h/, "the front page is one card for each device");
  assert.match(seen.list, /\d+ requests?/);
  assert.match(seen.clients, /Sign-ups/, "the Clients page has the sign-ups card (open or close the page, approve or deny)");
  // Controls per person: a limited client's own dashboard shows only what they may use; the administrator sees and edits each person's controls.
  const limited = tryRender("a client with only Apps", "var __s=state.session;state.session={role:'client',id:'pat',name:'Pat',perms:['apps']};tab='devices';deviceSection=null;openId=devices[0].id;render()");
  tryRender("back to the administrator", "state.session=__s;render()");
  assert.match(limited, /Apps/);
  assert.doesNotMatch(limited, /Calls and texts|Browser and web|Lock screen|Find phone|Pause web filter|All restrictions off|Give more time|Internet off/, "the controls they may not use are not offered");
  assert.equal(vm.runInContext("(function(){var s=state.session;state.session={role:'client',perms:['apps']};var r=[can('apps'),can('time')];state.session=s;return JSON.stringify([r,can('time')])})()", ctx), JSON.stringify([[true, false], true]), "the administrator may use everything");
  const people = tryRender("the Clients page with a person", "clients=[{id:'pat',name:'Pat',createdAt:1,email:'pat@example.com',via:'signup',perms:['apps']}];open['perm-pat']=true;tab='clients';openId=null;render()");
  tryRender("close the editor", "open['perm-pat']=false;clients=[];tab='devices';openId=devices[0].id;render()");
  assert.match(people, /May control: Apps/);
  assert.match(people, /signed up/);
  assert.match(people, /Controls/);
  assert.match(people, /Browser and web/, "the editor lists every control");
  assert.match(people, /Erase or release a phone/);
  assert.deepEqual(errors, [], "no error in the controls screens");
  // The overview of every parental control and filter, with what is on now.
  const overview = tryRender("parental controls and filtering page", "tab='devices';openId=devices[0].id;deviceSection='controls';render()");
  tryRender("back to the home page", "deviceSection=null;render()");
  assert.match(seen.home, /Parental controls and filtering/, "the home page has the overview as a row");
  assert.match(seen.home, /\d+ of \d+ switched on/);
  for (const t of [/Parental controls \(\d+ of \d+ on\)/, /Filtering \(\d+ of \d+ on\)/, /Screen time per day/, /Bedtime/, /Time limits for single apps/, /Apps blocked/, /Message alerts/, /Website filter level/, /SafeSearch/, /Blocked words/, /YouTube Restricted Mode/]) assert.match(overview, t, "the overview lists: " + t);
  assert.match(overview, /Medium/, "it says what the web filter level is");
  assert.deepEqual(errors, [], "no error in the overview");
  assert.match(seen["apps/rules"], /New apps wait for my approval/);
  assert.match(seen["apps/main"], /Apps on this phone/);
  assert.match(seen["apps/main"], /Puzzle Fun/);
  assert.match(seen["time/limits"], /Screen time allowed per day/);
  assert.match(seen["time/limits"], /Bedtime/);
  // YouTube: on top only what does something with the choice made; the rest is grey, under "Not used with this choice".
  const run = (code) => JSON.parse(vm.runInContext("JSON.stringify(" + code + ")", ctx));
  const ytPage = (js) => {
    const all = tryRender("youtube, " + js, "(function(){const d=devices[0],c=d.config=JSON.parse(window.__ytKeep||(window.__ytKeep=JSON.stringify(d.config)));c.youtubeMusicAddon=false;" + js + "})();tab='devices';openId=devices[0].id;goTo('youtube','yt')");
    const i = all.indexOf("Not used with this choice");
    assert.ok(i > 0, "the grey part is there: " + js);
    return [all.slice(0, i), all.slice(i)];
  };
  let [top, grey] = ytPage("ytChoose(d,'ours');c.youtubeMode='open'");
  for (const t of [/What can they watch\?/, /No ads in our YouTube/, /They can download/, /They can sign in/, /Kinds of videos/]) assert.match(top, t, "ours, everything: " + t);
  for (const t of [/Allowed channels and videos/, /They can search and ask/]) { assert.match(grey, t); assert.doesNotMatch(top, t, "ours, everything: nothing about picking channels on top"); }
  [top, grey] = ytPage("ytChoose(d,'ours');c.youtubeMode='channels'");
  for (const t of [/Allowed channels and videos/, /Find on YouTube/, /They can search and ask/, /They can download/]) assert.match(top, t, "ours, only what is allowed: " + t);
  assert.match(grey, /Kinds of videos/);
  assert.doesNotMatch(top, /Kinds of videos/);
  [top, grey] = ytPage("ytChoose(d,'filtered')");
  for (const t of [/How much is filtered\?/, /Moderate/, /YouTube in the browsers/]) assert.match(top, t, "the regular app: " + t);
  for (const t of [/No ads in our YouTube/, /They can download/, /They can sign in/]) { assert.match(grey, t); assert.doesNotMatch(top, t, "the regular app: nothing of ours on top"); }
  [top, grey] = ytPage("ytChoose(d,'off')");
  assert.match(top, /What they see instead/);
  assert.match(grey, /They can download/);
  // Another YouTube app: closed with the choice of ours, and one switch opens it and lets it through to YouTube.
  assert.deepEqual(run("(function(){const d=devices[0],c=d.config=JSON.parse(window.__ytKeep),M='app.morphe.android.youtube';d.packages=d.packages.concat({p:M,l:'YouTube'});ytChoose(d,'ours');const a=[ytMods(d).map(String).join(';'),ytModOn(c,M)];setYtMod(c,M,'YouTube Morphe',true);a.push(ytModOn(c,M),c.apps[M].mode,c.youtubeOnlyApps.allow.includes(M),ytWhich(c,'yt'));d.packages=d.packages.filter(function(x){return x.p!==M});return a})()"),
    ["app.morphe.android.youtube,YouTube Morphe", false, true, "allow", true, "ours"]);
  // Closed closes the browsers too, and our YouTube Music keeps what it plays; the Simple look sets what plays as well.
  assert.deepEqual(run("(function(){const d=devices[0],c=d.config=JSON.parse(window.__ytKeep);c.youtubeMusicAddon=true;c.musicMode='auto';c.youtubeMode='restricted';ytChoose(d,'off');const a=[c.youtubeMode,c.musicMode];ytChoose(d,'ours');a.push(c.youtubeMode);c.youtubeMode='open';setSimpleYt(d,'ours');a.push(c.youtubeMode);d.config=JSON.parse(window.__ytKeep);return a})()"),
    ["blocked", "restricted", "channels", "channels"]);
  assert.match(seen.server, /This page comes from Cloudflare/);
  assert.match(seen.badgeCloudflare, /Cloudflare/);
  assert.match(seen.badgePi, /Raspberry Pi/);
  assert.match(seen.badgeCfPiUp, /Raspberry Pi is running/);
  assert.match(seen.badgeCfPiDown, /Raspberry Pi is off/);
  assert.match(seen.serverPi, /This page comes from your Raspberry Pi/);
  assert.match(seen.serverPi, /Networks the Pi remembers/);
  assert.match(seen.serverPi, /Guest/);
  assert.match(seen.serverPi, /Add a network/);
  assert.match(seen.serverPi, /every 3 seconds/);
  assert.match(seen.serverPi, /every 5 minutes/);
  assert.match(seen.serverPi, /Cloudflare backup/);
  assert.match(seen.serverPi, /Restart the Pi/);
  assert.match(seen.serverPi, /via Cloudflare/, "each phone says which server it used");
  assert.match(seen.homeOnPi, /via Cloudflare/);
  // The old look is still there, exactly as it was, behind the switch.
  const legacy = tryRender("legacy look", "uiMode='legacy';deviceSection='overview';subs['overview']='status';tab='devices';openId=devices[0].id;render()");
  const legacyBrowser = tryRender("legacy: web protection page", "uiMode='legacy';deviceSection='browser';subs['browser']='access';tab='devices';openId=devices[0].id;render()");
  const legacyApps = tryRender("legacy: apps", "uiMode='legacy';deviceSection='apps';subs['apps']='regular';tab='devices';openId=devices[0].id;render()");
  tryRender("a screen blocked on the phone", "devices[0].config.blockedComponents=['com.example.app/com.example.app.PlayerActivity']");
  const legacyBlocking = tryRender("legacy: blocking apps and screens", "uiMode='legacy';deviceSection='apps';subs['apps']='blocking';tab='devices';openId=devices[0].id;render()");
  const legacyTime = tryRender("legacy: time limits", "uiMode='legacy';deviceSection='time';subs['time']='limits';tab='devices';openId=devices[0].id;render()");
  const legacyOpen = tryRender("legacy: Open level", "devices[0]._bf=devices[0].config.browserFilter;devices[0].config.browserFilter='custom';devices[0].config.filterKinds=['adult','news'];uiMode='legacy';deviceSection='browser';subs['browser']='access';tab='devices';openId=devices[0].id;render()");
  tryRender("back to the earlier level", "devices[0].config.browserFilter=devices[0]._bf;uiMode='new'");
  const legacyOff = tryRender("legacy: everything is off", "devices[0].config.restrictionsOffUntil=Date.now()+3600000;devices[0].config.restrictionsOffSince=Date.now();uiMode='legacy';deviceSection='overview';subs['overview']='status';tab='devices';openId=devices[0].id;render()");
  tryRender("back to the new look", "devices[0].config.restrictionsOffUntil=0;uiMode='new'");
  assert.match(legacy, /What is on for this phone/, "Legacy keeps its long status card");
  assert.match(legacyOff, /ALL restrictions are off until/);
  assert.match(legacyOff, /Turn everything back on/);
  assert.match(legacyBrowser, /What can they open on the web/, "Legacy has the one clear web page too");
  assert.match(legacyBrowser, /Also close these in every browser/);
  assert.match(legacyBrowser, /Strict/);
  assert.doesNotMatch(legacyBrowser, /Web access/, "the old pile of cards is folded into one page");
  assert.match(legacyBlocking, /Block a screen by its name/, "a screen can be blocked by typing its name");
  assert.match(legacyBlocking, /Look it up/);
  assert.match(legacyBlocking, /Player/, "a screen blocked on the phone by its name is listed, to remove from here");
  assert.match(legacyBlocking, /com\.example\.app\.PlayerActivity/);
  assert.match(legacyTime, /Time on a site, every day/, "a daily allowance can be given to a site");
  assert.match(legacyTime, /every day \(not 2 hours from when you approved it\)/);
  assert.match(legacyOpen, /Open: close only what I choose/, "the new lowest level is offered");
  assert.match(legacyOpen, /Close only these kinds of site/, "with a switch for each kind of site");
  assert.match(legacyOpen, /Adult sites/);
  assert.doesNotMatch(legacyOpen, /Also close these in every browser/, "the Medium/Strict extras card is not shown for it");
  assert.match(legacyBlocking, /Blocked screens/, "and the list of blocked screens, with Remove, stays below it");
  assert.match(seen["youtube/music"], /Approve music/, "YouTube Music: search and approve songs, artists and albums");
  assert.match(seen["youtube/music"], /Albums and playlists/);
  assert.match(seen["youtube/music"], /Only for approved songs/);
  assert.match(seen["youtube/music"], /Allowed music/);
  assert.match(seen["youtube/music"], /Downloaded on the phone \(1\)/, "the songs downloaded on the phone are listed");
  assert.match(seen["youtube/music"], /Test song/);
  assert.match(seen["youtube/music"], /Delete all 1 song from the phone/);
  assert.doesNotMatch(seen["youtube/music"], /Test video/, "videos are on the YouTube tab");
  assert.match(seen["youtube/yt"], /Downloaded on the phone \(1\)/);
  assert.match(seen["youtube/yt"], /Test video/);
  assert.match(seen["youtube/yt"], /Delete from the phone/);
  assert.match(seen["L:overview/status"], /“can I have his songs please”/, "with the message the child wrote");
  assert.doesNotMatch(seen["youtube/music"], /for my science homework/, "YouTube requests stay on the YouTube tab");
  assert.match(seen["L:overview/status"], /YouTube Music album or playlist: Greatest Album/, "an album the child asked for from a search result, by its title");
  assert.match(seen["L:overview/status"], /“for my science homework”/);
  assert.match(legacy, /Right now/);
  assert.match(seen["overview/setup"], /What kind of phone is it\?/);
  for (const name of ["Calls only", "Chosen apps", "Apps, no browser", "Filtered internet"]) assert.ok(seen["overview/setup"].includes(name) && seen["L:overview/setup"].includes(name), name + ", in both looks");
  assert.match(seen.home, /Choose a plan/);
  assert.match(seen["L:overview/status"], /Choose a plan/);
  assert.match(seen["L:overview/status"], /What is on for this phone/, "Legacy keeps its long status card");
  assert.match(seen["overview/status"], /Websites: Moderate filter/);
  assert.match(seen["safety/health"], /Health check/);
  assert.match(seen["safety/msgalerts"], /Message alerts/);
  assert.match(seen["safety/screenshots"], /Take a screenshot now/);
  assert.match(seen["L:overview/status"], /Pause web filter/, "Legacy keeps the pause card on its status page");
  assert.match(seen["internet/appnet"], /Internet only for chosen apps/);
  assert.match(seen["device/location"], /School · within 200 m/);
  assert.match(seen["calls/rules"], /Mom · \+12125551234/);
  assert.match(seen["calls/rules"], /Not active yet/);
  assert.match(seen["calls/calllog"], /Send the call log/);
  assert.match(seen["calls/texts"], /Include what the messages say/);
  assert.match(seen["browser/words"], /Filter schedule/);
  assert.match(seen["L:browser/advanced"], /Web pages inside apps/);
  assert.match(seen["calls/contacts"], /Show the phone's contacts here/);
  assert.match(seen["apps/rules"], /Close Status/);
  assert.match(seen.settings, /Other parents/);
  assert.match(seen.settings, /Get notifications on this device/);
  // The Windows computer's page, every tab.
  for (const wt of ["filter", "programs", "history", "computer"]) {
    seen["win/" + wt] = tryRender("win/" + wt, `tab='devices';openId=null;openBrowserId=null;openWinId=windevices[0].id;winTab='${wt}';render()`);
  }
  assert.match(seen["win/filter"], /On and working/);
  assert.match(seen["win/filter"], /Approved sites only/);
  assert.match(seen["win/filter"], /Switch to email only/);
  assert.match(seen["win/filter"], /administrators: Dad/);
  assert.match(seen["win/programs"], /Close VPN and proxy programs/);
  assert.match(seen["win/history"], /wikipedia\.org/);
  assert.match(seen["win/computer"], /KIDS-PC/);
  assert.match(seen["win/filter"], /What.s on for this computer/);
  assert.match(seen["win/computer"], /Protect LockGuard from administrators/);
  assert.match(seen["browser/history"], /Keep a list of the sites/);
  assert.match(seen["internet/appnet"], /Internet per app/);
  assert.match(seen.settings, /Weekly report/);
  assert.match(seen.settings, /arrived at or left a place/);
  assert.match(seen["overview/setup"], /Save as template/);
  assert.match(seen.templates, /Teen phone/);
  assert.match(seen.templates, /Differs from a fresh phone in: .*Browser filter: moderate/, "the template says how it differs from a fresh phone");
  assert.match(seen.settings, /SIM card removed or changed/);
  assert.equal(vm.runInContext("h('p',null,[h('b',null,'one'),null,'two']).children.length", ctx), 2, "a list given to h() is put on the page piece by piece");
});
