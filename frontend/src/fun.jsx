// Small "delight" helpers: toasts, confetti and animated numbers.
// Each is plain React + CSS, no extra libraries.
import { useEffect, useState } from 'react'

// ---- Toasts: call toast('Saved!') from anywhere; <Toasts /> shows them. ----
export function toast(message, kind = 'success') {
  window.dispatchEvent(new CustomEvent('toast', { detail: { message, kind, id: Date.now() + Math.random() } }))
}

export function Toasts() {
  const [items, setItems] = useState([])
  useEffect(() => {
    function onToast(e) {
      setItems((list) => [...list, e.detail])
      setTimeout(() => setItems((list) => list.filter((t) => t.id !== e.detail.id)), 3200)
    }
    window.addEventListener('toast', onToast)
    return () => window.removeEventListener('toast', onToast)
  }, [])
  return (
    <div className="toasts">
      {items.map((t) => <div key={t.id} className={`toast ${t.kind}`}>{t.message}</div>)}
    </div>
  )
}

// ---- Confetti: 80 coloured pieces that fall and are removed after the animation. ----
const COLOURS = ['#6366f1', '#a855f7', '#ec4899', '#f59e0b', '#10b981', '#3b82f6']

export function confetti() {
  const layer = document.createElement('div')
  layer.className = 'confetti'
  for (let i = 0; i < 80; i++) {
    const piece = document.createElement('span')
    piece.style.left = `${Math.random() * 100}vw`
    piece.style.background = COLOURS[i % COLOURS.length]
    piece.style.animationDelay = `${Math.random() * 0.4}s`
    piece.style.animationDuration = `${1.6 + Math.random() * 1.2}s`
    piece.style.transform = `rotate(${Math.random() * 360}deg)`
    layer.appendChild(piece)
  }
  document.body.appendChild(layer)
  setTimeout(() => layer.remove(), 3200)
}

// Celebrate stage moves: confetti for a hire, a toast for everything else.
export function celebrateMove(name, stage) {
  if (stage === 'hired') {
    confetti()
    toast(`🎉 ${name} is hired!`)
  } else if (stage === 'rejected') {
    toast(`${name} moved to rejected`, 'info')
  } else {
    toast(`${name} → ${stage}`)
  }
}

// ---- CountUp: animates a number from its old value to the new one. ----
export function CountUp({ value, duration = 600 }) {
  const [shown, setShown] = useState(0)
  useEffect(() => {
    const start = performance.now()
    const from = shown
    let frame
    function tick(now) {
      const progress = Math.min((now - start) / duration, 1)
      setShown(Math.round(from + (value - from) * progress))
      if (progress < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [value]) // eslint-disable-line react-hooks/exhaustive-deps
  return shown
}

// ---- Typewriter: reveals text a few characters at a time (assistant replies). ----
export function Typewriter({ text, speed = 12, onDone }) {
  const [count, setCount] = useState(0)
  useEffect(() => {
    if (count >= text.length) { onDone?.(); return }
    const timer = setTimeout(() => setCount((c) => Math.min(c + 3, text.length)), speed)
    return () => clearTimeout(timer)
  }, [count, text]) // eslint-disable-line react-hooks/exhaustive-deps
  return text.slice(0, count)
}

export function greeting() {
  const hour = new Date().getHours()
  return hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'
}
