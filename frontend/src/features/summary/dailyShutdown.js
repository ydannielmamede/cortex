import { clampBlockRange, minutesToTimeString, timeStringToMinutes } from '../timeblocks/timeBlocks.js'

export const SHUTDOWN_DURATION_OPTIONS = [30, 45, 60, 90, 120]

export function getTomorrowDueAtPreservingTime(dueAt, tomorrowIsoDate) {
  if (!tomorrowIsoDate) return null
  const timeMatch = typeof dueAt === 'string' ? dueAt.match(/T(\d{2}:\d{2}:\d{2})/) : null
  const timePart = timeMatch ? timeMatch[1] : '00:00:00'
  return `${tomorrowIsoDate}T${timePart}`
}

export function buildSuggestedBlockDrafts(suggestedBlocks = []) {
  return suggestedBlocks.map((item) => ({
    key: `task-${item.task_id}-${item.start_minute}`,
    task_id: item.task_id,
    title: item.title,
    start_minute: item.start_minute,
    duration_minutes: Math.max(15, item.duration_minutes || (item.end_minute - item.start_minute) || 60),
    reason: item.reason,
    calibrated: Boolean(item.calibrated),
    estimated_minutes: item.estimated_minutes || 0,
    effective_eisenhower_quadrant: item.effective_eisenhower_quadrant || null,
    project_title: item.project_title || null,
    project_color: item.project_color || null,
    selected: true,
  }))
}

export function toggleDraftSelection(drafts, key) {
  return drafts.map((item) => (
    item.key === key ? { ...item, selected: !item.selected } : item
  ))
}

export function updateDraftStartTime(drafts, key, timeString) {
  const parsed = timeStringToMinutes(timeString)
  if (parsed === null) return drafts
  return drafts.map((item) => {
    if (item.key !== key) return item
    const clamped = clampBlockRange(parsed, item.duration_minutes)
    return {
      ...item,
      start_minute: clamped.start_minute,
      duration_minutes: clamped.end_minute - clamped.start_minute,
    }
  })
}

export function updateDraftDuration(drafts, key, nextDuration) {
  const safeDuration = Math.max(15, Math.min(240, Number(nextDuration) || 60))
  return drafts.map((item) => {
    if (item.key !== key) return item
    const clamped = clampBlockRange(item.start_minute, safeDuration)
    return {
      ...item,
      start_minute: clamped.start_minute,
      duration_minutes: clamped.end_minute - clamped.start_minute,
    }
  })
}

export function buildShutdownBlocksPayload(drafts, blockDate) {
  const selected = drafts.filter((item) => item.selected)
  return {
    block_date: blockDate || null,
    blocks: selected.map((item) => {
      const range = clampBlockRange(item.start_minute, item.duration_minutes)
      return {
        task_id: item.task_id,
        title: item.title,
        start_minute: range.start_minute,
        end_minute: range.end_minute,
      }
    }),
  }
}

export function formatDraftRange(draft) {
  const range = clampBlockRange(draft.start_minute, draft.duration_minutes)
  return `${minutesToTimeString(range.start_minute)} – ${minutesToTimeString(range.end_minute)}`
}

export function intervalsOverlap(startA, endA, startB, endB) {
  return startA < endB && startB < endA
}

export function findShutdownBlockConflicts(drafts = [], existingBlocks = []) {
  const conflictsByKey = {}
  const selectedRanges = drafts
    .filter((item) => item.selected)
    .map((item) => {
      const range = clampBlockRange(item.start_minute, item.duration_minutes)
      return { item, start: range.start_minute, end: range.end_minute }
    })

  // Conflito com blocos já agendados para a data
  for (const current of selectedRanges) {
    for (const existing of existingBlocks) {
      if (intervalsOverlap(current.start, current.end, existing.start_minute, existing.end_minute)) {
        conflictsByKey[current.item.key] = `Conflito com bloco já agendado "${existing.display_title}" (${minutesToTimeString(existing.start_minute)} – ${minutesToTimeString(existing.end_minute)})`
        break
      }
    }
  }

  // Conflito entre os próprios blocos selecionados no fechamento
  for (let i = 0; i < selectedRanges.length; i += 1) {
    for (let j = i + 1; j < selectedRanges.length; j += 1) {
      const left = selectedRanges[i]
      const right = selectedRanges[j]
      if (!intervalsOverlap(left.start, left.end, right.start, right.end)) continue
      if (!conflictsByKey[left.item.key]) {
        conflictsByKey[left.item.key] = `Mesmo horário de "${right.item.title}" (${minutesToTimeString(right.start)} – ${minutesToTimeString(right.end)})`
      }
      if (!conflictsByKey[right.item.key]) {
        conflictsByKey[right.item.key] = `Mesmo horário de "${left.item.title}" (${minutesToTimeString(left.start)} – ${minutesToTimeString(left.end)})`
      }
    }
  }

  return conflictsByKey
}

export function moveDraftToNextFreeSlot(drafts = [], key, existingBlocks = []) {
  const target = drafts.find((item) => item.key === key)
  if (!target) return drafts

  const duration = Math.max(15, target.duration_minutes || 60)
  const busy = [
    ...existingBlocks.map((block) => [block.start_minute, block.end_minute]),
    ...drafts
      .filter((item) => item.selected && item.key !== key)
      .map((item) => {
        const range = clampBlockRange(item.start_minute, item.duration_minutes)
        return [range.start_minute, range.end_minute]
      }),
  ].sort((a, b) => a[0] - b[0] || a[1] - b[1])

  const searchFrom = (initialStart) => {
    let candidate = Math.max(0, initialStart)
    for (const [start, end] of busy) {
      if (end <= candidate) continue
      if (candidate + duration <= start) break
      let next = end + 15
      const remainder = next % 15
      if (remainder !== 0) next += 15 - remainder
      candidate = Math.max(candidate, next)
    }
    return candidate + duration <= 1440 ? candidate : null
  }

  const nextStart = searchFrom(target.start_minute) ?? searchFrom(9 * 60) ?? searchFrom(6 * 60)
  if (nextStart === null) return drafts

  return drafts.map((item) => (
    item.key === key
      ? { ...item, start_minute: nextStart, duration_minutes: duration }
      : item
  ))
}

export function getPendingReasonMeta(reason) {
  if (reason === 'overdue') return { label: 'Atrasada', tone: 'danger' }
  if (reason === 'due_today') return { label: 'Para hoje', tone: 'accent' }
  return { label: 'Em andamento', tone: 'neutral' }
}
