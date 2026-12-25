import { load } from 'js-yaml'
import { describe, expect, it } from 'vitest'
import { isActive, parseEntities, toYaml } from './export/yaml'
import { baseHeight, CATALOG, clampItem, findSpot, halfExtents, hostOf, makeItem, moveItem, resizeItem, seatItem, sizeLimits, sizeOf, TEMPLATES, TYPES, WALL_NAMES, WALLS, wallShown, angleFor, hiddenItems, type Size } from './model'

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

describe('resizing', () => {
  const one = (item: ReturnType<typeof makeItem>, size: Size, grow?: Size) => resizeItem([item], item.id, size, room, grow)[0]
  it('keeps the far side in place when a side is pulled', () => {
    for (const rot of [0, 0.6, Math.PI / 2]) {
      const desk = makeItem('desk', { rot }), wide = one(desk, [1.8, 0.74, 0.68], [1, 0, 0])
      const left = (i: typeof desk) => [i.x - (Math.cos(rot) * sizeOf(i)[0]) / 2, i.z + (Math.sin(rot) * sizeOf(i)[0]) / 2]
      expect(sizeOf(wide)[0]).toBeCloseTo(1.8)
      left(wide).forEach((v, n) => expect(v).toBeCloseTo(left(desk)[n], 2))
    }
  })
  it('stops at the wall instead of pushing the item away', () => {
    const desk = makeItem('desk', { x: 1.5 }), wide = one(desk, [3, 0.74, 0.68], [1, 0, 0])
    expect(wide.x - sizeOf(wide)[0] / 2).toBeCloseTo(0.8, 2)
    expect(wide.x + sizeOf(wide)[0] / 2).toBeCloseTo(room.width / 2, 1)
  })
  it('keeps every item inside the room and its limits at extreme sizes', () => {
    for (const type of TYPES) for (const rot of [0, 0.7, Math.PI / 2]) for (const v of [0.001, 50]) {
      const item = one(makeItem(type, { rot }), [v, v, v]), { min, max } = sizeLimits(item, room)
      sizeOf(item).forEach((s, n) => { expect(s).toBeGreaterThanOrEqual(min[n] - 0.002); expect(s).toBeLessThanOrEqual(max[n] + 0.002) })
      expect(clampItem(item, room)).toEqual(item)
      if (CATALOG[type].mount !== 'wall') { const [ex, ez] = halfExtents(item); expect(ex).toBeLessThanOrEqual(room.width / 2 + 0.002); expect(ez).toBeLessThanOrEqual(room.depth / 2 + 0.002) }
    }
  })
  it('keeps a lamp standing on a table that shrinks, at its new height', () => {
    const desk = makeItem('desk'), lamp = makeItem('tableLamp', { x: 0.6, z: 0.2 })
    const items = resizeItem([desk, lamp], desk.id, [0.7, 0.5, 0.4], room)
    expect(hostOf(items[1], items)?.id).toBe(desk.id)
    expect(baseHeight(items[1], items, room)).toBeCloseTo(0.5)
  })
  it('gives a sofa the usual width for its seats, keeping depth, height and the room', () => {
    const sofa = makeItem('sofa', { x: 1.4, size: [3, 0.8, 1.1] })
    for (const [seats, width] of [[2, 1.6], [3, 2.1], [4, 2.7]] as const) {
      const next = seatItem([sofa], sofa.id, seats, room)[0]
      expect(sizeOf(next)).toEqual([width, 0.8, 1.1])
      expect(clampItem(next, room)).toEqual(next)
      expect(one(next, [width, 0.8, 0.92]).size).toBeUndefined()
    }
    const small = { ...room, width: 2.5, depth: 2.5 }
    expect(sizeOf(seatItem([sofa], sofa.id, 4, small)[0])[0]).toBeCloseTo(2.5)
  })
  it('keeps doors and radiators on the floor, and forgets a standard size', () => {
    const door = one(makeItem('door'), [0.92, 1.8, 0.08])
    expect(door.y - 0.9).toBeCloseTo(0)
    expect(one(door, CATALOG.door.size).size).toBeUndefined()
  })
})

describe('four walls', () => {
  it('always shows the two walls behind the room, and never the ones in front', () => {
    const shown = (a: number) => WALL_NAMES.filter((w) => wallShown(w, a))
    expect([42, 130, 225, 310].map(shown)).toEqual([['back', 'left'], ['left', 'front'], ['front', 'right'], ['back', 'right']])
    for (let a = -360; a <= 720; a++) for (const w of WALL_NAMES) expect(wallShown(w, angleFor(w, a))).toBe(true)
  })
  it('keeps items flush on their wall when they move or grow', () => {
    for (const wall of WALL_NAMES) {
      const { axis, side, along } = WALLS[wall], other = axis === 'x' ? 'z' : 'x', half = (axis === 'x' ? room.depth : room.width) / 2
      const w = clampItem(makeItem('window', { wall, y: 1.5 }), room), [width, height, depth] = sizeOf(w)
      expect(w[other]).toBeCloseTo(side * half)
      const wide = resizeItem([w], w.id, [width + 0.4, height, depth], room, [1, 0, 0])[0]
      expect(wide[axis] - w[axis]).toBeCloseTo(0.2 * along); expect(wide[other]).toBe(w[other])
      expect(Math.abs(moveItem([w], w.id, { [axis]: 99 }, room)[0][axis])).toBeLessThan((axis === 'x' ? room.width : room.depth) / 2)
    }
  })
  it('puts new wall items where they can be seen', () => {
    for (const azimuth of [42, 130, 225, 310]) {
      const r = { ...room, azimuth }, items = [findSpot(makeItem('window'), [], r)]
      items.push(findSpot(makeItem('radiator'), items, r)); items.push(findSpot(makeItem('picture'), items, r))
      expect(hiddenItems({ room: r, items })).toEqual([])
    }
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
