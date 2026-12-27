# Cobalt Grid

## In one line
A warm, dark talking head cut against off-white squared paper and deep navy, with tight grotesk captions, one cobalt-to-sky accent, and movement that travels in straight lines and stops dead.

## Palette
- `#0B82F6` cobalt (`--cg-blue`): cards, half-sunk disc, hero words on paper
- `#62DEFF` to `#1C8FFC`: caption gradient on dark footage, sky on top (`f-sky`). Flipped, sky at the bottom (`f-flip`), for the opening line and on navy
- `#0A80F2` / `#0A5EDB` / `#0629B4`: vertical gradient inside discs and the ringed circle
- `#F6F8F5` paper, `#CFD1CE` ruling, `#D7D9D6` ring band, `#1F211E` ink
- `#000E3D` navy, `#0D2560` ruling
- White for everything else on dark

Blue goes on one phrase per stack at most. Setup lines stay white (or ink on paper).

## Typography

| Role | Class | Size | Weight | Tracking |
|---|---|---|---|---|
| Small connective words | `s` | 72 | 500 | -0.056em |
| Light caps next to a hero word | `l` | 72 | 400 | -0.05em |
| Bold lowercase | `b` | 96 (117 for a lead word) | 700 | -0.045em |
| Hero caps | `h` | 120 (96 to 145) | 640 | -0.044em |

- Stacks are two or three lines. Baselines sit 80 to 115px apart, so lines nearly touch.
- Line 1 and the hero share a left edge; the tail line is right-aligned to the hero's right edge.
- Word gaps are about 0.1 to 0.17em. Letters in caps may touch.

## Layout
- Speaker captions: first baseline 1053 to 1076, hero 1155 to 1190, tail 1251 to 1257. Just under the chin, over the dark shirt.
- Paper captions above an object: first baseline 435 to 441, hero 556 to 572. Below a card: 1126, 1234, 1312.
- Grid: 7 vertical rules from x 155 every 128px, 13 horizontal rules from y 264 every 116px, 1.8px, fading out over the last 8% at each end. The ringed-circle scene uses the same grid at 0.8x.
- Card: x 108, 864 wide, radius 46. Photo: 690 square, radius 60. Object disc: 716 across, centred at (540, 1101). Ringed circle: 676 across, 6.5px white line, 10px gap, centred at (540, 917).
- Corner arcs: radius 447 centred just outside the top-right and bottom-left corners, 2.4px ink line, one 58x32 diamond on each.

## Motion
| Move | Numbers |
|---|---|
| Rise (hero caps) | 50px up, opacity 0 to 1, **linear**, 0.10 to 0.23s, vertical motion blur until it lands |
| Slide (small words) | 50px from the left, same linear fade, 0.09 to 0.25s |
| Letter trail | each letter scales 0 to 1 from the baseline, `back.out(1.45)`, 0.36s, one frame (33ms) apart; overshoots about 8% |
| Word timing | each word starts as the one before it lands |
| Caption exit | none: hard cut to the next stack |
| Speaker pull-out, first frame | 1.35x to 1x, 0.65s, `E.open` |
| Speaker punch-out / lean-in | 1.25x to 1x in 0.69s `E.punch` / 1x to 1.25x in 0.64s `E.push`, about frame centre |
| Card opening | top edge 551 to 456, bottom edge 911 to 1004, 0.73s `E.card`; people rise 190px inside it |
| Ring sweep | 1.15s `E.ring`, starts with the card |
| Object lift / disc | 134px up in 0.68s `E.lift` / scale 0.555 to 1 in 0.39s `E.grow` |
| Lens swap | old: scale to 0.16 and gone in 0.25s; new: 4.3x to 1x in 0.40s `E.fly`, turning from 56 to 34 degrees, then settling towards the camera |
| Team rise | 94px in 0.99s `E.crowd` |
| Ringed circle | 0.596x to 1x in 0.39s; figures inside go 1.33x to 1x over 0.5s |
| Photo unfold | clip from the vertical centre line, 0.64s `E.unfold`; the picture itself never scales |
| Roll swap | photo 900px right and 107 degrees in 0.27s; disc from -857px and -92 degrees in 0.58s |
| Icon pop | scale 0 to 1 in 0.26s `E.pop`, no overshoot, about 0.1s before the hero word |
| Idle | diamonds orbit at 11.6 degrees/s; soft glyphs drift 41 to 54px/s; both linear. Real footage of the speaker is still between moves; a stand-in photo gets a very slow 1.2% per second push (`idle`) so it does not look frozen |

Curves are cubic beziers in `CG.E`, fitted to the measured positions.

## Transitions
- Default: hard cut. The new scene's graphic is already moving on its first frame.
- White blinds (`CG.blinds`): 13px bars every 27px plus a 50% white veil. Close in 0.15s, cut, hold 0.08s, fade in 0.09s. The reference uses it twice, both times returning to the speaker.
- Inside a paper scene, swap objects without cutting the ground: lens swap or roll swap.

## Speaker treatment
Warm practicals, dark brown and green room, shallow focus, natural skin. The lower half is darker than the face (dark shirt, about 30 to 40% black from the chest down) so white type reads without a box. White type has a very soft shadow only.

