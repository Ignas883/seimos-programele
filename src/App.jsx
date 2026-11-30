import React, { createContext, useContext, useEffect, useState } from 'react'
import { supabase } from './supabase'
import { useLive, q } from './hooks'
import Auth from './pages/Auth.jsx'
import Onboarding from './pages/Onboarding.jsx'
import Tasks from './pages/Tasks.jsx'
import Rewards from './pages/Rewards.jsx'
import Shopping from './pages/Shopping.jsx'
import Family from './pages/Family.jsx'
import Areas from './pages/Areas.jsx'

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
  { id: 'rewards', label: 'Prizai', icon: '🎁' },
  { id: 'shopping', label: 'Pirkiniai', icon: '🛒' },
  { id: 'family', label: 'Šeima', icon: '👪' },
]

function Shell() {
  const { me, family, members, isParent } = useApp()
  const [tab, setTab] = useState(() => localStorage.getItem('tab') || 'tasks')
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
    setTab(t)
    try { localStorage.setItem('tab', t) } catch { /* nieko */ }
  }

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
          <div className="hello">Labas, {me.display_name}!</div>
        </div>
        <div className="points" title="Mano taškai">⭐ {myBalance}</div>
      </header>
      <main className="content">
        {tab === 'tasks' && <Tasks />}
        {tab === 'areas' && <Areas />}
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
