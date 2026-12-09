import { Check } from 'lucide-react'
import { PRIORITIES } from '../../components/TaskEditor/constants.js'
import { CategoryBadge } from '../../components/ui/CategoryBadge.jsx'
import { QuadrantBadge } from '../../components/ui/QuadrantBadge.jsx'
import { TaskOriginBadge } from '../../components/ui/TaskOriginBadge.jsx'
import { isTaskOverdue } from '../../deadlineActions.js'
import { useTemporaryWillChange } from '../../motion.js'
import { formatProjectTaskDueDate } from '../../utils/dates.js'
import { getTaskOrigin } from '../../utils/projects.js'
import { getEffectiveQuadrant } from './eisenhower.js'

export function TaskDragPreview({ drag, projects, showQuadrant = false, matrix = false, hideOriginBadge = false }) {
  const task = drag?.task
  const pickupWillChange = useTemporaryWillChange(task?.id ?? 'none', '--duracao-rapida', 150)
  if (!task) return null
  const origin = getTaskOrigin(projects, task)
  const project = origin?.project || null
  const effectiveQuadrant = getEffectiveQuadrant(task)
  const priority = PRIORITIES.find((item) => item.value === task.priority)
  const previewStyle = {
    '--category-color': task.is_reminder ? task.category?.color || '#64748b' : project?.project_color || '#64748b',
    ...(drag.rect?.width ? { width: drag.rect.width } : {}),
    ...pickupWillChange,
  }

  if (task.status === 'Concluído') {
    return <article className="task-card completed-compact task-card-drag-preview" style={previewStyle} aria-hidden="true">
      <span className="today-task-complete completed"><span><Check className="ui-icon" aria-hidden="true" /></span></span>
      <h3>
        {priority && <span className="task-card-priority" style={{ '--priority-color': priority.color }} />}
        <span className="task-card-title-text">{task.title}</span>
      </h3>
      <span className="completed-task-badges">
        {showQuadrant && <QuadrantBadge quadrant={effectiveQuadrant} className="completed-task-quadrant" />}
        {!hideOriginBadge && <TaskOriginBadge origin={origin} className="completed-task-project" />}
      </span>
    </article>
  }

  const dueDate = task.due_at?.slice(0, 10)
  const overdue = isTaskOverdue(task)
  const isQ1Highlight = task.status !== 'Concluído' && effectiveQuadrant === 'Q1'
  const isPromotedToQ1 = Boolean(
    effectiveQuadrant === 'Q1' && (task.auto_promoted_at || task.promoted_for_today),
  )
  const promotedLabel = task.auto_promoted_at ? 'Q2 → Q1' : 'Q2 → Q1 hoje'
  const completedSubtasks = (task.subtasks || []).filter((subtask) => subtask.completed).length
  const showOriginBadge = Boolean(!hideOriginBadge && origin && !(task.is_reminder && task.category))

  const dueLabel = dueDate
    ? `${formatProjectTaskDueDate(dueDate, task.due_at.slice(11, 16))}${overdue ? ' · atrasada' : ''}`
    : null
  const hasHeadContext = Boolean((task.is_reminder && task.category) || showOriginBadge)
  const hasQuadrantPill = Boolean(isPromotedToQ1 || (showQuadrant && effectiveQuadrant))
  const hasMeta = Boolean(
    hasQuadrantPill
    || dueLabel
    || task.subtasks?.length > 0,
  )

  return <article
    className={`task-card is-board-card${matrix ? ' is-matrix' : ''}${!matrix && isQ1Highlight ? ' is-q1' : ''}${overdue ? ' is-overdue' : ''} task-card-drag-preview`}
    style={previewStyle}
    aria-hidden="true"
  >
    <div className="task-card-matrix-head">
      <h3>
        {priority && <span className="task-card-priority" style={{ '--priority-color': priority.color }} />}
        <span className="task-card-title-text">{task.title}</span>
      </h3>
      {hasHeadContext && <span className="task-card-head-context">
        {task.is_reminder && task.category
          ? <CategoryBadge category={task.category} />
          : showOriginBadge && <TaskOriginBadge origin={origin} />}
      </span>}
    </div>
    {hasMeta && <div className="task-card-meta is-matrix-meta">
      <div className="task-card-badges">
        {hasQuadrantPill && dueLabel
          ? <span className={`task-card-schedule-pill${overdue ? ' is-overdue' : ''}`}>
            {isPromotedToQ1
              ? <span className="task-card-schedule-quadrant is-promoted">{promotedLabel}</span>
              : <QuadrantBadge quadrant={effectiveQuadrant} className="task-card-schedule-quadrant" />}
            <span className={`task-card-schedule-date${overdue ? ' overdue' : ''}`}>{dueLabel}</span>
          </span>
          : <>
            {showQuadrant && !isPromotedToQ1 && <QuadrantBadge quadrant={effectiveQuadrant} />}
            {isPromotedToQ1 && <span className={`task-card-matrix-chip is-promoted${showQuadrant ? ' is-quadrant-slot' : ''}`}>
              {promotedLabel}
            </span>}
            {dueLabel && <span className={`task-card-schedule-pill is-date-only${overdue ? ' is-overdue' : ''}`}>
              <span className={`task-card-schedule-date${overdue ? ' overdue' : ''}`}>{dueLabel}</span>
            </span>}
          </>}
        {task.subtasks?.length > 0 && <span className="task-card-checklist">{completedSubtasks}/{task.subtasks.length}</span>}
      </div>
    </div>}
  </article>
}
