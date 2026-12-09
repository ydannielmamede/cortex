import { useState } from 'react'
import { Check, ChevronLeft, CopyPlus, Plus, Rocket, Search } from 'lucide-react'
import { Dialog } from '../../components/ui/Dialog.jsx'
import { IconText } from '../../components/ui/IconText.jsx'
import { SpinnerIcon } from '../../components/ui/SpinnerIcon.jsx'
import { getStaggerStyle, useTemporaryWillChange } from '../../motion.js'
import { api } from '../../services/api.js'
import { getProjectTasks, sortProjectSummaries } from '../../utils/projects.js'
import { ProjectCardPreview, ProjectColorPicker } from './ProjectColorPicker.jsx'
import { ProjectDetail } from './ProjectDetail.jsx'
import { ProjectSummaryCard } from './ProjectSummaryCard.jsx'
import { ProjectTemplateDialog } from './ProjectTemplateDialog.jsx'

export function ProjectsView({ projects, onTasksChanged, onOpenProject, showArchived, onShowArchivedChange }) {
  const [dialogOpen, setDialogOpen] = useState(false)
  const [templatesOpen, setTemplatesOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [projectColor, setProjectColor] = useState('#6366f1')
  const [searchQuery, setSearchQuery] = useState('')
  const [creatingProject, setCreatingProject] = useState(false)
  const [error, setError] = useState('')

  const activeProjects = projects.filter((project) => !project.is_archived)
  const activeProjectCount = activeProjects.length
  const archivedProjectCount = projects.length - activeProjectCount
  const totalInProgressTasks = activeProjects.reduce((total, project) => (
    total + getProjectTasks(project).filter((task) => task.status === 'Em andamento').length
  ), 0)
  const showProjectFilters = projects.length > 1
  const normalizedSearch = searchQuery.trim().toLocaleLowerCase('pt-BR')
  const visibleProjects = sortProjectSummaries(projects.filter((project) => {
    if (project.is_archived !== showArchived) return false
    if (normalizedSearch && !`${project.title} ${project.description || ''}`.toLocaleLowerCase('pt-BR').includes(normalizedSearch)) return false
    return true
  }))

  function openCreateProject() {
    setError('')
    setDialogOpen(true)
  }

  async function createProject(event) {
    event.preventDefault()
    if (creatingProject) return
    setError('')
    setCreatingProject(true)
    try {
      await api('/api/v1/projects', {
        method: 'POST',
        body: JSON.stringify({
          title,
          description: description || null,
          project_color: projectColor,
        }),
      })
      setTitle('')
      setDescription('')
      setProjectColor('#6366f1')
      await onTasksChanged()
      setDialogOpen(false)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setCreatingProject(false)
    }
  }

  async function archiveProject(project) {
    await api(`/api/v1/projects/${project.id}/archive`, {
      method: 'PATCH',
      body: JSON.stringify({ is_archived: !project.is_archived }),
    })
    await onTasksChanged()
  }

  async function deleteProject(project) {
    await api(`/api/v1/projects/${project.id}`, { method: 'DELETE' })
    await onTasksChanged()
  }

  const pageWillChange = useTemporaryWillChange(`projects-${showArchived}`, '--duracao-media', 250)

  return <main className="projects-view page-container page-enter" style={pageWillChange}>
    <div className="projects-page-heading">
      <div className="projects-page-title-block">
        <h1><IconText icon={Rocket}> Projetos</IconText></h1>
        <p className="projects-page-subtitle">
          {activeProjectCount === 0
            ? 'Crie projetos para organizar suas entregas e puxar tarefas para o Quadro.'
            : `${activeProjectCount} ${activeProjectCount === 1 ? 'ativo' : 'ativos'} · ${totalInProgressTasks > 0 ? `${totalInProgressTasks} ${totalInProgressTasks === 1 ? 'tarefa em andamento no Quadro' : 'tarefas em andamento no Quadro'}` : 'nenhuma tarefa em andamento no Quadro'}`}
        </p>
      </div>
    </div>
    <div className="project-list-toolbar">
      <div className="project-list-tabs" role="group" aria-label="Filtrar projetos">
        <button type="button" className={!showArchived ? 'active' : ''} aria-pressed={!showArchived} onClick={() => onShowArchivedChange(false)}>Ativos <span>{activeProjectCount}</span></button>
        <button type="button" className={showArchived ? 'active' : ''} aria-pressed={showArchived} onClick={() => onShowArchivedChange(true)}>Arquivados <span>{archivedProjectCount}</span></button>
      </div>
      <div className="project-list-toolbar-right">
        {showProjectFilters && <label className="project-search">
          <Search className="ui-icon" aria-hidden="true" />
          <input type="search" aria-label="Buscar projetos por nome ou descrição" value={searchQuery} onChange={(event) => setSearchQuery(event.target.value)} placeholder="Buscar projetos" />
        </label>}
        <button type="button" className="project-action-button secondary" onClick={() => setTemplatesOpen(true)}>
          <IconText icon={CopyPlus}> Templates</IconText>
        </button>
      </div>
    </div>
    {error && <p className="error">{error}</p>}
    {visibleProjects.length === 0
      ? <div className="projects-empty-state content-fade-in">
        <p>{normalizedSearch ? 'Nenhum projeto encontrado com essa busca.' : showArchived ? 'Nenhum projeto arquivado.' : 'Você ainda não tem projetos ativos.'}</p>
        {!showArchived && !normalizedSearch && <button type="button" className="project-summary-create-card" onClick={openCreateProject}><Plus className="ui-icon" aria-hidden="true" /><span>Novo projeto</span></button>}
      </div>
      : <div key={showArchived ? 'archived' : 'active'} className="project-summary-grid board-view-enter">{visibleProjects.map((project, index) => <ProjectSummaryCard key={project.id} project={project} onOpenProject={onOpenProject} onArchiveProject={archiveProject} onDeleteProject={deleteProject} onTasksChanged={onTasksChanged} staggerIndex={index} />)}{!showArchived && <button type="button" className="project-summary-create-card stagger-item" style={getStaggerStyle(visibleProjects.length)} onClick={openCreateProject}><Plus className="ui-icon" aria-hidden="true" /><span>Novo projeto</span></button>}</div>}
    <Dialog open={dialogOpen} title="Criar novo projeto" onClose={() => { if (!creatingProject) setDialogOpen(false) }}>
      <form className="project-dialog-form" onSubmit={createProject}>
        <ProjectCardPreview title={title} description={description} color={projectColor} />
        <label>Nome do projeto<input required maxLength={200} autoFocus disabled={creatingProject} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Ex.: Aprender Python" /></label>
        <label>Descrição (opcional)<textarea rows={2} className="project-description-input" disabled={creatingProject} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Resumo curto do objetivo" /></label>
        <ProjectColorPicker value={projectColor} onChange={setProjectColor} disabled={creatingProject} />
        {error && <p key={error} className="error" role="alert">{error}</p>}
        <div className="project-dialog-footer">
          <button type="submit" disabled={creatingProject} aria-busy={creatingProject}>
            {creatingProject ? <><SpinnerIcon tone="icon-tone-violet" /> Criando projeto...</> : <IconText icon={Check}> Criar projeto</IconText>}
          </button>
        </div>
      </form>
    </Dialog>
    <ProjectTemplateDialog
      open={templatesOpen}
      onClose={() => setTemplatesOpen(false)}
      onProjectCreated={async (created) => {
        await onTasksChanged()
        if (created?.id) onOpenProject?.(created.id)
      }}
    />
  </main>
}

export function ProjectDetailPage({ project, onBack, onRefresh, loading }) {
  const pageWillChange = useTemporaryWillChange(`project-${project?.id ?? 'loading'}`, '--duracao-media', 250)

  return <main className="project-detail-page page-container page-enter" style={pageWillChange}>
    <button type="button" className="project-back-button" onClick={onBack}>
      <ChevronLeft className="ui-icon" aria-hidden="true" /> Voltar aos projetos
    </button>
    {loading
      ? <section className="project-detail-skeleton" aria-busy="true" aria-label="Carregando projeto">
        <div className="skeleton-line skeleton-title" />
        <div className="skeleton-line skeleton-subtitle" />
        <div className="skeleton-card skeleton-row" />
        <div className="skeleton-card skeleton-row" />
        <div className="skeleton-card skeleton-row" />
      </section>
      : project
        ? <div className="content-fade-in"><ProjectDetail project={project} onRefresh={onRefresh} onProjectDeleted={onBack} /></div>
        : <section className="project-not-found content-fade-in">
          <h1>Projeto não encontrado</h1>
          <p>Este projeto pode ter sido excluído ou não está disponível.</p>
          <button type="button" className="project-action-button primary" onClick={onBack}>Voltar aos projetos</button>
        </section>}
  </main>
}
