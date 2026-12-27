# Romance Comic

## In one line
A 1960s romance comic: the presenter sits in inked panels on cream paper, and the story plays out in deadpan drawings of people with computer monitors for heads.

## Use it for
Story reels with characters and a twist: AI behaving strangely, company drama, a launch told as a love story or a break-up. The humour comes from drawing something absurd with a straight face. Not for tutorials, comparisons or data: there is no room for interface shots.

## Palette
Four inks on paper. Nothing else, apart from the presenter's own photo.
- `#ead9b5` page, `#f3e3bd` narrator boxes, `#fbf1d6` balloons
- `#120f0e` ink: every outline, shadows, caption strip
- `#17808d` teal with `#0a4a55` dots: mastheads and backgrounds
- `#ff3b38` red for the key title line, `#e2332f` for flat shapes. One red idea per page

## Type
| Role | Font | Size at 1080 wide |
| --- | --- | --- |
| Masthead | Bowlby One, 10 px ink outline, 7 px hard shadow | 64 to 116, a number up to 190 |
| Narrator box, balloon | Comic Neue bold italic, caps | 46 to 72 |
| Captions | Poppins 600, key word 800 red | 52 |

## Page layouts
1. **Cover** (hook, big number, verdict): halftone masthead in the top quarter, presenter below, hair in front of the masthead.
2. **Two panels**: presenter on top (about 1000 px), drawing below. The lower panel springs up on the word.
3. **Full-page drawing** with a balloon, box or title in its empty top third.
4. **Proof page**: real report lines as cuttings over the dots, presenter below.

Page margin 26 px, panel line 9 px, gap 26 px. Change the page every 1.5 to 3 seconds and rotate the layouts.

## Motion
- Page changes: about a third slide right or down with real directional blur (0.44 s), the rest are hard cuts settling from 1.09x or 1.28x.
- Every drawing has a slow push of 8 to 16%. Nothing is ever still.
- Balloons grow out of the speaker's mouth (0.42 s, small overshoot). Boxes slide in from the left. Verdict boxes slam down from 1.9x.
- Papers, petals and hearts add depth. Keep the big soft ones off faces and text.
- Captions land word by word on one black strip.

## Do not
- Put invented words in a cutting. Cuttings are for the exact words of a real source, with the source named. Jokes go in balloons.
- Use sticker borders, bright pop-art yellow, POW and BAM bursts or thick cartoon faces. An earlier playful theme for the same reel was turned down as childish; muted inks and straight faces are what made this one work.
- Give the monitor heads faces, eyes or text on their screens.
- Cover the presenter's face, or put captions above the chin.
- Use more than one balloon on a page.

## What is in the folder
- `assets/art-*.webp`: 15 finished drawings and 3 empty versions, 1080x1920. `assets/paper-*`, `petal-*`, `phone`: loose pieces.
- `template/cover.html`: the matching reel cover. `template/render.js`: frame-by-frame renderer to mp4, with a safe-zone check.
- `preview.html`: a 24 second sample story with sound cues.
