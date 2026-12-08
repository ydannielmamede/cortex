import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  pointerWithin,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from '@dnd-kit/core'
import { addDays, format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import {
  AlertTriangle,
  CalendarClock,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Minus,
  Plus,
  Timer,
  Trash2,
} from 'lucide-react'
import { PRIORITIES } from '../../components/TaskEditor/constants.js'
import { useTaskEditor } from '../../components/TaskEditor/TaskEditorProvider.jsx'
import { Dialog } from '../../components/ui/Dialog.jsx'
import { QuadrantBadge } from '../../components/ui/QuadrantBadge.jsx'
import { useIsMobileViewport } from '../../hooks/useIsMobileViewport.js'
import { useTaskActions } from '../../hooks/useTaskActions.js'
import { api } from '../../services/api.js'
import { localDateToday } from '../../utils/dates.js'
import { getEffectiveQuadrant } from '../board/eisenhower.js'
import { computeTimeBlockPomodoroPlan, formatCycleCount, formatFocusedMinutes } from '../pomodoro/pomodoro.js'
import { useOptionalPomodoro } from '../pomodoro/PomodoroProvider.jsx'
import {
  DEFAULT_BLOCK_MINUTES,
  DURATION_PRESETS,
  MIN_BLOCK_MINUTES,
  SLOT_STEP_MINUTES,
  TIMELINE_END_HOUR,
  TIMELINE_START_HOUR,
  TIMELINE_START_MINUTE,
  clampBlockRange,
  computeBlockLayout,
  computeDayBlockSummary,
  formatDurationLabel,
  getBlockAccentColor,
  getDefaultDurationForTask,
  getTimedRemindersForDate,
  minutesToTimeString,
  selectTimeBlockQueue,
  suggestNextStartMinute,
  timeStringToMinutes,
} from './timeBlocks.js'

const PIXELS_PER_MINUTE = 1.15
const HOUR_HEIGHT = 60 * PIXELS_PER_MINUTE
const SLOT_HEIGHT = SLOT_STEP_MINUTES * PIXELS_PER_MINUTE

function QueueTaskItem({ task, busy, onQuickSchedule }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `queue-task:${task.id}`,
    data: { kind: 'queue-task', task },
  })
  const priority = PRIORITIES.find((item) => item.value === task.priority)
  const effectiveQuadrant = getEffectiveQuadrant(task)
  const defaultDuration = getDefaultDurationForTask(task)

  return <div
    ref={setNodeRef}
    {...attributes}
    {...listeners}
    className={`tb-queue-item${isDragging ? ' is-dragging' : ''}`}
  >
    <div className="tb-queue-item-main">
      <div className="tb-queue-item-title">
        {priority && <span className="task-card-priority" style={{ '--priority-color': priority.color }} aria-hidden="true" />}
        <span>{task.title}</span>
      </div>
      <div className="tb-queue-item-meta">
        {effectiveQuadrant && <QuadrantBadge quadrant={effectiveQuadrant} />}
        <span>{formatDurationLabel(defaultDuration)}</span>
      </div>
    </div>
    <button
      type="button"
      className="tb-queue-add-btn"
      disabled={busy}
      aria-label={`Encaixar ${task.title} na agenda`}
      title="Encaixar no próximo horário livre"
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => {
        event.stopPropagation()
        onQuickSchedule(task)
      }}
    >
      <Plus className="ui-icon" aria-hidden="true" />
    </button>
  </div>
}

function TimelineSlot({ slotMinute, onClickSlot }) {
  const { setNodeRef, isOver } = useDroppable({
    id: `slot:${slotMinute}`,
    data: { slotMinute },
  })
  const isHourStart = slotMinute % 60 === 0
  return <button
    ref={setNodeRef}
    type="button"
    className={`tb-slot${isHourStart ? ' is-hour-start' : ''}${isOver ? ' is-over' : ''}`}
    style={{ height: `${SLOT_HEIGHT}px` }}
    aria-label={`Criar bloco às ${minutesToTimeString(slotMinute)}`}
    onClick={() => onClickSlot(slotMinute)}
  />
}

