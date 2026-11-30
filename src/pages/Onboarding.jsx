import React, { useState } from 'react'
import { supabase, errText } from '../supabase'

export default function Onboarding({ onDone }) {
  const [mode, setMode] = useState(null) // create | join
  const [familyName, setFamilyName] = useState('')
  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setErr('')
    const { error } =
      mode === 'create'
        ? await supabase.rpc('create_family', { p_family_name: familyName.trim(), p_display_name: name.trim() })
        : await supabase.rpc('join_family', { p_code: code.trim(), p_display_name: name.trim() })
    setBusy(false)
    if (error) return setErr(errText(error))
    onDone()
  }

  return (
    <div className="auth">
      <h1>Sveiki! 👋</h1>
      {!mode && (
        <div className="stack">
          <button className="primary" onClick={() => setMode('create')}>Sukurti naują šeimą</button>
          <button onClick={() => setMode('join')}>Prisijungti su kvietimo kodu</button>
          <p className="muted small">Šeimą kuria vienas iš tėvų. Kiti nariai prisijungia su kodu, kurį jis sugeneruoja skiltyje „Šeima“.</p>
        </div>
      )}
      {mode && (
        <form onSubmit={submit} className="card">
          {mode === 'create' ? (
            <label>Šeimos pavadinimas
              <input required maxLength={80} placeholder="pvz. Petraičių šeima" value={familyName} onChange={(e) => setFamilyName(e.target.value)} />
            </label>
          ) : (
            <label>Kvietimo kodas
              <input required maxLength={12} placeholder="pvz. 4F9A2C1B" value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())} style={{ letterSpacing: 2 }} />
            </label>
          )}
          <label>Jūsų vardas programėlėje
            <input required maxLength={40} placeholder="pvz. Tėtis" value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          {err && <div className="note err">{err}</div>}
          <button className="primary" disabled={busy}>{mode === 'create' ? 'Sukurti' : 'Prisijungti'}</button>
          <button type="button" className="link" onClick={() => setMode(null)}>Atgal</button>
        </form>
      )}
      <button className="link" onClick={() => supabase.auth.signOut()}>Atsijungti</button>
    </div>
  )
}
