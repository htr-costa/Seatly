import { FIELD, hops } from "./field";

/** How long the screen takes to leave, milliseconds. */
export const OPENING_LEAVE_MS = 800;
/** The light looks at each chair for this long, then rests on the last one until the round ends. */
const LOOK_MS = 380;
const ROUND_MS = 2700;
/** By now something is wrong: a slow phone needs a fraction of it. */
const LATE_MS = 20_000;
const percent = (ms: number) => `${((100 * ms) / ROUND_MS).toFixed(1)}%`;
const last = hops.length - 1;

/**
 * Stands alone: a host shows the opening screen before the style sheet of the picker exists.
 * The light goes round for as long as it takes, because nobody can know a percentage.
 */
export const OPENING_CSS = `
.seatly-opening {
  position: absolute; inset: 0; z-index: 10; overflow: hidden; container-type: size;
  background: #0B1228; color: #D9F1F5; text-align: center;
  font: 400 17px/24px var(--seatly-font-body, "Familjen Grotesk Variable", "Familjen Grotesk", system-ui, sans-serif);
  transition: opacity ${OPENING_LEAVE_MS - 100}ms ease-in-out;
}
.seatly-opening[data-done="true"] { opacity: 0; pointer-events: none; }
.seatly-opening-field {
  position: absolute; left: 50%; bottom: 42cqh; height: min(340px, 38cqh); aspect-ratio: ${FIELD.width} / ${FIELD.height};
  transform: translateX(-50%);
}
.seatly-opening-field > svg { position: absolute; display: block; }
.seatly-opening-field > svg:first-child { inset: 0; width: 100%; height: 100%; }
/* The block goes on to both sides; the night takes it before it ends. */
.seatly-opening-field > svg:first-child { mask: linear-gradient(90deg, #0000, #000 32% 68%, #0000); }

.seatly-opening-hop { opacity: 0; animation: seatly-hop ${ROUND_MS}ms linear infinite; }
${hops.map((_, i) => `.seatly-opening-hop:nth-of-type(${i + 2}) { animation-delay: ${i * LOOK_MS}ms; }`).join("\n")}
@keyframes seatly-hop { 0% { opacity: 0; } ${percent(90)} { opacity: 1; } ${percent(LOOK_MS)} { opacity: 1; } ${percent(LOOK_MS + 220)}, 100% { opacity: 0; } }
.seatly-opening-hop[data-last="true"] { animation-name: seatly-stay; }
@keyframes seatly-stay { 0% { opacity: 0; } ${percent(120)} { opacity: 1; } ${percent(ROUND_MS - last * LOOK_MS)} { opacity: 1; } ${percent(ROUND_MS - last * LOOK_MS + 220)}, 100% { opacity: 0; } }

.seatly-opening[data-done="true"] .seatly-opening-hop { animation: none; }
.seatly-opening[data-done="true"] .seatly-opening-hop[data-last="true"] { opacity: 1; }

/* The words wait a moment for their fonts, so they do not change shape in front of the reader. */
.seatly-opening p { position: absolute; left: 24px; right: 24px; margin: 0; animation: seatly-words 350ms 250ms ease-out both; }
@keyframes seatly-words { from { opacity: 0; } to { opacity: 1; } }
.seatly-opening .seatly-opening-brand {
  top: calc(58cqh + 28px); font: 400 44px/52px var(--seatly-font-display, "Krona One", "Arial Black", Arial, sans-serif); letter-spacing: -0.03em;
}
.seatly-opening .seatly-opening-line { top: calc(58cqh + 88px); text-wrap: balance; }
.seatly-opening .seatly-opening-status { bottom: max(28px, env(safe-area-inset-bottom)); color: #9FB0D3; font-size: 15px; line-height: 20px; }
/* Without a script, because a script that did not arrive is a likely reason. */
.seatly-opening-status span { display: block; }
.seatly-opening-late { color: #D9F1F5; visibility: hidden; animation: seatly-late 1ms ${LATE_MS}ms forwards; }
@keyframes seatly-late { to { visibility: visible; } }
@container (max-height: 480px) {
  .seatly-opening .seatly-opening-brand { top: calc(58cqh + 12px); font-size: 30px; line-height: 36px; }
  .seatly-opening .seatly-opening-line { top: calc(58cqh + 50px); }
  .seatly-opening .seatly-opening-status { bottom: 16px; }
}
@media (prefers-reduced-motion: reduce) {
  .seatly-opening-hop { animation: none; }
  .seatly-opening-hop[data-last="true"] { opacity: 1; }
}
`;
