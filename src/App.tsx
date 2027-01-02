import { mdiHome, mdiMinus, mdiPlus, mdiRotateLeft, mdiRotateRight } from '@mdi/js'
import { useEffect, useRef, useState } from 'react'
import { AuraDialog } from './AuraDialog'
import { ExportDialog } from './ExportDialog'
import { isEntityId, isReading, parseEntities } from './export/yaml'
import { HaDialog } from './HaDialog'
import { isReturning, useHa } from './ha/client'
import { CATALOG, LIMITS, sizeLimits, sizeOf, standardSize, TEMPLATES, TYPES, WALLS, angleFor, wallShown, type FloorKind, type Item, type ItemType, type Mood, type Seats, type Size, type Wall, variantOf, VARIANTS } from './model'
import { usePresets } from './presets'
import { PresetsDialog } from './PresetsDialog'
import { Engine, HOME_VIEW } from './scene/engine'
import { ZOOM_MAX } from './scene/zoom'
import { useStore } from './store'
import { isWeather } from './weather'
import { WeatherField } from './WeatherField'

const GROUPS = [...new Set(TYPES.map((t) => CATALOG[t].group))]
const PAINTS = ['#e9e3d6', '#8fa79b', '#7f8fae', '#b9846a', '#c9a24f', '#5d6b73', '#a98a9d', '#3e4a5c']
const COLORS = ['#f1ebdf', '#d9c7a8', '#c46f4b', '#d8a24a', '#5f7d78', '#7d8fb3', '#4d7f4f', '#7d4a4a', '#8a5f3f', '#33373f']
const GLOWS: [string, string][] = [['Candle', '#ff9a45'], ['Warm white', '#ffc58a'], ['Neutral white', '#ffe3c0'], ['Cool white', '#dfeaff'], ['Blue', '#6f9bff'], ['Pink', '#ff7fb0'], ['Green', '#7fe08a']]
const FLOORS: [FloorKind, string][] = [['oak', 'Oak'], ['walnut', 'Walnut'], ['tile', 'Tile'], ['carpet', 'Carpet']]
const MOODS: [Mood, string][] = [['day', 'Day'], ['dusk', 'Dusk'], ['night', 'Night']]

const TEMPLATE_QUERY = "{{ states | map(attribute='entity_id') | join('\\n') }}"

function Swatches({ label, colors, value, onPick }: { label: string; colors: [string, string][]; value?: string; onPick: (c: string) => void }) {
  return (
    <fieldset>
      <legend>{label}</legend>
      <div className="swatches">
        {colors.map(([name, c]) => <button key={c} style={{ background: c }} aria-label={name} title={name} aria-pressed={value === c} onClick={() => onPick(c)} />)}
        <input type="color" aria-label={`Custom ${label.toLowerCase()}`} title="Custom colour" value={value} onChange={(e) => onPick(e.target.value)} />
      </div>
    </fieldset>
  )
}

function Segments<T extends string>({ label, options, value, onPick }: { label: string; options: [T, string][]; value: T; onPick: (v: T) => void }) {
  return (
    <fieldset>
      <legend>{label}</legend>
      <div className="segments">{options.map(([v, text]) => <button key={v} aria-pressed={v === value} onClick={() => onPick(v)}>{text}</button>)}</div>
    </fieldset>
  )
}

