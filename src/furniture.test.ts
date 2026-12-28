import { describe, expect, it } from 'vitest'
import { baseHeight, CATALOG, clampItem, findSpot, hostOf, makeItem, moveItem, resizeItem, restyleItem, sizeOf, surfaceOf, TEMPLATES, VARIANTS, type ItemType } from './model'
import { suggest } from './ha/match'
import { parseFile, toFile } from './presets'

const { room } = TEMPLATES['Living room']()

describe('ready-made sizes', () => {
  it('start with the catalogue size, and each can be picked and kept inside the room', () => {
    for (const [type, { options }] of Object.entries(VARIANTS)) {
      const item = clampItem(makeItem(type as ItemType, { x: 2.2, z: 1.9 }), room)
      expect(sizeOf(item)).toEqual(CATALOG[type as ItemType].size)
      for (const [key, { size }] of Object.entries(options)) {
        const next = restyleItem([item], item.id, key, room)[0]
        expect(sizeOf(next)).toEqual(size); expect(next.size).toBeUndefined()
        expect(clampItem(next, room)).toEqual(next)
      }
      expect(restyleItem([item], item.id, 'toString', room)[0]).toBe(item)
    }
  })
  it('are kept in presets, and unknown ones are dropped', () => {
    const items = [makeItem('cubeShelf', { variant: '4x2' }), makeItem('pegboard', { variant: 'constructor' }), makeItem('sofa', { variant: 'small' })].map((i) => clampItem(i, room))
    expect(parseFile(toFile([{ name: 'A', room, items }])).presets[0].items.map((i) => i.variant)).toEqual(['4x2', undefined, undefined])
  })
})

describe('plants on tables', () => {
  const table = makeItem('nightstand', { x: 1, z: 0.5 })
  it('stand on a side table, and come along when it moves or is resized', () => {
    const plant = makeItem('plant', { x: 1, z: 0.5 }), items = [table, plant]
    expect(baseHeight(plant, items, room)).toBeCloseTo(0.52)
    const moved = moveItem(items, table.id, { x: -1 }, room)
    expect(moved[1].x).toBeCloseTo(-1); expect(hostOf(moved[1], moved)?.id).toBe(table.id)
    expect(baseHeight(plant, resizeItem(items, table.id, [0.48, 0.7, 0.42], room), room)).toBeCloseTo(0.7)
  })
  it('share a plain table with a lamp, and both come along', () => {
    const plain = makeItem('table'), items = [plain, makeItem('plant', { x: -0.4, variant: 'small' }), makeItem('tableLamp', { x: 0.4 })]
    const moved = moveItem(items, plain.id, { x: 1, rot: Math.PI / 2 }, room)
    for (const i of moved.slice(1)) { expect(hostOf(i, moved)?.id).toBe(plain.id); expect(baseHeight(i, moved, room)).toBeCloseTo(0.74) }
  })
  it('stay on the floor beside a table, and on a rug', () => {
    const plant = makeItem('plant', { x: 1.5, z: 0.5 })
    expect(baseHeight(plant, [table, plant, makeItem('rug', { x: 1.5, z: 0.5 })], room)).toBe(0)
  })
  it('leave sofas and chairs on the floor', () => {
    for (const type of ['sofa', 'chair', 'cubeShelf'] as const) expect(hostOf(makeItem(type, { x: 1, z: 0.5 }), [table])).toBeUndefined()
  })
})

it('puts a new lamp on the lowest free table, clear of the monitor', () => {
  const shelf = makeItem('cubeShelf', { x: -2 }), desk = makeItem('desk', { rot: Math.PI / 2 }), items = [shelf, desk]
  const lamp = findSpot(makeItem('tableLamp'), items, room)
  expect(hostOf(lamp, items)?.id).toBe(desk.id)
  expect(Math.hypot(lamp.x - desk.x, lamp.z - desk.z)).toBeGreaterThan(0.45)
  expect(surfaceOf(shelf)).toBeCloseTo(1.47)
})

describe('3D printer', () => {
  it('goes on a workbench first, faces the same way, and turns with it', () => {
    const items = [makeItem('nightstand', { x: 2 }), makeItem('table', { x: 1.5 }), makeItem('workbench', { x: -1, rot: Math.PI / 2 })]
    const printer = findSpot(makeItem('printer'), items, room)
    expect(hostOf(printer, items)?.type).toBe('workbench'); expect(printer.rot).toBeCloseTo(Math.PI / 2)
    const all = moveItem([...items, printer], items[2].id, { rot: Math.PI }, room)
    expect(all[3].rot).toBeCloseTo(Math.PI); expect(hostOf(all[3], all)?.type).toBe('workbench')
  })
  it('stays on the floor when there is only a side table', () => {
    const items = [makeItem('nightstand')]
    expect(hostOf(findSpot(makeItem('printer'), items, room), items)).toBeUndefined()
  })
  it('is matched to its own light, never to a room lamp', () => {
    const printer = makeItem('printer'), pick = (...ids: string[]) => suggest([printer], ids.map((id) => ({ id, name: id })), 'Den').get(printer.id)
    expect(pick('light.x2d_chamber_light', 'light.den_ceiling')).toBe('light.x2d_chamber_light')
    expect(pick('light.den_ceiling')).toBeUndefined()
  })
})
