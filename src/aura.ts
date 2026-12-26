import { normalizeUrl } from './ha/client'
import { toFile, type Preset } from './presets'

/** Aura is a separate dashboard: https://github.com/siddhesh1008/aura */
const KEY = 'room-designer-aura'

export const savedAddress = () => { try { return localStorage.getItem(KEY) ?? '' } catch { return '' } }
export const saveAddress = (url: string) => { try { localStorage.setItem(KEY, url) } catch { /* storage is blocked: ask again next time */ } }

/** A link that opens Aura with this room. The part after # stays in the browser and is never sent to a server. */
export function auraLink(address: string, room: Preset) {
  const base = normalizeUrl(address, 'Aura', '192.168.1.20:8099', '8099')
  const bytes = new TextEncoder().encode(toFile([room], 0))
  let text = ''
  for (const b of bytes) text += String.fromCharCode(b)
  return { base, link: `${base}/#/add/${btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}` }
}
