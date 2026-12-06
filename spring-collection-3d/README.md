# Spring Collection 3D

An interactive 3D model of a hillside spring collection system, made to be used on a phone.
You can turn it, cut it open, peel it layer by layer, step through the build, and put in the
numbers from your own site to see what changes.

**This is a learning aid, not an engineered design.** Every number on screen says where it comes
from: published, judgment, no published number, placeholder, or Craig's description. Placeholders
are not measurements. Check any number against the manual and its sources before building to it.

Everything in the model comes from the install manual (`spec/manual.md`). The manual is the single
source of truth. Where the model had to pick a size the manual does not give, the app says so.

Live address: (added when it is published)

---

## 1. Open it

There are three ways. Pick the one that fits.

### A. From the live address (easiest)

1. Open the live address above in Chrome on your phone or computer.
2. The model appears. Nothing else is needed.
3. After this first visit the app is saved on the device. It opens again with no signal.

### B. From the single file (no internet at all)

1. Find the file `spring-collection-3d-offline.html` in this folder. It is the whole app in one file.
2. Copy it to the phone or computer (USB cable, memory card, or email it to yourself).
3. Open it with Chrome. On Android: open the **Files** app, tap the file, choose **Chrome**.
4. The model appears. The file never uses the network.

### C. On this computer, from the project folder

You need Node.js 22. Then, in a terminal, in this folder:

```
npm install
npm run build
npx vite preview --port 4199
```

Open `http://127.0.0.1:4199/` in Chrome. To stop it, press Ctrl and C in the terminal.

While changing the code, `npm run dev` gives a page that refreshes itself as you save.

---

## 2. Install it on an Android phone

### Way 1: install the app from the live address

1. Turn on Wi-Fi or mobile data, just for this first step.
2. Open the live address in **Chrome**.
3. Wait until the model shows.
4. Tap **About** (bottom right), then **Install on this phone**.
   If that button is not there, tap Chrome's menu (the three dots, top right) and choose
   **Add to Home screen** or **Install app**.
5. Tap **Install**. An icon named "Spring 3D" appears on the home screen.
6. Turn on airplane mode and open the icon once, to see for yourself that it works with no signal.

From then on it opens like any other app, full screen, with or without signal.

### Way 2: copy the single file to the phone

1. Connect the phone to the computer with a USB cable. On the phone, choose **File transfer**.
2. Copy `spring-collection-3d-offline.html` into the phone's **Download** folder.
3. On the phone, open the **Files** app, go to **Downloads**, and tap the file.
4. Choose **Chrome** if the phone asks what to open it with.

This way needs no internet at any point. Two things are different from Way 1:

- It opens as a page in Chrome, not as an app with its own icon.
- Sites you save are kept by Chrome for that one file. If you move or rename the file they may
  not follow. Use **My site > Share and back up > Save site file** to keep your own copy.

The two ways do not share saved sites. To move a site from one to the other, use
**Save site file** and **Load site file**, or **Copy site as text** and **Paste a site**.

---

## 3. Find your way around

- **The model fills the screen.** One finger turns it, two fingers move and zoom. Tap a part to
  read what it is, what it does, its size, and where that size comes from.
- **Top bar.** View buttons (3D, Top, Side, Front, Reset), the zoom switch (Collection works or
  Whole site), and quick switches: Dimensions, Water, Runoff, Frost, See-through.
- **Bottom bar.** Six panels. Each opens as a sheet over the lower part of the screen. Drag the
  sheet's top edge up for more room, or swipe it down to close it.
  - **Steps**: the build in the manual's order. Stage 1 (Prepare, with the New York approval
    check) comes first, then Stages 2 to 7.
  - **Layers**: every part with a switch, a "Peel" slider that removes layers from the top down,
    and "Pull apart".
  - **Sections**: cut the model lengthwise, crosswise, level, or as a corner cutaway. Each
    material has its own colour and pattern on the cut face, with a key.
  - **My site**: your own numbers (see the next part).
  - **Checks**: the manual's rules as a pass or fail list, heads-up notes, and two mistakes shown
    on purpose (a ditch aimed at the spring, and a blocked pipe that dams the spring).
  - **About**: the warnings from the manual, the contacts, the light or dark switch, the version.
- **Colours** follow the manual: blue is spring water and water pipes, green is runoff and the
  ditch, orange is the membranes, dark is the cutoff wall.

### My site

- Each value has a slider, minus and plus buttons, and a box you can tap to type an exact value
  (feet and inches, or percent). A value outside what the model can draw is refused, with the
  range shown.
- Tick **Measured** when a value comes from a real measurement on site. It is then shown as
  "Measured on site" with the date, everywhere, and locked until you untick it.
  The line at the top counts them, for example "3 of 15 measured".
- **Named sites.** Save as many sites as you like, switch between them, rename, duplicate, delete
  (it asks first). "Defaults (placeholders)" is always there and cannot be changed: the first
  change you make is saved as a new site instead.
- Each site has a note, and the manual's ten "Site questions that would change the plan" as a
  tick list with room for a short answer.
- **Compare** shows the saved sites side by side. It does not rank them or give advice.
- **Site sheet** is a one-page summary you can print or save as a PDF.
- **Share and back up** copies a site as text, saves it as a file, and loads one back. There is no
  server: your sites stay on your device unless you move them yourself.

---

## 4. Change a number in the model

Every size, label, step, check and source lives in one data file: `spec/model-spec.json`.
The code holds no sizes of its own. To change one:

