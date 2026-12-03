export const NEW_CATEGORY_ID = '__new_category__'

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
  const categoryName = categoryObject?.name
    || draft.newCategoryName
    || draft.new_category_name
    || (typeof draftCategory === 'string' ? draftCategory : '')
  const categoryId = categoryObject?.id ?? draft.categoryId ?? draft.category_id ?? initialValues.categoryId
  const dueAt = draft.dueAt ?? draft.due_at ?? initialValues.dueAt ?? null
  const dueDate = draft.dueDate ?? initialValues.dueDate ?? dueAt?.slice(0, 10) ?? ''
  const parsedDueTime = dueAt?.length > 15 ? dueAt.slice(11, 16) : ''
  const dueTime = draft.dueTime ?? initialValues.dueTime ?? (parsedDueTime === '00:00' ? '' : parsedDueTime)
  const recurrence = draft.recurrence || null
  const existingCategory = categoryObject?.id
    ? categories.find((category) => category.id === categoryObject.id)
    : categories.find((category) => (
      category.name.toLocaleLowerCase('pt-BR') === String(categoryName).trim().toLocaleLowerCase('pt-BR')
    ))

  return {
    id: null,
    title: draft.title || '',
    description: draft.description || '',
    is_project: Boolean(draft.isProject ?? draft.is_project),
    status: draft.status || initialValues.status || 'A fazer',
    directory_id: draft.directoryId ?? draft.directory_id ?? draft.section?.id ?? initialValues.directoryId ?? null,
    category_id: categoryIsNew
      ? NEW_CATEGORY_ID
      : existingCategory?.id ?? categoryId ?? categories[0]?.id ?? '',
    new_category_name: categoryIsNew ? categoryName : '',
    new_category_color: categoryIsNew
      ? categoryObject?.color ?? draft.newCategoryColor ?? draft.new_category_color ?? '#64748B'
      : '',
    priority: draft.priority || 'média',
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

export function captureTaskToEditorDraft(task, categories = [], projects = []) {
  const categoryName = task.category?.trim() || ''
  const category = categories.find((item) => item.name.toLocaleLowerCase('pt-BR') === categoryName.toLocaleLowerCase('pt-BR'))
  const projectName = task.project_name?.trim() || ''
  const project = projects.find((item) => (
    !item.is_archived
      && item.title.toLocaleLowerCase('pt-BR') === projectName.toLocaleLowerCase('pt-BR')
  ))
  const directoryName = task.directory_name?.trim() || ''
  const directory = project?.directories.find((item) => (
    item.name.toLocaleLowerCase('pt-BR') === directoryName.toLocaleLowerCase('pt-BR')
  ))
  const dueAt = task.is_project ? null : task.due_at
  const dueDate = dueAt ? String(dueAt).slice(0, 10) : ''
  const parsedDueTime = dueAt && String(dueAt).length > 15 ? String(dueAt).slice(11, 16) : ''
  const dueTime = parsedDueTime === '00:00' ? '' : parsedDueTime
  const suggestedFields = ['title', 'category', 'priority']
  if (task.description) suggestedFields.push('description')
  if (dueDate) suggestedFields.push('dueDate')
  if (dueTime) suggestedFields.push('dueTime')
  if (task.estimated_minutes > 0) suggestedFields.push('estimate')
  if (task.subtasks?.length) suggestedFields.push('subtasks')
  if (task.status && task.status !== 'A fazer') suggestedFields.push('status')
  if (directory) suggestedFields.push('section')

  return {
    isProject: Boolean(task.is_project),
    title: task.title,
    description: task.description || '',
    category: category
      ? { id: category.id, name: category.name, color: category.color }
      : { type: 'new', name: categoryName, color: '#64748B' },
    priority: task.priority,
    status: task.status || 'A fazer',
    dueDate,
    dueTime,
    estimatedMinutes: task.estimated_minutes || 0,
    subtasks: task.is_project ? [] : task.subtasks || [],
    projectId: project?.id ?? null,
    projectName: project?.title || projectName,
    directoryId: directory?.id ?? null,
    sectionName: directory?.name || directoryName,
    aiSuggestedFields: suggestedFields,
  }
}

export function editorDraftToCaptureTask(draft, projects = []) {
  const project = projects.find((item) => item.id === Number(draft.projectId))
  const category = draft.category && typeof draft.category === 'object'
    ? draft.category.name
    : draft.category
  const dueAt = draft.isProject || !draft.dueDate
    ? null
    : `${draft.dueDate}T${draft.dueTime || '00:00'}:00`
  const directory = project?.directories.find((item) => item.id === Number(draft.directoryId))

  return {
    title: draft.title.trim(),
    description: draft.description || '',
    category: category || '',
    is_project: Boolean(draft.isProject),
    project_name: draft.isProject ? null : project?.title || draft.projectName || null,
    directory_name: draft.isProject ? null : directory?.name || draft.sectionName || null,
    priority: draft.priority,
    due_at: dueAt,
    estimated_minutes: draft.isProject ? 0 : Number(draft.estimatedMinutes || 0),
    status: draft.status || 'A fazer',
    subtasks: draft.isProject ? [] : (draft.subtasks || []).map(({ title, completed }) => ({ title: title.trim(), completed })),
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
