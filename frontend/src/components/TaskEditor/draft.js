import { getPriorityForQuadrant } from '../../features/board/eisenhower.js'

export const NEW_CATEGORY_ID = '__new_category__'

export function getCategoryOptions(categories = [], { includeUncategorized = true, newCategoryName = '', newCategoryColor = '' } = {}) {
  return [
    ...(includeUncategorized ? [{ id: '', name: 'Sem categoria', color: null }] : []),
    ...categories.map((category) => ({ id: String(category.id), name: category.name, color: category.color })),
    {
      id: NEW_CATEGORY_ID,
      name: newCategoryName.trim() ? `Criar "${newCategoryName.trim()}"` : 'Criar nova categoria',
      color: newCategoryColor || '#4F46E5',
    },
  ]
}

export function getCaptureConfirmedTaskId(result) {
  const confirmedTask = result?.tasks?.[0]
  if (!confirmedTask?.saved || !Number.isInteger(confirmedTask.id) || confirmedTask.id <= 0) {
    throw new Error(confirmedTask?.error || 'Não foi possível salvar com a nova categoria.')
  }
  return confirmedTask.id
}

function isEmptyCategoryName(name) {
  const normalized = String(name || '').trim().toLocaleLowerCase('pt-BR')
  return !normalized || normalized === 'sem categoria' || normalized === 'nenhuma'
}

export function taskDraftToInitialTask(draft = {}, initialValues = {}, categories = []) {
  const draftCategory = draft.category
  const categoryObject = draftCategory && typeof draftCategory === 'object' ? draftCategory : null
  const categoryIsNew = Boolean(
    draft.newCategory
      || draft.new_category
      || categoryObject?.isNew
      || categoryObject?.is_new
      || categoryObject?.type === 'new',
  )
  const rawCategoryName = categoryObject?.name
    || draft.newCategoryName
    || draft.new_category_name
    || (typeof draftCategory === 'string' ? draftCategory : '')
  const categoryName = isEmptyCategoryName(rawCategoryName) ? '' : rawCategoryName.trim()
  const categoryId = categoryObject?.id ?? draft.categoryId ?? draft.category_id ?? initialValues.categoryId
  const isProject = Boolean(draft.isProject ?? draft.is_project)
  const hasProjectLink = Boolean(
    draft.projectId
      || draft.project_id
      || draft.projectName
      || draft.project_name
      || initialValues.projectId
      || initialValues.itemKind === 'task',
  )
  const isReminder = isProject
    ? false
    : draft.isReminder !== undefined || draft.is_reminder !== undefined
      ? Boolean(draft.isReminder ?? draft.is_reminder)
      : draft.itemType === 'task' || draft.item_type === 'task' || hasProjectLink
        ? false
        : true
  const dueAt = draft.dueAt ?? draft.due_at ?? initialValues.dueAt ?? null
  const dueDate = draft.dueDate ?? initialValues.dueDate ?? dueAt?.slice(0, 10) ?? ''
  const parsedDueTime = dueAt?.length > 15 ? dueAt.slice(11, 16) : ''
  const dueTime = draft.dueTime ?? initialValues.dueTime ?? (parsedDueTime === '00:00' ? '' : parsedDueTime)
  const recurrence = isReminder ? (draft.recurrence || null) : null
  const existingCategory = categoryObject?.id
    ? categories.find((category) => category.id === categoryObject.id)
    : categoryName
      ? categories.find((category) => (
        category.name.toLocaleLowerCase('pt-BR') === categoryName.toLocaleLowerCase('pt-BR')
      ))
      : null

  const resolvedQuadrant = isProject
    ? null
    : (draft.eisenhowerQuadrant ?? draft.eisenhower_quadrant ?? initialValues.eisenhowerQuadrant ?? null)
  const resolvedQ2Promote = !isProject && resolvedQuadrant === 'Q2'
    ? (draft.q2PromoteDaysBefore ?? draft.q2_promote_days_before ?? initialValues.q2PromoteDaysBefore ?? null)
    : null
  const resolvedPriority = draft.priority
    || initialValues.priority
    || getPriorityForQuadrant(resolvedQuadrant)
    || 'média'

  return {
    id: null,
    title: draft.title || '',
    description: draft.description || '',
    is_project: isProject,
    is_reminder: isReminder,
    project_color: draft.projectColor ?? draft.project_color ?? '#6366f1',
    status: draft.status || initialValues.status || 'A fazer',
    directory_id: draft.directoryId ?? draft.directory_id ?? draft.section?.id ?? initialValues.directoryId ?? null,
    category_id: categoryIsNew && categoryName
      ? NEW_CATEGORY_ID
      : existingCategory?.id ?? categoryId ?? '',
    new_category_name: categoryIsNew ? categoryName : '',
    new_category_color: categoryIsNew && categoryName
      ? categoryObject?.color ?? draft.newCategoryColor ?? draft.new_category_color ?? '#4F46E5'
      : '',
    priority: resolvedPriority,
    eisenhower_quadrant: resolvedQuadrant,
    q2_promote_days_before: resolvedQ2Promote,
    due_at: dueDate ? `${dueDate}${dueTime ? `T${dueTime}:00` : ''}` : null,
    estimated_minutes: draft.estimatedMinutes ?? draft.estimated_minutes ?? 0,
    subtasks: (draft.subtasks || []).map((subtask, index) => ({
      ...subtask,
      key: subtask.key || `draft-${index}`,
    })),
    recurrence: recurrence ? {
      mode: recurrence.mode || recurrence.kind || 'none',
      interval: String(recurrence.interval || 1),
      weekdays: recurrence.weekdays || [],
      startDate: recurrence.startDate || recurrence.start_date || dueDate,
      endDate: recurrence.endDate || recurrence.end_date || '',
    } : null,
  }
}

