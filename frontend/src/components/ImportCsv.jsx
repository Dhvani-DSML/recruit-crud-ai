import { useState } from 'react'
import { api } from '../api'

// Upload a messy CSV; the server cleans it and returns a report of what it did.
export default function ImportCsv({ onDone }) {
  const [report, setReport] = useState(null)
  const [error, setError] = useState('')

  async function upload(e) {
    const file = e.target.files[0]
    if (!file) return
    const formData = new FormData()
    formData.append('file', file)
    try {
      setReport(await api('import-csv/', { method: 'POST', formData }))
      onDone()
    } catch (err) {
      setError(err.message)
    }
    e.target.value = ''
  }

  return (
    <>
      <label className="button secondary">
        Import CSV
        <input type="file" accept=".csv" hidden onChange={upload} />
      </label>
      {error && <span className="error">{error}</span>}
      {report && (
        <div className="overlay" onClick={() => setReport(null)}>
          <div className="card panel" onClick={(e) => e.stopPropagation()}>
            <h2>Import report</h2>
            <p>
              Read <b>{report.rows_read}</b> rows · created <b>{report.created}</b> ·
              updated <b>{report.updated}</b> · merged <b>{report.duplicates_merged}</b> duplicates ·
              skipped <b>{report.skipped.length}</b>
            </p>
            {report.skipped.length > 0 && <>
              <h3>Skipped rows</h3>
              <ul>{report.skipped.map((s, i) => <li key={i}>Row {s.row}: {s.reason}</li>)}</ul>
            </>}
            {report.warnings.length > 0 && <>
              <h3>Values we could not use</h3>
              <ul>{report.warnings.map((w, i) => (
                <li key={i}>Row {w.row}, {w.field}: "{w.value}" ({w.message})</li>
              ))}</ul>
            </>}
            <button onClick={() => setReport(null)}>Close</button>
          </div>
        </div>
      )}
    </>
  )
}
