export const ZOOM_MAX = 6
/** What the camera sees, in metres: its middle and its size. */
export interface Frame { x: number; y: number; w: number; h: number }

export const limitZoom = (zoom: number) => Math.min(ZOOM_MAX, Math.max(1, zoom))

/** Part of the whole picture around a point, without ever looking past its edges. */
export function closeUp(whole: Frame, zoom: number, x: number, y: number): Frame {
  const w = whole.w / zoom, h = whole.h / zoom, mx = (whole.w - w) / 2, my = (whole.h - h) / 2
  return { x: Math.min(whole.x + mx, Math.max(whole.x - mx, x)), y: Math.min(whole.y + my, Math.max(whole.y - my, y)), w, h }
}

/** Zooms while the point under the finger stays where it is. `u` and `v` run from 0 to 1, from the top left. */
export function zoomAround(whole: Frame, now: Frame, zoom: number, u: number, v: number): Frame {
  const w = whole.w / zoom, h = whole.h / zoom
  return closeUp(whole, zoom, now.x + (u - 0.5) * (now.w - w), now.y - (v - 0.5) * (now.h - h))
}
