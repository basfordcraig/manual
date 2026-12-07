# QA screenshots

Made by `npm run qa` (scripts/qa-screenshots.mjs) on 2026-12-07, from the built app in `dist/` (version 1.0.0).
A hidden Chromium 158.0.8127.88 taps the real buttons, switches and sliders. Phone pictures are 412 x 915 CSS px at device scale factor 1 (412 x 915 px files); each landscape and desktop picture says its own size.
Before each picture the script waits until no model is being built and no camera move is under way, draws one more frame, and checks that the 3D canvas holds a picture.

**This run:** 223 pictures, 0 console or page errors, 0 other failures, 0 console warnings, 20 notes. Took 920 s.

The pictures are what the app drew. Whether the drawing is right is for a person to judge: the notes at the end list what the script measured (labels on top of each other, labels under a bar, small tap targets), not what looks wrong.

## 00. The first visit, and what Reset goes back to

| Picture | What it shows |
| --- | --- |
| [00-01-first-visit-how-to-use-card.png](00-01-first-visit-how-to-use-card.png) | A very first visit, nothing remembered: the "How to use" card opens by itself, once, over the first view. "Moving around" is open; the other headings are folded. "Got it" (or the X, Back, Escape) closes it. |
| [00-02-first-visit.png](00-02-first-visit.png) | The same first visit after "Got it": the collection works, cut open at the corner, close on the bed, with name tags on the main parts and a one-line hint that says where the help is. |
| [00-03-first-visit-moved-away.png](00-03-first-visit-moved-away.png) | The same visit after the hint was put away, the model turned by hand and "Whole site" chosen (before Reset). |
| [00-04-reset-goes-back-to-the-first-view.png](00-04-reset-goes-back-to-the-first-view.png) | After the Reset button: back to the first view (collection works, corner cutaway, name tags). The hint stays away. |
| [00-05-first-view-with-a-panel-open.png](00-05-first-view-with-a-panel-open.png) | The first view with a panel open (Steps): the name tags that still fit above the panel. |
| [00-06-first-visit-dark.png](00-06-first-visit-dark.png) | A first visit with the phone set to dark, after "Got it" on the "How to use" card. |
| [00-07-first-visit-landscape.png](00-07-first-visit-landscape.png) | A first visit with the phone on its side (915 x 412), after "Got it" on the "How to use" card. |
| [00-08-first-visit-desktop.png](00-08-first-visit-desktop.png) | A first visit on a desktop (1280 x 800), after "Got it" on the "How to use" card. |

## 01. View buttons at both zoom levels

| Picture | What it shows |
| --- | --- |
| [01-01-view-works-3d.png](01-01-view-works-3d.png) | 3D view at the "Collection works" zoom. Finished system, no cut, nothing switched on. |
| [01-02-view-works-top.png](01-02-view-works-top.png) | Top view, straight down at the "Collection works" zoom. Finished system, no cut, nothing switched on. |
| [01-03-view-works-side.png](01-03-view-works-side.png) | Side view at the "Collection works" zoom. Finished system, no cut, nothing switched on. |
| [01-04-view-works-front.png](01-04-view-works-front.png) | Front view, looking uphill at the "Collection works" zoom. Finished system, no cut, nothing switched on. |
| [01-05-view-works-turned-by-hand.png](01-05-view-works-turned-by-hand.png) | The model turned by hand (a drag) at the "Collection works" zoom. |
| [01-06-view-works-3d-again.png](01-06-view-works-3d-again.png) | After the "3D" button, pressed at the "Collection works" zoom with the model turned by hand: back on the named view. |
| [01-07-view-site-3d.png](01-07-view-site-3d.png) | 3D view at the "Whole site" zoom. Finished system, no cut, nothing switched on. |
| [01-08-view-site-top.png](01-08-view-site-top.png) | Top view, straight down at the "Whole site" zoom. Finished system, no cut, nothing switched on. |
| [01-09-view-site-side.png](01-09-view-site-side.png) | Side view at the "Whole site" zoom. Finished system, no cut, nothing switched on. |
| [01-10-view-site-front.png](01-10-view-site-front.png) | Front view, looking uphill at the "Whole site" zoom. Finished system, no cut, nothing switched on. |
| [01-11-view-site-turned-by-hand.png](01-11-view-site-turned-by-hand.png) | The model turned by hand (a drag) at the "Whole site" zoom. |
| [01-12-view-site-3d-again.png](01-12-view-site-3d-again.png) | After the "3D" button, pressed at the "Whole site" zoom with the model turned by hand: back on the named view. |

## 02. The four cross sections

| Picture | What it shows |
| --- | --- |
| [02-01-sections-panel.png](02-01-sections-panel.png) | The Sections panel as it opens: the five choices, no cut yet. |
| [02-02-section-length-panel-open.png](02-02-section-length-panel-open.png) | Lengthwise cut down the centre line (uphill to downhill). Sections panel open. |
| [02-03-section-length.png](02-03-section-length.png) | Lengthwise cut down the centre line (uphill to downhill). Panel closed, cut faces filled and hatched. |
| [02-04-section-cross-panel-open.png](02-04-section-cross-panel-open.png) | Crosswise cut across the bed, at the slider’s starting place. Sections panel open. |
| [02-05-section-cross.png](02-05-section-cross.png) | Crosswise cut across the bed, at the slider’s starting place. Panel closed, cut faces filled and hatched. |
| [02-06-section-level-panel-open.png](02-06-section-level-panel-open.png) | Level cut at pipe level (the "Pipe level" button): a plan view through the collector pipe. Sections panel open. |
| [02-07-section-level.png](02-07-section-level.png) | Level cut at pipe level (the "Pipe level" button): a plan view through the collector pipe. Panel closed, cut faces filled and hatched. |
| [02-08-section-corner-panel-open.png](02-08-section-corner-panel-open.png) | Corner cutaway: one quarter of the model removed. Sections panel open. |
| [02-09-section-corner.png](02-09-section-corner.png) | Corner cutaway: one quarter of the model removed. Panel closed, cut faces filled and hatched. |
| [02-10-section-key.png](02-10-section-key.png) | The key to the cut faces: each material’s colour and hatch pattern with its name (Sections panel dragged tall, scrolled to the end). |
| [02-11-section-cross-at-the-eye.png](02-11-section-cross-at-the-eye.png) | Crosswise cut moved with the slider: at the eye. The panel reads "At the eye". |
| [02-12-section-cross-at-the-wall.png](02-12-section-cross-at-the-wall.png) | Crosswise cut moved with the slider: at the point of the wall. The panel reads "At the point of the wall". |
| [02-13-section-cross-past-the-wall.png](02-13-section-cross-past-the-wall.png) | Crosswise cut moved with the slider: at the downhill end of the slider (past the wall). The panel reads "28 ft 6 in downhill of the eye". |
| [02-14-section-level-at-the-flat-spot.png](02-14-section-level-at-the-flat-spot.png) | Level cut moved with the slider. The panel reads "Level with the flat spot". |
| [02-15-section-length-turned-by-hand.png](02-15-section-length-turned-by-hand.png) | Lengthwise cut with the model turned by hand: the cut face seen from another side. |
| [02-16-section-length-face-the-cut.png](02-16-section-length-face-the-cut.png) | After "Face the cut" in the Sections panel: the camera is back square-on to the cut face. |

