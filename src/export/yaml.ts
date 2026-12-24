import { dump } from 'js-yaml'

const DOMAINS = 'light|switch|input_boolean|media_player|sensor|binary_sensor|climate|cover|fan|lock|camera|vacuum|humidifier|scene|script|button|person|weather|number|select|input_number|input_select|automation|alarm_control_panel|device_tracker|siren|valve|water_heater|remote|update'
const ENTITY = new RegExp(`(?<![\\w.])(?:${DOMAINS})\\.[a-z0-9_]+(?![\\w.])`, 'g')

export const isEntityId = (s: string) => /^[a-z_]+\.[a-z0-9_]+$/.test(s)
export const domainOf = (entity: string) => entity.split('.')[0]

/** Finds entity ids in any pasted text: a list, YAML, a template result, JSON. */
export const parseEntities = (text: string) => [...new Set(text.match(ENTITY) ?? [])].sort()

const TOGGLE = ['light', 'switch', 'input_boolean', 'fan', 'media_player', 'humidifier', 'siren', 'automation']
const INACTIVE = ['off', 'standby', 'unavailable', 'unknown']

export interface Marker { entity: string; left: number; top: number; icon?: string }
export interface Layer { entity: string; image: string }
export interface CardInput { base: string; layers: Layer[]; markers: Marker[]; aspect: number }

const percent = (v: number) => `${Math.round(v * 1000) / 10}%`

/** Whether a layer shows, matching the state images written into the YAML. */
export const isActive = (entity: string, state: string) =>
  domainOf(entity) === 'media_player' ? !INACTIVE.includes(state) : state === (domainOf(entity) === 'climate' ? 'heating' : 'on')

export const isReading = (entity: string) => ['sensor', 'number', 'input_number', 'input_select', 'select'].includes(domainOf(entity))
export const isClimate = (entity: string) => domainOf(entity) === 'climate'
export const isToggle = (entity: string) => TOGGLE.includes(domainOf(entity))

export function buildCard({ base, layers, markers, aspect }: CardInput) {
  // An empty picture with the room's proportions, shown while a light is off.
  const blank = `data:image/svg+xml;base64,${btoa(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 ${Math.round(1000 / aspect)}"/>`)}`
  const cover = { top: '50%', left: '50%', width: '100%', 'mix-blend-mode': 'screen', 'pointer-events': 'none' }
  const still = { tap_action: { action: 'none' }, hold_action: { action: 'none' } }
  return {
    type: 'picture-elements',
    image: base,
    elements: [
      ...layers.map(({ entity, image }) => isClimate(entity) ? {
        // A thermostat's state is its mode (auto, heat, off). Whether it is heating right now is an
        // attribute, which only a condition can read.
        type: 'conditional',
        conditions: [{ condition: 'state', entity, attribute: 'hvac_action', state: 'heating' }],
        elements: [{ type: 'image', image, ...still, style: cover }],
      } : {
        type: 'image',
        entity,
        // State images are the simplest form and work in every Home Assistant version.
        ...(domainOf(entity) === 'media_player'
          ? { image, state_image: Object.fromEntries(INACTIVE.map((state) => [state, blank])) }
          : { image: blank, state_image: { on: image } }),
        ...still,
        // "screen" adds the layer's light on top of the room, so any mix of lamps works.
        style: cover,
      }),
      ...markers.map(({ entity, left, top, icon }) => {
        const at = { top: percent(top), left: percent(left) }
        if (isReading(entity) || isClimate(entity)) return {
          type: 'state-label',
          entity,
          ...(isClimate(entity) ? { attribute: 'current_temperature', suffix: '°' } : {}),
          style: { ...at, color: '#ffffff', background: 'rgba(22,24,32,0.72)', 'border-radius': '999px', 'font-size': '13px', 'line-height': '1' },
        }
        return {
          type: 'state-icon',
          entity,
          ...(icon ? { icon } : {}),
          tap_action: { action: isToggle(entity) ? 'toggle' : 'more-info' },
          hold_action: { action: 'more-info' },
          style: { ...at, background: 'rgba(22,24,32,0.55)', 'border-radius': '50%', '--state-icon-color': '#ffffff' },
        }
      }),
    ],
  }
}

export type Format = 'card' | 'dashboard'

/** The same structure Home Assistant stores: a card on its own, or a dashboard holding it. */
export function toConfig(input: CardInput, format: Format, title: string) {
  const card = buildCard(input)
  const path = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'room'
  return format === 'card' ? card : { views: [{ title, path: /^\d+$/.test(path) ? `room-${path}` : path, type: 'panel', cards: [card] }] }
}

export const toYaml = (input: CardInput, format: Format, title: string): string =>
  dump(toConfig(input, format, title), { lineWidth: -1, noRefs: true })
