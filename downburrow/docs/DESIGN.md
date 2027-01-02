# Downburrow design

Dig deeper. Find Opalvale.

This document covers the first playable stretch: Act 1, Home Ground, areas 1–5, levels 1–20. The full game is planned as 15 areas of 20 levels. Level 12 stays the existing three-stage demo and the curve is fitted around it.

Monetization is undecided. Coins, shop prices, and extra-life offers are hooks only. Nothing here sets a real price or a payout.

## Core loop

1. Open the Burrowby map and pick an unlocked level.
2. Spend one life and start the level.
3. Swap neighboring gems to make lines of 3 or more.
4. Matches clear gems, hit nearby blockers, and can create boosters.
5. Finish every goal before moves run out.
6. A win awards 1–3 stars, saves progress, unlocks the next node, and lifts soot from that stretch of town.
7. A loss shows the fail screen. Retry starts the same level again.

Guest progress saves on the device. Signed-in progress uses the existing cloud save interface once the Worker is configured.

## Level structure

Act 1 is Home Ground. Each area has 4 levels. Each area ends on a story beat and a map-piece reward that shows up as cleaner town.

| Area | Levels | Town beat | Story beat |
| --- | --- | --- | --- |
| 1. Mine Mouth | 1–4 | Street lamps and the near cottages start to clear | Pip reopens the boarded mine. Level 4 introduces hard stone. |
| 2. Market Row | 5–8 | Shop fronts clear | Neighbors peek back. Level 6 introduces amber. Level 8 introduces roots. |
| 3. Headframe | 9–12 | The mine yard clears | Baron Grubbin sends soot. Level 10 introduces soot. Level 11 introduces Soot Imps. Level 12 is the existing Topsoil, Bedrock, Cavern demo and the raw opal. |
| 4. Lantern Lane | 13–16 | The far lane clears | Baron raises his offer. Mixed blockers return in tighter boards. |
| 5. Burrowby Gate | 17–20 | The whole town reads clean | Area finale. Level 20 returns the opal-and-imp goal and awards the Act 1 map piece. |

Story comics between levels stay skippable and under 20 seconds when they are added. This build uses the map clean-up and the level intro cards as the story reward.

## Goal types

- **Collect:** match a named gem color a set number of times.
- **Hard stone:** break every stone block. Stone takes two hits.
- **Roots:** clear every root. A root takes two hits and blocks the cell. The second state shows the damaged roots plus a crack and a hit pip. Level 12 keeps its original one-hit roots.
- **Soot:** clear every soot tile. Matching the gem under soot, or matching beside it, clears that soot.
- **Soot Imps:** free every imp by matching beside it.
- **Opal:** dig out the opal by matching beside it.
- **Amber:** amber is the gold gem. Collect goals that ask for amber count those matches.

A stage is won only when every listed goal is done. Level 12 keeps its three stages: break 12 hard-stone, then amber 20 and roots, then soot, imps, and the opal.

## Blockers and how they are introduced

Each new blocker appears once, with a short tap-to-dismiss card in the same style as the Level 12 Stage 3 card.

| Level | New thing | Card |
| --- | --- | --- |
| 1 | Swap and match 3 | First Swing |
| 4 | Hard stone | Hard Stone |
| 6 | Amber collect | Amber |
| 8 | Roots | Roots |
| 10 | Soot, and soot spread | Soot |
| 11 | Soot Imps | Soot Imps |
| 12 | Existing cavern card | Stage 3: The Cavern |

Later levels combine blockers already taught. No level introduces two new blockers at once.

## Boosters and combos

On-board boosters, made by matches:

- Match 4 in a line: Pickaxe, clears a row.
- L or T shape: Drill, clears a column.
- Match 5 in a line: Dynamite, clears a 3×3 area.

Held boosters on the bar:

- Pickaxe smashes one tile or blocker.
- Dynamite blasts a 3×3 area.
- Drill bores a column.

Combos, when two boosters are swapped:

