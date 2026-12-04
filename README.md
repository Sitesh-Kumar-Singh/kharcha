# Kharcha — voice expense tracker

Say what you spent ("466 Uber via UPI, 320 Swiggy dinner and 150 fruits in cash"), check the entries, save.
Free, works offline, no account, no server. Your data stays on your phone.

## What's in here

```
index.html              the app shell (all screens)
css/app.css             styles (light + dark mode)
js/parser.js            rule-based parser: amounts, payment, date, name, category, learning
js/app.js               screens, storage (localStorage), backup/restore, CSV export
sw.js                   service worker for offline use
manifest.webmanifest    makes it installable ("Add to Home Screen")
icons/                  app icons
tests/parser.test.js    parser tests: `node tests/parser.test.js`
```

## Put it online with GitHub Pages (free)

1. Sign in at github.com and create a new **public** repository, e.g. `kharcha`.
2. Click **Add file → Upload files** and drag in everything from this folder
   (keep the `css`, `js` and `icons` folders as folders). Commit.
3. Go to **Settings → Pages**. Under "Build and deployment" pick **Deploy from a branch**,
   branch **main**, folder **/ (root)**, and save.
4. After a minute your app is live at `https://<your-username>.github.io/kharcha/`.

Prefer the command line?

```bash
cd kharcha
git init && git add . && git commit -m "Kharcha v1"
git branch -M main
git remote add origin https://github.com/<your-username>/kharcha.git
git push -u origin main
# then enable Pages in Settings → Pages as in step 3
```

## Install it on your iPhone

1. Open your Pages link in **Safari** (not Chrome; iOS only installs web apps from Safari).
2. Tap **Share → Add to Home Screen → Add**.
3. Open Kharcha from the home screen. It runs full-screen and works offline.

## Voice input

- Tap the mic. If Safari offers speech recognition it starts listening straight away.
- If it doesn't (some iOS versions block it inside home-screen apps), the text box opens:
  tap the **mic key on the iPhone keyboard** and speak. The result is the same.
- Speak naturally, several items at once:
  - `250 auto, 80 chai and 1.2k groceries at DMart`
  - `yesterday 450 Swiggy and 120 metro` (a date at the start applies to everything)
  - `netflix 649 by HDFC` (add "HDFC card" under Settings → Paid with first)
  - `chai 20 hashtag office` → tagged #office

## How categories are decided (no AI)

1. Words **you** corrected before win (the app learns every time you change a category).
2. Your own category names ("Pets", "Kids").
3. A built-in list of ~400 Indian merchants and words (Swiggy, Zomato, Uber, Rapido, DMart, Blinkit, Jio, MSEDCL, IRCTC…).
4. Small spelling mistakes are tolerated ("swigy", "grocries").
5. Otherwise it's **Other**, highlighted on the review screen for you to pick.

To teach it more words permanently, add them to `DICT` in `js/parser.js`.

## Keep your data safe

Everything is stored in Safari's storage on the phone. **Settings → Back up to a file** once a month
(save it to Files or iCloud Drive). **Restore from backup** brings it back on a new phone.

## Updating the app

Change files, bump `VERSION` in `sw.js` (e.g. `kharcha-v1.0.1`), upload again.
Open the app twice and the new version loads.
