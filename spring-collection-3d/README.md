# Spring Collection 3D

An interactive 3D model of a hillside spring collection system, made to be used on a phone.
You can turn it, cut it open, peel it layer by layer, step through the build, and put in the
numbers from your own site to see what changes.

**This is a learning aid, not an engineered design.** Every number on screen says where it comes
from: published, judgment, no published number, placeholder, Craig's description, or drawn for
illustration (all nine tags the app shows are listed in part 3). Placeholders are not measurements. Check any number against the manual and its sources before building to it.

Everything in the model comes from the install manual (`spec/manual.md`). The manual is the single
source of truth. Where the model had to pick a size the manual does not give, the app says so.

**Live address: https://spring-collection-3d.netlify.app** Open it in Chrome on the phone, then
install it (part 2, way 1). After the first visit it works with no signal. The single file in this
folder is the backup way in.

What has and has not been tried: every test and every picture in `qa/` was made in a hidden Chrome
on the build machine, set to a phone's screen size. **Nothing in this file has been tried on a real
phone yet.** Steps that are only expected to work, and have not been tried, say "not tried yet".

---

## 1. Open it

### A. From the single file (no internet at all)

1. Find the file `spring-collection-3d-offline.html` in this folder. It is the whole app in one file.
2. Copy it to the phone or computer (USB cable, memory card, or email it to yourself).
3. Open it with Chrome. On a computer: double-click it, or drag it onto a Chrome window.
   On Android: see part 2.
4. The model appears. The file never uses the network.

Tried: opened from disk in Chrome on the build machine with the network off (`qa/offline-report.md`).
Not tried yet: opening it on an Android phone.

### B. On this computer, from the project folder

You need Node.js 22. Then, in a terminal, in this folder:

```
npm install
npm run build
npx vite preview --port 4199
```

Open `http://127.0.0.1:4199/` in Chrome. To stop it, press Ctrl and C in the terminal.

While changing the code, `npm run dev` gives a page that refreshes itself as you save.

### C. On the web

The app is published at **https://spring-collection-3d.netlify.app**. Anyone with the address can
open it; there is no log-in. It is hosted on Craig's Netlify account as the project
`spring-collection-3d`, and Craig approved publishing it there and saving the project to GitHub
(`RUNLOG.md` has the dates). The page makes no requests to any other site.

Tried: opened at phone size in Chrome on the build machine, then reloaded with the network cut. It
came back and worked. Not tried yet: a real phone.

---

## 2. Put it on an Android phone

### Way 1: install it as an app from the web address (the easy way)

1. Turn on Wi-Fi or mobile data, just for this first step.
2. Open **https://spring-collection-3d.netlify.app** in **Chrome**. Wait until the model shows.
3. Tap Chrome's menu (the three dots, top right) and choose **Add to Home screen** or
   **Install app**. Or, in the app, tap **About** (bottom right), then **Install on this phone**
   if that button shows.
4. Tap **Install**. An icon named "Spring 3D" should appear on the home screen.
5. Open the icon once while still online. After that it works with no signal: turn on airplane
   mode and open it again to see for yourself.

Tried: in Chrome on the build machine the app saves itself on the first visit and then opens and
works with the network cut, both from the build folder (`qa/offline-report.md`, 30 checks) and from
the live address. Not tried yet: the install steps themselves on an Android phone, and the
home-screen icon.

### Way 2: copy the single file to the phone (the backup way; not tried on a phone yet)

1. Connect the phone to the computer with a USB cable. On the phone, choose **File transfer**.
2. Copy `spring-collection-3d-offline.html` into the phone's **Download** folder.
3. On the phone, open the **Files** app, go to **Downloads**, and tap the file.
4. Choose **Chrome** if the phone asks what to open it with.

This way needs no internet at any point. What to know:

- It opens as a page in Chrome, not as an app with its own icon.
- Not tried yet on a phone, so two things are not known: whether the Files app hands the file
  to Chrome or to a viewer of its own, and whether Chrome keeps your saved sites for a page that
  was opened from a file. The app tells you the second one itself: if it cannot keep anything,
  **My site** says "Not saved". Either way, **Save file** in My site keeps each site as a small
  file of its own.
- If you move or rename the single file, Chrome may treat it as a different page and your saved
  sites may not follow. **Save file** is the safe copy.

The two ways do not share saved sites. To move a site from one to the other, use
**Save file** and **Load file**, or **Copy as text** and **Paste a site**, in My site.

---

## 3. Find your way around