## 03. The first card: Stage 1 and the New York approval check

| Picture | What it shows |
| --- | --- |
| [03-01-steps-panel-start.png](03-01-steps-panel-start.png) | The Steps panel before the build is started: "Finished system", the Start button and the step list. |
| [03-02-first-card.png](03-02-first-card.png) | The first card, before any digging: Stage 1 (Prepare) and the New York approval check. Panel as it opens. |
| [03-03-first-card-tall-1.png](03-03-first-card-tall-1.png) | The first card with the panel dragged tall: the New York rule check. |
| [03-04-first-card-tall-2.png](03-04-first-card-tall-2.png) | The first card, scrolled down (page 2). |

## 04. Every build step, Stages 2 to 7

| Picture | What it shows |
| --- | --- |
| [04-01-step-1-0-prepare.png](04-01-step-1-0-prepare.png) | Step 1-0: Stage 1 (Prepare), "Prepare". Steps panel open with the step text. The step asks for: 3d, none. |
| [04-02-step-2-1-mark-the-ditch.png](04-02-step-2-1-mark-the-ditch.png) | Step 2-1: Stage 2 (Divert surface water first), "Mark the ditch". Steps panel open with the step text. The step asks for: top, none, runoff, dimensions. |
| [04-03-step-2-1-mark-the-ditch-panel-closed.png](04-03-step-2-1-mark-the-ditch-panel-closed.png) | Step 2-1 again with the panel closed: the step bar (Back, name, Next) and the model on the whole screen. |
| [04-04-step-2-2-direction.png](04-04-step-2-2-direction.png) | Step 2-2: Stage 2 (Divert surface water first), "Direction". Steps panel open with the step text. The step asks for: 3d, none. |
| [04-05-step-2-3-dig.png](04-05-step-2-3-dig.png) | Step 2-3: Stage 2 (Divert surface water first), "Dig". Steps panel open with the step text. The step asks for: side, length, dimensions. |
| [04-06-step-2-4-limits.png](04-06-step-2-4-limits.png) | Step 2-4: Stage 2 (Divert surface water first), "Limits". Steps panel open with the step text. The step asks for: 3d, length, runoff, water. |
| [04-07-step-2-5-finish.png](04-07-step-2-5-finish.png) | Step 2-5: Stage 2 (Divert surface water first), "Finish". Steps panel open with the step text. The step asks for: 3d, none, runoff. |
| [04-08-step-2-6-temporary-channel.png](04-08-step-2-6-temporary-channel.png) | Step 2-6: Stage 2 (Divert surface water first), "Temporary channel". Steps panel open with the step text. The step asks for: 3d, none, water. |
| [04-09-step-3-1-follow-the-water.png](04-09-step-3-1-follow-the-water.png) | Step 3-1: Stage 3 (Open the spring), "Follow the water". Steps panel open with the step text. The step asks for: 3d, none, water. |
| [04-10-step-3-1-follow-the-water-panel-closed.png](04-10-step-3-1-follow-the-water-panel-closed.png) | Step 3-1 again with the panel closed: the step bar (Back, name, Next) and the model on the whole screen. |
| [04-11-step-3-2-how-far-back.png](04-11-step-3-2-how-far-back.png) | Step 3-2: Stage 3 (Open the spring), "How far back". Steps panel open with the step text. The step asks for: side, length, water, dimensions. |
| [04-12-step-3-3-find-the-eye.png](04-12-step-3-3-find-the-eye.png) | Step 3-3: Stage 3 (Open the spring), "Find the eye". Steps panel open with the step text. The step asks for: 3d, none, water. |
| [04-13-step-3-4-how-far-down.png](04-13-step-3-4-how-far-down.png) | Step 3-4: Stage 3 (Open the spring), "How far down". Steps panel open with the step text. The step asks for: side, length, water. |
| [04-14-step-3-5-how-to-recognize-it.png](04-14-step-3-5-how-to-recognize-it.png) | Step 3-5: Stage 3 (Open the spring), "How to recognize it". Steps panel open with the step text. The step asks for: 3d, length, water. |
| [04-15-step-3-6-stop-on-it.png](04-15-step-3-6-stop-on-it.png) | Step 3-6: Stage 3 (Open the spring), "Stop on it". Steps panel open with the step text. The step asks for: side, length. |
| [04-16-step-3-7-clean-the-cut.png](04-16-step-3-7-clean-the-cut.png) | Step 3-7: Stage 3 (Open the spring), "Clean the cut". Steps panel open with the step text. The step asks for: top, none. |
| [04-17-step-4-1-key-trench.png](04-17-step-4-1-key-trench.png) | Step 4-1: Stage 4 (Build the wall and the gravel bed), "Key trench". Steps panel open with the step text. The step asks for: top, none. |
| [04-18-step-4-1-key-trench-panel-closed.png](04-18-step-4-1-key-trench-panel-closed.png) | Step 4-1 again with the panel closed: the step bar (Back, name, Next) and the model on the whole screen. |
| [04-19-step-4-2-key-depth.png](04-19-step-4-2-key-depth.png) | Step 4-2: Stage 4 (Build the wall and the gravel bed), "Key depth". Steps panel open with the step text. The step asks for: side, length, dimensions. |
| [04-20-step-4-3-wall.png](04-20-step-4-3-wall.png) | Step 4-3: Stage 4 (Build the wall and the gravel bed), "Wall". Steps panel open with the step text. The step asks for: 3d, none, water. |
| [04-21-step-4-4-pipe-through-the-wall.png](04-21-step-4-4-pipe-through-the-wall.png) | Step 4-4: Stage 4 (Build the wall and the gravel bed), "Pipe through the wall". Steps panel open with the step text. The step asks for: side, length, water. |
| [04-22-step-4-5-collector.png](04-22-step-4-5-collector.png) | Step 4-5: Stage 4 (Build the wall and the gravel bed), "Collector". Steps panel open with the step text. The step asks for: 3d, length. |
| [04-23-step-4-6-gravel.png](04-23-step-4-6-gravel.png) | Step 4-6: Stage 4 (Build the wall and the gravel bed), "Gravel". Steps panel open with the step text. The step asks for: 3d, length, dimensions. |
| [04-24-step-4-7-never-dam-the-spring.png](04-24-step-4-7-never-dam-the-spring.png) | Step 4-7: Stage 4 (Build the wall and the gravel bed), "Never dam the spring". Steps panel open with the step text. The step asks for: 3d, length, water. |
| [04-25-step-4-8-membrane.png](04-25-step-4-8-membrane.png) | Step 4-8: Stage 4 (Build the wall and the gravel bed), "Membrane". Steps panel open with the step text. The step asks for: 3d, none. |
| [04-26-step-4-9-clay-cap.png](04-26-step-4-9-clay-cap.png) | Step 4-9: Stage 4 (Build the wall and the gravel bed), "Clay cap". Steps panel open with the step text. The step asks for: 3d, length. |
| [04-27-step-4-10-second-membrane.png](04-27-step-4-10-second-membrane.png) | Step 4-10: Stage 4 (Build the wall and the gravel bed), "Second membrane". Steps panel open with the step text. The step asks for: 3d, length, dimensions. |
| [04-28-step-4-11-backfill.png](04-28-step-4-11-backfill.png) | Step 4-11: Stage 4 (Build the wall and the gravel bed), "Backfill". Steps panel open with the step text. The step asks for: 3d, length, dimensions. |
| [04-29-step-5-1-place-it.png](04-29-step-5-1-place-it.png) | Step 5-1: Stage 5 (Set the spring box), "Place it". Steps panel open with the step text. The step asks for: side, length. |
| [04-30-step-5-1-place-it-panel-closed.png](04-30-step-5-1-place-it-panel-closed.png) | Step 5-1 again with the panel closed: the step bar (Back, name, Next) and the model on the whole screen. |
| [04-31-step-5-2-base.png](04-31-step-5-2-base.png) | Step 5-2: Stage 5 (Set the spring box), "Base". Steps panel open with the step text. The step asks for: 3d, length. |
| [04-32-step-5-3-inlet.png](04-32-step-5-3-inlet.png) | Step 5-3: Stage 5 (Set the spring box), "Inlet". Steps panel open with the step text. The step asks for: side, length, water. |
| [04-33-step-5-4-overflow.png](04-33-step-5-4-overflow.png) | Step 5-4: Stage 5 (Set the spring box), "Overflow". Steps panel open with the step text. The step asks for: 3d, length, water, dimensions. |
| [04-34-step-5-5-supply-outlet.png](04-34-step-5-5-supply-outlet.png) | Step 5-5: Stage 5 (Set the spring box), "Supply outlet". Steps panel open with the step text. The step asks for: side, length, dimensions. |
| [04-35-step-5-6-drain.png](04-35-step-5-6-drain.png) | Step 5-6: Stage 5 (Set the spring box), "Drain". Steps panel open with the step text. The step asks for: 3d, length, dimensions. |
| [04-36-step-5-7-vent.png](04-36-step-5-7-vent.png) | Step 5-7: Stage 5 (Set the spring box), "Vent". Steps panel open with the step text. The step asks for: 3d, none. |
| [04-37-step-5-8-lid.png](04-37-step-5-8-lid.png) | Step 5-8: Stage 5 (Set the spring box), "Lid". Steps panel open with the step text. The step asks for: 3d, length, dimensions. |
| [04-38-step-5-9-grade.png](04-38-step-5-9-grade.png) | Step 5-9: Stage 5 (Set the spring box), "Grade". Steps panel open with the step text. The step asks for: 3d, none. |
| [04-39-step-5-10-frost.png](04-39-step-5-10-frost.png) | Step 5-10: Stage 5 (Set the spring box), "Frost". Steps panel open with the step text. The step asks for: side, length, frost, dimensions. |
| [04-40-step-6-1-trench.png](04-40-step-6-1-trench.png) | Step 6-1: Stage 6 (Run the supply line), "Trench". Steps panel open with the step text. The step asks for: side, length, frost. |
| [04-41-step-6-1-trench-panel-closed.png](04-41-step-6-1-trench-panel-closed.png) | Step 6-1 again with the panel closed: the step bar (Back, name, Next) and the model on the whole screen. |
| [04-42-step-6-2-pipe.png](04-42-step-6-2-pipe.png) | Step 6-2: Stage 6 (Run the supply line), "Pipe". Steps panel open with the step text. The step asks for: 3d, length. |
| [04-43-step-6-3-grade.png](04-43-step-6-3-grade.png) | Step 6-3: Stage 6 (Run the supply line), "Grade". Steps panel open with the step text. The step asks for: side, length, water, dimensions. |
| [04-44-step-6-4-bedding.png](04-44-step-6-4-bedding.png) | Step 6-4: Stage 6 (Run the supply line), "Bedding". Steps panel open with the step text. The step asks for: 3d, corner, frost. |
| [04-45-step-6-5-raw-water-tap.png](04-45-step-6-5-raw-water-tap.png) | Step 6-5: Stage 6 (Run the supply line), "Raw water tap". Steps panel open with the step text. The step asks for: 3d, none. |
| [04-46-step-7-1-protect.png](04-46-step-7-1-protect.png) | Step 7-1: Stage 7 (Finish), "Protect". Steps panel open with the step text. The step asks for: top, none. |
| [04-47-step-7-1-protect-panel-closed.png](04-47-step-7-1-protect-panel-closed.png) | Step 7-1 again with the panel closed: the step bar (Back, name, Next) and the model on the whole screen. |
| [04-48-step-7-2-record.png](04-48-step-7-2-record.png) | Step 7-2: Stage 7 (Finish), "Record". Steps panel open with the step text. The step asks for: 3d, none. |
| [04-49-step-7-3-disinfect-and-test.png](04-49-step-7-3-disinfect-and-test.png) | Step 7-3: Stage 7 (Finish), "Disinfect and test". Steps panel open with the step text. The step asks for: 3d, length, water. |
| [04-50-step-list.png](04-50-step-list.png) | The step list, opened from the last step (the current step is marked). |
| [04-51-after-the-last-step.png](04-51-after-the-last-step.png) | After "Next" on the last step: back to the finished system. |

