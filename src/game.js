// Žaidimo elementai: lygiai, serijos, ženkliukai.

const LEVEL_NAMES = ['Naujokas', 'Pagalbininkas', 'Darbštuolis', 'Šeimos herojus', 'Meistras', 'Čempionas', 'Legenda']

// Lygiui L pasiekti reikia 25·L·(L−1) uždirbtų taškų: 0, 50, 150, 300, 500, 750…
export function levelInfo(earned) {
  let L = 1
  while (25 * (L + 1) * L <= earned) L++
  const from = 25 * L * (L - 1)
  const to = 25 * (L + 1) * L
  return {
    level: L,
    name: LEVEL_NAMES[Math.min(L - 1, LEVEL_NAMES.length - 1)],
    progress: (earned - from) / (to - from),
    toNext: to - earned,
  }
}

const dayKey = (d) => {
  const x = new Date(d)
  return `${x.getFullYear()}-${x.getMonth() + 1}-${x.getDate()}`
}

// Kiek dienų iš eilės (iki šiandien ar vakar) atlikta bent viena užduotis
export function streak(completionDates) {
  const days = new Set(completionDates.map(dayKey))
  const d = new Date()
  if (!days.has(dayKey(d))) d.setDate(d.getDate() - 1)
  let n = 0
  while (days.has(dayKey(d))) {
    n++
    d.setDate(d.getDate() - 1)
  }
  return n
}

export const BADGES = [
  { id: 'first', icon: '🌱', name: 'Pirmas žingsnis', hint: 'Atlik pirmą užduotį', test: (s) => s.done >= 1 },
  { id: 'ten', icon: '✋', name: 'Dešimtukas', hint: 'Atlik 10 užduočių', test: (s) => s.done >= 10 },
  { id: 'fifty', icon: '💪', name: 'Darbų mašina', hint: 'Atlik 50 užduočių', test: (s) => s.done >= 50 },
  { id: 'streak3', icon: '🔥', name: 'Įsibėgėjimas', hint: '3 dienos iš eilės', test: (s) => s.bestStreak >= 3 },
  { id: 'streak7', icon: '🚀', name: 'Savaitės serija', hint: '7 dienos iš eilės', test: (s) => s.bestStreak >= 7 },
  { id: 'p100', icon: '⭐', name: 'Šimtukas', hint: 'Uždirbk 100 taškų', test: (s) => s.earned >= 100 },
  { id: 'p500', icon: '💎', name: 'Lobių medžiotojas', hint: 'Uždirbk 500 taškų', test: (s) => s.earned >= 500 },
  { id: 'prize', icon: '🎁', name: 'Pirmas prizas', hint: 'Iškeisk taškus į prizą', test: (s) => s.prizes >= 1 },
  { id: 'team', icon: '🤝', name: 'Komandos žaidėjas', hint: 'Atlik užduotį kartu', test: (s) => s.joint >= 1 },
]

// Geriausia kada nors buvusi serija
export function bestStreak(completionDates) {
  const days = [...new Set(completionDates.map((d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x.getTime() }))].sort()
  let best = 0, cur = 0, prev = null
  for (const t of days) {
    cur = prev !== null && t - prev <= 26 * 3600e3 ? cur + 1 : 1
    best = Math.max(best, cur)
    prev = t
  }
  return best
}
