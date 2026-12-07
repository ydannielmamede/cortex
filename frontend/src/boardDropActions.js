export function getBoardColumnId(task) {
  if (!task) return null
  return `status:${task.status}`
}

export function getBoardDropTarget(targetId, statuses) {
  if (typeof targetId !== 'string') return null
  const statusTarget = targetId.match(/^status:(.+)$/)?.[1]
  if (!statusTarget || !statuses.includes(statusTarget)) return null
  return {
    status: statusTarget,
  }
}

export function getBoardDropNeighbors(tasks, taskId, pointerY, getTaskRect) {
  const remainingTasks = tasks.filter((task) => task.id !== taskId)
  const nextIndex = pointerY == null
    ? -1
    : remainingTasks.findIndex((task) => {
      const rect = getTaskRect(task.id)
      return rect && pointerY < rect.top + rect.height / 2
    })
  return {
    antes_id: remainingTasks[nextIndex === -1 ? remainingTasks.length - 1 : nextIndex - 1]?.id ?? null,
    depois_id: remainingTasks[nextIndex]?.id ?? null,
  }
}

export function getBoardTaskNeighbors(tasks, taskId) {
  const index = tasks.findIndex((task) => task.id === taskId)
  if (index === -1) return null
  return {
    antes_id: tasks[index - 1]?.id ?? null,
    depois_id: tasks[index + 1]?.id ?? null,
  }
}

export function sortBoardTasks(tasks, sortMode) {
  if (sortMode === 'manual') return tasks
  const quadrantOrder = { Q1: 0, Q2: 1, Q3: 2, Q4: 3 }
  const priorityOrder = { alta: 0, média: 1, baixa: 2 }
  return [...tasks].sort((left, right) => {
    if (sortMode === 'deadline') {
      if (left.due_at && right.due_at) return left.due_at.localeCompare(right.due_at)
      if (left.due_at) return -1
      if (right.due_at) return 1
      return 0
    }
    const leftQuadrant = quadrantOrder[left.effective_eisenhower_quadrant ?? left.eisenhower_quadrant] ?? 4
    const rightQuadrant = quadrantOrder[right.effective_eisenhower_quadrant ?? right.eisenhower_quadrant] ?? 4
    if (leftQuadrant !== rightQuadrant) return leftQuadrant - rightQuadrant

    const leftPriority = priorityOrder[left.priority] ?? 1
    const rightPriority = priorityOrder[right.priority] ?? 1
    if (leftPriority !== rightPriority) return leftPriority - rightPriority

    if (left.due_at && right.due_at) return left.due_at.localeCompare(right.due_at)
    if (left.due_at) return -1
    if (right.due_at) return 1
    return 0
  })
}

export function reorderBoardTasks(tasks, task, antesId, depoisId) {
  const nextTasks = tasks.map((candidate) => (
    candidate.id === task.id ? task : candidate
  ))
  const targetIndexes = nextTasks
    .map((candidate, index) => candidate.status === task.status ? index : -1)
    .filter((index) => index !== -1)
  const targetTasks = targetIndexes.map((index) => nextTasks[index])
  const movingTask = targetTasks.find((candidate) => candidate.id === task.id)
  const remainingTasks = targetTasks.filter((candidate) => candidate.id !== task.id)
  let insertionIndex = remainingTasks.length
  if (depoisId != null) {
    const afterIndex = remainingTasks.findIndex((candidate) => candidate.id === depoisId)
    if (afterIndex !== -1) insertionIndex = afterIndex
    else if (antesId != null) {
      const beforeIndex = remainingTasks.findIndex((candidate) => candidate.id === antesId)
      if (beforeIndex !== -1) insertionIndex = beforeIndex + 1
    }
  } else if (antesId != null) {
    const beforeIndex = remainingTasks.findIndex((candidate) => candidate.id === antesId)
    if (beforeIndex !== -1) insertionIndex = beforeIndex + 1
  }
  remainingTasks.splice(insertionIndex, 0, movingTask)
  targetIndexes.forEach((index, taskIndex) => {
    nextTasks[index] = remainingTasks[taskIndex]
  })
  return nextTasks
}

export function applyBoardColumnIds(tasks, status, orderedIds) {
  const targetIndexes = tasks
    .map((task, index) => task.status === status ? index : -1)
    .filter((index) => index !== -1)
  const targetTasks = targetIndexes.map((index) => tasks[index])
  const tasksById = new Map(targetTasks.map((task) => [task.id, task]))
  const orderedTasks = orderedIds.map((id) => tasksById.get(id)).filter(Boolean)
  const includedIds = new Set(orderedTasks.map((task) => task.id))
  orderedTasks.push(...targetTasks.filter((task) => !includedIds.has(task.id)))
  const nextTasks = [...tasks]
  targetIndexes.forEach((index, taskIndex) => {
    nextTasks[index] = orderedTasks[taskIndex]
  })
  return nextTasks
}

export function applyTaskUpdateInOrder(tasks, updatedTask) {
  if (!tasks.some((task) => task.id === updatedTask.id)) return tasks
  const nextTasks = tasks.map((task) => task.id === updatedTask.id ? updatedTask : task)
  const targetIndexes = nextTasks
    .map((task, index) => task.status === updatedTask.status ? index : -1)
    .filter((index) => index !== -1)
  const targetTasks = targetIndexes
    .map((index) => nextTasks[index])
    .filter((task) => task.id !== updatedTask.id)
  const insertionIndex = targetTasks.findIndex((task) => (
    task.ordem > updatedTask.ordem
    || (task.ordem === updatedTask.ordem && task.id > updatedTask.id)
  ))
  targetTasks.splice(insertionIndex === -1 ? targetTasks.length : insertionIndex, 0, updatedTask)
  targetIndexes.forEach((index, taskIndex) => {
    nextTasks[index] = targetTasks[taskIndex]
  })
  return nextTasks
}

export function resolveBoardDrop({
  task,
  targetId,
  statuses,
  nowIso = new Date().toISOString(),
  allowSameColumn = false,
}) {
  if (!task) return null
  const target = getBoardDropTarget(targetId, statuses)
  if (!target) return null
  const { status: statusTarget } = target
  const statusChanged = statusTarget !== task.status
  if (!statusChanged && !allowSameColumn) return null
  const nextCompletedAt = statusTarget === 'Concluído'
    ? (task.status === 'Concluído' ? task.completed_at : nowIso)
    : null

  return {
    statusChanged,
    patch: {
      ...(statusChanged ? { status: statusTarget } : {}),
    },
    optimisticTask: {
      ...task,
      status: statusTarget,
      completed_at: nextCompletedAt,
    },
  }
}
