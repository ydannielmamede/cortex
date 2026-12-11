export function navigateToProjectKanban(projectId, {
  setBoardProjectId,
  setBoardViewMode,
  navigateTo,
}) {
  if (projectId == null) return
  setBoardProjectId(String(projectId))
  setBoardViewMode('kanban')
  navigateTo('/quadro')
}