## Stand-ins
| Slot | What is there now | How to change it |
|---|---|---|
| Speaker | One woman at a dark wooden desk with a mic, four poses: `a` talking, `b` hand up, `c` listening, `d` smiling | `speaker: "b"` or your own path; `poses: [{ at, src }]` cuts to another pose. Change pose where a caption stack changes, so it reads as a jump cut |
| People | `reader`, `partner`, `solo`, `lead`, `left`, `right` | `people: [{ cast }]` or `src` with a transparent cut-out that ends at the hips |
| Ringed circle | Three backlit figures, dark navy with faint detail | `figures` |
| Sack, clock, cash | Photos. `symbol` prints any currency on the sack; the clock has a real side wall when it turns | `object`, `photo` |

Speaker photos are darkened by 42% below the chin so white captions read. Do the same to your footage. The calendar disc and the phone are icons, so they stay drawn.

## Reference, scene by scene
| Time | Ground | What happens |
|---|---|---|
| 0.00 to 2.04 | Speaker | Pull-out 1.35x to 1x from frame one. Blue caps line rises at once; second caps line word by word at 0.87 and 1.00. Slow lean-in from about 1.8 |
| 2.04 to 3.90 | Paper, ring | Blue card opens with two people breaking its top edge, grey ring sweeps in. Caption below: slides 2.04 to 2.40, blue caps 2.54 and 2.67, tail 2.9 to 3.1 |
| 3.80 to 4.07 | | White blinds, cut at 3.90 |
| 3.90 to 7.04 | Speaker | Letter trail line, blue caps 4.37 and 4.57, right-aligned trail tail. Punch-out at 4.6. Hard caption cuts at 5.4 and 6.27: two all-white slide and rise stacks. Lean-in from 6.9 |
| 7.04 to 8.61 | Navy | Three people rise over a half-sunk blue disc. Trail line, gradient caps 7.5 to 7.84, trail tail |
| 8.61 to 10.24 | Speaker | Slide and rise stack, then at 9.3 a trail line with bold plus light caps. Punch-out at 9.28 |
| 10.24 to 12.01 | Navy | Ringed circle swells, silhouettes shrink back inside it. Caption above to 10.8, below from 10.87 |
| 11.88 to 12.18 | | White blinds, cut at 12.01 |
| 12.01 to 12.85 | Speaker | White slide and rise stack; lean-in from 12.5 |
| 12.85 to 14.35 | Paper, arcs | Sack lifts over a swelling disc from 12.88. Number rises at 13.15 and 13.28 |
| 14.35 to 15.25 | Paper, arcs | Lens swap to an alarm clock; new caption from 14.5 |
| 15.25 to 16.78 | Speaker | Single slide line, then a white two-line stack from 15.95. Punch-out at 16.1 |
| 16.78 to 18.32 | Paper, arcs | One person in a taller card (bottom edge 1242 to 1482, 0.77s), caption above, blue line as a letter trail from 17.55 |
| 18.32 to 20.39 | Speaker | Slide and rise, then at 18.85 a trail line, blue caps at 19.1, trail tail 19.6. Lean-in at 19.4 |
| 20.39 to 21.49 | Paper, soft glyphs | Photo unfolds from a hairline; caption above, blue caps 20.97 and 21.07 |
| 21.49 to 22.39 | Paper, soft glyphs | Photo rolls off right, calendar disc rolls in from the left; blue caps at 21.88 |
| 22.39 to 24.39 | Speaker | Blue stack 22.4 to 22.9 with a punch-out at 22.5, white line at 23.4, then a blue stack with a phone icon popping in at 23.8 |

## Don't
- No ease or bounce on the rise and slide. Only the letter trail overshoots.
- No boxes, strokes or glow behind captions. No accent bars on card edges.
- No second accent colour.
- No more than one icon per video, and only on the call to action.
- Blinds lose their effect past three uses.
- Never animate captions out.

## Files
- [theme.css](theme.css): tokens, type roles, shapes
- [cg-kit.js](cg-kit.js): easing curves, `CG.captions`, `CG.paper`, `CG.navy`, `CG.blinds`, `CG.slot`
- [cg-art.js](cg-art.js): photo stand-ins and icons (`CG.face`, `CG.person`, `CG.silhouettes`, `CG.moneyBag`, `CG.clock`, `CG.cashPhoto`, `CG.grain`, `CG.calendarDisc`, `CG.phoneIcon`)
- [cg-scenes.js](cg-scenes.js): `CG.scene.<name>(root, tl, t0, cfg)`
- [preview.html](preview.html): 25 s, the full reference scene order and timing with a sample script, music and effects

To use your own media, set `speaker`, `people[].src`, `object`, `photo`, `disc`, `figures` or `icon.src` in a component's `CONFIG` to an image path. Cut-outs need transparency. For video, put your `<video>` inside the speaker layer instead of an image.

The single-person card at 16.78 is `cg-card-popout` with `deco: "arcs"`, one person, and the `card` values given in its `CONFIG` comment.
