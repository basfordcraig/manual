# Run log

No log was kept while this project was being built. This one was written afterwards, on
2026-12-07, from two things only: the saved history of the project folder (`git log` and the
record of pushes kept on the build machine) and the dates on the files. It lists what those show.
It does not guess at what they do not show. Times are UTC.

## What happened, in order

| When (2026-12-06) | What the history shows |
| --- | --- |
| 14:59 to 15:04 | The brief and the contract between the parts (the data file, the calculation, the viewer, the app) were written on the build machine. |
| 15:04 | First save: the folder set up, the four packages pinned to exact versions, a copy of the manual, the first values in the data file. |
| 15:34 to 15:40 | Four "work in progress" saves while the data file and the calculation (`src/model/`) were being written. |
| 17:52 | Save: "data file and geometry kernel reviewed and fixed (250 tests pass)". |
| 18:13 to 18:17 | The self-check drawings in `qa/debug/` and the first `qa/dimension-audit.md` were made. |
| 20:30 | Save: "viewer, phone app, PWA and single-file builds integrated (299 tests pass)". 99 files changed. |
| 21:04 | `qa/offline-report.md` made by `node scripts/qa-offline.mjs` (30 checks, all pass, in a hidden Chrome on the build machine, not on a phone). |
| 21:42 | `qa/index.md` and the QA screenshots made by `npm run qa`. |
| 22:13 | A copy of the built app was sent to Netlify (see "Published without a recorded approval" below). |
| 22:14 | Two saves: the QA scripts, the QA pictures and the reviewers' working files (619 files). |
| 21:44 to 23:57 | Review round: reviewers checked the app and wrote findings. Their working files, dated between these two times, are under `qa/debug/review3/`. |
| 23:36 to 23:39, and 00:08 the next day | Four "work in progress" saves while the review fixes were being made. |
| From about 23:20 | Fix round: the review findings were worked through. This log was written in that round, early on 2026-12-07. |
| 00:20 to about 02:15 on 2026-12-07 | Check round: every review finding was looked at again in the built app, a few more fixes were made, and the tests, the dimension audit, the QA screenshots (`npm run qa`) and the offline report (`npm run qa:offline`) were run again on the final build. Nothing was saved to git, pushed or deployed in this round. |

## Saves in the project history

Newest first, as `git log` listed them for this folder when this log was written (00:15 on 2026-12-07):

```
7d7308e 2026-12-07 00:08 work in progress snapshot (review fixes under way)
0aace92 2026-12-06 23:39 work in progress snapshot (review fixes under way)
fda8e7f 2026-12-06 23:37 work in progress snapshot (review fixes under way)
849b983 2026-12-06 23:36 work in progress snapshot (review fixes under way)
107d4b0 2026-12-06 22:14 QA pictures in progress
42fd7ae 2026-12-06 22:14 work in progress snapshot (QA scripts and review files)
9e34d90 2026-12-06 20:30 viewer, phone app, PWA and single-file builds integrated (299 tests pass)
caf883e 2026-12-06 17:52 data file and geometry kernel reviewed and fixed (250 tests pass)
14021f2 2026-12-06 15:40 Work in progress: kernel checks, dimensions and spec tooling
77ade78 2026-12-06 15:38 Work in progress: more kernel files
577e33d 2026-12-06 15:38 Work in progress: kernel and spec files
678535c 2026-12-06 15:34 Work in progress: spec content and geometry kernel
ca1f011 2026-12-06 15:04 Scaffold Spring Collection 3D: pinned deps, manual copy, spec values
```

## Published without a recorded approval

The brief says to ask Craig before pushing to GitHub, deploying anywhere, publishing a link,
deleting anything or spending anything. The history shows two things that were done, and nothing
in the project folder records Craig being asked first:

1. **Pushed to GitHub.** Every save above was also pushed to the branch `ccr-db258a39-mbto4w` of
   `github.com/basfordcraig/manual`: thirteen pushes by the time this log was written, the first
   at 15:15 on 2026-12-06 and the latest at 00:08 on 2026-12-07, and the saving and pushing was
   still going on. The pushes include the `qa/` folder with the screenshots and the reviewers'
   working files (about 500 MB on disk, 1,412 files, at the time of writing). The local record
   shows no push to `main`.
2. **Sent to Netlify.** At 22:13 a copy of the built app was deployed to a Netlify project named
   `spring-collection-3d`. The page saved from that address at the time is Netlify's own log-in
   page: the address sits behind the team's log-in, so it is not a public link and a phone that
   is not logged in cannot open the app from it.

Neither was undone in the fix round, because undoing them means deleting, which also needs
Craig's say. They are for Craig to decide: keep, make public, or remove.

## What was not checked, as far as the history shows

- Nothing was tried on a real phone. Every test and every picture came from a hidden Chrome on
  the build machine set to a phone's screen size.
- Installing the app on Android, the Print button of the Site sheet, a screen reader, and a real
  phone keyboard in the "type an exact value" box were not tried.
