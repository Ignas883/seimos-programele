// Interaktyvūs efektai: vibracija, konfeti, „+N ⭐“ užrašai.

const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

export function haptic(pattern = 12) {
  try { navigator.vibrate?.(pattern) } catch { /* nepalaikoma */ }
}

const COLORS = ['#e46f55', '#f4a261', '#f6c177', '#ff8fa3', '#8cc084', '#ffd6a5']

export function confetti({ x = window.innerWidth / 2, y = window.innerHeight / 2.5, count = 90, stars = false } = {}) {
  if (reduced()) count = Math.round(count / 2)
  const c = document.createElement('canvas')
  const dpr = window.devicePixelRatio || 1
  c.width = window.innerWidth * dpr
  c.height = window.innerHeight * dpr
  c.className = 'fx-canvas'
  document.body.appendChild(c)
  const ctx = c.getContext('2d')
  ctx.scale(dpr, dpr)
  const parts = Array.from({ length: count }, () => {
    const a = Math.random() * Math.PI * 2
    const v = 4 + Math.random() * 8
    return {
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 6,
      r: 4 + Math.random() * 5, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4,
      color: COLORS[(Math.random() * COLORS.length) | 0], star: stars && Math.random() < 0.6,
    }
  })
  const start = performance.now()
  function frame(t) {
    const life = (t - start) / 1600
    ctx.clearRect(0, 0, c.width, c.height)
    for (const p of parts) {
      p.vy += 0.32
      p.vx *= 0.985
      p.x += p.vx
      p.y += p.vy
      p.rot += p.vr
      ctx.save()
      ctx.globalAlpha = Math.max(0, 1 - life)
      ctx.translate(p.x, p.y)
      ctx.rotate(p.rot)
      if (p.star) {
        ctx.font = `${p.r * 3}px system-ui`
        ctx.fillText('⭐', -p.r, p.r)
      } else {
        ctx.fillStyle = p.color
        ctx.fillRect(-p.r, -p.r / 2, p.r * 2, p.r)
      }
      ctx.restore()
    }
    if (life < 1) requestAnimationFrame(frame)
    else c.remove()
  }
  requestAnimationFrame(frame)
}

export function floatText(text, x, y) {
  const el = document.createElement('div')
  el.className = 'fx-float'
  el.textContent = text
  el.style.left = x + 'px'
  el.style.top = y + 'px'
  document.body.appendChild(el)
  setTimeout(() => el.remove(), 1300)
}

// Efektas iš konkretaus mygtuko vietos
export function celebrateFrom(ev, text, big = false) {
  const r = ev?.currentTarget?.getBoundingClientRect?.()
  const x = r ? r.left + r.width / 2 : window.innerWidth / 2
  const y = r ? r.top : window.innerHeight / 2
  haptic(big ? [20, 40, 30] : 15)
  confetti({ x, y, count: big ? 140 : 60, stars: true })
  if (text) floatText(text, x, y - 10)
}

// Bangelės efektas visiems mygtukams
export function initRipple() {
  document.addEventListener('pointerdown', (ev) => {
    const b = ev.target.closest?.('button')
    if (!b || b.disabled) return
    const r = b.getBoundingClientRect()
    const size = Math.max(r.width, r.height)
    const s = document.createElement('span')
    s.className = 'ripple'
    s.style.width = s.style.height = size + 'px'
    s.style.left = ev.clientX - r.left - size / 2 + 'px'
    s.style.top = ev.clientY - r.top - size / 2 + 'px'
    b.appendChild(s)
    setTimeout(() => s.remove(), 600)
  }, { passive: true })
}
