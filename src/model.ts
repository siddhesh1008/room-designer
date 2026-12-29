import type { Sky } from './weather'

/** Plain data and geometry rules. Units are metres; no rendering code in here. */

export type Mount = 'floor' | 'top' | 'wall' | 'ceiling'
export type Mood = 'day' | 'dusk' | 'night'
export type FloorKind = 'oak' | 'walnut' | 'tile' | 'carpet'
export type ItemType =
  | 'sofa' | 'armchair' | 'bed' | 'coffeeTable' | 'nightstand' | 'desk' | 'chair' | 'diningTable'
  | 'gamingChair' | 'printer' | 'table' | 'workbench' | 'bookshelf' | 'cubeShelf' | 'pegboard' | 'wardrobe' | 'tv' | 'rug' | 'plant'
  | 'window' | 'door' | 'picture' | 'radiator'
  | 'floorLamp' | 'tableLamp' | 'pendant' | 'wallLight' | 'sensor'

export type Seats = 2 | 3 | 4
export type Wall = 'back' | 'left' | 'front' | 'right'

/** width, height, depth in metres */
export type Size = [number, number, number]

export interface Item {
  id: string
  type: ItemType
  x: number
  y: number
  z: number
  /** Radians around the vertical axis. Ignored for wall items. */
  rot: number
  wall?: Wall
  /** Only set when it differs from the standard size. */
  size?: Size
  /** Sofas only: how many people it is for. Three when not set. */
  seats?: Seats
  /** One of the ready-made sizes in VARIANTS. The standard one when not set. */
  variant?: string
  color: string
  glow?: string
  entity: string
  /** Preview state only. */
  on: boolean
}

export interface Room {
  name: string
  width: number
  depth: number
  height: number
  wall: string
  floor: FloorKind
  mood: Mood
  /** Camera angles in degrees; the export uses the same view as the editor. */
  azimuth: number
  elevation: number
  /** Home Assistant weather entity whose conditions show in the windows of a finished card. */
  weather?: string
  /** Weather to try out in the preview. Without it, windows show the live weather or match the time of day. */
  sky?: Sky
}

export interface Design { room: Room; items: Item[] }

export interface Def {
  name: string
  group: 'Seating & beds' | 'Tables & storage' | 'Decor' | 'Lights' | 'Walls & devices'
  mount: Mount
  size: Size
  color: string
  /** Small items can stand on top. `free` is a clear spot there, as x and z from the middle. */
  surface?: true
  free?: [number, number]
  /** Where a new one goes if there is room, best first. Otherwise it goes on the floor. */
  prefers?: ItemType[]
  /** May stand on a table as well as on the floor. */
  stands?: true
  /** Gives off light when its entity is on. */
  emits?: boolean
  /** Its glow means "heating now" rather than a light being on. */
  heat?: boolean
  icon?: string
  /** Default centre height for wall items. */
  hang?: number
  /** Stays at its default height on the wall (doors, radiators). */
  grounded?: boolean
  /** Marker height above the item's origin. */
  anchor: number
  domains: string[]
}

const LIGHT = ['light', 'switch', 'input_boolean']
const ANY = ['binary_sensor', 'sensor', 'switch', 'light', 'cover']

