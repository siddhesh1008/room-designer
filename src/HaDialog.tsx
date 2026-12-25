import { useEffect, useMemo, useRef, useState } from 'react'
import { toConfig } from './export/yaml'
import { disconnect, explain, publish, resume, signIn, target, useHa } from './ha/client'
import { connectable, suggest } from './ha/match'
import { CATALOG, hiddenItems, type Item } from './model'
import { MAX_BYTES, type Engine } from './scene/engine'
import { useStore } from './store'
import { isWeather, mainWeather } from './weather'

function SignIn() {
  const { url, status, error } = useHa()
  const [address, setAddress] = useState(url)
  const busy = status === 'connecting'
  return (
    <form className="ha-body" onSubmit={(e) => { e.preventDefault(); void signIn(address) }}>
      <label className="field">
        <span>Home Assistant address</span>
        <input autoFocus inputMode="url" spellCheck={false} autoCapitalize="off" placeholder="http://homeassistant.local:8123" value={address} disabled={busy} onChange={(e) => setAddress(e.target.value)} />
        <small>The address you use to open Home Assistant in this browser.</small>
      </label>
      {error && <p className="warn" role="alert">{error}</p>}
      <div className="actions"><button className="primary" disabled={busy}>{busy ? 'Connecting…' : 'Sign in'}</button></div>
      <p className="hint">You sign in on Home Assistant’s own page, with an administrator account. Room Designer never sees your password, and forgets the connection when you close this tab.</p>
    </form>
  )
}

