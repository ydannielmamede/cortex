import { describe, expect, it } from 'vitest'
import { captureTaskToEditorDraft, editorDraftToCaptureTask, getCaptureConfirmedTaskId, getCategoryOptions, getDraftSuggestedFields, NEW_CATEGORY_ID, taskDraftToInitialTask } from './draft.js'

const categories = [
  { id: 1, name: 'Casa', color: '#65A30D' },
  { id: 2, name: 'Trabalho', color: '#0284C7' },
]

describe('getCategoryOptions', () => {
  it('hides the uncategorized option for project tasks', () => {
    const options = getCategoryOptions(categories, { includeUncategorized: false })
    expect(options).not.toContainEqual(expect.objectContaining({ name: 'Sem categoria' }))
  })

  it('keeps the uncategorized option for reminders', () => {
    const options = getCategoryOptions(categories, { includeUncategorized: true })
    expect(options).toContainEqual(expect.objectContaining({ name: 'Sem categoria' }))
  })
})

describe('getCaptureConfirmedTaskId', () => {
  it('returns the confirmed task id', () => {
    expect(getCaptureConfirmedTaskId({ tasks: [{ index: 0, saved: true, id: 73 }] })).toBe(73)
  })

  it('returns a clear error when confirmation did not save a task', () => {
    expect(() => getCaptureConfirmedTaskId({ tasks: [{ index: 0, saved: false, error: 'Falha no banco' }] }))
      .toThrow('Falha no banco')
  })
})

describe('taskDraftToInitialTask', () => {
  it('maps suggested fields into the editor model', () => {
    const task = taskDraftToInitialTask({
      title: 'Enviar email',
      description: 'Enviar a proposta',
      category: { id: 2, name: 'Trabalho' },
      priority: 'alta',
      dueAt: '2026-12-04T09:30:00-03:00',
      estimatedMinutes: 30,
      subtasks: [{ title: 'Revisar texto', completed: false }],
    }, {}, categories)

    expect(task).toMatchObject({
      title: 'Enviar email',
      description: 'Enviar a proposta',
      category_id: 2,
      priority: 'alta',
      due_at: '2026-12-04T09:30:00',
      estimated_minutes: 30,
    })
    expect(task.subtasks[0]).toMatchObject({ title: 'Revisar texto', key: 'draft-0' })
  })

  it('keeps new category name and color in the draft', () => {
    const task = taskDraftToInitialTask({
      category: { type: 'new', name: 'Trabalho', color: '#0284C7' },
    }, {}, categories)

    expect(task.category_id).toBe(NEW_CATEGORY_ID)
    expect(task.new_category_name).toBe('Trabalho')
    expect(task.new_category_color).toBe('#0284C7')
  })

  it('preserves a date without an explicit time', () => {
    expect(taskDraftToInitialTask({ dueDate: '2026-12-04' }, {}, categories).due_at).toBe('2026-12-04')
    expect(taskDraftToInitialTask({ dueAt: '2026-12-04T00:00:00' }, {}, categories).due_at).toBe('2026-12-04')
  })

  it('maps recurrence into the editor model', () => {
    expect(taskDraftToInitialTask({
      dueDate: '2026-12-04',
      recurrence: { kind: 'weekly', interval: 2, weekdays: [5], end_date: '2027-01-01' },
    }, {}, categories).recurrence).toEqual({
      mode: 'weekly',
      interval: '2',
      weekdays: [5],
      startDate: '2026-12-04',
      endDate: '2027-01-01',
    })
  })
})

