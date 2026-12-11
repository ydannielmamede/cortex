import { useMemo, useState } from 'react'
import {
  ArrowUpRight,
  CalendarClock,
  Check,
  ChevronDown,
  ChevronUp,
  Clock3,
  Folder,
  LayoutDashboard,
  ListTodo,
  Pencil,
  Plus,
  Timer,
} from 'lucide-react'
import { PRIORITIES } from '../../components/TaskEditor/constants.js'
import {
  DAY_PERIODS,
  formatDurationLabel,
  resolveProjectContextForBlock,
  selectNowAndUpcoming,
} from './timeBlocks.js'
import { formatCycleCount, formatFocusedMinutes } from '../pomodoro/pomodoro.js'

function formatRemainingText(minutes) {
  if (!minutes || minutes <= 0) return 'encerrando'
  return `faltam ${formatDurationLabel(minutes)}`
}

function formatUntilText(minutes) {
  if (!minutes || minutes <= 0) return 'agora'
  return `em ${formatDurationLabel(minutes)}`
}

function InlineProjectTasksPanel({
  projectContext,
  busyTaskId,
  onToggleProjectTask,
  onFocusProjectTask,
  onOpenTask,
  onQuickAddProjectTask,
  onOpenProject,
}) {
  const [draftTitle, setDraftTitle] = useState('')
  const [adding, setAdding] = useState(false)
  const [addError, setAddError] = useState('')

  const scopeLabel = projectContext.directoryName
    ? `${projectContext.projectTitle} · ${projectContext.directoryName}`
    : projectContext.projectTitle

  async function handleQuickAdd(event) {
    event.preventDefault()
    const clean = draftTitle.trim()
    if (!clean || adding) return
    setAdding(true)
    setAddError('')
    try {
      await onQuickAddProjectTask?.({
        projectId: projectContext.projectId,
        directoryId: projectContext.directoryId,
        title: clean,
      })
      setDraftTitle('')
    } catch (requestError) {
      setAddError(requestError.message || 'Não foi possível criar a tarefa.')
    } finally {
      setAdding(false)
    }
  }

  return <div className="routine-project-drawer">
    {projectContext.openTasks.length === 0 ? <p className="routine-drawer-empty">
      Nenhuma tarefa aberta em <strong>{scopeLabel}</strong>. Adicione uma abaixo para puxar neste horário.
    </p> : <ul className="routine-drawer-list">
      {projectContext.openTasks.map((task) => {
        const priority = PRIORITIES.find((item) => item.value === task.priority)
        const isBusy = busyTaskId === `proj-task-${task.id}`
        return <li key={task.id} className="routine-drawer-task">
          <button
            type="button"
            className="today-task-complete routine-drawer-check"
            aria-label={`Concluir ${task.title}`}
            disabled={isBusy}
            onClick={() => onToggleProjectTask?.(task)}
          >
            <span><Check className="ui-icon" aria-hidden="true" /></span>
          </button>
          <button
            type="button"
            className="routine-drawer-task-main"
            onClick={() => onOpenTask?.(task.id)}
          >
            {priority && <span className="task-card-priority" style={{ '--priority-color': priority.color }} aria-hidden="true" />}
            <span className="routine-drawer-task-title">{task.title}</span>
            {task.status === 'Em andamento' && <span className="routine-drawer-status-pill">Em andamento</span>}
          </button>
          {onFocusProjectTask && <button
            type="button"
            className="routine-drawer-focus-btn"
            aria-label={`Focar na tarefa ${task.title}`}
            title="Iniciar Pomodoro nesta tarefa"
            disabled={isBusy}
            onClick={() => onFocusProjectTask(task)}
          >
            <Timer className="ui-icon" aria-hidden="true" />
          </button>}
        </li>
      })}
    </ul>}

    <form className="routine-drawer-add" onSubmit={(event) => void handleQuickAdd(event)}>
      <input
        type="text"
        maxLength={200}
        placeholder={`Nova tarefa em ${scopeLabel}…`}
        value={draftTitle}
        disabled={adding}
        onChange={(event) => {
          setDraftTitle(event.target.value)
          if (addError) setAddError('')
        }}
      />
      <button type="submit" className="routine-drawer-add-btn" disabled={adding || !draftTitle.trim()}>
        <Plus className="ui-icon" aria-hidden="true" />
        <span>{adding ? 'Salvando…' : 'Adicionar'}</span>
      </button>
      <button
        type="button"
        className="routine-drawer-open-btn"
        onClick={() => onOpenProject?.(projectContext.projectId)}
        title={`Abrir página do projeto ${projectContext.projectTitle}`}
      >
        <span>Projeto</span>
        <ArrowUpRight className="ui-icon" aria-hidden="true" />
      </button>
    </form>
    {addError && <p className="routine-drawer-error" role="alert">{addError}</p>}
  </div>
}

