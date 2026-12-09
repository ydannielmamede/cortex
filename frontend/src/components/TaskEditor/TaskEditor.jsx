import { useEffect, useId, useRef, useState } from 'react'
import { addDays, format } from 'date-fns'
import { Check, ChevronDown, Pencil, Play, RotateCcw, Timer, Trash2 } from 'lucide-react'
import { getPriorityForQuadrant } from '../../features/board/eisenhower.js'
import { suggestCalibratedMinutes } from '../../features/command/commandPalette.js'
import { formatCycleCount, formatFocusedMinutes } from '../../features/pomodoro/pomodoro.js'
import { useOptionalPomodoro } from '../../features/pomodoro/PomodoroProvider.jsx'
import { useIsMobileViewport } from '../../hooks/useIsMobileViewport.js'
import { useTaskActions } from '../../hooks/useTaskActions.js'
import { localDateToday } from '../../utils/dates.js'
import { ConfirmDialog } from '../ui/ConfirmDialog.jsx'
import { SpinnerIcon } from '../ui/SpinnerIcon.jsx'
import { ChoiceChips, ChoicePicker, EisenhowerPicker, SectionPicker, SuggestedMarker, TaskStatusPicker } from './Pickers.jsx'
import { ESTIMATED_TIME_OPTIONS, PRIORITIES, Q2_PROMOTION_OPTIONS, REPEAT_MODE_OPTIONS, WEEKDAYS } from './constants.js'
import { getCaptureConfirmedTaskId, getCategoryOptions, getDraftSuggestedFields, NEW_CATEGORY_ID, taskDraftToInitialTask } from './draft.js'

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
  const pomodoro = useOptionalPomodoro()
  const formRef = useRef(null)
  const titleRef = useRef(null)
  const timeInputRef = useRef(null)
  const descriptionRef = useRef(null)
  const errorRef = useRef(null)
  const formId = useId()
  const isMobile = useIsMobileViewport()
  const [confirmState, setConfirmState] = useState(null)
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
  const [eisenhowerQuadrant, setEisenhowerQuadrant] = useState(initialTask.eisenhower_quadrant || '')
  const initialQ2PromoteValue = initialTask.q2_promote_days_before == null || initialTask.q2_promote_days_before === 1
    ? 'default'
    : String(initialTask.q2_promote_days_before)
  const [q2PromoteDays, setQ2PromoteDays] = useState(initialQ2PromoteValue)
  const [dueDate, setDueDate] = useState(() => (
    initialTask.due_at?.slice(0, 10)
      || (isCreating && initialItemKind === 'reminder' && !draft ? localDateToday() : '')
  ))
  const initialRawTime = initialTask.due_at?.slice(11, 16) || ''
  const normalizedInitialTime = initialRawTime === '00:00' ? '' : initialRawTime
  const [dueTime, setDueTime] = useState(normalizedInitialTime)
  const [allDay, setAllDay] = useState(!normalizedInitialTime)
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
  const [loadingRecurrence, setLoadingRecurrence] = useState(!isCreating && initialItemKind === 'reminder')
  const [recurrenceLoadFailed, setRecurrenceLoadFailed] = useState(false)
  const [saving, setSaving] = useState(false)
  const [transitioningStatus, setTransitioningStatus] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [resettingCycles, setResettingCycles] = useState(false)
  const [cyclesCleared, setCyclesCleared] = useState(false)
  const [calibration, setCalibration] = useState(null)
  const [error, setError] = useState(initialError)
  const [nextSubtaskKey, setNextSubtaskKey] = useState(0)
  const [suggestedFields, setSuggestedFields] = useState(() => getDraftSuggestedFields(draft))
  const completedSubtaskCount = subtasks.filter((subtask) => subtask.completed).length

  useEffect(() => {
    if (!open || isProjectDraft || saveBehavior !== 'persist' || !api) return undefined
    let active = true
    api('/api/v1/tasks/calibration')
      .then((data) => {
        if (active && data) setCalibration(data)
      })
      .catch(() => {})
    return () => { active = false }
  }, [open, isProjectDraft, saveBehavior, api])

  const calibratedSuggestion = calibration?.ratio && calibration.status !== 'accurate' && Number(estimatedMinutes) > 0
    ? suggestCalibratedMinutes(Number(estimatedMinutes), calibration.ratio)
    : null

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
    if (!error) return
    errorRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' })
  }, [error])

  useEffect(() => {
    if (isCreating || initialItemKind !== 'reminder') {
      setLoadingRecurrence(false)
      setInitialRecurrence((current) => current || {
        mode: 'none',
        interval: '1',
        weekdays: [],
        startDate: initialTask.due_at?.slice(0, 10) || localDateToday(),
        endDate: '',
      })
      return undefined
    }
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
    || (!isProjectDraft && eisenhowerQuadrant !== (originalTask.eisenhower_quadrant || ''))
    || (!isProjectDraft && q2PromoteDays !== initialQ2PromoteValue)
    || dueDate !== (originalTask.due_at?.slice(0, 10) || '')
    || (allDay ? '' : dueTime) !== normalizedInitialTime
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
    if (saveBehavior !== 'return' && !draft && hasChanges) {
      setConfirmState({
        title: 'Descartar alterações?',
        message: 'Há alterações não salvas. Deseja fechar o editor sem salvar?',
        confirmLabel: 'Fechar sem salvar',
        danger: true,
        onConfirm: () => {
          setConfirmState(null)
          onClose()
        },
      })
      return
    }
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
    if (isReminder && ['selected_weekdays', 'selected_weekdays_interval'].includes(repeatMode) && !repeatWeekdays.length) {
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
        status,
        ...(isReminder ? { category_id: resolvedCategoryId } : {}),
        priority,
        eisenhower_quadrant: isProjectDraft ? null : (eisenhowerQuadrant || null),
        ...(isProjectDraft ? {} : {
          q2_promote_days_before: q2PromoteDays === 'default' ? null : Number(q2PromoteDays),
        }),
        due_at: !isProjectDraft && dueDate
          ? `${dueDate}T${!allDay && dueTime ? `${dueTime}:00` : '00:00:00'}`
          : null,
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
        eisenhowerQuadrant: isProjectDraft ? null : (eisenhowerQuadrant || null),
        q2PromoteDaysBefore: isProjectDraft || eisenhowerQuadrant !== 'Q2'
          ? null
          : (q2PromoteDays === 'default' ? null : Number(q2PromoteDays)),
        dueDate,
        dueTime: allDay ? '' : (dueTime || ''),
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
        recurrence: isReminder ? {
          mode: repeatMode,
          interval: repeatInterval,
          weekdays: repeatWeekdays,
          startDate: repeatStartDate,
          endDate: repeatEndDate,
        } : null,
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
              eisenhower_quadrant: taskFields.eisenhower_quadrant,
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
      if (!isProjectDraft && (!isReminder || repeatMode === 'none')) {
        if (recurrenceRule) await api(`/api/v1/recurrence/rules/${recurrenceRule.id}`, { method: 'DELETE' })
      } else if (!isProjectDraft && isReminder) {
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

  function deleteSelectedCategory() {
    const targetCategory = categories.find((candidate) => String(candidate.id) === categoryId)
    if (!targetCategory) return
    setConfirmState({
      title: `Excluir categoria "${targetCategory.name}"?`,
      message: 'Os lembretes vinculados passarão a ficar sem categoria.',
      confirmLabel: 'Excluir categoria',
      danger: true,
      onConfirm: async () => {
        setConfirmState(null)
        setError('')
        try {
          await api(`/api/v1/categories/${targetCategory.id}`, { method: 'DELETE' })
          setCategoryId('')
          await onRefresh()
        } catch (requestError) {
          setError(requestError.message)
        }
      },
    })
  }

  function deleteTask() {
    setConfirmState({
      title: `Excluir "${task.title}"?`,
      message: 'Esta ação não pode ser desfeita.',
      confirmLabel: 'Excluir',
      danger: true,
      onConfirm: async () => {
        setConfirmState(null)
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
      },
    })
  }

  return <Dialog
    open={open}
    initialFocusRef={isCreating ? titleRef : undefined}
    title={<span className="project-task-title-with-suggestion" onClick={() => titleRef.current?.focus()}>
      <input
        ref={titleRef}
        className="project-task-title-input"
        type="text"
        form={formId}
        maxLength={200}
        aria-label="Título da tarefa"
        title="Clique para editar o título"
        value={title}
        onChange={(event) => {
          markFieldEdited('title')
          setTitle(event.target.value)
        }}
        placeholder={isCreating ? `Digite o nome d${isProjectDraft ? 'o projeto' : isReminder ? 'o lembrete' : 'a tarefa'}` : ''}
      />
      <SuggestedMarker suggested={suggestedFields.has('title')} />
      <Pencil className="ui-icon project-task-title-edit-icon" aria-hidden="true" />
    </span>}
    subtitle={<span aria-label={isProjectDraft ? 'Novo projeto' : 'Localização'}>
      <span>{isProjectDraft ? 'Novo projeto' : isReminder ? 'Lembrete' : (activeProject?.title || draft?.projectName || 'Tarefa de projeto')}</span>
      {!isReminder && selectedDirectoryName && <> <span aria-hidden="true">›</span> <span>{selectedDirectoryName}</span></>}
    </span>}
    onClose={closeEditor}
    onSaveShortcut={saveWithShortcut}
    presentation="drawer"
    mobile={isMobile}
  >
    <form id={formId} ref={formRef} className="project-task-editor-form" onSubmit={save}>
      <label><span>Descrição ou notas<SuggestedMarker suggested={suggestedFields.has('description')} /></span><textarea
        ref={descriptionRef}
        className="project-task-description"
        rows="2"
        placeholder="Adicione detalhes ou notas (opcional)"
        value={description}
        onChange={(event) => {
          markFieldEdited('description')
          setDescription(event.target.value)
        }}
      /></label>
      {!isProjectDraft && <ChoiceChips
        label="Tipo"
        value={itemKind}
        options={[
          { value: 'reminder', label: 'Lembrete' },
          { value: 'task', label: 'Tarefa de projeto' },
        ]}
        onChange={(nextKind) => {
          setItemKind(nextKind)
          markFieldEdited('category')
          setCategoryId('')
          setNewCategoryName('')
          setNewCategoryColor('')
          if (nextKind === 'reminder' && !dueDate) {
            setDueDate(localDateToday())
          } else if (nextKind === 'task') {
            markFieldEdited('recurrence')
            setRepeatMode('none')
            setRecurrenceExpanded(false)
            setRepeatWeekdays([])
            if (!selectedProjectId && activeProjects[0]) {
              setSelectedProjectId(String(activeProjects[0].id))
            }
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
      {!isProjectDraft && <TaskStatusPicker value={status} onChange={setStatus} suggestedFields={suggestedFields} onEdit={markFieldEdited} />}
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
              setAllDay(true)
            }}
          >Sem prazo</button>}
        </div>
        <div className="project-task-editor-grid">
          <label>Data<input type="date" required={isReminder && saveBehavior !== 'return'} value={dueDate} onChange={(event) => {
            markFieldEdited('dueDate')
            const nextDate = event.target.value
            setDueDate(nextDate)
            if (!nextDate) {
              setDueTime('')
              setAllDay(true)
            }
          }} /></label>
          <div className="project-time-field">
            <label htmlFor={`${formId}-due-time`}>Hora</label>
            <div className={`project-time-input-shell${!dueDate ? ' is-disabled' : ''}`}>
              <input
                id={`${formId}-due-time`}
                ref={timeInputRef}
                type="time"
                value={allDay ? '' : dueTime}
                disabled={!dueDate}
                onChange={(event) => {
                  markFieldEdited('dueTime')
                  const nextTime = event.target.value
                  if (!nextTime || nextTime === '00:00') {
                    setAllDay(true)
                    setDueTime('')
                  } else {
                    setAllDay(false)
                    setDueTime(nextTime)
                  }
                }}
              />
              <button
                type="button"
                className={`project-all-day-chip${allDay ? ' active' : ''}`}
                aria-pressed={allDay}
                disabled={!dueDate}
                onClick={() => {
                  markFieldEdited('dueTime')
                  if (allDay) {
                    setAllDay(false)
                    requestAnimationFrame(() => timeInputRef.current?.focus())
                  } else {
                    setAllDay(true)
                    setDueTime('')
                  }
                }}
              >Dia todo</button>
            </div>
          </div>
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
      {!isProjectDraft && <EisenhowerPicker
        value={eisenhowerQuadrant}
        onChange={(nextQuadrant) => {
          setEisenhowerQuadrant(nextQuadrant)
          const mappedPriority = getPriorityForQuadrant(nextQuadrant)
          if (mappedPriority) {
            markFieldEdited('priority')
            setPriority(mappedPriority)
          }
        }}
        suggestedFields={suggestedFields}
        onEdit={markFieldEdited}
      />}
      {!isProjectDraft && eisenhowerQuadrant === 'Q2' && (isReminder && repeatMode !== 'none'
        ? <p className="project-q2-promotion-note">
          Recorrente em Q2: sobe automaticamente para Q1 nos dias de repetição.
        </p>
        : dueDate && <label className="project-q2-promotion-field">
          <span>Subir para Q1 automaticamente</span>
          <select
            aria-label="Subir para Q1 automaticamente"
            value={q2PromoteDays}
            onChange={(event) => setQ2PromoteDays(event.target.value)}
          >
            {Q2_PROMOTION_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </label>)}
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
      {!isProjectDraft && !isReminder && calibratedSuggestion && <div className="task-editor-calibration-hint" role="note">
        <span>
          Pelo seu histórico ({calibration.ratio.toLocaleString('pt-BR')}× em {calibration.sample_size} tarefas), isso costuma levar <strong>~{formatFocusedMinutes(calibratedSuggestion)}</strong>.
        </span>
        <button
          type="button"
          className="task-editor-calibration-apply"
          onClick={() => {
            markFieldEdited('estimate')
            setEstimatedMinutes(String(calibratedSuggestion))
          }}
        >
          Aplicar
        </button>
      </div>}
      {!isCreating && !isProjectDraft && !cyclesCleared && task?.focused_cycles > 0 && <div className="task-editor-focus-summary" role="status">
        <div className="task-editor-focus-summary-text">
          <Timer className="ui-icon" aria-hidden="true" />
          <span>
            <strong>Tempo focado:</strong> {formatCycleCount(task.focused_cycles)} ({formatFocusedMinutes(task.focused_minutes)})
            {Number(estimatedMinutes) > 0 && <> · estimado: {formatFocusedMinutes(Number(estimatedMinutes))}</>}
          </span>
        </div>
        {saveBehavior === 'persist' && <button
          type="button"
          className="task-editor-reset-cycles-btn"
          disabled={resettingCycles || deleting || saving || transitioningStatus}
          onClick={() => setConfirmState({
            title: `Zerar ciclos de "${title.trim() || task.title}"?`,
            message: `Os ${formatCycleCount(task.focused_cycles)} (${formatFocusedMinutes(task.focused_minutes)}) registrados nesta tarefa serão removidos do histórico e do Resumo.`,
            confirmLabel: 'Zerar ciclos',
            danger: true,
            onConfirm: async () => {
              setConfirmState(null)
              setResettingCycles(true)
              setError('')
              try {
                await api(`/api/v1/pomodoro/tasks/${task.id}/sessions`, { method: 'DELETE' })
                setCyclesCleared(true)
                await Promise.all([
                  onRefresh?.(),
                  pomodoro?.refresh?.(),
                  pomodoro?.refreshTodayBlocks?.(),
                ])
              } catch (requestError) {
                setError(requestError.message || 'Não foi possível zerar os ciclos da tarefa.')
              } finally {
                setResettingCycles(false)
              }
            },
          })}
        >
          <RotateCcw className="ui-icon" aria-hidden="true" />
          <span>{resettingCycles ? 'Zerando…' : 'Zerar ciclos'}</span>
        </button>}
      </div>}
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
      {isReminder && <section className="project-task-editor-section project-task-recurrence" aria-label="Repetição">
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
      {error && <p ref={errorRef} key={error} className="error" role="alert">{error}</p>}
      <div className="project-task-editor-actions">
        {!isCreating && <button type="button" className="project-task-delete-button" onClick={deleteTask} disabled={deleting || saving || transitioningStatus}>
          {deleting ? <><SpinnerIcon tone="icon-tone-red" /> Excluindo...</> : 'Excluir'}
        </button>}
        {!isCreating && !isProjectDraft && saveBehavior === 'persist' && pomodoro && status !== 'Concluído' && <button
          type="button"
          className="project-task-pomodoro-button"
          disabled={deleting || saving || transitioningStatus}
          onClick={() => {
            onClose()
            void pomodoro.startFocusForTask(task.id, task.title)
          }}
        >
          <IconText icon={Timer}> Focar</IconText>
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
    <ConfirmDialog
      open={Boolean(confirmState)}
      title={confirmState?.title || ''}
      message={confirmState?.message || ''}
      confirmLabel={confirmState?.confirmLabel}
      danger={Boolean(confirmState?.danger)}
      onCancel={() => setConfirmState(null)}
      onConfirm={() => confirmState?.onConfirm?.()}
    />
  </Dialog>
}
