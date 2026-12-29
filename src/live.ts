import { create } from 'zustand'
import type { Mood } from './model'
import { fetchOutside, readPlace, usesFahrenheit, type Outside, type Place } from './outside'
import { SKIES, SKY_NAMES, type Sky } from './weather'

/** The real weather of the user's town, for the windows. It belongs to this browser, not to a room. */
const KEY = 'room-designer-place', EVERY = 15 * 60_000, AFTER_ERROR = 2 * 60_000

interface Live { place?: Place; fahrenheit: boolean; now?: Outside; error: string }
interface Kept { place: Place; fahrenheit: boolean }

/** The town in "#place=…&lat=…&lon=…". Aura opens Room Designer with it, so nobody has to choose it twice. */
export function handedPlace(hash: string): Kept | undefined {
  const q = new URLSearchParams(hash.replace(/^#/, '')), lat = q.get('lat'), lon = q.get('lon')
  const place = lat && lon ? readPlace({ name: q.get('place'), lat: Number(lat), lon: Number(lon) }) : undefined
  return place && { place, fahrenheit: q.get('unit') === 'f' }
}

function stored(): Kept | undefined {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null'), place = readPlace(saved?.place)
    return place && { place, fahrenheit: saved.fahrenheit === true }
  } catch { return }
}

export const useLive = create<Live>(() => ({ fahrenheit: false, error: '' }))

let timer: ReturnType<typeof setTimeout> | undefined
async function refresh() {
  clearTimeout(timer)
  const { place, fahrenheit } = useLive.getState()
  if (!place) return
  let next: Partial<Live>
  // The last known weather stays in the windows while the service can't be reached.
  try { next = { now: await fetchOutside(place, fahrenheit), error: '' } } catch (e) { next = { error: (e as Error).message } }
  if (useLive.getState().place !== place) return
  useLive.setState(next)
  clearTimeout(timer)
  timer = setTimeout(() => void refresh(), next.now ? EVERY : AFTER_ERROR)
}

export function choosePlace(place?: Place, fahrenheit = usesFahrenheit(navigator.language)) {
  useLive.setState({ place, fahrenheit, now: undefined, error: '' })
  try { if (place) localStorage.setItem(KEY, JSON.stringify({ place, fahrenheit })); else localStorage.removeItem(KEY) } catch { /* storage is blocked: it lasts until the page closes */ }
  void refresh()
}

/** What a condition looks like through a window at this time of day. */
export function skyFor(condition: string | undefined, mood: Mood): Sky | undefined {
  const sky = SKY_NAMES.find((s) => SKIES[s].states.includes(condition ?? ''))
  return sky === 'sunny' && mood === 'night' ? 'night' : sky
}

/** Called once, before anything else reads or clears the address. */
export function startLive(hash: string) {
  const kept = handedPlace(hash) ?? stored()
  if (kept) choosePlace(kept.place, kept.fahrenheit)
}
