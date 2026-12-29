import { useState } from 'react'
import { choosePlace, skyFor, useLive } from './live'
import { findPlaces, type Place } from './outside'
import { useStore } from './store'
import { SKIES, SKY_NAMES, type Sky } from './weather'

/** The view from the windows while designing: the real weather, or one to try out. */
export function WeatherField() {
  const { room, items, setRoom, checkpoint } = useStore(), { place, now, error } = useLive()
  const [text, setText] = useState(''), [found, setFound] = useState<Place[]>(), [busy, setBusy] = useState(false), [problem, setProblem] = useState(''), [changing, setChanging] = useState(false), asking = !place || changing
  const town = place?.name.split(',')[0], sky = skyFor(now?.condition, 'day')
  const show = (sky?: Sky) => { checkpoint(); setRoom({ sky }) }
  const search = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setProblem('')
    try { setFound(await findPlaces(text, navigator.language)) } catch (e) { setProblem((e as Error).message) }
    setBusy(false)
  }
  const stop = () => { setChanging(false); setText(''); setFound(undefined); setProblem('') }
  const pick = (p: Place) => { choosePlace(p); stop(); if (room.sky) show() }
  return (
    <fieldset className="field">
      <legend>Weather in the windows</legend>
      {!asking ? (
        <div className="town">
          <span><b>{town}</b><small className={error ? 'bad' : ''}>{error || (now && sky ? `${Math.round(now.temperature)} °C, ${SKIES[sky].name.toLowerCase()} right now` : 'Getting the weather.')}</small></span>
          <button className="quiet" onClick={() => setChanging(true)} aria-label={`Change the town, now ${place!.name}`}>Change</button>
        </div>
      ) : (
        <form className="find" onSubmit={(e) => void search(e)}>
          <input autoFocus={changing} aria-label="Your town" placeholder="Your town" maxLength={80} autoComplete="off" spellCheck={false} value={text} onChange={(e) => { setText(e.target.value); setFound(undefined); setProblem('') }} />
          <button disabled={busy || text.trim().length < 2}>{busy ? 'Searching' : 'Search'}</button>
        </form>
      )}
      {changing && <div className="actions"><button className="quiet" onClick={stop}>Keep {town}</button><button className="quiet" onClick={() => { choosePlace(); stop() }}>Remove {town}</button></div>}
      {asking && !!found?.length && <ul className="towns">{found.map((p) => <li key={p.name}><button onClick={() => pick(p)}>{p.name}</button></li>)}</ul>}
      <small role="status" className={problem ? 'bad' : ''}>{problem || (found && !found.length ? 'No town found. Try a bigger one nearby.' : !items.some((i) => i.type === 'window') ? 'Add a window to see the weather.' : !place ? 'Choose your town to see the real weather outside.' : room.sky ? 'You’re trying out other weather below.' : '')}</small>
      <select aria-label="Weather to show" value={room.sky ?? ''} onChange={(e) => show((e.target.value || undefined) as Sky | undefined)}>
        <option value="">{place ? `Live weather in ${town}` : 'Match the time of day'}</option>
        {SKY_NAMES.map((s) => <option key={s} value={s}>Try: {SKIES[s].name.toLowerCase()}</option>)}
      </select>
      <small>Weather by <a href="https://open-meteo.com" target="_blank" rel="noreferrer">Open-Meteo</a>, places by <a href="https://www.geonames.org" target="_blank" rel="noreferrer">GeoNames</a></small>
    </fieldset>
  )
}
