import { useCallback, useEffect, useId, useMemo, useState } from 'react'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import {
  ArrowRight,
  CalendarClock,
  Check,
  ChevronDown,
  Clock3,
  ExternalLink,
  Flame,
  Folder,
  Inbox,
  MoonStar,
  Play,
  Timer,
  TriangleAlert,
  X,
} from 'lucide-react'
import { useTaskEditor } from '../../components/TaskEditor/TaskEditorProvider.jsx'
import { PRIORITIES } from '../../components/TaskEditor/constants.js'
import { AnimatedCount } from '../../components/ui/AnimatedCount.jsx'
import { CategoryBadge } from '../../components/ui/CategoryBadge.jsx'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog.jsx'
import { QuadrantBadge } from '../../components/ui/QuadrantBadge.jsx'
import { getOverdueRescheduleDueAt } from '../../deadlineActions.js'
import { useTaskActions } from '../../hooks/useTaskActions.js'
import { getStaggerStyle } from '../../motion.js'
import { api } from '../../services/api.js'
import { getAppNow } from '../../utils/appClock.js'
import { formatProjectTaskDueDate } from '../../utils/dates.js'
import { getTaskOrigin } from '../../utils/projects.js'
import { getEffectiveQuadrant } from '../board/eisenhower.js'
import { TaskCard } from '../board/TaskCard.jsx'
import { ConsistencyHeatmap } from './ConsistencyHeatmap.jsx'
import { DailyShutdownDialog } from './DailyShutdownDialog.jsx'
import {
  formatCountdown,
  formatCycleCount,
  formatFocusedMinutes,
  getPhaseMeta,
  getSessionTargetLabel,
} from '../pomodoro/pomodoro.js'
import { useOptionalPomodoro } from '../pomodoro/PomodoroProvider.jsx'
import { findActiveOrNextBlock, formatDurationLabel, minutesToTimeString } from '../timeblocks/timeBlocks.js'
import {
  buildOrientationMessage,
  computeDayProgress,
  computeEisenhowerOverview,
  formatEstimatedMinutes,
  getDayGreeting,
  getOverdueTasks,
  getPostponeDueAt,
  isDayCompletelyFree,
  selectAttentionProjects,
  selectFocusPlan,
} from './summaryFilters.js'

const STATUS_COLORS = {
  'A fazer': '#64748b',
  'Em andamento': '#6366f1',
  'Concluído': '#22c55e',
}

