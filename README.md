<div align="center">

<img src="apps/demo-shop/src/app/icon.svg" alt="" width="88">

# Seatly

**See the view before you pick the seat.**

A 3D seat picker made for the people who sell tickets:<br>
stadiums, arenas, clubs and ticket shops.

[**Try the live demo**](https://seatly-demo.vercel.app) &nbsp;|&nbsp; [Why it exists](#why-it-exists) &nbsp;|&nbsp; [Add it to a shop](#add-it-to-a-shop)

<a href="https://seatly-demo.vercel.app">
  <img src="docs/images/journey.webp" alt="A buyer points at section 311, flies down to it, picks row 25, seat 8 and looks around the pitch from there" width="960">
</a>

<sub>Recorded in the app. Click it to try the real one, on a computer or a phone, with nothing to install.</sub>

</div>

## Why it exists

Most ticket sites sell seats as dots on a flat map, so buyers pay without knowing what they will see, and sellers have little to show for a better seat. Seatly is for ticket shops, clubs, stadiums and arenas that want to show the place itself: buyers sit in any free seat and look around before they pay.

This is a portfolio project. The stadium, the teams and the prices are made up, and nothing is really for sale.

## Add it to a shop

Seatly is the step between "I want to go" and "pay". The shop says what is for sale, and gets back the seats the buyer chose. Accounts, payment and tickets stay where they already are.

```mermaid
flowchart LR
  A["Venue<br>seats, prices, colors"] --> S
  B["Availability<br>what is still free"] --> S
  C["Event<br>teams, date"] --> S
  S(["Seatly<br>fly, sit, look, pick"]) --> D["Your checkout<br>gets seats and prices"]
```

In code it is one React component that fills its container:

```tsx
import { SeatPicker } from "@seatly/seat-picker";
import {
  auroraEvent,
  auroraPark,
  createAvailabilitySnapshot,
  generateVenue,
} from "@seatly/venue-core";

const venue = generateVenue(auroraPark); // the venue, from its config
const availability = createAvailabilitySnapshot(venue, 1); // made up here: one byte per seat, 0 is taken

<SeatPicker
  venue={venue}
  availability={availability}
  event={auroraEvent}
  onContinue={(seats) => {
    // The buy button: [{ id: "311-R25-S8", sectionId: "311", row: 25, number: 8, priceCents: 6000, … }]
    startCheckout(seats);
  }}
/>;
```

**Another venue is another config.** Tiers, sections, rows, prices and seat colors are data, and the renderer knows nothing about any particular stadium. Aurora Park is the only venue so far; an arena is next, to put that to the test.

The packages are not on npm yet, so for now the picker runs inside this workspace. It needs the browser, so in Next.js load it with `ssr: false`, as the [demo shop](apps/demo-shop) does.

## Run it here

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

## Performance

Median time per frame at 1920x1080, on an RTX 5070 with a production build:

| Quality | Overview (GPU) | Section (GPU) | Seat view (GPU) | CPU        | Textures     |
| ------- | -------------- | ------------- | --------------- | ---------- | ------------ |
| Low     | 0.52 ms        | 0.21 ms       | 0.38 ms         | 0.3–0.5 ms | 9.9 MB       |
| Medium  | 0.79 ms        | 0.36 ms       | 0.52 ms         | 0.4–0.7 ms | up to 123 MB |
| High    | 0.87 ms        | 0.44 ms       | 0.53 ms         | 0.4–0.8 ms | up to 171 MB |

That is a fast card with other programs open, so read these numbers as an order of magnitude: they move by a tenth or two between runs. The goal is 60 fps on a laptop with integrated graphics, and that has not been measured yet. On a Galaxy S22 Ultra it felt smooth in a hands-on try, without a frame counter.

The scripts behind the images and the numbers are in [`apps/demo-shop/tools`](apps/demo-shop/tools): `capture.mjs`, `perf.mjs` and `record.mjs`, which also made the animation at the top.

## Under the hood

| Folder                                         | What it does                                                    |
| ---------------------------------------------- | --------------------------------------------------------------- |
| [`packages/venue-core`](packages/venue-core)   | Describes a venue as data and generates its seats               |
| [`packages/seat-picker`](packages/seat-picker) | The React component: scene, camera, picking, interface and list |
| [`apps/demo-shop`](apps/demo-shop)             | A Next.js page that hosts the picker                            |

It is written in TypeScript with React, three.js and React Three Fiber. The reasons behind the main choices are in the [decision records](docs/adr); good places to start are [how the scene is built](docs/adr/0005-scene-as-three-objects.md), [when it draws](docs/adr/0007-quality-and-demand-drawing.md) and [how a city fits in ten draw calls](docs/adr/0009-city-from-one-plan.md).

## Tests

```sh
pnpm test
pnpm --filter @seatly/demo-shop exec playwright install chromium # once
pnpm --filter @seatly/demo-shop test:e2e
```

The end-to-end tests go through the whole journey in Chromium and need a real GPU, so they run locally and not in CI. Safari, Firefox and real screen readers have not been tested yet.
