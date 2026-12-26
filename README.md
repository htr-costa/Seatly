<img src="apps/demo-shop/src/app/icon.svg" alt="" width="72">

# Seatly

A 3D seat picker for ticket shops. Buyers fly through the stadium, pick a seat and see the view from it before they pay.

**[Try the live demo](https://seatly-demo.vercel.app)**, on a computer or a phone. There is nothing to install.

![Aurora Park at night, seen from above in its city by the harbor, with a sunrise drawn by the colors of its seats](docs/images/overview.jpg)

Most ticket sites sell seats on a flat map. You choose a colored dot, pay, and find out on match day what you can see from there. Seatly puts the view first: every seat in the stadium has a real position, and you can sit in any free one before deciding.

This is a portfolio project. The stadium, the teams and the prices are made up, and nothing is really for sale.

## How it works

**1. Find a section.** Point at a section and its free seats light up, with the price and how many are left.

![Section 311 lit up on the overview, with a tag showing 305 free seats from $60](docs/images/section-hover.jpg)

**2. Pick a seat.** Click the section and the camera flies down to it. Pale blue seats are free. Taken ones are gray and sit lower, so you never have to rely on color alone.

![Section 311 up close, with its free seats lit and the sun of the stand around it](docs/images/section.jpg)

**3. Check the view.** Click a seat to select it and sit in it, and drag to look around. The ticket at the bottom fills in as you go, and its stub is the buy button. Not the right seat? Go back and give it up or add another.

![The pitch seen from row 25, seat 8 of section 311](docs/images/seat-view.jpg)

It works the same way on a phone:

![The overview, a section and the view from a seat on a phone screen](docs/images/mobile.jpg)

## Features

- **A full stadium.** Aurora Park has 41,960 seats in three tiers, all generated from a config file. So is the sunrise in its stands: each chair gets its own color.
- **A building with an address.** The main entrance is a glass sun under the name of the stadium. Eleven more gates have their own letters, and the fans outside walk to real doors. All of it comes from the config, too.
- **A living city.** Around it are about a thousand buildings, parks and a harbor. Cars stop at traffic lights, a ferry crosses the water and fans walk to the gates.
- **Mouse, touch and keyboard.** Each of them can do the whole journey.
- **A list when 3D is not available.** Without WebGL, buyers choose from a plain list of sections and seats.
- **Reduced motion.** Camera flights become simple cuts when the system asks for less movement.
- **Quality that adapts.** The picker starts with a guess about the device and adjusts to how fast it really draws.
- **Quiet when idle.** The city comes to rest shortly after you do. When nothing moves, nothing is drawn, which saves battery.

![The main entrance, a half sun of glass that is mirrored on the square, under the lit name Aurora Park](docs/images/entrance.jpg)

![The stadium in its city by the harbor, with a bridge, a ferry, marinas and a Ferris wheel](docs/images/city.jpg)

## Getting started

You need Node 26 or newer and pnpm (`npm i -g pnpm`).

```sh
pnpm install
pnpm dev:shop
```

Open http://localhost:3000. The development server is slower than the real thing, so to judge speed use a production build:

```sh
pnpm build
pnpm --filter @seatly/demo-shop start
```

Add `?quality=low`, `medium` or `high` to the address to fix the quality. The page at `/dev/stadium` shows the same picker with diagnostics.

### Keyboard

| Key         | Overview             | Section      | Seat view   |
| ----------- | -------------------- | ------------ | ----------- |
| Arrows      | Move across sections | Move by seat | Look around |
| Enter       | Open the section     | See the view |             |
| Space       | Open the section     | Select       | Select      |
| Escape      |                      | Back         | Back        |
| `+` and `-` | Zoom                 | Zoom         | Zoom        |

## Using the picker

`SeatPicker` is a React component that fills its container. The packages are not published to npm yet, so for now it runs inside this workspace.

```tsx
import { SeatPicker } from "@seatly/seat-picker";
import {
  auroraEvent,
  auroraPark,
  createAvailabilitySnapshot,
  generateVenue,
} from "@seatly/venue-core";

const venue = generateVenue(auroraPark);
const availability = createAvailabilitySnapshot(venue, 1); // one byte per seat, 0 is taken

<SeatPicker
  venue={venue}
  availability={availability}
  event={auroraEvent}
  onContinue={(seats) => console.log(seats)} // the buy button
/>;
```

It needs the browser, so in Next.js load it with `ssr: false`, as the [demo shop](apps/demo-shop) does.

## Performance

Median time per frame at 1920x1080, on an RTX 5070 with a production build:

| Quality | Overview (GPU) | Section (GPU) | Seat view (GPU) | CPU        | Textures     |
| ------- | -------------- | ------------- | --------------- | ---------- | ------------ |
| Low     | 0.52 ms        | 0.21 ms       | 0.38 ms         | 0.3–0.5 ms | 9.9 MB       |
| Medium  | 0.79 ms        | 0.36 ms       | 0.52 ms         | 0.4–0.7 ms | up to 123 MB |
| High    | 0.87 ms        | 0.44 ms       | 0.53 ms         | 0.4–0.8 ms | up to 171 MB |

That is a fast card with other programs open, so read these numbers as an order of magnitude: they move by a tenth or two between runs. The goal is 60 fps on a laptop with integrated graphics, and that has not been measured yet. On a Galaxy S22 Ultra it felt smooth in a hands-on try, without a frame counter.

The scripts behind the images and the numbers are in [`apps/demo-shop/tools`](apps/demo-shop/tools): `capture.mjs`, `perf.mjs` and `record.mjs`.

## Under the hood

| Folder                                         | What it does                                                    |
| ---------------------------------------------- | --------------------------------------------------------------- |
| [`packages/venue-core`](packages/venue-core)   | Describes a venue as data and generates its seats               |
| [`packages/seat-picker`](packages/seat-picker) | The React component: scene, camera, picking, interface and list |
| [`apps/demo-shop`](apps/demo-shop)             | A Next.js page that hosts the picker                            |

It is written in TypeScript with React, three.js and React Three Fiber. A venue is only data, and the renderer knows nothing about any particular stadium. The reasons behind this and other choices are in the [decision records](docs/adr); good places to start are [how the scene is built](docs/adr/0005-scene-as-three-objects.md), [when it draws](docs/adr/0007-quality-and-demand-drawing.md) and [how a city fits in ten draw calls](docs/adr/0009-city-from-one-plan.md).

## Tests

```sh
pnpm test
pnpm --filter @seatly/demo-shop exec playwright install chromium # once
pnpm --filter @seatly/demo-shop test:e2e
```

The end-to-end tests go through the whole journey in Chromium and need a real GPU, so they run locally and not in CI. Safari, Firefox and real screen readers have not been tested yet.

## Status

Picking a seat works from start to finish in Aurora Park. The buy button ends in a simple confirmation, since there is no checkout yet. Next up:

- A basketball arena as the second venue
- Event pages, a mock API and a simulated checkout
- Measurements on integrated graphics and mid-range phones

## Contributing

[CONTRIBUTING.md](CONTRIBUTING.md) explains branches, commits and checks. [DESIGN.md](DESIGN.md) covers the visual language.