- Pickaxe + Drill: row and column cross.
- Pickaxe + Pickaxe, or Drill + Drill: 3 rows or 3 columns.
- Dynamite + Pickaxe or Drill: a 3-wide sweep.
- Dynamite + Dynamite: a 5×5 blast.

The dig meter fills as matches land. A full meter drops a free booster onto the board.

Story unlock order for the full game: Pickaxe in the intro, Dynamite when the blasting shed returns in area 2, Drill later when Smudge joins in Act 2. Levels 1–20 already let the player make all three on the board, matching the Level 12 demo.

## Difficulty curve

Levels 1–3 teach swaps and collect goals on open boards, with generous moves and 4 gem colors.

Levels 4–11 add one blocker at a time and start cutting the board into shapes.

Level 12 is the showcase spike: three stages, 18 moves each, stone, amber, roots, soot, imps, and the opal.

Levels 13–20 dip after that spike, then tighten toward the Level 20 finale. Boards get tighter, goals stack, and soot spread returns, but every level stays finishable without buying boosters.

Target feel, measured by a goal-seeking bot that does not spend held boosters:

- Levels 1–3: about 100%.
- Levels 4–11: a gradual climb, landing around 60–70% near level 11.
- Level 12: the showcase spike, about 40–50%.
- Levels 13–20: a dip after Level 12, then a ramp to the Level 20 finale at about 45–55%, the hardest of 13–20.

## Moves tuning

Each stage has its own move count. Level 12 uses 18 moves per stage.

Other levels use one stage unless the design table says otherwise. Early collect levels stay generous. Later levels cut moves and raise goals after simulation so the curve climbs instead of sitting at 100%.

A move is spent only on a swap that matches or fires a booster.

## Star thresholds

Stars use moves left when the level is won.

- 1 star: the goals are finished.
- 2 stars: at least the level’s 2-star remainder is left.
- 3 stars: at least the level’s 3-star remainder is left.

Level 12 keeps its current rule: 3 stars with 8 or more moves left, 2 stars with 3 or more, otherwise 1 star.

Stars are saved with the level. Replaying can raise a star count. It does not lower one.

## Lives and shop hooks

- The player has 5 lives.
- Starting a level spends 1 life.
- A win returns that life.
- A loss keeps the life spent.
- Lives refill one at a time on a timer, up to 5.
- The pre-level shop can offer Pickaxe, Drill, Dynamite, and an extra life.

The shop is a hook. Prices stay placeholders, checkout stays on XRPL Testnet, and no real currency is required to finish any of the 20 levels. Coin awards on the win screen are cosmetic until monetization is chosen.

## Board shapes

Every level uses the same 8×8 rules, with a mask for the playable cells. Shapes include the full square, a diamond, a cross, cut corners, a narrow shaft, and a wide gallery. Holes block swaps and falling gems. Every shape keeps enough open cells for a match of 3.

## Art and audio needs per area

Already in the build and reused here:

- Pip front, dig, cheer, and pocket-watch idle.
- Five cut gems, booster icons, horned Soot Imp, Downburrow logo.
- Kenney CC0 match, swap, crack, snip, poof, imp, booster, fanfare, and ambience sounds.
- Storyboard frames for the intro.
- Burrowby town map, with heavy, medium, and light soot overlays. The light step is boosted so the town still looks grimy until level 20 is won.
- Area backgrounds, sooty until that area finale is won and clean after: Mine Mouth, Market Row, Headframe, Lantern Lane, Burrowby Gate.
- Painted blockers: hard stone full and cracked, roots full and damaged, soot, and opal in rock.
- Opalvale map-piece reward on each area finale win screen.
- Baron Grubbin badge as a map cameo during the area 4 offer beat.
- Soot-lift sound when the map soot steps down, and a clean-town sting on area finale wins. Both stay under the SFX slider and play quietly.

Needed later, not shipped as rough stand-ins:

- Neighbor portraits for the Act 1 town rebuild.
- Optional area music beds. Current play reuses the cave ambience.

Pip’s ears stay fully visible on the login screen, the play screen, and the map marker.