function Setup({ engine }: { engine: Engine }) {
  const { user, url, entities } = useHa()
  const { room, items, checkpoint, patch, setRoom } = useStore()
  const devices = items.filter(connectable)
  const name = room.name.trim() || 'My room'
  const suggested = useMemo(() => suggest(useStore.getState().items, entities, useStore.getState().room.name), [entities])
  const [picks, setPicks] = useState<Record<string, string>>(() => Object.fromEntries(devices.map((i) => [i.id, i.entity || (suggested.get(i.id) ?? '')])))
  const skies = entities.filter((e) => isWeather(e.id)), windows = items.some((i) => i.type === 'window')
  const [sky, setSky] = useState(() => (isWeather(room.weather) ? room.weather! : mainWeather(entities.map((e) => e.id))))
  const [found, setFound] = useState<{ path: string; existing: boolean }>()
  const [step, setStep] = useState<'' | 'Rendering your room…' | 'Adding it to Home Assistant…'>('')
  const [error, setError] = useState('')
  const [done, setDone] = useState<{ link: string; updated: boolean }>()

  useEffect(() => {
    let live = true
    target(name).then((t) => live && setFound({ path: t.path, existing: !!t.existing }), (e) => live && setError(explain(e)))
    return () => { live = false }
  }, [name])

  const label = (item: Item) => {
    const same = devices.filter((d) => d.type === item.type)
    return CATALOG[item.type].name + (same.length > 1 ? ` ${same.indexOf(item) + 1}` : '')
  }
  const add = async () => {
    setError('')
    try {
      setStep('Rendering your room…')
      const changed = devices.filter((i) => (picks[i.id] ?? '') !== i.entity)
      const weather = windows ? sky || undefined : room.weather
      if (changed.length || weather !== room.weather) checkpoint()
      if (weather !== room.weather) setRoom({ weather })
      if (changed.length) { changed.forEach((i) => patch(i.id, { entity: picks[i.id] ?? '' })) }
      const picture = await engine.renderToFit('wide')
      if (picture.bytes > MAX_BYTES) throw new Error('This room is too big for Home Assistant to save. Connect fewer separate lights.')
      setStep('Adding it to Home Assistant…')
      setDone(await publish(name, toConfig(picture, 'dashboard', name)))
    } catch (e) { setError(explain(e)) }
    setStep('')
  }

  const unseen = hiddenItems(useStore.getState())
  if (done) return (
    <div className="ha-body">
      <h3>{done.updated ? `“${name}” is up to date` : `“${name}” is in your sidebar`}</h3>
      <p>{done.updated ? 'Your dashboard now shows the latest version of this room.' : 'Home Assistant has a new dashboard with your room on it.'} Change the room whenever you like and add it again to update it.</p>
      <div className="actions"><a className="button primary" href={done.link} target="_blank" rel="noreferrer">Open dashboard</a></div>
    </div>
  )
  return (
    <div className="ha-body">
      <p className="account"><span>Signed in as {user}<br /><small>{url}</small></span><button className="quiet" disabled={!!step} onClick={() => void disconnect()}>Sign out</button></p>
      {devices.length ? (
        <fieldset disabled={!!step}>
          <legend>Connect your devices</legend>
          <ul className="devices">
            {devices.map((i) => {
              const value = picks[i.id] ?? ''
              const options = entities.filter((e) => CATALOG[i.type].domains.includes(e.id.split('.')[0]))
              return (
                <li key={i.id}>
                  <span>{label(i)}{value && value === suggested.get(i.id) && !i.entity && <small>Suggested</small>}</span>
                  <select aria-label={label(i)} value={value} onChange={(e) => setPicks({ ...picks, [i.id]: e.target.value })}>
                    <option value="">Not connected</option>
                    {value && !options.some((e) => e.id === value) && <option value={value}>{value}{entities.some((e) => e.id === value) ? '' : ' (not found)'}</option>}
                    {options.map((e) => <option key={e.id} value={e.id}>{e.name === e.id ? e.id : `${e.name} (${e.id})`}</option>)}
                  </select>
                </li>
              )
            })}
            {windows && (!!skies.length || !!sky) && (
              <li>
                <span>Weather in the windows{sky && !room.weather && sky === mainWeather(entities.map((e) => e.id)) && <small>Suggested</small>}</span>
                <select aria-label="Weather in the windows" value={sky} onChange={(e) => setSky(e.target.value)}>
                  <option value="">Not connected</option>
                  {sky && !skies.some((e) => e.id === sky) && <option value={sky}>{sky} (not found)</option>}
                  {skies.map((e) => <option key={e.id} value={e.id}>{e.name === e.id ? e.id : `${e.name} (${e.id})`}</option>)}
                </select>
              </li>
            )}
          </ul>
          <p className="hint">Lamps and radiators you don’t connect keep the look they have now.</p>
        </fieldset>
      ) : <p className="hint">This room has no lamps or devices, so it will be a picture only.</p>}
      {!!unseen.length && <p className="warn">Not on the dashboard, because their wall is hidden from this side: {[...new Set(unseen.map((i) => CATALOG[i.type].name))].join(', ')}. Turn the room to show them.</p>}
      {found && <p>{found.existing ? <>This replaces the room on your <b>{name}</b> dashboard with this version.</> : <>This adds a new dashboard called <b>{name}</b>. Your other dashboards stay as they are.</>}</p>}
      {error && <p className="warn" role="alert">{error}</p>}
      <div className="actions"><button className="primary" disabled={!!step || !found} onClick={() => void add()}>{step || (found?.existing ? 'Update dashboard' : 'Add dashboard')}</button></div>
    </div>
  )
}

export function HaDialog({ engine, onClose }: { engine: Engine; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const status = useHa((s) => s.status)
  useEffect(() => { if (!dialog.current?.open) dialog.current?.showModal(); void resume() }, [])
  return (
    <dialog ref={dialog} className="ha" onClose={onClose} aria-labelledby="ha-title">
      <header><h2 id="ha-title">Add to Home Assistant</h2><button className="quiet" onClick={() => dialog.current?.close()}>Close</button></header>
      {status === 'connected' ? <Setup engine={engine} /> : <SignIn />}
    </dialog>
  )
}
