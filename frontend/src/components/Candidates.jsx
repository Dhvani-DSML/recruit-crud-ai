import { useEffect, useState } from 'react'
import { api, STAGES } from '../api'
import CandidateForm from './CandidateForm'
import CandidateDetail from './CandidateDetail'
import ImportCsv from './ImportCsv'
import { Avatar, Icon, StageBadge, noticeLabel } from './ui'
import { CountUp, celebrateMove, greeting, toast } from '../fun'

export default function Candidates({ can, user, goTo, refreshKey }) {
  const [candidates, setCandidates] = useState([])
  const [jobs, setJobs] = useState([])
  const [pipeline, setPipeline] = useState([])
  const [filters, setFilters] = useState({ stage: '', job: '', search: '' })
  const [view, setView] = useState('board') // "board" or "table"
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

  useEffect(() => { load() }, [filters, refreshKey])

  async function move(candidate, stage) {
    if (candidate.stage === stage) return
    setError('')
    try {
      await api(`candidates/${candidate.id}/move/`, { method: 'POST', body: { stage } })
      celebrateMove(candidate.name, stage)
      load()
    } catch (err) {
      setError(err.message)
    }
  }

  async function remove(candidate) {
    if (!window.confirm(`Delete ${candidate.name}?`)) return
    try {
      await api(`candidates/${candidate.id}/`, { method: 'DELETE' })
      toast(`${candidate.name} deleted`, 'info')
      load()
    } catch (err) {
      setError(err.message)
    }
  }

  const setFilter = (key) => (e) => setFilters({ ...filters, [key]: e.target.value })
  const total = pipeline.reduce((sum, p) => sum + p.count, 0)
  // Candidates still in the running who can start within two weeks.
  const joinSoon = candidates.filter((c) => c.notice_period_days !== null && c.notice_period_days <= 15
    && !['hired', 'rejected'].includes(c.stage))

  return (
    <section>
      <div className="page-header">
        <div>
          <p className="eyebrow">{greeting()}, {user.username}</p>
          <h1>Candidates</h1>
          <p className="muted">{total} people across {jobs.length} jobs</p>
        </div>
        <div className="row">
          {can('import_csv') && <ImportCsv onDone={load} />}
          {can('manage_candidates') && (
            <button className="primary" onClick={() => setEditing({})}><Icon name="plus" /> Add candidate</button>
          )}
        </div>
      </div>

      <div className="stats">
        {pipeline.map((p) => (
          <button key={p.stage} className={`stat stage-${p.stage} ${filters.stage === p.stage ? 'active' : ''}`}
            onClick={() => setFilters({ ...filters, stage: filters.stage === p.stage ? '' : p.stage })}>
            <span className="stat-count"><CountUp value={p.count} /></span>
            <span className="stat-label">{p.stage}</span>
          </button>
        ))}
      </div>

      {joinSoon.length > 0 && (
        <div className="spotlight">
          <span className="spotlight-icon"><Icon name="clock" size={20} /></span>
          <div className="spotlight-text">
            <b>{joinSoon.length} candidates can join within 2 weeks</b>
            <div className="spotlight-people">
              {joinSoon.slice(0, 8).map((c) => (
                <button key={c.id} className="mini-person" title={`${c.name}: ${noticeLabel(c.notice_period_days)}`} onClick={() => setSelected(c.id)}>
                  <Avatar name={c.name} size={26} />
                </button>
              ))}
              {joinSoon.length > 8 && <span className="muted small">+{joinSoon.length - 8} more</span>}
            </div>
          </div>
          <button onClick={() => goTo('Assistant')}><Icon name="sparkles" size={16} /> Ask the assistant</button>
        </div>
      )}

      <div className="toolbar">
        <div className="search">
          <Icon name="search" size={16} />
          <input placeholder="Search by name" value={filters.search} onChange={setFilter('search')} />
        </div>
        <select value={filters.stage} onChange={setFilter('stage')}>
          <option value="">All stages</option>
          {STAGES.map((s) => <option key={s}>{s}</option>)}
        </select>
        <select value={filters.job} onChange={setFilter('job')}>
          <option value="">All jobs</option>
          {jobs.map((j) => <option key={j.id} value={j.id}>{j.title}</option>)}
        </select>
        <span className="spacer" />
        <div className="segmented">
          <button className={view === 'board' ? 'on' : ''} onClick={() => setView('board')}><Icon name="board" size={16} /> Board</button>
          <button className={view === 'table' ? 'on' : ''} onClick={() => setView('table')}><Icon name="table" size={16} /> Table</button>
        </div>
      </div>

      {error && <p className="error banner">{error}</p>}

      {view === 'board'
        ? <Board candidates={candidates} can={can} onMove={move} onOpen={setSelected} />
        : <CandidateTable candidates={candidates} can={can} onMove={move} onOpen={setSelected}
            onEdit={setEditing} onDelete={remove} />}

      {editing && (
        <CandidateForm candidate={editing} jobs={jobs}
          onClose={() => setEditing(null)} onSaved={() => { toast(editing.id ? 'Candidate updated' : 'Candidate added'); setEditing(null); load() }} />
      )}
      {view === 'board' && can('change_stage') && <p className="muted small hint">Tip: drag a card to another column to move it. Moving someone to Hired is worth celebrating.</p>}

      {selected && (
        <CandidateDetail id={selected} can={can} onClose={() => { setSelected(null); load() }} />
      )}
    </section>
  )
}

