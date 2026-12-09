import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeftRight,
  Bell,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock3,
  Coffee,
  Pause,
  Play,
  SlidersHorizontal,
  Timer,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog.jsx'
import { Dialog } from '../../components/ui/Dialog.jsx'
import { IconText } from '../../components/ui/IconText.jsx'
import { localDateToday } from '../../utils/dates.js'
import { formatDurationLabel, minutesToTimeString } from '../timeblocks/timeBlocks.js'
import {
  POMODORO_PHASES,
  POMODORO_PRESETS,
  POMODORO_TARGET_KINDS,
  computeProgressPercent,
  computeTimeBlockPomodoroPlan,
  formatCountdown,
  formatCycleCount,
  formatFocusedMinutes,
  getPhaseDurationMinutes,
  getPhaseMeta,
  getSessionTargetLabel,
  selectFocusableProjects,
  selectFocusableTasks,
} from './pomodoro.js'
import {
  getBrowserNotificationPermission,
  playPomodoroChime,
  requestBrowserNotificationPermission,
} from './pomodoroAudio.js'
import { usePomodoro } from './PomodoroProvider.jsx'

const RING_RADIUS = 88
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS

function formatSessionTime(iso) {
  if (!iso) return ''
  const parsed = new Date(iso)
  if (Number.isNaN(parsed.getTime())) return ''
  return parsed.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
}

function isInteractiveElement(element) {
  if (!element) return false
  const tag = element.tagName
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON' || tag === 'A') {
    return true
  }
  return Boolean(element.isContentEditable)
}

