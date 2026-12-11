import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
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
  ArrowUpRight,
  CalendarClock,
  CalendarSync,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Columns3,
  Folder,
  LayoutDashboard,
  ListChecks,
  LocateFixed,
  Minus,
  Plus,
  Sparkles,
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
import { getAppNow, subscribeAppClock } from '../../utils/appClock.js'
import { localDateToday } from '../../utils/dates.js'
import { getEffectiveQuadrant } from '../board/eisenhower.js'
import { computeTimeBlockPomodoroPlan, formatCycleCount, formatFocusedMinutes } from '../pomodoro/pomodoro.js'
import { useOptionalPomodoro } from '../pomodoro/PomodoroProvider.jsx'
import { RoutineAgendaList } from './RoutineAgendaList.jsx'
import { RoutineEditorDialog } from './RoutineEditorDialog.jsx'
import {
  DEFAULT_BLOCK_MINUTES,
  DURATION_PRESETS,
  MIN_BLOCK_MINUTES,
  SLOT_STEP_MINUTES,
  TIMELINE_END_HOUR,
  TIMELINE_START_HOUR,
  TIMELINE_START_MINUTE,
  blockMatchesProjectFilter,
  buildDayAgendaItems,
  buildDayProjectChips,
  buildTaskProjectLookup,
  clampBlockRange,
  computeBlockLayout,
  computeDayBlockSummary,
  formatDurationLabel,
  getBlockAccentColor,
  getDefaultDurationForTask,
  getTimedRemindersForDate,
  isBlockCompleted,
  isoWeekdayFromDateString,
  minutesToTimeString,
  resolveProjectContextForBlock,
  selectTimeBlockQueue,
  suggestNextStartMinute,
  timeStringToMinutes,
} from './timeBlocks.js'

const PIXELS_PER_MINUTE = 1.15
const HOUR_HEIGHT = 60 * PIXELS_PER_MINUTE
const SLOT_HEIGHT = SLOT_STEP_MINUTES * PIXELS_PER_MINUTE

