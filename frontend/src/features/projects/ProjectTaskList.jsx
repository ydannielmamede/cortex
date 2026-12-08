import { useEffect, useId, useRef, useState } from 'react'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { Check, ChevronDown, Plus, Timer } from 'lucide-react'
import { useTaskEditor } from '../../components/TaskEditor/TaskEditorProvider.jsx'
import { PRIORITIES } from '../../components/TaskEditor/constants.js'
import { IconText } from '../../components/ui/IconText.jsx'
import { useTaskActions } from '../../hooks/useTaskActions.js'
import { getStaggerStyle, usePrefersReducedMotion } from '../../motion.js'
import { formatProjectTaskDueDate, localDateToday } from '../../utils/dates.js'
import { getNextProjectTask } from '../../utils/projects.js'
import { formatCycleCount, formatFocusedMinutes } from '../pomodoro/pomodoro.js'
import { useOptionalPomodoro } from '../pomodoro/PomodoroProvider.jsx'

export function ProjectTaskRow({ task, onError, staggerIndex = null }) {
  const completed = task.status === 'Concluído'
  const shouldReduceMotion = usePrefersReducedMotion()
  const [savingStatus, setSavingStatus] = useState(false)
  const { openTask } = useTaskEditor()
  const { moveTaskStatus } = useTaskActions()
  const pomodoro = useOptionalPomodoro()
  const wasCompleted = useRef(completed)
  const justCompleted = completed && !wasCompleted.current
  const taskDueDate = task.due_at?.slice(0, 10)
  const taskOverdue = Boolean(taskDueDate && taskDueDate < localDateToday() && !completed)
  const taskDueLabel = taskDueDate
    ? formatProjectTaskDueDate(taskDueDate, task.due_at.slice(11, 16))
    : null
  const priorityColor = PRIORITIES.find((item) => item.value === task.priority)?.color || '#64748b'
  const isActivelyFocused = Boolean(
    pomodoro?.activeSession
    && Number(pomodoro.activeSession.task_id) === Number(task.id),
  )
  const focusLabel = task.focused_cycles > 0
    ? `${formatCycleCount(task.focused_cycles)}${task.focused_minutes > 0 ? ` · ${formatFocusedMinutes(task.focused_minutes)}` : ''}`
    : ''

  useEffect(() => {
    wasCompleted.current = completed
  }, [completed])

  async function setTaskStatus(status) {
    setSavingStatus(true)
    try {
      await moveTaskStatus(task.id, status)
    } catch (requestError) {
      onError(requestError.message)
    } finally {
      setSavingStatus(false)
    }
  }

  return <li
    className={`${completed ? 'completed' : ''}${staggerIndex !== null ? ' stagger-item' : ''}`}
    style={staggerIndex !== null ? getStaggerStyle(staggerIndex) : undefined}
  >
    <button
      type="button"
      className={completed ? 'task-completion-toggle completed' : 'task-completion-toggle'}
      onClick={() => setTaskStatus(completed ? 'A fazer' : 'Concluído')}
      disabled={savingStatus}
      aria-label={`${completed ? 'Desmarcar' : 'Marcar'} ${task.title} como concluída`}
      aria-pressed={completed}
    >
      <span
        key={completed ? 'completed' : 'pending'}
        className={justCompleted && !shouldReduceMotion ? 'check-pop-animate' : undefined}
      ><Check className="ui-icon" aria-hidden="true" /></span>
    </button>
    <button
      type="button"
      className="project-task-name"
      onClick={() => openTask(task.id)}
      aria-label={`Opções da tarefa: ${task.title}${taskDueLabel ? `, prazo ${taskDueLabel}` : ''}, prioridade ${task.priority}`}
    >
      <span className="project-task-priority-dot" style={{ '--priority-color': priorityColor }} role="img" aria-label={`Prioridade ${task.priority}`} title={`Prioridade ${task.priority}`} />
      <span className="project-task-title">{task.title}</span>
      {(taskDueLabel || task.status === 'Em andamento' || focusLabel) && <span className="project-task-row-meta">
        {focusLabel && <small className="project-task-focus-chip" title={`Tempo focado: ${focusLabel}`}>
          <Timer className="ui-icon" aria-hidden="true" /> {focusLabel}
        </small>}
        {taskDueLabel && <small className={`project-task-due-chip${taskOverdue ? ' overdue' : ''}`}>{taskDueLabel}</small>}
        {task.status === 'Em andamento' && <span className="project-task-in-progress-badge"><span className="project-task-in-progress-dot" aria-hidden="true" /><span>Em andamento</span></span>}
      </span>}
    </button>
    {pomodoro && !completed && <button
      type="button"
      className={`project-task-focus-btn${isActivelyFocused ? ' is-active' : ''}`}
      aria-label={isActivelyFocused ? `Em foco: ${task.title}` : `Focar em ${task.title}`}
      title={isActivelyFocused ? 'Pomodoro ativo nesta tarefa' : 'Iniciar Pomodoro nesta tarefa'}
      onClick={() => void pomodoro.startFocusForTask(task.id, task.title)}
    >
      <Timer className="ui-icon" aria-hidden="true" />
      <span>{isActivelyFocused ? 'Focando' : 'Focar'}</span>
    </button>}
  </li>
}

