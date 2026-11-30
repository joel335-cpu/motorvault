# MotorVault

MotorVault is a private, offline-capable vehicle management app. The public repository contains the app and generic artwork. Vehicle records, photos and receipts stay in IndexedDB in the browser or installed app. There is no account, server or sync.

## Publish on GitHub Pages

1. Open the repository on GitHub and tap **Settings**, then **Pages**.
2. Under **Build and deployment**, select **Deploy from a branch**.
3. Select **main** and **/ (root)**, then tap **Save**.
4. Wait for the deployment, then open https://joel335-cpu.github.io/motorvault/.

On iPhone or iPad, open the site in Safari and tap **Share**, **Add to Home Screen**, then **Add**. If Safari offers **Open as Web App**, leave it on. Open MotorVault from its icon while online once to cache the app.

## Data and reminders

- In **Settings**, use **Export backup** to save a JSON file in Files. Backups contain all records and attachments. Keep them private.
- **Restore backup** validates the selected file and replaces the contents of the current garage after you confirm, including photos and receipts. Use this to move your data to another device or browser.
- Safari and a Home Screen web app can use separate storage. Use MotorVault from the same icon after installing. Safari data clearing, app removal or storage eviction can remove device data.
- The dashboard shows due dates when you open MotorVault. The app does not send push notifications.
- Running costs total the service and expense records you have logged. Enter actual lease payments as expenses. The lease screen estimates excess charges against the full contract mileage using the vehicle's current odometer.
- Vehicle deletion also removes its linked records and attachments.

## Source

Serve the repository root over HTTPS or localhost. The app uses static HTML, CSS and JavaScript modules with no build step or runtime dependencies. Form definitions and calculations are in `model.js`, IndexedDB operations in `db.js`, backup handling in `backup.js`, and interface logic in `app.js`. If you change app assets, increment the cache version in `sw.js` so installed copies can update.
