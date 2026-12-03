import React, { useEffect, useId, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { DndContext, DragOverlay, KeyboardSensor, MouseSensor, TouchSensor, useDraggable, useDroppable, useSensor, useSensors } from '@dnd-kit/core'
import { sortableKeyboardCoordinates } from '@dnd-kit/sortable'
import { addDays, addMonths, addWeeks, endOfWeek, format, startOfWeek, startOfMonth, endOfMonth, eachDayOfInterval, isSameMonth } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { animate, AnimatePresence, LazyMotion, MotionConfig, domAnimation, useIsPresent, useReducedMotion } from 'motion/react'
import * as m from 'motion/react-m'
import {
  Archive,
  ArchiveRestore,
  ArrowLeftRight,
  Brain,
  CalendarDays,
  ChartColumn,
  Check,
  ChevronLeft,
  ChevronDown,
  ChevronRight,
  Clock3,
  ClipboardList,
  Eye,
  Flame,
  Folder,
  FolderKanban,
  FolderPlus,
  FolderTree,
  House,
  LayoutDashboard,
  LoaderCircle,
  LockKeyhole,
  MoreHorizontal,
  Pin,
  Play,
  Plus,
  Rocket,
  RotateCcw,
  Settings,
  Sparkles,
  Timer,
  Trash2,
  TriangleAlert,
  X,
} from 'lucide-react'
import { loadLayoutFeatures, motionDurations, motionEasings, motionTransitions, motionVariants } from './motion.js'
import './styles.css'

const STATUSES = ['A fazer', 'Em andamento', 'Concluído']
const PRIORITIES = [
  { value: 'baixa', label: 'Baixa', color: '#22c55e' },
  { value: 'média', label: 'Média', color: '#f59e0b' },
  { value: 'alta', label: 'Alta', color: '#ef4444' },
]
const ESTIMATED_TIME_OPTIONS = [
  { value: '15', label: '15 min' },
  { value: '30', label: '30 min' },
  { value: '60', label: '1 h' },
  { value: '120', label: '2 h' },
]
const REPEAT_MODE_OPTIONS = [
  { value: 'none', label: 'Não repetir' },
  { value: 'daily', label: 'Todo dia' },
  { value: 'weekdays', label: 'Todo dia útil' },
  { value: 'selected_weekdays', label: 'Dias da semana escolhidos' },
  { value: 'weekly', label: 'Toda semana' },
  { value: 'monthly', label: 'Todo mês' },
  { value: 'every_n_days', label: 'A cada N dias' },
]

const ICON_TONES = new Map([
  [Archive, 'amber'],
  [ArchiveRestore, 'green'],
  [ArrowLeftRight, 'cyan'],
  [Brain, 'violet'],
  [CalendarDays, 'teal'],
  [ChartColumn, 'blue'],
  [Check, 'green'],
  [Clock3, 'orange'],
  [Eye, 'cyan'],
  [Flame, 'orange'],
  [Folder, 'amber'],
  [FolderKanban, 'amber'],
  [FolderPlus, 'amber'],
  [FolderTree, 'orange'],
  [House, 'blue'],
  [LayoutDashboard, 'blue'],
  [LockKeyhole, 'slate'],
  [Pin, 'orange'],
  [Play, 'green'],
  [Plus, 'green'],
  [Rocket, 'violet'],
  [Settings, 'slate'],
  [Sparkles, 'violet'],
  [Timer, 'teal'],
  [Trash2, 'red'],
  [TriangleAlert, 'red'],
  [X, 'slate'],
])

function IconText({ icon: Icon, children }) {
  const label = typeof children === 'string' ? children.trimStart() : children
  const tone = ICON_TONES.get(Icon) || 'blue'
  return <span className="icon-text"><Icon className={`ui-icon icon-tone-${tone}`} aria-hidden="true" />{label}</span>
}

function SpinnerIcon({ tone = '' }) {
  return <m.span className="spinning-icon" animate={{ rotate: 360 }} transition={motionTransitions.spinner} aria-hidden="true">
    <LoaderCircle className={`ui-icon ${tone}`} />
  </m.span>
}

async function api(path, options = {}) {
  const response = await fetch(path, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  })
  if (response.status === 204) return null
  const body = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(body.detail || 'Erro na requisição')
  return body
}

function Login({ onLoggedIn }) {
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  async function submit(event) {
    event.preventDefault()
    setError('')
    try {
      await api('/api/v1/auth/login', { method: 'POST', body: JSON.stringify({ password }) })
      onLoggedIn()
    } catch (error) {
      setError(error.message)
    }
  }
  return <main className="login"><form onSubmit={submit}><h1><IconText icon={Brain}> Cortex</IconText></h1><label>Senha<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} /></label>{error && <p className="error">{error}</p>}<button><IconText icon={LockKeyhole}> Entrar</IconText></button></form></main>
}

function Dialog({ title, subtitle, onClose, onSaveShortcut, children, open, presentation = 'modal', mobile = false, layoutId }) {
  const titleId = useId()
  const closeRef = useRef(null)
  const onCloseRef = useRef(onClose)
  const onSaveShortcutRef = useRef(onSaveShortcut)
  onCloseRef.current = onClose
  onSaveShortcutRef.current = onSaveShortcut

  useEffect(() => {
    if (!open) return
    closeRef.current?.focus()
    function handleKeyboardShortcut(event) {
      if (event.key === 'Escape') {
        event.preventDefault()
        onCloseRef.current()
      } else if (event.key === 'Enter' && event.ctrlKey && onSaveShortcutRef.current) {
        event.preventDefault()
        onSaveShortcutRef.current()
      }
    }
    window.addEventListener('keydown', handleKeyboardShortcut)
    return () => window.removeEventListener('keydown', handleKeyboardShortcut)
  }, [open])

  const panelVariants = presentation === 'drawer'
    ? mobile ? motionVariants.sheet : motionVariants.drawer
    : motionVariants.modal

  return <AnimatePresence>
    {open && <m.div
      className={`task-modal-backdrop${presentation === 'drawer' ? ' task-editor-backdrop' : ''}`}
      variants={motionVariants.backdrop}
      initial="initial"
      animate="animate"
      exit="exit"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <m.section
        layoutId={layoutId}
        transition={layoutId ? motionTransitions.sharedLayout : undefined}
        className={`task-modal${presentation === 'drawer' ? ' task-editor-panel' : ''}`}
        variants={layoutId ? undefined : panelVariants}
        initial={layoutId ? false : 'initial'}
        animate={layoutId ? { opacity: 1 } : 'animate'}
        exit={layoutId ? { opacity: 0 } : 'exit'}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div className="task-modal-header">
          <div className="task-modal-heading">
            <h2 id={titleId} aria-label={typeof title === 'string' ? undefined : 'Título da tarefa'}>{title}</h2>
            {subtitle && <div className="task-modal-subtitle">{subtitle}</div>}
          </div>
          <button ref={closeRef} type="button" className="task-modal-close" onClick={onClose} aria-label="Fechar janela">×</button>
        </div>
        {children}
      </m.section>
    </m.div>}
  </AnimatePresence>
}

function AnimatedCount({ value }) {
  const elementRef = useRef(null)
  const shouldReduceMotion = useReducedMotion()

  useEffect(() => {
    if (!elementRef.current) return
    if (shouldReduceMotion) {
      elementRef.current.textContent = value.toLocaleString('pt-BR')
      return
    }
    const animation = animate(0, value, {
      duration: motionDurations.progress,
      ease: motionEasings.enter,
      onUpdate: (current) => {
        if (elementRef.current) elementRef.current.textContent = Math.round(current).toLocaleString('pt-BR')
      },
    })
    return () => animation.stop()
  }, [shouldReduceMotion, value])

  return <span ref={elementRef}>{shouldReduceMotion ? value.toLocaleString('pt-BR') : '0'}</span>
}

function CalendarAnimatedFrame({ view, children }) {
  const isPresent = useIsPresent()
  return <m.div
    className={`calendar ${view}`}
    variants={motionVariants.calendar}
    initial="initial"
    animate="animate"
    exit="exit"
    style={{ pointerEvents: isPresent ? 'auto' : 'none' }}
  >
    {children}
  </m.div>
}

function Column({
  id,
  title,
  children,
  count = 0,
  statusColor,
  status = false,
  hiddenCount = 0,
  previousCompletedCount = 0,
  showPreviousCompleted = false,
  onTogglePreviousCompleted,
  showDropHint = false,
  canAddTask = false,
  onAddTask,
}) {
  const [newTaskTitle, setNewTaskTitle] = useState('')
  const [savingTask, setSavingTask] = useState(false)
  const [error, setError] = useState('')
  const { setNodeRef, isOver } = useDroppable({ id })

  async function submitTask(event) {
    event.preventDefault()
    const title = newTaskTitle.trim()
    if (!title || !onAddTask) return
    setSavingTask(true)
    setError('')
    try {
      await onAddTask(title)
      setNewTaskTitle('')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setSavingTask(false)
    }
  }

  return <section ref={setNodeRef} className={`column${isOver ? ' over' : ''}`}>
    <div className="column-heading">
      <h2>{status && <span className="column-status-dot" style={{ '--status-color': statusColor }} aria-hidden="true" />}{title} · {count}</h2>
      {hiddenCount > 0 && <span className="column-hidden-count">+{hiddenCount} ocultas</span>}
    </div>
    <div className="column-tasks">
      {children}
      {showDropHint && <div className="column-empty-drop-hint">Arraste tarefas para cá</div>}
      {canAddTask && <form className="board-inline-task-form" onSubmit={submitTask}>
        <input
          aria-label="Nova tarefa; digite o título e pressione Enter"
          maxLength={200}
          value={newTaskTitle}
          onChange={(event) => setNewTaskTitle(event.target.value)}
          placeholder="+ Adicionar tarefa"
          disabled={savingTask}
        />
        {error && <p className="error" role="alert">{error}</p>}
      </form>}
    </div>
    {previousCompletedCount > 0 && <button
      type="button"
      className="column-history-toggle"
      aria-expanded={showPreviousCompleted}
      onClick={onTogglePreviousCompleted}
    >{showPreviousCompleted
      ? 'Ocultar concluídas anteriores'
      : `Ver ${previousCompletedCount} concluída${previousCompletedCount === 1 ? '' : 's'} anterior${previousCompletedCount === 1 ? '' : 'es'}`}</button>}
  </section>
}

function getLocalDateFromApiTimestamp(timestamp) {
  const parsedDate = new Date(/[zZ]|[+-]\d{2}:\d{2}$/.test(timestamp) ? timestamp : `${timestamp}Z`)
  return Number.isNaN(parsedDate.getTime()) ? null : format(parsedDate, 'yyyy-MM-dd')
}

function isRecentlyCompleted(task, today) {
  if (!task.completed_at) return false
  const completedDate = getLocalDateFromApiTimestamp(task.completed_at)
  const firstRecentDate = format(addDays(new Date(`${today}T12:00:00`), -7), 'yyyy-MM-dd')
  return completedDate !== null && completedDate >= firstRecentDate && completedDate <= today
}

function findProjectForTask(projects, task) {
  return projects.find((project) => project.id === task.parent_task_id
    || project.tasks.some((projectTask) => projectTask.id === task.id)
    || project.directories.some((directory) => directory.tasks.some((projectTask) => projectTask.id === task.id))) || null
}

