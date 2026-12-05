import { useEffect, useState } from 'react'
import { api, setToken, getToken } from './api'
import Login from './components/Login'
import Candidates from './components/Candidates'
import Jobs from './components/Jobs'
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

  // If a token is saved from last time, fetch who we are.
  useEffect(() => {
    if (getToken()) api('me/').then(setUser).catch(() => setToken(null))
  }, [])

  function logout() {
    toast('Logged out. See you soon 👋', 'info')
    setToken(null)
    setUser(null)
  }

  if (!user) return <Login onLogin={setUser} />

  // `can` mirrors the server's role check, only to hide buttons. The server still enforces it.
  const can = (permission) => user.permissions.includes(permission)

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand"><span className="logo">R</span> Recruit</div>
        <nav>
          {PAGES.map((p) => (
            <button key={p.name} className={`nav-item ${p.name === page ? 'active' : ''}`} onClick={() => setPage(p.name)}>
              <Icon name={p.icon} /> {p.name}
            </button>
          ))}
        </nav>
        <div className="user-card">
          <Avatar name={user.username} size={36} />
          <div>
            <div className="user-name">{user.username}</div>
            <div className="user-role">{user.role.replace('_', ' ')}</div>
          </div>
          <button className="icon-button" title="Log out" onClick={logout}><Icon name="logout" /></button>
        </div>
      </aside>
      <main className="content">
        {page === 'Candidates' && <Candidates can={can} user={user} goTo={setPage} />}
        {page === 'Jobs' && <Jobs can={can} />}
        {page === 'Assistant' && <Assistant can={can} />}
      </main>
      <Toasts />
    </div>
  )
}
