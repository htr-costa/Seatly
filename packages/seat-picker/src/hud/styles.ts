import type { CSSProperties } from "react";

/** Raised surface over the scene (DESIGN.md): used only where text needs a panel. */
export const glass: CSSProperties = {
  border: "1px solid #2A3550",
  background: "rgba(18, 24, 38, 0.78)",
  backdropFilter: "blur(8px)",
  color: "#F2EEE6",
  fontSize: 14,
  lineHeight: "20px",
};

export const buttonBase: CSSProperties = {
  minHeight: 44,
  minWidth: 44,
  padding: "0 16px",
  borderRadius: 6,
  font: "inherit",
  cursor: "pointer",
  pointerEvents: "auto",
};

/**
 * One style sheet for the whole overlay. Sizes follow the picker's own box through container
 * queries, because an embedded picker can be small on a large screen.
 */
export const HUD_CSS = `
.seatly {
  --display: var(--seatly-font-display, "Barlow Condensed", "Arial Narrow", "Roboto Condensed", sans-serif);
  --body: var(--seatly-font-body, "Inter Variable", Inter, system-ui, sans-serif);
  position: relative; width: 100%; height: 100%; overflow: hidden; outline: none;
  container: seatly / size;
  background: #07090F; color: #F2EEE6;
  font: 400 14px/20px var(--body); font-variant-numeric: tabular-nums;
  -webkit-tap-highlight-color: transparent;
}
.seatly canvas { display: block; user-select: none; -webkit-user-select: none; }
.seatly-stage { position: absolute; inset: 0; opacity: 0; transition: opacity 900ms ease-out; }
.seatly-stage[data-ready="true"] { opacity: 1; }
.seatly-shade {
  position: absolute; inset: 0; pointer-events: none;
  background:
    radial-gradient(90% 34% at 0% 100%, rgba(5, 7, 13, 0.78), transparent 100%),
    radial-gradient(70% 30% at 100% 100%, rgba(5, 7, 13, 0.62), transparent 100%),
    linear-gradient(to top, rgba(5, 7, 13, 0.6), transparent 24%),
    radial-gradient(44% 22% at 100% 0%, rgba(5, 7, 13, 0.7), transparent 100%),
    linear-gradient(to bottom, rgba(5, 7, 13, 0.62), transparent 17%);
}
.seatly-cut { position: absolute; inset: 0; pointer-events: none; background: #07090F; animation: seatly-cut 260ms ease-out both; }
@keyframes seatly-cut { from { opacity: 1; } to { opacity: 0; } }

.seatly-top { position: absolute; top: 28px; left: 36px; right: 36px; display: flex; justify-content: space-between; align-items: flex-start; gap: 24px; pointer-events: none; }
.seatly-brand { margin: 0; flex: none; white-space: nowrap; font: 700 25px/28px var(--display); letter-spacing: 0.045em; text-transform: uppercase; }
.seatly-event { text-align: right; text-shadow: 0 1px 6px rgba(5, 7, 13, 0.85); }
.seatly-teams { display: flex; justify-content: flex-end; align-items: center; gap: 8px; font-weight: 600; font-size: 15px; }
.seatly-team { display: inline-flex; align-items: center; gap: 7px; }
.seatly-team i { width: 3px; height: 14px; border-radius: 1px; }
.seatly-event p { margin: 2px 0 0; color: #C3C8D4; font-size: 13px; }

.seatly-bottom { position: absolute; left: 36px; right: 36px; bottom: 30px; display: flex; justify-content: space-between; align-items: flex-end; gap: 24px; pointer-events: none; }
.seatly-place { display: flex; align-items: center; gap: 18px; min-width: 0; }
.seatly-number { font: 700 62px/54px var(--display); letter-spacing: 0.005em; }
.seatly-place h2 { margin: 0; font: 600 18px/22px var(--display); letter-spacing: 0.06em; text-transform: uppercase; }
.seatly-place p { margin: 1px 0 0; color: #C3C8D4; }
.seatly-actions { display: flex; flex-direction: column; align-items: flex-end; gap: 10px; }
.seatly-row { display: flex; align-items: center; justify-content: flex-end; flex-wrap: wrap; gap: 6px 14px; }

.seatly-link {
  display: inline-flex; align-items: center; gap: 8px; min-height: 44px; min-width: 44px; padding: 0 10px; margin: 0 -10px;
  border: 0; border-radius: 6px; background: none; color: #F2EEE6; font: 500 14px/20px var(--body);
  cursor: pointer; pointer-events: auto; text-shadow: 0 1px 6px rgba(5, 7, 13, 0.85); transition: color 120ms;
}
.seatly-link:hover { color: #FFC857; }
.seatly-buy {
  display: inline-flex; align-items: center; justify-content: space-between; gap: 26px; min-height: 50px; padding: 0 20px;
  border: 0; border-radius: 3px; background: #FFC857; color: #14100A;
  font: 700 18px/22px var(--display); letter-spacing: 0.07em; text-transform: uppercase;
  cursor: pointer; pointer-events: auto; transition: background 120ms, transform 120ms;
}
.seatly-buy:hover { background: #FFD682; }
.seatly-buy:active { transform: translateY(1px); }
.seatly-buy span + span { font-weight: 600; letter-spacing: 0.02em; }
.seatly-hint { display: inline-flex; align-items: center; gap: 8px; color: #DDE0E8; font-size: 13px; text-shadow: 0 1px 6px rgba(5, 7, 13, 0.85); }
.seatly-key { width: 10px; height: 10px; border-radius: 2px; }
.seatly-chips { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 6px; margin: 0; padding: 0; list-style: none; max-width: 460px; }
.seatly-chip {
  display: inline-flex; align-items: center; gap: 7px; min-height: 32px; padding: 0 10px 0 11px; border-radius: 999px;
  border: 1px solid rgba(230, 240, 255, 0.55); background: rgba(37, 84, 170, 0.62); color: #F2EEE6;
  font: 500 13px/18px var(--body); font-variant-numeric: tabular-nums; cursor: pointer; pointer-events: auto;
}
.seatly-chip:hover { background: rgba(37, 84, 170, 0.92); }

.seatly-tag { position: absolute; top: 0; left: 0; z-index: 2; pointer-events: none; text-align: center; white-space: nowrap; visibility: hidden; will-change: transform; text-shadow: 0 0 3px rgba(5, 7, 13, 0.95), 0 1px 10px rgba(5, 7, 13, 0.9); }
.seatly-tag::before { content: ""; position: absolute; z-index: -1; inset: -10px -26px; background: radial-gradient(closest-side, rgba(5, 7, 13, 0.72), transparent); }
.seatly-tag strong { display: block; font: 700 34px/34px var(--display); }
.seatly-tag b { display: block; font: 600 14px/18px var(--display); letter-spacing: 0.07em; text-transform: uppercase; }
.seatly-tag span { display: block; font-size: 13px; line-height: 18px; color: #E4E6EC; }
.seatly-tag[data-kind="seat"] strong { font-size: 25px; line-height: 26px; }

.seatly-notice { position: absolute; top: 88px; left: 50%; transform: translateX(-50%); z-index: 6; max-width: calc(100% - 32px); pointer-events: none; }
.seatly-panel {
  position: absolute; z-index: 5; top: 20px; right: 20px; bottom: 20px; width: min(360px, calc(100% - 40px));
  display: flex; flex-direction: column; border: 1px solid #2A3550; border-radius: 12px;
  background: rgba(12, 16, 26, 0.9); backdrop-filter: blur(14px); pointer-events: auto;
}
.seatly-panel header { display: flex; align-items: center; justify-content: space-between; padding: 10px 8px 6px 20px; }
.seatly-panel h2 { margin: 0; font: 600 21px/26px var(--display); letter-spacing: 0.05em; text-transform: uppercase; }
.seatly-panel-body { overflow-y: auto; padding: 0 8px 14px; overscroll-behavior: contain; }
.seatly-panel h3 { position: sticky; top: 0; margin: 0; padding: 12px 12px 6px; background: rgba(12, 16, 26, 0.96); color: #A9B1C3; font: 600 13px/16px var(--display); letter-spacing: 0.08em; text-transform: uppercase; }
.seatly-panel ul { margin: 0; padding: 0; list-style: none; }
.seatly-item {
  display: grid; grid-template-columns: 52px 1fr auto; align-items: center; gap: 8px; width: 100%; min-height: 44px; padding: 0 12px;
  border: 0; border-radius: 6px; background: none; color: inherit; font: inherit; text-align: left; cursor: pointer;
}
.seatly-item:hover, .seatly-item:focus-visible { background: #1B2335; }
.seatly-item b { font: 700 21px/24px var(--display); }
.seatly-item small { color: #A9B1C3; font-size: 13px; }
.seatly-item[data-empty="true"] { color: #A9B1C3; }

.seatly:focus-visible:not([data-clicked="true"])::after { content: ""; position: absolute; inset: 0; z-index: 6; pointer-events: none; box-shadow: inset 0 0 0 2px #FFC857; }
.seatly button:focus-visible, .seatly-hud-btn:focus-visible { outline: 2px solid #FFC857; outline-offset: 2px; }
.seatly-hud-btn:disabled { opacity: 0.5; cursor: not-allowed; }

@container seatly (max-width: 760px) {
  .seatly-top { top: 16px; left: 18px; right: 18px; gap: 16px; }
  .seatly-brand { font-size: 21px; line-height: 24px; }
  .seatly-teams { font-size: 13px; gap: 6px; }
  .seatly-event p { font-size: 12px; line-height: 16px; }
  .seatly-event p span { display: block; }
  .seatly-event p .seatly-dot { display: none; }
  .seatly-bottom { left: 18px; right: 18px; bottom: 18px; flex-direction: column; align-items: stretch; gap: 10px; }
  .seatly-place { gap: 12px; }
  .seatly-number { font-size: 50px; line-height: 44px; }
  .seatly-place { display: grid; grid-template-columns: auto 1fr; }
  .seatly-place .seatly-link { grid-column: 1 / -1; justify-self: start; margin-bottom: -8px; }
  .seatly-actions { align-items: stretch; }
  .seatly-row { justify-content: space-between; }
  .seatly-buy { flex: 1 0 auto; }
  .seatly-chips { justify-content: flex-start; }
  .seatly-chip { min-height: 36px; }
  .seatly-shade {
    background:
      linear-gradient(to top, rgba(5, 7, 13, 0.86), rgba(5, 7, 13, 0.55) 18%, transparent 36%),
      linear-gradient(to bottom, rgba(5, 7, 13, 0.7), transparent 16%);
  }
  .seatly-panel { top: auto; left: 0; right: 0; bottom: 0; width: 100%; height: 62%; border-radius: 12px 12px 0 0; border-width: 1px 0 0; }
}
@container seatly (max-height: 480px) {
  .seatly-top { top: 14px; }
  .seatly-bottom { bottom: 12px; }
  .seatly-number { font-size: 44px; line-height: 40px; }
}
@media (any-pointer: coarse) {
  .seatly-chip { min-height: 44px; padding: 0 14px; }
}
@media (prefers-reduced-motion: reduce) {
  .seatly-stage, .seatly-buy, .seatly-link { transition: none; }
}
`;