export const CATALOG: Record<ItemType, Def> = {
  sofa: { name: 'Sofa', group: 'Seating & beds', mount: 'floor', size: [2.1, 0.8, 0.92], color: '#5f7d78', anchor: 0.6, domains: ANY },
  armchair: { name: 'Armchair', group: 'Seating & beds', mount: 'floor', size: [0.88, 0.82, 0.86], color: '#c46f4b', anchor: 0.6, domains: ANY },
  bed: { name: 'Bed', group: 'Seating & beds', mount: 'floor', size: [1.7, 1.05, 2.1], color: '#7d8fb3', anchor: 0.6, domains: ANY },
  chair: { name: 'Chair', group: 'Seating & beds', mount: 'floor', size: [0.48, 0.86, 0.5], color: '#d8a24a', anchor: 0.5, domains: ANY },
  gamingChair: { name: 'Gaming chair', group: 'Seating & beds', mount: 'floor', size: [0.68, 1.3, 0.68], color: '#c5452f', anchor: 0.7, domains: ANY },
  coffeeTable: { name: 'Coffee table', group: 'Tables & storage', mount: 'floor', size: [1.1, 0.4, 0.6], color: '#a8754a', surface: true, anchor: 0.45, domains: ANY },
  nightstand: { name: 'Side table', group: 'Tables & storage', mount: 'floor', size: [0.48, 0.52, 0.42], color: '#b98656', surface: true, anchor: 0.4, domains: ANY },
  desk: { name: 'Desk', group: 'Tables & storage', mount: 'floor', size: [1.4, 0.74, 0.68], color: '#b98656', surface: true, free: [0.48, -0.05], anchor: 0.8, domains: ANY },
  diningTable: { name: 'Dining table', group: 'Tables & storage', mount: 'floor', size: [1.6, 0.75, 0.9], color: '#94623c', surface: true, anchor: 0.8, domains: ANY },
  table: { name: 'Plain table', group: 'Tables & storage', mount: 'floor', size: [1.2, 0.74, 0.7], color: '#d9c7a8', surface: true, anchor: 0.78, domains: ANY },
  workbench: { name: 'Workbench', group: 'Tables & storage', mount: 'floor', size: [1.6, 0.9, 0.7], color: '#c2935e', surface: true, free: [0.55, -0.1], anchor: 0.95, domains: ANY },
  bookshelf: { name: 'Bookshelf', group: 'Tables & storage', mount: 'floor', size: [0.9, 1.85, 0.32], color: '#9c6b43', anchor: 1.1, domains: ANY },
  cubeShelf: { name: 'Cube shelf', group: 'Tables & storage', mount: 'floor', size: [0.77, 1.47, 0.39], color: '#f1efe9', surface: true, anchor: 0.75, domains: ANY },
  pegboard: { name: 'Pegboard', group: 'Tables & storage', mount: 'wall', size: [0.56, 0.56, 0.1], color: '#f4f3ef', hang: 1.45, anchor: 0, domains: ANY },
  wardrobe: { name: 'Wardrobe', group: 'Tables & storage', mount: 'floor', size: [1.3, 2.05, 0.6], color: '#e3e1da', anchor: 1.1, domains: ANY },
  printer: { name: '3D printer', group: 'Tables & storage', mount: 'top', prefers: ['workbench', 'table', 'desk'], size: [0.392, 0.704, 0.406], color: '#7d8187', emits: true, icon: 'mdi:printer-3d-nozzle', anchor: 0.26, domains: ['light', 'switch', 'sensor'] },
  tv: { name: 'TV unit', group: 'Tables & storage', mount: 'floor', size: [1.7, 1.25, 0.42], color: '#8b5e3c', emits: true, icon: 'mdi:television', anchor: 0.85, domains: ['media_player', 'switch'] },
  rug: { name: 'Rug', group: 'Decor', mount: 'floor', size: [2.4, 0.02, 1.6], color: '#d9c7a8', anchor: 0.02, domains: ANY },
  plant: { name: 'Plant', group: 'Decor', mount: 'floor', size: [0.55, 1.25, 0.55], color: '#4d7f4f', stands: true, anchor: 0.7, domains: ANY },
  picture: { name: 'Picture', group: 'Decor', mount: 'wall', size: [0.8, 0.6, 0.05], color: '#d9694f', hang: 1.6, anchor: 0, domains: ANY },
  floorLamp: { name: 'Floor lamp', group: 'Lights', mount: 'floor', size: [0.42, 1.6, 0.42], color: '#efe3cd', emits: true, icon: 'mdi:floor-lamp', anchor: 1.42, domains: LIGHT },
  tableLamp: { name: 'Table lamp', group: 'Lights', mount: 'top', size: [0.28, 0.44, 0.28], color: '#efe3cd', emits: true, icon: 'mdi:lamp', anchor: 0.32, domains: LIGHT },
  pendant: { name: 'Pendant light', group: 'Lights', mount: 'ceiling', size: [0.46, 0.9, 0.46], color: '#2f4a4a', emits: true, icon: 'mdi:ceiling-light', anchor: -0.78, domains: LIGHT },
  wallLight: { name: 'Wall light', group: 'Lights', mount: 'wall', size: [0.2, 0.32, 0.18], color: '#efe3cd', emits: true, icon: 'mdi:wall-sconce', hang: 1.75, anchor: 0, domains: LIGHT },
  window: { name: 'Window', group: 'Walls & devices', mount: 'wall', size: [1.4, 1.2, 0.1], color: '#f2efe8', hang: 1.5, anchor: 0, domains: ['binary_sensor', 'cover'] },
  door: { name: 'Door', group: 'Walls & devices', mount: 'wall', size: [0.92, 2.06, 0.08], color: '#f2efe8', hang: 1.03, grounded: true, anchor: 0, domains: ['binary_sensor', 'lock', 'cover'] },
  radiator: { name: 'Radiator', group: 'Walls & devices', mount: 'wall', size: [1.12, 0.6, 0.13], color: '#f4f3ee', emits: true, heat: true, icon: 'mdi:radiator', hang: 0.46, grounded: true, anchor: 0, domains: ['climate', 'switch'] },
  sensor: { name: 'Sensor', group: 'Walls & devices', mount: 'wall', size: [0.13, 0.13, 0.04], color: '#f7f7f5', hang: 1.45, anchor: 0, domains: ['sensor', 'binary_sensor', 'climate'] },
}