function Slider({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  const checkpoint = useStore((s) => s.checkpoint)
  return (
    <label className="slider">
      <span>{label}<output>{value.toFixed(1)} m</output></span>
      <input type="range" min={LIMITS.min} max={LIMITS.max} step={0.1} value={value} onPointerDown={checkpoint} onKeyDown={(e) => e.key.startsWith('Arrow') && !e.repeat && checkpoint()} onChange={(e) => onChange(+e.target.value)} />
    </label>
  )
}

function RoomPanel() {
  const { room, items, entities, setRoom, checkpoint, select, setEntities } = useStore()
  const [text, setText] = useState(entities.join('\n'))
  const set = (patch: Parameters<typeof setRoom>[0]) => { checkpoint(); setRoom(patch) }
  return (
    <>
      <h2>Room</h2>
      <Slider label="Width" value={room.width} onChange={(width) => setRoom({ width })} />
      <Slider label="Depth" value={room.depth} onChange={(depth) => setRoom({ depth })} />
      <Segments label="Time of day" options={MOODS} value={room.mood} onPick={(mood) => set({ mood })} />
      <WeatherField />
      <Segments label="Floor" options={FLOORS} value={room.floor} onPick={(floor) => set({ floor })} />
      <Swatches label="Wall colour" colors={PAINTS.map((c) => [c, c])} value={room.wall} onPick={(wall) => set({ wall })} />
      <h2>In this room</h2>
      {items.length ? (
        <ul className="contents">
          {items.map((i) => <li key={i.id}><button onClick={() => select(i.id)}><span>{CATALOG[i.type].name}</span><small className={i.entity && !isEntityId(i.entity) ? 'bad' : ''}>{i.entity || (CATALOG[i.type].emits ? 'No entity' : '')}</small></button></li>)}
        </ul>
      ) : <p className="hint">Nothing yet. Drag something in from the left.</p>}
      <details open={!!room.weather && !isWeather(room.weather) || undefined}>
        <summary>Weather on your Home Assistant card{room.weather ? ' (1)' : ''}</summary>
        <label className="field">
          <span className="hint">Optional. The finished card can’t reach the internet weather, so it uses a weather entity.</span>
          <input aria-label="Weather entity" list="weather" spellCheck={false} autoCapitalize="off" autoComplete="off" placeholder="weather.forecast_home" value={room.weather ?? ''} aria-invalid={!!room.weather && !isWeather(room.weather)} onFocus={checkpoint} onChange={(e) => setRoom({ weather: e.target.value.trim().toLowerCase() || undefined })} />
          <datalist id="weather">{entities.filter(isWeather).map((e) => <option key={e} value={e} />)}</datalist>
          {room.weather && !isWeather(room.weather) && <small className="bad">Use the form weather.forecast_home.</small>}
        </label>
      </details>
      <details>
        <summary>Your entities{entities.length ? ` (${entities.length})` : ''}</summary>
        <p className="hint">Optional. Paste a list to get suggestions as you connect things. To get one, open the Template tab in Home Assistant’s developer tools and enter:</p>
        <code className="block">{TEMPLATE_QUERY}</code>
        <textarea aria-label="Entity list" rows={5} spellCheck={false} placeholder={'light.sofa_lamp\nsensor.living_room_temperature'} value={text} onChange={(e) => { setText(e.target.value); setEntities(parseEntities(e.target.value)) }} />
      </details>
    </>
  )
}

const SEATS: [`${Seats}`, string][] = [['2', '2 people'], ['3', '3 people'], ['4', '4 people']]
const SIDES: [string, number][] = [['Width', 0], ['Depth', 2], ['Height', 1]]

function SizeFields({ item }: { item: Item }) {
  const { room, checkpoint, resize } = useStore()
  const [draft, setDraft] = useState<{ axis: number; text: string }>()
  const saved = useRef(false)
  const size = sizeOf(item), { min, max } = sizeLimits(item, room)
  const cm = (v: number) => Math.round(v * 1000) / 10
  const low = (n: number) => Math.ceil(cm(min[n])), high = (n: number) => Math.floor(cm(max[n]))
  const outside = (n: number, text: string) => !(+text >= low(n) && +text <= high(n))
  const apply = (axis: number, value: number) => {
    if (!saved.current) { checkpoint(); saved.current = true }
    resize(item.id, size.map((v, n) => (n === axis ? value / 100 : v)) as Size)
  }
  const finish = () => {
    // A number that is too big or too small becomes the nearest one that fits.
    if (draft && +draft.text > 0 && outside(draft.axis, draft.text)) apply(draft.axis, Math.min(high(draft.axis), Math.max(low(draft.axis), +draft.text)))
    setDraft(undefined); saved.current = false
  }
  return (
    <fieldset>
      <legend>Size in centimetres</legend>
      <div className="size">
        {SIDES.map(([label, n]) => (
          <label key={n}>
            <span>{label}</span>
            <input type="number" inputMode="decimal" min={low(n)} max={high(n)} step={1} value={draft?.axis === n ? draft.text : cm(size[n])}
              aria-invalid={draft?.axis === n && outside(n, draft.text)}
              onChange={(e) => { const text = e.target.value; setDraft({ axis: n, text }); if (!outside(n, text)) apply(n, +text) }}
              onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} onBlur={finish} />
          </label>
        ))}
      </div>
      {draft && outside(draft.axis, draft.text)
        ? <small className="bad">Use {low(draft.axis)} to {high(draft.axis)} cm.</small>
        : item.size && <button className="quiet reset" onClick={() => { checkpoint(); resize(item.id, standardSize(item)) }}>Use standard size</button>}
    </fieldset>
  )
}

