# Marble Grid

## In one line
Marble Greek statues doing modern chores on a black ruled board, with a white serif headline and one phrase picked out by a blue text selection.

## Palette
- `#000000` ground, `rgba(255,255,255,.2)` grid lines, `#ffffff` type
- `#0b6fde` handles and "on" cells, `#062c5e` selection fill. Blue is only ever a selection or a cell that has been switched on.
- `#f6f5f1` the sticker rim. Marble is neutral grey-white, never tinted. Colour comes only from real props (a yellow sponge, food stains).

## Type
- Noto Serif, width 80%, weight 400, -0.022em. 142 px for short lines, 126 for long ones, 114 for four lines. Left edge at x 96, top at y 286.
- The last phrase is italic and gets the selection. One selection per headline.
- Poppins Regular 54 px for the small line under it.
- Words slide up out of a mask in 0.3 s, on the spoken word. The headline carries the voice, so no separate captions.

## Grid
54 px cells, 20 across. A 20 x 20 block is exactly 400, so counts can be shown one cell each. Keep every camera move a multiple of 54.

## Signature moves
1. **Selection drag:** the right handle pulls the box open across the phrase (0.3 to 0.45 s, `power2.inOut`), revealing it. A click lands it.
2. **Select an object:** the same two handles box a prop, click, and it is swapped (rock to ball of dirty dishes).
3. **The grid becomes the hill:** the whole board tilts 14 degrees around (540, 1458) and a cell line turns into the ground.
4. **The grid becomes the fleet:** a character shrinks into one cell, the other 399 fill in, and blue spreads out from the first.
5. **Empty selection:** the box opens on nothing, with a blinking caret, for "nobody has said".
6. **One board:** the camera pans 1080 or 1944 px to the next scene (0.52 s, `expo.inOut`, real motion blur). No cuts between scenes.
7. **Stop-motion:** two poses swapped at 6 fps for work, 4 fps for walking. Still statues shift by a third of a degree.

## Cut-outs
- Waist-up poses must reach y 1920. The bottom fade hides the cut.
- Real people or products come in as real footage: in a panel with handles and a source label, or cut out with the same rim.

## Don't
- No neon, glitch, pink or purple. That is vaporwave.
- No second accent colour, no gradients on type, no glow.
- No statue standing around as decoration. It has to act out the line.
- No more than two characters in a frame, apart from the cell counts.
