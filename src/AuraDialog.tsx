import { useEffect, useRef, useState } from 'react'
import { auraLink, saveAddress, savedAddress } from './aura'
import { cleanName } from './presets'
import { useStore } from './store'

export function AuraDialog({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [address, setAddress] = useState(() => savedAddress() || 'http://localhost:8099'), [error, setError] = useState('')
  const name = cleanName(useStore((s) => s.room.name)) || 'Room'
  useEffect(() => { if (!dialog.current?.open) dialog.current?.showModal() }, [])
  const open = () => {
    const { room, items } = useStore.getState()
    try {
      const { base, link } = auraLink(address, { name, room, items })
      saveAddress(base)
      window.open(link, '_blank', 'noopener')
      dialog.current?.close()
    } catch (e) { setError(e instanceof Error ? e.message : String(e)) }
  }
  return (
    <dialog ref={dialog} className="ha" onClose={onClose} aria-labelledby="aura-title">
      <header><h2 id="aura-title">Add to Aura</h2><button className="quiet" onClick={() => dialog.current?.close()}>Close</button></header>
      <form className="ha-body" onSubmit={(e) => { e.preventDefault(); open() }}>
        <p>Aura opens in a new tab with <b>{name}</b>, and asks before adding it.</p>
        <label className="field">
          <span>Aura address</span>
          <input autoFocus inputMode="url" spellCheck={false} autoCapitalize="off" value={address} onChange={(e) => { setAddress(e.target.value); setError('') }} />
          <small>The address you use to open Aura in this browser.</small>
        </label>
        {error && <p className="warn" role="alert">{error}</p>}
        <div className="actions"><button className="primary">Open Aura</button></div>
        <p className="hint">Aura shows your rooms as a live 3D dashboard. <a href="https://github.com/siddhesh1008/aura" target="_blank" rel="noreferrer">Get Aura</a></p>
      </form>
    </dialog>
  )
}
