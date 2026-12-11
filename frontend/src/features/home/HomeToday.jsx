import { useCallback, useEffect, useState } from 'react'
import { format } from 'date-fns'
import { CalendarDays, Plus, TriangleAlert } from 'lucide-react'
import { useTaskEditor } from '../../components/TaskEditor/TaskEditorProvider.jsx'
import { IconText } from '../../components/ui/IconText.jsx'
import { getOverdueRescheduleDueAt, isTaskOverdue } from '../../deadlineActions.js'
import { useTaskActions } from '../../hooks/useTaskActions.js'
import { getStaggerStyle, prefersReducedMotion } from '../../motion.js'
import { getAppNow } from '../../utils/appClock.js'
import { TaskCard } from '../board/TaskCard.jsx'

export function HomeToday({ tasks, projects, completedCheckTaskId, loading = false }) {
  const [leavingCompletedIds, setLeavingCompletedIds] = useState(() => new Set())
  const [hasCompletedTodayTask, setHasCompletedTodayTask] = useState(false)
  const [reschedulingOverdue, setReschedulingOverdue] = useState(false)
  const [rescheduleMessage, setRescheduleMessage] = useState('')
  const [rescheduleFailed, setRescheduleFailed] = useState(false)
  const { registerTaskCompletedHandler, openNewTask } = useTaskEditor()
  const { saveTask } = useTaskActions()
  const now = getAppNow()
  const today = format(now, 'yyyy-MM-dd')

  useEffect(() => {
    if (!leavingCompletedIds.size) return undefined
    const holdMs = prefersReducedMotion() ? 150 : 250
    const timeout = window.setTimeout(() => setLeavingCompletedIds(new Set()), holdMs)
    return () => window.clearTimeout(timeout)
  }, [leavingCompletedIds])

  const todayTasks = tasks
    .filter((task) => {
      if (task.is_project || !task.is_reminder || !task.due_at) return false
      const dueDate = task.due_at.slice(0, 10)
      if (dueDate === today) return task.status !== 'Concluído' || leavingCompletedIds.has(task.id)
      return dueDate < today && task.status !== 'Concluído'
    })
    .sort((left, right) => {
      const leftDate = left.due_at.slice(0, 10)
      const rightDate = right.due_at.slice(0, 10)
      const leftOverdue = leftDate < today
      const rightOverdue = rightDate < today
      if (leftOverdue !== rightOverdue) return leftOverdue ? -1 : 1
      if ((left.status === 'Concluído') !== (right.status === 'Concluído')) {
        return left.status === 'Concluído' ? 1 : -1
      }
      return left.due_at.localeCompare(right.due_at) || left.title.localeCompare(right.title, 'pt-BR')
    })
  const overdueTasks = todayTasks.filter((task) => isTaskOverdue(task, now))

  async function rescheduleOverdueTasks() {
    if (!overdueTasks.length || reschedulingOverdue) return
    setReschedulingOverdue(true)
    setRescheduleMessage('')
    setRescheduleFailed(false)
    const results = await Promise.allSettled(overdueTasks.map(async (task) => (
      saveTask(task.id, { due_at: getOverdueRescheduleDueAt(task.due_at, now) })
    )))
    const succeeded = results.filter((result) => result.status === 'fulfilled').length
    const failures = results.filter((result) => result.status === 'rejected')
    const firstError = failures[0]?.reason?.message
    setRescheduleFailed(failures.length > 0)
    setRescheduleMessage(failures.length
      ? `${succeeded} de ${results.length} tarefas remarcadas. Falha em ${failures.length}: ${firstError || 'erro desconhecido'}.`
      : `${succeeded} ${succeeded === 1 ? 'tarefa atrasada remarcada' : 'tarefas atrasadas remarcadas'}.`)
    setReschedulingOverdue(false)
  }

  const keepCompletedTaskVisible = useCallback((completedTask) => {
    setLeavingCompletedIds((current) => new Set(current).add(completedTask.id))
    setHasCompletedTodayTask(true)
  }, [])

  useEffect(
    () => registerTaskCompletedHandler(keepCompletedTaskVisible),
    [keepCompletedTaskVisible, registerTaskCompletedHandler],
  )

  return <section className="home-today" aria-labelledby="home-today-title">
    <div className="home-today-heading">
      <div>
        <h1 id="home-today-title"><IconText icon={CalendarDays}> Lembretes de hoje</IconText></h1>
        <p>Seus lembretes agendados para hoje e os que passaram da data.</p>
      </div>
      <div className="home-today-heading-actions">
        <span className="home-today-count">{todayTasks.length}</span>
        <button type="button" className="home-new-reminder-button" onClick={() => openNewTask({ source: 'home', dueDate: today })}>
          <IconText icon={Plus}> Novo lembrete</IconText>
        </button>
      </div>
    </div>
    {overdueTasks.length > 0 && <div className="home-overdue-actions">
      <button type="button" onClick={rescheduleOverdueTasks} disabled={reschedulingOverdue}>
        <TriangleAlert className="ui-icon" aria-hidden="true" />
        {reschedulingOverdue
          ? 'Remarcando…'
          : `${overdueTasks.length} atrasado${overdueTasks.length === 1 ? '' : 's'} · Remarcar`}
      </button>
    </div>}
    {rescheduleMessage && <p className={`home-reschedule-message${rescheduleFailed ? ' error' : ''}`} role="status" aria-live="polite">{rescheduleMessage}</p>}
    {loading
      ? <div className="home-today-list" aria-busy="true" aria-label="Carregando lembretes de hoje">
        <div className="skeleton-card skeleton-row" />
        <div className="skeleton-card skeleton-row" />
      </div>
      : <>
        {todayTasks.length === 0 && <p className="home-today-empty content-fade-in">
          {hasCompletedTodayTask ? 'Tudo certo por hoje. Você concluiu seus lembretes.' : 'Nenhum lembrete para hoje. Use o despejo rápido ou toque em "+ Novo lembrete".'}
        </p>}
        {todayTasks.length > 0 && <div className="home-today-list">{todayTasks.map((task, index) => <div key={task.id} className="task-card-layout stagger-item" style={getStaggerStyle(index)}><TaskCard task={task} projects={projects} compact animateCompletedCheck={task.id === completedCheckTaskId} overdueHighlight={isTaskOverdue(task, now)} /></div>)}</div>}
      </>}
  </section>
}