const WALL_OPTIONS = (['back', 'left', 'front', 'right'] as const).map((w): [Wall, string] => [w, w[0].toUpperCase() + w.slice(1)])

function ItemPanel({ item, engine }: { item: Item; engine?: Engine }) {
  const { patch, move, setSeats, setVariant, remove, duplicate, select, checkpoint, entities } = useStore()
  const known = useHa((s) => s.entities)
  const def = CATALOG[item.type]
  const set = (p: Partial<Item>) => { checkpoint(); patch(item.id, p) }
  const matching = entities.filter((e) => def.domains.includes(e.split('.')[0]))
  const hang = (wall: Wall) => {
    const from = WALLS[item.wall!], at = item[from.axis] * from.along * WALLS[wall].along
    checkpoint()
    move(item.id, { wall, x: at, z: at })
    const { azimuth } = useStore.getState().room
    if (!wallShown(wall, azimuth)) engine?.turnTo(angleFor(wall, azimuth), false)
  }
  const variants = VARIANTS[item.type]
  const valid = !item.entity || isEntityId(item.entity)
  return (
    <>
      <button className="quiet back" onClick={() => select(null)}>Back to room</button>
      <h2>{def.name}</h2>
      <label className="field">
        <span>Home Assistant entity</span>
        <input list="entities" spellCheck={false} autoCapitalize="off" autoComplete="off" placeholder={`${def.domains[0]}.example`} value={item.entity} aria-invalid={!valid} onFocus={checkpoint} onChange={(e) => patch(item.id, { entity: e.target.value.trim().toLowerCase() })} />
        <datalist id="entities">{(matching.length ? matching : entities).map((e) => <option key={e} value={e} label={known.find((k) => k.id === e)?.name} />)}</datalist>
        <small className={valid ? '' : 'bad'}>
          {valid ? (def.heat ? 'The radiator glows while it is heating. Tapping it opens the thermostat.' : def.emits && isReading(item.entity) ? 'Shows its value on the card.' : def.emits ? 'The room lights up when this is on, and tapping it switches it.' : 'Optional. Shows its state on the card.') : 'Use the form light.sofa_lamp.'}
        </small>
      </label>
      {def.emits && <label className="switch"><span>{def.heat ? 'Heating in the preview' : 'On in the preview'}</span><input type="checkbox" role="switch" checked={item.on} onChange={(e) => patch(item.id, { on: e.target.checked })} /></label>}
      {item.type === 'sofa' && <Segments label="Sofa for" options={SEATS} value={`${item.seats ?? 3}`} onPick={(n) => setSeats(item.id, +n as Seats)} />}
      {variants && (
        <div className="field">
          <Segments label={variants.label} options={Object.entries(variants.options).map(([k, v]): [string, string] => [k, v.name])} value={variantOf(item)!} onPick={(v) => setVariant(item.id, v)} />
          {variants.hint && <small>{variants.hint}</small>}
        </div>
      )}
      {item.wall && <Segments label="Wall" options={WALL_OPTIONS} value={item.wall} onPick={hang} />}
      <SizeFields item={item} />
      {def.emits && !def.heat && <Swatches label="Light colour" colors={GLOWS} value={item.glow} onPick={(glow) => set({ glow })} />}
      <Swatches label={def.group === 'Lights' ? 'Lamp colour' : 'Colour'} colors={COLORS.map((c) => [c, c])} value={item.color} onPick={(color) => set({ color })} />
      <div className="actions">
        {!item.wall && <button onClick={() => { checkpoint(); move(item.id, { rot: item.rot - Math.PI / 4 }) }}>Turn <kbd>R</kbd></button>}
        <button onClick={() => duplicate(item.id)}>Duplicate <kbd>D</kbd></button>
        <button className="danger" onClick={() => remove(item.id)}>Delete</button>
      </div>
      <p className="hint">Drag it in the room, or use the arrow keys for small steps. Pull a round handle to resize it.</p>
    </>
  )
}

