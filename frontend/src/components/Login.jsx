import { useEffect, useState } from 'react'
import { api, setToken } from '../api'
import { Avatar, Icon, Logo, StageBadge } from './ui'
import { toast } from '../fun'

const DEMO_USERS = [
  ['recruiter', 'Full access'],
  ['manager', 'Move stages, add notes'],
  ['viewer', 'Read only'],
]

// Little made-up moments that cycle on the login panel, so it feels alive.
const MOMENTS = [
  ['Ananya Shetty', 'interview', 'Moved to interview'],
  ['Dhruv Ghosh', 'hired', 'Accepted the offer'],
  ['Aditi Patel', 'screening', 'Can join in 10 days'],
  ['Kritika Hegde', 'offer', 'Offer sent this morning'],
  ['Farhan Qureshi', 'applied', 'New application'],
]

function LiveMoments() {
  const [i, setI] = useState(0)
  useEffect(() => {
    const id = setInterval(() => setI((n) => (n + 1) % MOMENTS.length), 2800)
    return () => clearInterval(id)
  }, [])
  const [name, stage, text] = MOMENTS[i]
  return (
    <div className="moments" aria-hidden="true">
      <div className="moment" key={i}>
        <Avatar name={name} size={36} />
        <div className="moment-text"><b>{name}</b><span>{text}</span></div>
        <StageBadge stage={stage} />
      </div>
      <div className="moment-ghost" />
    </div>
  )
}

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
        <div className="brand light"><Logo /> Recruit</div>
        <h1>Good hires start with good conversations.</h1>
        <p>Keep your roles, candidates and notes in one calm place, so you spend less time chasing
          spreadsheets and more time talking to people.</p>
        <ol className="hero-points">
          <li><span>01</span> See who is where, at a glance</li>
          <li><span>02</span> Bring your messy spreadsheet, it gets tidied up</li>
          <li><span>03</span> Ask a question, get an answer you can check</li>
          <li><span>04</span> Nothing changes until you say so</li>
        </ol>
        <LiveMoments />
        <span className="blob blob-a" /><span className="blob blob-b" /><span className="blob blob-c" />
      </div>
      <div className="login-form-wrap">
        <form onSubmit={submit} className="login-form">
          <h2>Welcome back</h2>
          <p className="muted">Good to see you. Pick up where you left off.</p>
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