describe('captureTaskToEditorDraft', () => {
  it('maps a capture suggestion to existing category, project, section, and suggested fields', () => {
    const projects = [{
      id: 12,
      title: 'Lançamento',
      is_archived: false,
      directories: [{ id: 24, name: 'Preparação' }],
    }]
    const draft = captureTaskToEditorDraft({
      title: 'Revisar email',
      description: 'Revisar e enviar',
      category: 'Trabalho',
      priority: 'alta',
      due_at: '2026-12-04T09:30:00',
      estimated_minutes: 30,
      status: 'A fazer',
      project_name: 'Lançamento',
      directory_name: 'Preparação',
      subtasks: [{ title: 'Conferir destinatário', completed: false }],
    }, categories, projects)

    expect(draft).toMatchObject({
      title: 'Revisar email',
      category: { id: 2, name: 'Trabalho', color: '#0284C7' },
      dueDate: '2026-12-04',
      dueTime: '09:30',
      projectId: 12,
      projectIsNew: false,
      directoryId: 24,
      sectionIsNew: false,
      aiSuggestedFields: expect.arrayContaining(['title', 'dueDate', 'dueTime', 'estimate', 'subtasks', 'project', 'section']),
    })
  })

  it('normalizes project/section prefixes and flags new project or section suggestions', () => {
    const projects = [{
      id: 12,
      title: 'Lançamento',
      is_archived: false,
      directories: [{ id: 24, name: 'Preparação' }],
    }]

    const existingMatchDraft = captureTaskToEditorDraft({
      title: 'Checar slides',
      category: 'Trabalho',
      priority: 'média',
      project_name: 'Projeto Lancamento',
      directory_name: 'Seção Preparacao',
    }, categories, projects)

    expect(existingMatchDraft).toMatchObject({
      projectId: 12,
      projectName: 'Lançamento',
      projectIsNew: false,
      directoryId: 24,
      sectionName: 'Preparação',
      sectionIsNew: false,
    })

    const newStructureDraft = captureTaskToEditorDraft({
      title: 'Criar API',
      category: 'Trabalho',
      priority: 'alta',
      project_name: 'Novo App',
      directory_name: 'Backend',
    }, categories, projects)

    expect(newStructureDraft).toMatchObject({
      projectId: null,
      projectName: 'Novo App',
      projectIsNew: true,
      directoryId: null,
      sectionName: 'Backend',
      sectionIsNew: true,
    })
  })

  it('keeps date-only capture suggestions without adding a time', () => {
    const draft = captureTaskToEditorDraft({
      title: 'Ligar para a clínica',
      category: 'Saúde',
      priority: 'média',
      due_at: '2026-12-04T00:00:00',
      estimated_minutes: 0,
      subtasks: [],
    }, categories)

    expect(draft.dueDate).toBe('2026-12-04')
    expect(draft.dueTime).toBe('')
    expect(draft.aiSuggestedFields).toContain('dueDate')
    expect(draft.aiSuggestedFields).not.toContain('dueTime')
  })

  it('marks unknown dates for manual review and leaves empty categories unset', () => {
    const draft = captureTaskToEditorDraft({
      title: 'Reunião',
      category: 'Sem categoria',
      priority: 'média',
      due_at: null,
      invalid_date: { expression: 'data não reconhecida' },
    }, categories)

    expect(draft.category).toBeNull()
    expect(draft.invalidDateWarning).toBe('Data não entendida; defina manualmente.')
  })

  it('distinguishes reminders (no project) from project tasks and projects', () => {
    const projects = [{ id: 7, title: 'TCC', is_archived: false, directories: [] }]

    const reminder = captureTaskToEditorDraft({
      title: 'Dentista',
      category: 'Saúde',
      priority: 'média',
      due_at: '2026-12-08T14:00:00',
    }, categories, projects)
    expect(reminder).toMatchObject({
      itemType: 'reminder',
      isReminder: true,
      projectId: null,
      projectName: '',
      dueDate: '2026-12-08',
      dueTime: '14:00',
    })

    const task = captureTaskToEditorDraft({
      title: 'Escrever capítulo 2',
      category: 'Faculdade',
      priority: 'média',
      project_name: 'TCC',
      due_at: null,
    }, categories, projects)
    expect(task).toMatchObject({
      itemType: 'task',
      isReminder: false,
      projectId: 7,
      dueDate: '',
    })

    const project = captureTaskToEditorDraft({
      title: 'Nova pesquisa',
      priority: 'média',
      is_project: true,
    }, categories, projects)
    expect(project).toMatchObject({ itemType: 'project', isProject: true, isReminder: false })
  })

  it('keeps project suggestions as projects without task-only fields', () => {
    const draft = captureTaskToEditorDraft({
      title: 'Reformar a cozinha',
      category: 'Casa',
      priority: 'média',
      is_project: true,
      due_at: null,
      estimated_minutes: 0,
      subtasks: [{ title: 'Comprar tinta', completed: false }],
    }, categories)

    expect(draft).toMatchObject({ isProject: true, dueDate: '', subtasks: [] })
  })
})

