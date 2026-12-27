# Marigold

## In one line
A talking head left in its own colours, with captions that mix three typefaces and one glowing yellow script word, cut against plain black and white rooms where each idea is shown as a simple object.

## Palette
- `#FFCD30` marigold (`--mg-yellow`): one accent word per phrase, always glowing on dark
- `#F0B000` the same accent on white (`--mg-yellow-ink`), no glow
- `#FFFFFF` everything else on dark, `#111113` ink on white
- `#030303` black room with faint vertical lines, `#FBFBFA` white room with a 120 px grid that fades at the edges
- `#EC1E2C` red: the REC dot, and one full-frame red moment per video

A pure lemon yellow (`#FFD626` and up) looked neon under the glow. Keep it warm.

## Type
| Role | Font | Size at 1080 wide |
| --- | --- | --- |
| Small linking line | Inter Tight 600, `-0.03em` | 66 |
| Hero word | Anton caps | 250, up to 400 for a full-frame word |
| Accent word | Instrument Serif Italic, yellow | 232 |
| Statement in a room | Libre Caslon Condensed 700 caps | 118 to 190 |
| Soft emphasis | Inter Tight or Inter 700 italic | 88 |

- Two to three rows per phrase. The script row overlaps the row above by 30 to 45 px.
- Captions sit on the chest, just under the chin. Never on a face, including faces in b-roll.
- Behind the head: at most three words per video (here THOUSANDS, TRUST, WORDS). The head should cover only the lower part.

## Footage
Natural colour. Matte first, then only a light background blur (5 px), background at 92% exposure, and a soft fall to black below the chest so white type reads. No tint, no black and white.

## Motion
- Letters: fade, blur 16% of size to 0, small rise, 0.22 to 0.28 s, up to 16 ms apart. Hero words land from 1.35x. Exit in 0.11 s.
- **Fast speakers:** at about 230 words a minute the last word of a phrase was on screen for under 0.2 s. Hold it 0.38 to 0.46 s and let the next phrase start up to 0.32 s late (`Caps.done` in the renderer does this).
- Camera on the speaker: slow push of 3 to 8% in every shot, reframes between 1.0x and 1.3x in 0.55 s.
- Cuts: film leak back to the speaker, 3D whip between items in a list, aperture close when a camera is refused, 3 frames of solarised black and white around the red moment. Real motion blur on all of them.
- Never sample motion blur across a hard cut: it shows two faces at once.

## Showing the idea
One object per idea, on a plain room: parcels for sales, a machine for a system, screens switching off for "before", frames that lift to show the word underneath, a crowd with one person found. Pictograms are solid white with a glow, the chosen one is yellow.

A motif that opens the video should come back at the end. Here a viewfinder switches off in the hook and again before the last line.

## Do not
- Dance, funk, brass or trailer music under speech.
- Text over a face, or more than one yellow word per phrase.
- Tint or relight the speaker.
- Icons without a point: each one must explain the line it sits on.

## Preview and stand-ins
- `preview.html` is the whole style in 70 seconds: same scene order and timing as the source edit, live in the browser, with the quiet bed and sound cues (press Sound in the drawer).
- The look depends on finishing. Without a photographic subject, grain (`data-grain`), the film leak and blur on the whips, the same layouts look generic.

## How to use it
- In HTML: link `theme.css` and `theme.js`, call `MG.fill()` to load the stand-in photos, then `MG.lockup(tl, host, rows, options)`. The ten moves are in `animations/components/marigold`.
