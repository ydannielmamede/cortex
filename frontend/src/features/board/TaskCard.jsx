import { useEffect, useRef, useState } from 'react'
import { useDraggable } from '@dnd-kit/core'
import { Check, Timer } from 'lucide-react'
import { useTaskEditor } from '../../components/TaskEditor/TaskEditorProvider.jsx'
import { PRIORITIES } from '../../components/TaskEditor/constants.js'
import { CategoryBadge } from '../../components/ui/CategoryBadge.jsx'
import { QuadrantBadge } from '../../components/ui/QuadrantBadge.jsx'
import { TaskOriginBadge } from '../../components/ui/TaskOriginBadge.jsx'
import { isTaskOverdue } from '../../deadlineActions.js'
import { useTaskActions } from '../../hooks/useTaskActions.js'
import { usePrefersReducedMotion } from '../../motion.js'
import { formatProjectTaskDueDate } from '../../utils/dates.js'
import { getTaskOrigin } from '../../utils/projects.js'
import { formatCycleCount, formatFocusedMinutes } from '../pomodoro/pomodoro.js'
import { useOptionalPomodoro } from '../pomodoro/PomodoroProvider.jsx'
import { getEffectiveQuadrant } from './eisenhower.js'

function TaskCardContent({
  task,
  projects = [],
  compact = false,
  matrix = false,
  hideOriginBadge = false,
  compactCompleted = false,
  disableDrag = false,
  showQuadrant = false,
  animateCompletedCheck = false,
  overdueHighlight = false,
  dragProps = null,
}) {
  const [error, setError] = useState('')
  const [completionPending, setCompletionPending] = useState(false)
  const { openTask } = useTaskEditor()
  const { completeTask } = useTaskActions()
  const pomodoro = useOptionalPomodoro()
  const shouldReduceMotion = usePrefersReducedMotion()
  const wasCompleted = useRef(task.status === 'Concluído')
  const justCompleted = task.status === 'Concluído' && (!wasCompleted.current || animateCompletedCheck)

  const {
    attributes = {},
    listeners = {},
    setNodeRef = null,
    isDragging = false,
  } = dragProps || {}
  const { onMouseDown, onTouchStart, onKeyDown: onDragKeyDown, ...otherDragListeners } = listeners

  const dueDate = task.due_at?.slice(0, 10)
  const overdue = isTaskOverdue(task)
  const isOverdueCard = Boolean(overdue || overdueHighlight)
  const effectiveQuadrant = getEffectiveQuadrant(task)
  const isQ1Highlight = task.status !== 'Concluído' && effectiveQuadrant === 'Q1'
  const isPromotedToQ1 = Boolean(
    effectiveQuadrant === 'Q1' && (task.auto_promoted_at || task.promoted_for_today),
  )
  const promotedLabel = task.auto_promoted_at ? 'Q2 → Q1' : 'Q2 → Q1 hoje'
  const promotedTitle = task.auto_promoted_at
    ? 'Promovida automaticamente de Q2 para Q1 pelo prazo'
    : 'Recorrente de Q2 promovida para Q1 hoje'
  const origin = getTaskOrigin(projects, task)
  const project = origin?.project || null
  const taskPriority = PRIORITIES.find((priority) => priority.value === task.priority)
  const completedSubtasks = (task.subtasks || []).filter((subtask) => subtask.completed).length
  const taskDueLabel = dueDate
    ? `${formatProjectTaskDueDate(dueDate, task.due_at.slice(11, 16))}${overdue ? ' · atrasada' : ''}`
    : null
  const isActivelyFocused = Boolean(
    pomodoro?.activeSession
    && Number(pomodoro.activeSession.task_id) === Number(task.id),
  )
  const canFocusTask = Boolean(pomodoro && !task.is_project && task.status !== 'Concluído')
  const focusCountLabel = task.focused_cycles > 0
    ? `${formatCycleCount(task.focused_cycles)}${task.focused_minutes > 0 ? ` · ${formatFocusedMinutes(task.focused_minutes)}` : ''}`
    : ''
  const focusCyclesShort = task.focused_cycles > 0 ? formatCycleCount(task.focused_cycles) : ''
  const showOriginBadge = Boolean(!hideOriginBadge && origin && !(task.is_reminder && task.category))
  const hasHeadContext = Boolean((task.is_reminder && task.category) || showOriginBadge)
  const hasQuadrantPill = Boolean(isPromotedToQ1 || (showQuadrant && effectiveQuadrant))
  const hasLeftBadges = Boolean(
    hasQuadrantPill
    || taskDueLabel
    || task.subtasks?.length > 0
    || task.auto_rescheduled_at,
  )
  const hasFocusGroup = Boolean(focusCountLabel || canFocusTask)

  function handleFocusClick(event) {
    event.stopPropagation()
    void pomodoro?.startFocusForTask(task.id, task.title)
  }

  useEffect(() => {
    wasCompleted.current = task.status === 'Concluído'
  }, [task.status])

  async function toggleTodayCompletion(event) {
    event.stopPropagation()
    if (completionPending) return
    setCompletionPending(true)
    try {
      await completeTask(task.id, task.status !== 'Concluído')
      setError('')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setCompletionPending(false)
    }
  }

  return <article
    ref={setNodeRef || undefined}
    {...otherDragListeners}
    {...attributes}
    aria-disabled={disableDrag || !dragProps ? undefined : attributes['aria-disabled']}
    onMouseDown={(event) => {
      if (!event.target.closest('button, input, select, textarea, a, [contenteditable="true"]')) onMouseDown?.(event)
    }}
    onTouchStart={(event) => {
      if (!event.target.closest('button, input, select, textarea, a, [contenteditable="true"]')) onTouchStart?.(event)
    }}
    style={{ '--category-color': task.is_reminder ? task.category?.color || '#64748b' : project?.project_color || '#64748b' }}
    className={`task-card${compact ? ' home-today-task' : ''}${!compact && !compactCompleted ? ' is-board-card' : ''}${matrix ? ' is-matrix' : ''}${compact && task.status === 'Concluído' ? ' completed' : ''}${compactCompleted ? ' completed-compact' : ''}${compact && isOverdueCard ? ' overdue' : ''}${!compactCompleted && isOverdueCard ? ' is-overdue' : ''}${!compactCompleted && !compact && !matrix && isQ1Highlight ? ' is-q1' : ''}${isDragging ? ' is-dragging' : ''}`}
    role="button"
    tabIndex={0}
    aria-haspopup="dialog"
    aria-label={`Abrir detalhes da tarefa: ${task.title}`}
    onClick={(event) => {
      event.currentTarget.focus()
      setError('')
      openTask(task.id)
    }}
    onKeyDown={(event) => {
      if (event.target === event.currentTarget) onDragKeyDown?.(event)
      if (event.defaultPrevented) return
      if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) {
        event.preventDefault()
        setError('')
        openTask(task.id)
      }
    }}
  >
    {compactCompleted
      ? <>
        <button
          type="button"
          className="today-task-complete completed"
          aria-label={`Reabrir ${task.title}`}
          aria-pressed="true"
          onClick={toggleTodayCompletion}
          disabled={completionPending}
        ><span><Check className="ui-icon" aria-hidden="true" /></span></button>
        <h3>
          {taskPriority && <span
            className="task-card-priority"
            style={{ '--priority-color': taskPriority.color }}
            role="img"
            aria-label={`Prioridade ${taskPriority.label}`}
            title={`Prioridade ${taskPriority.label}`}
          />}
          <span className="task-card-title-text">{task.title}</span>
        </h3>
        <span className="completed-task-badges">
          {showQuadrant && <QuadrantBadge quadrant={effectiveQuadrant} className="completed-task-quadrant" />}
          {!hideOriginBadge && <TaskOriginBadge origin={origin} className="completed-task-project" />}
        </span>
      </>
      : compact
        ? <>
          <button
            type="button"
            className={task.status === 'Concluído' ? 'today-task-complete completed' : 'today-task-complete'}
            aria-label={`${task.status === 'Concluído' ? 'Reabrir' : 'Concluir'} ${task.title}`}
            aria-pressed={task.status === 'Concluído'}
            onClick={toggleTodayCompletion}
            disabled={completionPending}
          ><span
            key={task.status === 'Concluído' ? 'completed' : 'pending'}
            className={justCompleted && !shouldReduceMotion ? 'check-pop-animate' : undefined}
          ><Check className="ui-icon" aria-hidden="true" /></span></button>
          <h3>
            {taskPriority && <span
              className="task-card-priority"
              style={{ '--priority-color': taskPriority.color }}
              role="img"
              aria-label={`Prioridade ${taskPriority.label}`}
              title={`Prioridade ${taskPriority.label}`}
            />}
            <span className="task-card-title-text">
              {task.title}{task.status === 'Concluído' && <span
                key="completed-check"
                className={`task-card-completed-check${justCompleted && !shouldReduceMotion ? ' check-pop-animate' : ''}`}
                aria-hidden="true"
              ><Check className="ui-icon" /></span>}
            </span>
          </h3>
          <div className="task-card-meta home-today-meta">
            {taskDueLabel && <span className={`task-card-deadline${overdue ? ' overdue' : ''}`}>{taskDueLabel}</span>}
            {task.is_reminder && <CategoryBadge category={task.category} />}
            <TaskOriginBadge origin={origin} />
            {focusCountLabel && <span className="task-card-focus-stat" title={`Tempo focado: ${focusCountLabel}`}>
              <Timer className="ui-icon" aria-hidden="true" /> {focusCountLabel}
            </span>}
            {canFocusTask && <button
              type="button"
              className={`task-card-focus-btn${isActivelyFocused ? ' is-active' : ''}`}
              aria-label={isActivelyFocused ? `Em foco: ${task.title}` : `Focar em ${task.title}`}
              title={isActivelyFocused ? 'Sessão Pomodoro ativa nesta tarefa' : 'Abrir Pomodoro nesta tarefa'}
              onPointerDown={(event) => event.stopPropagation()}
              onClick={handleFocusClick}
            >
              <Timer className="ui-icon" aria-hidden="true" />
              <span>{isActivelyFocused ? 'Focando' : 'Focar'}</span>
            </button>}
          </div>
          {task.auto_rescheduled_at && <p className="rescheduled-badge">Remanejada automaticamente</p>}
        </>
        : <>
          <div className="task-card-matrix-head">
            <h3>
              {taskPriority && <span
                className="task-card-priority"
                style={{ '--priority-color': taskPriority.color }}
                role="img"
                aria-label={`Prioridade ${taskPriority.label}`}
                title={`Prioridade ${taskPriority.label}`}
              />}
              <span className="task-card-title-text" title={task.title}>{task.title}</span>
            </h3>
            {hasHeadContext && <span className="task-card-head-context">
              {task.is_reminder && task.category
                ? <CategoryBadge category={task.category} />
                : showOriginBadge && <TaskOriginBadge origin={origin} />}
            </span>}
          </div>
          {(hasLeftBadges || hasFocusGroup) && <div className="task-card-meta is-matrix-meta">
            {hasLeftBadges && <div className="task-card-badges">
              {hasQuadrantPill && taskDueLabel
                ? <span className={`task-card-schedule-pill${overdue ? ' is-overdue' : ''}`}>
                  {isPromotedToQ1
                    ? <span className="task-card-schedule-quadrant is-promoted" title={promotedTitle}>{promotedLabel}</span>
                    : <QuadrantBadge quadrant={effectiveQuadrant} className="task-card-schedule-quadrant" />}
                  <span className={`task-card-schedule-date${overdue ? ' overdue' : ''}`} title={taskDueLabel}>
                    {taskDueLabel}
                  </span>
                </span>
                : <>
                  {showQuadrant && !isPromotedToQ1 && <QuadrantBadge quadrant={effectiveQuadrant} />}
                  {isPromotedToQ1 && <span
                    className={`task-card-matrix-chip is-promoted${showQuadrant ? ' is-quadrant-slot' : ''}`}
                    title={promotedTitle}
                  >
                    {promotedLabel}
                  </span>}
                  {taskDueLabel && <span className={`task-card-schedule-pill is-date-only${overdue ? ' is-overdue' : ''}`}>
                    <span className={`task-card-schedule-date${overdue ? ' overdue' : ''}`} title={taskDueLabel}>
                      {taskDueLabel}
                    </span>
                  </span>}
                </>}
              {task.subtasks?.length > 0 && <span className="task-card-checklist" aria-label={`${completedSubtasks} de ${task.subtasks.length} itens da checklist concluídos`}>
                {completedSubtasks}/{task.subtasks.length}
              </span>}
              {task.auto_rescheduled_at && <span className="task-card-matrix-chip" title="Remanejada automaticamente">
                Remanejada
              </span>}
            </div>}
            {hasFocusGroup && <div className="task-card-focus-group">
              {focusCountLabel && <span className="task-card-focus-stat" title={`Tempo focado: ${focusCountLabel}`}>
                <Timer className="ui-icon" aria-hidden="true" /> {focusCyclesShort}
              </span>}
              {canFocusTask && <button
                type="button"
                className={`task-card-focus-btn${isActivelyFocused ? ' is-active' : ''}`}
                aria-label={isActivelyFocused ? `Em foco: ${task.title}` : `Focar em ${task.title}`}
                title={isActivelyFocused ? 'Sessão Pomodoro ativa nesta tarefa' : 'Abrir Pomodoro nesta tarefa'}
                onPointerDown={(event) => event.stopPropagation()}
                onClick={handleFocusClick}
              >
                <Timer className="ui-icon" aria-hidden="true" />
                <span>{isActivelyFocused ? 'Focando' : 'Focar'}</span>
              </button>}
            </div>}
          </div>}
        </>}
    {error && <p className="error" role="alert">{error}</p>}
  </article>
}

export function DraggableTaskCard(props) {
  const dragProps = useDraggable({
    id: String(props.task.id),
    data: props.task,
    disabled: Boolean(props.compact || props.disableDrag),
  })
  return <TaskCardContent {...props} dragProps={dragProps} />
}

export function TaskCard(props) {
  if (props.compact || props.disableDrag) {
    return <TaskCardContent {...props} />
  }
  return <DraggableTaskCard {...props} />
}
