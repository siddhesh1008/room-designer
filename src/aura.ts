import { normalizeUrl } from './ha/client'
import { toFile, type Preset } from './presets'

/** Aura is a separate dashboard: https://github.com/siddhesh1008/aura */
const KEY = 'room-designer-aura'
const clean = (address: string) => normalizeUrl(address, 'Aura', '192.168.1.20:8099', '8099')

/** The address in "#aura=…". Aura opens Room Designer with it, so nobody has to type it. */
export function handedOver(hash: string): string {
  const given = new URLSearchParams(hash.replace(/^#/, '')).get('aura')
  try { return given ? clean(given) : '' } catch { return '' }
}
if (typeof window !== 'undefined') {
  const given = handedOver(location.hash)
  if (given) {
    // For this tab only. It is kept for good once it has been used.
    try { sessionStorage.setItem(KEY, given) } catch { /* storage is blocked: the address has to be typed */ }
    history.replaceState(null, '', location.pathname + location.search)
  }
}

export const savedAddress = () => { try { return sessionStorage.getItem(KEY) ?? localStorage.getItem(KEY) ?? '' } catch { return '' } }
export const saveAddress = (url: string) => { try { sessionStorage.removeItem(KEY); localStorage.setItem(KEY, url) } catch { /* storage is blocked: ask again next time */ } }

/** A link that opens Aura with this room. The part after # stays in the browser and is never sent to a server. */
export function auraLink(address: string, room: Preset) {
  const base = clean(address)
  const bytes = new TextEncoder().encode(toFile([room], 0))
  let text = ''
  for (const b of bytes) text += String.fromCharCode(b)
  return { base, link: `${base}/#/add/${btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}` }
}
