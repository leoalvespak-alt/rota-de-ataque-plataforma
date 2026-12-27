# Lime TV

## In one line
A natural-colour talking-head hook that floods into a living acid-lime and near-black halftone signal world, driving each spoken beat with a distinct physical UI or mechanical object and reserving the retro CRT corridor for one brief 5-second fly-through.

## Core rule (why it works)
Never hold a static retro PC or CRT TV in the background across multiple beats while only swapping the text inside it. Open on the real uncut speaker with a bold stacked hook, then let the acid-lime halftone world carry the whole video dynamically: every beat gets its own tactile object (crowd-to-pixels, lanyard pass, locked picker, CRT corridor, editor timeline, split-flap board, toll barrier, printing receipt, roller shutter). Keep the CRT monitors on screen for ~4 to 6 seconds total.

## Palette
| Token | Hex | Role |
| --- | --- | --- |
| `--lt-lime` | `#d3f528` | Acid-lime hero ground, active badges, CRT phosphor glow, barrier, shutter |
| `--lt-lime-hi` / `--lt-lime-lo` | `#e6ff52` / `#a9cf0d` | Radial gradient highlights and shadows on the living halftone world |
| `--lt-ink` | `#0c0f07` | Deep olive-black ink for primary text, pill buttons, dark cards, hardware slots |
| `--lt-bg-dark` | `#0b0e08` | Dark signal world ground with glowing lime halftone pulses |
| `--lt-mint` | `#e2fae6` | Soft mint-cream caption cards, input forms, light UI rows, keycaps |
| `--lt-muted` | `#54695b` | Unspoken word colour inside mint caption pills before each word pops |

## Typography
| Role | Font | Weight / Size at 1080w |
| --- | --- | --- |
| Primary UI & hook headline | Poppins (`poppins-latin-800-normal.woff2`) | 800, 58-104 px, tight tracking (`-1px` to `-3.4px`) |
| Captions & form fields | Poppins (`poppins-latin-600-normal.woff2` / `800`) | 600-800, 54 px / 70 px line-height |
| Pixel display heroes | Jersey 10 (`Jersey10.ttf`) | 400, 146-350 px (pass titles, stamps, flip tiles, shutter, hook bar) |
| Broadcast tickers & labels | Courier Prime (`courier-prime-latin-700-normal.woff2`) | 700, 32-34 px uppercase monospace |

## Living worlds & transitions
- **Acid-lime world (`LT.drawLime`):** Drifting radial lime gradient with concentric halftone dot waves radiating from behind the presenter (`spacing: 40px`).
- **Dark signal world (`LT.drawDark`):** Deep charcoal-olive radial gradient (`#26300f` -> `#080a06`) with pulsing acid-lime halftone dots.
- **Transitions:**
  - **Hook flood:** The bottom hook bar expands from its rounded box (`100, 1264, 800x172`) to fill the full `1080x1920` frame.
  - **Iris expand:** A sharp circle expands from the previous beat's focal point with a `28px` lime or ink stroke ring.
  - **Hazard doors:** Two dark doors edged with animated diagonal lime-and-ink caution stripes slide inward from both edges.
  - **Halftone wipe:** Circles shrink across a 60px grid to reveal monochrome or real footage underneath.
  - **Corrugated shutter:** An acid-lime metal roller shutter slams down with bounce (`CLOSED`), then lifts back onto the real sunlit scene for the CTA.

## Captions
- Centered mint-cream card (`#e2fae6`, `border-radius: 30px`, soft shadow) sitting at `top: 1232px` (or adjusted to stay just below the presenter's chin).
- Upcoming words start muted (`#54695b`). As each word is spoken, normal words snap up `9px` into `#0c0f07`; starred keywords pop (`scale: 0.86 -> 1.0`, `back.out(2.6)`) inside an inverted `#0c0f07` badge with `#d3f528` acid-lime text.
- Hide captions briefly whenever the presenter drops out or slides back up so text never collides with a moving face.

## Do not
- Keep a static CRT TV or computer monitor on screen for more than one short beat (~4-6s).
- Tint the opening or closing real-world footage heavy green; keep the natural sunlit room at the start and end so the transition into the lime world hits hard.
- Stack busy graphics directly over the presenter's face; place hero objects in the upper half (`y: 180-780`) while the presenter stands in the lower half (`y: +190px` drop).
- Use muddy neon-yellow gradients without deep `#0c0f07` ink anchors; the crisp black-on-lime contrast is the whole identity.

## Preview & stand-ins
- `preview.html` runs a self-contained showcase across the signature Lime TV beats (natural hook flood -> pixel assembly -> 3D lanyard pass -> locked option picker -> 3D CRT corridor -> split-flap board -> receipt stamp -> roller shutter -> follow pill) with synced mechanical SFX cues.

## How to use it