## 05. Panels: Layers, Checks, My site, a part card

| Picture | What it shows |
| --- | --- |
| [05-01-layers-panel.png](05-01-layers-panel.png) | The Layers panel: Peel, Pull apart, see-through soil, scale helpers and a switch for every part. As it opens: the model stays visible above it. |
| [05-02-layers-panel-tall-1.png](05-02-layers-panel-tall-1.png) | The Layers panel: Peel, Pull apart, see-through soil, scale helpers and a switch for every part. Panel dragged tall, top of the list. |
| [05-03-layers-panel-tall-2.png](05-03-layers-panel-tall-2.png) | The Layers panel: Peel, Pull apart, see-through soil, scale helpers and a switch for every part. Panel dragged tall, scrolled down (page 2). |
| [05-04-layers-panel-tall-3.png](05-04-layers-panel-tall-3.png) | The Layers panel: Peel, Pull apart, see-through soil, scale helpers and a switch for every part. Panel dragged tall, scrolled down (page 3). |
| [05-05-layers-panel-tall-4.png](05-05-layers-panel-tall-4.png) | The Layers panel: Peel, Pull apart, see-through soil, scale helpers and a switch for every part. Panel dragged tall, scrolled down (page 4). |
| [05-06-checks-panel-all-pass.png](05-06-checks-panel-all-pass.png) | The Checks panel at the default values: "All 15 checks pass". As it opens: the model stays visible above it. |
| [05-07-checks-panel-all-pass-tall-1.png](05-07-checks-panel-all-pass-tall-1.png) | The Checks panel at the default values: "All 15 checks pass". Panel dragged tall, top of the list. |
| [05-08-checks-panel-all-pass-tall-2.png](05-08-checks-panel-all-pass-tall-2.png) | The Checks panel at the default values: "All 15 checks pass". Panel dragged tall, scrolled down (page 2). |
| [05-09-checks-panel-all-pass-tall-3.png](05-09-checks-panel-all-pass-tall-3.png) | The Checks panel at the default values: "All 15 checks pass". Panel dragged tall, scrolled down (page 3). |
| [05-10-checks-panel-all-pass-tall-4.png](05-10-checks-panel-all-pass-tall-4.png) | The Checks panel at the default values: "All 15 checks pass". Panel dragged tall, scrolled down (page 4). |
| [05-11-checks-panel-all-pass-tall-5.png](05-11-checks-panel-all-pass-tall-5.png) | The Checks panel at the default values: "All 15 checks pass". Panel dragged tall, scrolled down (page 5). |
| [05-12-checks-panel-all-pass-tall-6.png](05-12-checks-panel-all-pass-tall-6.png) | The Checks panel at the default values: "All 15 checks pass". Panel dragged tall, scrolled down (page 6). |
| [05-13-my-site-panel.png](05-13-my-site-panel.png) | The My site panel at the defaults. As it opens: the model stays visible above it. |
| [05-14-my-site-panel-tall-1.png](05-14-my-site-panel-tall-1.png) | The My site panel at the defaults. Panel dragged tall, top of the list. |
| [05-15-my-site-panel-tall-2.png](05-15-my-site-panel-tall-2.png) | The My site panel at the defaults. Panel dragged tall, scrolled down (page 2). |
| [05-16-my-site-box-height-lowered.png](05-16-my-site-box-height-lowered.png) | My site after the Box height value was stepped down to 4 ft with its minus button (a new saved site is made; the defaults stay). |
| [05-17-checks-panel-with-a-failure.png](05-17-checks-panel-with-a-failure.png) | The Checks panel with Box height at 4 ft: failing check(s) 9, 12. |
| [05-18-checks-failed-check-tapped.png](05-18-checks-failed-check-tapped.png) | A failed check tapped: it opens, and the parts involved are highlighted and centred in the model above. |
| [05-19-checks-failed-check-tapped-tall.png](05-19-checks-failed-check-tapped-tall.png) | The same failed check with the panel dragged tall: its sentence, the manual quote and the part chips. |
| [05-20-checks-failed-check-model.png](05-20-checks-failed-check-model.png) | The model after the failed check was tapped, panel closed: the highlighted parts. |
| [05-21-mistake-ditch-aimed-at-the-spring.png](05-21-mistake-ditch-aimed-at-the-spring.png) | "Right and wrong": a ditch aimed at the spring, switched on in the Checks panel. Failing check(s): 14. Panel closed. |
| [05-22-mistake-ditch-aimed-at-the-spring-checks.png](05-22-mistake-ditch-aimed-at-the-spring-checks.png) | The Checks panel while that mistake is shown. |
| [05-23-mistake-blocked-pipe.png](05-23-mistake-blocked-pipe.png) | "Right and wrong": a blocked pipe that dams the spring, switched on in the Checks panel. Failing check(s): 6. Panel closed. |
| [05-24-mistake-blocked-pipe-checks.png](05-24-mistake-blocked-pipe-checks.png) | The Checks panel while that mistake is shown. |
| [05-25-mistakes-off-again.png](05-25-mistakes-off-again.png) | After "Show it right": back to the finished system. |
| [05-26-part-card-cutoffwall.png](05-26-part-card-cutoffwall.png) | A part card, opened by tapping the part on the cut face: "Cutoff wall (dam)". The part is highlighted in the model. |
| [05-27-part-card-cutoffwall-tall-1.png](05-27-part-card-cutoffwall-tall-1.png) | The "Cutoff wall (dam)" card with the panel dragged tall: what it does, size, sizes in the model now, status. |
| [05-28-part-card-cutoffwall-tall-2.png](05-28-part-card-cutoffwall-tall-2.png) | The "Cutoff wall (dam)" card scrolled down (page 2): material note and where it is in the manual. |
| [05-29-part-card-cutoffwall-tall-3.png](05-29-part-card-cutoffwall-tall-3.png) | The "Cutoff wall (dam)" card scrolled down (page 3): material note and where it is in the manual. |
| [05-30-double-tap-soilcover.png](05-30-double-tap-soilcover.png) | After a double tap on "Soil cover" in the upper half of the screen: the camera centres on the spot, and the part's card is open. |
| [05-31-double-tap-low-gravelbed.png](05-31-double-tap-low-gravelbed.png) | After a double tap on "Gravel bed" in the lower half of the screen: the first tap opened the card, and the camera moved. |
| [05-32-part-card-collector-pipe-tall.png](05-32-part-card-collector-pipe-tall.png) | The "Collector pipe" card, opened from the Layers list, panel dragged tall. |

