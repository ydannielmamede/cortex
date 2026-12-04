export function getBoardColumnId(task, groupBy = 'status') {
  if (!task) return null
  if (groupBy === 'category' && task.category?.id != null) {
    return `category:${task.category.id}:status:${task.status}`
  }
  return `status:${task.status}`
}

export function resolveBoardDrop({
  task,
  targetId,
  statuses,
  categories = [],
  nowIso = new Date().toISOString(),
}) {
  if (!task || typeof targetId !== 'string') return null

  const categoryTarget = targetId.match(/^category:(\d+):status:(.+)$/)
  const statusTarget = categoryTarget?.[2] || targetId.match(/^status:(.+)$/)?.[1]
  if (!statusTarget || !statuses.includes(statusTarget)) return null

  const categoryId = categoryTarget ? Number(categoryTarget[1]) : null
  const statusChanged = statusTarget !== task.status
  const categoryChanged = categoryId !== null && categoryId !== task.category?.id
  if (!statusChanged && !categoryChanged) return null

  const nextCategory = categoryChanged
    ? categories.find((candidate) => candidate.id === categoryId) || task.category
    : task.category
  const nextCompletedAt = statusTarget === 'Concluído'
    ? (task.status === 'Concluído' ? task.completed_at : nowIso)
    : null

  return {
    statusChanged,
    categoryChanged,
    patch: {
      ...(statusChanged ? { status: statusTarget } : {}),
      ...(categoryChanged ? { category_id: categoryId } : {}),
    },
    optimisticTask: {
      ...task,
      status: statusTarget,
      category: nextCategory,
      category_id: nextCategory?.id ?? task.category_id,
      completed_at: nextCompletedAt,
    },
  }
}