describe('editorDraftToCaptureTask', () => {
  it('converts an edited draft to the existing batch-confirm payload', () => {
    const projects = [{
      id: 12,
      title: 'Lançamento',
      directories: [{ id: 24, name: 'Preparação' }],
    }]
    const payload = editorDraftToCaptureTask({
      title: '  Revisar email ',
      description: 'Revisar e enviar',
      category: { type: 'new', name: 'Trabalho', color: '#0284C7' },
      priority: 'alta',
      status: 'Em andamento',
      dueDate: '2026-12-04',
      dueTime: '',
      estimatedMinutes: 45,
      subtasks: [{ title: 'Conferir destinatário', completed: false }],
      projectId: 12,
      directoryId: 24,
    }, projects)

    expect(payload).toEqual({
      title: 'Revisar email',
      description: 'Revisar e enviar',
      category: null,
      category_color: null,
      invalid_date: null,
      recurrence: null,
      item_type: 'task',
      is_project: false,
      is_reminder: false,
      project_color: null,
      project_name: 'Lançamento',
      directory_name: 'Preparação',
      priority: 'alta',
      eisenhower_quadrant: null,
      q2_promote_days_before: null,
      due_at: '2026-12-04T00:00:00',
      estimated_minutes: 45,
      status: 'Em andamento',
      subtasks: [{ title: 'Conferir destinatário', completed: false }],
    })
  })

  it('sends a reminder when the draft has no project and omits empty categories', () => {
    expect(editorDraftToCaptureTask({
      title: 'Pagar a luz',
      category: null,
      priority: 'média',
      dueDate: '2026-12-10',
      dueTime: '09:00',
    })).toMatchObject({
      item_type: 'reminder',
      is_reminder: true,
      is_project: false,
      project_name: null,
      directory_name: null,
      category: null,
      due_at: '2026-12-10T09:00:00',
    })
  })

  it('preserves AI-chosen project_color through preview draft round-trip', () => {
    const draft = captureTaskToEditorDraft({
      title: 'Estudar JavaScript',
      description: 'Aprofundar conhecimentos em JavaScript',
      item_type: 'project',
      is_project: true,
      project_color: '#F7DF1E',
      priority: 'média',
      status: 'A fazer',
    }, [], [])

    expect(draft.projectColor).toBe('#F7DF1E')
    expect(draft.aiSuggestedFields).toContain('projectColor')
    expect(editorDraftToCaptureTask(draft, []).project_color).toBe('#F7DF1E')
  })

  it('defaults eisenhowerQuadrant to null (inbox) and preserves explicit quadrant', () => {
    const inboxDraft = captureTaskToEditorDraft({
      title: 'Ler artigo',
      item_type: 'reminder',
      is_reminder: true,
      priority: 'média',
      status: 'A fazer',
    }, [], [])
    expect(inboxDraft.eisenhowerQuadrant).toBeNull()
    expect(inboxDraft.aiSuggestedFields).not.toContain('eisenhowerQuadrant')
    expect(editorDraftToCaptureTask(inboxDraft, []).eisenhower_quadrant).toBeNull()

    const urgentDraft = captureTaskToEditorDraft({
      title: 'Consertar bicicleta',
      item_type: 'reminder',
      is_reminder: true,
      priority: 'alta',
      eisenhower_quadrant: 'Q1',
      status: 'A fazer',
    }, [], [])
    expect(urgentDraft.eisenhowerQuadrant).toBe('Q1')
    expect(urgentDraft.aiSuggestedFields).toContain('eisenhowerQuadrant')
    expect(editorDraftToCaptureTask(urgentDraft, []).eisenhower_quadrant).toBe('Q1')
  })

  it('drops recurrence when item is a project task instead of a reminder', () => {
    const projects = [{ id: 7, title: 'Estudos', directories: [] }]
    const draft = captureTaskToEditorDraft({
      title: 'Estudar BD',
      item_type: 'task',
      is_project: false,
      is_reminder: false,
      project_name: 'Estudos',
      priority: 'média',
      status: 'A fazer',
      recurrence: { frequency: 'weekly', interval: 1, weekdays: [2, 4] },
    }, [], projects)

    expect(draft.isReminder).toBe(false)
    expect(draft.recurrence).toBeNull()

    const payload = editorDraftToCaptureTask({
      ...draft,
      recurrence: { mode: 'selected_weekdays', interval: '1', weekdays: [2, 4] },
    }, projects)
    expect(payload.is_reminder).toBe(false)
    expect(payload.recurrence).toBeNull()
  })

  it('omits task-only properties for a project suggestion', () => {
    expect(editorDraftToCaptureTask({
      title: 'Projeto da casa',
      isProject: true,
      category: { id: 1, name: 'Casa' },
      projectColor: '#12abef',
      priority: 'média',
      dueDate: '2026-12-04',
      estimatedMinutes: 60,
      subtasks: [{ title: 'Comprar tinta', completed: false }],
    })).toMatchObject({
      is_project: true,
      project_name: null,
      project_color: '#12abef',
      directory_name: null,
      due_at: null,
      estimated_minutes: 0,
      subtasks: [],
    })
  })
})

