import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { DndContext, DragOverlay, KeyboardSensor, MouseSensor, TouchSensor, pointerWithin, rectIntersection, useDraggable, useDroppable, useSensor, useSensors } from '@dnd-kit/core'
import { sortableKeyboardCoordinates } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { addDays, addMonths, addWeeks, endOfWeek, format, startOfWeek, startOfMonth, endOfMonth, eachDayOfInterval, isSameMonth } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { isCompletedTaskVisible } from './boardFilters.js'
import { groupCompletedHistoryTasks, isCompletedTaskBeforeToday } from './completedHistory.js'
import { getOverdueRescheduleDueAt, isTaskOverdue } from './deadlineActions.js'
import { resolveCalendarDrop } from './calendarDropActions.js'
import { animate, AnimatePresence, LazyMotion, MotionConfig, domAnimation, useIsPresent, useReducedMotion } from 'motion/react'
import * as m from 'motion/react-m'
import {
  Archive,
  ArchiveRestore,
  ArrowLeftRight,
  Brain,
  BookOpen,
  Briefcase,
  CalendarDays,
  ChartColumn,
  Check,
  ChevronLeft,
  ChevronDown,
  ChevronRight,
  Clock3,
  Eye,
  Flame,
  Folder,
  FolderHeart,
  FolderKanban,
  FolderPlus,
  FolderTree,
  GraduationCap,
  HeartPulse,
  House,
  LayoutDashboard,
  LoaderCircle,
  LockKeyhole,
  MoreHorizontal,
  Pin,
  Play,
  Plus,
  Rocket,
  Search,
  Settings,
  Sparkles,
  Tag,
  Timer,
  Trash2,
  TriangleAlert,
  Dumbbell,
  Wallet,
  X,
} from 'lucide-react'
import { loadLayoutFeatures, motionDurations, motionEasings, motionTransitions, motionVariants } from './motion.js'
import TaskEditorProvider, { useTaskEditor } from './components/TaskEditor/TaskEditorProvider.jsx'
import { captureTaskToEditorDraft, editorDraftToCaptureTask } from './components/TaskEditor/draft.js'
import { PRIORITIES, STATUSES } from './components/TaskEditor/constants.js'
import { useTaskActions, useTaskActionsController } from './hooks/useTaskActions.js'
import './styles.css'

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

const CATEGORY_ICONS = [
  { match: /faculdade|senac|estudo|curso/, icon: GraduationCap },
  { match: /trabalho|profissional|carreira/, icon: Briefcase },
  { match: /livro|leitura/, icon: BookOpen },
  { match: /projeto pessoal/, icon: FolderHeart },
  { match: /casa|lar/, icon: House },
  { match: /treino|exerc[ií]cio|academia/, icon: Dumbbell },
  { match: /finan[cç]|or[cç]amento/, icon: Wallet },
  { match: /sa[uú]de|bem-estar/, icon: HeartPulse },
]

function CategoryIcon({ category }) {
  const normalizedName = category.name.toLocaleLowerCase('pt-BR')
  const Icon = CATEGORY_ICONS.find(({ match }) => match.test(normalizedName))?.icon || Tag
  return <Icon className="ui-icon" aria-hidden="true" />
}

