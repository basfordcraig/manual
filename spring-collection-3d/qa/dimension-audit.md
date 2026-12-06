# Dimension audit

Every number in `spec/model-spec.json` beside the manual sentence it came from, with its status and source.

- **Manual:** HOUSE – Spring Water Collection – Install Guide Draft 1 (Dec 6, 2026), kept word for word in `spec/manual.md`.
- **Generated file:** made by `npm run audit` (`scripts/build-audit.mjs`). Do not edit it by hand. Change the number in `spec/model-spec.json`, then run the script again.
- **Counts:** 18 site values, 32 build sizes, 38 sizes drawn for illustration.
- **Quote check:** 148 manual quotes in the spec. Each was found word for word in `spec/manual.md`, at the place its reference names.
- **Source column:** it says where the NUMBER comes from. For a placeholder or a model default, the source named is the source of the rule, not of the number.
- **Model scale:** 1 unit = 1 foot. Lengths are shown in feet and inches.

## Status key

| Status | What it means |
| --- | --- |
| Published | A number or rule from a source named in the manual. |
| Judgment | The manual marks it Judgment. It is the manual author's reasoning, not a published number. |
| No published number | The manual gives a rule but no size. The model uses a default so the part can be drawn. The default is not from the manual, and it can be changed. |
| Placeholder, measure on site | A site value that has not been measured. |
| Craig's description | From Craig's own description of the site. Not measured yet. |
| Drawn for illustration | A size used only so the part can be seen in the model. Not a build size. |

## 1. Site values (the "My site" sliders)

These describe the ground, not the build. Unless the status says otherwise, they have not been measured. The slider ranges are the model's, not the manual's.

