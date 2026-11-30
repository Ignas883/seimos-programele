// Spalvų temos. Pasirinkimas saugomas šiame įrenginyje.
export const THEMES = [
  { id: 'warm', name: 'Šiltas jaukus', icon: '🧡', colors: ['#e46f55', '#f4a261', '#fff6ee'] },
  { id: 'forest', name: 'Miškas', icon: '🌲', colors: ['#2f7d5b', '#8cc084', '#f3f7ef'] },
  { id: 'sea', name: 'Jūra', icon: '🌊', colors: ['#1f6fb2', '#2ec4b6', '#eef6fb'] },
  { id: 'lavender', name: 'Levandos', icon: '💜', colors: ['#7b5ea7', '#e48fc1', '#f7f2fb'] },
  { id: 'sunny', name: 'Saulėtas', icon: '🌻', colors: ['#f08a24', '#ffc93c', '#fffaea'] },
  { id: 'berry', name: 'Uogos', icon: '🍓', colors: ['#c2185b', '#ff7a8a', '#fff1f4'] },
  { id: 'night', name: 'Naktis', icon: '🌙', colors: ['#7c5cff', '#22d3ee', '#12111a'] },
]

export function applyTheme(id) {
  const t = THEMES.find((x) => x.id === id) ? id : 'warm'
  document.documentElement.dataset.theme = t
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) meta.content = THEMES.find((x) => x.id === t).colors[0]
  try { localStorage.setItem('theme', t) } catch { /* nieko */ }
}

export function savedTheme() {
  try { return localStorage.getItem('theme') || 'warm' } catch { return 'warm' }
}
