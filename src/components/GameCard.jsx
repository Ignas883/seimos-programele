import React, { useState } from 'react'
import { supabase } from '../supabase'
import { useLive, q } from '../hooks'
import { useApp } from '../App.jsx'
import { levelInfo, streak, bestStreak, BADGES } from '../game'
import { Modal } from './ui.jsx'

export default function GameCard() {
  const { me, members } = useApp()
  const [showBadges, setShowBadges] = useState(false)
  const balance = members.find((m) => m.member_id === me.id)?.balance ?? 0

  const { data } = useLive(
    async () => {
      const [ledger, comps, prizes, rewards] = await Promise.all([
        q(supabase.from('points_ledger').select('delta, reason').eq('member_id', me.id)),
        q(supabase.from('task_completions').select('completed_at').eq('member_id', me.id).neq('status', 'rejected')),
        q(supabase.from('reward_requests').select('id').eq('member_id', me.id).eq('status', 'approved')),
        q(supabase.from('rewards').select('title, cost_points').eq('is_active', true).order('cost_points')),
      ])
      return { ledger, comps, prizes, rewards }
    },
    ['points_ledger', 'task_completions', 'reward_requests', 'rewards'],
    [me.id]
  )
  if (!data) return null

  const earned = data.ledger.filter((l) => l.delta > 0).reduce((s, l) => s + l.delta, 0)
  const dates = data.comps.map((c) => c.completed_at)
  const stats = {
    earned,
    done: data.comps.length,
    prizes: data.prizes.length,
    joint: data.ledger.filter((l) => l.reason?.startsWith('Užduotis (kartu)')).length,
    bestStreak: bestStreak(dates),
  }
  const lv = levelInfo(earned)
  const st = streak(dates)
  const got = BADGES.filter((b) => b.test(stats))
  const next = data.rewards.find((r) => r.cost_points > balance) || null
  const affordable = data.rewards.filter((r) => r.cost_points <= balance).length

  return (
    <section className="game">
      <div className="game-top">
        <div className="lvl" style={{ '--p': lv.progress }}>
          <span>{lv.level}</span>
        </div>
        <div className="grow">
          <div className="title">{lv.name}</div>
          <div className="bar"><span style={{ width: lv.progress * 100 + '%' }} /></div>
          <div className="sub">Iki {lv.level + 1} lygio liko {lv.toNext} ⭐</div>
        </div>
        <div className={'streak' + (st > 0 ? ' on' : '')} title="Dienų serija">
          <span className="flame">🔥</span>
          <b>{st}</b>
        </div>
      </div>

      {next ? (
        <div className="next-prize">
          <div className="row-between small">
            <span>🎯 {next.title}</span>
            <b>{balance} / {next.cost_points}</b>
          </div>
          <div className="bar accent"><span style={{ width: Math.min(100, (balance / next.cost_points) * 100) + '%' }} /></div>
        </div>
      ) : affordable > 0 ? (
        <div className="next-prize ready">🎉 Gali pasiimti {affordable === 1 ? 'prizą' : 'prizų'} – užsuk į „Prizai“!</div>
      ) : null}

      <button className="badges" onClick={() => setShowBadges(true)}>
        {BADGES.map((b) => (
          <span key={b.id} className={got.includes(b) ? 'got' : ''}>{b.icon}</span>
        ))}
        <small>{got.length}/{BADGES.length}</small>
      </button>

      {showBadges && (
        <Modal title="Ženkliukai" onClose={() => setShowBadges(false)}>
          <div className="badge-list">
            {BADGES.map((b) => (
              <div key={b.id} className={'badge-item' + (got.includes(b) ? ' got' : '')}>
                <span className="bi">{b.icon}</span>
                <div>
                  <div className="title">{b.name}</div>
                  <div className="sub">{got.includes(b) ? 'Gautas ✓' : b.hint}</div>
                </div>
              </div>
            ))}
          </div>
          <p className="muted small">Iš viso uždirbta {earned} ⭐ · atlikta {stats.done} užd. · geriausia serija {stats.bestStreak} d.</p>
        </Modal>
      )}
    </section>
  )
}