export function SummaryView({
  tasks,
  projects,
  completedCheckTaskId,
  onNavigate,
  onOpenMatrix,
  onOpenTimeBlocks,
  onOpenProject,
  onRefreshAll,
  pageWillChange,
  shutdownTrigger = 0,
  onShutdownOpened,
}) {
  const { openTask } = useTaskEditor()
  const { completeTask, moveTaskStatus, saveTask } = useTaskActions()
  const pomodoro = useOptionalPomodoro()
  const detailsPanelId = useId()
  const [summary, setSummary] = useState(null)
  const [todayBlocks, setTodayBlocks] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [actionBusyId, setActionBusyId] = useState(null)
  const [actionFeedback, setActionFeedback] = useState('')
  const [reschedulingAll, setReschedulingAll] = useState(false)
  const [detailsOpen, setDetailsOpen] = useState(false)
  const [shutdownOpen, setShutdownOpen] = useState(false)
  const [confirmClearFreeFocus, setConfirmClearFreeFocus] = useState(false)
  const [clearingFreeFocus, setClearingFreeFocus] = useState(false)

  useEffect(() => {
    if (shutdownTrigger > 0) {
      setShutdownOpen(true)
      onShutdownOpened?.()
    }
  }, [shutdownTrigger, onShutdownOpened])

  const now = getAppNow()
  const today = format(now, 'yyyy-MM-dd')
  const formattedToday = format(now, "EEEE, d 'de' MMMM", { locale: ptBR })
  const todaySubtitle = formattedToday.charAt(0).toLocaleUpperCase('pt-BR') + formattedToday.slice(1)
  const greeting = getDayGreeting(now)

  const loadSummary = useCallback(async () => {
    setError('')
    try {
      const [data, blocksData] = await Promise.all([
        api('/api/v1/tasks/summary/day'),
        api(`/api/v1/time-blocks?date=${encodeURIComponent(today)}`).catch(() => []),
      ])
      setSummary(data)
      setTodayBlocks(Array.isArray(blocksData) ? blocksData : [])
    } catch (requestError) {
      setError(requestError.message || 'Não foi possível carregar o resumo.')
    } finally {
      setLoading(false)
    }
  }, [today])

  const completedFocusCyclesToday = pomodoro?.state?.today?.completed_focus_cycles ?? 0

  useEffect(() => {
    void loadSummary()
  }, [loadSummary, tasks, completedFocusCyclesToday])

  const nowMinute = now.getHours() * 60 + now.getMinutes()
  const nextOrActiveBlock = useMemo(
    () => findActiveOrNextBlock(todayBlocks, nowMinute),
    [todayBlocks, nowMinute],
  )

  const focusPlan = useMemo(() => selectFocusPlan(tasks, today), [tasks, today])
  const eisenhowerOverview = useMemo(() => computeEisenhowerOverview(tasks, today), [tasks, today])
  const overdueTasks = useMemo(() => getOverdueTasks(tasks, today), [tasks, today])
  const attentionProjects = useMemo(
    () => selectAttentionProjects(summary?.projects || [], 3),
    [summary?.projects],
  )

  const dueTodayOpen = summary?.due_today_open ?? 0
  const overdueCount = summary?.overdue ?? overdueTasks.length
  const inProgressCount = summary?.in_progress ?? 0
  const remainingMinutes = summary?.estimated_minutes_remaining_today ?? summary?.estimated_minutes_today ?? 0

  const progress = computeDayProgress({
    completedToday: summary?.completed_today ?? 0,
    remainingToday: dueTodayOpen + overdueCount,
  })
  const dayIsFree = isDayCompletelyFree({
    overdue: overdueCount,
    dueTodayOpen,
    inProgress: inProgressCount,
    q1Open: eisenhowerOverview.q1Open,
  })
  const orientationMessage = buildOrientationMessage({
    highPriority: summary?.high_priority ?? 0,
    overdue: overdueCount,
    dueTodayOpen,
    inProgress: inProgressCount,
    q1Open: eisenhowerOverview.q1Open,
    completedToday: progress.completed,
    estimatedMinutesRemaining: remainingMinutes,
  })

  async function handleComplete(task) {
    if (actionBusyId) return
    setActionBusyId(task.id)
    setActionFeedback('')
    try {
      await completeTask(task.id, true)
    } catch (requestError) {
      setActionFeedback(requestError.message)
    } finally {
      setActionBusyId(null)
    }
  }

  async function handleStart(task) {
    if (actionBusyId) return
    setActionBusyId(task.id)
    setActionFeedback('')
    try {
      await moveTaskStatus(task.id, 'Em andamento')
      setActionFeedback(`"${task.title}" movida para Em andamento.`)
    } catch (requestError) {
      setActionFeedback(requestError.message)
    } finally {
      setActionBusyId(null)
    }
  }

  async function handlePostpone(task) {
    if (actionBusyId) return
    setActionBusyId(task.id)
    setActionFeedback('')
    try {
      await saveTask(task.id, { due_at: getPostponeDueAt(task.due_at, now) })
      await onRefreshAll?.()
      setActionFeedback(`"${task.title}" adiada para amanhã.`)
    } catch (requestError) {
      setActionFeedback(requestError.message)
    } finally {
      setActionBusyId(null)
    }
  }

  async function handleRescheduleAllOverdue() {
    if (!overdueTasks.length || reschedulingAll) return
    setReschedulingAll(true)
    setActionFeedback('')
    const results = await Promise.allSettled(
      overdueTasks.map((task) => saveTask(task.id, { due_at: getOverdueRescheduleDueAt(task.due_at, now) })),
    )
    const succeeded = results.filter((item) => item.status === 'fulfilled').length
    const failed = results.length - succeeded
    setActionFeedback(
      failed > 0
        ? `${succeeded} de ${results.length} atrasadas remarcadas para hoje (${failed} falharam).`
        : `${succeeded} ${succeeded === 1 ? 'tarefa atrasada remarcada' : 'tarefas atrasadas remarcadas'} para hoje.`,
    )
    setReschedulingAll(false)
    await onRefreshAll?.()
    await loadSummary()
  }

  const primary = focusPlan.primary
  const primaryTask = primary?.task || null
  const primaryOrigin = getTaskOrigin(projects, primaryTask)
  const primaryProject = primaryOrigin?.project || null
  const primaryPriority = primaryTask ? PRIORITIES.find((item) => item.value === primaryTask.priority) : null
  const primaryDueLabel = primaryTask?.due_at
    ? formatProjectTaskDueDate(primaryTask.due_at.slice(0, 10), primaryTask.due_at.slice(11, 16))
    : null
  const primaryCanStart = Boolean(primaryTask && !primaryTask.is_reminder && primaryTask.status === 'A fazer')

  const last7Days = summary?.last_7_days || []
  const maxDayCompleted = Math.max(1, ...last7Days.map((day) => day.completed))
  const rhythm = summary?.weekly_rhythm || {
    total_last_7_days: 0,
    previous_7_days_total: 0,
    delta_vs_previous: 0,
    daily_average: 0,
    current_streak: 0,
    best_day: null,
  }
  const deltaLabel = rhythm.delta_vs_previous > 0
    ? `+${rhythm.delta_vs_previous} vs. sem. ant.`
    : rhythm.delta_vs_previous < 0
      ? `${rhythm.delta_vs_previous} vs. sem. ant.`
      : 'Igual à sem. ant.'

  const statusList = summary?.by_status || []
  const totalStatusTasks = statusList.reduce((total, item) => total + item.count, 0)
  const categoryList = summary?.by_category || []
  const maxCategoryCount = Math.max(1, ...categoryList.map((item) => item.count))
  const weeklyFocus = summary?.focus || {
    days: 7,
    completed_cycles: 0,
    focused_seconds: 0,
    focused_minutes: 0,
    today_completed_cycles: 0,
    today_focused_minutes: 0,
    by_project: [],
    by_task: [],
  }
  const maxProjectFocusSeconds = Math.max(
    1,
    ...(weeklyFocus.by_project || []).map((item) => item.focused_seconds || 0),
  )
  const activePomodoroTargetLabel = getSessionTargetLabel(pomodoro?.activeSession)

  return <main key="summary" className="summary-page page-container page-enter" style={pageWillChange}>
    <div className="summary-shell">
      {error && <div className="summary-error-box" role="alert">
        <span>{error}</span>
        <button type="button" onClick={() => void loadSummary()}>Tentar novamente</button>
      </div>}

      {loading && !summary
        ? <div className="summary-skeleton-grid" aria-busy="true" aria-label="Carregando resumo">
          <div className="skeleton-card skeleton-block" />
          <div className="skeleton-card skeleton-row" />
          <div className="skeleton-card skeleton-row" />
        </div>
        : summary && <>
          {/* 1. Cabeçalho de orientação */}
          <section className={`summary-hero${dayIsFree ? ' is-complete' : ''}`} aria-labelledby="summary-greeting">
            <div className="summary-hero-top">
              <p className="summary-date">{todaySubtitle}</p>
              <div className="summary-quick-nav">
                <button
                  type="button"
                  className="summary-link-button is-accent"
                  onClick={() => setShutdownOpen(true)}
                >
                  <MoonStar className="ui-icon" aria-hidden="true" /> Fechar o dia
                </button>
                <button type="button" className="summary-link-button" onClick={() => onNavigate?.('/')}>
                  Início <ArrowRight className="ui-icon" aria-hidden="true" />
                </button>
                <button type="button" className="summary-link-button" onClick={() => onNavigate?.('/quadro')}>
                  Quadro <ArrowRight className="ui-icon" aria-hidden="true" />
                </button>
              </div>
            </div>
            <h1 id="summary-greeting">
              {greeting}
              {dayIsFree && progress.completed > 0 && <span className="summary-done-pill"><Check className="ui-icon" aria-hidden="true" /> Dia concluído</span>}
            </h1>
            <p className="summary-orientation">{orientationMessage}</p>

            {progress.total > 0 && <div className="summary-progress-block">
              <div className="summary-progress-header">
                <span>
                  <strong>{progress.completed}</strong> {progress.completed === 1 ? 'concluída' : 'concluídas'} de <strong>{progress.total}</strong> {progress.total === 1 ? 'pendência prevista para hoje' : 'pendências previstas para hoje'}
                </span>
                <strong className="summary-progress-percent">{progress.percent}%</strong>
              </div>
              <div
                className="summary-progress-track"
                role="progressbar"
                aria-label="Progresso das pendências previstas para hoje"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={progress.percent}
              >
                <div className="summary-progress-fill" style={{ width: `${progress.percent}%` }} />
              </div>
            </div>}
          </section>

          {pomodoro && (pomodoro.activeSession || (pomodoro.state?.today?.completed_focus_cycles || 0) > 0) && <section className="summary-pomodoro-banner" aria-label="Resumo do Pomodoro de hoje">
            <div className="summary-inbox-banner-text">
              <Timer className="ui-icon" aria-hidden="true" />
              <span>
                {pomodoro.activeSession
                  ? <>
                    <strong>Pomodoro ({getPhaseMeta(pomodoro.activeSession.phase).label}):</strong>{' '}
                    {pomodoro.isOvertime
                      ? 'tempo esgotado'
                      : `${formatCountdown(pomodoro.liveRemainingSeconds)} restantes`}
                    {activePomodoroTargetLabel ? ` · ${activePomodoroTargetLabel}` : ''}
                    {pomodoro.activeSession.planned_cycles && pomodoro.activeSession.block_cycle_number
                      ? ` (ciclo ${pomodoro.activeSession.block_cycle_number}/${pomodoro.activeSession.planned_cycles})`
                      : ''}
                  </>
                  : <>
                    <strong>Foco hoje:</strong>{' '}
                    {formatCycleCount(pomodoro.state.today.completed_focus_cycles)} ({formatFocusedMinutes(pomodoro.state.today.focused_minutes)})
                  </>}
              </span>
            </div>
            <button
              type="button"
              className="summary-link-button"
              onClick={pomodoro.openPanel}
            >
              Abrir Pomodoro <ArrowRight className="ui-icon" aria-hidden="true" />
            </button>
          </section>}

          {nextOrActiveBlock && <section className="summary-timeblock-banner" aria-label="Bloco de tempo de hoje">
            <div className="summary-inbox-banner-text">
              <Clock3 className="ui-icon" aria-hidden="true" />
              <span>
                <strong>{nextOrActiveBlock.kind === 'active' ? 'Bloco agora:' : 'Próximo bloco:'}</strong>{' '}
                {nextOrActiveBlock.block.display_title} ({minutesToTimeString(nextOrActiveBlock.block.start_minute)} – {minutesToTimeString(nextOrActiveBlock.block.end_minute)} · {formatDurationLabel(nextOrActiveBlock.block.duration_minutes)}
                {nextOrActiveBlock.block.planned_pomodoro_cycles > 0
                  ? ` · ${nextOrActiveBlock.block.completed_pomodoro_cycles || 0}/${nextOrActiveBlock.block.planned_pomodoro_cycles} ciclos`
                  : ''})
              </span>
            </div>
            <div className="summary-banner-actions">
              {pomodoro && <button
                type="button"
                className="summary-link-button is-accent"
                onClick={() => void pomodoro.startFocusForTimeBlock(nextOrActiveBlock.block)}
              >
                <Timer className="ui-icon" aria-hidden="true" /> Focar
              </button>}
              <button
                type="button"
                className="summary-link-button"
                onClick={() => (onOpenTimeBlocks ? onOpenTimeBlocks() : onNavigate?.('/quadro'))}
              >
                Agenda <ArrowRight className="ui-icon" aria-hidden="true" />
              </button>
            </div>
          </section>}

          {eisenhowerOverview.inboxCount > 0 && <section className="summary-inbox-banner" aria-label="Triagem na Matriz de Eisenhower">
            <div className="summary-inbox-banner-text">
              <Inbox className="ui-icon" aria-hidden="true" />
              <span>
                <strong>{eisenhowerOverview.inboxCount}</strong> {eisenhowerOverview.inboxCount === 1 ? 'item aguarda triagem' : 'itens aguardam triagem'} na Caixa de entrada da Matriz.
              </span>
            </div>
            <button
              type="button"
              className="summary-link-button"
              onClick={() => (onOpenMatrix ? onOpenMatrix() : onNavigate?.('/quadro'))}
            >
              Abrir Matriz <ArrowRight className="ui-icon" aria-hidden="true" />
            </button>
          </section>}

          {/* 2. Foco principal + até 2 alternativas */}
          <section className="summary-section" aria-labelledby="summary-focus-heading">
            <div className="summary-section-header">
              <h2 id="summary-focus-heading">Foco principal</h2>
              <span className="summary-section-note">Uma coisa importante de cada vez</span>
            </div>

            {actionFeedback && <p className="summary-feedback" role="status" aria-live="polite">{actionFeedback}</p>}

            {!primaryTask
              ? <div className="summary-empty-calm">
                <p>
                  {dayIsFree
                    ? 'Dia livre! Nenhuma tarefa atrasada, prevista para hoje ou em andamento.'
                    : 'Nenhuma prioridade imediata no momento.'}
                </p>
              </div>
              : <>
                <article
                  className={`summary-focus-card tone-${primary.tone}`}
                  style={{ '--focus-accent': primaryTask.is_reminder ? primaryTask.category?.color || '#4f46e5' : primaryProject?.project_color || '#4f46e5' }}
                >
                  <div className="summary-focus-reason-row">
                    <span className={`summary-reason-pill tone-${primary.tone}`}>{primary.reason}</span>
                    <QuadrantBadge
                      quadrant={getEffectiveQuadrant(primaryTask)}
                      promotedForToday={Boolean(primaryTask.promoted_for_today)}
                      autoPromoted={Boolean(primaryTask.auto_promoted_at)}
                    />
                    {primaryPriority && <span className="summary-focus-priority" style={{ '--priority-color': primaryPriority.color }}>
                      <Flame className="ui-icon" aria-hidden="true" /> Prioridade {primaryPriority.label.toLowerCase()}
                    </span>}
                  </div>
                  <h3 className="summary-focus-title">
                    {primaryPriority && <span
                      className="task-card-priority"
                      style={{ '--priority-color': primaryPriority.color }}
                      aria-hidden="true"
                    />}
                    <span>{primaryTask.title}</span>
                  </h3>
                  {primaryTask.description && <p className="summary-focus-description">{primaryTask.description}</p>}

                  <div className="summary-focus-meta">
                    {primaryOrigin && <span className="summary-meta-chip">
                      {primaryOrigin.isProject && <span className="summary-color-dot" style={{ background: primaryOrigin.project.project_color || '#6366f1' }} aria-hidden="true" />}
                      {primaryOrigin.label}
                    </span>}
                    {primaryTask.is_reminder && <CategoryBadge category={primaryTask.category} />}
                    {primaryDueLabel && <span className={`summary-meta-chip${primary.tone === 'danger' ? ' is-overdue' : ''}`}>
                      <Clock3 className="ui-icon" aria-hidden="true" /> {primaryDueLabel}
                    </span>}
                    {primaryTask.estimated_minutes > 0 && <span className="summary-meta-chip">
                      ~{formatEstimatedMinutes(primaryTask.estimated_minutes)}
                    </span>}
                    {primaryTask.focused_cycles > 0 && <span className="summary-meta-chip">
                      <Timer className="ui-icon" aria-hidden="true" /> {formatCycleCount(primaryTask.focused_cycles)} ({formatFocusedMinutes(primaryTask.focused_minutes)})
                    </span>}
                  </div>

                  <div className="summary-focus-actions">
                    <button
                      type="button"
                      className="summary-btn-primary"
                      disabled={actionBusyId === primaryTask.id}
                      onClick={() => void handleComplete(primaryTask)}
                    >
                      <Check className="ui-icon" aria-hidden="true" /> Concluir
                    </button>
                    {primaryCanStart && <button
                      type="button"
                      className="summary-btn-secondary"
                      disabled={actionBusyId === primaryTask.id}
                      onClick={() => void handleStart(primaryTask)}
                    >
                      <Play className="ui-icon" aria-hidden="true" /> Iniciar
                    </button>}
                    {pomodoro && <button
                      type="button"
                      className="summary-btn-secondary"
                      disabled={actionBusyId === primaryTask.id}
                      onClick={() => void pomodoro.startFocusForTask(primaryTask.id, primaryTask.title)}
                    >
                      <Timer className="ui-icon" aria-hidden="true" /> Focar
                    </button>}
                    <button
                      type="button"
                      className="summary-btn-secondary"
                      disabled={actionBusyId === primaryTask.id}
                      onClick={() => openTask(primaryTask.id)}
                    >
                      <ExternalLink className="ui-icon" aria-hidden="true" /> Abrir
                    </button>
                    <button
                      type="button"
                      className="summary-btn-ghost"
                      disabled={actionBusyId === primaryTask.id}
                      onClick={() => void handlePostpone(primaryTask)}
                    >
                      <CalendarClock className="ui-icon" aria-hidden="true" /> Adiar
                    </button>
                  </div>
                </article>

                {focusPlan.alternatives.length > 0 && <div className="summary-alternatives">
                  <span className="summary-alternatives-label">Alternativas</span>
                  <div className="summary-alternatives-list">
                    {focusPlan.alternatives.map((alt) => {
                      const altOrigin = getTaskOrigin(projects, alt.task)
                      return <div key={alt.task.id} className="summary-alternative-row">
                        <button
                          type="button"
                          className="summary-alternative-main"
                          onClick={() => openTask(alt.task.id)}
                        >
                          <span className={`summary-reason-dot tone-${alt.tone}`} aria-hidden="true" />
                          <span className="summary-alternative-text">
                            <strong>{alt.task.title}</strong>
                            <small>
                              {[
                                alt.shortReason,
                                altOrigin?.label,
                                alt.task.estimated_minutes > 0 ? formatEstimatedMinutes(alt.task.estimated_minutes) : null,
                              ].filter(Boolean).join(' · ')}
                            </small>
                          </span>
                        </button>
                        <button
                          type="button"
                          className="summary-alternative-done"
                          disabled={actionBusyId === alt.task.id}
                          aria-label={`Concluir ${alt.task.title}`}
                          onClick={() => void handleComplete(alt.task)}
                        >
                          <Check className="ui-icon" aria-hidden="true" />
                        </button>
                      </div>
                    })}
                  </div>
                </div>}
              </>}
          </section>

          {/* 3. Indicadores úteis (4 números acionáveis) */}
          <section className="summary-metrics-strip" aria-label="Indicadores do dia">
            <div className="summary-metric">
              <span className="summary-metric-label">Hoje</span>
              <strong className="summary-metric-value"><AnimatedCount value={dueTodayOpen} /></strong>
              <span className="summary-metric-sub">com prazo hoje</span>
            </div>
            <div className={`summary-metric${overdueCount > 0 ? ' is-danger' : ''}`}>
              <span className="summary-metric-label">Atrasadas</span>
              <strong className="summary-metric-value"><AnimatedCount value={overdueCount} /></strong>
              <span className="summary-metric-sub">{overdueCount > 0 ? 'vencidas' : 'em dia'}</span>
            </div>
            <div className="summary-metric">
              <span className="summary-metric-label">Em andamento</span>
              <strong className="summary-metric-value"><AnimatedCount value={inProgressCount} /></strong>
              <span className="summary-metric-sub">iniciadas</span>
            </div>
            <div className="summary-metric">
              <span className="summary-metric-label">Tempo restante</span>
              <strong className="summary-metric-value">{formatEstimatedMinutes(remainingMinutes)}</strong>
              <span className="summary-metric-sub">estimado hoje</span>
            </div>
          </section>

          {/* Bloco dedicado de tarefas atrasadas (separado de Hoje) */}
          {overdueTasks.length > 0 && <section className="summary-panel summary-overdue-panel" aria-labelledby="summary-overdue-heading">
            <div className="summary-section-header">
              <div>
                <h2 id="summary-overdue-heading" className="summary-overdue-title">
                  <TriangleAlert className="ui-icon" aria-hidden="true" /> Atrasadas ({overdueTasks.length})
                </h2>
                <p className="summary-panel-sub">Separadas das tarefas de hoje para você decidir se conclui ou remarca.</p>
              </div>
              <button
                type="button"
                className="summary-reschedule-button"
                disabled={reschedulingAll}
                onClick={() => void handleRescheduleAllOverdue()}
              >
                {reschedulingAll ? 'Remarcando…' : 'Trazer para hoje'}
              </button>
            </div>
            <div className="home-today-list">
              {overdueTasks.slice(0, 5).map((task, index) => <div key={task.id} className="task-card-layout stagger-item" style={getStaggerStyle(index)}>
                <TaskCard
                  task={task}
                  projects={projects}
                  compact
                  animateCompletedCheck={task.id === completedCheckTaskId}
                  overdueHighlight
                />
              </div>)}
            </div>
            {overdueTasks.length > 5 && <p className="summary-more-hint">
              +{overdueTasks.length - 5} atrasadas no Início ou Quadro.
            </p>}
          </section>}

          {/* 4. Ritmo da semana */}
          <section className="summary-panel" aria-labelledby="summary-rhythm-heading">
            <div className="summary-section-header">
              <div>
                <h2 id="summary-rhythm-heading">Ritmo da semana</h2>
                <p className="summary-panel-sub">
                  {rhythm.total_last_7_days} {rhythm.total_last_7_days === 1 ? 'tarefa concluída' : 'tarefas concluídas'} nos últimos 7 dias · {deltaLabel}
                </p>
              </div>
            </div>
            <div className="summary-bar-chart" role="list" aria-label="Conclusões por dia nos últimos 7 dias">
              {last7Days.map((day) => {
                const heightPercent = day.completed > 0 ? Math.max(14, Math.round((day.completed / maxDayCompleted) * 100)) : 5
                const isTodayBar = day.date === today
                return <div
                  key={day.date}
                  className={`summary-bar-column${isTodayBar ? ' is-today' : ''}`}
                  role="listitem"
                  aria-label={`${day.label}: ${day.completed} concluídas`}
                >
                  <span className="summary-bar-value">{day.completed}</span>
                  <div className="summary-bar-track">
                    <div className={`summary-bar-fill${day.completed === 0 ? ' is-zero' : ''}`} style={{ height: `${heightPercent}%` }} />
                  </div>
                  <span className="summary-bar-label">{day.label}</span>
                </div>
              })}
            </div>
            <div className="summary-rhythm-stats">
              <div className="summary-rhythm-stat">
                <span>Melhor dia</span>
                <strong>{rhythm.best_day ? `${rhythm.best_day.label} (${rhythm.best_day.completed})` : '—'}</strong>
              </div>
              <div className="summary-rhythm-stat">
                <span>Média diária</span>
                <strong>{rhythm.daily_average.toLocaleString('pt-BR')}/dia</strong>
              </div>
              <div className="summary-rhythm-stat">
                <span>Sequência atual</span>
                <strong>{rhythm.current_streak} {rhythm.current_streak === 1 ? 'dia' : 'dias'}</strong>
              </div>
              <div className="summary-rhythm-stat">
                <span>Semana anterior</span>
                <strong>{rhythm.previous_7_days_total}</strong>
              </div>
            </div>
            {(eisenhowerOverview.q1Open + eisenhowerOverview.q2Open > 0 || eisenhowerOverview.totalQ1Q2Last7 > 0) && <div className="summary-eisenhower-balance">
              <div className="summary-eisenhower-balance-header">
                <strong>Equilíbrio Q1 × Q2</strong>
                <span>
                  {eisenhowerOverview.totalQ1Q2Last7 > 0
                    ? `${eisenhowerOverview.completedQ2Last7} Q2 e ${eisenhowerOverview.completedQ1Last7} Q1 concluídas nos últimos 7 dias`
                    : `${eisenhowerOverview.q1Open} em Q1 e ${eisenhowerOverview.q2Open} em Q2 abertas agora`}
                </span>
              </div>
              {eisenhowerOverview.totalQ1Q2Last7 > 0 && <div className="summary-eisenhower-bar" aria-hidden="true">
                {eisenhowerOverview.completedQ2Last7 > 0 && <span
                  className="is-q2"
                  style={{ width: `${eisenhowerOverview.q2SharePercent}%` }}
                />}
                {eisenhowerOverview.completedQ1Last7 > 0 && <span
                  className="is-q1"
                  style={{ width: `${100 - eisenhowerOverview.q2SharePercent}%` }}
                />}
              </div>}
              <p className="summary-eisenhower-balance-hint">
                {eisenhowerOverview.q1Open} {eisenhowerOverview.q1Open === 1 ? 'item aberto em Q1' : 'itens abertos em Q1'} · {eisenhowerOverview.q2Open} em Q2 — avançar em Q2 evita urgências em Q1.
              </p>
            </div>}
          </section>

          {/* 4b. Tempo focado na semana (Pomodoro por projeto e por tarefa) */}
          <section className="summary-panel" aria-labelledby="summary-focus-time-heading">
            <div className="summary-section-header">
              <div>
                <h2 id="summary-focus-time-heading">Tempo focado na semana</h2>
                <p className="summary-panel-sub">
                  {weeklyFocus.completed_cycles > 0
                    ? `${formatFocusedMinutes(weeklyFocus.focused_minutes)} em ${formatCycleCount(weeklyFocus.completed_cycles)} nos últimos ${weeklyFocus.days} dias${weeklyFocus.today_completed_cycles > 0 ? ` · ${formatFocusedMinutes(weeklyFocus.today_focused_minutes)} hoje` : ''}`
                    : 'Vincule seus ciclos do Pomodoro a uma tarefa, projeto ou bloco de tempo para medir onde seu foco vai.'}
                </p>
              </div>
              {pomodoro && <button type="button" className="summary-link-button" onClick={pomodoro.openPanel}>
                <Timer className="ui-icon" aria-hidden="true" /> Abrir Pomodoro
              </button>}
            </div>

            {weeklyFocus.completed_cycles > 0 && <div className="summary-focus-analytics-grid">
              <div className="summary-focus-column">
                <h3 className="summary-detail-title">Por projeto (últimos {weeklyFocus.days} dias)</h3>
                <ul className="summary-category-list">
                  {weeklyFocus.by_project.map((item) => {
                    const sharePercent = Math.max(8, Math.round(((item.focused_seconds || 0) / maxProjectFocusSeconds) * 100))
                    const labelContent = <span className="summary-category-name">
                      <span className="summary-color-dot" style={{ background: item.color }} aria-hidden="true" />
                      <span>{item.title}</span>
                    </span>
                    return <li key={`${item.kind}-${item.project_id ?? item.title}`}>
                      <div className="summary-category-row">
                        {item.project_id
                          ? <button
                            type="button"
                            className="summary-focus-project-link"
                            onClick={() => onOpenProject?.(item.project_id)}
                          >
                            {labelContent}
                          </button>
                          : labelContent}
                        <span className="summary-focus-row-value">
                          <strong>{formatFocusedMinutes(item.focused_minutes)}</strong>
                          <small>{formatCycleCount(item.completed_cycles)}</small>
                          {item.kind === 'free' && <button
                            type="button"
                            className="summary-free-focus-delete-btn"
                            title="Apagar sessões de foco livre"
                            aria-label="Apagar sessões de foco livre"
                            onClick={() => setConfirmClearFreeFocus(true)}
                          >
                            <X className="ui-icon" aria-hidden="true" />
                          </button>}
                        </span>
                      </div>
                      <div className="summary-category-track" aria-hidden="true">
                        <span style={{ width: `${sharePercent}%`, background: item.color }} />
                      </div>
                    </li>
                  })}
                </ul>
              </div>

              <div className="summary-focus-column">
                <h3 className="summary-detail-title">Ciclos por tarefa</h3>
                {weeklyFocus.by_task.length === 0
                  ? <p className="summary-panel-sub">Os ciclos desta semana foram registrados diretamente em projetos ou em foco livre.</p>
                  : <ul className="summary-focus-task-list">
                    {weeklyFocus.by_task.map((item) => {
                      const hasEstimate = item.estimated_minutes > 0
                      const totalCycles = item.total_completed_cycles || item.completed_cycles
                      const totalMinutes = item.total_focused_minutes || item.focused_minutes
                      return <li key={`${item.task_id ?? item.title}`} className="summary-focus-task-item">
                        <div className="summary-focus-task-main">
                          {item.task_id
                            ? <button
                              type="button"
                              className="summary-focus-task-link"
                              onClick={() => openTask(item.task_id)}
                            >
                              {item.project_color && <span className="summary-color-dot" style={{ background: item.project_color }} aria-hidden="true" />}
                              <span>{item.title}</span>
                            </button>
                            : <span className="summary-focus-task-deleted">{item.title}</span>}
                          <small className="summary-focus-task-meta">
                            {[
                              item.project_title || (item.is_reminder ? 'Lembrete' : null),
                              hasEstimate ? `estimado: ${formatEstimatedMinutes(item.estimated_minutes)}` : null,
                              totalCycles > item.completed_cycles ? `total: ${formatCycleCount(totalCycles)} (${formatFocusedMinutes(totalMinutes)})` : null,
                            ].filter(Boolean).join(' · ')}
                          </small>
                        </div>
                        <span className="summary-focus-task-badge">
                          <strong>{formatCycleCount(item.completed_cycles)}</strong>
                          <small>{formatFocusedMinutes(item.focused_minutes)}</small>
                        </span>
                      </li>
                    })}
                  </ul>}
              </div>
            </div>}

            {summary?.calibration && summary.calibration.sample_size > 0 && <div className={`summary-calibration-card is-${summary.calibration.status}`}>
              <div className="summary-calibration-head">
                <strong>Precisão das estimativas</strong>
                {summary.calibration.ratio != null && <span className="summary-calibration-pill">
                  {summary.calibration.ratio.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}×
                </span>}
              </div>
              <p className="summary-calibration-text">
                {summary.calibration.status === 'insufficient_data'
                  ? `Falta pouco: você já comparou 1 tarefa (${formatFocusedMinutes(summary.calibration.total_actual_minutes)} reais vs. ${formatFocusedMinutes(summary.calibration.total_estimated_minutes)} estimados). Foque em mais 1 tarefa com estimativa para calibrar seu fator.`
                  : summary.calibration.status === 'underestimating'
                    ? `Com base em ${summary.calibration.sample_size} tarefas, você costuma levar ~${summary.calibration.ratio.toLocaleString('pt-BR')}× o tempo estimado (${formatFocusedMinutes(summary.calibration.total_actual_minutes)} reais vs. ${formatFocusedMinutes(summary.calibration.total_estimated_minutes)} estimados).`
                    : summary.calibration.status === 'overestimating'
                      ? `Com base em ${summary.calibration.sample_size} tarefas, você conclui mais rápido que o previsto (~${summary.calibration.ratio.toLocaleString('pt-BR')}× do estimado).`
                      : `Suas estimativas estão bem calibradas (~${summary.calibration.ratio.toLocaleString('pt-BR')}× em ${summary.calibration.sample_size} tarefas).`}
              </p>
            </div>}
          </section>

          <ConsistencyHeatmap heatmap={summary?.heatmap} />

          {/* 5. Projetos que precisam de atenção (máx. 3) */}
          {attentionProjects.length > 0 && <section className="summary-panel" aria-labelledby="summary-projects-heading">
            <div className="summary-section-header">
              <div>
                <h2 id="summary-projects-heading">Projetos que merecem atenção</h2>
                <p className="summary-panel-sub">Os projetos mais relevantes agora — separados dos lembretes.</p>
              </div>
              <button type="button" className="summary-link-button" onClick={() => onNavigate?.('/projetos')}>
                Ver todos <ArrowRight className="ui-icon" aria-hidden="true" />
              </button>
            </div>
            <div className="summary-projects-list">
              {attentionProjects.map((project) => <article
                key={project.id}
                className="summary-project-card"
                style={{ '--category-color': project.project_color }}
              >
                <div className="summary-project-top">
                  <span className={`summary-reason-pill tone-${project.attentionTone}`}>{project.attentionReason}</span>
                  <strong className="summary-project-percent">{project.progress_percent}%</strong>
                </div>
                <h3 className="summary-project-title">
                  <Folder className="ui-icon project-category-icon" aria-hidden="true" />
                  <span>{project.title}</span>
                </h3>
                <span
                  className="project-summary-card-progress-track"
                  role="progressbar"
                  aria-label={`Progresso de ${project.title}`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={project.progress_percent}
                >
                  <span className="project-summary-card-progress-fill" style={{ transform: `scaleX(${project.progress_percent / 100})` }} />
                </span>
                <div className="summary-project-meta">
                  <span>{project.completed_tasks}/{project.total_tasks} concluídas</span>
                  {project.in_progress_tasks > 0 && <span>{project.in_progress_tasks} em andamento</span>}
                  {project.overdue_tasks > 0 && <span className="is-overdue">{project.overdue_tasks} atrasada{project.overdue_tasks === 1 ? '' : 's'}</span>}
                  {project.focused_minutes_last_7_days > 0 && <span className="summary-project-focus-stat">
                    <Timer className="ui-icon" aria-hidden="true" /> {formatFocusedMinutes(project.focused_minutes_last_7_days)}/sem
                  </span>}
                </div>
                <div className="summary-project-actions">
                  <button
                    type="button"
                    className="summary-project-open-btn"
                    onClick={() => onOpenProject?.(project.id)}
                  >
                    Abrir projeto <ArrowRight className="ui-icon" aria-hidden="true" />
                  </button>
                  {pomodoro && <button
                    type="button"
                    className="summary-project-focus-btn"
                    aria-label={`Focar no projeto ${project.title}`}
                    onClick={() => void pomodoro.startFocusForProject(project.id, project.title)}
                  >
                    <Timer className="ui-icon" aria-hidden="true" /> Focar
                  </button>}
                </div>
              </article>)}
            </div>
          </section>}

          {/* 6. Estatísticas secundárias expansíveis ("Ver detalhes") */}
          <section className="summary-details-section">
            <button
              type="button"
              className="summary-details-toggle"
              aria-expanded={detailsOpen}
              aria-controls={detailsPanelId}
              onClick={() => setDetailsOpen((open) => !open)}
            >
              <span>Ver detalhes (status e categorias)</span>
              <ChevronDown className={`ui-icon disclosure-arrow${detailsOpen ? ' expanded' : ''}`} aria-hidden="true" />
            </button>
            <div id={detailsPanelId} className={`accordion-collapse${detailsOpen ? ' is-open' : ''}`} aria-hidden={!detailsOpen}>
              <div className="accordion-collapse-inner">
                <div className="summary-details-grid">
                  <div className="summary-panel">
                    <h3 className="summary-detail-title">Distribuição por status</h3>
                    <div className="summary-stacked-bar" aria-hidden="true">
                      {totalStatusTasks > 0
                        ? statusList.filter((item) => item.count > 0).map((item) => <span
                          key={item.status}
                          style={{
                            width: `${(item.count / totalStatusTasks) * 100}%`,
                            background: STATUS_COLORS[item.status] || '#64748b',
                          }}
                        />)
                        : <span className="summary-stacked-empty" />}
                    </div>
                    <div className="summary-status-legend">
                      {statusList.map((item) => <span key={item.status} className="summary-status-legend-item">
                        <span className="summary-color-dot" style={{ background: STATUS_COLORS[item.status] || '#64748b' }} aria-hidden="true" />
                        <span>{item.status}</span>
                        <strong>{item.count}</strong>
                      </span>)}
                    </div>
                  </div>

                  <div className="summary-panel">
                    <h3 className="summary-detail-title">Carga por categoria (lembretes abertos)</h3>
                    {categoryList.length === 0
                      ? <p className="summary-panel-sub">Nenhum lembrete aberto.</p>
                      : <ul className="summary-category-list">
                        {categoryList.map((cat) => <li key={cat.name}>
                          <div className="summary-category-row">
                            <span className="summary-category-name">
                              <span className="summary-color-dot" style={{ background: cat.color }} aria-hidden="true" />
                              {cat.name}
                            </span>
                            <strong>{cat.count}</strong>
                          </div>
                          <div className="summary-category-track" aria-hidden="true">
                            <span style={{ width: `${Math.round((cat.count / maxCategoryCount) * 100)}%`, background: cat.color }} />
                          </div>
                        </li>)}
                      </ul>}
                  </div>
                </div>
              </div>
            </div>
          </section>
        </>}
    </div>
    <DailyShutdownDialog
      open={shutdownOpen}
      onClose={() => setShutdownOpen(false)}
      onFinished={async () => {
        await onRefreshAll?.()
        await loadSummary()
      }}
      onOpenTimeBlocks={onOpenTimeBlocks}
    />
    <ConfirmDialog
      open={confirmClearFreeFocus}
      title="Apagar foco livre?"
      message="Tem certeza que deseja apagar todas as sessões de foco livre do Pomodoro? Elas serão removidas do histórico e das estatísticas do Resumo."
      confirmLabel="Apagar foco livre"
      cancelLabel="Cancelar"
      danger
      busy={clearingFreeFocus}
      onCancel={() => setConfirmClearFreeFocus(false)}
      onConfirm={async () => {
        if (clearingFreeFocus) return
        setClearingFreeFocus(true)
        setActionFeedback('')
        try {
          await api('/api/v1/pomodoro/free/sessions', { method: 'DELETE' })
          setConfirmClearFreeFocus(false)
          await pomodoro?.refresh?.()
          await loadSummary()
          setActionFeedback('Sessões de foco livre apagadas.')
        } catch (requestError) {
          setConfirmClearFreeFocus(false)
          setActionFeedback(requestError.message || 'Não foi possível apagar as sessões de foco livre.')
        } finally {
          setClearingFreeFocus(false)
        }
      }}
    />
  </main>
}
