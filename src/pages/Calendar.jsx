import React, { useMemo, useState } from 'react'
import { supabase, errText } from '../supabase'
import { useLive, q } from '../hooks'
import { useApp } from '../App.jsx'
import { Modal, Empty } from '../components/ui.jsx'
import { haptic, confetti } from '../fx'
import { holidays, birthdays } from '../holidays'

const ICONS = [
  ['📌', 'Kita'], ['🎂', 'Gimtadienis'], ['🎉', 'Šventė'], ['✈️', 'Kelionė'], ['🏫', 'Mokykla'],
  ['⚽', 'Sportas'], ['🩺', 'Gydytojas'], ['🍽️', 'Svečiai'], ['🎵', 'Būrelis'], ['💼', 'Darbas'], ['🎁', 'Staigmena'],
  ['🎬', 'Kinas'], ['🚲', 'Išvyka'], ['🎲', 'Žaidimai'],
]
const WD = ['Pr', 'An', 'Tr', 'Kt', 'Pn', 'Št', 'Sk']

const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const parse = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d) }
const hm = (t) => (t ? t.slice(0, 5) : '')
const longDate = (s) => parse(s).toLocaleDateString('lt-LT', { weekday: 'long', month: 'long', day: 'numeric' })
const shortDate = (s) => parse(s).toLocaleDateString('lt-LT', { weekday: 'short', month: 'short', day: 'numeric' })
const DAY = 864e5
const diffDays = (a, b) => Math.round((parse(a) - parse(b)) / DAY)
const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d) }
export const REPEAT = {
  none: 'Nesikartoja', daily: 'Kasdien', weekly: 'Kas savaitę', biweekly: 'Kas 2 savaites', monthly: 'Kas mėnesį', yearly: 'Kas metus',
}

// Ar šią dieną prasideda įvykio pasikartojimas?
function startsOn(e, c) {
  if (c < e.start_date) return false
  if (e.recur_until && c > e.recur_until) return false
  const rec = e.recurrence || 'none'
  if (rec === 'none') return c === e.start_date
  const n = diffDays(c, e.start_date)
  if (rec === 'daily') return true
  if (rec === 'weekly') return n % 7 === 0
  if (rec === 'biweekly') return n % 14 === 0
  const a = parse(c), b = parse(e.start_date)
  if (rec === 'monthly') return a.getDate() === b.getDate()
  if (rec === 'yearly') return a.getDate() === b.getDate() && a.getMonth() === b.getMonth()
  return false
}
// Ar įvykis (ar jo pasikartojimas, įskaitant kelių dienų) vyksta nurodytą dieną?
const duration = (e) => (e.end_date ? Math.max(0, diffDays(e.end_date, e.start_date)) : 0)
const onDay = (e, day) => {
  for (let k = 0; k <= duration(e); k++) if (startsOn(e, addDays(day, -k))) return true
  return false
}
// Artimiausi pasikartojimai: [{ e, date }]
function nextOccurrences(events, from, days = 90, max = 6) {
  const out = []
  for (let i = 0; i < days && out.length < max; i++) {
    const d = addDays(from, i)
    for (const e of events) {
      if (out.length >= max) break
      if (startsOn(e, d) || (i === 0 && onDay(e, d) && !startsOn(e, d))) out.push({ e, date: d })
    }
  }
  return out
}