/** Ready-made sizes to pick from. An item without a choice has the standard one. */
export const VARIANTS: Partial<Record<ItemType, { label: string; hint?: string; standard: string; options: Record<string, { name: string; size: Size }> }>> = {
  cubeShelf: {
    standard: '2x4', label: 'Cubes, wide × high', hint: 'The same sizes as IKEA KALLAX.',
    options: { '2x2': { name: '2 × 2', size: [0.77, 0.77, 0.39] }, '2x4': { name: '2 × 4', size: [0.77, 1.47, 0.39] }, '4x2': { name: '4 × 2', size: [1.47, 0.77, 0.39] }, '4x4': { name: '4 × 4', size: [1.47, 1.47, 0.39] } },
  },
  pegboard: {
    standard: '56', label: 'Board width', hint: 'The same sizes as IKEA SKÅDIS.',
    options: { '56': { name: '56 cm', size: [0.56, 0.56, 0.1] }, '36': { name: '36 cm', size: [0.36, 0.56, 0.1] }, '76': { name: '76 cm', size: [0.76, 0.56, 0.1] } },
  },
  printer: {
    standard: 'ams', label: 'Printer', hint: 'Modelled on the Bambu Lab X2D, at its real size.',
    options: { ams: { name: 'With AMS', size: [0.392, 0.704, 0.406] }, solo: { name: 'Without', size: [0.392, 0.478, 0.406] } },
  },
  plant: {
    standard: 'tall', label: 'Plant', hint: 'Drag it onto a table and it becomes a small pot plant.',
    options: { tall: { name: 'Tall', size: [0.55, 1.25, 0.55] }, small: { name: 'Small', size: [0.3, 0.6, 0.3] } },
  },
}
export const variantOf = ({ type, variant }: Pick<Item, 'type' | 'variant'>) => {
  const choice = VARIANTS[type]
  return choice && (variant && Object.hasOwn(choice.options, variant) ? variant : choice.standard)
}

