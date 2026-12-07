import { useState } from 'react'
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  closestCenter,
  pointerWithin,
  rectIntersection,
  useDroppable,
  useSensor,
  useSensors,
} from '@dnd-kit/core'
import { Inbox, Plus } from 'lucide-react'
import { useTaskEditor } from '../../components/TaskEditor/TaskEditorProvider.jsx'
import { getDropAnimationConfig, usePrefersReducedMotion } from '../../motion.js'
import { api } from '../../services/api.js'
import {
  EISENHOWER_INBOX,
  EISENHOWER_INBOX_ID,
  EISENHOWER_QUADRANTS,
  filterMatrixTasks,
  getEffectiveQuadrant,
  getMatrixDropId,
  groupMatrixTasks,
  resolveMatrixDrop,
} from './eisenhower.js'
import { TaskCard } from './TaskCard.jsx'
import { TaskDragPreview } from './TaskDragPreview.jsx'

function matrixCollisionDetection(args) {
  const pointerCollisions = pointerWithin(args)
  if (pointerCollisions.length) return pointerCollisions
  const intersectionCollisions = rectIntersection(args)
  if (intersectionCollisions.length) return intersectionCollisions
  return closestCenter(args)
}

function MatrixDropZone({
  zone,
  tasks,
  projectContexts,
  activeDraggedTask,
  activeSourceZoneId,
  recentlyDroppedTaskId,
  completedCheckTaskId,
  isInbox = false,
  newTaskContext = null,
}) {
  const dropId = getMatrixDropId(isInbox ? EISENHOWER_INBOX_ID : zone.id)
  const { setNodeRef, isOver } = useDroppable({ id: dropId })
  const { openNewTask } = useTaskEditor()
  const isDropTarget = isOver && dropId !== activeSourceZoneId

  return <section
    ref={setNodeRef}
    className={`eisenhower-zone tone-${zone.tone}${isInbox ? ' is-inbox' : ''}${isDropTarget ? ' over' : ''}`}
    aria-labelledby={`eisenhower-heading-${zone.id}`}
  >
    <header className="eisenhower-zone-header">
      <div className="eisenhower-zone-title-block">
        <div className="eisenhower-zone-title-row">
          {isInbox
            ? <span className="eisenhower-code-badge tone-inbox"><Inbox className="ui-icon" aria-hidden="true" /></span>
            : <span className={`eisenhower-code-badge tone-${zone.tone}`}>{zone.code}</span>}
          <h2 id={`eisenhower-heading-${zone.id}`}>{zone.title}</h2>
          <span className="eisenhower-zone-count">{tasks.length}</span>
        </div>
        <p className="eisenhower-zone-subtitle">{zone.subtitle}</p>
      </div>
      {isInbox && newTaskContext && <button
        type="button"
        className="eisenhower-inbox-add"
        onClick={() => openNewTask(newTaskContext)}
      >
        <Plus className="ui-icon" aria-hidden="true" />
        <span>Adicionar</span>
      </button>}
    </header>
    <div className={isInbox ? 'eisenhower-inbox-cards' : 'eisenhower-zone-cards'}>
      {tasks.map((task) => <div
        key={task.id}
        className={`task-card-layout${activeDraggedTask?.task?.id === task.id ? ' dragging-placeholder' : ''}${recentlyDroppedTaskId === task.id ? ' is-just-dropped' : ''}`}
      >
        <TaskCard
          task={task}
          projects={projectContexts}
          animateCompletedCheck={task.id === completedCheckTaskId}
        />
      </div>)}
      {tasks.length === 0 && <div className="eisenhower-empty-hint">
        {isInbox
          ? 'Caixa de entrada limpa. Arraste um card para cá se quiser retriar depois.'
          : 'Arraste tarefas ou lembretes para este quadrante'}
      </div>}
    </div>
  </section>
}