export function ProjectNextTask({ tasks, className = '' }) {
  const nextTask = getNextProjectTask(tasks)
  const deadline = nextTask?.due_at
    ? format(new Date(`${nextTask.due_at.slice(0, 10)}T12:00:00`), 'EEE d', { locale: ptBR }).replace(/\.$/, '')
    : null

  return <span className={`project-next-task${className ? ` ${className}` : ''}`}>
    {nextTask
      ? <><strong>Próxima:</strong> {nextTask.title}{deadline && <> · vence {deadline}</>}</>
      : tasks.length ? 'Todas as tarefas concluídas' : 'Nenhuma tarefa cadastrada'}
  </span>
}

export function ProjectTaskList({ tasks, onError }) {
  const completedListId = useId()
  const [completedExpanded, setCompletedExpanded] = useState(false)
  const pendingTasks = tasks.filter((task) => task.status !== 'Concluído')
  const completedTasks = tasks.filter((task) => task.status === 'Concluído')

  function renderTasks(taskList, stagger = false) {
    if (!taskList.length) return null
    return <ul className="project-task-list">{taskList.map((task, index) => <ProjectTaskRow key={task.id} task={task} onError={onError} staggerIndex={stagger ? index : null} />)}</ul>
  }

  return <>
    {renderTasks(pendingTasks, true)}
    {completedTasks.length > 0 && <>
      <button
        type="button"
        className="project-completed-toggle"
        aria-expanded={completedExpanded}
        aria-controls={completedListId}
        onClick={() => setCompletedExpanded((expanded) => !expanded)}
      >
        <ChevronDown className={`ui-icon disclosure-arrow${completedExpanded ? ' expanded' : ''}`} aria-hidden="true" />
        {completedTasks.length} {completedTasks.length === 1 ? 'concluída' : 'concluídas'}
      </button>
      <div id={completedListId} className={`accordion-collapse${completedExpanded ? ' is-open' : ''}`} aria-hidden={!completedExpanded}>
        <div className="accordion-collapse-inner">
          {renderTasks(completedTasks)}
        </div>
      </div>
    </>}
  </>
}

export function ProjectTaskForm({ projectId, directoryId = null, buttonLabel = 'Adicionar tarefa' }) {
  const { openNewTask } = useTaskEditor()

  if (directoryId) {
    return <button
      type="button"
      className="project-topic-add-task"
      aria-label="Adicionar tarefa ao tópico"
      onClick={() => openNewTask({ projectId, directoryId, source: 'projects' })}
    ><Plus className="ui-icon" aria-hidden="true" /><span>Tarefa</span></button>
  }

  return <button
    type="button"
    className="project-action-button primary"
    onClick={() => openNewTask({ projectId, source: 'projects' })}
  ><IconText icon={Plus}> {buttonLabel}</IconText></button>
}