export const TYPES = Object.keys(CATALOG) as ItemType[]
export const WARM = '#ffc58a'
export const HEAT = '#ff7a3c'
export const LIMITS = { min: 2.5, max: 8 }

const clamp = (v: number, lo: number, hi: number) => (lo > hi ? (lo + hi) / 2 : Math.min(hi, Math.max(lo, v)))
const round = (v: number) => Math.round(v * 1000) / 1000

let counter = 0
export const newId = () => `i${Date.now().toString(36)}${(counter++).toString(36)}`

export function makeItem(type: ItemType, patch: Partial<Item> = {}): Item {
  const def = CATALOG[type]
  return {
    id: newId(), type, x: 0, y: def.hang ?? 0, z: 0, rot: 0, color: def.color, entity: '', on: false,
    ...(def.emits ? { glow: def.heat ? HEAT : type === 'tv' ? '#8fb8ff' : WARM } : {}),
    ...(def.mount === 'wall' ? { wall: 'back' as const } : {}),
    ...patch,
  }
}

/** `axis` runs along the wall, `side` is where it stands on the other axis, `along` is which way its items' right side points. */
export const WALLS: Record<Wall, { axis: 'x' | 'z'; side: 1 | -1; along: 1 | -1; spin: number }> = {
  back: { axis: 'x', side: -1, along: 1, spin: 0 },
  left: { axis: 'z', side: -1, along: -1, spin: Math.PI / 2 },
  front: { axis: 'x', side: 1, along: -1, spin: Math.PI },
  right: { axis: 'z', side: 1, along: 1, spin: -Math.PI / 2 },
}
export const WALL_NAMES = Object.keys(WALLS) as Wall[]
export const wrapAngle = (deg: number) => ((deg % 360) + 360) % 360

/** A wall is shown unless it stands between the viewer and the room. */
export function wallShown(wall: Wall, azimuth: number): boolean {
  const { axis, side } = WALLS[wall], a = (azimuth * Math.PI) / 180
  return side * (axis === 'x' ? Math.cos(a) : Math.sin(a)) < 1e-6
}

/** Wall items that can't be seen from the current viewing angle. */
export const hiddenItems = ({ room, items }: Design) => items.filter((i) => i.wall && !wallShown(i.wall, room.azimuth))

/** The smallest quarter turn that brings a wall into view. */
export const angleFor = (wall: Wall, azimuth: number) => azimuth + [0, 90, -90, 180].find((t) => wallShown(wall, azimuth + t))!

type Sized = Pick<Item, 'type' | 'size' | 'seats' | 'variant'>
const SOFA_WIDTH: Record<Seats, number> = { 2: 1.6, 3: 2.1, 4: 2.7 }

/** The size an item has before anyone resizes it. */
export function standardSize({ type, seats, variant }: Sized): Size {
  const { size } = CATALOG[type], picked = variantOf({ type, variant })
  if (picked) return VARIANTS[type]!.options[picked].size
  return type === 'sofa' && seats ? [SOFA_WIDTH[seats], size[1], size[2]] : size
}
export const sizeOf = (item: Sized): Size => item.size ?? standardSize(item)
/** How much an item is stretched along each of its own axes. */
export const stretchOf = (item: Sized) => {
  const standard = standardSize(item)
  return sizeOf(item).map((v, n) => v / standard[n]) as Size
}

/** Smallest and largest size an item may have in this room, given its other dimensions. */
export function sizeLimits(item: Item, room: Room): { min: Size; max: Size } {
  const { mount, grounded, hang } = CATALOG[item.type], size = standardSize(item), [w, , d] = sizeOf(item)
  const max = size.map((v) => v * 3) as Size
  if (mount === 'wall') {
    max[0] = Math.min(max[0], WALLS[item.wall ?? 'back'].axis === 'z' ? room.depth : room.width)
    max[1] = Math.min(max[1], grounded ? (room.height - 0.02) / (hang! / size[1] + 0.5) : room.height - 0.1)
  } else {
    const c = Math.abs(Math.cos(item.rot)), s = Math.abs(Math.sin(item.rot))
    const fit = (own: number, other: number) => (own < 0.01 ? Infinity : other / own)
    max[0] = Math.min(max[0], fit(c, room.width - s * d), fit(s, room.depth - c * d))
    max[2] = Math.min(max[2], fit(s, room.width - c * w), fit(c, room.depth - s * w))
    max[1] = Math.min(max[1], room.height - 0.05)
  }
  const min = size.map((v, n) => Math.min(v * 0.3, max[n])) as Size
  return { min, max }
}

