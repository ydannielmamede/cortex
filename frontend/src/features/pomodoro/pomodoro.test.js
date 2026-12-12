import { describe, expect, it } from 'vitest'
import {
  buildDocumentTitle,
  computeLiveRemainingSeconds,
  computeProgressPercent,
  computeTimeBlockPomodoroPlan,
  formatCountdown,
  formatCycleCount,
  formatFocusedMinutes,
  getPhaseDurationMinutes,
  getSessionTargetLabel,
  isSameFocusTarget,
  selectFocusableProjects,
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
      { id: 7, title: 'Saída para o Senac', is_project: false, is_reminder: true, is_recurring: true, status: 'A fazer', priority: 'alta' },
      { id: 8, title: 'Lembrete avulso', is_project: false, is_reminder: true, status: 'A fazer', priority: 'alta' },
    ]
    const ordered = selectFocusableTasks(tasks, '2026-12-08')
    expect(ordered.map((item) => item.id)).toEqual([6, 5, 4, 3])
  })

  it('calculates deterministic Pomodoro cycle plans for time blocks', () => {
    const classic = { focus_minutes: 25, short_break_minutes: 5, long_break_minutes: 15, cycles_before_long_break: 4 }
    const deep = { focus_minutes: 50, short_break_minutes: 10, long_break_minutes: 20, cycles_before_long_break: 3 }

    // 14h às 16h (120 min) no padrão 25/5 -> 4 ciclos de 25 min
    expect(computeTimeBlockPomodoroPlan(120, classic)).toEqual({ plannedCycles: 4, focusMinutes: 25 })
    expect(computeTimeBlockPomodoroPlan(60, classic)).toEqual({ plannedCycles: 2, focusMinutes: 25 })
    expect(computeTimeBlockPomodoroPlan(30, classic)).toEqual({ plannedCycles: 1, focusMinutes: 25 })
    // Bloco menor que 1 ciclo ajusta duração de foco ao bloco
    expect(computeTimeBlockPomodoroPlan(15, classic)).toEqual({ plannedCycles: 1, focusMinutes: 15 })
    // 3h (180 min) inclui pausa longa após o 4º ciclo -> 5 ciclos
    expect(computeTimeBlockPomodoroPlan(180, classic)).toEqual({ plannedCycles: 5, focusMinutes: 25 })
    // Modo profundo 50/10 em 120 min -> 2 ciclos de 50 min
    expect(computeTimeBlockPomodoroPlan(120, deep)).toEqual({ plannedCycles: 2, focusMinutes: 50 })
  })

  it('selects focusable projects excluding archived and prioritizing active ones', () => {
    const projects = [
      { id: 1, title: 'Arquivado', is_project: true, is_archived: true, status: 'A fazer' },
      { id: 2, title: 'Concluído', is_project: true, is_archived: false, status: 'Concluído' },
      { id: 3, title: 'Beta', is_project: true, is_archived: false, status: 'Em andamento' },
      { id: 4, title: 'Alpha', is_project: true, is_archived: false, status: 'A fazer' },
    ]
    expect(selectFocusableProjects(projects).map((item) => item.id)).toEqual([4, 3, 2])
  })

  it('formats cycle counts, resolves target labels and matches active focus targets', () => {
    expect(formatCycleCount(0)).toBe('0 ciclos')
    expect(formatCycleCount(1)).toBe('1 ciclo')
    expect(formatCycleCount(4)).toBe('4 ciclos')

    expect(getSessionTargetLabel({ target_label: 'Bloco 14h–16h', task_title: 'Tarefa' })).toBe('Bloco 14h–16h')
    expect(getSessionTargetLabel({ project_title: 'Cortex' })).toBe('Cortex')

    expect(isSameFocusTarget({ task_id: 10, time_block_id: null }, { taskId: 10 })).toBe(true)
    expect(isSameFocusTarget({ task_id: 10, time_block_id: 5 }, { taskId: 10 })).toBe(false)
    expect(isSameFocusTarget({ time_block_id: 5 }, { timeBlockId: 5 })).toBe(true)
    expect(isSameFocusTarget({ project_id: 3, task_id: null, time_block_id: null }, { projectId: 3 })).toBe(true)
  })
})