- **Help is one tap away.** The **?** button sits at the top left, right after the app's name,
  and stays on screen with any panel open. It opens a short "How to use this app" card: moving
  around, looking inside, the build steps, setting it up for your spring, the checks, what the
  labels on numbers mean, and using it with no signal. Close it with **Got it**, the X, or the
  phone's Back button, and you are back exactly where you were. About has the same button at its
  top. The card works with no signal.
- **The first time you open it** the How to use card opens by itself, once. Behind it you see the
  collection works at the source, cut open at one corner, close up, with the main parts named:
  soil cover, clay cap, membrane, gravel bed, collector pipe, cutoff wall, tight layer. A line at
  the bottom says "Tap a part for its card. Tap ? for help."; its X puts it away for good. After
  that the app opens the way you left it. **Reset** (top bar) always brings this first view back.
- **The model fills the screen.** One finger turns it, two fingers move and zoom. Tap a part to
  read what it is, what it does, its sizes, and where each size comes from. Tap twice to centre
  on a part. A tap on bare ground or sky opens nothing, and closes a card that is open.
- **Top bar.** View buttons (3D, Top, Side, Front, Reset), the zoom switch (Collection works or
  Whole site), and quick switches: Dimensions, Water, Runoff, Frost, See-through.
- **Bottom bar.** Six panels. Each opens as a sheet over the lower part of the screen. Drag the
  sheet's top edge up for more room, or swipe it down to close it. Each panel remembers its own
  height. The phone's Back button closes whatever is open on top; only when nothing is open does
  it leave the app.
  - **Steps**: the build in the manual's order. Stage 1 (Prepare, with the New York approval
    check) comes first, then Stages 2 to 7. To leave the steps, tap **Finished system** (beside
    Back and Next, and first in the step list), or the X on the step name in the top bar.
  - **Layers**: every part with a switch, a "Peel" slider that removes layers from the top down,
    "Pull apart", and the switch for the name tags on the cut faces. A part that is not in the
    picture just now (not built yet at this step, or taken out again, like the temporary channel
    in the finished system) has its switch greyed, with "Nothing drawn for it in this picture".
  - **Sections**: cut the model lengthwise, crosswise, level, or as a corner cutaway. Each
    material has its own colour and pattern on the cut face, with a key. Choosing a cut turns
    the picture to face it. If you have turned the picture since, **Face the cut** turns it back.
  - **My site**: your own numbers (see below).
  - **Checks**: the manual's 15 rules as a pass or fail list, heads-up notes, and two mistakes
    shown on purpose (a ditch aimed at the spring, and a blocked pipe that dams the spring).
    When a check fails, a "Go to" line at the top takes you to it.
  - **About**: the warnings from the manual, the contacts, what every status tag means, light or
    dark, text size, the version.
- **Sliders answer to a sideways drag only.** A thumb that scrolls a panel over a slider, or taps
  it, changes nothing. The minus and plus buttons move one step. (Not tried yet on a real phone;
  tried with touch gestures in Chrome on the build machine.)
- **Pinching** zooms the 3D picture only. The bars and panels do not zoom; use **Text size** in
  About for larger words.
- **Colours** follow the manual: blue is spring water and water pipes, green is runoff and the
  ditch, orange is the membranes, dark is the cutoff wall.

### Every number says where it comes from

These are all the status tags the app shows. The first six are the data file's own; the last
three are added by the app from what you do in My site.

| Tag | What it means |
| --- | --- |
| Published | A number or rule from a source named in the manual. |
| Judgment | The manual marks it Judgment: the manual author's reasoning, not a published number. |
| No published number | The manual gives a rule but no size. The model uses a default so the part can be drawn. The default is not from the manual, and it can be changed. |
| Placeholder, measure on site | A site value that has not been measured. |
| Craig's description | From Craig's own description of the site. Not measured yet. |
| Drawn for illustration | A size used only so the part can be seen in the model. Not a build size. |
| Measured on site | A site value you measured and ticked in My site. Shown with the date. |
| Your setting | A size the manual gives a number for, which you moved away from that number in My site. |
| Worked out | A size the model works out from other values. It names its least certain input. |

### My site

- The site values are in four groups (the cut and the wall; the tight layer and the cover; the
  ground around it; the spring box and frost). Tap a group to open it. Each heading says how
  many of its values are measured. A fifth group, **Sizes the model picks**, holds the sizes
  the manual gives as a range or as a rule with no number. The model has to pick one to draw
  the part; each says which of the two it is.