| # | Site value | Default in the model | Slider range | Status | Where in the manual | Manual sentence | Where the number comes from |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Cut width at the eye (uphill end)<br>`cutWidthEye` | 4 ft 6 in | 4 ft to 5 ft, in steps of 3 in | Craig's description | Step-by-step install, Stage 3, top view | "From above, the cut starts at the original outlet and narrows back into the hill to the eye, with the spring's flow led away in the temporary channel."<br>Note: The manual gives the shape of the cut, not a width. The widths are Craig's description. | Craig's description (not from the manual) |
| 2 | Cut width at the downhill end<br>`cutWidthDownhill` | 7 ft 6 in | 7 ft to 8 ft, in steps of 3 in | Craig's description | Step-by-step install, Stage 3, top view | "From above, the cut starts at the original outlet and narrows back into the hill to the eye, with the spring's flow led away in the temporary channel."<br>Note: The manual gives the shape of the cut, not a width. The widths are Craig's description.<br>Model note: Reading not confirmed by Craig: read as the width where the spring's water runs off. | Craig's description (not from the manual) |
| 3 | Hillside slope above the spring<br>`hillSlope` | 25% | 8% to 50%, in steps of 1% | Placeholder, measure on site | Not in the manual | The manual gives no number for this. Measure on site. | None. Number: placeholder, not measured |
| 4 | Hillside slope below the flat spot<br>`slopeBelowBench` | 25% | 0% to 50%, in steps of 1% | Placeholder, measure on site | Not in the manual | The manual gives no number for this. Measure on site.<br>Model note: Added by the model. The site description gives no slope below the flat spot. Starts equal to the slope above. | None. Number: placeholder, not measured |
| 5 | Flat spot, length (up and down the hill)<br>`benchLength` | 10 ft | 4 ft to 30 ft, in steps of 6 in | Placeholder, measure on site | Not in the manual | The manual gives no number for this. Measure on site. | None. Number: placeholder, not measured |
| 6 | Flat spot, width (across the hill)<br>`benchWidth` | 8 ft | 4 ft to 20 ft, in steps of 6 in | Placeholder, measure on site | Not in the manual | The manual gives no number for this. Measure on site. | None. Number: placeholder, not measured |
| 7 | Shallow V dip (swale), depth<br>`swaleDepth` | 1 ft 6 in | 0 in to 4 ft, in steps of 3 in | Placeholder, measure on site | Not in the manual | The manual gives no number for this. Measure on site. | None. Number: placeholder, not measured |
| 8 | Shallow V dip (swale), width<br>`swaleWidth` | 20 ft | 10 ft to 40 ft, in steps of 1 ft | Placeholder, measure on site | Not in the manual | The manual gives no number for this. Measure on site. | None. Number: placeholder, not measured |
| 9 | Depth from original ground to the tight layer at the eye<br>`depthToTightAtEye` | 4 ft | 2 ft to 10 ft, in steps of 3 in | Placeholder, measure on site | Stage 3, step 2 | "Until water enters the cut at least 3 feet below the original ground, or you reach rock."<br>Also, Stage 3, step 4 (EPA manual, NRCS handbook): "To the tight layer the water is running on."<br>Manual minimum: 3 ft (see `minWaterEntryDepth` below). | Rule: NC State. Number: placeholder, not measured |
| 10 | The cut ends on rock<br>`tightIsRock` | No | On or off | Placeholder, measure on site | Stage 3, step 2 | "Until water enters the cut at least 3 feet below the original ground, or you reach rock."<br>Also, Not verified yet, and site questions, Site questions that would change the plan: "What the water runs out on: clay, hardpan or ledge" | Rule: NC State. Number: placeholder, not measured |
| 11 | Slope of the tight layer (downhill)<br>`tightSlope` | 8% | 0% to 20%, in steps of 0.5% | Placeholder, measure on site | Not in the manual | The manual gives no number for this. Measure on site. | None. Number: placeholder, not measured |
| 12 | Length of the cut, old outlet back to the eye<br>`cutLength` | 12 ft | 6 ft to 25 ft, in steps of 6 in | Placeholder, measure on site | Stage 3, step 3 | "Keep going until the flow gathers into one main opening."<br>Also, Stage 3, step 1 (Shasta County): "Start at the outlet and dig back into the hill."<br>Note: The manual gives the rule for how far back to dig, not a length. | Rule: Hart. Number: placeholder, not measured |
| 13 | Distance from the eye down to the point of the wall<br>`eyeToWall` | 8 ft | 4 ft to 20 ft, in steps of 6 in | Placeholder, measure on site | Not in the manual | The manual gives no number for this. Measure on site.<br>Model note: Kept at least 1 ft shorter than the cut. | None. Number: placeholder, not measured |
| 14 | Distance from the wall to the spring box<br>`boxDistance` | 15 ft | 8 ft to 40 ft, in steps of 6 in | Placeholder, measure on site | Stage 5, step 1 | "Downhill of the wall, low enough that the inlet sits below the collector pipe."<br>Note: The manual gives the rule, not a distance. | Rule: NC State. Number: placeholder, not measured |
| 15 | Fall from the wall to the spring box<br>`boxFall` | 3 ft | 6 in to 8 ft, in steps of 3 in | Placeholder, measure on site | Before you dig, 5. Lay of the site | "The spring box inlet must sit lower than the collector pipe."<br>Also, How a hillside spring system works, When Layout B wins: "Water comes from a crack in solid ledge where no gravel bed can be built, or the site has too little slope to place a box below the collector."<br>Note: The manual gives the rule, not an amount of fall. | Rule: NC State. Number: placeholder, not measured |
| 16 | Soil cover over the gravel<br>`coverDepth` | 5 ft | 3 ft to 8 ft, in steps of 3 in | Published<br>Only at 5 ft. If the slider is moved, the model shows: "Your setting. The manual says 5 ft or more." | Stage 4, step 11 | "5 feet or more of cover, mounded so rain runs off."<br>Manual minimum: 5 ft (see `coverMin` below). | Shasta County |
| 17 | Spring box height<br>`boxHeight` | 6 ft | 4 ft to 8 ft, in steps of 3 in | Judgment<br>Only at 6 ft. If the slider is moved, the model shows: "Your setting. The manual's Judgment is about 6 ft. Its published minimum is 4 ft." | Dimensions at a glance, Judgment on box height | "With the Town of Colton's 4 ft 6 in frost depth, plan on about 6 ft so the supply outlet leaves below frost depth."<br>Also, Stage 5, step 10: "Use a taller box set deeper, about 6 feet or more, so the supply outlet and the drain leave below frost depth."<br>Manual minimum: 4 ft (see `boxMinHeight` below). | The manual's Judgment (no published number) |
| 18 | Frost depth<br>`frostDepth` | 4 ft 6 in | 2 ft to 7 ft, in steps of 3 in | Published<br>Only at 4 ft 6 in. If the slider is moved, the model shows: "Your setting. The Town of Colton permit form prints 4 ft 6 in." | Stage 6, step 1 | "The Town of Colton permit form prints a frost depth of 4 feet 6 inches."<br>Also, Stage 6, step 1: "Confirm with the code officer that the same depth applies to a water line." | Town of Colton |