function CategoryBadge({ category, className = '', showIcon = true }) {
  return <span className={`category-badge${className ? ` ${className}` : ''}`} style={{ '--category-color': category.color }}>
    {showIcon && <CategoryIcon category={category} />}
    <span>{category.name}</span>
  </span>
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

function Dialog({ title, subtitle, onClose, onSaveShortcut, initialFocusRef, children, open, presentation = 'modal', mobile = false, layoutId, className = '' }) {
  const titleId = useId()
  const closeRef = useRef(null)
  const backdropRef = useRef(null)
  const onCloseRef = useRef(onClose)
  const onSaveShortcutRef = useRef(onSaveShortcut)
  onCloseRef.current = onClose
  onSaveShortcutRef.current = onSaveShortcut

  useEffect(() => {
    if (!open) return
    if (initialFocusRef?.current) initialFocusRef.current.focus()
    else closeRef.current?.focus()
    function handleKeyboardShortcut(event) {
      const backdrops = document.querySelectorAll('.task-modal-backdrop')
      if (backdrops[backdrops.length - 1] !== backdropRef.current) return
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
  }, [initialFocusRef, open])

  const panelVariants = presentation === 'drawer'
    ? mobile ? motionVariants.sheet : motionVariants.drawer
    : motionVariants.modal

  return <AnimatePresence>
    {open && <m.div
      ref={backdropRef}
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
        className={`task-modal${presentation === 'drawer' ? ' task-editor-panel' : ''}${className ? ` ${className}` : ''}`}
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
  showDropHint = false,
  canAddTask = false,
  newTaskContext,
  historyCount = 0,
  onShowHistory,
  emptyMessage = '',
}) {
  const { setNodeRef, isOver } = useDroppable({ id })
  const { openNewTask } = useTaskEditor()

  return <section ref={setNodeRef} className={`column${isOver ? ' over' : ''}`}>
    <div className="column-heading">
      <h2>{status && <span className="column-status-dot" style={{ '--status-color': statusColor }} aria-hidden="true" />}{title} · {count}</h2>
      {hiddenCount > 0 && <span className="column-hidden-count">+{hiddenCount} ocultas</span>}
    </div>
    <div className="column-tasks">
      {children}
      {showDropHint && <div className="column-empty-drop-hint">Arraste tarefas para cá</div>}
      {emptyMessage && <div className="column-empty-message">{emptyMessage}</div>}
      {canAddTask && <div className="board-inline-task-form">
        <button type="button" onClick={() => openNewTask(newTaskContext)}>+ Adicionar tarefa</button>
      </div>}
    </div>
    {historyCount > 0 && <button type="button" className="column-history-link" onClick={onShowHistory}>
      +{historyCount} anteriores
    </button>}
  </section>
}

function findProjectForTask(projects = [], task) {
  return projects.find((project) => project.id === task.parent_task_id
    || project.tasks.some((projectTask) => projectTask.id === task.id)
    || project.directories.some((directory) => directory.tasks.some((projectTask) => projectTask.id === task.id))) || null
}

function TaskCard({ task, projects = [], compact = false, compactCompleted = false, disableDrag = false, animateCompletedCheck = false, overdueHighlight = false }) {
  const [error, setError] = useState('')
  const [completionPending, setCompletionPending] = useState(false)
  const { openTask } = useTaskEditor()
  const { completeTask } = useTaskActions()
  const shouldReduceMotion = useReducedMotion()
  const wasCompleted = useRef(task.status === 'Concluído')
  const justCompleted = task.status === 'Concluído' && (!wasCompleted.current || animateCompletedCheck)
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: String(task.id), data: task, disabled: compact || disableDrag })
  const { onMouseDown, onTouchStart, onKeyDown: onDragKeyDown, ...otherDragListeners } = listeners || {}
  const style = transform && !isDragging ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` } : undefined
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

  return <>
    <m.article
      ref={(node) => {
        setNodeRef(node)
      }}
      {...otherDragListeners}
      {...attributes}
      aria-disabled={disableDrag ? undefined : attributes['aria-disabled']}
      transition={motionTransitions.sharedLayout}
      onMouseDown={(event) => {
        if (!event.target.closest('button, input, select, textarea, a, [contenteditable="true"]')) onMouseDown?.(event)
      }}
      onTouchStart={(event) => {
        if (!event.target.closest('button, input, select, textarea, a, [contenteditable="true"]')) onTouchStart?.(event)
      }}
      style={{ ...style, '--category-color': task.category.color }}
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
              <CategoryBadge category={task.category} />
              {project && <span className="task-card-project" title={`Projeto: ${project.title}`}>{project.title}</span>}
            </div>
            : <>
              <CategoryBadge category={task.category} />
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
    </m.article>
  </>
}

function CompletedHistoryDrawer({ open, tasks, projects, today, onClose, initialFocusRef }) {
  const [search, setSearch] = useState('')
  const [projectFilter, setProjectFilter] = useState('')
  const tasksWithProjects = tasks.map((task) => ({
    ...task,
    historyProject: findProjectForTask(projects, task),
  }))
  const projectOptions = [...new Map(
    tasksWithProjects
      .filter((task) => task.historyProject)
      .map((task) => [task.historyProject.id, task.historyProject]),
  ).values()].sort((left, right) => left.title.localeCompare(right.title, 'pt-BR'))
  const normalizedSearch = search.trim().toLocaleLowerCase('pt-BR')
  const filteredTasks = tasksWithProjects.filter((task) => {
    const matchesSearch = !normalizedSearch
      || task.title.toLocaleLowerCase('pt-BR').includes(normalizedSearch)
      || task.historyProject?.title.toLocaleLowerCase('pt-BR').includes(normalizedSearch)
    const matchesProject = !projectFilter
      || (projectFilter === 'none' ? !task.historyProject : String(task.historyProject?.id) === projectFilter)
    return matchesSearch && matchesProject
  })
  const groupedTasks = groupCompletedHistoryTasks(filteredTasks, today)

  return <Dialog
    open={open}
    title="Histórico de tarefas concluídas"
    subtitle={`${filteredTasks.length} ${filteredTasks.length === 1 ? 'tarefa' : 'tarefas'} anteriores`}
    presentation="drawer"
    className="completed-history-panel"
    initialFocusRef={initialFocusRef}
    onClose={onClose}
  >
    <div className="completed-history-content">
      <div className="completed-history-filters">
        <label className="completed-history-search">
          <Search className="ui-icon" aria-hidden="true" />
          <input
            ref={initialFocusRef}
            type="search"
            aria-label="Buscar tarefas concluídas"
            placeholder="Buscar tarefa ou projeto"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
        <label>Projeto<select aria-label="Filtrar histórico por projeto" value={projectFilter} onChange={(event) => setProjectFilter(event.target.value)}>
          <option value="">Todos os projetos</option>
          <option value="none">Sem projeto</option>
          {projectOptions.map((project) => <option key={project.id} value={project.id}>{project.title}</option>)}
        </select></label>
      </div>
      <div className="completed-history-list">
        {groupedTasks.length === 0
          ? <p className="completed-history-empty">Nenhuma tarefa anterior encontrada.</p>
          : <DndContext><div className="completed-history-groups">
            {groupedTasks.map((period) => <section key={period.key} className="completed-history-period">
              <h3>{period.label} · {period.days.reduce((total, day) => total + day.tasks.length, 0)}</h3>
              {period.days.map((day) => <section key={day.key} className="completed-history-day">
                {period.key !== 'yesterday' && <h4>{day.label} <span>· {day.tasks.length}</span></h4>}
                <div className="completed-history-day-tasks">
                  {day.tasks.map((task) => <TaskCard
                    key={task.id}
                    task={task}
                    projects={projects}
                    compactCompleted
                    disableDrag
                  />)}
                </div>
              </section>)}
            </section>)}
          </div></DndContext>}
      </div>
    </div>
  </Dialog>
}

function TaskDragPreview({ task, projects }) {
  const project = findProjectForTask(projects, task)
  const dueDate = task.due_at?.slice(0, 10)
  const overdue = Boolean(task.due_at && new Date(task.due_at) < new Date() && task.status !== 'Concluído')
  const priority = PRIORITIES.find((item) => item.value === task.priority)
  const completedSubtasks = (task.subtasks || []).filter((subtask) => subtask.completed).length

  return <article className="task-card task-card-drag-preview" style={{ '--category-color': task.category.color }} aria-hidden="true">
    <h3>{task.title}</h3>
    <CategoryBadge category={task.category} />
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

function Capture({ categories, projects, onSaved, inputRef }) {
  const { openNewTask } = useTaskEditor()
  const [text, setText] = useState('')
  const [preview, setPreview] = useState([])
  const [directoryPreview, setDirectoryPreview] = useState([])
  const [error, setError] = useState('')
  const [savedMessage, setSavedMessage] = useState('')
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const previewIdRef = useRef(0)
  const savingRef = useRef(false)
  const organizingRef = useRef(false)
  const textRef = useRef('')
  const organizeControllerRef = useRef(null)
  const [previewSource, setPreviewSource] = useState(null)
  const [canRetryOrganize, setCanRetryOrganize] = useState(false)
  const previewIsStale = (preview.length > 0 || directoryPreview.length > 0)
    && previewSource !== null
    && text !== previewSource

  useEffect(() => () => organizeControllerRef.current?.abort(), [])

  async function organize() {
    if (organizingRef.current) return
    setError('')
    setSavedMessage('')
    setCanRetryOrganize(false)
    const requestText = textRef.current
    if (!requestText.trim()) return setError('Escreva algo para organizar.')
    if (requestText.length > 4000) return setError('O texto excede 4.000 caracteres. Divida em partes menores.')
    const controller = new AbortController()
    organizeControllerRef.current = controller
    organizingRef.current = true
    setLoading(true)
    try {
      const result = await api('/api/v1/capture/preview', {
        method: 'POST',
        body: JSON.stringify({ text: requestText }),
        signal: controller.signal,
      })
      if (controller.signal.aborted) return
      const directories = result.directories || []
      if (!result.tasks.length && !directories.length) {
        setPreview([])
        setDirectoryPreview([])
        setPreviewSource(null)
        setError('A IA não identificou tarefas ou seções nesse texto. Revise e tente novamente.')
        setCanRetryOrganize(true)
      } else if (result.tasks.length === 1 && directories.length === 0 && textRef.current === requestText) {
        const sourceText = requestText
        const suggestedTask = result.tasks[0]
        const draft = captureTaskToEditorDraft(suggestedTask, categories, projects)
        openNewTask({}, {
          draft,
          onPersistedCreated: (_, saveError) => {
            if (saveError) return
            setText((current) => {
              if (current !== sourceText) return current
              textRef.current = ''
              return ''
            })
            const dueLabel = draft.dueDate
              ? format(new Date(`${draft.dueDate}T12:00:00`), 'EEE, d MMM', { locale: ptBR })
                .replace(/\./g, '')
                .toLocaleLowerCase('pt-BR')
              : ''
            const message = draft.isProject
              ? 'Projeto criado'
              : draft.projectName
                ? `1 tarefa criada no projeto ${draft.projectName}`
                : dueLabel
                  ? `1 tarefa criada para ${dueLabel}`
                  : '1 tarefa criada sem prazo'
            setSavedMessage(message)
          },
        })
        setPreview([])
        setDirectoryPreview([])
        setPreviewSource(null)
      } else {
        setPreview(result.tasks.map((task) => ({
          id: previewIdRef.current++,
          draft: captureTaskToEditorDraft(task, categories, projects),
          error: '',
        })))
        setDirectoryPreview(directories.map((directory) => ({ ...directory, error: '' })))
        setPreviewSource(requestText)
      }
      setError((current) => current && !result.tasks.length && !directories.length ? current : '')
    } catch (error) {
      if (error.name !== 'AbortError') {
        setError(error.message)
        setCanRetryOrganize(true)
      }
    } finally {
      if (organizeControllerRef.current === controller) {
        organizeControllerRef.current = null
        organizingRef.current = false
        setLoading(false)
      }
    }
  }

  function cancelOrganize() {
    organizeControllerRef.current?.abort()
    organizeControllerRef.current = null
    organizingRef.current = false
    setLoading(false)
  }

  async function confirm() {
    if (savingRef.current || (!preview.length && !directoryPreview.length)) return
    savingRef.current = true
    setSaving(true)
    setError('')
    try {
      const tasks = preview.map(({ draft }) => editorDraftToCaptureTask(draft, projects))
      const result = await api('/api/v1/capture/confirm', {
        method: 'POST',
        body: JSON.stringify({ tasks, directories: directoryPreview }),
      })
      const taskResults = result.tasks || preview.map((_, index) => ({ index, saved: true, error: null }))
      const directoryResults = result.directories || directoryPreview.map((_, index) => ({ index, saved: true, error: null }))
      const savedTaskCount = taskResults.filter((item) => item.saved).length
      const failedTaskCount = taskResults.length - savedTaskCount
      const failedDirectoryCount = directoryResults.filter((item) => !item.saved).length
      const remainingTasks = preview
        .map((item, index) => ({ ...item, error: taskResults.find((resultItem) => resultItem.index === index)?.error || '' }))
        .filter((_, index) => !taskResults.find((resultItem) => resultItem.index === index)?.saved)
      const remainingDirectories = directoryPreview
        .map((item, index) => ({ ...item, error: directoryResults.find((resultItem) => resultItem.index === index)?.error || '' }))
        .filter((_, index) => !directoryResults.find((resultItem) => resultItem.index === index)?.saved)
      setPreview(remainingTasks)
      setDirectoryPreview(remainingDirectories)
      if (!remainingTasks.length && !remainingDirectories.length) {
        if (previewSource !== null && textRef.current === previewSource) {
          setText('')
          textRef.current = ''
        }
        setPreviewSource(null)
      }
      const savedCount = result.saved ?? savedTaskCount
      let message = savedCount
        ? `${savedCount} ${savedCount === 1 ? 'tarefa criada' : 'tarefas criadas'}`
        : 'Sugestões de seção processadas'
      const projectNames = [...new Set(tasks.map((task) => task.project_name).filter(Boolean))]
      const dueDates = [...new Set(tasks.filter((task) => !task.is_project && task.due_at).map((task) => task.due_at.slice(0, 10)))]
      if (savedCount && projectNames.length === 1) {
        message += ` no projeto ${projectNames[0]}`
      } else if (savedCount && dueDates.length === 1) {
        const dueLabel = format(new Date(`${dueDates[0]}T12:00:00`), 'EEE, d MMM', { locale: ptBR })
          .replace(/\./g, '')
          .toLocaleLowerCase('pt-BR')
        message += ` para ${dueLabel}`
      } else if (savedCount && tasks.length && tasks.every((task) => task.is_project || !task.due_at)) {
        message += ' sem prazo'
      }
      if (failedTaskCount || failedDirectoryCount) {
        const failures = failedTaskCount + failedDirectoryCount
        setSavedMessage(savedCount ? `${message}; ${failures} ${failures === 1 ? 'item permaneceu' : 'itens permaneceram'} para tentar novamente` : '')
        setError(savedCount
          ? 'Alguns itens não foram salvos. Veja o erro em cada linha e tente novamente.'
          : 'Nenhum item foi salvo. Veja os erros em cada linha e tente novamente.')
      } else {
        setSavedMessage(message)
        setError('')
      }
      try {
        await onSaved()
      } catch (refreshError) {
        setError(`Os itens salvos foram criados, mas não foi possível atualizar as listas: ${refreshError.message}`)
      }
    } catch (error) {
      setError(error.message)
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  function updatePreview(id, draft) {
    setPreview((current) => current.map((item) => item.id === id ? { ...item, draft, error: '' } : item))
  }

  function openPreviewTask(item) {
    openNewTask({}, {
      draft: item.draft,
      saveBehavior: 'return',
      onReturn: (draft) => updatePreview(item.id, draft),
    })
  }

  function removePreviewTask(id) {
    setPreview((current) => current.filter((item) => item.id !== id))
  }

  function discardPreview() {
    setPreview([])
    setDirectoryPreview([])
    setPreviewSource(null)
    setError('')
    setSavedMessage('')
  }

  const hasContent = Boolean(text || preview.length || directoryPreview.length)

  return <section className={`capture${hasContent ? ' has-content' : ''}`}>
    <h2 className="capture-title">Despejo rápido</h2>
    <textarea
      ref={inputRef}
      rows={2}
      maxLength={4000}
      value={text}
      onChange={(event) => {
        setSavedMessage('')
        const value = event.target.value
        textRef.current = value
        setText(value)
      }}
      onKeyDown={(event) => {
        if (event.ctrlKey && event.key === 'Enter') {
          event.preventDefault()
          if (!organizingRef.current && textRef.current.trim()) organize()
        }
      }}
      placeholder="O que está na sua cabeça?"
    />
    <div className="capture-meta">
      <span className="capture-counter" aria-label={`${text.length} de 4000 caracteres`}>{text.length}/4000</span>
      <button className="organize-button" onClick={organize} disabled={loading || !text.trim()} aria-busy={loading}>
        {loading
          ? <span role="status"><SpinnerIcon tone="icon-tone-violet" /> Organizando...</span>
          : <IconText icon={Sparkles}> Organizar com IA</IconText>}
      </button>
      {loading && <button type="button" className="capture-cancel-organize" onClick={cancelOrganize}>Cancelar</button>}
    </div>
    {error && <p className="error" role="alert">{error} {canRetryOrganize && <button type="button" className="capture-retry-button" onClick={organize} disabled={loading}>Tentar novamente</button>}</p>}
    {savedMessage && <p className="capture-success" role="status" aria-live="polite">{savedMessage}</p>}
    <AnimatePresence>
    {(preview.length > 0 || directoryPreview.length > 0) && <LazyMotion features={loadLayoutFeatures}><m.div className="capture-preview" variants={motionVariants.list} initial="initial" animate="animate" exit="exit">
      <div className="capture-preview-heading">
        <h2>Prévia — nada foi salvo</h2>
        {previewIsStale && <span className="capture-preview-stale" role="status">Prévia desatualizada</span>}
        {previewIsStale && <button type="button" className="capture-reorganize-button" onClick={organize} disabled={loading || saving}>
          {loading ? 'Reorganizando...' : 'Reorganizar'}
        </button>}
      </div>
      <AnimatePresence initial={false}>
      {preview.map((item) => {
        const { draft } = item
        const category = draft.category && typeof draft.category === 'object'
          ? draft.category
          : categories.find((candidate) => candidate.name === draft.category)
        const selectedProject = projects.find((project) => project.id === Number(draft.projectId))
        const dueDate = draft.dueDate
          ? format(new Date(`${draft.dueDate}T12:00:00`), 'EEE, d MMM', { locale: ptBR })
            .replace(/\./g, '')
            .replace(/^./, (letter) => letter.toLocaleUpperCase('pt-BR'))
          : ''
        const priority = PRIORITIES.find((candidate) => candidate.value === draft.priority)
        return <m.article className="capture-preview-row" key={item.id} layout transition={motionTransitions.enter} variants={motionVariants.listItem} initial="initial" animate="animate" exit="exit">
          <button type="button" className="capture-preview-edit" onClick={() => openPreviewTask(item)} aria-label={`Editar sugestão: ${draft.title}`} disabled={saving}>
            <strong>{draft.title || 'Sem título'}</strong>
            <span className="capture-preview-meta">
              {category && <span className={`category-badge capture-preview-category${category.type === 'new' ? ' is-new' : ''}`} style={{ '--category-color': category.color || '#64748B' }}>
                <span>{category.name || 'Nova categoria'}</span>
                {category.type === 'new' && <small>nova</small>}
              </span>}
              {priority && <span className="capture-preview-priority" style={{ '--priority-color': priority.color }}>{priority.label}</span>}
              {dueDate && <span className="capture-preview-date">{dueDate}{draft.dueTime ? ` · ${draft.dueTime}` : ''}</span>}
              {(selectedProject?.title || draft.projectName) && <span className="capture-preview-project">{selectedProject?.title || draft.projectName}</span>}
              {draft.sectionName && <span className="capture-preview-project">{draft.sectionName}</span>}
              {draft.isProject && <span className="capture-preview-project">Projeto</span>}
            </span>
            {draft.invalidDateWarning && <span className="capture-preview-date-warning" role="status">{draft.invalidDateWarning}</span>}
          </button>
          {item.error && <p className="capture-preview-error" role="alert">{item.error}</p>}
          <button type="button" className="capture-preview-remove" aria-label={`Remover ${draft.title || 'sugestão'}`} title="Remover" onClick={() => removePreviewTask(item.id)} disabled={saving}>
            <Trash2 className="ui-icon" aria-hidden="true" />
          </button>
        </m.article>
      })}
      {directoryPreview.map((directory, index) => <m.article className="capture-preview-directory" key={`directory-${index}`} layout transition={motionTransitions.enter} variants={motionVariants.listItem} initial="initial" animate="animate" exit="exit">
        <input aria-label="Projeto da sugestão de seção" value={directory.project_name} disabled={saving} onChange={(event) => setDirectoryPreview((current) => current.map((item, currentIndex) => currentIndex === index ? { ...item, project_name: event.target.value, error: '' } : item))} />
        <span aria-hidden="true">›</span>
        <input aria-label="Nome da seção sugerida" value={directory.name} disabled={saving} onChange={(event) => setDirectoryPreview((current) => current.map((item, currentIndex) => currentIndex === index ? { ...item, name: event.target.value, error: '' } : item))} />
        {directory.error && <p className="capture-preview-error" role="alert">{directory.error}</p>}
        <button type="button" className="capture-preview-remove" aria-label={`Remover sugestão de seção ${directory.name}`} title="Remover sugestão" onClick={() => setDirectoryPreview((current) => current.filter((_, currentIndex) => currentIndex !== index))} disabled={saving}>
          <Trash2 className="ui-icon" aria-hidden="true" />
        </button>
      </m.article>)}
      </AnimatePresence>
    </m.div></LazyMotion>}
    </AnimatePresence>
    {(preview.length > 0 || directoryPreview.length > 0) && <div className="capture-save-bar">
      <button type="button" className="capture-discard-button" onClick={discardPreview} disabled={saving}>Descartar tudo</button>
      <button type="button" className="capture-save-button" onClick={confirm} disabled={saving || (!preview.length && !directoryPreview.length)}>
        {saving ? <><SpinnerIcon tone="icon-tone-violet" /> Salvando...</> : `Salvar ${preview.length} ${preview.length === 1 ? 'tarefa' : 'tarefas'}`}
      </button>
    </div>}
  </section>
}

function HomeToday({ tasks, projects, completedCheckTaskId }) {
  const [leavingCompletedIds, setLeavingCompletedIds] = useState(() => new Set())
  const [hasCompletedTodayTask, setHasCompletedTodayTask] = useState(false)
  const [reschedulingOverdue, setReschedulingOverdue] = useState(false)
  const [rescheduleMessage, setRescheduleMessage] = useState('')
  const [rescheduleFailed, setRescheduleFailed] = useState(false)
  const { registerTaskCompletedHandler } = useTaskEditor()
  const { saveTask } = useTaskActions()
  const now = new Date()
  const today = format(now, 'yyyy-MM-dd')

  useEffect(() => {
    if (!leavingCompletedIds.size) return undefined
    const timeout = window.setTimeout(() => setLeavingCompletedIds(new Set()), 650)
    return () => window.clearTimeout(timeout)
  }, [leavingCompletedIds])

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
        <h1 id="home-today-title"><IconText icon={CalendarDays}> Hoje</IconText></h1>
        <p>Suas tarefas de hoje e as que passaram do prazo.</p>
      </div>
      <span className="home-today-count">{todayTasks.length}</span>
    </div>
    {overdueTasks.length > 0 && <div className="home-overdue-actions">
      <button type="button" onClick={rescheduleOverdueTasks} disabled={reschedulingOverdue}>
        <TriangleAlert className="ui-icon" aria-hidden="true" />
        {reschedulingOverdue
          ? 'Remarcando…'
          : `${overdueTasks.length} atrasada${overdueTasks.length === 1 ? '' : 's'} · Remarcar`}
      </button>
    </div>}
    {rescheduleMessage && <p className={`home-reschedule-message${rescheduleFailed ? ' error' : ''}`} role="status" aria-live="polite">{rescheduleMessage}</p>}
    {todayTasks.length === 0 && <p className="home-today-empty">
      {hasCompletedTodayTask ? 'Tudo certo por hoje. Você concluiu suas tarefas.' : 'Tudo em dia. As tarefas de hoje e atrasadas aparecerão aqui.'}
    </p>}
    <LazyMotion features={loadLayoutFeatures}>
      {todayTasks.length > 0 && <DndContext><m.div className="home-today-list" variants={motionVariants.list} initial="initial" animate="animate"><AnimatePresence initial={false}>{todayTasks.map((task) => <m.div key={task.id} className="task-card-layout" layout transition={motionTransitions.enter} variants={motionVariants.listItem} initial="initial" animate="animate" exit="exit"><TaskCard task={task} projects={projects} compact animateCompletedCheck={task.id === completedCheckTaskId} overdueHighlight={isTaskOverdue(task, now)} /></m.div>)}</AnimatePresence></m.div></DndContext>}
    </LazyMotion>
  </section>
}

function UndatedTaskItem({ task, projects, onOpen, isDragging }) {
  const { attributes, listeners, setNodeRef, transform, isDragging: itemIsDragging } = useDraggable({
    id: `undated-task-${task.id}`,
    data: { undatedTask: task },
  })
  const project = findProjectForTask(projects, task)
  return <article
    ref={setNodeRef}
    className={`undated-task-item${isDragging || itemIsDragging ? ' dragging' : ''}`}
    style={{
      '--category-color': task.category?.color || '#64748b',
      transform: transform && !itemIsDragging ? CSS.Transform.toString(transform) : undefined,
    }}
    {...attributes}
    {...listeners}
    onClick={() => onOpen(task.id)}
    title="Arraste para um dia do calendário ou clique para editar"
  >
    <strong>{task.title}</strong>
    <span>{project?.title || task.category?.name || 'Sem categoria'}</span>
  </article>
}

function CalendarDayCell({ dayKey, className, label, ariaCurrent, onClick, onKeyDown, children }) {
  const { isOver, setNodeRef } = useDroppable({ id: dayKey, data: { type: 'calendar-day' } })
  return <section
    ref={setNodeRef}
    className={`${className}${isOver ? ' drag-over' : ''}`}
    role="group"
    aria-label={label}
    aria-current={ariaCurrent}
    tabIndex={0}
    onClick={onClick}
    onKeyDown={onKeyDown}
  >
    {children}
  </section>
}

function CalendarTaskEvent({ item, task, color, onOpen, isDragging }) {
  const { attributes, listeners, setNodeRef, transform, isDragging: eventIsDragging } = useDraggable({
    id: item.id,
    data: { calendarEvent: item, task },
    disabled: !task,
  })
  return <article
    ref={setNodeRef}
    className={`${item.completed ? 'calendar-event completed' : 'calendar-event'}${isDragging || eventIsDragging ? ' dragging' : ''}`}
    style={{
      '--event-color': color,
      transform: transform && !eventIsDragging ? CSS.Transform.toString(transform) : undefined,
    }}
    {...attributes}
    {...listeners}
    aria-label={task ? `Editar tarefa: ${item.title}` : undefined}
    onClick={(event) => {
      event.stopPropagation()
      if (task) onOpen(task.id)
    }}
    title={task?.category?.name || 'Categoria indisponível'}
  >
    {item.time && <time>{item.time} </time>}{item.title}{item.completed ? ' ✓' : ''}
  </article>
}

function CalendarDragPreview({ drag }) {
  const task = drag.calendarEvent ? drag.task : drag.undatedTask
  const item = drag.calendarEvent || task
  if (!item) return null

  return <article
    className={`calendar-drag-preview${item.completed ? ' completed' : ''}`}
    style={{
      '--event-color': task?.category?.color || '#64748b',
      width: drag.rect?.width,
      height: drag.rect?.height,
    }}
    aria-hidden="true"
  >
    {item.time && <time>{item.time} </time>}{item.title}{item.completed ? ' ✓' : ''}
  </article>
}

function UndatedTasksPanel({ tasks, projects, onOpen, draggingEventId, canRemoveDeadline }) {
  const { isOver, setNodeRef } = useDroppable({
    id: 'calendar-undated-tasks',
    data: { type: 'undated-tasks' },
  })

  return <aside
    ref={setNodeRef}
    className={`undated-tasks-panel${canRemoveDeadline ? ' drop-target-active' : ''}${canRemoveDeadline && isOver ? ' drop-target-over' : ''}`}
    aria-label="Tarefas sem data"
  >
    <div className="undated-tasks-heading">
      <h2>Sem data</h2>
      <span>{tasks.length}</span>
    </div>
    <p>{canRemoveDeadline ? 'Solte aqui para remover o prazo.' : 'Arraste uma tarefa para o dia desejado.'}</p>
    {tasks.length === 0
      ? <p className="undated-tasks-empty">Nenhuma tarefa sem prazo.</p>
      : <div className="undated-tasks-list">{tasks.map((task) => <UndatedTaskItem
        key={task.id}
        task={task}
        projects={projects}
        onOpen={onOpen}
        isDragging={draggingEventId === `undated-task-${task.id}`}
      />)}</div>}
  </aside>
}

function CalendarView({ tasks, categories, projects }) {
  const { openTask, openNewTask } = useTaskEditor()
  const { saveTask } = useTaskActions()
  const [month, setMonth] = useState(new Date())
  const [view, setView] = useState('month')
  const [occurrences, setOccurrences] = useState([])
  const [draggingEventId, setDraggingEventId] = useState(null)
  const [activeCalendarDrag, setActiveCalendarDrag] = useState(null)
  const [canRemoveCalendarDeadline, setCanRemoveCalendarDeadline] = useState(false)
  const [calendarMessage, setCalendarMessage] = useState('')
  const navigationDirection = useRef(1)
  const suppressDayClickRef = useRef(false)
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 5 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
      keyboardCodes: { start: ['Space'], cancel: ['Escape'], end: ['Space'] },
    }),
  )

  function calendarCollisionDetection(args) {
    const collisionIsNotActiveTask = ({ id }) => id !== args.active.id
    const activeData = args.active.data.current
    const undatedContainer = args.droppableContainers.find((container) => container.id === 'calendar-undated-tasks')
    const undatedRect = args.droppableRects.get('calendar-undated-tasks')
    const pointer = args.pointerCoordinates
    if (
      activeData?.calendarEvent
      && !activeData.calendarEvent.rule_id
      && !activeData.calendarEvent.completed
      && undatedContainer
      && undatedRect
      && pointer
      && pointer.x >= undatedRect.left
      && pointer.x <= undatedRect.right
      && pointer.y >= undatedRect.top
      && pointer.y <= undatedRect.bottom
    ) {
      return [{
        id: undatedContainer.id,
        data: { droppableContainer: undatedContainer, value: 1 },
      }]
    }

    const pointerCollisions = pointerWithin(args).filter(collisionIsNotActiveTask)
    if (pointerCollisions.length) return pointerCollisions
    return rectIntersection(args).filter(collisionIsNotActiveTask)
  }

  useEffect(() => {
    const start = view === 'month' ? startOfWeek(startOfMonth(month), { weekStartsOn: 0 }) : view === 'week' ? startOfWeek(month, { weekStartsOn: 0 }) : month
    const end = view === 'month' ? endOfWeek(endOfMonth(month), { weekStartsOn: 0 }) : view === 'week' ? endOfWeek(month, { weekStartsOn: 0 }) : month
    api(`/api/v1/recurrence/occurrences?start=${format(start, 'yyyy-MM-dd')}&end=${format(end, 'yyyy-MM-dd')}`)
      .then(setOccurrences)
      .catch(() => setOccurrences([]))
  }, [month, tasks, view])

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
  const undatedTasks = tasks
    .filter((task) => !task.is_project && !task.due_at && task.status !== 'Concluído')
    .sort((left, right) => left.title.localeCompare(right.title, 'pt-BR'))

  function openTaskForm(day) {
    openNewTask({
      source: 'calendar',
      categoryId: categories[0]?.id,
      dueAt: `${format(day, 'yyyy-MM-dd')}T09:00:00`,
    })
  }

  async function moveCalendarEvent(calendarEvent, dayKey) {
    suppressDayClickRef.current = true
    window.setTimeout(() => { suppressDayClickRef.current = false }, 0)
    if (!calendarEvent || calendarEvent.occurrence_date === dayKey) {
      setDraggingEventId(null)
      return
    }

    const dueAt = `${dayKey}T${calendarEvent.time || '00:00'}:00`
    setCalendarMessage('')
    try {
      if (calendarEvent.rule_id) {
        const occurrenceId = calendarEvent.id.replace(/^occurrence-/, '')
        await api(`/api/v1/recurrence/occurrences/${occurrenceId}`, {
          method: 'PATCH',
          body: JSON.stringify({ due_override: dueAt }),
        })
      } else {
        await saveTask(calendarEvent.task_id, { due_at: dueAt })
      }
      setOccurrences((current) => current.map((item) => item.id === calendarEvent.id
        ? { ...item, occurrence_date: dayKey }
        : item))
      setCalendarMessage(`Prazo de "${calendarEvent.title}" remarcado para ${format(new Date(`${dayKey}T12:00:00`), 'd MMM', { locale: ptBR })}.`)
    } catch (error) {
      setCalendarMessage(`Não foi possível remarcar "${calendarEvent.title}": ${error.message}`)
    } finally {
      setDraggingEventId(null)
    }
  }

  async function moveUndatedTask(task, dayKey) {
    if (!task) return
    suppressDayClickRef.current = true
    window.setTimeout(() => { suppressDayClickRef.current = false }, 0)
    setCalendarMessage('')
    try {
      await saveTask(task.id, { due_at: `${dayKey}T00:00:00` })
      setCalendarMessage(`Prazo de "${task.title}" definido para ${format(new Date(`${dayKey}T12:00:00`), 'd MMM', { locale: ptBR })}.`)
    } catch (error) {
      setCalendarMessage(`Não foi possível definir o prazo de "${task.title}": ${error.message}`)
    } finally {
      setDraggingEventId(null)
    }
  }

  async function returnCalendarEventToUndated(calendarEvent) {
    setCalendarMessage('')
    try {
      await saveTask(calendarEvent.task_id, { due_at: null })
      setOccurrences((current) => current.filter((item) => item.id !== calendarEvent.id))
      setCalendarMessage(`Prazo de "${calendarEvent.title}" removido; tarefa voltou para Sem data.`)
    } catch (error) {
      setCalendarMessage(`Não foi possível remover o prazo de "${calendarEvent.title}": ${error.message}`)
    } finally {
      setDraggingEventId(null)
      setCanRemoveCalendarDeadline(false)
    }
  }

  function finishCalendarDrag({ active, over }) {
    const action = resolveCalendarDrop(active.data.current, over?.data.current, over?.id)
    if (action?.type === 'remove-deadline') {
      void returnCalendarEventToUndated(action.calendarEvent)
    } else if (action?.type === 'set-deadline') {
      void moveUndatedTask(action.task, action.dayKey)
    } else if (action?.type === 'move-event') {
      void moveCalendarEvent(action.calendarEvent, action.dayKey)
    } else {
      setDraggingEventId(null)
      setCanRemoveCalendarDeadline(false)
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
    <DndContext
      sensors={sensors}
      collisionDetection={calendarCollisionDetection}
      onDragStart={({ active }) => {
        setDraggingEventId(String(active.id))
        setActiveCalendarDrag({
          ...active.data.current,
          rect: active.rect.current.initial,
        })
        const calendarEvent = active.data.current?.calendarEvent
        setCanRemoveCalendarDeadline(Boolean(calendarEvent && !calendarEvent.rule_id && !calendarEvent.completed))
        setCalendarMessage('')
      }}
      onDragEnd={(event) => {
        finishCalendarDrag(event)
        setActiveCalendarDrag(null)
      }}
      onDragCancel={() => {
        setDraggingEventId(null)
        setActiveCalendarDrag(null)
        setCanRemoveCalendarDeadline(false)
      }}
    >
    <div className="calendar-workspace">
    <div className="calendar-grid-panel"><div className="calendar-transition-container"><AnimatePresence initial={false} custom={navigationDirection.current}>
    <CalendarAnimatedFrame key={`${view}-${format(start, 'yyyy-MM-dd')}`} view={view}>{days.map((day) => {
      const dayKey = format(day, 'yyyy-MM-dd')
      const isToday = dayKey === today
      return <CalendarDayCell
        key={dayKey}
        dayKey={dayKey}
        className={`calendar-day${!isSameMonth(day, month) ? ' muted' : ''}${isToday ? ' today' : ''}`}
        label={`${format(day, 'EEEE, d MMMM yyyy', { locale: ptBR })}. Clique para criar uma tarefa ou solte aqui para remarcar.`}
        ariaCurrent={isToday ? 'date' : undefined}
        onClick={() => {
          if (suppressDayClickRef.current) return
          openTaskForm(day)
        }}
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
          return <CalendarTaskEvent
            key={item.id}
            item={item}
            task={task}
            color={color}
            onOpen={openTask}
            isDragging={draggingEventId === item.id}
          />
        })}
      </CalendarDayCell>
    })}</CalendarAnimatedFrame>
    </AnimatePresence></div></div>
    <UndatedTasksPanel
      tasks={undatedTasks}
      projects={projects}
      onOpen={openTask}
      draggingEventId={draggingEventId}
      canRemoveDeadline={canRemoveCalendarDeadline}
    />
    </div>
    <DragOverlay dropAnimation={null}>
      {activeCalendarDrag && <CalendarDragPreview drag={activeCalendarDrag} />}
    </DragOverlay>
    </DndContext>
    {calendarMessage && <p className="calendar-action-message" role="status" aria-live="polite">{calendarMessage}</p>}
  </section>
}

function HomeProjectCarousel({ projects, onOpenProject }) {
  const carouselRef = useRef(null)
  const dragRef = useRef({ pointerId: null, startX: 0, startY: 0, startScrollLeft: 0, moved: false, captureTarget: null })
  const suppressClickRef = useRef(false)
  const [dragging, setDragging] = useState(false)
  const [carouselPosition, setCarouselPosition] = useState({ canScroll: false, atStart: true, atEnd: true })
  const { openNewTask } = useTaskEditor()
  const activeProjects = projects.filter((project) => project.status !== 'Concluído')

  useEffect(() => {
    const carousel = carouselRef.current
    if (!carousel) return undefined

    function updatePosition() {
      const maxScroll = carousel.scrollWidth - carousel.clientWidth
      setCarouselPosition({
        canScroll: maxScroll > 2,
        atStart: carousel.scrollLeft <= 2,
        atEnd: maxScroll <= 2 || carousel.scrollLeft >= maxScroll - 2,
      })
    }

    const resizeObserver = new ResizeObserver(updatePosition)
    resizeObserver.observe(carousel)
    Array.from(carousel.children).forEach((child) => resizeObserver.observe(child))
    carousel.addEventListener('scroll', updatePosition, { passive: true })
    window.addEventListener('resize', updatePosition)
    updatePosition()
    return () => {
      resizeObserver.disconnect()
      carousel.removeEventListener('scroll', updatePosition)
      window.removeEventListener('resize', updatePosition)
    }
  }, [activeProjects.length])

  function startDragging(event) {
    if (event.pointerType === 'mouse' && event.button !== 0) return
    const captureTarget = event.target.closest('.home-project-card-open, .home-project-card-add-task, .home-project-card')
    if (!captureTarget) return
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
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
    const distanceX = event.clientX - drag.startX
    const distanceY = event.clientY - drag.startY
    if (!drag.moved && Math.max(Math.abs(distanceX), Math.abs(distanceY)) > 5) {
      if (Math.abs(distanceY) >= Math.abs(distanceX)) {
        drag.pointerId = null
        if (drag.captureTarget?.hasPointerCapture(event.pointerId)) {
          drag.captureTarget.releasePointerCapture(event.pointerId)
        }
        drag.captureTarget = null
        return
      }
      drag.moved = true
      setDragging(true)
    }
    if (drag.moved) carouselRef.current.scrollLeft = drag.startScrollLeft - distanceX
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

    return <m.article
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
    >
      <button
        type="button"
        className="home-project-card-open"
        onClick={() => onOpenProject(project.id)}
        aria-label={`Abrir projeto ${project.title}, ${completedCount} de ${taskCount} tarefas concluídas`}
      >
        <CategoryBadge category={project.category} className="project-category-badge home-project-card-category" />
        <strong>{project.title}</strong>
        {project.description && <span className="home-project-card-description">{project.description}</span>}
        {taskCount > 0 && <ProjectNextTask tasks={projectTasks} className="home-project-card-next-task" />}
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
      </button>
      {taskCount === 0 && <button
        type="button"
        className="home-project-card-add-task"
        onClick={() => openNewTask({ projectId: project.id, source: 'home' })}
      >+ Adicionar primeira tarefa</button>}
    </m.article>
  })

  return <section className="home-projects" aria-labelledby="home-projects-title">
    <div className="home-projects-heading">
      <div>
        <h1 id="home-projects-title"><IconText icon={Folder}> Projetos</IconText></h1>
        <p>Acompanhe seus projetos e acesse suas tarefas.</p>
      </div>
      {activeProjects.length > 1 && carouselPosition.canScroll && <div className="home-projects-controls">
        {!carouselPosition.atStart && <button type="button" onClick={() => scrollProjects(-1)} aria-label="Ver projetos anteriores"><ChevronLeft className="ui-icon icon-tone-violet" aria-hidden="true" /></button>}
        {!carouselPosition.atEnd && <button type="button" onClick={() => scrollProjects(1)} aria-label="Ver próximos projetos"><ChevronRight className="ui-icon icon-tone-violet" aria-hidden="true" /></button>}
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

function ProjectTaskRow({ task, onError }) {
  const completed = task.status === 'Concluído'
  const shouldReduceMotion = useReducedMotion()
  const [savingStatus, setSavingStatus] = useState(false)
  const { openTask } = useTaskEditor()
  const { moveTaskStatus } = useTaskActions()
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
        type="button"
        className="project-task-name"
        onClick={() => openTask(task.id)}
        aria-label={`Opções da tarefa: ${task.title}${taskDueLabel ? `, prazo ${taskDueLabel}` : ''}, prioridade ${task.priority}`}
      >
        <span className="project-task-title">{task.title}</span>
        <span className="project-task-row-meta">
          {taskDueLabel && <small className={`project-task-due-chip${taskOverdue ? ' overdue' : ''}`}>{taskDueLabel}</small>}
          <span className="project-task-priority-dot" style={{ '--priority-color': priorityColor }} role="img" aria-label={`Prioridade ${task.priority}`} title={`Prioridade ${task.priority}`} />
        </span>
      </button>
    </m.li>
  </>
}

function formatProjectTaskDueDate(date, time) {
  const today = localDateToday()
  if (date === today) return `Hoje, ${time}`
  if (date === format(addDays(new Date(), 1), 'yyyy-MM-dd')) return 'Amanhã'
  const formattedDate = format(new Date(`${date}T12:00:00`), 'EEE, d MMM', { locale: ptBR })
  return formattedDate.charAt(0).toLocaleUpperCase('pt-BR') + formattedDate.slice(1).replace(/\./g, '')
}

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

function ProjectTaskList({ tasks, onError }) {
  const completedListId = useId()
  const [completedExpanded, setCompletedExpanded] = useState(false)
  const pendingTasks = tasks.filter((task) => task.status !== 'Concluído')
  const completedTasks = tasks.filter((task) => task.status === 'Concluído')

  function renderTasks(taskList) {
    if (!taskList.length) return null
    return <ul className="project-task-list"><AnimatePresence initial={false}>{taskList.map((task) => <ProjectTaskRow key={task.id} task={task} onError={onError} />)}</AnimatePresence></ul>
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

function ProjectTaskForm({ projectId, directoryId = null, buttonLabel = 'Adicionar tarefa' }) {
  const { openNewTask } = useTaskEditor()

  if (directoryId) {
    return <div className="project-inline-task-form">
      <button
        type="button"
        aria-label="Adicionar tarefa à seção"
        onClick={() => openNewTask({ projectId, directoryId, source: 'projects' })}
      >+ Adicionar tarefa</button>
    </div>
  }

  return <button
    type="button"
    className="project-action-button"
    onClick={() => openNewTask({ projectId, source: 'projects' })}
  ><IconText icon={Plus}> {buttonLabel}</IconText></button>
}

function getProjectTasks(project) {
  return [
    ...project.tasks,
    ...project.directories.flatMap((directory) => directory.tasks),
  ]
}

function getProjectSummary(project, today) {
  const projectTasks = getProjectTasks(project)
  const completedTasks = projectTasks.filter((task) => task.status === 'Concluído').length
  const taskCount = projectTasks.length
  const completed = taskCount > 0 && completedTasks === taskCount
  const overdueCount = projectTasks.filter((task) => (
    task.status !== 'Concluído' && task.due_at && task.due_at.slice(0, 10) < today
  )).length
  const nextTask = getNextProjectTask(projectTasks)
  return {
    completedTasks,
    taskCount,
    completed,
    overdueCount,
    nextTask,
    nextDueAt: nextTask?.due_at || null,
  }
}

function sortProjectSummaries(projects) {
  const today = localDateToday()
  return projects
    .map((project, index) => ({ project, index, summary: getProjectSummary(project, today) }))
    .sort((left, right) => {
      function priority({ summary }) {
        if (summary.completed) return 4
        if (summary.overdueCount > 0) return 0
        if (summary.taskCount === 0) return 3
        return summary.nextDueAt ? 1 : 2
      }

      const priorityDifference = priority(left) - priority(right)
      if (priorityDifference) return priorityDifference
      if (left.summary.nextDueAt && right.summary.nextDueAt) {
        const dueDateDifference = left.summary.nextDueAt.localeCompare(right.summary.nextDueAt)
        if (dueDateDifference) return dueDateDifference
      } else if (left.summary.nextDueAt) {
        return -1
      } else if (right.summary.nextDueAt) {
        return 1
      }
      return left.index - right.index
    })
    .map(({ project }) => project)
}

function ProjectSummaryCard({ project, categories = [], onOpenProject, onArchiveProject, onDeleteProject, onTasksChanged }) {
  const { openNewTask } = useTaskEditor()
  const projectMenuRef = useRef(null)
  const [projectMenuOpen, setProjectMenuOpen] = useState(false)
  const [editDialogOpen, setEditDialogOpen] = useState(false)
  const [projectTitle, setProjectTitle] = useState(project.title)
  const [projectDescription, setProjectDescription] = useState(project.description || '')
  const [categoryId, setCategoryId] = useState(String(project.category.id))
  const projectCategories = categories.some((category) => category.id === project.category.id)
    ? categories
    : [project.category, ...categories]
  const { completedTasks, taskCount, completed, overdueCount, nextTask } = getProjectSummary(project, localDateToday())
  const progress = taskCount ? completedTasks / taskCount : 0
  const nextTaskOverdue = Boolean(nextTask?.due_at && nextTask.due_at.slice(0, 10) < localDateToday())
  const nextTaskDeadline = nextTask?.due_at
    ? format(new Date(`${nextTask.due_at.slice(0, 10)}T12:00:00`), 'EEE d', { locale: ptBR }).replace(/\.$/, '').replace(/^(\S{3})\S*/, '$1')
    : null
  const [actionError, setActionError] = useState('')
  const [savingAction, setSavingAction] = useState(false)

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

  async function handleSaveProject(event) {
    event.preventDefault()
    setSavingAction(true)
    setActionError('')
    try {
      await api(`/api/v1/tasks/${project.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          title: projectTitle.trim(),
          description: projectDescription || null,
          category_id: Number(categoryId),
        }),
      })
      await onTasksChanged()
      setEditDialogOpen(false)
    } catch (error) {
      setActionError(error.message)
    } finally {
      setSavingAction(false)
    }
  }

  async function handleArchiveProject() {
    setSavingAction(true)
    setActionError('')
    try {
      await onArchiveProject(project)
    } catch (error) {
      setActionError(error.message)
    } finally {
      setSavingAction(false)
    }
  }

  async function handleDeleteProject() {
    if (!window.confirm(`Excluir o projeto "${project.title}"? As tarefas vinculadas serão mantidas como tarefas soltas.`)) return
    setSavingAction(true)
    setActionError('')
    try {
      await onDeleteProject(project)
    } catch (error) {
      setActionError(error.message)
      setSavingAction(false)
    }
  }

  return <m.article
    layout
    transition={motionTransitions.enter}
    variants={motionVariants.listItem}
    initial="initial"
    animate="animate"
    exit="exit"
    className={`project-summary-card${completed ? ' is-completed' : ''}`}
    style={{ '--category-color': project.category.color }}
  >
    <div className="project-actions-menu project-summary-actions-menu" ref={projectMenuRef}>
      <button type="button" className="project-menu-trigger" aria-label={`Ações do projeto ${project.title}`} aria-haspopup="menu" aria-expanded={projectMenuOpen} onClick={() => setProjectMenuOpen((open) => !open)}>
        <MoreHorizontal className="ui-icon" aria-hidden="true" />
      </button>
      {projectMenuOpen && <div className="project-menu-popover" role="menu" aria-label={`Ações do projeto ${project.title}`}>
        <button type="button" role="menuitem" onClick={() => {
          setProjectTitle(project.title)
          setProjectDescription(project.description || '')
          setCategoryId(String(project.category.id))
          setActionError('')
          setEditDialogOpen(true)
          setProjectMenuOpen(false)
        }}><IconText icon={Settings}> Editar</IconText></button>
        <button type="button" role="menuitem" disabled={savingAction} onClick={handleArchiveProject}>
          <IconText icon={project.is_archived ? ArchiveRestore : Archive}>{project.is_archived ? ' Restaurar' : ' Arquivar'}</IconText>
        </button>
        <button type="button" role="menuitem" className="danger" disabled={savingAction} onClick={handleDeleteProject}>
          <IconText icon={Trash2}> Excluir</IconText>
        </button>
      </div>}
    </div>
    <button type="button" className="project-summary-card-open" onClick={() => onOpenProject(project.id)} aria-label={`Abrir projeto ${project.title}`}>
    <span className="project-summary-card-top">
      <span className="project-summary-category-icon" aria-hidden="true"><CategoryIcon category={project.category} /></span>
      <CategoryBadge category={project.category} className="project-category-badge" showIcon={false} />
    </span>
      <span className="project-summary-title-row">
        <strong className="project-summary-title">{project.title}</strong>
        {overdueCount > 0 && <span className="project-overdue-count">{overdueCount} atrasada{overdueCount === 1 ? '' : 's'}</span>}
      </span>
      {taskCount > 0 && <span
        className="project-summary-card-progress-track"
        role="progressbar"
        aria-label={`Tarefas concluídas de ${project.title}`}
        aria-valuemin={0}
        aria-valuemax={taskCount}
        aria-valuenow={completedTasks}
        aria-valuetext={`${completedTasks} de ${taskCount} tarefas concluídas`}
      >
        <span className="project-summary-card-progress-fill" style={{ transform: `scaleX(${progress})` }} />
      </span>}
    </button>
    <div className="project-summary-card-footer">
      {nextTask && <span className={`project-summary-next-task${nextTaskOverdue ? ' overdue' : ''}`}>
        <strong className="project-summary-next-label">Próxima:</strong> {nextTask.title}{nextTaskDeadline && <> · {nextTaskDeadline}</>}
      </span>}
      {taskCount === 0 && <button
        type="button"
        className="project-summary-card-action add-task"
        onClick={() => openNewTask({ projectId: project.id, source: 'projects' })}
      >+ Adicionar primeira tarefa</button>}
      {completed && <div className="project-summary-completed-actions">
        <span>Concluído</span>
        <button
          type="button"
          className="project-summary-card-action project-summary-archive-action"
          onClick={handleArchiveProject}
          disabled={savingAction}
          aria-label={`${project.is_archived ? 'Restaurar' : 'Arquivar'} projeto ${project.title}`}
        >
          <IconText icon={project.is_archived ? ArchiveRestore : Archive}>{savingAction ? ' Salvando…' : project.is_archived ? ' Restaurar' : ' Arquivar'}</IconText>
        </button>
      </div>}
      {actionError && <span className="project-summary-card-error" role="alert">{actionError}</span>}
    </div>
    <Dialog open={editDialogOpen} title={`Editar projeto: ${project.title}`} onClose={() => setEditDialogOpen(false)}>
      <form className="project-dialog-form" onSubmit={handleSaveProject}>
        <label>Nome do projeto<input required maxLength={200} autoFocus value={projectTitle} onChange={(event) => setProjectTitle(event.target.value)} /></label>
        <label>Descrição (opcional)<input value={projectDescription} onChange={(event) => setProjectDescription(event.target.value)} /></label>
        <label>Categoria<select required value={categoryId} onChange={(event) => setCategoryId(event.target.value)}>{projectCategories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
        {actionError && <p className="error">{actionError}</p>}
        <button type="submit" disabled={savingAction}><IconText icon={Check}>{savingAction ? ' Salvando…' : ' Salvar alterações'}</IconText></button>
      </form>
    </Dialog>
  </m.article>
}

