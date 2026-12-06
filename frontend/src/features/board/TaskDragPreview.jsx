import { Check } from 'lucide-react'
import { PRIORITIES } from '../../components/TaskEditor/constants.js'
import { CategoryBadge } from '../../components/ui/CategoryBadge.jsx'
import { useTemporaryWillChange } from '../../motion.js'
import { formatProjectTaskDueDate } from '../../utils/dates.js'
import { findProjectForTask } from '../../utils/projects.js'

export function TaskDragPreview({ drag, projects }) {
  const task = drag?.task
  const pickupWillChange = useTemporaryWillChange(task?.id ?? 'none', '--duracao-rapida', 150)
  if (!task) return null
  const project = findProjectForTask(projects, task)
  const previewStyle = {
    '--category-color': task.is_reminder ? task.category?.color || '#64748b' : project?.project_color || '#64748b',
    ...(drag.rect?.width ? { width: drag.rect.width } : {}),
    ...pickupWillChange,
  }

  if (task.status === 'Concluído') {
    return <article className="task-card completed-compact task-card-drag-preview" style={previewStyle} aria-hidden="true">
      <span className="today-task-complete completed"><span><Check className="ui-icon" aria-hidden="true" /></span></span>
      <h3>{task.title}</h3>
      {project && <span className="task-card-project completed-task-project">{project.title}</span>}
    </article>
  }

  const dueDate = task.due_at?.slice(0, 10)
  const overdue = Boolean(task.due_at && new Date(task.due_at) < new Date() && task.status !== 'Concluído')
  const priority = PRIORITIES.find((item) => item.value === task.priority)
  const completedSubtasks = (task.subtasks || []).filter((subtask) => subtask.completed).length

  return <article className="task-card task-card-drag-preview" style={previewStyle} aria-hidden="true">
    <h3>{task.title}</h3>
    {task.is_reminder && <CategoryBadge category={task.category} />}
    {task.description && <p className="task-card-description">{task.description}</p>}
    {(dueDate || priority || task.subtasks?.length || project) && <div className="task-card-meta">
      {dueDate && <span className={`task-card-deadline${overdue ? ' overdue' : ''}`}>
        {formatProjectTaskDueDate(dueDate, task.due_at.slice(11, 16))}{overdue ? ' · atrasada' : ''}
      </span>}
      {priority && <span className="task-card-priority" style={{ '--priority-color': priority.color }} />}
      {task.subtasks?.length > 0 && <span>{completedSubtasks}/{task.subtasks.length}</span>}
      {project && <span className="task-card-project">{project.title}</span>}
    </div>}
  </article>
}
