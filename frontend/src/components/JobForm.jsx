import { useState } from 'react'
import { api } from '../api'
import { Icon } from './ui'
import { confetti, toast } from '../fun'

const EMPTY = { title: '', department: '', location: '', description: '', status: 'open' }

// Drawer used for both "Post a job" (job = {}) and editing an existing job.
export default function JobForm({ job, onClose, onSaved }) {
  const isNew = !job.id
  const [form, setForm] = useState({ ...EMPTY, ...job })
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value })

  async function submit(e) {
    e.preventDefault()
    setSaving(true)
    try {
      const saved = await api(isNew ? 'jobs/' : `jobs/${job.id}/`, { method: isNew ? 'POST' : 'PUT', body: form })
      if (isNew) {
        confetti()
        toast(`💼 "${saved.title}" is live! Candidates can now be added to it.`)
      } else {
        toast('Job updated')
      }
      onSaved(saved)
    } catch (err) {
      setError(err.message)
      setSaving(false)
    }
  }

  return (
    <div className="overlay" onClick={onClose}>
      <form className="card panel" onSubmit={submit} onClick={(e) => e.stopPropagation()}>
        <div className="drawer-header">
          <div>
            <h2>{isNew ? 'Post a job' : `Edit ${job.title}`}</h2>
            {isNew && <p className="muted small">Open a new role. Only recruiters can do this, and the server checks it.</p>}
          </div>
          <button type="button" className="icon-button" onClick={onClose}><Icon name="x" /></button>
        </div>
        <label>Job title<input value={form.title} onChange={set('title')} required autoFocus placeholder="e.g. Backend Developer" /></label>
        <div className="two-cols">
          <label>Department<input value={form.department} onChange={set('department')} placeholder="Engineering" /></label>
          <label>Location<input value={form.location} onChange={set('location')} placeholder="Bangalore / Remote" /></label>
        </div>
        <label>Description
          <textarea rows="7" value={form.description} onChange={set('description')}
            placeholder="What will this person do? What skills do they need?" />
        </label>
        <label>Status
          <div className="segmented status-toggle">
            {['open', 'closed'].map((s) => (
              <button type="button" key={s} className={form.status === s ? 'on' : ''} onClick={() => setForm({ ...form, status: s })}>{s}</button>
            ))}
          </div>
        </label>
        {error && <p className="error">{error}</p>}
        <div className="row drawer-footer">
          <button type="submit" className="primary" disabled={saving}>
            {isNew ? <><Icon name="briefcase" size={16} /> Publish job</> : 'Save changes'}
          </button>
          <button type="button" onClick={onClose}>Cancel</button>
        </div>
      </form>
    </div>
  )
}
