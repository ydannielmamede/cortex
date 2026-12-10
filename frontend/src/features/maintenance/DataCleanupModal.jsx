import { useCallback, useEffect, useRef, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  Lock,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from 'lucide-react'
import { Dialog } from '../../components/ui/Dialog.jsx'
import { api } from '../../services/api.js'

const DEFAULT_SCOPE = {
  reminders: true,
  tasks: true,
  time_blocks: true,
  projects: false,
  categories: false,
  pomodoro_sessions: false,
}

const SCOPE_OPTIONS = [
  {
    key: 'reminders',
    label: 'Lembretes',
    detail: 'Inclui regras de recorrência e ocorrências geradas.',
    countKey: 'reminders',
  },
  {
    key: 'tasks',
    label: 'Tarefas de projeto',
    detail: 'Inclui subtarefas vinculadas. Mantém os projetos vazios, salvo se Projetos também estiver marcado.',
    countKey: 'tasks',
  },
  {
    key: 'time_blocks',
    label: 'Blocos de tempo',
    detail: 'Apaga tanto blocos livres quanto blocos vinculados a tarefas.',
    countKey: 'time_blocks',
  },
  {
    key: 'projects',
    label: 'Projetos e tópicos',
    detail: 'Apaga projetos, diretórios/tópicos e todas as tarefas vinculadas a eles.',
    countKey: 'projects',
  },
  {
    key: 'categories',
    label: 'Categorias de lembretes',
    detail: 'Lembretes mantidos ficam como “Sem categoria”.',
    countKey: 'categories',
  },
  {
    key: 'pomodoro_sessions',
    label: 'Histórico de sessões Pomodoro',
    detail: 'Apaga apenas o histórico de sessões; preserva tempos e metas do Pomodoro.',
    countKey: 'pomodoro_sessions',
  },
]

function formatDeletedSummary(deleted) {
  if (!deleted) return 'Limpeza concluída.'
  const parts = []
  if (deleted.reminders > 0) parts.push(`${deleted.reminders} lembrete${deleted.reminders === 1 ? '' : 's'}`)
  if (deleted.tasks > 0) parts.push(`${deleted.tasks} tarefa${deleted.tasks === 1 ? '' : 's'}`)
  if (deleted.time_blocks > 0) parts.push(`${deleted.time_blocks} bloco${deleted.time_blocks === 1 ? '' : 's'} de tempo`)
  if (deleted.projects > 0) parts.push(`${deleted.projects} projeto${deleted.projects === 1 ? '' : 's'}`)
  if (deleted.categories > 0) parts.push(`${deleted.categories} categoria${deleted.categories === 1 ? '' : 's'}`)
  if (deleted.pomodoro_sessions > 0) parts.push(`${deleted.pomodoro_sessions} sessão${deleted.pomodoro_sessions === 1 ? '' : 'ões'} Pomodoro`)
  if (parts.length === 0) return 'Nenhum registro encontrado nos itens selecionados.'
  return `Apagado com sucesso: ${parts.join(', ')}.`
}

export function DataCleanupModal({ open, onClose, onDataCleared }) {
  const [summary, setSummary] = useState(null)
  const [loading, setLoading] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [scope, setScope] = useState(DEFAULT_SCOPE)
  const [password, setPassword] = useState('')
  const [confirmPhrase, setConfirmPhrase] = useState('')
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState(null)
  const firstFocusRef = useRef(null)

  const loadSummary = useCallback(async () => {
    setLoading(true)
    setLoadError('')
    try {
      const response = await api('/api/v1/maintenance/data-summary')
      setSummary(response)
    } catch (error) {
      setLoadError(error.message || 'Não foi possível carregar o resumo de dados.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!open) return
    setScope(DEFAULT_SCOPE)
    setPassword('')
    setConfirmPhrase('')
    setFeedback(null)
    void loadSummary()
  }, [open, loadSummary])

  function toggleScope(key) {
    setFeedback(null)
    setScope((current) => {
      const next = { ...current, [key]: !current[key] }
      if (key === 'projects' && next.projects) {
        next.tasks = true
      }
      return next
    })
  }

  const expectedPhrase = summary?.confirm_phrase || 'LIMPAR'
  const anySelected = Object.values(scope).some(Boolean)
  const phraseMatches = confirmPhrase.trim().toUpperCase() === expectedPhrase
  const canSubmit = !busy && !loading && anySelected && password.trim().length > 0 && phraseMatches

  async function handleSubmit(event) {
    event.preventDefault()
    if (!anySelected) {
      setFeedback({ type: 'error', text: 'Selecione pelo menos um tipo de dado para apagar.' })
      return
    }
    if (!password.trim()) {
      setFeedback({ type: 'error', text: 'Digite sua senha atual do Cortex para confirmar.' })
      return
    }
    if (!phraseMatches) {
      setFeedback({ type: 'error', text: `Digite exatamente ${expectedPhrase} para confirmar.` })
      return
    }

    setBusy(true)
    setFeedback(null)
    try {
      const result = await api('/api/v1/maintenance/clear-data', {
        method: 'POST',
        body: JSON.stringify({
          current_password: password,
          confirm_phrase: confirmPhrase.trim(),
          ...scope,
        }),
      })
      setSummary((current) => ({
        confirm_phrase: current?.confirm_phrase || expectedPhrase,
        counts: result.remaining,
      }))
      setPassword('')
      setConfirmPhrase('')
      setFeedback({ type: 'success', text: formatDeletedSummary(result.deleted) })
      await onDataCleared?.(result)
    } catch (error) {
      setFeedback({ type: 'error', text: error.message || 'Não foi possível apagar os dados.' })
    } finally {
      setBusy(false)
    }
  }

  const counts = summary?.counts || {}

  return (
    <Dialog
      open={open}
      onClose={() => { if (!busy) onClose() }}
      title="Limpar dados do Cortex"
      subtitle="Apague lembretes, tarefas e blocos de tempo em lote sem perder suas integrações."
      initialFocusRef={firstFocusRef}
      className="data-cleanup-modal"
    >
      <div className="data-cleanup-body">
        {loading && !summary ? (
          <div className="data-cleanup-loading">
            <RefreshCw className="ui-icon spin" aria-hidden="true" />
            <span>Contando registros atuais…</span>
          </div>
        ) : loadError ? (
          <div className="data-cleanup-feedback is-error" role="alert">
            <span>{loadError}</span>
            <button type="button" className="data-cleanup-retry" onClick={() => void loadSummary()}>
              Tentar novamente
            </button>
          </div>
        ) : (
          <form className="data-cleanup-form" onSubmit={handleSubmit}>
            <div className="data-cleanup-safe-banner">
              <ShieldCheck className="ui-icon" aria-hidden="true" />
              <span>
                Sempre preservados: <strong>integrações</strong> (IA, Telegram, Calendário .ics),{' '}
                <strong>configurações do Pomodoro</strong> e <strong>templates de projeto</strong>.
              </span>
            </div>

            <fieldset className="data-cleanup-fieldset" disabled={busy}>
              <legend>Escolha o que apagar</legend>
              <div className="data-cleanup-options">
                {SCOPE_OPTIONS.map((option, index) => {
                  const lockedByProjects = option.key === 'tasks' && scope.projects
                  const checked = lockedByProjects ? true : Boolean(scope[option.key])
                  const amount = Number(counts[option.countKey] ?? 0)
                  return (
                    <label
                      key={option.key}
                      className={`data-cleanup-option${checked ? ' is-selected' : ''}${lockedByProjects ? ' is-locked' : ''}`}
                    >
                      <input
                        ref={index === 0 ? firstFocusRef : undefined}
                        type="checkbox"
                        checked={checked}
                        disabled={busy || lockedByProjects}
                        onChange={() => toggleScope(option.key)}
                      />
                      <span className="data-cleanup-option-copy">
                        <strong>{option.label}</strong>
                        <small>
                          {lockedByProjects
                            ? 'Obrigatório quando “Projetos e tópicos” está selecionado.'
                            : option.detail}
                        </small>
                      </span>
                      <span className="data-cleanup-count" aria-label={`${amount} registros`}>
                        {amount}
                      </span>
                    </label>
                  )
                })}
              </div>
            </fieldset>

            <div className="data-cleanup-warning">
              <AlertTriangle className="ui-icon" aria-hidden="true" />
              <span>
                Esta ação é <strong>irreversível</strong>. Se quiser guardar uma cópia antes, rode{' '}
                <code>backup_database.py</code> ou use o script <code>scripts/clear_data.py</code> (que faz backup automático).
              </span>
            </div>

            <div className="data-cleanup-confirm-grid">
              <label className="data-cleanup-field">
                <span>
                  <Lock className="ui-icon" aria-hidden="true" />
                  Senha atual do Cortex
                </span>
                <input
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Digite sua senha de login"
                  autoComplete="current-password"
                  disabled={busy}
                  required
                />
              </label>

              <label className="data-cleanup-field">
                <span>
                  Digite <code>{expectedPhrase}</code> para confirmar
                </span>
                <input
                  type="text"
                  value={confirmPhrase}
                  onChange={(event) => setConfirmPhrase(event.target.value)}
                  placeholder={expectedPhrase}
                  autoComplete="off"
                  spellCheck={false}
                  disabled={busy}
                  required
                />
              </label>
            </div>

            {feedback && (
              <div className={`data-cleanup-feedback is-${feedback.type}`} role="alert">
                {feedback.type === 'success' && <CheckCircle2 className="ui-icon" aria-hidden="true" />}
                <span>{feedback.text}</span>
              </div>
            )}

            <div className="data-cleanup-actions">
              <button type="button" className="data-cleanup-cancel" onClick={onClose} disabled={busy}>
                Fechar
              </button>
              <button
                type="submit"
                className="data-cleanup-submit"
                disabled={!canSubmit}
                aria-busy={busy}
              >
                <Trash2 className="ui-icon" aria-hidden="true" />
                <span>{busy ? 'Apagando…' : 'Apagar dados selecionados'}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </Dialog>
  )
}
