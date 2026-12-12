import { useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowRight, CalendarClock, Clock3, Sparkles } from 'lucide-react'
import { useTaskEditor } from '../../components/TaskEditor/TaskEditorProvider.jsx'
import { api } from '../../services/api.js'
import { getAppNow, subscribeAppClock } from '../../utils/appClock.js'
import { localDateToday } from '../../utils/dates.js'
import {
  buildDayAgendaItems,
  formatDurationLabel,
  getTimedRemindersForDate,
  isoWeekdayFromDateString,
  resolveProjectContextForBlock,
  selectNowAndUpcoming,
} from '../timeblocks/timeBlocks.js'
import { ProjectSectionPicker } from '../timeblocks/ProjectSectionPicker.jsx'

function formatRemainingLabel(minutes) {
  if (!minutes || minutes <= 0) return 'encerrando'
  return `faltam ${formatDurationLabel(minutes)}`
}

function formatUntilLabel(minutes) {
  if (!minutes || minutes <= 0) return 'agora'
  return `em ${formatDurationLabel(minutes)}`
}

export function HomeRoutineNow({
  tasks = [],
  projects = [],
  onOpenRoutine,
  onOpenProject,
  onOpenProjectBoard,
}) {
  const { openTask } = useTaskEditor()
  const [blocks, setBlocks] = useState([])
  const [occurrences, setOccurrences] = useState(null)
  const [dayNote, setDayNote] = useState('')
  const [loaded, setLoaded] = useState(false)
  const [nowMinute, setNowMinute] = useState(() => {
    const now = getAppNow()
    return now.getHours() * 60 + now.getMinutes()
  })

  const today = localDateToday()
  const todayWeekday = useMemo(() => isoWeekdayFromDateString(today), [today])

  useEffect(() => {
    function syncNow() {
      const now = getAppNow()
      setNowMinute(now.getHours() * 60 + now.getMinutes())
    }
    const timer = window.setInterval(syncNow, 30_000)
    const unsubscribe = subscribeAppClock(syncNow)
    return () => {
      window.clearInterval(timer)
      unsubscribe()
    }
  }, [])

  const loadTodayRoutine = useCallback(async () => {
    try {
      const [blocksData, occData, routineData] = await Promise.all([
        api(`/api/v1/time-blocks?date=${encodeURIComponent(today)}`),
        api(`/api/v1/recurrence/occurrences?start=${encodeURIComponent(today)}&end=${encodeURIComponent(today)}`).catch(() => null),
        api('/api/v1/routine').catch(() => null),
      ])
      setBlocks(Array.isArray(blocksData) ? blocksData : [])
      setOccurrences(occData)
      const note = routineData?.day_notes?.find((item) => item.weekday === todayWeekday)?.note || ''
      setDayNote(note)
    } catch {
      // Mantém a tela inicial utilizável caso a consulta falhe.
    } finally {
      setLoaded(true)
    }
  }, [today, todayWeekday])

  useEffect(() => {
    void loadTodayRoutine()
  }, [loadTodayRoutine, tasks])

  const timedReminders = useMemo(
    () => getTimedRemindersForDate(tasks, today, occurrences),
    [tasks, today, occurrences],
  )
  const agendaItems = useMemo(
    () => buildDayAgendaItems(blocks, timedReminders, { dayRelation: 'today', nowMinute }),
    [blocks, timedReminders, nowMinute],
  )
  const snapshot = useMemo(() => selectNowAndUpcoming(agendaItems, { limit: 2 }), [agendaItems])

  if (!loaded) return null
  if (agendaItems.length === 0 && !dayNote) return null

  const current = snapshot.current
  const currentProjectContext = current?.kind === 'block'
    ? resolveProjectContextForBlock(current.block, projects)
    : null

  return <section className="home-routine-strip" aria-label="Agora na sua rotina">
    <div className="home-routine-main">
      <div className="home-routine-top">
        <span className="home-routine-badge">
          {current ? <span className="routine-live-dot" aria-hidden="true" /> : <Clock3 className="ui-icon" aria-hidden="true" />}
          <span>{current ? 'Agora na rotina' : 'Rotina de hoje'}</span>
        </span>
        {snapshot.totalCount > 0 && <span className="home-routine-count">
          {snapshot.completedCount}/{snapshot.totalCount} feitos
        </span>}
        <button type="button" className="home-routine-open-btn" onClick={() => onOpenRoutine?.()}>
          <span>Ver rotina</span>
          <ArrowRight className="ui-icon" aria-hidden="true" />
        </button>
      </div>

      {current ? <div className="home-routine-current">
        <div className="home-routine-current-info">
          <div className="home-routine-time-line">
            <span className="home-routine-dot" style={{ background: current.color }} aria-hidden="true" />
            <strong>{current.timeLabel}</strong>
            {current.kind === 'block' && <span>· {formatRemainingLabel(current.remainingMinutes)}</span>}
          </div>
          <h2 className="home-routine-title">{current.title}</h2>
          {currentProjectContext && <div className="routine-project-link-bar">
            <ProjectSectionPicker
              projectContext={currentProjectContext}
              projects={projects}
              onOpenProject={onOpenProject}
              onOpenProjectBoard={onOpenProjectBoard}
            />
            {currentProjectContext.nextTask ? <button
              type="button"
              className="routine-next-task-btn"
              onClick={() => openTask(currentProjectContext.nextTask.id)}
            >
              <span>Próxima: <strong>{currentProjectContext.nextTask.title}</strong></span>
              {currentProjectContext.openCount > 1 && <span className="routine-open-more">+{currentProjectContext.openCount - 1}</span>}
            </button> : <span className="routine-next-task-empty">Sem tarefas abertas</span>}
          </div>}
          {current.kind === 'block' && <div className="routine-now-progress home-routine-progress" aria-hidden="true">
            <span style={{ width: `${current.progressPercent}%`, background: current.color }} />
          </div>}
        </div>
      </div> : snapshot.upcoming.length > 0 ? <div className="home-routine-current">
        <div className="home-routine-current-info">
          <div className="home-routine-time-line">
            <span>Próxima atividade · {formatUntilLabel(snapshot.upcoming[0].minutesUntilStart)}</span>
          </div>
          <h2 className="home-routine-title">{snapshot.upcoming[0].timeLabel} · {snapshot.upcoming[0].title}</h2>
        </div>
      </div> : <div className="home-routine-current">
        <div className="home-routine-current-info">
          <h2 className="home-routine-title">
            {dayNote ? 'Dia livre na rotina' : 'Todas as atividades de hoje já passaram'}
          </h2>
        </div>
      </div>}

      {dayNote && <p className="home-routine-note">
        <Sparkles className="ui-icon" aria-hidden="true" />
        <span>{dayNote}</span>
      </p>}
    </div>

    {snapshot.upcoming.length > 0 && <div className="home-routine-upcoming" aria-label="Próximas atividades">
      <span className="home-routine-upcoming-label">A seguir</span>
      <ul className="home-routine-upcoming-list">
        {snapshot.upcoming.map((item) => <li key={item.key} className="home-routine-upcoming-item">
          <span className="home-routine-dot" style={{ background: item.color }} aria-hidden="true" />
          <span className="home-routine-upcoming-time">{item.timeLabel}</span>
          <span className="home-routine-upcoming-title">
            {item.kind === 'reminder' && <CalendarClock className="ui-icon" aria-hidden="true" />}
            {item.title}
          </span>
        </li>)}
      </ul>
    </div>}
  </section>
}
