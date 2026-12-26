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

Buying a ticket online usually means picking a colored dot on a flat map. The map says where the seat is and what it costs. It does not say what the buyer really wants to know: **what will I see from there?**

That is a problem for whoever sells the ticket, too. A better seat is hard to justify when it looks like every other dot, and a buyer who is not sure can close the page, or be let down on match day.

Seatly puts the place itself in the shop. Buyers fly over the venue, drop into a section, sit in any free seat and look around, all before they pay.

| On a flat map                             | With Seatly                                                          |
| ----------------------------------------- | -------------------------------------------------------------------- |
| Every seat is the same dot                | Every seat has a real position and its own view                      |
| The price has to speak for itself         | The buyer sees what the better seat gives them                       |
| Doubts about the view end up with support | The answer is one click away                                         |
| The venue is a diagram                    | The venue is the first thing people see, at night and full of lights |

### Who it is for

- **Ticket shops** that want the seat map to help sell, not just to list what is left.
- **Clubs, stadiums and arenas** that want to show off their own place in their own shop.
- **Event producers** whose buyers have never been to the venue.

> Seatly is a portfolio project. The stadium, the teams and the prices are made up, nothing is really for sale, and its effect on sales has not been measured.

## What the buyer does

**1. Find a section.** Point at a section and its free seats light up, with the price and how many are left.

![Section 311 lit up on the overview, with a tag showing 305 free seats from $60](docs/images/section-hover.jpg)

**2. Pick a seat.** Click the section and the camera flies down to it. Pale blue seats are free. Taken ones are gray and sit lower, so you never have to rely on color alone.

![Section 311 up close, with its free seats lit and the sun of the stand around it](docs/images/section.jpg)

**3. Check the view.** Click a seat to select it and sit in it, and drag to look around. The ticket at the bottom fills in as you go, and its stub is the buy button. Not the right seat? Go back and give it up or add another.

![The pitch seen from row 25, seat 8 of section 311](docs/images/seat-view.jpg)

It works the same way on a phone:

![The overview, a section and the view from a seat on a phone screen](docs/images/mobile.jpg)

## What is in it

**For the person buying**

- **Mouse, touch and keyboard.** Each of them can do the whole journey.
- **A list when 3D is not available.** Without WebGL, buyers choose from a plain list of sections and seats, so the shop can still sell.
- **Reduced motion.** Camera flights become simple cuts when the system asks for less movement.
- **Quality that adapts.** The picker starts with a guess about the device and adjusts to how fast it really draws.
- **Quiet when idle.** The city comes to rest shortly after the buyer does. When nothing moves, nothing is drawn, which saves battery.

**For the place on screen**

- **A full stadium.** Aurora Park has 41,960 seats in three tiers, all generated from a config file. So is the sunrise in its stands: each chair gets its own color.
- **A building with an address.** The main entrance is a glass sun under the name of the stadium. Eleven more gates have their own letters, and the fans outside walk to real doors. All of it comes from the config, too.
- **A living city.** Around it are about a thousand buildings, parks and a harbor. Cars stop at traffic lights, a ferry crosses the water and fans walk to the gates.

![The main entrance, a half sun of glass that is mirrored on the square, under the lit name Aurora Park](docs/images/entrance.jpg)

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

## Status

Picking a seat works from start to finish in Aurora Park. The buy button ends in a simple confirmation, since there is no checkout yet. Next up:

- A basketball arena as the second venue
- Event pages, a mock API and a simulated checkout
- Measurements on integrated graphics and mid-range phones

## Contributing

[CONTRIBUTING.md](CONTRIBUTING.md) explains branches, commits and checks. [DESIGN.md](DESIGN.md) covers the visual language.
