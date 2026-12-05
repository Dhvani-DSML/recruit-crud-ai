import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { api, setToken, getToken } from './api'
import Login from './components/Login'
import Candidates from './components/Candidates'
import Jobs from './components/Jobs'
import JobForm from './components/JobForm'
import Assistant from './components/Assistant'
import { Avatar, Icon } from './components/ui'
import { Toasts, toast } from './fun'

const PAGES = [
  { name: 'Candidates', icon: 'users' },
  { name: 'Jobs', icon: 'briefcase' },
  { name: 'Assistant', icon: 'sparkles' },
]

export default function App() {
  const [user, setUser] = useState(null)
  const [page, setPage] = useState('Candidates')
  const [postingJob, setPostingJob] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0) // bump to make pages reload their data

  // If a token is saved from last time, fetch who we are.
  useEffect(() => {
    if (getToken()) api('me/').then(setUser).catch(() => setToken(null))
  }, [])

  function logout() {
    toast('Logged out. See you soon 👋', 'info')
    setToken(null)
    setUser(null)
  }

  if (!user) return <><Backdrop /><Login onLogin={setUser} /><Toasts /></>

  // `can` mirrors the server's role check, only to hide buttons. The server still enforces it.
  const can = (permission) => user.permissions.includes(permission)

  return (
    <div className="app">
      <Backdrop />
      <header className="topbar">
        <div className="brand"><span className="logo">R</span> Recruit</div>
        <NavPills page={page} onChange={setPage} />
        <div className="topbar-right">
          {can('manage_jobs') && (
            <button className="primary glow" onClick={() => setPostingJob(true)}>
              <Icon name="plus" size={16} /> Post a job
            </button>
          )}
          <div className="user-chip">
            <Avatar name={user.username} size={30} />
            <div>
              <div className="user-name">{user.username}</div>
              <div className="user-role">{user.role.replace('_', ' ')}</div>
            </div>
            <button className="icon-button" title="Log out" onClick={logout}><Icon name="logout" size={16} /></button>
          </div>
        </div>
      </header>

      {/* key={page} remounts the page, which replays its entrance animation */}
      <main className="content page-enter" key={page}>
        {page === 'Candidates' && <Candidates can={can} user={user} goTo={setPage} refreshKey={refreshKey} />}
        {page === 'Jobs' && <Jobs can={can} refreshKey={refreshKey} onPostJob={() => setPostingJob(true)} />}
        {page === 'Assistant' && <Assistant can={can} />}
      </main>

      {postingJob && (
        <JobForm job={{}} onClose={() => setPostingJob(false)}
          onSaved={() => { setPostingJob(false); setRefreshKey((k) => k + 1); setPage('Jobs') }} />
      )}
      <Toasts />
    </div>
  )
}

// Navigation with a highlight pill that slides to the active tab.
function NavPills({ page, onChange }) {
  const refs = useRef({})
  const [pill, setPill] = useState({ left: 0, width: 0 })

  useLayoutEffect(() => {
    const el = refs.current[page]
    if (el) setPill({ left: el.offsetLeft, width: el.offsetWidth })
  }, [page])

  return (
    <nav className="nav-pills">
      <span className="nav-pill-bg" style={{ transform: `translateX(${pill.left}px)`, width: pill.width }} />
      {PAGES.map((p) => (
        <button key={p.name} ref={(el) => { refs.current[p.name] = el }}
          className={`nav-pill ${p.name === page ? 'active' : ''}`} onClick={() => onChange(p.name)}>
          <Icon name={p.icon} size={16} /> {p.name}
        </button>
      ))}
    </nav>
  )
}

// Soft, slowly drifting colour blobs behind everything.
function Backdrop() {
  return (
    <div className="backdrop" aria-hidden="true">
      <span className="blob b1" /><span className="blob b2" /><span className="blob b3" />
    </div>
  )
}
