# Cube Solver

Scan your cube with a camera, then follow the solution on a 3D cube, one move at a time. Works for the 3x3 and the 5x5.

**Try it: https://limitrious.github.io/Cube-solver**

## What it does

- **Learn** teaches the layer-by-layer method and explains every step.
- **Solve** only gives you the moves, about 20 for a 3x3.
- **Step through it** with the buttons or the left and right arrow keys, or press play and set the speed.
- **Lost?** Scan the cube again. It finds the wrong turn and shows you how to undo it.
- **Show hands** shows which finger or hand makes each move.
- Light and dark mode, on a computer or a phone.

## Scanning

| | |
|---|---|
| **Auto map** | Hold the cube up to the camera and show the six sides in any order, turned any way. It counts 3, 2, 1 and takes each one by itself (or press Scan now), then works out how they fit together. |
| **Manual map** | Asks for one side at a time, and you check each one as you go. |

You can also use photos, or paint the colours by hand. Any wrong square can be fixed with a tap. If the colours look off, hold up a sheet of white paper to set the white.

Pictures are read on your own device and never uploaded.

## Run it

There is nothing to install or build. Download the project and open `docs/index.html` in a browser.

To run it from a local server instead:

```
npx http-server docs
```

The website is the `docs` folder, which GitHub Pages serves as it is. Browsers only allow the camera on `https`, `localhost` or a local file.

## Which way to hold the cube

Yellow on top, green facing you. Moves use the usual letters: `R` turns the right side clockwise, `R'` the other way and `R2` twice. On a 5x5, `Rw` turns two layers together, `2R` only the second layer and `3R` only the middle one.

## Tests

You need [Node.js](https://nodejs.org).

```
npm test                 # solver, scanning and hand checks
npm install              # only for the browser tests
npx playwright install chromium
npm run test:browser     # runs the whole site with a pretend camera
```

## What is in here

| | |
|---|---|
| `docs/` | The website: plain HTML, CSS and JavaScript |
| `docs/js/` | Solvers, cube scanning, 3D cube, hands and screens |
| `docs/vendor/` | Other people's work, kept local (see below) |
| `test/` | Tests |
| `tools/` | Scripts that prepared the hand model. Not needed to run the site |

## Credits

- [three.js](https://threejs.org) draws the 3D cube. MIT licence.
- The hand model comes from [WebXR Input Profiles](https://github.com/immersive-web/webxr-input-profiles). MIT licence, copyright 2019 Amazon.

Rubik's Cube is a trademark of its owner. This project is not connected with them.
