// The Administrator screen with no dashboard (or no internet): the dashboard page itself (src/ui.js), drawn here, with
// every request it makes answered by the built-in server (server.js) instead of the internet. After each change the
// phone checks in with the built-in server at once, so the change is on the phone a moment later.
import { call, ready, currentConfig } from "./server.js";
import { dashboardPage } from "./src/ui.js";

const boot = document.getElementById("boot");
try {
  const s = await ready;
  const realFetch = window.fetch.bind(window);
  window.fetch = (input, init = {}) => {
    const u = new URL(typeof input === "string" ? input : input.url, location.href);
    if (u.origin === location.origin && u.pathname.startsWith("/api/")) {
      const p = call(u.pathname + u.search, init);
      if (String(init.method || "GET").toUpperCase() !== "GET") {
        // The phone applies it now (and, when it has a dashboard, keeps the change to send up when it is back online).
        p.then(() => currentConfig()).then((cfg) => {
          try { window.LockGuardLocal.syncNow(cfg); } catch (e) { /* the phone checks in by itself soon anyway */ }
        });
      }
      return p;
    }
    return realFetch(input, init);
  };
  const html = dashboardPage();
  const style = html.match(/<style>([\s\S]*?)<\/style>/)[1];
  const body = html.match(/<body>([\s\S]*?)<script>/)[1];
  const script = html.match(/<script>([\s\S]*)<\/script>\s*<\/body>/)[1];
  const st = document.createElement("style");
  st.textContent = style;
  document.head.appendChild(st);
  document.body.innerHTML = body;
  location.hash = "#device/" + s.deviceId;
  const el = document.createElement("script");
  el.textContent = script;
  document.body.appendChild(el);
} catch (e) {
  boot.textContent = "The settings could not open: " + (e && e.message ? e.message : e);
  try { window.LockGuardLocal.failed(String(e && e.stack ? e.stack : e)); } catch (x) { /* nothing more to do */ }
}
