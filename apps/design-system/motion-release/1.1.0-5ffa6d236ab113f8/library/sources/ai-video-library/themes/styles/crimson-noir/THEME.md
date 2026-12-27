# Crimson Noir

## In one line
A low-key cinematic talking head (dark defocused room, full-colour speaker) with glowing white Helvetica-style type that flashes in from crimson, cut against pure white rooms holding curved 3D screens and chrome-and-crimson objects.

## Palette
- `#E8152E` crimson accent (`--cr`): letter flash-in, caption boxes, white-room type, the one full-frame flash
- `#FFFFFF` type on dark, always with a soft glow
- `#0B0E13` room shadow (`--ink`), cool blue-grey walls
- `#FBFAF8` white room (`--paper`), falling to `#E9E7E4` at the edges
- `#F07A24` practical lamp, the only warm light in the room
- `#40D678` money green, at most one word per video

## Typography
- Thin setup line: 300, 66 to 92px, `-0.045em`
- Bold support: 700, 88 to 120px, `-0.045em`
- Hero: 900 caps, 170 to 330px, `-0.032em`
- Behind-head giant: 900 caps, fitted to 960px wide, stretched `scaleY(1.6 to 1.9)`, head covers the lower quarter
- White room: 800 crimson, 118 to 230px, `-0.05em`, one word at a time
- Box caption: 700, 66px white in a crimson box, radius 7px
- Lines stack tight and stagger left and right by 40 to 130px. Text starts just under the chin, around y 1262.

## Footage grade
Person matte first. Background: gamma 1.5, exposure x0.58, lens blur about 13px at 1080 wide, cool tint except warm practicals. Speaker: near neutral colour, saturation 0.9, light falls off towards the waist by 60% so white type reads on a white shirt. Never black and white.

## Motion
- Letters: blur 16% of size to 0, rise 16% of size, 0.30s `power3.out`, 16ms stagger, crimson to white over 0.32s. Exit 0.12s.
- Hero pop: 1.35x to 1x, 11ms stagger, 2-frame camera shake.
- Camera: never still. Slow push of 4 to 8% per shot, reframe between 1.0x and 1.35x in 0.34s `power4.out` on phrase changes.
- Cuts: zoom-through, whip pan, focus pull. 0.20s out (ease in, cubic), 0.42s in (expo out). Cut at peak blur. Real motion blur: 10 to 40 sub-frame samples over about 1.5 frames.
- Speaker 60 to 70% of the runtime. No insert longer than 3.5s.
- 60 fps.

## Don't
- No more than 3 to 5 behind-head words, and one full-frame flash.
- No notification bubbles, sticky notes or generic UI. The follow card is the only interface element.
- No coloured accent bars on cards.
- No stock clip without checking its licence page (Mixkit has restricted clips).

## Files
- [theme.css](theme.css), [theme.js](theme.js): tokens, primitives, `CN.letters`, `CN.pop`, `CN.boxes`, `CN.out`