/** Half extents of the item's footprint along the room axes. */
export function halfExtents(item: Item): [number, number] {
  const [w, , d] = sizeOf(item)
  const c = Math.abs(Math.cos(item.rot)), s = Math.abs(Math.sin(item.rot))
  return [(w * c + d * s) / 2, (w * s + d * c) / 2]
}

/** Keeps an item inside the room, or flush on its wall. */
export function clampItem(item: Item, room: Room): Item {
  const def = CATALOG[item.type]
  const hw = room.width / 2, hd = room.depth / 2
  if (def.mount === 'wall') {
    const [w, h] = sizeOf(item)
    // Scaling the default height keeps doors and radiator pipes on the floor.
    const y = def.grounded ? def.hang! * stretchOf(item)[1] : clamp(item.y, h / 2 + 0.05, room.height - h / 2 - 0.05)
    const { axis, side } = WALLS[item.wall ?? 'back']
    return axis === 'z'
      ? { ...item, x: side * hw, y: round(y), z: round(clamp(item.z, -hd + w / 2, hd - w / 2)) }
      : { ...item, z: side * hd, y: round(y), x: round(clamp(item.x, -hw + w / 2, hw - w / 2)) }
  }
  const [ex, ez] = halfExtents(item)
  return { ...item, y: 0, x: round(clamp(item.x, -hw + ex, hw - ex)), z: round(clamp(item.z, -hd + ez, hd - ez)) }
}

/** Height of the top that small items can stand on, or 0. */
export const surfaceOf = (item: Item) => (CATALOG[item.type].surface ? sizeOf(item)[1] : 0)
/** Whether an item may stand on a table. */
export const canStand = ({ type }: Pick<Item, 'type'>) => CATALOG[type].mount === 'top' || !!CATALOG[type].stands

/** The table (if any) that a small item is standing on. */
export function hostOf(item: Item, items: Item[]): Item | undefined {
  if (!canStand(item)) return
  let best: Item | undefined
  for (const host of items) {
    const surface = surfaceOf(host), size = sizeOf(host)
    if (!surface) continue
    const dx = item.x - host.x, dz = item.z - host.z
    const c = Math.cos(host.rot), s = Math.sin(host.rot)
    const lx = dx * c - dz * s, lz = dx * s + dz * c
    if (Math.abs(lx) <= size[0] / 2 && Math.abs(lz) <= size[2] / 2 && surface > (best ? surfaceOf(best) : 0)) best = host
  }
  return best
}

/** Height of the item's origin above the floor. */
export function baseHeight(item: Item, items: Item[], room: Room): number {
  const { mount } = CATALOG[item.type]
  if (mount === 'wall') return item.y
  if (mount === 'ceiling') return room.height
  const host = hostOf(item, items)
  return host ? surfaceOf(host) : 0
}

/** Moves or turns an item. Anything standing on it comes along. */
export function moveItem(items: Item[], id: string, patch: Partial<Item>, room: Room): Item[] {
  const old = items.find((i) => i.id === id)
  if (!old) return items
  const next = clampItem({ ...old, ...patch }, room)
  const turn = next.rot - old.rot, c = Math.cos(turn), s = Math.sin(turn)
  return items.map((i) => {
    if (i.id === id) return next
    if (hostOf(i, items)?.id !== id) return i
    const dx = i.x - old.x, dz = i.z - old.z
    return clampItem({ ...i, rot: i.rot + turn, x: next.x + dx * c + dz * s, z: next.z - dx * s + dz * c }, room)
  })
}

