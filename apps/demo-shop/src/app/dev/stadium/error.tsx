"use client";

export default function StadiumError({ error, reset }: { error: Error; reset: () => void }) {
  return (
    <main style={{ padding: 32, color: "#F2EEE6", maxWidth: 560 }} role="alert">
      <h1 style={{ fontSize: 20, margin: "0 0 12px" }}>The stadium could not be shown</h1>
      <p style={{ margin: "0 0 16px", color: "#A9B1C3" }}>
        {error.message || "Unknown error."} If this mentions WebGL, try another browser or enable
        hardware acceleration.
      </p>
      <button type="button" onClick={reset}>
        Try again
      </button>
    </main>
  );
}
