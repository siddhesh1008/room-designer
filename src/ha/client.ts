import {
  createConnection, ERR_CANNOT_CONNECT, ERR_HASS_HOST_REQUIRED, ERR_INVALID_AUTH, ERR_INVALID_AUTH_CALLBACK, ERR_INVALID_HTTPS_TO_HTTP,
  getAuth, getStates, getUser, isConnectionLost, type Auth, type AuthData, type Connection,
} from 'home-assistant-js-websocket'
import { create } from 'zustand'
import { flush, useStore } from '../store'
import type { HaEntity } from './match'

const URL_KEY = 'room-designer-ha-url'
/** Kept only for this browser tab: these tokens give access to the user's home. */
const TOKEN_KEY = 'room-designer-ha-tokens'
const PENDING_KEY = 'room-designer-ha-pending'

interface HaState {
  status: 'signed-out' | 'connecting' | 'connected'
  url: string
  user: string
  entities: HaEntity[]
  error: string
}

const read = (storage: () => Storage, key: string) => { try { return storage().getItem(key) } catch { return null } }

export const useHa = create<HaState>(() => ({ status: 'signed-out', url: read(() => localStorage, URL_KEY) ?? '', user: '', entities: [], error: '' }))

let auth: Auth | undefined
let connection: Connection | undefined

/** Turns what people type ("homeassistant.local") into the address of the server. */
export function normalizeUrl(input: string, app = 'Home Assistant', example = 'homeassistant.local:8123', port = '8123'): string {
  const text = input.trim()
  if (!text) throw new Error(`Enter the address you use to open ${app}.`)
  const typedScheme = /^https?:\/\//i.test(text)
  if (!typedScheme && text.includes('://')) throw new Error('Start the address with http:// or https://.')
  let url: URL
  try { url = new URL(typedScheme ? text : `http://${text}`) } catch { throw new Error(`That address doesn’t look right. Try something like http://${example}.`) }
  if (url.username || url.password) throw new Error('Leave your username and password out of the address. You sign in on the next page.')
  if (!typedScheme) {
    const isLocal = !url.hostname.includes('.') || url.hostname.endsWith('.local') || /^[\d.]+$/.test(url.hostname) || url.hostname.startsWith('[')
    if (!isLocal) url.protocol = 'https:'
    else if (!url.port) url.port = port
  }
  return url.origin
}

export function explain(error: unknown): string {
  if (error === ERR_CANNOT_CONNECT || isConnectionLost(error)) return 'Lost contact with Home Assistant. Check that it is running, then try again.'
  if (error === ERR_INVALID_AUTH) return 'Home Assistant didn’t accept the sign-in. Please sign in again.'
  if (error === ERR_INVALID_AUTH_CALLBACK || error === ERR_HASS_HOST_REQUIRED) return 'The sign-in didn’t finish. Please try again.'
  if (error === ERR_INVALID_HTTPS_TO_HTTP) return 'This page is on HTTPS, so the browser won’t let it reach an HTTP address. Use your HTTPS address, or run Room Designer on your own computer.'
  if (error && typeof error === 'object' && 'message' in error) return String(error.message)
  return 'Something went wrong. Please try again.'
}

/** Home Assistant greets every connection with "auth_required", so this also proves what is at the address. */
function probe(url: string): Promise<void> {
  if (location.protocol === 'https:' && url.startsWith('http:')) return Promise.reject(ERR_INVALID_HTTPS_TO_HTTP)
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(`${url.replace(/^http/, 'ws')}/api/websocket`)
    const done = (ok: boolean) => {
      clearTimeout(timer); socket.onclose = null; socket.close()
      ok ? resolve() : reject(new Error(`Couldn’t find Home Assistant at ${url}. Check the address, and that this computer is on the same network.`))
    }
    const timer = setTimeout(() => done(false), 8000)
    socket.onclose = () => done(false)
    socket.onmessage = (e) => { try { done(JSON.parse(e.data).type === 'auth_required') } catch { done(false) } }
  })
}

const saveTokens = (data: AuthData | null) => {
  if (data) sessionStorage.setItem(TOKEN_KEY, JSON.stringify(data)); else sessionStorage.removeItem(TOKEN_KEY)
}

async function connect(next: Auth) {
  auth = next
  connection?.close()
  const opened = connection = await createConnection({ auth })
  // The library reconnects by itself after a network drop; this fires when the sign-in was withdrawn.
  opened.addEventListener('reconnect-error', () => {
    if (connection !== opened) return
    saveTokens(null)
    useHa.setState({ status: 'signed-out', error: explain(ERR_INVALID_AUTH) })
  })
  const [user, states] = await Promise.all([getUser(connection), getStates(connection)])
  if (!user.is_admin) {
    await disconnect()
    throw new Error(`${user.name} isn’t an administrator. Home Assistant only lets administrators add dashboards.`)
  }
  const entities = states.map((s) => ({ id: s.entity_id, name: String(s.attributes.friendly_name ?? s.entity_id) })).sort((a, b) => a.name.localeCompare(b.name))
  useStore.getState().setEntities(entities.map((e) => e.id))
  useHa.setState({ status: 'connected', url: auth.data.hassUrl, user: user.name, entities, error: '' })
}