## 06. Switches: Dimensions, Water, Runoff, Frost, See-through

| Picture | What it shows |
| --- | --- |
| [06-01-dimensions-works-3d.png](06-01-dimensions-works-3d.png) | Dimensions on, "Collection works" zoom, 3D view, no cut. |
| [06-02-dimensions-lengthwise-cut.png](06-02-dimensions-lengthwise-cut.png) | Dimensions on with the lengthwise cut (the app comes in close on the bed). |
| [06-03-dimensions-lengthwise-cut-side.png](06-03-dimensions-lengthwise-cut-side.png) | Dimensions on, lengthwise cut, Side view. |
| [06-04-dimensions-with-a-panel-open.png](06-04-dimensions-with-a-panel-open.png) | Dimensions on, lengthwise cut, Side view, with the Layers panel open: how many labels still fit. |
| [06-05-dimensions-whole-site.png](06-05-dimensions-whole-site.png) | Dimensions on at the "Whole site" zoom, 3D view. |
| [06-06-dimensions-whole-site-top.png](06-06-dimensions-whole-site-top.png) | Dimensions on at the "Whole site" zoom, Top view (ditch distance, keep-clear zone). |
| [06-07-water-works-3d.png](06-07-water-works-3d.png) | Water on, "Collection works" zoom, 3D view, no cut: only what is above ground can show. |
| [06-08-water-lengthwise-cut.png](06-08-water-lengthwise-cut.png) | Water on with the lengthwise cut: blue flow along the tight layer, into the gravel and the pipe, through the wall. |
| [06-09-water-lengthwise-cut-side.png](06-09-water-lengthwise-cut-side.png) | Water on, lengthwise cut, Side view. |
| [06-10-water-see-through.png](06-10-water-see-through.png) | Water on with See-through soil, 3D view, no cut: the flow to the box and out by the overflow. |
| [06-11-runoff-with-the-ditch.png](06-11-runoff-with-the-ditch.png) | Runoff on at the "Whole site" zoom, 3D view, WITH the ditch: green flow caught and led around both sides. |
| [06-12-runoff-with-the-ditch-top.png](06-12-runoff-with-the-ditch-top.png) | Runoff on, WITH the ditch, Top view. |
| [06-13-runoff-no-ditch-switch-in-layers.png](06-13-runoff-no-ditch-switch-in-layers.png) | Where "No ditch" lives on a phone: the switch "Runoff with no ditch" in the Layers panel, switched on (Top view behind). |
| [06-14-runoff-without-the-ditch-top.png](06-14-runoff-without-the-ditch-top.png) | Runoff on with "No ditch", Top view: where the rain would run with no ditch (down the swale to the spring). |
| [06-15-runoff-without-the-ditch.png](06-15-runoff-without-the-ditch.png) | Runoff on with "No ditch", 3D view. |
| [06-16-runoff-without-the-ditch-works.png](06-16-runoff-without-the-ditch-works.png) | Runoff on with "No ditch", "Collection works" zoom: the runoff arriving at the spring. |
| [06-17-runoff-with-the-ditch-works.png](06-17-runoff-with-the-ditch-works.png) | Runoff on WITH the ditch again, "Collection works" zoom. |
| [06-18-frost-works-3d.png](06-18-frost-works-3d.png) | Frost on, "Collection works" zoom, 3D view, no cut. |
| [06-19-frost-lengthwise-cut-side.png](06-19-frost-lengthwise-cut-side.png) | Frost on with the lengthwise cut, Side view: the surface at frost depth, so anything above it is obvious. |
| [06-20-frost-lengthwise-cut-3d.png](06-20-frost-lengthwise-cut-3d.png) | Frost on with the lengthwise cut, 3D view. |
| [06-21-see-through-works-3d.png](06-21-see-through-works-3d.png) | See-through soil on, "Collection works" zoom, 3D view: the buried parts showing through. |
| [06-22-see-through-works-top.png](06-22-see-through-works-top.png) | See-through soil on, Top view. |
| [06-23-see-through-works-side.png](06-23-see-through-works-side.png) | See-through soil on, Side view. |
| [06-24-see-through-whole-site.png](06-24-see-through-whole-site.png) | See-through soil on at the "Whole site" zoom. |