export function PomodoroDialog() {
  const {
    state,
    tasks,
    projects,
    todayBlocks,
    loading,
    busy,
    error,
    panelOpen,
    closePanel,
    activeSession,
    liveRemainingSeconds,
    isOvertime,
    targetKind,
    setTargetKind,
    selectedTaskId,
    setSelectedTaskId,
    selectedProjectId,
    setSelectedProjectId,
    selectedTimeBlockId,
    setSelectedTimeBlockId,
    pendingSwitchTarget,
    clearPendingSwitchTarget,
    switchFocusToPendingTarget,
    start,
    pause,
    resume,
    complete,
    cancel,
    deleteSession,
    saveSettings,
  } = usePomodoro()

  const settings = state?.settings
  const today = state?.today
  const suggestedNextPhase = state?.suggested_next_phase || 'focus'

  const [selectedPhase, setSelectedPhase] = useState(suggestedNextPhase)
  const [moveToInProgress, setMoveToInProgress] = useState(true)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false)
  const [sessionToDelete, setSessionToDelete] = useState(null)
  const [settingsSavedMsg, setSettingsSavedMsg] = useState('')
  const [liveAnnouncement, setLiveAnnouncement] = useState('')
  const [notificationPermission, setNotificationPermission] = useState(() => getBrowserNotificationPermission())

  const dialogBodyRef = useRef(null)
  const previousAnnouncementKeyRef = useRef(null)

  const [draftSettings, setDraftSettings] = useState({
    focus_minutes: 25,
    short_break_minutes: 5,
    long_break_minutes: 15,
    cycles_before_long_break: 4,
    daily_goal_cycles: '',
    auto_start_breaks: false,
    auto_start_focus: false,
    sound_enabled: true,
  })

  useEffect(() => {
    if (!activeSession) {
      setSelectedPhase(suggestedNextPhase)
      setConfirmDiscardOpen(false)
    }
  }, [activeSession, suggestedNextPhase])

  useEffect(() => {
    if (!settings) return
    setDraftSettings({
      focus_minutes: settings.focus_minutes,
      short_break_minutes: settings.short_break_minutes,
      long_break_minutes: settings.long_break_minutes,
      cycles_before_long_break: settings.cycles_before_long_break,
      daily_goal_cycles: settings.daily_goal_cycles != null ? String(settings.daily_goal_cycles) : '',
      auto_start_breaks: settings.auto_start_breaks,
      auto_start_focus: settings.auto_start_focus,
      sound_enabled: settings.sound_enabled,
    })
  }, [settings])

  useEffect(() => {
    if (panelOpen) {
      setNotificationPermission(getBrowserNotificationPermission())
      setSettingsSavedMsg('')
      setSettingsOpen(false)
      setConfirmDiscardOpen(false)
    }
  }, [panelOpen])

  // Anuncia para leitores de tela apenas em mudanças reais de fase/estado (nunca a cada segundo).
  useEffect(() => {
    const announcementKey = activeSession
      ? `${activeSession.id}:${activeSession.phase}:${activeSession.status}:${isOvertime ? 'overtime' : 'active'}`
      : 'idle'

    if (previousAnnouncementKeyRef.current === null) {
      previousAnnouncementKeyRef.current = announcementKey
      return
    }
    if (previousAnnouncementKeyRef.current === announcementKey) return
    previousAnnouncementKeyRef.current = announcementKey

    if (!activeSession) {
      setLiveAnnouncement('Sessão encerrada.')
      return
    }
    const phaseLabel = getPhaseMeta(activeSession.phase).label
    if (isOvertime) {
      setLiveAnnouncement(`${phaseLabel}: tempo esgotado.`)
    } else if (activeSession.status === 'paused') {
      setLiveAnnouncement(`${phaseLabel} pausado.`)
    } else {
      setLiveAnnouncement(`${phaseLabel} iniciado.`)
    }
  }, [activeSession, isOvertime])

  // Atalho de teclado Espaço no computador para pausar/retomar quando o diálogo está aberto.
  useEffect(() => {
    if (!panelOpen || !activeSession || confirmDiscardOpen) return undefined
    function handleSpaceToggle(event) {
      if (event.code !== 'Space' || event.ctrlKey || event.metaKey || event.altKey || event.repeat) return
      if (isInteractiveElement(document.activeElement)) return
      event.preventDefault()
      if (busy) return
      if (activeSession.status === 'running') {
        void pause()
      } else {
        void resume()
      }
    }
    window.addEventListener('keydown', handleSpaceToggle)
    return () => window.removeEventListener('keydown', handleSpaceToggle)
  }, [panelOpen, activeSession, confirmDiscardOpen, busy, pause, resume])

  const todayIso = localDateToday()
  const focusableTasks = useMemo(
    () => selectFocusableTasks(tasks, todayIso),
    [tasks, todayIso],
  )
  const focusableProjects = useMemo(
    () => selectFocusableProjects(projects),
    [projects],
  )
  const projectByTaskId = useMemo(() => {
    const map = new Map()
    for (const project of projects) {
      for (const task of project.tasks || []) map.set(task.id, project)
      for (const directory of project.directories || []) {
        for (const task of directory.tasks || []) map.set(task.id, project)
      }
    }
    return map
  }, [projects])

  const selectedTask = useMemo(
    () => focusableTasks.find((item) => String(item.id) === String(selectedTaskId)) || null,
    [focusableTasks, selectedTaskId],
  )
  const selectedProject = useMemo(
    () => focusableProjects.find((item) => String(item.id) === String(selectedProjectId)) || null,
    [focusableProjects, selectedProjectId],
  )
  const selectedTimeBlock = useMemo(
    () => todayBlocks.find((item) => String(item.id) === String(selectedTimeBlockId)) || null,
    [todayBlocks, selectedTimeBlockId],
  )

  const selectedBlockPlan = useMemo(() => {
    if (!selectedTimeBlock) return null
    return computeTimeBlockPomodoroPlan(selectedTimeBlock.duration_minutes, settings)
  }, [selectedTimeBlock, settings])

  const displayPhase = activeSession ? activeSession.phase : selectedPhase
  const displayPhaseMeta = getPhaseMeta(displayPhase)
  const isBreakPhase = displayPhase !== 'focus'
  const previewFocusMinutes = !activeSession && displayPhase === 'focus' && targetKind === 'time_block' && selectedBlockPlan
    ? selectedBlockPlan.focusMinutes
    : getPhaseDurationMinutes(settings, displayPhase)
  const plannedSeconds = activeSession
    ? activeSession.planned_seconds
    : previewFocusMinutes * 60
  const displayedSeconds = activeSession ? liveRemainingSeconds : plannedSeconds
  const progressPercent = activeSession
    ? computeProgressPercent(plannedSeconds, displayedSeconds)
    : 0
  const ringOffset = RING_CIRCUMFERENCE * (1 - progressPercent / 100)

  const activeBlockCycles = activeSession?.planned_cycles || activeSession?.time_block?.planned_cycles || null
  const activeBlockCurrent = activeSession?.block_cycle_number
    || (activeSession?.time_block ? Math.min(activeBlockCycles || 1, (activeSession.time_block.completed_cycles || 0) + (activeSession.phase === 'focus' ? 1 : 0)) : null)

  const totalCyclesInSet = activeBlockCycles
    || today?.cycles_before_long_break
    || settings?.cycles_before_long_break
    || 4
  const filledCycles = activeBlockCycles
    ? (activeSession?.time_block?.completed_cycles || 0)
    : (today?.cycle_in_set || 0)
  const completedTodaySessions = useMemo(
    () => (state?.recent_sessions || []).filter((item) => item.status === 'completed'),
    [state?.recent_sessions],
  )

  const dailyGoalCycles = settings?.daily_goal_cycles ?? today?.daily_goal_cycles ?? null
  const completedFocusToday = today?.completed_focus_cycles || 0
  const dailyGoalPercent = dailyGoalCycles
    ? Math.min(100, Math.round((completedFocusToday / dailyGoalCycles) * 100))
    : 0
  const dailyGoalReached = Boolean(dailyGoalCycles && completedFocusToday >= dailyGoalCycles)

  const canCompleteLinkedTask = Boolean(
    activeSession
    && activeSession.phase === 'focus'
    && activeSession.task
    && activeSession.task.status !== 'Concluído',
  )

  const activeTargetLabel = getSessionTargetLabel(activeSession)
  const previewTargetLabel = useMemo(() => {
    if (displayPhase !== 'focus') return 'Descanso'
    if (targetKind === 'task') return selectedTask?.title || 'Escolha uma tarefa'
    if (targetKind === 'project') return selectedProject?.title || 'Escolha um projeto'
    if (targetKind === 'time_block') return selectedTimeBlock?.display_title || 'Escolha um bloco'
    return 'Foco livre'
  }, [displayPhase, targetKind, selectedTask, selectedProject, selectedTimeBlock])

  // Espaço abaixo do tempo: mostra o nome da tarefa/alvo (ou estado objetivo se pausado/tempo esgotado),
  // sem repetir a fase ("Foco" / "Em foco").
  const clockSubline = useMemo(() => {
    if (!activeSession) return previewTargetLabel
    if (isOvertime) return 'Tempo esgotado!'
    if (activeSession.status === 'paused') {
      return activeTargetLabel ? `Pausado · ${activeTargetLabel}` : 'Pausado'
    }
    if (activeTargetLabel) return activeTargetLabel
    return activeSession.phase === 'focus' ? 'Foco livre' : 'Respire um pouco'
  }, [activeSession, isOvertime, activeTargetLabel, previewTargetLabel])

  const secondaryContext = useMemo(() => {
    if (!activeSession) return ''
    if (activeSession.time_block) {
      return `${minutesToTimeString(activeSession.time_block.start_minute)}–${minutesToTimeString(activeSession.time_block.end_minute)}`
    }
    if (activeSession.target_kind === 'project') return 'Projeto'
    const origin = activeSession.project_title || activeSession.task?.project_title || activeSession.task?.category_name || ''
    return origin && origin !== activeTargetLabel ? origin : ''
  }, [activeSession, activeTargetLabel])

  const startDisabled = busy || (
    selectedPhase === 'focus' && (
      (targetKind === 'task' && !selectedTaskId)
      || (targetKind === 'project' && !selectedProjectId)
      || (targetKind === 'time_block' && !selectedTimeBlockId)
    )
  )

  async function handleStart() {
    try {
      const request = {
        phase: selectedPhase,
        moveTaskToInProgress: selectedPhase === 'focus' ? moveToInProgress : false,
      }
      if (selectedPhase === 'focus') {
        if (targetKind === 'task' && selectedTaskId) {
          request.taskId = Number(selectedTaskId)
        } else if (targetKind === 'project' && selectedProjectId) {
          request.projectId = Number(selectedProjectId)
        } else if (targetKind === 'time_block' && selectedTimeBlockId) {
          request.timeBlockId = Number(selectedTimeBlockId)
        }
      } else if (targetKind === 'time_block' && selectedTimeBlockId) {
        request.timeBlockId = Number(selectedTimeBlockId)
      }
      await start(request)
    } catch {
      // Erro exibido no alerta do diálogo.
    }
  }

  async function handleConfirmDiscard() {
    try {
      await cancel()
      setConfirmDiscardOpen(false)
    } catch {
      setConfirmDiscardOpen(false)
    }
  }

  async function handleSaveSettings(event) {
    event.preventDefault()
    setSettingsSavedMsg('')
    const parsedGoal = draftSettings.daily_goal_cycles === ''
      ? null
      : Number(draftSettings.daily_goal_cycles)
    try {
      await saveSettings({
        focus_minutes: Number(draftSettings.focus_minutes),
        short_break_minutes: Number(draftSettings.short_break_minutes),
        long_break_minutes: Number(draftSettings.long_break_minutes),
        cycles_before_long_break: Number(draftSettings.cycles_before_long_break),
        daily_goal_cycles: parsedGoal,
        auto_start_breaks: Boolean(draftSettings.auto_start_breaks),
        auto_start_focus: Boolean(draftSettings.auto_start_focus),
        sound_enabled: Boolean(draftSettings.sound_enabled),
      })
      setSettingsSavedMsg('Configurações salvas.')
    } catch {
      // Erro exibido no alerta do diálogo.
    }
  }

  async function handleEnableNotifications() {
    const result = await requestBrowserNotificationPermission()
    setNotificationPermission(result)
  }

  const ringTone = isOvertime
    ? 'is-overtime'
    : isBreakPhase
      ? 'is-break'
      : 'is-focus'

  const phaseThemeClass = isBreakPhase ? 'phase-break' : 'phase-focus'

  const cycleDotsAriaLabel = activeBlockCycles
    ? `Ciclo ${Math.min(activeBlockCycles, activeBlockCurrent || 1)} de ${activeBlockCycles} do bloco`
    : `Ciclo ${Math.max(1, activeSession?.cycle_index || state?.next_cycle_index || 1)} de ${totalCyclesInSet} antes da pausa longa`

  return <>
    <Dialog
      open={panelOpen}
      onClose={closePanel}
      initialFocusRef={activeSession ? dialogBodyRef : undefined}
      title={<IconText icon={Timer}> Pomodoro</IconText>}
      subtitle={today
        ? `${formatCycleCount(today.completed_focus_cycles)} hoje · ${formatFocusedMinutes(today.focused_minutes)}`
        : 'Ciclos de foco e pausa'}
      className="pomodoro-dialog"
    >
      <div
        ref={dialogBodyRef}
        tabIndex={-1}
        className={`pomodoro-body ${phaseThemeClass}`}
      >
        <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
          {liveAnnouncement}
        </div>

        {error && <p className="pomodoro-error" role="alert">{error}</p>}

        {dailyGoalCycles && <div className={`pomodoro-daily-goal${dailyGoalReached ? ' is-reached' : ''}`}>
          <div className="pomodoro-daily-goal-row">
            <span>Meta: {completedFocusToday}/{dailyGoalCycles} {dailyGoalCycles === 1 ? 'ciclo' : 'ciclos'}</span>
            {dailyGoalReached && <strong>Atingida!</strong>}
          </div>
          <div
            className="pomodoro-daily-goal-track"
            role="progressbar"
            aria-label="Progresso da meta diária de ciclos"
            aria-valuemin={0}
            aria-valuemax={dailyGoalCycles}
            aria-valuenow={Math.min(completedFocusToday, dailyGoalCycles)}
          >
            <span className="pomodoro-daily-goal-fill" style={{ width: `${dailyGoalPercent}%` }} />
          </div>
        </div>}

        {pendingSwitchTarget && activeSession && <div className="pomodoro-switch-banner" role="alert">
          <div className="pomodoro-switch-banner-text">
            <ArrowLeftRight className="ui-icon" aria-hidden="true" />
            <span>
              Você já está focando em <strong>{activeTargetLabel || 'sessão atual'}</strong>. Deseja trocar para <strong>{pendingSwitchTarget.label}</strong>?
            </span>
          </div>
          <div className="pomodoro-switch-banner-actions">
            <button
              type="button"
              className="pomodoro-btn-primary pomodoro-btn-sm"
              disabled={busy}
              onClick={() => void switchFocusToPendingTarget()}
            >
              Trocar agora
            </button>
            <button
              type="button"
              className="pomodoro-btn-ghost pomodoro-btn-sm"
              disabled={busy}
              onClick={clearPendingSwitchTarget}
            >
              Manter atual
            </button>
          </div>
        </div>}

        {loading && !state
          ? <div className="pomodoro-loading" role="status">Carregando Pomodoro...</div>
          : <>
            <div className="pomodoro-main-grid">
              <div className="pomodoro-primary-col">
                {!activeSession && <div className="pomodoro-phase-tabs" role="group" aria-label="Escolher fase do Pomodoro">
                  {POMODORO_PHASES.map((phase) => {
                    const phaseIsBreak = phase.value !== 'focus'
                    return <button
                      key={phase.value}
                      type="button"
                      className={`pomodoro-phase-tab${phaseIsBreak ? ' is-break-tab' : ' is-focus-tab'}${selectedPhase === phase.value ? ' active' : ''}`}
                      aria-pressed={selectedPhase === phase.value}
                      disabled={busy}
                      onClick={() => setSelectedPhase(phase.value)}
                    >
                      <span>{phase.label}</span>
                      <small>{getPhaseDurationMinutes(settings, phase.value)} min</small>
                    </button>
                  })}
                </div>}

                <section className={`pomodoro-clock-card ${ringTone}`} aria-label="Cronômetro Pomodoro">
                  <div className="pomodoro-ring-wrap">
                    <svg className="pomodoro-ring" viewBox="0 0 200 200" aria-hidden="true">
                      <circle className="pomodoro-ring-track" cx="100" cy="100" r={RING_RADIUS} />
                      <circle
                        className="pomodoro-ring-progress"
                        cx="100"
                        cy="100"
                        r={RING_RADIUS}
                        strokeDasharray={RING_CIRCUMFERENCE}
                        strokeDashoffset={ringOffset}
                      />
                    </svg>
                    <div className="pomodoro-clock-center">
                      <span className="pomodoro-clock-phase">{displayPhaseMeta.label}</span>
                      <strong className="pomodoro-clock-time" aria-live="off">
                        {formatCountdown(displayedSeconds)}
                      </strong>
                      <span className="pomodoro-clock-target" title={clockSubline}>
                        {clockSubline}
                      </span>
                    </div>
                  </div>

                  <div className="pomodoro-clock-footer">
                    <div className="pomodoro-cycle-dots" role="img" aria-label={cycleDotsAriaLabel}>
                      {Array.from({ length: Math.min(totalCyclesInSet, 12) }, (_, index) => {
                        const cycleNumber = index + 1
                        const currentRef = activeBlockCycles ? activeBlockCurrent : activeSession?.cycle_index
                        const isActiveFocus = activeSession?.phase === 'focus' && currentRef === cycleNumber
                        const isDone = activeBlockCycles
                          ? cycleNumber <= filledCycles
                          : activeSession?.phase === 'focus'
                            ? cycleNumber < activeSession.cycle_index
                            : cycleNumber <= filledCycles
                        return <span
                          key={cycleNumber}
                          className={`pomodoro-cycle-dot${isDone ? ' is-done' : ''}${isActiveFocus ? ' is-current' : ''}`}
                          title={`Ciclo ${cycleNumber} de ${totalCyclesInSet}`}
                        />
                      })}
                    </div>
                    {secondaryContext && <span className="pomodoro-clock-context">{secondaryContext}</span>}
                  </div>
                </section>

                <div className="pomodoro-controls-wrap">
                  <div className="pomodoro-controls">
                    {!activeSession
                      ? <button
                        type="button"
                        className="pomodoro-btn-primary"
                        disabled={startDisabled}
                        onClick={() => void handleStart()}
                      >
                        <Play className="ui-icon" aria-hidden="true" />
                        {selectedPhase === 'focus'
                          ? 'Iniciar foco'
                          : `Iniciar ${displayPhaseMeta.label.toLowerCase()}`}
                      </button>
                      : <>
                        {activeSession.status === 'running'
                          ? <button
                            type="button"
                            className={isOvertime ? 'pomodoro-btn-secondary' : 'pomodoro-btn-primary'}
                            disabled={busy}
                            onClick={() => void pause()}
                          >
                            <Pause className="ui-icon" aria-hidden="true" /> Pausar
                          </button>
                          : <button
                            type="button"
                            className="pomodoro-btn-primary"
                            disabled={busy}
                            onClick={() => void resume()}
                          >
                            <Play className="ui-icon" aria-hidden="true" /> Retomar
                          </button>}

                        <button
                          type="button"
                          className={isOvertime ? 'pomodoro-btn-primary' : 'pomodoro-btn-secondary'}
                          title="Encerra agora e conta este ciclo no histórico"
                          aria-label="Terminar agora e contar este ciclo"
                          disabled={busy}
                          onClick={() => void complete({ completeTask: false })}
                        >
                          <Check className="ui-icon" aria-hidden="true" /> Terminar agora
                        </button>

                        {canCompleteLinkedTask && <button
                          type="button"
                          className="pomodoro-btn-success"
                          title="Conta este ciclo e marca a tarefa como concluída"
                          disabled={busy}
                          onClick={() => void complete({ completeTask: true })}
                        >
                          <CheckCircle2 className="ui-icon" aria-hidden="true" /> Terminar + tarefa
                        </button>}

                        <button
                          type="button"
                          className="pomodoro-btn-discard"
                          title="Descarta a sessão sem contar no histórico"
                          aria-label="Descartar ciclo sem contabilizar"
                          disabled={busy}
                          onClick={() => setConfirmDiscardOpen(true)}
                        >
                          <Trash2 className="ui-icon" aria-hidden="true" /> Descartar
                        </button>
                      </>}
                  </div>
                  {activeSession && <p className="pomodoro-shortcut-hint">
                    <kbd>Espaço</kbd> para pausar ou retomar · <strong>Terminar agora</strong> conta o ciclo · <strong>Descartar</strong> não conta
                  </p>}
                </div>
              </div>

              <div className="pomodoro-secondary-col">
                {!activeSession && selectedPhase === 'focus' && <div className="pomodoro-task-picker">
                  <div className="pomodoro-target-tabs" role="group" aria-label="Vincular foco a">
                    {POMODORO_TARGET_KINDS.map((option) => <button
                      key={option.value}
                      type="button"
                      className={`pomodoro-target-tab${targetKind === option.value ? ' active' : ''}`}
                      aria-pressed={targetKind === option.value}
                      disabled={busy}
                      onClick={() => setTargetKind(option.value)}
                    >
                      {option.label}
                    </button>)}
                  </div>

                  {targetKind === 'task' && <>
                    <label htmlFor="pomodoro-task-select">Escolher tarefa</label>
                    <select
                      id="pomodoro-task-select"
                      value={selectedTaskId}
                      disabled={busy}
                      onChange={(event) => setSelectedTaskId(event.target.value)}
                    >
                      <option value="">Selecione uma tarefa…</option>
                      {focusableTasks.map((item) => {
                        const taskProject = projectByTaskId.get(item.id)
                        const originSuffix = taskProject
                          ? ` · ${taskProject.title}`
                          : item.category?.name
                            ? ` · ${item.category.name}`
                            : ''
                        const cyclesSuffix = item.focused_cycles > 0 ? ` (${formatCycleCount(item.focused_cycles)})` : ''
                        return <option key={item.id} value={String(item.id)}>
                          {item.status === 'Em andamento' ? '▶ ' : ''}{item.title}{originSuffix}{cyclesSuffix}
                        </option>
                      })}
                    </select>
                    {selectedTask && selectedTask.status === 'A fazer' && <label className="pomodoro-checkbox-row">
                      <input
                        type="checkbox"
                        checked={moveToInProgress}
                        onChange={(event) => setMoveToInProgress(event.target.checked)}
                      />
                      <span>Mover tarefa para &ldquo;Em andamento&rdquo; ao iniciar</span>
                    </label>}
                    {selectedTask && selectedTask.focused_cycles > 0 && <p className="pomodoro-target-hint">
                      Já recebeu {formatCycleCount(selectedTask.focused_cycles)} ({formatFocusedMinutes(selectedTask.focused_minutes)})
                      {selectedTask.estimated_minutes > 0 ? ` · estimado: ${formatFocusedMinutes(selectedTask.estimated_minutes)}` : ''}.
                    </p>}
                  </>}

                  {targetKind === 'project' && <>
                    <label htmlFor="pomodoro-project-select">Escolher projeto</label>
                    <select
                      id="pomodoro-project-select"
                      value={selectedProjectId}
                      disabled={busy}
                      onChange={(event) => setSelectedProjectId(event.target.value)}
                    >
                      <option value="">Selecione um projeto…</option>
                      {focusableProjects.map((project) => <option key={project.id} value={String(project.id)}>
                        {project.title}{project.focused_minutes_last_7_days > 0 ? ` · ${formatFocusedMinutes(project.focused_minutes_last_7_days)} na semana` : ''}
                      </option>)}
                    </select>
                    {selectedProject && <p className="pomodoro-target-hint">
                      O tempo será somado ao projeto <strong>{selectedProject.title}</strong> no Resumo.
                    </p>}
                  </>}

                  {targetKind === 'time_block' && <>
                    <label htmlFor="pomodoro-block-select">Escolher bloco de tempo de hoje</label>
                    {todayBlocks.length === 0
                      ? <p className="pomodoro-target-hint">
                        Nenhum bloco planejado para hoje. Crie um bloco na Agenda do dia (Quadro → Dia) para dividi-lo em ciclos.
                      </p>
                      : <>
                        <select
                          id="pomodoro-block-select"
                          value={selectedTimeBlockId}
                          disabled={busy}
                          onChange={(event) => setSelectedTimeBlockId(event.target.value)}
                        >
                          <option value="">Selecione um bloco de hoje…</option>
                          {todayBlocks.map((block) => {
                            const plan = computeTimeBlockPomodoroPlan(block.duration_minutes, settings)
                            const totalPlanned = block.planned_pomodoro_cycles || plan.plannedCycles
                            const doneCycles = block.completed_pomodoro_cycles || 0
                            return <option key={block.id} value={String(block.id)}>
                              {minutesToTimeString(block.start_minute)}–{minutesToTimeString(block.end_minute)} · {block.display_title} ({doneCycles}/{totalPlanned} {totalPlanned === 1 ? 'ciclo' : 'ciclos'})
                            </option>
                          })}
                        </select>
                        {selectedTimeBlock && selectedBlockPlan && <div className="pomodoro-block-plan-card">
                          <div className="pomodoro-block-plan-head">
                            <Clock3 className="ui-icon" aria-hidden="true" />
                            <strong>
                              {minutesToTimeString(selectedTimeBlock.start_minute)}–{minutesToTimeString(selectedTimeBlock.end_minute)} ({formatDurationLabel(selectedTimeBlock.duration_minutes)})
                            </strong>
                            <span className="pomodoro-block-plan-pill">
                              {formatCycleCount(selectedBlockPlan.plannedCycles)} de {selectedBlockPlan.focusMinutes} min
                            </span>
                          </div>
                          <p className="pomodoro-target-hint">
                            Progresso: <strong>{selectedTimeBlock.completed_pomodoro_cycles || 0} de {selectedBlockPlan.plannedCycles}</strong> concluídos
                            {selectedTimeBlock.task ? ` · vinculado a "${selectedTimeBlock.task.title}"` : ''}.
                          </p>
                        </div>}
                      </>}
                  </>}

                  {targetKind === 'free' && <p className="pomodoro-target-hint">
                    Sessão livre sem vínculo — ainda conta no total diário e semanal de foco.
                  </p>}
                </div>}

                <section className="pomodoro-section pomodoro-history-section">
                  <div className="pomodoro-section-header">
                    <h3>Sessões de hoje</h3>
                  </div>
                  {completedTodaySessions.length === 0
                    ? <p className="pomodoro-empty">Nenhum ciclo ainda. Comece o primeiro.</p>
                    : <ul className={`pomodoro-history-list${completedTodaySessions.length > 6 ? ' has-scroll' : ''}`}>
                      {completedTodaySessions.map((item) => {
                        const itemMeta = getPhaseMeta(item.phase)
                        const minutes = Math.max(1, Math.round((item.elapsed_seconds || 0) / 60))
                        const itemTitle = getSessionTargetLabel(item) || (item.phase === 'focus' ? 'Foco livre' : itemMeta.label)
                        const sessionTime = formatSessionTime(item.completed_at || item.started_at)
                        const isBreakItem = item.phase !== 'focus'
                        const metaParts = [`${minutes} min`]
                        if (isBreakItem) {
                          metaParts.push(itemMeta.label)
                        } else if (item.target_kind === 'time_block' && item.planned_cycles && item.block_cycle_number) {
                          metaParts.push(`Ciclo ${item.block_cycle_number}/${item.planned_cycles}`)
                        } else if (item.project_title && item.project_title !== itemTitle) {
                          metaParts.push(item.project_title)
                        } else if (item.target_kind === 'project') {
                          metaParts.push('Projeto')
                        }
                        return <li key={item.id} className={`pomodoro-history-item${isBreakItem ? ' is-break' : ''}`}>
                          <span className={`pomodoro-history-icon${isBreakItem ? ' is-break' : ''}`} aria-hidden="true">
                            {isBreakItem
                              ? <Coffee className="ui-icon" />
                              : <Timer className="ui-icon" />}
                          </span>
                          <div className="pomodoro-history-main">
                            <strong>{itemTitle}</strong>
                            <small>{metaParts.join(' · ')}</small>
                          </div>
                          <time className="pomodoro-history-time">{sessionTime}</time>
                          <button
                            type="button"
                            className="pomodoro-history-delete-btn"
                            title={`Apagar "${itemTitle}"`}
                            aria-label={`Apagar sessão ${itemTitle}`}
                            disabled={busy}
                            onClick={() => setSessionToDelete({ id: item.id, title: itemTitle, minutes })}
                          >
                            <X className="ui-icon" aria-hidden="true" />
                          </button>
                        </li>
                      })}
                    </ul>}
                </section>
              </div>
            </div>

            <section className="pomodoro-section pomodoro-settings-section">
              <button
                type="button"
                className="pomodoro-settings-toggle"
                aria-expanded={settingsOpen}
                onClick={() => setSettingsOpen((open) => !open)}
              >
                <IconText icon={SlidersHorizontal}> Configurações de tempo e alertas</IconText>
                <ChevronDown className={`ui-icon pomodoro-settings-arrow${settingsOpen ? ' is-open' : ''}`} aria-hidden="true" />
              </button>

              {settingsOpen && <form className="pomodoro-settings-form" onSubmit={handleSaveSettings}>
                <div className="pomodoro-presets" role="group" aria-label="Perfis prontos de Pomodoro">
                  {POMODORO_PRESETS.map((preset) => <button
                    key={preset.id}
                    type="button"
                    className="pomodoro-preset-chip"
                    onClick={() => setDraftSettings((current) => ({
                      ...current,
                      focus_minutes: preset.focus_minutes,
                      short_break_minutes: preset.short_break_minutes,
                      long_break_minutes: preset.long_break_minutes,
                      cycles_before_long_break: preset.cycles_before_long_break,
                    }))}
                  >
                    {preset.label}
                  </button>)}
                </div>

                <div className="pomodoro-settings-grid">
                  <label>
                    <span>Foco (min)</span>
                    <input
                      type="number"
                      min="1"
                      max="180"
                      required
                      value={draftSettings.focus_minutes}
                      onChange={(event) => setDraftSettings((c) => ({ ...c, focus_minutes: event.target.value }))}
                    />
                  </label>
                  <label>
                    <span>Pausa curta (min)</span>
                    <input
                      type="number"
                      min="1"
                      max="60"
                      required
                      value={draftSettings.short_break_minutes}
                      onChange={(event) => setDraftSettings((c) => ({ ...c, short_break_minutes: event.target.value }))}
                    />
                  </label>
                  <label>
                    <span>Pausa longa (min)</span>
                    <input
                      type="number"
                      min="1"
                      max="90"
                      required
                      value={draftSettings.long_break_minutes}
                      onChange={(event) => setDraftSettings((c) => ({ ...c, long_break_minutes: event.target.value }))}
                    />
                  </label>
                  <label>
                    <span>Ciclos p/ pausa longa</span>
                    <input
                      type="number"
                      min="1"
                      max="12"
                      required
                      value={draftSettings.cycles_before_long_break}
                      onChange={(event) => setDraftSettings((c) => ({ ...c, cycles_before_long_break: event.target.value }))}
                    />
                  </label>
                  <label className="pomodoro-settings-goal-field">
                    <span>Meta diária de ciclos (opcional)</span>
                    <input
                      type="number"
                      min="1"
                      max="24"
                      placeholder="Ex.: 6 (vazio = sem meta)"
                      value={draftSettings.daily_goal_cycles}
                      onChange={(event) => setDraftSettings((c) => ({ ...c, daily_goal_cycles: event.target.value }))}
                    />
                  </label>
                </div>

                <div className="pomodoro-toggles">
                  <label className="pomodoro-checkbox-row">
                    <input
                      type="checkbox"
                      checked={draftSettings.sound_enabled}
                      onChange={(event) => setDraftSettings((c) => ({ ...c, sound_enabled: event.target.checked }))}
                    />
                    <span>
                      {draftSettings.sound_enabled
                        ? <Volume2 className="ui-icon" aria-hidden="true" />
                        : <VolumeX className="ui-icon" aria-hidden="true" />}{' '}
                      Tocar aviso sonoro ao finalizar ciclo
                    </span>
                  </label>
                  <label className="pomodoro-checkbox-row">
                    <input
                      type="checkbox"
                      checked={draftSettings.auto_start_breaks}
                      onChange={(event) => setDraftSettings((c) => ({ ...c, auto_start_breaks: event.target.checked }))}
                    />
                    <span>Iniciar pausa automaticamente ao concluir foco</span>
                  </label>
                  <label className="pomodoro-checkbox-row">
                    <input
                      type="checkbox"
                      checked={draftSettings.auto_start_focus}
                      onChange={(event) => setDraftSettings((c) => ({ ...c, auto_start_focus: event.target.checked }))}
                    />
                    <span>Iniciar próximo foco automaticamente após pausa</span>
                  </label>
                </div>

                <div className="pomodoro-settings-footer">
                  <div className="pomodoro-alert-actions">
                    <button
                      type="button"
                      className="pomodoro-btn-ghost"
                      onClick={() => playPomodoroChime('focus')}
                    >
                      <Volume2 className="ui-icon" aria-hidden="true" /> Testar som
                    </button>
                    {notificationPermission !== 'unsupported' && <button
                      type="button"
                      className="pomodoro-btn-ghost"
                      disabled={notificationPermission === 'granted' || notificationPermission === 'denied'}
                      onClick={() => void handleEnableNotifications()}
                    >
                      <Bell className="ui-icon" aria-hidden="true" />
                      {notificationPermission === 'granted'
                        ? 'Notificações ativas'
                        : notificationPermission === 'denied'
                          ? 'Notificações bloqueadas'
                          : 'Ativar notificações'}
                    </button>}
                  </div>
                  <button type="submit" className="pomodoro-btn-primary" disabled={busy}>
                    Salvar
                  </button>
                </div>
                {settingsSavedMsg && <p className="pomodoro-saved-msg" role="status">{settingsSavedMsg}</p>}
              </form>}
            </section>
          </>}
      </div>
    </Dialog>

    <ConfirmDialog
      open={confirmDiscardOpen}
      title="Descartar ciclo atual?"
      message="O tempo decorrido nesta sessão não será contabilizado no histórico nem no Resumo."
      confirmLabel="Descartar"
      cancelLabel="Voltar"
      danger
      busy={busy}
      onCancel={() => setConfirmDiscardOpen(false)}
      onConfirm={() => void handleConfirmDiscard()}
    />

    <ConfirmDialog
      open={Boolean(sessionToDelete)}
      title="Apagar sessão do Pomodoro?"
      message={sessionToDelete
        ? `Tem certeza que deseja apagar "${sessionToDelete.title}" (${sessionToDelete.minutes} min) do histórico e das métricas? Essa ação não pode ser desfeita.`
        : ''}
      confirmLabel="Apagar"
      cancelLabel="Cancelar"
      danger
      busy={busy}
      onCancel={() => setSessionToDelete(null)}
      onConfirm={async () => {
        if (!sessionToDelete) return
        try {
          await deleteSession(sessionToDelete.id)
          setSessionToDelete(null)
        } catch {
          // Erro já exibido no banner do PomodoroDialog.
        }
      }}
    />
  </>
}
