import * as THREE from 'three'
import { surfaceOf, hostOf, canStand, baseHeight, CATALOG, sizeOf, standardSize, stretchOf, TYPES, WALL_NAMES, WALLS, wallShown, wrapAngle, type FloorKind, type Item, type ItemType, type Mood, type Room, type Size, type Wall } from '../model'
import { useStore } from '../store'
import { isEntityId, isReading, type Layer, type Marker, type Weather } from '../export/yaml'
import { isWeather, SKIES, SKY_NAMES, type Sky } from '../weather'
import { build, dispose, type Built } from './furniture'
import { skyFor, useLive } from '../live'
import { skyTexture } from './sky'
import { closeUp, limitZoom, zoomAround, type Frame } from './zoom'

/** The corner view that new rooms start with. */
export const HOME_VIEW = { azimuth: 42, elevation: 32 }

const WALL = 0.12, SLAB = 0.14, GRID = 0.05
/** What stays of a wall that is out of the way, and how long it takes to go. */
const EDGE = 0.1, FADE_MS = 260, ZOOM_MS = 240

const MOODS: Record<Mood, { sky: string; ground: string; fill: number; sun: string; key: number; window: string }> = {
  day: { sky: '#ffffff', ground: '#cbb9a2', fill: 2.1, sun: '#fff1da', key: 2.3, window: '#cfe8fb' },
  dusk: { sky: '#a3a8dc', ground: '#5b4650', fill: 1.55, sun: '#ffb294', key: 1.0, window: '#f0a277' },
  night: { sky: '#6477bd', ground: '#2a2a45', fill: 0.7, sun: '#8ea6ff', key: 0.45, window: '#1c2850' },
}

function floorTexture(kind: FloorKind) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1024
  const g = canvas.getContext('2d')!
  let seed = 7
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  if (kind === 'carpet') {
    g.fillStyle = '#b9b2a9'; g.fillRect(0, 0, 1024, 1024)
    for (let i = 0; i < 60000; i++) { g.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,.09)' : 'rgba(40,30,30,.09)'; g.fillRect(rnd() * 1024, rnd() * 1024, 3, 3) }
  } else if (kind === 'tile') {
    g.fillStyle = '#a9aba6'; g.fillRect(0, 0, 1024, 1024)
    for (let x = 0; x < 4; x++) for (let y = 0; y < 4; y++) { g.fillStyle = `hsl(45 9% ${83 + rnd() * 5}%)`; g.fillRect(x * 256 + 3, y * 256 + 3, 250, 250) }
  } else {
    const [h, s, l] = kind === 'oak' ? [32, 40, 58] : [22, 36, 33]
    for (let row = 0; row < 8; row++) {
      const shift = rnd() * 512
      for (let n = -1; n < 3; n++) {
        const x = n * 512 + shift, y = row * 128
        // Same seed for wrapped planks would need bookkeeping; keep tone range small so the seam is invisible.
        g.fillStyle = `hsl(${h} ${s}% ${l + rnd() * 7 - 3.5}%)`; g.fillRect(x, y, 512, 128)
        g.strokeStyle = 'rgba(60,30,10,.07)'; g.lineWidth = 2
        for (let k = 0; k < 7; k++) { const gy = y + rnd() * 124; g.beginPath(); g.moveTo(x, gy); g.bezierCurveTo(x + 170, gy + rnd() * 10 - 5, x + 340, gy + rnd() * 10 - 5, x + 512, gy); g.stroke() }
        g.fillStyle = 'rgba(40,20,8,.4)'; g.fillRect(x, y, 3, 128)
      }
      g.fillStyle = 'rgba(40,20,8,.4)'; g.fillRect(0, row * 128, 1024, 3)
    }
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  return texture
}

/** Home Assistant rejects a dashboard save above 4 MB; stay clearly below it. */
export const MAX_BYTES = 3_200_000

interface Node extends Built { key: string; item: Item; shown: boolean }
export interface Rendered { base: string; weather?: Weather; layers: Layer[]; markers: Marker[]; aspect: number; bytes: number }

