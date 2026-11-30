import React, { useState } from 'react'
import { supabase, errText } from '../supabase'
import { useLive, q } from '../hooks'
import { useApp } from '../App.jsx'
import { Empty } from '../components/ui.jsx'
import { haptic } from '../fx'

const CATS = ['Maistas', 'Buitis', 'Higiena', 'Vaikui', 'Katinui', 'Kita']

// Paieška be lietuviškų raidžių skirtumų: „sur“ randa „sūris“
const norm = (t) => (t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim()

export default function Shopping() {
  const { me, members } = useApp()
  const [name, setName] = useState('')
  const [qty, setQty] = useState('')
  const [cat, setCat] = useState('Maistas')
  const [err, setErr] = useState('')
  const who = (id) => members.find((m) => m.member_id === id)?.display_name || ''

  const [focus, setFocus] = useState(false)
  const { data } = useLive(
    () => q(supabase.from('shopping_items').select('*').order('is_bought').order('created_at', { ascending: false })),
    ['shopping_items'],
    []
  )
  const { data: history } = useLive(
    () => q(supabase.from('shopping_history').select('*').order('uses', { ascending: false }).order('last_used', { ascending: false }).limit(300)),
    ['shopping_items'],
    []
  )

  async function insertItem(row) {
    setErr('')
    const { error } = await supabase.from('shopping_items').insert({ ...row, added_by: me.id })
    if (error) { setErr(errText(error)); return false }
    return true
  }

  async function add(e) {
    e.preventDefault()
    if (!name.trim()) return
    const ok = await insertItem({ name: name.trim(), quantity: qty.trim() || null, category: cat })
    if (ok) { setName(''); setQty('') }
  }

  async function pick(h) {
    const ok = await insertItem({ name: h.name, quantity: qty.trim() || h.quantity || null, category: h.category || cat })
    if (ok) { setName(''); setQty('') }
  }

  async function forget(h) {
    await supabase.from('shopping_history').delete().eq('id', h.id)
  }

  async function toggle(it) {
    haptic(it.is_bought ? 8 : [8, 30, 8])
    await supabase.from('shopping_items').update(
      it.is_bought
        ? { is_bought: false, bought_by: null, bought_at: null }
        : { is_bought: true, bought_by: me.id, bought_at: new Date().toISOString() }
    ).eq('id', it.id)
  }

  async function clearBought() {
    if (!confirm('Išvalyti visus nupirktus?')) return
    await supabase.from('shopping_items').delete().eq('is_bought', true)
  }

  async function remove(it) {
    await supabase.from('shopping_items').delete().eq('id', it.id)
  }

  if (!data) return <div className="muted">Kraunama…</div>
  const toBuy = data.filter((i) => !i.is_bought)
  const inList = new Set(toBuy.map((i) => norm(i.name)))
  const term = norm(name)
  const suggestions = (history || [])
    .filter((h) => !inList.has(norm(h.name)))
    .filter((h) => !term || norm(h.name).split(/\s+/).some((w) => w.startsWith(term)) || norm(h.name).startsWith(term))
    .slice(0, term ? 6 : 8)
  const showSugg = (focus || term) && suggestions.length > 0
  const bought = data.filter((i) => i.is_bought)
  const groups = CATS.concat([...new Set(toBuy.map((i) => i.category || 'Kita'))].filter((c) => !CATS.includes(c)))

  return (
    <div className="page">
      <form className="card addrow" onSubmit={add}>
        <input placeholder="Ką nupirkti?" value={name} onChange={(e) => setName(e.target.value)}
          onFocus={() => setFocus(true)} onBlur={() => setTimeout(() => setFocus(false), 200)} autoComplete="off" />
        <input placeholder="Kiekis" value={qty} onChange={(e) => setQty(e.target.value)} className="qty" />
        <select value={cat} onChange={(e) => setCat(e.target.value)}>
          {CATS.map((c) => <option key={c}>{c}</option>)}
        </select>
        <button className="primary">+</button>
      </form>
      {showSugg && (
        <div className="sugg">
          <div className="muted small">{term ? 'Siūlymai' : 'Dažnai perkama'} – paspauskite, kad pridėtumėte</div>
          <div className="chips">
            {suggestions.map((h) => (
              <span className="chip" key={h.id}>
                <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => pick(h)}>
                  {h.name}{h.quantity ? <span className="muted"> · {h.quantity}</span> : null}
                </button>
                <button type="button" className="x" aria-label="Pamiršti" onMouseDown={(e) => e.preventDefault()} onClick={() => forget(h)}>×</button>
              </span>
            ))}
          </div>
        </div>
      )}
      {err && <div className="note err">{err}</div>}

      {toBuy.length === 0 && <Empty text="Sąrašas tuščias 🛒" />}
      {groups.map((g) => {
        const items = toBuy.filter((i) => (i.category || 'Kita') === g)
        if (!items.length) return null
        return (
          <section key={g}>
            <h3>{g}</h3>
            {items.map((it) => (
              <div className="item check" key={it.id}>
                <input type="checkbox" checked={false} onChange={() => toggle(it)} />
                <div className="grow" onClick={() => toggle(it)}>
                  <div className="title">{it.name}{it.quantity ? <span className="muted"> · {it.quantity}</span> : null}</div>
                  <div className="sub">pridėjo {who(it.added_by)}</div>
                </div>
                <button className="link" onClick={() => remove(it)} aria-label="Ištrinti">🗑</button>
              </div>
            ))}
          </section>
        )
      })}

      {bought.length > 0 && (
        <section>
          <div className="row-between">
            <h3>Nupirkta ({bought.length})</h3>
            <button className="link" onClick={clearBought}>Išvalyti</button>
          </div>
          {bought.map((it) => (
            <div className="item check dim" key={it.id}>
              <input type="checkbox" checked onChange={() => toggle(it)} />
              <div className="grow strike">{it.name}{it.quantity ? ' · ' + it.quantity : ''}</div>
              <span className="sub">{who(it.bought_by)}</span>
            </div>
          ))}
        </section>
      )}
    </div>
  )
}
