# Offline report

Made by `node scripts/qa-offline.mjs` on 2026-12-07. Browser: hidden Chromium 158.0.8127.88 on this build machine, 412 x 915 at device scale factor 1.

**Result: all 34 checks pass.** Lines marked "info" are measurements with no pass mark.

How the network was cut: for the installable app the browser was set offline and the test’s own web server was stopped, so nothing but the copy saved on the device could answer. The single file was opened by its file:// address in a browser profile that was offline from the start, with no server running.

## Sizes

| Result | What was checked | What was found |
| --- | --- | --- |
| PASS | dist/ total is under about 3 MB (the brief’s limit) | 1.17 MB in 9 files, as stored. Sent with gzip (text files squeezed, pictures as they are): 369 kB |
| info | Biggest files in dist/ | assets/index-CRA98iNU.js 1064 kB; icons/icon-512.png 33.5 kB; assets/style-BL79fTle.css 31.7 kB; icons/icon-maskable-512.png 22.3 kB; icons/icon-192.png 11.1 kB |
| info | Main script | assets/index-CRA98iNU.js: 1064 kB as stored, 292 kB with gzip. It is the only script file |
| info | Styles | assets/style-BL79fTle.css: 31.7 kB as stored, 7.1 kB with gzip |
| PASS | The single file is under about 3 MB | spring-collection-3d-offline.html: 1.10 MB as stored, 301 kB with gzip |
| info | Build tested | the dist/ already there, made 17 min before this run; app version 1.0.0 |
| PASS | The build is not older than the code | no source file is newer than dist/index.html |
| PASS | The service worker’s list names every built file | 9 addresses listed ("./" and 8 files); 8 files in dist/ besides sw.js; missing: none; listed but not there: none |

## Installable app (dist/, service worker)

| Result | What was checked | What was found |
| --- | --- | --- |
| PASS | First visit: from navigation to the first drawn model in under about 3 s (the brief’s aim for a phone) | 806 ms (runs: 806, 841, 803) on hidden Chromium 158.0.8127.88 on this build machine, 412 x 915 at device scale factor 1. This is NOT a phone: see the slowed-down line below and try it on the Pixel |
| info | First visit: the shell (title bar, "Loading the model…") is painted after | 40 ms (runs: 48, 40, 32) |
| PASS | Installable app: on the first visit the "How to use" card opens by itself, and "Got it" closes it | card "How to use this app" was open over the first view; after "Got it" it is closed |
| PASS | The service worker takes control of the page on the first visit (no second visit needed) | /sw.js, scope /, in control 3 ms after the model was drawn |
| PASS | Every built file is saved on the device after the first visit | 9 entries in the cache "spring-collection-3d-ec36d6393ca42a9f", 1172 kB; not saved: none; wrong size or answer: none |
| PASS | Chromium reads the web app manifest with no errors | name "Spring Collection 3D", short name "Spring 3D", display "standalone", start "./", 4 icons; manifest errors: none |
| PASS | Chromium reports nothing that would block "Install app" | installability errors: none. This is the desktop engine’s own check; the install on the Android phone itself is NOT tested here |
| PASS | The manifest’s icons exist and are the stated size (192 and 512 px needed by Android) | icons/icon-192.png 192x192 any; icons/icon-512.png 512x512 any; icons/icon-maskable-512.png 512x512 maskable; icons/icon.svg any any |
| PASS | Online reload: the last view, the switches and the site values are the same after the reload | 12 things were set away from their defaults and all came back: zoom button pressed = "Whole site"; camera (position, target, turned by hand) = same numbers; Dimensions switch = true; Frost switch = true; See-through switch = true; section in the viewer = "level"; 6 ft person helper = true; site selected = "Site 1"; box distance shown in My site = "16 ft"; box distance the model draws (ft) = 16; cover depth shown in My site = "4 ft 9 in"; cover depth the model draws (ft) = 4.75 |
| info | Later visits (files answered by the service worker): navigation to the first drawn model | 844 ms (runs: 862, 844, 832) on the same machine |
| PASS | Offline (browser set offline and the server stopped): the page reloads and the model is drawn | first drawn model 822 ms after navigation; canvas drawn (9 colours in the sample) |
| PASS | Offline reload: the last view, the switches and the site values are the same after the reload | 12 things were set away from their defaults and all came back: zoom button pressed = "Whole site"; camera (position, target, turned by hand) = same numbers; Dimensions switch = true; Frost switch = true; See-through switch = true; section in the viewer = "level"; 6 ft person helper = true; site selected = "Site 1"; box distance shown in My site = "16 ft"; box distance the model draws (ft) = 16; cover depth shown in My site = "4 ft 9 in"; cover depth the model draws (ft) = 4.75 |
| PASS | Offline: the app opens fresh from its address (a new tab, as from the home screen icon) | first drawn model 894 ms after navigation |
| PASS | Offline: a view button ("Top") works and the model is drawn | view is "top", canvas drawn (8 colours in the sample) |
| PASS | Offline: a section ("Lengthwise") works and the model is drawn | section is "length", canvas drawn (62 colours) |
| PASS | Offline: a build step (Start, then Next three times) works and the model is drawn | step 2-3 ("Dig") on screen, canvas drawn (17 colours) |
| PASS | Offline: the "?" opens the "How to use" card with the network off, and "Got it" closes it | card "How to use this app", 7 headings, 41 lines of text; under "Using it with no signal" it says: About shows an Install on this phone button when the browser offers one. / If no install button shows: open the browser menu and choose Add to Home screen or Install app. After the first visit the app works with no connection. / Ready to use with no connection: every file is saved on this device.; closed again |
| PASS | No request left the app’s own address, online or offline | 29 requests recorded over the whole session (first visit, reloads, offline), 10 of them made by the service worker to save the files; to other addresses: 0 |
| PASS | Offline, every file the app asked for was answered from the copy saved on the device | 6 requests while offline, to /, /assets/index-CRA98iNU.js, /assets/style-BL79fTle.css; failed: none. The server was stopped, so nothing else could have answered |
| info | What the local test server answered before it was stopped | 52 requests in all. Addresses the app asked for over the whole session: /, /assets/index-CRA98iNU.js, /assets/style-BL79fTle.css, /sw.js, /icons/icon-192.png, /icons/icon-512.png, /icons/icon-maskable-512.png, /icons/icon.svg, /index.html, /manifest.webmanifest. On a reload with the service worker in control the page asked for 3 addresses |
| info | First visit with the processor slowed 4 times (a rough stand-in for a slower device, not a measurement of the Pixel) | first drawn model 2687 ms after navigation; building the first model took 2173 ms of that |