function QueueTaskItem({ task, projectInfo, busy, onQuickSchedule }) {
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
        {projectInfo && <span className="tb-queue-project-tag" style={{ '--tag-color': projectInfo.projectColor }}>
          <span className="tb-queue-project-dot" aria-hidden="true" />
          <span>{projectInfo.projectTitle}{projectInfo.directoryName ? ` · ${projectInfo.directoryName}` : ''}</span>
        </span>}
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
  projects = [],
  timelineStartMinute,
  timelineEndMinute,
  busy,
  isFocused = false,
  onFocusBlock,
  onOpenProject,
  onOpenProjectBoard,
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
  const isCompleted = isBlockCompleted(block)
  const accentColor = getBlockAccentColor(block)
  const projectContext = resolveProjectContextForBlock(block, projects)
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
        <button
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
        ><span><Check className="ui-icon" aria-hidden="true" /></span></button>
        <strong className="tb-block-title">{block.display_title}</strong>
      </div>
      <div className="tb-block-actions" onPointerDown={(event) => event.stopPropagation()}>
        {onFocusBlock && <button
          type="button"
          className={`tb-block-focus-btn${isFocused ? ' is-active' : ''}`}
          aria-label={isFocused ? `Em foco no bloco ${block.display_title}` : `Focar no bloco ${block.display_title}`}
          title={isFocused ? 'Sessão Pomodoro ativa neste bloco' : `Abrir Pomodoro (${block.planned_pomodoro_cycles || 1} ${(block.planned_pomodoro_cycles || 1) === 1 ? 'ciclo' : 'ciclos'})`}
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
      {projectContext && <button
        type="button"
        className="routine-project-pill tb-block-project-pill"
        style={{ '--project-pill-color': projectContext.projectColor }}
        onPointerDown={(event) => event.stopPropagation()}
        onClick={(event) => {
          event.stopPropagation()
          onOpenProject?.(projectContext.projectId)
        }}
        title={projectContext.nextTask
          ? `Próxima tarefa: ${projectContext.nextTask.title}`
          : `Abrir projeto ${projectContext.projectTitle}`}
      >
        <Folder className="ui-icon" aria-hidden="true" />
        <span>
          {projectContext.projectTitle}
          {projectContext.directoryName ? ` · ${projectContext.directoryName}` : ''}
          {projectContext.openCount > 0 ? ` (${projectContext.openCount})` : ''}
        </span>
      </button>}
      {projectContext && onOpenProjectBoard && <button
        type="button"
        className="routine-kanban-btn tb-block-kanban-btn"
        onPointerDown={(event) => event.stopPropagation()}
        onClick={(event) => {
          event.stopPropagation()
          onOpenProjectBoard(projectContext.projectId)
        }}
        title={`Ver tarefas de ${projectContext.projectTitle} no Kanban`}
      >
        <LayoutDashboard className="ui-icon" aria-hidden="true" />
        <span>Tarefas</span>
      </button>}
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
  projects = [],
  onOpenProject,
  onOpenProjectBoard,
  onMoveError,
  onBlocksChanged,
}) {
  const isMobile = useIsMobileViewport()
  const { openTask } = useTaskEditor()
  const { completeTask } = useTaskActions()
  const pomodoro = useOptionalPomodoro()
  const [selectedDate, setSelectedDate] = useState(() => localDateToday())
  const [selectedProjectFilter, setSelectedProjectFilter] = useState('')
  const [viewMode, setViewMode] = useState(() => {
    try {
      return window.localStorage.getItem('cortex.dayViewMode') === 'grid' ? 'grid' : 'list'
    } catch {
      return 'list'
    }
  })
  const [blocks, setBlocks] = useState([])
  const [dayOccurrences, setDayOccurrences] = useState(null)
  const [routine, setRoutine] = useState({ blocks: [], day_notes: [] })
  const [routineDialogOpen, setRoutineDialogOpen] = useState(false)
  const [applyingRoutine, setApplyingRoutine] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState(null)
  const [activeDrag, setActiveDrag] = useState(null)
  const [editorState, setEditorState] = useState(null)
  const timelineScrollRef = useRef(null)
  const autoScrolledForRef = useRef('')
  const [nowMinute, setNowMinute] = useState(() => {
    const now = getAppNow()
    return now.getHours() * 60 + now.getMinutes()
  })

  function changeViewMode(nextMode) {
    setViewMode(nextMode)
    try {
      window.localStorage.setItem('cortex.dayViewMode', nextMode)
    } catch {
      // Ignora armazenamento indisponível.
    }
  }

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 5 } }),
    useSensor(KeyboardSensor),
  )

  const today = localDateToday()
  const isToday = selectedDate === today

  useEffect(() => {
    function syncNow() {
      const now = getAppNow()
      setNowMinute(now.getHours() * 60 + now.getMinutes())
    }
    const timer = window.setInterval(syncNow, 30_000)
    const unsubscribe = subscribeAppClock(() => {
      syncNow()
      setSelectedDate(localDateToday())
    })
    return () => {
      window.clearInterval(timer)
      unsubscribe()
    }
  }, [])

  const loadRoutine = useCallback(async () => {
    try {
      const data = await api('/api/v1/routine')
      setRoutine(data)
    } catch {
      // Mantém a agenda do dia utilizável mesmo se a rotina falhar ao carregar.
    }
  }, [])

  const loadBlocks = useCallback(async (dateStr) => {
    setError('')
    try {
      const [blocksData, occurrencesData] = await Promise.all([
        api(`/api/v1/time-blocks?date=${encodeURIComponent(dateStr)}`),
        api(`/api/v1/recurrence/occurrences?start=${encodeURIComponent(dateStr)}&end=${encodeURIComponent(dateStr)}`).catch(() => null),
      ])
      setBlocks(blocksData)
      setDayOccurrences(occurrencesData)
    } catch (requestError) {
      setError(requestError.message || 'Não foi possível carregar os blocos do dia.')
    } finally {
      setLoading(false)
    }
  }, [])

  const completedPomodoroCycles = pomodoro?.state?.today?.completed_focus_cycles ?? 0

  useEffect(() => {
    void loadRoutine()
  }, [loadRoutine])

  useEffect(() => {
    setLoading(true)
    void loadBlocks(selectedDate)
  }, [loadBlocks, selectedDate, tasks, completedPomodoroCycles])

  const taskProjectLookup = useMemo(() => buildTaskProjectLookup(projects), [projects])
  const activeProjects = useMemo(
    () => projects.filter((project) => !project.is_archived),
    [projects],
  )
  const dayProjectChips = useMemo(
    () => buildDayProjectChips(blocks, projects),
    [blocks, projects],
  )
  const filteredBlocks = useMemo(
    () => blocks.filter((block) => blockMatchesProjectFilter(block, selectedProjectFilter, taskProjectLookup)),
    [blocks, selectedProjectFilter, taskProjectLookup],
  )
  const queue = useMemo(() => {
    const baseQueue = selectTimeBlockQueue(queueTasks)
    if (!selectedProjectFilter) return baseQueue
    const targetId = Number(selectedProjectFilter)
    return baseQueue.filter((task) => taskProjectLookup.get(task.id)?.projectId === targetId)
  }, [queueTasks, selectedProjectFilter, taskProjectLookup])
  const timedReminders = useMemo(
    () => getTimedRemindersForDate(tasks, selectedDate, dayOccurrences),
    [tasks, selectedDate, dayOccurrences],
  )
  const summary = useMemo(() => computeDayBlockSummary(filteredBlocks), [filteredBlocks])
  const dayRelation = selectedDate === today ? 'today' : selectedDate < today ? 'past' : 'future'
  const agendaItems = useMemo(
    () => buildDayAgendaItems(
      filteredBlocks,
      selectedProjectFilter ? [] : timedReminders,
      { dayRelation, nowMinute },
    ),
    [filteredBlocks, selectedProjectFilter, timedReminders, dayRelation, nowMinute],
  )
  const selectedWeekday = useMemo(() => isoWeekdayFromDateString(selectedDate), [selectedDate])
  const dayRoutineNote = useMemo(
    () => routine.day_notes?.find((item) => item.weekday === selectedWeekday)?.note || '',
    [routine.day_notes, selectedWeekday],
  )
  const missingRoutineCount = useMemo(() => {
    const activeForDay = (routine.blocks || []).filter(
      (block) => block.is_active && block.weekdays.includes(selectedWeekday),
    )
    if (!activeForDay.length) return 0
    const presentIds = new Set(blocks.map((block) => block.routine_block_id).filter(Boolean))
    return activeForDay.filter((block) => !presentIds.has(block.id)).length
  }, [routine.blocks, selectedWeekday, blocks])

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
  const laidOutBlocks = useMemo(() => computeBlockLayout(filteredBlocks), [filteredBlocks])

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
      projectId: selectedProjectFilter ? String(selectedProjectFilter) : '',
      directoryId: '',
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
      projectId: block.project_id ? String(block.project_id) : (block.routine_project_id ? String(block.routine_project_id) : ''),
      directoryId: block.directory_id ? String(block.directory_id) : (block.routine_directory_id ? String(block.routine_directory_id) : ''),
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
    const nextDuration = Math.max(MIN_BLOCK_MINUTES, block.duration_minutes + deltaMinutes)
    if (nextDuration === block.duration_minutes) return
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

  async function handleApplyRoutineForDay() {
    if (applyingRoutine) return
    setApplyingRoutine(true)
    setError('')
    try {
      await api('/api/v1/routine/apply', {
        method: 'POST',
        body: JSON.stringify({ target_date: selectedDate, horizon_days: 0, force: true }),
      })
      await loadBlocks(selectedDate)
      void pomodoro?.refreshTodayBlocks()
      onBlocksChanged?.()
    } catch (requestError) {
      setError(requestError.message || 'Não foi possível aplicar a rotina neste dia.')
    } finally {
      setApplyingRoutine(false)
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
    const nextCompleted = !isBlockCompleted(block)
    setBusyId(`block-${block.id}`)
    try {
      if (block.task) {
        await completeTask(block.task.id, nextCompleted)
      } else {
        await api(`/api/v1/time-blocks/${block.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ completed: nextCompleted }),
        })
      }
      await loadBlocks(selectedDate)
      void pomodoro?.refreshTodayBlocks()
      onBlocksChanged?.()
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusyId(null)
    }
  }

  async function handleToggleReminderComplete(item) {
    setBusyId(item.key)
    try {
      if (item.occurrenceId) {
        await api(`/api/v1/recurrence/occurrences/${item.occurrenceId}`, {
          method: 'PATCH',
          body: JSON.stringify({ completed: !item.completed }),
        })
      } else {
        await completeTask(item.id, !item.completed)
      }
      await loadBlocks(selectedDate)
      onBlocksChanged?.()
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusyId(null)
    }
  }

  async function handleToggleProjectTask(task) {
    setBusyId(`proj-task-${task.id}`)
    try {
      await completeTask(task.id, task.status !== 'Concluído')
      await loadBlocks(selectedDate)
      onBlocksChanged?.()
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusyId(null)
    }
  }

  async function handleQuickAddProjectTask({ projectId, directoryId, title }) {
    const endpoint = directoryId
      ? `/api/v1/projects/${projectId}/directories/${directoryId}/tasks`
      : `/api/v1/projects/${projectId}/tasks`
    await api(endpoint, {
      method: 'POST',
      body: JSON.stringify({ title }),
    })
    await onBlocksChanged?.()
  }

  async function handleSaveEditor(event) {
    event.preventDefault()
    if (!editorState || editorState.saving) return
    const startMinute = timeStringToMinutes(editorState.startTime)
    const endMinute = timeStringToMinutes(editorState.endTime)
    if (startMinute === null || endMinute === null || endMinute - startMinute < MIN_BLOCK_MINUTES) {
      setEditorState((current) => ({ ...current, error: `Escolha um intervalo válido com pelo menos ${MIN_BLOCK_MINUTES} minutos.` }))
      return
    }
    const taskId = editorState.taskId ? Number(editorState.taskId) : null
    const projectId = editorState.projectId ? Number(editorState.projectId) : null
    const directoryId = editorState.directoryId ? Number(editorState.directoryId) : null
    const cleanTitle = editorState.title.trim() || null
    if (!taskId && !projectId && !directoryId && !cleanTitle) {
      setEditorState((current) => ({ ...current, error: 'Informe um título ou vincule uma tarefa ou projeto.' }))
      return
    }

    setEditorState((current) => ({ ...current, saving: true, error: '' }))
    try {
      const payload = {
        block_date: selectedDate,
        start_minute: startMinute,
        end_minute: endMinute,
        task_id: taskId,
        project_id: projectId,
        directory_id: directoryId,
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
  const scrollToNow = useCallback((behavior = 'smooth') => {
    const container = timelineScrollRef.current
    if (!container) return
    const targetTop = Math.max(0, nowLineTopPx - 140)
    container.scrollTo({ top: targetTop, behavior })
  }, [nowLineTopPx])

  useEffect(() => {
    if (viewMode !== 'grid' || !showNowLine || loading) return
    const scrollKey = `${selectedDate}:${viewMode}`
    if (autoScrolledForRef.current === scrollKey) return
    autoScrolledForRef.current = scrollKey
    requestAnimationFrame(() => scrollToNow('auto'))
  }, [viewMode, showNowLine, loading, selectedDate, scrollToNow])
  const selectedEditorProject = useMemo(
    () => activeProjects.find((project) => String(project.id) === String(editorState?.projectId || '')) || null,
    [activeProjects, editorState?.projectId],
  )
  const linkableTasks = useMemo(() => {
    const base = tasks.filter(
      (task) => !task.is_project && (task.status !== 'Concluído' || String(task.id) === editorState?.taskId),
    )
    const targetPid = editorState?.projectId ? Number(editorState.projectId) : null
    const targetDirId = editorState?.directoryId ? Number(editorState.directoryId) : null
    if (!targetPid) return base
    return [...base].sort((left, right) => {
      const leftInfo = taskProjectLookup.get(left.id)
      const rightInfo = taskProjectLookup.get(right.id)
      const leftRank = leftInfo?.projectId === targetPid
        ? (targetDirId && leftInfo?.directoryId === targetDirId ? 0 : 1)
        : 2
      const rightRank = rightInfo?.projectId === targetPid
        ? (targetDirId && rightInfo?.directoryId === targetDirId ? 0 : 1)
        : 2
      if (leftRank !== rightRank) return leftRank - rightRank
      return left.title.localeCompare(right.title, 'pt-BR')
    })
  }, [tasks, editorState?.taskId, editorState?.projectId, editorState?.directoryId, taskProjectLookup])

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
        <div className="tb-view-switch" role="group" aria-label="Modo de visualização do dia">
          <button
            type="button"
            className={viewMode === 'list' ? 'is-active' : ''}
            aria-pressed={viewMode === 'list'}
            onClick={() => changeViewMode('list')}
          >
            <ListChecks className="ui-icon" aria-hidden="true" />
            <span>Lista</span>
          </button>
          <button
            type="button"
            className={viewMode === 'grid' ? 'is-active' : ''}
            aria-pressed={viewMode === 'grid'}
            onClick={() => changeViewMode('grid')}
          >
            <Columns3 className="ui-icon" aria-hidden="true" />
            <span>Grade</span>
          </button>
        </div>
        {viewMode === 'grid' && showNowLine && <button
          type="button"
          className="tb-routine-btn"
          onClick={() => scrollToNow('smooth')}
          title="Centralizar grade no horário atual"
        >
          <LocateFixed className="ui-icon" aria-hidden="true" />
          <span>Agora</span>
        </button>}
        <div className="tb-load-summary">
          <Clock3 className="ui-icon" aria-hidden="true" />
          <span>
            {summary.totalMinutes > 0
              ? `${summary.completedCount}/${summary.count} feitos · ${formatDurationLabel(summary.totalMinutes)}`
              : 'Dia livre'}
          </span>
          {summary.conflictCount > 0 && <span className="tb-conflict-pill">
            <AlertTriangle className="ui-icon" aria-hidden="true" /> {summary.conflictCount} em conflito
          </span>}
        </div>
        {missingRoutineCount > 0 && <button
          type="button"
          className="tb-routine-apply-btn"
          disabled={applyingRoutine}
          onClick={() => void handleApplyRoutineForDay()}
          title={`Preencher ${missingRoutineCount} ${missingRoutineCount === 1 ? 'bloco faltante' : 'blocos faltantes'} da rotina neste dia`}
        >
          <Sparkles className="ui-icon" aria-hidden="true" />
          <span>{applyingRoutine ? 'Aplicando…' : 'Aplicar rotina'}</span>
        </button>}
        <button
          type="button"
          className="tb-routine-btn"
          onClick={() => setRoutineDialogOpen(true)}
        >
          <CalendarSync className="ui-icon" aria-hidden="true" />
          <span>Rotina</span>
        </button>
        <button type="button" className="tb-new-btn" onClick={() => openCreateDialog()}>
          <Plus className="ui-icon" aria-hidden="true" />
          <span>Novo bloco</span>
        </button>
      </div>
    </header>

    {dayProjectChips.length > 0 && <div className="tb-project-filter-bar" role="group" aria-label="Filtrar rotina por projeto">
      <button
        type="button"
        className={`tb-project-chip${selectedProjectFilter === '' ? ' is-active' : ''}`}
        aria-pressed={selectedProjectFilter === ''}
        onClick={() => setSelectedProjectFilter('')}
      >
        <span>Tudo</span>
      </button>
      {dayProjectChips.map((chip) => {
        const isSelected = String(selectedProjectFilter) === String(chip.id)
        return <button
          key={chip.id}
          type="button"
          className={`tb-project-chip${isSelected ? ' is-active' : ''}`}
          style={{ '--chip-color': chip.color }}
          aria-pressed={isSelected}
          onClick={() => setSelectedProjectFilter(isSelected ? '' : String(chip.id))}
        >
          <span className="tb-project-chip-dot" aria-hidden="true" />
          <span>{chip.title}</span>
          <span className="tb-project-chip-count">{chip.openCount}</span>
        </button>
      })}
      {selectedProjectFilter && <button
        type="button"
        className="tb-project-chip-open"
        onClick={() => onOpenProject?.(Number(selectedProjectFilter))}
      >
        <span>Abrir projeto</span>
        <ArrowUpRight className="ui-icon" aria-hidden="true" />
      </button>}
    </div>}

    {dayRoutineNote && <div className="tb-routine-note-banner" role="note">
      <Sparkles className="ui-icon" aria-hidden="true" />
      <span>{dayRoutineNote}</span>
    </div>}

    {error && <div className="tb-error" role="alert">{error}</div>}

    {viewMode === 'list' ? <RoutineAgendaList
      agendaItems={agendaItems}
      projects={projects}
      isToday={isToday}
      isFilteredByProject={Boolean(selectedProjectFilter)}
      loading={loading}
      busyKey={busyId}
      focusedBlockId={pomodoro?.activeSession?.time_block_id ?? null}
      onToggleBlockComplete={(block) => void handleToggleComplete(block)}
      onToggleReminderComplete={(item) => void handleToggleReminderComplete(item)}
      onToggleProjectTask={(task) => void handleToggleProjectTask(task)}
      onQuickAddProjectTask={handleQuickAddProjectTask}
      onFocusBlock={pomodoro ? (block) => void pomodoro.startFocusForTimeBlock(block) : null}
      onFocusProjectTask={pomodoro ? (task) => void pomodoro.startFocusForTask(task.id, task.title) : null}
      onEditBlock={openEditDialog}
      onOpenReminder={openTask}
      onOpenProject={onOpenProject}
      onOpenProjectBoard={onOpenProjectBoard}
    /> : <DndContext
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
                projectInfo={taskProjectLookup.get(task.id) || null}
                busy={busyId === `task-${task.id}`}
                onQuickSchedule={(item) => void handleQuickSchedule(item)}
              />)}
          </div>
        </aside>}

        <div className="tb-timeline-card">
          <div className="tb-timeline-scroll" ref={timelineScrollRef}>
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
                    key={reminder.key || `rem-${reminder.id}`}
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
                  projects={projects}
                  timelineStartMinute={timelineStartMinute}
                  timelineEndMinute={timelineEndMinute}
                  busy={busyId === item.block.id || busyId === `block-${item.block.id}`}
                  isFocused={Boolean(pomodoro?.activeSession && Number(pomodoro.activeSession.time_block_id) === Number(item.block.id))}
                  onFocusBlock={pomodoro ? (block) => void pomodoro.startFocusForTimeBlock(block) : null}
                  onOpenProject={onOpenProject}
                  onOpenProjectBoard={onOpenProjectBoard}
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
    </DndContext>}

    {editorState && <Dialog
      open
      mobile={isMobile}
      title={editorState.mode === 'create' ? 'Novo bloco de tempo' : 'Editar bloco de tempo'}
      subtitle={formattedDate}
      onClose={() => !editorState.saving && setEditorState(null)}
    >
      <form className="tb-editor-form" onSubmit={(event) => void handleSaveEditor(event)}>
        {activeProjects.length > 0 && <div className="tb-editor-time-row">
          <label>
            <span>Projeto vinculado (opcional)</span>
            <select
              value={editorState.projectId}
              onChange={(event) => setEditorState((current) => ({
                ...current,
                projectId: event.target.value,
                directoryId: '',
                error: '',
              }))}
            >
              <option value="">Sem projeto vinculado</option>
              {activeProjects.map((project) => <option key={project.id} value={project.id}>
                {project.title}
              </option>)}
            </select>
          </label>
          {selectedEditorProject?.directories?.length > 0 && <label>
            <span>Seção / tópico (opcional)</span>
            <select
              value={editorState.directoryId}
              onChange={(event) => setEditorState((current) => ({
                ...current,
                directoryId: event.target.value,
                error: '',
              }))}
            >
              <option value="">Todas as seções</option>
              {selectedEditorProject.directories.map((directory) => <option key={directory.id} value={directory.id}>
                {directory.name}
              </option>)}
            </select>
          </label>}
        </div>}

        <label>
          <span>Vincular tarefa ou lembrete específico (opcional)</span>
          <select
            value={editorState.taskId}
            onChange={(event) => {
              const nextTaskId = event.target.value
              const matched = linkableTasks.find((t) => String(t.id) === nextTaskId)
              const matchedProject = matched ? taskProjectLookup.get(matched.id) : null
              setEditorState((current) => {
                if (!current) return current
                const startMin = timeStringToMinutes(current.startTime) ?? 9 * 60
                const nextRange = matched && current.mode === 'create'
                  ? clampBlockRange(startMin, getDefaultDurationForTask(matched))
                  : null
                return {
                  ...current,
                  taskId: nextTaskId,
                  projectId: matchedProject ? String(matchedProject.projectId) : current.projectId,
                  directoryId: matchedProject?.directoryId ? String(matchedProject.directoryId) : current.directoryId,
                  endTime: nextRange ? minutesToTimeString(nextRange.end_minute) : current.endTime,
                  error: '',
                }
              })
            }}
          >
            <option value="">Bloco livre (sem tarefa vinculada)</option>
            {linkableTasks.map((task) => {
              const info = taskProjectLookup.get(task.id)
              const suffix = info
                ? ` (${info.projectTitle}${info.directoryName ? ` · ${info.directoryName}` : ''})`
                : (task.is_reminder ? '' : ' (projeto)')
              return <option key={task.id} value={task.id}>
                {task.title}{suffix}
              </option>
            })}
          </select>
        </label>

        <label>
          <span>{editorState.taskId || editorState.projectId ? 'Título personalizado (opcional)' : 'Título do bloco'}</span>
          <input
            type="text"
            maxLength={200}
            required={!editorState.taskId && !editorState.projectId && !editorState.directoryId}
            placeholder={editorState.taskId
              ? 'Deixe vazio para usar o nome da tarefa'
              : editorState.projectId
                ? 'Deixe vazio para usar o nome do projeto/seção'
                : 'Ex.: Foco profundo, Estudos, Almoço...'}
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

    <RoutineEditorDialog
      open={routineDialogOpen}
      mobile={isMobile}
      routine={routine}
      projects={projects}
      selectedDate={selectedDate}
      onClose={() => setRoutineDialogOpen(false)}
      onRoutineUpdated={async ({ reloadBlocks } = {}) => {
        await loadRoutine()
        if (reloadBlocks) {
          await loadBlocks(selectedDate)
          void pomodoro?.refreshTodayBlocks()
          onBlocksChanged?.()
        }
      }}
    />
  </section>
}
