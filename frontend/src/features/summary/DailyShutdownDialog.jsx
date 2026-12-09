import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock3,
  Inbox,
  MoonStar,
  Sparkles,
  Timer,
  TriangleAlert,
} from 'lucide-react'
import { Dialog } from '../../components/ui/Dialog.jsx'
import { QuadrantBadge } from '../../components/ui/QuadrantBadge.jsx'
import { useTaskActions } from '../../hooks/useTaskActions.js'
import { api } from '../../services/api.js'
import { formatFocusedMinutes } from '../pomodoro/pomodoro.js'
import { formatDurationLabel, minutesToTimeString } from '../timeblocks/timeBlocks.js'
import {
  SHUTDOWN_DURATION_OPTIONS,
  buildShutdownBlocksPayload,
  buildSuggestedBlockDrafts,
  findShutdownBlockConflicts,
  formatDraftRange,
  getPendingReasonMeta,
  getTomorrowDueAtPreservingTime,
  moveDraftToNextFreeSlot,
  toggleDraftSelection,
  updateDraftDuration,
  updateDraftStartTime,
} from './dailyShutdown.js'

const STEPS = [
  { id: 1, label: 'Pendências' },
  { id: 2, label: 'Caixa de entrada' },
  { id: 3, label: 'Blocos de amanhã' },
]

const QUADRANT_ACTIONS = [
  { id: 'Q1', label: 'Q1', title: 'Fazer agora (Urgente e importante)' },
  { id: 'Q2', label: 'Q2', title: 'Agendar (Importante)' },
  { id: 'Q3', label: 'Q3', title: 'Delegar / rápido' },
  { id: 'Q4', label: 'Q4', title: 'Eliminar / adiar' },
]

function formatIsoDateBr(isoDate) {
  if (!isoDate || typeof isoDate !== 'string') return ''
  const [year, month, day] = isoDate.split('-')
  if (!year || !month || !day) return isoDate
  return `${day}/${month}`
}

