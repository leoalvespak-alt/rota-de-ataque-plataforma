# Crimson Gaze

## In one line
A high-contrast dual-world vertical reel look: pebbled obsidian leather lit by glowing crimson eyes and lasers, snapping through luminance-preserving negative flashes and a 3-frame red/cyan geometric strobe into a stark radial studio spotlight with giant kinetic type and 5-spoke outlined corner asterisks.

## Palette
- `#060606` obsidian dark ground (`--crg-dark`) with pebbled leather texture
- `#e01418` primary crimson (`--crg-red`), `#b80f12` deep ghost serif (`--crg-red-deep`), `#f20d0a` laser core (`--crg-red-bright`), `#e92c31` spotlight hero red (`--crg-red-light`)
- `#13dcdc` strobe flash cyan (`--crg-cyan`) — used ONLY on the 2-frame geometric flash cut
- `#f1f1f1` spotlight core (`--crg-light-center`) fading to `#222222` vignette corners (`--crg-light-edge`)
- `#1a1a1a` ink for light-world small kickers (`--crg-ink`), `#f2f2f2` glowing white type on dark (`--crg-white`)

## Typography
Bundled variable fonts (`assets/fonts/`):
- **InterV** (`inter-latin-var.woff2`, weights 100–900) — primary kinetic sans
- **PlayfairV** (`playfair-display-latin-var.woff2`, weights 400–900) — ghost background serif word

| Role | Font | Size (1080×1920) | Weight | Tracking |
|---|---|---:|---:|---:|
| Ghost serif word (`SECRET`) | PlayfairV | 234px | 700 | +0.035em |
| Dark foreground hook line | InterV | 84px | 600 | -0.015em |
| Giant dark hero (`nobody`) | InterV | 264px | 700 | -0.028em |
| Sub line (`tells you` / `you create`) | InterV | 87–93px | 500 | -0.01em |
| Spotlight kicker (`the more` / `stop` / `Start`) | InterV | 72–78px | 400 | -0.01em |
| Spotlight giant pan (`opportunities`) | InterV | 228px | 700 | -0.025em |
| Spotlight CTA hero (`scrolling` / `Creating`) | InterV | 212–216px | 700 | -0.025em |

## Signature Motion & Effects
| Move | Measured Timing & Recipe |
|---|---|
| Character blur-in reveal | Per character: `opacity 0→1`, `blur(9px)→0`, `0.067s` `power2.out`, staggered `0.019–0.022s` |
| Giant word horizontal pan | Oversized hero word pans left `~240–380px` over `0.67–0.80s` `power2.out`, hard-cutting onto frame |
| Outlined parallax glyphs | Thin 3px-stroke `?` glyphs drift left at different speeds; bottom-left foreground glyph blurred `8px` |
| Eye slit-to-open | Almond `<clipPath>` opens `0.05→0.28` (`0.10s`, `power1.in`), then `0.28→1.0` (`0.083s`, `power3.out`) |
| Eye shrink, track & laser | Shrinks to `0.395×` in `0.167s`, pupil shifts `+69px` down, rises `486px` (`0.333s` `power2.inOut`) with vertical `feGaussianBlur` peaking `0 12`, trapezoid laser expands `0.50s` `power3.out` |
| Object rocket launch | Stylized card launches up with `power3.out` (`0.30s`) and directional vertical `feGaussianBlur` (`0 39 → 0 0`) |
| 6 orbiting red eyeballs | Six `120px` glowing red orbs fly inward along 2-segment paths into a watching horseshoe arch while crimson atmospheric bloom swells |
| Luminance-invert flash | 2–4 frame SVG `<feColorMatrix>` (`color-interpolation-filters="sRGB"`): keeps red vivid salmon while flipping dark leather to chalk gray: `0.2942 -1.0363 0.2378 0 0.7556 / -0.4990 0.1504 -0.1877 0 0.7441 / -0.4938 -0.0757 0.0284 0 0.7418 / 0 0 0 1 0` |
| 3-frame geometric flash | Backdrop + asterisks get `filter: invert(1)` while sharp SVG overlays flash 1 frame each: `#dd1319` triangle → `#13dcdc` triangle → `#12dcdc` top-right polygon |
| Corner asterisks | Two 5-spoke rectangular-arm SVG outlines (`outerR=186, halfW=31, stroke=3.6px`) near top-right `(878, 93)` and bottom-left `(150, 1605)` |

## Scene Rhythm (8.6 s Reference)
| Frames (30 fps) | Ground | Beat |
|---|---|---|
| `0–21` | Obsidian leather | Blurred red serif `SECRET` swells behind char-by-char `here’s the secret` |
| `22–52` | Obsidian leather | Rising `nobody` → hard cut to giant panning `nobody` + 3 parallax `?` + `tells you` |
| `53–96` | Obsidian leather | Eye opens, shrinks, rises, fires expanding red beam, launches blurred `$100` card → 2-frame invert flash |
| `97–142` | Obsidian leather | 2-frame invert intro → rising figure surrounded by 6 orbiting red eyeballs → 3-frame invert outro |
| `143–197` | Studio spotlight | Blurred `the more / opportunities` → giant pan + `you create` + asterisks → 3-frame inverted red/cyan flash |
| `198–257` | Studio spotlight | Asymmetric `stop / scrolling` → 2-frame empty pause → `Start / Creating` |

## Don't
- Don't keep cyan `#13dcdc` on screen past the 2-frame strobe transition — red carries the whole film.
- Don't fade captions softly out — cut them hard on exact frame boundaries.
- Don't use generic symmetric `blur()` for fast vertical launches — use directional `<feGaussianBlur stdDeviation="0 N">`.
- Don't add rounded cards, drop-shadow UI boxes, or extra accent colors; keep the type stark and raw.
- Don't use ripped source portraits or unlicensed audio from the reference pin — swap in your own `cardSrc` / `subjectSrc` or keep the drawn SVG placeholders.

## Files & Components
- [theme.css](theme.css): tokens, font faces, leather + spotlight grounds, glow classes
- [preview.html](preview.html): 8.6 s live 6-scene showcase (zero MP4, vector placeholders)
  1. `crg-ghost-word-reveal.html`
  2. `crg-parallax-question-pan.html`
  3. `crg-laser-eye-beam.html`
  4. `crg-orbiting-red-eyes.html`
  5. `crg-invert-geo-flash.html`
  6. `crg-spotlight-kinetic-cta.html`
