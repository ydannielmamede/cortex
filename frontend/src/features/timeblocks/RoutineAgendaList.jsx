import { useMemo, useState } from 'react'
import {
  CalendarClock,
  Check,
  ChevronDown,
  ChevronUp,
  Clock3,
  Pencil,
  Timer,
} from 'lucide-react'
import {
  DAY_PERIODS,
  formatDurationLabel,
  selectNowAndUpcoming,
} from './timeBlocks.js'
import { formatCycleCount, formatFocusedMinutes } from '../pomodoro/pomodoro.js'

function formatRemainingText(minutes) {
  if (!minutes || minutes <= 0) return 'encerrando'
  return `faltam ${formatDurationLabel(minutes)}`
}

function formatUntilText(minutes) {
  if (!minutes || minutes <= 0) return 'agora'
  return `em ${formatDurationLabel(minutes)}`
}

export function RoutineAgendaList({
  agendaItems = [],
  isToday = false,
  loading = false,
  busyKey = null,
  focusedBlockId = null,
  onToggleBlockComplete,
  onToggleReminderComplete,
  onFocusBlock,
  onEditBlock,
  onOpenReminder,
}) {
  const [showPastOverride, setShowPastOverride] = useState(null)

  const snapshot = useMemo(() => selectNowAndUpcoming(agendaItems, { limit: 2 }), [agendaItems])
  const pastItems = useMemo(
    () => agendaItems.filter((item) => item.temporalState === 'past'),
    [agendaItems],
  )
  const hasCurrentOrUpcoming = useMemo(
    () => agendaItems.some((item) => item.temporalState !== 'past'),
    [agendaItems],
  )

  // Em "Hoje", oculta automaticamente itens já passados se ainda restar rotina no dia,
  // mantendo foco no "agora" e no que vem a seguir.
  const hidingPast = isToday && pastItems.length > 0 && hasCurrentOrUpcoming
    ? (showPastOverride === null ? true : !showPastOverride)
    : false

  const visibleItems = useMemo(
    () => (hidingPast ? agendaItems.filter((item) => item.temporalState !== 'past') : agendaItems),
    [agendaItems, hidingPast],
  )

  const groupedByPeriod = useMemo(() => {
    return DAY_PERIODS
      .map((period) => ({
        ...period,
        items: visibleItems.filter((item) => item.period === period.id),
      }))
      .filter((group) => group.items.length > 0)
  }, [visibleItems])

  if (loading) {
    return <div className="routine-agenda-empty" aria-busy="true">Carregando rotina do dia…</div>
  }

  if (agendaItems.length === 0) {
    return <div className="routine-agenda-empty">
      <Clock3 className="ui-icon" aria-hidden="true" />
      <p>Nenhuma atividade agendada para este dia.</p>
      <span>Clique em <strong>Novo bloco</strong> ou abra <strong>Rotina</strong> para configurar seus horários.</span>
    </div>
  }

  const progressPercent = snapshot.totalCount > 0
    ? Math.round((snapshot.completedCount / snapshot.totalCount) * 100)
    : 0

  return <div className="routine-agenda">
    {isToday && <section className="routine-now-card" aria-label="Atividade atual da rotina">
      <div className="routine-now-main">
        {snapshot.current ? <>
          <div className="routine-now-eyebrow">
            <span className="routine-live-dot" aria-hidden="true" />
            <span>Agora</span>
            <span className="routine-now-time">{snapshot.current.timeLabel}</span>
            {snapshot.current.kind === 'block' && <span className="routine-now-remaining">
              · {formatRemainingText(snapshot.current.remainingMinutes)}
            </span>}
          </div>
          <h3 className="routine-now-title">{snapshot.current.title}</h3>
          {snapshot.current.notes && <p className="routine-now-notes">{snapshot.current.notes}</p>}
          {snapshot.current.kind === 'block' && <div className="routine-now-progress" aria-hidden="true">
            <span style={{ width: `${snapshot.current.progressPercent}%`, background: snapshot.current.color }} />
          </div>}
        </> : snapshot.upcoming.length > 0 ? <>
          <div className="routine-now-eyebrow">
            <Clock3 className="ui-icon" aria-hidden="true" />
            <span>Próxima atividade</span>
            <span className="routine-now-remaining">· {formatUntilText(snapshot.upcoming[0].minutesUntilStart)}</span>
          </div>
          <h3 className="routine-now-title">{snapshot.upcoming[0].timeLabel} · {snapshot.upcoming[0].title}</h3>
        </> : <>
          <div className="routine-now-eyebrow">
            <Check className="ui-icon" aria-hidden="true" />
            <span>Rotina do dia encerrada</span>
          </div>
          <h3 className="routine-now-title">Todas as faixas de horário de hoje já passaram</h3>
        </>}
      </div>

      <div className="routine-now-side">
        {snapshot.totalCount > 0 && <div className="routine-day-progress">
          <div className="routine-day-progress-text">
            <strong>{snapshot.completedCount}/{snapshot.totalCount}</strong>
            <span>blocos feitos hoje</span>
          </div>
          <div className="routine-day-progress-bar" aria-hidden="true">
            <span style={{ width: `${progressPercent}%` }} />
          </div>
        </div>}

        <div className="routine-now-actions">
          {snapshot.current?.kind === 'block' && <>
            <button
              type="button"
              className={`routine-now-check-btn${snapshot.current.completed ? ' is-done' : ''}`}
              disabled={busyKey === snapshot.current.key}
              onClick={() => onToggleBlockComplete?.(snapshot.current.block)}
            >
              <Check className="ui-icon" aria-hidden="true" />
              <span>{snapshot.current.completed ? 'Feito' : 'Marcar feito'}</span>
            </button>
            {onFocusBlock && <button
              type="button"
              className="routine-now-focus-btn"
              disabled={busyKey === snapshot.current.key}
              onClick={() => onFocusBlock(snapshot.current.block)}
            >
              <Timer className="ui-icon" aria-hidden="true" />
              <span>{focusedBlockId === snapshot.current.id ? 'Focando' : 'Focar'}</span>
            </button>}
          </>}
        </div>
      </div>
    </section>}

    {isToday && pastItems.length > 0 && hasCurrentOrUpcoming && <div className="routine-past-bar">
      <button
        type="button"
        className="routine-past-toggle"
        onClick={() => setShowPastOverride((current) => (current === null ? true : !current))}
      >
        {hidingPast
          ? <><ChevronDown className="ui-icon" aria-hidden="true" /> Mostrar {pastItems.length} {pastItems.length === 1 ? 'atividade anterior' : 'atividades anteriores'}</>
          : <><ChevronUp className="ui-icon" aria-hidden="true" /> Ocultar {pastItems.length} {pastItems.length === 1 ? 'atividade anterior' : 'atividades anteriores'}</>}
      </button>
      <span className="routine-past-summary">
        {pastItems.filter((item) => item.completed).length}/{pastItems.length} concluídas antes de agora
      </span>
    </div>}

    <div className="routine-periods">
      {groupedByPeriod.map((group) => <section key={group.id} className="routine-period-group" aria-label={`Turno da ${group.label}`}>
        <header className="routine-period-header">
          <h3>{group.label}</h3>
          <span>{group.rangeLabel}</span>
        </header>
        <div className="routine-period-list">
          {group.items.map((item) => {
            const isActive = item.temporalState === 'active'
            const isPast = item.temporalState === 'past'
            const isBusy = busyKey === item.key
            const isFocused = item.kind === 'block' && Number(focusedBlockId) === Number(item.id)

            return <article
              key={item.key}
              className={`routine-agenda-row is-${item.kind}${isActive ? ' is-active' : ''}${isPast ? ' is-past' : ''}${item.completed ? ' is-completed' : ''}`}
              style={{ '--item-accent': item.color }}
            >
              <button
                type="button"
                className={`today-task-complete routine-row-check${item.completed ? ' completed' : ''}`}
                aria-label={`${item.completed ? 'Reabrir' : 'Concluir'} ${item.title}`}
                aria-pressed={item.completed}
                disabled={isBusy}
                onClick={() => {
                  if (item.kind === 'block') {
                    onToggleBlockComplete?.(item.block)
                  } else {
                    onToggleReminderComplete?.(item)
                  }
                }}
              >
                <span><Check className="ui-icon" aria-hidden="true" /></span>
              </button>

              <div className="routine-row-time">
                <strong>{item.timeLabel}</strong>
                <span>
                  {item.kind === 'block'
                    ? formatDurationLabel(item.durationMinutes)
                    : 'Marco'}
                </span>
              </div>

              <div className="routine-row-body">
                <div className="routine-row-title-line">
                  {item.kind === 'reminder' && <CalendarClock className="ui-icon routine-row-pin-icon" aria-hidden="true" />}
                  <span className="routine-row-title">{item.title}</span>
                  {isActive && <span className="routine-active-pill">Agora</span>}
                  {item.kind === 'block' && item.block.completed_pomodoro_cycles > 0 && <span className="tb-cycles-pill is-done">
                    <Timer className="ui-icon" aria-hidden="true" />
                    {`${item.block.completed_pomodoro_cycles}/${item.block.planned_pomodoro_cycles} ciclos${item.block.focused_minutes > 0 ? ` · ${formatFocusedMinutes(item.block.focused_minutes)}` : ''}`}
                  </span>}
                  {item.kind === 'block' && item.block.completed_pomodoro_cycles === 0 && isActive && item.block.planned_pomodoro_cycles > 0 && <span className="tb-cycles-pill">
                    <Timer className="ui-icon" aria-hidden="true" />
                    {formatCycleCount(item.block.planned_pomodoro_cycles)}
                  </span>}
                </div>
                {item.notes && <p className="routine-row-notes">{item.notes}</p>}
              </div>

              <div className="routine-row-actions">
                {item.kind === 'block' && onFocusBlock && <button
                  type="button"
                  className={`tb-block-focus-btn${isFocused ? ' is-active' : ''}`}
                  disabled={isBusy}
                  onClick={() => onFocusBlock(item.block)}
                >
                  <Timer className="ui-icon" aria-hidden="true" />
                  <span>{isFocused ? 'Focando' : 'Focar'}</span>
                </button>}
                <button
                  type="button"
                  className="tb-block-icon-btn"
                  aria-label={`Editar ${item.title}`}
                  title="Editar"
                  disabled={isBusy}
                  onClick={() => {
                    if (item.kind === 'block') {
                      onEditBlock?.(item.block)
                    } else {
                      onOpenReminder?.(item.id)
                    }
                  }}
                >
                  <Pencil className="ui-icon" aria-hidden="true" />
                </button>
              </div>
            </article>
          })}
        </div>
      </section>)}
    </div>
  </div>
}