export default function Calendar() {
  const { members, isParent, me } = useApp()
  const today = iso(new Date())
  const [month, setMonth] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1) })
  const [day, setDay] = useState(today)
  const [edit, setEdit] = useState(null)
  const [err, setErr] = useState('')

  const { data } = useLive(
    async () => {
      const [events, votes, people] = await Promise.all([
        q(supabase.from('events').select('*').order('start_date').order('start_time', { nullsFirst: true })),
        q(supabase.from('event_votes').select('event_id, member_id, vote')),
        q(supabase.from('members').select('id, display_name, birthday')),
      ])
      return { events, votes, people }
    },
    ['events', 'event_votes', 'members'],
    []
  )

  const cells = useMemo(() => {
    const first = new Date(month)
    const offset = (first.getDay() + 6) % 7
    const start = new Date(first)
    start.setDate(1 - offset)
    return Array.from({ length: 42 }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return d })
  }, [month])

  if (!data) return <div className="muted">Kraunama…</div>
  const { events, votes } = data
  const years = [...new Set([month.getFullYear() - 1, month.getFullYear(), month.getFullYear() + 1, new Date().getFullYear()])]
  const hol = Object.assign({}, ...years.map(holidays))
  const bdays = birthdays(data.people, years)

  const name = (id) => members.find((m) => m.member_id === id)?.display_name || ''
  const confirmed = events.filter((e) => e.status !== 'proposed')
  const proposals = events.filter((e) => e.status === 'proposed' && (e.end_date || e.start_date) >= today)
  const dayEvents = events.filter((e) => onDay(e, day))
  const upcoming = nextOccurrences(confirmed, today)
  const canEdit = (e) => isParent || e.created_by === me.id

  const shift = (n) => { haptic(6); setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1)) }
  const goTo = (ds) => { setDay(ds); const d = parse(ds); setMonth(new Date(d.getFullYear(), d.getMonth(), 1)) }
  const monthTitle = month.toLocaleDateString('lt-LT', { year: 'numeric', month: 'long' })

  async function vote(e, v) {
    setErr('')
    haptic(10)
    const mine = votes.find((x) => x.event_id === e.id && x.member_id === me.id)
    const { error } = mine?.vote === v
      ? await supabase.from('event_votes').delete().eq('event_id', e.id).eq('member_id', me.id)
      : await supabase.from('event_votes').upsert({ event_id: e.id, member_id: me.id, vote: v }, { onConflict: 'event_id,member_id' })
    if (error) setErr(errText(error))
  }
  async function approve(e) {
    const { error } = await supabase.from('events').update({ status: 'confirmed' }).eq('id', e.id)
    if (error) return setErr(errText(error))
    haptic([15, 30, 15])
    confetti({ count: 70 })
  }
  async function reject(e) {
    if (!confirm('Atmesti pasiūlymą?')) return
    const { error } = await supabase.from('events').delete().eq('id', e.id)
    if (error) setErr(errText(error))
  }

  return (
    <div className="page">
      {err && <div className="note err">{err}</div>}

      {proposals.length > 0 && (
        <section>
          <h2>💡 Pasiūlymai</h2>
          {proposals.map((e) => {
            const ev = votes.filter((v) => v.event_id === e.id)
            const up = ev.filter((v) => v.vote === 1).length
            const down = ev.filter((v) => v.vote === -1).length
            const my = ev.find((v) => v.member_id === me.id)?.vote
            return (
              <div className="item proposal" key={e.id}>
                <span className="ev-icon">{e.icon || '💡'}</span>
                <div className="grow" onClick={() => canEdit(e) && setEdit(e)}>
                  <div className="title">{e.title}</div>
                  <div className="sub">{shortDate(e.start_date)}{e.start_time ? ' ' + hm(e.start_time) : ''} · siūlo {name(e.created_by)}</div>
                  <div className="votes">
                    <button className={my === 1 ? 'on' : ''} onClick={() => vote(e, 1)}>👍 {up}</button>
                    <button className={my === -1 ? 'on no' : ''} onClick={() => vote(e, -1)}>👎 {down}</button>
                    {isParent && <button className="primary" onClick={() => approve(e)}>Į kalendorių</button>}
                    {isParent && <button className="link" onClick={() => reject(e)}>Atmesti</button>}
                  </div>
                </div>
              </div>
            )
          })}
        </section>
      )}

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
            if (hol[k]?.off || d.getDay() === 0) cls.push('off')
            return (
              <button key={k} className={cls.join(' ')} onClick={() => { haptic(5); setDay(k) }}>
                <span>{d.getDate()}</span>
                <span className="dots">
                  {bdays[k] && <i className="bd" />}
                  {hol[k] && <i className="hol" />}
                  {evs.slice(0, 3).map((e) => <i key={e.id} className={e.status === 'proposed' ? 'prop' : e.visible_to_child ? '' : 'hidden'} />)}
                </span>
              </button>
            )
          })}
        </div>
        {(month.getMonth() !== new Date().getMonth() || day !== today) && (
          <button className="link small" onClick={() => goTo(today)}>Šiandien</button>
        )}
      </section>

      <section>
        <div className="row-between">
          <h2 className="cap">{longDate(day)}</h2>
        </div>
        <div className="two" style={{ marginBottom: '.6rem' }}>
          <button className="primary sm" onClick={() => setEdit({ start_date: day })}>+ Įvykis</button>
          <button className="sm" onClick={() => setEdit({ start_date: day, status: 'proposed' })}>💡 Pasiūlyti</button>
        </div>
        {hol[day] && (
          <div className="item auto">
            <span className="ev-icon">{hol[day].icon}</span>
            <div className="grow"><div className="title">{hol[day].name}</div><div className="sub">{hol[day].off ? 'Valstybinė šventė · nedarbo diena' : 'Tradicinė šventė'}</div></div>
          </div>
        )}
        {(bdays[day] || []).map((b) => (
          <div className="item auto" key={b.name}>
            <span className="ev-icon">🎂</span>
            <div className="grow"><div className="title">{b.name} gimtadienis</div><div className="sub">{b.age > 0 ? `Sukanka ${b.age}` : ''}</div></div>
          </div>
        ))}
        {dayEvents.length === 0 && !hol[day] && !bdays[day] && <Empty text="Šią dieną įvykių nėra" />}
        {dayEvents.map((e) => <EventRow key={e.id} e={e} name={name} isParent={isParent} onClick={() => canEdit(e) && setEdit(e)} />)}
      </section>

      <section>
        <h2>Artimiausi</h2>
        {upcoming.length === 0 && <Empty text="Artimiausių įvykių nėra" />}
        {upcoming.map(({ e, date }) => <EventRow key={e.id + date} e={e} date={date} name={name} isParent={isParent} showDate onClick={() => goTo(date)} />)}
      </section>

      {edit && <EventForm ev={edit} onClose={() => setEdit(null)} />}
    </div>
  )
}

