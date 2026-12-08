import { describe, expect, it } from 'vitest'
import {
  buildDocumentTitle,
  computeLiveRemainingSeconds,
  computeProgressPercent,
  formatCountdown,
  formatFocusedMinutes,
  getPhaseDurationMinutes,
  selectFocusableTasks,
} from './pomodoro.js'

describe('pomodoro helpers', () => {
  it('formats countdowns cleanly including hours and bounds negatives', () => {
    expect(formatCountdown(1500)).toBe('25:00')
    expect(formatCountdown(65)).toBe('01:05')
    expect(formatCountdown(3661)).toBe('1:01:01')
    expect(formatCountdown(-12)).toBe('00:00')
  })

  it('formats focused minutes into readable Portuguese labels', () => {
    expect(formatFocusedMinutes(0)).toBe('0 min')
    expect(formatFocusedMinutes(25)).toBe('25 min')
    expect(formatFocusedMinutes(60)).toBe('1h')
    expect(formatFocusedMinutes(85)).toBe('1h 25min')
  })

  it('computes live remaining seconds using ends_at and server clock offset', () => {
    const endsAt = '2026-12-08T12:25:00.000Z'
    const nowMs = Date.parse('2026-12-08T12:20:00.000Z')

    expect(
      computeLiveRemainingSeconds({ status: 'running', ends_at: endsAt, remaining_seconds: 999 }, nowMs, 0),
    ).toBe(300)

    // Se o relógio do servidor está 10s adiantado em relação ao cliente, restam 290s
    expect(
      computeLiveRemainingSeconds({ status: 'running', ends_at: endsAt, remaining_seconds: 999 }, nowMs, 10_000),
    ).toBe(290)

    // Sessão pausada mantém remaining_seconds fixo
    expect(
      computeLiveRemainingSeconds({ status: 'paused', ends_at: null, remaining_seconds: 412 }, nowMs, 10_000),
    ).toBe(412)
  })

  it('computes ring progress percent bounded between 0 and 100', () => {
    expect(computeProgressPercent(1500, 1500)).toBe(0)
    expect(computeProgressPercent(1500, 750)).toBe(50)
    expect(computeProgressPercent(1500, 0)).toBe(100)
  })

  it('builds informative document titles for active, paused, overtime and idle states', () => {
    expect(buildDocumentTitle(null, 0)).toBe('Cortex')
    expect(buildDocumentTitle({ phase: 'focus', status: 'running' }, 1452)).toBe('24:12 · Foco — Cortex')
    expect(buildDocumentTitle({ phase: 'short_break', status: 'paused' }, 240)).toBe('Pausado · 04:00 · Pausa — Cortex')
    expect(buildDocumentTitle({ phase: 'focus', status: 'running' }, 0)).toBe('Tempo esgotado · Foco — Cortex')
  })

  it('returns configured durations for each phase with fallbacks', () => {
    const settings = { focus_minutes: 50, short_break_minutes: 10, long_break_minutes: 20 }
    expect(getPhaseDurationMinutes(settings, 'focus')).toBe(50)
    expect(getPhaseDurationMinutes(settings, 'short_break')).toBe(10)
    expect(getPhaseDurationMinutes(settings, 'long_break')).toBe(20)
    expect(getPhaseDurationMinutes(null, 'focus')).toBe(25)
  })

  it('orders focusable tasks prioritizing in-progress, due today/overdue and high priority', () => {
    const tasks = [
      { id: 1, title: 'Projeto raiz', is_project: true, status: 'A fazer', priority: 'alta' },
      { id: 2, title: 'Já concluída', is_project: false, status: 'Concluído', priority: 'alta' },
      { id: 3, title: 'Normal sem prazo', is_project: false, status: 'A fazer', priority: 'média' },
      { id: 4, title: 'Prioridade alta', is_project: false, status: 'A fazer', priority: 'alta' },
      { id: 5, title: 'Para hoje', is_project: false, status: 'A fazer', priority: 'baixa', due_at: '2026-12-08T10:00:00' },
      { id: 6, title: 'Em execução', is_project: false, status: 'Em andamento', priority: 'baixa' },
    ]
    const ordered = selectFocusableTasks(tasks, '2026-12-08')
    expect(ordered.map((item) => item.id)).toEqual([6, 5, 4, 3])
  })
})