1. Open `spec/model-spec.json` in a plain text editor (Notepad, TextEdit in plain text mode, VS Code).
2. Search for the name you see in the app, for example `Distance from the wall to the spring box`.
   You will find an entry like this:

   ```json
   {
     "id": "boxDistance",
     "label": "Distance from the wall to the spring box",
     "value": 15,
     "unit": "ft",
     "min": 8,
     "max": 40,
     "step": 0.5,
     "status": "placeholder"
   }
   ```

3. Change `"value"` (here in feet). Keep it between `"min"` and `"max"`. Do not remove commas or quotes.
   Do not change `"status"` unless the manual changed: it says where the number comes from.
4. Save the file.
5. In a terminal, in this folder, run:

   ```
   npm test
   npm run build
   ```

   `npm test` checks that the data file and the model still agree with the manual's rules.
   `npm run build` makes the app again: the `dist` folder (the installable app) and
   `spring-collection-3d-offline.html` (the single file).
6. Open the result as in part 1 and look at it.

If the manual itself changes, replace `spec/manual.md`, update the data file to match, then run
`npm run audit`. That rewrites `qa/dimension-audit.md`, a table of every number in the data file
beside the manual sentence it came from.

---

## 5. What is in the folders

| Folder or file | What it holds |
| --- | --- |
| `spec/manual.md`, `spec/manual-drawings.md` | The install manual and its drawings. The source of truth. |
| `spec/model-spec.json` | The one data file: sizes, parts, steps, checks, sources, wording. |
| `src/model/` | The calculation: turns the data file and your site values into shapes, dimensions and check results. No drawing code. |
| `src/viewer/` | The 3D drawing: camera, cut sections with hatching, labels, water and runoff lines. |
| `src/ui/` | The app around the model: top bar, bottom tabs, the panels, saved sites, the site sheet. |
| `src/styles/app.css` | How the app looks, light and dark. |
| `src/main.js`, `index.html` | The starting point of the app. |
| `public/` | The app's name and icons for the home screen (`manifest.webmanifest`, `icons/`). |
| `scripts/build-sw.mjs` | Makes `dist/sw.js`, the part that saves the app on the phone for use with no signal. |
| `scripts/build-single.mjs` | Makes `spring-collection-3d-offline.html`. |
| `scripts/make-icons.mjs` | Redraws the icons in `public/icons/`. Only needed if the icon changes. |
| `scripts/build-audit.mjs` | Makes `qa/dimension-audit.md` (`npm run audit`). |
| `tests/`, `src/ui/ui.test.js` | Automatic tests. |
| `qa/` | The dimension audit and QA screenshots. |
| `dev/` | A bare test page for the 3D viewer, for developers. Not part of the app. |
| `dist/` | The built app. Made by `npm run build`; safe to delete, it is made again. |
| `spring-collection-3d-offline.html` | The whole app in one file. Made by `npm run build`. |
| `netlify.toml` | Hosting settings only. It publishes nothing by itself. |

---

## 6. What it depends on, and why

Only four packages, all pinned to exact versions. Nothing is loaded from the internet when the app
runs: no web fonts, no CDN, no analytics.

| Package | Version | Why it is needed |
| --- | --- | --- |
| `three` | 0.187.0 | Draws the 3D model in the browser. |
| `delaunator` | 5.1.0 | Turns outline points into the triangles that make the ground and the other surfaces. |
| `vite` | 8.4.1 | Build tool: packs the code into the small set of files in `dist`. Not part of the app itself. |
| `vitest` | 5.1.2 | Runs the automatic tests. Not part of the app itself. |

Playwright (a tool that drives Chrome) is used by the QA screenshots and by
`scripts/make-icons.mjs`. It is installed once on the build machine, not in this project, and the
app does not need it.

---

## 7. Tests and QA screenshots

```
npm test
```

Runs every automatic test: the data file against the manual's rules, the calculation (parts fit
together, pipes fall the right way, the 15 checks pass at the defaults and fail when they should),
and the app's own logic (typed values, saved sites, loading a site from a file without crashing).
It takes a minute or two.

```
npm run audit
```

Rewrites `qa/dimension-audit.md`: every number beside the manual sentence it came from.

```
npm run build
npm run qa
```

`npm run qa` opens the built app in a hidden Chrome at phone size and saves screenshots under
`qa/`, so a person can look at every panel and step without a phone in hand. It needs Playwright
on the machine.

To check the offline promise by hand: open the app once, turn on airplane mode, close the app and
open it again. It should start and work as before.

---

## 8. How the offline part works

- `npm run build` makes two things from the same code: the installable app in `dist/`, and the
  single file.
- **Installable app.** `dist/sw.js` (a "service worker") saves every built file on the phone at
  the first visit, and from then on answers from that saved copy. A new build gets a new name for
  its saved copy and the old one is removed. All addresses are relative, so the app works from any
  folder on any host.
- **Single file.** The script and the styles are written into the page itself. It has no service
  worker and no manifest, and it is not allowed to load anything from anywhere.
- Your sites and settings are stored in the browser on your device (local storage). Nothing is
  sent anywhere.

---

## 9. Reminders from the manual

- New York treats a spring as a last-resort drinking water source, and it needs lab testing and
  full-time disinfection before it can be trusted.
- New York rule check comes before digging. Have the written reply from the NYSDOH Canton office
  and the town code officer in hand.
- Nobody drinks the water until a lab result is back.

The About panel in the app carries these warnings and the contacts from the manual.
