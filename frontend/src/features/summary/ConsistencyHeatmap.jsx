import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { formatFocusedMinutes } from '../pomodoro/pomodoro.js'

const WEEKDAY_ROWS = ['Seg', '', 'Qua', '', 'Sex', '', 'Dom']

function buildWeeks(points = []) {
  if (!points.length) return []
  const weeks = []
  let currentWeek = new Array(7).fill(null)

  for (const point of points) {
    const weekday = Number(point.weekday)
    if (weekday === 0 && currentWeek.some(Boolean)) {
      weeks.push(currentWeek)
      currentWeek = new Array(7).fill(null)
    }
    currentWeek[weekday] = point
  }
  if (currentWeek.some(Boolean)) {
    weeks.push(currentWeek)
  }
  return weeks
}

function formatDayTooltip(point) {
  const parsed = new Date(`${point.date}T12:00:00`)
  const dateLabel = format(parsed, "dd/MM (EEE)", { locale: ptBR }).replace(/\./g, '')
  const parts = []
  if (point.completed_tasks > 0) {
    parts.push(`${point.completed_tasks} ${point.completed_tasks === 1 ? 'concluída' : 'concluídas'}`)
  }
  if (point.focused_minutes > 0) {
    parts.push(`${formatFocusedMinutes(point.focused_minutes)} focados`)
  }
  if (!parts.length) return `${dateLabel}: sem atividade`
  return `${dateLabel}: ${parts.join(' · ')}`
}

export function ConsistencyHeatmap({ heatmap }) {
  if (!heatmap || !Array.isArray(heatmap.points) || heatmap.points.length === 0) {
    return null
  }

  const weeks = buildWeeks(heatmap.points)
  let previousMonth = ''
  const weekLabels = weeks.map((week) => {
    const first = week.find(Boolean)
    if (!first) return ''
    const monthKey = first.date.slice(0, 7)
    if (monthKey === previousMonth) return ''
    previousMonth = monthKey
    const label = format(new Date(`${first.date}T12:00:00`), 'MMM', { locale: ptBR }).replace(/\./g, '')
    return label.charAt(0).toLocaleUpperCase('pt-BR') + label.slice(1)
  })

  return <section className="summary-panel" aria-labelledby="summary-heatmap-heading">
    <div className="summary-section-header">
      <div>
        <h2 id="summary-heatmap-heading">Consistência (últimos {heatmap.days} dias)</h2>
        <p className="summary-panel-sub">
          {heatmap.active_days > 0
            ? `${heatmap.active_days} ${heatmap.active_days === 1 ? 'dia ativo' : 'dias ativos'} · ${heatmap.total_completed} concluídas · ${formatFocusedMinutes(heatmap.total_focused_minutes)} focados · maior sequência: ${heatmap.longest_streak}d`
            : 'Conclua tarefas ou ciclos do Pomodoro para preencher seu mapa de consistência.'}
        </p>
      </div>
    </div>

    <div className="heatmap-scroll">
      <div className="heatmap-grid-wrap" role="img" aria-label={`Mapa de consistência dos últimos ${heatmap.days} dias com ${heatmap.active_days} dias ativos`}>
        <div className="heatmap-weekdays" aria-hidden="true">
          <span className="heatmap-month-spacer" />
          {WEEKDAY_ROWS.map((label, index) => <span key={index}>{label}</span>)}
        </div>
        <div className="heatmap-weeks">
          {weeks.map((week, weekIndex) => <div key={weekIndex} className="heatmap-week-col">
            <span className="heatmap-month-label" aria-hidden="true">{weekLabels[weekIndex]}</span>
            {week.map((point, rowIndex) => (
              point
                ? <span
                  key={point.date}
                  className={`heatmap-cell level-${point.level}`}
                  title={formatDayTooltip(point)}
                />
                : <span key={`pad-${weekIndex}-${rowIndex}`} className="heatmap-cell is-empty-slot" aria-hidden="true" />
            ))}
          </div>)}
        </div>
      </div>
    </div>

    <div className="heatmap-legend" aria-hidden="true">
      <span>Menos</span>
      <span className="heatmap-cell level-0" />
      <span className="heatmap-cell level-1" />
      <span className="heatmap-cell level-2" />
      <span className="heatmap-cell level-3" />
      <span className="heatmap-cell level-4" />
      <span>Mais</span>
    </div>
  </section>
}