function TaskCard({ task, categories, projects = [], onUpdate, onRefresh, compact = false, animateCompletedCheck = false, onTaskCompleted }) {
  const [error, setError] = useState('')
  const [detailsOpen, setDetailsOpen] = useState(false)
  const [completionPending, setCompletionPending] = useState(false)
  const cardRef = useRef(null)
  const shouldReduceMotion = useReducedMotion()
  const wasCompleted = useRef(task.status === 'Concluído')
  const justCompleted = task.status === 'Concluído' && (!wasCompleted.current || animateCompletedCheck)
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: String(task.id), data: task, disabled: compact })
  const { onMouseDown, onTouchStart, onKeyDown: onDragKeyDown, ...otherDragListeners } = listeners || {}
  const style = transform && !isDragging ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` } : undefined
  const dueDate = task.due_at?.slice(0, 10)
  const overdue = task.due_at && new Date(task.due_at) < new Date() && task.status !== 'Concluído'
  const project = findProjectForTask(projects, task)
  const projectTask = project?.tasks.find((candidate) => candidate.id === task.id)
    || project?.directories.flatMap((directory) => directory.tasks).find((candidate) => candidate.id === task.id)
  const taskPriority = PRIORITIES.find((priority) => priority.value === task.priority)
  const completedSubtasks = (task.subtasks || []).filter((subtask) => subtask.completed).length
  const taskDueLabel = dueDate
    ? `${formatProjectTaskDueDate(dueDate, task.due_at.slice(11, 16))}${overdue ? ' · atrasada' : ''}`
    : null
  const editableTask = {
    ...task,
    category_id: task.category?.id ?? task.category_id,
    directory_id: projectTask?.directory_id ?? null,
  }
  useEffect(() => {
    wasCompleted.current = task.status === 'Concluído'
  }, [task.status])

  function openDetails() {
    setError('')
    setDetailsOpen(true)
  }

  function closeDetails() {
    setDetailsOpen(false)
    requestAnimationFrame(() => cardRef.current?.focus())
  }

  async function save(patch) {
    setError('')
    try {
      await onUpdate(task.id, patch)
      return true
    } catch (saveError) {
      setError(saveError.message)
      return false
    }
  }

  async function toggleTodayCompletion(event) {
    event.stopPropagation()
    if (completionPending) return
    setCompletionPending(true)
    try {
      if (task.status === 'Concluído') {
        await save({ status: 'A fazer' })
        return
      }
      const previousStatus = task.status
      if (await save({ status: 'Concluído' })) {
        onTaskCompleted?.({ id: task.id, title: task.title, previousStatus })
      }
    } finally {
      setCompletionPending(false)
    }
  }

  return <>
    <m.article
      ref={(node) => {
        setNodeRef(node)
        cardRef.current = node
      }}
      {...otherDragListeners}
      {...attributes}
      transition={motionTransitions.sharedLayout}
      onMouseDown={(event) => {
        if (!event.target.closest('button, input, select, textarea, a, [contenteditable="true"]')) onMouseDown?.(event)
      }}
      onTouchStart={(event) => {
        if (!event.target.closest('button, input, select, textarea, a, [contenteditable="true"]')) onTouchStart?.(event)
      }}
      style={{ ...style, '--category-color': task.category.color }}
      className={`task-card${compact ? ' home-today-task' : ''}${compact && task.status === 'Concluído' ? ' completed' : ''}${isDragging ? ' is-dragging' : ''}`}
      role="button"
      tabIndex={0}
      aria-haspopup="dialog"
      aria-label={`Abrir detalhes da tarefa: ${task.title}`}
      onClick={openDetails}
      onKeyDown={(event) => {
        if (event.target === event.currentTarget) onDragKeyDown?.(event)
        if (event.defaultPrevented) return
        if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) {
          event.preventDefault()
          openDetails()
        }
      }}
    >
      {compact
        ? <button
          type="button"
          className={task.status === 'Concluído' ? 'today-task-complete completed' : 'today-task-complete'}
          aria-label={`${task.status === 'Concluído' ? 'Reabrir' : 'Concluir'} ${task.title}`}
          aria-pressed={task.status === 'Concluído'}
          onClick={toggleTodayCompletion}
          disabled={completionPending}
        ><m.span
          key={task.status === 'Concluído' ? 'completed' : 'pending'}
          initial={justCompleted && !shouldReduceMotion ? { scale: 0, rotate: -25 } : false}
          animate={{ scale: 1, rotate: 0 }}
          transition={motionTransitions.pop}
        ><Check className="ui-icon" aria-hidden="true" /></m.span></button>
        : <span className="drag-handle" aria-hidden="true">⠿</span>}
      <h3>{task.title}{task.status === 'Concluído' && <m.span
        key="completed-check"
        className="task-card-completed-check"
        initial={justCompleted && !shouldReduceMotion ? { scale: 0, rotate: -25 } : false}
        animate={{ scale: 1, rotate: 0 }}
        transition={motionTransitions.pop}
        aria-hidden="true"
      ><Check className="ui-icon" /></m.span>}</h3>
      {compact
        ? <div className="task-card-meta home-today-meta">
          {taskDueLabel && <span className={`task-card-deadline${overdue ? ' overdue' : ''}`}>{taskDueLabel}</span>}
          <span className="category-badge">{task.category.name}</span>
          {project && <span className="task-card-project" title={`Projeto: ${project.title}`}>{project.title}</span>}
        </div>
        : <>
          <span className="category-badge">{task.category.name}</span>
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
    </m.article>
    {detailsOpen && <TaskEditorPanel
      project={project}
      task={editableTask}
      categories={categories}
      onRefresh={onRefresh}
      onError={setError}
      onClose={closeDetails}
      initialError={error}
      onTaskCompleted={onTaskCompleted}
    />}
  </>
}

function TaskDragPreview({ task, projects }) {
  const project = findProjectForTask(projects, task)
  const dueDate = task.due_at?.slice(0, 10)
  const overdue = Boolean(task.due_at && new Date(task.due_at) < new Date() && task.status !== 'Concluído')
  const priority = PRIORITIES.find((item) => item.value === task.priority)
  const completedSubtasks = (task.subtasks || []).filter((subtask) => subtask.completed).length

  return <article className="task-card task-card-drag-preview" style={{ '--category-color': task.category.color }} aria-hidden="true">
    <h3>{task.title}</h3>
    <span className="category-badge">{task.category.name}</span>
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

function Capture({ categories, onSaved }) {
  const [text, setText] = useState('')
  const [preview, setPreview] = useState([])
  const [directoryPreview, setDirectoryPreview] = useState([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function organize() {
    setError('')
    if (!text.trim()) return setError('Escreva algo para organizar.')
    if (text.length > 4000) return setError('O texto excede 4.000 caracteres. Divida em partes menores.')
    setLoading(true)
    try {
      const result = await api('/api/v1/capture/preview', { method: 'POST', body: JSON.stringify({ text }) })
      setPreview(result.tasks)
      setDirectoryPreview(result.directories || [])
    } catch (error) {
      setError(error.message)
    } finally {
      setLoading(false)
    }
  }

  async function confirm() {
    setError('')
    try {
      await api('/api/v1/capture/confirm', { method: 'POST', body: JSON.stringify({ tasks: preview, directories: directoryPreview }) })
      setText('')
      setPreview([])
      setDirectoryPreview([])
      onSaved()
    } catch (error) {
      setError(error.message)
    }
  }

  function updatePreview(index, patch) {
    setPreview((current) => current.map((task, taskIndex) => taskIndex === index ? { ...task, ...patch } : task))
  }

  const hasContent = Boolean(text || preview.length || directoryPreview.length)

  return <section className={`capture${hasContent ? ' has-content' : ''}`}>
    <h1><IconText icon={ClipboardList}> Despejo rápido</IconText></h1>
    <textarea
      rows={2}
      maxLength={4000}
      value={text}
      onChange={(event) => setText(event.target.value)}
      onKeyDown={(event) => {
        if (event.ctrlKey && event.key === 'Enter') {
          event.preventDefault()
          if (!loading && text.trim()) organize()
        }
      }}
      placeholder="Escreva suas tarefas..."
    />
    <div className="capture-meta">
      <span className="capture-counter" aria-label={`${text.length} de 4000 caracteres`}>{text.length}/4000</span>
      <button className="organize-button" onClick={organize} disabled={loading || !text.trim()} aria-busy={loading}>
        {loading
          ? <span role="status"><SpinnerIcon tone="icon-tone-violet" /> Organizando...</span>
          : <IconText icon={Sparkles}> Organizar com IA</IconText>}
      </button>
    </div>
    {error && <p className="error">{error}</p>}
    <AnimatePresence>
    {(preview.length > 0 || directoryPreview.length > 0) && <LazyMotion features={loadLayoutFeatures}><m.div className="preview" variants={motionVariants.list} initial="initial" animate="animate" exit="exit">
      <h2><IconText icon={Eye}> Prévia — nada foi salvo</IconText></h2>
      <AnimatePresence initial={false}>
      {preview.map((task, index) => <m.article key={`task-${index}`} layout transition={motionTransitions.enter} variants={motionVariants.listItem} initial="initial" animate="animate" exit="exit">
        <label>Título<input value={task.title} onChange={(event) => updatePreview(index, { title: event.target.value })} /></label>
        <label>Categoria<input value={task.category} list="categories" onChange={(event) => updatePreview(index, { category: event.target.value })} /></label>
        <label>Prioridade<select value={task.priority} onChange={(event) => updatePreview(index, { priority: event.target.value })}><option>baixa</option><option>média</option><option>alta</option></select></label>
        <label className="project-preview-toggle"><input type="checkbox" checked={task.is_project || false} onChange={(event) => updatePreview(index, { is_project: event.target.checked, ...(event.target.checked ? { due_at: null, subtasks: [], project_name: null, directory_name: null } : {}) })} />Projeto principal (sem prazo)</label>
        {!task.is_project && <>
          <label>Projeto (opcional)<input value={task.project_name || ''} onChange={(event) => updatePreview(index, { project_name: event.target.value || null })} placeholder="Nome exato do projeto" /></label>
          <label>Seção (opcional)<input value={task.directory_name || ''} onChange={(event) => updatePreview(index, { directory_name: event.target.value || null })} placeholder="Será criada após confirmar" /></label>
        </>}
        <button className="remove" onClick={() => setPreview((current) => current.filter((_, currentIndex) => currentIndex !== index))}><IconText icon={Trash2}> Remover</IconText></button>
      </m.article>)}
      {directoryPreview.map((directory, index) => <m.article key={`directory-${index}`} layout transition={motionTransitions.enter} variants={motionVariants.listItem} initial="initial" animate="animate" exit="exit">
        <h3><IconText icon={FolderTree}> Sugestão de seção</IconText></h3>
        <label>Projeto<input value={directory.project_name} onChange={(event) => setDirectoryPreview((current) => current.map((item, currentIndex) => currentIndex === index ? { ...item, project_name: event.target.value } : item))} /></label>
        <label>Seção<input value={directory.name} onChange={(event) => setDirectoryPreview((current) => current.map((item, currentIndex) => currentIndex === index ? { ...item, name: event.target.value } : item))} /></label>
        <button className="remove" onClick={() => setDirectoryPreview((current) => current.filter((_, currentIndex) => currentIndex !== index))}><IconText icon={Trash2}> Remover sugestão</IconText></button>
      </m.article>)}
      </AnimatePresence>
      <datalist id="categories">{categories.map((category) => <option key={category.id} value={category.name} />)}</datalist>
      <button onClick={confirm}><IconText icon={Check}> Confirmar e salvar</IconText></button>
    </m.div></LazyMotion>}
    </AnimatePresence>
  </section>
}

function HomeToday({ tasks, categories, projects, onUpdate, onRefresh, completedCheckTaskId }) {
  const [leavingCompletedIds, setLeavingCompletedIds] = useState(() => new Set())
  const [hasCompletedTodayTask, setHasCompletedTodayTask] = useState(false)
  const [completionToast, setCompletionToast] = useState(null)
  const today = format(new Date(), 'yyyy-MM-dd')

  useEffect(() => {
    if (!leavingCompletedIds.size) return undefined
    const timeout = window.setTimeout(() => setLeavingCompletedIds(new Set()), 650)
    return () => window.clearTimeout(timeout)
  }, [leavingCompletedIds])

  useEffect(() => {
    if (!completionToast) return undefined
    const timeout = window.setTimeout(
      () => setCompletionToast(null),
      Math.max(0, completionToast.expiresAt - Date.now()),
    )
    return () => window.clearTimeout(timeout)
  }, [completionToast?.expiresAt])

  const todayTasks = tasks
    .filter((task) => {
      if (task.is_project || !task.due_at) return false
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

  function showCompletionToast(completedTask) {
    setLeavingCompletedIds((current) => new Set(current).add(completedTask.id))
    setHasCompletedTodayTask(true)
    setCompletionToast({ ...completedTask, expiresAt: Date.now() + 5000, undoing: false, error: '' })
  }

  async function undoCompletion() {
    if (!completionToast || completionToast.undoing) return
    setCompletionToast((current) => current && { ...current, undoing: true, error: '' })
    try {
      await onUpdate(completionToast.id, { status: completionToast.previousStatus })
      setLeavingCompletedIds((current) => {
        const next = new Set(current)
        next.delete(completionToast.id)
        return next
      })
      setCompletionToast(null)
    } catch (error) {
      setCompletionToast((current) => current && { ...current, undoing: false, error: error.message })
    }
  }

  return <section className="home-today" aria-labelledby="home-today-title">
    <div className="home-today-heading">
      <div>
        <h1 id="home-today-title"><IconText icon={CalendarDays}> Hoje</IconText></h1>
        <p>Suas tarefas de hoje e as que passaram do prazo.</p>
      </div>
      <span className="home-today-count">{todayTasks.length}</span>
    </div>
    {todayTasks.length === 0 && <p className="home-today-empty">
      {hasCompletedTodayTask ? 'Tudo certo por hoje. Você concluiu suas tarefas.' : 'Tudo em dia. As tarefas de hoje e atrasadas aparecerão aqui.'}
    </p>}
    <LazyMotion features={loadLayoutFeatures}>
      {todayTasks.length > 0 && <DndContext><m.div className="home-today-list" variants={motionVariants.list} initial="initial" animate="animate"><AnimatePresence initial={false}>{todayTasks.map((task) => <m.div key={task.id} className="task-card-layout" layout transition={motionTransitions.enter} variants={motionVariants.listItem} initial="initial" animate="animate" exit="exit"><TaskCard task={task} categories={categories} projects={projects} onUpdate={onUpdate} onRefresh={onRefresh} compact animateCompletedCheck={task.id === completedCheckTaskId} onTaskCompleted={showCompletionToast} /></m.div>)}</AnimatePresence></m.div></DndContext>}
      <AnimatePresence>
        {completionToast && <m.div
          className="home-today-toast"
          initial={{ opacity: 0, y: 12, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 8, scale: 0.98 }}
          transition={motionTransitions.enter}
          role="status"
          aria-live="polite"
        >
          <span>{completionToast.error || `Tarefa concluída: ${completionToast.title}`}</span>
          {!completionToast.error && <button type="button" onClick={undoCompletion} disabled={completionToast.undoing}>
            {completionToast.undoing ? 'Desfazendo…' : 'Desfazer'}
          </button>}
        </m.div>}
      </AnimatePresence>
    </LazyMotion>
  </section>
}

function CalendarView({ tasks, categories, onTaskCreated }) {
  const [month, setMonth] = useState(new Date())
  const [view, setView] = useState('month')
  const [occurrences, setOccurrences] = useState([])
  const [calendarRevision, setCalendarRevision] = useState(0)
  const [selectedDate, setSelectedDate] = useState(null)
  const [newTaskTitle, setNewTaskTitle] = useState('')
  const [newTaskCategoryId, setNewTaskCategoryId] = useState('')
  const [newTaskTime, setNewTaskTime] = useState('')
  const [savingTask, setSavingTask] = useState(false)
  const [taskError, setTaskError] = useState('')
  const navigationDirection = useRef(1)

  useEffect(() => {
    const start = view === 'month' ? startOfMonth(month) : view === 'week' ? startOfWeek(month, { weekStartsOn: 0 }) : month
    const end = view === 'month' ? endOfMonth(month) : view === 'week' ? endOfWeek(month, { weekStartsOn: 0 }) : month
    api(`/api/v1/recurrence/occurrences?start=${format(start, 'yyyy-MM-dd')}&end=${format(end, 'yyyy-MM-dd')}`)
      .then(setOccurrences)
      .catch(() => setOccurrences([]))
  }, [month, view, calendarRevision])

  const start = view === 'month' ? startOfWeek(startOfMonth(month), { weekStartsOn: 0 }) : view === 'week' ? startOfWeek(month, { weekStartsOn: 0 }) : month
  const end = view === 'month' ? endOfWeek(endOfMonth(month), { weekStartsOn: 0 }) : view === 'week' ? endOfWeek(month, { weekStartsOn: 0 }) : month
  const days = eachDayOfInterval({ start, end })

  function movePeriod(direction) {
    navigationDirection.current = direction
    setMonth((current) => view === 'month'
      ? addMonths(current, direction)
      : view === 'week'
        ? addWeeks(current, direction)
        : addDays(current, direction))
  }

  const formattedMonth = format(month, 'MMMM yyyy', { locale: ptBR })
  const periodTitle = formattedMonth.charAt(0).toLocaleUpperCase('pt-BR') + formattedMonth.slice(1)
  const today = format(new Date(), 'yyyy-MM-dd')

  function openTaskForm(day) {
    setSelectedDate(day)
    setNewTaskTitle('')
    setNewTaskCategoryId(String(categories[0]?.id || ''))
    setNewTaskTime('')
    setTaskError('')
  }

  async function createCalendarTask(event) {
    event.preventDefault()
    if (!selectedDate || !newTaskTitle.trim() || !newTaskCategoryId) return
    setSavingTask(true)
    setTaskError('')
    try {
      await api('/api/v1/tasks', {
        method: 'POST',
        body: JSON.stringify({
          title: newTaskTitle.trim(),
          category_id: Number(newTaskCategoryId),
          due_at: `${format(selectedDate, 'yyyy-MM-dd')}T${newTaskTime || '09:00'}:00`,
        }),
      })
      await onTaskCreated()
      setCalendarRevision((revision) => revision + 1)
      setSelectedDate(null)
    } catch (error) {
      setTaskError(error.message)
    } finally {
      setSavingTask(false)
    }
  }

  return <section className="home-calendar"><div className="board-toolbar"><h1><IconText icon={CalendarDays}> Calendário</IconText></h1><h2 className="calendar-period-title">{periodTitle}</h2><div className="calendar-controls">
      <button type="button" className="calendar-nav-button" onClick={() => movePeriod(-1)} aria-label="Período anterior"><ChevronLeft className="ui-icon icon-tone-teal" aria-hidden="true" /></button>
      <button type="button" className="calendar-today-button" onClick={() => { navigationDirection.current = 0; setMonth(new Date()) }}>Hoje</button>
      <button type="button" className="calendar-nav-button" onClick={() => movePeriod(1)} aria-label="Próximo período"><ChevronRight className="ui-icon icon-tone-teal" aria-hidden="true" /></button>
      <select aria-label="Visualização do calendário" value={view} onChange={(event) => { navigationDirection.current = 1; setView(event.target.value) }}>
        <option value="day">Dia</option>
        <option value="week">Semana</option>
        <option value="month">Mês</option>
      </select>
    </div></div>
    <div className="calendar-transition-container"><AnimatePresence initial={false} custom={navigationDirection.current}>
    <CalendarAnimatedFrame key={`${view}-${format(start, 'yyyy-MM-dd')}`} view={view}>{days.map((day) => {
      const dayKey = format(day, 'yyyy-MM-dd')
      const isToday = dayKey === today
      return <section
        key={dayKey}
        className={`calendar-day${!isSameMonth(day, month) ? ' muted' : ''}${isToday ? ' today' : ''}`}
        role="button"
        aria-current={isToday ? 'date' : undefined}
        aria-label={`${format(day, 'EEEE, d MMMM yyyy', { locale: ptBR })}. Clique para criar uma tarefa.`}
        tabIndex={0}
        onClick={() => openTaskForm(day)}
        onKeyDown={(event) => {
          if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) {
            event.preventDefault()
            openTaskForm(day)
          }
        }}
      >
        <h3>{`${format(day, 'EEEE', { locale: ptBR }).slice(0, 3).replace(/^./, (letter) => letter.toLocaleUpperCase('pt-BR'))} ${format(day, 'd')}`}{isToday && <span className="today-label">Hoje</span>}</h3>
        {occurrences.filter((item) => item.occurrence_date === dayKey).map((item) => {
          const task = tasks.find((candidate) => candidate.id === item.task_id)
          const color = task?.category?.color || '#64748b'
          return <article
            key={item.id}
            className={item.completed ? 'calendar-event completed' : 'calendar-event'}
            style={{ '--event-color': color }}
            onClick={(event) => event.stopPropagation()}
            title={task?.category?.name || 'Categoria indisponível'}
          >
            {item.time && <time>{item.time} </time>}{item.title}{item.completed ? ' ✓' : ''}
          </article>
        })}
      </section>
    })}</CalendarAnimatedFrame>
    </AnimatePresence></div>
    <Dialog open={Boolean(selectedDate)} title={selectedDate ? `Nova tarefa — ${format(selectedDate, 'd MMMM yyyy', { locale: ptBR })}` : ''} onClose={() => !savingTask && setSelectedDate(null)}>
      <form className="project-dialog-form" onSubmit={createCalendarTask}>
        <label>Título<input required maxLength={200} autoFocus value={newTaskTitle} onChange={(event) => setNewTaskTitle(event.target.value)} placeholder="Ex.: estudar para a prova" /></label>
        <label>Categoria<select required value={newTaskCategoryId} onChange={(event) => setNewTaskCategoryId(event.target.value)}><option value="">Selecione</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
        <label>Hora (opcional)<input type="time" value={newTaskTime} onChange={(event) => setNewTaskTime(event.target.value)} /></label>
        {taskError && <p className="error">{taskError}</p>}
        <button type="submit" disabled={savingTask || !newTaskCategoryId}>
          {savingTask ? <><SpinnerIcon /> Salvando...</> : <IconText icon={Check}> Salvar tarefa</IconText>}
        </button>
      </form>
    </Dialog>
  </section>
}

function HomeProjectCarousel({ projects, onOpenProject }) {
  const carouselRef = useRef(null)
  const dragRef = useRef({ pointerId: null, startX: 0, startScrollLeft: 0, moved: false, captureTarget: null })
  const suppressClickRef = useRef(false)
  const [dragging, setDragging] = useState(false)
  const activeProjects = projects.filter((project) => project.status !== 'Concluído')

  function startDragging(event) {
    if (event.pointerType !== 'mouse' || event.button !== 0) return
    const captureTarget = event.target.closest('.home-project-card')
    if (!captureTarget) return
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startScrollLeft: carouselRef.current.scrollLeft,
      moved: false,
      captureTarget,
    }
    suppressClickRef.current = false
    captureTarget.setPointerCapture(event.pointerId)
  }

  function dragProjects(event) {
    const drag = dragRef.current
    if (drag.pointerId !== event.pointerId) return
    const distance = event.clientX - drag.startX
    if (Math.abs(distance) > 5) {
      drag.moved = true
      setDragging(true)
    }
    if (drag.moved) carouselRef.current.scrollLeft = drag.startScrollLeft - distance
  }

  function stopDragging(event) {
    const drag = dragRef.current
    if (drag.pointerId !== event.pointerId) return
    suppressClickRef.current = drag.moved
    dragRef.current.pointerId = null
    setDragging(false)
    if (drag.captureTarget?.hasPointerCapture(event.pointerId)) {
      drag.captureTarget.releasePointerCapture(event.pointerId)
    }
    drag.captureTarget = null
    if (drag.moved) window.setTimeout(() => { suppressClickRef.current = false }, 300)
  }

  function preventClickAfterDrag(event) {
    if (!suppressClickRef.current) return
    event.preventDefault()
    event.stopPropagation()
    suppressClickRef.current = false
  }

  function scrollProjects(direction) {
    const carousel = carouselRef.current
    if (!carousel) return
    const card = carousel.querySelector('.home-project-card')
    if (!card) return
    const gap = Number.parseFloat(getComputedStyle(carousel).columnGap) || 0
    carousel.scrollBy({ left: direction * (card.getBoundingClientRect().width + gap), behavior: 'smooth' })
  }

  const projectCards = activeProjects.map((project) => {
    const projectTasks = [
      ...project.tasks,
      ...project.directories.flatMap((directory) => directory.tasks),
    ]
    const taskCount = projectTasks.length
    const completedCount = projectTasks.filter((task) => task.status === 'Concluído').length
    const progress = taskCount ? Math.round((completedCount / taskCount) * 100) : 0
    const projectComplete = taskCount > 0 && completedCount === taskCount

    return <m.button
      type="button"
      key={project.id}
      layout
      layoutId={`home-project-${project.id}`}
      transition={motionTransitions.button}
      variants={motionVariants.listItem}
      initial="initial"
      animate="animate"
      exit="exit"
      whileHover={{ y: -2 }}
      whileTap={{ scale: 0.97 }}
      className="home-project-card"
      style={{
        '--category-color': project.category.color,
        '--project-progress-color': projectComplete ? '#16a34a' : project.category.color,
      }}
      onClick={() => onOpenProject(project.id)}
      aria-label={`Abrir projeto ${project.title}, ${completedCount} de ${taskCount} tarefas concluídas`}
    >
      <span className="home-project-card-category">{project.category.name}</span>
      <strong>{project.title}</strong>
      {project.description && <span className="home-project-card-description">{project.description}</span>}
      <ProjectNextTask tasks={projectTasks} className="home-project-card-next-task" />
      <span className="home-project-card-footer">
        <span className="home-project-progress-label">{completedCount} de {taskCount} concluídas</span>
        <span
          className="home-project-progress-track"
          role="progressbar"
          aria-label={`Tarefas concluídas de ${project.title}`}
          aria-valuemin={0}
          aria-valuemax={taskCount || 1}
          aria-valuenow={completedCount}
          aria-valuetext={`${completedCount} de ${taskCount} tarefas concluídas`}
        >
          <m.span className="home-project-progress-fill" initial={{ scaleX: 0 }} animate={{ scaleX: progress / 100 }} transition={motionTransitions.progress} />
        </span>
      </span>
    </m.button>
  })

  return <section className="home-projects" aria-labelledby="home-projects-title">
    <div className="home-projects-heading">
      <div>
        <h1 id="home-projects-title"><IconText icon={Folder}> Projetos</IconText></h1>
        <p>Acompanhe seus projetos e acesse suas tarefas.</p>
      </div>
      {activeProjects.length > 1 && <div className="home-projects-controls">
        <button type="button" onClick={() => scrollProjects(-1)} aria-label="Ver projetos anteriores"><ChevronLeft className="ui-icon icon-tone-violet" aria-hidden="true" /></button>
        <button type="button" onClick={() => scrollProjects(1)} aria-label="Ver próximos projetos"><ChevronRight className="ui-icon icon-tone-violet" aria-hidden="true" /></button>
      </div>}
    </div>
    {activeProjects.length === 0
      ? <p className="home-projects-empty">Nenhum projeto em andamento.</p>
      : activeProjects.length === 1
        ? <LazyMotion features={loadLayoutFeatures}><div className="home-project-grid" aria-label="Projetos ativos"><AnimatePresence initial={false}>{projectCards}</AnimatePresence></div></LazyMotion>
        : <div
          className={`home-project-carousel${dragging ? ' dragging' : ''}`}
          ref={carouselRef}
          aria-label="Carrossel de projetos"
          onPointerDown={startDragging}
          onPointerMove={dragProjects}
          onPointerUp={stopDragging}
          onPointerCancel={stopDragging}
          onClickCapture={preventClickAfterDrag}
          onDragStart={(event) => event.preventDefault()}
        >
          <LazyMotion features={loadLayoutFeatures}><AnimatePresence initial={false}>{projectCards}</AnimatePresence></LazyMotion>
        </div>}
  </section>
}

function ProjectTaskRow({ project, task, categories, onRefresh, onError }) {
  const completed = task.status === 'Concluído'
  const shouldReduceMotion = useReducedMotion()
  const [dialogOpen, setDialogOpen] = useState(false)
  const [error, setError] = useState('')
  const [savingStatus, setSavingStatus] = useState(false)
  const taskNameButtonRef = useRef(null)
  const dialogWasOpen = useRef(false)
  const wasCompleted = useRef(completed)
  const justCompleted = completed && !wasCompleted.current
  const taskDueDate = task.due_at?.slice(0, 10)
  const taskOverdue = Boolean(taskDueDate && taskDueDate < localDateToday() && !completed)
  const taskDueLabel = taskDueDate
    ? formatProjectTaskDueDate(taskDueDate, task.due_at.slice(11, 16))
    : null
  const priorityColor = PRIORITIES.find((item) => item.value === task.priority)?.color || '#64748b'

  useEffect(() => {
    wasCompleted.current = completed
  }, [completed])

  useEffect(() => {
    if (dialogOpen) {
      dialogWasOpen.current = true
    } else if (dialogWasOpen.current) {
      dialogWasOpen.current = false
      requestAnimationFrame(() => taskNameButtonRef.current?.focus())
    }
  }, [dialogOpen])

  async function setTaskStatus(status) {
    setError('')
    setSavingStatus(true)
    try {
      await api(`/api/v1/tasks/${task.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      })
      await onRefresh()
    } catch (requestError) {
      setError(requestError.message)
      onError(requestError.message)
    } finally {
      setSavingStatus(false)
    }
  }

  return <>
    <m.li
      layout
      transition={motionTransitions.enter}
      variants={motionVariants.listItem}
      initial="initial"
      animate="animate"
      exit="exit"
      className={completed ? 'completed' : ''}
    >
      <button
        type="button"
        className={completed ? 'task-completion-toggle completed' : 'task-completion-toggle'}
        onClick={() => setTaskStatus(completed ? 'A fazer' : 'Concluído')}
        disabled={savingStatus}
        aria-label={`${completed ? 'Desmarcar' : 'Marcar'} ${task.title} como concluída`}
        aria-pressed={completed}
      >
        <m.span
          key={completed ? 'completed' : 'pending'}
          initial={justCompleted && !shouldReduceMotion ? { scale: 0, rotate: -25 } : false}
          animate={{ scale: 1, rotate: 0 }}
          transition={motionTransitions.pop}
        ><Check className="ui-icon" aria-hidden="true" /></m.span>
      </button>
      <button
        ref={taskNameButtonRef}
        type="button"
        className="project-task-name"
        onClick={() => { setError(''); setDialogOpen(true) }}
        aria-label={`Opções da tarefa: ${task.title}${taskDueLabel ? `, prazo ${taskDueLabel}` : ''}, prioridade ${task.priority}`}
      >
        <span className="project-task-title">{task.title}</span>
        <span className="project-task-row-meta">
          {taskDueLabel && <small className={`project-task-due-chip${taskOverdue ? ' overdue' : ''}`}>{taskDueLabel}</small>}
          <span className="project-task-priority-dot" style={{ '--priority-color': priorityColor }} role="img" aria-label={`Prioridade ${task.priority}`} title={`Prioridade ${task.priority}`} />
        </span>
      </button>
    </m.li>
    {dialogOpen && <TaskEditorPanel
      project={project}
      task={task}
      categories={categories}
      onRefresh={onRefresh}
      onError={onError}
      onClose={() => setDialogOpen(false)}
      initialError={error}
    />}
  </>
}

