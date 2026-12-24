import { load } from 'js-yaml'
import { describe, expect, it } from 'vitest'
import { isActive, parseEntities, toYaml } from './export/yaml'
import { CATALOG, clampItem, findSpot, halfExtents, hostOf, makeItem, moveItem, TEMPLATES, TYPES } from './model'

const { room } = TEMPLATES['Living room']()

describe('room model', () => {
  it('keeps every item type inside the room', () => {
    for (const type of TYPES) for (const rot of [0, Math.PI / 4, Math.PI / 2]) {
      const i = clampItem(makeItem(type, { x: 99, z: 99, y: 99, rot }), room)
      if (CATALOG[type].mount === 'wall') { expect(i.z).toBe(-room.depth / 2); expect(i.y).toBeLessThan(room.height) }
      else { const [ex, ez] = halfExtents(i); expect(i.x + ex).toBeLessThanOrEqual(room.width / 2 + 0.001); expect(i.z + ez).toBeLessThanOrEqual(room.depth / 2 + 0.001) }
    }
  })
  it('carries a lamp along when its table moves or turns', () => {
    const desk = makeItem('desk'), lamp = makeItem('tableLamp', { x: 0.5, z: 0.1 })
    const items = moveItem([desk, lamp], desk.id, { x: 0.4, rot: Math.PI / 2 }, room)
    expect(hostOf(items[1], items)?.id).toBe(desk.id)
    expect(items[1].x).toBeCloseTo(0.5); expect(items[1].z).toBeCloseTo(-0.5)
  })
  it('adds new furniture without overlapping', () => {
    const a = findSpot(makeItem('armchair'), [], room), b = findSpot(makeItem('armchair'), [a], room)
    expect(Math.abs(a.x - b.x) >= 0.85 || Math.abs(a.z - b.z) >= 0.85).toBe(true)
  })
  it('ships templates whose items already fit', () => {
    for (const make of Object.values(TEMPLATES)) { const d = make(); for (const i of d.items) expect(clampItem(i, d.room)).toEqual(i) }
  })
})

describe('radiators', () => {
  it('go under a free window, and never behind furniture', () => {
    const win = makeItem('window', { wall: 'left', z: 0.4 })
    const under = findSpot(makeItem('radiator'), [win], room)
    expect([under.wall, under.z, under.y]).toEqual(['left', 0.4, CATALOG.radiator.hang])
    const sofa = clampItem(makeItem('sofa', { x: -9, z: 0.4, rot: Math.PI / 2 }), room)
    const spot = findSpot(makeItem('radiator'), [win, sofa], room)
    expect(spot.wall === 'left' && Math.abs(spot.z - 0.4) < 1.6).toBe(false)
  })
  it('glow from the heating action and show the measured temperature', () => {
    const card: any = load(toYaml({ aspect: 1, base: 'b', layers: [{ entity: 'climate.den', image: 'x' }], markers: [{ entity: 'climate.den', left: 0.5, top: 0.5 }] }, 'card', 'Den'))
    expect(card.elements[0]).toMatchObject({ type: 'conditional', conditions: [{ entity: 'climate.den', attribute: 'hvac_action', state: 'heating' }] })
    expect(card.elements[1]).toMatchObject({ type: 'state-label', attribute: 'current_temperature' })
    expect(isActive('climate.den', 'heating')).toBe(true)
    expect(isActive('climate.den', 'auto')).toBe(false)
  })
})

describe('export', () => {
  const input = {
    aspect: 1.2,
    base: 'data:image/webp;base64,AAAA',
    layers: [{ entity: 'light.lamp', image: 'data:image/webp;base64,BBBB' }, { entity: 'media_player.tv', image: 'x' }],
    markers: [{ entity: 'light.lamp', left: 0.5, top: 0.25, icon: 'mdi:lamp' }, { entity: 'sensor.temp', left: 0.1, top: 0.9 }, { entity: 'binary_sensor.door', left: 0, top: 0 }],
  }
  it('round-trips as a card, keeping "on" a string', () => {
    const text = toYaml(input, 'card', 'Den')
    expect(text).toMatch(/['"]on['"]: data:/)
    const card = load(text) as any
    expect(card.type).toBe('picture-elements')
    const [lamp, tv] = card.elements
    expect(lamp.state_image).toEqual({ on: input.layers[0].image })
    expect(lamp.image).toMatch(/^data:image\/svg/)
    expect(tv.image).toBe('x')
    expect(Object.keys(tv.state_image)).toContain('off')
    expect(card.elements[2]).toMatchObject({ type: 'state-icon', tap_action: { action: 'toggle' }, style: { left: '50%', top: '25%' } })
    expect(card.elements[3].type).toBe('state-label')
    expect(card.elements[4].tap_action.action).toBe('more-info')
  })
  it('wraps a dashboard with a safe path', () => {
    expect((load(toYaml(input, 'dashboard', "Kid's: Room #2")) as any).views[0]).toMatchObject({ title: "Kid's: Room #2", path: 'kid-s-room-2', type: 'panel' })
  })
  it('finds entity ids in messy text', () => {
    expect(parseEntities("- light.sofa\n'sensor.temp_1', light.sofa www.example.com foo.light.bar")).toEqual(['light.sofa', 'sensor.temp_1'])
  })
  it('treats a paused TV as on', () => {
    expect(isActive('media_player.tv', 'paused')).toBe(true); expect(isActive('media_player.tv', 'off')).toBe(false)
  })
})