/**
 * Changes an item's size. `grow` says which way it grows along its own width, height and depth
 * (1 or -1 keeps the opposite side in place, 0 grows evenly). Anything standing on it comes along.
 */
export function resizeItem(items: Item[], id: string, size: Size, room: Room, grow: Size = [0, 0, 0]): Item[] {
  const old = items.find((i) => i.id === id)
  if (!old) return items
  const before = sizeOf(old), c = Math.cos(old.rot), s = Math.sin(old.rot)
  let target = before
  // One dimension at a time, because how wide it may be depends on how deep it is.
  size.forEach((v, n) => {
    const { min, max } = sizeLimits({ ...old, size: target }, room)
    target = target.map((t, m) => (m === n ? round(clamp(v, min[n], max[n])) : t)) as Size
  })
  const at = (t: number): Item => {
    const next = before.map((v, n) => round(v + (target[n] - v) * t)) as Size
    const [dw, dh, dd] = next.map((v, n) => ((v - before[n]) / 2) * grow[n])
    const item = { ...old, size: next }
    if (!old.wall) return { ...item, x: old.x + dw * c + dd * s, z: old.z - dw * s + dd * c }
    const { axis, along } = WALLS[old.wall]
    return { ...item, y: old.y + dh, [axis]: old[axis] + dw * along }
  }
  const grounded = CATALOG[old.type].grounded
  const fits = (i: Item) => { const k = clampItem(i, room); return Math.abs(k.x - i.x) + Math.abs(k.z - i.z) + (old.wall && !grounded ? Math.abs(k.y - i.y) : 0) < 0.003 }
  let t = 1
  // A side that is pulled stops at the wall instead of pushing the item the other way.
  if (grow.some(Boolean) && fits(old) && !fits(at(1))) {
    let low = 0, high = 1
    for (let n = 0; n < 12; n++) { t = (low + high) / 2; if (fits(at(t))) low = t; else high = t }
    t = low
  }
  const { size: made, ...rest } = clampItem(at(t), room)
  const natural = standardSize(old)
  const next: Item = made!.every((v, n) => Math.abs(v - natural[n]) < 0.0005) ? rest : { ...rest, size: made }
  const now = sizeOf(next)
  return items.map((i) => {
    if (i.id === id) return next
    if (hostOf(i, items)?.id !== id) return i
    const dx = i.x - old.x, dz = i.z - old.z
    const lx = (dx * c - dz * s) * (now[0] / before[0]), lz = (dx * s + dz * c) * (now[2] / before[2])
    return clampItem({ ...i, x: next.x + lx * c + lz * s, z: next.z - lx * s + lz * c }, room)
  })
}

/** Changes how many people a sofa is for. It gets that sofa's usual width and keeps its depth and height. */
export function seatItem(items: Item[], id: string, seats: Seats, room: Room): Item[] {
  const old = items.find((i) => i.id === id)
  if (!old) return items
  const size = sizeOf(old), next = { ...old, seats, size }
  return resizeItem(items.map((i) => (i === old ? next : i)), id, [standardSize(next)[0], size[1], size[2]], room)
}

/** Picks one of the ready-made sizes. */
export function restyleItem(items: Item[], id: string, variant: string, room: Room): Item[] {
  const old = items.find((i) => i.id === id)
  if (!old || !VARIANTS[old.type] || !Object.hasOwn(VARIANTS[old.type]!.options, variant)) return items
  const next = { ...old, variant, size: sizeOf(old) }
  return resizeItem(items.map((i) => (i === old ? next : i)), id, standardSize(next), room)
}

