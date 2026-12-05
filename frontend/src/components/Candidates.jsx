import { useEffect, useState } from 'react'
import { api, STAGES } from '../api'
import CandidateForm from './CandidateForm'
import CandidateDetail from './CandidateDetail'
import ImportCsv from './ImportCsv'

export default function Candidates({ can }) {
  const [candidates, setCandidates] = useState([])
  const [jobs, setJobs] = useState([])
  const [pipeline, setPipeline] = useState([])
  const [filters, setFilters] = useState({ stage: '', job: '', search: '' })
  const [editing, setEditing] = useState(null) // null = closed, {} = new, candidate = edit
  const [selected, setSelected] = useState(null)
  const [error, setError] = useState('')

  async function load() {
    const params = new URLSearchParams(Object.entries(filters).filter(([, v]) => v))
    try {
      const [c, j, p] = await Promise.all([api(`candidates/?${params}`), api('jobs/'), api('pipeline/')])
      setCandidates(c)
      setJobs(j)
      setPipeline(p)
    } catch (err) {
      setError(err.message)
    }
  }

  useEffect(() => { load() }, [filters]) // eslint-disable-line react-hooks/exhaustive-deps

  async function move(candidate, stage) {
    setError('')
    try {
      await api(`candidates/${candidate.id}/move/`, { method: 'POST', body: { stage } })
      load()
    } catch (err) {
      setError(err.message)
    }
  }

  async function remove(candidate) {
    if (!window.confirm(`Delete ${candidate.name}?`)) return
    try {
      await api(`candidates/${candidate.id}/`, { method: 'DELETE' })
      load()
    } catch (err) {
      setError(err.message)
    }
  }

  const setFilter = (key) => (e) => setFilters({ ...filters, [key]: e.target.value })

  return (
    <section>
      <div className="pipeline">
        {pipeline.map((p) => (
          <button key={p.stage} className={`stage-pill ${filters.stage === p.stage ? 'active' : ''}`}
            onClick={() => setFilters({ ...filters, stage: filters.stage === p.stage ? '' : p.stage })}>
            <strong>{p.count}</strong> {p.stage}
          </button>
        ))}
      </div>

      <div className="toolbar">
        <input placeholder="Search name" value={filters.search} onChange={setFilter('search')} />
        <select value={filters.stage} onChange={setFilter('stage')}>
          <option value="">All stages</option>
          {STAGES.map((s) => <option key={s}>{s}</option>)}
        </select>
        <select value={filters.job} onChange={setFilter('job')}>
          <option value="">All jobs</option>
          {jobs.map((j) => <option key={j.id} value={j.id}>{j.title}</option>)}
        </select>
        <span className="spacer" />
        {can('import_csv') && <ImportCsv onDone={load} />}
        {can('manage_candidates') && <button onClick={() => setEditing({})}>+ Add candidate</button>}
      </div>

      {error && <p className="error">{error}</p>}

      <table>
        <thead>
          <tr>
            <th>Name</th><th>Job</th><th>Stage</th><th>Notice</th><th>Exp</th><th>Location</th><th></th>
          </tr>
        </thead>
        <tbody>
          {candidates.map((c) => (
            <tr key={c.id}>
              <td><button className="link" onClick={() => setSelected(c.id)}>{c.name}</button>
                <div className="muted small">{c.email}</div></td>
              <td>{c.job_title || '-'}</td>
              <td>
                {can('change_stage') ? (
                  <select value={c.stage} onChange={(e) => move(c, e.target.value)}>
                    {STAGES.map((s) => <option key={s}>{s}</option>)}
                  </select>
                ) : <span className={`stage ${c.stage}`}>{c.stage}</span>}
              </td>
              <td>{c.notice_period_days === null ? '?' : c.notice_period_days === 0 ? 'Immediate' : `${c.notice_period_days} d`}</td>
              <td>{c.years_experience ?? '?'}</td>
              <td>{c.location}</td>
              <td className="actions">
                {can('manage_candidates') && <>
                  <button className="link" onClick={() => setEditing(c)}>Edit</button>
                  <button className="link danger" onClick={() => remove(c)}>Delete</button>
                </>}
              </td>
            </tr>
          ))}
          {candidates.length === 0 && <tr><td colSpan="7" className="muted">No candidates match.</td></tr>}
        </tbody>
      </table>

      {editing && (
        <CandidateForm candidate={editing} jobs={jobs}
          onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load() }} />
      )}
      {selected && (
        <CandidateDetail id={selected} can={can} onClose={() => { setSelected(null); load() }} />
      )}
    </section>
  )
}