export function RoutineAgendaList({
  agendaItems = [],
  projects = [],
  isToday = false,
  isFilteredByProject = false,
  loading = false,
  busyKey = null,
  focusedBlockId = null,
  onToggleBlockComplete,
  onToggleReminderComplete,
  onToggleProjectTask,
  onQuickAddProjectTask,
  onFocusBlock,
  onFocusProjectTask,
  onEditBlock,
  onOpenReminder,
  onOpenProject,
  onOpenProjectBoard,
}) {
  const [showPastOverride, setShowPastOverride] = useState(null)
  const [expandedKeys, setExpandedKeys] = useState(() => new Set())

  const snapshot = useMemo(() => selectNowAndUpcoming(agendaItems, { limit: 2 }), [agendaItems])
  const pastItems = useMemo(
    () => agendaItems.filter((item) => item.temporalState === 'past'),
    [agendaItems],
  )
  const hasCurrentOrUpcoming = useMemo(
    () => agendaItems.some((item) => item.temporalState !== 'past'),
    [agendaItems],
  )

  const hidingPast = isToday && !isFilteredByProject && pastItems.length > 0 && hasCurrentOrUpcoming
    ? (showPastOverride === null ? true : !showPastOverride)
    : false

  const visibleItems = useMemo(
    () => (hidingPast ? agendaItems.filter((item) => item.temporalState !== 'past') : agendaItems),
    [agendaItems, hidingPast],
  )

  const groupedByPeriod = useMemo(() => {
    return DAY_PERIODS
      .map((period) => ({
        ...period,
        items: visibleItems.filter((item) => item.period === period.id),
      }))
      .filter((group) => group.items.length > 0)
  }, [visibleItems])

  function toggleExpanded(key) {
    setExpandedKeys((current) => {
      const next = new Set(current)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  if (loading) {
    return <div className="routine-agenda-empty" aria-busy="true">Carregando rotina do dia…</div>
  }

  if (agendaItems.length === 0) {
    return <div className="routine-agenda-empty">
      <Clock3 className="ui-icon" aria-hidden="true" />
      <p>{isFilteredByProject ? 'Nenhum bloco deste projeto agendado para este dia.' : 'Nenhuma atividade agendada para este dia.'}</p>
      <span>
        {isFilteredByProject
          ? 'Clique em "Tudo" acima ou crie um Novo bloco vinculado a este projeto.'
          : <>Clique em <strong>Novo bloco</strong> ou abra <strong>Rotina</strong> para configurar seus horários.</>}
      </span>
    </div>
  }

  const progressPercent = snapshot.totalCount > 0
    ? Math.round((snapshot.completedCount / snapshot.totalCount) * 100)
    : 0
  const currentProjectContext = snapshot.current?.kind === 'block'
    ? resolveProjectContextForBlock(snapshot.current.block, projects)
    : null
  const nowDrawerKey = snapshot.current ? `now:${snapshot.current.key}` : null
  const isNowExpanded = nowDrawerKey ? expandedKeys.has(nowDrawerKey) : false

  return <div className="routine-agenda">
    {isToday && <section className="routine-now-card" aria-label="Atividade atual da rotina">
      <div className="routine-now-main">
        {snapshot.current ? <>
          <div className="routine-now-eyebrow">
            <span className="routine-live-dot" aria-hidden="true" />
            <span>Agora</span>
            <span className="routine-now-time">{snapshot.current.timeLabel}</span>
            {snapshot.current.kind === 'block' && <span className="routine-now-remaining">
              · {formatRemainingText(snapshot.current.remainingMinutes)}
            </span>}
          </div>
          <h3 className="routine-now-title">{snapshot.current.title}</h3>
          {snapshot.current.notes && <p className="routine-now-notes">{snapshot.current.notes}</p>}
          {currentProjectContext && <div className="routine-project-link-bar">
            <button
              type="button"
              className="routine-project-pill"
              style={{ '--project-pill-color': currentProjectContext.projectColor }}
              onClick={() => onOpenProject?.(currentProjectContext.projectId)}
            >
              <Folder className="ui-icon" aria-hidden="true" />
              <span>
                {currentProjectContext.projectTitle}
                {currentProjectContext.directoryName ? ` · ${currentProjectContext.directoryName}` : ''}
              </span>
              <ArrowUpRight className="ui-icon" aria-hidden="true" />
            </button>
            {onOpenProjectBoard && <button
              type="button"
              className="routine-kanban-btn"
              onClick={() => onOpenProjectBoard(currentProjectContext.projectId)}
            >
              <LayoutDashboard className="ui-icon" aria-hidden="true" />
              <span>Ver tarefas no Kanban</span>
            </button>}
            {currentProjectContext.nextTask ? <button
              type="button"
              className="routine-next-task-btn"
              onClick={() => onOpenReminder?.(currentProjectContext.nextTask.id)}
            >
              <span>Próxima: <strong>{currentProjectContext.nextTask.title}</strong></span>
              {currentProjectContext.openCount > 1 && <span className="routine-open-more">+{currentProjectContext.openCount - 1}</span>}
            </button> : <span className="routine-next-task-empty">Sem tarefas abertas</span>}
            <button
              type="button"
              className={`routine-drawer-toggle-btn${isNowExpanded ? ' is-open' : ''}`}
              aria-expanded={isNowExpanded}
              onClick={() => nowDrawerKey && toggleExpanded(nowDrawerKey)}
            >
              {currentProjectContext.openCount > 0
                ? <><ListTodo className="ui-icon" aria-hidden="true" /><span>{isNowExpanded ? 'Ocultar' : `Tarefas (${currentProjectContext.openCount})`}</span></>
                : <><Plus className="ui-icon" aria-hidden="true" /><span>{isNowExpanded ? 'Fechar' : 'Nova tarefa'}</span></>}
            </button>
          </div>}
          {snapshot.current.kind === 'block' && <div className="routine-now-progress" aria-hidden="true">
            <span style={{ width: `${snapshot.current.progressPercent}%`, background: snapshot.current.color }} />
          </div>}
        </> : snapshot.upcoming.length > 0 ? <>
          <div className="routine-now-eyebrow">
            <Clock3 className="ui-icon" aria-hidden="true" />
            <span>Próxima atividade</span>
            <span className="routine-now-remaining">· {formatUntilText(snapshot.upcoming[0].minutesUntilStart)}</span>
          </div>
          <h3 className="routine-now-title">{snapshot.upcoming[0].timeLabel} · {snapshot.upcoming[0].title}</h3>
        </> : <>
          <div className="routine-now-eyebrow">
            <Check className="ui-icon" aria-hidden="true" />
            <span>Rotina do dia encerrada</span>
          </div>
          <h3 className="routine-now-title">Todas as faixas de horário de hoje já passaram</h3>
        </>}
      </div>

      <div className="routine-now-side">
        {snapshot.totalCount > 0 && <div className="routine-day-progress">
          <div className="routine-day-progress-text">
            <strong>{snapshot.completedCount}/{snapshot.totalCount}</strong>
            <span>blocos feitos hoje</span>
          </div>
          <div className="routine-day-progress-bar" aria-hidden="true">
            <span style={{ width: `${progressPercent}%` }} />
          </div>
        </div>}

        <div className="routine-now-actions">
          {snapshot.current?.kind === 'block' && <>
            <button
              type="button"
              className={`routine-now-check-btn${snapshot.current.completed ? ' is-done' : ''}`}
              disabled={busyKey === snapshot.current.key}
              onClick={() => onToggleBlockComplete?.(snapshot.current.block)}
            >
              <Check className="ui-icon" aria-hidden="true" />
              <span>{snapshot.current.completed ? 'Feito' : 'Marcar feito'}</span>
            </button>
            {onFocusBlock && <button
              type="button"
              className="routine-now-focus-btn"
              disabled={busyKey === snapshot.current.key}
              onClick={() => onFocusBlock(snapshot.current.block)}
            >
              <Timer className="ui-icon" aria-hidden="true" />
              <span>{focusedBlockId === snapshot.current.id ? 'Focando' : 'Focar'}</span>
            </button>}
          </>}
        </div>
      </div>

      {currentProjectContext && isNowExpanded && <div className="routine-now-drawer-wrap">
        <InlineProjectTasksPanel
          projectContext={currentProjectContext}
          busyTaskId={busyKey}
          onToggleProjectTask={onToggleProjectTask}
          onFocusProjectTask={onFocusProjectTask}
          onOpenTask={onOpenReminder}
          onQuickAddProjectTask={onQuickAddProjectTask}
          onOpenProject={onOpenProject}
        />
      </div>}
    </section>}

    {isToday && !isFilteredByProject && pastItems.length > 0 && hasCurrentOrUpcoming && <div className="routine-past-bar">
      <button
        type="button"
        className="routine-past-toggle"
        onClick={() => setShowPastOverride((current) => (current === null ? true : !current))}
      >
        {hidingPast
          ? <><ChevronDown className="ui-icon" aria-hidden="true" /> Mostrar {pastItems.length} {pastItems.length === 1 ? 'atividade anterior' : 'atividades anteriores'}</>
          : <><ChevronUp className="ui-icon" aria-hidden="true" /> Ocultar {pastItems.length} {pastItems.length === 1 ? 'atividade anterior' : 'atividades anteriores'}</>}
      </button>
      <span className="routine-past-summary">
        {pastItems.filter((item) => item.completed).length}/{pastItems.length} concluídas antes de agora
      </span>
    </div>}

    <div className="routine-periods">
      {groupedByPeriod.map((group) => <section key={group.id} className="routine-period-group" aria-label={`Turno da ${group.label}`}>
        <header className="routine-period-header">
          <h3>{group.label}</h3>
          <span>{group.rangeLabel}</span>
        </header>
        <div className="routine-period-list">
          {group.items.map((item) => {
            const isActive = item.temporalState === 'active'
            const isPast = item.temporalState === 'past'
            const isBusy = busyKey === item.key
            const isFocused = item.kind === 'block' && Number(focusedBlockId) === Number(item.id)
            const projectContext = item.kind === 'block'
              ? resolveProjectContextForBlock(item.block, projects)
              : null
            const isExpanded = expandedKeys.has(item.key)

            return <article
              key={item.key}
              className={`routine-agenda-row is-${item.kind}${isActive ? ' is-active' : ''}${isPast ? ' is-past' : ''}${item.completed ? ' is-completed' : ''}${isExpanded ? ' is-expanded' : ''}`}
              style={{ '--item-accent': item.color }}
            >
              <button
                type="button"
                className={`today-task-complete routine-row-check${item.completed ? ' completed' : ''}`}
                aria-label={`${item.completed ? 'Reabrir' : 'Concluir'} ${item.title}`}
                aria-pressed={item.completed}
                disabled={isBusy}
                onClick={() => {
                  if (item.kind === 'block') {
                    onToggleBlockComplete?.(item.block)
                  } else {
                    onToggleReminderComplete?.(item)
                  }
                }}
              >
                <span><Check className="ui-icon" aria-hidden="true" /></span>
              </button>

              <div className="routine-row-time">
                <strong>{item.timeLabel}</strong>
                <span>
                  {item.kind === 'block'
                    ? formatDurationLabel(item.durationMinutes)
                    : 'Marco'}
                </span>
              </div>

              <div className="routine-row-body">
                <div className="routine-row-title-line">
                  {item.kind === 'reminder' && <CalendarClock className="ui-icon routine-row-pin-icon" aria-hidden="true" />}
                  <span className="routine-row-title">{item.title}</span>
                  {isActive && <span className="routine-active-pill">Agora</span>}
                  {item.kind === 'block' && item.block.completed_pomodoro_cycles > 0 && <span className="tb-cycles-pill is-done">
                    <Timer className="ui-icon" aria-hidden="true" />
                    {`${item.block.completed_pomodoro_cycles}/${item.block.planned_pomodoro_cycles} ciclos${item.block.focused_minutes > 0 ? ` · ${formatFocusedMinutes(item.block.focused_minutes)}` : ''}`}
                  </span>}
                  {item.kind === 'block' && item.block.completed_pomodoro_cycles === 0 && isActive && item.block.planned_pomodoro_cycles > 0 && <span className="tb-cycles-pill">
                    <Timer className="ui-icon" aria-hidden="true" />
                    {formatCycleCount(item.block.planned_pomodoro_cycles)}
                  </span>}
                </div>
                {item.notes && <p className="routine-row-notes">{item.notes}</p>}
                {projectContext && <div className="routine-project-link-bar">
                  <button
                    type="button"
                    className="routine-project-pill"
                    style={{ '--project-pill-color': projectContext.projectColor }}
                    onClick={() => onOpenProject?.(projectContext.projectId)}
                  >
                    <Folder className="ui-icon" aria-hidden="true" />
                    <span>
                      {projectContext.projectTitle}
                      {projectContext.directoryName ? ` · ${projectContext.directoryName}` : ''}
                    </span>
                    <ArrowUpRight className="ui-icon" aria-hidden="true" />
                  </button>
                  {onOpenProjectBoard && <button
                    type="button"
                    className="routine-kanban-btn"
                    onClick={() => onOpenProjectBoard(projectContext.projectId)}
                  >
                    <LayoutDashboard className="ui-icon" aria-hidden="true" />
                    <span>Ver tarefas no Kanban</span>
                  </button>}
                  {projectContext.nextTask ? <button
                    type="button"
                    className="routine-next-task-btn"
                    onClick={() => onOpenReminder?.(projectContext.nextTask.id)}
                  >
                    <span>Próxima: <strong>{projectContext.nextTask.title}</strong></span>
                    {projectContext.openCount > 1 && <span className="routine-open-more">+{projectContext.openCount - 1}</span>}
                  </button> : <span className="routine-next-task-empty">Sem tarefas abertas</span>}
                  <button
                    type="button"
                    className={`routine-drawer-toggle-btn${isExpanded ? ' is-open' : ''}`}
                    aria-expanded={isExpanded}
                    onClick={() => toggleExpanded(item.key)}
                  >
                    {projectContext.openCount > 0
                      ? <><ListTodo className="ui-icon" aria-hidden="true" /><span>{isExpanded ? 'Ocultar' : `Tarefas (${projectContext.openCount})`}</span></>
                      : <><Plus className="ui-icon" aria-hidden="true" /><span>{isExpanded ? 'Fechar' : 'Nova tarefa'}</span></>}
                  </button>
                </div>}
              </div>

              <div className="routine-row-actions">
                {item.kind === 'block' && onFocusBlock && <button
                  type="button"
                  className={`tb-block-focus-btn${isFocused ? ' is-active' : ''}`}
                  disabled={isBusy}
                  onClick={() => onFocusBlock(item.block)}
                >
                  <Timer className="ui-icon" aria-hidden="true" />
                  <span>{isFocused ? 'Focando' : 'Focar'}</span>
                </button>}
                <button
                  type="button"
                  className="tb-block-icon-btn"
                  aria-label={`Editar ${item.title}`}
                  title="Editar"
                  disabled={isBusy}
                  onClick={() => {
                    if (item.kind === 'block') {
                      onEditBlock?.(item.block)
                    } else {
                      onOpenReminder?.(item.id)
                    }
                  }}
                >
                  <Pencil className="ui-icon" aria-hidden="true" />
                </button>
              </div>

              {projectContext && isExpanded && <div className="routine-row-drawer-wrap">
                <InlineProjectTasksPanel
                  projectContext={projectContext}
                  busyTaskId={busyKey}
                  onToggleProjectTask={onToggleProjectTask}
                  onFocusProjectTask={onFocusProjectTask}
                  onOpenTask={onOpenReminder}
                  onQuickAddProjectTask={onQuickAddProjectTask}
                  onOpenProject={onOpenProject}
                />
              </div>}
            </article>
          })}
        </div>
      </section>)}
    </div>
  </div>
}