/** Whether a wall item overlaps another one, or a radiator would end up behind furniture. */
function blocked(item: Item, items: Item[]): boolean {
  const [w, h, d] = sizeOf(item), back = WALLS[item.wall ?? 'back'].axis === 'x'
  const along = back ? item.x : item.z
  return items.some((o) => {
    const od = CATALOG[o.type], [ow, oh] = sizeOf(o)
    if (od.mount === 'wall') return o.wall === item.wall && Math.abs((back ? o.x : o.z) - along) < (ow + w) / 2 && Math.abs(o.y - item.y) < (oh + h) / 2
    if (item.type !== 'radiator' || od.mount !== 'floor' || o.type === 'rug') return false
    const [ex, ez] = halfExtents(o)
    return Math.abs((back ? o.x : o.z) - along) < (back ? ex : ez) + w / 2 && Math.abs((back ? o.z : o.x) - (back ? item.z : item.x)) < (back ? ez : ex) + d
  })
}

/** First reasonably free spot for a newly added item. */
export function findSpot(item: Item, items: Item[], room: Room): Item {
  const def = CATALOG[item.type]
  const hw = room.width / 2, hd = room.depth / 2
  if (item.type === 'radiator') {
    // Radiators usually hang under a window.
    const seen = (i: Item) => +wallShown(i.wall ?? 'back', room.azimuth)
    for (const w of items.filter((i) => i.type === 'window').sort((a, b) => seen(b) - seen(a))) {
      const c = clampItem({ ...item, wall: w.wall, x: w.x, z: w.z }, room)
      if (!blocked(c, items)) return c
    }
  }
  if (def.mount === 'wall') {
    // Walls in view first, so a new item never lands out of sight while there is room.
    const inView = (w: Wall) => +wallShown(w, room.azimuth)
    for (const wall of [...WALL_NAMES].sort((a, b) => inView(b) - inView(a))) {
      const half = WALLS[wall].axis === 'x' ? hw : hd
      for (let a = 0; a <= half; a += 0.2) for (const along of [a, -a]) {
        const c = clampItem({ ...item, wall, x: along, z: along }, room)
        if (!blocked(c, items)) return c
      }
    }
    return clampItem(item, room)
  }
  if (def.mount === 'top') {
    // Lowest first, so a lamp goes on a table before the top of a shelf.
    const { prefers } = def, rank = (h: Item) => (prefers ? prefers.indexOf(h.type) : surfaceOf(h))
    const host = items.filter((h) => surfaceOf(h) && rank(h) >= 0 && !items.some((i) => hostOf(i, items)?.id === h.id)).sort((a, b) => rank(a) - rank(b))[0]
    if (host) {
      const [w, , d] = stretchOf(host), [fx, fz] = CATALOG[host.type].free ?? [0, 0], c = Math.cos(host.rot), s = Math.sin(host.rot)
      return clampItem({ ...item, rot: host.rot, x: host.x + fx * w * c + fz * d * s, z: host.z - fx * w * s + fz * d * c }, room)
    }
  }
  if (def.mount === 'ceiling' || item.type === 'rug') return clampItem(item, room)
  const blockers = items.filter((o) => CATALOG[o.type].mount === 'floor' && o.type !== 'rug')
  const [ex, ez] = halfExtents(item)
  let best: Item | undefined, bestDist = Infinity
  for (let x = -hw + ex; x <= hw - ex + 1e-6; x += 0.2) for (let z = -hd + ez; z <= hd - ez + 1e-6; z += 0.2) {
    const dist = Math.hypot(x, z)
    if (dist >= bestDist) continue
    const free = blockers.every((o) => {
      const [ox, oz] = halfExtents(o)
      return Math.abs(o.x - x) >= ox + ex || Math.abs(o.z - z) >= oz + ez
    })
    if (free) { best = { ...item, x, z }; bestDist = dist }
  }
  return clampItem(best ?? item, room)
}

const BASE: Room = { name: 'Living room', width: 5, depth: 4.2, height: 2.6, wall: '#8fa79b', floor: 'oak', mood: 'dusk', azimuth: 42, elevation: 32 }
const Q = Math.PI / 2