## 2. Build sizes

Sizes of the parts. "No published number" means the manual gives a rule but no size: the model uses a default so the part can be drawn, and the sentence shown is the rule the default serves. The default itself is not from the manual.

| # | Size | In the model | Status | Where in the manual | Manual sentence | Where the number comes from |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Least depth below original ground where water enters the cut<br>`minWaterEntryDepth` | At least 3 ft | Published | Stage 3, step 2 | "Until water enters the cut at least 3 feet below the original ground, or you reach rock."<br>Also, Dimensions at a glance, Dig back into the hill (NC State): "Until water enters the cut at least 3 ft below ground, or you reach rock"<br>Also, Where sources disagree, and the calls made here, How far to dig: "NC State's wording. The 3 ft is soil cover, not water depth" | NC State |
| 2 | Key trench depth into the tight layer<br>`keyDepth` | About 12 in | Judgment | Stage 4, step 2 | "About 12 inches into the tight layer. Sources say only that it must go deep enough to prevent underflow."<br>Also, Dimensions at a glance, Cutoff wall depth (NRCS handbook): "Into the tight layer, deep enough to stop underflow. No number given"<br>Also, Where sources disagree, and the calls made here, Weak spots in this plan: "No source gives a number. The engineering report New York asks for would settle it." | The manual's Judgment (no published number) |
| 3 | Cutoff wall thickness, if concrete<br>`wallThickness` | 4 in to 6 in. The model uses 6 in<br>Can be set anywhere in the manual's range: 4 in to 6 in, in steps of 0.5 in | Published | Stage 4, step 3 | "Concrete 4 to 6 inches thick, or compacted clay, or heavy liner backed by compacted soil."<br>Also, Dimensions at a glance, Cutoff wall, if concrete (NRCS handbook): "4 to 6 in thick"<br>Note: The step names no source. Dimensions at a glance names the NRCS handbook for the thickness. | NRCS handbook |
| 4 | Wall wing angle, measured from the centre line<br>`wingAngle` | 45 degrees (model default)<br>Can be changed: 30 degrees to 60 degrees, in steps of 5 degrees. This range is the model's, not the manual's | No published number | Stage 4, step 1 | "Point downhill, wings angled back into the hill past the wet zone."<br>Also, Dimensions at a glance, Cutoff wall shape (NRCS handbook): "A V seen from above: point downhill, wings into the hill"<br>Note: The manual gives the shape, not an angle. | Rule: NRCS handbook. Number: model default, not from the manual |
| 5 | How far the wall wings go into the banks<br>`wingEmbed` | 12 in (model default)<br>Can be changed: 6 in to 24 in, in steps of 1 in. This range is the model's, not the manual's | No published number | Dimensions at a glance, Cutoff wall shape | "A V seen from above: point downhill, wings into the hill"<br>Also, Stage 4, step 1 (NRCS handbook): "Point downhill, wings angled back into the hill past the wet zone."<br>Note: The manual says the wings go into the hill past the wet zone. It gives no distance. | Rule: NRCS handbook. Number: model default, not from the manual |
| 6 | Collector pipe and solid pipe size<br>`pipeDiameter` | 4 in | Published | Stage 4, step 5 | "Slotted 4 inch pipe from the wall back toward the eye."<br>Also, Dimensions at a glance, Collector pipe (NC State): "4 in"<br>Also, Stage 4, step 4 (Penn State, NC State): "A solid 4 inch pipe, set low in the wall and sealed tight all around."<br>Note: The step names no source. Dimensions at a glance names NC State for the 4 in collector pipe. | NC State |
| 7 | Gravel around the pipe, every side<br>`gravelAroundPipe` | At least 10 in | Published | Stage 4, step 6 | "At least 10 inches around the pipe on every side."<br>Also, Dimensions at a glance, Gravel around the pipe (Shasta County): "At least 10 in on every side"<br>Also, Stage 4, step 4: "Judgment: low means resting on the 10 inches of gravel in step 6, and no higher." | Shasta County |
| 8 | Gravel stone size, smallest<br>`gravelStoneMin` | 1 in (one end of a range) | Published | Dimensions at a glance, Gravel | "Washed, rounded, 1 to 2 in"<br>Also, Materials that are safe for drinking water, Gravel source (Shasta County): "Rounded river-run gravel, 1 to 2 inches, not crushed rock." | Shasta County |
| 9 | Gravel stone size, largest<br>`gravelStoneMax` | 2 in (one end of a range) | Published | Dimensions at a glance, Gravel | "Washed, rounded, 1 to 2 in"<br>Also, Materials that are safe for drinking water, Gravel source (Shasta County): "Rounded river-run gravel, 1 to 2 inches, not crushed rock." | Shasta County |
| 10 | Collector pipe fall toward the wall, least drawn<br>`collectorFall` | 2% (model default)<br>Can be changed: 1% to 5%, in steps of 0.5%. This range is the model's, not the manual's | No published number | Stage 4, step 5 | "Steady fall toward the wall, no dips."<br>Note: The manual gives the rule, not a number, and names no source for this step.<br>Model note: The pipe follows the tight layer when that is steeper, so the gravel under the pipe never drops below 10 in. The Checks panel shows the fall actually drawn. | Rule: the manual (it names no source here). Number: model default, not from the manual |
| 11 | Steady fall drawn on the overflow, drain and supply pipes<br>`pipeFallMin` | 2% (model default)<br>Can be changed: 1% to 5%, in steps of 0.5%. This range is the model's, not the manual's | No published number | Stage 6, step 3 | "Steady fall. Avoid humps that trap air, or add vents at high points."<br>Also, Stage 5, step 3: "Solid pipe from the wall on a steady downhill grade."<br>Also, Dimensions at a glance, Supply pipe, slope under 0.5% (NRCS handbook): "2 in. Under 0.2% is not recommended"<br>Also, Dimensions at a glance, Supply pipe, slope over 1% (NRCS handbook): "1.25 in inside diameter, minimum"<br>Note: The manual gives no fall to build to. It gives the steady-fall rule for the supply line, sizes the supply pipe by its slope, and says under 0.2% is not recommended (NRCS handbook). It gives no fall for the overflow or the drain. 2% is the model default. | Rule: NRCS handbook. Number: model default, not from the manual |
| 12 | Membrane tuck into undisturbed soil<br>`membraneTuck` | 12 in (model default)<br>Can be changed: 6 in to 24 in, in steps of 1 in. This range is the model's, not the manual's | No published number | Stage 4, step 8 | "Tuck its edges into undisturbed soil at the sides and the uphill end."<br>Note: The manual gives the rule, not a distance. | Rule: Shasta County. Number: model default, not from the manual |
| 13 | Clay cap thickness at the centre<br>`clayCapThickness` | 12 in (model default)<br>Can be changed: 6 in to 24 in, in steps of 1 in. This range is the model's, not the manual's | No published number | Stage 4, step 9 | "Compact clayey fill over the membrane, shaped to shed water."<br>Note: The manual gives no thickness. | Rule: Shasta County. Number: model default, not from the manual |
| 14 | Clay cap: clay and silt content<br>`clayMinFines` | At least 20% | Published | Stage 4, step 9 | "At least 20% clay and silt." | Shasta County |
| 15 | Second membrane, below the finished surface<br>`secondMembraneDepth` | 12 in to 18 in. The model uses 15 in<br>Can be set anywhere in the manual's range: 12 in to 18 in, in steps of 1 in | Published | Stage 4, step 10 | "12 to 18 inches below the finished surface."<br>Also, Dimensions at a glance, Second membrane (Shasta County): "12 to 18 in below finished ground" | Shasta County |
| 16 | Soil cover over the gravel<br>`coverMin` | At least 5 ft | Published | Stage 4, step 11 | "5 feet or more of cover, mounded so rain runs off."<br>Also, Dimensions at a glance, Soil cover over the gravel (Shasta County): "5 ft or more, mounded and seeded" | Shasta County |
| 17 | Side slope of the cut, as drawn (feet out for each foot up)<br>`cutSideSlope` | 1 to 1 (model default)<br>Can be changed: 0.5 to 1 up to 2 to 1, in steps of 0.25. This range is the model's, not the manual's | No published number | Stage 1, step 5 | "Slope the sides back or shore them."<br>Also, Stage 1, step 5: "A cut into a wet hillside can collapse."<br>Note: This rule is the manual's Judgment. It gives no slope.<br>Caution shown with this size: Drawn shape only. The manual gives no safe slope.<br>Audit note: The brief lists the side slope as Judgment. The manual's Judgment is the rule (slope the sides back or shore them); it gives no number. So the number here is tagged No published number. | Rule: the manual's Judgment. Number: model default, not from the manual |
| 18 | Side slope of the mounded cover (feet out for each foot down)<br>`moundSideSlope` | 2 to 1 (model default)<br>Can be changed: 1.5 to 1 up to 4 to 1, in steps of 0.25. This range is the model's, not the manual's | No published number | Stage 4, step 11 | "5 feet or more of cover, mounded so rain runs off."<br>Also, Stage 5, step 9: "Slope the ground away from the box on every side."<br>Note: The manual says mounded. It gives no slope. | Rule: Shasta County. Number: model default, not from the manual |
| 19 | Nobody stands in a steep-sided cut deeper than this<br>`steepCutLimit` | No more than 5 ft | Judgment | Stage 1, step 5 | "Nobody stands in a steep-sided cut deeper than 5 feet."<br>Also, Not verified yet, and site questions, The 5 foot trench rule: "From general knowledge of OSHA rules. Not opened." | The manual's Judgment (no published number) |
| 20 | Diversion ditch, distance uphill of the spring<br>`ditchDistance` | At least 50 ft | Published | Stage 2, step 1 | "A horseshoe around the uphill side of the site, at least 50 feet above the spring."<br>Also, Dimensions at a glance, Diversion ditch (NC State, Shasta County): "At least 50 ft uphill, about 12 in deep"<br>Also, Where sources disagree, and the calls made here, Ditch distance: "50 ft where the slope allows" | NC State |
| 21 | Diversion ditch depth<br>`ditchDepth` | About 12 in | Published | Stage 2, step 3 | "About 12 inches deep."<br>Also, Dimensions at a glance, Diversion ditch (NC State, Shasta County): "At least 50 ft uphill, about 12 in deep" | Shasta County, NC State |
| 22 | Spring box inside length<br>`boxInsideLength` | At least 3 ft | Published | Dimensions at a glance, Spring box, inside | "At least 3 ft by 3 ft" | NC State |
| 23 | Spring box inside width<br>`boxInsideWidth` | At least 3 ft | Published | Dimensions at a glance, Spring box, inside | "At least 3 ft by 3 ft" | NC State |
| 24 | Spring box height, published minimum<br>`boxMinHeight` | At least 4 ft | Published | Dimensions at a glance, Spring box, height | "At least 4 ft"<br>Also, Dimensions at a glance, Judgment on box height: "4 ft is the published minimum." | Penn State |
| 25 | Box top above finished ground<br>`boxTopAboveGround` | At least 1 ft | Published | Stage 5, step 8 | "Top at least 1 foot above finished ground."<br>Also, Dimensions at a glance, Box top above ground (Penn State): "At least 1 ft" | Penn State |
| 26 | Lid overlap down over the box edge<br>`lidOverlap` | At least 2 in | Published | Stage 5, step 8 | "Overlaps the box edge by 2 inches or more, gasketed and locked."<br>Also, Dimensions at a glance, Lid overlap (EPA manual): "At least 2 in down over the box edge" | EPA manual |
| 27 | Overflow below the inlet<br>`overflowBelowInlet` | 4 in (model default)<br>Can be changed: 2 in to 12 in, in steps of 1 in. This range is the model's, not the manual's | No published number | Stage 5, step 4 | "Lower than the inlet and lower than the collector pipe."<br>Also, Dimensions at a glance, Overflow (EPA manual, NC State): "Just below top water level, and below the collector pipe"<br>Note: The manual gives the rule, not a distance. | Rule: NC State, NRCS 574, EPA manual. Number: model default, not from the manual |
| 28 | Supply outlet above the box floor<br>`supplyOutletAboveFloor` | At least 6 in | Published | Stage 5, step 5 | "At least 6 inches above the floor, screened."<br>Also, Dimensions at a glance, Supply outlet (NRCS 574): "At least 6 in above the floor" | NRCS 574, EPA manual |
| 29 | Drain outfall above ground<br>`drainOutfallAboveGround` | 6 in | Published | Stage 5, step 6 | "At the lowest point, valve outside the box, screened outfall 6 inches above ground."<br>Also, Dimensions at a glance, Drain (EPA manual): "At the floor, with a valve. Outfall 6 in above ground" | EPA manual, King County |
| 30 | Supply pipe inside diameter (slope over 1%)<br>`supplyPipeDiameter` | At least 1.25 in | Published | Dimensions at a glance, Supply pipe, slope over 1% | "1.25 in inside diameter, minimum"<br>Also, Dimensions at a glance, Judgment on supply pipe: "The NRCS sizes are for gravity lines to stock tanks. Size a house line for its real length and peak flow before buying pipe." | NRCS handbook |
| 31 | Box volume: gallons in each cubic foot of water<br>`gallonsPerCubicFoot` | 7.5 gallons per cubic foot | Published | Dimensions at a glance, Box volume | "Length times width times water depth, in feet, times 7.5 gives gallons." | King County |
| 32 | Keep-clear zone<br>`keepClear` | At least 100 ft | Published | Before you dig, 4. The land uphill | "All activity at least 100 feet from the spring box."<br>Also, Dimensions at a glance, Keep-clear zone (Penn State): "100 ft" | Penn State, NC State |

