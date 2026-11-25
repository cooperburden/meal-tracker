import { ImageResponse } from "next/og";
import { iconElement } from "@/lib/pwa-icon";


export async function GET() {
  // Maskable icons get cropped to a circle/squircle by the OS — keep the
  // glyph inside the safe zone with generous padding.
  return new ImageResponse(iconElement(90), { width: 512, height: 512 });
}
