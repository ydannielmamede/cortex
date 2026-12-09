import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { api } from '../../services/api.js'
import { localDateToday } from '../../utils/dates.js'
import {
  buildDocumentTitle,
  computeLiveRemainingSeconds,
  getSessionTargetLabel,
  isSameFocusTarget,
} from './pomodoro.js'
import { playPomodoroChime, sendPomodoroBrowserNotification } from './pomodoroAudio.js'

const PomodoroContext = createContext(null)

function extractSessionTarget(session) {
  if (!session) return null
  if (session.time_block_id != null) {
    return {
      targetKind: 'time_block',
      timeBlockId: Number(session.time_block_id),
      taskId: session.task_id != null ? Number(session.task_id) : null,
      projectId: session.project_id != null ? Number(session.project_id) : null,
      plannedCycles: session.planned_cycles || session.time_block?.planned_cycles || null,
      completedCycles: session.time_block?.completed_cycles ?? 0,
      label: getSessionTargetLabel(session),
    }
  }
  if (session.task_id != null) {
    return {
      targetKind: 'task',
      taskId: Number(session.task_id),
      projectId: session.project_id != null ? Number(session.project_id) : null,
      timeBlockId: null,
      label: getSessionTargetLabel(session),
    }
  }
  if (session.project_id != null) {
    return {
      targetKind: 'project',
      projectId: Number(session.project_id),
      taskId: null,
      timeBlockId: null,
      label: getSessionTargetLabel(session),
    }
  }
  return {
    targetKind: 'free',
    taskId: null,
    projectId: null,
    timeBlockId: null,
    label: '',
  }
}

