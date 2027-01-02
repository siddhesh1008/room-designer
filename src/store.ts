import { create } from 'zustand'
import { CATALOG, clampItem, findSpot, makeItem, moveItem, newId, resizeItem, restyleItem, seatItem, TEMPLATES, type Design, type Item, type ItemType, type Room, type Seats, type Size } from './model'

const KEY = 'room-designer-v1'

interface State extends Design {
  selected: string | null
  /** Goes up each time another room is opened. */
  opened: number
  entities: string[]
  past: Design[]
  future: Design[]
  /** Records an undo step. Call once before a change or a drag. */
  checkpoint(): void
  setRoom(patch: Partial<Room>): void
  add(type: ItemType, at?: Partial<Item>): string
  patch(id: string, patch: Partial<Item>): void
  move(id: string, patch: Partial<Item>): void
  /** See `resizeItem` for `grow`. */
  resize(id: string, size: Size, grow?: Size): void
  setSeats(id: string, seats: Seats): void
  /** Picks a ready-made size. Part of a drag when `record` is false, which has its own undo step. */
  setVariant(id: string, variant: string, record?: boolean): void
  remove(id: string): void
  duplicate(id: string): void
  select(id: string | null): void
  setLights(on: boolean): void
  setEntities(entities: string[]): void
  load(design: Design): void
  undo(): void
  redo(): void
}

function restore(): Design & { entities: string[] } {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '')
    if (saved.room && Array.isArray(saved.items) && saved.items.every((i: Item) => i.type in CATALOG)) return { entities: [], ...saved }
  } catch { /* nothing saved yet, or unreadable: start from the sample room */ }
  return { ...TEMPLATES['Living room'](), entities: [] }
}

export const useStore = create<State>((set, get) => {
  const snap = (): Design => ({ room: get().room, items: get().items })
  const step = (from: 'past' | 'future', to: 'past' | 'future') => {
    const design = get()[from].at(-1)
    if (!design) return
    set({ ...design, [from]: get()[from].slice(0, -1), [to]: [...get()[to], snap()], selected: null } as Partial<State>)
  }
  return {
    ...restore(), selected: null, opened: 0, past: [], future: [],
    checkpoint: () => set((s) => ({ past: [...s.past.slice(-59), { room: s.room, items: s.items }], future: [] })),
    setRoom: (patch) => set((s) => {
      const room = { ...s.room, ...patch }
      return { room, items: s.items.map((i) => clampItem(i, room)) }
    }),
    add: (type, at) => {
      get().checkpoint()
      const { items, room } = get()
      const fresh = makeItem(type, { on: !!CATALOG[type].emits && !CATALOG[type].heat, ...at })
      const item = at ? clampItem(fresh, room) : findSpot(fresh, items, room)
      set({ items: [...items, item], selected: item.id })
      return item.id
    },
    patch: (id, patch) => set((s) => ({ items: s.items.map((i) => (i.id === id ? { ...i, ...patch } : i)) })),
    move: (id, patch) => set((s) => ({ items: moveItem(s.items, id, patch, s.room) })),
    resize: (id, size, grow) => set((s) => ({ items: resizeItem(s.items, id, size, s.room, grow) })),
    setSeats: (id, seats) => {
      get().checkpoint()
      set((s) => ({ items: seatItem(s.items, id, seats, s.room) }))
    },
    setVariant: (id, variant, record = true) => {
      if (record) get().checkpoint()
      set((s) => ({ items: restyleItem(s.items, id, variant, s.room) }))
    },
    remove: (id) => {
      get().checkpoint()
      set((s) => ({ items: s.items.filter((i) => i.id !== id), selected: null }))
    },
    duplicate: (id) => {
      const source = get().items.find((i) => i.id === id)
      if (!source) return
      get().checkpoint()
      const copy = findSpot({ ...source, id: newId(), entity: '' }, get().items, get().room)
      set((s) => ({ items: [...s.items, copy], selected: copy.id }))
    },
    select: (selected) => set({ selected }),
    setLights: (on) => set((s) => ({ items: s.items.map((i) => (CATALOG[i.type].emits && !CATALOG[i.type].heat ? { ...i, on } : i)) })),
    setEntities: (entities) => set({ entities }),
    load: (design) => { get().checkpoint(); set((s) => ({ ...design, selected: null, opened: s.opened + 1 })) },
    undo: () => step('past', 'future'),
    redo: () => step('future', 'past'),
  }
})

/** Saves right away; used before leaving the page. */
export function flush() {
  const { room, items, entities } = useStore.getState()
  try { localStorage.setItem(KEY, JSON.stringify({ room, items, entities })) } catch { /* storage blocked or full */ }
}

let timer: ReturnType<typeof setTimeout> | undefined
useStore.subscribe(() => {
  clearTimeout(timer)
  timer = setTimeout(flush, 250)
})