export function App() {
  const stage = useRef<HTMLDivElement>(null)
  const [engine, setEngine] = useState<Engine>()
  const [thumbs, setThumbs] = useState<Partial<Record<ItemType, string>>>({})
  const [failed, setFailed] = useState(false)
  const [zoom, setZoom] = useState(1)
  const [exporting, setExporting] = useState(false)
  const [adding, setAdding] = useState(isReturning)
  const [saving, setSaving] = useState(false)
  const [sending, setSending] = useState(false)
  const presets = usePresets((s) => s.presets)
  const { room, items, selected, past, future, add, load, undo, redo, setRoom, setLights, patch, checkpoint } = useStore()
  const item = items.find((i) => i.id === selected)
  const lamps = items.filter((i) => CATALOG[i.type].emits)
  const anyOn = lamps.some((l) => l.on && !CATALOG[l.type].heat)
  const names = new Map<string, number>()

  useEffect(() => {
    let e: Engine
    try { e = new Engine(stage.current!) } catch { setFailed(true); return }
    e.onZoom = setZoom
    setEngine(e)
    setThumbs(e.thumbnails())
    return () => e.destroy()
  }, [])

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && e.target.matches('input:not([type=checkbox]), textarea, select')
      if (typing || document.querySelector('dialog[open]')) return
      const s = useStore.getState(), k = e.key.toLowerCase()
      if (e.metaKey || e.ctrlKey) {
        if (k === 'z') { e.preventDefault(); e.shiftKey ? s.redo() : s.undo() }
        return
      }
      if (k === '+' || k === '=') return engine?.zoomBy(1.5, undefined, true)
      if (k === '-') return engine?.zoomBy(1 / 1.5, undefined, true)
      if (k === '0' || k === 'home') return engine?.goHome()
      const it = s.items.find((i) => i.id === s.selected)
      if (!it) {
        const way = { arrowleft: [1, 0], arrowright: [-1, 0], arrowup: [0, 1], arrowdown: [0, -1] }[k]
        if (way && !(e.target as HTMLElement).closest?.('button, select, input, nav, aside')) { e.preventDefault(); engine?.pan(way[0] * 60, way[1] * 60) }
        return
      }
      const go = (dx: number, dy: number) => {
        e.preventDefault()
        if (!e.repeat) s.checkpoint()
        const n = 0.05, { azimuth } = s.room
        if (it.wall) {
          // Seen from behind, a wall's left and right are swapped.
          const { axis, along } = WALLS[it.wall], way = wallShown(it.wall, azimuth) ? along : -along
          s.move(it.id, { [axis]: it[axis] + dx * n * way, y: it.y - dy * n })
        } else {
          // Arrows follow the screen, whichever side the room is seen from.
          const [c, k] = [[1, 0], [0, 1], [-1, 0], [0, -1]][Math.floor(azimuth / 90) % 4]
          s.move(it.id, { x: it.x + (dx * c + dy * k) * n, z: it.z + (dy * c - dx * k) * n })
        }
      }
      if (k === 'arrowleft') go(-1, 0)
      else if (k === 'arrowright') go(1, 0)
      else if (k === 'arrowup') go(0, -1)
      else if (k === 'arrowdown') go(0, 1)
      else if (k === 'delete' || k === 'backspace') { e.preventDefault(); s.remove(it.id) }
      else if (k === 'escape') s.select(null)
      else if (k === 'd') s.duplicate(it.id)
      else if (k === 'r' && !it.wall) { s.checkpoint(); s.move(it.id, { rot: it.rot - Math.PI / 4 }) }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [engine])

  /** Drag from the catalogue: the item appears as soon as the pointer reaches the room. */
  const pick = (type: ItemType, start: React.PointerEvent) => {
    if (start.button !== 0 || !engine) return
    const stop = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', stop); window.removeEventListener('pointercancel', stop); document.body.classList.remove('placing') }
    const move = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - start.clientX, e.clientY - start.clientY) > 6) document.body.classList.add('placing')
      if (engine.dropIn(type, e)) stop()
    }
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', stop); window.addEventListener('pointercancel', stop)
  }

  return (
    <div className="app">
      <header className="bar">
        <input className="title" aria-label="Room name" value={room.name} onFocus={checkpoint} onChange={(e) => setRoom({ name: e.target.value })} />
        <select aria-label="Start from a template" value="" onChange={(e) => {
          const [kind, name] = [e.target.value[0], e.target.value.slice(1)], mine = presets.find((p) => p.name === name)
          if (kind === 't') load(TEMPLATES[name]())
          else if (mine) load({ room: mine.room, items: mine.items })
        }}>
          <option value="" disabled>Start from…</option>
          {!!presets.length && <optgroup label="Your presets">{presets.map((p) => <option key={p.name} value={`p${p.name}`}>{p.name}</option>)}</optgroup>}
          <optgroup label="Sample rooms">{Object.keys(TEMPLATES).map((t) => <option key={t} value={`t${t}`}>{t}</option>)}</optgroup>
        </select>
        <button onClick={() => setSaving(true)}>Presets</button>
        <button disabled={!past.length} onClick={undo}>Undo</button>
        <button disabled={!future.length} onClick={redo}>Redo</button>
        <button disabled={!engine} onClick={() => setExporting(true)}>Copy YAML</button>
        <button onClick={() => setSending(true)}>Add to Aura</button>
        <button className="primary" disabled={!engine} onClick={() => setAdding(true)}>Add to Home Assistant</button>
      </header>

      <nav className="catalog" aria-label="Furniture and devices">
        {GROUPS.map((g) => (
          <section key={g}>
            <h2>{g}</h2>
            <div className="tiles">
              {TYPES.filter((t) => CATALOG[t].group === g).map((t) => (
                <button key={t} onPointerDown={(e) => pick(t, e)} onClick={() => add(t)} title="Drag into the room, or click to add">
                  {thumbs[t] ? <img src={thumbs[t]} alt="" draggable={false} /> : <i />}
                  <span>{CATALOG[t].name}</span>
                </button>
              ))}
            </div>
          </section>
        ))}
      </nav>

      <main>
        <div className="stage" ref={stage}>
          {failed && <p className="working">This browser can’t show 3D. Turn on hardware acceleration, or try another browser.</p>}
          <div className="turns">
            <button disabled={!engine || (zoom === 1 && room.azimuth === HOME_VIEW.azimuth && room.elevation === HOME_VIEW.elevation)} aria-label="Home view" title="Home view" onClick={() => engine?.goHome()}><svg viewBox="0 0 24 24"><path d={mdiHome} /></svg></button>
            <button disabled={!engine || zoom === 1} aria-label="Zoom out" title="Zoom out" onClick={() => engine?.zoomBy(1 / 1.5, undefined, true)}><svg viewBox="0 0 24 24"><path d={mdiMinus} /></svg></button>
            <button disabled={!engine || zoom === ZOOM_MAX} aria-label="Zoom in" title="Zoom in" onClick={() => engine?.zoomBy(1.5, undefined, true)}><svg viewBox="0 0 24 24"><path d={mdiPlus} /></svg></button>
            {([[-1, 'left', mdiRotateLeft], [1, 'right', mdiRotateRight]] as const).map(([way, name, icon]) => (
              <button key={name} disabled={!engine} aria-label={`Turn the room ${name}`} title={`Turn the room ${name}`} onClick={() => engine?.turn(way)}><svg viewBox="0 0 24 24"><path d={icon} /></svg></button>
            ))}
          </div>
        </div>
        <div className="lights" aria-label="Light preview">
          {lamps.length ? (
            <>
              {lamps.some((l) => !CATALOG[l.type].heat) && <button onClick={() => setLights(!anyOn)}>{anyOn ? 'All off' : 'All on'}</button>}
              {lamps.map((l) => {
                const n = (names.get(l.type) ?? 0) + 1
                names.set(l.type, n)
                return <button key={l.id} className="lamp" aria-pressed={l.on} onClick={() => patch(l.id, { on: !l.on })}><i style={{ '--glow': l.glow } as React.CSSProperties} />{CATALOG[l.type].name}{n > 1 ? ` ${n}` : ''}</button>
              })}
            </>
          ) : <span className="hint">Add a lamp to preview its light.</span>}
        </div>
      </main>

      <aside aria-label="Settings">{item ? <ItemPanel key={item.id} item={item} engine={engine} /> : <RoomPanel />}</aside>
      {exporting && engine && <ExportDialog engine={engine} onClose={() => setExporting(false)} />}
      {saving && <PresetsDialog onClose={() => setSaving(false)} />}
      {sending && <AuraDialog onClose={() => setSending(false)} />}
      {adding && engine && <HaDialog engine={engine} onClose={() => setAdding(false)} />}
    </div>
  )
}