function TimelineBlockCard({
  item,
  timelineStartMinute,
  timelineEndMinute,
  busy,
  isFocused = false,
  onFocusBlock,
  onEdit,
  onToggleComplete,
  onAdjustDuration,
  onDelete,
}) {
  const { block, column, columnCount } = item
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `block:${block.id}`,
    data: { kind: 'block', block },
  })

  const visibleStart = Math.max(timelineStartMinute, block.start_minute)
  const visibleEnd = Math.min(timelineEndMinute, block.end_minute)
  const topPx = (visibleStart - timelineStartMinute) * PIXELS_PER_MINUTE
  const heightPx = Math.max(30, (visibleEnd - visibleStart) * PIXELS_PER_MINUTE)
  const isCompact = heightPx < 54
  const isCompleted = block.task?.status === 'Concluído'
  const accentColor = getBlockAccentColor(block)
  const widthPercent = 100 / columnCount
  const leftPercent = column * widthPercent

  return <article
    ref={setNodeRef}
    {...attributes}
    {...listeners}
    className={`tb-block${isCompact ? ' is-compact' : ''}${isCompleted ? ' is-completed' : ''}${block.has_conflict ? ' has-conflict' : ''}${isDragging ? ' is-dragging' : ''}`}
    style={{
      top: `${topPx + 1}px`,
      height: `${heightPx - 2}px`,
      left: `calc(${leftPercent}% + 2px)`,
      width: `calc(${widthPercent}% - 4px)`,
      '--block-accent': accentColor,
    }}
    onClick={(event) => {
      if (event.target.closest('button')) return
      onEdit(block)
    }}
  >
    <div className="tb-block-header">
      <div className="tb-block-title-wrap">
        {block.task && <button
          type="button"
          className={`today-task-complete tb-block-check${isCompleted ? ' completed' : ''}`}
          aria-label={`${isCompleted ? 'Reabrir' : 'Concluir'} ${block.display_title}`}
          aria-pressed={isCompleted}
          disabled={busy}
          onPointerDown={(event) => event.stopPropagation()}
          onClick={(event) => {
            event.stopPropagation()
            onToggleComplete(block)
          }}
        ><span><Check className="ui-icon" aria-hidden="true" /></span></button>}
        <strong className="tb-block-title">{block.display_title}</strong>
      </div>
      <div className="tb-block-actions" onPointerDown={(event) => event.stopPropagation()}>
        {onFocusBlock && <button
          type="button"
          className={`tb-block-focus-btn${isFocused ? ' is-active' : ''}`}
          aria-label={isFocused ? `Em foco no bloco ${block.display_title}` : `Focar no bloco ${block.display_title}`}
          title={isFocused ? 'Sessão Pomodoro ativa neste bloco' : `Iniciar Pomodoro (${block.planned_pomodoro_cycles || 1} ${(block.planned_pomodoro_cycles || 1) === 1 ? 'ciclo' : 'ciclos'})`}
          disabled={busy}
          onClick={(event) => {
            event.stopPropagation()
            onFocusBlock(block)
          }}
        >
          <Timer className="ui-icon" aria-hidden="true" />
          <span>{isFocused ? 'Focando' : 'Focar'}</span>
        </button>}
        <button
          type="button"
          className="tb-block-icon-btn"
          aria-label="Reduzir 15 minutos"
          title="-15 min"
          disabled={busy || block.duration_minutes <= MIN_BLOCK_MINUTES}
          onClick={(event) => {
            event.stopPropagation()
            onAdjustDuration(block, -15)
          }}
        >
          <Minus className="ui-icon" aria-hidden="true" />
        </button>
        <button
          type="button"
          className="tb-block-icon-btn"
          aria-label="Aumentar 15 minutos"
          title="+15 min"
          disabled={busy || block.end_minute >= 1440}
          onClick={(event) => {
            event.stopPropagation()
            onAdjustDuration(block, 15)
          }}
        >
          <Plus className="ui-icon" aria-hidden="true" />
        </button>
        <button
          type="button"
          className="tb-block-icon-btn is-danger"
          aria-label={`Remover bloco ${block.display_title}`}
          title="Remover bloco"
          disabled={busy}
          onClick={(event) => {
            event.stopPropagation()
            onDelete(block)
          }}
        >
          <Trash2 className="ui-icon" aria-hidden="true" />
        </button>
      </div>
    </div>
    <div className="tb-block-meta">
      <span>{minutesToTimeString(block.start_minute)} – {minutesToTimeString(block.end_minute)}</span>
      <span>· {formatDurationLabel(block.duration_minutes)}</span>
      {block.planned_pomodoro_cycles > 0 && <span className={`tb-cycles-pill${(block.completed_pomodoro_cycles || 0) >= block.planned_pomodoro_cycles ? ' is-done' : ''}`}>
        <Timer className="ui-icon" aria-hidden="true" />
        {block.completed_pomodoro_cycles > 0
          ? `${block.completed_pomodoro_cycles}/${block.planned_pomodoro_cycles} ciclos${block.focused_minutes > 0 ? ` · ${formatFocusedMinutes(block.focused_minutes)}` : ''}`
          : formatCycleCount(block.planned_pomodoro_cycles)}
      </span>}
      {block.task?.effective_eisenhower_quadrant && <QuadrantBadge quadrant={block.task.effective_eisenhower_quadrant} />}
      {block.has_conflict && <span className="tb-conflict-pill" title="Sobrepõe outro bloco neste horário">
        <AlertTriangle className="ui-icon" aria-hidden="true" /> Conflito
      </span>}
    </div>
  </article>
}

