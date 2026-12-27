# Warm Documentary

## In one line
Real footage in one warm film grade, cut on the beat with speed ramps, small two-font captions, and a solid orange card for the lines that turn the story.

The people, robots and rooms in `assets/` are generated and fictional. They stand in for footage in the previews. A real video uses real footage you are allowed to use.

## Palette
- `#FF6B1A` orange: full cards, and the one thing to look at in a picture or drawing
- `#EFEBE2` paper: the ground for quotes, documents and numbers
- `#111111` ink on paper, `#FFFFFF` captions on footage and on orange
- `#FFB27A` highlighter, `#5C574D` small notes on paper

## Footage
- Shots last 0.5 to 1.5 seconds. Let a shot run 2 to 4 seconds only when something is happening in it.
- About 50 shots for 80 seconds. Show the thing being said, not a mood shot.
- Keep faces and hands in the crop: set `x` for every shot.
- Footage from another source gets its credit in small type at the bottom.

## Cutting to the beat
- 110 BPM: one beat is 0.545 s, one bar is 2.18 s. Put every cut on a beat or a half beat.
- Move the voice to the beat, not the beat to the voice: split the take into sentences and start each one on a beat. Do not stretch it.
- Speed ramps go from about 0.5x to 4x and back inside one shot. Slow on the thing to see, fast on the way to the cut.
- Give each big effect one place: one rewind, one pull-out, one orange wave, one night flip per video.

## Captions
- Two to four words, one line, centred, `y` about 1180 (1470 when something important is in the middle).
- Filler words in Instrument Serif italic at 1.14em, key words in Inter Tight 800. 88 px on footage and paper, 104 px on orange.
- Words arrive at their voice time: serif slides up, sans pops from 0.8x. The line goes when the next one starts.
- The caption at 0.0 s must already be fully visible.
- White on bright footage needs the soft dark patch behind it, which `.wd-cap` has.

## Cards
- **Orange** for a turn in the story: a twist, "not ten out of ten", "people do". Three to six per video.
- **Paper** for proof and numbers: a quote marked as it is read, a page searched and dropped, plates for nine out of ten, dots for 400.
- Real people speak from a rounded card on paper, with their name and the show under it.

## Do not
- No big headlines over footage, no boxes behind captions, no stripes on cards.
- No grain, no flicker, no filters that differ between shots.
- No drawn robots or people: use footage, or a photo-real generated still.
- Do not freeze or colour a shot unless the line is about that exact thing.

## Files
- `theme.css`, `theme.js`: fonts, colours and the `WD` moves. Load GSAP first.
- `preview.html`: a 15 second sample with music and sounds.

```js
const tl = gsap.timeline({ paused: true });
const a = WD.scene(tl, "#stage", 0, 1.9), p = WD.photo(a, "robot");
WD.cap(tl, a, "This *robot* now", { still: true });
WD.crash(tl, p, 1.56);
const b = WD.scene(tl, "#stage", 1.9, 3, "orange");
WD.cap(tl, b, "*and drops them.*", { at: 1.93, y: 960 });
```
`*stars*` mark the bold words. `WD.PHOTO` lists the stand-in pictures; change it to your own.
