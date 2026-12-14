# SS+ Fit (project Fat2Fit)

**Scan. Log. Level up.** An Australian calorie and fitness tracker for Android that turns every day into a quest.

[![Support me on Ko-fi](https://img.shields.io/badge/Ko--fi-Support%20SS%2B%20Fit-ff5e5b?logo=ko-fi&logoColor=white)](https://ko-fi.com/silentkinfe)

<p>
<img src="docs/screenshots/01_home.png" width="200">
<img src="docs/screenshots/03_quests.png" width="200">
<img src="docs/screenshots/11_weight_trend.png" width="200">
<img src="docs/screenshots/06_search.png" width="200">
</p>

> Version **0.9.2** · Android (Capacitor 9) · All data stays on the phone · Food data from [Open Food Facts](https://world.openfoodfacts.org) (ODbL)

## Features

**Food logging (Australian and metric)**
- Scan a barcode with the big centre **SCAN** button. The app shows nutrition for 1 serving and you log it in one tap.
- Energy in **Cal** or **kJ**, amounts in **g / mL**, weight in **kg**, en-AU dates.
- **Search by name**: about 45 common fresh foods (approximate generic values), your own foods, and packaged Australian products.
- Categories: Breakfast, Lunch, Dinner, Snacks, Drinks, plus your own (**+ Add category**, e.g. 🥫 Sauces). The meal is auto-picked by time of day; beverages go to Drinks.
- **Edit food info**, **My Foods**, **Create food** for missing barcodes, and **Add to Open Food Facts** links so missing food becomes scannable for everyone.
- **Log again / favourites** (☆ and ↻) and **Quick add** calories.

**Levelling-up system**
- **Daily grade F → E → D → C → B → A → S → SS → SS+** shown behind the calorie counter (F red, SS/SS+ gold).
- **Quests tab**: stay within your Cal goal, walk, **rep quests** (Push-ups, Sit-ups, Squats with +1/+5 counters, targets grow +2 reps per level), water and protein (auto-tick), and your own quests with optional reps.
- **Fitness log** (walk, run, swim, gym, cycling, sport, yoga) gives XP. **Weekly boss**: 150 active minutes for +200 XP. **Streaks**, a 7-day grade history and a **LEVEL UP!** popup.

**Body tracking**
- Weight tracker on Home (**89.6 / 80.0 KG**) and a **weight trend graph**: Fit/1W/1M/3M/1Y/All, pinch or scroll to zoom right down to days and hours, drag to pan, tap a point, gold goal line.
- **Goal calculator** (first launch or Settings → 🎯): Mifflin-St Jeor estimate of daily Cal and protein (not medical advice).

**Other**
- Customisable Home (cards, nutrient widgets, big-number mode), daily **reminders** (phone only), backup export/import, **🐞 Report a problem** log, [privacy policy](www/privacy.html).
- **☕ Support on Ko-fi** button in Settings (GitHub/sideload APK only; it is removed automatically from the Google Play build to follow Play's payments policy).

## Support the project
SS+ Fit is free, private and ad-free. If it helps you grind, you can buy me a coffee: **[ko-fi.com/silentkinfe](https://ko-fi.com/silentkinfe)** ☕

## Install on your phone
1. On your phone, open **Releases** for this repo (sign in to GitHub).
2. Download **Fat2Fit.apk** from the newest `build-N` release, open it and allow the install.
3. Updates install over the old app and keep your data.

## How to make a change
1. Edit the files in `www/` (or ask Claude), then test by opening `www/index.html` in Chrome (F12 → phone view).
2. Commit or upload the changed `www` files to `main`.
3. GitHub Actions builds a new APK in about 2 minutes and attaches it to a new Release.

## Project layout
| Path | What |
|---|---|
| `www/index.html`, `www/style.css`, `www/app.js` | The whole app: plain HTML/CSS/JS, no framework |
| `www/privacy.html` | Privacy policy |
| `capacitor.config.json`, `package.json` | Capacitor 9 setup and plugins (barcode scanning, app, local notifications) |
| `.github/workflows/build-apk.yml` | Cloud build: debug APK every push, plus a signed Google Play `.aab` (Ko-fi link switched off) when the upload-key secrets exist |
| `tools/make_icons.py` | Draws the gold S-rank hexagon icon and splash |
| `tools/debug.keystore.b64` | Fixed debug signing key so APK updates install over the old app |
| `docs/screenshots/` | Screenshots used in this README |

## How it works
- **Barcode lookup order:** My Foods → on-phone cache → `au.openfoodfacts.org/api/v2/product/<code>.json?cc=au`.
- **Search:** local generic foods and My Foods first, then Open Food Facts search filtered to Australia.
- **Maths:** Cal/100 = `energy-kcal_100g` (else kJ ÷ 4.184). Amount = servings × serving size (100 g/mL if none). kJ = Cal × 4.184.
- **Grade score:** calories 75–100% of goal (up to 40) + quests done (up to 60) + workout minutes (up to 10) + bonuses. SS+ ≥ 104.
- **XP:** +25 per logged day, +100 per day on target, +30 per quest, workout XP (minutes × type multiplier), +200 per weekly boss. Level = ⌊√(XP/50)⌋ + 1.
- **Storage:** `localStorage` on the device (`f2f_*` keys). Nothing is sent anywhere except barcode numbers and search words to Open Food Facts.

## Google Play checklist
- [ ] Google Play Console developer account (one-off US$25)
- [ ] Add 4 Actions secrets: `UPLOAD_KEYSTORE_B64`, `UPLOAD_KEYSTORE_PASSWORD`, `UPLOAD_KEY_ALIAS`, `UPLOAD_KEY_PASSWORD` (key kept privately, never in this repo)
- [ ] Host the privacy policy at a public URL
- [ ] Closed test with at least 12 testers for 14 days (new personal accounts)
- [ ] Store listing: icon 512, feature graphic 1024×500, phone screenshots, Health & Fitness, data safety (no data collected), health apps declaration
- [ ] Do not add personal tip or donation links inside the Play build (the workflow strips the Ko-fi button automatically)

Full details are in the project bible PDF (kept with the project files) and in [CHANGELOG.md](CHANGELOG.md).

## Credits
Food data © Open Food Facts contributors, [ODbL](https://opendatacommons.org/licenses/odbl/1-0/). Generic fresh-food values are approximate. SS+ Fit gives general tracking tools, not medical advice.
