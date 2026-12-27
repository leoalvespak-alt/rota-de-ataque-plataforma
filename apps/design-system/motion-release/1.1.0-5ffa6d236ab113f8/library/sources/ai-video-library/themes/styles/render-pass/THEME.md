# Render Pass

## In one line
A talking-head explainer style built on the 3D render pipeline: **wireframe** stands for old, unfinished, or unpaid; **matte grey clay** stands for the rival or baseline; **glossy full colour** with one warm orange accent stands for the winner.

## Palette
- `--rp-accent` `#FF7A2B` — the single accent colour (glossy winner bars/cubes, glowing wipe seams, pills, keyword captions)
- `--rp-cream` `#FFF6EC` — primary headlines, captions, and wireframe ghost edges
- `--rp-clay` `#B9B3AA` — matte rival/baseline 3D geometry and secondary labels
- `--rp-ink` `#16100D` — text on orange pills, dark UI cards, price tags
- `--rp-bg` `#0B0807` — deep warm charcoal floor beneath 3D sets and walls

## Type
| Role | Font | Size at 1080 wide |
| --- | --- | --- |
| Giant behind-head word | Poppins 800, `-0.045em` | 160 to 280 |
| Highlight / callout label | Poppins 800 on `--rp-accent` pill | 38 to 42 |
| Captions | Poppins 800, `-0.025em`, word-timed | 50 (y 1398 full, y 812 split) |
| Supporting label / source | Poppins 600, `-0.015em` | 28 to 38 |

No grotesk or decorative serif fonts; Poppins 600 and 800 carry the whole system cleanly.

## Visual Grammar (The 3 Render States)
1. **Wireframe / Mesh:** anything unfinished, looping back to zero, or cost you do **not** pay (opening/closing room tiles, ghost cost cubes).
2. **Matte Grey Clay:** the rival, baseline, or previous version (benchmark bars, cost stack, mid-stage wipe pass).
3. **Full Glossy Render:** the finished product, winner, or live proof (clearcoat accent bars/cubes, final rendered photo/footage, sharp foreground tiles).

## Motion
- **Beat cuts:** blurred zoom handover — outgoing scales to `1.16x` with `14px` blur in `0.24s`; incoming lands from `1.28x` with `22px` blur to sharp in `0.42s` (`power4.out`).
- **Big words:** rise `70px` out of `16px` blur in `0.42s` with slight overshoot (`back.out(1.3)`).
- **Signature moves:** `6×11` radial wireframe tile resolve & loop, twin-seam diagonal 3-pass wipe (wireframe → clay → final), 3D card 90° edge-on turn, Three.js 3D data sets with glossy reflective floor + 4-pass soft shadows, elastic hanging price tags, speaker-matted night-to-morning room relight.
- **No shake, glitch, flash, or heavy bass drops.** Works cleanly voice + soft SFX only (no music bed required).

## Do not
- Mix multiple accent colours — keep `#FF7A2B` (or one swapped brand accent in `:root`) as the only saturated highlight.
- Put text over the speaker's face; giant titles always sit behind the speaker's RVM matte.
- Present illustrative wireframe/clay passes as authentic third-party source files without labelling them clearly.

## Preview and stand-ins

## How to use it
