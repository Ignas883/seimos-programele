import React, { useMemo, useState } from 'react'
import { supabase, errText } from '../supabase'
import { useLive, q } from '../hooks'
import { useApp } from '../App.jsx'
import { Modal, Empty } from '../components/ui.jsx'
import { haptic } from '../fx'

const ICONS = [
  ['📌', 'Kita'], ['🎂', 'Gimtadienis'], ['🎉', 'Šventė'], ['✈️', 'Kelionė'], ['🏫', 'Mokykla'],
  ['⚽', 'Sportas'], ['🩺', 'Gydytojas'], ['🍽️', 'Svečiai'], ['🎵', 'Būrelis'], ['💼', 'Darbas'], ['🎁', 'Staigmena'],
]
const WD = ['Pr', 'An', 'Tr', 'Kt', 'Pn', 'Št', 'Sk']

const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const parse = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d) }
const hm = (t) => (t ? t.slice(0, 5) : '')
const longDate = (s) => parse(s).toLocaleDateString('lt-LT', { weekday: 'long', month: 'long', day: 'numeric' })

// Ar įvykis vyksta nurodytą dieną (įskaitant kelių dienų įvykius)
const onDay = (e, day) => e.start_date <= day && (e.end_date || e.start_date) >= day

export default function Calendar() {
  const { members, isParent, me } = useApp()
  const today = iso(new Date())
  const [month, setMonth] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1) })
  const [day, setDay] = useState(today)
  const [edit, setEdit] = useState(null)

  const { data: events } = useLive(
    () => q(supabase.from('events').select('*').order('start_date').order('start_time', { nullsFirst: true })),
    ['events'],
    []
  )

  const cells = useMemo(() => {
    const first = new Date(month)
    const offset = (first.getDay() + 6) % 7
    const start = new Date(first)
    start.setDate(1 - offset)
    return Array.from({ length: 42 }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return d })
  }, [month])

  if (!events) return <div className="muted">Kraunama…</div>
  const name = (id) => members.find((m) => m.member_id === id)?.display_name || ''
  const dayEvents = events.filter((e) => onDay(e, day))
  const upcoming = events.filter((e) => (e.end_date || e.start_date) >= today).slice(0, 8)
  const canEdit = (e) => isParent || e.created_by === me.id

  const shift = (n) => { haptic(6); setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1)) }
  const monthTitle = month.toLocaleDateString('lt-LT', { year: 'numeric', month: 'long' })

  return (
    <div className="page">
      <section className="cal card">
        <div className="row-between cal-head">
          <button className="link" onClick={() => shift(-1)} aria-label="Ankstesnis mėnuo">‹</button>
          <b className="cal-title">{monthTitle}</b>
          <button className="link" onClick={() => shift(1)} aria-label="Kitas mėnuo">›</button>
        </div>
        <div className="cal-grid">
          {WD.map((w) => <div key={w} className="cal-wd">{w}</div>)}
          {cells.map((d) => {
            const k = iso(d)
            const evs = events.filter((e) => onDay(e, k))
            const cls = ['cal-day']
            if (d.getMonth() !== month.getMonth()) cls.push('out')
            if (k === today) cls.push('today')
            if (k === day) cls.push('sel')
            return (
              <button key={k} className={cls.join(' ')} onClick={() => { haptic(5); setDay(k) }}>
                <span>{d.getDate()}</span>
                <span className="dots">
                  {evs.slice(0, 3).map((e) => <i key={e.id} className={e.visible_to_child ? '' : 'hidden'} />)}
                </span>
              </button>
            )
          })}
        </div>
        {(month.getMonth() !== new Date().getMonth() || day !== today) && (
          <button className="link small" onClick={() => { const d = new Date(); setMonth(new Date(d.getFullYear(), d.getMonth(), 1)); setDay(today) }}>Šiandien</button>
        )}
      </section>

      <section>
        <div className="row-between">
          <h2 className="cap">{longDate(day)}</h2>
          <button className="primary sm" onClick={() => setEdit({ start_date: day })}>+ Įvykis</button>
        </div>
        {dayEvents.length === 0 && <Empty text="Šią dieną įvykių nėra" />}
        {dayEvents.map((e) => <EventRow key={e.id} e={e} name={name} isParent={isParent} onClick={() => canEdit(e) && setEdit(e)} />)}
      </section>

      <section>
        <h2>Artimiausi</h2>
        {upcoming.length === 0 && <Empty text="Artimiausių įvykių nėra" />}
        {upcoming.map((e) => (
          <EventRow key={e.id} e={e} name={name} isParent={isParent} showDate
            onClick={() => { setDay(e.start_date); setMonth(new Date(parse(e.start_date).getFullYear(), parse(e.start_date).getMonth(), 1)) }} />
        ))}
      </section>

      {edit && <EventForm ev={edit} onClose={() => setEdit(null)} />}
    </div>
  )
}