- Each value has a slider, minus and plus buttons, and a box you can tap to type an exact value.
  Feet and inches can be typed as `4` and `7 1/2`, `7-1/2` or `7.5`, with or without `'`, `"`,
  `ft` or `in`; a percent with or without `%`. A whole length typed into the first box, such as
  `16' 6"` or `21 ft 3 in`, is read as written. A value outside what the model can draw is
  refused, with the range shown.
- After you drag a slider the app says what changed, with **Undo**.
- Tick **Measured** when a value comes from a real measurement on site. It is then shown as
  "Measured on site" with the date, everywhere, and locked until you untick it.
  The line at the top counts them, for example "3 of 15 measured".
- **Named sites.** Save as many sites as you like, switch between them, rename, duplicate, delete
  (it asks first), reset. "Defaults (placeholders)" is always there and cannot be changed: the
  first change you make is saved as a new site instead.
- If the browser will not let the app keep anything on the device, My site says "Not saved" and
  never says "Saved". Use **Save file** to keep the site.
- Each site has a note, and the manual's ten "Site questions that would change the plan" as a
  tick list with room for a short answer.
- **Compare** shows the saved sites side by side. It does not rank them or give advice.
- **Site sheet** is a summary you can print or save as a PDF. With the default values it comes to
  about five Letter pages: every site value, every worked-out size, the 15 checks, the site
  questions and the manual's warnings. (Page count measured in Chrome on the build machine. The
  Print button on a phone: not tried yet.)
- **Copy as text**, **Save file**, **Load file** and **Paste a site** move a site between
  devices. There is no server: your sites stay on your device unless you move them yourself.
  If a loaded site has a value the model cannot draw, the app lists each value it moved, and
  takes the Measured tick off those values.

---

## 4. Change a number in the model

**First: is it a number for your own site?** Then do not edit any file. Use **My site** in the
app. That is what it is for, it needs no tools, and it cannot break anything.

Edit the data file only when the model itself should change for everyone: the manual changed, or
a starting value (a "default") was wrong.

Every size, label, step, check and source lives in one data file: `spec/model-spec.json`.
The code holds no sizes of its own.

### What to expect before you start

The automatic tests know the starting values on purpose, so that nobody changes one by accident.
Changing one therefore makes some tests fail until they are brought into line. That is the tests
doing their job, not a sign the app is broken. As a worked example, changing the distance from
the wall to the spring box from 15 ft to 20 ft, and nothing else, was tried on a copy of this
project (on 2026-12-07, with the tests as they are now):

- `npm test` then reported **9 failed, 319 passed**.
- One of the 9 is the dimension audit being out of date. `npm run audit` fixes that one.
- The other 8 stay failed until a developer updates them:
  - `tests/spec.test.js`: "keeps every pinned site value: id, default, status, unit and slider
    range". It holds a list of every starting value. The new value has to be written there too.
  - `tests/model.test.js`: one test that works out the spring box heights from the starting
    values.
  - `tests/checks.test.js`: six tests. One reads the worked-out numbers at the starting values;
    five start from the starting values and then push one value until a check fails. With a
    different start, their numbers no longer fit.

So: a change to a starting value is a small job for someone who can read the tests, not a
one-line edit. Other values touch other tests. If you only need to see what a different number
does, use My site.

### The steps

1. Open `spec/model-spec.json` in a plain text editor (Notepad, TextEdit in plain text mode, VS Code).
2. Search for the entry's `id`, in quotes, for example `"id": "boxDistance"`. (Searching for the
   words you see in the app also works, but the same words can appear in more than one place.)
   The id of a site value is not shown in the app; `qa/dimension-audit.md` lists every id beside
   its name. Each entry is written on one or two long lines. This one looks like this in the file:

   ```json
   { "id": "boxDistance", "label": "Distance from the wall to the spring box", "shortLabel": "Wall to box", "value": 15, "unit": "ft", "min": 8, "max": 40, "step": 0.5, "status": "placeholder",
     "manual": { "ref": "Stage 5, step 1", "quote": "Downhill of the wall, low enough that the inlet sits below the collector pipe.", "source": "ncState", "note": "The manual gives the rule, not a distance." } },
   ```

3. Change the number after `"value":` (here in feet). Keep it between `"min"` and `"max"`. Do not
   remove commas, quotes or brackets. Do not change `"status"`, `"manual"` or `"quote"` unless the
   manual changed: they say where the number comes from, and the quote must be in the manual
   word for word.
4. Search the file for the old number as well. Some numbers are also written inside a sentence
   (the "size" line of a part's card, the words of a build step, a check's sentence). Changing
   the value does not change those sentences. `npm test` catches a part's "size" line that was
   left behind; nothing catches the others, so read each place the old number turns up and
   change the ones that mean this size. Words quoted from the manual (`"quote"`) stay as they are.
