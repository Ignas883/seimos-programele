import React from 'react'
import { useApp } from '../App.jsx'

// Kelių narių pasirinkimas „žetonais“. highlight – rekomenduojami (pvz. srities nariai)
export default function MemberPicker({ value, onChange, highlight = [], disabled = false, only = null }) {
  const { members: all } = useApp()
  const members = only ? all.filter((m) => only.includes(m.member_id)) : all
  const toggle = (id) => onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id])
  return (
    <div className="mpick">
      {members.map((m) => (
        <button
          type="button"
          key={m.member_id}
          disabled={disabled}
          className={(value.includes(m.member_id) ? 'on ' : '') + (highlight.includes(m.member_id) ? 'hl' : '')}
          onClick={() => toggle(m.member_id)}
        >
          {value.includes(m.member_id) ? '✓ ' : ''}{m.display_name}
        </button>
      ))}
    </div>
  )
}