function ProjectDetail({ project, onRefresh, onProjectDeleted }) {
  const projectMenuRef = useRef(null)
  const [directoryName, setDirectoryName] = useState('')
  const [expandedDirectories, setExpandedDirectories] = useState(() => (
    Object.fromEntries(project.directories.map((directory) => [directory.id, true]))
  ))
  const [directoryDialogOpen, setDirectoryDialogOpen] = useState(false)
  const [projectDialogOpen, setProjectDialogOpen] = useState(false)
  const [projectMenuOpen, setProjectMenuOpen] = useState(false)
  const [deletingProject, setDeletingProject] = useState(false)
  const [projectStatus, setProjectStatus] = useState(project.status)
  const [error, setError] = useState('')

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
      onProjectDeleted()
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

  const projectTasks = getProjectTasks(project)
  const completedTasks = projectTasks.filter((task) => task.status === 'Concluído').length
  const taskCount = projectTasks.length
  const progress = taskCount ? completedTasks / taskCount : 0
  const projectComplete = taskCount > 0 && completedTasks === taskCount
  const projectDeadline = project.due_at?.slice(0, 10).split('-').reverse().join('/')

  return <m.article className="project-detail-card" layout transition={motionTransitions.enter} variants={motionVariants.listItem} initial="initial" animate="animate" style={{ '--category-color': project.category.color }}>
    <div className="project-heading">
      <div>
        <h2><Folder className="ui-icon project-category-icon" aria-hidden="true" /><span className="project-title">{project.title}</span><CategoryBadge category={project.category} className="project-category-badge" /></h2>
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
    <div id={`project-content-${project.id}`} className="project-content">
      <div className="project-content-actions">
        <button type="button" className="project-action-button" onClick={() => { setDirectoryName(''); setError(''); setDirectoryDialogOpen(true) }}><IconText icon={FolderPlus}> Nova seção</IconText></button>
        <ProjectTaskForm projectId={project.id} />
      </div>
      {project.directories.length > 0 && <div className="project-section-heading"><h3><IconText icon={FolderTree}> Seções</IconText></h3></div>}
      {project.directories.map((directory) => {
        const completedDirectoryTasks = directory.tasks.filter((task) => task.status === 'Concluído').length
        return <section key={directory.id} className="project-directory">
          <div className="project-directory-heading">
            <h4><button type="button" className="expand-task-button" aria-label={`${expandedDirectories[directory.id] ? 'Recolher' : 'Expandir'} ${directory.name}`} aria-expanded={Boolean(expandedDirectories[directory.id])} onClick={() => setExpandedDirectories((current) => ({ ...current, [directory.id]: !current[directory.id] }))}><ChevronRight className={`ui-icon icon-tone-orange disclosure-arrow${expandedDirectories[directory.id] ? ' expanded' : ''}`} aria-hidden="true" /></button> {directory.name} <small aria-label={`${completedDirectoryTasks} de ${directory.tasks.length} tarefas concluídas`}>{completedDirectoryTasks}/{directory.tasks.length}</small></h4>
          </div>
          {expandedDirectories[directory.id] && <>
            {directory.tasks.length ? <ProjectTaskList tasks={directory.tasks} onError={setError} /> : <p>Esta seção ainda está vazia.</p>}
            <ProjectTaskForm projectId={project.id} directoryId={directory.id} />
          </>}
        </section>
      })}
      <div className="project-section-heading"><h3><IconText icon={Pin}> Tarefas sem seção</IconText></h3></div>
      {project.tasks.length ? <ProjectTaskList tasks={project.tasks} onError={setError} /> : <p>Ainda não há tarefas sem seção.</p>}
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

function ProjectsView({ projects, categories, onTasksChanged, onOpenProject, showArchived, onShowArchivedChange }) {
  const [dialogOpen, setDialogOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [filterCategoryId, setFilterCategoryId] = useState('')
  const [error, setError] = useState('')

  const activeProjectCount = projects.filter((project) => !project.is_archived).length
  const archivedProjectCount = projects.length - activeProjectCount
  const showProjectFilters = projects.length > 8
  const normalizedSearch = searchQuery.trim().toLocaleLowerCase('pt-BR')
  const visibleProjects = sortProjectSummaries(projects.filter((project) => {
    if (project.is_archived !== showArchived) return false
    if (filterCategoryId && String(project.category.id) !== filterCategoryId) return false
    if (normalizedSearch && !`${project.title} ${project.description || ''}`.toLocaleLowerCase('pt-BR').includes(normalizedSearch)) return false
    return true
  }))

  function openCreateProject() {
    setError('')
    setDialogOpen(true)
  }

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
      await onTasksChanged()
      setDialogOpen(false)
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  async function archiveProject(project) {
    await api(`/api/v1/projects/${project.id}/archive`, {
      method: 'PATCH',
      body: JSON.stringify({ is_archived: !project.is_archived }),
    })
    await onTasksChanged()
  }

  async function deleteProject(project) {
    await api(`/api/v1/projects/${project.id}`, { method: 'DELETE' })
    await onTasksChanged()
  }

  return <m.main className="projects-view page-container" variants={motionVariants.page} initial="initial" animate="animate" exit="exit">
    <div className="projects-page-heading"><h1><IconText icon={Rocket}> Projetos</IconText></h1>{!showArchived && <button type="button" className="project-action-button primary" onClick={openCreateProject}><IconText icon={Plus}> Criar novo projeto</IconText></button>}</div>
    <div className="project-list-toolbar">
      <div className="project-list-tabs" role="group" aria-label="Filtrar projetos">
        <button type="button" className={!showArchived ? 'active' : ''} aria-pressed={!showArchived} onClick={() => onShowArchivedChange(false)}>Ativos <span>{activeProjectCount}</span></button>
        <button type="button" className={showArchived ? 'active' : ''} aria-pressed={showArchived} onClick={() => onShowArchivedChange(true)}>Arquivados <span>{archivedProjectCount}</span></button>
      </div>
      {showProjectFilters && <label className="project-search">
        <Search className="ui-icon" aria-hidden="true" />
        <input type="search" aria-label="Buscar projetos por nome ou descrição" value={searchQuery} onChange={(event) => setSearchQuery(event.target.value)} placeholder="Buscar projetos" />
      </label>}
    </div>
    {showProjectFilters && <div className="project-category-filters" role="group" aria-label="Filtrar projetos por categoria">
      <button type="button" className={`project-category-filter${filterCategoryId ? '' : ' active'}`} aria-pressed={!filterCategoryId} onClick={() => setFilterCategoryId('')}>Todas</button>
      {categories.map((category) => <button
        key={category.id}
        type="button"
        className={`project-category-filter${filterCategoryId === String(category.id) ? ' active' : ''}`}
        style={{ '--category-color': category.color }}
        aria-pressed={filterCategoryId === String(category.id)}
        onClick={() => setFilterCategoryId((current) => current === String(category.id) ? '' : String(category.id))}
      ><span className="project-category-filter-dot" aria-hidden="true" />{category.name}</button>)}
    </div>}
    {error && <p className="error">{error}</p>}
    {visibleProjects.length === 0
      ? <p>{showProjectFilters && (normalizedSearch || filterCategoryId) ? 'Nenhum projeto encontrado com esses filtros.' : showArchived ? 'Nenhum projeto arquivado.' : 'Nenhum projeto ativo.'}</p>
      : <LazyMotion features={loadLayoutFeatures}><div className="project-summary-grid"><AnimatePresence initial={false}>{visibleProjects.map((project) => <ProjectSummaryCard key={project.id} project={project} categories={categories} onOpenProject={onOpenProject} onArchiveProject={archiveProject} onDeleteProject={deleteProject} onTasksChanged={onTasksChanged} />)}</AnimatePresence>{!showArchived && <button type="button" className="project-summary-create-card" onClick={openCreateProject}><Plus className="ui-icon" aria-hidden="true" /><span>Novo projeto</span></button>}</div></LazyMotion>}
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

function ProjectDetailPage({ project, onBack, onRefresh, loading }) {
  return <m.main className="project-detail-page page-container" variants={motionVariants.page} initial="initial" animate="animate" exit="exit">
    <button type="button" className="project-back-button" onClick={onBack}>
      <ChevronLeft className="ui-icon" aria-hidden="true" /> Voltar aos projetos
    </button>
    {loading
      ? <p>Carregando projeto...</p>
      : project
        ? <ProjectDetail project={project} onRefresh={onRefresh} onProjectDeleted={onBack} />
      : <section className="project-not-found">
        <h1>Projeto não encontrado</h1>
        <p>Este projeto pode ter sido excluído ou não está disponível.</p>
        <button type="button" className="project-action-button primary" onClick={onBack}>Voltar aos projetos</button>
      </section>}
  </m.main>
}

function routeFromPathname(pathname) {
  if (pathname === '/quadro') return { page: 'board', projectId: null }
  if (pathname === '/projetos' || pathname === '/projetos/') return { page: 'projects', projectId: null }
  const projectMatch = pathname.match(/^\/projetos\/(\d+)\/?$/)
  if (projectMatch) return { page: 'project', projectId: Number(projectMatch[1]) }
  return { page: 'capture', projectId: null }
}

function App() {
  const [authenticated, setAuthenticated] = useState(null)
  const [tasks, setTasks] = useState([])
  const [categories, setCategories] = useState([])
  const [projects, setProjects] = useState([])
  const [projectContexts, setProjectContexts] = useState([])
  const [projectDataLoaded, setProjectDataLoaded] = useState(false)
  const [showArchivedProjects, setShowArchivedProjects] = useState(false)
  const [groupBy, setGroupBy] = useState('status')
  const [boardScope, setBoardScope] = useState('relevant')
  const [newlyCreatedBoardTaskIds, setNewlyCreatedBoardTaskIds] = useState(() => new Set())
  const [completedCheckTaskId, setCompletedCheckTaskId] = useState(null)
  const [activeDraggedTask, setActiveDraggedTask] = useState(null)
  const [summary, setSummary] = useState(null)
  const [route, setRoute] = useState(() => routeFromPathname(window.location.pathname))
  const { page, projectId } = route
  const [boardProjectId, setBoardProjectId] = useState('')
  const [completedHistoryColumnId, setCompletedHistoryColumnId] = useState(null)
  const [taskStatusUndo, setTaskStatusUndo] = useState(null)
  const taskCompletionHandlerRef = useRef(null)
  const completedHistoryTriggerRef = useRef(null)
  const completedHistorySearchRef = useRef(null)
  const captureInputRef = useRef(null)
  const captureFocusPendingRef = useRef(false)
  const attachCaptureInput = useCallback((element) => {
    captureInputRef.current = element
    if (!element || !captureFocusPendingRef.current) return
    requestAnimationFrame(() => {
      element.focus()
      captureFocusPendingRef.current = false
    })
  }, [])

  const navigateTo = useCallback((pathname) => {
    window.history.pushState({}, '', pathname)
    setRoute(routeFromPathname(window.location.pathname))
  }, [])

  useEffect(() => {
    function syncRouteWithHistory() {
      setRoute(routeFromPathname(window.location.pathname))
    }
    window.addEventListener('popstate', syncRouteWithHistory)
    return () => window.removeEventListener('popstate', syncRouteWithHistory)
  }, [])

  useEffect(() => {
    function handleGlobalShortcut(event) {
      if (!(event.ctrlKey || event.metaKey) || event.altKey || event.key.toLowerCase() !== 'k') return
      if (document.querySelector('[role="dialog"]')) return
      event.preventDefault()
      captureFocusPendingRef.current = true
      navigateTo('/')
      if (page === 'capture') {
        requestAnimationFrame(() => {
          captureInputRef.current?.focus()
          captureFocusPendingRef.current = false
        })
      }
    }
    window.addEventListener('keydown', handleGlobalShortcut)
    return () => window.removeEventListener('keydown', handleGlobalShortcut)
  }, [navigateTo, page])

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
    setProjectDataLoaded(true)
  }

  useEffect(() => {
    api('/api/v1/auth/me').then(() => { setAuthenticated(true); load() }).catch(() => setAuthenticated(false))
  }, [])

  useEffect(() => {
    if (!taskStatusUndo || taskStatusUndo.undoing) return undefined
    const timeout = window.setTimeout(
      () => setTaskStatusUndo(null),
      Math.max(0, taskStatusUndo.expiresAt - Date.now()),
    )
    return () => window.clearTimeout(timeout)
  }, [taskStatusUndo?.expiresAt, taskStatusUndo?.undoing])

  const applyTaskUpdate = useCallback((updated) => {
    setTasks((current) => current.map((task) => task.id === updated.id ? updated : task))
  }, [])

  const showTaskStatusUndo = useCallback((task, action) => {
    setTaskStatusUndo({
      ...task,
      action,
      expiresAt: Date.now() + 5000,
      undoing: false,
      error: '',
    })
  }, [])

  const handleTaskCompleted = useCallback((completedTask) => {
    setCompletedCheckTaskId(completedTask.id)
    window.setTimeout(() => {
      setCompletedCheckTaskId((current) => current === completedTask.id ? null : current)
    }, 700)
    showTaskStatusUndo(completedTask, 'completed')
    taskCompletionHandlerRef.current?.(completedTask)
  }, [showTaskStatusUndo])

  const handleTaskReopened = useCallback((reopenedTask) => {
    showTaskStatusUndo(reopenedTask, 'reopened')
  }, [showTaskStatusUndo])

  const taskActions = useTaskActionsController({
    api,
    tasks,
    onRefresh: load,
    onTaskUpdated: applyTaskUpdate,
    onTaskCompleted: handleTaskCompleted,
    onTaskReopened: handleTaskReopened,
  })

  async function updateTask(id, patch) {
    return taskActions.saveTask(id, patch)
  }

  async function undoTaskStatusChange() {
    if (!taskStatusUndo || taskStatusUndo.undoing) return
    const undoingTaskId = taskStatusUndo.id
    setTaskStatusUndo((current) => current?.id === undoingTaskId
      ? { ...current, undoing: true, error: '' }
      : current)
    try {
      await updateTask(undoingTaskId, { status: taskStatusUndo.previousStatus })
      setTaskStatusUndo((current) => current?.id === undoingTaskId ? null : current)
    } catch (error) {
      setTaskStatusUndo((current) => current?.id === undoingTaskId
        ? {
          ...current,
          undoing: false,
          error: error.message,
          expiresAt: Date.now() + 5000,
        }
        : current)
    }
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
    navigateTo(`/projetos/${projectId}`)
  }

  function closeCompletedHistory() {
    setCompletedHistoryColumnId(null)
    const trigger = completedHistoryTriggerRef.current
    completedHistoryTriggerRef.current = null
    if (trigger?.isConnected) requestAnimationFrame(() => trigger.focus())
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
    if (task.status === 'Concluído') return isCompletedTaskVisible(task, 'relevant', today)
    if (!isFilteredBoard) return true
    if (task.status === 'Em andamento') return true
    if (task.status === 'A fazer' && newlyCreatedBoardTaskIds.has(task.id)) return true
    if (!task.due_at) return false
    const dueDate = task.due_at.slice(0, 10)
    if (boardScope === 'week') return dueDate <= today || (dueDate >= weekStart && dueDate <= weekEnd)
    return dueDate <= today
  }

  function buildStatusColumns(groupTasks, keyPrefix = '') {
    return STATUSES.map((status) => {
      const statusTasks = groupTasks.filter((task) => task.status === status)
      const visibleTasks = statusTasks.filter(isTaskVisible)
      const historyTasks = status === 'Concluído'
        ? statusTasks.filter((task) => isCompletedTaskBeforeToday(task, today))
        : []
      const hiddenCount = status === 'Concluído' ? 0 : statusTasks.length - visibleTasks.length
      const categoryId = keyPrefix ? Number(keyPrefix.match(/\d+/)?.[0]) : null

      return {
        id: keyPrefix ? `${keyPrefix}status:${status}` : `status:${status}`,
        title: status,
        tasks: visibleTasks,
        historyTasks,
        hiddenCount,
        statusColor: status === 'A fazer' ? '#64748b' : status === 'Em andamento' ? '#6366f1' : '#22c55e',
        canAddTask: status === 'A fazer',
        addCategoryId: categoryId,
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
  const historyColumns = [...statusColumns, ...categoryLanes.flatMap((category) => category.columns)]
  const activeHistoryColumn = historyColumns.find((column) => column.id === completedHistoryColumnId)
  const renderBoardColumn = (column) => <Column
    key={column.id}
    id={column.id}
    title={column.title}
    count={column.title === 'Concluído' ? `${column.tasks.length} hoje` : column.tasks.length}
    status
    statusColor={column.statusColor}
    hiddenCount={column.hiddenCount}
    showDropHint={column.tasks.length === 0 && column.title !== 'Concluído'}
    emptyMessage={column.title === 'Concluído' && column.tasks.length === 0 ? 'Nada concluído ainda hoje.' : ''}
    historyCount={column.historyTasks.length}
    onShowHistory={(event) => {
      completedHistoryTriggerRef.current = event.currentTarget
      setCompletedHistoryColumnId(column.id)
    }}
    canAddTask={column.canAddTask}
    newTaskContext={{
      projectId: selectedBoardProject?.id ?? null,
      categoryId: column.addCategoryId ?? selectedBoardProject?.category?.id ?? categories[0]?.id,
      status: 'A fazer',
      source: 'board',
    }}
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
        <TaskCard
          task={task}
          projects={projectContexts}
          compactCompleted={task.status === 'Concluído'}
          animateCompletedCheck={task.id === completedCheckTaskId}
        />
      </m.div>)}
    </AnimatePresence>
  </Column>

  return <TaskEditorProvider
    tasks={tasks}
    projects={projectContexts}
    categories={categories}
    api={api}
    DialogComponent={Dialog}
    IconText={IconText}
    onRefresh={load}
    actions={taskActions}
    completionHandlerRef={taskCompletionHandlerRef}
    onBoardTaskCreated={(taskId) => setNewlyCreatedBoardTaskIds((current) => new Set(current).add(taskId))}
  >
  <div className="app">
    <header>
      <div className="app-header-content page-container">
        <strong><IconText icon={Brain}> Cortex</IconText></strong>
        <LazyMotion features={loadLayoutFeatures}>
          <nav aria-label="Navegação principal">
            <m.button whileHover={{ scale: 1.015 }} whileTap={{ scale: 0.97 }} transition={motionTransitions.button} className={page === 'capture' ? 'active' : ''} aria-current={page === 'capture' ? 'page' : undefined} onClick={() => { setBoardProjectId(''); navigateTo('/') }}>
              {page === 'capture' && <m.span className="nav-active-indicator" layoutId="active-nav-tab" transition={motionTransitions.indicator} aria-hidden="true" />}
              <span className="nav-button-content"><IconText icon={House}> Início</IconText></span>
            </m.button>
            <m.button whileHover={{ scale: 1.015 }} whileTap={{ scale: 0.97 }} transition={motionTransitions.button} className={page === 'board' ? 'active' : ''} aria-current={page === 'board' ? 'page' : undefined} onClick={() => { setBoardProjectId(''); navigateTo('/quadro') }}>
              {page === 'board' && <m.span className="nav-active-indicator" layoutId="active-nav-tab" transition={motionTransitions.indicator} aria-hidden="true" />}
              <span className="nav-button-content"><IconText icon={LayoutDashboard}> Quadro</IconText></span>
            </m.button>
            <m.button whileHover={{ scale: 1.015 }} whileTap={{ scale: 0.97 }} transition={motionTransitions.button} className={page === 'projects' || page === 'project' ? 'active' : ''} aria-current={page === 'projects' || page === 'project' ? 'page' : undefined} onClick={() => navigateTo('/projetos')}>
              {(page === 'projects' || page === 'project') && <m.span className="nav-active-indicator" layoutId="active-nav-tab" transition={motionTransitions.indicator} aria-hidden="true" />}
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
    {page === 'project'
      ? <ProjectDetailPage key={`project-${projectId}`} project={projectContexts.find((project) => project.id === projectId)} onBack={() => navigateTo('/projetos')} onRefresh={load} loading={!projectDataLoaded} />
      : <AnimatePresence mode="wait" initial={false}>
        {page === 'capture'
          ? <m.main key="capture" className="home-view page-container" variants={motionVariants.page} initial="initial" animate="animate" exit="exit"><HomeToday tasks={tasks} projects={projectContexts} completedCheckTaskId={completedCheckTaskId} /><Capture categories={categories} projects={projectContexts} onSaved={load} inputRef={attachCaptureInput} /><HomeProjectCarousel projects={projects} onOpenProject={openProject} /><CalendarView tasks={tasks} categories={categories} projects={projectContexts} /></m.main>
          : page === 'projects'
            ? <ProjectsView key="projects" projects={projectContexts} categories={categories} onTasksChanged={load} onOpenProject={openProject} showArchived={showArchivedProjects} onShowArchivedChange={setShowArchivedProjects} />
            : <m.main key="board" className="board-page page-container" variants={motionVariants.page} initial="initial" animate="animate" exit="exit">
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
      </AnimatePresence>}
    <CompletedHistoryDrawer
      open={Boolean(activeHistoryColumn)}
      tasks={activeHistoryColumn?.historyTasks || []}
      projects={projectContexts}
      today={today}
      onClose={closeCompletedHistory}
      initialFocusRef={completedHistorySearchRef}
    />
    <AnimatePresence>
      {taskStatusUndo && <m.div
        className="home-today-toast"
        initial={{ opacity: 0, y: 12, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 8, scale: 0.98 }}
        transition={motionTransitions.enter}
        role="status"
        aria-live="polite"
      >
        <span>{taskStatusUndo.error || `Tarefa ${taskStatusUndo.action === 'reopened' ? 'reaberta' : 'concluída'}: ${taskStatusUndo.title}`}</span>
        {!taskStatusUndo.error && <button type="button" onClick={undoTaskStatusChange} disabled={taskStatusUndo.undoing}>
          {taskStatusUndo.undoing ? 'Desfazendo…' : 'Desfazer'}
        </button>}
      </m.div>}
    </AnimatePresence>
  </div>
  </TaskEditorProvider>
}

createRoot(document.getElementById('root')).render(
  <MotionConfig reducedMotion="user">
    <LazyMotion features={domAnimation}>
      <App />
    </LazyMotion>
  </MotionConfig>,
)
