import React, { useEffect } from 'react'

export function Modal({ title, onClose, children }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="overlay" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="row-between">
          <h2>{title}</h2>
          <button className="link" onClick={onClose} aria-label="Uždaryti">✕</button>
        </div>
        {children}
      </div>
    </div>
  )
}

export function Empty({ text }) {
  return <div className="empty">{text}</div>
}

export function fmtDate(v) {
  if (!v) return ''
  const d = new Date(v)
  return d.toLocaleDateString('lt-LT', { month: 'short', day: 'numeric' })
}
