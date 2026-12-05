import { useState } from 'react'
import { api, setToken } from '../api'
import { Avatar, Icon } from './ui'
import { toast } from '../fun'

const DEMO_USERS = [
  ['recruiter', 'Full access'],
  ['manager', 'Move stages, add notes'],
  ['viewer', 'Read only'],
]

export default function Login({ onLogin }) {
  const [username, setUsername] = useState('recruiter')
  const [password, setPassword] = useState('recruiter123')
  const [error, setError] = useState('')
  const [showPassword, setShowPassword] = useState(false)

  async function submit(e) {
    e.preventDefault()
    try {
      const data = await api('login/', { method: 'POST', body: { username, password } })
      setToken(data.token)
      onLogin(data)
      toast(`Welcome, ${data.username}! You're logged in as ${data.role.replace('_', ' ')}.`)
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <div className="login">
      <div className="login-hero">
        <div className="brand light"><span className="logo">r.</span> Recruit</div>
        <h1>Hiring, without the messy spreadsheet.</h1>
        <p>Track jobs and candidates through every stage, and ask an assistant that answers from live data,
          cites its sources, and never changes anything without your yes.</p>
        <ol className="hero-points">
          <li><span>01</span> Messy CSVs cleaned with clear rules</li>
          <li><span>02</span> Drag candidates across a hiring board</li>
          <li><span>03</span> Answers with sources, or an honest "I don't know"</li>
          <li><span>04</span> Every suggested change waits for your approval</li>
        </ol>
      </div>
      <div className="login-form-wrap">
        <form onSubmit={submit} className="login-form">
          <h2>Welcome back</h2>
          <p className="muted">Log in to continue</p>
          <label>Username<input value={username} onChange={(e) => setUsername(e.target.value)} /></label>
          <label>Password
            <div className="password-field">
              <input type={showPassword ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} />
              <button type="button" className="icon-button eye" onClick={() => setShowPassword(!showPassword)}
                aria-label={showPassword ? 'Hide password' : 'Show password'} title={showPassword ? 'Hide password' : 'Show password'}>
                <Icon name={showPassword ? 'eyeOff' : 'eye'} size={18} />
              </button>
            </div>
          </label>
          {error && <p className="error">{error}</p>}
          <button type="submit" className="primary wide">Log in</button>
          <p className="muted small hint">Tip: each role sees different buttons, and the server enforces it too.</p>
          <div className="demo-users">
            <span className="muted small">Demo accounts (password = username + "123")</span>
            {DEMO_USERS.map(([name, desc]) => (
              <button type="button" key={name} className={`demo-user ${username === name ? 'selected' : ''}`}
                onClick={() => { setUsername(name); setPassword(name + '123') }}>
                <Avatar name={name} size={28} />
                <span><b>{name}</b><span className="muted small">{desc}</span></span>
              </button>
            ))}
          </div>
        </form>
      </div>
    </div>
  )
}
