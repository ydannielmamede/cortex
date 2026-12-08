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
  const completedSubtasks = (task.subtasks || []).filter((subtask) => subtask.completed).length

  const dueLabel = dueDate
    ? `${formatProjectTaskDueDate(dueDate, task.due_at.slice(11, 16))}${overdue ? ' · atrasada' : ''}`
    : null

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
      {dueLabel && <span className={`task-card-deadline task-card-matrix-date${overdue ? ' overdue' : ''}`}>{dueLabel}</span>}
    </div>
    {((showQuadrant && effectiveQuadrant) || (task.is_reminder && task.category) || (!hideOriginBadge && origin) || task.subtasks?.length > 0) && <div className="task-card-meta is-matrix-meta">
      {showQuadrant && <QuadrantBadge quadrant={effectiveQuadrant} />}
      {task.is_reminder && <CategoryBadge category={task.category} />}
      {!hideOriginBadge && <TaskOriginBadge origin={origin} />}
      {task.subtasks?.length > 0 && <span>{completedSubtasks}/{task.subtasks.length}</span>}
    </div>}
  </article>
}
