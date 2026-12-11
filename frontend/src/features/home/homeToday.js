export function filterHomeTodayTasks(tasks = [], today, leavingCompletedIds = new Set()) {
  return tasks
    .filter((task) => {
      if (task.is_project || !task.is_reminder || !task.due_at) return false
      const dueDate = task.due_at.slice(0, 10)
      if (dueDate < today && task.is_recurring) return false
      if (dueDate === today) return task.status !== 'Concluído' || leavingCompletedIds.has(task.id)
      return dueDate < today && task.status !== 'Concluído'
    })
    .sort((left, right) => {
      const leftDate = left.due_at.slice(0, 10)
      const rightDate = right.due_at.slice(0, 10)
      const leftOverdue = leftDate < today
      const rightOverdue = rightDate < today
      if (leftOverdue !== rightOverdue) return leftOverdue ? -1 : 1
      if ((left.status === 'Concluído') !== (right.status === 'Concluído')) {
        return left.status === 'Concluído' ? 1 : -1
      }
      return left.due_at.localeCompare(right.due_at) || left.title.localeCompare(right.title, 'pt-BR')
    })
}
