# Redline

## In one line
One sunlit warm-stone desk, natural-colour speaker frames, real documents and cards, and a single vermilion editor's stroke that strikes, highlights, circles, draws the data line, splits the path, and pulls the ladder up.

## Palette
- `#CDC7BD` stone desk (`--rl-desk`): continuous warm matte surface holding every station
- `#FAF9F5` paper sheet (`--rl-paper`): editorial excerpts, news clippings, policy text
- `#FFFFFF` UI card (`--rl-white`): charts, prompt composers, chips, fallback cards
- `#141210` ink black (`--rl-ink`): primary typography, caption strips on documents, date pins
- `#5B554D` muted ink (`--rl-muted`): eyebrows, timestamps, subtle secondary labels
- `#FF3B1F` vermilion (`--rl-red`): the single active editor's mark (highlights, strike, ring, connecting thread, stock curve, block wall, ladder, diagonal wipe)
- `#FF7A62` soft vermilion (`--rl-red-soft`): emphasized word inside ink-black caption strips
- `#0B6B42` forest green (`--rl-green`): **positive stock delta only** — never decorative

## Type
All chrome, behind-head hooks, labels, charts, and captions use **Poppins** (weights 500, 600, 800 from `assets/fonts/`). Embedded receipts keep their own authentic fonts.

| Role | Weight | Size at 1080 wide |
| --- | --- | --- |
| Behind-head hero word | 800, `-0.035em` | 148 to 236 px |
| Behind-head kicker | 600, `-0.02em` | 58 to 64 px |
| Stat odometer | 800, `tabular-nums` | 184 to 236 px |
| Headline / chip | 800, `-0.03em` | 44 to 62 px |
| Raw caption (over speaker) | 600 (800 accent) | 53 px |
| Box caption (over desk) | 600 (`#FF7A62` accent) | 50 px |
| Document metadata / chart axis | 500–600 | 35 to 42 px (never below 28 px) |

- Keep text inside Instagram safe zones (`x: 80–940`, `y: 260–1520`) and never below 28 px.
- Do **not** use Instrument Serif or decorative display scripts.

## Footage

## Motion
- **One continuous desk:** stations sit on a 3D world plane (`perspective: 2400px`) and the camera flies between them (`RL.fly`) with an altitude dip so the stone desk and red connecting thread pass underneath.
- **Directional motion blur:** pair fast flights and pans with an SVG Gaussian blur (`RL.smear`) aligned to the travel axis (`sx` horizontal, `sy` vertical).
- **Match cuts:** zoom tightly into a circled date (`RL.ring`) on one document and hard-cut straight to the same circled date on the next document before pulling back.
- **Slow drift on holds:** every hold keeps a gentle sine camera drift (`1–3%` scale or small tilt) so no frame ever sits dead still.
- **Finishing:** subtle top/bottom depth-of-field blur (`.rl-dof`) during close document reads, and dappled leaf shadows (`assets/light.webp`, `mix-blend-mode: multiply`) drifting continuously across the desk.
- **Splice cover:** sweep a `-12deg` full-frame vermilion wipe (`.rl-wipe`) across `~0.33s` to mask any hidden edit cut while reframing slightly closer on the speaker.

## Showing the idea
Let the same vermilion stroke carry every metaphor instead of inventing new props:
- Strike-through on the hook headline (`Cancelling` / `Blocked` / `Dropping`)
- Multiply highlighter sweeping across verbatim source text
- Hand-drawn ellipse around matching dates for a match cut
- Trailing thread connecting stations during camera flights
- Live-drawing line chart + clipped area fill + tracking dot
- Solid horizontal wall slamming down on a submitted request before a fallback card slides in
- Bifurcating path splitting `Public users` (wall) from `Internal teams` (straight through)
- Vertical ladder drawn rung-by-rung and yanked up out of frame

## Do not
- Do **not** frame the opening speaker beat inside a box, window, border, or floating pill clutter.
- Do **not** use dark neon dashboards, lasers, glass shards, sparks, glitch noise, or cartoonish buildings.
- Do **not** use Instrument Serif or text smaller than 28 px.
- Do **not** colour-tint or over-grade the speaker.
- Do **not** leave a frame completely static for more than a blink.
- Do **not** use green anywhere except a verified positive market gain.

## Preview and stand-ins
- `preview.html` is a live 28-second showcase of Redline's 7 signature beats (natural presenter hook, sunlit desk document highlight + date ring, match cut into odometer stock chart, typed prompt hitting the Blocked wall, bifurcated two-path comparison, pull-up ladder, and diagonal red wipe into the Follow close) with synced relative-path SFX cues.

## How to use it
- Link `theme.css` and `theme.js`, call `RL.fill()` to bind the desk texture, light shadows, and stand-in poses, then compose stations on `.rl-world` using `RL.cam`, `RL.fly`, `RL.smear`, `RL.stroke`, and `RL.captions`.
- Individual 2.8–3.6s `CONFIG`-driven moves live in `animations/components/redline/`.
