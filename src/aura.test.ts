import { expect, it } from 'vitest'
import { auraLink, handedOver } from './aura'
import { TEMPLATES } from './model'
import { parseFile } from './presets'

it('puts the whole room in a link to Aura', () => {
  const { room, items } = TEMPLATES['Living room']()
  const { base, link } = auraLink('192.168.1.8', { name: 'Büro 🌙', room, items })
  expect(base).toBe('http://192.168.1.8:8099')
  const [address, data] = link.split('/#/add/')
  expect(address).toBe(base)
  expect(data).toMatch(/^[\w-]+$/)
  const { presets: [back] } = parseFile(new TextDecoder().decode(Uint8Array.from(atob(data.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))))
  expect(back.name).toBe('Büro 🌙')
  expect(back.items).toHaveLength(items.length)
})
it('accepts the addresses people type, and explains the ones it can’t use', () => {
  const to = (address: string) => auraLink(address, { name: 'A', ...TEMPLATES.Bedroom() }).base
  expect(to('localhost')).toBe('http://localhost:8099')
  expect(to('http://localhost:8099/#/home')).toBe('http://localhost:8099')
  expect(to('aura.example.com')).toBe('https://aura.example.com')
  expect(() => to('')).toThrow('open Aura')
  expect(() => to('javascript://x')).toThrow('http://')
})
it('takes the address Aura hands over, and ignores anything odd', () => {
  expect(handedOver(`#aura=${encodeURIComponent('http://localhost:5184')}`)).toBe('http://localhost:5184')
  for (const odd of ['', '#', '#aura=', '#aura=javascript%3A%2F%2Fx', '#aura=http%3A%2F%2Fme%3Apw%40x', '#other=1']) expect(handedOver(odd)).toBe('')
})
