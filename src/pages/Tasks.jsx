import React, { useState } from 'react'
import { supabase, errText } from '../supabase'
import { useLive, q } from '../hooks'
import { useApp } from '../App.jsx'
import { Modal, Empty, fmtDate } from '../components/ui.jsx'

const REC = { none: 'Vienkartinė', daily: 'Kasdien', weekly: 'Kas savaitę' }

function periodStart(rec) {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  if (rec === 'daily') return d
  if (rec === 'weekly') {
    const dow = (d.getDay() + 6) % 7 // pirmadienis = 0
    d.setDate(d.getDate() - dow)
    return d
  }
  return new Date(0)
}

export default function Tasks() {
  const { me, members, isParent } = useApp()
  const [edit, setEdit] = useState(null) // null | {} | task
  const [err, setErr] = useState('')

  const { data } = useLive(
    async () => {
      const since = new Date(Date.now() - 8 * 864e5).toISOString()
      const [tasks, recent, pending, areas] = await Promise.all([
        q(supabase.from('tasks').select('*').eq('is_active', true).order('created_at')),
        q(supabase.from('task_completions').select('*').gte('completed_at', since).order('completed_at', { ascending: false })),
        q(supabase.from('task_completions').select('*').eq('status', 'pending').order('completed_at')),
        q(supabase.from('responsibility_areas').select('*').order('sort')),
      ])
      const map = new Map([...recent, ...pending].map((c) => [c.id, c]))
      return { tasks, completions: [...map.values()], pending, areas }
    },
    ['tasks', 'task_completions', 'responsibility_areas'],
    []
  )

  if (!data) return <div className="muted">Kraunama…</div>
  const name = (id) => members.find((m) => m.member_id === id)?.display_name || '—'
  const taskById = (id) => data.tasks.find((t) => t.id === id)
  const areaIcon = (id) => { const a = data.areas.find((x) => x.id === id); return a ? (a.icon || '📌') + ' ' : '' }

  // Ar užduotis šiame periode jau atlikta (arba laukia patvirtinimo)?
  function stateFor(task) {
    const start = periodStart(task.recurrence)
    const relevant = data.completions.filter(
      (c) => c.task_id === task.id && c.status !== 'rejected' && new Date(c.completed_at) >= start
    )
    const mine = relevant.find((c) => c.member_id === me.id)
    if (mine) return mine.status // pending | approved
    // vienkartinę nepriskirtą užduotį gali atlikti tik vienas
    if (!task.assigned_to && task.recurrence === 'none' && relevant.length) return 'taken'
    return 'open'
  }

  const mine = data.tasks.filter((t) => !t.assigned_to || t.assigned_to === me.id)

  async function complete(task) {
    setErr('')
    const { error } = await supabase.from('task_completions').insert({ task_id: task.id, member_id: me.id })
    if (error) setErr(errText(error))
  }

  async function review(c, status) {
    setErr('')
    const { error } = await supabase
      .from('task_completions')
      .update({ status, reviewed_by: me.id, reviewed_at: new Date().toISOString() })
      .eq('id', c.id)
    if (error) setErr(errText(error))
    // vienkartinė priskirta užduotis po patvirtinimo – archyvuojama
    const t = taskById(c.task_id)
    if (!error && status === 'approved' && t && t.recurrence === 'none' && t.assigned_to) {
      await supabase.from('tasks').update({ is_active: false }).eq('id', t.id)
    }
  }

  return (
    <div className="page">
      {err && <div className="note err">{err}</div>}

      {isParent && data.pending.length > 0 && (
        <section>
          <h2>Laukia patvirtinimo</h2>
          {data.pending.map((c) => {
            const t = taskById(c.task_id)
            return (
              <div className="item" key={c.id}>
                <div className="grow">
                  <div className="title">{t?.title || 'Užduotis'}</div>
                  <div className="sub">{name(c.member_id)} · {fmtDate(c.completed_at)} · +{c.points} ⭐</div>
                </div>
                <button className="ok" onClick={() => review(c, 'approved')}>✓</button>
                <button className="no" onClick={() => review(c, 'rejected')}>✕</button>
              </div>
            )
          })}
        </section>
      )}

      <section>
        <h2>Mano užduotys</h2>
        {mine.length === 0 && <Empty text={isParent ? 'Užduočių dar nėra. Sukurkite pirmą!' : 'Šiuo metu užduočių nėra 🎉'} />}
        {mine.map((t) => {
          const st = stateFor(t)
          return (
            <div className={'item ' + (st !== 'open' ? 'dim' : '')} key={t.id}>
              <div className="grow">
                <div className="title">{areaIcon(t.area_id)}{t.title}</div>
                <div className="sub">
                  {REC[t.recurrence]} · +{t.points} ⭐{t.due_date ? ' · iki ' + fmtDate(t.due_date) : ''}
                </div>
                {t.description && <div className="desc">{t.description}</div>}
              </div>
              {st === 'open' && <button className="primary sm" onClick={() => complete(t)}>Atlikau</button>}
              {st === 'pending' && <span className="pill wait">Laukia</span>}
              {st === 'approved' && <span className="pill done">Atlikta</span>}
              {st === 'taken' && <span className="pill">Paimta</span>}
            </div>
          )
        })}
      </section>

      {isParent && (
        <section>
          <div className="row-between">
            <h2>Visos užduotys</h2>
            <button className="primary sm" onClick={() => setEdit({})}>+ Nauja</button>
          </div>
          {data.tasks.map((t) => (
            <div className="item" key={t.id} onClick={() => setEdit(t)}>
              <div className="grow">
                <div className="title">{areaIcon(t.area_id)}{t.title}</div>
                <div className="sub">{t.assigned_to ? name(t.assigned_to) : 'Bet kas'} · {REC[t.recurrence]} · {t.points} ⭐</div>
              </div>
              <span className="chev">›</span>
            </div>
          ))}
        </section>
      )}

      <section>
        <h2>Paskutinės savaitės istorija</h2>
        {data.completions.filter((c) => c.status !== 'pending').length === 0 && <Empty text="Kol kas tuščia" />}
        {data.completions
          .filter((c) => c.status !== 'pending')
          .slice(0, 15)
          .map((c) => (
            <div className="item small" key={c.id}>
              <div className="grow">
                <div>{taskById(c.task_id)?.title || 'Užduotis'}</div>
                <div className="sub">{name(c.member_id)} · {fmtDate(c.completed_at)}</div>
              </div>
              <span className={'pill ' + (c.status === 'approved' ? 'done' : 'rej')}>
                {c.status === 'approved' ? '+' + c.points + ' ⭐' : 'Atmesta'}
              </span>
            </div>
          ))}
      </section>

      {edit && <TaskForm task={edit} areas={data.areas} onClose={() => setEdit(null)} />}
    </div>
  )
}

