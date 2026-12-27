# Editorial Grid

## In one line
A raw talking-head clip drops into a warm charcoal room ruled with a crosshair grid, huge white and lime words sit behind the speaker's head, and whatever was lime turns crimson the moment it gets blocked.

## Palette
| Token | Hex | Use |
| --- | --- | --- |
| `--eg-black` | `#0c0907` | ground, top and foot of the frame |
| `--eg-umber` | `#261c15` | warm middle of the graded room |
| `--eg-glass` | `#1c1714` | card and panel body |
| `--eg-lime` | `#9bff00` | live, paid, open, and the one key word of a line |
| `--eg-white` | `#ffffff` | the other words. Type fades to `--eg-bone` `#d9d0c7` at its foot |
| `--eg-red` | `#ff3342` | cancelled, blocked, locked |
| `--eg-ink` | `#141004` | text on a lime pill or highlight |

Amber haze (`rgb(196,92,28)`) is light in the room, never a type colour. Lime and crimson are states: do not use either as decoration.

## Type
| Role | Font | Size at 1080 wide |
| --- | --- | --- |
| Headline behind the head | Anton 400, caps, one line | cap height 238, stretched to 72 to 1008 px |
| Second word beside the head | Anton, lime | cap height 150, right edge at 1008 |
| Giant number | Anton | cap height about 400 |
| Pill, status label | Anton, caps | 64, 46 |
| Card title | Inter Tight 800 | 72 |
| Card detail | Inter Tight 500 | 42 |
| Code, URL, version | JetBrains Mono 500 | 40 |

- One to three words per beat. `EG.word` fits a word into an exact box, so line edges always meet the same margins.
- Pill, card and code sizes are set on the card itself. Cards are usually scaled to 55 to 70% on stage, so keep text on them short.
- Headlines are flat to camera. Only cards, rows and panels tilt.
- Fonts load from `assets/fonts`. Do not copy them here.

## The set
From back to front:
1. **Room.** The speaker's own background, blurred and pulled down to warm charcoal, with one amber haze on the left, faint bokeh, and a lime and a red haze that stay off until needed.
2. **Grid.** 72 px cells, 1.4 px lines at 13% and small plus marks at 30%, warm white. It covers the back wall. A shock ring can brighten it from a hit point (`EG.ring`).
3. **Floor.** A 3D grid plane that meets the wall at y 1403. Show it only in full-graphic and framed beats. Behind a chest-up speaker it is hidden.
4. **Finish.** Vignette and grain over everything. Grain jumps 12 times a second.

Everything in depth shares one 1600 px perspective. Never give a card its own.

## Grading
- Open on the **raw, ungraded frame for about half a second**. At 0.5 s it dissolves into the graded set in 0.4 s while the grid opens outward from the head.
- The raw and graded frames must use the same transform, or the person jumps.
- Keep skin natural. The mood comes from the room, plus a thin rim light: lime when things work, crimson when they stop. One side at a time.
- The chest falls off to dark so the bottom of the frame stays quiet.

## Matting: the layer stack
1. Graded room, grid, floor
2. Headline, cards, rows, panels (`scene.back`)
3. Soft dark silhouette of the speaker, slightly larger than the person, which separates hair from bright type
4. Speaker cutout
5. Dark inner edge, then the rim light
6. Front layer (`scene.front`): only small things such as a padlock or a cursor, and never over the face
7. Vignette and grain

The hair should cover the lower 25 to 45% of the headline's middle letters. If a word becomes unreadable, move the speaker down, not the word up. Check the matte on lime first: leftover wall between curls shows there.

Two framings do most of the work: `EG.FULL` (head top at y 440, headline behind the hair) and `EG.LOW` (head top at y 742, y 290 to 760 free for a card).

## The crimson turn
The theme's main device. Show something working in lime, hold it long enough to read, then block it.
- In 0.1 to 0.25 s: card body to dark red, bar and pill to `--eg-red`, padlock lands, rim light swaps to red, red haze fades up.
- The card shakes once (about 0.35 s). The camera does not.
- Tween `--k` from 0 to 1 on `.eg-glass` for the card.
- Two or three turns per video. Between them, go back to lime or neutral.

