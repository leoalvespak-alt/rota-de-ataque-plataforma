# Teal Dusk

## In one line
A talking head left in its own colours, with deep teal and amber motion graphics that explain each line, placed somewhere different every time.

## Palette
- `#0D3F45` teal ground, lit from the upper left with `#17646A`, falling to `#08262B`
- `#FFD06E` to `#FF8A5C` amber to coral, always as a gradient: highlights, active states, key shapes
- `#FBF3E6` cream cards and type on teal
- `#0B2E33` ink: type on cream or amber, caption pills at 95%
- White type only over footage, with a soft brown shadow `0 2px 26px rgba(50,28,8,.4)`

Pick the ground colour from something already in the shot (the teal here came from a painting on the wall).

## Typography
- Hook: 700, 115px, `-0.055em`, two centred lines
- Titles: 600, 76 to 138px, `-0.045em`
- Caption pill: 600, 50px, `-0.035em`, cream on ink, radius 46px
- One hot word: 104px on an amber pill

## Footage
Keep the original grade. No dimming, tinting, red shading or light leaks. A person matte is needed, so graphics can pass behind the head.

## Placement
Move the graphic every beat: bottom, left, right, top edge, both sides, behind the head, corner to corner, full screen. Shift the speaker the other way (head centre near x 320 or 760, zoom 1.25 to 1.36) to open space for a side panel. Side panels sit behind the matte and stay narrower than the gap, so hair never hides a tick or a switch.

Cut to a full teal scene for 3 to 8 seconds at a time, and shrink the speaker into a tile or window instead of losing them.

## Motion
- Words: rise 34px out of an 8px blur, 0.55s `power3.out`, on the spoken time
- Panels: 0.65 to 0.85s `power3.out` in, 0.4 to 0.55s `power3.in` out
- Frame to window: 0.85 to 1.15s `power3.inOut`, clip and camera together
- Slow push of 3% on every shot
- Loops (lines, bars, water) are functions of time, never CSS animations, so any frame can be rendered alone

## Don't (each of these was rejected on this edit)
- Do not open on a graphic. Open on the text hook, readable on frame 0.
- Never let a graphic cover the face.
- No red room, dark regrade or orange light leaks.
- No cup-and-ball shuffle for "trick". It covered the speaker and did not make the point. Use the fish.
- No plain blobs, orbs or two bar waveforms for a comparison. They looked simple. Use a concrete scene such as the two shops.
- No random 3D props, lime blocks, cards and patterns together. Too much.
- No type-only version either. Too simple.
- Do not repeat one device (a ring, a circle) on every beat.

## Stand-ins

Camera moves on a still must stay inside the photo: at scale `s`, keep `x` between `-1080 * (s - 1)` and 0.

## Files
- [theme.css](theme.css), [theme.js](theme.js): tokens, primitives, photographic stand-in speaker, `TD.words`, `TD.cap`, `TD.drive`
