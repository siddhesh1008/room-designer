import { afterEach, expect, it, vi } from 'vitest'
import { choosePlace, handedPlace, skyFor, useLive } from './live'

afterEach(() => { vi.unstubAllGlobals(); choosePlace(undefined, false) })
const LISBON = { name: 'Lisbon, Portugal', lat: 38.73, lon: -9.15 }

it('takes the town Aura hands over, and ignores anything odd', () => {
  expect(handedPlace(`#${new URLSearchParams({ aura: 'http://localhost:5184', place: 'Lisbon, Portugal', lat: '38.73', lon: '-9.15', unit: 'f' })}`)).toEqual({ place: LISBON, fahrenheit: true })
  for (const odd of ['', '#aura=x', '#place=A', '#place=A&lat=&lon=', '#place=A&lat=x&lon=1', '#place=A&lat=99&lon=1', '#lat=1&lon=1']) expect(handedPlace(odd)).toBeUndefined()
})
it('shows a clear sky with stars at night', () => {
  expect([skyFor('sunny', 'day'), skyFor('sunny', 'night'), skyFor('pouring', 'night'), skyFor(undefined, 'day')]).toEqual(['sunny', 'night', 'rain', undefined])
})
it('gets the weather, and never shows one town’s weather for another', async () => {
  const answers: ((r: Response) => void)[] = []
  vi.stubGlobal('fetch', () => new Promise((r) => answers.push(r)))
  const say = (temperature_2m: number) => Response.json({ current: { temperature_2m, weather_code: 71 } })
  choosePlace(LISBON, false)
  choosePlace({ ...LISBON, name: 'Oslo' }, false)
  answers[1](say(-4)); await vi.waitFor(() => expect(useLive.getState().now).toMatchObject({ condition: 'snowy', temperature: -4 }))
  answers[0](say(20)); await new Promise((r) => setTimeout(r, 10))
  expect(useLive.getState().now!.temperature).toBe(-4)
})
