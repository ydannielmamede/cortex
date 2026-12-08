import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { api } from '../../services/api.js'
import { buildDocumentTitle, computeLiveRemainingSeconds } from './pomodoro.js'
import { playPomodoroChime, sendPomodoroBrowserNotification } from './pomodoroAudio.js'

const PomodoroContext = createContext(null)

export function PomodoroProvider({ authenticated, tasks = [], onTasksChanged, children }) {
  const [state, setState] = useState(null)
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [panelOpen, setPanelOpen] = useState(false)
  const [selectedTaskId, setSelectedTaskId] = useState('')
  const [nowMs, setNowMs] = useState(() => Date.now())

  const serverOffsetRef = useRef(0)
  const alertedSessionIdRef = useRef(null)
  const autoAdvancedSessionIdRef = useRef(null)
  const stateRef = useRef(null)
  stateRef.current = state

  const applyServerState = useCallback((nextState) => {
    const clientNow = Date.now()
    const serverNowMs = nextState?.server_now ? Date.parse(nextState.server_now) : Number.NaN
    if (Number.isFinite(serverNowMs)) {
      serverOffsetRef.current = serverNowMs - clientNow
    }
    setNowMs(clientNow)
    setState(nextState)
    if (nextState?.active_session?.task_id) {
      setSelectedTaskId(String(nextState.active_session.task_id))
    }
  }, [])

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
      setPanelOpen(false)
      setError('')
      document.title = 'Cortex'
      return
    }
    void refresh()
  }, [authenticated, refresh])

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
      if (durationMinutes != null) body.duration_minutes = Number(durationMinutes)
      if (notes) body.notes = notes

      const nextState = await api('/api/v1/pomodoro/start', {
        method: 'POST',
        body: JSON.stringify(body),
      })
      alertedSessionIdRef.current = null
      autoAdvancedSessionIdRef.current = null
      applyServerState(nextState)
      if (body.task_id && moveTaskToInProgress) {
        void onTasksChanged?.()
      }
      return nextState
    } catch (requestError) {
      setError(requestError.message || 'Não foi possível iniciar o Pomodoro.')
      throw requestError
    } finally {
      setBusy(false)
    }
  }, [applyServerState, onTasksChanged])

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
    try {
      const payload = { complete_task: Boolean(completeTask) }
      if (notes != null) payload.notes = notes
      const nextState = await api('/api/v1/pomodoro/complete', {
        method: 'POST',
        body: JSON.stringify(payload),
      })
      applyServerState(nextState)
      if (completeTask) {
        void onTasksChanged?.()
      }
      return nextState
    } catch (requestError) {
      setError(requestError.message || 'Não foi possível concluir o ciclo.')
      throw requestError
    } finally {
      setBusy(false)
    }
  }, [applyServerState, onTasksChanged])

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

  const saveSettings = useCallback(async (patch) => {
    setBusy(true)
    setError('')
    try {
      await api('/api/v1/pomodoro/settings', {
        method: 'PUT',
        body: JSON.stringify(patch),
      })
      await refresh()
    } catch (requestError) {
      setError(requestError.message || 'Não foi possível salvar as configurações.')
      throw requestError
    } finally {
      setBusy(false)
    }
  }, [refresh])

  // Dispara alerta sonoro, notificação do navegador e avanço automático (se configurado) quando o timer chega a zero.
  useEffect(() => {
    if (!activeSession || !isOvertime) return
    if (alertedSessionIdRef.current !== activeSession.id) {
      alertedSessionIdRef.current = activeSession.id
      if (state?.settings?.sound_enabled) {
        playPomodoroChime(activeSession.phase)
      }
      sendPomodoroBrowserNotification(activeSession.phase, activeSession.task_title || '')
    }

    const shouldAutoAdvance =
      (activeSession.phase === 'focus' && state?.settings?.auto_start_breaks)
      || (activeSession.phase !== 'focus' && state?.settings?.auto_start_focus)

    if (shouldAutoAdvance && !busy && autoAdvancedSessionIdRef.current !== activeSession.id) {
      autoAdvancedSessionIdRef.current = activeSession.id
      const previousTaskId = activeSession.task_id
      void (async () => {
        try {
          const afterComplete = await complete({ completeTask: false })
          const nextPhase = afterComplete?.suggested_next_phase || 'focus'
          await start({
            phase: nextPhase,
            taskId: nextPhase === 'focus' ? previousTaskId : null,
            moveTaskToInProgress: nextPhase === 'focus',
          })
        } catch {
          // O erro já é exposto via state `error`.
        }
      })()
    }
  }, [activeSession, isOvertime, state?.settings, busy, complete, start])

  const startFocusForTask = useCallback(async (taskId) => {
    if (taskId != null) {
      setSelectedTaskId(String(taskId))
    }
    setPanelOpen(true)
    const current = stateRef.current
    if (current?.active_session) {
      return current
    }
    try {
      return await start({
        phase: 'focus',
        taskId: taskId != null ? Number(taskId) : null,
        moveTaskToInProgress: true,
      })
    } catch {
      return null
    }
  }, [start])

  const value = useMemo(() => ({
    state,
    tasks,
    loading,
    busy,
    error,
    clearError: () => setError(''),
    panelOpen,
    openPanel: () => setPanelOpen(true),
    closePanel: () => setPanelOpen(false),
    activeSession,
    liveRemainingSeconds,
    isOvertime,
    selectedTaskId,
    setSelectedTaskId,
    start,
    pause,
    resume,
    complete,
    cancel,
    saveSettings,
    refresh,
    startFocusForTask,
  }), [
    state,
    tasks,
    loading,
    busy,
    error,
    panelOpen,
    activeSession,
    liveRemainingSeconds,
    isOvertime,
    selectedTaskId,
    start,
    pause,
    resume,
    complete,
    cancel,
    saveSettings,
    refresh,
    startFocusForTask,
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