## Motion
| Move | Timing | Ease |
| --- | --- | --- |
| Headline in | 0.52 s, letters rise from behind their own baseline, 16 to 18 ms apart | `expo.out` |
| Headline out | 0.18 s, up | `power2.in` |
| Card or panel in | 0.4 to 0.55 s | `expo.out` |
| Hit (padlock, wall, stamp) | 0.13 s | `power2.in` |
| Scene push | 0.14 s out with blur, 0.5 s in | `power2.in`, `expo.out` |
| Pull back to a framed shot | 0.42 s | `power2.inOut` |
| Speaker drift | whole beat, 3 to 6% | `none` |

Beat cadence: a new scene every 2 to 3 s and something changing inside it every 0.7 to 1 s. Give the nearly bare question beat about 2 s of calm before the ending.

## The six-part arc
As in `preview.html` (18.8 s):

| Time | Beat | Move |
| --- | --- | --- |
| 0 to 3.1 | Raw frame, grade, headline behind the hair, plans flip to cancelled | `EG.grade`, `EG.rows` |
| 3.2 to 5.2 | Traffic on the grid lines meets a wall | `EG.signals` |
| 5.3 to 8.4 | The shot shrinks into a frame while the number climbs | `EG.pullBack`, `EG.valuation` |
| 8.4 to 11.5 | Paid, then blocked anyway | `EG.tier` |
| 11.5 to 13.4 | The question, close and nearly bare | `EG.word` |
| 13.4 to 18.8 | Radar over the rivals, then the follow line | `EG.radar` |

Use the beats your script needs. Do not run all six because they exist.

## Safe zone
- All words and cards stay between **y 290 and y 1447**, and x 54 to 1026.
- Below y 1447 there is only the speaker's jacket or the floor. Instagram puts the username, caption and buttons there.
- Nothing readable on the right edge below y 1000.

## Cover, 1080x1920
| Element | Position |
| --- | --- |
| Verb, white Anton | x 54, y 272, 972 wide, cap height 150 |
| Product tile, 182 px, cream with a dark mark | x 54, y 440 |
| Product name, lime Anton | x 262, y 440, 764 wide, cap height 182 |
| Speaker cutout | in front of both lines, calm mid-sentence face |
| Crimson glass card, 956x232, tilted about 1.5 degrees, with a red BLOCKED pill | centred near y 1494, in front of the chest |
| Fade to `--eg-black` | bottom of the frame |

Keep both lines and the face inside the centre 3:4 crop (y 240 to 1680).

## Do
- Give every beat one object that explains the spoken line.
- Put the number or product name in the biggest type on screen.
- Let the speaker overlap the type in every speaker beat.
- Return to the plain grid between busy beats.

## Do not
- **No black card or panel across the bottom.** The bottom is jacket, floor or fade.
- **No captions stacked in the lower left.** Words live behind the head or in the upper half.
- **No generic stickers copied from other edits:** no emoji, white-outline cutouts, tape or hand-drawn arrows.
- No text, card or graphic over the face.
- No coloured stripe down the side of a card. State is shown by the whole card.
- No crimson before something has actually gone wrong.
- No pure black or blue-grey backgrounds. The dark is always warm.
- No glitch, strobe or full-screen flash.
- No third accent colour.

## How to use it
```html
<div id="stage" class="eg-stage"></div>
<script src="../../../assets/vendor/gsap.min.js"></script>
<script>
  EG.PHOTO.a = ["shot.webp", "room.webp", "cutout.webp"];   // your files, relative to the page
  const tl = gsap.timeline({ paused: true }), S = EG.set("#stage"), A = EG.scene("#stage");
  const speaker = EG.who(A.who, "a", { shot: EG.FULL });
  EG.live(tl, S, 3);
  EG.word(tl, A.back, "NOVA CLOUD", [78, 300, 924, 238], { at: 0.2, out: 2.8 });
</script>
```

- Each presenter needs three 9:16 files: the full frame, the room without the person, and a transparent cutout, all aligned.
- `EG.shot` assumes the head top is at y 803 and the head centre at x 537 on a 1080x1920 photo. Match that in your crop, or change `HEAD` in `theme.js`.
- Moving footage: put your matted video in the `scene.who` layer in place of `EG.who`. The rim light and dark edge are drawn from a still, so redo those in the matte pass.
