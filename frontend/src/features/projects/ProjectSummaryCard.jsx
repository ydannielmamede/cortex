import { useCallback, useRef, useState } from 'react'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { Archive, ArchiveRestore, Check, Folder, MoreHorizontal, Plus, Settings, Timer, Trash2 } from 'lucide-react'
import { useTaskEditor } from '../../components/TaskEditor/TaskEditorProvider.jsx'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog.jsx'
import { Dialog } from '../../components/ui/Dialog.jsx'
import { IconText } from '../../components/ui/IconText.jsx'
import { useMenuKeyboard } from '../../hooks/useMenuKeyboard.js'
import { getStaggerStyle, usePresence } from '../../motion.js'
import { api } from '../../services/api.js'
import { localDateToday } from '../../utils/dates.js'
import { getProjectSummary } from '../../utils/projects.js'
import { formatFocusedMinutes } from '../pomodoro/pomodoro.js'
import { useOptionalPomodoro } from '../pomodoro/PomodoroProvider.jsx'
import { ProjectCardPreview, ProjectColorPicker } from './ProjectColorPicker.jsx'

export function ProjectSummaryCard({ project, onOpenProject, onArchiveProject, onDeleteProject, onTasksChanged, staggerIndex = null }) {
  const { openNewTask } = useTaskEditor()
  const pomodoro = useOptionalPomodoro()
  const projectMenuRef = useRef(null)
  const projectMenuTriggerRef = useRef(null)
  const [projectMenuOpen, setProjectMenuOpen] = useState(false)
  const closeProjectMenu = useCallback(() => setProjectMenuOpen(false), [])
  useMenuKeyboard({ open: projectMenuOpen, menuRef: projectMenuRef, triggerRef: projectMenuTriggerRef, onClose: closeProjectMenu })
  const { mounted: menuMounted, phase: menuPhase, willChangeStyle: menuWillChange } = usePresence(projectMenuOpen)
  const [editDialogOpen, setEditDialogOpen] = useState(false)
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [projectTitle, setProjectTitle] = useState(project.title)
  const [projectDescription, setProjectDescription] = useState(project.description || '')
  const [projectColor, setProjectColor] = useState(project.project_color || '#6366f1')
  const { completedTasks, inProgressCount, taskCount, directoryCount, progress, completed, overdueCount, nextTask } = getProjectSummary(project, localDateToday())
  const progressPercent = Math.round(progress * 100)
  const nextTaskOverdue = Boolean(nextTask?.due_at && nextTask.due_at.slice(0, 10) < localDateToday())
  const nextTaskDeadline = nextTask?.due_at
    ? format(new Date(`${nextTask.due_at.slice(0, 10)}T12:00:00`), 'EEE d', { locale: ptBR }).replace(/\.$/, '').replace(/^(\S{3})\S*/, '$1')
    : null
  const [actionError, setActionError] = useState('')
  const [savingAction, setSavingAction] = useState(false)
  const isProjectFocused = Boolean(
    pomodoro?.activeSession
    && Number(pomodoro.activeSession.project_id) === Number(project.id),
  )

  async function handleSaveProject(event) {
    event.preventDefault()
    setSavingAction(true)
    setActionError('')
    try {
      await api(`/api/v1/tasks/${project.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          title: projectTitle.trim(),
          description: projectDescription || null,
          project_color: projectColor,
        }),
      })
      await onTasksChanged()
      setEditDialogOpen(false)
    } catch (requestError) {
      setActionError(requestError.message)
    } finally {
      setSavingAction(false)
    }
  }

  async function handleArchiveProject() {
    setSavingAction(true)
    setActionError('')
    try {
      await onArchiveProject(project)
    } catch (requestError) {
      setActionError(requestError.message)
    } finally {
      setSavingAction(false)
    }
  }

  async function handleDeleteProject() {
    setSavingAction(true)
    setActionError('')
    try {
      await onDeleteProject(project)
      setDeleteDialogOpen(false)
    } catch (requestError) {
      setActionError(requestError.message)
      setSavingAction(false)
    }
  }

  return <article
    className={`project-summary-card${completed ? ' is-completed' : ''}${menuMounted ? ' menu-open' : ''}${staggerIndex !== null ? ' stagger-item' : ''}`}
    style={{ '--category-color': project.project_color || '#6366f1', ...(staggerIndex !== null ? getStaggerStyle(staggerIndex) : {}) }}
  >
    <div className="project-actions-menu project-summary-actions-menu" ref={projectMenuRef}>
      <button ref={projectMenuTriggerRef} type="button" className="project-menu-trigger" aria-label={`Ações do projeto ${project.title}`} aria-haspopup="menu" aria-expanded={projectMenuOpen} onClick={() => setProjectMenuOpen((open) => !open)}>
        <MoreHorizontal className="ui-icon" aria-hidden="true" />
      </button>
      {menuMounted && <div className={`project-menu-popover is-${menuPhase}`} style={menuWillChange} role="menu" aria-label={`Ações do projeto ${project.title}`}>
        {!project.is_archived && <button type="button" role="menuitem" onClick={() => {
          setProjectMenuOpen(false)
          openNewTask({ projectId: project.id, source: 'projects' })
        }}><IconText icon={Plus}> Nova tarefa</IconText></button>}
        <button type="button" role="menuitem" onClick={() => {
          setProjectTitle(project.title)
          setProjectDescription(project.description || '')
          setProjectColor(project.project_color || '#6366f1')
          setActionError('')
          setEditDialogOpen(true)
          setProjectMenuOpen(false)
        }}><IconText icon={Settings}> Editar</IconText></button>
        <button type="button" role="menuitem" disabled={savingAction} onClick={handleArchiveProject}>
          <IconText icon={project.is_archived ? ArchiveRestore : Archive}>{project.is_archived ? ' Restaurar' : ' Arquivar'}</IconText>
        </button>
        <button type="button" role="menuitem" className="danger" disabled={savingAction} onClick={() => {
          setProjectMenuOpen(false)
          setDeleteDialogOpen(true)
        }}>
          <IconText icon={Trash2}> Excluir</IconText>
        </button>
      </div>}
    </div>
    <button type="button" className="project-summary-card-open" onClick={() => onOpenProject(project.id)} aria-label={`Abrir projeto ${project.title}`}>
      <span className="project-summary-card-top">
        <span className="project-summary-category-icon" aria-hidden="true">
          <Folder className="ui-icon" aria-hidden="true" />
        </span>
        <span className="project-summary-badges">
          {project.focused_minutes_last_7_days > 0 && <span className="project-focus-week-badge" title="Tempo focado nos últimos 7 dias">
            <Timer className="ui-icon" aria-hidden="true" /> {formatFocusedMinutes(project.focused_minutes_last_7_days)}/sem
          </span>}
          {inProgressCount > 0 && <span className="project-in-progress-badge">{inProgressCount} em andamento</span>}
          {overdueCount > 0 && <span className="project-overdue-count">{overdueCount} atrasada{overdueCount === 1 ? '' : 's'}</span>}
        </span>
      </span>
      <span className="project-summary-title-row">
        <strong className="project-summary-title">{project.title}</strong>
      </span>
      {project.description && <span className="project-summary-description">{project.description}</span>}
      {taskCount > 0 && <span className="project-summary-progress-block">
        <span className="project-summary-progress-meta">
          <span>{completedTasks} de {taskCount} {taskCount === 1 ? 'tarefa' : 'tarefas'}{directoryCount > 0 ? ` · ${directoryCount} ${directoryCount === 1 ? 'tópico' : 'tópicos'}` : ''}</span>
          <strong>{progressPercent}%</strong>
        </span>
        <span
          className="project-summary-card-progress-track"
          role="progressbar"
          aria-label={`Tarefas concluídas de ${project.title}`}
          aria-valuemin={0}
          aria-valuemax={taskCount}
          aria-valuenow={completedTasks}
          aria-valuetext={`${completedTasks} de ${taskCount} tarefas concluídas`}
        >
          <span className="project-summary-card-progress-fill" style={{ transform: `scaleX(${progress})` }} />
        </span>
      </span>}
    </button>
    <div className="project-summary-card-footer">
      <div className="project-summary-footer-row">
        {nextTask && <span className={`project-summary-next-task${nextTaskOverdue ? ' overdue' : ''}`}>
          <strong className="project-summary-next-label">Próxima:</strong> {nextTask.title}{nextTaskDeadline && <> · {nextTaskDeadline}</>}
        </span>}
        {taskCount === 0 && <button
          type="button"
          className="project-summary-card-action add-task"
          onClick={() => openNewTask({ projectId: project.id, source: 'projects' })}
        >+ Adicionar primeira tarefa</button>}
        {completed && <div className="project-summary-completed-actions">
          <span>Concluído</span>
          <button
            type="button"
            className="project-summary-card-action project-summary-archive-action"
            onClick={handleArchiveProject}
            disabled={savingAction}
            aria-label={`${project.is_archived ? 'Restaurar' : 'Arquivar'} projeto ${project.title}`}
          >
            <IconText icon={project.is_archived ? ArchiveRestore : Archive}>{savingAction ? ' Salvando…' : project.is_archived ? ' Restaurar' : ' Arquivar'}</IconText>
          </button>
        </div>}
        {pomodoro && !project.is_archived && !completed && <button
          type="button"
          className={`project-summary-focus-btn${isProjectFocused ? ' is-active' : ''}`}
          aria-label={isProjectFocused ? `Em foco no projeto ${project.title}` : `Focar no projeto ${project.title}`}
          onClick={() => void pomodoro.startFocusForProject(project.id, project.title)}
        >
          <Timer className="ui-icon" aria-hidden="true" />
          <span>{isProjectFocused ? 'Focando' : 'Focar'}</span>
        </button>}
      </div>
      {actionError && <span className="project-summary-card-error" role="alert">{actionError}</span>}
    </div>
    <Dialog open={editDialogOpen} title={`Editar projeto: ${project.title}`} onClose={() => setEditDialogOpen(false)}>
      <form className="project-dialog-form" onSubmit={handleSaveProject}>
        <ProjectCardPreview title={projectTitle} description={projectDescription} color={projectColor} />
        <label>Nome do projeto<input required maxLength={200} autoFocus value={projectTitle} onChange={(event) => setProjectTitle(event.target.value)} /></label>
        <label>Descrição (opcional)<textarea rows={2} className="project-description-input" value={projectDescription} onChange={(event) => setProjectDescription(event.target.value)} placeholder="Resumo curto do objetivo" /></label>
        <ProjectColorPicker value={projectColor} onChange={setProjectColor} />
        {actionError && <p className="error">{actionError}</p>}
        <div className="project-dialog-footer">
          <button type="submit" disabled={savingAction}><IconText icon={Check}>{savingAction ? ' Salvando…' : ' Salvar alterações'}</IconText></button>
        </div>
      </form>
    </Dialog>
    <ConfirmDialog
      open={deleteDialogOpen}
      title={`Excluir "${project.title}"?`}
      message="As tarefas vinculadas a este projeto serão mantidas como tarefas soltas."
      confirmLabel="Excluir projeto"
      danger
      busy={savingAction}
      onCancel={() => setDeleteDialogOpen(false)}
      onConfirm={handleDeleteProject}
    />
  </article>
}
