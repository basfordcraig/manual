# Run log

What was done, in order, and roughly how long each part took. Times are UTC. The build ran in one
long session on a cloud build machine, with the work split between helper agents and checked by a
lead. Everything was tried in a hidden Chrome set to a phone's screen size (412 by 915), never on a
real phone.

## What happened, in order

| When | About how long | What was done |
| --- | --- | --- |
| 2026-12-06, 14:45 to 15:05 | 20 min | Read the brief and the manual (Appendix B). Wrote the build contract between the parts: the one data file, the calculation, the 3D viewer, the app. Set up the folder with four packages pinned to exact versions. |
| 15:05 to 17:50 | 2 h 45 min | **Round 1: data file and calculation.** Wrote `spec/model-spec.json` from the manual and the geometry code in `src/model/`. Independent reviewers checked both against the manual; the findings were fixed. 250 tests passed. |
| 17:50 to 18:20 | 30 min | Lead check: test run, section drawings in `qa/debug/`, first `qa/dimension-audit.md`. |
| 17:55 to 20:30 | 2 h 35 min | **Round 2: viewer and app.** The 3D viewer, the phone screens, the installable app and the single-file copy were written and joined together. 299 tests passed. |
| 20:30 to 02:15 (2026-12-07) | 5 h 40 min | **Round 3: QA and review.** Scripts for the screenshots and the offline check were written and run. Five reviewers looked at the app from different sides (true to the manual, the 3D picture, phone use, breaking it on purpose, the brief's done list) and logged 65 findings. Two fixers worked through them and a verifier re-checked each one on a fresh build: 54 fixed, 7 partly, 3 left as questions for Craig, 1 was a wrong note about approval (see below). 328 tests passed. |
| 22:13 | | The early build was published to Netlify as the project `spring-collection-3d`. At first Netlify asked for the team log-in. |
| 23:36 | | Craig said the page can be public. The log-in was taken off the live page. Checked at phone size: it opens, shows no Netlify badge, asks no other site for anything, and reloads with the network cut. |
| about 02:15 | | Lead check of the review round: read the verifier's report, looked at the fresh pictures, saved the work. |
| 02:16 to 05:45 | 3 h 30 min | **Round 4: Help and polish.** A "?" Help button and a "How to use" card inside the app (Craig asked for it), three fixes to how the picture is framed, a review, fixes, and a full re-run of the tests, the screenshots and the offline check. 8 findings, all fixed. 348 tests passed; 233 pictures at phone size; offline check 34 of 34. |
| 05:45 onwards | 30 min | Lead check, README brought in line, final build saved to GitHub and published to the live address, then checked there. |

## Approvals

Craig gave these go-aheads in the chat during the build:

- Save the work to GitHub as it goes (branch `ccr-db258a39-mbto4w` of `basfordcraig/manual`). No
  pull request was opened and nothing was pushed to `main`.
- Create a Netlify project and publish the app there. His two existing Netlify sites were not
  touched.
- Make the Netlify page public, for easy use by him and his parents.
- Add files and pages as the project needed them.

Nothing was bought, and nothing that existed before the build was deleted. An earlier copy of this
log said the push and the publish had no recorded approval. That was written by a helper that could
not see the chat, and it was wrong.

## What was not checked

- Nothing was tried on a real phone: frame rate, pinch feel, the Android install to the home
  screen, opening the single file from the phone's Files app, printing the Site sheet from a phone.
- No screen reader was used, and the 3D picture cannot be turned from a keyboard.
- Load times are from the build machine, not from a Pixel or the 2017 MacBook Pro.
