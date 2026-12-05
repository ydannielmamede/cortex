import { createContext, useCallback, useContext } from 'react'

export const TaskActionsContext = createContext(null)

export function useTaskActions() {
  const actions = useContext(TaskActionsContext)
  if (!actions) throw new Error('useTaskActions deve ser usado dentro de TaskEditorProvider.')
  return actions
}

export function useTaskActionsController({ api, tasks, onRefresh, onTaskUpdated, onTaskCompleted, onTaskReopened }) {
  const saveTask = useCallback(async (taskId, patch) => {
    const previousTask = tasks.find((task) => task.id === taskId)
    const updatedTask = await api(`/api/v1/tasks/${taskId}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    })
    onTaskUpdated?.(updatedTask)
    if (patch.status === 'Concluído' && previousTask?.status !== 'Concluído') {
      onTaskCompleted?.({ id: taskId, title: updatedTask.title, previousStatus: previousTask?.status })
    } else if (patch.status && previousTask?.status === 'Concluído' && patch.status !== 'Concluído') {
      onTaskReopened?.({ id: taskId, title: updatedTask.title, previousStatus: previousTask.status })
    }
    return updatedTask
  }, [api, onTaskCompleted, onTaskReopened, onTaskUpdated, tasks])

  const moveTaskStatus = useCallback(async (taskId, status) => {
    const updatedTask = await saveTask(taskId, { status })
    await onRefresh()
    return updatedTask
  }, [onRefresh, saveTask])

  const completeTask = useCallback(async (taskId, completed) => (
    moveTaskStatus(taskId, completed ? 'Concluído' : 'A fazer')
  ), [moveTaskStatus])

  const deleteTask = useCallback(async (taskId) => {
    await api(`/api/v1/tasks/${taskId}`, { method: 'DELETE' })
    await onRefresh()
  }, [api, onRefresh])

  const createTask = useCallback(async ({ projectId = null, directoryId = null, fields }) => {
    let createdTask = null
    try {
      if (projectId) {
        const existingIds = new Set(tasks.map((task) => task.id))
        const endpoint = directoryId
          ? `/api/v1/projects/${projectId}/directories/${directoryId}/tasks`
          : `/api/v1/projects/${projectId}/tasks`
        const project = await api(endpoint, {
          method: 'POST',
          body: JSON.stringify({
            title: fields.title,
            description: fields.description,
            category_id: fields.category_id ?? null,
            priority: fields.priority,
            due_at: fields.due_at,
            estimated_minutes: fields.estimated_minutes,
          }),
        })
        const projectTasks = [
          ...(project.tasks || []),
          ...(project.directories || []).flatMap((directory) => directory.tasks || []),
        ]
        createdTask = projectTasks.find((task) => !existingIds.has(task.id))
        if (!createdTask) {
          throw new Error('A API criou a tarefa, mas não retornou a tarefa nova no projeto.')
        }

        const patch = {}
        if ((fields.category_id ?? null) !== (createdTask.category_id ?? null)) patch.category_id = fields.category_id ?? null
        if (fields.status !== createdTask.status) patch.status = fields.status
        if (fields.subtasks.length) patch.subtasks = fields.subtasks
        if (Object.keys(patch).length) await saveTask(createdTask.id, patch)
      } else {
        const { subtasks, ...taskFields } = fields
        createdTask = await api('/api/v1/tasks', {
          method: 'POST',
          body: JSON.stringify({
            ...taskFields,
            is_reminder: true,
          }),
        })
        if (subtasks.length) await saveTask(createdTask.id, { subtasks })
      }
      return createdTask
    } catch (error) {
      if (createdTask?.id) {
        try {
          await onRefresh()
        } catch (refreshError) {
          const combinedError = new Error(
            `${error.message} A tarefa foi criada, mas as listas não puderam ser atualizadas: ${refreshError.message}`,
          )
          combinedError.createdTaskId = createdTask.id
          throw combinedError
        }
        error.createdTaskId = createdTask.id
      }
      throw error
    }
  }, [api, onRefresh, saveTask, tasks])

  return { saveTask, moveTaskStatus, completeTask, deleteTask, createTask }
}
