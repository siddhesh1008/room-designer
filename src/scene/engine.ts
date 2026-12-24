import * as THREE from 'three'
import { baseHeight, CATALOG, sizeOf, standardSize, stretchOf, TYPES, type FloorKind, type Item, type ItemType, type Mood, type Room, type Size } from '../model'
import { useStore } from '../store'
import { isEntityId, type Layer, type Marker } from '../export/yaml'
import { build, dispose, type Built } from './furniture'

const WALL = 0.12, SLAB = 0.14, GRID = 0.05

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

interface Node extends Built { key: string; item: Item }
export interface Rendered { base: string; layers: Layer[]; markers: Marker[]; aspect: number; bytes: number }

export class Engine {
  private renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
  private scene = new THREE.Scene()
  private camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 80)
  private hemi = new THREE.HemisphereLight()
  private sun = new THREE.DirectionalLight()
  private shell = new THREE.Group()
  private shellKey = ''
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
  private drag: { id: string; axis: number; grow: Size; start: number; x: number; y: number; dx: number; dy: number; saved: boolean } | { id: string; dx: number; dz: number; dy: number; height: number; saved: boolean } | { orbit: true; x: number; y: number; az: number; el: number; moved: boolean } | null = null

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
    on(window, 'pointerup', () => this.up())
    on(window, 'pointercancel', () => this.up())
    on(el, 'dblclick', (e) => {
      const item = this.hit(e)
      if (item && CATALOG[item.type].emits) useStore.getState().patch(item.id, { on: !item.on })
    })
    this.cleanup.push(() => resize.disconnect(), useStore.subscribe(() => this.sync()))
    this.resize()
    this.sync()
  }

  destroy() {
    cancelAnimationFrame(this.frame)
    this.cleanup.forEach((fn) => fn())
    dispose(this.scene)
    this.renderer.dispose()
    this.renderer.domElement.remove()
    this.label.remove()
  }

  // --- scene ---------------------------------------------------------------

  private sync() {
    const { room, items, selected } = useStore.getState()
    this.syncRoom(room)
    const alive = new Set(items.map((i) => i.id))
    for (const [id, node] of this.nodes) if (!alive.has(id)) { this.scene.remove(node.group); dispose(node.group); this.nodes.delete(id) }
    for (const item of items) {
      const stretch = stretchOf(item)
      const key = `${item.type}|${item.color}|${item.glow}|${item.seats}|${item.type === 'radiator' ? stretch[0] : ''}`
      let node = this.nodes.get(item.id)
      if (node?.key !== key) {
        if (node) { this.scene.remove(node.group); dispose(node.group) }
        node = { ...build(item), key, item }
        node.group.userData.id = item.id
        this.nodes.set(item.id, node)
        this.scene.add(node.group)
      }
      node.item = item
      const spin = item.wall ? (item.wall === 'left' ? Math.PI / 2 : 0) : item.rot
      node.group.position.set(item.x, baseHeight(item, items, room), item.z)
      node.group.rotation.y = spin
      node.group.scale.set(...stretch)
      node.group.traverse((o) => { if (o instanceof THREE.Mesh && (o.material as THREE.Material).name === 'sky') (o.material as THREE.MeshBasicMaterial).color.set(MOODS[room.mood].window) })
    }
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
    this.invalidate()
  }

  private syncRoom(room: Room) {
    const mood = MOODS[room.mood]
    this.hemi.color.set(mood.sky); this.hemi.groundColor.set(mood.ground); this.hemi.intensity = mood.fill
    this.sun.color.set(mood.sun); this.sun.intensity = mood.key
    this.sun.position.set(room.width * 0.55, 6.5, room.depth * 0.9)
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
      add(w + WALL, SLAB, d + WALL, edge, -WALL / 2, -SLAB / 2, -WALL / 2)
      const paint = new THREE.MeshStandardMaterial({ color: room.wall, roughness: 0.95 })
      const cap = new THREE.MeshStandardMaterial({ color: new THREE.Color(room.wall).lerp(new THREE.Color('#fff'), 0.55), roughness: 0.95 })
      // Cut faces are lighter so the walls read as a section through the room.
      add(w + WALL, h, WALL, paint, -WALL / 2, h / 2, -d / 2 - WALL / 2).material = [cap, paint, cap, paint, paint, paint] as never
      add(WALL, h, d, paint, -w / 2 - WALL / 2, h / 2, 0).material = [paint, paint, cap, paint, cap, paint] as never
      const trim = new THREE.MeshStandardMaterial({ color: '#f3efe7', roughness: 0.7 })
      add(w, 0.09, 0.018, trim, 0, 0.045, -d / 2 + 0.009)
      add(0.018, 0.09, d, trim, -w / 2 + 0.009, 0.045, 0)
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
    const turn = new THREE.Euler(0, item.wall ? (item.wall === 'left' ? Math.PI / 2 : 0) : item.rot, 0)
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
    for (const x of [-room.width / 2 - WALL, room.width / 2]) for (const z of [-room.depth / 2 - WALL, room.depth / 2]) for (const y of [-SLAB, room.height]) {
      // The front corner has no wall, so only the floor matters there.
      if (y > 0 && x > 0 && z > 0) continue
      box.expandByPoint(new THREE.Vector3(x, y, z).applyMatrix4(this.camera.matrixWorldInverse))
    }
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
    Object.assign(this.camera, { left: cx - w / 2, right: cx + w / 2, top: cy + h / 2, bottom: cy - h / 2 })
    this.camera.updateProjectionMatrix()
    this.placeHandles()
    return w / h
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
    this.frame = requestAnimationFrame(() => this.renderer.render(this.scene, this.camera))
  }

  // --- pointer -------------------------------------------------------------

  private aim(e: { clientX: number; clientY: number }) {
    const r = this.renderer.domElement.getBoundingClientRect()
    this.ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), this.camera)
    return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom
  }

  private hit(e: { clientX: number; clientY: number }): Item | undefined {
    this.aim(e)
    const groups = [...this.nodes.values()].map((n) => n.group)
    let object: THREE.Object3D | null = this.ray.intersectObjects(groups, true)[0]?.object ?? null
    while (object && !object.userData.id) object = object.parent
    return object ? this.nodes.get(object.userData.id)?.item : undefined
  }

  private onPlane(normal: THREE.Vector3, constant: number) {
    return this.ray.ray.intersectPlane(new THREE.Plane(normal, constant), new THREE.Vector3())
  }

  private down(e: PointerEvent) {
    if (e.button !== 0) return
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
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
    select(item.id)
    // Drag on the plane through the point that was grabbed, so the item stays under the pointer.
    const grabbed = this.ray.intersectObject(this.nodes.get(item.id)!.group, true)[0].point
    this.drag = item.wall
      ? { id: item.id, dx: item.x - grabbed.x, dz: item.z - grabbed.z, dy: item.y - grabbed.y, height: 0, saved: false }
      : { id: item.id, dx: item.x - grabbed.x, dz: item.z - grabbed.z, dy: 0, height: grabbed.y, saved: false }
  }

  private moveTo(e: PointerEvent) {
    const { drag } = this, s = useStore.getState()
    if (!drag) {
      if (e.target !== this.renderer.domElement) return
      const grip = this.gripAt(e)
      this.renderer.domElement.style.cursor = !grip ? (this.hit(e) ? 'grab' : 'default') : Math.abs(grip.dx) < 1 ? 'ns-resize' : grip.dx * grip.dy > 0 ? 'nwse-resize' : 'nesw-resize'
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
      s.setRoom({ azimuth: THREE.MathUtils.clamp(drag.az - dx * 0.25, 12, 78), elevation: THREE.MathUtils.clamp(drag.el + dy * 0.2, 15, 65) })
      return
    }
    this.aim(e)
    const item = s.items.find((i) => i.id === drag.id)
    if (!item) return
    const snap = (v: number) => Math.round(v / GRID) * GRID
    let patch: Partial<Item> | undefined
    if (item.wall) {
      const back = this.onPlane(new THREE.Vector3(0, 0, 1), s.room.depth / 2), left = this.onPlane(new THREE.Vector3(1, 0, 0), s.room.width / 2)
      // The pointer is over the back wall when that hit lies right of the corner.
      const useBack = !!back && back.x > -s.room.width / 2
      const p = useBack ? back : left
      if (p) patch = { wall: useBack ? 'back' : 'left', x: snap(p.x + (item.wall === 'back' ? drag.dx : 0)), z: snap(p.z + (item.wall === 'left' ? drag.dz : 0)), y: snap(p.y + drag.dy) }
    } else {
      const p = this.onPlane(new THREE.Vector3(0, 1, 0), -drag.height)
      if (p) patch = { x: snap(p.x + drag.dx), z: snap(p.z + drag.dz) }
    }
    if (!patch) return
    if (!drag.saved) {
      if (Math.abs((patch.x ?? item.x) - item.x) + Math.abs((patch.z ?? item.z) - item.z) + Math.abs((patch.y ?? item.y) - item.y) < GRID * 0.9) return
      s.checkpoint(); drag.saved = true
    }
    this.renderer.domElement.style.cursor = 'grabbing'
    s.move(item.id, patch)
  }

  private up() {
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
    const p = mount === 'wall' ? this.onPlane(new THREE.Vector3(0, 0, 1), room.depth / 2) : this.onPlane(new THREE.Vector3(0, 1, 0), -height)
    if (!p) return false
    const id = add(type, mount === 'wall' ? { x: p.x, y: p.y } : { x: p.x, z: p.z })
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
      const fixed = (i: Item) => !linked(i) && i.on
      const dark = shoot(fixed)
      const base = encode(false)
      const layers: Layer[] = []
      for (const entity of new Set(items.filter((i) => CATALOG[i.type].emits && linked(i)).map((i) => i.entity))) {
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
      // Keeps controls near a corner from being cut off by the card's edge.
      const inset = (v: number) => THREE.MathUtils.clamp(v, 0.06, 0.94)
      const markers = items.filter(linked).map((item): Marker => {
        const def = CATALOG[item.type]
        const p = new THREE.Vector3(item.x, baseHeight(item, items, room) + def.anchor * stretchOf(item)[1], item.z).project(this.camera)
        return { entity: item.entity, left: inset((p.x + 1) / 2), top: inset((1 - p.y) / 2), icon: def.icon }
      })
      return { base, layers, markers, aspect, bytes: base.length + layers.reduce((n, l) => n + l.image.length, 0) }
    } finally {
      this.outline.visible = outlined
      this.renderer.setPixelRatio(ratio)
      this.busy = false
      this.sync()
      this.resize()
    }
  }
}
