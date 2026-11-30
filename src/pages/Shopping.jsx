import React, { useState } from 'react'
import { supabase, errText } from '../supabase'
import { useLive, q } from '../hooks'
import { useApp } from '../App.jsx'
import { Empty } from '../components/ui.jsx'

const CATS = ['Maistas', 'Buitis', 'Higiena', 'Vaikui', 'Kita']

export default function Shopping() {
  const { me, members } = useApp()
  const [name, setName] = useState('')
  const [qty, setQty] = useState('')
  const [cat, setCat] = useState('Maistas')
  const [err, setErr] = useState('')
  const who = (id) => members.find((m) => m.member_id === id)?.display_name || ''

  const { data } = useLive(
    () => q(supabase.from('shopping_items').select('*').order('is_bought').order('created_at', { ascending: false })),
    ['shopping_items'],
    []
  )

  async function add(e) {
    e.preventDefault()
    if (!name.trim()) return
    setErr('')
    const { error } = await supabase.from('shopping_items').insert({
      name: name.trim(), quantity: qty.trim() || null, category: cat, added_by: me.id,
    })
    if (error) return setErr(errText(error))
    setName('')
    setQty('')
  }

  async function toggle(it) {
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
  const bought = data.filter((i) => i.is_bought)
  const groups = CATS.concat([...new Set(toBuy.map((i) => i.category || 'Kita'))].filter((c) => !CATS.includes(c)))

  return (
    <div className="page">
      <form className="card addrow" onSubmit={add}>
        <input placeholder="Ką nupirkti?" value={name} onChange={(e) => setName(e.target.value)} />
        <input placeholder="Kiekis" value={qty} onChange={(e) => setQty(e.target.value)} className="qty" />
        <select value={cat} onChange={(e) => setCat(e.target.value)}>
          {CATS.map((c) => <option key={c}>{c}</option>)}
        </select>
        <button className="primary">+</button>
      </form>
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
