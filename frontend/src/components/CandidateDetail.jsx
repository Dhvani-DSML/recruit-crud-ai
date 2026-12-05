import { useEffect, useState } from 'react'
import { api } from '../api'
import { Avatar, Icon, StageBadge, noticeLabel } from './ui'
import { toast } from '../fun'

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

  useEffect(() => { load() }, [id])

  async function addNote(e) {
    e.preventDefault()
    try {
      await api(`candidates/${id}/note/`, { method: 'POST', body: { text: note } })
      setNote('')
      toast('Note added 📝')
      load()
    } catch (err) {
      setError(err.message)
    }
  }

  if (!candidate) return null
  return (
    <div className="overlay" onClick={onClose}>
      <div className="card panel" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-header">
          <div className="row">
            <Avatar name={candidate.name} size={48} />
            <div>
              <h2>{candidate.name}</h2>
              <div className="row small"><span className="muted">{candidate.job_title || 'No job'}</span> <StageBadge stage={candidate.stage} /></div>
            </div>
          </div>
          <button className="icon-button" onClick={onClose}><Icon name="x" /></button>
        </div>
        <dl>
          <dt>Email</dt><dd>{candidate.email || '?'}</dd>
          <dt>Phone</dt><dd>{candidate.phone || '?'}</dd>
          <dt>Experience</dt><dd>{candidate.years_experience ?? '?'} years</dd>
          <dt>Notice</dt><dd>{noticeLabel(candidate.notice_period_days)}</dd>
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
            <button type="submit" className="primary">Add</button>
          </form>
        )}
        {error && <p className="error">{error}</p>}

        <h3>Stage history</h3>
        {history.length === 0 ? <p className="muted">No moves yet.</p> : (
          <ul className="history">
            {history.map((h, i) => (
              <li key={i}>
                <StageBadge stage={h.from_stage} /> → <StageBadge stage={h.to_stage} />
                <div className="muted small">by {h.changed_by} via {h.via} · {new Date(h.changed_at).toLocaleString()}</div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
