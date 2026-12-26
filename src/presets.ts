import { create } from 'zustand'
import { CATALOG, clampItem, LIMITS, makeItem, resizeItem, sizeLimits, standardSize, WALL_NAMES, wrapAngle, type Design, type FloorKind, type Item, type ItemType, type Mood, type Room, type Seats, type Size, VARIANTS } from './model'
import { isWeather, SKY_NAMES } from './weather'

const KEY = 'room-designer-presets-v1'
export const NAME_MAX = 60
/** Far above any real room, and small enough not to freeze the browser. */
const ITEMS_MAX = 300
export const FILE_MAX = 5_000_000

export interface Preset extends Design { name: string }

// --- reading untrusted data --------------------------------------------------

type Loose = Record<string, unknown>
const isObject = (v: unknown): v is Loose => typeof v === 'object' && v !== null && !Array.isArray(v)
const num = (v: unknown, fallback: number, lo = -100, hi = 100) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : fallback)
const colour = (v: unknown, fallback: string) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : fallback)
const oneOf = <T,>(v: unknown, options: readonly T[], fallback: T) => (options.includes(v as T) ? (v as T) : fallback)
export const cleanName = (v: unknown) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, NAME_MAX).trim() : '')

function readRoom(v: Loose): Room {
  return {
    name: cleanName(v.name) || 'Room',
    width: num(v.width, 5, LIMITS.min, LIMITS.max),
    depth: num(v.depth, 4.2, LIMITS.min, LIMITS.max),
    height: num(v.height, 2.6, 2, 4),
    wall: colour(v.wall, '#8fa79b'),
    floor: oneOf<FloorKind>(v.floor, ['oak', 'walnut', 'tile', 'carpet'], 'oak'),
    mood: oneOf<Mood>(v.mood, ['day', 'dusk', 'night'], 'dusk'),
    azimuth: wrapAngle(num(v.azimuth, 42, -360, 360)),
    elevation: num(v.elevation, 32, 15, 65),
    ...(typeof v.weather === 'string' && isWeather(v.weather) ? { weather: v.weather } : {}),
    ...(SKY_NAMES.includes(v.sky as never) ? { sky: v.sky as Room['sky'] } : {}),
  }
}

function readItem(v: unknown, room: Room): Item | undefined {
  if (!isObject(v) || typeof v.type !== 'string' || !Object.hasOwn(CATALOG, v.type)) return
  const type = v.type as ItemType, def = CATALOG[type], base = makeItem(type)
  const item: Item = {
    ...base,
    x: num(v.x, 0), y: num(v.y, base.y), z: num(v.z, 0), rot: num(v.rot, 0),
    color: colour(v.color, base.color),
    entity: typeof v.entity === 'string' ? v.entity.trim().slice(0, 255) : '',
    on: v.on === true,
  }
  if (def.emits) item.glow = colour(v.glow, base.glow!)
  if (def.mount === 'wall') item.wall = oneOf(v.wall, WALL_NAMES, 'back')
  if (type === 'sofa' && [2, 3, 4].includes(v.seats as number)) item.seats = v.seats as Seats
  if (typeof v.variant === 'string' && Object.hasOwn(VARIANTS[type]?.options ?? {}, v.variant)) item.variant = v.variant
  if (Array.isArray(v.size) && v.size.length === 3) {
    const size = standardSize(item).map((n, axis) => num((v.size as unknown[])[axis], n, 0.001)) as Size
    const sized = { ...item, size }, { min, max } = sizeLimits(sized, room)
    if (size.every((n, axis) => n >= min[axis] - 0.002 && n <= max[axis] + 0.002)) return clampItem(sized, room)
    return resizeItem([item], item.id, size, room)[0]
  }
  return clampItem(item, room)
}

/** Checks one preset. Anything missing or odd becomes a sensible default; unknown furniture is left out. */
function readPreset(v: unknown): { preset: Preset; skipped: number } | undefined {
  if (!isObject(v) || !isObject(v.room) || !Array.isArray(v.items)) return
  const room = readRoom(v.room)
  const items = v.items.slice(0, ITEMS_MAX).flatMap((i) => readItem(i, room) ?? [])
  return { preset: { name: cleanName(v.name) || room.name, room, items }, skipped: v.items.length - items.length }
}

/** Reads a preset file. Throws a message that can be shown as it is. */
export function parseFile(text: string): { presets: Preset[]; skipped: number } {
  let data: unknown
  try { data = JSON.parse(text.replace(/^\uFEFF/, '')) } catch { throw new Error('This isn’t a Room Designer preset file.') }
  if (!isObject(data) || data.app !== 'room-designer' || !Array.isArray(data.presets)) throw new Error('This isn’t a Room Designer preset file.')
  if (typeof data.version === 'number' && data.version > 1) throw new Error('This file comes from a newer version of Room Designer.')
  const read = data.presets.flatMap((p) => readPreset(p) ?? [])
  if (!read.length) throw new Error('There is no room in this file.')
  return { presets: read.map((r) => r.preset), skipped: read.reduce((n, r) => n + r.skipped, 0) }
}

export const toFile = (presets: Preset[], indent = 2) =>
  JSON.stringify({ app: 'room-designer', version: 1, presets: presets.map(({ name, room, items }) => ({ name, room, items })) }, null, indent)

// --- saved presets -------------------------------------------------------------

export const sameName = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()

/** "Cosy", then "Cosy 2", "Cosy 3" and so on. */
export function freeName(name: string, taken: string[]) {
  let next = name
  for (let n = 2; taken.some((t) => sameName(t, next)); n++) next = `${name.slice(0, NAME_MAX - 5).trim()} ${n}`
  return next
}

function stored(): Preset[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(saved) ? saved.flatMap((p) => readPreset(p)?.preset ?? []) : []
  } catch { return [] }
}

interface State {
  presets: Preset[]
  /** Saves under this name, replacing a preset that already has it. */
  save(name: string, design: Design): void
  /** Adds presets without replacing any, and returns the names they got. */
  addAll(presets: Preset[]): string[]
  remove(name: string): void
}

export const usePresets = create<State>((set) => {
  /** Starts from what is stored now, so another open tab's presets are never lost. */
  const change = (edit: (now: Preset[]) => Preset[]) => {
    const presets = edit(stored())
    try { localStorage.setItem(KEY, JSON.stringify(presets)) } catch { throw new Error('The browser couldn’t save this. Its storage is full or blocked.') }
    set({ presets })
  }
  return {
    presets: stored(),
    save: (name, { room, items }) => change((now) => {
      const next = { name, room, items }, at = now.findIndex((p) => sameName(p.name, name))
      return at < 0 ? [...now, next] : now.with(at, next)
    }),
    addAll: (presets) => {
      const names: string[] = []
      change((now) => {
        const all = [...now]
        for (const p of presets) { const name = freeName(p.name, all.map((a) => a.name)); names.push(name); all.push({ ...p, name }) }
        return all
      })
      return names
    },
    remove: (name) => change((now) => now.filter((p) => p.name !== name)),
  }
})

if (typeof window !== 'undefined') window.addEventListener('storage', (e) => { if (e.key === KEY || e.key === null) usePresets.setState({ presets: stored() }) })