export function EisenhowerMatrix({
  tasks,
  setTasks,
  projectContexts,
  selectedBoardProject,
  selectedProjectTaskIds,
  typeFilter,
  completedCheckTaskId,
  onMoveError,
}) {
  const shouldReduceMotion = usePrefersReducedMotion()
  const [activeDraggedTask, setActiveDraggedTask] = useState(null)
  const [recentlyDroppedTaskId, setRecentlyDroppedTaskId] = useState(null)

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 5 } }),
    useSensor(KeyboardSensor),
  )

  const visibleTasks = filterMatrixTasks(tasks, { typeFilter, selectedProjectTaskIds })
  const grouped = groupMatrixTasks(visibleTasks)
  const activeSourceZoneId = activeDraggedTask?.sourceZoneId ?? null

  async function handleDragEnd(event) {
    const taskId = Number(event.active.id)
    const targetId = String(event.over?.id || '')
    setActiveDraggedTask(null)
    const task = tasks.find((candidate) => candidate.id === taskId)
    const drop = resolveMatrixDrop(task, targetId)
    if (!drop) return

    setRecentlyDroppedTaskId(taskId)
    window.setTimeout(() => {
      setRecentlyDroppedTaskId((current) => current === taskId ? null : current)
    }, 240)

    setTasks((current) => current.map((candidate) => (
      candidate.id === taskId ? drop.optimisticTask : candidate
    )))

    try {
      const updated = await api(`/api/v1/tasks/${taskId}`, {
        method: 'PATCH',
        body: JSON.stringify({ eisenhower_quadrant: drop.nextQuadrant }),
      })
      setTasks((current) => current.map((candidate) => (
        candidate.id === taskId ? updated : candidate
      )))
    } catch (requestError) {
      setTasks((current) => current.map((candidate) => (
        candidate.id === taskId ? task : candidate
      )))
      onMoveError?.(task, requestError.message)
    }
  }

  return <DndContext
    sensors={sensors}
    collisionDetection={matrixCollisionDetection}
    onDragStart={(event) => {
      const draggedTask = event.active.data.current
      if (!draggedTask) return
      setActiveDraggedTask({
        task: draggedTask,
        rect: event.active.rect.current.initial,
        sourceZoneId: getMatrixDropId(getEffectiveQuadrant(draggedTask)),
      })
    }}
    onDragEnd={handleDragEnd}
    onDragCancel={() => setActiveDraggedTask(null)}
  >
    <div className={`eisenhower-workspace board-view-enter${activeDraggedTask ? ' board-is-dragging' : ''}`}>
      <MatrixDropZone
        zone={EISENHOWER_INBOX}
        tasks={grouped.inbox}
        projectContexts={projectContexts}
        activeDraggedTask={activeDraggedTask}
        activeSourceZoneId={activeSourceZoneId}
        recentlyDroppedTaskId={recentlyDroppedTaskId}
        completedCheckTaskId={completedCheckTaskId}
        isInbox
        newTaskContext={{
          projectId: selectedBoardProject?.id ?? null,
          itemKind: selectedBoardProject ? 'task' : (typeFilter === 'tasks' ? 'task' : 'reminder'),
          status: 'A fazer',
          source: 'board',
        }}
      />
      <div className="eisenhower-grid">
        {EISENHOWER_QUADRANTS.map((quadrant) => <MatrixDropZone
          key={quadrant.id}
          zone={quadrant}
          tasks={grouped[quadrant.id]}
          projectContexts={projectContexts}
          activeDraggedTask={activeDraggedTask}
          activeSourceZoneId={activeSourceZoneId}
          completedCheckTaskId={completedCheckTaskId}
        />)}
      </div>
    </div>
    <DragOverlay dropAnimation={getDropAnimationConfig(shouldReduceMotion)}>
      {activeDraggedTask && <TaskDragPreview drag={activeDraggedTask} projects={projectContexts} />}
    </DragOverlay>
  </DndContext>
}