## Single file (spring-collection-3d-offline.html, opened from disk)

| Result | What was checked | What was found |
| --- | --- | --- |
| PASS | Opened by its file:// address in a browser profile that is offline from the start, with no server running: the model is drawn | canvas drawn (67 colours in the sample); the page refers to 0 other files; service workers registered: 0 |
| PASS | The single file can save on the device (browser storage works for a file:// page in Chromium) | storage usable |
| PASS | Single file: on the first visit the "How to use" card opens by itself, and "Got it" closes it | card "How to use this app" was open over the first view; after "Got it" it is closed |
| PASS | Single file, reload: the last view, the switches and the site values are the same after the reload | 12 things were set away from their defaults and all came back: zoom button pressed = "Whole site"; camera (position, target, turned by hand) = same numbers; Dimensions switch = true; Frost switch = true; See-through switch = true; section in the viewer = "level"; 6 ft person helper = true; site selected = "Site 1"; box distance shown in My site = "16 ft"; box distance the model draws (ft) = 16; cover depth shown in My site = "4 ft 9 in"; cover depth the model draws (ft) = 4.75 |
| PASS | Single file: a view button ("Top") works and the model is drawn | view is "top", canvas drawn (8 colours in the sample) |
| PASS | Single file: a section ("Lengthwise") works and the model is drawn | section is "length", canvas drawn (62 colours) |
| PASS | Single file: a build step (Start, then Next three times) works and the model is drawn | step 2-3 ("Dig") on screen, canvas drawn (17 colours) |
| PASS | Single file: the "?" opens the "How to use" card with the network off, and "Got it" closes it | card "How to use this app", 7 headings, 39 lines of text; under "Using it with no signal" it says: This is the single-file copy. It works with no connection as it is: keep the file on the phone and open it from there.; closed again |
| PASS | Single file: from navigation to the first drawn model in under about 3 s | 709 ms (runs: 783, 709, 638) on hidden Chromium 158.0.8127.88 on this build machine, 412 x 915 at device scale factor 1. Not a phone |
| PASS | The single file makes zero http requests | 3 requests recorded by the browser driver and 3 by the lower-level network record, over three loads and all the tapping; http or https: 0 |
| PASS | The single file asks for nothing but itself | the only address requested was the file itself (3 times: once per load) |
| PASS | The single file’s own text loads no other file, and its page rule forbids it | tags that load another address: 0; page rule (Content-Security-Policy): default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-s… |

## Not tested here

| Result | What was checked | What was found |
| --- | --- | --- |
| info | Install on the Android phone | Not tested. No phone here. The manifest, the icons, the service worker and Chromium’s own install check are tested above; "Add to Home screen" on the Pixel itself still has to be tried by hand |
| info | The single file opened from the phone’s Files app | Not tested. Android Chrome opens such a file by a content:// address, not file://. Whether it draws there, and whether saving works there, has to be tried on the phone |
| info | Speed on the Pixel and on the 2017 MacBook Pro | Not measured. The times above are from a hidden browser on the build machine |

## Console and page errors during these tests

| Result | What was checked | What was found |
| --- | --- | --- |
| PASS | No console error, page error, failed request or bad answer | 0 errors; 0 console warnings |

## Pictures taken offline

- [11-01-offline-pwa-0-after-reload.png](11-01-offline-pwa-0-after-reload.png)
- [11-01-offline-pwa-1-top-view.png](11-01-offline-pwa-1-top-view.png)
- [11-01-offline-pwa-2-lengthwise-cut.png](11-01-offline-pwa-2-lengthwise-cut.png)
- [11-01-offline-pwa-3-build-step.png](11-01-offline-pwa-3-build-step.png)
- [11-01-offline-pwa-4-help-card.png](11-01-offline-pwa-4-help-card.png)
- [11-02-offline-single-file-0-after-reload.png](11-02-offline-single-file-0-after-reload.png)
- [11-02-offline-single-file-1-top-view.png](11-02-offline-single-file-1-top-view.png)
- [11-02-offline-single-file-2-lengthwise-cut.png](11-02-offline-single-file-2-lengthwise-cut.png)
- [11-02-offline-single-file-3-build-step.png](11-02-offline-single-file-3-build-step.png)
- [11-02-offline-single-file-4-help-card.png](11-02-offline-single-file-4-help-card.png)
