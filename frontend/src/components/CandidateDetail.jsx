import { useEffect, useState } from 'react'
import { api } from '../api'

export default function CandidateDetail({ id, can, onClose }) {
  const [candidate, setCandidate] = useState(null)
  const [history, setHistory] = useState([])
  const [note, setNote] = useState('')
  const [error, setError] = useState('')

  async function load() {
    const [c, h] = await Promise.all([api(`candidates/${id}/`), api(`candidates/${id}/history/`)])
    setCandidate(c)
    setHistory(h)
  }

  useEffect(() => { load() }, [id]) // eslint-disable-line react-hooks/exhaustive-deps

  async function addNote(e) {
    e.preventDefault()
    try {
      await api(`candidates/${id}/note/`, { method: 'POST', body: { text: note } })
      setNote('')
      load()
    } catch (err) {
      setError(err.message)
    }
  }

  if (!candidate) return null
  return (
    <div className="overlay" onClick={onClose}>
      <div className="card panel" onClick={(e) => e.stopPropagation()}>
        <h2>{candidate.name}</h2>
        <p className="muted">{candidate.job_title || 'No job'} · <span className={`stage ${candidate.stage}`}>{candidate.stage}</span></p>
        <dl>
          <dt>Email</dt><dd>{candidate.email || '?'}</dd>
          <dt>Phone</dt><dd>{candidate.phone || '?'}</dd>
          <dt>Experience</dt><dd>{candidate.years_experience ?? '?'} years</dd>
          <dt>Notice</dt><dd>{candidate.notice_period_days ?? '?'} days</dd>
          <dt>Location</dt><dd>{candidate.location || '?'}</dd>
          <dt>Skills</dt><dd>{candidate.skills || '-'}</dd>
          <dt>Source</dt><dd>{candidate.source || '-'}</dd>
          <dt>Applied</dt><dd>{candidate.applied_on || '?'}</dd>
        </dl>

        <h3>Notes</h3>
        <pre className="notes">{candidate.notes || 'No notes yet.'}</pre>
        {can('add_note') && (
          <form onSubmit={addNote} className="row">
            <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Add a note" required />
            <button type="submit">Add</button>
          </form>
        )}
        {error && <p className="error">{error}</p>}

        <h3>Stage history</h3>
        {history.length === 0 ? <p className="muted">No moves yet.</p> : (
          <ul className="history">
            {history.map((h, i) => (
              <li key={i}>{h.from_stage} → {h.to_stage} by {h.changed_by} via {h.via}
                <span className="muted small"> · {new Date(h.changed_at).toLocaleString()}</span></li>
            ))}
          </ul>
        )}
        <button className="secondary" onClick={onClose}>Close</button>
      </div>
    </div>
  )
}