## 3. Drawn for illustration: not a build size

These numbers only shape the picture. None of them comes from the manual, and none is a size to build to.

| # | Drawn size | Value | Why it is there | Status |
| --- | --- | --- | --- | --- |
| 1 | `membraneDrawnThickness` | 0.75 in | Membranes are drawn thicker than real so they can be seen. | Drawn for illustration: not a build size |
| 2 | `pipeWallDrawn` | 0.25 in | Pipe wall thickness as drawn. | Drawn for illustration: not a build size |
| 3 | `boxWallDrawn` | 3 in | Spring box wall and floor thickness as drawn. Follow the tank maker's sizes. | Drawn for illustration: not a build size |
| 4 | `lidDrawnThickness` | 2 in | Lid thickness as drawn. | Drawn for illustration: not a build size |
| 5 | `tightLayerDrawnThickness` | 4 ft | The tight layer is drawn this thick. Its real thickness is unknown. | Drawn for illustration: not a build size |
| 6 | `ditchBottomWidth` | 1 ft | Ditch floor width as drawn. | Drawn for illustration: not a build size |
| 7 | `ditchSideSlope` | 1 to 1 | Ditch side slope as drawn. | Drawn for illustration: not a build size |
| 8 | `bermHeight` | 1 ft | Berm height as drawn: the soil dug from a ditch about 12 in deep. | Drawn for illustration: not a build size |
| 9 | `ditchHalfSpan` | 34 ft | How far each ditch arm swings out to the side as drawn. | Drawn for illustration: not a build size |
| 10 | `ditchMinGrade` | 1% | Smallest fall drawn along the ditch floor so no low spot can pond. | Drawn for illustration: not a build size |
| 11 | `channelBottomWidth` | 1 ft | Temporary channel floor width as drawn. | Drawn for illustration: not a build size |
| 12 | `channelSideSlope` | 0.75 to 1 | Temporary channel side slope as drawn. | Drawn for illustration: not a build size |
| 13 | `channelGrade` | 2% | Fall drawn along the temporary channel. | Drawn for illustration: not a build size |
| 14 | `swaleFadeUphill` | 90 ft | The swale is drawn fading out this far uphill of the flat spot. | Drawn for illustration: not a build size |
| 15 | `swaleFadeDownhill` | 15 ft | The swale is drawn fading out this far below the flat spot. | Drawn for illustration: not a build size |
| 16 | `terrainRounding` | 1 ft 6 in | Sharp breaks in the ground are rounded over this distance. | Drawn for illustration: not a build size |
| 17 | `moundCrown` | 4 in | Extra height at the middle of the mound so rain runs off, as drawn. | Drawn for illustration: not a build size |
| 18 | `clayCapEdgeThickness` | 6 in | Clay cap thickness at its edges as drawn, so the cap sheds water. | Drawn for illustration: not a build size |
| 19 | `boxPadWidth` | 2 ft | Width of the soil banked around the spring box, as drawn. | Drawn for illustration: not a build size |
| 20 | `boxPadFall` | 5% | Fall drawn on the soil banked around the spring box, away from the box wall. The manual gives no number: it says to slope the ground away from the box on every side. | Drawn for illustration: not a build size |
| 21 | `rockApronSize` | 3 ft | Rock apron size as drawn. | Drawn for illustration: not a build size |
| 22 | `pipeStubOut` | 1 ft | How far the overflow and drain pipe ends stick out at daylight as drawn. | Drawn for illustration: not a build size |
| 23 | `supplyRunShown` | 60 ft | Length of supply line shown. The real distance to the house is a site question. | Drawn for illustration: not a build size |
| 24 | `daylightSearch` | 100 ft | How far downhill the model looks for a place where a pipe can reach daylight. | Drawn for illustration: not a build size |
| 25 | `overflowPipeDrawn` | 4 in | Overflow pipe size as drawn. The manual says only: sized for the spring's highest flow. | Drawn for illustration: not a build size |
| 26 | `drainPipeDrawn` | 2 in | Drain pipe size as drawn. The manual gives no size. | Drawn for illustration: not a build size |
| 27 | `ventPipeDrawn` | 2 in | Vent pipe size as drawn. The manual gives no size. | Drawn for illustration: not a build size |
| 28 | `channelStartDepth` | 6 in | Depth of the temporary channel at the old outlet before the cut is dug, as drawn. | Drawn for illustration: not a build size |
| 29 | `benchEase` | 3 ft | Distance over which the flat spot blends into the swale, as drawn. | Drawn for illustration: not a build size |
| 30 | `ditchArmAngle` | 20 degrees | Angle below level at which the ditch arms leave the high point, as drawn. | Drawn for illustration: not a build size |
| 31 | `pipeSideAngle` | 15 degrees | Angle at which the overflow and drain pipes swing away from the centre line, as drawn. | Drawn for illustration: not a build size |
| 32 | `personHeight` | 6 ft | Scale figure. | Drawn for illustration: not a build size |
| 33 | `shovelLength` | 5 ft | Scale shovel. | Drawn for illustration: not a build size |
| 34 | `gridSpacing` | 1 ft | Scale grid. | Drawn for illustration: not a build size |
| 35 | `siteHalfWidth` | 115 ft | Half-width of the ground shown. | Drawn for illustration: not a build size |
| 36 | `siteUphill` | 115 ft | Ground shown uphill of the eye. | Drawn for illustration: not a build size |
| 37 | `siteDownhill` | 150 ft | Ground shown downhill of the eye. | Drawn for illustration: not a build size |
| 38 | `cutProgressFirstStep` | 40% | Share of the cut shown dug at build step 3-1 (Follow the water). The next step shows all of it. | Drawn for illustration: not a build size |