## 07. Peel, Pull apart, scale helpers

| Picture | What it shows |
| --- | --- |
| [07-01-peel-half-way-panel-open.png](07-01-peel-half-way-panel-open.png) | Peel half way (4 of 8). The slider reads "Removed down to: Clay cap". Layers panel open. |
| [07-02-peel-half-way.png](07-02-peel-half-way.png) | Peel half way (4 of 8), panel closed. |
| [07-03-peel-1-of-8.png](07-03-peel-1-of-8.png) | Peel at 1 of 8: "Removed down to: Top of the soil cover". |
| [07-04-peel-7-of-8.png](07-04-peel-7-of-8.png) | Peel at 7 of 8: "Removed down to: Cutoff wall (dam), Collector pipe, Solid pipe through the wall". |
| [07-05-peel-8-of-8.png](07-05-peel-8-of-8.png) | Peel at 8 of 8: "Removed down to: Undisturbed soil, Spring box, Diversion ditch and berm". |
| [07-06-pull-apart-half-panel-open.png](07-06-pull-apart-half-panel-open.png) | Pull apart at 50%, Layers panel open. |
| [07-07-pull-apart-half.png](07-07-pull-apart-half.png) | Pull apart at 50%, panel closed: the layers lifted apart, with guide lines. |
| [07-08-pull-apart-full.png](07-08-pull-apart-full.png) | Pull apart at 100%, 3D view. |
| [07-09-pull-apart-full-side.png](07-09-pull-apart-full-side.png) | Pull apart at 100%, Side view. |
| [07-10-pull-apart-full-lengthwise-cut.png](07-10-pull-apart-full-lengthwise-cut.png) | Pull apart at 100% with the lengthwise cut. |
| [07-11-scale-helpers.png](07-11-scale-helpers.png) | Scale helpers on: the 6 ft person, the shovel and the 1 ft grid. "Collection works" zoom, 3D view. |
| [07-12-scale-helpers-lengthwise-cut.png](07-12-scale-helpers-lengthwise-cut.png) | Scale helpers on with the lengthwise cut (close in on the bed). |
| [07-13-layer-switches-off-panel-open.png](07-13-layer-switches-off-panel-open.png) | Three parts switched off with their own switches (Soil cover, Second membrane, Clay cap). Layers panel open. |
| [07-14-layer-switches-off.png](07-14-layer-switches-off.png) | The same, panel closed: the membrane over the gravel shows where the cover was. |