function normalizeLookupKey(value = '') {
  return String(value)
    .trim()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[-_/]+/g, ' ')
    .replace(/\s+/g, ' ')
    .toLocaleLowerCase('pt-BR')
}

export function captureTaskToEditorDraft(task, categories = [], projects = []) {
  const rawCategoryName = task.category?.trim() || ''
  const categoryName = isEmptyCategoryName(rawCategoryName) ? '' : rawCategoryName
  const categoryKey = normalizeLookupKey(categoryName)
  const category = categoryName
    ? categories.find((item) => normalizeLookupKey(item.name) === categoryKey)
    : null
  const projectName = task.project_name?.trim() || ''
  const projectKey = normalizeLookupKey(projectName).replace(/^projetos?\s+/, '')
  const project = projects.find((item) => {
    if (item.is_archived) return false
    const itemRaw = normalizeLookupKey(item.title)
    const itemCore = itemRaw.replace(/^projetos?\s+/, '')
    return Boolean(projectName) && (itemRaw === normalizeLookupKey(projectName) || itemCore === projectKey)
  })
  const directoryName = task.directory_name?.trim() || ''
  const directoryKey = normalizeLookupKey(directoryName).replace(/^(?:secao|secoes|diretorio|diretorios|pasta|pastas)\s+/, '')
  const directory = project?.directories.find((item) => {
    const itemRaw = normalizeLookupKey(item.name)
    const itemCore = itemRaw.replace(/^(?:secao|secoes|diretorio|diretorios|pasta|pastas)\s+/, '')
    return Boolean(directoryName) && (itemRaw === normalizeLookupKey(directoryName) || itemCore === directoryKey)
  })
  const isProject = Boolean(task.is_project || task.item_type === 'project')
  const isReminder = !isProject && Boolean(
    task.is_reminder ?? (task.item_type === 'reminder' || (!projectName && !directoryName)),
  )
  const dueAt = isProject ? null : task.due_at
  const dueDate = dueAt ? String(dueAt).slice(0, 10) : ''
  const parsedDueTime = dueAt && String(dueAt).length > 15 ? String(dueAt).slice(11, 16) : ''
  const dueTime = parsedDueTime === '00:00' ? '' : parsedDueTime
  const recurrence = isReminder ? (task.recurrence || null) : null
  const recurrenceFrequency = recurrence?.frequency || ''
  const recurrenceMode = recurrenceFrequency === 'weekly'
    ? Number(recurrence.interval || 1) > 1 ? 'selected_weekdays_interval' : 'selected_weekdays'
    : recurrenceFrequency === 'monthly' && Number(recurrence.interval || 1) > 1
      ? 'monthly_interval'
      : recurrenceFrequency === 'daily' && Number(recurrence.interval || 1) > 1
        ? 'every_n_days'
        : recurrenceFrequency
  const recurrenceStartDate = recurrence?.start_date || dueDate
  const recurrenceWeekdays = recurrence?.weekdays?.length
    ? recurrence.weekdays
    : recurrenceFrequency === 'weekly' && recurrenceStartDate
      ? [new Date(`${recurrenceStartDate}T12:00:00`).getDay() || 7]
      : recurrenceFrequency === 'weekdays' ? [1, 2, 3, 4, 5] : []
  const invalidDateExpression = task.invalid_date?.expression || ''
  const invalidDateNote = invalidDateExpression
    ? `Data informada pela IA (inválida): ${invalidDateExpression}`
    : ''
  const description = [task.description || '', invalidDateNote].filter(Boolean).join('\n\n')
  const suggestedFields = ['title', 'priority']
  if (categoryName) suggestedFields.push('category')
  if (description) suggestedFields.push('description')
  if (dueDate) suggestedFields.push('dueDate')
  if (dueTime) suggestedFields.push('dueTime')
  if (task.estimated_minutes > 0) suggestedFields.push('estimate')
  if (task.subtasks?.length) suggestedFields.push('subtasks')
  if (task.status && task.status !== 'A fazer') suggestedFields.push('status')
  if (project || projectName) suggestedFields.push('project')
  if (directory || directoryName) suggestedFields.push('section')
  if (recurrence) suggestedFields.push('recurrence')
  if (isProject && task.project_color) suggestedFields.push('projectColor')
  if (!isProject && task.eisenhower_quadrant) suggestedFields.push('eisenhowerQuadrant')
  if (!isProject && task.eisenhower_quadrant === 'Q2' && task.q2_promote_days_before != null) {
    suggestedFields.push('q2PromoteDaysBefore')
  }

  return {
    isProject,
    isReminder,
    itemType: isProject ? 'project' : isReminder ? 'reminder' : 'task',
    title: task.title,
    description,
    projectColor: isProject ? (task.project_color || '#6366f1') : '#6366f1',
    category: !categoryName
      ? null
      : category
        ? { id: category.id, name: category.name, color: category.color }
        : { type: 'new', name: categoryName, color: task.category_color || '#4F46E5' },
    priority: task.priority,
    eisenhowerQuadrant: isProject ? null : (task.eisenhower_quadrant || null),
    q2PromoteDaysBefore: isProject || task.eisenhower_quadrant !== 'Q2'
      ? null
      : (task.q2_promote_days_before ?? null),
    status: task.status || 'A fazer',
    dueDate,
    dueTime,
    estimatedMinutes: task.estimated_minutes || 0,
    subtasks: isProject ? [] : task.subtasks || [],
    projectId: isReminder ? null : (project?.id ?? null),
    projectName: isReminder ? '' : (project?.title || projectName),
    projectIsNew: Boolean(!isProject && !isReminder && projectName && !project),
    directoryId: isReminder ? null : (directory?.id ?? null),
    sectionName: isReminder ? '' : (directory?.name || directoryName),
    sectionIsNew: Boolean(!isProject && !isReminder && directoryName && !directory),
    invalidDateExpression,
    invalidDateWarning: invalidDateExpression ? 'Data não entendida; defina manualmente.' : '',
    needsClarification: Boolean(!isProject && task.needs_clarification),
    clarificationHint: !isProject && task.needs_clarification
      ? (task.clarification_hint?.trim() || 'Edite o título com a próxima ação concreta.')
      : '',
    recurrence: recurrence ? {
      mode: recurrenceMode,
      interval: String(recurrence.interval || 1),
      weekdays: recurrenceWeekdays,
      startDate: recurrenceStartDate,
      endDate: recurrence.end_date || '',
    } : null,
    aiSuggestedFields: suggestedFields,
  }
}

