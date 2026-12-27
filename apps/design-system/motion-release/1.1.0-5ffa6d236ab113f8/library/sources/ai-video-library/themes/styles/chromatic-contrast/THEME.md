# Chromatic Contrast

## In one line
Pure black bloom beats alternating with bright white radial-vignette studio moments, tight-tracked bold Inter typography fringed with cyan/amber chromatic aberration, floating 3D cut-out props, neon comparison pills, and directional motion-blurred whip-pans.

## Palette
- `#000000` pure black ground (dark beats & outro)
- `#F5F5F5` → `#D2D2D2` → `#5E5E5E` bright radial-vignette studio ground (`ellipse 84% 58%`)
- `#212121` charcoal ink on white studio ground
- `#FFFFFF` primary glow type on dark ground
- `#63FF8F` neon mint accent (hero subword bloom, "do this" pill border)
- `#FF1E1E` vivid red accent ("don't do this" pill border)
- Chromatic aberration fringe: cyan `rgba(0,175,255,0.56)` left / amber `rgba(255,115,0,0.56)` right

## Type
| Role | Font | Size (1080×1920) | Notes |
| --- | --- | --- | --- |
| Hook setup / connector | Inter 600 Italic | 58–84px | `-0.05em`, tight above hero line |
| Hero italic punchline | Inter 700 Italic | 108–150px | `-0.062em`, white bloom or dark CA |
| Giant statement | Inter 700 | 170–248px | `-0.068em`, tight stacked ascenders |
| Bullet / list column | Inter 700 | 90px | `-0.056em`, left-aligned beside slid prop |
| Pill copy | Inter 600 | 70–94px | `-0.048em`, sequential word fade inside box |
| Outro series card | Inter 600 | 50px | `-0.036em`, soft white bloom + subtle footer |

Always pair `inter-latin-var.woff2` (upright) with `inter-latin-600-italic.woff2` and `inter-latin-700-italic.woff2` for real italic letterforms (no synthetic slanting).

## Motion Signatures
- **Horizontal / vertical whip-pans:** `0.26–0.56s` (`power3.inOut` / `power3.out`) driven by per-wrapper SVG `<feGaussianBlur>` animating `stdDeviation` (`"0 0"` → `"40 0"` horizontal or `"0 44"` vertical → `"0 0"`). Never leave a symmetric CSS `blur()` on fast moves.
- **Circular iris reveal:** `clip-path: circle(12px at 50% 50%)` → `circle(1300px at 50% 50%)` over `0.18s` (`sine.in`) snapping from pure black onto the white vignette stage.
- **Diagonal black curtain wipe:** `-48°` hard-edged gradient plane sweeping top-left → bottom-right over `0.21s`.
- **Curved-arc staggered word:** per-letter `<span>` elements rise from a downward arc (`y: +15..148px`, `rotation: +6..31deg`) left-to-right at `22ms` stagger.
- **Macro zoom-out reveal:** background prop starts at `scale: 5.5`, `blur(18px)`, `brightness(0.38)` behind setup text and snaps down to `scale: 1.0`, sharp, over `0.27s` (`power3.out`).
- **Red → green pill comparison:** red pill whips out left while green box whips in right at `scale: 1.28`, zooming smoothly down to `1.00` as words reveal sequentially inside.

## Extracted Assets (`assets/`)
10 standalone transparent PNGs extracted cleanly from unobstructed frames (`x < 704`):
- `dollar-bill.png` (560×242) — perspective-rectified flat $100 bill
- `checkmark-3d.png` (269×228) — glossy emerald 3D checkmark
- `emoji-diagonal.png` (94×94), `emoji-joy.png` (127×119), `emoji-melting.png` (220×219) — clean reaction emojis
- `dollar-sign-3d.png` (142×249) — glossy 3D green `$` symbol
- `trojan-horse.png` (524×596) — wooden Trojan Horse cut-out
- `red-sock.png` (262×482) — clean red knit sock with white cuff
- `brain-3d.png` (596×539) — clean 3D human brain (zero dark halo on white or black)
- `diamond-3d.png` (302×251) — dark faceted diamond cut-out

## Do not
- No pastel or multi-hue gradients behind dark beats — keep dark grounds pure `#000000` so white and mint bloom pop.
- No symmetric CSS `filter: blur()` for whip-pan motion blur — always use directional SVG `<feGaussianBlur stdDeviation="x 0">` or `"0 y"`.
- No boxed cards or chrome except the outlined red (`#FF1E1E`) and neon-mint (`#63FF8F`) comparison pills.
- No hard-coded creator handles or source typos in reusable templates.

## In this folder
- [theme.css](theme.css): fonts, tokens, dark/light grounds, chromatic type, neon pill primitives
- [preview.html](preview.html): 9.2s showcase cycling 5 signature beats
