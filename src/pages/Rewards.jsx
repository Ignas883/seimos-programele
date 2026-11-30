import React, { useState } from 'react'
import { supabase, errText } from '../supabase'
import { useLive, q } from '../hooks'
import { useApp } from '../App.jsx'
import { Modal, Empty, fmtDate } from '../components/ui.jsx'
import { celebrateFrom, haptic, confetti } from '../fx'

export default function Rewards() {
  const { me, members, isParent } = useApp()
  const [edit, setEdit] = useState(null)
  const [bonus, setBonus] = useState(false)
  const [err, setErr] = useState('')
  const myBalance = members.find((m) => m.member_id === me.id)?.balance ?? 0
  const name = (id) => members.find((m) => m.member_id === id)?.display_name || '—'

  const { data } = useLive(
    async () => {
      const [rewards, requests, ledger] = await Promise.all([
        q(supabase.from('rewards').select('*').eq('is_active', true).order('cost_points')),
        q(supabase.from('reward_requests').select('*, rewards(title)').order('created_at', { ascending: false }).limit(30)),
        q(supabase.from('points_ledger').select('*').order('created_at', { ascending: false }).limit(40)),
      ])
      return { rewards, requests, ledger }
    },
    ['rewards', 'reward_requests', 'points_ledger'],
    []
  )
  if (!data) return <div className="muted">Kraunama…</div>

  const pending = data.requests.filter((r) => r.status === 'pending')
  const myPendingIds = new Set(pending.filter((r) => r.member_id === me.id).map((r) => r.reward_id))
  const ledger = isParent ? data.ledger : data.ledger.filter((l) => l.member_id === me.id)

  async function request(r, ev) {
    setErr('')
    celebrateFrom(ev, '🎁', true)
    const { error } = await supabase.from('reward_requests').insert({ reward_id: r.id, member_id: me.id })
    if (error) setErr(errText(error))
  }

  async function review(r, status) {
    setErr('')
    const { error } = await supabase
      .from('reward_requests')
      .update({ status, reviewed_by: me.id, reviewed_at: new Date().toISOString() })
      .eq('id', r.id)
    if (error) return setErr(errText(error))
    if (status === 'approved') { haptic([20, 40, 20]); confetti({ count: 80 }) } else haptic(30)
  }

  return (
    <div className="page">
      {err && <div className="note err">{err}</div>}

      {isParent && pending.length > 0 && (
        <section>
          <h2>Prašymai</h2>
          {pending.map((r) => (
            <div className="item" key={r.id}>
              <div className="grow">
                <div className="title">{r.rewards?.title}</div>
                <div className="sub">{name(r.member_id)} · {fmtDate(r.created_at)} · −{r.cost_points} ⭐</div>
              </div>
              <button className="ok" onClick={() => review(r, 'approved')}>✓</button>
              <button className="no" onClick={() => review(r, 'rejected')}>✕</button>
            </div>
          ))}
        </section>
      )}

      <section>
        <div className="row-between">
          <h2>Prizai</h2>
          {isParent && <button className="primary sm" onClick={() => setEdit({})}>+ Naujas</button>}
        </div>
        {data.rewards.length === 0 && <Empty text={isParent ? 'Sukurkite prizų, už kuriuos galima iškeisti taškus' : 'Prizų dar nėra'} />}
        {data.rewards.map((r) => {
          const enough = myBalance >= r.cost_points
          const waiting = myPendingIds.has(r.id)
          return (
            <div className="item" key={r.id}>
              <div className="grow" onClick={() => isParent && setEdit(r)}>
                <div className="title">{r.title}</div>
                <div className="sub">{r.cost_points} ⭐{r.description ? ' · ' + r.description : ''}</div>
                {!enough && <div className="progress"><span style={{ width: Math.min(100, (myBalance / r.cost_points) * 100) + '%' }} /></div>}
              </div>
              {waiting ? (
                <span className="pill wait">Laukia</span>
              ) : (
                <button className="primary sm" disabled={!enough} onClick={(e) => request(r, e)}>
                  {enough ? 'Noriu' : `Trūksta ${r.cost_points - myBalance}`}
                </button>
              )}
            </div>
          )
        })}
      </section>

      <section>
        <div className="row-between">
          <h2>Taškų istorija</h2>
          {isParent && <button className="sm" onClick={() => setBonus(true)}>± Taškai</button>}
        </div>
        {ledger.length === 0 && <Empty text="Taškų dar nesurinkta" />}
        {ledger.map((l) => (
          <div className="item small" key={l.id}>
            <div className="grow">
              <div>{l.reason}</div>
              <div className="sub">{isParent ? name(l.member_id) + ' · ' : ''}{fmtDate(l.created_at)}</div>
            </div>
            <span className={'pill ' + (l.delta >= 0 ? 'done' : 'rej')}>{l.delta > 0 ? '+' : ''}{l.delta} ⭐</span>
          </div>
        ))}
      </section>

      {edit && <RewardForm reward={edit} onClose={() => setEdit(null)} />}
      {bonus && <BonusForm onClose={() => setBonus(false)} />}
    </div>
  )
}

