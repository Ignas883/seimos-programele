import React, { useState } from 'react'
import { THEMES, applyTheme, savedTheme } from '../themes'
import { haptic, confetti } from '../fx'

export default function ThemePicker() {
  const [cur, setCur] = useState(savedTheme())
  const pick = (id, ev) => {
    applyTheme(id)
    setCur(id)
    haptic(12)
    const r = ev.currentTarget.getBoundingClientRect()
    confetti({ x: r.left + r.width / 2, y: r.top, count: 30 })
  }
  return (
    <section>
      <h2>Išvaizda 🎨</h2>
      <p className="muted small">Spalvų tema taikoma šiame telefone – kiekvienas šeimos narys gali pasirinkti savo.</p>
      <div className="themes">
        {THEMES.map((t) => (
          <button key={t.id} className={'theme-opt' + (cur === t.id ? ' on' : '')} onClick={(e) => pick(t.id, e)}>
            <span className="swatch">{t.colors.map((c) => <i key={c} style={{ background: c }} />)}</span>
            <span>{t.icon} {t.name}</span>
          </button>
        ))}
      </div>
    </section>
  )
}
