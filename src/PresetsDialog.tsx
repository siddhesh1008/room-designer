import { useEffect, useRef, useState } from 'react'
import { cleanName, FILE_MAX, NAME_MAX, parseFile, sameName, toFile, usePresets, type Preset } from './presets'
import { useStore } from './store'

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
const message = (e: unknown) => (e instanceof Error ? e.message : String(e))

export function PresetsDialog({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null), file = useRef<HTMLInputElement>(null)
  const { presets, save, addAll, remove } = usePresets()
  const [name, setName] = useState(() => cleanName(useStore.getState().room.name))
  const [note, setNote] = useState<{ text: string; bad?: boolean; undo?: Preset }>()
  /** The name just saved: saving it again is harmless, so there is no warning. */
  const [fresh, setFresh] = useState('')
  const chosen = cleanName(name), replaces = chosen !== fresh && presets.some((p) => sameName(p.name, chosen))

  useEffect(() => { if (!dialog.current?.open) dialog.current?.showModal() }, [])

  const attempt = (work: () => typeof note) => { try { setNote(work()) } catch (e) { setNote({ text: message(e), bad: true }) } }

  const open = ({ room, items }: Preset) => { useStore.getState().load({ room, items }); dialog.current?.close() }

  const download = (preset: Preset) => {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([toFile([preset])], { type: 'application/json' }))
    a.download = `${preset.name.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').toLowerCase() || 'room'}.room.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }

  const importFiles = async (files: File[]) => {
    const added: string[] = [], problems: string[] = []
    let skipped = 0
    for (const f of files) {
      try {
        if (f.size > FILE_MAX) throw new Error('This file is too big to be a preset.')
        const read = parseFile(await f.text())
        added.push(...addAll(read.presets)); skipped += read.skipped
      } catch (e) { problems.push(`${f.name}: ${message(e)}`) }
    }
    const text = [
      added.length ? `Imported ${added.map((n) => `“${n}”`).join(', ')}. Choose Open to use it.` : '',
      skipped ? `Left out ${count(skipped, 'item')} this version doesn’t know.` : '',
      ...problems,
    ].filter(Boolean).join(' ')
    setNote({ text, bad: !!problems.length })
  }

  return (
    <dialog ref={dialog} className="ha" onClose={onClose} aria-labelledby="presets-title">
      <header><h2 id="presets-title">Presets</h2><button className="quiet" onClick={() => dialog.current?.close()}>Close</button></header>
      <div className="ha-body">
        <form className="field" onSubmit={(e) => {
          e.preventDefault()
          if (chosen) attempt(() => { const { room, items } = useStore.getState(); save(chosen, { room, items }); setFresh(chosen); return { text: `Saved “${chosen}”.` } })
        }}>
          <label htmlFor="preset-name">Save this room as</label>
          <div className="save">
            <input id="preset-name" value={name} maxLength={NAME_MAX} placeholder="Cosy evening" autoComplete="off" onChange={(e) => setName(e.target.value)} onFocus={(e) => e.target.select()} />
            <button className="primary" disabled={!chosen}>{replaces ? 'Replace' : 'Save'}</button>
          </div>
          {replaces && <small>You already have a preset with this name. Replacing it can’t be undone.</small>}
        </form>
        {note && <p className={note.bad ? 'warn' : 'note'} role="status">{note.text}{note.undo && <button className="quiet" onClick={() => attempt(() => { const [back] = addAll([note.undo!]); return { text: `“${back}” is back.` } })}>Undo</button>}</p>}
        <section>
          <h2>Your presets</h2>
          {presets.length ? (
            <ul className="presets">
              {presets.map((p) => (
                <li key={p.name}>
                  <span><b>{p.name}</b><small>{count(p.items.length, 'item')}, {p.room.width.toFixed(1)} × {p.room.depth.toFixed(1)} m</small></span>
                  <button aria-label={`Open ${p.name}`} onClick={() => open(p)}>Open</button>
                  <button aria-label={`Download ${p.name}`} onClick={() => download(p)}>Download</button>
                  <button className="danger" aria-label={`Delete ${p.name}`} onClick={() => attempt(() => { remove(p.name); return { text: `Deleted “${p.name}”.`, undo: p } })}>Delete</button>
                </li>
              ))}
            </ul>
          ) : <p className="hint">Nothing saved yet. Name your room above to keep it here.</p>}
        </section>
        <div className="import">
          <button onClick={() => file.current?.click()}>Import from file</button>
          <input ref={file} type="file" hidden multiple accept=".json,application/json" aria-label="Preset files" onChange={(e) => { const files = [...(e.target.files ?? [])]; e.target.value = ''; void importFiles(files) }} />
          <p className="hint">Presets stay in this browser. Download one to back it up, move it or share it. The file includes the entity names you connected.</p>
        </div>
      </div>
    </dialog>
  )
}
