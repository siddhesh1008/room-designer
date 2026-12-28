import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { CATALOG, WARM, standardSize, stretchOf, variantOf, type Item, type ItemType, type Size } from '../model'

/** All furniture is built from primitives, so there are no third-party model licences. */

export interface Built {
  group: THREE.Group
  light?: THREE.PointLight
  /** Materials that shine while the item is on. */
  glowing: THREE.MeshStandardMaterial[]
}

const mat = (color: string, roughness = 0.8, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness })
const tint = (color: string, amount: number) => {
  const c = new THREE.Color(color)
  return `#${(amount > 0 ? c.lerp(new THREE.Color('#fff'), amount) : c.lerp(new THREE.Color('#000'), -amount)).getHexString()}`
}

class Kit {
  group = new THREE.Group()
  add(geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number) {
    const mesh = new THREE.Mesh(geometry, material)
    mesh.position.set(x, y, z)
    mesh.castShadow = mesh.receiveShadow = true
    this.group.add(mesh)
    return mesh
  }
  /** Box by centre x/z and bottom y. */
  box(w: number, h: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0, r = 0.015) {
    return this.add(new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.01, h / 2.01, d / 2.01)), m, x, y + h / 2, z)
  }
  /** Cylinder or cone by bottom y. */
  cyl(top: number, bottom: number, h: number, m: THREE.Material, x = 0, y = 0, z = 0, open = false) {
    return this.add(new THREE.CylinderGeometry(top, bottom, h, 36, 1, open), m, x, y + h / 2, z)
  }
  ball(r: number, m: THREE.Material, x: number, y: number, z: number) {
    return this.add(new THREE.SphereGeometry(r, 28, 20), m, x, y, z)
  }
  legs(w: number, d: number, h: number, m: THREE.Material, inset = 0.06, r = 0.02) {
    for (const x of [-1, 1]) for (const z of [-1, 1]) this.cyl(r, r * 0.7, h, m, x * (w / 2 - inset), 0, z * (d / 2 - inset))
  }
}

type Look = Pick<Item, 'type' | 'color' | 'glow' | 'size' | 'seats' | 'variant'>
type Builder = (k: Kit, color: string, glow: THREE.MeshStandardMaterial, stretch: Size, item: Look) => { at: [number, number, number]; power: number } | void

const WOOD = '#8a5f3f', DARK = '#2b2d33', BRASS = '#b9925a', CREAM = '#f1ebdf'

/** Something that is always lit a little, such as a screen. */
const lit = (color: string, strength = 0.5) => { const m = mat(color, 0.4); m.emissive.set(color); m.emissiveIntensity = strength; return m }
const STEEL = '#39424f', SPINES = ['#c46f4b', '#3f6470', '#e3d9c4', '#d8a24a', '#6d7f5c', '#7d4a4a', '#8fa0b5']

const lampShade = (k: Kit, glow: THREE.MeshStandardMaterial, top: number, bottom: number, h: number, y: number) => {
  glow.side = THREE.DoubleSide
  // The shade glows itself, so it must not block the bulb inside it.
  k.cyl(top, bottom, h, glow, 0, y, 0, true).castShadow = false
}

