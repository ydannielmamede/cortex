import { useEffect, useMemo, useState } from 'react'
import {
  Bell,
  Check,
  CheckCircle2,
  ChevronDown,
  Coffee,
  Pause,
  Play,
  SlidersHorizontal,
  Square,
  Timer,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { Dialog } from '../../components/ui/Dialog.jsx'
import { IconText } from '../../components/ui/IconText.jsx'
import { localDateToday } from '../../utils/dates.js'
import {
  POMODORO_PHASES,
  POMODORO_PRESETS,
  computeProgressPercent,
  formatCountdown,
  formatFocusedMinutes,
  getPhaseDurationMinutes,
  getPhaseMeta,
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

export function PomodoroDialog() {
  const {
    state,
    tasks,
    loading,
    busy,
    error,
    panelOpen,
    closePanel,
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
  } = usePomodoro()

  const settings = state?.settings
  const today = state?.today
  const suggestedNextPhase = state?.suggested_next_phase || 'focus'

  const [selectedPhase, setSelectedPhase] = useState(suggestedNextPhase)
  const [moveToInProgress, setMoveToInProgress] = useState(true)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [settingsSavedMsg, setSettingsSavedMsg] = useState('')
  const [notificationPermission, setNotificationPermission] = useState(() => getBrowserNotificationPermission())

  const [draftSettings, setDraftSettings] = useState({
    focus_minutes: 25,
    short_break_minutes: 5,
    long_break_minutes: 15,
    cycles_before_long_break: 4,
    auto_start_breaks: false,
    auto_start_focus: false,
    sound_enabled: true,
  })

  useEffect(() => {
    if (!activeSession) {
      setSelectedPhase(suggestedNextPhase)
    }
  }, [activeSession, suggestedNextPhase])

  useEffect(() => {
    if (!settings) return
    setDraftSettings({
      focus_minutes: settings.focus_minutes,
      short_break_minutes: settings.short_break_minutes,
      long_break_minutes: settings.long_break_minutes,
      cycles_before_long_break: settings.cycles_before_long_break,
      auto_start_breaks: settings.auto_start_breaks,
      auto_start_focus: settings.auto_start_focus,
      sound_enabled: settings.sound_enabled,
    })
  }, [settings])

  useEffect(() => {
    if (panelOpen) {
      setNotificationPermission(getBrowserNotificationPermission())
      setSettingsSavedMsg('')
    }
  }, [panelOpen])

  const todayIso = localDateToday()
  const focusableTasks = useMemo(
    () => selectFocusableTasks(tasks, todayIso),
    [tasks, todayIso],
  )
  const selectedTask = useMemo(
    () => focusableTasks.find((item) => String(item.id) === String(selectedTaskId)) || null,
    [focusableTasks, selectedTaskId],
  )

  const displayPhase = activeSession ? activeSession.phase : selectedPhase
  const displayPhaseMeta = getPhaseMeta(displayPhase)
  const plannedSeconds = activeSession
    ? activeSession.planned_seconds
    : getPhaseDurationMinutes(settings, displayPhase) * 60
  const displayedSeconds = activeSession ? liveRemainingSeconds : plannedSeconds
  const progressPercent = activeSession
    ? computeProgressPercent(plannedSeconds, displayedSeconds)
    : 0
  const ringOffset = RING_CIRCUMFERENCE * (1 - progressPercent / 100)

  const totalCyclesInSet = today?.cycles_before_long_break || settings?.cycles_before_long_break || 4
  const filledCycles = today?.cycle_in_set || 0
  const recentSessions = state?.recent_sessions || []

  const canCompleteLinkedTask = Boolean(
    activeSession
    && activeSession.phase === 'focus'
    && activeSession.task
    && activeSession.task.status !== 'Concluído',
  )

  async function handleStart() {
    try {
      await start({
        phase: selectedPhase,
        taskId: selectedPhase === 'focus' && selectedTaskId ? Number(selectedTaskId) : null,
        moveTaskToInProgress: selectedPhase === 'focus' ? moveToInProgress : false,
      })
    } catch {
      // Erro exibido no alerta do diálogo.
    }
  }

  async function handleSaveSettings(event) {
    event.preventDefault()
    setSettingsSavedMsg('')
    try {
      await saveSettings({
        focus_minutes: Number(draftSettings.focus_minutes),
        short_break_minutes: Number(draftSettings.short_break_minutes),
        long_break_minutes: Number(draftSettings.long_break_minutes),
        cycles_before_long_break: Number(draftSettings.cycles_before_long_break),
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
    : displayPhase === 'focus'
      ? 'is-focus'
      : 'is-break'

  const statusText = !activeSession
    ? (displayPhase === suggestedNextPhase ? 'Próximo ciclo sugerido' : 'Pronto para iniciar')
    : isOvertime
      ? 'Tempo esgotado!'
      : activeSession.status === 'paused'
        ? 'Pausado'
        : displayPhase === 'focus'
          ? 'Em foco'
          : 'Em pausa'

  return <Dialog
    open={panelOpen}
    onClose={closePanel}
    title={<IconText icon={Timer}> Pomodoro</IconText>}
    subtitle={today
      ? `${today.completed_focus_cycles} ${today.completed_focus_cycles === 1 ? 'ciclo' : 'ciclos'} hoje · ${formatFocusedMinutes(today.focused_minutes)} focados`
      : 'Ciclos de foco e pausa'}
    className="pomodoro-dialog"
  >
    <div className="pomodoro-body">
      {error && <p className="pomodoro-error" role="alert">{error}</p>}

      {loading && !state
        ? <div className="pomodoro-loading" role="status">Carregando Pomodoro...</div>
        : <>
          {!activeSession && <div className="pomodoro-phase-tabs" role="group" aria-label="Escolher fase do Pomodoro">
            {POMODORO_PHASES.map((phase) => <button
              key={phase.value}
              type="button"
              className={`pomodoro-phase-tab${selectedPhase === phase.value ? ' active' : ''}`}
              aria-pressed={selectedPhase === phase.value}
              disabled={busy}
              onClick={() => setSelectedPhase(phase.value)}
            >
              <span>{phase.label}</span>
              <small>{getPhaseDurationMinutes(settings, phase.value)} min</small>
            </button>)}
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
                <span className="pomodoro-clock-status" role="status" aria-live="polite">
                  {statusText}
                </span>
              </div>
            </div>

            <div className="pomodoro-cycle-dots" aria-label={`Ciclo ${filledCycles} de ${totalCyclesInSet} antes da pausa longa`}>
              {Array.from({ length: totalCyclesInSet }, (_, index) => {
                const cycleNumber = index + 1
                const isActiveFocus = activeSession?.phase === 'focus' && activeSession.cycle_index === cycleNumber
                const isDone = activeSession?.phase === 'focus'
                  ? cycleNumber < activeSession.cycle_index
                  : cycleNumber <= filledCycles
                return <span
                  key={cycleNumber}
                  className={`pomodoro-cycle-dot${isDone ? ' is-done' : ''}${isActiveFocus ? ' is-current' : ''}`}
                  title={`Ciclo ${cycleNumber} de ${totalCyclesInSet}`}
                />
              })}
              <span className="pomodoro-cycle-caption">
                Ciclo {Math.max(1, activeSession?.cycle_index || state?.next_cycle_index || 1)}/{totalCyclesInSet}
              </span>
            </div>

            {activeSession?.task_title && <div className="pomodoro-linked-task">
              <span
                className="pomodoro-linked-dot"
                style={{
                  background: activeSession.task?.project_color
                    || activeSession.task?.category_color
                    || 'var(--accent)',
                }}
                aria-hidden="true"
              />
              <span className="pomodoro-linked-title">{activeSession.task_title}</span>
              {(activeSession.task?.project_title || activeSession.task?.category_name) && <small>
                {activeSession.task.project_title || activeSession.task.category_name}
              </small>}
            </div>}
          </section>

          {!activeSession && selectedPhase === 'focus' && <div className="pomodoro-task-picker">
            <label htmlFor="pomodoro-task-select">Tarefa para focar (opcional)</label>
            <select
              id="pomodoro-task-select"
              value={selectedTaskId}
              disabled={busy}
              onChange={(event) => setSelectedTaskId(event.target.value)}
            >
              <option value="">Foco livre (sem tarefa vinculada)</option>
              {focusableTasks.map((item) => <option key={item.id} value={String(item.id)}>
                {item.status === 'Em andamento' ? '▶ ' : ''}{item.title}
              </option>)}
            </select>
            {selectedTask && selectedTask.status === 'A fazer' && <label className="pomodoro-checkbox-row">
              <input
                type="checkbox"
                checked={moveToInProgress}
                onChange={(event) => setMoveToInProgress(event.target.checked)}
              />
              <span>Mover tarefa para &ldquo;Em andamento&rdquo; ao iniciar</span>
            </label>}
          </div>}

          <div className="pomodoro-controls">
            {!activeSession
              ? <button
                type="button"
                className="pomodoro-btn-primary"
                disabled={busy}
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
                  disabled={busy}
                  onClick={() => void complete({ completeTask: false })}
                >
                  <Check className="ui-icon" aria-hidden="true" /> Concluir ciclo
                </button>

                {canCompleteLinkedTask && <button
                  type="button"
                  className="pomodoro-btn-success"
                  disabled={busy}
                  onClick={() => void complete({ completeTask: true })}
                >
                  <CheckCircle2 className="ui-icon" aria-hidden="true" /> Concluir + tarefa
                </button>}

                <button
                  type="button"
                  className="pomodoro-btn-ghost"
                  disabled={busy}
                  onClick={() => void cancel()}
                >
                  <Square className="ui-icon" aria-hidden="true" /> Cancelar
                </button>
              </>}
          </div>

          <section className="pomodoro-section">
            <div className="pomodoro-section-header">
              <h3>Sessões de hoje</h3>
              <span className="pomodoro-today-badge">
                {today?.completed_focus_cycles || 0} foco · {today?.completed_breaks || 0} pausas
              </span>
            </div>
            {recentSessions.length === 0
              ? <p className="pomodoro-empty">Nenhum ciclo registrado hoje ainda.</p>
              : <ul className="pomodoro-history-list">
                {recentSessions.slice(0, 6).map((item) => {
                  const itemMeta = getPhaseMeta(item.phase)
                  const minutes = Math.max(1, Math.round((item.elapsed_seconds || 0) / 60))
                  return <li key={item.id} className={`pomodoro-history-item is-${item.status}`}>
                    <span className="pomodoro-history-icon" aria-hidden="true">
                      {item.phase === 'focus'
                        ? <Timer className="ui-icon" />
                        : <Coffee className="ui-icon" />}
                    </span>
                    <div className="pomodoro-history-main">
                      <strong>{item.task_title || itemMeta.label}</strong>
                      <small>
                        {itemMeta.label} · {item.status === 'cancelled' ? 'Cancelado' : `${minutes} min`}
                      </small>
                    </div>
                    <time className="pomodoro-history-time">{formatSessionTime(item.completed_at || item.started_at)}</time>
                  </li>
                })}
              </ul>}
          </section>

          <section className="pomodoro-section pomodoro-settings-section">
            <button
              type="button"
              className="pomodoro-settings-toggle"
              aria-expanded={settingsOpen}
              onClick={() => setSettingsOpen((open) => !open)}
            >
              <IconText icon={SlidersHorizontal}> Configurações de tempo e alertas</IconText>
              <ChevronDown className={`ui-icon disclosure-arrow${settingsOpen ? ' expanded' : ''}`} aria-hidden="true" />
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
}