export function editorDraftToCaptureTask(draft, projects = []) {
  const isProject = Boolean(draft.isProject)
  const project = !isProject && !draft.isReminder
    ? projects.find((item) => item.id === Number(draft.projectId))
    : null
  const resolvedProjectName = isProject || draft.isReminder
    ? null
    : (project?.title || draft.projectName || null)
  const isReminder = !isProject && !resolvedProjectName
  const rawCategory = draft.category && typeof draft.category === 'object'
    ? draft.category.name
    : draft.category
  const category = isReminder && !isProject && !isEmptyCategoryName(rawCategory) ? String(rawCategory).trim() : null
  const categoryColor = category && draft.category && typeof draft.category === 'object'
    && (draft.category.type === 'new' || draft.category.isNew || draft.category.is_new)
    ? draft.category.color || '#4F46E5'
    : null
  const dueAt = isProject || !draft.dueDate
    ? null
    : `${draft.dueDate}T${draft.dueTime || '00:00'}:00`
  const directory = project?.directories.find((item) => item.id === Number(draft.directoryId))
  const repeat = draft.recurrence
  const repeatMode = repeat?.mode || 'none'
  const recurrenceFrequency = repeatMode === 'weekdays'
    ? 'weekdays'
    : ['selected_weekdays', 'selected_weekdays_interval'].includes(repeatMode)
      ? 'weekly'
      : repeatMode === 'monthly_interval' ? 'monthly'
        : repeatMode === 'every_n_days' ? 'every_n_days'
          : repeatMode
  const recurrence = isReminder && recurrenceFrequency !== 'none'
    ? {
      frequency: recurrenceFrequency,
      interval: Number(repeat.interval || 1),
      weekdays: ['selected_weekdays', 'selected_weekdays_interval'].includes(repeatMode)
        ? repeat.weekdays || []
        : repeatMode === 'weekdays' ? [1, 2, 3, 4, 5]
          : recurrenceFrequency === 'weekly' && repeat.startDate
            ? [new Date(`${repeat.startDate}T12:00:00`).getDay() || 7]
            : [],
      day_of_month: recurrenceFrequency === 'monthly' && repeat.startDate
        ? Number(repeat.startDate.slice(8, 10))
        : null,
      start_date: repeat.startDate || draft.dueDate || null,
      end_date: repeat.endDate || null,
    }
    : null

  return {
    title: draft.title.trim(),
    description: draft.description || '',
    category,
    category_color: categoryColor,
    item_type: isProject ? 'project' : isReminder ? 'reminder' : 'task',
    is_project: isProject,
    is_reminder: isReminder,
    project_color: isProject ? (draft.projectColor || '#6366f1') : null,
    project_name: resolvedProjectName,
    directory_name: isProject || isReminder ? null : (directory?.name || draft.sectionName || null),
    priority: draft.priority,
    eisenhower_quadrant: isProject ? null : (draft.eisenhowerQuadrant || null),
    q2_promote_days_before: isProject || draft.eisenhowerQuadrant !== 'Q2'
      ? null
      : (draft.q2PromoteDaysBefore ?? null),
    due_at: dueAt,
    estimated_minutes: isProject ? 0 : Number(draft.estimatedMinutes || 0),
    status: draft.status || 'A fazer',
    subtasks: isProject ? [] : (draft.subtasks || []).map(({ title, completed }) => ({ title: title.trim(), completed })),
    invalid_date: draft.invalidDateExpression ? { expression: draft.invalidDateExpression } : null,
    recurrence,
  }
}

export function getDraftSuggestedFields(draft) {
  const suggested = draft?.aiSuggestedFields ?? draft?.ai_suggested_fields
  const fields = new Set(Array.isArray(suggested) ? suggested.filter((field) => typeof field === 'string') : [])
  const aliases = {
    due_at: ['dueDate', 'dueTime'],
    dueDate: ['due_at'],
    dueTime: ['due_at'],
    estimated_minutes: ['estimate'],
    estimate: ['estimated_minutes'],
    directory_id: ['section'],
    section: ['directory_id'],
  }
  for (const field of fields) {
    aliases[field]?.forEach((alias) => fields.add(alias))
  }
  return fields
}
