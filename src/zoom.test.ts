import { expect, test } from 'vitest'
import { closeUp, limitZoom, zoomAround } from './scene/zoom'

test('zooms into a room around the finger, and never past its edges', () => {
  const whole = { x: 1, y: 2, w: 10, h: 6 }, under = (f: typeof whole, u: number, v: number) => [f.x + (u - 0.5) * f.w, f.y - (v - 0.5) * f.h]
  const near = zoomAround(whole, whole, 2, 0.8, 0.3), nearer = zoomAround(whole, near, 4, 0.8, 0.3)
  for (const f of [near, nearer]) under(f, 0.8, 0.3).forEach((n, i) => expect(n).toBeCloseTo(under(whole, 0.8, 0.3)[i]))
  expect(nearer).toMatchObject({ w: 2.5, h: 1.5 })
  expect(zoomAround(whole, nearer, 1, 0, 1)).toEqual(whole)
  expect(closeUp(whole, 2, 99, -99)).toEqual({ x: 3.5, y: 0.5, w: 5, h: 3 })
  expect([limitZoom(0), limitZoom(3), limitZoom(99)]).toEqual([1, 3, 6])
})
