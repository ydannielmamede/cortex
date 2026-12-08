import { getEffectiveQuadrant } from '../board/eisenhower.js'

export const TIMELINE_START_HOUR = 6
export const TIMELINE_END_HOUR = 23
export const TIMELINE_START_MINUTE = TIMELINE_START_HOUR * 60
export const TIMELINE_END_MINUTE = TIMELINE_END_HOUR * 60
export const SLOT_STEP_MINUTES = 30
export const MIN_BLOCK_MINUTES = 15
export const DEFAULT_BLOCK_MINUTES = 60
export const MINUTES_PER_DAY = 1440
export const DURATION_PRESETS = [30, 45, 60, 90, 120]

const QUADRANT_QUEUE_RANK = { Q1: 0, Q2: 1, Q3: 2, Q4: 3 }

export function minutesToTimeString(totalMinutes) {
  const clamped = Math.max(0, Math.min(MINUTES_PER_DAY, Math.round(Number(totalMinutes) || 0)))
  if (clamped === MINUTES_PER_DAY) return '24:00'
  const hours = Math.floor(clamped / 60)
  const minutes = clamped % 60
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`
}

export function timeStringToMinutes(value) {
  if (typeof value !== 'string') return null
  const match = value.trim().match(/^(\d{1,2}):(\d{2})$/)
  if (!match) return null
  const hours = Number(match[1])
  const minutes = Number(match[2])
  if (hours === 24 && minutes === 0) return MINUTES_PER_DAY
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null
  return hours * 60 + minutes
}

export function formatDurationLabel(totalMinutes) {
  const safe = Math.max(0, Math.round(Number(totalMinutes) || 0))
  if (safe < 60) return `${safe} min`
  const hours = Math.floor(safe / 60)
  const minutes = safe % 60
  return minutes ? `${hours}h ${minutes}m` : `${hours}h`
}

export function getDefaultDurationForTask(task) {
  const estimated = Number(task?.estimated_minutes || 0)
  if (estimated <= 0) return DEFAULT_BLOCK_MINUTES
  const rounded = Math.round(estimated / 15) * 15
  return Math.max(MIN_BLOCK_MINUTES, Math.min(240, rounded))
}

export function clampBlockRange(startMinute, durationMinutes = DEFAULT_BLOCK_MINUTES) {
  const safeDuration = Math.max(MIN_BLOCK_MINUTES, Math.min(MINUTES_PER_DAY, Math.round(durationMinutes)))
  const maxStart = MINUTES_PER_DAY - safeDuration
  const safeStart = Math.max(0, Math.min(maxStart, Math.round(startMinute)))
  return {
    start_minute: safeStart,
    end_minute: safeStart + safeDuration,
  }
}

export function suggestNextStartMinute(blocks = [], preferredStart = 9 * 60, durationMinutes = DEFAULT_BLOCK_MINUTES) {
  const sorted = [...blocks].sort((a, b) => a.start_minute - b.start_minute)
  let candidate = Math.max(TIMELINE_START_MINUTE, Math.min(TIMELINE_END_MINUTE - MIN_BLOCK_MINUTES, preferredStart))
  for (const block of sorted) {
    if (block.end_minute <= candidate) continue
    if (candidate + durationMinutes <= block.start_minute) break
    candidate = Math.max(candidate, block.end_minute)
  }
  return clampBlockRange(candidate, durationMinutes)
}

export function computeDayBlockSummary(blocks = []) {
  let totalMinutes = 0
  let completedMinutes = 0
  let conflictCount = 0

  for (const block of blocks) {
    const duration = Math.max(0, (block.end_minute ?? 0) - (block.start_minute ?? 0))
    totalMinutes += duration
    if (block.task?.status === 'Concluído') {
      completedMinutes += duration
    }
    if (block.has_conflict) {
      conflictCount += 1
    }
  }

  return {
    count: blocks.length,
    totalMinutes,
    completedMinutes,
    conflictCount,
  }
}

export function computeBlockLayout(blocks = []) {
  const sorted = [...blocks].sort(
    (a, b) => a.start_minute - b.start_minute || b.end_minute - a.end_minute || a.id - b.id,
  )
  const positioned = []
  let cluster = []
  let clusterEnd = -1

  function flushCluster() {
    if (!cluster.length) return
    const columnEnds = []
    const items = cluster.map((block) => {
      let colIndex = columnEnds.findIndex((endMin) => endMin <= block.start_minute)
      if (colIndex === -1) {
        colIndex = columnEnds.length
        columnEnds.push(block.end_minute)
      } else {
        columnEnds[colIndex] = block.end_minute
      }
      return { block, column: colIndex }
    })
    const columnCount = Math.max(1, columnEnds.length)
    for (const item of items) {
      positioned.push({
        block: item.block,
        column: item.column,
        columnCount,
      })
    }
    cluster = []
    clusterEnd = -1
  }

  for (const block of sorted) {
    if (cluster.length > 0 && block.start_minute >= clusterEnd) {
      flushCluster()
    }
    cluster.push(block)
    clusterEnd = Math.max(clusterEnd, block.end_minute)
  }
  flushCluster()
  return positioned
}

export function selectTimeBlockQueue(tasks = []) {
  return tasks
    .filter((task) => !task.is_project && task.status !== 'Concluído')
    .sort((left, right) => {
      const leftQ = QUADRANT_QUEUE_RANK[getEffectiveQuadrant(left)] ?? 4
      const rightQ = QUADRANT_QUEUE_RANK[getEffectiveQuadrant(right)] ?? 4
      if (leftQ !== rightQ) return leftQ - rightQ

      const leftActive = left.status === 'Em andamento' ? 0 : 1
      const rightActive = right.status === 'Em andamento' ? 0 : 1
      if (leftActive !== rightActive) return leftActive - rightActive

      if (left.due_at && right.due_at) {
        const dueDiff = left.due_at.localeCompare(right.due_at)
        if (dueDiff !== 0) return dueDiff
      } else if (left.due_at) {
        return -1
      } else if (right.due_at) {
        return 1
      }
      return left.title.localeCompare(right.title, 'pt-BR')
    })
}

export function getTimedRemindersForDate(tasks = [], dateStr) {
  if (!dateStr) return []
  return tasks
    .filter((task) => {
      if (task.is_project || !task.is_reminder || !task.due_at) return false
      if (task.due_at.slice(0, 10) !== dateStr) return false
      const timePart = task.due_at.slice(11, 16)
      return Boolean(timePart && timePart !== '00:00')
    })
    .map((task) => {
      const startMinute = timeStringToMinutes(task.due_at.slice(11, 16))
      return startMinute === null
        ? null
        : {
          id: task.id,
          title: task.title,
          startMinute,
          timeLabel: task.due_at.slice(11, 16),
          color: task.category?.color || '#6366f1',
          completed: task.status === 'Concluído',
        }
    })
    .filter(Boolean)
    .sort((a, b) => a.startMinute - b.startMinute || a.title.localeCompare(b.title, 'pt-BR'))
}

export function findActiveOrNextBlock(blocks = [], nowMinute) {
  const sorted = [...blocks].sort((a, b) => a.start_minute - b.start_minute || a.end_minute - b.end_minute)
  const active = sorted.find((block) => block.start_minute <= nowMinute && block.end_minute > nowMinute)
  if (active) return { kind: 'active', block: active }
  const next = sorted.find((block) => block.start_minute > nowMinute)
  if (next) return { kind: 'next', block: next }
  return null
}

export function getBlockAccentColor(block) {
  if (block?.task?.is_reminder) return block.task.category_color || '#6366f1'
  if (block?.task?.project_color) return block.task.project_color
  return '#6366f1'
}
