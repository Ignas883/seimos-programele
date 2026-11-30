import React, { useEffect, useState } from 'react'
import { supabase, errText } from '../supabase'
import { useLive, q } from '../hooks'
import { useApp } from '../App.jsx'
import { Modal, fmtDate } from '../components/ui.jsx'
import Notifications from '../components/Notifications.jsx'
import ThemePicker from '../components/ThemePicker.jsx'

export default function Family() {
  const { me, members, family, isParent, session } = useApp()
  const [code, setCode] = useState(null)
  const [err, setErr] = useState('')
  const [editM, setEditM] = useState(null)

  const { data: invites } = useLive(
    async () => (isParent
      ? q(supabase.from('family_invites').select('*').is('used_at', null).gt('expires_at', new Date().toISOString()).order('created_at', { ascending: false }))
      : []),
    ['family_invites', 'members'],
    [isParent]
  )

  async function invite(role) {
    setErr('')
    const { data, error } = await supabase.rpc('create_invite', { p_role: role })
    if (error) return setErr(errText(error))
    setCode({ code: data, role })
  }

  async function share(c) {
    const text = `Prisijunk prie mūsų šeimos programėlės: ${window.location.origin}${import.meta.env.BASE_URL}\nKvietimo kodas: ${c}`
    if (navigator.share) {
      try { await navigator.share({ text }) } catch { /* atšaukta */ }
    } else {
      await navigator.clipboard?.writeText(text)
      alert('Nukopijuota!')
    }
  }

  async function cancelInvite(id) {
    await supabase.from('family_invites').delete().eq('id', id)
  }

  return (
    <div className="page">
      {err && <div className="note err">{err}</div>}
      <section>
        <h2>{family.name}</h2>
        {members.map((m) => (
          <div className="item" key={m.member_id} onClick={() => isParent && setEditM(m)}>
            <div className="avatar">{m.display_name.slice(0, 1).toUpperCase()}</div>
            <div className="grow">
              <div className="title">{m.display_name}{m.member_id === me.id ? ' (aš)' : ''}</div>
              <div className="sub">{m.role === 'parent' ? 'Tėvai' : 'Vaikas'}</div>
            </div>
            <span className="pill done">{m.balance} ⭐</span>
          </div>
        ))}
      </section>

      {isParent && (
        <section>
          <h2>Pakviesti narį</h2>
          <p className="muted small">Kodas vienkartinis ir galioja 7 dienas. Narys susikuria paskyrą, tada įveda kodą.</p>
          <div className="two">
            <button onClick={() => invite('parent')}>+ Tėvas / mama</button>
            <button onClick={() => invite('child')}>+ Vaikas</button>
          </div>
          {code && (
            <div className="card code">
              <div className="muted small">{code.role === 'parent' ? 'Tėvų' : 'Vaiko'} kvietimo kodas</div>
              <div className="big">{code.code}</div>
              <button className="primary" onClick={() => share(code.code)}>Dalintis</button>
            </div>
          )}
          {invites?.filter((i) => i.code !== code?.code).map((i) => (
            <div className="item small" key={i.id}>
              <div className="grow"><b className="mono">{i.code}</b> <span className="sub">· {i.role === 'parent' ? 'tėvai' : 'vaikas'} · galioja iki {fmtDate(i.expires_at)}</span></div>
              <button className="link" onClick={() => cancelInvite(i.id)}>Atšaukti</button>
            </div>
          ))}
        </section>
      )}

      <ThemePicker />

      <Notifications />

      <section>
        <h2>Paskyra</h2>
        <div className="muted small">{session.user.email}</div>
        <button onClick={() => supabase.auth.signOut()}>Atsijungti</button>
      </section>

      <section>
        <p className="muted small">Netrukus: šeimos finansai, šventės ir išvykos.</p>
      </section>

      {editM && <MemberForm m={editM} onClose={() => setEditM(null)} />}
    </div>
  )
}

function MemberForm({ m, onClose }) {
  const { me, reloadMe } = useApp()
  const [name, setName] = useState(m.display_name)
  const [role, setRole] = useState(m.role)
  const [birthday, setBirthday] = useState('')
  const [err, setErr] = useState('')
  useEffect(() => {
    supabase.from('members').select('birthday').eq('id', m.member_id).single().then(({ data }) => setBirthday(data?.birthday || ''))
  }, [m.member_id])
  const self = m.member_id === me.id

  async function save(e) {
    e.preventDefault()
    const { error } = await supabase.from('members').update({ display_name: name.trim(), role, birthday: birthday || null }).eq('id', m.member_id)
    if (error) return setErr(errText(error))
    reloadMe()
    onClose()
  }
  async function remove() {
    if (!confirm(`Pašalinti ${m.display_name} iš šeimos? Jo taškų istorija bus ištrinta.`)) return
    const { error } = await supabase.from('members').delete().eq('id', m.member_id)
    if (error) return setErr(errText(error))
    reloadMe()
    onClose()
  }

  return (
    <Modal title="Šeimos narys" onClose={onClose}>
      <form onSubmit={save} className="form">
        <label>Vardas<input required maxLength={40} value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label>Gimimo data (gimtadienis rodomas kalendoriuje)<input type="date" value={birthday} onChange={(e) => setBirthday(e.target.value)} /></label>
        <label>Rolė
          <select value={role} onChange={(e) => setRole(e.target.value)} disabled={self}>
            <option value="parent">Tėvai</option>
            <option value="child">Vaikas</option>
          </select>
        </label>
        {err && <div className="note err">{err}</div>}
        <button className="primary">Išsaugoti</button>
        {!self && <button type="button" className="danger" onClick={remove}>Pašalinti iš šeimos</button>}
      </form>
    </Modal>
  )
}
