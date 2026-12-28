import { CATALOG, type Item, type ItemType } from '../model'

/** A heating zone covers a whole room, so its name says which room rather than what device. */
const ANY_NAME = ['']

export interface HaEntity { id: string; name: string }

/** Names people tend to give each device, most specific first. */
const WORDS: Partial<Record<ItemType, string[]>> = {
  floorLamp: ['floor lamp', 'floor light', 'standing lamp'],
  tableLamp: ['table lamp', 'bedside lamp', 'bedside light', 'desk lamp', 'night lamp', 'bedside', 'table light'],
  pendant: ['pendant', 'ceiling light', 'ceiling lights', 'ceiling lamp', 'ceiling', 'chandelier', 'main light'],
  wallLight: ['wall light', 'wall lights', 'wall lamp', 'sconce'],
  tv: ['tv', 'television'],
  printer: ['chamber light', 'printer light'],
  radiator: ANY_NAME,
  sensor: ['temperature'],
  window: ['window'],
  door: ['door'],
}

const words = (text: string) => ` ${text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `
const has = (text: string, phrase: string) => text.includes(words(phrase))

/** Things worth connecting: lights, the TV, radiators, sensors, windows and doors, plus anything already connected. */
export const connectable = (item: Item) => item.type in WORDS || !!item.entity

/**
 * Suggests an entity for each unconnected device from its name. It only guesses when the name fits
 * and either mentions this room or is the one possible match in the whole home.
 */
export function suggest(items: Item[], entities: HaEntity[], roomName: string): Map<string, string> {
  const taken = new Set(items.map((i) => i.entity).filter(Boolean))
  const picks = new Map<string, string>()
  for (const item of items) {
    const phrases = WORDS[item.type]
    if (!phrases || item.entity) continue
    const fits = entities
      .filter((e) => (phrases === ANY_NAME ? ['climate'] : CATALOG[item.type].domains).includes(e.id.split('.')[0]))
      .map((e) => ({ id: e.id, text: words(`${e.name} ${e.id.split('.')[1]}`) }))
      .map((e) => ({ ...e, rank: phrases.findIndex((p) => !p || has(e.text, p)) }))
      .filter((e) => e.rank >= 0)
      .sort((a, b) => a.rank - b.rank || a.id.localeCompare(b.id))
    const here = roomName.trim() ? fits.filter((e) => has(e.text, roomName)) : []
    // Radiators in one room usually share one thermostat zone; everything else is matched once.
    const free = (e: { id: string }) => phrases === ANY_NAME || !taken.has(e.id)
    const pick = here.length ? here.find(free) : fits.length === 1 && free(fits[0]) ? fits[0] : undefined
    if (pick) { picks.set(item.id, pick.id); taken.add(pick.id) }
  }
  return picks
}