export function PomodoroProvider({
  authenticated,
  tasks = [],
  projects = [],
  onTasksChanged,
  children,
}) {
  const [state, setState] = useState(null)
  const [todayBlocks, setTodayBlocks] = useState([])
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [panelOpen, setPanelOpen] = useState(false)
  const [selectedPhase, setSelectedPhase] = useState('focus')
  const [targetKind, setTargetKind] = useState('task')
  const [selectedTaskId, setSelectedTaskId] = useState('')
  const [selectedProjectId, setSelectedProjectId] = useState('')
  const [selectedTimeBlockId, setSelectedTimeBlockId] = useState('')
  const [pendingSwitchTarget, setPendingSwitchTarget] = useState(null)
  const [nowMs, setNowMs] = useState(() => Date.now())

  const serverOffsetRef = useRef(0)
  const alertedSessionIdRef = useRef(null)
  const autoAdvancedSessionIdRef = useRef(null)
  const lastFocusTargetRef = useRef(null)
  const stateRef = useRef(null)
  stateRef.current = state

  const syncSelectionFromSession = useCallback((session) => {
    if (!session) return
    if (session.time_block_id != null) {
      setTargetKind('time_block')
      setSelectedTimeBlockId(String(session.time_block_id))
      if (session.task_id != null) setSelectedTaskId(String(session.task_id))
      if (session.project_id != null) setSelectedProjectId(String(session.project_id))
      return
    }
    if (session.task_id != null) {
      setTargetKind('task')
      setSelectedTaskId(String(session.task_id))
      return
    }
    if (session.project_id != null) {
      setTargetKind('project')
      setSelectedProjectId(String(session.project_id))
    }
  }, [])

  const applyServerState = useCallback((nextState) => {
    const prevState = stateRef.current
    const clientNow = Date.now()
    const serverNowMs = nextState?.server_now ? Date.parse(nextState.server_now) : Number.NaN
    if (Number.isFinite(serverNowMs)) {
      serverOffsetRef.current = serverNowMs - clientNow
    }
    setNowMs(clientNow)
    setState(nextState)
    if (nextState?.active_session) {
      syncSelectionFromSession(nextState.active_session)
      if (nextState.active_session.phase === 'focus') {
        lastFocusTargetRef.current = extractSessionTarget(nextState.active_session)
      }
    } else {
      setPendingSwitchTarget(null)
      if (!prevState || prevState.active_session) {
        setSelectedPhase(nextState?.suggested_next_phase || 'focus')
      }
    }
  }, [syncSelectionFromSession])

  const refreshTodayBlocks = useCallback(async () => {
    if (!authenticated) return []
    try {
      const today = localDateToday()
      const data = await api(`/api/v1/time-blocks?date=${encodeURIComponent(today)}`)
      const list = Array.isArray(data) ? data : []
      setTodayBlocks(list)
      return list
    } catch {
      return []
    }
  }, [authenticated])

  const refresh = useCallback(async () => {
    if (!authenticated) return null
    setLoading((current) => (stateRef.current ? current : true))
    try {
      const data = await api('/api/v1/pomodoro/state')
      applyServerState(data)
      setError('')
      return data
    } catch (requestError) {
      setError(requestError.message || 'Não foi possível carregar o Pomodoro.')
      return null
    } finally {
      setLoading(false)
    }
  }, [authenticated, applyServerState])

  useEffect(() => {
    if (!authenticated) {
      setState(null)
      setTodayBlocks([])
      setPanelOpen(false)
      setSelectedPhase('focus')
      setPendingSwitchTarget(null)
      setError('')
      document.title = 'Cortex'
      return
    }
    void refresh()
    void refreshTodayBlocks()
  }, [authenticated, refresh, refreshTodayBlocks])

  useEffect(() => {
    if (!authenticated || !panelOpen) return
    void refreshTodayBlocks()
  }, [authenticated, panelOpen, refreshTodayBlocks])

  useEffect(() => {
    if (!authenticated) return undefined
    function handleVisibility() {
      if (document.visibilityState === 'visible') {
        void refresh()
      }
    }
    document.addEventListener('visibilitychange', handleVisibility)
    return () => document.removeEventListener('visibilitychange', handleVisibility)
  }, [authenticated, refresh])

  const activeSession = state?.active_session || null
  const isRunning = activeSession?.status === 'running'

  useEffect(() => {
    if (!isRunning) return undefined
    const interval = window.setInterval(() => {
      setNowMs(Date.now())
    }, 1000)
    return () => window.clearInterval(interval)
  }, [isRunning])

  const liveRemainingSeconds = useMemo(
    () => computeLiveRemainingSeconds(activeSession, nowMs, serverOffsetRef.current),
    [activeSession, nowMs],
  )

  const isOvertime = Boolean(isRunning && liveRemainingSeconds <= 0)

  useEffect(() => {
    if (!authenticated) return undefined
    document.title = buildDocumentTitle(activeSession, liveRemainingSeconds)
    return undefined
  }, [authenticated, activeSession, liveRemainingSeconds])

  const start = useCallback(async ({
    phase = null,
    taskId = null,
    projectId = null,
    timeBlockId = null,
    durationMinutes = null,
    moveTaskToInProgress = true,
    notes = null,
  } = {}) => {
    setBusy(true)
    setError('')
    try {
      const body = {
        move_task_to_in_progress: moveTaskToInProgress,
      }
      if (phase) body.phase = phase
      if (taskId != null && taskId !== '') body.task_id = Number(taskId)
      if (projectId != null && projectId !== '') body.project_id = Number(projectId)
      if (timeBlockId != null && timeBlockId !== '') body.time_block_id = Number(timeBlockId)
      if (durationMinutes != null) body.duration_minutes = Number(durationMinutes)
      if (notes) body.notes = notes

      const nextState = await api('/api/v1/pomodoro/start', {
        method: 'POST',
        body: JSON.stringify(body),
      })
      alertedSessionIdRef.current = null
      autoAdvancedSessionIdRef.current = null
      setPendingSwitchTarget(null)
      applyServerState(nextState)
      if (body.task_id && moveTaskToInProgress) {
        void onTasksChanged?.()
      }
      if (body.time_block_id) {
        void refreshTodayBlocks()
      }
      return nextState
    } catch (requestError) {
      setError(requestError.message || 'Não foi possível iniciar o Pomodoro.')
      throw requestError
    } finally {
      setBusy(false)
    }
  }, [applyServerState, onTasksChanged, refreshTodayBlocks])

  const pause = useCallback(async () => {
    setBusy(true)
    setError('')
    try {
      const nextState = await api('/api/v1/pomodoro/pause', { method: 'POST' })
      applyServerState(nextState)
      return nextState
    } catch (requestError) {
      setError(requestError.message || 'Não foi possível pausar o Pomodoro.')
      throw requestError
    } finally {
      setBusy(false)
    }
  }, [applyServerState])

  const resume = useCallback(async () => {
    setBusy(true)
    setError('')
    try {
      const nextState = await api('/api/v1/pomodoro/resume', { method: 'POST' })
      applyServerState(nextState)
      return nextState
    } catch (requestError) {
      setError(requestError.message || 'Não foi possível retomar o Pomodoro.')
      throw requestError
    } finally {
      setBusy(false)
    }
  }, [applyServerState])

  const complete = useCallback(async ({ completeTask = false, notes = null } = {}) => {
    setBusy(true)
    setError('')
    const previousSession = stateRef.current?.active_session || null
    if (previousSession?.phase === 'focus') {
      lastFocusTargetRef.current = extractSessionTarget(previousSession)
    }
    try {
      const payload = { complete_task: Boolean(completeTask) }
      if (notes != null) payload.notes = notes
      const nextState = await api('/api/v1/pomodoro/complete', {
        method: 'POST',
        body: JSON.stringify(payload),
      })
      applyServerState(nextState)
      if (completeTask || previousSession?.phase === 'focus') {
        void onTasksChanged?.()
        void refreshTodayBlocks()
      }
      return nextState
    } catch (requestError) {
      setError(requestError.message || 'Não foi possível concluir o ciclo.')
      throw requestError
    } finally {
      setBusy(false)
    }
  }, [applyServerState, onTasksChanged, refreshTodayBlocks])

  const cancel = useCallback(async () => {
    setBusy(true)
    setError('')
    try {
      const nextState = await api('/api/v1/pomodoro/cancel', { method: 'POST' })
      applyServerState(nextState)
      return nextState
    } catch (requestError) {
      setError(requestError.message || 'Não foi possível cancelar a sessão.')
      throw requestError
    } finally {
      setBusy(false)
    }
  }, [applyServerState])

  const deleteSession = useCallback(async (sessionId) => {
    setBusy(true)
    setError('')
    try {
      const nextState = await api(`/api/v1/pomodoro/sessions/${sessionId}`, { method: 'DELETE' })
      applyServerState(nextState)
      void onTasksChanged?.()
      void refreshTodayBlocks()
      return nextState
    } catch (requestError) {
      setError(requestError.message || 'Não foi possível apagar a sessão do Pomodoro.')
      throw requestError
    } finally {
      setBusy(false)
    }
  }, [applyServerState, onTasksChanged, refreshTodayBlocks])

  const saveSettings = useCallback(async (patch) => {
    setBusy(true)
    setError('')
    try {
      await api('/api/v1/pomodoro/settings', {
        method: 'PUT',
        body: JSON.stringify(patch),
      })
      await Promise.all([refresh(), refreshTodayBlocks()])
    } catch (requestError) {
      setError(requestError.message || 'Não foi possível salvar as configurações.')
      throw requestError
    } finally {
      setBusy(false)
    }
  }, [refresh, refreshTodayBlocks])

  // Dispara alerta sonoro, notificação do navegador e avanço automático (se configurado) quando o timer chega a zero.
  useEffect(() => {
    if (!activeSession || !isOvertime) return
    if (alertedSessionIdRef.current !== activeSession.id) {
      alertedSessionIdRef.current = activeSession.id
      if (state?.settings?.sound_enabled) {
        playPomodoroChime(activeSession.phase)
      }
      sendPomodoroBrowserNotification(activeSession.phase, getSessionTargetLabel(activeSession))
    }

    const shouldAutoAdvance =
      (activeSession.phase === 'focus' && state?.settings?.auto_start_breaks)
      || (activeSession.phase !== 'focus' && state?.settings?.auto_start_focus)

    if (shouldAutoAdvance && !busy && autoAdvancedSessionIdRef.current !== activeSession.id) {
      autoAdvancedSessionIdRef.current = activeSession.id
      const savedTarget = activeSession.phase === 'focus'
        ? extractSessionTarget(activeSession)
        : lastFocusTargetRef.current

      void (async () => {
        try {
          const afterComplete = await complete({ completeTask: false })
          const nextPhase = afterComplete?.suggested_next_phase || 'focus'

          // Se o bloco de tempo acabou de cumprir todos os ciclos planejados, não inicia mais um ciclo além da meta.
          if (savedTarget?.timeBlockId && nextPhase === 'focus') {
            const latestRecent = afterComplete?.recent_sessions?.find(
              (item) => Number(item.time_block_id) === Number(savedTarget.timeBlockId),
            )
            const completedForBlock = latestRecent?.time_block?.completed_cycles ?? 0
            const plannedForBlock = latestRecent?.planned_cycles || savedTarget.plannedCycles || 0
            if (plannedForBlock > 0 && completedForBlock >= plannedForBlock) {
              return
            }
          }

          if (nextPhase === 'focus') {
            await start({
              phase: 'focus',
              taskId: savedTarget?.timeBlockId ? null : savedTarget?.taskId || null,
              projectId: savedTarget?.timeBlockId || savedTarget?.taskId ? null : savedTarget?.projectId || null,
              timeBlockId: savedTarget?.timeBlockId || null,
              moveTaskToInProgress: Boolean(savedTarget?.taskId || savedTarget?.timeBlockId),
            })
          } else {
            await start({
              phase: nextPhase,
              timeBlockId: savedTarget?.timeBlockId || null,
              moveTaskToInProgress: false,
            })
          }
        } catch {
          // O erro já é exposto via state `error`.
        }
      })()
    }
  }, [activeSession, isOvertime, state?.settings, busy, complete, start])

  const prepareFocusTarget = useCallback((target) => {
    if (target.timeBlockId != null) {
      setTargetKind('time_block')
      setSelectedTimeBlockId(String(target.timeBlockId))
    } else if (target.taskId != null) {
      setTargetKind('task')
      setSelectedTaskId(String(target.taskId))
    } else if (target.projectId != null) {
      setTargetKind('project')
      setSelectedProjectId(String(target.projectId))
    }
    setSelectedPhase('focus')
  }, [])

  const startOrPromptForTarget = useCallback(async (target) => {
    const current = stateRef.current?.active_session || null
    setPanelOpen(true)

    if (current) {
      if (isSameFocusTarget(current, target)) {
        setPendingSwitchTarget(null)
        return stateRef.current
      }
      setPendingSwitchTarget(target)
      return stateRef.current
    }

    prepareFocusTarget(target)
    return stateRef.current
  }, [prepareFocusTarget])

  const startFocusForTask = useCallback(async (taskId, title = '') => {
    if (taskId == null) return null
    const matchedTask = tasks.find((item) => Number(item.id) === Number(taskId))
    return startOrPromptForTarget({
      kind: 'task',
      taskId: Number(taskId),
      label: title || matchedTask?.title || 'Tarefa selecionada',
    })
  }, [startOrPromptForTarget, tasks])

  const startFocusForProject = useCallback(async (projectId, title = '') => {
    if (projectId == null) return null
    const matchedProject = projects.find((item) => Number(item.id) === Number(projectId))
    return startOrPromptForTarget({
      kind: 'project',
      projectId: Number(projectId),
      label: title || matchedProject?.title || 'Projeto selecionado',
    })
  }, [projects, startOrPromptForTarget])

  const startFocusForTimeBlock = useCallback(async (blockOrId) => {
    if (blockOrId == null) return null
    const blockId = typeof blockOrId === 'object' ? Number(blockOrId.id) : Number(blockOrId)
    const label = typeof blockOrId === 'object'
      ? (blockOrId.display_title || blockOrId.title || 'Bloco de tempo')
      : (todayBlocks.find((item) => Number(item.id) === blockId)?.display_title || 'Bloco de tempo')
    return startOrPromptForTarget({
      kind: 'time_block',
      timeBlockId: blockId,
      label,
    })
  }, [startOrPromptForTarget, todayBlocks])

  const switchFocusToPendingTarget = useCallback(async () => {
    if (!pendingSwitchTarget) return null
    const target = pendingSwitchTarget
    setPendingSwitchTarget(null)
    try {
      const nextState = await cancel()
      prepareFocusTarget(target)
      return nextState
    } catch {
      return null
    }
  }, [cancel, pendingSwitchTarget, prepareFocusTarget])

  const value = useMemo(() => ({
    state,
    tasks,
    projects,
    todayBlocks,
    loading,
    busy,
    error,
    clearError: () => setError(''),
    panelOpen,
    openPanel: () => setPanelOpen(true),
    closePanel: () => {
      setPendingSwitchTarget(null)
      setPanelOpen(false)
    },
    activeSession,
    liveRemainingSeconds,
    isOvertime,
    selectedPhase,
    setSelectedPhase,
    targetKind,
    setTargetKind,
    selectedTaskId,
    setSelectedTaskId,
    selectedProjectId,
    setSelectedProjectId,
    selectedTimeBlockId,
    setSelectedTimeBlockId,
    pendingSwitchTarget,
    clearPendingSwitchTarget: () => setPendingSwitchTarget(null),
    switchFocusToPendingTarget,
    start,
    pause,
    resume,
    complete,
    cancel,
    deleteSession,
    saveSettings,
    refresh,
    refreshTodayBlocks,
    startFocusForTask,
    startFocusForProject,
    startFocusForTimeBlock,
  }), [
    state,
    tasks,
    projects,
    todayBlocks,
    loading,
    busy,
    error,
    panelOpen,
    activeSession,
    liveRemainingSeconds,
    isOvertime,
    selectedPhase,
    targetKind,
    selectedTaskId,
    selectedProjectId,
    selectedTimeBlockId,
    pendingSwitchTarget,
    switchFocusToPendingTarget,
    start,
    pause,
    resume,
    complete,
    cancel,
    deleteSession,
    saveSettings,
    refresh,
    refreshTodayBlocks,
    startFocusForTask,
    startFocusForProject,
    startFocusForTimeBlock,
  ])

  return <PomodoroContext.Provider value={value}>{children}</PomodoroContext.Provider>
}

export function usePomodoro() {
  const ctx = useContext(PomodoroContext)
  if (!ctx) {
    throw new Error('usePomodoro precisa ser usado dentro de PomodoroProvider')
  }
  return ctx
}

export function useOptionalPomodoro() {
  return useContext(PomodoroContext)
}
