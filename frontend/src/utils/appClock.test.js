import { afterEach, describe, expect, it } from 'vitest'
import {
  applyDevClockState,
  buildPresetDateTimeLocal,
  formatDateTimeLocalInput,
  getAppNow,
  resetAppClockState,
  subscribeAppClock,
} from './appClock.js'

afterEach(() => {
  resetAppClockState()
})

describe('appClock', () => {
  it('retorna hora congelada quando dev clock está ativo e frozen', () => {
    const notified = []
    const unsubscribe = subscribeAppClock((state) => notified.push(state.active))

    applyDevClockState({
      enabled: true,
      active: true,
      frozen: true,
      now_utc: '2026-12-14T14:20:00Z',
      tz: 'America/Belem',
    })

    const now = getAppNow()
    expect(now.toISOString()).toBe('2026-12-14T14:20:00.000Z')
    expect(notified).toEqual([true])
    unsubscribe()
  })

  it('volta ao tempo real quando enabled é false ou após reset', () => {
    applyDevClockState({
      enabled: true,
      active: true,
      frozen: true,
      now_utc: '2026-01-01T10:00:00Z',
    })
    resetAppClockState()
    const diffMs = Math.abs(getAppNow().getTime() - Date.now())
    expect(diffMs).toBeLessThan(2000)
  })

  it('gera presets de horário e dia da semana corretamente', () => {
    // 2026-12-10 é quinta-feira (isoweekday = 4)
    const thursday = new Date(2026, 11, 10, 20, 0, 0)
    expect(formatDateTimeLocalInput(thursday)).toBe('2026-12-10T20:00')
    expect(buildPresetDateTimeLocal(thursday, { hour: 11, minute: 20 })).toBe('2026-12-10T11:20:00')
    expect(buildPresetDateTimeLocal(thursday, { targetIsoWeekday: 6, hour: 10, minute: 30 })).toBe('2026-12-12T10:30:00')
    expect(buildPresetDateTimeLocal(thursday, { targetIsoWeekday: 7, hour: 20, minute: 10 })).toBe('2026-12-13T20:10:00')
  })
})