function formatProjectTaskDueDate(date, time) {
  const today = localDateToday()
  if (date === today) return `Hoje, ${time}`
  if (date === format(addDays(new Date(), 1), 'yyyy-MM-dd')) return 'Amanhã'
  const formattedDate = format(new Date(`${date}T12:00:00`), 'EEE, d MMM', { locale: ptBR })
  return formattedDate.charAt(0).toLocaleUpperCase('pt-BR') + formattedDate.slice(1).replace(/\./g, '')
}

function TaskStatusPicker({ value, onChange }) {
  const optionRefs = useRef([])

  function handleKeyDown(event, index) {
    let nextIndex = index
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') nextIndex = (index + 1) % STATUSES.length
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') nextIndex = (index - 1 + STATUSES.length) % STATUSES.length
    else if (event.key === 'Home') nextIndex = 0
    else if (event.key === 'End') nextIndex = STATUSES.length - 1
    else return
    event.preventDefault()
    onChange(STATUSES[nextIndex])
    optionRefs.current[nextIndex]?.focus()
  }

  return <div className="project-task-editor-control">
    <span className="project-task-editor-label">Status</span>
    <div className="task-status-segmented" role="radiogroup" aria-label="Status">
      {STATUSES.map((status, index) => <button
        key={status}
        ref={(element) => { optionRefs.current[index] = element }}
        type="button"
        role="radio"
        aria-checked={value === status}
        tabIndex={value === status ? 0 : -1}
        className={value === status ? 'active' : ''}
        onClick={() => onChange(status)}
        onKeyDown={(event) => handleKeyDown(event, index)}
      >{status}</button>)}
    </div>
  </div>
}

