import { useCallback, useEffect, useRef, useState } from 'react'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { captureTaskToEditorDraft, editorDraftToCaptureTask } from '../../components/TaskEditor/draft.js'
import { api } from '../../services/api.js'
import { timeStringToMinutes } from '../timeblocks/timeBlocks.js'

export function shouldOpenSingleCaptureInEditor({
  tasks = [],
  directories = [],
  timeBlocks = [],
  draft = null,
  sourceMatchesCurrentText = true,
  canOpenEditor = true,
}) {
  return Boolean(
    canOpenEditor
      && sourceMatchesCurrentText
      && tasks.length === 1
      && directories.length === 0
      && timeBlocks.length === 0
      && draft
      && !draft.projectIsNew
      && !draft.sectionIsNew
      && !draft.needsClarification,
  )
}

export function buildCaptureTimeBlockItems(timeBlocks = [], nextId) {
  const todayStr = format(new Date(), 'yyyy-MM-dd')
  return timeBlocks.map((block) => ({
    id: nextId(),
    title: block.title || '',
    task_title: block.task_title || '',
    task_id: block.task_id ?? null,
    block_date: block.block_date || todayStr,
    start_time: block.start_time || '',
    end_time: block.end_time || '',
    notes: block.notes || '',
    invalid_time: block.invalid_time || '',
    error: '',
  }))
}

