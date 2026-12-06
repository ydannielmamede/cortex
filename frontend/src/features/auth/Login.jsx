import { useState } from 'react'
import { Brain, LockKeyhole } from 'lucide-react'
import { api } from '../../services/api.js'
import { IconText } from '../../components/ui/IconText.jsx'
import { SpinnerIcon } from '../../components/ui/SpinnerIcon.jsx'

export function Login({ onLoggedIn }) {
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function submit(event) {
    event.preventDefault()
    if (submitting) return
    setError('')
    setSubmitting(true)
    try {
      await api('/api/v1/auth/login', { method: 'POST', body: JSON.stringify({ password }) })
      onLoggedIn()
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setSubmitting(false)
    }
  }

  return <main className="login">
    <form className="page-enter" onSubmit={submit}>
      <h1><IconText icon={Brain}> Cortex</IconText></h1>
      <label>
        Senha
        <input
          type="password"
          autoComplete="current-password"
          value={password}
          disabled={submitting}
          onChange={(event) => setPassword(event.target.value)}
        />
      </label>
      {error && <p key={error} className="error" role="alert">{error}</p>}
      <button type="submit" disabled={submitting} aria-busy={submitting}>
        {submitting ? <><SpinnerIcon tone="icon-tone-slate" /> Entrando...</> : <IconText icon={LockKeyhole}> Entrar</IconText>}
      </button>
    </form>
  </main>
}