const BUILD: Record<ItemType, Builder> = {
  sofa(k, c, _glow, _stretch, item) {
    const m = mat(c, 0.95), cushion = mat(tint(c, 0.1), 0.95), wood = mat(WOOD)
    const seats = item.seats ?? 3, width = standardSize(item)[0], each = (width - 0.44) / seats
    k.legs(width - 0.1, 0.84, 0.13, wood, 0.08, 0.026)
    if (seats === 4) for (const z of [-0.34, 0.34]) k.cyl(0.026, 0.018, 0.13, wood, 0, 0, z)
    k.box(width, 0.24, 0.9, m, 0, 0.12, 0, 0.06)
    k.box(width, 0.56, 0.24, m, 0, 0.22, -0.33, 0.09)
    for (const s of [-1, 1]) k.box(0.22, 0.44, 0.9, m, s * (width / 2 - 0.11), 0.14, 0, 0.09)
    for (let n = 0; n < seats; n++) {
      const x = (n - (seats - 1) / 2) * each
      k.box(each - 0.02, 0.17, 0.64, cushion, x, 0.33, 0.11, 0.06)
      k.box(each - 0.05, 0.36, 0.17, cushion, x, 0.45, -0.16, 0.07).rotation.x = -0.14
    }
    const pillow = (x: number, turn: number, color: string) => k.box(0.38, 0.38, 0.13, mat(color, 0.95), x, 0.48, 0.02, 0.06).rotation.set(-0.3, turn, 0.1)
    pillow(0.45 - width / 2, 0.25, '#e7c07a')
    if (seats === 4) pillow(width / 2 - 0.45, -0.25, '#e3d9c4')
  },
  armchair(k, c) {
    const m = mat(c, 0.95)
    k.legs(0.78, 0.76, 0.16, mat(WOOD), 0.07, 0.024)
    k.box(0.86, 0.22, 0.82, m, 0, 0.15, 0, 0.07)
    k.box(0.86, 0.6, 0.2, m, 0, 0.22, -0.32, 0.09).rotation.x = -0.08
    for (const s of [-1, 1]) k.box(0.17, 0.42, 0.78, m, s * 0.355, 0.17, 0.02, 0.08)
    k.box(0.53, 0.16, 0.6, mat(tint(c, 0.12), 0.95), 0, 0.35, 0.08, 0.06)
  },
  bed(k, c) {
    const wood = mat(WOOD), linen = mat(CREAM, 1), cover = mat(c, 1)
    k.box(1.7, 1.02, 0.1, wood, 0, 0, -1.0, 0.04)
    k.box(1.7, 0.24, 2.0, wood, 0, 0.08, 0.04, 0.03)
    k.box(1.58, 0.24, 1.9, linen, 0, 0.3, 0.05, 0.09)
    k.box(1.66, 0.2, 1.3, cover, 0, 0.38, 0.38, 0.08)
    k.box(1.67, 0.06, 0.32, mat(tint(c, 0.35), 1), 0, 0.55, -0.2, 0.03)
    for (const s of [-1, 1]) k.box(0.66, 0.18, 0.42, linen, s * 0.38, 0.52, -0.66, 0.08).rotation.x = 0.22
  },
  chair(k, c) {
    const m = mat(c)
    k.legs(0.46, 0.46, 0.45, mat(WOOD), 0.05, 0.02)
    k.box(0.46, 0.06, 0.46, m, 0, 0.44, 0, 0.028)
    for (const s of [-1, 1]) k.cyl(0.015, 0.017, 0.3, mat(WOOD), s * 0.17, 0.48, -0.2)
    k.box(0.46, 0.22, 0.045, m, 0, 0.64, -0.21, 0.02)
  },
  gamingChair(k, c) {
    const black = mat('#23252b', 0.75), accent = mat(c, 0.7), metal = mat('#30333a', 0.4, 0.5)
    // Five-star base on castors.
    for (let n = 0; n < 5; n++) {
      const a = (n * Math.PI * 2) / 5 + 0.3, arm = k.box(0.045, 0.035, 0.28, metal, Math.sin(a) * 0.15, 0.07, Math.cos(a) * 0.15, 0.012)
      arm.rotation.y = a
      const wheel = k.cyl(0.03, 0.03, 0.045, black, Math.sin(a) * 0.285, 0.008, Math.cos(a) * 0.285); wheel.rotation.set(0, a, Math.PI / 2)
    }
    k.cyl(0.05, 0.06, 0.06, metal, 0, 0.075, 0); k.cyl(0.025, 0.025, 0.24, mat('#b9bec5', 0.3, 0.7), 0, 0.12, 0); k.cyl(0.04, 0.04, 0.12, metal, 0, 0.13, 0)
    k.box(0.26, 0.035, 0.28, metal, 0, 0.35, 0, 0.01)
    // Bucket seat.
    k.box(0.44, 0.11, 0.5, black, 0, 0.38, 0.02, 0.045)
    k.box(0.17, 0.014, 0.42, accent, 0, 0.483, 0.03, 0.006)
    for (const s of [-1, 1]) k.box(0.1, 0.13, 0.48, accent, s * 0.225, 0.395, 0.01, 0.045).rotation.z = s * -0.18
    // Tall back, leaning slightly.
    const back = new THREE.Group(); back.position.set(0, 0.45, -0.19); back.rotation.x = -0.13
    const lean = new Kit(); lean.group = back
    lean.box(0.4, 0.82, 0.09, black, 0, 0, 0, 0.045)
    for (const s of [-1, 1]) {
      lean.box(0.09, 0.36, 0.13, accent, s * 0.205, 0.05, 0.025, 0.045).rotation.y = s * -0.3
      lean.box(0.1, 0.24, 0.12, accent, s * 0.225, 0.41, 0.02, 0.05).rotation.y = s * -0.3
      lean.box(0.075, 0.03, 0.012, metal, s * 0.09, 0.625, 0.045, 0.012)
      lean.box(0.035, 0.6, 0.012, accent, s * 0.115, 0.02, 0.043, 0.005)
    }
    lean.box(0.27, 0.12, 0.08, accent, 0, 0.69, 0.045, 0.04)
    lean.box(0.3, 0.16, 0.08, accent, 0, 0.09, 0.07, 0.04)
    k.group.add(back)
    for (const s of [-1, 1]) {
      k.box(0.035, 0.24, 0.05, metal, s * 0.29, 0.4, -0.01, 0.01)
      k.box(0.075, 0.03, 0.27, black, s * 0.29, 0.635, 0.02, 0.014)
    }
  },
  coffeeTable(k, c) {
    const m = mat(c, 0.55)
    k.box(1.1, 0.05, 0.6, m, 0, 0.35, 0, 0.024)
    k.box(0.92, 0.025, 0.44, m, 0, 0.13, 0, 0.012)
    k.legs(1.04, 0.54, 0.36, m, 0.05, 0.026)
    k.box(0.28, 0.03, 0.2, mat('#3f6470'), 0.25, 0.4, 0.05, 0.008)
    k.box(0.24, 0.025, 0.17, mat('#e3d9c4'), 0.24, 0.43, 0.05, 0.008).rotation.y = 0.2
  },
  nightstand(k, c) {
    const m = mat(c, 0.6), front = mat(tint(c, 0.12), 0.6)
    k.legs(0.46, 0.4, 0.14, m, 0.04, 0.018)
    k.box(0.48, 0.39, 0.4, m, 0, 0.13, 0, 0.018)
    for (const y of [0.16, 0.34]) { k.box(0.43, 0.155, 0.02, front, 0, y, 0.2, 0.008); k.ball(0.014, mat(BRASS, 0.35, 0.7), 0, y + 0.08, 0.218) }
  },
  desk(k, c) {
    const m = mat(c, 0.55)
    k.box(1.4, 0.045, 0.68, m, 0, 0.695, 0, 0.018)
    k.legs(1.36, 0.64, 0.7, mat(DARK, 0.5, 0.4), 0.05, 0.02)
    k.box(0.38, 0.15, 0.56, mat(tint(c, -0.12), 0.6), 0.44, 0.55, 0, 0.012)
    // Computer on the left, monitor in the middle, and room for a lamp on the right.
    const black = mat('#1d1f25', 0.45), X = -0.1
    k.box(0.24, 0.012, 0.17, black, X, 0.74, -0.18, 0.005)
    k.box(0.045, 0.2, 0.025, black, X, 0.745, -0.215, 0.008)
    k.box(0.64, 0.375, 0.022, black, X, 0.86, -0.19, 0.009)
    k.box(0.615, 0.345, 0.003, lit('#1c2b45', 0.55), X, 0.878, -0.1785, 0.001)
    k.box(0.11, 0.345, 0.003, lit('#2a3d5e', 0.55), X - 0.2525, 0.878, -0.177, 0.001)
    const code = ['#7fe0d0', '#f0b26a', '#8fb8ff', '#d9dfea']
    for (const [n, [indent, w]] of [[0, 0.2], [0.03, 0.27], [0.06, 0.16], [0.06, 0.24], [0.03, 0.12], [0, 0.3], [0.03, 0.2]].entries()) k.box(w, 0.013, 0.002, lit(code[n % 4], 0.7), X - 0.17 + indent + w / 2, 1.18 - n * 0.043, -0.1755, 0.0005)
    k.box(0.72, 0.004, 0.27, mat('#30343d', 0.95), X + 0.05, 0.739, 0.15, 0.002)
    k.box(0.42, 0.016, 0.13, black, X, 0.742, 0.14, 0.006)
    for (let row = 0; row < 4; row++) k.box(0.395, 0.005, 0.02, mat('#59606d', 0.7), X, 0.757, 0.096 + row * 0.029, 0.002)
    k.ball(0.03, mat('#e9e7e1', 0.4), X + 0.31, 0.749, 0.14).scale.set(0.95, 0.65, 1.5)
    k.box(0.19, 0.42, 0.4, black, -0.575, 0.74, -0.09, 0.012)
    k.box(0.165, 0.395, 0.004, mat('#0f1014', 0.25), -0.575, 0.752, 0.111, 0.002)
    for (const y of [0.85, 1.0]) {
      const ring = k.add(new THREE.TorusGeometry(0.056, 0.0065, 10, 36), lit('#5fe0d0', 0.9), -0.575, y, 0.114); ring.castShadow = false
      const hub = k.cyl(0.018, 0.018, 0.004, lit('#2f7f86', 0.5), -0.575, y - 0.002, 0.115); hub.rotation.x = Math.PI / 2
    }
    k.box(0.02, 0.008, 0.004, lit('#ffffff', 0.8), -0.575, 1.105, 0.114, 0.002)
  },
  /** Kept empty on purpose, so anything can be placed on it. */
  table(k, c) {
    const m = mat(c, 0.55)
    k.box(1.2, 0.04, 0.7, m, 0, 0.7, 0, 0.012)
    for (const z of [-0.29, 0.29]) k.box(1.04, 0.06, 0.02, m, 0, 0.64, z, 0.004)
    for (const x of [-0.54, 0.54]) { k.box(0.02, 0.06, 0.56, m, x, 0.64, 0, 0.004); for (const z of [-0.29, 0.29]) k.box(0.05, 0.7, 0.05, m, x, 0, z, 0.008) }
  },
  workbench(k, c) {
    const top = mat(c, 0.65), steel = mat(STEEL, 0.5, 0.4), T = 0.9
    k.box(1.6, 0.06, 0.7, top, 0, 0.84, 0, 0.012)
    for (const x of [-0.73, 0.73]) for (const z of [-0.28, 0.28]) k.box(0.06, 0.84, 0.06, steel, x, 0, z, 0.006)
    for (const z of [-0.28, 0.28]) k.box(1.42, 0.07, 0.03, steel, 0, 0.77, z, 0.005)
    k.box(1.5, 0.03, 0.62, mat(tint(c, -0.12), 0.7), 0, 0.16, 0, 0.006)
    // Drawers under the right side, a toolbox and a crate on the shelf.
    k.box(0.44, 0.5, 0.58, mat('#3f6470', 0.5, 0.2), 0.46, 0.33, 0, 0.01)
    for (const [y, h] of [[0.345, 0.2], [0.555, 0.13], [0.695, 0.12]]) { k.box(0.41, h, 0.015, mat('#4f7986', 0.5, 0.2), 0.46, y, 0.293, 0.005); k.box(0.2, 0.016, 0.02, mat('#d5d9dd', 0.35, 0.6), 0.46, y + h - 0.035, 0.306, 0.006) }
    k.box(0.42, 0.18, 0.22, mat('#c5452f', 0.45), -0.42, 0.19, 0.14, 0.015)
    k.box(0.43, 0.05, 0.23, mat('#a93823', 0.45), -0.42, 0.34, 0.14, 0.015)
    for (const s of [-1, 1]) k.box(0.018, 0.05, 0.018, steel, -0.42 + s * 0.09, 0.385, 0.14, 0.004)
    k.box(0.2, 0.018, 0.024, steel, -0.42, 0.43, 0.14, 0.007)
    k.box(0.3, 0.16, 0.26, mat('#d8a24a', 0.8), -0.02, 0.19, -0.05, 0.01)
    // A drawing with its ruler and pencil.
    k.box(0.52, 0.003, 0.37, mat('#2f649f', 0.9), 0, T, 0.13, 0.001).castShadow = false
    const line = mat('#dbe9f7', 0.9), draw = (w: number, d: number, x: number, z: number) => { k.box(w, 0.0015, d, line, x, T + 0.0025, 0.13 + z, 0.0004).castShadow = false }
    for (const s of [-1, 1]) { draw(0.48, 0.004, 0, s * 0.165); draw(0.004, 0.33, s * 0.238, 0); draw(0.22, 0.005, -0.08, s * 0.08); draw(0.005, 0.16, -0.08 + s * 0.11, 0) }
    const gear = k.add(new THREE.TorusGeometry(0.045, 0.003, 6, 36), line, -0.08, T + 0.003, 0.13); gear.rotation.x = Math.PI / 2; gear.castShadow = false
    draw(0.13, 0.004, 0.15, 0.09); draw(0.13, 0.004, 0.15, 0.11); draw(0.13, 0.004, 0.15, 0.13)
    k.box(0.3, 0.005, 0.03, mat('#e8c65a', 0.6), 0.1, T + 0.003, 0.02, 0.002).rotation.y = 0.2
    const pencil = k.cyl(0.005, 0.005, 0.16, mat('#e07a3a', 0.6), 0.17, T - 0.07, 0.14); pencil.rotation.set(Math.PI / 2, 0, 0.5)
    // Small parts drawers.
    k.box(0.38, 0.27, 0.16, steel, -0.56, T, -0.25, 0.008)
    for (let row = 0; row < 3; row++) for (let n = 0; n < 4; n++) k.box(0.08, 0.072, 0.012, mat(['#e2a04a', '#6fa8b5', '#d9dde0'][(row + n) % 3], 0.5), -0.695 + n * 0.09, T + 0.014 + row * 0.084, -0.17, 0.004)
    // Vice at the front corner.
    const iron = mat('#4a6fa0', 0.45, 0.3), metal = mat('#c3c8cd', 0.35, 0.7)
    k.box(0.12, 0.035, 0.14, iron, -0.62, T, 0.2, 0.01)
    k.box(0.13, 0.085, 0.045, iron, -0.62, T + 0.03, 0.16, 0.01); k.box(0.13, 0.085, 0.045, iron, -0.62, T + 0.03, 0.26, 0.01)
    for (const z of [0.186, 0.234]) k.box(0.13, 0.03, 0.008, metal, -0.62, T + 0.088, z, 0.002)
    const screw = k.cyl(0.011, 0.011, 0.14, metal, -0.62, T - 0.005, 0.32); screw.rotation.x = Math.PI / 2
    const bar = k.cyl(0.006, 0.006, 0.13, metal, -0.62, T, 0.38); bar.rotation.z = Math.PI / 2
    // Soldering station.
    k.box(0.14, 0.1, 0.13, mat('#2b2d33', 0.5), -0.18, T, -0.24, 0.012)
    k.box(0.075, 0.032, 0.004, lit('#ff8a4a', 0.8), -0.19, T + 0.05, -0.174, 0.001)
    k.cyl(0.03, 0.045, 0.02, steel, -0.03, T, -0.22)
    k.cyl(0.02, 0.013, 0.09, metal, -0.03, T + 0.03, -0.22, true).rotation.z = -0.5
    k.cyl(0.011, 0.008, 0.12, mat('#e07a3a', 0.5), 0.02, T + 0.08, -0.22).rotation.z = -0.5
  },
  diningTable(k, c) {
    const m = mat(c, 0.5)
    k.box(1.6, 0.05, 0.9, m, 0, 0.7, 0, 0.024)
    k.legs(1.5, 0.8, 0.7, m, 0.08, 0.036)
    k.cyl(0.15, 0.09, 0.07, mat('#dfe5e0', 0.4), 0.3, 0.75, 0)
    for (const [x, z] of [[0.26, 0.03], [0.34, 0.02], [0.3, -0.05]]) k.ball(0.045, mat('#d0603a', 0.6), x, 0.84, z)
  },
  bookshelf(k, c) {
    const m = mat(c, 0.7)
    for (const s of [-1, 1]) k.box(0.035, 1.85, 0.32, m, s * 0.432, 0, 0, 0.008)
    k.box(0.86, 1.8, 0.02, mat(tint(c, -0.25)), 0, 0.03, -0.145, 0.004)
    for (let shelf = 0; shelf < 6; shelf++) {
      const y = 0.03 + shelf * 0.357
      k.box(0.86, 0.03, 0.31, m, 0, y, 0, 0.006)
      if (shelf === 5) break
      let x = -0.4
      for (let n = 0; x < (shelf % 2 ? 0.05 : 0.3); n++) {
        const w = 0.034 + ((n * 7 + shelf * 5) % 4) * 0.009, h = 0.2 + ((n * 5 + shelf * 3) % 5) * 0.018
        k.box(w - 0.004, h, 0.2, mat(SPINES[(n * 3 + shelf) % SPINES.length]), x + w / 2, y + 0.03, 0.01, 0.004)
        x += w
      }
      if (shelf % 2) k.cyl(0.05, 0.065, 0.17, mat('#dfe5e0', 0.45), 0.25, y + 0.03, 0.02)
    }
  },
  cubeShelf(k, c, _glow, _stretch, item) {
    const [W, H, D] = standardSize(item), [cols, rows] = variantOf(item)!.split('x').map(Number)
    const m = mat(c, 0.6), E = 0.04, I = 0.016, cell = (W - 2 * E - (cols - 1) * I) / cols, tall = (H - 2 * E - (rows - 1) * I) / rows
    for (const y of [0, H - E]) k.box(W, E, D, m, 0, y, 0, 0.004)
    for (const s of [-1, 1]) k.box(E, H - 2 * E, D, m, s * (W / 2 - E / 2), E, 0, 0.003)
    for (let n = 1; n < cols; n++) k.box(I, H - 2 * E, D - 0.004, m, -W / 2 + E + n * cell + (n - 0.5) * I, E, 0, 0.002)
    for (let n = 1; n < rows; n++) k.box(W - 2 * E, I, D - 0.006, m, 0, E + n * tall + (n - 1) * I, 0, 0.002)
    const kinds = ['basket', 'books', 'vase', 'door', 'books', 'open', 'basket', 'stack']
    for (let r = 0; r < rows; r++) for (let n = 0; n < cols; n++) {
      const x = -W / 2 + E + n * (cell + I) + cell / 2, y = E + r * (tall + I), kind = kinds[(r * 5 + n * 3) % kinds.length], tone = SPINES[(r * 2 + n * 3) % SPINES.length]
      if (kind === 'basket') {
        k.box(cell - 0.02, tall - 0.03, D - 0.04, mat(tone, 0.95), x, y + 0.001, 0, 0.015)
        k.box(0.1, 0.03, 0.006, mat(tint(tone, -0.35), 0.9), x, y + tall * 0.62, D / 2 - 0.02, 0.003)
      } else if (kind === 'door') {
        k.box(cell - 0.006, tall - 0.006, 0.018, mat(tint(c, -0.06), 0.6), x, y + 0.003, D / 2 - 0.014, 0.003)
        k.ball(0.012, mat(BRASS, 0.35, 0.7), x + cell * 0.36, y + tall / 2, D / 2 + 0.002)
      } else if (kind === 'books') {
        let at = x - cell / 2 + 0.01
        for (let b = 0; at < x + cell / 2 - 0.09; b++) {
          const w = 0.026 + ((b * 7 + r * 5 + n) % 4) * 0.008
          k.box(w - 0.003, 0.2 + ((b * 5 + r * 3 + n) % 5) * 0.02, 0.2, mat(SPINES[(b * 3 + r + n) % SPINES.length]), at + w / 2, y, 0.05, 0.003)
          at += w
        }
      } else if (kind === 'vase') {
        k.cyl(0.035, 0.065, 0.16, mat('#dfe5e0', 0.45), x - 0.05, y, 0.06)
        k.ball(0.05, mat('#c46f4b', 0.5), x + 0.08, y + 0.05, 0.09)
      } else if (kind === 'stack') {
        for (let b = 0; b < 4; b++) k.box(0.24 - b * 0.015, 0.032, 0.19, mat(SPINES[(b * 2 + r) % SPINES.length]), x, y + b * 0.033, 0.05, 0.003).rotation.y = b * 0.12 - 0.15
      }
    }
  },
  pegboard(k, c, _glow, _stretch, item) {
    const [W, H] = standardSize(item), m = mat(c, 0.55), F = 0.024, steel = mat('#c3c8cd', 0.35, 0.6)
    k.box(W, H, 0.012, m, 0, -H / 2, F - 0.012, 0.005)
    // Upright slots, every other row shifted by half a step.
    const slots: THREE.BufferGeometry[] = []
    for (let row = 0; row * 0.02 < H - 0.05; row++) for (let n = 0; n * 0.04 + (row % 2) * 0.02 < W - 0.05; n++) {
      slots.push(new THREE.PlaneGeometry(0.005, 0.015).translate(0.03 - W / 2 + n * 0.04 + (row % 2) * 0.02, H / 2 - 0.03 - row * 0.02, F + 0.0006))
    }
    k.add(mergeGeometries(slots), mat(tint(c, -0.62), 0.9), 0, 0, 0).castShadow = false
    slots.forEach((g) => g.dispose())
    const wide = W > 0.7, left = -W / 2, hook = (x: number, y: number) => { k.box(0.01, 0.03, 0.006, steel, x, y, F + 0.002, 0.002); k.box(0.008, 0.008, 0.045, steel, x, y, F + 0.022, 0.003) }
    // Two cups of pens and tools.
    for (const [n, x] of [left + 0.075, left + 0.175].entries()) {
      k.cyl(0.04, 0.034, 0.085, mat(n ? '#3f6470' : c, 0.5), x, -0.19, F + 0.042)
      for (const [b, tone] of ['#d8a24a', '#c5452f', '#4a6fa0'].entries()) k.cyl(0.005, 0.005, 0.13, mat(tone, 0.6), x - 0.016 + b * 0.016, -0.17, F + 0.035 + (b % 2) * 0.015).rotation.z = (1 - b) * 0.14
    }
    // Scissors.
    hook(left + 0.09, 0.17)
    for (const s of [-1, 1]) {
      k.add(new THREE.TorusGeometry(0.02, 0.006, 8, 24), mat('#e07a3a', 0.5), left + 0.09 + s * 0.02, 0.155, F + 0.014)
      k.box(0.011, 0.12, 0.004, steel, left + 0.09 + s * 0.006, 0.02, F + 0.012 + s * 0.002, 0.002).rotation.z = s * 0.08
    }
    // Screwdrivers.
    for (const [n, tone] of ['#c5452f', '#d8a24a'].entries()) {
      const x = left + 0.19 + n * 0.05
      hook(x, 0.18); k.cyl(0.011, 0.013, 0.08, mat(tone, 0.5), x, 0.1, F + 0.018); k.cyl(0.0035, 0.0035, 0.09, steel, x, 0.012, F + 0.018)
    }
    if (W < 0.5) return
    // A shelf with a little plant, and headphones.
    const shelf = W / 2 - 0.13
    k.box(0.2, 0.008, 0.075, m, shelf, -0.16, F + 0.037, 0.003); k.box(0.2, 0.022, 0.005, m, shelf, -0.16, F + 0.073, 0.002)
    k.cyl(0.026, 0.02, 0.045, mat('#c46f4b', 0.6), shelf - 0.05, -0.152, F + 0.037)
    for (let n = 0; n < 7; n++) { const leaf = k.ball(0.017, mat('#4d7f4f', 0.7), shelf - 0.05 + Math.sin(n * 2.4) * 0.02, -0.095 + n * 0.006, F + 0.037 + Math.cos(n * 2.4) * 0.018); leaf.scale.y = 1.5 }
    k.box(0.06, 0.07, 0.05, mat('#8fa0b5', 0.6), shelf + 0.045, -0.152, F + 0.037, 0.006)
    hook(shelf, 0.2)
    const band = k.add(new THREE.TorusGeometry(0.062, 0.007, 10, 30, Math.PI), mat(DARK, 0.5), shelf, 0.14, F + 0.028); band.scale.y = 1.05
    for (const s of [-1, 1]) k.box(0.026, 0.065, 0.045, mat(DARK, 0.7), shelf + s * 0.062, 0.085, F + 0.028, 0.012)
    if (!wide) return
    // A hammer and a roll of tape in the middle.
    hook(0.0, 0.18); k.box(0.02, 0.2, 0.014, mat(WOOD, 0.6), 0.0, -0.03, F + 0.02, 0.006); k.box(0.09, 0.028, 0.026, steel, 0.0, 0.16, F + 0.022, 0.006)
    hook(0.02, -0.12); k.add(new THREE.TorusGeometry(0.036, 0.013, 12, 32), mat('#d8a24a', 0.6), 0.02, -0.155, F + 0.022)
  },
  wardrobe(k, c) {
    const m = mat(c, 0.7), front = mat(tint(c, 0.2), 0.65)
    k.box(1.26, 0.07, 0.54, mat(DARK), 0, 0, -0.01)
    k.box(1.3, 1.98, 0.57, m, 0, 0.07, -0.01, 0.015)
    for (const s of [-1, 1]) {
      k.box(0.63, 1.92, 0.025, front, s * 0.32, 0.1, 0.28, 0.01)
      k.box(0.016, 0.26, 0.02, mat(BRASS, 0.35, 0.7), s * 0.045, 0.95, 0.3, 0.007)
    }
  },
  /** An enclosed printer with a glass front, and four spools in a box on top. */
  printer(k, c, glow, _stretch, item) {
    const W = 0.392, H = 0.478, D = 0.406, shell = mat(c, 0.45, 0.35), dark = mat('#1b1c20', 0.5), metal = mat('#c3c8cd', 0.3, 0.7)
    const clear = (color: string, opacity: number) => { const m = mat(color, 0.12); m.transparent = true; m.opacity = opacity; m.depthWrite = false; return m }
    const pane = (mesh: THREE.Mesh) => { mesh.castShadow = false; return mesh }
    for (const s of [-1, 1]) for (const z of [-1, 1]) k.cyl(0.018, 0.018, 0.01, dark, s * 0.16, 0, z * 0.165)
    k.box(W, 0.05, D, shell, 0, 0.008, 0, 0.014)
    k.box(W, 0.075, D, shell, 0, H - 0.075, 0, 0.014)
    for (const s of [-1, 1]) {
      k.box(0.03, H - 0.03, D, shell, s * (W / 2 - 0.015), 0.012, 0, 0.012)
      k.box(0.004, 0.115, 0.27, mat('#121317', 0.15), s * (W / 2 + 0.0005), 0.285, 0.0, 0.002)
    }
    k.box(W, H - 0.03, 0.025, shell, 0, 0.012, 0.0125 - D / 2, 0.01)
    // The chamber light shines on the inside.
    glow.color.set('#4a4e56'); glow.roughness = 0.7
    pane(k.box(W - 0.062, 0.34, 0.006, glow, 0, 0.06, -0.172, 0.001))
    k.box(W - 0.06, 0.004, D - 0.05, dark, 0, 0.059, 0, 0.001)
    // Rails, print head and bed.
    for (const y of [0.345, 0.372]) { const rod = k.cyl(0.005, 0.005, W - 0.062, metal, 0, y - (W - 0.062) / 2, 0.03); rod.rotation.z = Math.PI / 2 }
    k.box(0.07, 0.095, 0.06, mat('#8b9097', 0.45, 0.2), 0.045, 0.305, 0.055, 0.01)
    const fan = k.cyl(0.024, 0.024, 0.006, dark, 0.045, 0.354, 0.087); fan.rotation.x = Math.PI / 2
    k.cyl(0.007, 0.003, 0.02, mat(BRASS, 0.35, 0.7), 0.045, 0.286, 0.055)
    k.box(0.27, 0.012, 0.27, dark, 0, 0.165, 0.02, 0.004)
    k.box(0.257, 0.004, 0.257, mat('#a8874c', 0.7), 0, 0.177, 0.02, 0.002)
    // Halfway through a vase, printed in two colours.
    for (let n = 0; n < 9; n++) k.cyl(0.036 + Math.sin(n * 0.55 + 0.55) * 0.016, 0.036 + Math.sin(n * 0.55) * 0.016, 0.0105, mat(n % 4 < 2 ? '#e07a3a' : '#3f8f8a', 0.5), 0.0, 0.181 + n * 0.0104, 0.05)
    // Glass door with its handle, and the tilted touchscreen.
    pane(k.box(W - 0.05, 0.335, 0.006, clear('#20242c', 0.34), 0, 0.064, D / 2 - 0.004, 0.002))
    for (const s of [-1, 1]) k.box(0.01, 0.335, 0.008, dark, s * (W / 2 - 0.032), 0.064, D / 2 - 0.004, 0.002)
    k.box(0.036, 0.012, 0.012, metal, 0.135, 0.095, D / 2 + 0.003, 0.004)
    const screen = k.box(0.125, 0.078, 0.012, dark, -0.115, H - 0.062, D / 2 + 0.012, 0.006); screen.rotation.x = -0.3
    const picture = pane(k.box(0.113, 0.064, 0.002, lit('#23507a', 0.6), -0.115, H - 0.053, D / 2 + 0.0195, 0.001)); picture.rotation.x = -0.3
    const bar = pane(k.box(0.06, 0.007, 0.002, lit('#58d08a', 0.9), -0.13, H - 0.04, D / 2 + 0.0262, 0.001)); bar.rotation.x = -0.3
    if (variantOf(item) === 'ams') {
      const Y = H, R = 0.1
      k.box(0.372, 0.108, 0.28, mat('#2a2c31', 0.35), 0, Y, -0.03, 0.012)
      k.box(0.34, 0.07, 0.003, mat('#141519', 0.15), 0, Y + 0.018, 0.111, 0.001)
      for (const [n, tone] of ['#2f3238', '#3d5f9e', '#6fae5c', '#c5452f'].entries()) {
        const x = -0.1275 + n * 0.085
        const wound = k.cyl(R - 0.014, R - 0.014, 0.05, mat(tone, 0.75), x, Y + 0.108 - 0.025, -0.03); wound.rotation.z = Math.PI / 2
        for (const s of [-1, 1]) { const rim = k.cyl(R, R, 0.005, mat('#9da2a9', 0.5), x + s * 0.029, Y + 0.108 - 0.0025, -0.03); rim.rotation.z = Math.PI / 2 }
        k.box(0.03, 0.03, 0.012, mat('#d98a3d', 0.4), x, Y + 0.045, 0.112, 0.006)
      }
      const hood = clear('#dfe6ee', 0.26); hood.side = THREE.DoubleSide
      const arch = pane(k.add(new THREE.CylinderGeometry(0.117, 0.117, 0.36, 40, 1, true, 0, Math.PI), hood, 0, Y + 0.108, -0.03)); arch.rotation.z = Math.PI / 2
      for (const s of [-1, 1]) { const end = pane(k.add(new THREE.CircleGeometry(0.117, 40, 0, Math.PI), hood, s * 0.18, Y + 0.108, -0.03)); end.rotation.y = Math.PI / 2 }
    }
    return { at: [0, 0.3, 0.27], power: 0.5 }
  },
  tv(k, c, glow) {
    const m = mat(c, 0.6)
    k.legs(1.6, 0.36, 0.12, mat(DARK), 0.08, 0.018)
    k.box(1.7, 0.33, 0.4, m, 0, 0.11, 0, 0.018)
    for (const s of [-1, 0, 1]) k.box(0.54, 0.27, 0.02, mat(tint(c, 0.12), 0.6), s * 0.555, 0.14, 0.2, 0.008)
    k.box(0.4, 0.02, 0.2, mat(DARK, 0.4), 0, 0.44, 0)
    k.box(0.06, 0.08, 0.04, mat(DARK, 0.4), 0, 0.45, -0.02)
    k.box(1.28, 0.74, 0.04, mat('#15161a', 0.35), 0, 0.51, 0, 0.012)
    glow.color.set('#1b1e26'); glow.roughness = 0.25
    k.box(1.23, 0.69, 0.006, glow, 0, 0.535, 0.021, 0.002)
    return { at: [0, 0.9, 0.35], power: 2.6 }
  },
  rug(k, c) {
    k.box(2.4, 0.016, 1.6, mat(c, 1), 0, 0, 0, 0.007)
    k.box(2.2, 0.004, 1.4, mat(tint(c, -0.22), 1), 0, 0.0145, 0, 0.001)
    k.box(2.14, 0.004, 1.34, mat(tint(c, 0.12), 1), 0, 0.0165, 0, 0.001)
  },
  plant(k, c, _glow, _stretch, item) {
    k.cyl(0.17, 0.12, 0.3, mat('#d9d3c6', 0.6), 0, 0, 0)
    k.cyl(0.155, 0.155, 0.01, mat('#3a2c22'), 0, 0.295, 0)
    k.cyl(0.012, 0.018, 0.5, mat('#6b5136'), 0, 0.3, 0)
    const leaf = new THREE.SphereGeometry(1, 14, 10)
    for (let n = 0; n < 17; n++) {
      const a = n * 2.39996, t = n / 16, lean = 1.05 - t * 0.85
      const mesh = k.add(leaf, mat(tint(c, ((n % 4) - 1) * 0.08), 0.7), 0, 0, 0)
      mesh.scale.set(0.075, 0.2, 0.022)
      mesh.rotation.set(0, a, 0); mesh.rotateX(lean)
      const reach = Math.sin(lean) * 0.2 + 0.02
      mesh.position.set(Math.sin(a) * reach, 0.56 + t * 0.44 + Math.cos(lean) * 0.12, Math.cos(a) * reach)
    }
    if (variantOf(item) === 'small') for (const o of k.group.children) { o.position.multiplyScalar(0.46); o.scale.multiplyScalar(0.46) }
  },
  picture(k, c) {
    k.box(0.8, 0.6, 0.03, mat(WOOD, 0.5), 0, -0.3, 0.016, 0.008)
    k.box(0.74, 0.54, 0.01, mat(CREAM), 0, -0.27, 0.03, 0.002)
    k.box(0.6, 0.41, 0.006, mat(tint(c, 0.45)), 0, -0.205, 0.035, 0.001)
    const disc = k.cyl(0.1, 0.1, 0.004, mat(c), 0.1, 0.04, 0.04); disc.rotation.x = Math.PI / 2
    k.box(0.6, 0.13, 0.004, mat(tint(c, -0.35)), 0, -0.205, 0.039, 0.001)
  },
  floorLamp(k, _c, glow) {
    const metal = mat(DARK, 0.4, 0.5)
    k.cyl(0.14, 0.15, 0.025, metal)
    k.cyl(0.011, 0.011, 1.4, metal, 0, 0.02)
    lampShade(k, glow, 0.14, 0.21, 0.3, 1.28)
    return { at: [0, 1.4, 0], power: 5 }
  },
  tableLamp(k, _c, glow) {
    k.cyl(0.05, 0.075, 0.18, mat('#b8654a', 0.45))
    k.cyl(0.01, 0.01, 0.08, mat(BRASS, 0.35, 0.7), 0, 0.17)
    lampShade(k, glow, 0.085, 0.14, 0.2, 0.23)
    return { at: [0, 0.33, 0], power: 2.6 }
  },
  pendant(k, c, glow) {
    k.cyl(0.05, 0.05, 0.02, mat(DARK), 0, -0.02)
    k.cyl(0.005, 0.005, 0.56, mat(DARK), 0, -0.58)
    const shade = mat(c, 0.5); shade.side = THREE.DoubleSide
    k.cyl(0.05, 0.23, 0.22, shade, 0, -0.78, 0, true).castShadow = false
    glow.color.set('#fff6e8')
    k.ball(0.07, glow, 0, -0.77, 0).castShadow = false
    return { at: [0, -0.86, 0], power: 6 }
  },
  wallLight(k, _c, glow) {
    k.box(0.09, 0.15, 0.025, mat(BRASS, 0.35, 0.7), 0, -0.1, 0.012, 0.01)
    k.box(0.02, 0.02, 0.08, mat(BRASS, 0.35, 0.7), 0, -0.06, 0.05, 0.005)
    glow.side = THREE.DoubleSide
    k.cyl(0.07, 0.095, 0.2, glow, 0, -0.05, 0.1, true).castShadow = false
    return { at: [0, 0.05, 0.16], power: 2.4 }
  },
  window(k, c) {
    const m = mat(c, 0.6)
    const sky = new THREE.MeshBasicMaterial({ color: '#ffffff' }); sky.name = 'sky'
    k.box(1.3, 1.1, 0.01, sky, 0, -0.55, 0.01, 0.001).castShadow = false
    for (const s of [-1, 1]) { k.box(0.07, 1.2, 0.06, m, s * 0.665, -0.6, 0.03, 0.01); k.box(1.4, 0.07, 0.06, m, 0, s * 0.565 - 0.035, 0.03, 0.01) }
    k.box(0.04, 1.1, 0.045, m, 0, -0.55, 0.025, 0.006)
    k.box(1.5, 0.035, 0.13, m, 0, -0.635, 0.065, 0.01)
  },
  door(k, c) {
    k.box(0.92, 2.06, 0.04, mat(tint(c, -0.1), 0.7), 0, -1.03, 0.02, 0.008)
    k.box(0.8, 1.98, 0.03, mat(c, 0.6), 0, -1.03, 0.045, 0.008)
    for (const y of [-0.88, 0.02]) k.box(0.58, 0.78, 0.012, mat(tint(c, -0.07), 0.6), 0, y, 0.06, 0.005)
    k.box(0.11, 0.02, 0.025, mat(BRASS, 0.35, 0.7), 0.29, -0.03, 0.085, 0.009)
  },
  /** A compact panel radiator with a smart thermostat on its valve. */
  radiator(k, c, glow, [sx]) {
    const steel = mat(c, 0.45), slot = mat('#4a4d52', 0.8), pipe = mat('#d9d8d3', 0.35, 0.3), white = mat('#fbfbf9', 0.4)
    glow.roughness = 0.45
    k.box(0.98, 0.56, 0.02, steel, -0.05, -0.29, 0.025, 0.006)
    k.box(0.98, 0.58, 0.022, glow, -0.05, -0.3, 0.106, 0.008)
    // A longer radiator has more ribs, not wider ones.
    const ribs = Math.max(4, Math.round(27 * sx)), slats = Math.max(4, Math.round(32 * sx))
    const rib = new THREE.BoxGeometry(0.459 / ribs, 0.5, 0.012)
    for (let n = 0; n < ribs; n++) k.add(rib, glow, -0.504 + (n * 0.91) / (ribs - 1), -0.01, 0.119)
    // Side covers and the grille on top.
    for (const x of [-0.542, 0.442]) k.box(0.012, 0.58, 0.1, steel, x, -0.3, 0.066, 0.004)
    k.box(0.97, 0.008, 0.075, slot, -0.05, 0.272, 0.062, 0.002)
    const slat = new THREE.BoxGeometry(0.384 / slats, 0.01, 0.08)
    for (let n = 0; n < slats; n++) k.add(slat, steel, -0.515 + (n * 0.93) / (slats - 1), 0.284, 0.062)
    for (const z of [0.022, 0.102]) k.box(0.98, 0.016, 0.01, steel, -0.05, 0.276, z, 0.003)
    for (const x of [0.36, 0.41]) k.cyl(0.009, 0.009, 0.17, pipe, x, -0.46, 0.066)
    // Thermostat head, sideways on the valve, with its small display.
    const turned = (m: THREE.Mesh, x: number) => { m.position.set(x, 0.215, 0.066); m.rotation.z = Math.PI / 2 }
    turned(k.cyl(0.013, 0.013, 0.03, mat('#b9bcc0', 0.35, 0.7)), 0.458)
    turned(k.cyl(0.027, 0.027, 0.08, white), 0.512)
    turned(k.cyl(0.0275, 0.0275, 0.004, mat('#c9ccd0', 0.4)), 0.486)
    k.box(0.03, 0.016, 0.003, mat('#3b3f46', 0.3), 0.518, 0.207, 0.0925, 0.001)
    return { at: [-0.05, -0.05, 0.34], power: 0.6 }
  },
  sensor(k, c) {
    const face = k.cyl(0.062, 0.065, 0.028, mat(c, 0.4), 0, 0, 0.014); face.position.y = 0; face.rotation.x = Math.PI / 2
    const ring = k.cyl(0.04, 0.04, 0.004, mat('#3f6470', 0.4), 0, 0, 0.03); ring.position.y = 0; ring.rotation.x = Math.PI / 2
  },
}

export function build(item: Look): Built {
  const kit = new Kit()
  const glow = mat(item.color, 0.9)
  const result = BUILD[item.type](kit, item.color, glow, stretchOf(item), item)
  const built: Built = { group: kit.group, glowing: [] }
  if (CATALOG[item.type].emits && result) {
    const color = item.glow ?? WARM
    glow.emissive.set(color)
    glow.emissiveIntensity = 0
    built.glowing = [glow]
    built.light = new THREE.PointLight(color, result.power, 9, 1.7)
    built.light.position.set(...result.at)
    built.light.shadow.mapSize.set(1024, 1024)
    built.light.shadow.radius = 5
    built.light.shadow.normalBias = 0.03
    built.light.shadow.camera.near = 0.05
    built.light.visible = false
    kit.group.add(built.light)
  }
  return built
}

export function dispose(root: THREE.Object3D) {
  root.traverse((o) => {
    if (o instanceof THREE.PointLight) o.dispose()
    if (o instanceof THREE.Mesh || o instanceof THREE.LineSegments) { o.geometry.dispose(); for (const m of [o.material].flat()) m.dispose() }
  })
}
