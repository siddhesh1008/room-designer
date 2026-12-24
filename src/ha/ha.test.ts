import { describe, expect, it } from 'vitest'
import { toConfig } from '../export/yaml'
import { makeItem } from '../model'
import { dashboardPath, isOurs, normalizeUrl, publishTo } from './client'
import { suggest } from './match'

const config = toConfig({ base: 'data:image/webp;base64,AA', layers: [], markers: [], aspect: 1.8 }, 'dashboard', 'Den')
const missing = { code: 'config_not_found' }

/** Behaves like Home Assistant's dashboard commands. */
function server(boards: Record<string, any>, failSave = false) {
  const calls: string[] = []
  const send = async (m: any): Promise<any> => {
    calls.push(m.type)
    if (m.type === 'lovelace/dashboards/list') return Object.keys(boards).map((p) => ({ id: p, url_path: p, title: p, mode: boards[p]?.yaml ? 'yaml' : 'storage' }))
    if (m.type === 'lovelace/config') { if (!boards[m.url_path]) throw missing; return boards[m.url_path] }
    if (m.type === 'lovelace/dashboards/create') { boards[m.url_path] = null; return { id: m.url_path } }
    if (m.type === 'lovelace/dashboards/delete') { delete boards[m.dashboard_id]; return null }
    if (failSave) throw new Error('too big')
    boards[m.url_path] = m.config
  }
  return { send, calls, boards }
}

describe('address', () => {
  it('completes what people type', () => {
    expect(normalizeUrl('homeassistant.local')).toBe('http://homeassistant.local:8123')
    expect(normalizeUrl(' 192.168.1.5:8123/lovelace/0 ')).toBe('http://192.168.1.5:8123')
    expect(normalizeUrl('abc.ui.nabu.casa')).toBe('https://abc.ui.nabu.casa')
    expect(normalizeUrl('http://ha.example.com')).toBe('http://ha.example.com')
  })
  it('refuses empty, broken and password-carrying addresses', () => {
    for (const bad of ['', 'http://', 'ftp://x.local', 'http://me:pw@ha.local']) expect(() => normalizeUrl(bad)).toThrow()
  })
})

describe('publishing', () => {
  it('creates a dashboard, then updates the same one', async () => {
    const s = server({})
    expect(await publishTo(s.send, 'Den', config)).toEqual({ path: 'room-den', updated: false })
    expect(await publishTo(s.send, 'Den', config)).toEqual({ path: 'room-den', updated: true })
    expect(s.calls.filter((c) => c.endsWith('create'))).toHaveLength(1)
  })
  it('never touches a dashboard it did not write', async () => {
    const mine = { views: [{ cards: [{ type: 'entities' }] }] }
    const s = server({ 'room-den': mine, 'room-den-2': null, 'room-den-3': { yaml: true } })
    expect((await publishTo(s.send, 'Den', config)).path).toBe('room-den-4')
    expect(s.boards['room-den']).toBe(mine)
    expect(s.boards['room-den-2']).toBeNull()
  })
  it('leaves nothing behind when saving fails', async () => {
    const s = server({}, true)
    await expect(publishTo(s.send, 'Den', config)).rejects.toThrow('too big')
    expect(s.boards).toEqual({})
  })
  it('recognises its own dashboards only', () => {
    expect(isOurs(config)).toBe(true)
    expect(isOurs({ views: [...(config as any).views, {}] })).toBe(false)
    expect(isOurs({ strategy: { type: 'original-states' } })).toBe(false)
  })
  it('always makes a path Home Assistant accepts', () => {
    expect(dashboardPath('Zoë’s Room!')).toBe('room-zoe-s-room')
    expect(dashboardPath('寝室')).toBe('room-designer')
  })
})

describe('suggestions', () => {
  const lamp = makeItem('floorLamp'), tv = makeItem('tv')
  it('prefers this room, and does not guess between other rooms', () => {
    const all = [{ id: 'light.a', name: 'Bedroom floor lamp' }, { id: 'light.b', name: 'Living room floor lamp' }]
    expect(suggest([lamp], all, 'Living room').get(lamp.id)).toBe('light.b')
    expect(suggest([lamp], all, 'Den').size).toBe(0)
    expect(suggest([lamp], [all[0]], 'Den').get(lamp.id)).toBe('light.a')
  })
  it('gives every radiator in a room the zone of that room', () => {
    const a = makeItem('radiator'), b = makeItem('radiator')
    const all = [{ id: 'climate.bath', name: 'Bath' }, { id: 'climate.den', name: 'Den' }, { id: 'switch.den', name: 'Den' }]
    expect([...suggest([a, b], all, 'Den').values()]).toEqual(['climate.den', 'climate.den'])
    expect(suggest([a], all, 'Attic').size).toBe(0)
  })
  it('matches the kind of device, once each, and keeps existing choices', () => {
    const all = [{ id: 'light.tv', name: 'TV backlight' }, { id: 'media_player.tv', name: 'TV' }]
    expect(suggest([tv], all, 'Den').get(tv.id)).toBe('media_player.tv')
    expect(suggest([tv, makeItem('tv')], all, 'Den').size).toBe(1)
    expect(suggest([{ ...tv, entity: 'switch.x' }], all, 'Den').size).toBe(0)
  })
})
