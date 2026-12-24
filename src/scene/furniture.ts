import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { CATALOG, WARM, standardSize, stretchOf, type Item, type ItemType, type Size } from '../model'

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

type Look = Pick<Item, 'type' | 'color' | 'glow' | 'size' | 'seats'>
type Builder = (k: Kit, color: string, glow: THREE.MeshStandardMaterial, stretch: Size, item: Look) => { at: [number, number, number]; power: number } | void

const WOOD = '#8a5f3f', DARK = '#2b2d33', BRASS = '#b9925a', CREAM = '#f1ebdf'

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
    // Laptop, slightly left so there is room for a lamp on the right.
    const alu = mat('#aeb3ba', 0.4, 0.5)
    k.box(0.34, 0.016, 0.23, alu, -0.15, 0.74, 0.06, 0.007)
    k.box(0.34, 0.22, 0.014, alu, -0.15, 0.75, -0.08, 0.006).rotation.x = -0.25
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
    const spines = ['#c46f4b', '#3f6470', '#e3d9c4', '#d8a24a', '#6d7f5c', '#7d4a4a', '#8fa0b5']
    for (let shelf = 0; shelf < 6; shelf++) {
      const y = 0.03 + shelf * 0.357
      k.box(0.86, 0.03, 0.31, m, 0, y, 0, 0.006)
      if (shelf === 5) break
      let x = -0.4
      for (let n = 0; x < (shelf % 2 ? 0.05 : 0.3); n++) {
        const w = 0.034 + ((n * 7 + shelf * 5) % 4) * 0.009, h = 0.2 + ((n * 5 + shelf * 3) % 5) * 0.018
        k.box(w - 0.004, h, 0.2, mat(spines[(n * 3 + shelf) % spines.length]), x + w / 2, y + 0.03, 0.01, 0.004)
        x += w
      }
      if (shelf % 2) k.cyl(0.05, 0.065, 0.17, mat('#dfe5e0', 0.45), 0.25, y + 0.03, 0.02)
    }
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
  plant(k, c) {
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
