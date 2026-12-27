# Parchment Lime

## In one line
Real cut-out objects on a flat acid-lime disc over aged parchment, a rounded window that opens and snaps shut on the speaker, and white type in *difference* mode that turns denim into gold.

## The gold is not a texture
The "gold foil" words are plain white type with `mix-blend-mode: difference` over the footage (checked on pixels: text `185,156,108` against `255 - shirt` = `185,157,108`).
- Blue denim becomes gold, shadow becomes cream, skin becomes steel blue, the red thread becomes cyan.
- It needs a mid-to-dark **blue** area behind the word. On warm walls or parchment it turns blue or grey.
- It only works if the word and the footage share one stacking context. Do not wrap the word in its own transformed, filtered or isolated element.

## Palette
- `#CADE00` lime: disc and Step pill. Always flat on the disc.
- `#0F9EEE` tile blue, `#EDEDEB` tile rim
- `#2B2B2B` figures, `#262626` connector line
- `#F0B03F` thin rays around the brain
- `#FFFFFF` captions

## Type
| Role | Font | Size | Notes |
|---|---|---|---|
| Hero word, script | Edwardian Script ITC | 297-407px | 0.028em white stroke (stands in for the Bold cut), difference |
| Hero word or stat, sans | Inter 700 | 171 / 288 / 298 / 387px | -0.04em, difference |
| Caption, small | Inter 700 | 68-69px | -0.03 to -0.05em, white |
| Caption, medium / large | Inter 700 | 99 / 123 / 148 / 192 / 279px | white |
| Step pill | Inter 700 | 123px | -0.03em |
| Amount | Oswald 700 | 193px | -0.04em, 0.02em stroke |

Captions stack tight: lines overlap the script word's ascenders and descenders, and left edges are deliberately staggered. No drop shadows on any caption.

## Layout numbers
- Lime disc: 551px, the same size in every scene.
- Full window: 927 x 1560 at centre (540, 960). Pop-out window: 927 x 1203 at (540, 1138). Cash-scene window: 972 x 621 at (540, 1440). Radius 40.
- Step pill: 460 x 159, radius 19, light top and right bevel, darker left and bottom. On parchment its shadow falls down-left.
- Tiles: 235px, 17px rim, 273px pitch, long soft shadow down-right.

## Motion (25 fps, curves live in `CURVE` inside each component)
- **Window open:** 10 frames. It is a mask, the footage never scales. Width leads height, peaks at 1.074, settles. Close: swells 7% for 3 frames, then shuts in 6.
- **Hero word:** blur 34px to 0 with opacity, 7 frames. No slide, no scale. Small words: 12px, 4 frames, one word at a time on the spoken beat.
- **Disc:** 5 frames, no overshoot. **Tiles and props:** 11 frames, 5% overshoot. **Pill:** lands at 91%, dips to 84%, settles at frame 11.
- **Camera punch-in:** 1.00 to 1.198 about dead centre in 9 frames on the opening line.
- **Brain split:** cap lifts 210px, base drops 420px in 11 frames with vertical-only motion blur; bulb lights 5 frames after the cut.
- **Digits:** each fades over 9 frames, next one starts 1.5 frames later.
- **Cuts:** zoom blur with 3x3 mirror tile, 4-frame wave tear, film-burn (colour-dodge) to white, or a hard cut. Never a plain crossfade.

## Assets
- **Grounds:** `parchment-bg.jpg`, `gold-foil.jpg`
- **Props:** `cash-bundle.png`, `note-500.png` (front), `note-halo.png` (behind-head side), `offer-letter.png`, `brain-top.png`, `brain-bottom.png`, `lightbulb.png`, `lightbulb-off.png`, `shrug-emoji.png`, `pro-avatar.png`, `peer-avatar.png`, `phone-card.jpg`, `headline-1..8.jpg`, `broll-pro.jpg`
- **Speaker stand-ins:** `speaker-*.jpg` frames and matching `speaker-*-head.png` / `*-cutout.png` mattes

**The people are generated.** The presenter (blue denim shirt), the headset portrait and the office portrait are photo-real, AI-generated fictional stand-ins, not real people. Swap in your own footage before publishing: every one sits in an `<img class="replace-subject">` fed by `CONFIG`. A frame and its cutout must come from the same still. Keep a mid-to-dark blue denim top (about `62,90,136`) and keep hands off the chest, or the gold type breaks.

Two small reconstructions: `lightbulb-off.png` is rebuilt from the lit bulb's outline plus colours and filament sampled from the source, and the inner third of `note-halo.png` (always hidden behind the head) is completed from the front note.

## Do not
- No drawn or clip-art money, brains, bulbs or people. Use a photographic cut-out.
- No gradient-filled "gold" text over footage.
- No glow, no glass, no drop shadow under captions.
- No second accent beside lime in one shot (tile blue only appears on the options beat).

## In this folder
- [theme.css](theme.css): fonts, grounds, window mask, type, disc, pill, tile, photo card
- [preview.html](preview.html): 9.6s run through five beats
