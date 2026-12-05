import { useEffect, useState } from 'react'
import { api } from '../api'

const EXAMPLES = [
  'Who can join soon?',
  'How many candidates are in each stage for Backend Developer?',
  'What does the policy say about notice periods over 60 days?',
  'Move Kavya Reddy to offer',
]

export default function Assistant({ can }) {
  const [messages, setMessages] = useState([]) // {role, content, sources?, proposals?}
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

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
      setMessages([...next, { role: 'assistant', content: data.reply, sources: data.sources, proposals: data.proposals }])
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
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <section className="assistant">
      <div className="chat card">
        {messages.length === 0 && (
          <div className="muted">
            <p>Ask about candidates, jobs or the hiring policy. Answers come from live data and uploaded documents, with sources.</p>
            {EXAMPLES.map((q) => <button key={q} className="example" onClick={() => send(q)}>{q}</button>)}
          </div>
        )}
        {messages.map((m, i) => (
          <div key={i} className={`msg ${m.role}`}>
            <div className="bubble">{m.content}</div>
            {m.sources?.length > 0 && (
              <div className="sources">Sources: {m.sources.map((s) => <span key={s} className="source">{s}</span>)}</div>
            )}
            {m.proposals?.map((p) => (
              <div key={p.id} className="proposal">
                <span>Proposed change: <b>{p.summary}</b></span>
                {p.status === 'pending' ? (
                  <span className="row">
                    <button onClick={() => decide(p, 'approve')}>Approve</button>
                    <button className="secondary" onClick={() => decide(p, 'reject')}>Reject</button>
                  </span>
                ) : <span className={`stage ${p.status}`}>{p.status}</span>}
              </div>
            ))}
          </div>
        ))}
        {busy && <div className="msg assistant"><div className="bubble muted">Thinking...</div></div>}
      </div>
      {error && <p className="error">{error}</p>}
      <form className="row" onSubmit={(e) => { e.preventDefault(); send(input) }}>
        <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="Ask a question..." />
        <button type="submit" disabled={busy}>Send</button>
      </form>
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
    <div className="docs">
      <h3>Policy documents the assistant can search</h3>
      <ul>
        {docs.map((d) => (
          <li key={d.id}>{d.title} <span className="muted small">({d.characters} characters)</span>
            {can('upload_policy') && <button className="link danger" onClick={() => remove(d)}>Remove</button>}</li>
        ))}
        {docs.length === 0 && <li className="muted">None uploaded.</li>}
      </ul>
      {can('upload_policy') && (
        <label className="button secondary">Upload .txt / .md
          <input type="file" accept=".txt,.md" hidden onChange={upload} />
        </label>
      )}
      {error && <p className="error">{error}</p>}
    </div>
  )
}
