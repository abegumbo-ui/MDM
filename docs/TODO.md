# To do

## Make the GitHub repository private
Anybody can read the source while it is public, whatever the app itself hides. Making it private breaks these until they are moved, so they go first:

- [ ] App updates: phones fetch `version.json` and the APKs from the public `latest` release (`Updater.java`, `latestAgent` in `src/index.js`). Serve them from the Pi.
- [ ] Setup: the QR code, the Windows setup program and the phone-to-phone setup app download the first install from the same release.
- [ ] The Browser, Abe AI and Windows LockGuard updates (`update_url` and their own release files).
- [ ] The Pi updates itself from GitHub without a sign-in (`pi/self-update.sh`): it needs a read-only token.
- [ ] Block lists and models that builds or phones download from releases.
- [ ] Then switch the repository to private. Copies people already made stay theirs.

## Check on a real phone
- [x] "Remove LockGuard" on the setup screen (A16, Android 16, 2026-12-29: nothing left behind).
- [ ] Set up another manager app on a phone after that.
- [x] Release a phone, then bring it back with its reconnect code.
- [ ] The dashboard arrives on the phone after an update, and opens with no internet afterwards.
- [x] Which of our phones cannot prove the app is genuine (Health check says so).

## Undecided
- [ ] `TunnelStack.java`: finish it or drop it. Nothing uses it yet, and it is not committed.
- [ ] Refuse check-ins from phones that cannot prove the app is genuine. Now they are only reported and get no dashboard.

## Decided against
- An APK extractor of our own, and blocking other extractors.
