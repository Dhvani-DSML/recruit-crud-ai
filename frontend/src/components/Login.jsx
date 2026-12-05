import { useState } from 'react'
import { api, setToken } from '../api'

const DEMO_USERS = [
  ['recruiter', 'full access'],
  ['manager', 'move stages, add notes'],
  ['viewer', 'read only'],
]

export default function Login({ onLogin }) {
  const [username, setUsername] = useState('recruiter')
  const [password, setPassword] = useState('recruiter123')
  const [error, setError] = useState('')

  async function submit(e) {
    e.preventDefault()
    try {
      const data = await api('login/', { method: 'POST', body: { username, password } })
      setToken(data.token)
      onLogin(data)
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <div className="login">
      <form onSubmit={submit} className="card">
        <h1>Recruit</h1>
        <p className="muted">Candidate tracker with an AI assistant</p>
        <label>Username<input value={username} onChange={(e) => setUsername(e.target.value)} /></label>
        <label>Password<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} /></label>
        {error && <p className="error">{error}</p>}
        <button type="submit">Log in</button>
        <div className="muted small">
          Demo users (password = username + "123"):
          {DEMO_USERS.map(([name, desc]) => (
            <button type="button" key={name} className="link"
              onClick={() => { setUsername(name); setPassword(name + '123') }}>
              {name} <span>({desc})</span>
            </button>
          ))}
        </div>
      </form>
    </div>
  )
}
