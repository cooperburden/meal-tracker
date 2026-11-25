// Shared visual for all generated app icons (manifest icons, apple-touch-icon,
// favicon) so they stay in sync. `padding` reserves a safe zone for maskable
// icons, which get cropped to a circle by some Android launchers.
export function iconElement(padding = 0) {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "linear-gradient(135deg, #0b1220 0%, #1a2438 100%)",
        padding,
      }}
    >
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: 130,
          fontWeight: 700,
          color: "#34d399",
          fontFamily: "sans-serif",
        }}
      >
        M
      </div>
    </div>
  );
}
