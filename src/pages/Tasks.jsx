import React, { useState } from 'react'
import { supabase, errText } from '../supabase'
import { useLive, q } from '../hooks'
import { useApp } from '../App.jsx'
import { Modal, Empty, fmtDate } from '../components/ui.jsx'
import MemberPicker from '../components/MemberPicker.jsx'
import GameCard from '../components/GameCard.jsx'
import { celebrateFrom, haptic, confetti } from '../fx'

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
  const [edit, setEdit] = useState(null)
  const [err, setErr] = useState('')

  const { data } = useLive(
    async () => {
      const since = new Date(Date.now() - 8 * 864e5).toISOString()
      const [tasks, recent, pending, areas, assignees, areaMembers] = await Promise.all([
        q(supabase.from('tasks').select('*').eq('is_active', true).order('created_at')),
        q(supabase.from('task_completions').select('*').gte('completed_at', since).order('completed_at', { ascending: false })),
        q(supabase.from('task_completions').select('*').eq('status', 'pending').order('completed_at')),
        q(supabase.from('responsibility_areas').select('*').order('sort')),
        q(supabase.from('task_assignees').select('task_id, member_id')),
        q(supabase.from('area_members').select('area_id, member_id')),
      ])
      const map = new Map([...recent, ...pending].map((c) => [c.id, c]))
      return { tasks, completions: [...map.values()], pending, areas, assignees, areaMembers }
    },
    ['tasks', 'task_completions', 'responsibility_areas', 'task_assignees', 'area_members'],
    []
  )

  if (!data) return <div className="muted">Kraunama…</div>
  const name = (id) => members.find((m) => m.member_id === id)?.display_name || '—'
  const taskById = (id) => data.tasks.find((t) => t.id === id)
  const area = (id) => data.areas.find((x) => x.id === id)
  const areaIcon = (id) => { const a = area(id); return a ? (a.icon || '📌') + ' ' : '' }
  const assigneesOf = (taskId) => data.assignees.filter((a) => a.task_id === taskId).map((a) => a.member_id)
  const areaMembersOf = (areaId) => data.areaMembers.filter((a) => a.area_id === areaId).map((a) => a.member_id)

  // Kam skirta užduotis: priskirtiems; jei nepriskirta – srities nariams; jei ir jų nėra – visiems
  function eligible(t) {
    const as = assigneesOf(t.id)
    if (as.length) return as
    if (t.area_id) {
      const am = areaMembersOf(t.area_id)
      if (am.length) return am
    }
    return null
  }
  function whoLabel(t) {
    const as = assigneesOf(t.id)
    if (as.length) return as.map(name).join(' + ')
    if (t.area_id && areaMembersOf(t.area_id).length) return 'Bet kas iš srities'
    return 'Bet kas'
  }

  function stateFor(task) {
    const start = periodStart(task.recurrence)
    const relevant = data.completions.filter(
      (c) => c.task_id === task.id && c.status !== 'rejected' && new Date(c.completed_at) >= start
    )
    const as = assigneesOf(task.id)
    // Bendra užduotis: užtenka, kad pažymėtų bet kuris iš vykdytojų
    if (as.length >= 2) {
      const any = relevant.find((c) => as.includes(c.member_id))
      return any ? any.status : 'open'
    }
    const mine = relevant.find((c) => c.member_id === me.id)
    if (mine) return mine.status
    if (as.length !== 1 && task.recurrence === 'none' && relevant.length) return 'taken'
    return 'open'
  }

  const publicTasks = data.tasks.filter((t) => !t.is_private)
  const privateTasks = data.tasks.filter((t) => t.is_private)
  const mine = publicTasks.filter((t) => {
    const el = eligible(t)
    return !el || el.includes(me.id)
  })

  async function complete(task, ev) {
    setErr('')
    celebrateFrom(ev, task.is_private ? '💞' : `+${task.points} ⭐`)
    const { error } = await supabase.from('task_completions').insert({ task_id: task.id, member_id: me.id })
    if (error) setErr(errText(error))
  }

  async function review(c, status) {
    setErr('')
    const { error } = await supabase
      .from('task_completions')
      .update({ status, reviewed_by: me.id, reviewed_at: new Date().toISOString() })
      .eq('id', c.id)
    if (error) return setErr(errText(error))
    if (status === 'approved') { haptic([15, 30, 15]); confetti({ count: 50 }) } else haptic(30)
    const t = taskById(c.task_id)
    if (status === 'approved' && t && t.recurrence === 'none' && assigneesOf(t.id).length) {
      await supabase.from('tasks').update({ is_active: false }).eq('id', t.id)
    }
  }

  return (
    <div className="page">
      {err && <div className="note err">{err}</div>}

      <GameCard />

      {isParent && data.pending.length > 0 && (
        <section>
          <h2>Laukia patvirtinimo</h2>
          {data.pending.map((c) => {
            const t = taskById(c.task_id)
            const joint = t && assigneesOf(t.id).length >= 2
            return (
              <div className="item" key={c.id}>
                <div className="grow">
                  <div className="title">{t?.is_private ? '🔒 ' : ''}{t?.title || 'Užduotis'}</div>
                  <div className="sub">
                    {joint ? whoLabel(t) + ' (kartu)' : name(c.member_id)} · {fmtDate(c.completed_at)}
                    {t?.is_private ? '' : ` · +${c.points} ⭐${joint ? ' kiekvienam' : ''}`}
                  </div>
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
          const as = assigneesOf(t.id)
          return (
            <div className={'item ' + (st !== 'open' ? 'dim' : '')} key={t.id}>
              <div className="grow">
                <div className="title">{areaIcon(t.area_id)}{t.title}</div>
                <div className="sub">
                  {REC[t.recurrence]} · +{t.points} ⭐{t.due_date ? ' · iki ' + fmtDate(t.due_date) : ''}
                  {as.length >= 2 ? ' · kartu su ' + as.filter((x) => x !== me.id).map(name).join(', ') : ''}
                </div>
                {t.description && <div className="desc">{t.description}</div>}
              </div>
              {st === 'open' && <button className="primary sm pop" onClick={(e) => complete(t, e)}>Atlikau</button>}
              {st === 'pending' && <span className="pill wait">Laukia</span>}
              {st === 'approved' && <span className="pill done">Atlikta</span>}
              {st === 'taken' && <span className="pill">Paimta</span>}
            </div>
          )
        })}
      </section>

      {isParent && (
        <section className="private-sec">
          <div className="row-between">
            <h2>🔒 Tik tėvams</h2>
            <button className="sm" onClick={() => setEdit({ is_private: true })}>+ Nauja</button>
          </div>
          <p className="muted small">Šias užduotis matote tik jūs su sutuoktiniu. Vaikas jų nemato, taškai už jas neskiriami, o pranešimuose rodoma tik „privati užduotis“.</p>
          {privateTasks.length === 0 && <Empty text="Privačių užduočių nėra" />}
          {privateTasks.map((t) => {
            const st = stateFor(t)
            return (
              <div className={'item private ' + (st !== 'open' ? 'dim' : '')} key={t.id}>
                <div className="grow" onClick={() => setEdit(t)}>
                  <div className="title">{t.title}</div>
                  <div className="sub">{whoLabel(t)} · {REC[t.recurrence]}{t.due_date ? ' · iki ' + fmtDate(t.due_date) : ''}</div>
                  {t.description && <div className="desc">{t.description}</div>}
                </div>
                {st === 'open' && <button className="sm" onClick={(e) => complete(t, e)}>Atlikta</button>}
                {st === 'pending' && <span className="pill wait">Laukia</span>}
                {st === 'approved' && <span className="pill done">✓</span>}
                {st === 'taken' && <span className="pill">✓</span>}
              </div>
            )
          })}
        </section>
      )}

      {isParent && (
        <section>
          <div className="row-between">
            <h2>Visos užduotys</h2>
            <button className="primary sm" onClick={() => setEdit({})}>+ Nauja</button>
          </div>
          {publicTasks.map((t) => (
            <div className="item" key={t.id} onClick={() => setEdit(t)}>
              <div className="grow">
                <div className="title">{areaIcon(t.area_id)}{t.title}</div>
                <div className="sub">{whoLabel(t)} · {REC[t.recurrence]} · {t.points} ⭐</div>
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

      {edit && (
        <TaskForm
          task={edit}
          areas={data.areas}
          areaMembersOf={areaMembersOf}
          initialAssignees={edit.id ? assigneesOf(edit.id) : []}
          onClose={() => setEdit(null)}
        />
      )}
    </div>
  )
}

function TaskForm({ task, areas, areaMembersOf, initialAssignees, onClose }) {
  const { me } = useApp()
  const [f, setF] = useState({
    title: task.title || '',
    description: task.description || '',
    points: task.points ?? 10,
    recurrence: task.recurrence || 'none',
    due_date: task.due_date || '',
    area_id: task.area_id || '',
    is_private: !!task.is_private,
  })
  const [who, setWho] = useState(initialAssignees)
  const [err, setErr] = useState('')
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const areaMembers = f.area_id ? areaMembersOf(f.area_id) : []
  const { members } = useApp()
  const parentsOnly = members.filter((m) => m.role === 'parent').map((m) => m.member_id)

  async function save(e) {
    e.preventDefault()
    setErr('')
    const row = {
      title: f.title.trim(),
      description: f.description.trim() || null,
      points: Number(f.points) || 0,
      recurrence: f.recurrence,
      due_date: f.due_date || null,
      area_id: f.is_private ? null : f.area_id || null,
      is_private: f.is_private,
    }
    if (f.is_private) row.points = 0
    let id = task.id
    if (id) {
      const { error } = await supabase.from('tasks').update(row).eq('id', id)
      if (error) return setErr(errText(error))
    } else {
      const { data, error } = await supabase.from('tasks').insert({ ...row, created_by: me.id }).select('id').single()
      if (error) return setErr(errText(error))
      id = data.id
    }
    const remove = initialAssignees.filter((m) => !who.includes(m))
    const add = who.filter((m) => !initialAssignees.includes(m))
    if (remove.length) {
      const { error } = await supabase.from('task_assignees').delete().eq('task_id', id).in('member_id', remove)
      if (error) return setErr(errText(error))
    }
    if (add.length) {
      const { error } = await supabase.from('task_assignees').insert(add.map((m) => ({ task_id: id, member_id: m })))
      if (error) return setErr(errText(error))
    }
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
        <label className="switch">
          <input type="checkbox" checked={f.is_private}
            onChange={(e) => { setF({ ...f, is_private: e.target.checked }); if (e.target.checked) setWho(who.filter((m) => parentsOnly.includes(m))) }} />
          <span>🔒 Tik tėvams (vaikas nematys)</span>
        </label>
        <label>Pavadinimas<input required maxLength={120} value={f.title} onChange={set('title')} placeholder="pvz. Nugrėbti lapus" /></label>
        <label>Aprašymas<textarea rows={2} value={f.description} onChange={set('description')} /></label>
        {!f.is_private && <label>Atsakomybės sritis
          <select value={f.area_id} onChange={set('area_id')}>
            <option value="">— be srities —</option>
            {areas.map((a) => <option key={a.id} value={a.id}>{(a.icon || '') + ' ' + a.name}</option>)}
          </select>
        </label>}
        <div>
          <div className="muted small" style={{ marginBottom: 6 }}>Kas atlieka</div>
          <MemberPicker value={who} onChange={setWho} highlight={areaMembers} only={f.is_private ? parentsOnly : null} />
          <div className="muted small" style={{ marginTop: 6 }}>
            {who.length === 0
              ? (areaMembers.length ? 'Nepasirinkus – gali atlikti bet kuris srities atsakingasis.' : 'Nepasirinkus – gali atlikti bet kas.')
              : who.length === 1
                ? 'Atlieka vienas narys.'
                : 'Atlieka kartu: pažymi bet kuris, patvirtinus taškus gauna visi.'}
          </div>
        </div>
        <div className="two">
          {!f.is_private && <label>Taškai<input type="number" min={0} max={10000} value={f.points} onChange={set('points')} /></label>}
          <label>Kartojimas
            <select value={f.recurrence} onChange={set('recurrence')}>
              {Object.entries(REC).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
        </div>
        <label>Terminas<input type="date" value={f.due_date} onChange={set('due_date')} /></label>
        {err && <div className="note err">{err}</div>}
        <button className="primary">Išsaugoti</button>
        {task.id && <button type="button" className="danger" onClick={archive}>Pašalinti</button>}
      </form>
    </Modal>
  )
}
