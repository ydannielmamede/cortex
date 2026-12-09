import { useCallback, useRef, useState } from 'react'
import { Archive, ArchiveRestore, Check, ChevronRight, CopyPlus, Folder, FolderPlus, FolderTree, MoreHorizontal, Pin, Settings, Timer, Trash2 } from 'lucide-react'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog.jsx'
import { Dialog } from '../../components/ui/Dialog.jsx'
import { IconText } from '../../components/ui/IconText.jsx'
import { SpinnerIcon } from '../../components/ui/SpinnerIcon.jsx'
import { useMenuKeyboard } from '../../hooks/useMenuKeyboard.js'
import { usePresence } from '../../motion.js'
import { api } from '../../services/api.js'
import { getProjectTasks } from '../../utils/projects.js'
import { formatCycleCount, formatFocusedMinutes } from '../pomodoro/pomodoro.js'
import { useOptionalPomodoro } from '../pomodoro/PomodoroProvider.jsx'
import { ProjectCardPreview, ProjectColorPicker } from './ProjectColorPicker.jsx'
import { ProjectNextTask, ProjectTaskForm, ProjectTaskList } from './ProjectTaskList.jsx'

export function ProjectDetail({ project, onRefresh, onProjectDeleted }) {
  const pomodoro = useOptionalPomodoro()
  const projectMenuRef = useRef(null)
  const projectMenuTriggerRef = useRef(null)
  const [directoryName, setDirectoryName] = useState('')
  const [expandedDirectories, setExpandedDirectories] = useState(() => (
    Object.fromEntries(project.directories.map((directory) => [directory.id, true]))
  ))
  const [directoryDialogOpen, setDirectoryDialogOpen] = useState(false)
  const [projectDialogOpen, setProjectDialogOpen] = useState(false)
  const [templateDialogOpen, setTemplateDialogOpen] = useState(false)
  const [templateName, setTemplateName] = useState('')
  const [savingTemplate, setSavingTemplate] = useState(false)
  const [templateSavedMsg, setTemplateSavedMsg] = useState('')
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [projectMenuOpen, setProjectMenuOpen] = useState(false)
  const closeProjectMenu = useCallback(() => setProjectMenuOpen(false), [])
  useMenuKeyboard({ open: projectMenuOpen, menuRef: projectMenuRef, triggerRef: projectMenuTriggerRef, onClose: closeProjectMenu })
  const { mounted: menuMounted, phase: menuPhase, willChangeStyle: menuWillChange } = usePresence(projectMenuOpen)
  const [deletingProject, setDeletingProject] = useState(false)
  const [savingProject, setSavingProject] = useState(false)
  const [creatingDirectory, setCreatingDirectory] = useState(false)
  const [projectTitle, setProjectTitle] = useState(project.title)
  const [projectDescription, setProjectDescription] = useState(project.description || '')
  const [projectColor, setProjectColor] = useState(project.project_color || '#6366f1')
  const [error, setError] = useState('')

  async function saveProject(event) {
    event.preventDefault()
    if (savingProject) return
    const trimmedTitle = projectTitle.trim()
    if (!trimmedTitle) {
      setError('Informe um nome para o projeto.')
      return
    }
    setError('')
    setSavingProject(true)
    try {
      await api(`/api/v1/tasks/${project.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          title: trimmedTitle,
          description: projectDescription.trim(),
          project_color: projectColor,
        }),
      })
      await onRefresh()
      setProjectDialogOpen(false)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setSavingProject(false)
    }
  }

  async function updateProjectArchive() {
    setError('')
    try {
      await api(`/api/v1/projects/${project.id}/archive`, {
        method: 'PATCH',
        body: JSON.stringify({ is_archived: !project.is_archived }),
      })
      await onRefresh()
      setProjectMenuOpen(false)
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  async function deleteProject() {
    setError('')
    setDeletingProject(true)
    try {
      await api(`/api/v1/projects/${project.id}`, { method: 'DELETE' })
      setDeleteDialogOpen(false)
      await onRefresh()
      onProjectDeleted()
    } catch (requestError) {
      setError(requestError.message)
      setDeletingProject(false)
      setDeleteDialogOpen(false)
    }
  }

  async function saveAsTemplate(event) {
    event.preventDefault()
    if (savingTemplate) return
    const cleanName = templateName.trim()
    if (!cleanName) {
      setError('Informe um nome para o template.')
      return
    }
    setError('')
    setSavingTemplate(true)
    try {
      await api('/api/v1/projects/templates', {
        method: 'POST',
        body: JSON.stringify({
          name: cleanName,
          source_project_id: project.id,
        }),
      })
      setTemplateDialogOpen(false)
      setTemplateSavedMsg(`Template "${cleanName}" salvo com sucesso.`)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setSavingTemplate(false)
    }
  }

  async function createDirectory(event) {
    event.preventDefault()
    if (creatingDirectory) return
    setError('')
    if (!directoryName.trim()) {
      setError('Informe um nome para o tópico.')
      return
    }
    setCreatingDirectory(true)
    try {
      await api(`/api/v1/projects/${project.id}/directories`, {
        method: 'POST',
        body: JSON.stringify({ name: directoryName.trim() }),
      })
      setDirectoryName('')
      await onRefresh()
      setDirectoryDialogOpen(false)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setCreatingDirectory(false)
    }
  }

  const projectTasks = getProjectTasks(project)
  const completedTasks = projectTasks.filter((task) => task.status === 'Concluído').length
  const taskCount = projectTasks.length
  const progress = taskCount ? completedTasks / taskCount : 0
  const projectComplete = taskCount > 0 && completedTasks === taskCount
  const isProjectFocused = Boolean(
    pomodoro?.activeSession
    && Number(pomodoro.activeSession.project_id) === Number(project.id),
  )

  return <article className="project-detail-card" style={{ '--category-color': project.project_color || '#6366f1' }}>
    <div className="project-heading">
      <div>
        <h1><Folder className="ui-icon project-category-icon" aria-hidden="true" /><span className="project-title">{project.title}</span></h1>
        {project.description && <p>{project.description}</p>}
      </div>
      <div className="project-actions-menu" ref={projectMenuRef}>
        <button ref={projectMenuTriggerRef} type="button" className="project-menu-trigger" aria-label={`Ações do projeto ${project.title}`} aria-haspopup="menu" aria-expanded={projectMenuOpen} onClick={() => setProjectMenuOpen((open) => !open)}>
          <MoreHorizontal className="ui-icon" aria-hidden="true" />
        </button>
        {menuMounted && <div className={`project-menu-popover is-${menuPhase}`} style={menuWillChange} role="menu" aria-label={`Ações do projeto ${project.title}`}>
          <button type="button" role="menuitem" onClick={() => { setProjectTitle(project.title); setProjectDescription(project.description || ''); setProjectColor(project.project_color || '#6366f1'); setError(''); setProjectDialogOpen(true); setProjectMenuOpen(false) }}><IconText icon={Settings}> Editar projeto</IconText></button>
          {taskCount > 0 && <button type="button" role="menuitem" onClick={() => { setTemplateName(project.title); setError(''); setTemplateSavedMsg(''); setTemplateDialogOpen(true); setProjectMenuOpen(false) }}><IconText icon={CopyPlus}> Salvar como template</IconText></button>}
          <button type="button" role="menuitem" onClick={updateProjectArchive}><IconText icon={project.is_archived ? ArchiveRestore : Archive}>{project.is_archived ? ' Restaurar' : ' Arquivar'}</IconText></button>
          <button type="button" role="menuitem" className="danger" disabled={deletingProject} onClick={() => { setProjectMenuOpen(false); setDeleteDialogOpen(true) }}><IconText icon={Trash2}> Excluir</IconText></button>
        </div>}
      </div>
    </div>
    <div className="project-progress-summary">
      <div className="project-progress-meta">
        <span className="project-progress-label">{completedTasks} de {taskCount} concluídas</span>
        {project.focused_cycles > 0 && <span className="project-focus-summary-chip" title="Tempo focado acumulado neste projeto">
          <Timer className="ui-icon" aria-hidden="true" />
          {formatCycleCount(project.focused_cycles)} · {formatFocusedMinutes(project.focused_minutes)}
          {project.focused_minutes_last_7_days > 0 ? ` (${formatFocusedMinutes(project.focused_minutes_last_7_days)} na semana)` : ''}
        </span>}
        {projectComplete && <span className="project-complete-badge">Concluído</span>}
        {projectComplete && !project.is_archived && <button type="button" className="project-inline-archive" onClick={updateProjectArchive}><Archive className="ui-icon" aria-hidden="true" /> Arquivar</button>}
      </div>
      <ProjectNextTask tasks={projectTasks} />
      <span
        className="project-progress-track"
        role="progressbar"
        aria-label={`Tarefas concluídas de ${project.title}`}
        aria-valuemin={0}
        aria-valuemax={taskCount || 1}
        aria-valuenow={completedTasks}
        aria-valuetext={`${completedTasks} de ${taskCount} tarefas concluídas`}
      >
        <span className="project-progress-fill" style={{ transform: `scaleX(${progress})` }} />
      </span>
    </div>
    <div id={`project-content-${project.id}`} className="project-content">
      <div className="project-content-actions">
        <ProjectTaskForm projectId={project.id} />
        <button type="button" className="project-action-button secondary" onClick={() => { setDirectoryName(''); setError(''); setDirectoryDialogOpen(true) }}><IconText icon={FolderPlus}> Novo tópico</IconText></button>
        {pomodoro && !project.is_archived && <button
          type="button"
          className={`project-action-button secondary project-focus-action${isProjectFocused ? ' is-active' : ''}`}
          onClick={() => void pomodoro.startFocusForProject(project.id, project.title)}
        >
          <IconText icon={Timer}>{isProjectFocused ? ' Em foco' : ' Focar no projeto'}</IconText>
        </button>}
      </div>
      {project.directories.length > 0 && <div className="project-section-heading"><h3><IconText icon={FolderTree}> Tópicos</IconText></h3></div>}
      {project.directories.map((directory) => {
        const completedDirectoryTasks = directory.tasks.filter((task) => task.status === 'Concluído').length
        const topicComplete = directory.tasks.length > 0 && completedDirectoryTasks === directory.tasks.length
        const isExpanded = Boolean(expandedDirectories[directory.id])
        return <section key={directory.id} className={`project-directory${topicComplete ? ' is-complete' : ''}`}>
          <div className="project-directory-heading">
            <button
              type="button"
              className="project-directory-toggle"
              aria-label={`${isExpanded ? 'Recolher' : 'Expandir'} ${directory.name}`}
              aria-expanded={isExpanded}
              onClick={() => setExpandedDirectories((current) => ({ ...current, [directory.id]: !current[directory.id] }))}
            >
              <ChevronRight className={`ui-icon disclosure-arrow${isExpanded ? ' expanded' : ''}`} aria-hidden="true" />
              <span className="project-directory-name">{directory.name}</span>
              <span className={`project-directory-count${topicComplete ? ' is-complete' : ''}`} aria-label={`${completedDirectoryTasks} de ${directory.tasks.length} tarefas concluídas`}>
                {topicComplete && <Check className="ui-icon" aria-hidden="true" />}
                {completedDirectoryTasks}/{directory.tasks.length}
              </span>
            </button>
            <ProjectTaskForm projectId={project.id} directoryId={directory.id} />
          </div>
          <div className={`accordion-collapse${isExpanded ? ' is-open' : ''}`} aria-hidden={!isExpanded}>
            <div className="accordion-collapse-inner">
              {directory.tasks.length ? <ProjectTaskList tasks={directory.tasks} onError={setError} /> : <p className="project-directory-empty">Este tópico ainda não tem tarefas.</p>}
            </div>
          </div>
        </section>
      })}
      <div className="project-section-heading"><h3><IconText icon={Pin}> Sem tópico</IconText></h3></div>
      {project.tasks.length ? <ProjectTaskList tasks={project.tasks} onError={setError} /> : <p className="project-directory-empty">Ainda não há tarefas fora de tópicos.</p>}
    </div>
    {templateSavedMsg && <p className="project-template-saved-msg" role="status">{templateSavedMsg}</p>}
    {error && <p className="error">{error}</p>}
    <Dialog open={directoryDialogOpen} title="Novo tópico" onClose={() => { if (!creatingDirectory) setDirectoryDialogOpen(false) }}>
      <form className="project-dialog-form" onSubmit={createDirectory}>
        <label>Nome do tópico<input required maxLength={100} autoFocus disabled={creatingDirectory} value={directoryName} onChange={(event) => setDirectoryName(event.target.value)} placeholder="Ex.: Fundamentos" /></label>
        {error && <p key={error} className="error" role="alert">{error}</p>}
        <div className="project-dialog-footer">
          <button type="submit" disabled={creatingDirectory} aria-busy={creatingDirectory}>
            {creatingDirectory ? <><SpinnerIcon tone="icon-tone-violet" /> Criando tópico...</> : <IconText icon={Check}> Criar tópico</IconText>}
          </button>
        </div>
      </form>
    </Dialog>
    <Dialog open={projectDialogOpen} title={`Editar projeto: ${project.title}`} onClose={() => { if (!savingProject) setProjectDialogOpen(false) }}>
      <form className="project-dialog-form" onSubmit={saveProject}>
        <ProjectCardPreview title={projectTitle} description={projectDescription} color={projectColor} />
        <label>Nome do projeto<input required maxLength={200} autoFocus disabled={savingProject} value={projectTitle} onChange={(event) => setProjectTitle(event.target.value)} placeholder="Ex.: Aprender Python" /></label>
        <label>Descrição (opcional)<textarea rows={2} className="project-description-input" disabled={savingProject} value={projectDescription} onChange={(event) => setProjectDescription(event.target.value)} placeholder="Resumo curto do objetivo" /></label>
        <ProjectColorPicker value={projectColor} onChange={setProjectColor} disabled={savingProject} />
        {error && <p key={error} className="error" role="alert">{error}</p>}
        <div className="project-dialog-footer">
          <button type="submit" disabled={savingProject} aria-busy={savingProject}>
            {savingProject ? <><SpinnerIcon tone="icon-tone-violet" /> Salvando...</> : <IconText icon={Check}> Salvar alterações</IconText>}
          </button>
        </div>
      </form>
    </Dialog>
    <Dialog open={templateDialogOpen} title="Salvar projeto como template" onClose={() => { if (!savingTemplate) setTemplateDialogOpen(false) }}>
      <form className="project-dialog-form" onSubmit={saveAsTemplate}>
        <p className="project-directory-empty">Os tópicos, tarefas, estimativas e checklists deste projeto serão salvos como um modelo reutilizável (sem datas nem status concluído).</p>
        <label>Nome do template<input required maxLength={120} autoFocus disabled={savingTemplate} value={templateName} onChange={(event) => setTemplateName(event.target.value)} placeholder="Ex.: Meu fluxo padrão" /></label>
        {error && <p key={error} className="error" role="alert">{error}</p>}
        <div className="project-dialog-footer">
          <button type="submit" disabled={savingTemplate} aria-busy={savingTemplate}>
            {savingTemplate ? <><SpinnerIcon tone="icon-tone-violet" /> Salvando template...</> : <IconText icon={Check}> Salvar template</IconText>}
          </button>
        </div>
      </form>
    </Dialog>
    <ConfirmDialog
      open={deleteDialogOpen}
      title={`Excluir "${project.title}"?`}
      message="As tarefas vinculadas a este projeto serão mantidas como tarefas soltas."
      confirmLabel="Excluir projeto"
      danger
      busy={deletingProject}
      onCancel={() => setDeleteDialogOpen(false)}
      onConfirm={deleteProject}
    />
  </article>
}