function EventRow({ e, name, isParent, showDate, onClick }) {
  const when = [
    showDate ? parse(e.start_date).toLocaleDateString('lt-LT', { month: 'short', day: 'numeric' }) : '',
    e.end_date && e.end_date !== e.start_date ? '– ' + parse(e.end_date).toLocaleDateString('lt-LT', { month: 'short', day: 'numeric' }) : '',
    e.start_time ? hm(e.start_time) + (e.end_time ? '–' + hm(e.end_time) : '') : (showDate ? '' : 'Visą dieną'),
  ].filter(Boolean).join(' ')
  return (
    <div className={'item event' + (e.visible_to_child ? '' : ' hidden-ev')} onClick={onClick}>
      <span className="ev-icon">{e.icon || '📌'}</span>
      <div className="grow">
        <div className="title">{e.title}</div>
        <div className="sub">
          {when}{e.location ? ' · 📍 ' + e.location : ''}{e.created_by ? ' · ' + name(e.created_by) : ''}
        </div>
        {e.notes && <div className="desc">{e.notes}</div>}
      </div>
      {isParent && !e.visible_to_child && <span className="pill" title="Vaikas nemato">🙈</span>}
    </div>
  )
}

function EventForm({ ev, onClose }) {
  const { isParent } = useApp()
  const [f, setF] = useState({
    title: ev.title || '',
    icon: ev.icon || '📌',
    start_date: ev.start_date || iso(new Date()),
    end_date: ev.end_date || '',
    allDay: !ev.start_time,
    start_time: hm(ev.start_time) || '18:00',
    end_time: hm(ev.end_time) || '',
    location: ev.location || '',
    notes: ev.notes || '',
    visible_to_child: ev.visible_to_child ?? true,
  })
  const [err, setErr] = useState('')
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })

  async function save(e) {
    e.preventDefault()
    setErr('')
    const row = {
      title: f.title.trim(),
      icon: f.icon,
      kind: f.icon === '✈️' ? 'trip' : f.icon === '🎉' || f.icon === '🎂' ? 'holiday' : 'other',
      start_date: f.start_date,
      end_date: f.end_date && f.end_date > f.start_date ? f.end_date : null,
      start_time: f.allDay ? null : f.start_time || null,
      end_time: f.allDay ? null : f.end_time || null,
      location: f.location.trim() || null,
      notes: f.notes.trim() || null,
      visible_to_child: isParent ? f.visible_to_child : true,
    }
    const { error } = ev.id
      ? await supabase.from('events').update(row).eq('id', ev.id)
      : await supabase.from('events').insert(row)
    if (error) return setErr(errText(error))
    haptic(15)
    onClose()
  }
  async function remove() {
    if (!confirm('Ištrinti įvykį?')) return
    const { error } = await supabase.from('events').delete().eq('id', ev.id)
    if (error) return setErr(errText(error))
    onClose()
  }

  return (
    <Modal title={ev.id ? 'Redaguoti įvykį' : 'Naujas įvykis'} onClose={onClose}>
      <form onSubmit={save} className="form">
        <label>Pavadinimas<input required maxLength={120} value={f.title} onChange={set('title')} placeholder="pvz. Močiutės gimtadienis" /></label>
        <div className="icons">
          {ICONS.map(([i, t]) => (
            <button type="button" key={i} title={t} className={i === f.icon ? 'on' : ''} onClick={() => setF({ ...f, icon: i })}>{i}</button>
          ))}
        </div>
        <div className="two">
          <label>Data<input type="date" required value={f.start_date} onChange={set('start_date')} /></label>
          <label>Iki (nebūtina)<input type="date" min={f.start_date} value={f.end_date} onChange={set('end_date')} /></label>
        </div>
        <label className="switch">
          <input type="checkbox" checked={f.allDay} onChange={(e) => setF({ ...f, allDay: e.target.checked })} />
          <span>Visą dieną</span>
        </label>
        {!f.allDay && (
          <div className="two">
            <label>Pradžia<input type="time" value={f.start_time} onChange={set('start_time')} /></label>
            <label>Pabaiga<input type="time" value={f.end_time} onChange={set('end_time')} /></label>
          </div>
        )}
        <label>Vieta<input value={f.location} onChange={set('location')} placeholder="nebūtina" /></label>
        <label>Pastabos<textarea rows={2} value={f.notes} onChange={set('notes')} /></label>
        {isParent && (
          <label className="switch vis">
            <input type="checkbox" checked={f.visible_to_child} onChange={(e) => setF({ ...f, visible_to_child: e.target.checked })} />
            <span>{f.visible_to_child ? '👀 Mato ir vaikas' : '🙈 Vaikas nemato (tik tėvams)'}</span>
          </label>
        )}
        {err && <div className="note err">{err}</div>}
        <button className="primary">Išsaugoti</button>
        {ev.id && <button type="button" className="danger" onClick={remove}>Ištrinti</button>}
      </form>
    </Modal>
  )
}