const attempt = async (work: () => Promise<void>) => {
  useHa.setState({ status: 'connecting', error: '' })
  try { await work() } catch (e) {
    if (e === ERR_INVALID_AUTH) saveTokens(null)
    useHa.setState({ status: 'signed-out', error: explain(e) })
  }
}

/** Sends the user to Home Assistant's own sign-in page. The page reloads when they come back. */
export const signIn = (input: string) => attempt(async () => {
  const url = normalizeUrl(input)
  await probe(url)
  localStorage.setItem(URL_KEY, url)
  sessionStorage.setItem(PENDING_KEY, url)
  flush()
  await getAuth({ hassUrl: url })
})

export const isReturning = () => new URLSearchParams(location.search).has('auth_callback')

let resumed = false
/** Finishes a sign-in, or reconnects with the tokens this tab already has. */
export async function resume() {
  if (resumed || useHa.getState().status !== 'signed-out') return
  const stored = read(() => sessionStorage, TOKEN_KEY)
  if (isReturning()) {
    resumed = true
    const pending = read(() => sessionStorage, PENDING_KEY)
    await attempt(async () => {
      sessionStorage.removeItem(PENDING_KEY)
      // Only accept a return from the server this tab set out to visit. Otherwise a crafted link
      // could connect the app to somebody else's server.
      if (!pending || new URLSearchParams(location.search).has('error')) throw ERR_INVALID_AUTH_CALLBACK
      try { await connect(await getAuth({ hassUrl: pending, limitHassInstance: true, saveTokens })) } finally { history.replaceState(null, '', location.pathname) }
    })
    if (isReturning()) history.replaceState(null, '', location.pathname)
  } else if (stored) {
    await attempt(async () => connect(await getAuth({ loadTokens: async () => JSON.parse(stored), saveTokens })))
  }
}

export async function disconnect() {
  connection?.close()
  connection = undefined
  try { await auth?.revoke() } catch { /* already unreachable; the tokens are dropped here either way */ }
  auth = undefined
  saveTokens(null)
  useHa.setState({ status: 'signed-out', user: '', entities: [], error: '' })
}

interface Dashboard { id: string; url_path: string; title: string; mode?: string }
type Send = <T>(message: { type: string; [key: string]: unknown }) => Promise<T>

export const dashboardPath = (name: string) => `room-${name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'designer'}`

/** True for a dashboard that still holds just the single room picture this app writes. */
export function isOurs(config: any): boolean {
  const views = config?.views
  const cards = views?.[0]?.cards
  return views?.length === 1 && views[0].type === 'panel' && cards?.length === 1 && cards[0].type === 'picture-elements'
    && typeof cards[0].image === 'string' && cards[0].image.startsWith('data:image/')
}

/** Where this room goes: its own earlier dashboard if there is one, otherwise a free address. */
export async function findTarget(send: Send, name: string): Promise<{ path: string; existing?: Dashboard }> {
  const dashboards = await send<Dashboard[]>({ type: 'lovelace/dashboards/list' })
  const base = dashboardPath(name)
  for (let n = 1; ; n++) {
    const path = n === 1 ? base : `${base}-${n}`
    const existing = dashboards.find((d) => d.url_path === path)
    if (!existing) return { path }
    if (existing.mode === 'yaml') continue
    try {
      if (isOurs(await send({ type: 'lovelace/config', url_path: path, force: false }))) return { path, existing }
    } catch (e: any) {
      if (e?.code !== 'config_not_found') throw e
      // Empty dashboards belong to someone too; leave them alone.
    }
  }
}

export async function publishTo(send: Send, name: string, config: unknown): Promise<{ path: string; updated: boolean }> {
  const { path, existing } = await findTarget(send, name)
  if (existing) {
    await send({ type: 'lovelace/config/save', url_path: path, config })
    return { path, updated: true }
  }
  const made = await send<Dashboard>({ type: 'lovelace/dashboards/create', url_path: path, title: name, icon: 'mdi:floor-plan', show_in_sidebar: true, require_admin: false })
  try {
    await send({ type: 'lovelace/config/save', url_path: path, config })
  } catch (e) {
    // Don't leave an empty dashboard behind.
    await send({ type: 'lovelace/dashboards/delete', dashboard_id: made.id }).catch(() => {})
    throw e
  }
  return { path, updated: false }
}

const send: Send = (message) => {
  if (!connection) return Promise.reject(ERR_CANNOT_CONNECT)
  return connection.sendMessagePromise(message)
}
export const target = (name: string) => findTarget(send, name)
export async function publish(name: string, config: unknown) {
  const { path, updated } = await publishTo(send, name, config)
  return { link: `${useHa.getState().url}/${path}`, updated }
}
