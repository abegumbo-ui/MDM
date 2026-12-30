# Family MDM phone setup (Windows program)

`FamilyMdmSetup.exe` makes a phone managed by the Family MDM app with a USB cable, the way Netspark's installer does.
It is one small file (about 35 KB). It needs nothing installed: it uses Google's own `adb` (it downloads it, about 10 MB, if
the computer does not have it) and the Family MDM app (it downloads the newest one from this project's GitHub release, and
checks it against the published checksum).

## Use
1. On the phone: Settings > About phone > tap *Build number* 7 times; then Settings > Developer options > **USB debugging** on.
2. Plug the phone into the computer. On the phone tap **Allow** (tick *Always allow*).
3. On the dashboard: Add device > Enrollment code. **The code is required**: setup checks it with the dashboard (the Pi, then
   Cloudflare) before it touches the phone, and does not start without a code the dashboard knows.
4. Open `FamilyMdmSetup.exe`: (1) type the code, (2) plug the phone in: it shows up by itself. The window lists what is fine and what is in the way.
   Cloned-app spaces (Dual Messenger), Secure Folder, Private Space and similar each get a **Remove** button; it shows what is
   inside, says it is deleted permanently, and needs a tick plus a click on *Delete permanently*. (3) **Set up the phone**.
5. At the end the app is started with the code, so it joins the dashboard by itself; setup waits until the dashboard confirms it.

## What it does (and in what order)
1. Finds or downloads `adb`; waits for exactly one phone (it refuses to run when two are plugged in).
2. Checks the enrollment code with the dashboard. Then looks at the phone: refuses when another app already manages it, or when it
   has extra spaces (cloned apps, Secure Folder, guest, work profile); those are removed from the window first.
3. Installs the app.
4. Android will not hand over management while the phone has accounts. So it switches off **only the account services of
   accounts that exist** (for example Google, Samsung account), writing the list to `switched-off.txt` first.
5. Runs `dpm set-device-owner`. On Android 14 and newer it restarts the phone once and tries again (you may have to unlock it).
6. **Switches the account services straight back on** and checks that they are on. This also happens when anything fails.
7. Starts the app with your code.

## If something goes wrong
- *Repair a stopped setup* (link on the last step, or `FamilyMdmSetup.exe --restore`) switches on whatever an interrupted run left off.
  The next normal run does this first by itself.
- The log is `%LOCALAPPDATA%\FamilyMDMSetup\setup.log` (link *Open the log file*).

## Command line
`FamilyMdmSetup.exe --cli --code CODE [--dry-run] [--apk file.apk] [--serial SERIAL]` (the code is required unless --dry-run),
`--restore`, `--selftest` (checks the reading of phone output against copies of real phone output).

## Build
`powershell -ExecutionPolicy Bypass -File windows\FamilyMdmSetup\build.ps1` (uses the C# compiler that comes with Windows).
GitHub builds it too (`windows-setup.yml`) and puts `FamilyMdmSetup.exe` on the *Latest agent build* release.

The logo is drawn by `Logo.cs`, from the same shapes as the phone app's icon; `make-icon.ps1` makes `app.ico` from it.
`build.ps1 -TestHooks` makes a copy that shows one screen with made-up values: `--preview code|code-bad|phone-none|phone|phone-blocked|run-ready|run-busy|run-failed|run-done`.

## Tested
- Reading of the phone's output (`--selftest`, against copies of real phone output).
- The whole flow against a pretend adb that behaves like a phone with a Google and a Samsung account (`test/run-flow-tests.ps1`, 18 checks, also run on every build): the account services of the existing accounts go off BEFORE set-device-owner and come back on right after; a failure still puts them back; a phone that is already ours, managed by another app, or has two users is handled; "only check" changes nothing; "put things back" repairs an interrupted run.
- A read-only run and a switch-off/put-back of one account service on a real phone (the Samsung A16).
- The real hand-over on a phone that was not managed (Samsung A16, Android 16, no accounts, 2026-12-29).