describe('getDraftSuggestedFields', () => {
  it('returns the fields marked as AI suggestions and normalizes API field names', () => {
    expect([...getDraftSuggestedFields({ aiSuggestedFields: ['dueDate', 'category'] })])
      .toEqual(['dueDate', 'category', 'due_at', 'dueTime'])
    expect(getDraftSuggestedFields({ ai_suggested_fields: ['estimated_minutes'] }).has('estimate')).toBe(true)
  })

  it('derives initial priority from initialValues.eisenhowerQuadrant when adding directly to a quadrant', () => {
    const q1Task = taskDraftToInitialTask({}, { eisenhowerQuadrant: 'Q1', itemKind: 'reminder' }, [])
    expect(q1Task.eisenhower_quadrant).toBe('Q1')
    expect(q1Task.priority).toBe('alta')

    const q4Task = taskDraftToInitialTask({}, { eisenhowerQuadrant: 'Q4', itemKind: 'reminder' }, [])
    expect(q4Task.eisenhower_quadrant).toBe('Q4')
    expect(q4Task.priority).toBe('baixa')
  })

  it('preserves q2_promote_days_before only for Q2 items across capture draft round-trip', () => {
    const draft = captureTaskToEditorDraft({
      title: 'Estudar arquitetura limpa',
      item_type: 'reminder',
      priority: 'média',
      eisenhower_quadrant: 'Q2',
      q2_promote_days_before: 3,
      due_at: '2026-12-15T00:00:00',
    }, categories, [])

    expect(draft.eisenhowerQuadrant).toBe('Q2')
    expect(draft.q2PromoteDaysBefore).toBe(3)
    expect(draft.aiSuggestedFields).toContain('q2PromoteDaysBefore')

    const initialTask = taskDraftToInitialTask(draft, {}, categories)
    expect(initialTask.q2_promote_days_before).toBe(3)

    const payload = editorDraftToCaptureTask(draft, [])
    expect(payload.q2_promote_days_before).toBe(3)

    const movedToQ1 = editorDraftToCaptureTask({ ...draft, eisenhowerQuadrant: 'Q1' }, [])
    expect(movedToQ1.q2_promote_days_before).toBeNull()
  })

  it('maps needs_clarification and clarification_hint for non-project drafts without altering confirm payload', () => {
    const vagueDraft = captureTaskToEditorDraft({
      title: 'Mãe',
      item_type: 'reminder',
      priority: 'média',
      needs_clarification: true,
      clarification_hint: 'Defina o que fazer em relação à Mãe.',
    }, categories, [])

    expect(vagueDraft.needsClarification).toBe(true)
    expect(vagueDraft.clarificationHint).toBe('Defina o que fazer em relação à Mãe.')
    expect(editorDraftToCaptureTask(vagueDraft, [])).not.toHaveProperty('needs_clarification')

    const defaultHintDraft = captureTaskToEditorDraft({
      title: 'Férias',
      item_type: 'reminder',
      priority: 'média',
      needs_clarification: true,
    }, categories, [])
    expect(defaultHintDraft.needsClarification).toBe(true)
    expect(defaultHintDraft.clarificationHint).toBe('Edite o título com a próxima ação concreta.')

    const projectDraft = captureTaskToEditorDraft({
      title: 'Organização financeira',
      item_type: 'project',
      is_project: true,
      priority: 'média',
      needs_clarification: true,
      clarification_hint: 'Ignorado em projeto',
    }, categories, [])
    expect(projectDraft.needsClarification).toBe(false)
    expect(projectDraft.clarificationHint).toBe('')
  })
})
