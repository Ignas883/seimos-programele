// Lietuvos šventės ir automatiniai siūlymai kalendoriui.

const pad = (n) => String(n).padStart(2, '0')
const key = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`

// Velykų data (Gregoriaus kalendorius, „anoniminis“ algoritmas)
function easter(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451)
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1
  return new Date(y, month - 1, day)
}
const firstSunday = (y, m) => { const d = new Date(y, m - 1, 1); d.setDate(1 + ((7 - d.getDay()) % 7)); return d }
const k = (d) => key(d.getFullYear(), d.getMonth() + 1, d.getDate())
const plus = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x }

// { 'YYYY-MM-DD': { name, icon, off } } – off: valstybinė nedarbo diena
export function holidays(y) {
  const e = easter(y)
  const list = [
    [key(y, 1, 1), 'Naujieji metai', '🎆', true],
    [key(y, 2, 16), 'Valstybės atkūrimo diena', '🇱🇹', true],
    [k(plus(e, -47)), 'Užgavėnės', '🥞', false],
    [key(y, 3, 11), 'Nepriklausomybės atkūrimo diena', '🇱🇹', true],
    [k(e), 'Velykos', '🥚', true],
    [k(plus(e, 1)), 'Antroji Velykų diena', '🥚', true],
    [key(y, 5, 1), 'Tarptautinė darbo diena', '🛠️', true],
    [k(firstSunday(y, 5)), 'Motinos diena', '💐', true],
    [k(firstSunday(y, 6)), 'Tėvo diena', '👔', true],
    [key(y, 6, 24), 'Joninės (Rasos)', '🌿', true],
    [key(y, 7, 6), 'Valstybės (Mindaugo karūnavimo) diena', '👑', true],
    [key(y, 8, 15), 'Žolinė', '🌾', true],
    [key(y, 11, 1), 'Visų šventųjų diena', '🕯️', true],
    [key(y, 11, 2), 'Vėlinės', '🕯️', true],
    [key(y, 12, 24), 'Kūčios', '🎄', true],
    [key(y, 12, 25), 'Kalėdos', '🎄', true],
    [key(y, 12, 26), 'Antroji Kalėdų diena', '🎄', true],
  ]
  return Object.fromEntries(list.map(([d, name, icon, off]) => [d, { name, icon, off }]))
}

// Gimtadieniai pagal narių gimimo datas: { 'YYYY-MM-DD': [{ name, age }] }
export function birthdays(members, years) {
  const out = {}
  for (const m of members) {
    if (!m.birthday) continue
    const [by, bm, bd] = m.birthday.split('-').map(Number)
    for (const y of years) {
      const d = key(y, bm, bd)
      ;(out[d] ||= []).push({ name: m.display_name, age: y - by })
    }
  }
  return out
}

// Laisvalaikio idėjos pagal metų laiką
const IDEAS = {
  winter: [['⛸️', 'Čiuožykla'], ['🛷', 'Rogučių kalnelis'], ['☃️', 'Sniego senio statymas'], ['🎲', 'Stalo žaidimų vakaras'],
    ['🎬', 'Šeimos kino vakaras'], ['🍪', 'Sausainių kepimas'], ['🏊', 'Vandens parkas'], ['🏛️', 'Muziejus']],
  spring: [['🚲', 'Dviračių išvyka'], ['🌳', 'Pažintinis takas'], ['🧺', 'Iškyla gamtoje'], ['🌱', 'Daržo sodinimas'],
    ['🏰', 'Pilies lankymas'], ['🪁', 'Aitvaro leidimas'], ['🎲', 'Stalo žaidimų vakaras']],
  summer: [['🛶', 'Baidarių žygis'], ['🏖️', 'Diena prie ežero'], ['🏕️', 'Nakvynė palapinėje'], ['🚲', 'Dviračių žygis'],
    ['🍦', 'Ledų pasivaikščiojimas'], ['🎣', 'Žvejyba'], ['🔥', 'Laužas ir dešrelės']],
  autumn: [['🍄', 'Grybavimas'], ['🌳', 'Pažintinis takas'], ['🎃', 'Moliūgų skaptavimas'], ['🏛️', 'Muziejus'],
    ['🎳', 'Boulingas'], ['🍲', 'Kartu gaminam vakarienę'], ['🎬', 'Šeimos kino vakaras'], ['🎲', 'Stalo žaidimų vakaras']],
}
const season = (m) => (m === 12 || m <= 2 ? 'winter' : m <= 5 ? 'spring' : m <= 8 ? 'summer' : 'autumn')

// Laisvi savaitgaliai / išeiginės artimiausiomis savaitėmis su 3 idėjomis kiekvienam
export function freeDayIdeas(events, from = new Date(), days = 21, max = 2) {
  const out = []
  for (let i = 1; i <= days && out.length < max; i++) {
    const d = plus(from, i)
    const ds = k(d)
    const hol = holidays(d.getFullYear())[ds]
    const weekend = d.getDay() === 0 || d.getDay() === 6
    if (!weekend && !hol?.off) continue
    const busy = events.some((e) => e.status !== 'proposed' && e.start_date <= ds && (e.end_date || e.start_date) >= ds)
    if (busy) continue
    const pool = IDEAS[season(d.getMonth() + 1)]
    const seed = d.getDate() + d.getMonth() * 31
    const ideas = [0, 1, 2].map((j) => pool[(seed + j * 3) % pool.length])
    out.push({ date: ds, holiday: hol, ideas: [...new Map(ideas.map((x) => [x[1], x])).values()] })
  }
  return out
}
