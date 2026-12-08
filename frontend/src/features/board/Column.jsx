import { useDroppable } from '@dnd-kit/core'
import { AlertTriangle } from 'lucide-react'
import { useTaskEditor } from '../../components/TaskEditor/TaskEditorProvider.jsx'

export function Column({
  id,
  title,
  children,
  count = 0,
  statusColor,
  status = false,
  hiddenCount = 0,
  wipWarning = '',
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
  const isDraggingAny = activeSourceColumnId !== null

  return <section ref={setNodeRef} className={`column${isDraggingAny ? ' is-drag-active' : ''}${isDropTarget ? ' over' : ''}`}>
    <div className="column-heading">
      <h2>{status && <span className="column-status-dot" style={{ '--status-color': statusColor }} aria-hidden="true" />}{title} · {count}</h2>
      {hiddenCount > 0 && <span className="column-hidden-count">+{hiddenCount} ocultas</span>}
    </div>
    {wipWarning && <div className="column-wip-banner" role="status">
      <AlertTriangle className="ui-icon" aria-hidden="true" />
      <span>{wipWarning}</span>
    </div>}
    <div className="column-tasks">
      {children}
      {showDropHint && <div className="column-empty-drop-hint">{isDropTarget ? `Soltar em ${title}` : 'Arraste para cá'}</div>}
      {emptyMessage && <div className="column-empty-message">{emptyMessage}</div>}
      {canAddTask && <div className="board-inline-task-form">
        <button type="button" onClick={() => openNewTask(newTaskContext)}>+ Adicionar</button>
      </div>}
    </div>
    {historyCount > 0 && <button type="button" className="column-history-link" onClick={onShowHistory}>
      +{historyCount} anteriores
    </button>}
  </section>
}