export function TimeBlockingView({
  tasks,
  queueTasks,
  onMoveError,
  onBlocksChanged,
}) {
  const isMobile = useIsMobileViewport()
  const { openTask } = useTaskEditor()
  const { completeTask } = useTaskActions()
  const pomodoro = useOptionalPomodoro()
  const [selectedDate, setSelectedDate] = useState(() => localDateToday())
  const [blocks, setBlocks] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState(null)
  const [activeDrag, setActiveDrag] = useState(null)
  const [editorState, setEditorState] = useState(null)
  const [nowMinute, setNowMinute] = useState(() => {
    const now = new Date()
    return now.getHours() * 60 + now.getMinutes()
  })

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 5 } }),
    useSensor(KeyboardSensor),
  )

  const today = localDateToday()
  const isToday = selectedDate === today

  useEffect(() => {
    const timer = window.setInterval(() => {
      const now = new Date()
      setNowMinute(now.getHours() * 60 + now.getMinutes())
    }, 60_000)
    return () => window.clearInterval(timer)
  }, [])

  const loadBlocks = useCallback(async (dateStr) => {
    setError('')
    try {
      const data = await api(`/api/v1/time-blocks?date=${encodeURIComponent(dateStr)}`)
      setBlocks(data)
    } catch (requestError) {
      setError(requestError.message || 'Não foi possível carregar os blocos do dia.')
    } finally {
      setLoading(false)
    }
  }, [])

  const completedPomodoroCycles = pomodoro?.state?.today?.completed_focus_cycles ?? 0

  useEffect(() => {
    setLoading(true)
    void loadBlocks(selectedDate)
  }, [loadBlocks, selectedDate, tasks, completedPomodoroCycles])

  const queue = useMemo(() => selectTimeBlockQueue(queueTasks), [queueTasks])
  const timedReminders = useMemo(() => getTimedRemindersForDate(tasks, selectedDate), [tasks, selectedDate])
  const summary = useMemo(() => computeDayBlockSummary(blocks), [blocks])

  const timelineStartHour = useMemo(() => {
    const earliest = blocks.reduce((min, b) => Math.min(min, Math.floor(b.start_minute / 60)), TIMELINE_START_HOUR)
    return Math.max(0, Math.min(TIMELINE_START_HOUR, earliest))
  }, [blocks])
  const timelineEndHour = useMemo(() => {
    const latest = blocks.reduce((max, b) => Math.max(max, Math.ceil(b.end_minute / 60)), TIMELINE_END_HOUR)
    return Math.min(24, Math.max(TIMELINE_END_HOUR, latest))
  }, [blocks])

  const timelineStartMinute = timelineStartHour * 60
  const timelineEndMinute = timelineEndHour * 60
  const hours = useMemo(
    () => Array.from({ length: timelineEndHour - timelineStartHour }, (_, index) => timelineStartHour + index),
    [timelineStartHour, timelineEndHour],
  )
  const slots = useMemo(
    () => Array.from(
      { length: ((timelineEndHour - timelineStartHour) * 60) / SLOT_STEP_MINUTES },
      (_, index) => timelineStartMinute + index * SLOT_STEP_MINUTES,
    ),
    [timelineStartHour, timelineEndHour, timelineStartMinute],
  )
  const laidOutBlocks = useMemo(() => computeBlockLayout(blocks), [blocks])

  const formattedDate = useMemo(() => {
    const parsed = new Date(`${selectedDate}T12:00:00`)
    const label = format(parsed, "EEEE, d 'de' MMM", { locale: ptBR }).replace(/\./g, '')
    return label.charAt(0).toLocaleUpperCase('pt-BR') + label.slice(1)
  }, [selectedDate])

  function shiftDate(days) {
    const next = format(addDays(new Date(`${selectedDate}T12:00:00`), days), 'yyyy-MM-dd')
    setSelectedDate(next)
  }

  function openCreateDialog(startMinute = null, preselectedTaskId = '') {
    const preferred = startMinute ?? (isToday ? Math.ceil(nowMinute / 30) * 30 : 9 * 60)
    const range = startMinute !== null
      ? clampBlockRange(startMinute, DEFAULT_BLOCK_MINUTES)
      : suggestNextStartMinute(blocks, preferred, DEFAULT_BLOCK_MINUTES)
    setEditorState({
      mode: 'create',
      id: null,
      taskId: preselectedTaskId ? String(preselectedTaskId) : '',
      title: '',
      startTime: minutesToTimeString(range.start_minute),
      endTime: minutesToTimeString(range.end_minute),
      notes: '',
      saving: false,
      error: '',
    })
  }

  function openEditDialog(block) {
    setEditorState({
      mode: 'edit',
      id: block.id,
      taskId: block.task_id ? String(block.task_id) : '',
      title: block.title || '',
      startTime: minutesToTimeString(block.start_minute),
      endTime: minutesToTimeString(block.end_minute),
      notes: block.notes || '',
      saving: false,
      error: '',
    })
  }

  async function createTaskBlockAt(task, startMinute) {
    const duration = getDefaultDurationForTask(task)
    const range = clampBlockRange(startMinute, duration)
    setBusyId(`task-${task.id}`)
    try {
      await api('/api/v1/time-blocks', {
        method: 'POST',
        body: JSON.stringify({
          block_date: selectedDate,
          start_minute: range.start_minute,
          end_minute: range.end_minute,
          task_id: task.id,
        }),
      })
      await loadBlocks(selectedDate)
      void pomodoro?.refreshTodayBlocks()
      onBlocksChanged?.()
    } catch (requestError) {
      onMoveError?.(task, requestError.message)
    } finally {
      setBusyId(null)
    }
  }

  async function handleQuickSchedule(task) {
    const duration = getDefaultDurationForTask(task)
    const preferred = isToday ? Math.max(TIMELINE_START_MINUTE, Math.ceil(nowMinute / 30) * 30) : 9 * 60
    const range = suggestNextStartMinute(blocks, preferred, duration)
    await createTaskBlockAt(task, range.start_minute)
  }

  async function moveExistingBlock(block, newStartMinute) {
    const duration = block.end_minute - block.start_minute
    const range = clampBlockRange(newStartMinute, duration)
    if (range.start_minute === block.start_minute && range.end_minute === block.end_minute) return
    setBusyId(block.id)
    setBlocks((current) => current.map((candidate) => (
      candidate.id === block.id
        ? { ...candidate, start_minute: range.start_minute, end_minute: range.end_minute }
        : candidate
    )))
    try {
      await api(`/api/v1/time-blocks/${block.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          start_minute: range.start_minute,
          end_minute: range.end_minute,
        }),
      })
      await loadBlocks(selectedDate)
      void pomodoro?.refreshTodayBlocks()
      onBlocksChanged?.()
    } catch (requestError) {
      await loadBlocks(selectedDate)
      setError(requestError.message)
    } finally {
      setBusyId(null)
    }
  }

  async function handleAdjustDuration(block, deltaMinutes) {
    const nextDuration = block.duration_minutes + deltaMinutes
    if (nextDuration < MIN_BLOCK_MINUTES) return
    const nextEnd = Math.min(1440, block.start_minute + nextDuration)
    if (nextEnd <= block.start_minute) return
    setBusyId(block.id)
    try {
      await api(`/api/v1/time-blocks/${block.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ end_minute: nextEnd }),
      })
      await loadBlocks(selectedDate)
      void pomodoro?.refreshTodayBlocks()
      onBlocksChanged?.()
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusyId(null)
    }
  }

  async function handleDeleteBlock(block) {
    setBusyId(block.id)
    try {
      await api(`/api/v1/time-blocks/${block.id}`, { method: 'DELETE' })
      await loadBlocks(selectedDate)
      void pomodoro?.refreshTodayBlocks()
      onBlocksChanged?.()
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusyId(null)
    }
  }

  async function handleToggleComplete(block) {
    if (!block.task) return
    setBusyId(block.id)
    try {
      await completeTask(block.task.id, block.task.status !== 'Concluído')
      await loadBlocks(selectedDate)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusyId(null)
    }
  }

  async function handleSaveEditor(event) {
    event.preventDefault()
    if (!editorState || editorState.saving) return
    const startMinute = timeStringToMinutes(editorState.startTime)
    const endMinute = timeStringToMinutes(editorState.endTime)
    if (startMinute === null || endMinute === null || endMinute - startMinute < MIN_BLOCK_MINUTES) {
      setEditorState((current) => ({ ...current, error: 'Escolha um intervalo válido com pelo menos 15 minutos.' }))
      return
    }
    const taskId = editorState.taskId ? Number(editorState.taskId) : null
    const cleanTitle = editorState.title.trim() || null
    if (!taskId && !cleanTitle) {
      setEditorState((current) => ({ ...current, error: 'Informe um título ou vincule uma tarefa.' }))
      return
    }

    setEditorState((current) => ({ ...current, saving: true, error: '' }))
    try {
      const payload = {
        block_date: selectedDate,
        start_minute: startMinute,
        end_minute: endMinute,
        task_id: taskId,
        title: cleanTitle,
        notes: editorState.notes.trim() || null,
      }
      if (editorState.mode === 'create') {
        await api('/api/v1/time-blocks', {
          method: 'POST',
          body: JSON.stringify(payload),
        })
      } else {
        await api(`/api/v1/time-blocks/${editorState.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        })
      }
      setEditorState(null)
      await loadBlocks(selectedDate)
      void pomodoro?.refreshTodayBlocks()
      onBlocksChanged?.()
    } catch (requestError) {
      setEditorState((current) => ({ ...current, saving: false, error: requestError.message }))
    }
  }

  async function handleDragEnd(event) {
    const dragData = event.active.data.current
    const overData = event.over?.data?.current
    setActiveDrag(null)
    if (!dragData || overData?.slotMinute === undefined) return
    if (dragData.kind === 'queue-task') {
      await createTaskBlockAt(dragData.task, overData.slotMinute)
    } else if (dragData.kind === 'block') {
      await moveExistingBlock(dragData.block, overData.slotMinute)
    }
  }

  const showNowLine = isToday && nowMinute >= timelineStartMinute && nowMinute <= timelineEndMinute
  const nowLineTopPx = (nowMinute - timelineStartMinute) * PIXELS_PER_MINUTE
  const linkableTasks = useMemo(
    () => tasks.filter((task) => !task.is_project && (task.status !== 'Concluído' || String(task.id) === editorState?.taskId)),
    [tasks, editorState?.taskId],
  )

  return <section className="tb-workspace board-view-enter" aria-label="Agenda do dia (Time Blocking)">
    <header className="tb-header">
      <div className="tb-date-nav">
        <button type="button" className="tb-nav-btn" aria-label="Dia anterior" onClick={() => shiftDate(-1)}>
          <ChevronLeft className="ui-icon" aria-hidden="true" />
        </button>
        <button
          type="button"
          className={`tb-today-btn${isToday ? ' is-active' : ''}`}
          onClick={() => setSelectedDate(today)}
        >Hoje</button>
        <button type="button" className="tb-nav-btn" aria-label="Próximo dia" onClick={() => shiftDate(1)}>
          <ChevronRight className="ui-icon" aria-hidden="true" />
        </button>
        <h2 className="tb-date-title">{formattedDate}</h2>
      </div>
      <div className="tb-header-right">
        <div className="tb-load-summary">
          <Clock3 className="ui-icon" aria-hidden="true" />
          <span>
            {summary.totalMinutes > 0
              ? `${formatDurationLabel(summary.totalMinutes)} planejadas${summary.completedMinutes > 0 ? ` · ${formatDurationLabel(summary.completedMinutes)} concluídas` : ''}`
              : 'Dia livre — clique em um horário ou arraste uma tarefa'}
          </span>
          {summary.conflictCount > 0 && <span className="tb-conflict-pill">
            <AlertTriangle className="ui-icon" aria-hidden="true" /> {summary.conflictCount} em conflito
          </span>}
        </div>
        <button type="button" className="tb-new-btn" onClick={() => openCreateDialog()}>
          <Plus className="ui-icon" aria-hidden="true" />
          <span>Novo bloco</span>
        </button>
      </div>
    </header>

    {error && <div className="tb-error" role="alert">{error}</div>}

    <DndContext
      sensors={sensors}
      collisionDetection={pointerWithin}
      onDragStart={(event) => setActiveDrag(event.active.data.current || null)}
      onDragEnd={(event) => void handleDragEnd(event)}
      onDragCancel={() => setActiveDrag(null)}
    >
      <div className={`tb-layout${isMobile ? ' is-mobile' : ''}`}>
        {!isMobile && <aside className="tb-queue" aria-label="Fila de foco para encaixar no dia">
          <div className="tb-queue-head">
            <h3>Fila de foco</h3>
            <span className="eisenhower-zone-count">{queue.length}</span>
          </div>
          <p className="tb-queue-hint">Arraste para a linha do tempo ou clique em + para encaixar.</p>
          <div className="tb-queue-list">
            {queue.length === 0
              ? <p className="tb-queue-empty">Nenhum item aberto neste filtro.</p>
              : queue.map((task) => <QueueTaskItem
                key={task.id}
                task={task}
                busy={busyId === `task-${task.id}`}
                onQuickSchedule={(item) => void handleQuickSchedule(item)}
              />)}
          </div>
        </aside>}

        <div className="tb-timeline-card">
          <div className="tb-timeline-scroll">
            <div
              className="tb-timeline-grid"
              style={{ height: `${(timelineEndHour - timelineStartHour) * HOUR_HEIGHT}px` }}
            >
              <div className="tb-hours-column" aria-hidden="true">
                {hours.map((hour) => <div key={hour} className="tb-hour-label" style={{ height: `${HOUR_HEIGHT}px` }}>
                  <span>{String(hour).padStart(2, '0')}:00</span>
                </div>)}
              </div>
              <div className="tb-slots-column">
                {slots.map((slotMinute) => <TimelineSlot
                  key={slotMinute}
                  slotMinute={slotMinute}
                  onClickSlot={(minute) => openCreateDialog(minute)}
                />)}

                {timedReminders.map((reminder) => {
                  if (reminder.startMinute < timelineStartMinute || reminder.startMinute > timelineEndMinute) return null
                  const topPx = (reminder.startMinute - timelineStartMinute) * PIXELS_PER_MINUTE
                  return <button
                    key={`rem-${reminder.id}`}
                    type="button"
                    className={`tb-reminder-pin${reminder.completed ? ' is-completed' : ''}`}
                    style={{ top: `${topPx}px`, '--pin-color': reminder.color }}
                    onClick={() => openTask(reminder.id)}
                    title={`Lembrete agendado às ${reminder.timeLabel}`}
                  >
                    <CalendarClock className="ui-icon" aria-hidden="true" />
                    <span>{reminder.timeLabel} · {reminder.title}</span>
                  </button>
                })}

                {showNowLine && <div className="tb-now-line" style={{ top: `${nowLineTopPx}px` }} aria-hidden="true">
                  <span className="tb-now-dot" />
                </div>}

                {!loading && laidOutBlocks.map((item) => <TimelineBlockCard
                  key={item.block.id}
                  item={item}
                  timelineStartMinute={timelineStartMinute}
                  timelineEndMinute={timelineEndMinute}
                  busy={busyId === item.block.id}
                  isFocused={Boolean(pomodoro?.activeSession && Number(pomodoro.activeSession.time_block_id) === Number(item.block.id))}
                  onFocusBlock={pomodoro ? (block) => void pomodoro.startFocusForTimeBlock(block) : null}
                  onEdit={openEditDialog}
                  onToggleComplete={(block) => void handleToggleComplete(block)}
                  onAdjustDuration={(block, delta) => void handleAdjustDuration(block, delta)}
                  onDelete={(block) => void handleDeleteBlock(block)}
                />)}
              </div>
            </div>
          </div>
        </div>
      </div>

      <DragOverlay>
        {activeDrag && <div className="tb-drag-preview">
          {activeDrag.kind === 'queue-task'
            ? activeDrag.task.title
            : activeDrag.block.display_title}
        </div>}
      </DragOverlay>
    </DndContext>

    {editorState && <Dialog
      open
      mobile={isMobile}
      title={editorState.mode === 'create' ? 'Novo bloco de tempo' : 'Editar bloco de tempo'}
      subtitle={formattedDate}
      onClose={() => !editorState.saving && setEditorState(null)}
    >
      <form className="tb-editor-form" onSubmit={(event) => void handleSaveEditor(event)}>
        <label>
          <span>Vincular tarefa ou lembrete (opcional)</span>
          <select
            value={editorState.taskId}
            onChange={(event) => {
              const nextTaskId = event.target.value
              const matched = linkableTasks.find((t) => String(t.id) === nextTaskId)
              setEditorState((current) => {
                if (!current) return current
                const startMin = timeStringToMinutes(current.startTime) ?? 9 * 60
                const nextRange = matched && current.mode === 'create'
                  ? clampBlockRange(startMin, getDefaultDurationForTask(matched))
                  : null
                return {
                  ...current,
                  taskId: nextTaskId,
                  endTime: nextRange ? minutesToTimeString(nextRange.end_minute) : current.endTime,
                  error: '',
                }
              })
            }}
          >
            <option value="">Bloco livre (sem tarefa vinculada)</option>
            {linkableTasks.map((task) => <option key={task.id} value={task.id}>
              {task.title}{task.is_reminder ? '' : ' (projeto)'}
            </option>)}
          </select>
        </label>

        <label>
          <span>{editorState.taskId ? 'Título personalizado (opcional)' : 'Título do bloco'}</span>
          <input
            type="text"
            maxLength={200}
            required={!editorState.taskId}
            placeholder={editorState.taskId ? 'Deixe vazio para usar o nome da tarefa' : 'Ex.: Foco profundo, Estudos, Almoço...'}
            value={editorState.title}
            onChange={(event) => setEditorState((current) => ({ ...current, title: event.target.value, error: '' }))}
          />
        </label>

        <div className="tb-editor-time-row">
          <label>
            <span>Início</span>
            <input
              type="time"
              required
              value={editorState.startTime}
              onChange={(event) => {
                const nextStart = event.target.value
                setEditorState((current) => {
                  const prevStart = timeStringToMinutes(current.startTime)
                  const prevEnd = timeStringToMinutes(current.endTime)
                  const newStart = timeStringToMinutes(nextStart)
                  if (prevStart !== null && prevEnd !== null && newStart !== null && prevEnd > prevStart) {
                    const range = clampBlockRange(newStart, prevEnd - prevStart)
                    return { ...current, startTime: nextStart, endTime: minutesToTimeString(range.end_minute), error: '' }
                  }
                  return { ...current, startTime: nextStart, error: '' }
                })
              }}
            />
          </label>
          <label>
            <span>Fim</span>
            <input
              type="time"
              required
              value={editorState.endTime}
              onChange={(event) => setEditorState((current) => ({ ...current, endTime: event.target.value, error: '' }))}
            />
          </label>
        </div>

        <div className="tb-duration-presets" role="group" aria-label="Atalhos de duração">
          {DURATION_PRESETS.map((minutes) => {
            const startMin = timeStringToMinutes(editorState.startTime) ?? 9 * 60
            const currentEnd = timeStringToMinutes(editorState.endTime) ?? startMin + DEFAULT_BLOCK_MINUTES
            const isActive = currentEnd - startMin === minutes
            return <button
              key={minutes}
              type="button"
              className={isActive ? 'active' : ''}
              onClick={() => {
                const range = clampBlockRange(startMin, minutes)
                setEditorState((current) => ({
                  ...current,
                  startTime: minutesToTimeString(range.start_minute),
                  endTime: minutesToTimeString(range.end_minute),
                  error: '',
                }))
              }}
            >
              {formatDurationLabel(minutes)}
            </button>
          })}
        </div>

        {editorState.startTime && editorState.endTime && (() => {
          const startMin = timeStringToMinutes(editorState.startTime)
          const endMin = timeStringToMinutes(editorState.endTime)
          if (startMin === null || endMin === null || endMin <= startMin) return null
          const plan = computeTimeBlockPomodoroPlan(endMin - startMin, pomodoro?.state?.settings)
          return <p className="tb-pomodoro-plan-hint">
            <Timer className="ui-icon" aria-hidden="true" />
            <span>
              Este bloco comporta <strong>{formatCycleCount(plan.plannedCycles)}</strong> de {plan.focusMinutes} min no Pomodoro.
            </span>
          </p>
        })()}

        <label>
          <span>Notas (opcional)</span>
          <textarea
            rows={2}
            maxLength={2000}
            placeholder="Objetivo desta sessão..."
            value={editorState.notes}
            onChange={(event) => setEditorState((current) => ({ ...current, notes: event.target.value }))}
          />
        </label>

        {editorState.error && <p className="error" role="alert">{editorState.error}</p>}

        <div className="project-task-editor-actions tb-editor-actions">
          {editorState.mode === 'edit' && <button
            type="button"
            className="project-task-delete-button"
            disabled={editorState.saving}
            onClick={() => {
              const targetBlock = blocks.find((item) => item.id === editorState.id)
              setEditorState(null)
              if (targetBlock) void handleDeleteBlock(targetBlock)
            }}
          >Remover bloco</button>}
          {editorState.mode === 'edit' && pomodoro && <button
            type="button"
            className="project-task-pomodoro-button"
            disabled={editorState.saving}
            onClick={() => {
              const targetBlock = blocks.find((item) => item.id === editorState.id)
              setEditorState(null)
              if (targetBlock) void pomodoro.startFocusForTimeBlock(targetBlock)
            }}
          ><Timer className="ui-icon" aria-hidden="true" /> Focar</button>}
          <span className="project-task-editor-spacer" />
          <button
            type="button"
            className="project-task-cancel-button"
            disabled={editorState.saving}
            onClick={() => setEditorState(null)}
          >Cancelar</button>
          <button
            type="submit"
            className="project-task-save-button"
            disabled={editorState.saving}
          ><Check className="ui-icon" aria-hidden="true" /> {editorState.saving ? 'Salvando…' : editorState.mode === 'create' ? 'Criar bloco' : 'Salvar'}</button>
        </div>
      </form>
    </Dialog>}
  </section>
}
