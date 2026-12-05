import { useEffect, useState } from 'react'
import { api } from '../api'
import { Icon, StageBadge } from './ui'
import { toast } from '../fun'
import JobForm from './JobForm'

export default function Jobs({ can, refreshKey, onPostJob }) {
  const [jobs, setJobs] = useState([])
  const [editing, setEditing] = useState(null)
  const [error, setError] = useState('')

  const load = () => api('jobs/').then(setJobs).catch((err) => setError(err.message))
  useEffect(() => { load() }, [refreshKey])

  async function remove(job) {
    if (!window.confirm(`Delete job "${job.title}"? Its candidates stay, without a job.`)) return
    try {
      await api(`jobs/${job.id}/`, { method: 'DELETE' })
      toast(`"${job.title}" deleted`, 'info')
      load()
    } catch (err) {
      setError(err.message)
    }
  }

  async function toggleStatus(job) {
    const status = job.status === 'open' ? 'closed' : 'open'
    try {
      await api(`jobs/${job.id}/`, { method: 'PATCH', body: { status } })
      toast(status === 'open' ? `"${job.title}" reopened` : `"${job.title}" closed`, 'info')
      load()
    } catch (err) {
      setError(err.message)
    }
  }

  const biggest = Math.max(1, ...jobs.map((j) => j.candidate_count))

  return (
    <section>
      <div className="page-header">
        <div>
          <p className="eyebrow">Roles</p>
          <h1>Jobs</h1>
          <p className="muted">{jobs.filter((j) => j.status === 'open').length} open · {jobs.length} total</p>
        </div>
        {can('manage_jobs') && (
          <button className="primary" onClick={onPostJob}><Icon name="plus" /> Post a job</button>
        )}
      </div>
      {error && <p className="error banner">{error}</p>}

      <div className="job-grid">
        {jobs.map((j, i) => (
          <article key={j.id} className={`job-card ${j.status}`} style={{ animationDelay: `${i * 50}ms` }}>
            <div className="job-card-top">
              <span className="job-icon"><Icon name="briefcase" /></span>
              <StageBadge stage={j.status} />
            </div>
            <h3>{j.title}</h3>
            <p className="muted small">{[j.department, j.location].filter(Boolean).join(' · ') || 'No department or location yet'}</p>
            {j.description && <p className="job-desc">{j.description}</p>}
            <div className="job-meter">
              <div className="job-meter-bar" style={{ width: `${(j.candidate_count / biggest) * 100}%` }} />
            </div>
            <p className="small"><b>{j.candidate_count}</b> <span className="muted">candidates</span></p>
            {can('manage_jobs') && (
              <div className="job-actions">
                <button className="ghost" onClick={() => setEditing(j)}>Edit</button>
                <button className="ghost" onClick={() => toggleStatus(j)}>{j.status === 'open' ? 'Close' : 'Reopen'}</button>
                <button className="ghost danger" onClick={() => remove(j)}>Delete</button>
              </div>
            )}
          </article>
        ))}
        {can('manage_jobs') && (
          <button className="job-card add-card" onClick={onPostJob}>
            <span className="add-plus"><Icon name="plus" size={28} /></span>
            Post a new job
          </button>
        )}
      </div>

      {editing && <JobForm job={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load() }} />}
    </section>
  )
}