function ChoiceChips({ label, value, options, onChange, allowEmpty = false, className = '' }) {
  const optionRefs = useRef([])

  function handleKeyDown(event, index) {
    let nextIndex = index
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') nextIndex = (index + 1) % options.length
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') nextIndex = (index - 1 + options.length) % options.length
    else if (event.key === 'Home') nextIndex = 0
    else if (event.key === 'End') nextIndex = options.length - 1
    else return
    event.preventDefault()
    onChange(options[nextIndex].value)
    optionRefs.current[nextIndex]?.focus()
  }

  return <div className={`project-task-editor-control ${className}`}>
    <span className="project-task-editor-label">{label}</span>
    <div className="project-choice-chips" role="radiogroup" aria-label={label}>
      {options.map((option, index) => {
        const selected = value === option.value
        return <button
          key={option.value}
          ref={(element) => { optionRefs.current[index] = element }}
          type="button"
          role="radio"
          aria-checked={selected}
          tabIndex={selected || (!value && index === 0) ? 0 : -1}
          className={selected ? 'active' : ''}
          onClick={() => onChange(allowEmpty && selected ? '' : option.value)}
          onKeyDown={(event) => handleKeyDown(event, index)}
        >
          {option.color && <span className="project-choice-dot" style={{ '--choice-color': option.color }} aria-hidden="true" />}
          {option.label}
        </button>
      })}
    </div>
  </div>
}

function ChoicePicker({ label, options, value, onChange }) {
  const labelId = useId()
  const pickerRef = useRef(null)
  const triggerRef = useRef(null)
  const optionRefs = useRef([])
  const [open, setOpen] = useState(false)
  const selectedIndex = options.findIndex((option) => String(option.id) === value)
  const activeIndex = selectedIndex < 0 ? 0 : selectedIndex
  const selectedOption = options[activeIndex]

  useEffect(() => {
    if (!open) return
    function closePicker(event) {
      if (event.type === 'keydown' && event.key === 'Escape') {
        event.stopPropagation()
        setOpen(false)
        triggerRef.current?.focus()
      } else if (event.type === 'pointerdown' && !pickerRef.current?.contains(event.target)) {
        setOpen(false)
      }
    }
    document.addEventListener('pointerdown', closePicker)
    document.addEventListener('keydown', closePicker)
    return () => {
      document.removeEventListener('pointerdown', closePicker)
      document.removeEventListener('keydown', closePicker)
    }
  }, [open])

  function openPicker() {
    setOpen(true)
    requestAnimationFrame(() => optionRefs.current[activeIndex]?.focus())
  }

  function moveFocus(event, index) {
    let nextIndex = index
    if (event.key === 'ArrowDown') nextIndex = (index + 1) % options.length
    else if (event.key === 'ArrowUp') nextIndex = (index - 1 + options.length) % options.length
    else if (event.key === 'Home') nextIndex = 0
    else if (event.key === 'End') nextIndex = options.length - 1
    else return
    event.preventDefault()
    optionRefs.current[nextIndex]?.focus()
  }

  function selectOption(option) {
    onChange(String(option.id))
    setOpen(false)
    triggerRef.current?.focus()
  }

  return <div
    className="project-task-editor-control section-picker"
    ref={pickerRef}
    onBlur={(event) => {
      if (!pickerRef.current?.contains(event.relatedTarget)) setOpen(false)
    }}
  >
    <span className="project-task-editor-label" id={labelId}>{label}</span>
    <button
      ref={triggerRef}
      type="button"
      className="section-picker-trigger"
      aria-labelledby={labelId}
      aria-haspopup="listbox"
      aria-expanded={open}
      onClick={() => open ? setOpen(false) : openPicker()}
      onKeyDown={(event) => {
        if (event.key === 'ArrowDown' && !open) {
          event.preventDefault()
          openPicker()
        }
      }}
    >
      <span className="project-picker-value">
        {selectedOption?.color && <span className="project-choice-dot" style={{ '--choice-color': selectedOption.color }} aria-hidden="true" />}
        {selectedOption?.name}
      </span>
      <ChevronDown className="ui-icon" aria-hidden="true" />
    </button>
    {open && <div className="section-picker-options" role="listbox" aria-labelledby={labelId}>
      {options.map((option, index) => <button
        key={option.id || 'none'}
        ref={(element) => { optionRefs.current[index] = element }}
        type="button"
        role="option"
        aria-selected={value === String(option.id)}
        onClick={() => selectOption(option)}
        onKeyDown={(event) => moveFocus(event, index)}
      >
        {option.color && <span className="project-choice-dot" style={{ '--choice-color': option.color }} aria-hidden="true" />}
        {option.name}
      </button>)}
    </div>}
  </div>
}

function SectionPicker({ directories, value, onChange }) {
  return <ChoicePicker
    label="Seção"
    options={[{ id: '', name: 'Sem seção' }, ...directories]}
    value={value}
    onChange={onChange}
  />
}

const WEEKDAYS = [
  { value: 1, label: 'Seg' },
  { value: 2, label: 'Ter' },
  { value: 3, label: 'Qua' },
  { value: 4, label: 'Qui' },
  { value: 5, label: 'Sex' },
  { value: 6, label: 'Sáb' },
  { value: 7, label: 'Dom' },
]

function localDateToday() {
  return format(new Date(), 'yyyy-MM-dd')
}

function getNextProjectTask(tasks) {
  return tasks
    .filter((task) => task.status !== 'Concluído')
    .sort((left, right) => {
      if (left.due_at && right.due_at) {
        return left.due_at.localeCompare(right.due_at) || left.title.localeCompare(right.title, 'pt-BR')
      }
      if (left.due_at) return -1
      if (right.due_at) return 1
      return left.title.localeCompare(right.title, 'pt-BR')
    })[0]
}

