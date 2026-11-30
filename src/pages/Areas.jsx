import React, { useState } from 'react'
import { supabase, errText } from '../supabase'
import { useLive, q } from '../hooks'
import { useApp } from '../App.jsx'
import { Modal, Empty } from '../components/ui.jsx'
import MemberPicker from '../components/MemberPicker.jsx'

export default function Areas() {
  const { members, isParent, me } = useApp()
  const [edit, setEdit] = useState(null)
  const [err, setErr] = useState('')

  const { data } = useLive(
    async () => {
      const [areas, tasks, areaMembers, assignees] = await Promise.all([
        q(supabase.from('responsibility_areas').select('*').order('sort').order('name')),
        q(supabase.from('tasks').select('id, area_id, title').eq('is_active', true)),
        q(supabase.from('area_members').select('area_id, member_id')),
        q(supabase.from('task_assignees').select('task_id, member_id')),
      ])
      return { areas, tasks, areaMembers, assignees }
    },
    ['responsibility_areas', 'tasks', 'area_members', 'task_assignees'],
    []
  )
  if (!data) return <div className="muted">Kraunama…</div>

  const name = (id) => members.find((m) => m.member_id === id)?.display_name
  const membersOf = (areaId) => data.areaMembers.filter((a) => a.area_id === areaId).map((a) => a.member_id)

  async function toggle(area, memberId) {
    setErr('')
    const has = membersOf(area.id).includes(memberId)
    const { error } = has
      ? await supabase.from('area_members').delete().eq('area_id', area.id).eq('member_id', memberId)
      : await supabase.from('area_members').insert({ area_id: area.id, member_id: memberId })
    if (error) setErr(errText(error))
  }

  const myAreas = data.areas.filter((a) => membersOf(a.id).includes(me.id)).length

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
            ? 'Paspauskite vardus, kad pažymėtumėte, kas atsakingas. Už sritį gali būti atsakingi keli; konkretų darbą priskirsite kurdami užduotį.'
            : `Tu atsakingas už ${myAreas} ${myAreas === 1 ? 'sritį' : 'sritis'}.`}
        </p>
        {data.areas.length === 0 && <Empty text="Sričių dar nėra" />}
        <div className="resp">
          {data.areas.map((a) => {
            const am = membersOf(a.id)
            const tasks = data.tasks.filter((t) => t.area_id === a.id)
            return (
              <div className={'resp-card' + (am.includes(me.id) ? ' me' : '')} key={a.id}>
                <div className="resp-area" onClick={() => isParent && setEdit(a)}>
                  <span className="resp-icon">{a.icon || '📌'}</span>
                  <div>
                    <div className="title">{a.name}</div>
                    <div className="sub">{tasks.length ? tasks.map((t) => t.title).join(', ') : 'užduočių nėra'}</div>
                  </div>
                  {isParent && <span className="chev">›</span>}
                </div>
                {isParent ? (
                  <div className="mpick small">
                    {members.map((m) => (
                      <button type="button" key={m.member_id} className={am.includes(m.member_id) ? 'on' : ''} onClick={() => toggle(a, m.member_id)}>
                        {am.includes(m.member_id) ? '✓ ' : ''}{m.display_name}
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="sub">Atsakingi: {am.length ? am.map(name).join(', ') : 'nepaskirta'}</div>
                )}
              </div>
            )
          })}
        </div>
      </section>

      <section>
        <h2>Suvestinė</h2>
        {members.map((m) => {
          const areas = data.areas.filter((a) => membersOf(a.id).includes(m.member_id))
          const taskCount = data.assignees.filter((x) => x.member_id === m.member_id && data.tasks.some((t) => t.id === x.task_id)).length
          return (
            <div className="item small" key={m.member_id}>
              <div className="avatar">{m.display_name.slice(0, 1).toUpperCase()}</div>
              <div className="grow">
                <div className="title">{m.display_name}</div>
                <div className="sub">{areas.length ? areas.map((a) => (a.icon || '') + ' ' + a.name).join(' · ') : 'sričių nėra'}</div>
              </div>
              <span className="pill">{taskCount} užd.</span>
            </div>
          )
        })}
      </section>

      {edit && <AreaForm area={edit} initial={edit.id ? membersOf(edit.id) : []} onClose={() => setEdit(null)} />}
    </div>
  )
}

const ICONS = ['🗑️', '🍽️', '🛏️', '🧹', '👕', '🪴', '🌳', '🐱', '🐶', '🛒', '🚗', '📚', '🍳', '🧺', '🪟', '🚿', '❄️', '📌']

function AreaForm({ area, initial, onClose }) {
  const [name, setName] = useState(area.name || '')
  const [icon, setIcon] = useState(area.icon || '📌')
  const [who, setWho] = useState(initial)
  const [err, setErr] = useState('')

  async function save(e) {
    e.preventDefault()
    setErr('')
    const row = { name: name.trim(), icon }
    let id = area.id
    if (id) {
      const { error } = await supabase.from('responsibility_areas').update(row).eq('id', id)
      if (error) return setErr(errText(error))
    } else {
      const { data, error } = await supabase.from('responsibility_areas').insert({ ...row, sort: 100 }).select('id').single()
      if (error) return setErr(errText(error))
      id = data.id
    }
    const remove = initial.filter((m) => !who.includes(m))
    const add = who.filter((m) => !initial.includes(m))
    if (remove.length) await supabase.from('area_members').delete().eq('area_id', id).in('member_id', remove)
    if (add.length) {
      const { error } = await supabase.from('area_members').insert(add.map((m) => ({ area_id: id, member_id: m })))
      if (error) return setErr(errText(error))
    }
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
        <label>Pavadinimas<input required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} placeholder="pvz. Katino priežiūra" /></label>
        <div>
          <div className="muted small" style={{ marginBottom: 6 }}>Ikona</div>
          <div className="icons">
            {ICONS.map((i) => (
              <button type="button" key={i} className={i === icon ? 'on' : ''} onClick={() => setIcon(i)}>{i}</button>
            ))}
          </div>
        </div>
        <div>
          <div className="muted small" style={{ marginBottom: 6 }}>Atsakingi</div>
          <MemberPicker value={who} onChange={setWho} />
        </div>
        {err && <div className="note err">{err}</div>}
        <button className="primary">Išsaugoti</button>
        {area.id && <button type="button" className="danger" onClick={remove}>Pašalinti</button>}
      </form>
    </Modal>
  )
}
