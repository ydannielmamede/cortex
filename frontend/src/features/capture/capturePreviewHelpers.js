import { addDays, format } from 'date-fns'
import { ptBR } from 'date-fns/locale'

export const CAPTURE_CHAR_LIMIT = 4000
export const CAPTURE_COUNTER_THRESHOLD = 0.85
const SHORT_WEEKDAYS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']

export function shouldShowCharCounter(length, limit = CAPTURE_CHAR_LIMIT) {
  return Number(length) > limit * CAPTURE_COUNTER_THRESHOLD
}

export function formatPreviewDate(dateStr, timeStr = '', referenceDate = new Date()) {
  if (!dateStr || typeof dateStr !== 'string') return ''
  const cleanDate = dateStr.trim().slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) return ''

  const todayStr = format(referenceDate, 'yyyy-MM-dd')
  const tomorrowStr = format(addDays(referenceDate, 1), 'yyyy-MM-dd')

  let base
  if (cleanDate === todayStr) {
    base = 'hoje'
  } else if (cleanDate === tomorrowStr) {
    base = 'amanhã'
  } else {
    const parsed = new Date(`${cleanDate}T12:00:00`)
    if (Number.isNaN(parsed.getTime())) return ''
    const weekday = SHORT_WEEKDAYS[parsed.getDay()]
    const sameYear = parsed.getFullYear() === referenceDate.getFullYear()
    const pattern = sameYear ? 'd MMM' : 'd MMM yyyy'
    const dayMonth = format(parsed, pattern, { locale: ptBR })
      .replace(/\./g, '')
      .replace(/,/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .toLocaleLowerCase('pt-BR')
    base = `${weekday} ${dayMonth}`
  }

  const cleanTime = typeof timeStr === 'string' ? timeStr.trim() : ''
  if (cleanTime && cleanTime !== '00:00') {
    return `${base}, ${cleanTime}`
  }
  return base
}

export function formatTimeBlockDetail(blockDate, startTime = '', endTime = '', referenceDate = new Date()) {
  const datePart = formatPreviewDate(blockDate, '', referenceDate)
  const cleanStart = typeof startTime === 'string' ? startTime.trim() : ''
  const cleanEnd = typeof endTime === 'string' ? endTime.trim() : ''
  const timePart = cleanStart && cleanEnd
    ? `${cleanStart}–${cleanEnd}`
    : cleanStart || ''
  return [datePart, timePart].filter(Boolean).join(' · ')
}

export function computeFirstNewCategoryIds(previewItems = []) {
  const seenCategories = new Set()
  const firstIds = new Set()
  for (const item of previewItems) {
    const draft = item?.draft
    if (!draft || draft.isProject || !draft.isReminder) continue
    const category = draft.category
    if (!category || typeof category !== 'object' || category.type !== 'new') continue
    const key = String(category.name || '').trim().toLocaleLowerCase('pt-BR')
    if (!key || seenCategories.has(key)) continue
    seenCategories.add(key)
    firstIds.add(item.id)
  }
  return firstIds
}

export function buildTaskPreviewDetails(
  draft,
  { projects = [], categories = [], isFirstNewCategory = false, referenceDate = new Date() } = {},
) {
  if (!draft) return []
  if (draft.isProject) {
    return [{ text: '+ novo projeto', tone: 'accent' }]
  }

  const parts = []

  // 1. Projeto ou categoria
  if (draft.isReminder) {
    const category = draft.category && typeof draft.category === 'object'
      ? draft.category
      : categories.find((candidate) => candidate.name === draft.category) || null
    const categoryName = String(
      category?.name || (typeof draft.category === 'string' ? draft.category : '') || '',
    ).trim()
    if (categoryName) {
      if (category?.type === 'new' && isFirstNewCategory) {
        parts.push({ text: `+ ${categoryName}`, tone: 'accent' })
      } else {
        parts.push({ text: categoryName, tone: 'muted' })
      }
    }
  } else {
    const selectedProject = projects.find((project) => project.id === Number(draft.projectId))
    const projectLabel = String(selectedProject?.title || draft.projectName || '').trim()
    const sectionLabel = String(draft.sectionName || '').trim()
    if (projectLabel) {
      parts.push({
        text: sectionLabel ? `${projectLabel} › ${sectionLabel}` : projectLabel,
        tone: 'muted',
      })
    } else if (sectionLabel) {
      parts.push({ text: sectionLabel, tone: 'muted' })
    }
  }

  // 2. Prioridade (apenas quando foge do padrão "média")
  if (draft.priority === 'alta') {
    parts.push({ text: 'Alta', tone: 'danger' })
  } else if (draft.priority === 'baixa') {
    parts.push({ text: 'Baixa', tone: 'muted' })
  }

  // 3. Status (apenas quando foge do padrão "A fazer")
  if (draft.status === 'Em andamento') {
    parts.push({ text: 'em andamento', tone: 'muted' })
  } else if (draft.status === 'Concluído') {
    parts.push({ text: 'concluído', tone: 'muted' })
  }

  // 4. Data e hora
  const dateText = formatPreviewDate(draft.dueDate, draft.dueTime, referenceDate)
  if (dateText) {
    parts.push({ text: dateText, tone: 'muted' })
  }

  return parts
}

function pluralize(count, singular, plural) {
  return `${count} ${count === 1 ? singular : plural}`
}

export function formatSaveBarSummary({
  preview = [],
  directoryPreview = [],
  timeBlockPreview = [],
} = {}) {
  const projectCount = preview.filter(({ draft }) => draft?.isProject).length
  const reminderCount = preview.filter(({ draft }) => !draft?.isProject && draft?.isReminder).length
  const taskCount = preview.length - projectCount - reminderCount
  const directoryCount = directoryPreview.length
  const blockCount = timeBlockPreview.length
  const total = preview.length + directoryCount + blockCount

  const parts = []
  if (reminderCount > 0) parts.push(pluralize(reminderCount, 'lembrete', 'lembretes'))
  if (projectCount > 0) parts.push(pluralize(projectCount, 'projeto', 'projetos'))
  if (taskCount > 0) parts.push(pluralize(taskCount, 'tarefa', 'tarefas'))
  if (directoryCount > 0) parts.push(pluralize(directoryCount, 'tópico', 'tópicos'))
  if (blockCount > 0) parts.push(pluralize(blockCount, 'bloco', 'blocos'))

  return {
    total,
    buttonLabel: total > 0 ? `Salvar tudo (${total})` : 'Salvar sugestões',
    summaryText: parts.join(' · '),
  }
}
