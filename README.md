# Fat2Fit

Barcode calorie tracker for Australia (metric: g, mL, kcal/kJ). Food data from Open Food Facts.

- Scan barcode → product, nutrition, 1 serving assumed → log to Breakfast/Lunch/Dinner/Snacks/Drinks with timestamp
- Home: calorie ring, goal/logged/left, meal + drinks totals, chosen nutrient widgets, daily quest & level
- Settings: goal, kcal/kJ, what the big number shows, home widgets, meal times, backup

## Get the APK
Every push to `main` builds `Fat2Fit.apk` via GitHub Actions and attaches it to the latest Release.

## Tech
Plain HTML/CSS/JS in `www/`, wrapped with Capacitor 9 (Android). Scanner: `@capacitor-mlkit/barcode-scanning` (Google code scanner). Data stored on-device (localStorage).
