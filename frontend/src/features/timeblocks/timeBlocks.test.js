import { describe, expect, it } from 'vitest'
import {
  blockMatchesProjectFilter,
  buildDayAgendaItems,
  buildDayProjectChips,
  buildTaskProjectLookup,
  clampBlockRange,
  computeBlockLayout,
  computeDayBlockSummary,
  findActiveOrNextBlock,
  formatDurationLabel,
  formatWeekdaysSummary,
  getBlockAccentColor,
  getDefaultDurationForTask,
  getTimedRemindersForDate,
  isoWeekdayFromDateString,
  minutesToTimeString,
  resolveProjectContextForBlock,
  selectNowAndUpcoming,
  selectTimeBlockQueue,
  suggestNextStartMinute,
  timeStringToMinutes,
} from './timeBlocks.js'

describe('timeBlocks helpers', () => {
  it('converte minutos e horários HH:MM corretamente', () => {
    expect(minutesToTimeString(540)).toBe('09:00')
    expect(minutesToTimeString(570)).toBe('09:30')
    expect(minutesToTimeString(1440)).toBe('24:00')
    expect(timeStringToMinutes('09:30')).toBe(570)
    expect(timeStringToMinutes('24:00')).toBe(1440)
    expect(timeStringToMinutes('25:00')).toBeNull()
    expect(formatDurationLabel(45)).toBe('45 min')
    expect(formatDurationLabel(90)).toBe('1h 30m')
  })

  it('usa estimated_minutes arredondado como duração padrão ou 60 min', () => {
    expect(getDefaultDurationForTask({ estimated_minutes: 0 })).toBe(60)
    expect(getDefaultDurationForTask({ estimated_minutes: 45 })).toBe(45)
    expect(getDefaultDurationForTask({ estimated_minutes: 10 })).toBe(15)
    expect(getDefaultDurationForTask({ estimated_minutes: 300 })).toBe(240)
  })

  it('mantém blocos dentro do dia e sugere próximo horário livre sem sobreposição', () => {
    expect(clampBlockRange(1410, 60)).toEqual({ start_minute: 1380, end_minute: 1440 })

    const existing = [
      { id: 1, start_minute: 540, end_minute: 600 },
      { id: 2, start_minute: 600, end_minute: 660 },
    ]
    expect(suggestNextStartMinute(existing, 540, 60)).toEqual({ start_minute: 660, end_minute: 720 })
  })

  it('posiciona blocos sobrepostos lado a lado e resume carga planejada/concluída', () => {
    const blocks = [
      { id: 1, start_minute: 540, end_minute: 630, has_conflict: true, task: { status: 'Concluído' } },
      { id: 2, start_minute: 570, end_minute: 660, has_conflict: true, task: { status: 'A fazer' } },
      { id: 3, start_minute: 720, end_minute: 780, has_conflict: false, task: null },
    ]
    const layout = computeBlockLayout(blocks)
    expect(layout[0]).toMatchObject({ column: 0, columnCount: 2 })
    expect(layout[1]).toMatchObject({ column: 1, columnCount: 2 })
    expect(layout[2]).toMatchObject({ column: 0, columnCount: 1 })

    expect(computeDayBlockSummary(blocks)).toEqual({
      count: 3,
      completedCount: 1,
      totalMinutes: 240,
      completedMinutes: 90,
      conflictCount: 2,
    })
  })

  it('ordena fila de foco sem lembretes e extrai lembretes com hora marcada', () => {
    const tasks = [
      { id: 1, title: 'Projeto', is_project: true, status: 'A fazer' },
      { id: 2, title: 'Comum', is_project: false, is_reminder: true, status: 'A fazer', eisenhower_quadrant: null, due_at: '2026-12-08T14:30:00' },
      { id: 3, title: 'Dia todo', is_project: false, is_reminder: true, status: 'A fazer', eisenhower_quadrant: 'Q2', due_at: '2026-12-08T00:00:00' },
      { id: 4, title: 'Urgente', is_project: false, is_reminder: false, status: 'A fazer', eisenhower_quadrant: 'Q1', due_at: null },
      { id: 5, title: 'Dormir', is_project: false, is_reminder: true, is_recurring: true, status: 'A fazer', due_at: null },
    ]
    expect(selectTimeBlockQueue(tasks).map((item) => item.id)).toEqual([4])
    expect(getTimedRemindersForDate(tasks, '2026-12-08')).toEqual([
      { id: 2, key: 'task-2', occurrenceId: null, title: 'Comum', startMinute: 870, timeLabel: '14:30', color: '#6366f1', completed: false },
    ])
  })

  it('extrai lembretes recorrentes com horário a partir de ocorrências e formata dias da rotina', () => {
    const tasks = [
      { id: 10, title: 'Saída para o Senac', is_reminder: true, category: { color: '#0EA5E9' } },
    ]
    const occurrences = [
      { id: 'occurrence-5', task_id: 10, title: 'Saída para o Senac', occurrence_date: '2026-12-14', time: '13:50', completed: false },
    ]
    expect(getTimedRemindersForDate(tasks, '2026-12-14', occurrences)).toEqual([
      { id: 10, key: 'occurrence-5', occurrenceId: 5, title: 'Saída para o Senac', startMinute: 830, timeLabel: '13:50', color: '#0EA5E9', completed: false },
    ])
    expect(isoWeekdayFromDateString('2026-12-14')).toBe(1)
    expect(isoWeekdayFromDateString('2026-12-20')).toBe(7)
    expect(formatWeekdaysSummary([1, 2, 3, 4, 5])).toBe('Seg–Sex')
    expect(formatWeekdaysSummary([6])).toBe('Sáb')
    expect(getBlockAccentColor({ routine_color: '#10B981' })).toBe('#10B981')
  })

  it('combina blocos e marcos em agenda cronológica e identifica item atual e próximos', () => {
    const blocks = [
      { id: 1, display_title: 'Almoço', start_minute: 780, end_minute: 820, is_completed: true, routine_color: '#16A34A' },
      { id: 2, display_title: 'Curso técnico', start_minute: 840, end_minute: 1080, is_completed: false, routine_color: '#0284C7' },
      { id: 3, display_title: 'Curso Full Stack', start_minute: 1080, end_minute: 1260, is_completed: false, routine_color: '#0284C7' },
    ]
    const reminders = [
      { id: 10, key: 'occurrence-5', occurrenceId: 5, title: 'Saída para o Senac', startMinute: 830, timeLabel: '13:50', color: '#0EA5E9', completed: false },
    ]

    // Às 15:00 (900 min): Almoço e Saída já passaram, Curso técnico está ativo (25%), Full Stack é próximo
    const items = buildDayAgendaItems(blocks, reminders, { dayRelation: 'today', nowMinute: 900 })
    expect(items.map((item) => item.title)).toEqual([
      'Almoço',
      'Saída para o Senac',
      'Curso técnico',
      'Curso Full Stack',
    ])
    expect(items[0].temporalState).toBe('past')
    expect(items[1].temporalState).toBe('past')
    expect(items[2].temporalState).toBe('active')
    expect(items[2].progressPercent).toBe(25)
    expect(items[2].remainingMinutes).toBe(180)
    expect(items[3].temporalState).toBe('upcoming')
    expect(items[3].period).toBe('evening')

    const snapshot = selectNowAndUpcoming(items, { limit: 2 })
    expect(snapshot.current?.title).toBe('Curso técnico')
    expect(snapshot.upcoming.map((item) => item.title)).toEqual(['Curso Full Stack'])
    expect(snapshot.completedCount).toBe(1)
    expect(snapshot.totalCount).toBe(3)
  })

  it('encontra bloco ativo ou próximo bloco do dia', () => {
    const blocks = [
      { id: 1, start_minute: 540, end_minute: 600, display_title: 'Estudo' },
      { id: 2, start_minute: 660, end_minute: 720, display_title: 'Revisão' },
    ]
    expect(findActiveOrNextBlock(blocks, 560)?.kind).toBe('active')
    expect(findActiveOrNextBlock(blocks, 560)?.block.id).toBe(1)
    expect(findActiveOrNextBlock(blocks, 610)?.kind).toBe('next')
    expect(findActiveOrNextBlock(blocks, 610)?.block.id).toBe(2)
    expect(findActiveOrNextBlock(blocks, 800)).toBeNull()
  })

  it('resolve contexto de projeto e próxima tarefa da seção vinculada ao bloco de rotina', () => {
    const projects = [
      {
        id: 7,
        title: 'Senac',
        project_color: '#0EA5E9',
        tasks: [],
        directories: [
          {
            id: 71,
            name: 'Curso Técnico',
            tasks: [{ id: 101, title: 'Lab de redes', status: 'A fazer', priority: 'média', due_at: null }],
          },
          {
            id: 72,
            name: 'Curso Full Stack',
            tasks: [
              { id: 201, title: 'Revisar CSS', status: 'Concluído', priority: 'alta', due_at: null },
              { id: 202, title: 'API de login', status: 'Em andamento', priority: 'média', due_at: '2026-12-16T00:00:00' },
              { id: 203, title: 'Criar README', status: 'A fazer', priority: 'baixa', due_at: null },
            ],
          },
        ],
      },
    ]

    const context = resolveProjectContextForBlock(
      { routine_project_id: 7, routine_directory_id: 72 },
      projects,
    )
    expect(context).toMatchObject({
      projectId: 7,
      projectTitle: 'Senac',
      directoryId: 72,
      directoryName: 'Curso Full Stack',
      openCount: 2,
    })
    expect(context.nextTask?.id).toBe(202)
    expect(context.openTasks.map((task) => task.id)).toEqual([202, 203])

    const lookup = buildTaskProjectLookup(projects)
    expect(lookup.get(202)).toMatchObject({ projectId: 7, projectTitle: 'Senac', directoryName: 'Curso Full Stack' })

    const chips = buildDayProjectChips([{ id: 1, routine_project_id: 7 }], projects)
    expect(chips).toEqual([{ id: 7, title: 'Senac', color: '#0EA5E9', openCount: 3, blockCount: 1 }])
    expect(blockMatchesProjectFilter({ routine_project_id: 7 }, '7', lookup)).toBe(true)
    expect(blockMatchesProjectFilter({ routine_project_id: 8 }, '7', lookup)).toBe(false)
    expect(blockMatchesProjectFilter({ task_id: 202 }, '7', lookup)).toBe(true)
  })
})
