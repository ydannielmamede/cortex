import { describe, expect, it } from 'vitest'
import {
  buildShutdownBlocksPayload,
  buildSuggestedBlockDrafts,
  findShutdownBlockConflicts,
  formatDraftRange,
  getTomorrowDueAtPreservingTime,
  moveDraftToNextFreeSlot,
  toggleDraftSelection,
  updateDraftDuration,
  updateDraftStartTime,
} from './dailyShutdown.js'

describe('dailyShutdown helpers', () => {
  it('preserva o horário original ao adiar uma pendência para amanhã', () => {
    expect(getTomorrowDueAtPreservingTime('2026-07-10T14:30:00Z', '2026-07-11')).toBe('2026-07-11T14:30:00')
    expect(getTomorrowDueAtPreservingTime(null, '2026-07-11')).toBe('2026-07-11T00:00:00')
  })

  it('constrói, altera e filtra os drafts de blocos sugeridos de forma imutável', () => {
    const drafts = buildSuggestedBlockDrafts([
      {
        task_id: 10,
        title: 'Estudar SQL',
        start_minute: 540,
        end_minute: 600,
        duration_minutes: 60,
        reason: 'Urgente e importante (Q1)',
        calibrated: true,
      },
      {
        task_id: 11,
        title: 'Revisar notas',
        start_minute: 615,
        end_minute: 660,
        duration_minutes: 45,
        reason: 'Importante para agendar (Q2)',
        calibrated: false,
      },
    ])

    expect(drafts).toHaveLength(2)
    expect(formatDraftRange(drafts[0])).toBe('09:00 – 10:00')

    const moved = updateDraftStartTime(drafts, drafts[0].key, '10:30')
    expect(drafts[0].start_minute).toBe(540) // não mutou original
    expect(moved[0].start_minute).toBe(630)

    const resized = updateDraftDuration(moved, moved[0].key, 90)
    expect(formatDraftRange(resized[0])).toBe('10:30 – 12:00')

    const deselected = toggleDraftSelection(resized, resized[1].key)
    const payload = buildShutdownBlocksPayload(deselected, '2026-07-11')
    expect(payload).toEqual({
      block_date: '2026-07-11',
      blocks: [
        {
          task_id: 10,
          title: 'Estudar SQL',
          start_minute: 630,
          end_minute: 720,
        },
      ],
    })
  })

  it('detecta conflitos entre blocos selecionados e blocos já agendados, e move para próximo horário livre', () => {
    const drafts = buildSuggestedBlockDrafts([
      { task_id: 1, title: 'Bloco A', start_minute: 540, end_minute: 600, duration_minutes: 60 },
      { task_id: 2, title: 'Bloco B', start_minute: 540, end_minute: 600, duration_minutes: 60 },
    ])

    // Mesmo horário -> ambos em conflito
    const sameTimeConflicts = findShutdownBlockConflicts(drafts, [])
    expect(Object.keys(sameTimeConflicts)).toHaveLength(2)

    // Desmarcar Bloco B remove o conflito
    const onlyA = toggleDraftSelection(drafts, drafts[1].key)
    expect(Object.keys(findShutdownBlockConflicts(onlyA, []))).toHaveLength(0)

    // Conflito com bloco já existente na agenda de amanhã
    const existing = [{ id: 99, display_title: 'Reunião fixa', start_minute: 570, end_minute: 630 }]
    const existingConflicts = findShutdownBlockConflicts(onlyA, existing)
    expect(existingConflicts[drafts[0].key]).toContain('Reunião fixa')

    // Mover Bloco B para próximo horário livre resolve o conflito
    const resolved = moveDraftToNextFreeSlot(drafts, drafts[1].key, [])
    expect(Object.keys(findShutdownBlockConflicts(resolved, []))).toHaveLength(0)
    expect(resolved[1].start_minute).toBe(615)
  })
})
