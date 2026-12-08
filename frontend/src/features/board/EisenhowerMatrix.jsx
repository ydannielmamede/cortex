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
import { AlertTriangle, Inbox, Plus, Trash2 } from 'lucide-react'
import { useTaskEditor } from '../../components/TaskEditor/TaskEditorProvider.jsx'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog.jsx'
import { useIsMobileViewport } from '../../hooks/useIsMobileViewport.js'
import { getDropAnimationConfig, usePrefersReducedMotion } from '../../motion.js'
import { api } from '../../services/api.js'
import {
  EISENHOWER_INBOX,
  EISENHOWER_INBOX_ID,
  EISENHOWER_QUADRANTS,
  Q1_OVERLOAD_THRESHOLD,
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
  hideReminderBadge = false,
  newTaskContext = null,
  triageBusyTaskId = null,
  onQuickTriage = null,
  onRequestClearQ4 = null,
  clearingQ4 = false,
}) {
  const dropId = getMatrixDropId(isInbox ? EISENHOWER_INBOX_ID : zone.id)
  const { setNodeRef, isOver } = useDroppable({ id: dropId })
  const { openNewTask } = useTaskEditor()
  const isDraggingAny = Boolean(activeDraggedTask)
  const isDropTarget = isOver && dropId !== activeSourceZoneId
  const isCompactEmptyInbox = isInbox && tasks.length === 0 && !isDraggingAny
  const isQ1Overloaded = zone.id === 'Q1' && tasks.length > Q1_OVERLOAD_THRESHOLD
  const canClearQ4 = zone.id === 'Q4' && tasks.length > 0 && Boolean(onRequestClearQ4)

  return <section
    ref={setNodeRef}
    className={`eisenhower-zone tone-${zone.tone}${isInbox ? ' is-inbox' : ''}${isCompactEmptyInbox ? ' is-compact-empty' : ''}${tasks.length === 0 ? ' is-empty' : ''}${isDraggingAny ? ' is-drag-active' : ''}${isDropTarget ? ' over' : ''}`}
    aria-labelledby={`eisenhower-heading-${zone.id}`}
  >
    <header className="eisenhower-zone-header">
      <div className="eisenhower-zone-title-block">
        <div className="eisenhower-zone-title-row">
          {isInbox
            ? <span className="eisenhower-code-badge tone-inbox"><Inbox className="ui-icon" aria-hidden="true" /></span>
            : <span className={`eisenhower-code-badge tone-${zone.tone}`}>{zone.code}</span>}
          <h2 id={`eisenhower-heading-${zone.id}`}>{zone.title}</h2>
          {isCompactEmptyInbox
            ? <span className="eisenhower-inbox-clean-status">· limpa</span>
            : <span className={`eisenhower-zone-count${tasks.length === 0 ? ' is-zero' : ''}`}>{tasks.length}</span>}
        </div>
        {!isCompactEmptyInbox && <p className="eisenhower-zone-subtitle">{zone.subtitle}</p>}
      </div>
      <div className="eisenhower-zone-actions">
        {canClearQ4 && <button
          type="button"
          className="eisenhower-clear-q4"
          disabled={clearingQ4}
          onClick={() => onRequestClearQ4(tasks)}
          title="Excluir todos os itens em Q4"
        >
          <Trash2 className="ui-icon" aria-hidden="true" />
          <span>{clearingQ4 ? 'Limpando…' : 'Limpar Q4'}</span>
        </button>}
        {newTaskContext && (isInbox
          ? <button
            type="button"
            className="eisenhower-inbox-add"
            onClick={() => openNewTask(newTaskContext)}
          >
            <Plus className="ui-icon" aria-hidden="true" />
            <span>Adicionar</span>
          </button>
          : <button
            type="button"
            className="eisenhower-quadrant-add"
            aria-label={`Adicionar em ${zone.code} · ${zone.title}`}
            title={`Adicionar em ${zone.code} · ${zone.title}`}
            onClick={() => openNewTask(newTaskContext)}
          >
            <Plus className="ui-icon" aria-hidden="true" />
          </button>)}
      </div>
    </header>
    {isQ1Overloaded && <div className="eisenhower-overload-banner" role="status">
      <AlertTriangle className="ui-icon" aria-hidden="true" />
      <span>
        Q1 com {tasks.length} itens — considere mover o que puder esperar para Q2 ou Q3 para manter o foco.
      </span>
    </div>}
    {!isCompactEmptyInbox && <div className={isInbox ? 'eisenhower-inbox-cards' : 'eisenhower-zone-cards'}>
      {tasks.map((task) => <div
        key={task.id}
        className={`task-card-layout${isInbox && onQuickTriage ? ' has-quick-triage' : ''}${activeDraggedTask?.task?.id === task.id ? ' dragging-placeholder' : ''}${recentlyDroppedTaskId === task.id ? ' is-just-dropped' : ''}`}
      >
        <TaskCard
          task={task}
          projects={projectContexts}
          matrix
          hideOriginBadge={hideReminderBadge && Boolean(task.is_reminder)}
          animateCompletedCheck={task.id === completedCheckTaskId}
        />
        {isInbox && onQuickTriage && <div className="eisenhower-quick-triage" role="group" aria-label={`Classificar ${task.title}`}>
          {EISENHOWER_QUADRANTS.map((quadrant) => <button
            key={quadrant.id}
            type="button"
            className={`eisenhower-triage-btn tone-${quadrant.tone}`}
            disabled={triageBusyTaskId === task.id}
            aria-label={`Mover ${task.title} para ${quadrant.code} · ${quadrant.title}`}
            title={`${quadrant.code} · ${quadrant.title}`}
            onClick={(event) => {
              event.stopPropagation()
              void onQuickTriage(task, quadrant.id)
            }}
          >
            {quadrant.code}
          </button>)}
        </div>}
      </div>)}
      {tasks.length === 0 && <div className="eisenhower-empty-hint">
        {isInbox
          ? 'Solte aqui para devolver à Caixa de entrada'
          : isDropTarget
            ? `Soltar em ${zone.code}`
            : 'Nenhum item neste quadrante'}
      </div>}
    </div>}
  </section>
}

