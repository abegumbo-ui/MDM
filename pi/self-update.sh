#!/usr/bin/env bash
# The Pi updates itself: every 5 minutes (mdm-pi-update.timer, installed by install.sh) it asks GitHub for the newest
# version of the dashboard on the main branch and installs it, the way the phones update themselves. Nothing has to reach
# the Pi for this (no Tailscale, no computer on the same Wi-Fi): the Pi only reaches out to GitHub over HTTPS.
#
# Safety:
#   - only the project's own repository (GITHUB_REPO in /etc/mdm-pi.env), only the main branch;
#   - only a version whose checks passed on GitHub (every "build" and "test" that ran succeeded, at least one ran);
#   - the running version is kept, and if the new one does not answer within 30 seconds it is put back;
#   - the settings (/etc/mdm-pi.env) and the data are never touched;
#   - off switch: create /etc/mdm-pi-autoupdate-off (then only a deploy from the PC updates it).
# What it did is in the log:   journalctl -t mdm-update
set -u
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin

APP=/opt/mdm-pi
STATE=/var/lib/mdm-pi-update
log() { logger -t mdm-update "$*"; echo "$*"; }

[ "$(id -u)" = 0 ] || { echo "run as root"; exit 1; }
[ -f /etc/mdm-pi-autoupdate-off ] && exit 0
mkdir -p "$STATE"
exec 9>"$STATE/lock"
flock -n 9 || exit 0

REPO=$(sed -n 's/^GITHUB_REPO=//p' /etc/mdm-pi.env 2>/dev/null | head -n1)
[ -n "$REPO" ] || REPO=abegumbo-ui/MDM
case "$REPO" in */*) ;; *) log "bad GITHUB_REPO '$REPO'"; exit 1;; esac
API="https://api.github.com/repos/$REPO"
get() { curl -fsS --proto =https --max-time 30 -H 'User-Agent: mdm-pi-self-update' -H 'Accept: application/vnd.github+json' "$@"; }

SHA=$(get "$API/commits/main" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{const j=JSON.parse(s);if(/^[0-9a-f]{40}$/.test(j.sha))console.log(j.sha)}catch(e){}})')
[ -n "$SHA" ] || exit 0 # GitHub not reachable right now: try again next time
CUR=$(cat "$STATE/current" 2>/dev/null || true)
[ "$SHA" = "$CUR" ] && exit 0
[ "$SHA" = "$(cat "$STATE/bad" 2>/dev/null || true)" ] && exit 0 # this one failed to start before: wait for a newer one

# Only a version whose checks passed.
VERDICT=$(get "$API/commits/$SHA/check-runs?per_page=100" | node -e '
let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{
 try{const all=(JSON.parse(s).check_runs||[]).filter(r=>r.name==="build"||r.name==="test");
  // The same version is checked twice (main and the deploy branch). A check that passed once is enough: a stuck second copy held the Pi back.
  const runs=all.filter(r=>r.status==="completed"||!all.some(q=>q.name===r.name&&q.conclusion==="success"));
  if(runs.some(r=>r.status!=="completed"))return console.log("wait");
  if(runs.some(r=>r.conclusion!=="success"))return console.log("failed");
  console.log(runs.length?"ok":"wait")}
 catch(e){console.log("wait")}})')
if [ "$VERDICT" = "failed" ]; then log "$SHA: its checks failed on GitHub, not installing it"; echo "$SHA" > "$STATE/bad"; exit 0; fi
[ "$VERDICT" = "ok" ] || exit 0

log "installing $SHA (was ${CUR:-the version from the PC})"
WORK=$(mktemp -d /tmp/mdm-pi-update.XXXXXX)
trap 'rm -rf "$WORK"' EXIT
if ! get -L "https://codeload.github.com/$REPO/tar.gz/$SHA" -o "$WORK/src.tgz"; then log "download failed"; exit 0; fi
mkdir -p "$WORK/x" && tar -xzf "$WORK/src.tgz" -C "$WORK/x" || { log "the download is broken"; exit 0; }
TOP=$(find "$WORK/x" -mindepth 1 -maxdepth 1 -type d | head -n1)
[ -d "$TOP/src" ] && [ -d "$TOP/pi" ] && [ -f "$TOP/pi/install.sh" ] || { log "the download has no src/ and pi/"; exit 0; }

# Same shape as pi/deploy.ps1 makes: /tmp/mdm-pi-src with src/*.js, pi/ and VERSION. No settings file: the Pi keeps its own.
rm -rf /tmp/mdm-pi-src /tmp/mdm-pi.env
mkdir -p /tmp/mdm-pi-src/src
cp "$TOP"/src/*.js /tmp/mdm-pi-src/src/
cp -r "$TOP/pi" /tmp/mdm-pi-src/pi
rm -f /tmp/mdm-pi-src/pi/deploy.ps1
find /tmp/mdm-pi-src/pi -type f \( -name '*.sh' -o -name '*.service' -o -name '*.mjs' \) -exec sed -i 's/\r$//' {} +
printf '%s  self-updated %s\n' "${SHA:0:7}" "$(date '+%Y-%m-%d %H:%M')" > /tmp/mdm-pi-src/VERSION

# Nothing the Pi runs changed (a phone-only change): remember the version, but do not restart the server. Every restart is a few seconds in
# which phones get no answer and fall back to Cloudflare.
if [ -d "$APP/src" ] && diff -rq "$APP/src" /tmp/mdm-pi-src/src >/dev/null 2>&1 && diff -rq -x deploy.ps1 -x README.md "$APP/pi" /tmp/mdm-pi-src/pi >/dev/null 2>&1; then
  echo "$SHA" > "$STATE/current"
  log "$SHA changes nothing on the Pi: no restart"
  rm -rf /tmp/mdm-pi-src
  exit 0
fi

# Keep the running version to put back.
rm -rf "$STATE/prev" && mkdir -p "$STATE/prev"
cp -r "$APP/src" "$APP/pi" "$STATE/prev/" 2>/dev/null
[ -f "$APP/VERSION" ] && cp "$APP/VERSION" "$STATE/prev/"

if bash /tmp/mdm-pi-src/pi/install.sh >"$STATE/last-install.log" 2>&1; then
  echo "$SHA" > "$STATE/current"
  log "updated to $SHA"
else
  log "the new version did not start: putting the previous one back (see $STATE/last-install.log)"
  echo "$SHA" > "$STATE/bad"
  rm -rf "$APP/src" "$APP/pi"
  cp -r "$STATE/prev/src" "$STATE/prev/pi" "$APP/"
  [ -f "$STATE/prev/VERSION" ] && cp "$STATE/prev/VERSION" "$APP/VERSION"
  install -m 644 "$APP/pi/mdm-pi.service" /etc/systemd/system/mdm-pi.service
  systemctl daemon-reload
  systemctl restart mdm-pi.service
  for i in $(seq 1 30); do curl -fsS http://127.0.0.1:8787/healthz >/dev/null 2>&1 && { log "previous version running again"; break; }; sleep 1; done
fi
rm -rf /tmp/mdm-pi-src
