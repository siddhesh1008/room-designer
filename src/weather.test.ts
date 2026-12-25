import { describe, expect, it } from 'vitest'
import { load } from 'js-yaml'
import { toYaml } from './export/yaml'
import { TEMPLATES } from './model'
import { parseFile, toFile } from './presets'
import { mainWeather, SKIES, SKY_NAMES } from './weather'

const images = Object.fromEntries(SKY_NAMES.map((s) => [s, `data:${s}`]))

describe('weather windows', () => {
  it('covers every Home Assistant condition once, except "exceptional"', () => {
    const states = Object.values(SKIES).flatMap((s) => s.states)
    expect([...states].sort()).toEqual(['clear-night', 'cloudy', 'fog', 'hail', 'lightning', 'lightning-rainy', 'partlycloudy', 'pouring', 'rainy', 'snowy', 'snowy-rainy', 'sunny', 'windy', 'windy-variant'])
  })
  it('sits below the lamps and shows the outside temperature', () => {
    const card: any = load(toYaml({ aspect: 1, base: 'b', weather: { entity: 'weather.home', images }, layers: [{ entity: 'light.a', image: 'x' }], markers: [{ entity: 'weather.home', left: 0.5, top: 0.5, outside: true }, { entity: 'weather.home', left: 0.1, top: 0.1 }] }, 'card', 'Den'))
    const [weather, lamp, degrees, icon] = card.elements
    expect(weather).toMatchObject({ type: 'image', entity: 'weather.home', state_image: { rainy: 'data:rain', pouring: 'data:rain', 'clear-night': 'data:night' } })
    expect(weather.style['mix-blend-mode']).toBeUndefined()
    expect(lamp.entity).toBe('light.a')
    expect(degrees).toMatchObject({ type: 'state-label', attribute: 'temperature', suffix: '°' })
    expect(icon.type).toBe('state-icon')
  })
  it('picks the main weather entity only when it is clear', () => {
    expect(mainWeather(['light.a', 'weather.berlin'])).toBe('weather.berlin')
    expect(mainWeather(['weather.berlin', 'weather.forecast_home'])).toBe('weather.forecast_home')
    expect(mainWeather(['weather.berlin', 'weather.paris'])).toBe('')
    expect(mainWeather([])).toBe('')
  })
  it('is kept in presets, and broken values are dropped', () => {
    const t = TEMPLATES['Living room'](), read = (room: object) => parseFile(toFile([{ name: 'A', items: t.items, room: { ...t.room, ...room } }])).presets[0].room
    expect(read({ weather: 'weather.home', sky: 'snow' })).toMatchObject({ weather: 'weather.home', sky: 'snow' })
    expect(read({ weather: 'light.x', sky: 'lava' })).toEqual(t.room)
  })
})
