export function TaskOriginBadge({ origin, className = '' }) {
  if (!origin) return null
  return <span
    className={`task-card-project${origin.isProject ? '' : ' is-reminder'}${className ? ` ${className}` : ''}`}
    style={origin.isProject ? { '--project-color': origin.project.project_color || '#64748b' } : undefined}
    title={origin.title}
  >
    {origin.isProject && <span className="task-card-project-dot" aria-hidden="true" />}
    <span className="task-card-project-label">{origin.label}</span>
  </span>
}
