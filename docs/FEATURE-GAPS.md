# What other parental-control apps offer, and what we have (researched 2026-11-12)

Sources: Qustodio, Bark, MMGuardian, Kidslox, FamiSafe review and vendor pages; MB Smart's Android
portal docs (sites.google.com/view/mb-smart/android/android-portal); open-source Shorts/Reels blockers
(github.com/atick-faisal/Shorts-Blocker, F-Droid AwayDoomscrollin'). Vendor pages are marketing.

| Feature (who has it) | Us |
|---|---|
| App blocking, by app and by category (all) | Yes: per app, app groups (social, games, video, dating, shopping) |
| New apps blocked until approved (MB Smart "Whitelist Apps", Qustodio) | Yes: "New apps wait for you" |
| Screen time: daily limit, schedules, per-app limits, extra time (all) | Yes, plus weekend limit and School time (#209, #211) |
| Instant lock (Kidslox) | Yes, plus "internet off for a while" on phones and PCs (#209, #214) |
| Web filter categories, SafeSearch, YouTube restricted (all) | Yes |
| Web history (Qustodio; Bark limited) | Yes: Sites visited |
| In-app browser blocking (MB Smart "Teen-proof IAB mode") | Yes: Web pages inside apps |
| In-app blocks: parts of WhatsApp, Maps, Spotify, Lens... (MB Smart) | Yes: WhatsApp Status/Channels + **Tap to block** (any part of any app) |
| Shorts / Reels blocking (Focsy, Decafly, Shorts Blocker) | Yes via Tap to block |
| Message monitoring alerts: bullying, sexual, self-harm, predators (Bark, MMGuardian) | Yes: Message alerts (child is told) |
| **Search alerts** (Bark monitors web searches) | Yes: search alerts (#209) and a full searches list (#215) |
| Location, geofences, SOS (Bark, Qustodio, MMGuardian) | Yes |
| Calls: allow/block lists (MMGuardian) | Yes; SMS per-number blocking not possible on Android |
| **Alert when a new app is installed** (Qustodio, FamiSafe) | Yes |
| Hotspot / unknown sources / installs blocks (MB Smart) | Yes: Restrictions |
| **Camera block** | Yes (DevicePolicyManager.setCameraDisabled) |
| Ad blocking (MB Smart) | Yes: Block ads (#218) |
| Play Store / Spotify without pictures (MB Smart) | Not possible without inspection inside those apps |
| AI image blurring in browser (MB Smart Pro) | Not planned |
| Uninstall protection (all) | Yes: device owner |
| Requests from the child (MB Smart, Qustodio) | Yes: sites, apps, time, Play Store |
| Rewards / extra time (FamiSafe) | Yes |
| Screenshot on request | Yes (child is told) |

## Round 2 (Family Link, Norton, Canopy, Covenant Eyes)
- School time with lunch breaks (Family Link): we have school time, no breaks yet.
- Nude-photo detection (Canopy): built, on the phone.
- Search report (Norton, Covenant Eyes): built (#215).
- YouTube videos watched report (Norton, Covenant Eyes): built.

## Round 3 (2026-12-27: the apps themselves looked at, only to learn what they do; no code taken)
Google Family Link, Samsung Kids, Norton, Microsoft, FamiSafe, Kidslox, Qustodio, Canopy, MMGuardian, Boomerang, Covenant Eyes,
AirDroid Kids, Mobicip, OurPact. Not obtained: Bark, Net Nanny, Kaspersky. AirDroid Kids is packed (its code cannot be read);
for OurPact and AirDroid only the parent app was there.

| What (who has it) | Us |
|---|---|
| Limit for today only, end extra time early (Family Link) | Yes (#699) |
| Videos checked for nudity (Canopy) | Yes (#699), a few moments of each |
| Help button texts chosen people (MMGuardian, FamiSafe) | Yes (#699) |
| Told when an unknown number texts (Boomerang) | Yes (#699) |
| TikTok videos watched (Kidslox, FamiSafe) | Yes (#699): poster and caption read off the screen |
| Site closed by the Wi-Fi's own filter shown as that (nobody) | Yes (#699) |
| Driving speed alert (Microsoft, MMGuardian) | Built: `Driving.java`, `SpeedRules.java` |
| Where is the phone at a set time (Norton) | Built: `locationTimes`, `Whereabouts.java` |
| List of attempts to get around it (Covenant Eyes) | Built: `src/attempts.js` |
| "Where is the phone at 3:30" on a schedule (Norton) | Idea |
| Who wrote it and in which chat, in message alerts (MMGuardian) | Yes (#699): by the side of the screen, or the name above it |
| Notification with a bad picture taken away (Canopy) | Idea |
| Own private details typed into a site (Norton) | Idea |
| Clock changed (MMGuardian) | Not needed: the clock is locked while there are time rules |
| Listening through the microphone (AirDroid, FamiSafe) | Not built; the owner decides |

## Round 4: the managed-phone apps (MB Smart, GenTech, Techloq, Offline MDM; read 2026-12-27)

| What they do | Ours |
|---|---|
| Switch Google backup on again (all four): Android switches it off on every managed phone | Built: `ManagedPhone.java`, `phoneBackup` |
| Keep the time zone automatic too (NetSpark); say so when it is changed (MMGuardian) | Built: `ClockGuard.java` |
| "3 minutes left" for one app (FamiSafe) | Built: 5 minutes for an app, 2 for the phone and for extra time |
| USB port only charges (Offline MDM) | Built: `usbChargeOnly`, Android 12+ |
| Warn about private details in chats (Norton) | Built: `PrivateDetails.java` |
| Take notifications with nude pictures away (Canopy) | Built: `QuietSystem.java`, `noteImages` |
| Ask for device admin | Not needed on a managed phone: the manager is a device admin already. They use it for phones they do not manage: MB Smart as a weak fallback (locks the screen when someone tries to switch it off), GenTech to use Samsung Knox. For the simpler app |
| Wipe after wrong PINs, a removed SIM or days without use; a password that wipes (Offline MDM) | Not built; the owner decides |
