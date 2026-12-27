# Amber Studio

## In one line
Warm obsidian studio canvas (`#0D0906`) lit by a soft amber spotlight (`#FF8A1F`), frosted dark-glass UI pills and cards, dual-weight skewed glowing kinetic captions, circular PiP speaker morphs, and diagonal amber light-leak washes.

## Palette
- `#0d0906` Warm obsidian canvas (`--ink`)
- `#ff8a1f` Primary amber accent & glow (`--or`)
- `#ffb25c` Warm amber highlight (`--or2`)
- `#fff3e6` Warm cream body text (`--cream`)
- `#160e09` Frosted dark-glass card surface (`rgba(22, 14, 9, 0.74)`)
- `#2d1000` Warm studio vignette edge

## Typography
- **Primary (`InterV`):** `Inter` variable font (`100–900`).
  - Setup caption (`.sm`): `650`, `48px`, `-0.015em`, `#ffffff`, soft dark drop shadow.
  - Punch caption (`.big`): `900`, `116px`, `-0.04em`, `line-height: 0.92`, uppercase, `color: var(--or)`, `transform: skewX(-9deg)`, warm amber text glow.
  - Section headers (`.ttl` / `.orow .t`): `900`, uppercase, `-0.04em`, `skewX(-8deg)`.
- **Mono (`JBM`):** `JetBrains Mono 500`, `20–28px`, tracked `0.10–0.12em`, uppercase labels (`.lbl`), step numbers (`01`/`02`/`03`), counters (`02:00:00`, `ASKED 2×`).

## Atmosphere & Footage Grade
- **Stage glow:** `radial-gradient(ellipse 70% 45% at 50% 42%, rgba(255,138,31,.16), transparent 70%), #0D0906`
- **Vignette (`#tint`):** `radial-gradient(ellipse 80% 62% at 50% 42%, transparent 50%, rgba(45,16,0,.55) 100%)`
- **Bottom scrim (`#shade`):** `height: 900px`, `linear-gradient(180deg, transparent, rgba(20,8,0,.50))`
- **Talking-head video grade:** `filter: sepia(.14) saturate(1.12) contrast(1.08) brightness(.94)`

## Motion Signature
- **Word-level blur-to-sharp reveals:**
  - `.sm` words: `opacity 0 -> 1, y 16 -> 0, blur(8px) -> 0` (`0.32s`, `power3.out`)
  - `.big` punch words: `opacity 0 -> 1, y 30 -> 0, scale 1.2 -> 1, blur(14px) -> 0` (`0.50s`, `expo.out`)
- **Card / pill entries:** `x 80 -> 0, y 20 -> 0, scale 0.92 -> 1, blur(10px) -> 0` (`0.65s`, `expo.out`, `stagger: 0.12`). Exits: `opacity 0, y -30` (`0.30s`, `power2.in`).
- **Light-leak wash (`#wash`):** Screen-blend `115deg` warm amber beam sweeping `backgroundPosition: 100% 0 -> -40% 0` over `0.75s` (`power2.inOut`) across scene transitions.
- **Speaker morphs:** Smooth `0.7s power3.inOut` `clip-path: inset(... round ...)` from full-screen into a circular PiP (`320×320` center for Orbit, `210×210` top-left for Calendar) framed by a glowing `5px solid var(--or)` ring.
- **Camera drift:** Continuous slow push (`1.00 -> 1.03–1.06`, `ease: none`) and `expo.out` settle (`1.05 -> 1.00`) on cuts so frames never sit frozen.

## Reusable Assets in This Folder
- [theme.css](theme.css) — drop-in CSS custom properties + glass pill, card, caption, ring, and light-wash classes.
- [theme.js](theme.js) — `AS.fill()` places the stand-in speaker (`data-speaker` pose, `data-shot` wide, close, left or right), `AS.cap()` adds a caption.

## Stand-ins

## Best For
High-retention talking-head business/creator reels, 3-step frameworks, founder advice, and dark luxury explainer edits. Easily re-skinned by changing `--or` and `--or2`.
