export function navigateToProjectKanban(projectId, directoryId, {
  setBoardProjectId,
  setBoardDirectoryId,
  setBoardViewMode,
  navigateTo,
}) {
  if (projectId == null) return
  setBoardProjectId(String(projectId))
  setBoardDirectoryId(directoryId == null ? '' : String(directoryId))
  setBoardViewMode('kanban')
  navigateTo('/quadro')
}

export function getBoardTaskIdsForProject(project, directoryId = null) {
  if (!project) return new Set()
  const directories = project.directories || []
  if (directoryId != null) {
    const directory = directories.find((item) => Number(item.id) === Number(directoryId))
    return new Set((directory?.tasks || []).map((task) => task.id))
  }
  return new Set([
    ...(project.tasks || []).map((task) => task.id),
    ...directories.flatMap((directory) => (directory.tasks || []).map((task) => task.id)),
  ])
}