function TaskForm({ task, areas, onClose }) {
  const { members, me } = useApp()
  const [f, setF] = useState({
    title: task.title || '',
    description: task.description || '',
    points: task.points ?? 10,
    assigned_to: task.assigned_to || '',
    recurrence: task.recurrence || 'none',
    due_date: task.due_date || '',
    area_id: task.area_id || '',
  })
  const [err, setErr] = useState('')
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })

  async function save(e) {
    e.preventDefault()
    const row = {
      title: f.title.trim(),
      description: f.description.trim() || null,
      points: Number(f.points) || 0,
      assigned_to: f.assigned_to || null,
      recurrence: f.recurrence,
      due_date: f.due_date || null,
      area_id: f.area_id || null,
    }
    const { error } = task.id
      ? await supabase.from('tasks').update(row).eq('id', task.id)
      : await supabase.from('tasks').insert({ ...row, created_by: me.id })
    if (error) return setErr(errText(error))
    onClose()
  }

  async function archive() {
    if (!confirm('Pašalinti šią užduotį? Istorija ir surinkti taškai išliks.')) return
    const { error } = await supabase.from('tasks').update({ is_active: false }).eq('id', task.id)
    if (error) return setErr(errText(error))
    onClose()
  }

  return (
    <Modal title={task.id ? 'Redaguoti užduotį' : 'Nauja užduotis'} onClose={onClose}>
      <form onSubmit={save} className="form">
        <label>Pavadinimas<input required maxLength={120} value={f.title} onChange={set('title')} placeholder="pvz. Išnešti šiukšles" /></label>
        <label>Aprašymas<textarea rows={2} value={f.description} onChange={set('description')} /></label>
        <div className="two">
          <label>Taškai<input type="number" min={0} max={10000} value={f.points} onChange={set('points')} /></label>
          <label>Kartojimas
            <select value={f.recurrence} onChange={set('recurrence')}>
              {Object.entries(REC).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
        </div>
        <label>Atsakomybės sritis
          <select value={f.area_id} onChange={(e) => {
            const a = areas.find((x) => x.id === e.target.value)
            setF({ ...f, area_id: e.target.value, assigned_to: a?.owner_id || f.assigned_to })
          }}>
            <option value="">— be srities —</option>
            {areas.map((a) => <option key={a.id} value={a.id}>{(a.icon || '') + ' ' + a.name}</option>)}
          </select>
        </label>
        <div className="two">
          <label>Kam
            <select value={f.assigned_to} onChange={set('assigned_to')}>
              <option value="">Bet kas</option>
              {members.map((m) => <option key={m.member_id} value={m.member_id}>{m.display_name}</option>)}
            </select>
          </label>
          <label>Terminas<input type="date" value={f.due_date} onChange={set('due_date')} /></label>
        </div>
        {err && <div className="note err">{err}</div>}
        <button className="primary">Išsaugoti</button>
        {task.id && <button type="button" className="danger" onClick={archive}>Pašalinti</button>}
      </form>
    </Modal>
  )
}
