import React, { useEffect, useId, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { DndContext, useDraggable, useDroppable } from '@dnd-kit/core'
import { addDays, addMonths, addWeeks, endOfWeek, format, startOfWeek, startOfMonth, endOfMonth, eachDayOfInterval, isSameMonth } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import {
  Archive,
  ArchiveRestore,
  ArrowLeftRight,
  Brain,
  CalendarDays,
  ChartColumn,
  Check,
  ChevronLeft,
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
  Pin,
  Play,
  Plus,
  Rocket,
  Settings,
  Sparkles,
  Timer,
  Trash2,
  TriangleAlert,
  X,
} from 'lucide-react'
import './styles.css'

const STATUSES = ['A fazer', 'Em andamento', 'Concluído']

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

function Dialog({ title, onClose, children }) {
  const titleId = useId()
  const closeRef = useRef(null)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  useEffect(() => {
    closeRef.current?.focus()
    function closeOnEscape(event) {
      if (event.key === 'Escape') onCloseRef.current()
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [])

  return <div className="task-modal-backdrop" onMouseDown={(event) => {
    if (event.target === event.currentTarget) onClose()
  }}>
    <section className="task-modal" role="dialog" aria-modal="true" aria-labelledby={titleId}>
      <div className="task-modal-header">
        <h2 id={titleId}>{title}</h2>
        <button ref={closeRef} type="button" className="task-modal-close" onClick={onClose} aria-label="Fechar janela">×</button>
      </div>
      {children}
    </section>
  </div>
}

function Column({ id, title, children }) {
  const { setNodeRef, isOver } = useDroppable({ id })
  return <section ref={setNodeRef} className={'column ' + (isOver ? 'over' : '')}><h2>{title}</h2>{children}</section>
}

function TaskCard({ task, categories, onUpdate, compact = false }) {
  const [error, setError] = useState('')
  const [detailsOpen, setDetailsOpen] = useState(false)
  const cardRef = useRef(null)
  const closeButtonRef = useRef(null)
  const { attributes, listeners, setNodeRef, transform } = useDraggable({ id: String(task.id), data: task, disabled: compact })
  const style = transform ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` } : undefined
  const dueDate = task.due_at?.slice(0, 10)
  const overdue = task.due_at && new Date(task.due_at) < new Date() && task.status !== 'Concluído'

  useEffect(() => {
    if (!detailsOpen) return
    closeButtonRef.current?.focus()
    function closeOnEscape(event) {
      if (event.key === 'Escape') setDetailsOpen(false)
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [detailsOpen])

  function openDetails() {
    setError('')
    setDetailsOpen(true)
  }

  function closeDetails() {
    setDetailsOpen(false)
    cardRef.current?.focus()
  }

  async function save(patch) {
    setError('')
    try {
      await onUpdate(task.id, patch)
    } catch (saveError) {
      setError(saveError.message)
    }
  }

  return <>
    <article
      ref={(node) => {
        setNodeRef(node)
        cardRef.current = node
      }}
      style={{ ...style, '--category-color': task.category.color }}
      className={`task-card${compact ? ' home-today-task' : ''}`}
      role="button"
      tabIndex={0}
      aria-haspopup="dialog"
      aria-label={`Abrir detalhes da tarefa: ${task.title}`}
      onClick={openDetails}
      onKeyDown={(event) => {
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
          onClick={(event) => {
            event.stopPropagation()
            save({ status: task.status === 'Concluído' ? 'A fazer' : 'Concluído' })
          }}
        ><Check className="ui-icon" aria-hidden="true" /></button>
        : <button
          className="drag-handle"
          {...listeners}
          {...attributes}
          aria-label="Arrastar tarefa"
          onClick={(event) => event.stopPropagation()}
        >⠿</button>}
      <h3>{task.title}</h3>
      <span className="category-badge">{task.category.name}</span>
      {task.description && <p>{task.description}</p>}
      {task.due_at && <p className={overdue ? 'task-deadline overdue' : 'task-deadline'}>{overdue ? 'Atrasada · ' : 'Prazo · '}{dueDate} {task.due_at.slice(11, 16)}</p>}
      {task.auto_rescheduled_at && <p className="rescheduled-badge">Remanejada automaticamente</p>}
      {!compact && <p className="task-card-hint">Clique para editar status, categoria e prazo</p>}
    </article>
    {detailsOpen && <div className="task-modal-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget) closeDetails()
    }}>
      <section className="task-modal" role="dialog" aria-modal="true" aria-labelledby={`task-modal-title-${task.id}`}>
        <div className="task-modal-header">
          <div>
            <span className="category-badge">{task.category.name}</span>
            <h2 id={`task-modal-title-${task.id}`}>{task.title}</h2>
          </div>
          <button ref={closeButtonRef} className="task-modal-close" onClick={closeDetails} aria-label="Fechar detalhes">×</button>
        </div>
        {task.description && <p className="task-modal-description">{task.description}</p>}
        {task.due_at && <p className={overdue ? 'task-deadline overdue' : 'task-deadline'}>{overdue ? 'Atrasada · ' : 'Prazo atual · '}{dueDate} {task.due_at.slice(11, 16)}</p>}
        {task.auto_rescheduled_at && <p className="rescheduled-badge">Remanejada automaticamente</p>}
        <div className="task-modal-controls">
          <label>Status<select value={task.status} onChange={(event) => save({ status: event.target.value })}>{STATUSES.map((status) => <option key={status}>{status}</option>)}</select></label>
          <label>Categoria<select value={task.category.name} onChange={(event) => save({ category_id: categories.find((category) => category.name === event.target.value)?.id })}>{categories.map((category) => <option key={category.id}>{category.name}</option>)}</select></label>
          <label>Remanejar prazo<input aria-label={`Remanejar prazo de ${task.title}`} type="date" value={dueDate || ''} onChange={(event) => {
            const time = task.due_at?.slice(11, 16) || '09:00'
            save({ due_at: event.target.value ? `${event.target.value}T${time}:00` : null })
          }} /></label>
        </div>
        {error && <p className="error">{error}</p>}
      </section>
    </div>}
  </>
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
          ? <span role="status"><LoaderCircle className="ui-icon icon-tone-violet spinning-icon" aria-hidden="true" /> Organizando...</span>
          : <IconText icon={Sparkles}> Organizar com IA</IconText>}
      </button>
    </div>
    {error && <p className="error">{error}</p>}
    {(preview.length > 0 || directoryPreview.length > 0) && <div className="preview">
      <h2><IconText icon={Eye}> Prévia — nada foi salvo</IconText></h2>
      {preview.map((task, index) => <article key={index}>
        <label>Título<input value={task.title} onChange={(event) => updatePreview(index, { title: event.target.value })} /></label>
        <label>Categoria<input value={task.category} list="categories" onChange={(event) => updatePreview(index, { category: event.target.value })} /></label>
        <label>Prioridade<select value={task.priority} onChange={(event) => updatePreview(index, { priority: event.target.value })}><option>baixa</option><option>média</option><option>alta</option></select></label>
        <label className="project-preview-toggle"><input type="checkbox" checked={task.is_project || false} onChange={(event) => updatePreview(index, { is_project: event.target.checked, ...(event.target.checked ? { due_at: null, subtasks: [], project_name: null, directory_name: null } : {}) })} />Projeto principal (sem prazo)</label>
        {!task.is_project && <>
          <label>Projeto (opcional)<input value={task.project_name || ''} onChange={(event) => updatePreview(index, { project_name: event.target.value || null })} placeholder="Nome exato do projeto" /></label>
          <label>Diretório (opcional)<input value={task.directory_name || ''} onChange={(event) => updatePreview(index, { directory_name: event.target.value || null })} placeholder="Será criado após confirmar" /></label>
        </>}
        <button className="remove" onClick={() => setPreview((current) => current.filter((_, currentIndex) => currentIndex !== index))}><IconText icon={Trash2}> Remover</IconText></button>
      </article>)}
      {directoryPreview.map((directory, index) => <article key={`directory-${index}`}>
        <h3><IconText icon={FolderTree}> Sugestão de diretório</IconText></h3>
        <label>Projeto<input value={directory.project_name} onChange={(event) => setDirectoryPreview((current) => current.map((item, currentIndex) => currentIndex === index ? { ...item, project_name: event.target.value } : item))} /></label>
        <label>Diretório<input value={directory.name} onChange={(event) => setDirectoryPreview((current) => current.map((item, currentIndex) => currentIndex === index ? { ...item, name: event.target.value } : item))} /></label>
        <button className="remove" onClick={() => setDirectoryPreview((current) => current.filter((_, currentIndex) => currentIndex !== index))}><IconText icon={Trash2}> Remover sugestão</IconText></button>
      </article>)}
      <datalist id="categories">{categories.map((category) => <option key={category.id} value={category.name} />)}</datalist>
      <button onClick={confirm}><IconText icon={Check}> Confirmar e salvar</IconText></button>
    </div>}
  </section>
}

function HomeToday({ tasks, categories, onUpdate }) {
  const today = format(new Date(), 'yyyy-MM-dd')
  const todayTasks = tasks
    .filter((task) => {
      if (task.is_project || !task.due_at) return false
      const dueDate = task.due_at.slice(0, 10)
      return dueDate === today || (dueDate < today && task.status !== 'Concluído')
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

  return <section className="home-today" aria-labelledby="home-today-title">
    <div className="home-today-heading">
      <div>
        <h1 id="home-today-title"><IconText icon={CalendarDays}> Hoje</IconText></h1>
        <p>Suas tarefas de hoje e as que passaram do prazo.</p>
      </div>
      <span className="home-today-count">{todayTasks.length}</span>
    </div>
    {todayTasks.length
      ? <DndContext><div className="home-today-list">{todayTasks.map((task) => <TaskCard key={task.id} task={task} categories={categories} onUpdate={onUpdate} compact />)}</div></DndContext>
      : <p className="home-today-empty">Tudo em dia. As tarefas de hoje e atrasadas aparecerão aqui.</p>}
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
      <button type="button" className="calendar-today-button" onClick={() => setMonth(new Date())}>Hoje</button>
      <button type="button" className="calendar-nav-button" onClick={() => movePeriod(1)} aria-label="Próximo período"><ChevronRight className="ui-icon icon-tone-teal" aria-hidden="true" /></button>
      <select aria-label="Visualização do calendário" value={view} onChange={(event) => setView(event.target.value)}>
        <option value="day">Dia</option>
        <option value="week">Semana</option>
        <option value="month">Mês</option>
      </select>
    </div></div>
    <div className={`calendar ${view}`}>{days.map((day) => {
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
    })}</div>
    {selectedDate && <Dialog title={`Nova tarefa — ${format(selectedDate, 'd MMMM yyyy', { locale: ptBR })}`} onClose={() => !savingTask && setSelectedDate(null)}>
      <form className="project-dialog-form" onSubmit={createCalendarTask}>
        <label>Título<input required maxLength={200} autoFocus value={newTaskTitle} onChange={(event) => setNewTaskTitle(event.target.value)} placeholder="Ex.: estudar para a prova" /></label>
        <label>Categoria<select required value={newTaskCategoryId} onChange={(event) => setNewTaskCategoryId(event.target.value)}><option value="">Selecione</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
        <label>Hora (opcional)<input type="time" value={newTaskTime} onChange={(event) => setNewTaskTime(event.target.value)} /></label>
        {taskError && <p className="error">{taskError}</p>}
        <button type="submit" disabled={savingTask || !newTaskCategoryId}>
          {savingTask ? <><LoaderCircle className="ui-icon spinning-icon" aria-hidden="true" /> Salvando...</> : <IconText icon={Check}> Salvar tarefa</IconText>}
        </button>
      </form>
    </Dialog>}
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

    return <button
      type="button"
      key={project.id}
      className="home-project-card"
      style={{ '--category-color': project.category.color }}
      onClick={() => onOpenProject(project.id)}
      aria-label={`Abrir projeto ${project.title}, ${completedCount} de ${taskCount} tarefas concluídas`}
    >
      <span className="home-project-card-category">{project.category.name}</span>
      <strong>{project.title}</strong>
      {project.description && <span className="home-project-card-description">{project.description}</span>}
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
          <span className="home-project-progress-fill" style={{ width: `${progress}%` }} />
        </span>
      </span>
    </button>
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
        ? <div className="home-project-grid" aria-label="Projetos ativos">{projectCards}</div>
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
          {projectCards}
        </div>}
  </section>
}

function ProjectTaskRow({ project, task, onRefresh, onError, onStartTask }) {
  const completed = task.status === 'Concluído'
  const [dialogOpen, setDialogOpen] = useState(false)
  const [error, setError] = useState('')
  const [savingStatus, setSavingStatus] = useState(false)
  const [deletingTask, setDeletingTask] = useState(false)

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

  async function moveToDirectory(directoryId) {
    setError('')
    try {
      await api(`/api/v1/projects/${project.id}/tasks/${task.id}/location`, {
        method: 'PATCH',
        body: JSON.stringify({ directory_id: directoryId ? Number(directoryId) : null }),
      })
      await onRefresh()
    } catch (requestError) {
      setError(requestError.message)
      onError(requestError.message)
    }
  }

  async function startTask() {
    setError('')
    try {
      await onStartTask(project.id, task.id)
    } catch (requestError) {
      setError(requestError.message)
      onError(requestError.message)
    }
  }

  async function deleteTask() {
    if (!window.confirm(`Excluir a tarefa "${task.title}"? Esta ação não pode ser desfeita.`)) return
    setError('')
    setDeletingTask(true)
    try {
      await api(`/api/v1/tasks/${task.id}`, { method: 'DELETE' })
      await onRefresh()
      setDialogOpen(false)
    } catch (requestError) {
      setError(requestError.message)
      onError(requestError.message)
    } finally {
      setDeletingTask(false)
    }
  }

  return <>
    <li className={completed ? 'completed' : ''}>
      <button
        type="button"
        className={completed ? 'task-completion-toggle completed' : 'task-completion-toggle'}
        onClick={() => setTaskStatus(completed ? 'A fazer' : 'Concluído')}
        disabled={savingStatus}
        aria-label={`${completed ? 'Desmarcar' : 'Marcar'} ${task.title} como concluída`}
        aria-pressed={completed}
      />
      <button
        type="button"
        className="project-task-name"
        onClick={() => { setError(''); setDialogOpen(true) }}
        aria-label={`Opções da tarefa: ${task.title}`}
      >
        <span className="project-task-title">{task.title}</span>
        {task.due_at && <small>{task.due_at.slice(0, 10)} {task.due_at.slice(11, 16)}</small>}
      </button>
    </li>
    {dialogOpen && <Dialog title={task.title} onClose={() => setDialogOpen(false)}>
      <div className="project-dialog-fields">
        <label>Status<select value={task.status} onChange={(event) => setTaskStatus(event.target.value)}>{STATUSES.map((status) => <option key={status}>{status}</option>)}</select></label>
        <label>Local da tarefa<select aria-label={`Diretório de ${task.title}`} value={task.directory_id || ''} onChange={(event) => moveToDirectory(event.target.value)}>
          <option value="">Tarefas soltas</option>
          {project.directories.map((directory) => <option key={directory.id} value={directory.id}>{directory.name}</option>)}
        </select></label>
      </div>
      <div className="project-task-dialog-actions">
        <button type="button" className="project-task-start-button" onClick={startTask}><IconText icon={Play}> Iniciar tarefa</IconText></button>
        <button type="button" className="project-task-delete-button" onClick={deleteTask} disabled={deletingTask}>
          {deletingTask
            ? <><LoaderCircle className="ui-icon icon-tone-red spinning-icon" aria-hidden="true" /> Excluindo...</>
            : <IconText icon={Trash2}> Excluir tarefa</IconText>}
        </button>
      </div>
      {error && <p className="error">{error}</p>}
    </Dialog>}
  </>
}

function ProjectTaskForm({ projectId, directoryId = null, onAdded, buttonLabel = 'Adicionar tarefa' }) {
  const [dialogOpen, setDialogOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [date, setDate] = useState('')
  const [time, setTime] = useState('')
  const [error, setError] = useState('')

  async function submit(event) {
    event.preventDefault()
    setError('')
    try {
      await api(directoryId
        ? `/api/v1/projects/${projectId}/directories/${directoryId}/tasks`
        : `/api/v1/projects/${projectId}/tasks`, {
        method: 'POST',
        body: JSON.stringify({
          title,
          due_at: date ? `${date}T${time || '09:00'}:00` : null,
        }),
      })
      setTitle('')
      setDate('')
      setTime('')
      await onAdded()
      setDialogOpen(false)
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  return <>
    <button type="button" className="project-action-button" onClick={() => { setError(''); setDialogOpen(true) }}><IconText icon={Plus}> {buttonLabel}</IconText></button>
    {dialogOpen && <Dialog title={directoryId ? 'Adicionar tarefa ao diretório' : 'Adicionar tarefa solta'} onClose={() => setDialogOpen(false)}>
      <form className="project-dialog-form" onSubmit={submit}>
        <label>Nova tarefa<input required maxLength={200} autoFocus value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Ex.: alterar front-end" /></label>
        <label>Data (opcional)<input type="date" value={date} onChange={(event) => setDate(event.target.value)} /></label>
        {date && <label>Hora<input type="time" value={time} onChange={(event) => setTime(event.target.value)} /></label>}
        {error && <p className="error">{error}</p>}
        <button type="submit"><IconText icon={Check}> Salvar tarefa</IconText></button>
      </form>
    </Dialog>}
  </>
}

function ProjectCard({ project, onRefresh, onStartTask, expandOnMount = false }) {
  const [directoryName, setDirectoryName] = useState('')
  const [expandedDirectories, setExpandedDirectories] = useState(() => (
    expandOnMount
      ? Object.fromEntries(project.directories.map((directory) => [directory.id, true]))
      : {}
  ))
  const [projectExpanded, setProjectExpanded] = useState(expandOnMount)
  const [directoryDialogOpen, setDirectoryDialogOpen] = useState(false)
  const [projectDialogOpen, setProjectDialogOpen] = useState(false)
  const [projectStatus, setProjectStatus] = useState(project.status)
  const [error, setError] = useState('')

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
      setProjectDialogOpen(false)
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  async function createDirectory(event) {
    event.preventDefault()
    setError('')
    try {
      if (!directoryName.trim()) {
        setError('Informe um nome para o diretório.')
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

  return <article className="project-card" style={{ '--category-color': project.category.color }}>
    <div className="project-heading">
      <div>
        <h2><button type="button" className="expand-task-button project-collapse-toggle" aria-label={`${projectExpanded ? 'Recolher' : 'Expandir'} projeto ${project.title}`} aria-expanded={projectExpanded} aria-controls={`project-content-${project.id}`} onClick={() => setProjectExpanded((expanded) => !expanded)}><ChevronRight className={`ui-icon icon-tone-amber disclosure-arrow${projectExpanded ? ' expanded' : ''}`} aria-hidden="true" /></button><Folder className="ui-icon icon-tone-amber" aria-hidden="true" />{project.title}</h2>
        <p>{project.description || project.category.name}</p>
      </div>
      <button type="button" className="project-action-button" onClick={() => { setProjectStatus(project.status); setError(''); setProjectDialogOpen(true) }}><IconText icon={Settings}> Gerenciar projeto</IconText></button>
    </div>
    <div id={`project-content-${project.id}`} className="project-content" hidden={!projectExpanded}>
      {project.directories.length > 0 && <div className="project-section-heading"><h3><IconText icon={FolderTree}> Diretórios</IconText></h3></div>}
      {project.directories.map((directory) => <section key={directory.id} className="project-directory">
        <div className="project-directory-heading">
          <h4><button type="button" className="expand-task-button" aria-label={`${expandedDirectories[directory.id] ? 'Recolher' : 'Expandir'} ${directory.name}`} aria-expanded={Boolean(expandedDirectories[directory.id])} onClick={() => setExpandedDirectories((current) => ({ ...current, [directory.id]: !current[directory.id] }))}><ChevronRight className={`ui-icon icon-tone-orange disclosure-arrow${expandedDirectories[directory.id] ? ' expanded' : ''}`} aria-hidden="true" /></button> {directory.name} <small>({directory.tasks.length})</small></h4>
          <ProjectTaskForm projectId={project.id} directoryId={directory.id} onAdded={refreshOrShowError} buttonLabel="Tarefa" />
        </div>
        {expandedDirectories[directory.id] && <>
          {directory.tasks.length ? <ul className="project-task-list">{directory.tasks.map((task) => <ProjectTaskRow key={task.id} project={project} task={task} onRefresh={onRefresh} onError={setError} onStartTask={onStartTask} />)}</ul> : <p>Este diretório ainda está vazio.</p>}
        </>}
      </section>)}
      <div className="project-section-heading"><h3><IconText icon={Pin}> Tarefas soltas</IconText></h3><ProjectTaskForm projectId={project.id} onAdded={refreshOrShowError} /></div>
      {project.tasks.length ? <ul className="project-task-list">{project.tasks.map((task) => <ProjectTaskRow key={task.id} project={project} task={task} onRefresh={onRefresh} onError={setError} onStartTask={onStartTask} />)}</ul> : <p>Ainda não há tarefas soltas.</p>}
      <div className="project-card-footer"><button type="button" className="project-action-button" onClick={() => { setDirectoryName(''); setError(''); setDirectoryDialogOpen(true) }}><IconText icon={FolderPlus}> Criar diretório</IconText></button></div>
    </div>
    {error && <p className="error">{error}</p>}
    {directoryDialogOpen && <Dialog title="Criar diretório" onClose={() => setDirectoryDialogOpen(false)}>
      <form className="project-dialog-form" onSubmit={createDirectory}>
        <label>Nome do diretório<input required maxLength={100} autoFocus value={directoryName} onChange={(event) => setDirectoryName(event.target.value)} placeholder="Ex.: Front end" /></label>
        {error && <p className="error">{error}</p>}
        <button type="submit"><IconText icon={Check}> Criar diretório</IconText></button>
      </form>
    </Dialog>}
    {projectDialogOpen && <Dialog title={`Gerenciar projeto: ${project.title}`} onClose={() => setProjectDialogOpen(false)}>
      <form className="project-dialog-form" onSubmit={saveProjectStatus}>
        <label>Status do projeto<select value={projectStatus} onChange={(event) => setProjectStatus(event.target.value)}>{STATUSES.map((status) => <option key={status}>{status}</option>)}</select></label>
        {error && <p className="error">{error}</p>}
        <div className="project-dialog-actions">
          <button type="button" className="project-archive-button" onClick={updateProjectArchive}>
            {project.is_archived
              ? <IconText icon={ArchiveRestore}> Restaurar projeto</IconText>
              : <IconText icon={Archive}> Arquivar projeto</IconText>}
          </button>
          <button type="submit"><IconText icon={Check}> Salvar status</IconText></button>
        </div>
      </form>
    </Dialog>}
  </article>
}

function ProjectsView({ categories, onTasksChanged, selectedProjectId, onProjectSelectionHandled, onStartTask }) {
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

  return <main className="projects-view">
    <div className="projects-page-heading"><h1><IconText icon={Rocket}> Projetos</IconText></h1>{!showArchived && <button type="button" className="project-action-button primary" onClick={() => { setError(''); setDialogOpen(true) }}><IconText icon={Plus}> Criar novo projeto</IconText></button>}</div>
    <div className="project-list-tabs" role="group" aria-label="Filtrar projetos">
      <button type="button" className={!showArchived ? 'active' : ''} aria-pressed={!showArchived} onClick={() => setShowArchived(false)}>Ativos</button>
      <button type="button" className={showArchived ? 'active' : ''} aria-pressed={showArchived} onClick={() => setShowArchived(true)}>Arquivados</button>
    </div>
    {error && <p className="error">{error}</p>}
    {projects.length === 0 ? <p>{showArchived ? 'Nenhum projeto arquivado.' : 'Nenhum projeto ativo.'}</p> : projects.map((project) => <ProjectCard key={project.id} project={project} onRefresh={loadProjects} onStartTask={onStartTask} expandOnMount={project.id === selectedProjectId} />)}
    {dialogOpen && <Dialog title="Criar novo projeto" onClose={() => setDialogOpen(false)}>
      <form className="project-dialog-form" onSubmit={createProject}>
        <label>Nome do projeto<input required maxLength={200} autoFocus value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Ex.: Trabalhar no projeto X" /></label>
        <label>Descrição (opcional)<input value={description} onChange={(event) => setDescription(event.target.value)} /></label>
        <label>Categoria<select required value={categoryId} onChange={(event) => setCategoryId(event.target.value)}><option value="">Selecione</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
        {error && <p className="error">{error}</p>}
        <button type="submit"><IconText icon={Check}> Criar projeto</IconText></button>
      </form>
    </Dialog>}
  </main>
}

function App() {
  const [authenticated, setAuthenticated] = useState(null)
  const [tasks, setTasks] = useState([])
  const [categories, setCategories] = useState([])
  const [projects, setProjects] = useState([])
  const [groupBy, setGroupBy] = useState('status')
  const [boardScope, setBoardScope] = useState('relevant')
  const [summary, setSummary] = useState(null)
  const [page, setPage] = useState('capture')
  const [selectedProjectId, setSelectedProjectId] = useState(null)
  const [boardProjectId, setBoardProjectId] = useState('')

  async function load() {
    const [taskData, categoryData, projectData] = await Promise.all([
      api('/api/v1/tasks'),
      api('/api/v1/categories'),
      api('/api/v1/projects'),
    ])
    setTasks(taskData)
    setCategories(categoryData)
    setProjects(projectData)
  }

  useEffect(() => {
    api('/api/v1/auth/me').then(() => { setAuthenticated(true); load() }).catch(() => setAuthenticated(false))
  }, [])

  async function updateTask(id, patch) {
    const updated = await api(`/api/v1/tasks/${id}`, { method: 'PATCH', body: JSON.stringify(patch) })
    setTasks((current) => current.map((task) => task.id === id ? updated : task))
    return updated
  }

  async function startProjectTask(projectId, taskId) {
    const updatedTask = await updateTask(taskId, { status: 'Em andamento' })
    if (updatedTask.status !== 'Em andamento') {
      throw new Error('Não foi possível iniciar a tarefa como Em andamento.')
    }
    setBoardProjectId(String(projectId))
    setBoardScope('all')
    setGroupBy('status')
    setPage('board')
  }

  async function showSummary() {
    setSummary(await api('/api/v1/tasks/summary/day'))
  }

  function handleDragEnd(event) {
    const taskId = Number(event.active.id)
    const target = event.over?.id
    if (!target) return
    if (STATUSES.includes(target)) updateTask(taskId, { status: target })
  }

  function openProject(projectId) {
    setSelectedProjectId(projectId)
    setPage('projects')
  }

  if (authenticated === null) return <main>Carregando...</main>
  if (!authenticated) return <Login onLoggedIn={() => { setAuthenticated(true); load() }} />

  const groups = groupBy === 'status'
    ? STATUSES.map((name) => ({ id: name, title: name, tasks: tasks.filter((task) => task.status === name) }))
    : categories.map((category) => ({ id: category.name, title: category.name, tasks: tasks.filter((task) => task.category.name === category.name) }))
  const today = format(new Date(), 'yyyy-MM-dd')
  const selectedBoardProject = projects.find((project) => String(project.id) === boardProjectId)
  const selectedProjectTaskIds = selectedBoardProject
    ? new Set([
      ...selectedBoardProject.tasks.map((task) => task.id),
      ...selectedBoardProject.directories.flatMap((directory) => directory.tasks.map((task) => task.id)),
    ])
    : null
  const visibleTasks = selectedProjectTaskIds
    ? tasks.filter((task) => selectedProjectTaskIds.has(task.id))
    : boardScope === 'all'
    ? tasks.filter((task) => !task.is_project)
    : tasks.filter((task) => {
      if (task.is_project) return false
      if (!task.due_at) return false
      const dueDate = task.due_at.slice(0, 10)
      return dueDate === today || (dueDate < today && task.status !== 'Concluído')
    })
  const visibleGroups = groups.map((group) => ({
    ...group,
    tasks: visibleTasks.filter((task) => groupBy === 'status' ? task.status === group.id : task.category.name === group.id),
  }))

  return <div className="app">
    <header>
      <strong><IconText icon={Brain}> Cortex</IconText></strong>
      <nav aria-label="Navegação principal">
        <button className={page === 'capture' ? 'active' : ''} aria-current={page === 'capture' ? 'page' : undefined} onClick={() => { setSelectedProjectId(null); setBoardProjectId(''); setPage('capture') }}><IconText icon={House}> Início</IconText></button>
        <button className={page === 'board' ? 'active' : ''} aria-current={page === 'board' ? 'page' : undefined} onClick={() => { setSelectedProjectId(null); setBoardProjectId(''); setPage('board') }}><IconText icon={LayoutDashboard}> Quadro</IconText></button>
        <button className={page === 'projects' ? 'active' : ''} aria-current={page === 'projects' ? 'page' : undefined} onClick={() => { setSelectedProjectId(null); setPage('projects') }}><IconText icon={FolderKanban}> Projetos</IconText></button>
        <button onClick={showSummary}><IconText icon={ChartColumn}> Resumo</IconText></button>
      </nav>
    </header>
    {summary && <aside className="summary">
      <button className="summary-close" onClick={() => setSummary(null)}><IconText icon={X}> Fechar</IconText></button>
      <h2><IconText icon={ChartColumn}> Resumo do dia</IconText></h2>
      <p><IconText icon={CalendarDays}> Hoje:</IconText> {summary.today}</p>
      <p><IconText icon={TriangleAlert}> Atrasadas:</IconText> {summary.overdue}</p>
      <p><IconText icon={Clock3}> Próximas:</IconText> {summary.upcoming}</p>
      <p><IconText icon={Flame}> Alta prioridade:</IconText> {summary.high_priority}</p>
      <p><IconText icon={Timer}> Tempo hoje:</IconText> {summary.estimated_minutes_today} min</p>
    </aside>}
    {page === 'capture'
      ? <main className="home-view"><HomeToday tasks={tasks} categories={categories} onUpdate={updateTask} /><Capture categories={categories} onSaved={load} /><HomeProjectCarousel projects={projects} onOpenProject={openProject} /><CalendarView tasks={tasks} categories={categories} onTaskCreated={load} /></main>
      : page === 'projects'
        ? <ProjectsView categories={categories} onTasksChanged={load} selectedProjectId={selectedProjectId} onProjectSelectionHandled={() => setSelectedProjectId(null)} onStartTask={startProjectTask} />
        : <main>
          <div className="board-toolbar">
            <h1><IconText icon={LayoutDashboard}> Quadro</IconText></h1>
            <label>Mostrar<select value={boardScope} onChange={(event) => setBoardScope(event.target.value)}>
              <option value="relevant">Hoje e atrasadas</option>
              <option value="all">Todas as tarefas</option>
            </select></label>
            <label>Projeto<select value={boardProjectId} onChange={(event) => { setBoardProjectId(event.target.value); setGroupBy('status') }}>
              <option value="">Todos os projetos</option>
              {projects.map((project) => <option key={project.id} value={project.id}>{project.title}</option>)}
            </select></label>
            <button onClick={() => setGroupBy((current) => current === 'status' ? 'category' : 'status')}><IconText icon={ArrowLeftRight}> Agrupar por {groupBy === 'status' ? 'categoria' : 'status'}</IconText></button>
          </div>
          <DndContext onDragEnd={handleDragEnd}>
            <div className="board">{visibleGroups.map((group) => <Column key={group.id} id={group.id} title={group.title}>{group.tasks.map((task) => <TaskCard key={task.id} task={task} categories={categories} onUpdate={updateTask} />)}</Column>)}</div>
          </DndContext>
        </main>}
  </div>
}

createRoot(document.getElementById('root')).render(<App />)
