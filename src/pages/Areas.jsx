import React, { useState } from 'react'
import { supabase, errText } from '../supabase'
import { useLive, q } from '../hooks'
import { useApp } from '../App.jsx'
import { Modal, Empty } from '../components/ui.jsx'

export default function Areas() {
  const { members, isParent, me } = useApp()
  const [edit, setEdit] = useState(null)
  const [err, setErr] = useState('')

  const { data } = useLive(
    async () => {
      const [areas, tasks] = await Promise.all([
        q(supabase.from('responsibility_areas').select('*').order('sort').order('name')),
        q(supabase.from('tasks').select('id, area_id, title, assigned_to').eq('is_active', true)),
      ])
      return { areas, tasks }
    },
    ['responsibility_areas', 'tasks'],
    []
  )
  if (!data) return <div className="muted">Kraunama…</div>

  const name = (id) => members.find((m) => m.member_id === id)?.display_name

  async function setOwner(area, owner) {
    setErr('')
    const { error } = await supabase.from('responsibility_areas').update({ owner_id: owner || null }).eq('id', area.id)
    if (error) setErr(errText(error))
  }

  const mineCount = data.areas.filter((a) => a.owner_id === me.id).length

  return (
    <div className="page">
      {err && <div className="note err">{err}</div>}
      <section>
        <div className="row-between">
          <h2>Atsakomybių lentelė</h2>
          {isParent && <button className="primary sm" onClick={() => setEdit({})}>+ Sritis</button>}
        </div>
        <p className="muted small">
          {isParent
            ? 'Naujos srities užduotys automatiškai priskiriamos atsakingam nariui. Pakeitus atsakingąjį, aktyvios užduotys pereina jam.'
            : `Tu atsakingas už ${mineCount} ${mineCount === 1 ? 'sritį' : 'sritis'}.`}
        </p>
        {data.areas.length === 0 && <Empty text="Sričių dar nėra" />}
        <div className="resp">
          {data.areas.map((a) => {
            const tasks = data.tasks.filter((t) => t.area_id === a.id)
            return (
              <div className={'resp-row' + (a.owner_id === me.id ? ' me' : '')} key={a.id}>
                <div className="resp-area" onClick={() => isParent && setEdit(a)}>
                  <span className="resp-icon">{a.icon || '📌'}</span>
                  <div>
                    <div className="title">{a.name}</div>
                    <div className="sub">{tasks.length ? tasks.map((t) => t.title).join(', ') : 'užduočių nėra'}</div>
                  </div>
                </div>
                {isParent ? (
                  <select value={a.owner_id || ''} onChange={(e) => setOwner(a, e.target.value)}>
                    <option value="">— nepaskirta —</option>
                    {members.map((m) => <option key={m.member_id} value={m.member_id}>{m.display_name}</option>)}
                  </select>
                ) : (
                  <span className={'pill ' + (a.owner_id ? 'done' : '')}>{name(a.owner_id) || 'nepaskirta'}</span>
                )}
              </div>
            )
          })}
        </div>
      </section>

      <section>
        <h2>Suvestinė</h2>
        {members.map((m) => {
          const areas = data.areas.filter((a) => a.owner_id === m.member_id)
          const tasks = data.tasks.filter((t) => t.assigned_to === m.member_id)
          return (
            <div className="item small" key={m.member_id}>
              <div className="avatar">{m.display_name.slice(0, 1).toUpperCase()}</div>
              <div className="grow">
                <div className="title">{m.display_name}</div>
                <div className="sub">{areas.length ? areas.map((a) => (a.icon || '') + ' ' + a.name).join(' · ') : 'sričių nėra'}</div>
              </div>
              <span className="pill">{tasks.length} užd.</span>
            </div>
          )
        })}
      </section>

      {edit && <AreaForm area={edit} onClose={() => setEdit(null)} />}
    </div>
  )
}

const ICONS = ['🗑️', '🍽️', '🛏️', '🧹', '👕', '🪴', '🐶', '🛒', '🚗', '📚', '🍳', '🧺', '🪟', '🚿', '🌳', '📌']

function AreaForm({ area, onClose }) {
  const { members } = useApp()
  const [name, setName] = useState(area.name || '')
  const [icon, setIcon] = useState(area.icon || '📌')
  const [owner, setOwner] = useState(area.owner_id || '')
  const [err, setErr] = useState('')

  async function save(e) {
    e.preventDefault()
    const row = { name: name.trim(), icon, owner_id: owner || null }
    const { error } = area.id
      ? await supabase.from('responsibility_areas').update(row).eq('id', area.id)
      : await supabase.from('responsibility_areas').insert({ ...row, sort: 100 })
    if (error) return setErr(errText(error))
    onClose()
  }
  async function remove() {
    if (!confirm('Pašalinti sritį? Jos užduotys liks, tik be srities.')) return
    const { error } = await supabase.from('responsibility_areas').delete().eq('id', area.id)
    if (error) return setErr(errText(error))
    onClose()
  }

  return (
    <Modal title={area.id ? 'Redaguoti sritį' : 'Nauja sritis'} onClose={onClose}>
      <form onSubmit={save} className="form">
        <label>Pavadinimas<input required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} placeholder="pvz. Šuns vedžiojimas" /></label>
        <div>
          <div className="muted small" style={{ marginBottom: 6 }}>Ikona</div>
          <div className="icons">
            {ICONS.map((i) => (
              <button type="button" key={i} className={i === icon ? 'on' : ''} onClick={() => setIcon(i)}>{i}</button>
            ))}
          </div>
        </div>
        <label>Atsakingas
          <select value={owner} onChange={(e) => setOwner(e.target.value)}>
            <option value="">— nepaskirta —</option>
            {members.map((m) => <option key={m.member_id} value={m.member_id}>{m.display_name}</option>)}
          </select>
        </label>
        {err && <div className="note err">{err}</div>}
        <button className="primary">Išsaugoti</button>
        {area.id && <button type="button" className="danger" onClick={remove}>Pašalinti</button>}
      </form>
    </Modal>
  )
}
