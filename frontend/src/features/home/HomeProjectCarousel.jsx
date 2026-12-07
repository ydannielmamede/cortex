import { useEffect, useRef, useState } from 'react'
import { ArrowRight, ChevronLeft, ChevronRight, Folder, Plus } from 'lucide-react'
import { useTaskEditor } from '../../components/TaskEditor/TaskEditorProvider.jsx'
import { IconText } from '../../components/ui/IconText.jsx'
import { prefersReducedMotion } from '../../motion.js'
import { localDateToday } from '../../utils/dates.js'
import { getProjectSummary } from '../../utils/projects.js'
import { ProjectNextTask } from '../projects/ProjectTaskList.jsx'

export function HomeProjectCarousel({ projects, onOpenProject, onCreateProject }) {
  const carouselRef = useRef(null)
  const dragRef = useRef({ pointerId: null, startX: 0, startY: 0, startScrollLeft: 0, moved: false, captureTarget: null })
  const suppressClickRef = useRef(false)
  const [dragging, setDragging] = useState(false)
  const [carouselPosition, setCarouselPosition] = useState({ canScroll: false, atStart: true, atEnd: true })
  const { openNewTask } = useTaskEditor()
  const activeProjects = projects.filter((project) => project.status !== 'Concluído')

  useEffect(() => {
    const carousel = carouselRef.current
    if (!carousel) return undefined

    function updatePosition() {
      const maxScroll = carousel.scrollWidth - carousel.clientWidth
      setCarouselPosition({
        canScroll: maxScroll > 2,
        atStart: carousel.scrollLeft <= 2,
        atEnd: maxScroll <= 2 || carousel.scrollLeft >= maxScroll - 2,
      })
    }

    const resizeObserver = new ResizeObserver(updatePosition)
    resizeObserver.observe(carousel)
    Array.from(carousel.children).forEach((child) => resizeObserver.observe(child))
    carousel.addEventListener('scroll', updatePosition, { passive: true })
    window.addEventListener('resize', updatePosition)
    updatePosition()
    return () => {
      resizeObserver.disconnect()
      carousel.removeEventListener('scroll', updatePosition)
      window.removeEventListener('resize', updatePosition)
    }
  }, [activeProjects.length])

  function startDragging(event) {
    if (event.pointerType === 'mouse' && event.button !== 0) return
    const captureTarget = event.target.closest('.home-project-card-open, .home-project-card-add-task, .home-project-card')
    if (!captureTarget) return
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startScrollLeft: carouselRef.current.scrollLeft,
      moved: false,
      captureTarget,
    }
    suppressClickRef.current = false
    captureTarget.setPointerCapture(event.pointerId)
  }

  function dragProjects(event) {
    const drag = dragRef.current
    if (drag.pointerId !== event.pointerId) return
    const distanceX = event.clientX - drag.startX
    const distanceY = event.clientY - drag.startY
    if (!drag.moved && Math.max(Math.abs(distanceX), Math.abs(distanceY)) > 5) {
      if (Math.abs(distanceY) >= Math.abs(distanceX)) {
        drag.pointerId = null
        if (drag.captureTarget?.hasPointerCapture(event.pointerId)) {
          drag.captureTarget.releasePointerCapture(event.pointerId)
        }
        drag.captureTarget = null
        return
      }
      drag.moved = true
      setDragging(true)
    }
    if (drag.moved) carouselRef.current.scrollLeft = drag.startScrollLeft - distanceX
  }

  function stopDragging(event) {
    const drag = dragRef.current
    if (drag.pointerId !== event.pointerId) return
    suppressClickRef.current = drag.moved
    dragRef.current.pointerId = null
    setDragging(false)
    if (drag.captureTarget?.hasPointerCapture(event.pointerId)) {
      drag.captureTarget.releasePointerCapture(event.pointerId)
    }
    drag.captureTarget = null
    if (drag.moved) window.setTimeout(() => { suppressClickRef.current = false }, 300)
  }

  function preventClickAfterDrag(event) {
    if (!suppressClickRef.current) return
    event.preventDefault()
    event.stopPropagation()
    suppressClickRef.current = false
  }

  function scrollProjects(direction) {
    const carousel = carouselRef.current
    if (!carousel) return
    const card = carousel.querySelector('.home-project-card')
    if (!card) return
    const gap = Number.parseFloat(getComputedStyle(carousel).columnGap) || 0
    carousel.scrollBy({
      left: direction * (card.getBoundingClientRect().width + gap),
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
    })
  }

  const today = localDateToday()
  const projectCards = activeProjects.map((project) => {
    const projectTasks = [
      ...project.tasks,
      ...project.directories.flatMap((directory) => directory.tasks),
    ]
    const summary = getProjectSummary(project, today)
    const taskCount = summary.taskCount
    const completedCount = summary.completedTasks
    const progress = taskCount ? Math.round(summary.progress * 100) : 0
    const projectComplete = summary.completed

    return <article
      key={project.id}
      className="home-project-card"
      style={{
        '--category-color': project.project_color || '#6366f1',
        '--project-progress-color': projectComplete ? '#16a34a' : (project.project_color || '#6366f1'),
      }}
    >
      <button
        type="button"
        className="home-project-card-open"
        onClick={() => onOpenProject(project.id)}
        aria-label={`Abrir projeto ${project.title}, ${completedCount} de ${taskCount} tarefas concluídas (${progress}%)`}
      >
        <span className="home-project-card-header">
          <span className="home-project-icon-badge" aria-hidden="true">
            <Folder className="ui-icon" />
          </span>
          <strong className="home-project-card-title">{project.title}</strong>
          <span className={`home-project-card-percent${projectComplete ? ' is-complete' : ''}`}>{progress}%</span>
        </span>
        {project.description && <span className="home-project-card-description">{project.description}</span>}
        {taskCount > 0 && <span className="home-project-card-next-box">
          <ProjectNextTask tasks={projectTasks} className="home-project-card-next-task" />
        </span>}
        <span className="home-project-card-footer">
          <span className="home-project-progress-meta">
            <span className="home-project-progress-label">{completedCount} de {taskCount} concluídas</span>
            {summary.overdueCount > 0
              ? <span className="home-project-stat is-overdue">{summary.overdueCount} {summary.overdueCount === 1 ? 'atrasada' : 'atrasadas'}</span>
              : summary.inProgressCount > 0 && <span className="home-project-stat is-active">{summary.inProgressCount} em andamento</span>}
          </span>
          <span
            className="home-project-progress-track"
            role="progressbar"
            aria-label={`Tarefas concluídas de ${project.title}`}
            aria-valuemin={0}
            aria-valuemax={taskCount || 1}
            aria-valuenow={completedCount}
            aria-valuetext={`${completedCount} de ${taskCount} tarefas concluídas`}
          >
            <span className="home-project-progress-fill" style={{ transform: `scaleX(${progress / 100})` }} />
          </span>
        </span>
      </button>
      {taskCount === 0 && <button
        type="button"
        className="home-project-card-add-task"
        onClick={() => openNewTask({ projectId: project.id, source: 'home' })}
      >+ Adicionar primeira tarefa</button>}
    </article>
  })

  return <section className="home-projects" aria-labelledby="home-projects-title">
    <div className="home-projects-heading">
      <div>
        <div className="home-projects-title-row">
          <h2 id="home-projects-title" className="section-heading-title"><IconText icon={Folder}> Projetos</IconText></h2>
          {activeProjects.length > 0 && <span className="home-projects-count">{activeProjects.length}</span>}
        </div>
        <p>Acompanhe seus projetos e acesse suas tarefas.</p>
      </div>
      <div className="home-projects-actions">
        {onCreateProject && activeProjects.length > 0 && <button type="button" className="home-projects-all-link" onClick={onCreateProject}>
          <span>Ver todos</span>
          <ArrowRight className="ui-icon" aria-hidden="true" />
        </button>}
        {activeProjects.length > 1 && carouselPosition.canScroll && <div className="home-projects-controls">
          <button type="button" onClick={() => scrollProjects(-1)} disabled={carouselPosition.atStart} aria-label="Ver projetos anteriores"><ChevronLeft className="ui-icon" aria-hidden="true" /></button>
          <button type="button" onClick={() => scrollProjects(1)} disabled={carouselPosition.atEnd} aria-label="Ver próximos projetos"><ChevronRight className="ui-icon" aria-hidden="true" /></button>
        </div>}
      </div>
    </div>
    {activeProjects.length === 0
      ? <div className="home-projects-empty">
        <span>Nenhum projeto em andamento.</span>
        {onCreateProject && <button type="button" className="home-projects-empty-cta" onClick={onCreateProject}>
          <IconText icon={Plus}> Criar projeto</IconText>
        </button>}
      </div>
      : activeProjects.length === 1
        ? <div className="home-project-grid" aria-label="Projetos ativos">{projectCards}</div>
        : <div className={`home-project-carousel-wrap${carouselPosition.canScroll && !carouselPosition.atStart ? ' has-left-fade' : ''}${carouselPosition.canScroll && !carouselPosition.atEnd ? ' has-right-fade' : ''}`}>
          <div
            className={`home-project-carousel${dragging ? ' dragging' : ''}`}
            ref={carouselRef}
            aria-label="Carrossel de projetos"
            onPointerDown={startDragging}
            onPointerMove={dragProjects}
            onPointerUp={stopDragging}
            onPointerCancel={stopDragging}
            onClickCapture={preventClickAfterDrag}
            onDragStart={(event) => event.preventDefault()}
          >
            {projectCards}
          </div>
        </div>}
  </section>
}
