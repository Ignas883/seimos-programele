import React, { createContext, useContext, useEffect, useRef, useState } from 'react'
import { haptic, confetti, floatText } from './fx'
import { supabase } from './supabase'
import { useLive, q } from './hooks'
import Auth from './pages/Auth.jsx'
import Onboarding from './pages/Onboarding.jsx'
import Tasks from './pages/Tasks.jsx'
import Rewards from './pages/Rewards.jsx'
import Shopping from './pages/Shopping.jsx'
import Family from './pages/Family.jsx'
import Areas from './pages/Areas.jsx'
import Calendar from './pages/Calendar.jsx'

const Ctx = createContext(null)
export const useApp = () => useContext(Ctx)

export default function App() {
  const [session, setSession] = useState(undefined)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => sub.subscription.unsubscribe()
  }, [])

  if (session === undefined) return <Splash />
  if (!session) return <Auth />
  return <Signed session={session} />
}

function Splash() {
  return <div className="splash">Kraunama…</div>
}

function Signed({ session }) {
  const uid = session.user.id
  const { data, reload } = useLive(
    async () => {
      const me = await q(supabase.from('members').select('*, families(*)').eq('user_id', uid).maybeSingle())
      if (!me) return { me: null }
      const members = await q(
        supabase.from('member_balances').select('*').order('role', { ascending: false }).order('display_name')
      )
      return { me, members }
    },
    ['members', 'points_ledger'],
    [uid]
  )

  if (!data) return <Splash />
  if (!data.me) return <Onboarding onDone={reload} />

  const ctx = {
    session,
    me: data.me,
    family: data.me.families,
    members: data.members,
    isParent: data.me.role === 'parent',
    reloadMe: reload,
  }
  return (
    <Ctx.Provider value={ctx}>
      <Shell />
    </Ctx.Provider>
  )
}

const TABS = [
  { id: 'tasks', label: 'Užduotys', icon: '✅' },
  { id: 'areas', label: 'Atsakomybės', icon: '📋' },
  { id: 'calendar', label: 'Kalendorius', icon: '📅' },
  { id: 'rewards', label: 'Prizai', icon: '🎁' },
  { id: 'shopping', label: 'Pirkiniai', icon: '🛒' },
  { id: 'family', label: 'Šeima', icon: '👪' },
]

function Shell() {
  const { me, family, members, isParent } = useApp()
  const [tab, setTab] = useState(() => {
    // Atidarius iš pranešimo (?tab=shopping) – iškart reikiama skiltis.
    const q = new URLSearchParams(location.search).get('tab')
    if (q) {
      history.replaceState(null, '', location.pathname)
      return q
    }
    return localStorage.getItem('tab') || 'tasks'
  })
  const myBalance = members?.find((m) => m.member_id === me.id)?.balance ?? 0

  const { data: pending } = useLive(
    async () => {
      if (!isParent) return 0
      const [{ count: c1 }, { count: c2 }] = await Promise.all([
        supabase.from('task_completions').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
        supabase.from('reward_requests').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
      ])
      return { tasks: c1 || 0, rewards: c2 || 0 }
    },
    ['task_completions', 'reward_requests'],
    [isParent]
  )

  const go = (t) => {
    if (t !== tab) haptic(6)
    setTab(t)
    try { localStorage.setItem('tab', t) } catch { /* nieko */ }
  }

  // Paspaudus pranešimą, kai programėlė jau atidaryta – perjungiama skiltis.
  useEffect(() => {
    if (!navigator.serviceWorker) return
    const onMsg = (e) => { if (e.data?.type === 'open-tab' && e.data.tab) setTab(e.data.tab) }
    navigator.serviceWorker.addEventListener('message', onMsg)
    return () => navigator.serviceWorker.removeEventListener('message', onMsg)
  }, [])

  const badge = (id) => {
    if (!pending) return null
    const n = id === 'tasks' ? pending.tasks : id === 'rewards' ? pending.rewards : 0
    return n > 0 ? <span className="badge">{n}</span> : null
  }

  return (
    <div className="app">
      <header className="top">
        <div>
          <div className="fam">{family.name}</div>
          <div className="hello">Labas, {me.display_name}! <span className="wave">👋</span></div>
        </div>
        <Points value={myBalance} />
      </header>
      <main className="content tab-anim" key={tab}>
        {tab === 'tasks' && <Tasks />}
        {tab === 'areas' && <Areas />}
        {tab === 'calendar' && <Calendar />}
        {tab === 'rewards' && <Rewards />}
        {tab === 'shopping' && <Shopping />}
        {tab === 'family' && <Family />}
      </main>
      <nav className="tabs">
        {TABS.map((t) => (
          <button key={t.id} className={tab === t.id ? 'on' : ''} onClick={() => go(t.id)}>
            <span className="ti">{t.icon}{badge(t.id)}</span>
            <span>{t.label}</span>
          </button>
        ))}
      </nav>
    </div>
  )
}

// Taškų skaitiklis: animuotai „prisuka“ skaičių ir švenčia, kai taškų padaugėja
function Points({ value }) {
  const [shown, setShown] = useState(value)
  const [bump, setBump] = useState(false)
  const prev = useRef(value)
  const el = useRef(null)

  useEffect(() => {
    const from = prev.current
    prev.current = value
    if (from === value) return
    if (value > from) {
      const r = el.current?.getBoundingClientRect()
      haptic([20, 40, 20])
      confetti({ x: r ? r.left + r.width / 2 : undefined, y: r ? r.bottom : 60, count: 70, stars: true })
      if (r) floatText(`+${value - from} ⭐`, r.left, r.bottom + 4)
    }
    setBump(true)
    const t0 = performance.now()
    let raf
    const step = (t) => {
      const k = Math.min(1, (t - t0) / 700)
      setShown(Math.round(from + (value - from) * (1 - Math.pow(1 - k, 3))))
      if (k < 1) raf = requestAnimationFrame(step)
      else setBump(false)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [value])

  return <div ref={el} className={'points' + (bump ? ' bump' : '')} title="Mano taškai">⭐ {shown}</div>
}
