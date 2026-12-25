export type Sky = 'sunny' | 'night' | 'partly' | 'cloudy' | 'fog' | 'rain' | 'storm' | 'snow'

/** What each picture is called, and which Home Assistant conditions show it. */
export const SKIES: Record<Sky, { name: string; states: string[] }> = {
  sunny: { name: 'Sunny', states: ['sunny'] },
  night: { name: 'Clear night', states: ['clear-night'] },
  partly: { name: 'Partly cloudy', states: ['partlycloudy', 'windy'] },
  cloudy: { name: 'Cloudy', states: ['cloudy', 'windy-variant'] },
  fog: { name: 'Fog', states: ['fog'] },
  rain: { name: 'Rain', states: ['rainy', 'pouring', 'hail'] },
  storm: { name: 'Thunderstorm', states: ['lightning', 'lightning-rainy'] },
  snow: { name: 'Snow', states: ['snowy', 'snowy-rainy'] },
}
export const SKY_NAMES = Object.keys(SKIES) as Sky[]

export const isWeather = (entity = '') => /^weather\.[a-z0-9_]+$/.test(entity)

/** The home's main weather entity, if it is clear which one that is. */
export function mainWeather(ids: string[]): string {
  const all = ids.filter(isWeather), home = all.filter((id) => /(^|[._])home(_|$)/.test(id))
  return all.length === 1 ? all[0] : home.length === 1 ? home[0] : ''
}
