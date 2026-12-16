# Tape measure challenge

I kept seeing the tape measure challenge on TikTok: someone names a length, the other person pulls out a tape measure without looking at the numbers, and then everyone finds out how wrong they were. I wanted to play it without owning a tape measure, so I made a browser version. The tricky part is that a browser has no idea how big a real centimetre is on your screen, so it starts by asking you to calibrate with something you have lying around.

Live at **https://tape.jor.dev/**

## Features

1. Calibration with something you have nearby:
   - any plastic card, like a loyalty, library, gym or transit card. You match its height (53.98 mm), so the rest of the card can run off the screen
   - a €2 coin (25.75 mm), a €1 coin (23.25 mm) or a US quarter (24.26 mm)
   - the short edge of an A4 sheet (210 mm), on bigger screens only since it doesn't fit on a phone
   - a ruler, matching the centimetre or inch marks. Like the card, the rest of the ruler can run off the screen
   - with the ruler picked, a cm/inches switch, so it matches the ruler you have. It starts from a guess based on your time zone
   - drag one of the arrows, use the slider or the plus and minus buttons until the drawing matches the real thing. On a phone the drawing area runs edge to edge, so it can get as big as possible.
   - the calibration screen always comes first, because a game on the wrong scale is just frustrating. It starts from a guess based on your kind of device (phone, tablet, Mac or other computer), and the result is saved in your browser, so you only do this once per browser.
   - it remembers which screen you calibrated on. When you move the window to a screen with a different resolution or pixel density, or zoom the page, it asks if you want to recalibrate. Two screens with the same resolution but a different physical size look the same to a browser, so it can't catch that.
2. It never ends. Each pull names a length in whole centimetres or inches, sized so it fits on your screen.
3. Like in the TikToks, the tape is held at the bottom of the screen and you pull the hook up. You can grab the hook, the tape or the housing just below it. You only see the blank back of the tape while pulling. The game fills the whole first screen with the text on the left and the tape on the right, and the jor.dev header, intro and stats come after it.
4. When you let go, a Lock in button shows up right next to the hook. It flips the tape over, drops a line where you should have stopped, and shows how far off you were right next to the tip of the tape, rounded to half a centimetre (or a quarter inch). Spot on is perfect, half a centimetre off is great and within a centimetre is close (a quarter and half an inch in inches). A perfect one shows the exact difference to one decimal, like "Perfect, 0.2 cm over", so you can tell a near miss from a real bullseye. Go again appears in the same spot. Beat your best pull and you get a badge for it. From your third pull a See your stats link shows up under Go again. Your stats sit right below the game and update after every pull.
5. Stats, saved only in your browser and counted per unit, so inches don't mix with centimetres. They show from your first pull: a dot chart of whether you went over, spot on, or short for every length, your total, your best pull, and how many were Perfect, Great, Close, or Further off, your adjustments after letting go (once you have done that 3 times), and your average and median time per pull. You can delete them all.
6. Centimetres or inches, switchable right next to the target. Switching converts the target to the nearest whole number in the other unit, so 15 cm becomes 6 inches. The first time it guesses from your time zone: inches in the US, Liberia and Myanmar, centimetres everywhere else. The inch tape has sixteenths, red boxes every 16 inches and foot markers, like a real one.
7. Keyboard works too: focus the hook, arrow keys move 1 mm (shift for 10 mm), enter locks it in.

I tested it in Chrome on a laptop and in Chrome's phone emulation. I haven't tried it on a real phone yet, so the touch dragging is untested.

## Why calibration

CSS has a `cm` unit, but it isn't a real centimetre. CSS defines 1 inch as 96 pixels and the browser scales those pixels to whatever your screen and zoom level are, so `10cm` in CSS can easily be 7 or 13 real centimetres. Nothing in the browser tells you the physical size of the screen, so the only honest way is to hold something with a known size against it.

## Run locally

```sh
npm run dev
```

Then open http://localhost:6703.

To fill the stats with fake pulls, run `seed()` in the browser console (or `seed(100)` for more). They are added in the unit you are playing in, and Delete all stats removes them again.

## Files

```
index.html          the page
style.css           styles, built on brand/tokens.css and base.css
src/main.js         entry module, switches between calibration and the game
src/calibration.js  the calibration objects and the resize controls
src/tape.js         the tape measure: housing, dragging, markings, flip and retract
src/game.js         endless rounds, ratings and the personal best badge
src/stats.js        saving pulls and the numbers behind the stats
src/seed.js         the seed() console helper that adds fake pulls for the charts
src/charts.js       the SVG charts with their tooltips
src/stats-view.js   the stats cards under the game
src/units.js        centimetres and inches, saved settings
brand/              copied in from the jor.dev brand
og-image.png        1200x630 social preview, made with brand/scripts/og-image.sh
```

## Any issues?

This is a hobby project I have spent quite some hours on. If you have any issues, feel free to open a GitHub issue or contact me. Otherwise, this code is unlicensed, so do whatever you want with it: https://unlicense.org/

## Buy me a coffee

Don't. If you let me know you used or enjoyed this, you have already made the best donation.
