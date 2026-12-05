import { useState } from 'react'
import { api } from '../api'
import { Icon } from './ui'
import { toast } from '../fun'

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
      const result = await api('import-csv/', { method: 'POST', formData })
      setReport(result)
      toast(`🧹 Cleaned ${result.rows_read} rows: ${result.created} new, ${result.duplicates_merged} duplicates merged`)
      onDone()
    } catch (err) {
      setError(err.message)
    }
    e.target.value = ''
  }

  return (
    <>
      <label className="button">
        <Icon name="upload" /> Import CSV
        <input type="file" accept=".csv" hidden onChange={upload} />
      </label>
      {error && <span className="error">{error}</span>}
      {report && (
        <div className="overlay" onClick={() => setReport(null)}>
          <div className="card panel" onClick={(e) => e.stopPropagation()}>
            <div className="drawer-header">
              <h2>Import report</h2>
              <button className="icon-button" onClick={() => setReport(null)}><Icon name="x" /></button>
            </div>
            <div className="report-grid">
              {[['Rows read', report.rows_read], ['Created', report.created], ['Updated', report.updated],
                ['Duplicates merged', report.duplicates_merged], ['Skipped', report.skipped.length],
                ['Warnings', report.warnings.length]].map(([label, n]) => (
                <div key={label} className="report-stat"><b>{n}</b><span className="muted small">{label}</span></div>
              ))}
            </div>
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
          </div>
        </div>
      )}
    </>
  )
}