function EventRow({ e, date, name, isParent, showDate, onClick }) {
  const when = [
    showDate ? shortDate(date || e.start_date) : '',
    e.end_date && e.end_date !== e.start_date ? '– ' + shortDate(addDays(date || e.start_date, duration(e))) : '',
    e.start_time ? hm(e.start_time) + (e.end_time ? '–' + hm(e.end_time) : '') : (showDate ? '' : 'Visą dieną'),
  ].filter(Boolean).join(' ')
  const prop = e.status === 'proposed'
  return (
    <div className={'item event' + (e.visible_to_child ? '' : ' hidden-ev') + (prop ? ' proposal' : '')} onClick={onClick}>
      <span className="ev-icon">{e.icon || '📌'}</span>
      <div className="grow">
        <div className="title">{e.title}</div>
        <div className="sub">
          {prop ? '💡 pasiūlymas · ' : ''}{e.recurrence && e.recurrence !== 'none' ? '🔁 ' + REPEAT[e.recurrence].toLowerCase() + ' · ' : ''}{when}{e.location ? ' · 📍 ' + e.location : ''}{e.created_by ? ' · ' + name(e.created_by) : ''}
        </div>
        {e.notes && <div className="desc">{e.notes}</div>}
      </div>
      {isParent && !e.visible_to_child && <span className="pill" title="Vaikas nemato">🙈</span>}
    </div>
  )
}

