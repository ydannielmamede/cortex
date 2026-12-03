import { useEffect, useId, useRef, useState } from 'react'
import { addDays, format } from 'date-fns'
import * as m from 'motion/react-m'
import { Check, ChevronDown, LoaderCircle, Play, RotateCcw, Trash2 } from 'lucide-react'
import { motionTransitions } from '../../motion.js'
import { useTaskActions } from '../../hooks/useTaskActions.js'
import { ESTIMATED_TIME_OPTIONS, PRIORITIES, REPEAT_MODE_OPTIONS, STATUSES, WEEKDAYS } from './constants.js'

function localDateToday() {
  return format(new Date(), 'yyyy-MM-dd')
}

function SpinnerIcon({ tone = '' }) {
  return <m.span className="spinning-icon" animate={{ rotate: 360 }} transition={motionTransitions.spinner} aria-hidden="true">
    <LoaderCircle className={`ui-icon ${tone}`} />
  </m.span>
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

export default function TaskEditor({
  project = null,
  task,
  categories,
  api,
  DialogComponent,
  IconText,
  onRefresh,
  onError,
  initialValues = {},
  initialError = '',
  onCreated,
  onClose,
  layoutId,
}) {
  const Dialog = DialogComponent
  const isCreating = !task
  const initialTask = useRef(task || {
    id: null,
    title: '',
    description: '',
    status: initialValues.status || 'A fazer',
    directory_id: initialValues.directoryId || null,
    category_id: initialValues.categoryId ?? categories[0]?.id ?? '',
    priority: 'média',
    due_at: initialValues.dueAt || null,
    estimated_minutes: 0,
    subtasks: [],
  }).current
  const { createTask, saveTask, moveTaskStatus, deleteTask: removeTask } = useTaskActions()
  const formRef = useRef(null)
  const titleRef = useRef(null)
  const descriptionRef = useRef(null)
  const formId = useId()
  const [isMobile, setIsMobile] = useState(false)
  const [title, setTitle] = useState(initialTask.title)
  const [description, setDescription] = useState(initialTask.description || '')
  const [newSubtaskTitle, setNewSubtaskTitle] = useState('')
  const [status, setStatus] = useState(initialTask.status)
  const [persistedStatus, setPersistedStatus] = useState(initialTask.status)
  const [directoryId, setDirectoryId] = useState(initialTask.directory_id ? String(initialTask.directory_id) : '')
  const [categoryId, setCategoryId] = useState(String(initialTask.category_id))
  const [priority, setPriority] = useState(initialTask.priority)
  const [dueDate, setDueDate] = useState(initialTask.due_at?.slice(0, 10) || '')
  const [dueTime, setDueTime] = useState(initialTask.due_at?.slice(11, 16) || '')
  const [estimatedMinutes, setEstimatedMinutes] = useState(initialTask.estimated_minutes ? String(initialTask.estimated_minutes) : '')
  const [subtasks, setSubtasks] = useState(() => (initialTask.subtasks || []).map((subtask) => ({ ...subtask, key: `existing-${subtask.id}` })))
  const [repeatMode, setRepeatMode] = useState('none')
  const [recurrenceExpanded, setRecurrenceExpanded] = useState(false)
  const [repeatInterval, setRepeatInterval] = useState('1')
  const [repeatWeekdays, setRepeatWeekdays] = useState([])
  const [repeatStartDate, setRepeatStartDate] = useState(initialTask.due_at?.slice(0, 10) || localDateToday())
  const [repeatEndDate, setRepeatEndDate] = useState('')
  const [recurrenceRule, setRecurrenceRule] = useState(null)
  const [initialRecurrence, setInitialRecurrence] = useState(() => isCreating
    ? { mode: 'none', interval: '1', weekdays: [], startDate: initialTask.due_at?.slice(0, 10) || localDateToday(), endDate: '' }
    : null)
  const [loadingRecurrence, setLoadingRecurrence] = useState(!isCreating)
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
    if (isCreating) return
    let active = true
    api(`/api/v1/recurrence/tasks/${initialTask.id}/rule`)
      .then((rule) => {
        if (!active) return
        setRecurrenceRule(rule)
        if (!rule) {
          const startDate = initialTask.due_at?.slice(0, 10) || localDateToday()
          setRepeatStartDate(startDate)
          setInitialRecurrence({ mode: 'none', interval: '1', weekdays: [], startDate, endDate: '' })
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
  }, [api, initialTask.due_at, initialTask.id, isCreating])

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

  const originalTask = initialTask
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
  const hasChanges = isCreating
    ? Boolean(title.trim())
    : title !== originalTask.title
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
    if (!title.trim()) {
      setError('Informe um nome para a tarefa.')
      titleRef.current?.focus()
      return
    }
    if (!hasChanges) return
    if (!categories.some((category) => String(category.id) === categoryId)) {
      setError('Selecione uma categoria para a tarefa.')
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
    let createdTask = null
    try {
      const subtasksToSave = [
        ...subtasks,
        ...(newSubtaskTitle.trim() ? [{ title: newSubtaskTitle.trim(), completed: false }] : []),
      ]
      const taskFields = {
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
      }
      if (isCreating) {
        createdTask = await createTask({
          projectId: project?.id ?? null,
          directoryId: directoryId ? Number(directoryId) : null,
          fields: taskFields,
        })
      } else {
        await saveTask(task.id, taskFields)
        if (project && directoryId !== (task.directory_id ? String(task.directory_id) : '')) {
          await api(`/api/v1/projects/${project.id}/tasks/${task.id}/location`, {
            method: 'PATCH',
            body: JSON.stringify({ directory_id: directoryId ? Number(directoryId) : null }),
          })
        }
      }
      if (repeatMode === 'none') {
        if (recurrenceRule) await api(`/api/v1/recurrence/rules/${recurrenceRule.id}`, { method: 'DELETE' })
      } else {
        if (['weekdays', 'selected_weekdays'].includes(repeatMode) && recurrencePayload().weekdays.length === 0) {
          throw new Error('Selecione pelo menos um dia da semana.')
        }
        const endpoint = recurrenceRule
          ? `/api/v1/recurrence/rules/${recurrenceRule.id}`
          : `/api/v1/recurrence/tasks/${createdTask?.id ?? task.id}/rules`
        const rule = await api(endpoint, {
          method: recurrenceRule ? 'PATCH' : 'POST',
          body: JSON.stringify(recurrencePayload()),
        })
        if (!recurrenceRule && rule?.id) setRecurrenceRule(rule)
      }
      await onRefresh()
      if (createdTask) onCreated?.(createdTask.id)
      onClose()
    } catch (requestError) {
      const createdTaskId = createdTask?.id ?? requestError.createdTaskId
      if (isCreating && createdTaskId) {
        let creationError = requestError.message
        try {
          await onRefresh()
        } catch (refreshError) {
          creationError = `${creationError} Também não foi possível atualizar as listas: ${refreshError.message}`
        }
        onCreated?.(createdTaskId, `A tarefa foi criada, mas houve um erro ao concluir a configuração: ${creationError}`)
        return
      }
      setError(requestError.message)
      onError?.(requestError.message)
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
      await moveTaskStatus(task.id, nextStatus)
      setStatus(nextStatus)
      setPersistedStatus(nextStatus)
      onClose()
    } catch (requestError) {
      setError(requestError.message)
      onError?.(requestError.message)
    } finally {
      setTransitioningStatus(false)
    }
  }

  async function deleteTask() {
    if (!window.confirm(`Excluir a tarefa "${task.title}"? Esta ação não pode ser desfeita.`)) return
    setError('')
    setDeleting(true)
    try {
      await removeTask(task.id)
      onClose()
    } catch (requestError) {
      setError(requestError.message)
      onError?.(requestError.message)
    } finally {
      setDeleting(false)
    }
  }

  return <Dialog
    open
    initialFocusRef={isCreating ? titleRef : undefined}
    title={<input
      ref={titleRef}
      className="project-task-title-input"
      type="text"
      form={formId}
      maxLength={200}
      aria-label="Título da tarefa"
      value={title}
      onChange={(event) => setTitle(event.target.value)}
      placeholder={isCreating ? 'Digite o nome da tarefa' : ''}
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
        {!isCreating && <button type="button" className="project-task-delete-button" onClick={deleteTask} disabled={deleting || saving || transitioningStatus}>
          {deleting ? <><SpinnerIcon tone="icon-tone-red" /> Excluindo...</> : 'Excluir'}
        </button>}
        <span className="project-task-editor-spacer" />
        {!isCreating && <button type="button" className="project-task-status-action" onClick={transitionTaskStatus} disabled={transitioningStatus || saving || deleting}>
          {transitioningStatus
            ? <><SpinnerIcon tone="icon-tone-violet" /> Atualizando...</>
            : status === 'A fazer'
              ? <IconText icon={Play}> Iniciar</IconText>
              : status === 'Em andamento'
                ? <IconText icon={Check}> Concluir</IconText>
                : <IconText icon={RotateCcw}> Reabrir</IconText>}
        </button>}
        <button type="button" className="project-task-cancel-button" onClick={closeEditor} disabled={saving || transitioningStatus}>Cancelar</button>
        <button
          type="submit"
          className={`project-task-save-button${!hasChanges ? ' unchanged' : ''}`}
          disabled={saving || transitioningStatus || loadingRecurrence || recurrenceLoadFailed || (!isCreating && !hasChanges)}
          title={!isCreating && !hasChanges ? 'Faça uma alteração para salvar' : undefined}
        >
          {saving
            ? <><SpinnerIcon tone="icon-tone-violet" /> Salvando...</>
            : <IconText icon={Check}> {isCreating ? 'Criar tarefa' : 'Salvar'}</IconText>}
        </button>
      </div>
    </form>
  </Dialog>
}
