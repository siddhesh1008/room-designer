import * as THREE from 'three'
import type { Mood } from '../model'
import type { Sky } from '../weather'

const W = 520, H = 440

/** Top and bottom of the sky, clouds, and the land below. */
type Tones = [string, string, string, string]
const DAY: Record<Sky, Tones> = {
  sunny: ['#5fb2f2', '#cdeafc', '#ffffff', '#7fb069'],
  night: ['#0c1537', '#2d3f7d', '#4a5a94', '#141d3b'],
  partly: ['#6fb4ea', '#d3e9f7', '#ffffff', '#7ba56b'],
  cloudy: ['#93a5b5', '#cbd5dc', '#e6ebee', '#71866f'],
  fog: ['#b9c4ca', '#dde3e5', '#eef1f2', '#a9b5b1'],
  rain: ['#5f7386', '#9fb0bd', '#7f909e', '#55695d'],
  storm: ['#3a4360', '#6f7c98', '#525d79', '#364148'],
  snow: ['#a9b9ca', '#dfe8ef', '#f1f5f8', '#f7fafc'],
}

/** Draws the view outside. Dusk and night rooms get a darker version, so the window suits the room. */
export function skyTexture(sky: Sky, mood: Mood): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = W; canvas.height = H
  const g = canvas.getContext('2d')!, [top, bottom, cloudy, land] = DAY[sky]
  let seed = 11
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const wash = (from: string, to: string) => { const f = g.createLinearGradient(0, 0, 0, H); f.addColorStop(0, from); f.addColorStop(1, to); g.fillStyle = f; g.fillRect(0, 0, W, H) }
  const glow = (x: number, y: number, r: number, color: string) => { const f = g.createRadialGradient(x, y, 0, x, y, r); f.addColorStop(0, color); f.addColorStop(1, color.slice(0, 7) + '00'); g.fillStyle = f; g.fillRect(0, 0, W, H) }
  const disc = (x: number, y: number, r: number, color: string) => { g.fillStyle = color; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill() }
  const cloud = (x: number, y: number, s: number, color: string) => {
    g.fillStyle = color; g.beginPath()
    for (const [a, b, r] of [[-62, 6, 30], [-24, -16, 42], [28, -8, 36], [66, 8, 28]]) { g.moveTo(x + a * s + r * s, y + b * s); g.arc(x + a * s, y + b * s, r * s, 0, 7) }
    g.rect(x - 64 * s, y, 132 * s, 36 * s); g.fill()
  }
  const hills = () => {
    g.fillStyle = land; g.beginPath(); g.moveTo(0, H); g.lineTo(0, H - 74)
    g.bezierCurveTo(130, H - 128, 220, H - 60, 320, H - 84); g.bezierCurveTo(400, H - 104, 470, H - 96, W, H - 62); g.lineTo(W, H); g.fill()
  }
  const streaks = (n: number, length: number) => {
    g.strokeStyle = 'rgba(226,238,248,.75)'; g.lineWidth = 4; g.lineCap = 'round'
    for (let k = 0; k < n; k++) { const x = rnd() * (W + 60), y = 90 + rnd() * (H - 90); g.beginPath(); g.moveTo(x, y); g.lineTo(x - length * 0.32, y + length); g.stroke() }
  }

  wash(top, bottom)
  if (sky === 'sunny') { glow(370, 110, 230, '#fff3b8e0'); disc(370, 110, 48, '#ffdf6b'); cloud(130, 190, 0.7, cloudy) }
  if (sky === 'partly') { glow(350, 110, 190, '#fff3b8c0'); disc(350, 110, 46, '#ffdf6b'); cloud(290, 170, 1.15, cloudy); cloud(100, 110, 0.75, cloudy) }
  if (sky === 'night') {
    for (let k = 0; k < 46; k++) disc(rnd() * W, rnd() * (H - 120), 1.4 + rnd() * 2.2, `rgba(255,255,255,${0.45 + rnd() * 0.5})`)
    glow(365, 115, 150, '#dfe6ff66'); disc(365, 115, 44, '#f6f0d2'); disc(385, 101, 38, '#1a2652')
  }
  if (sky === 'cloudy' || sky === 'fog') { cloud(400, 90, 1.2, '#d3dbe1'); cloud(140, 100, 1.4, cloudy); cloud(330, 185, 1.3, cloudy) }
  if (sky === 'snow') { cloud(130, 80, 1.3, cloudy); cloud(390, 95, 1.4, cloudy) }
  if (sky === 'rain' || sky === 'storm') { cloud(120, 70, 1.5, cloudy); cloud(400, 80, 1.6, cloudy); cloud(260, 95, 1.3, cloudy) }
  hills()
  if (sky === 'rain') streaks(58, 46)
  if (sky === 'storm') {
    glow(300, 200, 190, '#fff2b070')
    g.fillStyle = '#ffe680'; g.beginPath(); [[318, 118], [250, 236], [296, 236], [262, 342], [364, 206], [312, 206], [350, 118]].forEach(([x, y], n) => (n ? g.lineTo(x, y) : g.moveTo(x, y))); g.fill()
    streaks(34, 40)
  }
  if (sky === 'snow') for (let k = 0; k < 90; k++) disc(rnd() * W, rnd() * H, 3 + rnd() * 5, 'rgba(255,255,255,.95)')
  if (sky === 'fog') for (let k = 0; k < 7; k++) { g.fillStyle = `rgba(240,243,244,${0.3 + rnd() * 0.25})`; g.fillRect(0, 150 + k * 42, W, 26) }
  if (mood !== 'day' && sky !== 'night') { g.fillStyle = mood === 'dusk' ? 'rgba(120,70,95,.26)' : 'rgba(12,20,58,.4)'; g.fillRect(0, 0, W, H) }

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  return texture
}
