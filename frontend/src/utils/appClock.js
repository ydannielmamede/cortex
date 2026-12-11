const listeners = new Set()

let clockState = {
  enabled: false,
  active: false,
  frozen: false,
  baseMs: 0,
  syncedAtMs: 0,
  tz: '',
}

export function getAppClockState() {
  return { ...clockState }
}

export function applyDevClockState(serverState) {
  if (!serverState || !serverState.enabled) {
    clockState = {
      enabled: false,
      active: false,
      frozen: false,
      baseMs: 0,
      syncedAtMs: 0,
      tz: serverState?.tz || '',
    }
  } else {
    const parsedMs = Date.parse(serverState.now_utc || serverState.now_local || '')
    clockState = {
      enabled: Boolean(serverState.enabled),
      active: Boolean(serverState.active),
      frozen: Boolean(serverState.frozen),
      baseMs: Number.isFinite(parsedMs) ? parsedMs : Date.now(),
      syncedAtMs: Date.now(),
      tz: serverState.tz || '',
    }
  }
  for (const listener of listeners) {
    listener(clockState)
  }
  return getAppClockState()
}

export function resetAppClockState() {
  clockState = {
    enabled: false,
    active: false,
    frozen: false,
    baseMs: 0,
    syncedAtMs: 0,
    tz: '',
  }
  for (const listener of listeners) {
    listener(clockState)
  }
}

export function subscribeAppClock(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function getAppNow() {
  if (!clockState.enabled || !clockState.active || !clockState.baseMs) {
    return new Date()
  }
  if (clockState.frozen) {
    return new Date(clockState.baseMs)
  }
  const elapsed = Math.max(0, Date.now() - clockState.syncedAtMs)
  return new Date(clockState.baseMs + elapsed)
}

export function formatDateTimeLocalInput(date = getAppNow()) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  const hours = String(date.getHours()).padStart(2, '0')
  const minutes = String(date.getMinutes()).padStart(2, '0')
  return `${year}-${month}-${day}T${hours}:${minutes}`
}

export function buildPresetDateTimeLocal(referenceDate, { targetIsoWeekday = null, hour, minute = 0 }) {
  const base = new Date(referenceDate.getTime())
  if (targetIsoWeekday !== null) {
    const currentIso = base.getDay() === 0 ? 7 : base.getDay()
    const delta = (targetIsoWeekday - currentIso + 7) % 7
    base.setDate(base.getDate() + delta)
  }
  base.setHours(hour, minute, 0, 0)
  return `${formatDateTimeLocalInput(base)}:00`
}
