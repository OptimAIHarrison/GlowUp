# GlowUp

A fitness planner and accountability app, designed for phones first. Plain HTML, CSS and JavaScript, with an optional native wrapper (Capacitor) for Android and iPhone.

## Features
- **Today**: opens first, with an hour-by-hour timeline and a default day you can reuse
- **Planner**: 7 or 3 day time grid from 5 am to 9 pm, a repeating default week, and work, social and busy blocks (not scored)
- **Tracking**: cycling (duration, distance, location, notes), tennis, calisthenics, yoga, meditation, other
- **Challenge**: push-ups and sit-ups from 50 each, in sets of 10, adjustable, with timing worked out for you
- **Train**: workout builder, programmes, animated exercises, timers
- **Yoga**: Yoga With Adriene videos played in the app, plus your own favourites
- **Mind**: silent timer with chimes, or spoken guided practice
- **Progress**: XP, levels, streaks, badges, weekly check-in
- Light and dark mode

## 1. Put it on your phone as a web app (quickest)
1. Create a GitHub repository, for example `glowup`.
2. Upload everything in this folder, keeping the folder structure. Git is the reliable way, because hidden folders such as `.github` are easy to miss when dragging files:

       git init && git add . && git commit -m "GlowUp"
       git branch -M main
       git remote add origin https://github.com/YOUR-USERNAME/glowup.git
       git push -u origin main

3. **Settings → Pages → Deploy from a branch**, `main`, `/ (root)`.
4. Open `https://YOUR-USERNAME.github.io/glowup/` on your phone.
   iPhone: Safari, Share, **Add to Home Screen**. Android: Chrome menu, **Install app** or **Add to Home screen**.

GitHub Free needs a public repository for Pages. Only the code is published.

### Or host it on Railway
Push this folder to GitHub (`package.json` and `server.js` at the top level), deploy the repository in Railway, then use the service's **Settings → Networking → Generate Domain**. Railway runs `npm start`.

### Sync your phone and computer (Railway)
1. In Railway, press `Cmd K` or right-click the project canvas, create a **volume**, attach it to the GlowUp service and set the mount path to `/data`.
2. In the service's **Variables**, add `SYNC_KEY` with a long private passcode (12 characters or more). Never put it in GitHub.
3. Deploy the changes.
4. In GlowUp on the device with the data you want to keep: **Settings → Sync**, enter the passcode, **Turn on sync**.
5. Do the same on your other device and choose **Use the synced copy**.

Changes sync when you make them and when you open the app. Theme, voice and reminder choices stay on each device. Sync works in the web app served by this server, not on GitHub Pages or in the native builds.

## 2. Native app
The wrapper adds reminders while the app is closed, the phone's own speech engine and the share sheet.
**These builds have not been run or tested yet.** Expect to fix small things on the first build.

Change `appId` in `capacitor.config.json` to your own before publishing.

**Android, built by GitHub:** open the **Actions** tab, choose **Android app**, **Run workflow**. Download `glowup-debug-apk`, copy the APK to your phone and allow installing it. It is a test build, not a Play Store release, and a new build may need the old one uninstalled first (export a backup before you do).

**iPhone, on a Mac** (Node 22+, Xcode 26+):

    npm install
    npm run web
    npx cap add ios
    npx cap sync ios
    npx cap open ios

Before `npm run web`, set `HOSTED_URL` in `js/data.js` to your published web address, otherwise YouTube videos will not play in the iPhone app. Choose your signing team in Xcode, then run on your phone. The App Store needs a paid Apple developer account.

After changing the code, run `npm run sync`.

## Run locally
`python3 -m http.server`, then visit http://localhost:8000. Videos need the app to be served this way or hosted, not opened as a file.

## Logo and icons
| File | Use |
|---|---|
| `brand/logo*.svg`, `.png` | Logo: horizontal, stacked, dark and one-colour versions |
| `brand/mark.svg` | Symbol on its own |
| `brand/app-icon-1024.png` | App store icon |
| `brand/social-1200x630.png` | Link preview or social image |
| `favicon.svg`, `favicon.ico` | Browser tab |
| `icon-180.png`, `icon-192.png`, `icon-512.png`, `icon-maskable-512.png` | Home screen icons |
| `assets/` | Source images for native icons and splash screens |

Colours: blue `#1459d9`, peach `#ffb4a2`, coral `#ff8a70`, navy `#0d2140`. Wordmark: Bricolage Grotesque Bold.

The Android workflow generates the native icons from `assets/`. For iPhone, run `npx @capacitor/assets@3 generate --ios` after `npx cap add ios`.

## Customise
| What | Where |
|---|---|
| Exercises, yoga videos, meditation scripts | `js/data.js` |
| Starter week, goals, scoring, workout and challenge builder | `js/store.js` |
| Animations | `js/figure.js` |
| Icons | `js/icons.js` |
| Screens | `js/app.js` |
| Colours and fonts | `styles.css` (fonts in `fonts/`, SIL Open Font Licence) |

## Scoring
1 XP per active minute, +20 per planned session, +50 per day with every planned session done, +200 per week with all goals met. Rest days do not break a streak; missed or skipped sessions do.

## Limits
- Without sync, data stays on one device. Use **Settings → Export backup** to move it, including from the web app to the native app.
- In the web app, reminders only work while it is open. Use the calendar export otherwise.
- The voice is your phone's. An enhanced or premium voice sounds most natural.
- Not medical advice. Check with a doctor before starting if you have a health concern.
