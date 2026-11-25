import { ImageResponse } from "next/og";
import { iconElement } from "@/lib/pwa-icon";


export async function GET() {
  return new ImageResponse(iconElement(), { width: 192, height: 192 });
}