export function DailyShutdownDialog({
  open,
  onClose,
  onFinished,
  onOpenTimeBlocks,
}) {
  const { completeTask, saveTask } = useTaskActions()
  const [step, setStep] = useState(1)
  const [preview, setPreview] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState(null)
  const [bulkBusy, setBulkBusy] = useState(false)
  const [submittingBlocks, setSubmittingBlocks] = useState(false)
  const [blockDrafts, setBlockDrafts] = useState([])
  const [stats, setStats] = useState({
    completedInRitual: 0,
    postponedInRitual: 0,
    triagedInRitual: 0,
    createdBlocks: 0,
  })

  const loadPreview = useCallback(async ({ syncDrafts = true } = {}) => {
    setLoading(true)
    setError('')
    try {
      const data = await api('/api/v1/tasks/shutdown/preview')
      setPreview(data)
      if (syncDrafts) {
        setBlockDrafts(buildSuggestedBlockDrafts(data.suggested_blocks || []))
      }
    } catch (requestError) {
      setError(requestError.message || 'Não foi possível carregar o ritual de fechamento.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!open) return
    setStep(1)
    setError('')
    setStats({
      completedInRitual: 0,
      postponedInRitual: 0,
      triagedInRitual: 0,
      createdBlocks: 0,
    })
    void loadPreview({ syncDrafts: true })
  }, [open, loadPreview])

  const selectedBlocksCount = useMemo(
    () => blockDrafts.filter((item) => item.selected).length,
    [blockDrafts],
  )
  const existingTomorrowBlocks = useMemo(
    () => preview?.existing_tomorrow_blocks || [],
    [preview?.existing_tomorrow_blocks],
  )
  const blockConflicts = useMemo(
    () => findShutdownBlockConflicts(blockDrafts, existingTomorrowBlocks),
    [blockDrafts, existingTomorrowBlocks],
  )
  const hasBlockConflicts = Object.keys(blockConflicts).length > 0

  async function goToStep(nextStep) {
    setStep(nextStep)
    if (nextStep === 3) {
      // Recalcula sugestões com base nas decisões feitas nos Passos 1 e 2
      await loadPreview({ syncDrafts: true })
    }
  }

  async function handleCompleteItem(item, { fromInbox = false } = {}) {
    if (busyId || bulkBusy) return
    setBusyId(item.id)
    setError('')
    try {
      await completeTask(item.id, true)
      setStats((current) => ({
        ...current,
        completedInRitual: current.completedInRitual + 1,
        triagedInRitual: fromInbox ? current.triagedInRitual + 1 : current.triagedInRitual,
      }))
      await loadPreview({ syncDrafts: false })
    } catch (requestError) {
      setError(requestError.message || 'Não foi possível concluir o item.')
    } finally {
      setBusyId(null)
    }
  }

  async function handlePostponeItem(item) {
    if (busyId || bulkBusy || !preview?.tomorrow) return
    setBusyId(item.id)
    setError('')
    try {
      const nextDueAt = getTomorrowDueAtPreservingTime(item.due_at, preview.tomorrow)
      await saveTask(item.id, { due_at: nextDueAt })
      setStats((current) => ({
        ...current,
        postponedInRitual: current.postponedInRitual + 1,
      }))
      await loadPreview({ syncDrafts: false })
    } catch (requestError) {
      setError(requestError.message || 'Não foi possível adiar o item.')
    } finally {
      setBusyId(null)
    }
  }

  async function handleMoveToQ2(item) {
    if (busyId || bulkBusy || !preview?.tomorrow) return
    setBusyId(item.id)
    setError('')
    try {
      const payload = { eisenhower_quadrant: 'Q2' }
      if (item.is_reminder) {
        // Lembretes exigem data; adiar para amanhã tira da pressão de hoje mantendo validade.
        payload.due_at = getTomorrowDueAtPreservingTime(item.due_at, preview.tomorrow)
      } else if (item.reason === 'overdue' || item.reason === 'due_today') {
        payload.due_at = getTomorrowDueAtPreservingTime(item.due_at, preview.tomorrow)
      }
      if (!item.is_reminder && item.status === 'Em andamento') {
        payload.status = 'A fazer'
      }
      await saveTask(item.id, payload)
      setStats((current) => ({
        ...current,
        postponedInRitual: current.postponedInRitual + 1,
      }))
      await loadPreview({ syncDrafts: false })
    } catch (requestError) {
      setError(requestError.message || 'Não foi possível mover para Q2.')
    } finally {
      setBusyId(null)
    }
  }

  async function handleClearDeadline(item) {
    if (busyId || bulkBusy || item.is_reminder) return
    setBusyId(item.id)
    setError('')
    try {
      const payload = { due_at: null }
      if (item.status === 'Em andamento') {
        payload.status = 'A fazer'
      }
      await saveTask(item.id, payload)
      setStats((current) => ({
        ...current,
        postponedInRitual: current.postponedInRitual + 1,
      }))
      await loadPreview({ syncDrafts: false })
    } catch (requestError) {
      setError(requestError.message || 'Não foi possível remover o prazo.')
    } finally {
      setBusyId(null)
    }
  }

  async function handlePostponeAllPending() {
    if (!preview?.pending_today?.length || bulkBusy || busyId) return
    setBulkBusy(true)
    setError('')
    const targets = preview.pending_today
    const results = await Promise.allSettled(
      targets.map((item) => saveTask(item.id, {
        due_at: getTomorrowDueAtPreservingTime(item.due_at, preview.tomorrow),
      })),
    )
    const succeeded = results.filter((entry) => entry.status === 'fulfilled').length
    if (succeeded < targets.length) {
      setError(`${succeeded} de ${targets.length} pendências adiadas para amanhã.`)
    }
    setStats((current) => ({
      ...current,
      postponedInRitual: current.postponedInRitual + succeeded,
    }))
    setBulkBusy(false)
    await loadPreview({ syncDrafts: false })
  }

  async function handleAssignQuadrant(item, quadrant) {
    if (busyId || bulkBusy) return
    setBusyId(item.id)
    setError('')
    try {
      await saveTask(item.id, { eisenhower_quadrant: quadrant })
      setStats((current) => ({
        ...current,
        triagedInRitual: current.triagedInRitual + 1,
      }))
      await loadPreview({ syncDrafts: false })
    } catch (requestError) {
      setError(requestError.message || 'Não foi possível classificar o item.')
    } finally {
      setBusyId(null)
    }
  }

  async function handleFinishRitual({ createSelectedBlocks = true } = {}) {
    if (submittingBlocks) return
    setError('')

    let createdCount = 0
    if (createSelectedBlocks && selectedBlocksCount > 0) {
      if (hasBlockConflicts) {
        setError('Há tarefas selecionadas com horários sobrepostos. Ajuste os horários antes de criar os blocos.')
        return
      }
      setSubmittingBlocks(true)
      try {
        const payload = buildShutdownBlocksPayload(blockDrafts, preview?.tomorrow)
        const created = await api('/api/v1/tasks/shutdown/blocks', {
          method: 'POST',
          body: JSON.stringify(payload),
        })
        createdCount = Array.isArray(created) ? created.length : payload.blocks.length
      } catch (requestError) {
        setError(requestError.message || 'Não foi possível criar os blocos de tempo de amanhã.')
        setSubmittingBlocks(false)
        return
      }
      setSubmittingBlocks(false)
    }

    setStats((current) => ({
      ...current,
      createdBlocks: createdCount,
    }))
    setStep(4)
    await onFinished?.()
  }

  const pendingItems = preview?.pending_today || []
  const inboxItems = preview?.inbox_items || []
  const tomorrowLabel = formatIsoDateBr(preview?.tomorrow)

  return <Dialog
    open={open}
    onClose={onClose}
    title={<span className="icon-text"><MoonStar className="ui-icon" aria-hidden="true" /> Ritual de fechamento do dia</span>}
    subtitle="Encerre hoje com clareza e deixe amanhã pronto em 3 passos rápidos"
    className="shutdown-dialog"
  >
    <div className="shutdown-body">
      {step <= 3 && <nav className="shutdown-stepper" aria-label="Etapas do ritual">
        {STEPS.map((item) => {
          const isCurrent = step === item.id
          const isDone = step > item.id
          return <button
            key={item.id}
            type="button"
            className={`shutdown-step-btn${isCurrent ? ' is-active' : ''}${isDone ? ' is-done' : ''}`}
            onClick={() => void goToStep(item.id)}
          >
            <span className="shutdown-step-num">{isDone ? <Check className="ui-icon" aria-hidden="true" /> : item.id}</span>
            <span>{item.label}</span>
          </button>
        })}
      </nav>}

      {error && <p className="error shutdown-error" role="alert">{error}</p>}

      {loading && !preview
        ? <p className="shutdown-loading">Preparando seu fechamento do dia…</p>
        : <>
          {/* PASSO 1: PENDÊNCIAS DE HOJE */}
          {step === 1 && <section className="shutdown-stage" aria-label="Passo 1: Pendências de hoje">
            <div className="shutdown-recap-strip">
              <div className="shutdown-recap-chip">
                <CheckCircle2 className="ui-icon icon-tone-green" aria-hidden="true" />
                <span><strong>{preview?.completed_today ?? 0}</strong> {(preview?.completed_today ?? 0) === 1 ? 'concluída hoje' : 'concluídas hoje'}</span>
              </div>
              <div className="shutdown-recap-chip">
                <Timer className="ui-icon icon-tone-violet" aria-hidden="true" />
                <span>
                  <strong>{formatFocusedMinutes(preview?.focused_minutes_today ?? 0)}</strong> focado hoje
                  {(preview?.completed_cycles_today ?? 0) > 0 ? ` (${preview.completed_cycles_today} ${preview.completed_cycles_today === 1 ? 'ciclo' : 'ciclos'})` : ''}
                </span>
              </div>
            </div>

            <div className="shutdown-stage-header">
              <div>
                <h3>1. O que sobrou de hoje</h3>
                <p>Decida o destino de cada pendência para encerrar o dia sem pontas soltas.</p>
              </div>
              {pendingItems.length > 1 && <button
                type="button"
                className="shutdown-bulk-btn"
                disabled={bulkBusy || Boolean(busyId)}
                onClick={() => void handlePostponeAllPending()}
              >
                {bulkBusy ? 'Adiando…' : `Adiar todas (${pendingItems.length}) para amanhã`}
              </button>}
            </div>

            {pendingItems.length === 0
              ? <div className="shutdown-empty-good">
                <CheckCircle2 className="ui-icon" aria-hidden="true" />
                <div>
                  <strong>Nenhuma pendência aberta de hoje!</strong>
                  <p>Tudo que estava previsto ou em andamento já foi resolvido.</p>
                </div>
              </div>
              : <div className="shutdown-list">
                {pendingItems.map((item) => {
                  const meta = getPendingReasonMeta(item.reason)
                  const isBusy = busyId === item.id || bulkBusy
                  return <article key={item.id} className="shutdown-item-card">
                    <div className="shutdown-item-main">
                      <div className="shutdown-item-title-row">
                        <strong>{item.title}</strong>
                        <span className={`shutdown-pill tone-${meta.tone}`}>{meta.label}</span>
                        {item.effective_eisenhower_quadrant && <QuadrantBadge quadrant={item.effective_eisenhower_quadrant} compact />}
                      </div>
                      <div className="shutdown-item-meta">
                        <span>{item.is_reminder ? 'Lembrete' : item.project_title ? `Projeto: ${item.project_title}` : 'Tarefa'}</span>
                        {item.estimated_minutes > 0 && <span>· {item.estimated_minutes} min</span>}
                      </div>
                    </div>
                    <div className="shutdown-item-actions">
                      <button
                        type="button"
                        className="shutdown-action-btn is-primary"
                        disabled={isBusy}
                        onClick={() => void handleCompleteItem(item)}
                      >
                        <Check className="ui-icon" aria-hidden="true" /> Concluir
                      </button>
                      <button
                        type="button"
                        className="shutdown-action-btn"
                        disabled={isBusy}
                        onClick={() => void handlePostponeItem(item)}
                      >
                        Amanhã
                      </button>
                      <button
                        type="button"
                        className="shutdown-action-btn"
                        disabled={isBusy}
                        onClick={() => void handleMoveToQ2(item)}
                      >
                        Mover Q2
                      </button>
                      {!item.is_reminder && item.due_at && <button
                        type="button"
                        className="shutdown-action-btn"
                        disabled={isBusy}
                        onClick={() => void handleClearDeadline(item)}
                      >
                        Sem prazo
                      </button>}
                    </div>
                  </article>
                })}
              </div>}

            <div className="shutdown-footer-nav">
              <button type="button" className="shutdown-nav-secondary" onClick={onClose}>Fechar</button>
              <button type="button" className="shutdown-nav-primary" onClick={() => void goToStep(2)}>
                Caixa de entrada ({inboxItems.length}) <ArrowRight className="ui-icon" aria-hidden="true" />
              </button>
            </div>
          </section>}

          {/* PASSO 2: CAIXA DE ENTRADA */}
          {step === 2 && <section className="shutdown-stage" aria-label="Passo 2: Caixa de entrada">
            <div className="shutdown-stage-header">
              <div>
                <h3>2. Esvaziar Caixa de entrada</h3>
                <p>Classifique rapidamente itens capturados sem quadrante na Matriz de Eisenhower.</p>
              </div>
              <span className="shutdown-counter-badge">
                <Inbox className="ui-icon" aria-hidden="true" /> {inboxItems.length} {inboxItems.length === 1 ? 'restante' : 'restantes'}
              </span>
            </div>

            {inboxItems.length === 0
              ? <div className="shutdown-empty-good">
                <CheckCircle2 className="ui-icon" aria-hidden="true" />
                <div>
                  <strong>Caixa de entrada zerada!</strong>
                  <p>Todos os seus itens abertos já estão organizados na Matriz.</p>
                </div>
              </div>
              : <div className="shutdown-list">
                {inboxItems.map((item) => {
                  const isBusy = busyId === item.id
                  return <article key={item.id} className="shutdown-item-card">
                    <div className="shutdown-item-main">
                      <div className="shutdown-item-title-row">
                        <strong>{item.title}</strong>
                      </div>
                      <div className="shutdown-item-meta">
                        <span>{item.is_reminder ? 'Lembrete' : item.project_title ? `Projeto: ${item.project_title}` : 'Tarefa'}</span>
                        {item.estimated_minutes > 0 && <span>· {item.estimated_minutes} min</span>}
                      </div>
                    </div>
                    <div className="shutdown-item-actions">
                      {QUADRANT_ACTIONS.map((quadrant) => <button
                        key={quadrant.id}
                        type="button"
                        className={`shutdown-quad-btn is-${quadrant.id.toLowerCase()}`}
                        title={quadrant.title}
                        disabled={isBusy}
                        onClick={() => void handleAssignQuadrant(item, quadrant.id)}
                      >
                        {quadrant.label}
                      </button>)}
                      <button
                        type="button"
                        className="shutdown-action-btn"
                        title="Marcar como concluída"
                        disabled={isBusy}
                        onClick={() => void handleCompleteItem(item, { fromInbox: true })}
                      >
                        <Check className="ui-icon" aria-hidden="true" />
                      </button>
                    </div>
                  </article>
                })}
              </div>}

            <div className="shutdown-footer-nav">
              <button type="button" className="shutdown-nav-secondary" onClick={() => void goToStep(1)}>
                <ArrowLeft className="ui-icon" aria-hidden="true" /> Voltar
              </button>
              <button type="button" className="shutdown-nav-primary" onClick={() => void goToStep(3)}>
                Planejar amanhã <ArrowRight className="ui-icon" aria-hidden="true" />
              </button>
            </div>
          </section>}

          {/* PASSO 3: BLOCOS DE TEMPO DE AMANHÃ */}
          {step === 3 && <section className="shutdown-stage" aria-label="Passo 3: Blocos de tempo para amanhã">
            <div className="shutdown-stage-header">
              <div>
                <h3>3. Sugestão de blocos para amanhã ({tomorrowLabel})</h3>
                <p>
                  Horários livres encaixados automaticamente para suas prioridades Q1, prazos e Q2.
                  {(preview?.existing_tomorrow_blocks_count ?? 0) > 0
                    ? ` Já existem ${preview.existing_tomorrow_blocks_count} blocos agendados amanhã (respeitados sem conflito).`
                    : ''}
                </p>
              </div>
              {preview?.calibration_ratio && <span className="shutdown-calibrated-badge" title="Durações ajustadas pelo seu fator real/estimado do Pomodoro">
                <Sparkles className="ui-icon" aria-hidden="true" /> Calibração {preview.calibration_ratio.toFixed(2)}x ativa
              </span>}
            </div>

            {blockDrafts.length === 0
              ? <div className="shutdown-empty-good">
                <CalendarClock className="ui-icon" aria-hidden="true" />
                <div>
                  <strong>Nenhum bloco novo sugerido para amanhã.</strong>
                  <p>Suas prioridades de amanhã já têm blocos reservados ou não há itens Q1/Q2 pendentes.</p>
                </div>
              </div>
              : <div className="shutdown-list">
                {blockDrafts.map((draft) => {
                  const conflictMessage = blockConflicts[draft.key] || ''
                  return <article
                    key={draft.key}
                    className={`shutdown-block-card${draft.selected ? ' is-selected' : ' is-muted'}${conflictMessage ? ' is-conflict' : ''}`}
                  >
                    <label className="shutdown-block-check">
                      <input
                        type="checkbox"
                        checked={draft.selected}
                        onChange={() => setBlockDrafts((current) => toggleDraftSelection(current, draft.key))}
                      />
                      <span className="shutdown-block-title-wrap">
                        <strong>{draft.title}</strong>
                        <small>
                          {draft.reason}
                          {draft.project_title ? ` · ${draft.project_title}` : ''}
                          {draft.calibrated ? ' · duração calibrada' : ''}
                        </small>
                      </span>
                    </label>
                    <div className="shutdown-block-controls">
                      <label className="shutdown-time-field">
                        <span>Início</span>
                        <input
                          type="time"
                          step="900"
                          value={minutesToTimeString(draft.start_minute)}
                          disabled={!draft.selected}
                          onChange={(event) => setBlockDrafts((current) => updateDraftStartTime(current, draft.key, event.target.value))}
                        />
                      </label>
                      <label className="shutdown-duration-field">
                        <span>Duração</span>
                        <select
                          value={draft.duration_minutes}
                          disabled={!draft.selected}
                          onChange={(event) => setBlockDrafts((current) => updateDraftDuration(current, draft.key, Number(event.target.value)))}
                        >
                          {Array.from(new Set([...SHUTDOWN_DURATION_OPTIONS, draft.duration_minutes]))
                            .sort((a, b) => a - b)
                            .map((minutes) => <option key={minutes} value={minutes}>
                              {formatDurationLabel(minutes)}
                            </option>)}
                        </select>
                      </label>
                      <span className="shutdown-block-range">
                        <Clock3 className="ui-icon" aria-hidden="true" /> {formatDraftRange(draft)}
                      </span>
                    </div>
                    {conflictMessage && <div className="shutdown-block-conflict-row" role="alert">
                      <span><TriangleAlert className="ui-icon" aria-hidden="true" /> {conflictMessage}</span>
                      <button
                        type="button"
                        className="shutdown-conflict-fix-btn"
                        onClick={() => setBlockDrafts((current) => moveDraftToNextFreeSlot(current, draft.key, existingTomorrowBlocks))}
                      >
                        Próximo horário livre
                      </button>
                    </div>}
                  </article>
                })}
              </div>}

            {hasBlockConflicts && <p className="shutdown-conflict-summary" role="alert">
              <TriangleAlert className="ui-icon" aria-hidden="true" /> Ajuste os horários sobrepostos antes de criar os blocos de amanhã.
            </p>}

            <div className="shutdown-footer-nav">
              <button type="button" className="shutdown-nav-secondary" onClick={() => void goToStep(2)}>
                <ArrowLeft className="ui-icon" aria-hidden="true" /> Voltar
              </button>
              <div className="shutdown-footer-nav-right">
                {selectedBlocksCount > 0 && <button
                  type="button"
                  className="shutdown-nav-secondary"
                  disabled={submittingBlocks}
                  onClick={() => void handleFinishRitual({ createSelectedBlocks: false })}
                >
                  Fechar sem blocos
                </button>}
                <button
                  type="button"
                  className="shutdown-nav-primary"
                  disabled={submittingBlocks || (selectedBlocksCount > 0 && hasBlockConflicts)}
                  onClick={() => void handleFinishRitual({ createSelectedBlocks: selectedBlocksCount > 0 })}
                >
                  {submittingBlocks
                    ? 'Agendando…'
                    : selectedBlocksCount > 0
                      ? `Criar ${selectedBlocksCount} ${selectedBlocksCount === 1 ? 'bloco' : 'blocos'} e fechar o dia`
                      : 'Concluir fechamento do dia'}
                </button>
              </div>
            </div>
          </section>}

          {/* PASSO 4: ENCERRAMENTO */}
          {step === 4 && <section className="shutdown-done-stage" aria-label="Fechamento concluído">
            <div className="shutdown-done-icon">
              <MoonStar className="ui-icon" aria-hidden="true" />
            </div>
            <h3>Dia fechado! Bom descanso.</h3>
            <p>Sua mente pode desligar agora — amanhã já está organizado no Cortex.</p>

            <div className="shutdown-done-metrics">
              <div>
                <strong>{preview?.completed_today ?? 0}</strong>
                <span>concluídas hoje</span>
              </div>
              <div>
                <strong>{formatFocusedMinutes(preview?.focused_minutes_today ?? 0)}</strong>
                <span>focado no Pomodoro</span>
              </div>
              <div>
                <strong>{stats.triagedInRitual + stats.postponedInRitual + stats.completedInRitual}</strong>
                <span>decisões no ritual</span>
              </div>
              <div>
                <strong>{stats.createdBlocks}</strong>
                <span>{stats.createdBlocks === 1 ? 'bloco para amanhã' : 'blocos para amanhã'}</span>
              </div>
            </div>

            <div className="shutdown-done-actions">
              <button
                type="button"
                className="shutdown-nav-secondary"
                onClick={() => {
                  onClose()
                  onOpenTimeBlocks?.()
                }}
              >
                <CalendarClock className="ui-icon" aria-hidden="true" /> Ver Agenda do Dia
              </button>
              <button type="button" className="shutdown-nav-primary" onClick={onClose}>
                Concluir
              </button>
            </div>
          </section>}
        </>}
    </div>
  </Dialog>
}