export function EisenhowerMatrix({
  tasks,
  setTasks,
  projectContexts,
  selectedBoardProject,
  selectedProjectTaskIds,
  typeFilter,
  hideReminderBadge = false,
  completedCheckTaskId,
  onRefresh,
  onMoveError,
}) {
  const shouldReduceMotion = usePrefersReducedMotion()
  const isMobile = useIsMobileViewport()
  const [activeDraggedTask, setActiveDraggedTask] = useState(null)
  const [recentlyDroppedTaskId, setRecentlyDroppedTaskId] = useState(null)
  const [triageBusyTaskId, setTriageBusyTaskId] = useState(null)
  const [clearQ4Targets, setClearQ4Targets] = useState(null)
  const [clearingQ4, setClearingQ4] = useState(false)

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 5 } }),
    useSensor(KeyboardSensor),
  )

  const visibleTasks = filterMatrixTasks(tasks, { typeFilter, selectedProjectTaskIds })
  const grouped = groupMatrixTasks(visibleTasks)
  const activeSourceZoneId = activeDraggedTask?.sourceZoneId ?? null

  const baseNewTaskContext = {
    projectId: selectedBoardProject?.id ?? null,
    itemKind: selectedBoardProject ? 'task' : (typeFilter === 'tasks' ? 'task' : 'reminder'),
    status: 'A fazer',
    source: 'board',
  }

  async function moveTaskToQuadrant(task, targetId) {
    const drop = resolveMatrixDrop(task, targetId)
    if (!drop) return

    setRecentlyDroppedTaskId(task.id)
    window.setTimeout(() => {
      setRecentlyDroppedTaskId((current) => current === task.id ? null : current)
    }, 240)

    setTasks((current) => current.map((candidate) => (
      candidate.id === task.id ? drop.optimisticTask : candidate
    )))

    try {
      const updated = await api(`/api/v1/tasks/${task.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ eisenhower_quadrant: drop.nextQuadrant }),
      })
      setTasks((current) => current.map((candidate) => (
        candidate.id === task.id ? updated : candidate
      )))
    } catch (requestError) {
      setTasks((current) => current.map((candidate) => (
        candidate.id === task.id ? task : candidate
      )))
      onMoveError?.(task, requestError.message)
    }
  }

  async function handleDragEnd(event) {
    const taskId = Number(event.active.id)
    const targetId = String(event.over?.id || '')
    setActiveDraggedTask(null)
    const task = tasks.find((candidate) => candidate.id === taskId)
    await moveTaskToQuadrant(task, targetId)
  }

  async function handleQuickTriage(task, quadrantId) {
    if (!task || triageBusyTaskId === task.id) return
    setTriageBusyTaskId(task.id)
    try {
      await moveTaskToQuadrant(task, getMatrixDropId(quadrantId))
    } finally {
      setTriageBusyTaskId((current) => current === task.id ? null : current)
    }
  }

  async function confirmClearQ4() {
    if (!clearQ4Targets?.length || clearingQ4) return
    const targets = clearQ4Targets
    setClearQ4Targets(null)
    setClearingQ4(true)
    const deletedIds = new Set()
    let firstFailure = null

    for (const target of targets) {
      try {
        await api(`/api/v1/tasks/${target.id}`, { method: 'DELETE' })
        deletedIds.add(target.id)
      } catch (requestError) {
        if (!firstFailure) firstFailure = { task: target, message: requestError.message }
      }
    }

    if (deletedIds.size > 0) {
      setTasks((current) => current.filter((candidate) => !deletedIds.has(candidate.id)))
      void onRefresh?.()
    }
    if (firstFailure) {
      onMoveError?.(firstFailure.task, firstFailure.message)
    }
    setClearingQ4(false)
  }

  return <>
    <DndContext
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
          hideReminderBadge={hideReminderBadge}
          newTaskContext={baseNewTaskContext}
          triageBusyTaskId={triageBusyTaskId}
          onQuickTriage={isMobile ? handleQuickTriage : null}
        />
        <div className="eisenhower-grid">
          {EISENHOWER_QUADRANTS.map((quadrant) => <MatrixDropZone
            key={quadrant.id}
            zone={quadrant}
            tasks={grouped[quadrant.id]}
            projectContexts={projectContexts}
            activeDraggedTask={activeDraggedTask}
            activeSourceZoneId={activeSourceZoneId}
            recentlyDroppedTaskId={recentlyDroppedTaskId}
            completedCheckTaskId={completedCheckTaskId}
            hideReminderBadge={hideReminderBadge}
            newTaskContext={{ ...baseNewTaskContext, eisenhowerQuadrant: quadrant.id }}
            onRequestClearQ4={quadrant.id === 'Q4' ? (q4Tasks) => setClearQ4Targets(q4Tasks) : null}
            clearingQ4={clearingQ4}
          />)}
        </div>
      </div>
      <DragOverlay dropAnimation={getDropAnimationConfig(shouldReduceMotion)}>
        {activeDraggedTask && <TaskDragPreview
          drag={activeDraggedTask}
          projects={projectContexts}
          matrix
          hideOriginBadge={hideReminderBadge && Boolean(activeDraggedTask.task?.is_reminder)}
        />}
      </DragOverlay>
    </DndContext>
    <ConfirmDialog
      open={Boolean(clearQ4Targets?.length)}
      title="Limpar quadrante Q4?"
      message={clearQ4Targets?.length
        ? `Excluir permanentemente ${clearQ4Targets.length} ${clearQ4Targets.length === 1 ? 'item' : 'itens'} em Q4 · Eliminar? Essa ação não pode ser desfeita.`
        : ''}
      confirmLabel="Excluir tudo"
      danger
      onCancel={() => setClearQ4Targets(null)}
      onConfirm={() => void confirmClearQ4()}
    />
  </>
}