export const TEMPLATES: Record<string, () => Design> = {
  'Living room': () => ({
    room: { ...BASE },
    items: [
      makeItem('rug', { x: 0.1, z: 0.1 }),
      makeItem('tv', { x: 0.2, z: -1.85 }),
      makeItem('sofa', { x: -1.95, z: 0.15, rot: Q }),
      makeItem('armchair', { x: 0.5, z: 1.45, rot: Math.PI }),
      makeItem('coffeeTable', { x: -0.15, z: 0.1, rot: Q }),
      makeItem('nightstand', { x: -2.2, z: -1.35 }),
      makeItem('tableLamp', { x: -2.2, z: -1.35, on: true }),
      makeItem('floorLamp', { x: 1.75, z: -1.65, on: true }),
      makeItem('plant', { x: -2.1, z: 1.7 }),
      makeItem('pendant', { x: 0, z: 0.1 }),
      makeItem('window', { wall: 'left', z: 0.15, y: 1.6 }),
      makeItem('picture', { wall: 'back', x: -1.45, y: 1.75 }),
      makeItem('sensor', { wall: 'left', z: 1.55, y: 1.75 }),
    ].map((i) => clampItem(i, BASE)),
  }),
  Bedroom: () => {
    const room: Room = { ...BASE, name: 'Bedroom', width: 4.4, depth: 4, wall: '#7f8fae', floor: 'carpet' }
    return { room, items: [
      makeItem('bed', { x: 0, z: -0.95, color: '#d9c3b0' }),
      makeItem('nightstand', { x: -1.2, z: -1.75 }), makeItem('nightstand', { x: 1.2, z: -1.75 }),
      makeItem('tableLamp', { x: -1.2, z: -1.75, on: true }), makeItem('tableLamp', { x: 1.2, z: -1.75, on: true }),
      makeItem('wardrobe', { x: -1.9, z: 1.2, rot: Q }),
      makeItem('rug', { x: 0.3, z: 0.95, color: '#c98f7a' }),
      makeItem('picture', { wall: 'back', x: 0, y: 1.75, color: '#e0a458' }),
      makeItem('window', { wall: 'left', z: -0.55, y: 1.55 }),
      makeItem('pendant', { x: 0.2, z: 0.6, color: '#e8dfd0' }),
      makeItem('plant', { x: 1.8, z: 1.5 }),
      makeItem('sensor', { wall: 'back', x: 1.85, y: 1.6 }),
    ].map((i) => clampItem(i, room)) }
  },
  'Home office': () => {
    const room: Room = { ...BASE, name: 'Home office', width: 4, depth: 3.6, wall: '#b9846a', floor: 'walnut' }
    return { room, items: [
      makeItem('desk', { x: 0.1, z: -1.4 }),
      makeItem('chair', { x: 0.1, z: -0.7, rot: Math.PI }),
      makeItem('tableLamp', { x: 0.6, z: -1.45, on: true }),
      makeItem('bookshelf', { x: -1.8, z: -0.9, rot: Q }),
      makeItem('armchair', { x: -1.35, z: 0.75, rot: Q, color: '#3f6470' }),
      makeItem('floorLamp', { x: -1.65, z: 1.5, on: true }),
      makeItem('rug', { x: 0.1, z: 0.6, color: '#c8b48f' }),
      makeItem('window', { wall: 'back', x: 0.1, y: 1.65 }),
      makeItem('wallLight', { wall: 'left', z: 0.75, y: 1.8 }),
      makeItem('plant', { x: 1.6, z: -1.4 }),
      makeItem('sensor', { wall: 'back', x: -1.3, y: 1.5 }),
    ].map((i) => clampItem(i, room)) }
  },
  'Empty room': () => ({ room: { ...BASE, name: 'My room' }, items: [] }),
}
