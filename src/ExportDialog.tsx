import { mdiCeilingLight, mdiEye, mdiFloorLamp, mdiLamp, mdiRadiator, mdiTelevision, mdiWallSconce } from '@mdi/js'
import { useEffect, useMemo, useRef, useState } from 'react'
import { isActive, isClimate, isEntityId, isReading, isToggle, toYaml, type Format } from './export/yaml'
import { SKIES, SKY_NAMES, isWeather, type Sky } from './weather'
import { CATALOG, hiddenItems } from './model'
import { MAX_BYTES, type Engine, type Rendered } from './scene/engine'
import { useStore } from './store'

const ICONS: Record<string, string> = {
  'mdi:floor-lamp': mdiFloorLamp, 'mdi:lamp': mdiLamp, 'mdi:ceiling-light': mdiCeilingLight, 'mdi:wall-sconce': mdiWallSconce, 'mdi:television': mdiTelevision, 'mdi:radiator': mdiRadiator,
}
const size = (n: number) => (n < 1e6 ? `${Math.round(n / 1000)} KB` : `${(n / 1e6).toFixed(1)} MB`)

export function ExportDialog({ engine, onClose }: { engine: Engine; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const { room, items } = useStore.getState()
  const [result, setResult] = useState<Rendered>()
  const [error, setError] = useState('')
  const [format, setFormat] = useState<Format>('card')
  const [copied, setCopied] = useState(false)
  const [sky, setSky] = useState<Sky>(() => room.sky ?? (room.mood === 'night' ? 'night' : 'sunny'))
  const [on, setOn] = useState<Set<string>>(() => new Set(items.filter((i) => i.on).map((i) => i.entity)))

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal()
    let live = true
    setResult(undefined)
    void (async () => {
      try {
        const shape = format === 'dashboard' ? 'wide' : 'tight'
        const out = await engine.renderToFit(shape)
        if (live) setResult(out)
      } catch (e) { if (live) setError(e instanceof Error ? e.message : String(e)) }
    })()
    return () => { live = false }
  }, [engine, format])

  const yaml = useMemo(() => (result ? toYaml(result, format, room.name || 'Room') : ''), [result, format, room.name])
  const name = (list: typeof items) => [...new Set(list.map((i) => CATALOG[i.type].name))].join(', ')
  const unlinked = items.filter((i) => CATALOG[i.type].emits && !i.entity)
  const unseen = hiddenItems({ room, items })
  const invalid = items.filter((i) => i.entity && !isEntityId(i.entity))
  const tooBig = !!result && result.bytes > MAX_BYTES

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(yaml)
      setCopied(true); setTimeout(() => setCopied(false), 2500)
    } catch { setError('The browser blocked copying. Use Download instead.') }
  }
  const download = () => {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([yaml], { type: 'text/yaml' }))
    a.download = `${(room.name || 'room').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.yaml`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  const flip = (entity: string) => setOn((s) => { const n = new Set(s); if (!n.delete(entity)) n.add(entity); return n })

  return (
    <dialog ref={dialog} className="export" onClose={onClose} aria-labelledby="export-title">
      <header><h2 id="export-title">Copy to Home Assistant</h2><button className="quiet" onClick={() => dialog.current?.close()}>Close</button></header>
      <div className="export-body">
        <section>
          {result ? (
            <div className="card-preview" style={{ aspectRatio: result.aspect }}>
              <img src={result.base} alt={`${room.name} with its lights off`} />
              {result.weather?.images[sky] && <img src={result.weather.images[sky]} alt={`Weather: ${SKIES[sky].name}`} />}
              {result.layers.filter((l) => isActive(l.entity, on.has(l.entity) ? (isClimate(l.entity) ? 'heating' : 'on') : 'off')).map((l) => <img key={l.entity} className="layer" src={l.image} alt="" />)}
              {result.markers.map((m, n) => {
                const at = { left: `${m.left * 100}%`, top: `${m.top * 100}%` }
                if (m.outside) return <button key={n} className="reading" style={at} title="Show the next kind of weather" onClick={() => setSky(SKY_NAMES[(SKY_NAMES.indexOf(sky) + 1) % SKY_NAMES.length])}>7.5°</button>
                if (isClimate(m.entity)) return <button key={n} className="reading" style={at} title={m.entity} aria-label={`${m.entity} heating`} aria-pressed={on.has(m.entity)} onClick={() => flip(m.entity)}>21.5°</button>
                return isReading(m.entity)
                  ? <span key={n} className="reading" style={at} title={m.entity}>21.5 °C</span>
                  : <button key={n} className={on.has(m.entity) ? 'dot lit' : 'dot'} style={at} title={m.entity} aria-label={m.entity} aria-pressed={on.has(m.entity)} onClick={() => isToggle(m.entity) && flip(m.entity)}>
                      <svg viewBox="0 0 24 24"><path d={ICONS[m.icon ?? ''] ?? mdiEye} /></svg>
                    </button>
              })}
            </div>
          ) : <p className="working">{error || 'Rendering your room…'}</p>}
          <p className="hint">{result?.markers.length ? `This is the finished card. Click a lamp or radiator to try it.${result.weather ? ' Click the outside temperature to see other weather.' : ''}` : 'This is the finished card. It has no controls yet, because nothing is connected to an entity.'}</p>
        </section>
        <section className="steps">
          {!!unlinked.length && <p className="warn">Not connected: {name(unlinked)}. They will stay exactly as they look now. Select one in the room to give it an entity.</p>}
          {!!unseen.length && <p className="warn">Not in this picture, because their wall is hidden from this side: {name(unseen)}. Turn the room to show them.</p>}
          {result && isWeather(room.weather) && !result.weather && <p className="warn">The weather isn’t in this picture, because no window can be seen from this side.</p>}
          {!!invalid.length && <p className="warn">Left out, because the entity isn’t valid: {name(invalid)}. Entities look like <code>light.sofa_lamp</code>.</p>}
          {tooBig && <p className="warn">This is close to Home Assistant’s 4 MB limit and may not save. Use fewer separate lights.</p>}
          <div className="segments" role="group" aria-label="What to copy">
            <button aria-pressed={format === 'card'} onClick={() => setFormat('card')}>One card</button>
            <button aria-pressed={format === 'dashboard'} onClick={() => setFormat('dashboard')}>Whole dashboard</button>
          </div>
          {format === 'card' ? (
            <ol>
              <li>Open a dashboard and choose the pencil to edit it.</li>
              <li>Add a card, open the <b>By card</b> tab and choose <b>Manual</b>, at the end of the list.</li>
              <li>Replace the text there with your copied YAML and save.</li>
            </ol>
          ) : (
            <>
              <ol>
                <li>In <b>Settings, Dashboards</b>, add a new empty dashboard and open it.</li>
                <li>Choose the pencil, then the three dots, then <b>Raw configuration editor</b>.</li>
                <li>Replace everything with your copied YAML and save.</li>
              </ol>
              <p className="warn">Use a new dashboard. Pasting here replaces everything already on it.</p>
            </>
          )}
          <div className="actions">
            <button className="primary" disabled={!result} onClick={copy}>{copied ? 'Copied' : 'Copy YAML'}</button>
            <button disabled={!result} onClick={download}>Download</button>
          </div>
          {result && <p className="hint">{size(yaml.length)}, pictures included. There is nothing else to upload or install.</p>}
          {result && error && <p className="warn" role="alert">{error}</p>}
          {result && <pre aria-label="YAML summary">{yaml.replace(/(data:image\/\w+;base64,)[\w+/=]+/g, '$1…')}</pre>}
        </section>
      </div>
    </dialog>
  )
}
