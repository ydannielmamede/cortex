import { useEffect, useRef, useState } from 'react'
import { useDraggable } from '@dnd-kit/core'
import { Check } from 'lucide-react'
import { useTaskEditor } from '../../components/TaskEditor/TaskEditorProvider.jsx'
import { PRIORITIES } from '../../components/TaskEditor/constants.js'
import { CategoryBadge } from '../../components/ui/CategoryBadge.jsx'
import { useTaskActions } from '../../hooks/useTaskActions.js'
import { usePrefersReducedMotion } from '../../motion.js'
import { formatProjectTaskDueDate } from '../../utils/dates.js'
import { findProjectForTask } from '../../utils/projects.js'

function TaskCardContent({
  task,
  projects = [],
  compact = false,
  compactCompleted = false,
  disableDrag = false,
  animateCompletedCheck = false,
  overdueHighlight = false,
  dragProps = null,
}) {
  const [error, setError] = useState('')
  const [completionPending, setCompletionPending] = useState(false)
  const { openTask } = useTaskEditor()
  const { completeTask } = useTaskActions()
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
  const overdue = task.due_at && new Date(task.due_at) < new Date() && task.status !== 'Concluído'
  const project = findProjectForTask(projects, task)
  const taskPriority = PRIORITIES.find((priority) => priority.value === task.priority)
  const completedSubtasks = (task.subtasks || []).filter((subtask) => subtask.completed).length
  const taskDueLabel = dueDate
    ? `${formatProjectTaskDueDate(dueDate, task.due_at.slice(11, 16))}${overdue ? ' · atrasada' : ''}`
    : null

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
    className={`task-card${compact ? ' home-today-task' : ''}${compact && task.status === 'Concluído' ? ' completed' : ''}${compactCompleted ? ' completed-compact' : ''}${compact && (overdue || overdueHighlight) ? ' overdue' : ''}${isDragging ? ' is-dragging' : ''}`}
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
        <h3>{task.title}</h3>
        {project && <span className="task-card-project completed-task-project" title={`Projeto: ${project.title}`}>{project.title}</span>}
      </>
      : <>
        {compact
          ? <button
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
          : <span className="drag-handle" aria-hidden="true">⠿</span>}
        <h3>{task.title}{task.status === 'Concluído' && <span
          key="completed-check"
          className={`task-card-completed-check${justCompleted && !shouldReduceMotion ? ' check-pop-animate' : ''}`}
          aria-hidden="true"
        ><Check className="ui-icon" /></span>}</h3>
        {compact
          ? <div className="task-card-meta home-today-meta">
            {taskDueLabel && <span className={`task-card-deadline${overdue ? ' overdue' : ''}`}>{taskDueLabel}</span>}
            {task.is_reminder && <CategoryBadge category={task.category} />}
            {project && <span className="task-card-project" title={`Projeto: ${project.title}`}>{project.title}</span>}
          </div>
          : <>
            {task.is_reminder && <CategoryBadge category={task.category} />}
            {task.description && <p className="task-card-description">{task.description}</p>}
            {(taskDueLabel || taskPriority || task.subtasks?.length || project) && <div className="task-card-meta">
              {taskDueLabel && <span className={`task-card-deadline${overdue ? ' overdue' : ''}`}>{taskDueLabel}</span>}
              {taskPriority && <span
                className="task-card-priority"
                style={{ '--priority-color': taskPriority.color }}
                role="img"
                aria-label={`Prioridade ${taskPriority.label}`}
                title={`Prioridade ${taskPriority.label}`}
              />}
              {task.subtasks?.length > 0 && <span className="task-card-checklist" aria-label={`${completedSubtasks} de ${task.subtasks.length} itens da checklist concluídos`}>
                {completedSubtasks}/{task.subtasks.length}
              </span>}
              {project && <span className="task-card-project" title={`Projeto: ${project.title}`}>{project.title}</span>}
            </div>}
          </>}
        {task.auto_rescheduled_at && <p className="rescheduled-badge">Remanejada automaticamente</p>}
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
