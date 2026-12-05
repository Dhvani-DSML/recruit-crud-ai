import { useEffect, useState } from 'react'
import { api } from '../api'
import { Icon, StageBadge } from './ui'
import { toast } from '../fun'

const EMPTY = { title: '', department: '', location: '', status: 'open' }

export default function Jobs({ can }) {
  const [jobs, setJobs] = useState([])
  const [form, setForm] = useState(EMPTY)
  const [editingId, setEditingId] = useState(null)
  const [error, setError] = useState('')

  const load = () => api('jobs/').then(setJobs).catch((err) => setError(err.message))
  useEffect(() => { load() }, [])

  async function save(e) {
    e.preventDefault()
    setError('')
    try {
      await api(editingId ? `jobs/${editingId}/` : 'jobs/', { method: editingId ? 'PUT' : 'POST', body: form })
      toast(editingId ? 'Job updated' : `New job "${form.title}" created 💼`)
      setForm(EMPTY)
      setEditingId(null)
      load()
    } catch (err) {
      setError(err.message)
    }
  }

  async function remove(job) {
    if (!window.confirm(`Delete job "${job.title}"? Its candidates stay, without a job.`)) return
    await api(`jobs/${job.id}/`, { method: 'DELETE' }).catch((err) => setError(err.message))
    load()
  }

  return (
    <section>
      <div className="page-header">
        <div>
          <h1>Jobs</h1>
          <p className="muted">{jobs.filter((j) => j.status === 'open').length} open roles</p>
        </div>
      </div>
      {can('manage_jobs') && (
        <form className="toolbar card-form" onSubmit={save}>
          <input placeholder="Job title" value={form.title} required
            onChange={(e) => setForm({ ...form, title: e.target.value })} />
          <input placeholder="Department" value={form.department}
            onChange={(e) => setForm({ ...form, department: e.target.value })} />
          <input placeholder="Location" value={form.location}
            onChange={(e) => setForm({ ...form, location: e.target.value })} />
          <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
            <option value="open">open</option>
            <option value="closed">closed</option>
          </select>
          <button type="submit" className="primary">{editingId ? 'Save job' : <><Icon name="plus" /> Add job</>}</button>
          {editingId && <button type="button" className="secondary"
            onClick={() => { setEditingId(null); setForm(EMPTY) }}>Cancel</button>}
        </form>
      )}
      {error && <p className="error">{error}</p>}
      <div className="table-wrap">
      <table>
        <thead><tr><th>Title</th><th>Department</th><th>Location</th><th>Status</th><th>Candidates</th><th></th></tr></thead>
        <tbody>
          {jobs.map((j) => (
            <tr key={j.id}>
              <td><b>{j.title}</b></td><td>{j.department || '-'}</td><td>{j.location || '-'}</td>
              <td><StageBadge stage={j.status} /></td>
              <td>{j.candidate_count}</td>
              <td className="actions">
                {can('manage_jobs') && <>
                  <button className="ghost" onClick={() => { setEditingId(j.id); setForm(j) }}>Edit</button>
                  <button className="ghost danger" onClick={() => remove(j)}>Delete</button>
                </>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </section>
  )
}
