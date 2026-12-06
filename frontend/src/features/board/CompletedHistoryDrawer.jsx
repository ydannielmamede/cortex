import { useState } from 'react'
import { Search } from 'lucide-react'
import { groupCompletedHistoryTasks } from '../../completedHistory.js'
import { Dialog } from '../../components/ui/Dialog.jsx'
import { getStaggerStyle } from '../../motion.js'
import { findProjectForTask } from '../../utils/projects.js'
import { TaskCard } from './TaskCard.jsx'

export function CompletedHistoryDrawer({ open, tasks, projects, today, onClose, initialFocusRef }) {
  const [search, setSearch] = useState('')
  const [projectFilter, setProjectFilter] = useState('')
  const tasksWithProjects = tasks.map((task) => ({
    ...task,
    historyProject: findProjectForTask(projects, task),
  }))
  const projectOptions = [...new Map(
    tasksWithProjects
      .filter((task) => task.historyProject)
      .map((task) => [task.historyProject.id, task.historyProject]),
  ).values()].sort((left, right) => left.title.localeCompare(right.title, 'pt-BR'))
  const normalizedSearch = search.trim().toLocaleLowerCase('pt-BR')
  const filteredTasks = tasksWithProjects.filter((task) => {
    const matchesSearch = !normalizedSearch
      || task.title.toLocaleLowerCase('pt-BR').includes(normalizedSearch)
      || task.historyProject?.title.toLocaleLowerCase('pt-BR').includes(normalizedSearch)
    const matchesProject = !projectFilter
      || (projectFilter === 'none' ? !task.historyProject : String(task.historyProject?.id) === projectFilter)
    return matchesSearch && matchesProject
  })
  const groupedTasks = groupCompletedHistoryTasks(filteredTasks, today)

  return <Dialog
    open={open}
    title="Histórico de tarefas concluídas"
    subtitle={`${filteredTasks.length} ${filteredTasks.length === 1 ? 'tarefa' : 'tarefas'} anteriores`}
    presentation="drawer"
    className="completed-history-panel"
    initialFocusRef={initialFocusRef}
    onClose={onClose}
  >
    <div className="completed-history-content">
      <div className="completed-history-filters">
        <label className="completed-history-search">
          <Search className="ui-icon" aria-hidden="true" />
          <input
            ref={initialFocusRef}
            type="search"
            aria-label="Buscar tarefas concluídas"
            placeholder="Buscar tarefa ou projeto"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
        <label>Projeto<select aria-label="Filtrar histórico por projeto" value={projectFilter} onChange={(event) => setProjectFilter(event.target.value)}>
          <option value="">Todos os projetos</option>
          <option value="none">Sem projeto</option>
          {projectOptions.map((project) => <option key={project.id} value={project.id}>{project.title}</option>)}
        </select></label>
      </div>
      <div className="completed-history-list">
        {groupedTasks.length === 0
          ? <p className="completed-history-empty">Nenhuma tarefa anterior encontrada.</p>
          : <div className="completed-history-groups">
            {groupedTasks.map((period) => <section key={period.key} className="completed-history-period">
              <h3>{period.label} · {period.days.reduce((total, day) => total + day.tasks.length, 0)}</h3>
              {period.days.map((day) => <section key={day.key} className="completed-history-day">
                {period.key !== 'yesterday' && <h4>{day.label} <span>· {day.tasks.length}</span></h4>}
                <div className="completed-history-day-tasks">
                  {day.tasks.map((task, index) => <div key={task.id} className="stagger-item" style={getStaggerStyle(index)}>
                    <TaskCard
                      task={task}
                      projects={projects}
                      compactCompleted
                      disableDrag
                    />
                  </div>)}
                </div>
              </section>)}
            </section>)}
          </div>}
      </div>
    </div>
  </Dialog>
}
