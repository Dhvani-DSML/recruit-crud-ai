import { useEffect, useState } from 'react'
import { api, setToken, getToken } from './api'
import Login from './components/Login'
import Candidates from './components/Candidates'
import Jobs from './components/Jobs'
import Assistant from './components/Assistant'

const TABS = ['Candidates', 'Jobs', 'Assistant']

export default function App() {
  const [user, setUser] = useState(null)
  const [tab, setTab] = useState('Candidates')

  // If a token is saved from last time, fetch who we are.
  useEffect(() => {
    if (getToken()) api('me/').then(setUser).catch(() => setToken(null))
  }, [])

  function logout() {
    setToken(null)
    setUser(null)
  }

  if (!user) return <Login onLogin={setUser} />

  // `can` mirrors the server's role check, only to hide buttons. The server still enforces it.
  const can = (permission) => user.permissions.includes(permission)

  return (
    <div className="app">
      <header>
        <h1>Recruit</h1>
        <nav>
          {TABS.map((t) => (
            <button key={t} className={t === tab ? 'tab active' : 'tab'} onClick={() => setTab(t)}>
              {t}
            </button>
          ))}
        </nav>
        <div className="who">
          {user.username} <span className="badge">{user.role}</span>
          <button className="link" onClick={logout}>Log out</button>
        </div>
      </header>
      <main>
        {tab === 'Candidates' && <Candidates can={can} />}
        {tab === 'Jobs' && <Jobs can={can} />}
        {tab === 'Assistant' && <Assistant can={can} />}
      </main>
    </div>
  )
}
