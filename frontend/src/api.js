// Tiny wrapper around fetch: adds the login token and turns errors into exceptions.

export const STAGES = ['applied', 'screening', 'interview', 'offer', 'hired', 'rejected']

export function getToken() {
  return localStorage.getItem('token')
}

export function setToken(token) {
  if (token) localStorage.setItem('token', token)
  else localStorage.removeItem('token')
}

export async function api(path, { method = 'GET', body, formData } = {}) {
  const headers = {}
  if (getToken()) headers.Authorization = `Token ${getToken()}`
  if (body) headers['Content-Type'] = 'application/json'

  const res = await fetch(`/api/${path}`, {
    method,
    headers,
    body: formData || (body ? JSON.stringify(body) : undefined),
  })
  if (res.status === 204) return null
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    // DRF puts messages in "detail", or per-field arrays for validation errors.
    const message = data.detail || Object.entries(data).map(([k, v]) => `${k}: ${v}`).join('; ')
    throw new Error(message || `Request failed (${res.status})`)
  }
  return data
}
