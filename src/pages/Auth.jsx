import React, { useState } from 'react'
import { supabase, errText } from '../supabase'

export default function Auth() {
  const [mode, setMode] = useState('login') // login | signup | reset
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState(null)

  const redirectTo = window.location.origin + import.meta.env.BASE_URL

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setMsg(null)
    try {
      if (mode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({ email, password })
        if (error) throw error
      } else if (mode === 'signup') {
        const { data, error } = await supabase.auth.signUp({
          email, password, options: { emailRedirectTo: redirectTo },
        })
        if (error) throw error
        if (!data.session) setMsg({ ok: true, text: 'Išsiuntėme laišką. Paspauskite jame esančią nuorodą ir prisijunkite.' })
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo })
        if (error) throw error
        setMsg({ ok: true, text: 'Slaptažodžio atkūrimo nuoroda išsiųsta į el. paštą.' })
      }
    } catch (err) {
      setMsg({ ok: false, text: errText(err) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="auth">
      <img src={import.meta.env.BASE_URL + 'icon.svg'} alt="" className="logo" />
      <h1>Šeimos programėlė</h1>
      <p className="muted">Užduotys, prizai, pirkiniai ir šeimos finansai – vienoje vietoje.</p>
      <form onSubmit={submit} className="card">
        <label>El. paštas
          <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        {mode !== 'reset' && (
          <label>Slaptažodis
            <input type="password" minLength={6} required value={password}
              autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
              onChange={(e) => setPassword(e.target.value)} />
          </label>
        )}
        {msg && <div className={msg.ok ? 'note ok' : 'note err'}>{msg.text}</div>}
        <button className="primary" disabled={busy}>
          {mode === 'login' ? 'Prisijungti' : mode === 'signup' ? 'Registruotis' : 'Siųsti nuorodą'}
        </button>
      </form>
      <div className="links">
        {mode !== 'login' && <button className="link" onClick={() => setMode('login')}>Jau turiu paskyrą</button>}
        {mode !== 'signup' && <button className="link" onClick={() => setMode('signup')}>Sukurti paskyrą</button>}
        {mode === 'login' && <button className="link" onClick={() => setMode('reset')}>Pamiršau slaptažodį</button>}
      </div>
    </div>
  )
}
