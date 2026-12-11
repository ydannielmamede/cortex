import { useEffect, useRef, useState } from 'react'
import { DndContext, DragOverlay, KeyboardSensor, MouseSensor, TouchSensor, pointerWithin, rectIntersection, useDraggable, useDroppable, useSensor, useSensors } from '@dnd-kit/core'
import { sortableKeyboardCoordinates } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { addDays, addMonths, addWeeks, eachDayOfInterval, endOfMonth, endOfWeek, format, isSameMonth, startOfMonth, startOfWeek } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { CalendarDays, ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { resolveCalendarDrop } from '../../calendarDropActions.js'
import { useTaskEditor } from '../../components/TaskEditor/TaskEditorProvider.jsx'
import { IconText } from '../../components/ui/IconText.jsx'
import { useIsMobileViewport } from '../../hooks/useIsMobileViewport.js'
import { useTaskActions } from '../../hooks/useTaskActions.js'
import { getDropAnimationConfig, usePrefersReducedMotion, useTemporaryWillChange } from '../../motion.js'
import { api } from '../../services/api.js'
import { getAppNow } from '../../utils/appClock.js'

const MOBILE_WEEKDAY_LABELS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']

function CalendarAnimatedFrame({ view, periodKey, direction = 1, className = '', children }) {
  const willChangeStyle = useTemporaryWillChange(periodKey, '--duracao-media', 250)
  return <div
    className={`calendar ${view}${className ? ` ${className}` : ''} calendar-frame-enter`}
    style={{ '--calendar-dir': direction, ...willChangeStyle }}
  >
    {children}
  </div>
}

function CalendarDayCell({ dayKey, className, label, ariaCurrent, onClick, onKeyDown, children }) {
  const { isOver, setNodeRef } = useDroppable({ id: dayKey, data: { type: 'calendar-day' } })
  return <section
    ref={setNodeRef}
    className={`${className}${isOver ? ' drag-over' : ''}`}
    role="group"
    aria-label={label}
    aria-current={ariaCurrent}
    tabIndex={0}
    onClick={onClick}
    onKeyDown={onKeyDown}
  >
    {children}
  </section>
}

function CalendarTaskEvent({ item, task, color, onOpen, isDragging }) {
  const { attributes, listeners, setNodeRef, transform, isDragging: eventIsDragging } = useDraggable({
    id: item.id,
    data: { calendarEvent: item, task },
    disabled: !task,
  })
  const { onKeyDown: onDragKeyDown, ...otherListeners } = listeners || {}
  return <article
    ref={setNodeRef}
    className={`${item.completed ? 'calendar-event completed' : 'calendar-event'}${isDragging || eventIsDragging ? ' dragging' : ''}`}
    style={{
      '--event-color': color,
      transform: transform && !eventIsDragging ? CSS.Transform.toString(transform) : undefined,
    }}
    {...attributes}
    {...otherListeners}
    aria-label={task ? `Editar lembrete: ${item.title}` : undefined}
    onClick={(event) => {
      event.stopPropagation()
      if (task) onOpen(task.id)
    }}
    onKeyDown={(event) => {
      onDragKeyDown?.(event)
      if (event.defaultPrevented) return
      if (event.key === 'Enter' && task) {
        event.preventDefault()
        event.stopPropagation()
        onOpen(task.id)
      }
    }}
    title={task?.category?.name || 'Sem categoria'}
  >
    {item.time && <time>{item.time} </time>}{item.title}{item.completed ? ' ✓' : ''}
  </article>
}

function CalendarDragPreview({ drag }) {
  const task = drag.calendarEvent ? drag.task : drag.undatedTask
  const item = drag.calendarEvent || task
  if (!item) return null

  return <article
    className={`calendar-drag-preview${item.completed ? ' completed' : ''}`}
    style={{
      '--event-color': task?.category?.color || '#64748b',
      width: drag.rect?.width,
      height: drag.rect?.height,
    }}
    aria-hidden="true"
  >
    {item.time && <time>{item.time} </time>}{item.title}{item.completed ? ' ✓' : ''}
  </article>
}

export function CalendarView({ tasks, headingLevel = 'h2' }) {
  const { openTask, openNewTask } = useTaskEditor()
  const { saveTask } = useTaskActions()
  const shouldReduceMotion = usePrefersReducedMotion()
  const isMobile = useIsMobileViewport()
  const [month, setMonth] = useState(() => getAppNow())
  const [view, setView] = useState('month')
  const [selectedDayKey, setSelectedDayKey] = useState(() => format(getAppNow(), 'yyyy-MM-dd'))
  const [occurrences, setOccurrences] = useState([])
  const [draggingEventId, setDraggingEventId] = useState(null)
  const [activeCalendarDrag, setActiveCalendarDrag] = useState(null)
  const [calendarMessage, setCalendarMessage] = useState('')
  const navigationDirection = useRef(1)
  const suppressDayClickRef = useRef(false)
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 5 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
      keyboardCodes: { start: ['Space'], cancel: ['Escape'], end: ['Space'] },
    }),
  )

  function calendarCollisionDetection(args) {
    const collisionIsNotActiveTask = ({ id }) => id !== args.active.id
    const pointerCollisions = pointerWithin(args).filter(collisionIsNotActiveTask)
    if (pointerCollisions.length) return pointerCollisions
    return rectIntersection(args).filter(collisionIsNotActiveTask)
  }

  useEffect(() => {
    const start = view === 'month' ? startOfWeek(startOfMonth(month), { weekStartsOn: 0 }) : view === 'week' ? startOfWeek(month, { weekStartsOn: 0 }) : month
    const end = view === 'month' ? endOfWeek(endOfMonth(month), { weekStartsOn: 0 }) : view === 'week' ? endOfWeek(month, { weekStartsOn: 0 }) : month
    api(`/api/v1/recurrence/occurrences?start=${format(start, 'yyyy-MM-dd')}&end=${format(end, 'yyyy-MM-dd')}`)
      .then(setOccurrences)
      .catch(() => setOccurrences([]))
  }, [month, tasks, view])

  const start = view === 'month' ? startOfWeek(startOfMonth(month), { weekStartsOn: 0 }) : view === 'week' ? startOfWeek(month, { weekStartsOn: 0 }) : month
  const end = view === 'month' ? endOfWeek(endOfMonth(month), { weekStartsOn: 0 }) : view === 'week' ? endOfWeek(month, { weekStartsOn: 0 }) : month
  const days = eachDayOfInterval({ start, end })

  function movePeriod(direction) {
    navigationDirection.current = direction
    const nextMonth = view === 'month'
      ? addMonths(month, direction)
      : view === 'week'
        ? addWeeks(month, direction)
        : addDays(month, direction)
    setMonth(nextMonth)
    if (view === 'month') {
      const todayDate = getAppNow()
      setSelectedDayKey(isSameMonth(nextMonth, todayDate)
        ? format(todayDate, 'yyyy-MM-dd')
        : format(startOfMonth(nextMonth), 'yyyy-MM-dd'))
    }
  }

  const formattedMonth = format(month, 'MMMM yyyy', { locale: ptBR })
  const periodTitle = formattedMonth.charAt(0).toLocaleUpperCase('pt-BR') + formattedMonth.slice(1)
  const today = format(getAppNow(), 'yyyy-MM-dd')
  const isCompactMobileMonth = isMobile && view === 'month'
  const isMobileAgenda = isMobile && (view === 'week' || view === 'day')
  const selectedDayDate = new Date(`${selectedDayKey}T12:00:00`)
  const selectedDayOccurrences = occurrences.filter((item) => item.occurrence_date === selectedDayKey)
  const formattedSelectedDay = format(selectedDayDate, "EEEE, d 'de' MMMM", { locale: ptBR })
  const selectedDayLabel = formattedSelectedDay.charAt(0).toLocaleUpperCase('pt-BR') + formattedSelectedDay.slice(1)

  function openTaskForm(day) {
    openNewTask({
      source: 'calendar',
      dueDate: format(day, 'yyyy-MM-dd'),
    })
  }

  async function moveCalendarEvent(calendarEvent, dayKey) {
    suppressDayClickRef.current = true
    window.setTimeout(() => { suppressDayClickRef.current = false }, 0)
    if (!calendarEvent || calendarEvent.occurrence_date === dayKey) {
      setDraggingEventId(null)
      return
    }

    const dueAt = `${dayKey}T${calendarEvent.time || '00:00'}:00`
    setCalendarMessage('')
    try {
      if (calendarEvent.rule_id) {
        const occurrenceId = calendarEvent.id.replace(/^occurrence-/, '')
        await api(`/api/v1/recurrence/occurrences/${occurrenceId}`, {
          method: 'PATCH',
          body: JSON.stringify({ due_override: dueAt }),
        })
      } else {
        await saveTask(calendarEvent.task_id, { due_at: dueAt })
      }
      setOccurrences((current) => current.map((item) => item.id === calendarEvent.id
        ? { ...item, occurrence_date: dayKey }
        : item))
      setCalendarMessage(`Lembrete "${calendarEvent.title}" remarcado para ${format(new Date(`${dayKey}T12:00:00`), 'd MMM', { locale: ptBR })}.`)
    } catch (error) {
      setCalendarMessage(`Não foi possível remarcar "${calendarEvent.title}": ${error.message}`)
    } finally {
      setDraggingEventId(null)
    }
  }

  function finishCalendarDrag({ active, over }) {
    const action = resolveCalendarDrop(active.data.current, over?.data.current, over?.id)
    if (action?.type === 'move-event') {
      void moveCalendarEvent(action.calendarEvent, action.dayKey)
    } else {
      setDraggingEventId(null)
    }
  }

  const HeadingTag = headingLevel

  return <section className="home-calendar">
    <div className="board-toolbar">
      <HeadingTag className="section-heading-title"><IconText icon={CalendarDays}> Calendário</IconText></HeadingTag>
      <p className="calendar-period-title">{periodTitle}</p>
      <div className="calendar-controls">
        <div className="calendar-nav-group">
          <button type="button" className="calendar-nav-button" onClick={() => movePeriod(-1)} aria-label="Período anterior"><ChevronLeft className="ui-icon icon-tone-teal" aria-hidden="true" /></button>
          <button type="button" className="calendar-today-button" onClick={() => { navigationDirection.current = 0; setMonth(getAppNow()); setSelectedDayKey(today) }}>Hoje</button>
          <button type="button" className="calendar-nav-button" onClick={() => movePeriod(1)} aria-label="Próximo período"><ChevronRight className="ui-icon icon-tone-teal" aria-hidden="true" /></button>
        </div>
        {isMobile
          ? <div className="calendar-view-segments" role="group" aria-label="Visualização do calendário">
            {[
              { value: 'month', label: 'Mês' },
              { value: 'week', label: 'Semana' },
              { value: 'day', label: 'Dia' },
            ].map((option) => <button
              key={option.value}
              type="button"
              className={view === option.value ? 'active' : ''}
              aria-pressed={view === option.value}
              onClick={() => { navigationDirection.current = 1; setView(option.value) }}
            >{option.label}</button>)}
          </div>
          : <select aria-label="Visualização do calendário" value={view} onChange={(event) => { navigationDirection.current = 1; setView(event.target.value) }}>
            <option value="day">Dia</option>
            <option value="week">Semana</option>
            <option value="month">Mês</option>
          </select>}
      </div>
    </div>
    <DndContext
      sensors={sensors}
      collisionDetection={calendarCollisionDetection}
      onDragStart={({ active }) => {
        setDraggingEventId(String(active.id))
        setActiveCalendarDrag({
          ...active.data.current,
          rect: active.rect.current.initial,
        })
        setCalendarMessage('')
      }}
      onDragEnd={(event) => {
        finishCalendarDrag(event)
        setActiveCalendarDrag(null)
      }}
      onDragCancel={() => {
        setDraggingEventId(null)
        setActiveCalendarDrag(null)
      }}
    >
      <div className="calendar-workspace">
        <div className={`calendar-grid-panel${isCompactMobileMonth ? ' is-compact-mobile' : ''}${isMobileAgenda ? ' is-agenda-mobile' : ''}`}>
          {isCompactMobileMonth && <div className="calendar-weekday-header" aria-hidden="true">
            {MOBILE_WEEKDAY_LABELS.map((label) => <span key={label}>{label}</span>)}
          </div>}
          <div className="calendar-transition-container">
            <CalendarAnimatedFrame
              key={`${view}-${format(start, 'yyyy-MM-dd')}`}
              periodKey={`${view}-${format(start, 'yyyy-MM-dd')}`}
              direction={navigationDirection.current}
              view={view}
              className={isCompactMobileMonth ? 'calendar-mobile-compact' : isMobileAgenda ? 'calendar-mobile-agenda' : ''}
            >{days.map((day) => {
              const dayKey = format(day, 'yyyy-MM-dd')
              const isToday = dayKey === today
              const isSelected = isCompactMobileMonth && dayKey === selectedDayKey
              const dayOccurrences = occurrences.filter((item) => item.occurrence_date === dayKey)
              const weekdayShort = format(day, 'EEEE', { locale: ptBR }).slice(0, 3).replace(/^./, (letter) => letter.toLocaleUpperCase('pt-BR'))
              return <CalendarDayCell
                key={dayKey}
                dayKey={dayKey}
                className={`calendar-day${!isSameMonth(day, month) ? ' muted' : ''}${isToday ? ' today' : ''}${isSelected ? ' selected' : ''}${isMobileAgenda && dayOccurrences.length === 0 ? ' is-empty-agenda-day' : ''}`}
                label={isCompactMobileMonth
                  ? `${format(day, 'EEEE, d MMMM yyyy', { locale: ptBR })}${dayOccurrences.length ? `. ${dayOccurrences.length} lembrete${dayOccurrences.length > 1 ? 's' : ''}` : ''}. Toque para ver os lembretes deste dia.`
                  : `${format(day, 'EEEE, d MMMM yyyy', { locale: ptBR })}. Clique para criar um lembrete ou solte aqui para remarcar.`}
                ariaCurrent={isToday ? 'date' : undefined}
                onClick={() => {
                  if (suppressDayClickRef.current) return
                  if (isCompactMobileMonth) {
                    setSelectedDayKey(dayKey)
                    return
                  }
                  openTaskForm(day)
                }}
                onKeyDown={(event) => {
                  if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) {
                    event.preventDefault()
                    if (isCompactMobileMonth) {
                      setSelectedDayKey(dayKey)
                      return
                    }
                    openTaskForm(day)
                  }
                }}
              >
                {isCompactMobileMonth
                  ? <>
                    <span className="calendar-compact-day-number">{format(day, 'd')}</span>
                    {isToday && <span className="calendar-compact-today-tag">Hoje</span>}
                    {dayOccurrences.length > 0 && <div className="calendar-day-dots" aria-hidden="true">
                      {dayOccurrences.slice(0, 3).map((item) => {
                        const task = tasks.find((candidate) => candidate.id === item.task_id)
                        const color = task?.category?.color || '#4f46e5'
                        return <span
                          key={item.id}
                          className={`calendar-day-dot${item.completed ? ' completed' : ''}`}
                          style={{ '--event-color': color }}
                        />
                      })}
                      {dayOccurrences.length > 3 && <span className="calendar-day-dot-more">+{dayOccurrences.length - 3}</span>}
                    </div>}
                  </>
                  : <>
                    <div className="calendar-day-heading">
                      <h3>{`${weekdayShort} ${format(day, 'd')}`}{isToday && <span className="today-label">Hoje</span>}</h3>
                      {isMobileAgenda && <button
                        type="button"
                        className="calendar-day-add-button"
                        aria-label={`Novo lembrete em ${format(day, 'd MMMM', { locale: ptBR })}`}
                        onClick={(event) => {
                          event.stopPropagation()
                          openTaskForm(day)
                        }}
                      ><Plus className="ui-icon" aria-hidden="true" /></button>}
                    </div>
                    {dayOccurrences.map((item) => {
                      const task = tasks.find((candidate) => candidate.id === item.task_id)
                      const color = task?.category?.color || '#4f46e5'
                      return <CalendarTaskEvent
                        key={item.id}
                        item={item}
                        task={task}
                        color={color}
                        onOpen={openTask}
                        isDragging={draggingEventId === item.id}
                      />
                    })}
                  </>}
              </CalendarDayCell>
            })}</CalendarAnimatedFrame>
          </div>
          {isCompactMobileMonth && <div className="calendar-selected-day-panel" aria-live="polite">
            <div className="calendar-selected-day-header">
              <div className="calendar-selected-day-title">
                <h3>{selectedDayLabel}</h3>
                {selectedDayKey === today && <span className="today-label">Hoje</span>}
              </div>
              <button type="button" className="calendar-selected-day-add" onClick={() => openTaskForm(selectedDayDate)}>
                <IconText icon={Plus}> Novo lembrete</IconText>
              </button>
            </div>
            {selectedDayOccurrences.length === 0
              ? <p className="calendar-selected-day-empty">Nenhum lembrete para este dia.</p>
              : <div className="calendar-selected-day-list">
                {selectedDayOccurrences.map((item) => {
                  const task = tasks.find((candidate) => candidate.id === item.task_id)
                  const color = task?.category?.color || '#4f46e5'
                  return <button
                    key={item.id}
                    type="button"
                    className={`calendar-selected-day-item${item.completed ? ' completed' : ''}`}
                    style={{ '--event-color': color }}
                    disabled={!task}
                    onClick={() => { if (task) openTask(task.id) }}
                  >
                    <span className="calendar-selected-day-item-main">
                      <strong>{item.title}{item.completed ? ' ✓' : ''}</strong>
                      {(item.time || task?.category?.name) && <small>
                        {[item.time, task?.category?.name].filter(Boolean).join(' · ')}
                      </small>}
                    </span>
                  </button>
                })}
              </div>}
          </div>}
        </div>
      </div>
      <DragOverlay dropAnimation={getDropAnimationConfig(shouldReduceMotion)}>
        {activeCalendarDrag && <CalendarDragPreview drag={activeCalendarDrag} />}
      </DragOverlay>
    </DndContext>
    {calendarMessage && <p className="calendar-action-message" role="status" aria-live="polite">{calendarMessage}</p>}
  </section>
}
