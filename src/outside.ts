/**
 * The weather outside, from https://open-meteo.com. It is free for personal use and needs no account.
 * Aura and Room Designer share this file. Only the position of a town is ever sent.
 */
export interface Place { name: string; lat: number; lon: number }
/** One day of the forecast. `date` has no zone, so it is the same day everywhere. */
export interface Day { date: string; condition: string; high: number | null; low: number | null }
export interface Outside {
  /** In Home Assistant's words, such as "rainy". */
  condition: string
  temperature: number
  humidity: number | null
  wind: number | null
  windUnit: string
  days: Day[]
  /** Sunrise and sunset of each day, in milliseconds. */
  sun: [number, number][]
}

type Loose = Record<string, any>
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])

/** Checks a place from storage, a link or a browser. About a kilometre is exact enough. */
export function readPlace(v: unknown): Place | undefined {
  const { name, lat, lon } = (v ?? {}) as Loose, near = (n: number) => Math.round(n * 100) / 100
  if (typeof name !== 'string' || !name.trim() || num(lat) === null || num(lon) === null || Math.abs(lat) > 90 || Math.abs(lon) > 180) return
  return { name: name.replace(/\s+/g, ' ').trim().slice(0, 100), lat: near(lat), lon: near(lon) }
}

/** Turns the numbers of the World Meteorological Organization into Home Assistant's words. */
export function conditionOf(code: unknown): string {
  const c = num(code) ?? 3
  return c <= 1 ? 'sunny' : c === 2 ? 'partlycloudy' : c === 3 ? 'cloudy' : c <= 48 ? 'fog' : c >= 95 ? 'lightning-rainy' : (c >= 71 && c <= 77) || c === 85 || c === 86 ? 'snowy' : c === 65 || c === 82 ? 'pouring' : 'rainy'
}

async function ask(url: string): Promise<Loose> {
  let res: Response
  try { res = await fetch(url, { signal: AbortSignal.timeout(12_000) }) } catch { throw new Error('The weather service can’t be reached. Check your internet connection.') }
  if (!res.ok) throw new Error(res.status === 429 ? 'The weather service has had too many questions. Try again later.' : 'The weather service isn’t working right now. Try again later.')
  try { return await res.json() as Loose } catch { throw new Error('The weather service gave an answer that can’t be read.') }
}

/** Towns with this name, biggest first. "Lisbon, Portugal" works too. */
export async function findPlaces(text: string, language = 'en'): Promise<Place[]> {
  const [town, ...rest] = text.split(',').map((t) => t.trim()), wanted = rest.join(' ').toLowerCase()
  if (town.length < 2) return []
  const { results } = await ask(`https://geocoding-api.open-meteo.com/v1/search?${new URLSearchParams({ name: town.slice(0, 80), count: '20', language: /^[a-z]{2}/.exec(language)?.[0] ?? 'en', format: 'json' })}`)
  const found = list(results).flatMap((r: any) => readPlace({ name: [...new Set([r?.name, r?.admin1, r?.country].filter(Boolean))].join(', '), lat: r?.latitude, lon: r?.longitude }) ?? [])
  const fit = found.filter((p) => p.name.toLowerCase().includes(wanted))
  return (fit.length ? fit : found).filter((p, n, all) => all.findIndex((q) => q.name === p.name) === n).slice(0, 6)
}

export function readOutside(raw: Loose): Outside {
  const now = raw?.current ?? {}, daily = raw?.daily ?? {}, temperature = num(now.temperature_2m), offset = (num(raw?.utc_offset_seconds) ?? 0) * 1000
  if (temperature === null) throw new Error('The weather service gave an answer that can’t be read.')
  const moment = (v: unknown) => Date.parse(`${v}Z`) - offset, dates = list(daily.time).filter((d) => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d))
  return {
    condition: conditionOf(now.weather_code), temperature,
    humidity: num(now.relative_humidity_2m), wind: num(now.wind_speed_10m), windUnit: String(raw.current_units?.wind_speed_10m ?? 'km/h').replace('mp/h', 'mph'),
    days: dates.map((d, n) => ({ date: `${d}T00:00`, condition: conditionOf(daily.weather_code?.[n]), high: num(daily.temperature_2m_max?.[n]), low: num(daily.temperature_2m_min?.[n]) })),
    // Near the poles the sun may not rise or set at all.
    sun: dates.map((_, n): [number, number] => [moment(daily.sunrise?.[n]), moment(daily.sunset?.[n])]).filter(([up, down]) => up < down),
  }
}

export const fetchOutside = async ({ lat, lon }: Place, fahrenheit = false) => readOutside(await ask(`https://api.open-meteo.com/v1/forecast?${new URLSearchParams({
  latitude: String(lat), longitude: String(lon), timezone: 'auto', forecast_days: '7',
  current: 'temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m', daily: 'weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset',
  ...(fahrenheit ? { temperature_unit: 'fahrenheit', wind_speed_unit: 'mph' } : {}),
})}`))

/** Where people think in Fahrenheit. */
export const usesFahrenheit = (locale: string) => /-(US|LR|BS|BZ|KY|PW)\b/i.test(locale)
