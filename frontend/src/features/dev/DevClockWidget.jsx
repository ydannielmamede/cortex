import { useCallback, useEffect, useRef, useState } from 'react'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import {
  Clock,
  FastForward,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Wrench,
  X,
} from 'lucide-react'
import { api } from '../../services/api.js'
import {
  applyDevClockState,
  buildPresetDateTimeLocal,
  formatDateTimeLocalInput,
  getAppNow,
} from '../../utils/appClock.js'

const SHIFT_PRESETS = [
  { label: '-1h', minutes: -60 },
  { label: '+15m', minutes: 15 },
  { label: '+1h', minutes: 60 },
  { label: '+1 dia', minutes: 1440 },
]

const ROUTINE_PRESETS = [
  { label: '07:45 Café', hour: 7, minute: 45, targetIsoWeekday: null },
  { label: '11:20 Pausa', hour: 11, minute: 20, targetIsoWeekday: null },
  { label: '13:50 Senac', hour: 13, minute: 50, targetIsoWeekday: null },
  { label: '19:00 Full Stack', hour: 19, minute: 0, targetIsoWeekday: null },
  { label: 'Sáb 10:30', hour: 10, minute: 30, targetIsoWeekday: 6 },
  { label: 'Dom 20:10', hour: 20, minute: 10, targetIsoWeekday: 7 },
]

