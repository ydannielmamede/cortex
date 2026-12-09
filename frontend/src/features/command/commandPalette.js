export function normalizeSearchText(value) {
  if (!value) return ''
  return String(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('pt-BR')
    .trim()
}

export function suggestCalibratedMinutes(estimatedMinutes, ratio) {
  const est = Number(estimatedMinutes)
  const factor = Number(ratio)
  if (!Number.isFinite(est) || est <= 0 || !Number.isFinite(factor) || factor <= 0) {
    return null
  }
  const clampedFactor = Math.max(0.4, Math.min(3.0, factor))
  const raw = est * clampedFactor
  const step = raw >= 45 ? 15 : 5
  const rounded = Math.max(5, Math.min(480, Math.round(raw / step) * step))
  if (Math.abs(rounded - est) < 5) return null
  return rounded
}

function matchScore(queryNorm, primaryNorm, secondaryNorm = '') {
  if (!queryNorm) return 1
  if (primaryNorm === queryNorm) return 100
  if (primaryNorm.startsWith(queryNorm)) return 80
  if (primaryNorm.includes(queryNorm)) return 60
  if (secondaryNorm && secondaryNorm.includes(queryNorm)) return 35
  const tokens = queryNorm.split(/\s+/).filter(Boolean)
  if (tokens.length > 1) {
    const combined = `${primaryNorm} ${secondaryNorm}`
    if (tokens.every((token) => combined.includes(token))) return 45
  }
  return 0
}

export function buildCommandPaletteItems({
  query = '',
  tasks = [],
  projects = [],
  actions = [],
}) {
  const q = normalizeSearchText(query)
  const items = []

  // 1. Ações rápidas
  for (const action of actions) {
    const score = matchScore(
      q,
      normalizeSearchText(action.title),
      normalizeSearchText(`${action.subtitle || ''} ${action.keywords || ''}`),
    )
    if (score > 0) {
      items.push({
        ...action,
        kind: 'action',
        group: 'Ações rápidas',
        score: q ? score + 5 : 50,
      })
    }
  }

  // Mapa rápido de projeto por tarefa
  const projectByTaskId = new Map()
  for (const project of projects) {
    for (const task of project.tasks || []) projectByTaskId.set(task.id, project)
    for (const dir of project.directories || []) {
      for (const task of dir.tasks || []) projectByTaskId.set(task.id, project)
    }
  }

  // 2. Projetos e tópicos
  for (const project of projects) {
    if (!project || !project.is_project) continue
    const projScore = matchScore(
      q,
      normalizeSearchText(project.title),
      normalizeSearchText(project.description || ''),
    )
    if ((q && projScore > 0) || (!q && !project.is_archived && project.status !== 'Concluído')) {
      items.push({
        id: `project:${project.id}`,
        kind: 'project',
        group: 'Projetos',
        title: project.title,
        subtitle: project.is_archived ? 'Projeto arquivado' : (project.description || 'Projeto'),
        color: project.project_color || '#6366f1',
        projectId: project.id,
        canFocus: !project.is_archived && project.status !== 'Concluído',
        score: q ? projScore + (project.is_archived ? -10 : 10) : 30,
      })
    }

    if (q) {
      for (const dir of project.directories || []) {
        const dirScore = matchScore(
          q,
          normalizeSearchText(dir.name),
          normalizeSearchText(project.title),
        )
        if (dirScore > 0) {
          items.push({
            id: `directory:${dir.id}`,
            kind: 'directory',
            group: 'Tópicos',
            title: dir.name,
            subtitle: `Tópico em ${project.title}`,
            color: project.project_color || '#6366f1',
            projectId: project.id,
            canFocus: false,
            score: dirScore,
          })
        }
      }
    }
  }

  // 3. Tarefas e lembretes
  for (const task of tasks) {
    if (!task || task.is_project) continue
    const parentProject = projectByTaskId.get(task.id)
    const originLabel = parentProject
      ? parentProject.title
      : task.is_reminder
        ? (task.category?.name || 'Lembrete')
        : 'Tarefa'
    const taskScore = matchScore(
      q,
      normalizeSearchText(task.title),
      normalizeSearchText(`${task.description || ''} ${originLabel}`),
    )

    if (!q) {
      if (task.status === 'Em andamento') {
        items.push({
          id: `task:${task.id}`,
          kind: 'task',
          group: 'Em andamento',
          title: task.title,
          subtitle: originLabel,
          color: parentProject?.project_color || task.category?.color || '#64748b',
          taskId: task.id,
          status: task.status,
          canFocus: true,
          score: 40,
        })
      }
      continue
    }

    if (taskScore > 0) {
      const statusPenalty = task.status === 'Concluído' ? -15 : (task.status === 'Em andamento' ? 12 : 0)
      items.push({
        id: `task:${task.id}`,
        kind: 'task',
        group: task.is_reminder ? 'Lembretes' : 'Tarefas',
        title: task.title,
        subtitle: `${originLabel} · ${task.status}`,
        color: parentProject?.project_color || task.category?.color || '#64748b',
        taskId: task.id,
        status: task.status,
        canFocus: task.status !== 'Concluído',
        score: taskScore + statusPenalty,
      })
    }
  }

  if (!q) {
    const actionsList = items.filter((item) => item.kind === 'action').slice(0, 8)
    const inProgressList = items.filter((item) => item.kind === 'task').slice(0, 4)
    const projectsList = items.filter((item) => item.kind === 'project').slice(0, 3)
    return [...actionsList, ...inProgressList, ...projectsList]
  }

  return items
    .sort((left, right) => right.score - left.score || left.title.localeCompare(right.title, 'pt-BR'))
    .slice(0, 20)
}
