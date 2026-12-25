import { describe, expect, it } from 'vitest'
import { CATALOG, WALL_NAMES, clampItem, makeItem, resizeItem, seatItem, sizeLimits, sizeOf, TEMPLATES, TYPES, type Item } from './model'
import { cleanName, freeName, parseFile, toFile } from './presets'

const bare = (items: Item[]) => items.map(({ id: _, ...rest }) => rest)
const file = (items: unknown[], room: object = {}, extra: object = {}) => JSON.stringify({ app: 'room-designer', version: 1, presets: [{ name: 'A', room, items }], ...extra })

describe('presets', () => {
  it('come back from a file exactly as saved', () => {
    const { room } = TEMPLATES['Living room']()
    let items = TYPES.map((t, n) => clampItem(makeItem(t, { ...(CATALOG[t].mount === 'wall' ? { wall: WALL_NAMES[n % 4] } : {}), x: n / 9 - 1, z: 0.3, y: 1.2, rot: n * 0.4, entity: 'light.a', on: n % 2 > 0 }), room))
    items = seatItem(items, items[0].id, 4, room)
    for (const i of items) items = resizeItem(items, i.id, sizeOf(i).map((v, n) => v * [1.7, 0.8, 0.4][n]) as [number, number, number], room)
    const made = [{ name: 'Party 🎉', room, items }, ...Object.entries(TEMPLATES).map(([name, t]) => ({ name, ...t() }))]
    const { presets, skipped } = parseFile(toFile(made))
    expect(skipped).toBe(0)
    presets.forEach((p, n) => { expect(p.name).toBe(made[n].name); expect(p.room).toEqual(made[n].room); expect(bare(p.items)).toEqual(bare(made[n].items)) })
  })
  it('refuses other files with a clear message', () => {
    for (const text of ['', 'type: picture-elements', '[]', 'null', '{"presets":[]}']) expect(() => parseFile(text)).toThrow('isn’t a Room Designer preset')
    expect(() => parseFile('{"app":"room-designer","presets":[{"name":"x"}]}')).toThrow('no room')
    expect(() => parseFile(file([], {}, { version: 2 }))).toThrow('newer version')
  })
  it('repairs broken values and leaves out unknown furniture', () => {
    const { presets: [p], skipped } = parseFile(file([
      { type: 'hottub' }, { type: 'constructor' }, null,
      { type: 'sofa', x: 1e9, z: 'a', rot: null, color: 'url(x)', size: [99, -1, 'x'], seats: 7, entity: 5, id: 'same' },
      { type: 'window', wall: 'roof', size: [50, 50, 50], id: 'same' },
    ], { width: 999, depth: -3, wall: 'red', floor: 'lava', mood: 1 }))
    expect(skipped).toBe(3)
    expect(p.room).toMatchObject({ width: 8, depth: 2.5, wall: '#8fa79b', floor: 'oak', mood: 'dusk' })
    expect(p.items[0]).toMatchObject({ color: '#5f7d78', entity: '' }); expect(p.items[0].seats).toBeUndefined()
    expect(p.items[0].id).not.toBe(p.items[1].id)
    for (const i of p.items) {
      const { min, max } = sizeLimits(i, p.room)
      sizeOf(i).forEach((v, n) => { expect(v).toBeGreaterThanOrEqual(min[n] - 0.002); expect(v).toBeLessThanOrEqual(max[n] + 0.002) })
      expect(clampItem(i, p.room)).toEqual(i)
    }
  })
  it('names presets without clashes', () => {
    expect(cleanName('  Cosy \n evening ')).toBe('Cosy evening')
    expect(freeName('Cosy', ['cosy', 'Cosy 2'])).toBe('Cosy 3')
    expect(freeName('x'.repeat(60), ['x'.repeat(60)]).length).toBeLessThanOrEqual(60)
  })
})
