# Ember Coin

Status: Approved (the second Opus 5.6 cut went to IG Studio on 22 Dec 2026; no Instagram numbers yet)
Best for: launches and news stories of 30 to 80 seconds with a lot of facts, where no frame may be empty

## In one line
Ember Grid, filled: every shot is a real picture or a glossy slab, and one coin rolls through the whole video and causes every change.

## How it differs from Ember Grid
The type, slabs, marker word and dark warm ground are Ember Grid's. Two things are new.
1. **The coin is the hero object for the whole video.** It never leaves. It rolls, lands, pulls, presses, or turns into the next object (lock, clock, magnifying glass, stop sign). If something moves, the coin moved it.
2. **The frame is filled edge to edge.** A photo, film shot, document or large slab in every beat. The grid is a floor between pictures, not the picture.

## Use it
- `CONFIG.face` stamps the coin: `null` is the bolt, a `.svg` or `.png` path is a logo, anything else is short text. For a launch, use the real logo of the product.
- `EC.make` gives the helpers for a new beat: `C` (move the coin), `sq` (squash on landing), `shake`, `blur`, `pop`, `word`, `big`, `count`, `bump`, `cap`.

## Look
| Part | Value |
|---|---|
| Ground | `#111213` to `#1a1310` at 70% to `#24170d`, 64 px grid in cream at 5% |
| Cream slab and coin | `#fffaf1` to `#efe6d4`, 34 px corners, 3 px white top edge, 10 px warm bottom edge |
| Orange slab | `#ffa25a`, `#ff7a1a` at 55%, `#e65f08` |
| Graphite slab | `#35373b` to `#1f2023` |
| Text | cream `#f4f1ea`, ink `#1d140c`, muted `#9b958a`, coin mark `#c9480a` |
| Thin words | Inter 300, 96 px, -4 px tracking |
| Big words and numbers | Inter 900, 220 to 400 px, about -0.06 em, the key part orange |
| Caption | Inter 300 at 80 px, left 80, top 280, one line, one Permanent Marker word at 1.24x tilted -3 degrees |
| Source line | JetBrains Mono 500, 26 px, capitals |

A photo under a caption gets the `ec-top` shade. Coin sizes: 230 px in charge, 0.55 to 0.8 when it works beside a slab, 184 px for the crowd coins.

## Motion
- Spring in: `back.out(1.2 to 2.4)`, 0.24 to 0.42 s. Fall: `power2.in`, 0.12 to 0.28 s, then squash 1.13 x 0.85 for 0.05 s and settle with `back.out(3)`.
- The coin turns the right amount for the distance it rolls (distance / 115 px radius).
- Scene change: a 0.3 s whip, `power3.inOut`, with blur in that direction only. Change direction from cut to cut.
- Something new happens every 0.6 to 1.2 s, on the spoken word.
- A hard hit shakes the frame once, 14 to 22 px. Not more than one every few seconds.

## Sounds that worked

| Moment | Sound | Volume |
|---|---|---|
| Rewind | `from-reels/rewind` | 0.3 |

No music bed.

## Don't
- Don't leave a frame with only the grid and a caption.
- Don't cut to a second hero object. If the coin can't cause the change, find another change.
- No glow, no 3D, no grain, no flicker, no coloured edge stripes on cards.
- Don't pass a drawn object off as proof. Numbers need a source line, and quotes on torn strips must be real words.
- Don't put more than one marker word on screen.
- Don't start the rewind in the first five seconds.

## Pictures here
