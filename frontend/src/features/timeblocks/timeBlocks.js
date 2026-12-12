import { getEffectiveQuadrant } from '../board/eisenhower.js'

export const TIMELINE_START_HOUR = 6
export const TIMELINE_END_HOUR = 24
export const TIMELINE_START_MINUTE = TIMELINE_START_HOUR * 60
export const TIMELINE_END_MINUTE = TIMELINE_END_HOUR * 60
export const SLOT_STEP_MINUTES = 30
export const MIN_BLOCK_MINUTES = 10
export const DEFAULT_BLOCK_MINUTES = 60
export const MINUTES_PER_DAY = 1440
export const DURATION_PRESETS = [10, 30, 45, 60, 90, 120]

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

export function isBlockCompleted(block) {
  return Boolean(block?.is_completed || block?.task?.status === 'Concluído')
}

export function computeDayBlockSummary(blocks = []) {
  let totalMinutes = 0
  let completedMinutes = 0
  let completedCount = 0
  let conflictCount = 0

  for (const block of blocks) {
    const duration = Math.max(0, (block.end_minute ?? 0) - (block.start_minute ?? 0))
    totalMinutes += duration
    if (isBlockCompleted(block)) {
      completedMinutes += duration
      completedCount += 1
    }
    if (block.has_conflict) {
      conflictCount += 1
    }
  }

  return {
    count: blocks.length,
    completedCount,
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
    .filter((task) => (
      task
      && !task.is_project
      && !task.is_reminder
      && !task.is_recurring
      && task.status !== 'Concluído'
    ))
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

export function getTimedRemindersForDate(tasks = [], dateStr, occurrences = null) {
  if (!dateStr) return []
  const tasksById = new Map(tasks.map((task) => [task.id, task]))

  if (Array.isArray(occurrences)) {
    return occurrences
      .filter((item) => item.occurrence_date === dateStr && item.time && item.time !== '00:00')
      .map((item) => {
        const startMinute = timeStringToMinutes(item.time)
        if (startMinute === null) return null
        const sourceTask = tasksById.get(item.task_id)
        const occurrenceMatch = typeof item.id === 'string' ? item.id.match(/^occurrence-(\d+)$/) : null
        return {
          id: item.task_id,
          key: item.id || `occ-${item.task_id}-${item.time}`,
          occurrenceId: occurrenceMatch ? Number(occurrenceMatch[1]) : null,
          title: item.title,
          startMinute,
          timeLabel: item.time,
          color: sourceTask?.category?.color || '#6366f1',
          completed: Boolean(item.completed),
        }
      })
      .filter(Boolean)
      .sort((a, b) => a.startMinute - b.startMinute || a.title.localeCompare(b.title, 'pt-BR'))
  }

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
          key: `task-${task.id}`,
          occurrenceId: null,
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

export function isoWeekdayFromDateString(dateStr) {
  if (!dateStr) return 1
  const jsDay = new Date(`${dateStr}T12:00:00`).getDay()
  return jsDay === 0 ? 7 : jsDay
}

export function formatWeekdaysSummary(weekdays = []) {
  const unique = [...new Set(weekdays)].sort((a, b) => a - b)
  if (!unique.length) return 'Sem dias'
  const key = unique.join(',')
  if (key === '1,2,3,4,5,6,7') return 'Todos os dias'
  if (key === '1,2,3,4,5') return 'Seg–Sex'
  if (key === '1,2,3,4,5,6') return 'Seg–Sáb'
  if (key === '6,7') return 'Fim de semana'
  const labels = { 1: 'Seg', 2: 'Ter', 3: 'Qua', 4: 'Qui', 5: 'Sex', 6: 'Sáb', 7: 'Dom' }
  return unique.map((day) => labels[day] || String(day)).join(', ')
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
  if (block?.routine_color) return block.routine_color
  if (block?.routine_project_color) return block.routine_project_color
  return '#6366f1'
}

const PRIORITY_RANK = { alta: 0, média: 1, baixa: 2 }

export function resolveProjectContextForBlock(block, projects = []) {
  const projectId = block?.routine_project_id ?? block?.project_id
  if (!projectId) return null

  const matchedProject = projects.find((project) => Number(project.id) === Number(projectId)) || null
  const directoryId = block?.routine_directory_id ?? block?.directory_id ?? null
  const matchedDirectory = matchedProject && directoryId
    ? (matchedProject.directories || []).find((directory) => Number(directory.id) === Number(directoryId)) || null
    : null

  let candidateTasks = []
  if (matchedProject) {
    if (matchedDirectory) {
      candidateTasks = matchedDirectory.tasks || []
    } else {
      candidateTasks = [
        ...(matchedProject.tasks || []),
        ...(matchedProject.directories || []).flatMap((directory) => directory.tasks || []),
      ]
    }
  }

  const openTasks = candidateTasks
    .filter((task) => task.status !== 'Concluído')
    .sort((left, right) => {
      const leftActive = left.status === 'Em andamento' ? 0 : 1
      const rightActive = right.status === 'Em andamento' ? 0 : 1
      if (leftActive !== rightActive) return leftActive - rightActive

      const leftQ = QUADRANT_QUEUE_RANK[getEffectiveQuadrant(left)] ?? 4
      const rightQ = QUADRANT_QUEUE_RANK[getEffectiveQuadrant(right)] ?? 4
      if (leftQ !== rightQ) return leftQ - rightQ

      if (left.due_at && right.due_at) {
        const dueDiff = left.due_at.localeCompare(right.due_at)
        if (dueDiff !== 0) return dueDiff
      } else if (left.due_at) {
        return -1
      } else if (right.due_at) {
        return 1
      }

      const leftP = PRIORITY_RANK[left.priority] ?? 2
      const rightP = PRIORITY_RANK[right.priority] ?? 2
      if (leftP !== rightP) return leftP - rightP

      return left.title.localeCompare(right.title, 'pt-BR')
    })

  return {
    projectId: matchedProject?.id ?? projectId,
    projectTitle: matchedProject?.title || block.routine_project_title || 'Projeto',
    projectColor: matchedProject?.project_color || block.routine_project_color || '#6366F1',
    directoryId: matchedDirectory?.id ?? directoryId,
    directoryName: matchedDirectory?.name || block.routine_directory_name || null,
    openCount: openTasks.length,
    openTasks,
    nextTask: openTasks[0] || null,
  }
}

export function buildTaskProjectLookup(projects = []) {
  const lookup = new Map()
  for (const project of projects) {
    for (const task of project.tasks || []) {
      lookup.set(task.id, {
        projectId: project.id,
        projectTitle: project.title,
        projectColor: project.project_color || '#6366F1',
        directoryId: null,
        directoryName: null,
      })
    }
    for (const directory of project.directories || []) {
      for (const task of directory.tasks || []) {
        lookup.set(task.id, {
          projectId: project.id,
          projectTitle: project.title,
          projectColor: project.project_color || '#6366F1',
          directoryId: directory.id,
          directoryName: directory.name,
        })
      }
    }
  }
  return lookup
}

export function buildDayProjectChips(blocks = [], projects = []) {
  const blockCountByProject = new Map()
  for (const block of blocks) {
    const pid = block.routine_project_id ?? block.project_id
    if (!pid) continue
    blockCountByProject.set(pid, (blockCountByProject.get(pid) || 0) + 1)
  }

  return projects
    .filter((project) => !project.is_archived)
    .map((project) => {
      const allTasks = [
        ...(project.tasks || []),
        ...(project.directories || []).flatMap((directory) => directory.tasks || []),
      ]
      const openCount = allTasks.filter((task) => task.status !== 'Concluído').length
      const blockCount = blockCountByProject.get(project.id) || 0
      return {
        id: project.id,
        title: project.title,
        color: project.project_color || '#6366F1',
        openCount,
        blockCount,
      }
    })
    .filter((chip) => chip.blockCount > 0 || chip.openCount > 0)
    .sort((left, right) => right.blockCount - left.blockCount || left.title.localeCompare(right.title, 'pt-BR'))
}

export function blockMatchesProjectFilter(block, selectedProjectId, taskProjectLookup) {
  if (!selectedProjectId) return true
  const targetId = Number(selectedProjectId)
  if (Number(block?.routine_project_id ?? block?.project_id) === targetId) return true
  if (block?.task_id && taskProjectLookup?.get(block.task_id)?.projectId === targetId) return true
  return false
}

export const DAY_PERIODS = [
  { id: 'morning', label: 'Manhã', rangeLabel: '06h–12h' },
  { id: 'afternoon', label: 'Tarde', rangeLabel: '12h–18h' },
  { id: 'evening', label: 'Noite', rangeLabel: '18h–24h' },
]

export function getPeriodForMinute(startMinute) {
  if (startMinute < 12 * 60) return 'morning'
  if (startMinute < 18 * 60) return 'afternoon'
  return 'evening'
}

export function buildDayAgendaItems(blocks = [], timedReminders = [], { dayRelation = 'today', nowMinute = 0 } = {}) {
  const blockItems = blocks.map((block) => {
    const startMinute = block.start_minute
    const endMinute = block.end_minute
    const durationMinutes = Math.max(0, endMinute - startMinute)
    let temporalState = 'upcoming'
    let progressPercent = 0
    let remainingMinutes = durationMinutes
    let minutesUntilStart = null

    if (dayRelation === 'past') {
      temporalState = 'past'
      progressPercent = 100
      remainingMinutes = 0
    } else if (dayRelation === 'today') {
      if (nowMinute >= endMinute) {
        temporalState = 'past'
        progressPercent = 100
        remainingMinutes = 0
      } else if (nowMinute >= startMinute && nowMinute < endMinute) {
        temporalState = 'active'
        const elapsed = Math.max(0, nowMinute - startMinute)
        progressPercent = durationMinutes > 0 ? Math.min(100, Math.round((elapsed / durationMinutes) * 100)) : 0
        remainingMinutes = Math.max(1, endMinute - nowMinute)
      } else {
        temporalState = 'upcoming'
        minutesUntilStart = startMinute - nowMinute
      }
    }

    return {
      key: `block-${block.id}`,
      kind: 'block',
      id: block.id,
      title: block.display_title || block.title || 'Bloco sem título',
      startMinute,
      endMinute,
      durationMinutes,
      timeLabel: `${minutesToTimeString(startMinute)} – ${minutesToTimeString(endMinute)}`,
      color: getBlockAccentColor(block),
      completed: isBlockCompleted(block),
      temporalState,
      progressPercent,
      remainingMinutes,
      minutesUntilStart,
      period: getPeriodForMinute(startMinute),
      notes: block.notes || '',
      block,
    }
  })

  const reminderItems = timedReminders.map((reminder) => {
    const startMinute = reminder.startMinute
    const windowEnd = startMinute + 15
    let temporalState = 'upcoming'
    let minutesUntilStart = null

    if (dayRelation === 'past') {
      temporalState = 'past'
    } else if (dayRelation === 'today') {
      if (nowMinute >= windowEnd) {
        temporalState = 'past'
      } else if (nowMinute >= startMinute && nowMinute < windowEnd) {
        temporalState = 'active'
      } else {
        temporalState = 'upcoming'
        minutesUntilStart = startMinute - nowMinute
      }
    }

    return {
      key: reminder.key || `rem-${reminder.id}`,
      kind: 'reminder',
      id: reminder.id,
      occurrenceId: reminder.occurrenceId ?? null,
      title: reminder.title,
      startMinute,
      endMinute: startMinute,
      durationMinutes: 0,
      timeLabel: reminder.timeLabel,
      color: reminder.color || '#0EA5E9',
      completed: Boolean(reminder.completed),
      temporalState,
      progressPercent: 0,
      remainingMinutes: 0,
      minutesUntilStart,
      period: getPeriodForMinute(startMinute),
      notes: '',
      reminder,
    }
  })

  return [...blockItems, ...reminderItems].sort(
    (left, right) =>
      left.startMinute - right.startMinute
      || (left.kind === right.kind ? 0 : left.kind === 'reminder' ? -1 : 1)
      || left.endMinute - right.endMinute
      || left.title.localeCompare(right.title, 'pt-BR'),
  )
}

export function selectNowAndUpcoming(agendaItems = [], { limit = 2 } = {}) {
  const activeBlock = agendaItems.find((item) => item.kind === 'block' && item.temporalState === 'active') || null
  const activeReminder = agendaItems.find((item) => item.kind === 'reminder' && item.temporalState === 'active') || null
  const current = activeBlock || activeReminder
  const upcoming = agendaItems
    .filter((item) => item.temporalState === 'upcoming' || (item.temporalState === 'active' && item.key !== current?.key))
    .slice(0, limit)
  const blockItems = agendaItems.filter((item) => item.kind === 'block')
  const completedCount = blockItems.filter((item) => item.completed).length

  return {
    current,
    upcoming,
    completedCount,
    totalCount: blockItems.length,
  }
}