5. Save the file.
6. In a terminal, in this folder, run these three, in this order:

   ```
   npm run audit
   npm test
   npm run build
   ```

   - `npm run audit` rewrites `qa/dimension-audit.md`, the table of every number in the data file
     beside the manual sentence it came from. It is a normal step after any change to the data
     file, and it also says if a quote is no longer found in the manual.
   - `npm test` checks that the data file and the model still agree with the manual's rules. Read
     which tests fail. A test that names the value you changed, or "pinned", or starts from the
     defaults, is expected to fail (see above) and has to be updated to the new value. A test
     that fails for any other reason means the change broke a rule of the manual: undo it.
   - `npm run build` makes the app again: the `dist` folder (the installable app) and
     `spring-collection-3d-offline.html` (the single file). Build only once the tests pass.
7. Open the result as in part 1 and look at it.

If the manual itself changes, replace `spec/manual.md`, update the data file to match, and follow
the same steps.

---

## 5. What is in the folders

| Folder or file | What it holds |
| --- | --- |
| `spec/manual.md`, `spec/manual-drawings.md` | The install manual and its drawings. The source of truth. |
| `spec/model-spec.json` | The one data file: sizes, parts, steps, checks, sources, wording. |
| `src/model/` | The calculation: turns the data file and your site values into shapes, dimensions and check results. No drawing code. |
| `src/viewer/` | The 3D drawing: camera, cut sections with hatching, labels, water and runoff lines. |
| `src/ui/` | The app around the model: top bar, bottom tabs, the panels, saved sites, the site sheet, the Back button. |
| `src/styles/app.css` | How the app looks, light and dark. |
| `src/main.js`, `index.html` | The starting point of the app. |
| `public/` | The app's name and icons for the home screen (`manifest.webmanifest`, `icons/`). |
| `scripts/build-sw.mjs` | Makes `dist/sw.js`, the part that saves the app on the phone for use with no signal. |
| `scripts/build-single.mjs` | Makes `spring-collection-3d-offline.html`. |
| `scripts/make-icons.mjs` | Redraws the icons in `public/icons/`. Only needed if the icon changes. |
| `scripts/build-audit.mjs` | Makes `qa/dimension-audit.md` (`npm run audit`). |
| `scripts/qa-screenshots.mjs` | Takes the QA screenshots (`npm run qa`): drives the built app in a hidden Chrome at phone size and saves a picture of every view, panel and step into `qa/`. |
| `scripts/qa-offline.mjs` | Checks the offline promise for the built app and for the single file, and writes `qa/offline-report.md` (`npm run qa:offline`). |
| `scripts/qa-lib.mjs` | Helpers shared by the two QA scripts. Not run by itself. |
| `scripts/debug-sections.mjs` | Draws flat section drawings straight from the calculation into `qa/debug/`, to check the shapes without the 3D viewer. For developers. |
| `tests/`, `src/ui/ui.test.js` | Automatic tests. |
| `qa/` | The dimension audit, the offline report, the QA screenshots, and (under `qa/debug/`) the reviewers' working files. |
| `RUNLOG.md` | What was done and when, written afterwards from the saved history. |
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
and the app's own logic (typed values, saved sites, loading a site from a file without crashing,
what a first visit shows, sliders that a scrolling thumb must not move).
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
The pictures in `qa/` were made with `npm run qa -- --scale=1` and `npm run qa:offline -- --scale=1`,
so each phone picture is exactly 412 by 915. Without `--scale=1` they come out twice that size
and take about twice the room.

```
npm run qa:offline
```

Checks the offline promise: it opens the built app and the single file, cuts the network, opens
them again and uses them, and writes what it found to `qa/offline-report.md`. (The same as
`node scripts/qa-offline.mjs`.) It also needs Playwright.

None of these is a phone. To check the offline promise by hand on the real thing: open the app
once, turn on airplane mode, close the app and open it again. It should start and work as before.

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
  sent anywhere. If the browser refuses to store anything, the app keeps working, says "Not saved"
  where it would have said "Saved", and offers **Save file**.

---

## 9. Reminders from the manual

- New York treats a spring as a last-resort drinking water source, and it needs lab testing and
  full-time disinfection before it can be trusted.
- New York rule check comes before digging. Have the written reply from the NYSDOH Canton office
  and the town code officer in hand.
- Nobody drinks the water until a lab result is back.

The About panel in the app carries these warnings and the contacts from the manual.
