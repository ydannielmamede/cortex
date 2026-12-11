import { useId, useState } from 'react'
import { ArrowUpRight, ChevronDown, Folder, LayoutDashboard } from 'lucide-react'

export function ProjectSectionPicker({
  projectContext,
  projects = [],
  onOpenProject,
  onOpenProjectBoard,
}) {
  const [expanded, setExpanded] = useState(false)
  const menuId = useId()
  const project = projects.find((item) => Number(item.id) === Number(projectContext?.projectId))
  const directories = project?.directories || []

  if (!projectContext || (!onOpenProject && !onOpenProjectBoard)) return null

  function openProjectBoard(directoryId = null) {
    onOpenProjectBoard?.(projectContext.projectId, directoryId)
    setExpanded(false)
  }

  return <div className={`routine-section-picker${expanded ? ' is-expanded' : ''}`}>
    <button
      type="button"
      className={`routine-section-toggle routine-project-menu-trigger${expanded ? ' is-expanded' : ''}`}
      style={{ '--project-pill-color': projectContext.projectColor }}
      aria-expanded={expanded}
      aria-controls={menuId}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={() => setExpanded((current) => !current)}
    >
      <Folder className="ui-icon" aria-hidden="true" />
      <span>
        {projectContext.projectTitle}
        {projectContext.directoryName ? ` · ${projectContext.directoryName}` : ''}
      </span>
      <ChevronDown className="ui-icon routine-project-menu-chevron" aria-hidden="true" />
    </button>
    {expanded && <div id={menuId} className="routine-section-options" role="group" aria-label={`Ações para ${projectContext.projectTitle}`}>
      {onOpenProjectBoard && <>
        <button
          type="button"
          className="routine-section-option"
          onPointerDown={(event) => event.stopPropagation()}
          onClick={() => openProjectBoard()}
        >
          <LayoutDashboard className="ui-icon" aria-hidden="true" />
          <span>Todas as tarefas no Kanban</span>
        </button>
        {directories.length > 0 && <div className="routine-section-menu-label">Seções</div>}
        {directories.map((directory) => {
          const openCount = (directory.tasks || []).filter((task) => task.status !== 'Concluído').length
          return <button
            key={directory.id}
            type="button"
            className="routine-section-option"
            onPointerDown={(event) => event.stopPropagation()}
            onClick={() => openProjectBoard(directory.id)}
          >
            <Folder className="ui-icon" aria-hidden="true" />
            <span>{directory.name}</span>
            <small>{openCount}</small>
          </button>
        })}
      </>}
      {onOpenProject && <button
        type="button"
        className="routine-section-option routine-project-menu-open"
        onPointerDown={(event) => event.stopPropagation()}
        onClick={() => {
          onOpenProject(projectContext.projectId)
          setExpanded(false)
        }}
      >
        <ArrowUpRight className="ui-icon" aria-hidden="true" />
        <span>Abrir projeto</span>
      </button>}
    </div>}
  </div>
}
