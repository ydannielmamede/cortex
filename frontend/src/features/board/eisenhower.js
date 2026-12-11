export const EISENHOWER_INBOX_ID = 'INBOX'

export const EISENHOWER_INBOX = {
  id: EISENHOWER_INBOX_ID,
  value: '',
  apiValue: null,
  code: 'Caixa de entrada',
  title: 'Caixa de entrada',
  subtitle: 'Novas tarefas e lembretes aguardando priorização',
  tone: 'inbox',
}

export const EISENHOWER_QUADRANTS = [
  {
    id: 'Q1',
    value: 'Q1',
    apiValue: 'Q1',
    code: 'Q1',
    title: 'Fazer agora',
    subtitle: 'Urgente e importante',
    tone: 'q1',
  },
  {
    id: 'Q2',
    value: 'Q2',
    apiValue: 'Q2',
    code: 'Q2',
    title: 'Agendar',
    subtitle: 'Importante, não urgente',
    tone: 'q2',
  },
  {
    id: 'Q3',
    value: 'Q3',
    apiValue: 'Q3',
    code: 'Q3',
    title: 'Delegar ou resolver rápido',
    subtitle: 'Urgente, pouco importante — faça em bloco rápido ou delegue',
    tone: 'q3',
  },
  {
    id: 'Q4',
    value: 'Q4',
    apiValue: 'Q4',
    code: 'Q4',
    title: 'Eliminar / Adiar',
    subtitle: 'Nem urgente, nem importante',
    tone: 'q4',
  },
]

export const Q1_OVERLOAD_THRESHOLD = 5

const VALID_QUADRANT_IDS = new Set(EISENHOWER_QUADRANTS.map((quadrant) => quadrant.id))

const PRIORITY_RANK = { alta: 0, média: 1, baixa: 2 }

export const QUADRANT_PRIORITY_MAP = {
  Q1: 'alta',
  Q2: 'média',
  Q3: 'média',
  Q4: 'baixa',
}

export function getPriorityForQuadrant(quadrant) {
  return QUADRANT_PRIORITY_MAP[quadrant] ?? null
}

export function getEffectiveQuadrant(task) {
  if (!task) return null
  const quadrant = task.effective_eisenhower_quadrant ?? task.eisenhower_quadrant ?? null
  return quadrant && VALID_QUADRANT_IDS.has(quadrant) ? quadrant : null
}

export function getMatrixDropId(quadrant) {
  return `matrix:${quadrant && VALID_QUADRANT_IDS.has(quadrant) ? quadrant : EISENHOWER_INBOX_ID}`
}

export function parseMatrixDropId(targetId) {
  if (typeof targetId !== 'string' || !targetId.startsWith('matrix:')) return undefined
  const value = targetId.slice('matrix:'.length)
  if (value === EISENHOWER_INBOX_ID) return null
  if (VALID_QUADRANT_IDS.has(value)) return value
  return undefined
}

export function getQuadrantMeta(quadrant) {
  if (!quadrant) return EISENHOWER_INBOX
  return EISENHOWER_QUADRANTS.find((item) => item.id === quadrant) || EISENHOWER_INBOX
}

export function filterMatrixTasks(tasks = [], { typeFilter = 'all', selectedProjectTaskIds = null } = {}) {
  return tasks.filter((task) => {
    if (task.is_project || task.status === 'Concluído') return false
    if (task.is_recurring) return false
    if (selectedProjectTaskIds && !selectedProjectTaskIds.has(task.id)) return false
    if (typeFilter === 'tasks') return !task.is_reminder
    if (typeFilter === 'reminders') return Boolean(task.is_reminder)
    return true
  })
}

export function sortMatrixTasks(tasks = []) {
  return [...tasks].sort((left, right) => {
    const leftInProgress = left.status === 'Em andamento' ? 0 : 1
    const rightInProgress = right.status === 'Em andamento' ? 0 : 1
    if (leftInProgress !== rightInProgress) return leftInProgress - rightInProgress

    const leftPriority = PRIORITY_RANK[left.priority] ?? 1
    const rightPriority = PRIORITY_RANK[right.priority] ?? 1
    if (leftPriority !== rightPriority) return leftPriority - rightPriority

    if (left.due_at && right.due_at) {
      const dueComparison = left.due_at.localeCompare(right.due_at)
      if (dueComparison !== 0) return dueComparison
    } else if (left.due_at) {
      return -1
    } else if (right.due_at) {
      return 1
    }

    return left.title.localeCompare(right.title, 'pt-BR')
  })
}

export function groupMatrixTasks(tasks = []) {
  const buckets = {
    inbox: [],
    Q1: [],
    Q2: [],
    Q3: [],
    Q4: [],
  }
  for (const task of tasks) {
    const quadrant = getEffectiveQuadrant(task)
    if (quadrant) {
      buckets[quadrant].push(task)
    } else {
      buckets.inbox.push(task)
    }
  }
  return {
    inbox: sortMatrixTasks(buckets.inbox),
    Q1: sortMatrixTasks(buckets.Q1),
    Q2: sortMatrixTasks(buckets.Q2),
    Q3: sortMatrixTasks(buckets.Q3),
    Q4: sortMatrixTasks(buckets.Q4),
  }
}

export function resolveMatrixDrop(task, targetId) {
  if (!task) return null
  const nextQuadrant = parseMatrixDropId(targetId)
  if (nextQuadrant === undefined) return null
  const currentQuadrant = getEffectiveQuadrant(task)
  if (currentQuadrant === nextQuadrant) return null
  const nextPriority = getPriorityForQuadrant(nextQuadrant)
  return {
    nextQuadrant,
    optimisticTask: {
      ...task,
      eisenhower_quadrant: nextQuadrant,
      effective_eisenhower_quadrant: nextQuadrant,
      promoted_for_today: false,
      auto_promoted_at: null,
      ...(nextPriority ? { priority: nextPriority } : {}),
    },
  }
}
