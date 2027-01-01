LDK STUDY SYSTEM · FOCUS ROOM 2.0

START
1. Extract the complete ZIP folder.
2. Open index.html in a modern browser. Core features work locally; for installable PWA/offline service-worker support, serve this folder from localhost or HTTPS.
3. Keep index.html, styles.css, app.js, library.js, manifest.json, sw.js and assets/ together.

FOCUS ROOM 2.0
- Focus session presets: 25, 40, 50 or 60 minutes.
- Short breaks: 5 or 10 minutes; long breaks: 15, 20 or 30 minutes.
- Start, pause, resume and reset; select the subject for each focus session.
- Four completed focus sessions unlock the long break.
- Completed focus sessions are recorded in daily study totals and recent session history.
- Timer settings, recent session history and long-break progress are saved with the app's existing IndexedDB data.
- Optional browser notifications can be enabled from Settings. Fullscreen is supported where the browser allows it.

DATA & PRIVACY
Academic records, focus settings, focus history and uploaded textbook files are stored locally in this browser using IndexedDB. Export JSON backups regularly. Uploaded book files are not included in the JSON backup. The optional PIN is a convenience lock, not strong encryption. Clearing browser site data can remove local records.

This update retains the existing IndexedDB database and app storage key so existing academic records remain compatible.


GITHUB PAGES / PWA DEPLOYMENT
1. Create a new GitHub repository (for example: ldk-study-system).
2. Upload the CONTENTS of this folder to the repository root. index.html must be at the root, beside app.js, library.js, styles.css, manifest.json and sw.js.
3. In the repository, open Settings > Pages.
4. Under Build and deployment, choose Deploy from a branch.
5. Select the main branch and /(root), then Save.
6. Wait for GitHub Pages to publish. Open the HTTPS address shown in Settings > Pages.
7. In Chrome or Edge, use the install icon in the address bar, or browser menu > Install app.
8. On Android Chrome, use menu > Install app / Add to Home screen.
9. After updates, refresh the site. The service worker caches the app for offline use after the first successful online visit.

IMPORTANT:
- Do not test the PWA by opening index.html as a file. Service workers require HTTPS or localhost.
- Keep the repository public if using GitHub Pages on a plan where private-repository Pages is unavailable.
- This is a client-side app. Academic records and uploaded books remain in the browser on each device; GitHub Pages does not sync them between devices.
- Keep JSON backups before clearing browser data or changing devices.
