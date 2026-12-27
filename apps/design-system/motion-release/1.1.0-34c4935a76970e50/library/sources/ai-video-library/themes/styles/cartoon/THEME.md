# Cartoon

Bold ink-outlined people with big faces and noodle arms on cream paper, plus whatever the topic needs, drawn in the same line: talking objects, props, charts, places. Any number of characters, or none.

Six ready moments are in `animations/components/cartoon`, and loose people are in `assets/cartoon-people`.

## Make a film
1. Copy `template/` out of this folder. If it leaves the repo, copy `assets/fonts/permanent-marker-latin-400.woff2` too and fix its path in `index.html`.
2. Decide who and what the topic needs: [guide/directing.md](guide/directing.md).
3. Draw objects, props and places in `art.js`: [guide/drawing.md](guide/drawing.md).
4. Say who does what and when in `scene.js`: [guide/scene.md](guide/scene.md).
5. `python render.py --sheet` makes one picture of every pose, line and prop. Fix what is off.
6. `python render.py` writes the video. It needs Chrome, ffmpeg and `pip install playwright pillow`.

Opening `index.html` in a browser plays it. `examples/` has three scenes to copy over the template: `monday-meeting` (four people, a talking email, an office), `low-battery` (no people, square) and `wide-chart` (one presenter, 16:9).

## Look
| part | value |
|---|---|
| background | cream paper `#e3ddcf` with a faint mottled texture; a place only when it explains something, in pale fills and thin lines |
| line | `#120b06`, 6 to 10 px on a 720 px wide frame, round ends, corners never perfectly straight |
| colour | flat fills with one darker shade; one or two strong colours a film |
| faces | big white eyes that touch, floating brows, small pen marks for folds; the same face goes on objects |
| hands and feet | solid ink shapes |
| lettering | Permanent Marker, captions 60 px on a 720 px wide frame, above whoever speaks |

## Motion
- 24 fps. Mouths change every second frame.
- A pose change takes 6 frames: dip, snap, overshoot, settle. Then it holds.
- Things pop in with a small overshoot, or drop and squash.
- Walking feet stay planted. Cuts between shots are hard.
- Laughing: a two-frame shake, tears, short motion lines.

## Sound
Voices with different energy, a narrator, or none. Real gaps before a turn. Music is optional and stays under the voices.

## Do not
- Keep everybody moving all the time. One acts, the others hold.
- Mix in photos, gradients or thin even vector lines.
- Show a punchline in the caption before it is said.