export function useCaptureController({ categories, projects, onSaved, authenticated }) {
  const [text, setTextState] = useState('')
  const [preview, setPreview] = useState([])
  const [directoryPreview, setDirectoryPreview] = useState([])
  const [timeBlockPreview, setTimeBlockPreview] = useState([])
  const [error, setError] = useState('')
  const [savedMessage, setSavedMessage] = useState('')
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [previewSource, setPreviewSource] = useState(null)
  const [canRetryOrganize, setCanRetryOrganize] = useState(false)

  const previewIdRef = useRef(0)
  const savingRef = useRef(false)
  const organizingRef = useRef(false)
  const textRef = useRef('')
  const organizeControllerRef = useRef(null)
  const openNewTaskRef = useRef(null)
  const categoriesRef = useRef(categories)
  const projectsRef = useRef(projects)
  const onSavedRef = useRef(onSaved)

  useEffect(() => {
    categoriesRef.current = categories
  }, [categories])

  useEffect(() => {
    projectsRef.current = projects
  }, [projects])

  useEffect(() => {
    onSavedRef.current = onSaved
  }, [onSaved])

  useEffect(() => () => organizeControllerRef.current?.abort(), [])

  const resetAll = useCallback(() => {
    organizeControllerRef.current?.abort()
    organizeControllerRef.current = null
    organizingRef.current = false
    savingRef.current = false
    textRef.current = ''
    setTextState('')
    setPreview([])
    setDirectoryPreview([])
    setTimeBlockPreview([])
    setPreviewSource(null)
    setError('')
    setSavedMessage('')
    setLoading(false)
    setSaving(false)
    setCanRetryOrganize(false)
  }, [])

  useEffect(() => {
    if (authenticated === false) {
      resetAll()
    }
  }, [authenticated, resetAll])

  const setText = useCallback((value) => {
    setSavedMessage('')
    textRef.current = value
    setTextState(value)
  }, [])

  const registerOpenNewTask = useCallback((openNewTaskFn) => {
    openNewTaskRef.current = openNewTaskFn
  }, [])

  const organize = useCallback(async () => {
    if (organizingRef.current) return
    setError('')
    setSavedMessage('')
    setCanRetryOrganize(false)
    const requestText = textRef.current
    if (!requestText.trim()) {
      setError('Escreva algo para organizar.')
      return
    }
    if (requestText.length > 4000) {
      setError('O texto excede 4.000 caracteres. Divida em partes menores.')
      return
    }
    const controller = new AbortController()
    organizeControllerRef.current = controller
    organizingRef.current = true
    setLoading(true)
    try {
      const result = await api('/api/v1/capture/preview', {
        method: 'POST',
        body: JSON.stringify({ text: requestText }),
        signal: controller.signal,
      })
      if (controller.signal.aborted) return
      const currentCategories = categoriesRef.current
      const currentProjects = projectsRef.current
      const directories = result.directories || []
      const timeBlocks = result.time_blocks || []
      const tasks = result.tasks || []

      if (!tasks.length && !directories.length && !timeBlocks.length) {
        setPreview([])
        setDirectoryPreview([])
        setTimeBlockPreview([])
        setPreviewSource(null)
        setError('A IA não identificou tarefas, tópicos ou blocos de tempo nesse texto. Revise e tente novamente.')
        setCanRetryOrganize(true)
      } else {
        const singleDraft = tasks.length === 1
          ? captureTaskToEditorDraft(tasks[0], currentCategories, currentProjects)
          : null
        const openNewTask = openNewTaskRef.current
        if (shouldOpenSingleCaptureInEditor({
          tasks,
          directories,
          timeBlocks,
          draft: singleDraft,
          sourceMatchesCurrentText: textRef.current === requestText,
          canOpenEditor: Boolean(openNewTask),
        })) {
          const sourceText = requestText
          openNewTask({}, {
            draft: singleDraft,
            onPersistedCreated: (_, saveError) => {
              if (saveError) return
              setTextState((current) => {
                if (current !== sourceText) return current
                textRef.current = ''
                return ''
              })
              const dueLabel = singleDraft.dueDate
                ? format(new Date(`${singleDraft.dueDate}T12:00:00`), 'EEE, d MMM', { locale: ptBR })
                  .replace(/\./g, '')
                  .toLocaleLowerCase('pt-BR')
                : ''
              const message = singleDraft.isProject
                ? 'Projeto criado'
                : singleDraft.isReminder
                  ? dueLabel ? `Lembrete criado para ${dueLabel}` : 'Lembrete criado'
                  : singleDraft.projectName
                    ? `1 tarefa criada no projeto ${singleDraft.projectName}`
                    : '1 tarefa criada'
              setSavedMessage(message)
            },
          })
          setPreview([])
          setDirectoryPreview([])
          setTimeBlockPreview([])
          setPreviewSource(null)
        } else {
          setPreview(tasks.map((task) => ({
            id: previewIdRef.current++,
            draft: captureTaskToEditorDraft(task, currentCategories, currentProjects),
            error: '',
          })))
          setDirectoryPreview(directories.map((directory) => ({ ...directory, error: '' })))
          setTimeBlockPreview(buildCaptureTimeBlockItems(timeBlocks, () => previewIdRef.current++))
          setPreviewSource(requestText)
        }
      }
      setError((current) => current && !tasks.length && !directories.length && !timeBlocks.length ? current : '')
    } catch (requestError) {
      if (requestError.name !== 'AbortError') {
        setError(requestError.message)
        setCanRetryOrganize(true)
      }
    } finally {
      if (organizeControllerRef.current === controller) {
        organizeControllerRef.current = null
        organizingRef.current = false
        setLoading(false)
      }
    }
  }, [])

  const cancelOrganize = useCallback(() => {
    organizeControllerRef.current?.abort()
    organizeControllerRef.current = null
    organizingRef.current = false
    setLoading(false)
  }, [])

  const confirm = useCallback(async () => {
    if (savingRef.current || (!preview.length && !directoryPreview.length && !timeBlockPreview.length)) return
    savingRef.current = true
    setSaving(true)
    setError('')
    try {
      const currentProjects = projectsRef.current
      const tasks = preview.map(({ draft }) => editorDraftToCaptureTask(draft, currentProjects))
      const timeBlocks = timeBlockPreview.map((block) => {
        const startMinute = timeStringToMinutes(block.start_time)
        const endMinute = block.end_time === '24:00' ? 1440 : timeStringToMinutes(block.end_time)
        return {
          title: block.title.trim() || null,
          task_title: block.task_title.trim() || null,
          task_id: block.task_id ?? null,
          block_date: block.block_date || null,
          start_time: block.start_time || null,
          end_time: block.end_time || null,
          start_minute: startMinute,
          end_minute: endMinute,
          notes: block.notes.trim() || null,
        }
      })
      const result = await api('/api/v1/capture/confirm', {
        method: 'POST',
        body: JSON.stringify({ tasks, directories: directoryPreview, time_blocks: timeBlocks }),
      })
      const taskResults = result.tasks || preview.map((_, index) => ({ index, saved: true, error: null }))
      const directoryResults = result.directories || directoryPreview.map((_, index) => ({ index, saved: true, error: null }))
      const timeBlockResults = result.time_blocks || timeBlockPreview.map((_, index) => ({ index, saved: true, error: null }))
      const savedTaskCount = taskResults.filter((item) => item.saved).length
      const savedBlockCount = timeBlockResults.filter((item) => item.saved).length
      const failedTaskCount = taskResults.length - savedTaskCount
      const failedDirectoryCount = directoryResults.filter((item) => !item.saved).length
      const failedBlockCount = timeBlockResults.length - savedBlockCount
      const remainingTasks = preview
        .map((item, index) => ({ ...item, error: taskResults.find((resultItem) => resultItem.index === index)?.error || '' }))
        .filter((_, index) => !taskResults.find((resultItem) => resultItem.index === index)?.saved)
      const remainingDirectories = directoryPreview
        .map((item, index) => ({ ...item, error: directoryResults.find((resultItem) => resultItem.index === index)?.error || '' }))
        .filter((_, index) => !directoryResults.find((resultItem) => resultItem.index === index)?.saved)
      const remainingTimeBlocks = timeBlockPreview
        .map((item, index) => ({ ...item, error: timeBlockResults.find((resultItem) => resultItem.index === index)?.error || '' }))
        .filter((_, index) => !timeBlockResults.find((resultItem) => resultItem.index === index)?.saved)
      setPreview(remainingTasks)
      setDirectoryPreview(remainingDirectories)
      setTimeBlockPreview(remainingTimeBlocks)
      if (!remainingTasks.length && !remainingDirectories.length && !remainingTimeBlocks.length) {
        if (previewSource !== null && textRef.current === previewSource) {
          setTextState('')
          textRef.current = ''
        }
        setPreviewSource(null)
      }
      const savedCount = result.saved ?? (savedTaskCount + savedBlockCount)
      const messageParts = []
      if (savedTaskCount) messageParts.push(`${savedTaskCount} ${savedTaskCount === 1 ? 'tarefa' : 'tarefas'}`)
      if (savedBlockCount) messageParts.push(`${savedBlockCount} ${savedBlockCount === 1 ? 'bloco' : 'blocos'}`)
      let message = messageParts.length
        ? `${messageParts.join(' e ')} ${savedCount === 1 ? 'criado' : 'criados'}`
        : 'Sugestões de tópico processadas'
      const projectNames = [...new Set(tasks.map((task) => task.project_name).filter(Boolean))]
      const dueDates = [...new Set(tasks.filter((task) => !task.is_project && task.due_at).map((task) => task.due_at.slice(0, 10)))]
      if (savedTaskCount && !savedBlockCount && projectNames.length === 1) {
        message = `${savedTaskCount} ${savedTaskCount === 1 ? 'tarefa criada' : 'tarefas criadas'} no projeto ${projectNames[0]}`
      } else if (savedTaskCount && !savedBlockCount && dueDates.length === 1) {
        const dueLabel = format(new Date(`${dueDates[0]}T12:00:00`), 'EEE, d MMM', { locale: ptBR })
          .replace(/\./g, '')
          .toLocaleLowerCase('pt-BR')
        message = `${savedTaskCount} ${savedTaskCount === 1 ? 'tarefa criada' : 'tarefas criadas'} para ${dueLabel}`
      } else if (savedTaskCount && !savedBlockCount && tasks.length && tasks.every((task) => task.is_project || !task.due_at)) {
        message = `${savedTaskCount} ${savedTaskCount === 1 ? 'tarefa criada' : 'tarefas criadas'} sem prazo`
      }
      if (failedTaskCount || failedDirectoryCount || failedBlockCount) {
        const failures = failedTaskCount + failedDirectoryCount + failedBlockCount
        setSavedMessage(savedCount ? `${message}; ${failures} ${failures === 1 ? 'item permaneceu' : 'itens permaneceram'} para tentar novamente` : '')
        setError(savedCount
          ? 'Alguns itens não foram salvos. Veja o erro em cada linha e tente novamente.'
          : 'Nenhum item foi salvo. Veja os erros em cada linha e tente novamente.')
      } else {
        setSavedMessage(message)
        setError('')
      }
      try {
        await onSavedRef.current?.()
      } catch (refreshError) {
        setError(`Os itens salvos foram criados, mas não foi possível atualizar as listas: ${refreshError.message}`)
      }
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }, [directoryPreview, preview, previewSource, timeBlockPreview])

  const updatePreview = useCallback((id, draft) => {
    setPreview((current) => current.map((item) => item.id === id ? { ...item, draft, error: '' } : item))
  }, [])

  const removePreviewTask = useCallback((id) => {
    setPreview((current) => current.filter((item) => item.id !== id))
  }, [])

  const updateDirectoryPreview = useCallback((index, patch) => {
    setDirectoryPreview((current) => current.map((item, currentIndex) => (
      currentIndex === index ? { ...item, ...patch, error: '' } : item
    )))
  }, [])

  const removeDirectoryPreview = useCallback((index) => {
    setDirectoryPreview((current) => current.filter((_, currentIndex) => currentIndex !== index))
  }, [])

  const updateTimeBlockPreview = useCallback((id, patch) => {
    setTimeBlockPreview((current) => current.map((item) => (
      item.id === id ? { ...item, ...patch, error: '' } : item
    )))
  }, [])

  const removeTimeBlockPreview = useCallback((id) => {
    setTimeBlockPreview((current) => current.filter((item) => item.id !== id))
  }, [])

  const discardPreview = useCallback(() => {
    setPreview([])
    setDirectoryPreview([])
    setTimeBlockPreview([])
    setPreviewSource(null)
    setError('')
    setSavedMessage('')
  }, [])

  return {
    text,
    setText,
    preview,
    directoryPreview,
    timeBlockPreview,
    error,
    savedMessage,
    loading,
    saving,
    previewSource,
    canRetryOrganize,
    organize,
    cancelOrganize,
    confirm,
    updatePreview,
    removePreviewTask,
    updateDirectoryPreview,
    removeDirectoryPreview,
    updateTimeBlockPreview,
    removeTimeBlockPreview,
    discardPreview,
    registerOpenNewTask,
  }
}