## 08. About card and dark theme

| Picture | What it shows |
| --- | --- |
| [08-01-about-card.png](08-01-about-card.png) | The About card: a learning aid, not an engineered design, and the manual’s opening warnings. As it opens: the model stays visible above it. |
| [08-02-about-card-tall-1.png](08-02-about-card-tall-1.png) | The About card: a learning aid, not an engineered design, and the manual’s opening warnings. Panel dragged tall, top of the list. |
| [08-03-about-card-tall-2.png](08-03-about-card-tall-2.png) | The About card: a learning aid, not an engineered design, and the manual’s opening warnings. Panel dragged tall, scrolled down (page 2). |
| [08-04-about-card-tall-3.png](08-04-about-card-tall-3.png) | The About card: a learning aid, not an engineered design, and the manual’s opening warnings. Panel dragged tall, scrolled down (page 3). |
| [08-05-about-card-tall-4.png](08-05-about-card-tall-4.png) | The About card: a learning aid, not an engineered design, and the manual’s opening warnings. Panel dragged tall, scrolled down (page 4). |
| [08-06-about-card-tall-5.png](08-06-about-card-tall-5.png) | The About card: a learning aid, not an engineered design, and the manual’s opening warnings. Panel dragged tall, scrolled down (page 5). |
| [08-07-dark-theme-about.png](08-07-dark-theme-about.png) | Dark theme, just switched on in the About card ("Light or dark"). |
| [08-08-dark-theme-3d.png](08-08-dark-theme-3d.png) | Dark theme: finished system, 3D view, "Collection works" zoom. |
| [08-09-dark-theme-sections-panel.png](08-09-dark-theme-sections-panel.png) | Dark theme: lengthwise cut with Dimensions on, Sections panel open. |
| [08-10-dark-theme-lengthwise-cut.png](08-10-dark-theme-lengthwise-cut.png) | Dark theme: lengthwise cut with Dimensions on, panel closed. |
| [08-11-dark-theme-water-side.png](08-11-dark-theme-water-side.png) | Dark theme: lengthwise cut, Water on, Side view. |
| [08-12-dark-theme-checks.png](08-12-dark-theme-checks.png) | Dark theme: the Checks panel. |
| [08-13-dark-theme-step.png](08-13-dark-theme-step.png) | Dark theme: a build step (2-1) with the Steps panel open. |

## 09. Landscape phone and desktop

| Picture | What it shows |
| --- | --- |
| [09-01-landscape-3d.png](09-01-landscape-3d.png) | Phone on its side (915 x 412): finished system, 3D view. |
| [09-02-landscape-step.png](09-02-landscape-step.png) | Phone on its side: a build step with the Steps panel open beside the model. |
| [09-03-landscape-checks.png](09-03-landscape-checks.png) | Phone on its side: the Checks panel. |
| [09-04-desktop-3d.png](09-04-desktop-3d.png) | Desktop (1280 x 800): finished system, 3D view. |
| [09-05-desktop-lengthwise-cut-dimensions.png](09-05-desktop-lengthwise-cut-dimensions.png) | Desktop: lengthwise cut with Dimensions on and the Sections panel at the side. |
| [09-06-desktop-step.png](09-06-desktop-step.png) | Desktop: a build step with the Steps panel at the side. |
| [09-07-desktop-part-card.png](09-07-desktop-part-card.png) | Desktop: a part card opened by a mouse click on the model ("Gravel bed"). |

## 10. Site sheet and Print, compare, typed values, keyboard, no-3D fallback

