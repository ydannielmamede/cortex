import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import TaskEditor from './TaskEditor.jsx'
import { TaskActionsContext } from '../../hooks/useTaskActions.js'
import { usePresence } from '../../motion.js'

const TaskEditorContext = createContext(null)

export function useTaskEditor() {
  const editor = useContext(TaskEditorContext)
  if (!editor) throw new Error('useTaskEditor deve ser usado dentro de TaskEditorProvider.')
  return editor
}

function findTaskContext(projects, task) {
  for (const project of projects) {
    const projectTask = project.tasks.find((candidate) => candidate.id === task.id)
      || project.directories.flatMap((directory) => directory.tasks).find((candidate) => candidate.id === task.id)
    if (projectTask || project.id === task.parent_task_id) {
      return {
        project,
        task: {
          ...task,
          category_id: task.category?.id ?? task.category_id,
          directory_id: projectTask?.directory_id ?? null,
        },
      }
    }
  }
  return {
    project: null,
    task: { ...task, category_id: task.category?.id ?? task.category_id },
  }
}

export default function TaskEditorProvider({
  children,
  tasks,
  projects,
  categories,
  api,
  DialogComponent,
  IconText,
  onRefresh,
  actions,
  completionHandlerRef,
  onBoardTaskCreated,
}) {
  const [editorState, setEditorState] = useState(null)
  const triggerRef = useRef(null)
  const registerTaskCompletedHandler = useCallback((handler) => {
    completionHandlerRef.current = handler
    return () => {
      if (completionHandlerRef.current === handler) completionHandlerRef.current = null
    }
  }, [completionHandlerRef])
  const editor = useMemo(() => ({
    openTask(taskId) {
      triggerRef.current = document.activeElement
      setEditorState({ type: 'task', taskId })
    },
    openNewTask(initialValues = {}, options = {}) {
      triggerRef.current = document.activeElement
      setEditorState({
        type: 'create',
        initialValues,
        draft: options.draft || null,
        saveBehavior: options.saveBehavior || 'persist',
        onReturn: options.onReturn || null,
        onPersistedCreated: options.onPersistedCreated || null,
      })
    },
    closeTask() {
      setEditorState(null)
    },
    registerTaskCompletedHandler,
  }), [registerTaskCompletedHandler])
  const selectedTask = editorState?.type === 'task'
    ? tasks.find((task) => task.id === editorState.taskId)
    : null
  const selectedTaskContext = selectedTask ? findTaskContext(projects, selectedTask) : null
  const createProject = editorState?.type === 'create'
    ? projects.find((project) => project.id === Number(
      editorState.draft?.projectId
        ?? editorState.draft?.project_id
        ?? editorState.initialValues.projectId,
    )) || null
    : null
  const taskContext = selectedTaskContext ? {
    ...selectedTaskContext,
    initialError: editorState.initialError || '',
  } : editorState?.type === 'create' ? {
    task: null,
    project: createProject,
    initialValues: {
      ...editorState.initialValues,
      categoryId: editorState.initialValues.categoryId ?? createProject?.category?.id ?? '',
      directoryId: editorState.draft?.directoryId
        ?? editorState.draft?.directory_id
        ?? editorState.initialValues.directoryId
        ?? null,
    },
    draft: editorState.draft,
    saveBehavior: editorState.saveBehavior || 'persist',
    onReturn: editorState.onReturn,
    onPersistedCreated: editorState.onPersistedCreated,
    source: editorState.initialValues.source,
    initialError: '',
  } : null

  const activeTaskContextRef = useRef(null)
  if (taskContext) activeTaskContextRef.current = taskContext
  const { mounted: editorMounted } = usePresence(Boolean(taskContext))
  const renderedContext = taskContext || (editorMounted ? activeTaskContextRef.current : null)

  useEffect(() => {
    if (editorState !== null) return
    const trigger = triggerRef.current
    triggerRef.current = null
    if (trigger?.isConnected && typeof trigger.focus === 'function') {
      requestAnimationFrame(() => trigger.focus())
    }
  }, [editorState])

  function handleCreated(taskId, errorMessage = '') {
    if (taskContext?.source === 'board') onBoardTaskCreated?.(taskId)
    taskContext?.onPersistedCreated?.(taskId, errorMessage)
    if (errorMessage) setEditorState({ type: 'task', taskId, initialError: errorMessage })
  }

  return <TaskEditorContext.Provider value={editor}>
    <TaskActionsContext.Provider value={actions}>
      {children}
      {renderedContext && <TaskEditor
        key={renderedContext.task?.id ?? 'new-task'}
        open={Boolean(taskContext)}
        task={renderedContext.task}
        project={renderedContext.project}
        projects={projects}
        initialValues={renderedContext.initialValues}
        draft={renderedContext.draft}
        saveBehavior={renderedContext.saveBehavior}
        onReturn={renderedContext.onReturn}
        onPersistedCreated={renderedContext.onPersistedCreated}
        initialError={renderedContext.initialError}
        categories={categories}
        api={api}
        DialogComponent={DialogComponent}
        IconText={IconText}
        onRefresh={onRefresh}
        onCreated={handleCreated}
        onClose={editor.closeTask}
      />}
    </TaskActionsContext.Provider>
  </TaskEditorContext.Provider>
}