function ProjectNextTask({ tasks, className = '' }) {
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

function TaskEditorPanel({ project = null, task, categories, onRefresh, onError, onClose, initialError = '', layoutId, onTaskCompleted }) {
  const formRef = useRef(null)
  const descriptionRef = useRef(null)
  const formId = useId()
  const [isMobile, setIsMobile] = useState(false)
  const [title, setTitle] = useState(task.title)
  const [description, setDescription] = useState(task.description || '')
  const [newSubtaskTitle, setNewSubtaskTitle] = useState('')
  const [status, setStatus] = useState(task.status)
  const [persistedStatus, setPersistedStatus] = useState(task.status)
  const [directoryId, setDirectoryId] = useState(task.directory_id ? String(task.directory_id) : '')
  const [categoryId, setCategoryId] = useState(String(task.category_id))
  const [priority, setPriority] = useState(task.priority)
  const [dueDate, setDueDate] = useState(task.due_at?.slice(0, 10) || '')
  const [dueTime, setDueTime] = useState(task.due_at?.slice(11, 16) || '')
  const [estimatedMinutes, setEstimatedMinutes] = useState(task.estimated_minutes ? String(task.estimated_minutes) : '')
  const [subtasks, setSubtasks] = useState(() => (task.subtasks || []).map((subtask) => ({ ...subtask, key: `existing-${subtask.id}` })))
  const [repeatMode, setRepeatMode] = useState('none')
  const [recurrenceExpanded, setRecurrenceExpanded] = useState(false)
  const [repeatInterval, setRepeatInterval] = useState('1')
  const [repeatWeekdays, setRepeatWeekdays] = useState([])
  const [repeatStartDate, setRepeatStartDate] = useState(task.due_at?.slice(0, 10) || localDateToday())
  const [repeatEndDate, setRepeatEndDate] = useState('')
  const [recurrenceRule, setRecurrenceRule] = useState(null)
  const [initialRecurrence, setInitialRecurrence] = useState(null)
  const [loadingRecurrence, setLoadingRecurrence] = useState(true)
  const [recurrenceLoadFailed, setRecurrenceLoadFailed] = useState(false)
  const [saving, setSaving] = useState(false)
  const [transitioningStatus, setTransitioningStatus] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState(initialError)
  const [nextSubtaskKey, setNextSubtaskKey] = useState(0)
  const completedSubtaskCount = subtasks.filter((subtask) => subtask.completed).length

  useEffect(() => {
    const textarea = descriptionRef.current
    if (!textarea) return
    textarea.style.height = 'auto'
    textarea.style.height = `${textarea.scrollHeight}px`
  }, [description])

  useEffect(() => {
    const mediaQuery = window.matchMedia('(max-width: 760px)')
    const updateLayout = () => setIsMobile(mediaQuery.matches)
    updateLayout()
    mediaQuery.addEventListener('change', updateLayout)
    return () => mediaQuery.removeEventListener('change', updateLayout)
  }, [])

  useEffect(() => {
    let active = true
    api(`/api/v1/recurrence/tasks/${task.id}/rule`)
      .then((rule) => {
        if (!active) return
        setRecurrenceRule(rule)
        if (!rule) {
          const startDate = task.due_at?.slice(0, 10) || localDateToday()
          setRepeatStartDate(startDate)
          setInitialRecurrence({
            mode: 'none',
            interval: '1',
            weekdays: [],
            startDate,
            endDate: '',
          })
          return
        }
        const weekdays = rule.weekdays?.length
          ? rule.weekdays
          : rule.kind === 'weekly'
            ? [new Date(`${rule.start_date}T12:00:00`).getDay() || 7]
            : []
        const mode = rule.kind === 'daily' ? 'daily'
          : rule.kind === 'weekly' ? 'weekly'
          : rule.kind === 'monthly' ? 'monthly'
            : rule.kind === 'every_n_days' ? 'every_n_days'
              : weekdays.length === 5 && weekdays.every((day, index) => day === index + 1) ? 'weekdays'
                : 'selected_weekdays'
        const interval = String(rule.interval || 1)
        const startDate = rule.start_date
        const endDate = rule.end_date || ''
        setRepeatMode(mode)
        setRepeatInterval(interval)
        setRepeatWeekdays(weekdays)
        setRepeatStartDate(startDate)
        setRepeatEndDate(endDate)
        setInitialRecurrence({ mode, interval, weekdays, startDate, endDate })
      })
      .catch((requestError) => {
        if (active) {
          setRecurrenceLoadFailed(true)
          setError(`Não foi possível carregar a repetição: ${requestError.message}`)
        }
      })
      .finally(() => {
        if (active) setLoadingRecurrence(false)
      })
    return () => { active = false }
  }, [task.id])

  function toggleWeekday(day) {
    setRepeatWeekdays((current) => current.includes(day)
      ? current.filter((value) => value !== day)
      : [...current, day].sort((a, b) => a - b))
  }

  function updateSubtask(key, patch) {
    setSubtasks((current) => current.map((subtask) => subtask.key === key ? { ...subtask, ...patch } : subtask))
  }

  function addSubtask(subtaskTitle) {
    const trimmedTitle = subtaskTitle.trim()
    if (!trimmedTitle) return false
    setSubtasks((current) => [...current, { key: `new-${nextSubtaskKey}`, title: trimmedTitle, completed: false }])
    setNextSubtaskKey((value) => value + 1)
    setNewSubtaskTitle('')
    return true
  }

  function recurrencePayload() {
    const weekdays = repeatMode === 'weekdays' ? [1, 2, 3, 4, 5]
      : repeatMode === 'selected_weekdays' ? repeatWeekdays : []
    return {
      kind: repeatMode === 'weekdays' || repeatMode === 'selected_weekdays' ? 'weekdays' : repeatMode,
      interval: ['every_n_days', 'weekly'].includes(repeatMode) ? Number(repeatInterval) : 1,
      weekdays,
      start_date: repeatStartDate || dueDate || localDateToday(),
      end_date: repeatEndDate || null,
    }
  }

  const originalTask = useRef(task).current
  const subtasksChanged = subtasks.length !== (originalTask.subtasks || []).length
    || subtasks.some((subtask, index) => {
      const original = originalTask.subtasks?.[index]
      return !original
        || subtask.id !== original.id
        || subtask.title !== original.title
        || subtask.completed !== original.completed
    })
  const recurrenceChanged = initialRecurrence !== null && (
    repeatMode !== initialRecurrence.mode
    || (repeatMode !== 'none' && (
      repeatInterval !== initialRecurrence.interval
      || repeatWeekdays.join(',') !== initialRecurrence.weekdays.join(',')
      || repeatStartDate !== initialRecurrence.startDate
      || repeatEndDate !== initialRecurrence.endDate
    ))
  )
  const hasChanges = title !== originalTask.title
    || description !== (originalTask.description || '')
    || status !== persistedStatus
    || directoryId !== (originalTask.directory_id ? String(originalTask.directory_id) : '')
    || categoryId !== String(originalTask.category_id)
    || priority !== originalTask.priority
    || dueDate !== (originalTask.due_at?.slice(0, 10) || '')
    || dueTime !== (originalTask.due_at?.slice(11, 16) || '')
    || Number(estimatedMinutes || 0) !== originalTask.estimated_minutes
    || subtasksChanged
    || Boolean(newSubtaskTitle.trim())
    || recurrenceChanged
  const selectedDirectoryName = project?.directories.find((directory) => String(directory.id) === directoryId)?.name
  const repeatModeLabel = REPEAT_MODE_OPTIONS.find((option) => option.value === repeatMode)?.label || 'Não repetir'
  const dueDateShortcuts = [
    { label: 'Hoje', date: localDateToday() },
    { label: 'Amanhã', date: format(addDays(new Date(), 1), 'yyyy-MM-dd') },
    { label: 'Próxima semana', date: format(addDays(new Date(), 7), 'yyyy-MM-dd') },
  ]

  function closeEditor() {
    if (saving || transitioningStatus || deleting) return
    if (hasChanges && !window.confirm('Há alterações não salvas. Deseja fechar sem salvar?')) return
    onClose()
  }

  function saveWithShortcut() {
    if (saving || transitioningStatus || deleting || loadingRecurrence || recurrenceLoadFailed || !hasChanges) return
    formRef.current?.requestSubmit()
  }

  async function save(event) {
    event?.preventDefault()
    if (!event && !formRef.current?.reportValidity()) return
    setError('')
    if (!hasChanges) return
    if (!title.trim()) {
      setError('Informe um título para a tarefa.')
      return
    }
    if (repeatMode === 'selected_weekdays' && !repeatWeekdays.length) {
      setError('Selecione pelo menos um dia da semana.')
      return
    }
    if (subtasks.some((subtask) => !subtask.title.trim())) {
      setError('Preencha ou remova os itens sem título da checklist.')
      return
    }
    setSaving(true)
    try {
      const subtasksToSave = [
        ...subtasks,
        ...(newSubtaskTitle.trim() ? [{ title: newSubtaskTitle.trim(), completed: false }] : []),
      ]
      await api(`/api/v1/tasks/${task.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim() || null,
          status,
          category_id: Number(categoryId),
          priority,
          due_at: dueDate ? `${dueDate}T${dueTime || '09:00'}:00` : null,
          estimated_minutes: Number(estimatedMinutes || 0),
          subtasks: subtasksToSave
            .filter((subtask) => subtask.title.trim())
            .map(({ id, title: subtaskTitle, completed: isCompleted }) => ({
              ...(id ? { id } : {}),
              title: subtaskTitle.trim(),
              completed: isCompleted,
            })),
        }),
      })
      if (task.status !== 'Concluído' && status === 'Concluído') {
        onTaskCompleted?.({ id: task.id, title: title.trim(), previousStatus: task.status })
      }
      if (project && directoryId !== (task.directory_id ? String(task.directory_id) : '')) {
        await api(`/api/v1/projects/${project.id}/tasks/${task.id}/location`, {
          method: 'PATCH',
          body: JSON.stringify({ directory_id: directoryId ? Number(directoryId) : null }),
        })
      }

      if (repeatMode === 'none') {
        if (recurrenceRule) await api(`/api/v1/recurrence/rules/${recurrenceRule.id}`, { method: 'DELETE' })
      } else {
        if (['weekdays', 'selected_weekdays'].includes(repeatMode) && recurrencePayload().weekdays.length === 0) {
          throw new Error('Selecione pelo menos um dia da semana.')
        }
        const endpoint = recurrenceRule
          ? `/api/v1/recurrence/rules/${recurrenceRule.id}`
          : `/api/v1/recurrence/tasks/${task.id}/rules`
        const rule = await api(endpoint, {
          method: recurrenceRule ? 'PATCH' : 'POST',
          body: JSON.stringify(recurrencePayload()),
        })
        if (!recurrenceRule && rule?.id) setRecurrenceRule(rule)
      }
      await onRefresh()
      onClose()
    } catch (requestError) {
      setError(requestError.message)
      onError(requestError.message)
    } finally {
      setSaving(false)
    }
  }

  async function transitionTaskStatus() {
    const nextStatus = status === 'A fazer'
      ? 'Em andamento'
      : status === 'Em andamento'
        ? 'Concluído'
        : 'A fazer'
    setError('')
    setTransitioningStatus(true)
    try {
      await api(`/api/v1/tasks/${task.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      })
      if (task.status !== 'Concluído' && nextStatus === 'Concluído') {
        onTaskCompleted?.({ id: task.id, title: task.title, previousStatus: task.status })
      }
      setStatus(nextStatus)
      setPersistedStatus(nextStatus)
      await onRefresh()
      onClose()
    } catch (requestError) {
      setError(requestError.message)
      onError(requestError.message)
    } finally {
      setTransitioningStatus(false)
    }
  }

  async function deleteTask() {
    if (!window.confirm(`Excluir a tarefa "${task.title}"? Esta ação não pode ser desfeita.`)) return
    setError('')
    setDeleting(true)
    try {
      await api(`/api/v1/tasks/${task.id}`, { method: 'DELETE' })
      await onRefresh()
      onClose()
    } catch (requestError) {
      setError(requestError.message)
      onError(requestError.message)
    } finally {
      setDeleting(false)
    }
  }

  return <Dialog
    open
    title={<input
      className="project-task-title-input"
      type="text"
      form={formId}
      required
      maxLength={200}
      aria-label="Título da tarefa"
      value={title}
      onChange={(event) => setTitle(event.target.value)}
    />}
    subtitle={<span aria-label="Localização da tarefa">
      <span>{project?.title || 'Cortex'}</span>
      {selectedDirectoryName && <> <span aria-hidden="true">›</span> <span>{selectedDirectoryName}</span></>}
    </span>}
    onClose={closeEditor}
    onSaveShortcut={saveWithShortcut}
    presentation="drawer"
    mobile={isMobile}
    layoutId={layoutId}
  >
    <form id={formId} ref={formRef} className="project-task-editor-form" onSubmit={save}>
      <TaskStatusPicker value={status} onChange={setStatus} />
      <section className="project-task-editor-section" aria-labelledby={`${formId}-due-heading`}>
        <h3 id={`${formId}-due-heading`} className="project-task-editor-section-title">Prazo</h3>
        <div className="project-due-date-shortcuts" role="group" aria-label="Atalhos de prazo">
          {dueDateShortcuts.map((shortcut) => <button
            key={shortcut.label}
            type="button"
            className={dueDate === shortcut.date ? 'active' : ''}
            aria-pressed={dueDate === shortcut.date}
            onClick={() => setDueDate(shortcut.date)}
          >{shortcut.label}</button>)}
        </div>
        <div className="project-task-editor-grid">
          <label>Data<input type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} /></label>
          <label>Hora<input type="time" value={dueTime} onChange={(event) => setDueTime(event.target.value)} disabled={!dueDate} /></label>
        </div>
      </section>
      <ChoiceChips label="Prioridade" value={priority} options={PRIORITIES} onChange={setPriority} />
      <ChoicePicker
        label="Categoria"
        options={categories.map((category) => ({ id: String(category.id), name: category.name, color: category.color }))}
        value={categoryId}
        onChange={setCategoryId}
      />
      {project && <SectionPicker directories={project.directories} value={directoryId} onChange={setDirectoryId} />}
      <ChoiceChips
        className="project-task-estimate"
        label="Tempo estimado"
        value={estimatedMinutes}
        options={ESTIMATED_TIME_OPTIONS}
        onChange={setEstimatedMinutes}
        allowEmpty
      />
      <label>Descrição ou notas<textarea
        ref={descriptionRef}
        className="project-task-description"
        rows="3"
        value={description}
        onChange={(event) => setDescription(event.target.value)}
      /></label>
      <section className="project-task-editor-section" aria-labelledby={`${formId}-checklist-heading`}>
        <div className="project-task-checklist-heading">
          <h3 id={`${formId}-checklist-heading`} className="project-task-editor-section-title">Checklist</h3>
          <span aria-label={`${completedSubtaskCount} de ${subtasks.length} itens concluídos`}>{completedSubtaskCount}/{subtasks.length}</span>
        </div>
        <div className="project-subtask-editor-list">
          {subtasks.map((subtask) => <div className="project-subtask-editor-row" key={subtask.key}>
            <input type="checkbox" aria-label={`Marcar ${subtask.title || 'subtarefa'} como concluída`} checked={subtask.completed} onChange={(event) => updateSubtask(subtask.key, { completed: event.target.checked })} />
            <input aria-label="Título da subtarefa" maxLength={200} value={subtask.title} onChange={(event) => updateSubtask(subtask.key, { title: event.target.value })} placeholder="Item da checklist" />
            <button type="button" className="project-subtask-remove" aria-label="Remover item da checklist" onClick={() => setSubtasks((current) => current.filter((item) => item.key !== subtask.key))}><Trash2 className="ui-icon" aria-hidden="true" /></button>
          </div>)}
        </div>
        <input
          className="project-subtask-new-input"
          aria-label="Adicionar item à checklist"
          maxLength={200}
          value={newSubtaskTitle}
          onChange={(event) => setNewSubtaskTitle(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              addSubtask(newSubtaskTitle)
            }
          }}
          placeholder="Digite um item e pressione Enter"
        />
      </section>
      <section className="project-task-editor-section project-task-recurrence" aria-label="Repetição">
        <button
          type="button"
          className="project-task-recurrence-toggle"
          aria-expanded={recurrenceExpanded}
          aria-controls={`${formId}-recurrence-options`}
          disabled={loadingRecurrence || recurrenceLoadFailed}
          onClick={() => setRecurrenceExpanded((expanded) => !expanded)}
        >
          <span><strong>Repetir:</strong> {loadingRecurrence ? 'Carregando...' : recurrenceLoadFailed ? 'Indisponível' : repeatModeLabel}</span>
          <ChevronDown className={`ui-icon disclosure-arrow${recurrenceExpanded ? ' expanded' : ''}`} aria-hidden="true" />
        </button>
        {recurrenceExpanded && <div id={`${formId}-recurrence-options`} className="project-task-recurrence-options">
          {loadingRecurrence
            ? <p role="status">Carregando regra de repetição...</p>
            : <>
            <label>Frequência<select value={repeatMode} onChange={(event) => setRepeatMode(event.target.value)}>
              {REPEAT_MODE_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select></label>
            {repeatMode === 'selected_weekdays' && <div className="project-weekday-picker" aria-label="Dias da semana">
              {WEEKDAYS.map((day) => <label key={day.value}><input type="checkbox" checked={repeatWeekdays.includes(day.value)} onChange={() => toggleWeekday(day.value)} />{day.label}</label>)}
            </div>}
            {repeatMode === 'weekly' && <p className="project-editor-help">Repete no dia da semana escolhido pela data de início.</p>}
            {['every_n_days', 'weekly'].includes(repeatMode) && <label>{repeatMode === 'weekly' ? 'Intervalo em semanas' : 'Intervalo em dias'}<input type="number" min="1" max="365" required value={repeatInterval} onChange={(event) => setRepeatInterval(event.target.value)} /></label>}
            {repeatMode !== 'none' && <div className="project-task-editor-grid">
              <label>Começa em<input type="date" required value={repeatStartDate} onChange={(event) => setRepeatStartDate(event.target.value)} /></label>
              <label>Termina em (opcional)<input type="date" min={repeatStartDate} value={repeatEndDate} onChange={(event) => setRepeatEndDate(event.target.value)} /></label>
            </div>}
          </>}
        </div>}
      </section>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="project-task-editor-actions">
        <button type="button" className="project-task-delete-button" onClick={deleteTask} disabled={deleting || saving || transitioningStatus}>
          {deleting ? <><SpinnerIcon tone="icon-tone-red" /> Excluindo...</> : 'Excluir'}
        </button>
        <span className="project-task-editor-spacer" />
        <button type="button" className="project-task-status-action" onClick={transitionTaskStatus} disabled={transitioningStatus || saving || deleting}>
          {transitioningStatus
            ? <><SpinnerIcon tone="icon-tone-violet" /> Atualizando...</>
            : status === 'A fazer'
              ? <IconText icon={Play}> Iniciar</IconText>
              : status === 'Em andamento'
                ? <IconText icon={Check}> Concluir</IconText>
                : <IconText icon={RotateCcw}> Reabrir</IconText>}
        </button>
        <button type="button" className="project-task-cancel-button" onClick={closeEditor} disabled={saving || transitioningStatus}>Cancelar</button>
        <button
          type="submit"
          className={`project-task-save-button${!hasChanges ? ' unchanged' : ''}`}
          disabled={saving || transitioningStatus || loadingRecurrence || recurrenceLoadFailed || !hasChanges}
          title={!hasChanges ? 'Faça uma alteração para salvar' : undefined}
        >
          {saving ? <><SpinnerIcon tone="icon-tone-violet" /> Salvando...</> : <IconText icon={Check}> Salvar</IconText>}
        </button>
      </div>
    </form>
  </Dialog>
}