## 4. Other numbers in the file: not sizes

The remaining numbers in the file. None of them is a size, and none comes from a measurement.

| Kind | Values in the file | What it is |
| --- | --- | --- |
| File version | 1 | The version of the data file. Not a size. |
| Part numbers | 1 to 25 | The brief's numbering of the 25 parts. Not a size. (The manual's drawings number 13 parts their own way.) |
| Stage and step numbers | 0 to 11 | The manual's own stage and step numbers. Not a size. |
| Share of the cut shown dug at a build step | 0, 0.4, 1 | 0 = nothing dug, 1 = all dug. The in-between value is `cutProgressFirstStep` in section 3. |
| Check numbers | 1 to 15 | The brief's 15 rules. Not a size. |
| Check a note belongs to | 2, 14 | A check number. Not a size. |
| How see-through a colour is drawn | 0.6, 0.8 | 1 = solid. Look only. Not a size. |

## 5. Sources named in this audit

Names are the ones the manual uses. Links are from the manual's Sources section.

| Name in the manual | Full title | Link |
| --- | --- | --- |
| Town of Colton | Town of Colton, Application for Building/Demolition Permit or Inspection Request | https://www.townofcoltonny.gov/uploads/1/4/9/9/149903005/bldg-demo_permit_06.17.2024.pdf |
| EPA manual | US EPA, Manual of Individual and Non-Public Water Supply Systems | https://es.ircwash.org/sites/default/files/201-91MA-2826.pdf |
| NRCS 574 | USDA NRCS, Conservation Practice Standard 574, Spring Development | https://efotg.sc.egov.usda.gov/api/CPSFile/29309/574_VT_CPS_Spring_Development_2021_pdf |
| NRCS handbook | USDA NRCS, National Engineering Handbook Part 650, Chapter 12, Springs and Wells | https://www.cedengineering.com/userfiles/Groundwater%20Resources%20-%20Springs%20and%20Wells%20R1.pdf |
| Penn State | Penn State Extension, Water Facts 4: Spring Development and Protection | https://www.wellwater.bse.vt.edu/files/WF4%20spring%20devt%20and%20prot.PDF |
| NC State | NC State Extension, AG 473-15: Protecting Water Supply Springs | https://content.ces.ncsu.edu/protecting-water-supply-springs |
| Hart | Hart, W., Protective Structures for Springs | https://inspectapedia.com/water/Spring-Box-Design_HartW.pdf |
| King County | Public Health Seattle and King County, About springs | https://www.kingcounty.gov/en/legacy/depts/health/environmental-health/piping/drinking-water/springs |
| Shasta County | Shasta County Environmental Health, Spring Development Guidelines | https://www.shastacounty.gov/sites/default/files/fileattachments/environmental_health/page/2898/springdevelopmentguidelines.pdf |

The manual's own caution applies to every row: "Check any number against its link before building to it."
