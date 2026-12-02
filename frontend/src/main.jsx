import React, { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { DndContext, useDraggable, useDroppable } from '@dnd-kit/core'
import { addDays, endOfWeek, format, startOfWeek, startOfMonth, endOfMonth, eachDayOfInterval, isSameMonth } from 'date-fns'
import './styles.css'

const STATUSES = ['A fazer', 'Em andamento', 'Concluído']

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
  return <main className="login"><form onSubmit={submit}><h1><span aria-hidden="true">🧠 </span>Cortex</h1><label>Senha<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} /></label>{error && <p className="error">{error}</p>}<button><span aria-hidden="true">🔐 </span>Entrar</button></form></main>
}

function Column({ id, title, children }) {
  const { setNodeRef, isOver } = useDroppable({ id })
  return <section ref={setNodeRef} className={'column ' + (isOver ? 'over' : '')}><h2>{title}</h2>{children}</section>
}

function TaskCard({ task, categories, onUpdate }) {
  const [error, setError] = useState('')
  const { attributes, listeners, setNodeRef, transform } = useDraggable({ id: String(task.id), data: task })
  const style = transform ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` } : undefined
  const dueDate = task.due_at?.slice(0, 10)
  const overdue = task.due_at && new Date(task.due_at) < new Date() && task.status !== 'Concluído'

  async function save(patch) {
    setError('')
    try {
      await onUpdate(task.id, patch)
    } catch (saveError) {
      setError(saveError.message)
    }
  }

  return <article ref={setNodeRef} style={{ ...style, '--category-color': task.category.color }} className="task-card">
    <button className="drag-handle" {...listeners} {...attributes} aria-label="Arrastar tarefa">⠿</button>
    <h3>{task.title}</h3>
    <span className="category-badge">{task.category.name}</span>
    {task.description && <p>{task.description}</p>}
    {task.due_at && <p className={overdue ? 'task-deadline overdue' : 'task-deadline'}>{overdue ? 'Atrasada · ' : 'Prazo · '}{dueDate} {task.due_at.slice(11, 16)}</p>}
    {task.auto_rescheduled_at && <p className="rescheduled-badge">Remanejada automaticamente</p>}
    <div className="quick-controls">
      <label>Status<select value={task.status} onChange={(event) => save({ status: event.target.value })}>{STATUSES.map((status) => <option key={status}>{status}</option>)}</select></label>
      <label>Categoria<select value={task.category.name} onChange={(event) => save({ category_id: categories.find((category) => category.name === event.target.value)?.id })}>{categories.map((category) => <option key={category.id}>{category.name}</option>)}</select></label>
      <label>Remanejar prazo<input aria-label={`Remanejar prazo de ${task.title}`} type="date" value={dueDate || ''} onChange={(event) => {
        const time = task.due_at?.slice(11, 16) || '09:00'
        save({ due_at: event.target.value ? `${event.target.value}T${time}:00` : null })
      }} /></label>
    </div>
    {error && <p className="error">{error}</p>}
  </article>
}

function Capture({ categories, onSaved }) {
  const [text, setText] = useState('')
  const [preview, setPreview] = useState([])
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
    } catch (error) {
      setError(error.message)
    } finally {
      setLoading(false)
    }
  }

  async function confirm() {
    setError('')
    try {
      await api('/api/v1/capture/confirm', { method: 'POST', body: JSON.stringify({ tasks: preview }) })
      setText('')
      setPreview([])
      onSaved()
    } catch (error) {
      setError(error.message)
    }
  }

  function updatePreview(index, patch) {
    setPreview((current) => current.map((task, taskIndex) => taskIndex === index ? { ...task, ...patch } : task))
  }

  return <section className="capture"><h1><span aria-hidden="true">📝 </span>Despejo rápido</h1><textarea maxLength={4000} value={text} onChange={(event) => setText(event.target.value)} placeholder="Escreva todas as tarefas bagunçadas aqui..." /><div className="capture-meta"><span>{text.length}/4000</span><button onClick={organize} disabled={loading}>{loading ? '⏳ Organizando...' : '✨ Organizar com IA'}</button></div>{error && <p className="error">{error}</p>}
    {preview.length > 0 && <div className="preview"><h2><span aria-hidden="true">👀 </span>Prévia — nada foi salvo</h2>{preview.map((task, index) => <article key={index}><label>Título<input value={task.title} onChange={(event) => updatePreview(index, { title: event.target.value })} /></label><label>Categoria<input value={task.category} list="categories" onChange={(event) => updatePreview(index, { category: event.target.value })} /></label><label>Prioridade<select value={task.priority} onChange={(event) => updatePreview(index, { priority: event.target.value })}><option>baixa</option><option>média</option><option>alta</option></select></label><label className="project-preview-toggle"><input type="checkbox" checked={task.is_project || false} onChange={(event) => updatePreview(index, { is_project: event.target.checked, ...(event.target.checked ? { due_at: null, subtasks: [] } : {}) })} />Projeto principal (sem prazo)</label><button className="remove" onClick={() => setPreview((current) => current.filter((_, currentIndex) => currentIndex !== index))}>🗑️ Remover</button></article>) }<datalist id="categories">{categories.map((category) => <option key={category.id} value={category.name} />)}</datalist><button onClick={confirm}>✅ Confirmar e salvar</button></div>}
  </section>
}

function CalendarView() {
  const [month, setMonth] = useState(new Date())
  const [view, setView] = useState('month')
  const [occurrences, setOccurrences] = useState([])

  useEffect(() => {
    const start = view === 'month' ? startOfMonth(month) : startOfWeek(month, { weekStartsOn: 0 })
    const end = view === 'month' ? endOfMonth(month) : endOfWeek(month, { weekStartsOn: 0 })
    api(`/api/v1/recurrence/occurrences?start=${format(start, 'yyyy-MM-dd')}&end=${format(end, 'yyyy-MM-dd')}`)
      .then(setOccurrences)
      .catch(() => setOccurrences([]))
  }, [month, view])

  const start = view === 'month' ? startOfWeek(startOfMonth(month), { weekStartsOn: 0 }) : startOfWeek(month, { weekStartsOn: 0 })
  const end = view === 'month' ? endOfWeek(endOfMonth(month), { weekStartsOn: 0 }) : endOfWeek(month, { weekStartsOn: 0 })
  const days = eachDayOfInterval({ start, end })

  return <main><div className="board-toolbar"><h1><span aria-hidden="true">🗓️ </span>Calendário</h1><div><button onClick={() => setMonth(view === 'month' ? addDays(month, -30) : addDays(month, -7))}>◀ Anterior</button><button onClick={() => setMonth(new Date())}>📍 Hoje</button><button onClick={() => setMonth(view === 'month' ? addDays(month, 30) : addDays(month, 7))}>Próximo ▶</button><button onClick={() => setView((current) => current === 'month' ? 'week' : 'month')}>{view === 'month' ? '📆 Semana' : '🗓️ Mês'}</button></div></div>
    <div className={view === 'month' ? 'calendar month' : 'calendar week'}>{days.map((day) => <section key={day.toISOString()} className={'calendar-day ' + (!isSameMonth(day, month) ? 'muted' : '')}><h3>{format(day, 'EEE d')}</h3>{occurrences.filter((item) => item.occurrence_date === format(day, 'yyyy-MM-dd')).map((item) => <article key={item.id}>{item.time && <time>{item.time} </time>}{item.title}{item.completed ? ' ✓' : ''}</article>)}</section>)}</div>
  </main>
}

function ProjectCard({ project, onRefresh }) {
  const [taskTitle, setTaskTitle] = useState('')
  const [taskDate, setTaskDate] = useState('')
  const [taskTime, setTaskTime] = useState('')
  const [expandedTasks, setExpandedTasks] = useState({})
  const [childTitles, setChildTitles] = useState({})
  const [childDates, setChildDates] = useState({})
  const [error, setError] = useState('')

  async function addTask(event) {
    event.preventDefault()
    setError('')
    try {
      await api(`/api/v1/projects/${project.id}/tasks`, {
        method: 'POST',
        body: JSON.stringify({
          title: taskTitle,
          due_at: taskDate ? `${taskDate}T${taskTime || '09:00'}:00` : null,
        }),
      })
      setTaskTitle('')
      setTaskDate('')
      setTaskTime('')
      await onRefresh()
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  async function setProjectStatus(status) {
    setError('')
    try {
      await api(`/api/v1/tasks/${project.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      })
      await onRefresh()
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  async function setTaskStatus(taskId, status) {
    setError('')
    try {
      await api(`/api/v1/tasks/${taskId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      })
      await onRefresh()
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  async function addChildTask(taskId, event) {
    event.preventDefault()
    const title = childTitles[taskId]?.trim()
    if (!title) return
    setError('')
    try {
      await api(`/api/v1/projects/${project.id}/tasks/${taskId}/children`, {
        method: 'POST',
        body: JSON.stringify({
          title,
          due_at: childDates[taskId] ? `${childDates[taskId]}T09:00:00` : null,
        }),
      })
      setChildTitles((current) => ({ ...current, [taskId]: '' }))
      setExpandedTasks((current) => ({ ...current, [taskId]: true }))
      await onRefresh()
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  return <article className="project-card" style={{ '--category-color': project.category.color }}>
    <div className="project-heading">
      <div><h2><span aria-hidden="true">📁 </span>{project.title}</h2><p>{project.description || project.category.name}</p></div>
      <label>Status do projeto<select value={project.status} onChange={(event) => setProjectStatus(event.target.value)}>{STATUSES.map((status) => <option key={status}>{status}</option>)}</select></label>
    </div>
    <h3><span aria-hidden="true">📌 </span>Tarefas vinculadas</h3>
    {project.tasks.length === 0 ? <p>Ainda não há tarefas neste projeto.</p> : <ul className="project-task-list">{project.tasks.map((task) => {
      const completed = task.status === 'Concluído'
      return <li key={task.id} className={completed ? 'completed' : ''}>
      <div className="project-task-main">
        <div className="project-task-row">
          <div className="project-task-leading">
          <div className="project-task-actions">
            <button type="button" className="expand-task-button" aria-label={`${expandedTasks[task.id] ? 'Recolher' : 'Expandir'} tarefas de ${task.title}`} aria-expanded={Boolean(expandedTasks[task.id])} onClick={() => setExpandedTasks((current) => ({ ...current, [task.id]: !current[task.id] }))}>
              <span className={expandedTasks[task.id] ? 'disclosure-arrow expanded' : 'disclosure-arrow'} aria-hidden="true">▶</span>
              <span className="disclosure-count">{task.children.length}</span>
            </button>
          </div>
          <span className="project-task-title">{completed && <span className="completed-indicator" aria-label="Concluída">✓ </span>}<span>{task.title}</span>{task.due_at && <small> · {task.due_at.slice(0, 10)} {task.due_at.slice(11, 16)}</small>}</span>
          </div>
          <div className="project-task-actions">
            <select aria-label={`Status de ${task.title}`} value={task.status} onChange={(event) => setTaskStatus(task.id, event.target.value)}>{STATUSES.map((status) => <option key={status}>{status}</option>)}</select>
          </div>
        </div>
        {expandedTasks[task.id] && <div className="child-task-panel">
          {task.children.length > 0 && <ul className="child-task-list">{task.children.map((child) => {
            const childCompleted = child.status === 'Concluído'
            return <li key={child.id} className={childCompleted ? 'completed' : ''}>
              <span className="project-task-title">{childCompleted && <span className="completed-indicator" aria-label="Concluída">✓ </span>}<span>{child.title}</span>{child.due_at && <small> · {child.due_at.slice(0, 10)} {child.due_at.slice(11, 16)}</small>}</span>
              <select aria-label={`Status de ${child.title}`} value={child.status} onChange={(event) => setTaskStatus(child.id, event.target.value)}>{STATUSES.map((status) => <option key={status}>{status}</option>)}</select>
            </li>
          })}</ul>}
          <form className="child-task-form" onSubmit={(event) => addChildTask(task.id, event)}>
            <label>Tarefa menor<input required maxLength={200} value={childTitles[task.id] || ''} onChange={(event) => setChildTitles((current) => ({ ...current, [task.id]: event.target.value }))} placeholder="Ex.: ajustar navegação mobile" /></label>
            <label>Data (opcional)<input type="date" value={childDates[task.id] || ''} onChange={(event) => setChildDates((current) => ({ ...current, [task.id]: event.target.value }))} /></label>
            <button type="submit">➕ Adicionar</button>
          </form>
        </div>}
      </div>
    </li>
    })}</ul>}
    <form className="project-task-form" onSubmit={addTask}>
      <label>Nova tarefa<input required maxLength={200} value={taskTitle} onChange={(event) => setTaskTitle(event.target.value)} placeholder="Ex.: alterar front-end" /></label>
      <label>Data (opcional)<input type="date" value={taskDate} onChange={(event) => setTaskDate(event.target.value)} /></label>
      {taskDate && <label>Hora<input type="time" value={taskTime} onChange={(event) => setTaskTime(event.target.value)} /></label>}
      <button type="submit">➕ Adicionar tarefa</button>
    </form>
    {error && <p className="error">{error}</p>}
  </article>
}

function ProjectsView({ categories, onTasksChanged }) {
  const [projects, setProjects] = useState([])
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [error, setError] = useState('')

  async function loadProjects() {
    const result = await api('/api/v1/projects')
    setProjects(result)
    onTasksChanged()
  }

  useEffect(() => {
    loadProjects().catch((requestError) => setError(requestError.message))
  }, [])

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
      await loadProjects()
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  return <main className="projects-view">
    <h1><span aria-hidden="true">🚀 </span>Projetos</h1>
    <form className="new-project-form" onSubmit={createProject}>
      <label>Nome do projeto<input required maxLength={200} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Ex.: Trabalhar no projeto X" /></label>
      <label>Descrição (opcional)<input value={description} onChange={(event) => setDescription(event.target.value)} /></label>
      <label>Categoria<select required value={categoryId} onChange={(event) => setCategoryId(event.target.value)}><option value="">Selecione</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
      <button type="submit">✨ Criar projeto</button>
    </form>
    {error && <p className="error">{error}</p>}
    {projects.length === 0 ? <p>Nenhum projeto cadastrado.</p> : projects.map((project) => <ProjectCard key={project.id} project={project} onRefresh={loadProjects} />)}
  </main>
}

function App() {
  const [authenticated, setAuthenticated] = useState(null)
  const [tasks, setTasks] = useState([])
  const [categories, setCategories] = useState([])
  const [groupBy, setGroupBy] = useState('status')
  const [boardScope, setBoardScope] = useState('relevant')
  const [summary, setSummary] = useState(null)
  const [page, setPage] = useState('capture')

  async function load() {
    const [taskData, categoryData] = await Promise.all([api('/api/v1/tasks'), api('/api/v1/categories')])
    setTasks(taskData)
    setCategories(categoryData)
  }

  useEffect(() => {
    api('/api/v1/auth/me').then(() => { setAuthenticated(true); load() }).catch(() => setAuthenticated(false))
  }, [])

  async function updateTask(id, patch) {
    const updated = await api(`/api/v1/tasks/${id}`, { method: 'PATCH', body: JSON.stringify(patch) })
    setTasks((current) => current.map((task) => task.id === id ? updated : task))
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

  if (authenticated === null) return <main>Carregando...</main>
  if (!authenticated) return <Login onLoggedIn={() => { setAuthenticated(true); load() }} />

  const groups = groupBy === 'status'
    ? STATUSES.map((name) => ({ id: name, title: name, tasks: tasks.filter((task) => task.status === name) }))
    : categories.map((category) => ({ id: category.name, title: category.name, tasks: tasks.filter((task) => task.category.name === category.name) }))
  const today = format(new Date(), 'yyyy-MM-dd')
  const visibleTasks = boardScope === 'all'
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

  return <div className="app"><header><strong><span aria-hidden="true">🧠 </span>Cortex</strong><nav><button onClick={() => setPage('capture')}>📝 Capturar</button><button onClick={() => setPage('board')}>📋 Quadro</button><button onClick={() => setPage('projects')}>🚀 Projetos</button><button onClick={() => setPage('calendar')}>🗓️ Calendário</button><button onClick={showSummary}>📊 Resumo</button></nav></header>
    {summary && <aside className="summary"><button onClick={() => setSummary(null)}>✖ Fechar</button><h2>📊 Resumo do dia</h2><p>📅 Hoje: {summary.today}</p><p>⚠️ Atrasadas: {summary.overdue}</p><p>⏭️ Próximas: {summary.upcoming}</p><p>🔥 Alta prioridade: {summary.high_priority}</p><p>⏱️ Tempo hoje: {summary.estimated_minutes_today} min</p></aside>}
    {page === 'capture' ? <Capture categories={categories} onSaved={load} /> : page === 'calendar' ? <CalendarView /> : page === 'projects' ? <ProjectsView categories={categories} onTasksChanged={load} /> : <main><div className="board-toolbar"><h1><span aria-hidden="true">📋 </span>Quadro</h1><label>Mostrar<select value={boardScope} onChange={(event) => setBoardScope(event.target.value)}><option value="relevant">📅 Hoje e atrasadas</option><option value="all">🗂️ Todas as tarefas</option></select></label><button onClick={() => setGroupBy((current) => current === 'status' ? 'category' : 'status')}>↔️ Agrupar por {groupBy === 'status' ? 'categoria' : 'status'}</button></div><DndContext onDragEnd={handleDragEnd}><div className="board">{visibleGroups.map((group) => <Column key={group.id} id={group.id} title={group.title}>{group.tasks.map((task) => <TaskCard key={task.id} task={task} categories={categories} onUpdate={updateTask} />)}</Column>)}</div></DndContext></main>}
  </div>
}

createRoot(document.getElementById('root')).render(<App />)
