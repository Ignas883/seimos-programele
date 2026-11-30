import React, { useEffect, useState } from 'react'
import { supabase, errText } from '../supabase'
import { pushSupported, currentSubscription, enablePush, disablePush } from '../push'
import { useApp } from '../App.jsx'

export default function Notifications() {
  const { isParent } = useApp()
  const [on, setOn] = useState(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState(null)

  useEffect(() => {
    currentSubscription().then((s) => setOn(!!s && Notification.permission === 'granted')).catch(() => setOn(false))
  }, [])

  async function run(fn, okText) {
    setBusy(true)
    setMsg(null)
    try {
      await fn()
      if (okText) setMsg({ ok: true, text: okText })
    } catch (e) {
      setMsg({ ok: false, text: errText(e) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <section>
      <h2>Pranešimai 🔔</h2>
      {!pushSupported() ? (
        <p className="muted small">Ši naršyklė nepalaiko pranešimų. Atidarykite programėlę per Chrome ir įsidiekite ją į pradžios ekraną.</p>
      ) : (
        <>
          <p className="muted small">
            Priminimai apie neatliktas užduotis 8:00, 16:00 ir 19:00.
            {isParent ? ' Tėvams – ir iš karto, kai kas nors pažymi užduotį atliktą ar prašo prizo.' : ''}
          </p>
          {on ? (
            <div className="two">
              <button disabled={busy} onClick={() => run(() => supabase.rpc('send_test_push').then(({ error }) => { if (error) throw error }), 'Išsiųsta – pranešimas turėtų ateiti per kelias sekundes.')}>Bandomasis</button>
              <button disabled={busy} className="danger" onClick={() => run(async () => { await disablePush(); setOn(false) }, 'Pranešimai išjungti šiame telefone.')}>Išjungti</button>
            </div>
          ) : (
            <button className="primary" disabled={busy || on === null} onClick={() => run(async () => { await enablePush(); setOn(true) }, 'Pranešimai įjungti šiame telefone ✔')}>
              Įjungti pranešimus šiame telefone
            </button>
          )}
          {msg && <div className={'note ' + (msg.ok ? 'ok' : 'err')} style={{ marginTop: 8 }}>{msg.text}</div>}
        </>
      )}
    </section>
  )
}
