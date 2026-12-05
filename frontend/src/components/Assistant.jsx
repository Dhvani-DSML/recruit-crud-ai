import { useEffect, useRef, useState } from 'react'
import { api } from '../api'
import { Icon, StageBadge } from './ui'
import { Typewriter, celebrateMove, toast } from '../fun'

// Friendly labels for the tools the assistant can call.
const STEP_LABELS = {
  search_candidates: '🔍 Searched candidates',
  get_candidate: '👤 Opened a candidate',
  list_jobs: '💼 Looked at jobs',
  search_policy: '📄 Searched policy documents',
  propose_stage_change: '✋ Proposed a stage change',
  propose_note: '✋ Proposed a note',
}

function describeStep(step) {
  const args = Object.entries(step.arguments || {}).map(([k, v]) => `${k.replace(/_/g, ' ')}: ${v}`).join(', ')
  return `${STEP_LABELS[step.tool] || step.tool}${args ? ` (${args})` : ''}${step.ok ? '' : ' ⚠️'}`
}

const EXAMPLES = [
  ['⚡', 'Who can join soon?'],
  ['📊', 'How many candidates are in each stage for Backend Developer?'],
  ['📄', 'What does the policy say about notice periods over 60 days?'],
  ['🤷', 'What is the office dress code?'],
  ['✋', 'Move Kavya Reddy to offer'],
  ['🐍', 'Who knows Python and has 3+ years of experience?'],
]

export default function Assistant({ can }) {
  const [messages, setMessages] = useState([]) // {role, content, sources?, proposals?}
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const bottom = useRef(null)

  // Keep the newest message in view.
  useEffect(() => { bottom.current?.scrollIntoView({ behavior: 'smooth' }) }, [messages, busy])

  async function send(text) {
    if (!text.trim() || busy) return
    const next = [...messages, { role: 'user', content: text }]
    setMessages(next)
    setInput('')
    setBusy(true)
    setError('')
    try {
      // The server is stateless: we send the whole (text-only) conversation each time.
      const history = next.map(({ role, content }) => ({ role, content }))
      const data = await api('assistant/chat/', { method: 'POST', body: { messages: history } })
      // Strip markdown bold markers in case the model uses them anyway.
      setMessages([...next, { role: 'assistant', content: data.reply.replace(/\*\*/g, ''), sources: data.sources,
        proposals: data.proposals, steps: data.steps, fresh: true }])
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  // Approve / reject a proposed change. The server re-checks permissions here.
  async function decide(proposal, verb) {
    try {
      const updated = await api(`assistant/actions/${proposal.id}/${verb}/`, { method: 'POST' })
      setMessages((msgs) => msgs.map((m) => ({
        ...m, proposals: m.proposals?.map((p) => (p.id === updated.id ? updated : p)),
      })))
      if (verb === 'reject') toast('Rejected. Nothing was changed.', 'info')
      else if (updated.action_type === 'change_stage') celebrateMove(updated.summary.split(' from ')[0].replace('Move ', ''), updated.summary.split(' to ').pop())
      else toast('Approved and saved ✅')
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <section className="assistant-page">
      <div className="chat-panel">
        <div className="chat-header">
          <span className="ai-mark"><Icon name="sparkles" /></span>
          <div>
            <h2>Recruiting assistant</h2>
            <p className="muted small">Answers from live candidate data and your policy documents, with sources. Changes need your approval.</p>
          </div>
        </div>

        <div className="chat">
          {messages.length === 0 && (
            <div className="chat-empty">
              <span className="ai-mark big"><Icon name="sparkles" size={28} /></span>
              <h3>What would you like to know?</h3>
              <div className="suggestions">
                {EXAMPLES.map(([emoji, q]) => (
                  <button key={q} className="suggestion" onClick={() => send(q)}><span className="emoji">{emoji}</span> {q}</button>
                ))}
              </div>
            </div>
          )}
          {messages.map((m, i) => (
            <div key={i} className={`msg ${m.role}`}>
              {m.steps?.length > 0 && (
                <div className="steps">{m.steps.map((s, j) => <span key={j} className="step">{describeStep(s)}</span>)}</div>
              )}
              <div className={`bubble ${m.role === 'assistant' && m.content.startsWith("I don't know") ? 'unknown' : ''}`}>
                {m.role === 'assistant' && m.content.startsWith("I don't know") && <span className="shrug">🤷 </span>}
                {m.fresh ? <Typewriter text={m.content} /> : m.content}
              </div>
              {m.sources?.length > 0 && (
                <div className="sources">
                  <span className="muted">Sources</span>
                  {m.sources.map((s) => <span key={s} className="source"><Icon name="file" size={12} /> {s}</span>)}
                </div>
              )}
              {m.proposals?.map((p) => (
                <div key={p.id} className={`proposal ${p.status}`}>
                  <div>
                    <div className="muted small">Proposed change</div>
                    <b>{p.summary}</b>
                  </div>
                  {p.status === 'pending' ? (
                    <div className="row">
                      <button className="primary" onClick={() => decide(p, 'approve')}><Icon name="check" size={16} /> Approve</button>
                      <button onClick={() => decide(p, 'reject')}>Reject</button>
                    </div>
                  ) : <StageBadge stage={p.status} />}
                </div>
              ))}
            </div>
          ))}
          {busy && (
            <div className="msg assistant">
              <div className="thinking muted small">Checking live data and documents...</div>
              <div className="bubble typing"><span /><span /><span /></div>
            </div>
          )}
          <div ref={bottom} />
        </div>

        {error && <p className="error banner">{error}</p>}
        <form className="composer" onSubmit={(e) => { e.preventDefault(); send(input) }}>
          <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="Ask about candidates, jobs or policy..." />
          <button type="submit" className="primary" disabled={busy || !input.trim()}><Icon name="send" size={16} /></button>
        </form>
      </div>
      <PolicyDocuments can={can} />
    </section>
  )
}

function PolicyDocuments({ can }) {
  const [docs, setDocs] = useState([])
  const [error, setError] = useState('')
  const load = () => api('assistant/documents/').then(setDocs).catch((err) => setError(err.message))
  useEffect(() => { load() }, [])

  async function upload(e) {
    const formData = new FormData()
    formData.append('file', e.target.files[0])
    try {
      await api('assistant/documents/', { method: 'POST', formData })
      load()
    } catch (err) {
      setError(err.message)
    }
    e.target.value = ''
  }

  async function remove(doc) {
    await api(`assistant/documents/${doc.id}/`, { method: 'DELETE' }).catch((err) => setError(err.message))
    load()
  }

  return (
    <aside className="docs-panel">
      <h3>Knowledge</h3>
      <p className="muted small">Documents the assistant can search and cite.</p>
      <ul className="doc-list">
        {docs.map((d) => (
          <li key={d.id}>
            <span className="doc-icon"><Icon name="file" size={16} /></span>
            <span className="doc-meta"><b>{d.title}</b><span className="muted small">{d.characters.toLocaleString()} characters</span></span>
            {can('upload_policy') && (
              <button className="icon-button" title="Remove" onClick={() => remove(d)}><Icon name="x" size={16} /></button>
            )}
          </li>
        ))}
        {docs.length === 0 && <li className="muted small">None uploaded.</li>}
      </ul>
      {can('upload_policy') && (
        <label className="button wide"><Icon name="upload" size={16} /> Upload .txt / .md
          <input type="file" accept=".txt,.md" hidden onChange={upload} />
        </label>
      )}
      {error && <p className="error">{error}</p>}
    </aside>
  )
}
