import type { CSSProperties } from "react";

/** DESIGN.md tokens, for the few inline styles. */
export const INK = "#16213F";
export const PAPER = "#D9F1F5";
export const CORAL = "#FF5D45";

/** Raised surface of the plain list (DESIGN.md). */
export const surface: CSSProperties = {
  border: "1px solid #33436F",
  background: "#1B2747",
  color: PAPER,
  fontSize: 15,
  lineHeight: "20px",
};

export const buttonBase: CSSProperties = {
  minHeight: 44,
  minWidth: 44,
  padding: "0 16px",
  borderRadius: 4,
  font: "inherit",
  cursor: "pointer",
  pointerEvents: "auto",
};

/** Bites out of the left and right edges, as on an old admission ticket. */
const NOTCHED = `
  mask:
    radial-gradient(circle at 0 50%, #0000 5px, #000 5.5px) left / 51% 100% no-repeat,
    radial-gradient(circle at 100% 50%, #0000 5px, #000 5.5px) right / 51% 100% no-repeat;`;

/**
 * One style sheet for the whole overlay. Sizes follow the picker's own box through container
 * queries, because an embedded picker can be small on a large screen. Paper shapes are drawn by
 * `::before`, so masks never cut the focus ring of the element itself.
 */
export const HUD_CSS = `
.seatly {
  --display: var(--seatly-font-display, "Krona One", "Arial Black", Arial, sans-serif);
  --body: var(--seatly-font-body, "Familjen Grotesk Variable", "Familjen Grotesk", system-ui, sans-serif);
  --ink: #16213F; --ink-soft: #46557D; --paper: #D9F1F5; --paper-2: #BFE0E8; --coral: #FF5D45; --sun: #FFB066;
  position: relative; width: 100%; height: 100%; overflow: hidden; outline: none;
  container: seatly / size;
  background: #0B1228; color: var(--paper);
  font: 400 15px/20px var(--body); font-variant-numeric: tabular-nums;
  -webkit-tap-highlight-color: transparent;
}
.seatly canvas { display: block; user-select: none; -webkit-user-select: none; }
.seatly-stage { position: absolute; inset: 0; opacity: 0; pointer-events: none; transition: opacity 900ms ease-out; }
.seatly-stage[data-ready="true"] { opacity: 1; pointer-events: auto; }
/* The ticket has nothing to say before there is a stadium: it comes up from below with the scene. */
.seatly-top, .seatly-bottom { transition: opacity 400ms 250ms ease-out, transform 550ms 250ms cubic-bezier(0.2, 0.8, 0.3, 1), visibility 0s 250ms; }
.seatly[data-ready="false"] > .seatly-top, .seatly[data-ready="false"] > .seatly-bottom { opacity: 0; visibility: hidden; }
.seatly[data-ready="false"] > .seatly-top { transform: translateY(-20px); }
.seatly[data-ready="false"] > .seatly-bottom { transform: translateY(48px); }
.seatly-shade { position: absolute; inset: 0; pointer-events: none; background: linear-gradient(to top, rgba(8, 13, 32, 0.62), transparent 26%); }
.seatly-cut { position: absolute; inset: 0; pointer-events: none; background: #0B1228; animation: seatly-cut 260ms ease-out both; }
@keyframes seatly-cut { from { opacity: 1; } to { opacity: 0; } }
.seatly-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }

.seatly-top { position: absolute; top: 24px; left: 24px; right: 24px; display: flex; gap: 12px; pointer-events: none; }
.seatly-open-list { margin-left: auto; }
.seatly-tab {
  position: relative; isolation: isolate; display: inline-flex; align-items: center; gap: 8px; min-height: 44px; padding: 0 20px;
  border: 0; background: none; color: var(--paper); font: 600 15px/20px var(--body); cursor: pointer; pointer-events: auto;
}
.seatly-tab::before {
  content: ""; position: absolute; z-index: -1; inset: 0; border-radius: 4px; background: var(--ink); transition: background 140ms;${NOTCHED}
}
.seatly-tab:hover { color: var(--ink); }
.seatly-tab:hover::before { background: var(--paper); }
.seatly-tab svg, .seatly-chip svg { width: 14px; height: 14px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.seatly-back { padding-left: 16px; }

.seatly-bottom { position: absolute; left: 24px; right: 24px; bottom: 24px; display: flex; flex-direction: column; align-items: center; pointer-events: none; }
.seatly-above { width: min(860px, 100%); display: flex; align-items: flex-end; justify-content: space-between; gap: 16px; }
.seatly-hint { padding: 0 4px 10px; font-weight: 500; text-shadow: 0 1px 8px rgba(8, 13, 32, 0.9); }

.seatly-ticket { width: min(860px, 100%); display: flex; color: var(--ink); filter: drop-shadow(0 14px 28px rgba(5, 9, 26, 0.5)); }
.seatly-main { position: relative; isolation: isolate; flex: 1 1 auto; min-width: 0; pointer-events: auto; }
.seatly-main::before, .seatly-stub::before { content: ""; position: absolute; z-index: -1; inset: 0; }
.seatly-main::before {
  border-radius: 6px 0 0 6px; background: linear-gradient(var(--ink) 30px, var(--paper) 30px);
  mask:
    radial-gradient(circle at 100% 0, #0000 9px, #000 9.5px) top / 100% 51% no-repeat,
    radial-gradient(circle at 100% 100%, #0000 9px, #000 9.5px) bottom / 100% 51% no-repeat;
}
.seatly-strip { display: flex; align-items: center; gap: 18px; height: 30px; padding: 0 20px; color: var(--paper); font-size: 13px; line-height: 18px; white-space: nowrap; }
.seatly-strip strong { font: 400 12px/18px var(--display); color: var(--sun); }
.seatly-date { margin-left: auto; }
.seatly-place { display: flex; align-items: center; gap: 18px; min-height: 84px; padding: 8px 24px 8px 16px; }
.seatly-plan { flex: none; width: 92px; height: 68px; }
.seatly-plan-stand { fill: var(--paper-2); }
.seatly-plan-pitch { fill: var(--paper); }
.seatly-plan-section { fill: var(--coral); }
.seatly-plan-sight { stroke: var(--ink); stroke-width: 2.4; stroke-dasharray: 5 4; }
.seatly-plan-seat { fill: var(--ink); stroke: var(--paper); stroke-width: 3; }
.seatly-title { flex: 1 1 auto; min-width: 0; }
.seatly-title h2 { margin: 0; font: 700 18px/23px var(--body); text-wrap: balance; }
.seatly-title p { margin: 1px 0 0; color: var(--ink-soft); }
.seatly-place dl { flex: none; display: flex; gap: 22px; margin: 0; }
.seatly-place dl > div { min-width: 38px; }
.seatly-place dt { color: var(--ink-soft); font-size: 13px; line-height: 18px; }
.seatly-place dd { margin: 0; height: 36px; font: 400 27px/36px var(--display); letter-spacing: -0.02em; }
/* A field that waits to be filled in: the rule to write on. */
.seatly-place [data-empty="true"] dd { position: relative; border-bottom: 2px solid var(--paper-2); height: 28px; }

.seatly-stub {
  position: relative; isolation: isolate; flex: none; width: 196px; margin: 0; padding: 12px 18px 12px 26px; box-sizing: border-box;
  display: flex; flex-direction: column; justify-content: center; align-items: flex-start; gap: 4px;
  border: 0; background: none; color: var(--ink); font: 700 17px/21px var(--body); text-align: left;
  transition: transform 160ms cubic-bezier(0.2, 0.8, 0.3, 1); transform-origin: 0 100%;
}
.seatly-stub::before {
  border-radius: 0 6px 6px 0; background: var(--coral); transition: background 140ms;
  /* Two bites at the corners and the holes of the perforation in between. */
  mask:
    radial-gradient(circle at 0 0, #0000 9px, #000 9.5px),
    radial-gradient(circle at 0 100%, #0000 9px, #000 9.5px),
    radial-gradient(circle at 0 50%, #0000 2.4px, #000 2.9px) 0 1px / 100% 9px repeat-y;
  mask-composite: intersect;
}
button.seatly-stub { cursor: pointer; pointer-events: auto; }
.seatly-stub strong { font: 400 25px/30px var(--display); letter-spacing: -0.02em; }
button.seatly-stub:hover { transform: translateX(4px) rotate(1.2deg); }
button.seatly-stub:hover::before { background: #FF7660; }
button.seatly-stub:active { transform: translateX(9px) rotate(2.6deg); }
.seatly-stub[data-blank="true"] { font-weight: 500; font-size: 15px; line-height: 20px; }
.seatly-stub[data-blank="true"]::before { background: var(--paper-2); }
.seatly-view { pointer-events: auto; border: 0; background: var(--paper); color: var(--ink); padding: 0 20px; min-height: 48px; font: 700 16px/20px var(--body); text-decoration: underline; text-decoration-thickness: 2px; text-underline-offset: 4px; cursor: pointer; }

.seatly-chips { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 0 6px; margin: 0 0 0 auto; padding: 0 12px 0 0; list-style: none; max-width: 640px; }
.seatly-chip {
  position: relative; isolation: isolate; display: inline-flex; align-items: center; gap: 8px; min-height: 40px; padding: 0 12px 2px;
  border: 0; background: none; color: var(--ink); font: 500 14px/18px var(--body); font-variant-numeric: tabular-nums;
  cursor: pointer; pointer-events: auto; animation: seatly-print 260ms cubic-bezier(0.2, 0.8, 0.3, 1);
}
.seatly-chip::before { content: ""; position: absolute; z-index: -1; inset: 0; border-radius: 5px 5px 0 0; background: var(--sun); border-bottom: 2px dashed var(--ink); box-sizing: border-box; }
.seatly-chip b { font: 400 13px/18px var(--display); }
.seatly-chip:hover::before { background: #FFC48D; }
/* A new stub slides out of the ticket. */
@keyframes seatly-print { from { clip-path: inset(0 0 100% 0); transform: translateY(100%); } to { clip-path: inset(0); transform: none; } }

.seatly-tag {
  position: absolute; top: 0; left: 0; z-index: 2; display: flex; align-items: center; gap: 12px; padding: 8px 16px 18px; pointer-events: none;
  white-space: nowrap; visibility: hidden; will-change: transform; color: var(--ink); filter: drop-shadow(0 6px 14px rgba(5, 9, 26, 0.5));
}
.seatly-tag::before { content: ""; position: absolute; z-index: -1; inset: 0 0 10px; border-radius: 4px; background: var(--paper);${NOTCHED} }
.seatly-tag::after { content: ""; position: absolute; z-index: -1; left: 50%; bottom: 3px; width: 14px; height: 8px; margin-left: -7px; background: var(--paper); clip-path: polygon(0 0, 100% 0, 50% 100%); }
.seatly-tag strong { font: 400 24px/30px var(--display); letter-spacing: -0.02em; }
.seatly-tag span { display: block; font-weight: 600; font-size: 14px; line-height: 18px; }
.seatly-tag b { display: block; color: var(--ink-soft); font-weight: 400; }

.seatly-notice { position: absolute; top: 84px; left: 50%; transform: translateX(-50%); z-index: 6; max-width: calc(100% - 32px); pointer-events: none; }
.seatly-panel {
  position: absolute; z-index: 5; top: 0; right: 0; bottom: 0; width: min(380px, 100%); box-sizing: border-box; padding-left: 12px;
  display: flex; flex-direction: column; color: var(--ink); pointer-events: auto; isolation: isolate; filter: drop-shadow(-10px 0 28px rgba(5, 9, 26, 0.5));
}
/* A roll of tickets: holes along its edge. */
.seatly-panel::before { content: ""; position: absolute; z-index: -1; inset: 0; background: var(--paper); mask: radial-gradient(circle at 0 50%, #0000 5px, #000 5.5px) 0 0 / 100% 18px repeat-y; }
.seatly-panel header { display: flex; align-items: center; justify-content: space-between; padding: 18px 14px 12px 20px; }
.seatly-panel h2 { margin: 0; font: 400 20px/26px var(--display); letter-spacing: -0.01em; }
.seatly-panel-body { overflow-y: auto; padding: 0 14px 20px 8px; overscroll-behavior: contain; }
.seatly-panel h3 { position: sticky; top: 0; z-index: 1; margin: 0; padding: 14px 12px 8px; background: var(--paper); font: 700 15px/20px var(--body); }
.seatly-panel ul { margin: 0; padding: 0; list-style: none; }
.seatly-panel li + li { border-top: 2px dashed var(--paper-2); }
.seatly-close { display: grid; place-items: center; width: 44px; height: 44px; border: 0; border-radius: 4px; background: none; color: inherit; cursor: pointer; }
.seatly-close:hover { background: var(--paper-2); }
.seatly-close svg { width: 18px; height: 18px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; }
.seatly-item {
  display: grid; grid-template-columns: 62px 1fr auto; align-items: center; gap: 10px; width: 100%; min-height: 48px; padding: 0 12px;
  border: 0; border-radius: 4px; background: none; color: inherit; font: inherit; text-align: left; cursor: pointer;
}
.seatly-item:hover, .seatly-item:focus-visible { background: var(--coral); }
.seatly-item b { font: 400 17px/24px var(--display); letter-spacing: -0.02em; }
.seatly-item small { font-size: 14px; }
.seatly-item span { font-weight: 700; }
.seatly-item[data-empty="true"] { color: var(--ink-soft); }

.seatly:focus-visible:not([data-clicked="true"])::after { content: ""; position: absolute; inset: 0; z-index: 6; pointer-events: none; box-shadow: inset 0 0 0 3px var(--sun); }
.seatly button:focus-visible { outline: 3px solid var(--sun); outline-offset: 2px; }
.seatly-panel button:focus-visible, .seatly-notice button:focus-visible { outline-color: var(--ink); outline-offset: -3px; }
/* On colored paper the ring is drawn in ink, inside the holes. */
.seatly .seatly-chip:focus-visible, .seatly .seatly-view:focus-visible, .seatly .seatly-stub:focus-visible { outline-color: var(--ink); outline-offset: -8px; border-radius: 6px; }
.seatly .seatly-chip:focus-visible { outline-offset: -5px; }
.seatly-hud-btn:disabled { opacity: 0.55; cursor: not-allowed; }

/* Phones and narrow columns: the ticket stands on its short side and tears along the bottom. */
@container seatly (max-width: 760px) {
  .seatly-top { top: 14px; left: 14px; right: 14px; }
  .seatly-tab { padding: 0 16px; }
  .seatly-bottom { left: 14px; right: 14px; bottom: 14px; }
  .seatly-ticket { flex-direction: column; }
  .seatly-main::before {
    border-radius: 6px 6px 0 0;
    mask:
      radial-gradient(circle at 0 100%, #0000 9px, #000 9.5px) left / 51% 100% no-repeat,
      radial-gradient(circle at 100% 100%, #0000 9px, #000 9.5px) right / 51% 100% no-repeat;
  }
  .seatly-strip { gap: 12px; padding: 0 16px; }
  .seatly-strip span:not(.seatly-date) { display: none; }
  .seatly-place { display: grid; grid-template-columns: 76px 1fr; gap: 4px 14px; padding: 10px 16px 12px; }
  .seatly-plan { width: 76px; height: 58px; }
  .seatly-title h2 { font-size: 17px; line-height: 21px; }
  .seatly-place dl { grid-column: 1 / -1; display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; }
  .seatly-stub { width: 100%; min-height: 60px; flex-direction: row; align-items: center; justify-content: space-between; padding: 14px 18px 12px; transform-origin: 0 0; }
  .seatly-stub::before {
    border-radius: 0 0 6px 6px;
    mask:
      radial-gradient(circle at 0 0, #0000 9px, #000 9.5px),
      radial-gradient(circle at 100% 0, #0000 9px, #000 9.5px),
      radial-gradient(circle at 50% 0, #0000 2.4px, #000 2.9px) 1px 0 / 9px 100% repeat-x;
    mask-composite: intersect;
  }
  button.seatly-stub:hover { transform: none; }
  button.seatly-stub:active { transform: translateY(6px) rotate(0.8deg); }
  .seatly-chips { max-width: 100%; padding: 0 10px; gap: 4px 5px; justify-content: flex-start; margin: 0; }
  .seatly-above { flex-direction: column; align-items: flex-start; gap: 0; }
  .seatly-shade { background: linear-gradient(to top, rgba(8, 13, 32, 0.7), transparent 38%); }
  .seatly-panel { top: auto; left: 0; width: 100%; height: 66%; padding: 12px 0 0; filter: drop-shadow(0 -10px 28px rgba(5, 9, 26, 0.5)); }
  .seatly-panel::before { mask: radial-gradient(circle at 50% 0, #0000 5px, #000 5.5px) 0 0 / 18px 100% repeat-x; }
  .seatly-panel header { padding: 10px 10px 4px 20px; }
}
/* Low canvases: one line is all the ticket may take. */
@container seatly (max-height: 480px) {
  .seatly-top { top: 12px; }
  .seatly-bottom { bottom: 12px; }
  .seatly-strip { display: none; }
  .seatly-main::before { background: var(--paper); }
  .seatly-place { min-height: 64px; }
  .seatly-plan { height: 52px; }
}
@media (any-pointer: coarse) {
  .seatly-chip { min-height: 44px; }
}
@media (prefers-reduced-motion: reduce) {
  .seatly-top, .seatly-bottom { transition: none; }
  .seatly-stage, .seatly-stub, .seatly-tab::before { transition: none; }
  .seatly-chip { animation: none; }
  .seatly button.seatly-stub:hover, .seatly button.seatly-stub:active { transform: none; }
}
`;