| Picture | What it shows |
| --- | --- |
| [10-01-my-site-sizes-the-model-picks.png](10-01-my-site-sizes-the-model-picks.png) | My site, the folded group "Sizes the model picks" opened (panel dragged tall). |
| [10-02-my-site-share-and-back-up.png](10-02-my-site-share-and-back-up.png) | My site, the folded group "Share and back up" opened (panel dragged tall). |
| [10-03-typed-value-refused.png](10-03-typed-value-refused.png) | The "type an exact value" box for the box distance, with 99 ft typed: refused with "Outside the range this model draws: 8 ft to 40 ft". |
| [10-04-typed-value-set.png](10-04-typed-value-set.png) | After typing 22 ft 6 in: the row reads "22 ft 6 in", a saved site was made, and the model is redrawn. |
| [10-05-value-ticked-measured.png](10-05-value-ticked-measured.png) | The box distance ticked "Measured": shown as measured on site, with the date, and locked. |
| [10-06-compare-sites.png](10-06-compare-sites.png) | The Compare page: the defaults and the saved site side by side. |
| [10-07-site-sheet.png](10-07-site-sheet.png) | The Site sheet page as it opens on the phone, with its Print button. |
| [10-08-site-sheet-as-printed.png](10-08-site-sheet-as-printed.png) | The Site sheet under the browser's print rules (print media), whole page in one picture. On paper: top bar hidden, tab bar hidden, 3D canvas hidden, Print button hidden. |
| [10-09-keyboard-focus.png](10-09-keyboard-focus.png) | Keyboard only, desktop: Top view chosen with Enter, Checks opened with Enter, then Tab once: where the focus ring is. |
| [10-10-section-chosen-under-a-tall-panel.png](10-10-section-chosen-under-a-tall-panel.png) | The lengthwise cut chosen while the Sections panel was dragged tall, then the panel closed. The camera stands 1.0 times as far away as when the same cut is chosen with the panel at its usual height. |
| [10-11-no-3d-graphics.png](10-11-no-3d-graphics.png) | What a device with no 3D graphics gets (the app opened with ?noWebGL=1): a plain message in place of the model. |
| [10-12-no-3d-graphics-checks.png](10-12-no-3d-graphics-checks.png) | No 3D graphics: the Checks panel still opens and works. |

## 11. Offline test pictures

Made by `node scripts/qa-offline.mjs`, not by this run. The results are in [offline-report.md](offline-report.md).

| Picture | What it shows |
| --- | --- |
| [11-01-offline-pwa-0-after-reload.png](11-01-offline-pwa-0-after-reload.png) | Installed app, offline: the app after the reload with the network cut. |
| [11-01-offline-pwa-1-top-view.png](11-01-offline-pwa-1-top-view.png) | Installed app, offline: after the "Top" view button. |
| [11-01-offline-pwa-2-lengthwise-cut.png](11-01-offline-pwa-2-lengthwise-cut.png) | Installed app, offline: after the "Lengthwise" section. |
| [11-01-offline-pwa-3-build-step.png](11-01-offline-pwa-3-build-step.png) | Installed app, offline: after Start and three times Next in Steps. |
| [11-01-offline-pwa-4-help-card.png](11-01-offline-pwa-4-help-card.png) | Installed app, offline: the "How to use" card opened with the "?", at "Using it with no signal". |
| [11-02-offline-single-file-0-after-reload.png](11-02-offline-single-file-0-after-reload.png) | Single file opened from disk, offline: the app after the reload with the network cut. |
| [11-02-offline-single-file-1-top-view.png](11-02-offline-single-file-1-top-view.png) | Single file opened from disk, offline: after the "Top" view button. |
| [11-02-offline-single-file-2-lengthwise-cut.png](11-02-offline-single-file-2-lengthwise-cut.png) | Single file opened from disk, offline: after the "Lengthwise" section. |
| [11-02-offline-single-file-3-build-step.png](11-02-offline-single-file-3-build-step.png) | Single file opened from disk, offline: after Start and three times Next in Steps. |
| [11-02-offline-single-file-4-help-card.png](11-02-offline-single-file-4-help-card.png) | Single file opened from disk, offline: the "How to use" card opened with the "?", at "Using it with no signal". |

## 12. The "?" Help button and the "How to use" card

| Picture | What it shows |
| --- | --- |
| [12-01-help-button-main-screen.png](12-01-help-button-main-screen.png) | The main screen on a phone: the "?" Help button sits at the top left, joined to the app's name. This is a later visit, so no card opens by itself. |
| [12-02-help-button-with-a-panel-open.png](12-02-help-button-with-a-panel-open.png) | The "?" stays on screen with a panel open. Here: build step 3, the lengthwise cut, the model turned by hand, the Layers panel scrolled down. The card is opened from here next. |
| [12-03-help-card-open.png](12-03-help-card-open.png) | The "How to use" card, opened with the "?" over the place in the picture before. The first heading is open, the rest are folded. The page behind is dimmed and cannot be tapped. |
| [12-04-help-card-closed-same-place.png](12-04-help-card-closed-same-place.png) | After the card was opened and closed five ways (X, "Got it", Back, Escape, a tap beside it): the same step, cut, camera, panel and scroll position as before. |
| [12-05-help-section-moving.png](12-05-help-section-moving.png) | The card with "Moving around" open (8 lines, 79 words) and the other headings folded. |
| [12-06-help-section-inside.png](12-06-help-section-inside.png) | The card with "Looking inside" open (7 lines, 75 words) and the other headings folded. |
| [12-07-help-section-build.png](12-07-help-section-build.png) | The card with "Learning how it is built" open (4 lines, 58 words) and the other headings folded. |
| [12-08-help-section-site.png](12-08-help-section-site.png) | The card with "Setting it up for your spring" open (6 lines, 77 words) and the other headings folded. |
| [12-09-help-section-checks.png](12-09-help-section-checks.png) | The card with "Checks" open (4 lines, 57 words) and the other headings folded. |
| [12-10-help-section-labels.png](12-10-help-section-labels.png) | The card with "What the labels on numbers mean" open (9 lines, 102 words) and the other headings folded. |
| [12-11-help-section-offline.png](12-11-help-section-offline.png) | The card with "Using it with no signal" open (3 lines, 54 words) and the other headings folded. |
| [12-12-help-card-all-open-end.png](12-12-help-card-all-open-end.png) | Every heading open at once, scrolled to the end of the card: the closing line (a learning aid, not an engineered design) and "Got it". |
| [12-13-help-button-in-about.png](12-13-help-button-in-about.png) | The About panel as it opens: "How to use this app" is its first button. |
| [12-14-help-opened-from-about.png](12-14-help-opened-from-about.png) | The card opened with the button in About. |
| [12-15-help-card-text-large.png](12-15-help-card-text-large.png) | The card with the Text size setting at "Large" (set in About). |
| [12-16-help-card-text-large-labels.png](12-16-help-card-text-large-labels.png) | Text size "Large": the list of status labels, the longest section. |
| [12-17-help-card-text-larger.png](12-17-help-card-text-larger.png) | The card with the Text size setting at "Larger" (set in About). |
| [12-18-help-card-text-larger-labels.png](12-18-help-card-text-larger-labels.png) | Text size "Larger": the list of status labels, the longest section. |
| [12-19-help-button-dark.png](12-19-help-button-dark.png) | The main screen with the phone set to dark: the "?" at the top left. |
| [12-20-help-card-dark.png](12-20-help-card-dark.png) | The card with the phone set to dark. |
| [12-21-help-card-dark-labels.png](12-21-help-card-dark-labels.png) | Dark: the status labels, each as the same coloured tag the app puts on a number. |
| [12-22-help-button-small-phone.png](12-22-help-button-small-phone.png) | A small phone (360 x 640): the app's name goes on two lines to leave room for the "?". |
| [12-23-help-card-small-phone.png](12-23-help-card-small-phone.png) | The card on a small phone (360 x 640). |
| [12-24-help-button-landscape.png](12-24-help-button-landscape.png) | Phone on its side (915 x 412): the app's name is left out of the top bar here, and the "?" is its first button. |
| [12-25-help-card-landscape.png](12-25-help-card-landscape.png) | The card with the phone on its side, opened over the Checks panel. It scrolls; the X and "Got it" stay in view. |
| [12-26-help-card-landscape-no-signal.png](12-26-help-card-landscape-no-signal.png) | Phone on its side: "Using it with no signal" open. |
| [12-27-help-button-desktop.png](12-27-help-button-desktop.png) | Desktop (1280 x 800): the "?" right after the app's name, top left. |
| [12-28-help-card-desktop.png](12-28-help-card-desktop.png) | Desktop: the card opened from the keyboard (Enter on the "?"). The focus is on "Got it". |
| [12-29-help-button-no-3d-graphics.png](12-29-help-button-no-3d-graphics.png) | A device with no 3D graphics (the app opened with ?noWebGL=1), first visit: the plain message, and the "?" in its usual place. The card does not open by itself here, so the message is not covered. |
| [12-30-help-card-no-3d-graphics.png](12-30-help-card-no-3d-graphics.png) | No 3D graphics: the "?" opens the same card. |

