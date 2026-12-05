import { useState } from 'react'
import { api } from '../api'
import { Icon } from './ui'

const FIELDS = [
  ['name', 'Name', 'text'],
  ['email', 'Email', 'email'],
  ['phone', 'Phone', 'text'],
  ['years_experience', 'Years of experience', 'number'],
  ['notice_period_days', 'Notice period (days, 0 = immediate)', 'number'],
  ['location', 'Location', 'text'],
  ['skills', 'Skills (comma separated)', 'text'],
  ['source', 'Source', 'text'],
  ['applied_on', 'Applied on', 'date'],
]

export default function CandidateForm({ candidate, jobs, onClose, onSaved }) {
  const isNew = !candidate.id
  const [form, setForm] = useState({ job: '', ...candidate })
  const [error, setError] = useState('')

  async function submit(e) {
    e.preventDefault()
    // Empty inputs become null so the API stores "unknown" instead of "".
    const body = { ...form, job: form.job || null }
    for (const key of ['years_experience', 'notice_period_days', 'applied_on']) {
      if (body[key] === '' || body[key] === undefined) body[key] = null
    }
    try {
      await api(isNew ? 'candidates/' : `candidates/${candidate.id}/`, { method: isNew ? 'POST' : 'PUT', body })
      onSaved()
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <div className="overlay" onClick={onClose}>
      <form className="card panel" onSubmit={submit} onClick={(e) => e.stopPropagation()}>
        <div className="drawer-header">
          <h2>{isNew ? 'Add candidate' : `Edit ${candidate.name}`}</h2>
          <button type="button" className="icon-button" onClick={onClose}><Icon name="x" /></button>
        </div>
        <label>Job
          <select value={form.job ?? ''} onChange={(e) => setForm({ ...form, job: e.target.value })}>
            <option value="">(none)</option>
            {jobs.map((j) => <option key={j.id} value={j.id}>{j.title}</option>)}
          </select>
        </label>
        {FIELDS.map(([key, label, type]) => (
          <label key={key}>{label}
            <input type={type} value={form[key] ?? ''} required={key === 'name'}
              step={type === 'number' ? 'any' : undefined}
              onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
          </label>
        ))}
        {error && <p className="error">{error}</p>}
        <div className="row drawer-footer">
          <button type="submit" className="primary">Save</button>
          <button type="button" className="secondary" onClick={onClose}>Cancel</button>
        </div>
      </form>
    </div>
  )
}
