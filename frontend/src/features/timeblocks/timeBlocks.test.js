import { describe, expect, it } from 'vitest'
import {
  clampBlockRange,
  computeBlockLayout,
  computeDayBlockSummary,
  findActiveOrNextBlock,
  formatDurationLabel,
  getDefaultDurationForTask,
  getTimedRemindersForDate,
  minutesToTimeString,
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
      totalMinutes: 240,
      completedMinutes: 90,
      conflictCount: 2,
    })
  })

  it('ordena fila de foco por Q1 → Q2 → Em andamento e extrai lembretes com hora marcada', () => {
    const tasks = [
      { id: 1, title: 'Projeto', is_project: true, status: 'A fazer' },
      { id: 2, title: 'Comum', is_project: false, is_reminder: true, status: 'A fazer', eisenhower_quadrant: null, due_at: '2026-12-08T14:30:00' },
      { id: 3, title: 'Dia todo', is_project: false, is_reminder: true, status: 'A fazer', eisenhower_quadrant: 'Q2', due_at: '2026-12-08T00:00:00' },
      { id: 4, title: 'Urgente', is_project: false, is_reminder: false, status: 'A fazer', eisenhower_quadrant: 'Q1', due_at: null },
    ]
    expect(selectTimeBlockQueue(tasks).map((item) => item.id)).toEqual([4, 3, 2])
    expect(getTimedRemindersForDate(tasks, '2026-12-08')).toEqual([
      { id: 2, title: 'Comum', startMinute: 870, timeLabel: '14:30', color: '#6366f1', completed: false },
    ])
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
})