function ProjectTaskList({ project, tasks, categories, onRefresh, onError }) {
  const completedListId = useId()
  const [completedExpanded, setCompletedExpanded] = useState(false)
  const pendingTasks = tasks.filter((task) => task.status !== 'Concluído')
  const completedTasks = tasks.filter((task) => task.status === 'Concluído')

  function renderTasks(taskList) {
    if (!taskList.length) return null
    return <ul className="project-task-list"><AnimatePresence initial={false}>{taskList.map((task) => <ProjectTaskRow key={task.id} project={project} task={task} categories={categories} onRefresh={onRefresh} onError={onError} />)}</AnimatePresence></ul>
  }

  return <>
    {renderTasks(pendingTasks)}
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
      <div id={completedListId} hidden={!completedExpanded}>
        {renderTasks(completedTasks)}
      </div>
    </>}
  </>
}

function ProjectTaskForm({ projectId, directoryId = null, onAdded, buttonLabel = 'Adicionar tarefa' }) {
  const [dialogOpen, setDialogOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [date, setDate] = useState('')
  const [time, setTime] = useState('')
  const [error, setError] = useState('')
  const [savingInline, setSavingInline] = useState(false)

  async function submit(event) {
    event.preventDefault()
    setError('')
    if (!title.trim()) return
    if (directoryId) setSavingInline(true)
    try {
      await api(directoryId
        ? `/api/v1/projects/${projectId}/directories/${directoryId}/tasks`
        : `/api/v1/projects/${projectId}/tasks`, {
        method: 'POST',
        body: JSON.stringify({
          title: title.trim(),
          due_at: date ? `${date}T${time || '09:00'}:00` : null,
        }),
      })
      await onAdded()
      setTitle('')
      setDate('')
      setTime('')
      if (!directoryId) setDialogOpen(false)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      if (directoryId) setSavingInline(false)
    }
  }

  if (directoryId) {
    return <form className="project-inline-task-form" onSubmit={submit}>
      <input
        aria-label="Adicionar tarefa à seção"
        maxLength={200}
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        placeholder="+ Adicionar tarefa"
        disabled={savingInline}
      />
      {error && <p className="error" role="alert">{error}</p>}
    </form>
  }

  return <>
    <button type="button" className="project-action-button" onClick={() => { setError(''); setDialogOpen(true) }}><IconText icon={Plus}> {buttonLabel}</IconText></button>
    <Dialog open={dialogOpen} title={directoryId ? 'Adicionar tarefa à seção' : 'Adicionar tarefa ao projeto'} onClose={() => setDialogOpen(false)}>
      <form className="project-dialog-form" onSubmit={submit}>
        <label>Nova tarefa<input required maxLength={200} autoFocus value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Ex.: alterar front-end" /></label>
        <label>Data (opcional)<input type="date" value={date} onChange={(event) => setDate(event.target.value)} /></label>
        {date && <label>Hora<input type="time" value={time} onChange={(event) => setTime(event.target.value)} /></label>}
        {error && <p className="error">{error}</p>}
        <button type="submit"><IconText icon={Check}> Salvar tarefa</IconText></button>
      </form>
    </Dialog>
  </>
}

function ProjectCard({ project, categories, onRefresh, expandOnMount = false }) {
  const projectCardRef = useRef(null)
  const projectMenuRef = useRef(null)
  const shouldReduceMotion = useReducedMotion()
  const [directoryName, setDirectoryName] = useState('')
  const [expandedDirectories, setExpandedDirectories] = useState(() => (
    expandOnMount
      ? Object.fromEntries(project.directories.map((directory) => [directory.id, true]))
      : {}
  ))
  const [projectExpanded, setProjectExpanded] = useState(expandOnMount)
  const [directoryDialogOpen, setDirectoryDialogOpen] = useState(false)
  const [projectDialogOpen, setProjectDialogOpen] = useState(false)
  const [projectMenuOpen, setProjectMenuOpen] = useState(false)
  const [deletingProject, setDeletingProject] = useState(false)
  const [projectStatus, setProjectStatus] = useState(project.status)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!expandOnMount || !projectCardRef.current) return
    projectCardRef.current.scrollIntoView({
      behavior: shouldReduceMotion ? 'auto' : 'smooth',
      block: 'start',
    })
  }, [expandOnMount, shouldReduceMotion])

  useEffect(() => {
    if (!projectMenuOpen) return
    function closeMenu(event) {
      if (event.type === 'keydown' && event.key === 'Escape') {
        setProjectMenuOpen(false)
      } else if (event.type === 'pointerdown' && !projectMenuRef.current?.contains(event.target)) {
        setProjectMenuOpen(false)
      }
    }
    document.addEventListener('pointerdown', closeMenu)
    document.addEventListener('keydown', closeMenu)
    return () => {
      document.removeEventListener('pointerdown', closeMenu)
      document.removeEventListener('keydown', closeMenu)
    }
  }, [projectMenuOpen])

  function toggleProjectFromCard(event) {
    if (event.target.closest('button, input, select, textarea, a, [role="dialog"], .project-content')) return
    setProjectExpanded((expanded) => !expanded)
  }

  async function refreshOrShowError(message) {
    if (message) return setError(message)
    setError('')
    await onRefresh()
  }

  async function saveProjectStatus(event) {
    event.preventDefault()
    setError('')
    try {
      await api(`/api/v1/tasks/${project.id}`, { method: 'PATCH', body: JSON.stringify({ status: projectStatus }) })
      await onRefresh()
      setProjectDialogOpen(false)
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  async function updateProjectArchive() {
    setError('')
    try {
      await api(`/api/v1/projects/${project.id}/archive`, {
        method: 'PATCH',
        body: JSON.stringify({ is_archived: !project.is_archived }),
      })
      await onRefresh()
      setProjectMenuOpen(false)
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  async function deleteProject() {
    if (!window.confirm(`Excluir o projeto "${project.title}"? As tarefas vinculadas serão mantidas como tarefas soltas.`)) return
    setError('')
    setDeletingProject(true)
    try {
      await api(`/api/v1/projects/${project.id}`, { method: 'DELETE' })
      await onRefresh()
    } catch (requestError) {
      setError(requestError.message)
      setDeletingProject(false)
    }
  }

  async function createDirectory(event) {
    event.preventDefault()
    setError('')
    try {
      if (!directoryName.trim()) {
        setError('Informe um nome para a seção.')
        return
      }
      await api(`/api/v1/projects/${project.id}/directories`, {
        method: 'POST',
        body: JSON.stringify({ name: directoryName.trim() }),
      })
      setDirectoryName('')
      await onRefresh()
      setDirectoryDialogOpen(false)
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  const projectTasks = [
    ...project.tasks,
    ...project.directories.flatMap((directory) => directory.tasks),
  ]
  const completedTasks = projectTasks.filter((task) => task.status === 'Concluído').length
  const taskCount = projectTasks.length
  const progress = taskCount ? completedTasks / taskCount : 0
  const projectComplete = taskCount > 0 && completedTasks === taskCount
  const projectDeadline = project.due_at?.slice(0, 10).split('-').reverse().join('/')

  return <m.article ref={projectCardRef} className="project-card" layout transition={motionTransitions.enter} variants={motionVariants.listItem} initial="initial" animate="animate" exit="exit" style={{ '--category-color': project.category.color }} onClick={toggleProjectFromCard}>
    <div className="project-heading">
      <div>
        <h2><button type="button" className="expand-task-button project-collapse-toggle" aria-label={`${projectExpanded ? 'Recolher' : 'Expandir'} projeto ${project.title}`} aria-expanded={projectExpanded} aria-controls={`project-content-${project.id}`} onClick={() => setProjectExpanded((expanded) => !expanded)}><ChevronRight className={`ui-icon icon-tone-amber disclosure-arrow${projectExpanded ? ' expanded' : ''}`} aria-hidden="true" /></button><Folder className="ui-icon project-category-icon" aria-hidden="true" /><span className="project-title">{project.title}</span><span className="category-badge project-category-badge">{project.category.name}</span></h2>
        {project.description && <p>{project.description}</p>}
      </div>
      <div className="project-actions-menu" ref={projectMenuRef}>
        <button type="button" className="project-menu-trigger" aria-label={`Ações do projeto ${project.title}`} aria-haspopup="menu" aria-expanded={projectMenuOpen} onClick={() => setProjectMenuOpen((open) => !open)}>
          <MoreHorizontal className="ui-icon" aria-hidden="true" />
        </button>
        {projectMenuOpen && <div className="project-menu-popover" role="menu" aria-label={`Ações do projeto ${project.title}`}>
          <button type="button" role="menuitem" onClick={() => { setProjectStatus(project.status); setError(''); setProjectDialogOpen(true); setProjectMenuOpen(false) }}><IconText icon={Settings}> Gerenciar</IconText></button>
          <button type="button" role="menuitem" onClick={updateProjectArchive}><IconText icon={project.is_archived ? ArchiveRestore : Archive}>{project.is_archived ? ' Restaurar' : ' Arquivar'}</IconText></button>
          <button type="button" role="menuitem" className="danger" disabled={deletingProject} onClick={deleteProject}><IconText icon={Trash2}> Excluir</IconText></button>
        </div>}
      </div>
    </div>
    <div className="project-progress-summary">
      <div className="project-progress-meta">
        {projectDeadline && <span className="project-deadline">Prazo · {projectDeadline}</span>}
      </div>
      <div className="project-progress-meta">
        <span className="project-progress-label">{completedTasks} de {taskCount} concluídas</span>
        {projectComplete && <span className="project-complete-badge">Concluído</span>}
        {projectComplete && !project.is_archived && <button type="button" className="project-inline-archive" onClick={updateProjectArchive}><Archive className="ui-icon" aria-hidden="true" /> Arquivar</button>}
      </div>
      <ProjectNextTask tasks={projectTasks} />
      <span
        className="project-progress-track"
        role="progressbar"
        aria-label={`Tarefas concluídas de ${project.title}`}
        aria-valuemin={0}
        aria-valuemax={taskCount || 1}
        aria-valuenow={completedTasks}
        aria-valuetext={`${completedTasks} de ${taskCount} tarefas concluídas`}
      >
        <m.span className="project-progress-fill" initial={{ scaleX: 0 }} animate={{ scaleX: progress }} transition={motionTransitions.progress} />
      </span>
    </div>
    <div id={`project-content-${project.id}`} className="project-content" hidden={!projectExpanded}>
      <div className="project-content-actions">
        <button type="button" className="project-action-button" onClick={() => { setDirectoryName(''); setError(''); setDirectoryDialogOpen(true) }}><IconText icon={FolderPlus}> Nova seção</IconText></button>
        <ProjectTaskForm projectId={project.id} onAdded={refreshOrShowError} />
      </div>
      {project.directories.length > 0 && <div className="project-section-heading"><h3><IconText icon={FolderTree}> Seções</IconText></h3></div>}
      {project.directories.map((directory) => {
        const completedDirectoryTasks = directory.tasks.filter((task) => task.status === 'Concluído').length
        return <section key={directory.id} className="project-directory">
          <div className="project-directory-heading">
            <h4><button type="button" className="expand-task-button" aria-label={`${expandedDirectories[directory.id] ? 'Recolher' : 'Expandir'} ${directory.name}`} aria-expanded={Boolean(expandedDirectories[directory.id])} onClick={() => setExpandedDirectories((current) => ({ ...current, [directory.id]: !current[directory.id] }))}><ChevronRight className={`ui-icon icon-tone-orange disclosure-arrow${expandedDirectories[directory.id] ? ' expanded' : ''}`} aria-hidden="true" /></button> {directory.name} <small aria-label={`${completedDirectoryTasks} de ${directory.tasks.length} tarefas concluídas`}>{completedDirectoryTasks}/{directory.tasks.length}</small></h4>
          </div>
          {expandedDirectories[directory.id] && <>
            {directory.tasks.length ? <ProjectTaskList project={project} tasks={directory.tasks} categories={categories} onRefresh={onRefresh} onError={setError} /> : <p>Esta seção ainda está vazia.</p>}
            <ProjectTaskForm projectId={project.id} directoryId={directory.id} onAdded={refreshOrShowError} />
          </>}
        </section>
      })}
      <div className="project-section-heading"><h3><IconText icon={Pin}> Tarefas sem seção</IconText></h3></div>
      {project.tasks.length ? <ProjectTaskList project={project} tasks={project.tasks} categories={categories} onRefresh={onRefresh} onError={setError} /> : <p>Ainda não há tarefas sem seção.</p>}
    </div>
    {error && <p className="error">{error}</p>}
    <Dialog open={directoryDialogOpen} title="Nova seção" onClose={() => setDirectoryDialogOpen(false)}>
      <form className="project-dialog-form" onSubmit={createDirectory}>
        <label>Nome da seção<input required maxLength={100} autoFocus value={directoryName} onChange={(event) => setDirectoryName(event.target.value)} placeholder="Ex.: Front end" /></label>
        {error && <p className="error">{error}</p>}
        <button type="submit"><IconText icon={Check}> Criar seção</IconText></button>
      </form>
    </Dialog>
    <Dialog open={projectDialogOpen} title={`Gerenciar projeto: ${project.title}`} onClose={() => setProjectDialogOpen(false)}>
      <form className="project-dialog-form" onSubmit={saveProjectStatus}>
        <label>Status do projeto<select value={projectStatus} onChange={(event) => setProjectStatus(event.target.value)}>{STATUSES.map((status) => <option key={status}>{status}</option>)}</select></label>
        {error && <p className="error">{error}</p>}
        <button type="submit"><IconText icon={Check}> Salvar status</IconText></button>
      </form>
    </Dialog>
  </m.article>
}

function ProjectsView({ categories, onTasksChanged, selectedProjectId, onProjectSelectionHandled }) {
  const [projects, setProjects] = useState([])
  const [showArchived, setShowArchived] = useState(false)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [error, setError] = useState('')

  async function loadProjects() {
    const result = await api(`/api/v1/projects?archived=${showArchived}`)
    setProjects(result)
    onTasksChanged()
  }

  useEffect(() => {
    loadProjects().catch((requestError) => setError(requestError.message))
  }, [showArchived])

  useEffect(() => {
    if (selectedProjectId !== null && projects.some((project) => project.id === selectedProjectId)) {
      onProjectSelectionHandled()
    }
  }, [projects, selectedProjectId, onProjectSelectionHandled])

  async function createProject(event) {
    event.preventDefault()
    setError('')
    try {
      await api('/api/v1/projects', {
        method: 'POST',
        body: JSON.stringify({
          title,
          description: description || null,
          category_id: Number(categoryId),
        }),
      })
      setTitle('')
      setDescription('')
      setCategoryId('')
      await loadProjects()
      setDialogOpen(false)
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  return <m.main className="projects-view" variants={motionVariants.page} initial="initial" animate="animate" exit="exit">
    <div className="projects-page-heading"><h1><IconText icon={Rocket}> Projetos</IconText></h1>{!showArchived && <button type="button" className="project-action-button primary" onClick={() => { setError(''); setDialogOpen(true) }}><IconText icon={Plus}> Criar novo projeto</IconText></button>}</div>
    <div className="project-list-tabs" role="group" aria-label="Filtrar projetos">
      <button type="button" className={!showArchived ? 'active' : ''} aria-pressed={!showArchived} onClick={() => setShowArchived(false)}>Ativos</button>
      <button type="button" className={showArchived ? 'active' : ''} aria-pressed={showArchived} onClick={() => setShowArchived(true)}>Arquivados</button>
    </div>
    {error && <p className="error">{error}</p>}
    {projects.length === 0
      ? <p>{showArchived ? 'Nenhum projeto arquivado.' : 'Nenhum projeto ativo.'}</p>
      : <LazyMotion features={loadLayoutFeatures}><AnimatePresence initial={false}>{projects.map((project) => <ProjectCard key={project.id} project={project} categories={categories} onRefresh={loadProjects} expandOnMount={project.id === selectedProjectId} />)}</AnimatePresence></LazyMotion>}
    <Dialog open={dialogOpen} title="Criar novo projeto" onClose={() => setDialogOpen(false)}>
      <form className="project-dialog-form" onSubmit={createProject}>
        <label>Nome do projeto<input required maxLength={200} autoFocus value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Ex.: Trabalhar no projeto X" /></label>
        <label>Descrição (opcional)<input value={description} onChange={(event) => setDescription(event.target.value)} /></label>
        <label>Categoria<select required value={categoryId} onChange={(event) => setCategoryId(event.target.value)}><option value="">Selecione</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
        {error && <p className="error">{error}</p>}
        <button type="submit"><IconText icon={Check}> Criar projeto</IconText></button>
      </form>
    </Dialog>
  </m.main>
}

function App() {
  const [authenticated, setAuthenticated] = useState(null)
  const [tasks, setTasks] = useState([])
  const [categories, setCategories] = useState([])
  const [projects, setProjects] = useState([])
  const [projectContexts, setProjectContexts] = useState([])
  const [groupBy, setGroupBy] = useState('status')
  const [boardScope, setBoardScope] = useState('relevant')
  const [expandedHistoryGroups, setExpandedHistoryGroups] = useState({})
  const [newlyCreatedBoardTaskIds, setNewlyCreatedBoardTaskIds] = useState(() => new Set())
  const [completedCheckTaskId, setCompletedCheckTaskId] = useState(null)
  const [activeDraggedTask, setActiveDraggedTask] = useState(null)
  const [summary, setSummary] = useState(null)
  const [page, setPage] = useState('capture')
  const [selectedProjectId, setSelectedProjectId] = useState(null)
  const [boardProjectId, setBoardProjectId] = useState('')

  async function load() {
    const [taskData, categoryData, projectData, archivedProjectData] = await Promise.all([
      api('/api/v1/tasks'),
      api('/api/v1/categories'),
      api('/api/v1/projects'),
      api('/api/v1/projects?archived=true'),
    ])
    setTasks(taskData)
    setCategories(categoryData)
    setProjects(projectData)
    setProjectContexts([...projectData, ...archivedProjectData])
  }

  useEffect(() => {
    api('/api/v1/auth/me').then(() => { setAuthenticated(true); load() }).catch(() => setAuthenticated(false))
  }, [])

  async function updateTask(id, patch) {
    const previousTask = tasks.find((task) => task.id === id)
    const updated = await api(`/api/v1/tasks/${id}`, { method: 'PATCH', body: JSON.stringify(patch) })
    setTasks((current) => current.map((task) => task.id === id ? updated : task))
    if (previousTask?.status !== 'Concluído' && updated.status === 'Concluído') {
      setCompletedCheckTaskId(id)
      window.setTimeout(() => {
        setCompletedCheckTaskId((current) => current === id ? null : current)
      }, 700)
    }
    return updated
  }

  async function addBoardTask(title, categoryId = null) {
    const project = projects.find((candidate) => String(candidate.id) === boardProjectId)
    if (project) {
      const createdTask = await api(`/api/v1/projects/${project.id}/tasks`, {
        method: 'POST',
        body: JSON.stringify({ title }),
      })
      if (categoryId !== null && createdTask.category_id !== categoryId) {
        await api(`/api/v1/tasks/${createdTask.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ category_id: categoryId }),
        })
      }
    } else {
      const defaultCategory = categories.find((category) => category.id === categoryId) || categories[0]
      if (!defaultCategory) throw new Error('Cadastre uma categoria antes de criar tarefas.')
      const createdTask = await api('/api/v1/tasks', {
        method: 'POST',
        body: JSON.stringify({
          title,
          category_id: defaultCategory.id,
          status: 'A fazer',
        }),
      })
      setNewlyCreatedBoardTaskIds((current) => new Set(current).add(createdTask.id))
    }
    await load()
  }

  async function showSummary() {
    setSummary(await api('/api/v1/tasks/summary/day'))
  }

  function handleDragEnd(event) {
    const taskId = Number(event.active.id)
    const targetId = String(event.over?.id || '')
    const task = tasks.find((candidate) => candidate.id === taskId)
    setActiveDraggedTask(null)
    if (!task) return

    const categoryTarget = targetId.match(/^category:(\d+):status:(.+)$/)
    const statusTarget = categoryTarget?.[2] || targetId.match(/^status:(.+)$/)?.[1]
    if (!STATUSES.includes(statusTarget)) return

    const categoryId = categoryTarget ? Number(categoryTarget[1]) : null
    const categoryChanged = categoryId !== null && categoryId !== task.category.id
    if (statusTarget !== task.status || categoryChanged) {
      updateTask(taskId, {
        ...(statusTarget !== task.status ? { status: statusTarget } : {}),
        ...(categoryChanged ? { category_id: categoryId } : {}),
      })
    }
  }

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  function openProject(projectId) {
    setSelectedProjectId(projectId)
    setPage('projects')
  }

  if (authenticated === null) return <main>Carregando...</main>
  if (!authenticated) return <Login onLoggedIn={() => { setAuthenticated(true); load() }} />

  const today = format(new Date(), 'yyyy-MM-dd')
  const weekStart = format(startOfWeek(new Date(), { weekStartsOn: 1 }), 'yyyy-MM-dd')
  const weekEnd = format(endOfWeek(new Date(), { weekStartsOn: 1 }), 'yyyy-MM-dd')
  const selectedBoardProject = projects.find((project) => String(project.id) === boardProjectId)
  const selectedProjectTaskIds = selectedBoardProject
    ? new Set([
      ...selectedBoardProject.tasks.map((task) => task.id),
      ...selectedBoardProject.directories.flatMap((directory) => directory.tasks.map((task) => task.id)),
    ])
    : null
  const boardTasks = selectedProjectTaskIds
    ? tasks.filter((task) => selectedProjectTaskIds.has(task.id))
    : tasks.filter((task) => !task.is_project)
  const isFilteredBoard = !selectedProjectTaskIds && boardScope !== 'all'
  function isTaskVisible(task) {
    if (!isFilteredBoard) return true
    if (task.status === 'Em andamento') return true
    if (task.status === 'A fazer' && newlyCreatedBoardTaskIds.has(task.id)) return true
    if (task.status === 'Concluído') return isRecentlyCompleted(task, today)
    if (!task.due_at) return false
    const dueDate = task.due_at.slice(0, 10)
    if (boardScope === 'week') return dueDate <= today || (dueDate >= weekStart && dueDate <= weekEnd)
    return dueDate <= today
  }

  function buildStatusColumns(groupTasks, keyPrefix = '') {
    return STATUSES.map((status) => {
      const statusTasks = groupTasks.filter((task) => task.status === status)
      const previousCompletedTasks = isFilteredBoard && status === 'Concluído'
        ? statusTasks.filter((task) => !isRecentlyCompleted(task, today))
        : []
      const defaultVisibleTasks = statusTasks.filter(isTaskVisible)
      const groupKey = `${keyPrefix}${status}`
      const showPreviousCompleted = Boolean(expandedHistoryGroups[groupKey])
      const tasksToShow = showPreviousCompleted
        ? [...defaultVisibleTasks, ...previousCompletedTasks]
        : defaultVisibleTasks
      const hiddenCount = statusTasks.length - defaultVisibleTasks.length - previousCompletedTasks.length
      const categoryId = keyPrefix ? Number(keyPrefix.match(/\d+/)?.[0]) : null

      return {
        id: keyPrefix ? `${keyPrefix}status:${status}` : `status:${status}`,
        title: status,
        tasks: tasksToShow,
        hiddenCount,
        previousCompletedCount: previousCompletedTasks.length,
        showPreviousCompleted,
        statusColor: status === 'A fazer' ? '#64748b' : status === 'Em andamento' ? '#6366f1' : '#22c55e',
        canAddTask: status === 'A fazer',
        addCategoryId: categoryId,
        onTogglePreviousCompleted: () => setExpandedHistoryGroups((current) => ({
          ...current,
          [groupKey]: !current[groupKey],
        })),
      }
    })
  }

  const statusColumns = buildStatusColumns(boardTasks)
  const categoryLanes = categories.map((category) => ({
    ...category,
    columns: buildStatusColumns(
      boardTasks.filter((task) => task.category.id === category.id),
      `category:${category.id}:`,
    ),
  }))
  const renderBoardColumn = (column) => <Column
    key={column.id}
    id={column.id}
    title={column.title}
    count={column.tasks.length}
    status
    statusColor={column.statusColor}
    hiddenCount={column.hiddenCount}
    previousCompletedCount={column.previousCompletedCount}
    showPreviousCompleted={column.showPreviousCompleted}
    onTogglePreviousCompleted={column.onTogglePreviousCompleted}
    showDropHint={column.tasks.length === 0}
    canAddTask={column.canAddTask}
    onAddTask={(title) => addBoardTask(title, column.addCategoryId)}
  >
    <AnimatePresence initial={false}>
      {column.tasks.map((task) => <m.div
        key={task.id}
        className={`task-card-layout${activeDraggedTask?.id === task.id ? ' dragging-placeholder' : ''}`}
        layout
        layoutId={`board-task-${task.id}`}
        transition={motionTransitions.layout}
        variants={motionVariants.boardItem}
        exit="exit"
      >
        <TaskCard task={task} categories={categories} projects={projectContexts} onUpdate={updateTask} onRefresh={load} animateCompletedCheck={task.id === completedCheckTaskId} />
      </m.div>)}
    </AnimatePresence>
  </Column>

  return <div className="app">
    <header>
      <div className="app-header-content">
        <strong><IconText icon={Brain}> Cortex</IconText></strong>
        <LazyMotion features={loadLayoutFeatures}>
          <nav aria-label="Navegação principal">
            <m.button whileHover={{ scale: 1.015 }} whileTap={{ scale: 0.97 }} transition={motionTransitions.button} className={page === 'capture' ? 'active' : ''} aria-current={page === 'capture' ? 'page' : undefined} onClick={() => { setSelectedProjectId(null); setBoardProjectId(''); setPage('capture') }}>
              {page === 'capture' && <m.span className="nav-active-indicator" layoutId="active-nav-tab" transition={motionTransitions.indicator} aria-hidden="true" />}
              <span className="nav-button-content"><IconText icon={House}> Início</IconText></span>
            </m.button>
            <m.button whileHover={{ scale: 1.015 }} whileTap={{ scale: 0.97 }} transition={motionTransitions.button} className={page === 'board' ? 'active' : ''} aria-current={page === 'board' ? 'page' : undefined} onClick={() => { setSelectedProjectId(null); setBoardProjectId(''); setPage('board') }}>
              {page === 'board' && <m.span className="nav-active-indicator" layoutId="active-nav-tab" transition={motionTransitions.indicator} aria-hidden="true" />}
              <span className="nav-button-content"><IconText icon={LayoutDashboard}> Quadro</IconText></span>
            </m.button>
            <m.button whileHover={{ scale: 1.015 }} whileTap={{ scale: 0.97 }} transition={motionTransitions.button} className={page === 'projects' ? 'active' : ''} aria-current={page === 'projects' ? 'page' : undefined} onClick={() => { setSelectedProjectId(null); setPage('projects') }}>
              {page === 'projects' && <m.span className="nav-active-indicator" layoutId="active-nav-tab" transition={motionTransitions.indicator} aria-hidden="true" />}
              <span className="nav-button-content"><IconText icon={FolderKanban}> Projetos</IconText></span>
            </m.button>
            <m.button whileHover={{ scale: 1.015 }} whileTap={{ scale: 0.97 }} transition={motionTransitions.button} onClick={showSummary}><span className="nav-button-content"><IconText icon={ChartColumn}> Resumo</IconText></span></m.button>
          </nav>
        </LazyMotion>
      </div>
    </header>
    {summary && <m.aside className="summary" variants={motionVariants.summary} initial="initial" animate="animate">
      <button className="summary-close" onClick={() => setSummary(null)}><IconText icon={X}> Fechar</IconText></button>
      <h2><IconText icon={ChartColumn}> Resumo do dia</IconText></h2>
      <p><IconText icon={CalendarDays}> Hoje:</IconText> <AnimatedCount value={summary.today} /></p>
      <p><IconText icon={TriangleAlert}> Atrasadas:</IconText> <AnimatedCount value={summary.overdue} /></p>
      <p><IconText icon={Clock3}> Próximas:</IconText> <AnimatedCount value={summary.upcoming} /></p>
      <p><IconText icon={Flame}> Alta prioridade:</IconText> <AnimatedCount value={summary.high_priority} /></p>
      <p><IconText icon={Timer}> Tempo hoje:</IconText> <AnimatedCount value={summary.estimated_minutes_today} /> min</p>
    </m.aside>}
    <AnimatePresence mode="wait" initial={false}>
    {page === 'capture'
      ? <m.main key="capture" className="home-view" variants={motionVariants.page} initial="initial" animate="animate" exit="exit"><HomeToday tasks={tasks} categories={categories} projects={projectContexts} onUpdate={updateTask} onRefresh={load} completedCheckTaskId={completedCheckTaskId} /><Capture categories={categories} onSaved={load} /><HomeProjectCarousel projects={projects} onOpenProject={openProject} /><CalendarView tasks={tasks} categories={categories} onTaskCreated={load} /></m.main>
      : page === 'projects'
        ? <ProjectsView key="projects" categories={categories} onTasksChanged={load} selectedProjectId={selectedProjectId} onProjectSelectionHandled={() => setSelectedProjectId(null)} />
        : <m.main key="board" className="board-page" variants={motionVariants.page} initial="initial" animate="animate" exit="exit">
          <div className="board-toolbar">
            <h1><IconText icon={LayoutDashboard}> Quadro</IconText></h1>
            <div className="board-filters">
              <div className="board-scope-control">
                <span className="board-filter-label">Mostrar</span>
                <div className="board-scope-segments" role="group" aria-label="Filtrar tarefas por prazo">
                  {[
                    { value: 'relevant', label: 'Hoje e atrasadas' },
                    { value: 'week', label: 'Semana' },
                    { value: 'all', label: 'Tudo' },
                  ].map((option) => <button
                    key={option.value}
                    type="button"
                    aria-pressed={boardScope === option.value}
                    className={boardScope === option.value ? 'active' : ''}
                    onClick={() => setBoardScope(option.value)}
                  >{option.label}</button>)}
                </div>
              </div>
              <label className="board-project-filter">Projeto<select value={boardProjectId} onChange={(event) => setBoardProjectId(event.target.value)}>
                <option value="">Todos os projetos</option>
                {projects.map((project) => <option key={project.id} value={project.id}>{project.title}</option>)}
              </select></label>
              <button
                type="button"
                className={`board-group-toggle${groupBy === 'category' ? ' active' : ''}`}
                aria-pressed={groupBy === 'category'}
                onClick={() => setGroupBy((current) => current === 'status' ? 'category' : 'status')}
              ><IconText icon={ArrowLeftRight}> Agrupar por categoria</IconText></button>
            </div>
          </div>
          <LazyMotion features={loadLayoutFeatures}>
            <DndContext
              sensors={sensors}
              onDragStart={(event) => setActiveDraggedTask(event.active.data.current || null)}
              onDragEnd={handleDragEnd}
              onDragCancel={() => setActiveDraggedTask(null)}
            >
              {groupBy === 'status'
                ? <div className="board">{statusColumns.map(renderBoardColumn)}</div>
                : <div className="board-category-lanes">{categoryLanes.map((category) => {
                  const visibleCount = category.columns.reduce((total, column) => total + column.tasks.length, 0)
                  return <section className="board-category-lane" key={category.id} style={{ '--category-color': category.color }}>
                    <h2><span className="board-category-dot" aria-hidden="true" />{category.name} · {visibleCount}</h2>
                    <div className="board-category-columns">{category.columns.map(renderBoardColumn)}</div>
                  </section>
                })}</div>}
              <DragOverlay dropAnimation={null}>
                {activeDraggedTask && <TaskDragPreview task={activeDraggedTask} projects={projectContexts} />}
              </DragOverlay>
            </DndContext>
          </LazyMotion>
        </m.main>}
    </AnimatePresence>
  </div>
}

createRoot(document.getElementById('root')).render(
  <MotionConfig reducedMotion="user">
    <LazyMotion features={domAnimation}>
      <App />
    </LazyMotion>
  </MotionConfig>,
)