export function DevClockWidget({ authenticated, onClockChanged }) {
  const [serverState, setServerState] = useState(null)
  const [open, setOpen] = useState(false)
  const [draftDateTime, setDraftDateTime] = useState('')
  const [draftFrozen, setDraftFrozen] = useState(true)
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState('')
  const [error, setError] = useState('')
  const [displayNow, setDisplayNow] = useState(() => getAppNow())
  const containerRef = useRef(null)

  const syncFromServer = useCallback(async () => {
    if (!authenticated) return
    try {
      const data = await api('/api/v1/dev/clock')
      setServerState(data)
      applyDevClockState(data)
      const now = getAppNow()
      setDisplayNow(now)
      setDraftDateTime(formatDateTimeLocalInput(now))
      setDraftFrozen(Boolean(data.frozen || !data.active))
    } catch {
      setServerState(null)
    }
  }, [authenticated])

  useEffect(() => {
    void syncFromServer()
  }, [syncFromServer])

  useEffect(() => {
    if (!serverState?.enabled) return undefined
    const timer = window.setInterval(() => {
      setDisplayNow(getAppNow())
    }, 1000)
    return () => window.clearInterval(timer)
  }, [serverState?.enabled])

  useEffect(() => {
    if (!open) return undefined
    function handleOutside(event) {
      if (event.type === 'keydown' && event.key === 'Escape') {
        setOpen(false)
      } else if (event.type === 'pointerdown' && !containerRef.current?.contains(event.target)) {
        setOpen(false)
      }
    }
    document.addEventListener('pointerdown', handleOutside)
    document.addEventListener('keydown', handleOutside)
    return () => {
      document.removeEventListener('pointerdown', handleOutside)
      document.removeEventListener('keydown', handleOutside)
    }
  }, [open])

  if (!serverState?.enabled) return null

  async function applyUpdate(payload, successMessage = '') {
    if (busy) return
    setBusy(true)
    setError('')
    setFeedback('')
    try {
      const updated = await api('/api/v1/dev/clock', {
        method: 'PUT',
        body: JSON.stringify(payload),
      })
      setServerState(updated)
      applyDevClockState(updated)
      const nextNow = getAppNow()
      setDisplayNow(nextNow)
      setDraftDateTime(formatDateTimeLocalInput(nextNow))
      setDraftFrozen(Boolean(updated.frozen))
      if (successMessage) setFeedback(successMessage)
      await onClockChanged?.()
    } catch (requestError) {
      setError(requestError.message || 'Não foi possível atualizar o relógio simulado.')
    } finally {
      setBusy(false)
    }
  }

  async function handleRunMaintenance() {
    if (busy) return
    setBusy(true)
    setError('')
    setFeedback('')
    try {
      const result = await api('/api/v1/dev/clock/tick-maintenance', { method: 'POST' })
      if (result?.clock) {
        setServerState(result.clock)
        applyDevClockState(result.clock)
        setDisplayNow(getAppNow())
      }
      setFeedback(`Manutenção executada para ${result?.ran_for_date || 'hoje'}.`)
      await onClockChanged?.()
    } catch (requestError) {
      setError(requestError.message || 'Falha ao executar manutenção.')
    } finally {
      setBusy(false)
    }
  }

  function handleSubmitCustom(event) {
    event.preventDefault()
    if (!draftDateTime) return
    const iso = draftDateTime.length === 16 ? `${draftDateTime}:00` : draftDateTime
    void applyUpdate({ datetime_iso: iso, frozen: draftFrozen }, 'Horário simulado aplicado.')
  }

  const formattedPill = format(displayNow, 'EEE dd/MM · HH:mm', { locale: ptBR }).replace(/\./g, '')
  const pillLabel = formattedPill.charAt(0).toLocaleUpperCase('pt-BR') + formattedPill.slice(1)

  return <div className="dev-clock-root" ref={containerRef}>
    {open && <section className="dev-clock-panel" aria-label="Relógio de desenvolvimento (Time Travel)">
      <header className="dev-clock-header">
        <div className="dev-clock-title-wrap">
          <Wrench className="ui-icon" aria-hidden="true" />
          <strong>Relógio DEV</strong>
          {serverState.active && <span className="dev-clock-status-pill">
            {serverState.frozen ? 'Congelado' : 'Simulado'}
          </span>}
        </div>
        <button type="button" className="dev-clock-close" aria-label="Fechar relógio DEV" onClick={() => setOpen(false)}>
          <X className="ui-icon" aria-hidden="true" />
        </button>
      </header>

      <div className="dev-clock-current-readout">
        <span>{pillLabel}</span>
        <small>{serverState.tz}</small>
      </div>

      <form className="dev-clock-form" onSubmit={handleSubmitCustom}>
        <label>
          <span>Ir para data e hora</span>
          <input
            type="datetime-local"
            value={draftDateTime}
            disabled={busy}
            onChange={(event) => setDraftDateTime(event.target.value)}
            required
          />
        </label>
        <div className="dev-clock-form-row">
          <label className="dev-clock-checkbox">
            <input
              type="checkbox"
              checked={draftFrozen}
              disabled={busy}
              onChange={(event) => setDraftFrozen(event.target.checked)}
            />
            <span>Congelar tempo</span>
          </label>
          <button type="submit" className="dev-clock-primary-btn" disabled={busy}>
            Aplicar
          </button>
        </div>
      </form>

      <div className="dev-clock-section">
        <span className="dev-clock-section-label">Deslocar rápido</span>
        <div className="dev-clock-chip-grid">
          {SHIFT_PRESETS.map((preset) => <button
            key={preset.label}
            type="button"
            disabled={busy}
            onClick={() => void applyUpdate({ shift_minutes: preset.minutes })}
          >
            <FastForward className="ui-icon" aria-hidden="true" />
            <span>{preset.label}</span>
          </button>)}
        </div>
      </div>

      <div className="dev-clock-section">
        <span className="dev-clock-section-label">Atalhos da rotina</span>
        <div className="dev-clock-chip-grid is-routine">
          {ROUTINE_PRESETS.map((preset) => <button
            key={preset.label}
            type="button"
            disabled={busy}
            onClick={() => {
              const targetIso = buildPresetDateTimeLocal(displayNow, preset)
              void applyUpdate({ datetime_iso: targetIso, frozen: true }, `Simulando ${preset.label}.`)
            }}
          >{preset.label}</button>)}
        </div>
      </div>

      {error && <p className="dev-clock-error" role="alert">{error}</p>}
      {feedback && <p className="dev-clock-feedback" role="status">{feedback}</p>}

      <footer className="dev-clock-footer">
        <button
          type="button"
          className="dev-clock-secondary-btn"
          disabled={busy || !serverState.active}
          onClick={() => void applyUpdate({ frozen: !serverState.frozen })}
        >
          {serverState.frozen
            ? <><Play className="ui-icon" aria-hidden="true" /><span>Retomar</span></>
            : <><Pause className="ui-icon" aria-hidden="true" /><span>Congelar</span></>}
        </button>
        <button
          type="button"
          className="dev-clock-secondary-btn"
          disabled={busy}
          onClick={() => void handleRunMaintenance()}
          title="Executar remanejamento, recorrências e aplicação de rotina nesta data"
        >
          <RefreshCw className="ui-icon" aria-hidden="true" />
          <span>Manutenção</span>
        </button>
        <button
          type="button"
          className="dev-clock-reset-btn"
          disabled={busy || !serverState.active}
          onClick={() => void applyUpdate({ reset: true }, 'Relógio restaurado para o tempo real.')}
        >
          <RotateCcw className="ui-icon" aria-hidden="true" />
          <span>Tempo real</span>
        </button>
      </footer>
    </section>}

    <button
      type="button"
      className={`dev-clock-pill${serverState.active ? ' is-simulated' : ''}`}
      aria-expanded={open}
      onClick={() => {
        setOpen((current) => {
          if (!current) {
            setDraftDateTime(formatDateTimeLocalInput(getAppNow()))
            setFeedback('')
            setError('')
          }
          return !current
        })
      }}
      title="Relógio de desenvolvimento (Time Travel)"
    >
      <Clock className="ui-icon" aria-hidden="true" />
      <span>{serverState.active ? `DEV · ${pillLabel}` : 'DEV · Tempo real'}</span>
      {serverState.frozen && <Pause className="ui-icon dev-clock-frozen-icon" aria-hidden="true" />}
    </button>
  </div>
}
