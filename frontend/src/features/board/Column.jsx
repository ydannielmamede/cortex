import { useDroppable } from '@dnd-kit/core'
import { useTaskEditor } from '../../components/TaskEditor/TaskEditorProvider.jsx'

export function Column({
  id,
  title,
  children,
  count = 0,
  statusColor,
  status = false,
  hiddenCount = 0,
  showDropHint = false,
  canAddTask = false,
  newTaskContext,
  historyCount = 0,
  onShowHistory,
  emptyMessage = '',
  activeSourceColumnId = null,
}) {
  const { setNodeRef, isOver } = useDroppable({ id })
  const { openNewTask } = useTaskEditor()
  const isDropTarget = isOver && id !== activeSourceColumnId

  return <section ref={setNodeRef} className={`column${isDropTarget ? ' over' : ''}`}>
    <div className="column-heading">
      <h2>{status && <span className="column-status-dot" style={{ '--status-color': statusColor }} aria-hidden="true" />}{title} · {count}</h2>
      {hiddenCount > 0 && <span className="column-hidden-count">+{hiddenCount} ocultas</span>}
    </div>
    <div className="column-tasks">
      {children}
      {showDropHint && <div className="column-empty-drop-hint">Arraste tarefas para cá</div>}
      {emptyMessage && <div className="column-empty-message">{emptyMessage}</div>}
      {canAddTask && <div className="board-inline-task-form">
        <button type="button" onClick={() => openNewTask(newTaskContext)}>+ Adicionar tarefa</button>
      </div>}
    </div>
    {historyCount > 0 && <button type="button" className="column-history-link" onClick={onShowHistory}>
      +{historyCount} anteriores
    </button>}
  </section>
}
