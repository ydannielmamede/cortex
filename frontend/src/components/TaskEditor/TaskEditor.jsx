import { useEffect, useId, useRef, useState } from 'react'
import { addDays, format } from 'date-fns'
import { Check, ChevronDown, LoaderCircle, Play, RotateCcw, Sparkles, Trash2 } from 'lucide-react'
import { useTaskActions } from '../../hooks/useTaskActions.js'
import { usePresence } from '../../motion.js'
import { ESTIMATED_TIME_OPTIONS, PRIORITIES, REPEAT_MODE_OPTIONS, STATUSES, WEEKDAYS } from './constants.js'
import { getCaptureConfirmedTaskId, getCategoryOptions, getDraftSuggestedFields, NEW_CATEGORY_ID, taskDraftToInitialTask } from './draft.js'

function localDateToday() {
  return format(new Date(), 'yyyy-MM-dd')
}

function SpinnerIcon({ tone = '' }) {
  return <span className="spinning-icon" aria-hidden="true">
    <LoaderCircle className={`ui-icon ${tone}`} />
  </span>
}

function SuggestedMarker({ suggested }) {
  return suggested
    ? <span className="project-task-ai-suggestion" role="img" title="Sugerido pela IA" aria-label="Sugerido pela IA">
      <Sparkles className="ui-icon" aria-hidden="true" />
    </span>
    : null
}

function TaskStatusPicker({ value, onChange, suggestedFields, onEdit }) {
  const optionRefs = useRef([])

  function handleKeyDown(event, index) {
    let nextIndex = index
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') nextIndex = (index + 1) % STATUSES.length
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') nextIndex = (index - 1 + STATUSES.length) % STATUSES.length
    else if (event.key === 'Home') nextIndex = 0
    else if (event.key === 'End') nextIndex = STATUSES.length - 1
    else return
    event.preventDefault()
    onEdit('status')
    onChange(STATUSES[nextIndex])
    optionRefs.current[nextIndex]?.focus()
  }

  return <div className="project-task-editor-control">
    <span className="project-task-editor-label">Status<SuggestedMarker suggested={suggestedFields.has('status')} /></span>
    <div className="task-status-segmented" role="radiogroup" aria-label="Status">
      {STATUSES.map((status, index) => <button
        key={status}
        ref={(element) => { optionRefs.current[index] = element }}
        type="button"
        role="radio"
        aria-checked={value === status}
        tabIndex={value === status ? 0 : -1}
        className={value === status ? 'active' : ''}
        onClick={() => {
          onEdit('status')
          onChange(status)
        }}
        onKeyDown={(event) => handleKeyDown(event, index)}
      >{status}</button>)}
    </div>
  </div>
}

function ChoiceChips({ label, value, options, onChange, allowEmpty = false, className = '', suggestedFields, suggestedField, onEdit }) {
  const optionRefs = useRef([])

  function handleKeyDown(event, index) {
    let nextIndex = index
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') nextIndex = (index + 1) % options.length
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') nextIndex = (index - 1 + options.length) % options.length
    else if (event.key === 'Home') nextIndex = 0
    else if (event.key === 'End') nextIndex = options.length - 1
    else return
    event.preventDefault()
    onEdit?.(suggestedField)
    onChange(options[nextIndex].value)
    optionRefs.current[nextIndex]?.focus()
  }

  return <div className={`project-task-editor-control ${className}`}>
    <span className="project-task-editor-label">{label}<SuggestedMarker suggested={suggestedFields?.has(suggestedField)} /></span>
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
          onClick={() => {
            onEdit?.(suggestedField)
            onChange(allowEmpty && selected ? '' : option.value)
          }}
          onKeyDown={(event) => handleKeyDown(event, index)}
        >
          {option.color && <span className="project-choice-dot" style={{ '--choice-color': option.color }} aria-hidden="true" />}
          {option.label}
        </button>
      })}
    </div>
  </div>
}