function EventForm({ ev, onClose }) {
  const { isParent } = useApp()
  const proposing = ev.status === 'proposed'
  const [f, setF] = useState({
    title: ev.title || '',
    icon: ev.icon || (proposing ? '💡' : '📌'),
    start_date: ev.start_date || iso(new Date()),
    end_date: ev.end_date || '',
    allDay: !ev.start_time,
    start_time: hm(ev.start_time) || '11:00',
    end_time: hm(ev.end_time) || '',
    location: ev.location || '',
    notes: ev.notes || '',
    visible_to_child: ev.visible_to_child ?? true,
    recurrence: ev.recurrence || 'none',
    recur_until: ev.recur_until || '',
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
      recurrence: f.recurrence,
      recur_until: f.recurrence !== 'none' && f.recur_until ? f.recur_until : null,
    }
    if (!ev.id) row.status = proposing ? 'proposed' : 'confirmed'
    const { error } = ev.id
      ? await supabase.from('events').update(row).eq('id', ev.id)
      : await supabase.from('events').insert(row)
    if (error) return setErr(errText(error))
    haptic(15)
    if (proposing && !ev.id) confetti({ count: 40 })
    onClose()
  }
  async function remove() {
    if (!confirm(proposing ? 'Ištrinti pasiūlymą?' : f.recurrence !== 'none' ? 'Ištrinti visus šio įvykio pasikartojimus?' : 'Ištrinti įvykį?')) return
    const { error } = await supabase.from('events').delete().eq('id', ev.id)
    if (error) return setErr(errText(error))
    onClose()
  }

  const title = ev.id ? (proposing ? 'Redaguoti pasiūlymą' : 'Redaguoti įvykį') : proposing ? '💡 Pasiūlyti įvykį' : 'Naujas įvykis'
  return (
    <Modal title={title} onClose={onClose}>
      <form onSubmit={save} className="form">
        {proposing && !ev.id && <p className="muted small" style={{ margin: 0 }}>Šeima galės balsuoti 👍/👎, o tėvai patvirtins ir įvykis atsiras kalendoriuje.</p>}
        <label>Pavadinimas<input required maxLength={120} value={f.title} onChange={set('title')} placeholder={proposing ? 'pvz. Kinas šeštadienį' : 'pvz. Močiutės gimtadienis'} /></label>
        <div className="icons">
          {(proposing ? [['💡', 'Idėja'], ...ICONS] : ICONS).map(([i, t]) => (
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
        <div className="two">
          <label>Kartojasi
            <select value={f.recurrence} onChange={set('recurrence')}>
              {Object.entries(REPEAT).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
          {f.recurrence !== 'none' && <label>Kartoti iki (nebūtina)<input type="date" min={f.start_date} value={f.recur_until} onChange={set('recur_until')} /></label>}
        </div>
        {f.recurrence !== 'none' && (
          <div className="muted small" style={{ marginTop: '-.4rem' }}>
            {f.recurrence === 'weekly' || f.recurrence === 'biweekly'
              ? `Kiekvieną${f.recurrence === 'biweekly' ? ' antrą' : ''} ${parse(f.start_date).toLocaleDateString('lt-LT', { weekday: 'long' })}`
              : f.recurrence === 'monthly' ? `Kiekvieno mėnesio ${parse(f.start_date).getDate()} d.`
              : f.recurrence === 'yearly' ? `Kasmet ${parse(f.start_date).toLocaleDateString('lt-LT', { month: 'long', day: 'numeric' })}` : 'Kiekvieną dieną'}
            {f.recur_until ? ' iki ' + shortDate(f.recur_until) : ''}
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
        <button className="primary">{proposing && !ev.id ? 'Pasiūlyti' : 'Išsaugoti'}</button>
        {ev.id && <button type="button" className="danger" onClick={remove}>Ištrinti</button>}
      </form>
    </Modal>
  )
}