export class Engine {
  private renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
  private scene = new THREE.Scene()
  private camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 80)
  private hemi = new THREE.HemisphereLight()
  private sun = new THREE.DirectionalLight()
  private shell = new THREE.Group()
  private shellKey = ''
  /** The part of each wall that fades, with how much of it can be seen now. */
  private walls = {} as Record<Wall, { mesh: THREE.Mesh; materials: THREE.MeshStandardMaterial[]; seen: number }>
  /** Degrees the daylight has turned, so it always comes in over the hidden walls. */
  private skies = new Map<string, THREE.Texture>()
  private sunTurn: number | undefined
  private lastDraw = 0
  private turnFrame = 0
  private turnGoal: number | undefined
  private riseGoal: number | undefined
  private zoomed = 1
  /** The spot in the room that a close-up is centred on, so it stays in view while the room turns. */
  private focus?: THREE.Vector3
  private whole: Frame = { x: 0, y: 0, w: 1, h: 1 }
  private near: Frame = this.whole
  private glide?: { from: number; to: number; u: number; v: number; t: number }
  private touching = new Map<number, { x: number; y: number }>()
  private seenRoom = useStore.getState().opened
  private seenItem: string | null = null
  /** Called whenever the zoom has changed. */
  onZoom?: (zoom: number) => void
  private nodes = new Map<string, Node>()
  private outline = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: '#7fe0d0', depthTest: false, transparent: true }))
  private outlineType = ''
  private handles = [0, 1, 2].map(() => new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), new THREE.MeshBasicMaterial({ color: '#7fe0d0', depthTest: false, transparent: true, toneMapped: false })))
  private label = document.createElement('output')
  private ray = new THREE.Raycaster()
  private frame = 0
  private busy = false
  private queue: Promise<unknown> = Promise.resolve()
  private cleanup: (() => void)[] = []
  private drag: { fingers: true } | { pan: true; x: number; y: number } | { id: string; axis: number; grow: Size; start: number; x: number; y: number; dx: number; dy: number; saved: boolean } | { id: string; dx: number; dz: number; dy: number; height: number; saved: boolean; floor?: string } | { orbit: true; x: number; y: number; az: number; el: number; moved: boolean } | null = null

  constructor(private host: HTMLElement) {
    const { renderer, scene, sun } = this
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFShadowMap
    renderer.toneMapping = THREE.NeutralToneMapping
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    host.append(renderer.domElement)
    sun.castShadow = true
    sun.shadow.mapSize.set(2048, 2048)
    sun.shadow.radius = 5
    sun.shadow.normalBias = 0.03
    this.outline.renderOrder = 10
    for (const h of this.handles) { h.renderOrder = 11; h.visible = false }
    this.label.className = 'measure'; this.label.hidden = true
    host.append(this.label)
    scene.add(this.hemi, sun, sun.target, this.shell, this.outline, ...this.handles)

    const resize = new ResizeObserver(() => this.resize())
    resize.observe(host)
    const el = renderer.domElement
    const on = <K extends keyof WindowEventMap>(target: EventTarget, type: K, fn: (e: WindowEventMap[K]) => void) => {
      target.addEventListener(type, fn as EventListener)
      this.cleanup.push(() => target.removeEventListener(type, fn as EventListener))
    }
    on(el, 'pointerdown', (e) => this.down(e))
    on(window, 'pointermove', (e) => this.moveTo(e))
    on(window, 'pointerup', (e) => this.up(e))
    on(window, 'pointercancel', (e) => this.up(e))
    on(el, 'contextmenu', (e) => e.preventDefault())
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      // A pinch on a trackpad arrives as small steps with Ctrl.
      if (!this.drag) this.zoomBy(Math.exp(-THREE.MathUtils.clamp(e.deltaY * (e.deltaMode ? 16 : 1), -60, 60) * (e.ctrlKey ? 0.012 : 0.003)), this.local(e))
    }
    // Safari has its own events for a pinch on a trackpad.
    let scale = 1
    const pinch = (e: Event) => {
      e.preventDefault()
      const g = e as Event & { scale: number; clientX: number; clientY: number }, going = e.type === 'gesturechange'
      if (going && !this.touching.size) this.zoomBy(g.scale / scale, this.local(g))
      scale = going ? g.scale : 1
    }
    el.addEventListener('wheel', wheel, { passive: false })
    for (const type of ['gesturestart', 'gesturechange']) el.addEventListener(type, pinch)
    on(el, 'dblclick', (e) => {
      const item = this.hit(e)
      if (item && CATALOG[item.type].emits) useStore.getState().patch(item.id, { on: !item.on })
      else this.zoomBy(2, this.local(e), true)
    })
    this.cleanup.push(() => resize.disconnect(), useStore.subscribe(() => this.sync()), useLive.subscribe(() => this.sync()))
    this.resize()
    this.sync()
  }

  destroy() {
    cancelAnimationFrame(this.frame); cancelAnimationFrame(this.turnFrame)
    this.cleanup.forEach((fn) => fn())
    dispose(this.scene)
    this.skies.forEach((t) => t.dispose())
    this.renderer.dispose()
    this.renderer.domElement.remove()
    this.label.remove()
  }

  // --- scene ---------------------------------------------------------------

  private sync() {
    const { room, items, selected, opened } = useStore.getState()
    if (opened !== this.seenRoom) { this.seenRoom = opened; this.zoomed = 1; this.focus = this.glide = undefined; this.onZoom?.(1) }
    this.syncRoom(room)
    const alive = new Set(items.map((i) => i.id))
    for (const [id, node] of this.nodes) if (!alive.has(id)) { this.scene.remove(node.group); dispose(node.group); this.nodes.delete(id) }
    for (const item of items) {
      const stretch = stretchOf(item)
      const key = `${item.type}|${item.color}|${item.glow}|${item.seats}|${item.variant}|${item.type === 'radiator' ? stretch[0] : ''}`
      let node = this.nodes.get(item.id)
      if (node?.key !== key) {
        if (node) { this.scene.remove(node.group); dispose(node.group) }
        node = { ...build(item), key, item, shown: true }
        node.group.userData.id = item.id
        this.nodes.set(item.id, node)
        this.scene.add(node.group)
      }
      node.item = item
      const spin = item.wall ? WALLS[item.wall].spin : item.rot
      node.group.position.set(item.x, baseHeight(item, items, room), item.z)
      node.group.rotation.y = spin
      node.group.scale.set(...stretch)
    }
    this.glaze(room.sky ?? skyFor(useLive.getState().now?.condition, room.mood))
    this.applyLights((i) => i.on)
    const node = selected ? this.nodes.get(selected) : undefined
    this.outline.visible = !!node
    if (node) {
      const { mount } = CATALOG[node.item.type], [w, h, d] = sizeOf(node.item), shape = `${mount}|${w}|${h}|${d}`
      if (this.outlineType !== shape) {
        this.outline.geometry.dispose()
        this.outline.geometry = new THREE.EdgesGeometry(new THREE.BoxGeometry(w + 0.05, h + 0.03, d + 0.05))
        this.outline.geometry.translate(0, mount === 'wall' ? 0 : mount === 'ceiling' ? -h / 2 : h / 2, mount === 'wall' ? d / 2 : 0)
        this.outlineType = shape
      }
      this.outline.position.copy(node.group.position)
      this.outline.rotation.copy(node.group.rotation)
    }
    this.placeHandles()
    if (selected !== this.seenItem) {
      this.seenItem = selected
      // Something added or picked from a list may be outside a close-up.
      const at = node && !this.drag && this.zoomed > 1 && node.group.position.clone().project(this.camera)
      if (at && Math.max(Math.abs(at.x), Math.abs(at.y)) > 0.95) this.showAll()
    }
    this.invalidate()
  }

  /** Sets what the windows look out on: a kind of weather, a plain colour, or the time of day. */
  private glaze(view?: Sky | THREE.Color) {
    const { mood } = useStore.getState().room
    let map: THREE.Texture | null = null
    if (typeof view === 'string') {
      const key = `${view}|${mood}`
      if (!this.skies.has(key)) this.skies.set(key, skyTexture(view, mood))
      map = this.skies.get(key)!
    }
    for (const { group, item } of this.nodes.values()) if (item.type === 'window') group.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || (o.material as THREE.Material).name !== 'sky') return
      const pane = o.material as THREE.MeshBasicMaterial
      if (!pane.map !== !map) pane.needsUpdate = true
      pane.map = map
      pane.color.set(view instanceof THREE.Color ? view : map ? '#ffffff' : MOODS[mood].window)
    })
  }

  private syncRoom(room: Room) {
    const mood = MOODS[room.mood]
    this.hemi.color.set(mood.sky); this.hemi.groundColor.set(mood.ground); this.hemi.intensity = mood.fill
    this.sun.color.set(mood.sun); this.sun.intensity = mood.key
    const reach = Math.max(room.width, room.depth) * 0.9 + 1, cam = this.sun.shadow.camera
    if (cam.right !== reach) { cam.left = cam.bottom = -reach; cam.right = cam.top = reach; cam.updateProjectionMatrix() }

    const key = [room.width, room.depth, room.height, room.wall, room.floor].join()
    if (key !== this.shellKey) {
      this.shellKey = key
      this.shell.traverse((o) => { if (o instanceof THREE.Mesh) for (const m of [o.material].flat()) (m as THREE.MeshStandardMaterial).map?.dispose() })
      dispose(this.shell); this.shell.clear()
      const { width: w, depth: d, height: h } = room
      const add = (sx: number, sy: number, sz: number, material: THREE.Material, x: number, y: number, z: number) => {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), material)
        mesh.position.set(x, y, z); mesh.castShadow = mesh.receiveShadow = true
        this.shell.add(mesh)
        return mesh
      }
      const map = floorTexture(room.floor)
      map.repeat.set(w / 2, d / 2)
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ map, roughness: room.floor === 'carpet' ? 1 : 0.6 }))
      floor.rotation.x = -Math.PI / 2; floor.position.y = 0.001; floor.receiveShadow = true
      this.shell.add(floor)
      const edge = new THREE.MeshStandardMaterial({ color: '#dcd6cc', roughness: 0.9 })
      add(w + WALL * 2, SLAB, d + WALL * 2, edge, 0, -SLAB / 2, 0)
      const trim = new THREE.MeshStandardMaterial({ color: '#f3efe7', roughness: 0.7 })
      const top = new THREE.Color(room.wall).lerp(new THREE.Color('#fff'), 0.55)
      for (const name of WALL_NAMES) {
        const { axis, side } = WALLS[name], across = axis === 'x'
        // Cut faces are lighter so the walls read as a section through the room.
        const finish = () => {
          const paint = new THREE.MeshStandardMaterial({ color: room.wall, roughness: 0.95 }), cap = new THREE.MeshStandardMaterial({ color: top, roughness: 0.95 })
          return { materials: [paint, cap], faces: across ? [cap, cap, cap, paint, paint, paint] : [paint, paint, cap, paint, cap, cap] }
        }
        // The front and back walls include the corners.
        const part = (from: number, to: number, faces: THREE.Material[]) => {
          const at = side * ((across ? d : w) / 2 + WALL / 2), y = (from + to) / 2
          return across ? add(w + WALL * 2, to - from, WALL, faces as never, 0, y, at) : add(WALL, to - from, d, faces as never, at, y, 0)
        }
        part(0, EDGE, finish().faces)
        const { materials, faces } = finish()
        this.walls[name] = { mesh: part(EDGE, h, faces), materials, seen: this.walls[name]?.seen ?? +wallShown(name, room.azimuth) }
        const at = side * ((across ? d : w) / 2 - 0.009)
        if (across) add(w, 0.09, 0.018, trim, 0, 0.045, at); else add(0.018, 0.09, d, trim, at, 0.045, 0)
      }
    }
    this.frameRoom(room)
  }

  /** At most six lights cast shadows at once, because each one needs a texture slot. */
  private applyLights(isOn: (item: Item) => boolean) {
    let shadows = 0
    for (const node of this.nodes.values()) {
      if (!node.light) continue
      const lit = isOn(node.item)
      node.light.visible = lit
      const { heat } = CATALOG[node.item.type]
      node.light.castShadow = lit && !heat && shadows++ < 6
      for (const m of node.glowing) m.emissiveIntensity = lit ? (heat ? 0.34 : node.item.type === 'tv' ? 0.85 : 1.15) : 0
    }
  }

  /** The sides that can be pulled: the ones facing the viewer, so the far side stays put. */
  private grips(item: Item): { axis: number; grow: Size; at: THREE.Vector3; dir: THREE.Vector3 }[] {
    const { items, room } = useStore.getState(), { mount } = CATALOG[item.type], natural = standardSize(item), [w, h, d] = sizeOf(item)
    const turn = new THREE.Euler(0, item.wall ? WALLS[item.wall].spin : item.rot, 0)
    const view = this.camera.getWorldDirection(new THREE.Vector3()).negate()
    const middle = new THREE.Vector3(0, mount === 'wall' ? 0 : mount === 'ceiling' ? -h / 2 : h / 2, mount === 'wall' ? d / 2 : 0)
    const origin = new THREE.Vector3(item.x, baseHeight(item, items, room), item.z)
    return [w, h, d].flatMap((length, axis) => {
      // Too thin to pull by hand: rugs, pictures and the like still have a number field.
      if (natural[axis] < 0.05 || (axis === 2 && mount === 'wall')) return []
      const local = new THREE.Vector3().setComponent(axis, 1)
      const sign = axis === 1 ? (mount === 'ceiling' ? -1 : 1) : local.clone().applyEuler(turn).dot(view) < 0 ? -1 : 1
      const grow: Size = [0, 0, 0]; grow[axis] = sign
      return [{ axis, grow, dir: local.multiplyScalar(sign).applyEuler(turn), at: middle.clone().addScaledVector(new THREE.Vector3().setComponent(axis, sign), length / 2).applyEuler(turn).add(origin) }]
    })
  }

  private get perPixel() { return (this.camera.top - this.camera.bottom) / Math.max(1, this.host.clientHeight) }

  private screen(p: THREE.Vector3): [number, number] {
    const q = p.clone().project(this.camera)
    return [((q.x + 1) / 2) * this.host.clientWidth, ((1 - q.y) / 2) * this.host.clientHeight]
  }

  private placeHandles() {
    const { items, selected } = useStore.getState(), item = items.find((i) => i.id === selected)
    const grips = item && !this.busy ? this.grips(item) : [], unit = this.perPixel
    this.handles.forEach((handle, n) => {
      const grip = grips[n]
      handle.visible = !!grip
      if (grip) { handle.position.copy(grip.at).addScaledVector(grip.dir, 12 * unit); handle.scale.setScalar(6.5 * unit) }
    })
  }

  /** The handle under the pointer, with how far a metre along it moves on screen. */
  private gripAt(e: { clientX: number; clientY: number }) {
    const { items, selected } = useStore.getState(), item = items.find((i) => i.id === selected)
    if (!item) return
    const box = this.renderer.domElement.getBoundingClientRect(), px = e.clientX - box.left, py = e.clientY - box.top
    let best: { item: Item; axis: number; grow: Size; dx: number; dy: number } | undefined, near = 13
    this.grips(item).forEach((grip, n) => {
      const [x, y] = this.screen(this.handles[n].position), distance = Math.hypot(x - px, y - py)
      if (distance >= near) return
      const [a, b] = this.screen(grip.at), [c, d] = this.screen(grip.at.clone().add(grip.dir))
      near = distance; best = { item, axis: grip.axis, grow: grip.grow, dx: c - a, dy: d - b }
    })
    return best
  }

  /** Points the camera at the room and returns the picture's width divided by its height. */
  private frameRoom(room: Room, exportShape?: 'tight' | 'wide') {
    const az = THREE.MathUtils.degToRad(room.azimuth), el = THREE.MathUtils.degToRad(room.elevation)
    const target = new THREE.Vector3(0, room.height / 2, 0)
    this.camera.position.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(25).add(target)
    this.camera.lookAt(target)
    this.camera.updateMatrixWorld()
    const box = new THREE.Box3()
    const hw = room.width / 2 + WALL, hd = room.depth / 2 + WALL
    for (const x of [-hw, hw]) for (const z of [-hd, hd]) for (const y of [-SLAB, room.height]) box.expandByPoint(new THREE.Vector3(x, y, z).applyMatrix4(this.camera.matrixWorldInverse))
    const pad = exportShape ? 0.06 : 0.45
    let w = box.max.x - box.min.x + pad * 2, h = box.max.y - box.min.y + pad * 2
    const cx = (box.max.x + box.min.x) / 2, cy = (box.max.y + box.min.y) / 2
    const aspect = w / h
    // Full-screen dashboards stretch the card to the window's width, so a wide picture avoids scrolling.
    if (exportShape === 'wide') w = Math.max(w, h * 1.85)
    if (!exportShape) {
      const view = this.host.clientWidth / Math.max(1, this.host.clientHeight)
      if (view > aspect) w = h * view; else h = w / view
    }
    const all = { x: cx, y: cy, w, h }
    // Pictures always show the whole room.
    if (exportShape) this.show(all)
    else {
      this.whole = all
      const at = this.focus?.clone().applyMatrix4(this.camera.matrixWorldInverse)
      this.show(this.near = closeUp(all, this.zoomed, at?.x ?? cx, at?.y ?? cy))
    }
    return w / h
  }

  private show({ x, y, w, h }: Frame) {
    Object.assign(this.camera, { left: x - w / 2, right: x + w / 2, top: y + h / 2, bottom: y - h / 2 })
    this.camera.updateProjectionMatrix()
    this.placeHandles()
  }

  /** Zooms around a point of the picture, given in CSS pixels, or around its middle. */
  zoomBy(factor: number, at?: { x: number; y: number }, smooth = false) {
    const { clientWidth: w, clientHeight: h } = this.host, to = limitZoom((smooth && this.glide ? this.glide.to : this.zoomed) * factor)
    if (this.busy || !w || !h || (to === this.zoomed && !this.glide)) return
    const u = at ? at.x / w : 0.5, v = at ? at.y / h : 0.5
    this.glide = smooth ? { from: this.zoomed, to, u, v, t: 0 } : undefined
    if (!smooth) this.zoomTo(to, u, v)
    this.invalidate()
  }
  private showAll() { this.zoomBy(0, undefined, true) }

  /** Moves a close-up along with the pointer, in CSS pixels. */
  pan(dx: number, dy: number) {
    if (this.busy || this.zoomed === 1) return
    this.glide = undefined
    const { near } = this
    this.centre({ ...near, x: near.x - (dx / this.host.clientWidth) * near.w, y: near.y + (dy / this.host.clientHeight) * near.h })
    this.invalidate()
  }

  private zoomTo(zoom: number, u: number, v: number) {
    const next = zoomAround(this.whole, this.near, zoom, u, v)
    this.zoomed = zoom
    this.centre(next)
    this.onZoom?.(zoom)
  }

  /** Finds what is in the middle of the picture: something low in the room, or else the wall behind it. */
  private centre({ x, y }: Frame) {
    this.show(this.near = closeUp(this.whole, this.zoomed, x, y))
    if (this.zoomed === 1) { this.focus = undefined; return }
    const { room } = useStore.getState(), p = new THREE.Vector3(this.near.x, this.near.y, -25).applyMatrix4(this.camera.matrixWorld), d = this.camera.getWorldDirection(new THREE.Vector3())
    const sides = ([[p.x, d.x, room.width], [p.z, d.z, room.depth]] as const).map(([at, by, size]) => [(-size / 2 - at) / by, (size / 2 - at) / by].sort((a, b) => a - b))
    const enter = Math.max(sides[0][0], sides[1][0]), leave = Math.min(sides[0][1], sides[1][1])
    this.focus = p.addScaledVector(d, enter <= leave ? Math.min(leave, Math.max(enter, (0.4 - p.y) / d.y)) : 0)
  }

  /** Back to the corner view that new rooms start with, showing the whole room. */
  goHome() {
    const { room } = useStore.getState()
    this.showAll()
    if (this.turnGoal !== undefined || room.azimuth !== HOME_VIEW.azimuth || room.elevation !== HOME_VIEW.elevation) this.turnTo(HOME_VIEW.azimuth, true, HOME_VIEW.elevation)
  }

  private resize() {
    if (this.busy || !this.host.clientWidth) return
    this.renderer.setSize(this.host.clientWidth, this.host.clientHeight)
    this.frameRoom(useStore.getState().room)
    this.renderer.render(this.scene, this.camera)
  }

  private invalidate() {
    if (this.busy) return
    cancelAnimationFrame(this.frame)
    this.frame = requestAnimationFrame(this.draw)
  }

  private draw = (now: number) => {
    const ms = this.lastDraw ? Math.min(50, now - this.lastDraw) : 16, { glide } = this
    let moving = this.settle(ms)
    if (glide) {
      glide.t = matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : Math.min(1, glide.t + ms / ZOOM_MS)
      this.zoomTo(glide.t === 1 ? glide.to : glide.from * (glide.to / glide.from) ** (1 - (1 - glide.t) ** 3), glide.u, glide.v)
      if (glide.t === 1) this.glide = undefined; else moving = true
    }
    this.renderer.render(this.scene, this.camera)
    this.lastDraw = moving ? now : 0
    if (moving) this.frame = requestAnimationFrame(this.draw)
  }

  /** Moves walls and daylight towards where the viewing angle wants them. Returns whether there is more to do. */
  private settle(ms: number): boolean {
    const { room, selected } = useStore.getState()
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) ms = Infinity
    let moving = false
    for (const name of WALL_NAMES) {
      const wall = this.walls[name], goal = wallShown(name, room.azimuth) ? 1 : 0
      const gap = goal - wall.seen, step = ms / FADE_MS
      wall.seen = Math.abs(gap) <= step ? goal : wall.seen + Math.sign(gap) * step
      if (wall.seen !== goal) moving = true
      wall.mesh.visible = wall.seen > 0
      for (const m of wall.materials) {
        if (m.transparent !== wall.seen < 1) { m.transparent = wall.seen < 1; m.needsUpdate = true }
        m.opacity = wall.seen
      }
    }
    for (const node of this.nodes.values()) {
      const { wall, id } = node.item
      // The selected item stays in sight, so it can still be found and moved.
      const shown = !wall || this.walls[wall].seen > 0.5 || (id === selected && !this.busy)
      if (shown === node.shown) continue
      node.shown = shown
      // Only its body goes: a lamp on a hidden wall still lights the room.
      node.group.traverse((o) => { if (o instanceof THREE.Mesh) o.visible = shown })
    }
    const goal = Math.floor(wrapAngle(room.azimuth) / 90) * 90, now = this.sunTurn ?? goal
    const gap = wrapAngle(goal - now + 180) - 180, step = (ms / FADE_MS) * 90
    this.sunTurn = Math.abs(gap) <= step ? goal : now + Math.sign(gap) * step
    if (this.sunTurn !== goal) moving = true
    const a = THREE.MathUtils.degToRad(this.sunTurn), x = room.width * 0.55, z = room.depth * 0.9
    this.sun.position.set(x * Math.cos(a) + z * Math.sin(a), 6.5, z * Math.cos(a) - x * Math.sin(a))
    return moving
  }

  /** Turns the room a quarter at a time; quick presses add up. */
  turn(quarters: number) { this.turnTo((this.turnGoal ?? useStore.getState().room.azimuth) + quarters * 90) }

  /** Turns the room smoothly to an angle in degrees. Records one undo step unless told not to. */
  turnTo(goal: number, record = true, rise = this.riseGoal ?? useStore.getState().room.elevation) {
    const { room, checkpoint, setRoom } = useStore.getState()
    if (record && this.turnGoal === undefined) checkpoint()
    cancelAnimationFrame(this.turnFrame)
    this.turnGoal = goal; this.riseGoal = rise
    const from = goal - (wrapAngle(goal - room.azimuth + 180) - 180), start = performance.now()
    const time = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 420
    const go = (now: number) => {
      const t = time ? THREE.MathUtils.clamp((now - start) / time, 0, 1) : 1
      if (t === 1) this.turnGoal = this.riseGoal = undefined
      const part = 1 - (1 - t) ** 3
      setRoom({ azimuth: wrapAngle(t === 1 ? goal : from + (goal - from) * part), elevation: room.elevation + (rise - room.elevation) * part })
      if (t < 1) this.turnFrame = requestAnimationFrame(go)
    }
    this.turnFrame = requestAnimationFrame(go)
  }

  private stopTurning() { cancelAnimationFrame(this.turnFrame); this.turnGoal = this.riseGoal = undefined }

  // --- pointer -------------------------------------------------------------

  private local(e: { clientX: number; clientY: number }) {
    const box = this.renderer.domElement.getBoundingClientRect()
    return { x: e.clientX - box.left, y: e.clientY - box.top }
  }

  /** The middle between two fingers, and how far apart they are. */
  private spread() {
    const [a, b] = [...this.touching.values()]
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, far: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)) }
  }

  private aim(e: { clientX: number; clientY: number }) {
    const r = this.renderer.domElement.getBoundingClientRect()
    this.ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), this.camera)
    return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom
  }

  private hit(e: { clientX: number; clientY: number }): Item | undefined {
    this.aim(e)
    const groups = [...this.nodes.values()].filter((n) => n.shown).map((n) => n.group)
    let object: THREE.Object3D | null = this.ray.intersectObjects(groups, true)[0]?.object ?? null
    while (object && !object.userData.id) object = object.parent
    return object ? this.nodes.get(object.userData.id)?.item : undefined
  }

  private onPlane(normal: THREE.Vector3, constant: number) {
    return this.ray.ray.intersectPlane(new THREE.Plane(normal, constant), new THREE.Vector3())
  }

  /** The wall in view that the pointer is over, or nearest to. */
  private wallAt(room: Room, only?: Wall) {
    let best: { wall: Wall; point: THREE.Vector3 } | undefined, least = Infinity
    for (const wall of only ? [only] : WALL_NAMES.filter((w) => wallShown(w, room.azimuth))) {
      const { axis, side } = WALLS[wall], across = axis === 'x'
      const point = this.onPlane(across ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0), (-side * (across ? room.depth : room.width)) / 2)
      if (!point) continue
      const outside = Math.max(0, Math.abs(point[axis]) - (across ? room.width : room.depth) / 2)
      if (outside < least) { least = outside; best = { wall, point } }
    }
    return best
  }

  private down(e: PointerEvent) {
    if (e.isPrimary) this.touching.clear()
    this.touching.set(e.pointerId, this.local(e))
    if (!e.isPrimary) {
      // From the second finger on it is a pinch, which neither turns the room nor moves furniture.
      if (this.touching.size === 2) { this.drag = { fingers: true }; this.label.hidden = true }
      return
    }
    const pans = e.button === 2 || (e.button === 0 && e.shiftKey)
    if (e.button !== 0 && !pans) return
    this.stopTurning()
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    if (pans) { this.drag = { pan: true, x: e.clientX, y: e.clientY }; return }
    const grip = this.gripAt(e)
    if (grip) {
      this.drag = { id: grip.item.id, axis: grip.axis, grow: grip.grow, start: sizeOf(grip.item)[grip.axis], x: e.clientX, y: e.clientY, dx: grip.dx, dy: grip.dy, saved: false }
      this.measure(e)
      return
    }
    const item = this.hit(e), { room, select } = useStore.getState()
    if (!item) {
      this.drag = { orbit: true, x: e.clientX, y: e.clientY, az: room.azimuth, el: room.elevation, moved: false }
      return
    }
    // It was clicked, so it is in view already.
    this.seenItem = item.id
    select(item.id)
    // Drag on the plane through the point that was grabbed, so the item stays under the pointer.
    // For things that can stand on a table, `height` is measured from their own foot.
    const { items } = useStore.getState(), foot = canStand(item) ? baseHeight(item, items, room) : 0
    const grabbed = this.ray.intersectObject(this.nodes.get(item.id)!.group, true)[0].point
    this.drag = item.wall
      ? { id: item.id, dx: item.x - grabbed.x, dz: item.z - grabbed.z, dy: item.y - grabbed.y, height: 0, saved: false }
      : { id: item.id, dx: item.x - grabbed.x, dz: item.z - grabbed.z, dy: 0, height: grabbed.y - foot, saved: false, floor: hostOf(item, items) ? undefined : item.variant }
  }

  private moveTo(e: PointerEvent) {
    const { drag } = this, s = useStore.getState()
    if (!drag) {
      if (e.target !== this.renderer.domElement) return
      const grip = this.gripAt(e)
      this.renderer.domElement.style.cursor = !grip ? (this.hit(e) ? 'grab' : 'default') : Math.abs(grip.dx) < 1 ? 'ns-resize' : grip.dx * grip.dy > 0 ? 'nwse-resize' : 'nesw-resize'
      return
    }
    if ('fingers' in drag) {
      if (!this.touching.has(e.pointerId)) return
      const was = this.touching.size === 2 && this.spread()
      this.touching.set(e.pointerId, this.local(e))
      if (was) { const is = this.spread(); this.pan(is.x - was.x, is.y - was.y); this.zoomBy(is.far / was.far, is) }
      return
    }
    if ('pan' in drag) {
      this.pan(e.clientX - drag.x, e.clientY - drag.y)
      drag.x = e.clientX; drag.y = e.clientY
      this.renderer.domElement.style.cursor = 'move'
      return
    }
    if ('axis' in drag) {
      const item = s.items.find((i) => i.id === drag.id)
      if (!item) return
      const pulled = ((e.clientX - drag.x) * drag.dx + (e.clientY - drag.y) * drag.dy) / (drag.dx ** 2 + drag.dy ** 2)
      const step = drag.start < 0.5 ? 0.01 : GRID, size = [...sizeOf(item)] as Size
      const next = Math.round((drag.start + pulled) / step) * step
      if (!drag.saved && Math.abs(next - drag.start) < step * 0.75) return
      if (!drag.saved) { s.checkpoint(); drag.saved = true }
      size[drag.axis] = next
      s.resize(item.id, size, drag.grow)
      this.measure(e)
      return
    }
    if ('orbit' in drag) {
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y
      if (!drag.moved && Math.hypot(dx, dy) < 4) return
      if (!drag.moved) { drag.moved = true; s.checkpoint() }
      s.setRoom({ azimuth: wrapAngle(drag.az - dx * 0.35), elevation: THREE.MathUtils.clamp(drag.el + dy * 0.2, 15, 65) })
      return
    }
    this.aim(e)
    const item = s.items.find((i) => i.id === drag.id)
    if (!item) return
    const snap = (v: number) => Math.round(v / GRID) * GRID
    let patch: Partial<Item> | undefined
    if (item.wall) {
      // An item on a hidden wall stays on it, because the walls in view are behind it.
      const on = this.wallAt(s.room, wallShown(item.wall, s.room.azimuth) ? undefined : item.wall), { axis } = WALLS[item.wall]
      if (on) patch = { wall: on.wall, x: snap(on.point.x + (axis === 'x' ? drag.dx : 0)), z: snap(on.point.z + (axis === 'z' ? drag.dz : 0)), y: snap(on.point.y + drag.dy) }
    } else {
      const over = (height: number) => {
        const p = this.onPlane(new THREE.Vector3(0, 1, 0), -drag.height - height)
        return p && { x: snap(p.x + drag.dx), z: snap(p.z + drag.dz) }
      }
      // A table top under the pointer comes before the floor behind it.
      const tops = canStand(item) ? s.items.filter((i) => i.id !== item.id && surfaceOf(i)).sort((a, b) => surfaceOf(b) - surfaceOf(a)) : []
      for (const table of tops) {
        const at = over(surfaceOf(table))
        if (at && hostOf({ ...item, ...at }, [table])) { patch = at; break }
      }
      patch ??= over(0) ?? undefined
    }
    if (!patch) return
    if (!drag.saved) {
      if (Math.abs((patch.x ?? item.x) - item.x) + Math.abs((patch.z ?? item.z) - item.z) + Math.abs((patch.y ?? item.y) - item.y) < GRID * 0.9) return
      s.checkpoint(); drag.saved = true
    }
    this.renderer.domElement.style.cursor = 'grabbing'
    s.move(item.id, patch)
    // A plant takes the size that suits where it stands, unless someone gave it a size of its own.
    if (item.type === 'plant' && !item.size) {
      const { items } = useStore.getState(), on = !!hostOf(items.find((i) => i.id === item.id)!, items)
      if (on !== !!hostOf(item, s.items)) s.setVariant(item.id, on ? 'small' : (drag.floor ?? 'tall'), false)
    }
  }

  private up(e: PointerEvent) {
    this.touching.delete(e.pointerId)
    if (this.drag && 'fingers' in this.drag && this.touching.size) return
    if (this.drag && 'orbit' in this.drag && !this.drag.moved) useStore.getState().select(null)
    this.drag = null
    this.label.hidden = true
  }

  /** Shows the size next to the pointer while a handle is pulled. */
  private measure(e: { clientX: number; clientY: number }) {
    const { drag } = this
    if (!drag || !('axis' in drag)) return
    const item = useStore.getState().items.find((i) => i.id === drag.id), box = this.host.getBoundingClientRect()
    if (!item) return
    this.label.textContent = `${['Width', 'Height', 'Depth'][drag.axis]} ${Math.round(sizeOf(item)[drag.axis] * 100)} cm`
    this.label.style.translate = `${e.clientX - box.left + 16}px ${e.clientY - box.top - 34}px`
    this.label.hidden = false
  }

  /** Called while a catalogue tile is dragged; creates the item once the pointer is over the room. */
  dropIn(type: ItemType, e: PointerEvent): boolean {
    if (!this.aim(e)) return false
    const { room, add } = useStore.getState(), { mount } = CATALOG[type]
    const height = mount === 'ceiling' ? room.height - 0.7 : 0
    const on = mount === 'wall' ? this.wallAt(room) : undefined
    const p = on?.point ?? this.onPlane(new THREE.Vector3(0, 1, 0), -height)
    if (!p) return false
    const id = add(type, on ? { wall: on.wall, x: p.x, y: p.y, z: p.z } : { x: p.x, z: p.z })
    this.drag = { id, dx: 0, dz: 0, dy: 0, height, saved: true }
    this.moveTo(e)
    return true
  }

  // --- output --------------------------------------------------------------

  /** Catalogue pictures, drawn once with the same models as the room. */
  thumbnails(): Record<ItemType, string> {
    const size = 168, out = {} as Record<ItemType, string>
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    renderer.setSize(size, size)
    renderer.toneMapping = THREE.NeutralToneMapping
    const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 40)
    const sun = new THREE.DirectionalLight('#fff4e4', 2.4)
    sun.position.set(3, 6, 5)
    scene.add(new THREE.HemisphereLight('#ffffff', '#b9a894', 1.9), sun)
    for (const type of TYPES) {
      const { group, glowing } = build({ type, color: CATALOG[type].color, glow: CATALOG[type].emits ? '#ffcf96' : undefined })
      glowing.forEach((m) => { m.emissiveIntensity = type === 'tv' ? 0 : 0.45 })
      scene.add(group)
      const bounds = new THREE.Box3().setFromObject(group), centre = bounds.getCenter(new THREE.Vector3())
      camera.position.copy(centre).add(new THREE.Vector3(9, 7, 12)); camera.lookAt(centre); camera.updateMatrixWorld()
      const view = bounds.applyMatrix4(camera.matrixWorldInverse).getSize(new THREE.Vector3())
      const r = Math.max(view.x, view.y) * 0.47
      Object.assign(camera, { left: -r, right: r, top: r, bottom: -r }); camera.updateProjectionMatrix()
      renderer.render(scene, camera)
      out[type] = renderer.domElement.toDataURL()
      scene.remove(group); dispose(group)
    }
    renderer.dispose(); renderer.forceContextLoss()
    return out
  }

  /**
   * Renders the room once with every connected light off, then one layer per entity holding
   * only the light it adds. Layers are inverted "screen" blends: base + layer = lit room.
   */
  render(shape: 'tight' | 'wide', width = shape === 'wide' ? 1920 : 1280, quality = 0.86): Promise<Rendered> {
    // One at a time: every render shares the same canvas and lights.
    const run = this.queue.then(() => this.renderLayers(shape, width, quality))
    this.queue = run.catch(() => {})
    return run
  }

  /** Lowers the quality when a room with many lights would be too big to save. */
  async renderToFit(shape: 'tight' | 'wide'): Promise<Rendered> {
    const full = await this.render(shape)
    return full.bytes > MAX_BYTES ? this.render(shape, 1000, 0.72) : full
  }

  private async renderLayers(shape: 'tight' | 'wide', width: number, quality: number): Promise<Rendered> {
    const { room, items } = useStore.getState()
    this.busy = true
    cancelAnimationFrame(this.frame)
    const outlined = this.outline.visible, ratio = this.renderer.getPixelRatio()
    try {
      this.outline.visible = false
      this.stopTurning()
      this.settle(Infinity)
      const aspect = this.frameRoom(room, shape)
      const height = Math.round(width / aspect)
      this.renderer.setPixelRatio(1)
      this.renderer.setSize(width * 2, height * 2, false)
      const canvas = document.createElement('canvas')
      canvas.width = width; canvas.height = height
      const g = canvas.getContext('2d', { willReadFrequently: true })!
      g.imageSmoothingQuality = 'high'
      const shoot = (lit: (i: Item) => boolean) => {
        this.applyLights(lit)
        this.renderer.render(this.scene, this.camera)
        g.clearRect(0, 0, width, height)
        g.drawImage(this.renderer.domElement, 0, 0, width, height)
        return g.getImageData(0, 0, width, height)
      }
      const encode = (opaque: boolean) => {
        const webp = canvas.toDataURL('image/webp', quality)
        // Safari cannot write WebP and silently returns PNG.
        return webp.startsWith('data:image/webp') || !opaque ? webp : canvas.toDataURL('image/jpeg', quality)
      }
      const linked = (i: Item) => isEntityId(i.entity)
      // Lights without an entity can never change, so they are painted in as they look now.
      // The same goes for ones that only show a reading, such as a printer's progress.
      const switched = (i: Item) => linked(i) && !isReading(i.entity)
      const fixed = (i: Item) => !switched(i) && i.on
      const outside = isWeather(room.weather) ? room.weather! : ''
      // With live weather, the picture below it is only seen while the weather is unknown.
      this.glaze(outside ? undefined : room.sky)
      const dark = shoot(fixed)
      const base = encode(false)
      const layers: Layer[] = []
      for (const entity of new Set(items.filter((i) => CATALOG[i.type].emits && switched(i)).map((i) => i.entity))) {
        await new Promise((r) => setTimeout(r))
        const lit = shoot((i) => fixed(i) || i.entity === entity)
        const a = dark.data, b = lit.data
        for (let p = 0; p < b.length; p += 4) {
          for (let c = p; c < p + 3; c++) b[c] = a[c] >= 255 ? 0 : (Math.max(0, b[c] - a[c]) / (255 - a[c])) * a[p + 3]
          b[p + 3] = 255
        }
        g.putImageData(lit, 0, 0)
        layers.push({ entity, image: encode(true) })
      }
      const weather = outside ? await this.renderWeather(outside, () => shoot(fixed), (d) => { g.putImageData(d, 0, 0); return encode(false) }) : undefined
      // Keeps controls near a corner from being cut off by the card's edge.
      const inset = (v: number) => THREE.MathUtils.clamp(v, 0.06, 0.94)
      // On the sill, so the view stays clear. `across` runs from -0.5 to 0.5 over the window's width.
      const sill = (i: Item, across: number) => {
        const { axis, along } = WALLS[i.wall ?? 'back'], [w, h] = sizeOf(i), p = new THREE.Vector3(i.x, i.y - h / 2, i.z)
        p[axis] += across * w * along
        return p.project(this.camera)
      }
      const markers = items.filter((i) => linked(i) && (!i.wall || wallShown(i.wall, room.azimuth))).map((item): Marker => {
        const def = CATALOG[item.type]
        const p = weather && item.type === 'window' ? sill(item, -0.27) : new THREE.Vector3(item.x, baseHeight(item, items, room) + def.anchor * stretchOf(item)[1], item.z).project(this.camera)
        return { entity: item.entity, left: inset((p.x + 1) / 2), top: inset((1 - p.y) / 2), icon: def.icon }
      })
      if (weather) {
        // The temperature goes on the biggest window in view, beside that window's own icon.
        const area = (i: Item) => sizeOf(i)[0] * sizeOf(i)[1]
        const pane = items.filter((i) => i.type === 'window' && wallShown(i.wall ?? 'back', room.azimuth)).sort((a, b) => area(b) - area(a))[0]
        const p = sill(pane, linked(pane) ? 0.27 : 0)
        markers.push({ entity: weather.entity, left: inset((p.x + 1) / 2), top: inset((1 - p.y) / 2), outside: true })
      }
      const sky = Object.entries(weather?.images ?? {}).reduce((n, [k, image]) => n + image.length * SKIES[k as Sky].states.length, 0)
      return { base, weather, layers, markers, aspect, bytes: base.length + sky + layers.reduce((n, l) => n + l.image.length, 0) }
    } finally {
      this.outline.visible = outlined
      this.renderer.setPixelRatio(ratio)
      this.busy = false
      this.sync()
      this.resize()
    }
  }

  /** One picture per kind of weather, holding only the window panes. Nothing if no pane can be seen. */
  private async renderWeather(entity: string, shoot: () => ImageData, encode: (d: ImageData) => string): Promise<Weather | undefined> {
    // Black and white panes differ only where glass is in view, which gives a mask with soft edges.
    this.glaze(new THREE.Color(0, 0, 0)); const black = shoot().data
    this.glaze(new THREE.Color(1, 1, 1)); const white = shoot().data
    let full = 0
    for (let p = 0; p < black.length; p += 4) full = Math.max(full, white[p] - black[p])
    if (full < 40) return
    const glass: number[] = []
    for (let p = 0; p < black.length; p += 4) if (white[p] - black[p] > 2) glass.push(p)
    const images: Weather['images'] = {}
    for (const sky of SKY_NAMES) {
      await new Promise((r) => setTimeout(r))
      this.glaze(sky)
      const lit = shoot().data, out = new ImageData(this.renderer.domElement.width / 2, this.renderer.domElement.height / 2)
      for (const p of glass) {
        const a = Math.min(1, (white[p] - black[p]) / full)
        for (let c = p; c < p + 3; c++) out.data[c] = (lit[c] - black[c]) / a
        out.data[p + 3] = a * 255
      }
      images[sky] = encode(out)
    }
    return { entity, images }
  }
}