function RewardForm({ reward, onClose }) {
  const [f, setF] = useState({ title: reward.title || '', description: reward.description || '', cost_points: reward.cost_points ?? 50 })
  const [err, setErr] = useState('')
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })

  async function save(e) {
    e.preventDefault()
    const row = { title: f.title.trim(), description: f.description.trim() || null, cost_points: Number(f.cost_points) }
    const { error } = reward.id
      ? await supabase.from('rewards').update(row).eq('id', reward.id)
      : await supabase.from('rewards').insert(row)
    if (error) return setErr(errText(error))
    onClose()
  }
  async function archive() {
    if (!confirm('Pašalinti prizą?')) return
    await supabase.from('rewards').update({ is_active: false }).eq('id', reward.id)
    onClose()
  }

  return (
    <Modal title={reward.id ? 'Redaguoti prizą' : 'Naujas prizas'} onClose={onClose}>
      <form onSubmit={save} className="form">
        <label>Pavadinimas<input required maxLength={120} value={f.title} onChange={set('title')} placeholder="pvz. 1 val. kompiuterinių žaidimų" /></label>
        <label>Aprašymas<input value={f.description} onChange={set('description')} /></label>
        <label>Kaina taškais<input type="number" min={1} required value={f.cost_points} onChange={set('cost_points')} /></label>
        {err && <div className="note err">{err}</div>}
        <button className="primary">Išsaugoti</button>
        {reward.id && <button type="button" className="danger" onClick={archive}>Pašalinti</button>}
      </form>
    </Modal>
  )
}

function BonusForm({ onClose }) {
  const { members, me } = useApp()
  const [member, setMember] = useState(members.find((m) => m.role === 'child')?.member_id || members[0]?.member_id)
  const [delta, setDelta] = useState(10)
  const [reason, setReason] = useState('')
  const [err, setErr] = useState('')

  async function save(e) {
    e.preventDefault()
    const { error } = await supabase.from('points_ledger').insert({
      member_id: member, delta: Number(delta), reason: reason.trim() || (delta >= 0 ? 'Premija' : 'Nuobauda'), created_by: me.id,
    })
    if (error) return setErr(errText(error))
    onClose()
  }

  return (
    <Modal title="Pridėti / atimti taškų" onClose={onClose}>
      <form onSubmit={save} className="form">
        <label>Kam
          <select value={member} onChange={(e) => setMember(e.target.value)}>
            {members.map((m) => <option key={m.member_id} value={m.member_id}>{m.display_name}</option>)}
          </select>
        </label>
        <label>Taškai (minusas – atimti)<input type="number" required value={delta} onChange={(e) => setDelta(e.target.value)} /></label>
        <label>Priežastis<input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="pvz. Puikus pažymys" /></label>
        {err && <div className="note err">{err}</div>}
        <button className="primary">Išsaugoti</button>
      </form>
    </Modal>
  )
}