function ChoicePicker({ label, options, value, onChange, suggestedFields, suggestedField, onEdit }) {
  const labelId = useId()
  const pickerRef = useRef(null)
  const triggerRef = useRef(null)
  const optionRefs = useRef([])
  const [open, setOpen] = useState(false)
  const { mounted: menuMounted, phase: menuPhase, willChangeStyle: menuWillChange } = usePresence(open)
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
    onEdit?.(suggestedField)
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
    <span className="project-task-editor-label" id={labelId}>{label}<SuggestedMarker suggested={suggestedFields?.has(suggestedField)} /></span>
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
    {menuMounted && <div
      className={`section-picker-options is-${menuPhase}`}
      style={menuWillChange}
      role="listbox"
      aria-labelledby={labelId}
    >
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

function SectionPicker({ directories, value, onChange, suggestedFields, onEdit }) {
  return <ChoicePicker
    label="Tópico"
    options={[{ id: '', name: 'Sem tópico' }, ...directories]}
    value={value}
    onChange={onChange}
    suggestedFields={suggestedFields}
    suggestedField="section"
    onEdit={onEdit}
  />
}

export default function TaskEditor({
  open = true,
  project = null,
  projects = [],
  task,
  categories,
  api,
  DialogComponent,
  IconText,
  onRefresh,
  onError,
  initialValues = {},
  draft = null,
  saveBehavior = 'persist',
  onReturn,
  onPersistedCreated,
  initialError = '',
  onCreated,
  onClose,
  layoutId,
}) {
  const Dialog = DialogComponent
  const isCreating = !task
  const initialTask = useRef(task || taskDraftToInitialTask(draft || {}, initialValues, categories)).current
  const isProjectDraft = isCreating && initialTask.is_project
  const initialItemKind = isProjectDraft
    ? 'project'
    : task
      ? (task.is_reminder || !project ? 'reminder' : 'task')
      : (initialTask.is_reminder ? 'reminder' : 'task')
  const initialProjectId = project?.id ? String(project.id) : (initialValues.projectId ? String(initialValues.projectId) : '')
  const initialRecurrenceDraft = initialTask.recurrence
  const { createTask, saveTask, moveTaskStatus, deleteTask: removeTask } = useTaskActions()
  const formRef = useRef(null)
  const titleRef = useRef(null)
  const descriptionRef = useRef(null)
  const formId = useId()
  const [isMobile, setIsMobile] = useState(false)
  const [itemKind, setItemKind] = useState(initialItemKind)
  const [selectedProjectId, setSelectedProjectId] = useState(initialProjectId)
  const [title, setTitle] = useState(initialTask.title)
  const [description, setDescription] = useState(initialTask.description || '')
  const [projectColor, setProjectColor] = useState(initialTask.project_color || '#6366f1')
  const [newSubtaskTitle, setNewSubtaskTitle] = useState('')
  const [status, setStatus] = useState(initialTask.status)
  const [persistedStatus, setPersistedStatus] = useState(initialTask.status)
  const [directoryId, setDirectoryId] = useState(initialTask.directory_id ? String(initialTask.directory_id) : '')
  const [categoryId, setCategoryId] = useState(() => {
    if (initialItemKind !== 'reminder') return ''
    if (initialTask.category_id != null) return String(initialTask.category_id)
    return ''
  })
  const [newCategoryName, setNewCategoryName] = useState(initialTask.new_category_name || '')
  const [newCategoryColor, setNewCategoryColor] = useState(initialTask.new_category_color || '')
  const [priority, setPriority] = useState(initialTask.priority)
  const [dueDate, setDueDate] = useState(() => (
    initialTask.due_at?.slice(0, 10)
      || (isCreating && initialItemKind === 'reminder' && !draft ? localDateToday() : '')
  ))
  const [dueTime, setDueTime] = useState(initialTask.due_at?.slice(11, 16) || '')
  const [estimatedMinutes, setEstimatedMinutes] = useState(initialTask.estimated_minutes ? String(initialTask.estimated_minutes) : '')
  const [subtasks, setSubtasks] = useState(() => (initialTask.subtasks || []).map((subtask, index) => ({
    ...subtask,
    key: subtask.key || `existing-${subtask.id ?? index}`,
  })))
  const [repeatMode, setRepeatMode] = useState(initialRecurrenceDraft?.mode || 'none')
  const [recurrenceExpanded, setRecurrenceExpanded] = useState(Boolean(initialRecurrenceDraft?.mode && initialRecurrenceDraft.mode !== 'none'))
  const [repeatInterval, setRepeatInterval] = useState(initialRecurrenceDraft?.interval || '1')
  const [repeatWeekdays, setRepeatWeekdays] = useState(initialRecurrenceDraft?.weekdays || [])
  const [repeatStartDate, setRepeatStartDate] = useState(initialRecurrenceDraft?.startDate || initialTask.due_at?.slice(0, 10) || localDateToday())
  const [repeatEndDate, setRepeatEndDate] = useState(initialRecurrenceDraft?.endDate || '')
  const [recurrenceRule, setRecurrenceRule] = useState(null)
  const [initialRecurrence, setInitialRecurrence] = useState(() => isCreating
    ? initialRecurrenceDraft || { mode: 'none', interval: '1', weekdays: [], startDate: initialTask.due_at?.slice(0, 10) || localDateToday(), endDate: '' }
    : null)
  const [loadingRecurrence, setLoadingRecurrence] = useState(!isCreating)
  const [recurrenceLoadFailed, setRecurrenceLoadFailed] = useState(false)
  const [saving, setSaving] = useState(false)
  const [transitioningStatus, setTransitioningStatus] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState(initialError)
  const [nextSubtaskKey, setNextSubtaskKey] = useState(0)
  const [suggestedFields, setSuggestedFields] = useState(() => getDraftSuggestedFields(draft))
  const completedSubtaskCount = subtasks.filter((subtask) => subtask.completed).length

  function markFieldEdited(field) {
    if (!field) return
    const groups = [
      ['dueDate', 'dueTime', 'due_at'],
      ['estimate', 'estimated_minutes'],
      ['section', 'directory_id'],
    ]
    const names = groups.find((group) => group.includes(field)) || [field]
    setSuggestedFields((current) => {
      if (!names.some((name) => current.has(name))) return current
      const next = new Set(current)
      names.forEach((name) => next.delete(name))
      return next
    })
  }

  useEffect(() => {
    const textarea = descriptionRef.current
    if (!textarea) return undefined
    if (typeof CSS !== 'undefined' && CSS.supports?.('field-sizing', 'content')) return undefined
    const frame = window.requestAnimationFrame(() => {
      textarea.style.height = 'auto'
      textarea.style.height = `${textarea.scrollHeight}px`
    })
    return () => window.cancelAnimationFrame(frame)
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
          : rule.kind === 'weekly' ? weekdays.length
            ? Number(rule.interval || 1) > 1 ? 'selected_weekdays_interval' : 'selected_weekdays'
            : 'weekly'
            : rule.kind === 'monthly' ? Number(rule.interval || 1) > 1 ? 'monthly_interval' : 'monthly'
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
    markFieldEdited('recurrence')
    setRepeatWeekdays((current) => current.includes(day)
      ? current.filter((value) => value !== day)
      : [...current, day].sort((a, b) => a - b))
  }

  function updateSubtask(key, patch) {
    markFieldEdited('subtasks')
    setSubtasks((current) => current.map((subtask) => subtask.key === key ? { ...subtask, ...patch } : subtask))
  }

  function addSubtask(subtaskTitle) {
    const trimmedTitle = subtaskTitle.trim()
    if (!trimmedTitle) return false
    markFieldEdited('subtasks')
    setSubtasks((current) => [...current, { key: `new-${nextSubtaskKey}`, title: trimmedTitle, completed: false }])
    setNextSubtaskKey((value) => value + 1)
    setNewSubtaskTitle('')
    return true
  }

  function recurrencePayload() {
    const weekdayModes = ['selected_weekdays', 'selected_weekdays_interval']
    const weeklyModes = ['weekly', 'selected_weekdays_interval']
    const weekdays = repeatMode === 'weekdays' ? [1, 2, 3, 4, 5]
      : weekdayModes.includes(repeatMode) ? repeatWeekdays : []
    return {
      kind: repeatMode === 'weekdays' || repeatMode === 'selected_weekdays' ? 'weekdays'
        : repeatMode === 'monthly_interval' ? 'monthly'
          : repeatMode === 'every_n_days' ? 'every_n_days'
            : weeklyModes.includes(repeatMode) ? 'weekly'
              : repeatMode,
      interval: ['every_n_days', 'weekly', 'selected_weekdays_interval', 'monthly_interval'].includes(repeatMode)
        ? Number(repeatInterval)
        : 1,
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
  const isReminder = !isProjectDraft && itemKind === 'reminder'
  const activeProjects = projects.filter((candidate) => !candidate.is_archived || String(candidate.id) === selectedProjectId)
  const activeProject = activeProjects.find((candidate) => String(candidate.id) === selectedProjectId) || null
  const originalCategoryId = originalTask.category_id != null ? String(originalTask.category_id) : ''
  const hasChanges = isCreating
    ? Boolean(title.trim())
    : title !== originalTask.title
    || description !== (originalTask.description || '')
    || (isProjectDraft && projectColor !== (originalTask.project_color || '#6366f1'))
    || itemKind !== initialItemKind
    || selectedProjectId !== initialProjectId
    || status !== persistedStatus
    || directoryId !== (originalTask.directory_id ? String(originalTask.directory_id) : '')
    || categoryId !== originalCategoryId
    || priority !== originalTask.priority
    || dueDate !== (originalTask.due_at?.slice(0, 10) || '')
    || dueTime !== (originalTask.due_at?.slice(11, 16) || '')
    || Number(estimatedMinutes || 0) !== originalTask.estimated_minutes
    || subtasksChanged
    || Boolean(newSubtaskTitle.trim())
    || recurrenceChanged
  const selectedDirectoryName = activeProject?.directories.find((directory) => String(directory.id) === directoryId)?.name
  const repeatModeLabel = REPEAT_MODE_OPTIONS.find((option) => option.value === repeatMode)?.label || 'Não repetir'
  const categoryOptions = getCategoryOptions(categories, {
    includeUncategorized: true,
    newCategoryName,
    newCategoryColor,
  })
  const projectOptions = [
    { id: '', name: draft?.projectIsNew && draft?.projectName ? `${draft.projectName} (novo)` : 'Selecione um projeto', color: null },
    ...activeProjects.map((candidate) => ({
      id: String(candidate.id),
      name: candidate.title,
      color: candidate.project_color || '#6366f1',
    })),
  ]
  const estimateOptions = estimatedMinutes && !ESTIMATED_TIME_OPTIONS.some((option) => option.value === estimatedMinutes)
    ? [...ESTIMATED_TIME_OPTIONS, { value: estimatedMinutes, label: `${estimatedMinutes} min` }]
    : ESTIMATED_TIME_OPTIONS
  const dueDateShortcuts = [
    { label: 'Hoje', date: localDateToday() },
    { label: 'Amanhã', date: format(addDays(new Date(), 1), 'yyyy-MM-dd') },
    { label: 'Próxima semana', date: format(addDays(new Date(), 7), 'yyyy-MM-dd') },
  ]

  function closeEditor() {
    if (saving || transitioningStatus || deleting) return
    if (saveBehavior !== 'return' && !draft && hasChanges && !window.confirm('Há alterações não salvas. Deseja fechar sem salvar?')) return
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
      setError(`Informe um nome para ${isProjectDraft ? 'o projeto' : isReminder ? 'o lembrete' : 'a tarefa'}.`)
      titleRef.current?.focus()
      return
    }
    if (!hasChanges) return
    if (isReminder && !dueDate && saveBehavior !== 'return') {
      setError('Informe a data do lembrete.')
      return
    }
    if (!isProjectDraft && !isReminder && !activeProject && !(saveBehavior === 'return' && draft?.projectName)) {
      setError('Escolha o projeto desta tarefa (ou mude o tipo para Lembrete).')
      return
    }
    const creatingCategory = isReminder && categoryId === NEW_CATEGORY_ID
    if (creatingCategory && !newCategoryName.trim()) {
      setError('Informe o nome da nova categoria.')
      return
    }
    if (isReminder && !creatingCategory && categoryId !== '' && !categories.some((category) => String(category.id) === categoryId)) {
      setError('A categoria selecionada não foi encontrada.')
      return
    }
    if (['selected_weekdays', 'selected_weekdays_interval'].includes(repeatMode) && !repeatWeekdays.length) {
      setError('Selecione pelo menos um dia da semana.')
      return
    }
    if (subtasks.some((subtask) => !subtask.title.trim())) {
      setError('Preencha ou remova os itens sem título da checklist.')
      return
    }
    setSaving(true)
    let createdTask = null
    let createdTaskId = null
    try {
      const subtasksToSave = [
        ...subtasks,
        ...(newSubtaskTitle.trim() ? [{ title: newSubtaskTitle.trim(), completed: false }] : []),
      ]
      const resolvedCategoryId = !isReminder || creatingCategory || !categoryId ? null : Number(categoryId)
      const taskFields = {
        title: title.trim(),
        description: description.trim() || null,
        status: isReminder ? (status === 'Concluído' ? 'Concluído' : 'A fazer') : status,
        ...(isReminder ? { category_id: resolvedCategoryId } : {}),
        priority,
        due_at: !isProjectDraft && dueDate ? `${dueDate}T${dueTime ? `${dueTime}:00` : '00:00:00'}` : null,
        estimated_minutes: isReminder || isProjectDraft ? 0 : Number(estimatedMinutes || 0),
        subtasks: isProjectDraft ? [] : subtasksToSave
          .filter((subtask) => subtask.title.trim())
          .map(({ id, title: subtaskTitle, completed: isCompleted }) => ({
            ...(id ? { id } : {}),
            title: subtaskTitle.trim(),
            completed: isCompleted,
          })),
      }
      const selectedCategory = categories.find((category) => String(category.id) === categoryId)
      const returnedDraft = {
        title: taskFields.title,
        description: taskFields.description || '',
        isProject: isProjectDraft,
        isReminder,
        itemType: isProjectDraft ? 'project' : isReminder ? 'reminder' : 'task',
        status: taskFields.status,
        category: !isReminder
          ? null
          : creatingCategory
          ? { type: 'new', name: newCategoryName.trim(), color: newCategoryColor || '#4F46E5' }
          : selectedCategory
            ? { id: selectedCategory.id, name: selectedCategory.name, color: selectedCategory.color }
            : null,
        projectColor,
        priority,
        dueDate,
        dueTime: dueTime || '',
        estimatedMinutes: isProjectDraft || isReminder ? 0 : taskFields.estimated_minutes,
        subtasks: taskFields.subtasks.map(({ title: subtaskTitle, completed }) => ({
          title: subtaskTitle,
          completed,
        })),
        projectId: isReminder ? null : (activeProject?.id ?? null),
        projectName: isReminder ? '' : (activeProject?.title || (!selectedProjectId ? draft?.projectName : '') || ''),
        projectIsNew: Boolean(!isProjectDraft && !isReminder && !activeProject?.id && draft?.projectName),
        directoryId: isReminder || !directoryId ? null : Number(directoryId),
        sectionName: isReminder
          ? ''
          : (activeProject?.directories.find((directory) => String(directory.id) === directoryId)?.name
            || (directoryId ? '' : draft?.sectionName)
            || ''),
        sectionIsNew: Boolean(!isProjectDraft && !isReminder && !directoryId && draft?.sectionName),
        invalidDateExpression: draft?.invalidDateExpression || '',
        invalidDateWarning: draft?.invalidDateWarning || '',
        aiSuggestedFields: [...suggestedFields],
        recurrence: {
          mode: repeatMode,
          interval: repeatInterval,
          weekdays: repeatWeekdays,
          startDate: repeatStartDate,
          endDate: repeatEndDate,
        },
      }
      if (saveBehavior === 'return') {
        onReturn?.(returnedDraft)
        onClose()
        return
      }
      const createWithNewCategory = isReminder && creatingCategory && isCreating
      if (creatingCategory && !createWithNewCategory) {
        taskFields.category_name = newCategoryName.trim()
        taskFields.category_color = newCategoryColor || '#4F46E5'
      }
      if (createWithNewCategory) {
        const result = await api('/api/v1/capture/confirm', {
          method: 'POST',
          body: JSON.stringify({
            tasks: [{
              title: taskFields.title,
              description: taskFields.description || '',
              category: newCategoryName.trim(),
              category_color: newCategoryColor || '#4F46E5',
              item_type: isProjectDraft ? 'project' : isReminder ? 'reminder' : 'task',
              is_project: isProjectDraft,
              is_reminder: isReminder,
              project_name: isProjectDraft || isReminder ? null : activeProject?.title || draft?.projectName || null,
              directory_name: isProjectDraft || isReminder
                ? null
                : activeProject?.directories.find((directory) => String(directory.id) === directoryId)?.name
                  || draft?.sectionName
                  || null,
              priority: taskFields.priority,
              due_at: taskFields.due_at,
              estimated_minutes: taskFields.estimated_minutes,
              status: taskFields.status,
              subtasks: taskFields.subtasks,
            }],
          }),
        })
        createdTaskId = getCaptureConfirmedTaskId(result)
        createdTask = { id: createdTaskId }
      }
      if (!createWithNewCategory && isProjectDraft) {
        createdTask = await api('/api/v1/projects', {
          method: 'POST',
          body: JSON.stringify({
            title: taskFields.title,
            description: taskFields.description,
            project_color: projectColor,
            priority: taskFields.priority,
          }),
        })
        createdTaskId = createdTask?.id ?? null
      } else if (!createWithNewCategory && isCreating) {
        createdTask = await createTask({
          projectId: isReminder ? null : (activeProject?.id ?? null),
          directoryId: isReminder || !directoryId ? null : Number(directoryId),
          fields: taskFields,
        })
        createdTaskId = createdTask?.id ?? null
      } else if (!createWithNewCategory) {
        const updatePayload = {
          ...taskFields,
          is_reminder: isReminder,
          parent_task_id: isReminder || directoryId ? null : (activeProject?.id ?? null),
          directory_id: isReminder || !directoryId ? null : Number(directoryId),
        }
        await saveTask(task.id, updatePayload)
      }
      if (!isProjectDraft && repeatMode === 'none') {
        if (recurrenceRule) await api(`/api/v1/recurrence/rules/${recurrenceRule.id}`, { method: 'DELETE' })
      } else if (!isProjectDraft) {
        if (['weekdays', 'selected_weekdays', 'selected_weekdays_interval'].includes(repeatMode) && recurrencePayload().weekdays.length === 0) {
          throw new Error('Selecione pelo menos um dia da semana.')
        }
        const targetTaskId = createdTaskId ?? task?.id
        if (!targetTaskId) throw new Error('Não foi possível identificar a tarefa para salvar a repetição.')
        const endpoint = recurrenceRule
          ? `/api/v1/recurrence/rules/${recurrenceRule.id}`
          : `/api/v1/recurrence/tasks/${targetTaskId}/rules`
        const rule = await api(endpoint, {
          method: recurrenceRule ? 'PATCH' : 'POST',
          body: JSON.stringify(recurrencePayload()),
        })
        if (!recurrenceRule && rule?.id) setRecurrenceRule(rule)
      }
      await onRefresh()
      if (createdTaskId) onCreated?.(createdTaskId)
      if (createdTaskId) onPersistedCreated?.(createdTaskId)
      onClose()
    } catch (requestError) {
      const persistedTaskId = createdTaskId ?? createdTask?.id ?? requestError?.createdTaskId ?? null
      if (isCreating && persistedTaskId) {
        let creationError = requestError?.message || 'Não foi possível concluir a configuração.'
        try {
          await onRefresh()
        } catch (refreshError) {
          creationError = `${creationError} Também não foi possível atualizar as listas: ${refreshError.message}`
        }
        onCreated?.(persistedTaskId, `A tarefa foi criada, mas houve um erro ao concluir a configuração: ${creationError}`)
        return
      }
      setError(requestError?.message || 'Não foi possível salvar.')
      onError?.(requestError?.message || 'Não foi possível salvar.')
    } finally {
      setSaving(false)
    }
  }

  async function transitionTaskStatus() {
    const nextStatus = isReminder
      ? (status === 'Concluído' ? 'A fazer' : 'Concluído')
      : status === 'A fazer'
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

  async function deleteSelectedCategory() {
    const targetCategory = categories.find((candidate) => String(candidate.id) === categoryId)
    if (!targetCategory) return
    if (!window.confirm(`Excluir a categoria "${targetCategory.name}"? Os itens vinculados ficarão sem categoria.`)) return
    setError('')
    try {
      await api(`/api/v1/categories/${targetCategory.id}`, { method: 'DELETE' })
      setCategoryId('')
      await onRefresh()
    } catch (requestError) {
      setError(requestError.message)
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
    open={open}
    initialFocusRef={isCreating ? titleRef : undefined}
    title={<span className="project-task-title-with-suggestion">
      <input
        ref={titleRef}
        className="project-task-title-input"
        type="text"
        form={formId}
        maxLength={200}
        aria-label="Título da tarefa"
        value={title}
        onChange={(event) => {
          markFieldEdited('title')
          setTitle(event.target.value)
        }}
        placeholder={isCreating ? `Digite o nome d${isProjectDraft ? 'o projeto' : isReminder ? 'o lembrete' : 'a tarefa'}` : ''}
      />
      <SuggestedMarker suggested={suggestedFields.has('title')} />
    </span>}
    subtitle={<span aria-label={isProjectDraft ? 'Novo projeto' : 'Localização'}>
      <span>{isProjectDraft ? 'Novo projeto' : isReminder ? 'Lembrete' : (activeProject?.title || draft?.projectName || 'Tarefa de projeto')}</span>
      {!isReminder && selectedDirectoryName && <> <span aria-hidden="true">›</span> <span>{selectedDirectoryName}</span></>}
    </span>}
    onClose={closeEditor}
    onSaveShortcut={saveWithShortcut}
    presentation="drawer"
    mobile={isMobile}
    layoutId={layoutId}
  >
    <form id={formId} ref={formRef} className="project-task-editor-form" onSubmit={save}>
      {!isProjectDraft && <ChoiceChips
        label="Tipo"
        value={itemKind}
        options={[
          { value: 'reminder', label: 'Lembrete' },
          { value: 'task', label: 'Tarefa de projeto' },
        ]}
        onChange={(nextKind) => {
          setItemKind(nextKind)
          setCategoryId('')
          setNewCategoryName('')
          setNewCategoryColor('')
          if (nextKind === 'reminder' && !dueDate) {
            setDueDate(localDateToday())
          } else if (nextKind === 'task' && !selectedProjectId && activeProjects[0]) {
            setSelectedProjectId(String(activeProjects[0].id))
          }
        }}
      />}
      {!isProjectDraft && !isReminder && <ChoicePicker
        label="Projeto"
        options={projectOptions}
        value={selectedProjectId}
        suggestedFields={suggestedFields}
        suggestedField="project"
        onEdit={markFieldEdited}
        onChange={(value) => {
          setSelectedProjectId(value)
          setDirectoryId('')
        }}
      />}
      {!isProjectDraft && !isReminder && activeProject && <SectionPicker
        directories={activeProject.directories}
        value={directoryId}
        onChange={(value) => {
          markFieldEdited('section')
          setDirectoryId(value)
        }}
        suggestedFields={suggestedFields}
        onEdit={markFieldEdited}
      />}
      {!isProjectDraft && !isReminder && <TaskStatusPicker value={status} onChange={setStatus} suggestedFields={suggestedFields} onEdit={markFieldEdited} />}
      {!isProjectDraft && <section className="project-task-editor-section" aria-labelledby={`${formId}-due-heading`}>
        <h3 id={`${formId}-due-heading`} className="project-task-editor-section-title">
          {isReminder ? 'Data e hora' : 'Prazo (opcional)'}<SuggestedMarker suggested={suggestedFields.has('dueDate') || suggestedFields.has('dueTime') || suggestedFields.has('due_at')} />
        </h3>
        <div className="project-due-date-shortcuts" role="group" aria-label="Atalhos de data">
          {dueDateShortcuts.map((shortcut) => <button
            key={shortcut.label}
            type="button"
            className={dueDate === shortcut.date ? 'active' : ''}
            aria-pressed={dueDate === shortcut.date}
            onClick={() => {
              markFieldEdited('dueDate')
              setDueDate(shortcut.date)
            }}
          >{shortcut.label}</button>)}
          {!isReminder && dueDate && <button
            type="button"
            onClick={() => {
              markFieldEdited('dueDate')
              setDueDate('')
              setDueTime('')
            }}
          >Sem prazo</button>}
        </div>
        <div className="project-task-editor-grid">
          <label>Data<input type="date" required={isReminder && saveBehavior !== 'return'} value={dueDate} onChange={(event) => {
            markFieldEdited('dueDate')
            setDueDate(event.target.value)
          }} /></label>
          <label>Hora<input type="time" value={dueTime} onChange={(event) => {
            markFieldEdited('dueTime')
            setDueTime(event.target.value)
          }} disabled={!dueDate} /></label>
        </div>
      </section>}
      <ChoiceChips
        label="Prioridade"
        value={priority}
        options={PRIORITIES}
        onChange={setPriority}
        suggestedFields={suggestedFields}
        suggestedField="priority"
        onEdit={markFieldEdited}
      />
      {isProjectDraft && <label>Cor do projeto<input
        type="color"
        value={projectColor}
        onChange={(event) => {
          markFieldEdited('projectColor')
          setProjectColor(event.target.value)
        }}
      /></label>}
      {isReminder && <>
      <div className="project-task-category-block">
        <ChoicePicker
          label="Categoria (opcional)"
          options={categoryOptions}
          value={categoryId}
          suggestedFields={suggestedFields}
          suggestedField="category"
          onEdit={markFieldEdited}
          onChange={(value) => {
            setCategoryId(value)
            if (value === NEW_CATEGORY_ID) {
              if (!newCategoryColor) setNewCategoryColor('#4F46E5')
            } else {
              setNewCategoryName('')
              setNewCategoryColor('')
            }
          }}
        />
        {categoryId && categoryId !== NEW_CATEGORY_ID && <button
          type="button"
          className="project-task-delete-category"
          onClick={deleteSelectedCategory}
        >Excluir esta categoria</button>}
      </div>
      <div className={`accordion-collapse${categoryId === NEW_CATEGORY_ID ? ' is-open' : ''}`} aria-hidden={categoryId !== NEW_CATEGORY_ID}>
        <div className="accordion-collapse-inner">
          <div className="project-task-editor-new-category">
            <label>Nome da categoria<input
              required={categoryId === NEW_CATEGORY_ID}
              disabled={categoryId !== NEW_CATEGORY_ID}
              maxLength={100}
              value={newCategoryName}
              onChange={(event) => {
                markFieldEdited('category')
                setNewCategoryName(event.target.value)
              }}
              placeholder="Ex.: Saúde, Finanças, Casa..."
            /></label>
            <label>Cor<input
              type="color"
              disabled={categoryId !== NEW_CATEGORY_ID}
              value={newCategoryColor || '#4F46E5'}
              onChange={(event) => {
                markFieldEdited('category')
                setNewCategoryColor(event.target.value)
              }}
            /></label>
          </div>
        </div>
      </div></>}
      {!isProjectDraft && !isReminder && <ChoiceChips
        className="project-task-estimate"
        label="Tempo estimado"
        value={estimatedMinutes}
        options={estimateOptions}
        onChange={setEstimatedMinutes}
        allowEmpty
        suggestedFields={suggestedFields}
        suggestedField="estimate"
        onEdit={markFieldEdited}
      />}
      <label><span>Descrição ou notas<SuggestedMarker suggested={suggestedFields.has('description')} /></span><textarea
        ref={descriptionRef}
        className="project-task-description"
        rows="3"
        value={description}
        onChange={(event) => {
          markFieldEdited('description')
          setDescription(event.target.value)
        }}
      /></label>
      {!isProjectDraft && <section className="project-task-editor-section" aria-labelledby={`${formId}-checklist-heading`}>
        <div className="project-task-checklist-heading">
          <h3 id={`${formId}-checklist-heading`} className="project-task-editor-section-title">
            Checklist<SuggestedMarker suggested={suggestedFields.has('subtasks')} />
          </h3>
          <span aria-label={`${completedSubtaskCount} de ${subtasks.length} itens concluídos`}>{completedSubtaskCount}/{subtasks.length}</span>
        </div>
        <div className="project-subtask-editor-list">
          {subtasks.map((subtask) => <div className="project-subtask-editor-row" key={subtask.key}>
            <input type="checkbox" aria-label={`Marcar ${subtask.title || 'subtarefa'} como concluída`} checked={subtask.completed} onChange={(event) => updateSubtask(subtask.key, { completed: event.target.checked })} />
            <input aria-label="Título da subtarefa" maxLength={200} value={subtask.title} onChange={(event) => updateSubtask(subtask.key, { title: event.target.value })} placeholder="Item da checklist" />
            <button type="button" className="project-subtask-remove" aria-label="Remover item da checklist" onClick={() => {
              markFieldEdited('subtasks')
              setSubtasks((current) => current.filter((item) => item.key !== subtask.key))
            }}><Trash2 className="ui-icon" aria-hidden="true" /></button>
          </div>)}
        </div>
        <input
          className="project-subtask-new-input"
          aria-label="Adicionar item à checklist"
          maxLength={200}
          value={newSubtaskTitle}
          onChange={(event) => {
            markFieldEdited('subtasks')
            setNewSubtaskTitle(event.target.value)
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              addSubtask(newSubtaskTitle)
            }
          }}
          placeholder="Digite um item e pressione Enter"
        />
      </section>}
      {!isProjectDraft && <section className="project-task-editor-section project-task-recurrence" aria-label="Repetição">
        <button
          type="button"
          className="project-task-recurrence-toggle"
          aria-expanded={recurrenceExpanded}
          aria-controls={`${formId}-recurrence-options`}
          disabled={loadingRecurrence || recurrenceLoadFailed}
          onClick={() => setRecurrenceExpanded((expanded) => !expanded)}
        >
          <span><strong>Repetir:</strong> {loadingRecurrence ? 'Carregando...' : recurrenceLoadFailed ? 'Indisponível' : repeatModeLabel}<SuggestedMarker suggested={suggestedFields.has('recurrence')} /></span>
          <ChevronDown className={`ui-icon disclosure-arrow${recurrenceExpanded ? ' expanded' : ''}`} aria-hidden="true" />
        </button>
        <div id={`${formId}-recurrence-options`} className={`accordion-collapse${recurrenceExpanded ? ' is-open' : ''}`} aria-hidden={!recurrenceExpanded}>
          <div className="accordion-collapse-inner">
            <div className="project-task-recurrence-options">
              {loadingRecurrence
                ? <p role="status">Carregando regra de repetição...</p>
                : <>
                  <label><span>Frequência</span><select disabled={!recurrenceExpanded} value={repeatMode} onChange={(event) => {
                    markFieldEdited('recurrence')
                    setRepeatMode(event.target.value)
                  }}>
                    {REPEAT_MODE_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                  </select></label>
                  {['selected_weekdays', 'selected_weekdays_interval'].includes(repeatMode) && <div className="project-weekday-picker" aria-label="Dias da semana">
                    {WEEKDAYS.map((day) => <label key={day.value}><input type="checkbox" disabled={!recurrenceExpanded} checked={repeatWeekdays.includes(day.value)} onChange={() => toggleWeekday(day.value)} />{day.label}</label>)}
                  </div>}
                  {repeatMode === 'weekly' && <p className="project-editor-help">Repete no dia da semana escolhido pela data de início.</p>}
                  {['every_n_days', 'weekly', 'selected_weekdays_interval', 'monthly_interval'].includes(repeatMode) && <label>{['weekly', 'selected_weekdays_interval'].includes(repeatMode) ? 'Intervalo em semanas' : repeatMode === 'monthly_interval' ? 'Intervalo em meses' : 'Intervalo em dias'}<input type="number" min="1" max="365" required={recurrenceExpanded} disabled={!recurrenceExpanded} value={repeatInterval} onChange={(event) => {
                    markFieldEdited('recurrence')
                    setRepeatInterval(event.target.value)
                  }} /></label>}
                  {repeatMode !== 'none' && <div className="project-task-editor-grid">
                    <label>Começa em<input type="date" required={recurrenceExpanded} disabled={!recurrenceExpanded} value={repeatStartDate} onChange={(event) => {
                      markFieldEdited('recurrence')
                      setRepeatStartDate(event.target.value)
                    }} /></label>
                    <label>Termina em (opcional)<input type="date" disabled={!recurrenceExpanded} min={repeatStartDate} value={repeatEndDate} onChange={(event) => {
                      markFieldEdited('recurrence')
                      setRepeatEndDate(event.target.value)
                    }} /></label>
                  </div>}
                </>}
            </div>
          </div>
        </div>
      </section>}
      {error && <p key={error} className="error" role="alert">{error}</p>}
      <div className="project-task-editor-actions">
        {!isCreating && <button type="button" className="project-task-delete-button" onClick={deleteTask} disabled={deleting || saving || transitioningStatus}>
          {deleting ? <><SpinnerIcon tone="icon-tone-red" /> Excluindo...</> : 'Excluir'}
        </button>}
        <span className="project-task-editor-spacer" />
        {!isCreating && <button type="button" className="project-task-status-action" onClick={transitionTaskStatus} disabled={transitioningStatus || saving || deleting}>
          {transitioningStatus
            ? <><SpinnerIcon tone="icon-tone-violet" /> Atualizando...</>
            : isReminder
              ? status === 'Concluído'
                ? <IconText icon={RotateCcw}> Reabrir</IconText>
                : <IconText icon={Check}> Concluir</IconText>
              : status === 'A fazer'
                ? <IconText icon={Play}> Iniciar</IconText>
                : status === 'Em andamento'
                  ? <IconText icon={Check}> Concluir</IconText>
                  : <IconText icon={RotateCcw}> Reabrir</IconText>}
        </button>}
        {!isMobile && <button type="button" className="project-task-cancel-button" onClick={closeEditor} disabled={saving || transitioningStatus}>Cancelar</button>}
        {(!isMobile || isCreating || hasChanges || saving) && <button
          type="submit"
          className={`project-task-save-button${!hasChanges ? ' unchanged' : ''}${isMobile && !isCreating ? ' mobile-save-appear' : ''}`}
          disabled={saving || transitioningStatus || loadingRecurrence || recurrenceLoadFailed || (!isCreating && !hasChanges)}
          title={!isCreating && !hasChanges ? 'Faça uma alteração para salvar' : undefined}
        >
          {saving
            ? <><SpinnerIcon tone="icon-tone-violet" /> Salvando...</>
            : <IconText icon={Check}> {saveBehavior === 'return' ? 'Aplicar alterações' : isProjectDraft ? 'Criar projeto' : isCreating ? (isReminder ? 'Criar lembrete' : 'Criar tarefa') : 'Salvar'}</IconText>}
        </button>}
      </div>
    </form>
  </Dialog>
}
