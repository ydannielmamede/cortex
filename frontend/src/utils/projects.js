import { localDateToday } from './dates.js'

export function findProjectForTask(projects = [], task) {
  if (!task) return null
  return projects.find((project) => project.id === task.parent_task_id
    || project.tasks.some((projectTask) => projectTask.id === task.id)
    || project.directories.some((directory) => directory.tasks.some((projectTask) => projectTask.id === task.id))) || null
}

export function getTaskOrigin(projects = [], task) {
  if (!task) return null
  const project = findProjectForTask(projects, task)
  if (project) {
    return {
      label: project.title,
      title: `Projeto: ${project.title}`,
      isProject: true,
      project,
    }
  }
  return {
    label: 'Lembrete',
    title: 'Lembrete',
    isProject: false,
    project: null,
  }
}

export function getProjectTasks(project) {
  return [
    ...project.tasks,
    ...project.directories.flatMap((directory) => directory.tasks),
  ]
}

export function getNextProjectTask(tasks) {
  return tasks
    .filter((task) => task.status !== 'Concluído')
    .sort((left, right) => {
      if (left.due_at && right.due_at) {
        return left.due_at.localeCompare(right.due_at) || left.title.localeCompare(right.title, 'pt-BR')
      }
      if (left.due_at) return -1
      if (right.due_at) return 1
      return left.title.localeCompare(right.title, 'pt-BR')
    })[0]
}

export function getProjectSummary(project, today) {
  const projectTasks = getProjectTasks(project)
  const completedTasks = projectTasks.filter((task) => task.status === 'Concluído').length
  const inProgressCount = projectTasks.filter((task) => task.status === 'Em andamento').length
  const taskCount = projectTasks.length
  const directoryCount = project.directories.length
  const completed = taskCount > 0 && completedTasks === taskCount
  const overdueCount = projectTasks.filter((task) => (
    task.status !== 'Concluído' && task.due_at && task.due_at.slice(0, 10) < today
  )).length
  const nextTask = getNextProjectTask(projectTasks)
  return {
    completedTasks,
    inProgressCount,
    taskCount,
    directoryCount,
    progress: taskCount ? completedTasks / taskCount : 0,
    completed,
    overdueCount,
    nextTask,
    nextDueAt: nextTask?.due_at || null,
  }
}

export function sortProjectSummaries(projects, sortBy = 'priority') {
  const today = localDateToday()
  return projects
    .map((project, index) => ({ project, index, summary: getProjectSummary(project, today) }))
    .sort((left, right) => {
      if (sortBy === 'alphabetical') {
        return left.project.title.localeCompare(right.project.title, 'pt-BR')
      }
      if (sortBy === 'in_progress') {
        if (left.summary.inProgressCount !== right.summary.inProgressCount) {
          return right.summary.inProgressCount - left.summary.inProgressCount
        }
        return left.project.title.localeCompare(right.project.title, 'pt-BR')
      }
      if (sortBy === 'progress') {
        if (left.summary.progress !== right.summary.progress) {
          return right.summary.progress - left.summary.progress
        }
        return right.summary.taskCount - left.summary.taskCount
      }
      function priority({ summary }) {
        if (summary.completed) return 4
        if (summary.overdueCount > 0) return 0
        if (summary.inProgressCount > 0) return 1
        if (summary.taskCount === 0) return 3
        return summary.nextDueAt ? 1 : 2
      }

      const priorityDifference = priority(left) - priority(right)
      if (priorityDifference) return priorityDifference
      if (left.summary.nextDueAt && right.summary.nextDueAt) {
        const dueDateDifference = left.summary.nextDueAt.localeCompare(right.summary.nextDueAt)
        if (dueDateDifference) return dueDateDifference
      } else if (left.summary.nextDueAt) {
        return -1
      } else if (right.summary.nextDueAt) {
        return 1
      }
      return left.index - right.index
    })
    .map(({ project }) => project)
}
