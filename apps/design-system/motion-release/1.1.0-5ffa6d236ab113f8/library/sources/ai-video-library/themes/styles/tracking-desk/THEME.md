# Tracking Desk

## In one line
A deep navy architectural cutting mat where real video clips, UI cards, code blocks, and live presenter cards sit as crisp white rounded windows linked by continuous camera flights, a pointer cursor, and one warm amber tracking accent.

## Palette
- `#0b1f40` / `#0e2854` navy cutting mat (`--td-navy`): architectural 46 px / 230 px grid, ruler numbers, 45° bias lines, soft top-left desk light, edge vignette, and subtle 10% film grain
- `#fdfdfb` crisp off-white (`--td-card`): floating window frames, caption pill, chips, and behind-the-head title cards
- `#10151f` deep ink (`--td-ink`): primary headlines, caption words, and cursor fill
- `#ffbe2e` warm amber (`--td-amber`): the single accent — keyword highlight bars, toggle/button active state, dotted connecting lines, 3D head-pose wireframe, and the one macro pupil reticle
- `#5c6678` slate (`--td-sub`): secondary labels and subtitles
- `#0f1624` terminal slate (`--td-code-bg`): code window body with `#7db4ff` keywords and `#ffbe2e` function names

## Typography
| Role | Font | Weight / Size (1080 wide) |
|---|---|---|
| Behind-head hero titles | Poppins (`--td-font`) | 800, 84–124 px, `-0.03em` tracking |
| Caption pill (word-by-word) | Poppins | 800, 52 px, `-0.02em` tracking |
| Window headers & chips | Poppins | 800, 44–62 px |
| Subtitles & labels | Poppins | 600, 38–44 px |
| Code & frame readouts | JetBrains Mono (`--td-mono`) | 500, 32–34 px |

- Shared fonts live in `assets/fonts/`: `poppins-latin-600-normal.woff2`, `poppins-latin-800-normal.woff2`, `JetBrainsMono-500.woff2`.

## Captions & Safe Box
- **Caption card:** one white rounded pill (`border-radius: 22px`, `height: 90px`, `left: 70px`, `top: 1398px`) that expands smoothly word-by-word as each word is spoken, with an amber `#ffbe2e` highlighter bar sweeping behind key words.
- **Safe box:** `top >= 248px`, `bottom <= 1500px`, `left >= 68px`, `right <= 1027px` (and `right <= 888px` below `y = 1112px` to clear Instagram's right rail).
- **Never cover a face:** captions sit well below the chin; top hook windows push the presenter down (`+142px`) so hair and eyes stay completely clear.

## Camera & Motion
- **Continuous desk flights:** every board sits on one large 2D world (`#world`), and the camera flies between boards using van Wijk & Nuij smooth zoom-and-pan curves with real supersampled motion blur on fast moves.
- **Hook opening:** a live white-framed clip window (`960×550`) plays directly above the presenter from frame 0, then slides up and away as the presenter glides up and two behind-the-head title cards spring in.
- **Iris transition:** camera zooms cleanly into the presenter's eye as an amber iris texture opens to reveal the cutting-mat desk underneath.
- **Selective eye graphic (important):** keep the presenter's face clean at the start and in normal talking beats. Show the glowing amber pupil reticle on the presenter **only once** in the reel, during a dedicated zoomed-in eye beat.
- **Tactile UI moves:** cursor clicks a toggle that resists and springs back (strikethrough draws across the subtitle); prompt card collapses as a 3D perspective code card unfolds; cursor drags a live sharp-vs-pixelated comparison slider; ending `Follow` button turns amber with an expanding ripple and widens into `Follow for next one`.

## Do not
- Do not keep the yellow eye reticle permanently overlaid on the presenter's face across the whole reel or at frame 0 — save it for one hero close-up beat.
- Do not place text or clip cards over the presenter's eyes/face or into the Instagram right rail (`x > 888`, `y > 1112`).
- Do not freeze B-roll windows as static stills during a beat — keep every visible clip playing.
- Do not add a busy music bed by default; ask first, since clean voice + tactile UI SFX is part of the look.

## Preview and stand-ins
