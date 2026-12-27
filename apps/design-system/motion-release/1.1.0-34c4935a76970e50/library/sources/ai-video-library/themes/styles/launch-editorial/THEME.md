# Launch Editorial

## Palette
| Token | Hex | Use |
|---|---|---|
| `--le-dark` | `#120A07` | tungsten black behind plates |
| `--le-gold` / `--le-gold-hi` | `#FC9502` / `#FECC38` | hero word, with a 60 degree sheen band |
| `--le-red` | `#F0151C` | one danger word per video |
| `--le-light` | `#FCF9FD` | proof canvas (cool, never pure white) |
| `--le-slate` to `--le-slate-lo` | `#1E212E` to `#181920` | phase cards, checklist bezel |
| `--le-cream` / `--le-peach` | `#FDF8F5` / `#FCE7CD` | checklist body, check circles |
| `--le-emerald` / `--le-mint` | `#247C51` / `#DFFBEA` | positive deltas |
| `--le-orange` | `#EC6A16` | chart line, phase pills |

## Type
- **Captions, cards, checklist:** Amazon Ember in the reference. The CSS asks for an installed `Amazon Ember` first, then the bundled `LE Ember` (Noto Sans, SIL OFL, with `l` and `I` redrawn to Ember's shapes). Amazon Ember itself is proprietary, so it is not shipped here.
- **Dashboard:** Poppins 400 to 800. **Chart titles and note:** Lato 700. **Chart legend:** Roboto 400.
- Small words 88 to 92px at 400. Hero words 180 to 230px at 700. Giant stat 440px. One-word captions 75px at 700 (dark) or 800 (light).
- Tracking `-0.02em`. Always upright and mixed case.
- A caption is small, big, small: the small words tuck against the hero word's ascenders and descenders.

## Motion
| Move | Spec |
|---|---|
| White word | fade 0.25s linear, blur 22px to 0 and y 14 to 0 over 0.34s `power2.out` |
| Gold or red word | left-to-right soft mask wipe 0.42s, plus y 38 to 0 and blur 10px to 0 over 0.36s |
| Storefront build | panel drops in 0.42s `power3.out`; rows scale from 0 at 0.11s stagger, 0.44s `expo.out` |
| Whip zoom-out | 0.13s push to blur 15px, 0.24s settle on the wide shot |
| Focus rack | sharp copy masked over a blurred 56% white copy; focus edge 30% to 67% across the card |
| Mist and dashboard | 1.77s `expo.out` rise while the plate pans up 286px, then a 1.05s push-in (0.44 to 0.645) |
| Checklist | scale from 0, 1.54s `expo.out`; rows un-blur top to bottom, 0.07s apart |
| Proof handoff | checklist slides up and shrinks while charts scale in, about 2.2s `expo.out` |
| Phase stack | cards spring from a sliver at 0.067s stagger, 0.92s `expo.out`; labels wipe 0.95s; b-roll defocuses and dims 40% |

## Depth order
`speaker plate` > `panel or words behind` > `speaker cutout` > `words in front`. Words go behind the head and shoulders, or over the dark shirt. Keep them off the eyes and mouth.

## Use your own talking head
1. Export one clean 1080x1920 frame, and the same frame as a transparent PNG cutout.
2. Set `bg` and `fg` in the animation's `CONFIG` (relative paths such as `./me.jpg`). Same size and position in both.
3. For live footage, put a `<video class="le-plate">` in the plate slot and a matted video in the cutout slot.
4. For `le-perspective-stat`, change `plane` to match your wall. It is a 3x3 homography.

## Assets
- **Speaker plates (captions removed) and cutouts:** `speaker-bg` (the clean empty room, same camera as `speaker-wide`), `speaker-fg`, `speaker-tight-fg`, `speaker-wide`, `speaker-card`, `speaker-hook` + `-fg`, `speaker-side` + `-fg`, `speaker-lean` + `-fg`, `speaker-full`, `speaker-open`, `speaker-point`, `speaker-cta`
- **B-roll:** `desk-broll`, `laptop-broll`, `mouse-broll`
- **Products:** `prod-speaker`, `prod-bottle`, `prod-charger`, `prod-box`
- **Logo:** `amazon-logo.svg`, `amazon-logo-white.svg`

**The presenter is generated:** one photo-real, AI-generated fictional stand-in in every pose, not a real person. The Amazon marks belong to Amazon. Use the stills as layout reference and swap in your own footage, products and brand before publishing.

## Do not
- Skew, italicise, uppercase or neon-glow captions.
- Use more than one gold hero word per phrase.
- Put dark glass on the light canvas, or pure `#FFFFFF` behind proof cards.
- Let a reveal land without blur. Focus is the signature of this look.

## Files
- [theme.css](theme.css): tokens, fonts, component styles
- [le-kit.js](le-kit.js): UI builders and scene timelines shared by the pack and the preview
- [preview.html](preview.html): 11s, six-scene showcase