// Kanban board: one column per stage. Users who may change stages can drag cards between columns.
function Board({ candidates, can, onMove, onOpen }) {
  const [dragOver, setDragOver] = useState(null)
  const canMove = can('change_stage')

  return (
    <div className="board">
      {STAGES.map((stage) => {
        const inStage = candidates.filter((c) => c.stage === stage)
        return (
          <div key={stage} className={`column ${dragOver === stage ? 'drag-over' : ''}`}
            onDragOver={(e) => { if (canMove) { e.preventDefault(); setDragOver(stage) } }}
            onDragLeave={() => setDragOver(null)}
            onDrop={(e) => {
              setDragOver(null)
              const candidate = candidates.find((c) => c.id === Number(e.dataTransfer.getData('text/plain')))
              if (candidate) onMove(candidate, stage)
            }}>
            <div className="column-header">
              <span className={`dot stage-${stage}`} /> {stage} <span className="count">{inStage.length}</span>
            </div>
            {inStage.map((c, idx) => (
              <div key={c.id} className="kcard" draggable={canMove} style={{ animationDelay: `${Math.min(idx, 10) * 40}ms` }}
                onDragStart={(e) => e.dataTransfer.setData('text/plain', String(c.id))}
                onClick={() => onOpen(c.id)}>
                <div className="kcard-top">
                  <Avatar name={c.name} size={28} />
                  <div>
                    <div className="kcard-name">{c.name}</div>
                    <div className="muted small">{c.job_title || 'No job'}</div>
                  </div>
                </div>
                <div className="chips">
                  <span className={`chip ${c.notice_period_days !== null && c.notice_period_days <= 15 ? 'good' : ''}`}>
                    <Icon name="clock" size={12} /> {noticeLabel(c.notice_period_days)}
                  </span>
                  {c.years_experience !== null && <span className="chip">{c.years_experience} yrs</span>}
                  {c.location && <span className="chip">{c.location}</span>}
                </div>
              </div>
            ))}
            {inStage.length === 0 && <div className="empty-col">{canMove ? 'Drop a candidate here' : 'No one here yet'}</div>}
          </div>
        )
      })}
    </div>
  )
}

function CandidateTable({ candidates, can, onMove, onOpen, onEdit, onDelete }) {
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr><th>Candidate</th><th>Job</th><th>Stage</th><th>Notice</th><th>Exp</th><th>Location</th><th></th></tr>
        </thead>
        <tbody>
          {candidates.map((c) => (
            <tr key={c.id}>
              <td>
                <button className="person" onClick={() => onOpen(c.id)}>
                  <Avatar name={c.name} size={30} />
                  <span><b>{c.name}</b><span className="muted small">{c.email || 'no email'}</span></span>
                </button>
              </td>
              <td>{c.job_title || '-'}</td>
              <td>
                {can('change_stage') ? (
                  <select className={`stage-select stage-${c.stage}`} value={c.stage} onChange={(e) => onMove(c, e.target.value)}>
                    {STAGES.map((s) => <option key={s}>{s}</option>)}
                  </select>
                ) : <StageBadge stage={c.stage} />}
              </td>
              <td>{noticeLabel(c.notice_period_days)}</td>
              <td>{c.years_experience ?? '?'}</td>
              <td>{c.location}</td>
              <td className="actions">
                {can('manage_candidates') && <>
                  <button className="ghost" onClick={() => onEdit(c)}>Edit</button>
                  <button className="ghost danger" onClick={() => onDelete(c)}>Delete</button>
                </>}
              </td>
            </tr>
          ))}
          {candidates.length === 0 && <tr><td colSpan="7" className="muted center">No candidates match.</td></tr>}
        </tbody>
      </table>
    </div>
  )
}