## Errors and failures

None. No console error, no page error, no failed request, every control was there, every canvas drew.

## Console warnings

None.

## Notes measured on the way

- Failed check tapped: highlighted parts inlet, overflow, collectorPipe, springBox; name tags on screen: Inlet, Overflow, Spring box.
- Double tap on "Gravel bed" low on the phone screen at (220, 523), 120 ms between the taps: the camera moved. The card opened by the first tap covers that spot, so the second tap lands on the card.
- Dimensions on at the works zoom, 3D, no cut: 6 of 30 dimension labels on screen.
- Dimensions on with the lengthwise cut: 5 of 30 dimension labels on screen.
- Dimensions on, lengthwise cut, Side view: 7 of 30 dimension labels on screen.
- Dimensions on with a panel open: 6 of 30 dimension labels on screen.
- Dimensions on at the whole-site zoom: 2 of 30 dimension labels on screen.
- Peel order (slider 1 to 8): Top of the soil cover > Second membrane > Backfill > Clay cap > Membrane > Gravel bed > Cutoff wall (dam), Collector pipe, Solid pipe through the wall > Undisturbed soil, Spring box, Diversion ditch and berm.
- Landscape step picture is step 4-3.
- Desktop, lengthwise cut, Dimensions on: 12 of 30 dimension labels on screen.
- Desktop step picture is step 4-7.
- Site sheet: the Print button asks the browser to print (window.print called once). The print dialog itself cannot be shown by a hidden browser.
- Site sheet under print rules: the sheet's text is 7414 px tall; the printed page is 7414 px tall (page body overflow: visible). If the second number is much smaller, the printout is cut off after the first screenful.
- Keyboard: 40 presses of Tab from a fresh page reach, in order: Help: how to use this app > Collection works > Whole site > 3D view > Top view > Side view > Front, looking uphill > Reset the view > ShowingFinished system > Dimensions > Water > Runoff > Frost > See-through > Steps > Layers > Sections > My site > Checks > About > Help: how to use this app > Collection works > …. Controls with no visible focus ring: 0 of 39.
- Keyboard: the 3D canvas has tabindex=null, role=null, aria-label="Interactive 3D model". Arrow keys on it do NOT turn the model (the view buttons are the keyboard way to change the view).
- Screen reader basics (read from the page, not heard): page language "en", 1 main heading, landmarks: header, section, nav; 3 live regions; controls with no name: none. The 3D picture itself has no text alternative beyond the panels.
- Help: the card names 43 buttons, tabs and headings in bold; 40 of them were found, letter for letter, on the main screen or in the six panels. Not looked for: "Install on this phone", "Add to Home screen", "Install app" (the phone browser's own menu, and the install button a browser shows only when it offers to install).
- Desktop: Tab leaves the card for the browser's own bars and comes back (it never reaches the page behind).
- Help: where the "?" button sits. Phone upright (412 x 915), main screen: 44 x 44 px at x 156, y 4. Phone upright, a panel open: 44 x 44 px at x 156, y 4. Phone upright, text size Large: 44 x 44 px at x 156, y 4. Phone upright, text size Larger: 44 x 44 px at x 156, y 4. Phone upright, dark: 44 x 44 px at x 156, y 4. Small phone (360 x 640): 44 x 44 px at x 101, y 4. Phone on its side (915 x 412): 44 x 44 px at x 6, y 4. Phone on its side, a panel open: 44 x 44 px at x 6, y 4. Desktop (1280 x 800): 44 x 44 px at x 164, y 4. No 3D graphics (412 x 915): 44 x 44 px at x 156, y 4.
- Help: Phone upright (text size normal): smallest words 12 px. Opened from About (text size normal): smallest words 12 px. Phone upright (text size Large): smallest words 13.8 px. Phone upright (text size Larger): smallest words 15 px. Dark (text size normal): smallest words 12 px. Small phone (360 x 640) (text size normal): smallest words 12 px. Phone on its side (text size normal): smallest words 12 px. Desktop (text size normal): smallest words 12 px. No 3D graphics (text size normal): smallest words 12 px.

## Tap targets under 44 px

None found on the main screen or in the six panels (measured at 412 x 915).
