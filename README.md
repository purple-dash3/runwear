# Runwear — standalone iPhone web app

Runwear is a static, installable progressive web app (PWA). It uses the V2
recommendation model, including glove evidence, and requires no ChatGPT,
OpenAI API, app account, subscription, database, or build tools.

## 2. Install on iPhone

1. Save your separate **Runwear-private-history.json** file to iCloud Drive
   via Files. If you have added runs or corrected them in V2 since it was
   created, export a current JSON backup in V2 instead. That newer backup
   is the one to use.
2. Open the deployed HTTPS URL in **Safari** on your iPhone.
3. Tap the Share button (or open the page menu, then Share).
4. Choose **Add to Home Screen**. Turn on **Open as Web App** if shown,
   then tap **Add**.
5. Open the new **Runwear** icon. Import your private JSON using the
   **Import run history** button.
6. The original-history import contains 110 runs, including the nine
   glove-note annotations from V2. Check your count after import.
7. Allow the first online launch to finish caching the app. Then you can
   open Runwear offline, for example in airplane mode.

Import the data after installing and opening the Home Screen app, rather
than importing only in Safari. Browser tabs and installed web apps may
have separate storage.

Apple's guide:
https://support.apple.com/guide/iphone/iphea86e5236/ios

## 3. Back up and maintain your log

- New records and edits are stored on the device in localStorage.
- Use **Run log → Backup JSON** periodically. If your device offers a
  share sheet, choose Save to Files and then iCloud Drive. Otherwise,
  save or move the downloaded file using Files.
- Keep the latest backup somewhere private. Import / restore replaces
  the current log (with a confirmation if it contains existing runs).
- iCloud does not automatically synchronize the app's browser storage.
  Saving backups in iCloud lets you restore them manually across devices.
- Browser data can be lost when you clear website data, remove the app,
  change the URL, or if storage is reclaimed. Backups are important.
- No data is transmitted to GitHub by the recommendation or log features.
  The hosting provider serves app files and may log ordinary visits;
  clicking an optional research link opens that website.
- The site code is public; do not commit backup files, original logs, or
  HTML containing your embedded logs.

## 4. Future upgrades

The app source is plain HTML, CSS and JavaScript:

| File | Purpose |
|---|---|
| index.html | UI and metadata |
| app.css | Responsive styles |
| app.js | Recommendation weights, scoring, history and import/export |
| manifest.webmanifest | Install name, icons and standalone display |
| sw.js | Offline cache |
| icon-*.png | App icons |

To update Runwear, make your changes, bump VERSION at the top of
`sw.js`, commit and push to the same repository. The next online launch
can obtain the update. Close and reopen the installed app if needed.
Back up your records before significant updates; keep the same app URL
and storage format to preserve data.

For local development, use a local static server from this folder, e.g.
`python3 -m http.server 8000`, then open http://localhost:8000/.
Opening index.html directly from Files is not the same as installing
an HTTPS web app and will not enable service-worker offline caching.
