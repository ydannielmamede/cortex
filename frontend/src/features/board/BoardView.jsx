import { Fragment, useEffect, useRef, useState } from 'react'
import { DndContext, DragOverlay, KeyboardSensor, MouseSensor, TouchSensor, pointerWithin, rectIntersection, useSensor, useSensors } from '@dnd-kit/core'
import { sortableKeyboardCoordinates } from '@dnd-kit/sortable'
import { endOfWeek, format, startOfWeek } from 'date-fns'
import { Check, LayoutDashboard, Play, RotateCcw } from 'lucide-react'
import {
  applyBoardColumnIds,
  getBoardColumnId,
  getBoardDropNeighbors,
  getBoardDropTarget,
  getBoardTaskNeighbors,
  reorderBoardTasks,
  resolveBoardDrop,
  sortBoardTasks,
} from '../../boardDropActions.js'
import {
  BOARD_FILTER_REMINDERS,
  KANBAN_WIP_LIMIT,
  filterBoardSourceTasks,
  isBoardTaskVisible,
} from '../../boardFilters.js'
import { isCompletedTaskBeforeToday } from '../../completedHistory.js'
import { STATUSES } from '../../components/TaskEditor/constants.js'
import { IconText } from '../../components/ui/IconText.jsx'
import { useIsMobileViewport } from '../../hooks/useIsMobileViewport.js'
import { useTaskActions } from '../../hooks/useTaskActions.js'
import { getDropAnimationConfig, getStaggerStyle, usePrefersReducedMotion } from '../../motion.js'
import { api } from '../../services/api.js'
import { getAppNow } from '../../utils/appClock.js'
import { findProjectForTask } from '../../utils/projects.js'
import { Column } from './Column.jsx'
import { CompletedHistoryDrawer } from './CompletedHistoryDrawer.jsx'
import { EisenhowerMatrix } from './EisenhowerMatrix.jsx'
import { filterMatrixTasks, getEffectiveQuadrant } from './eisenhower.js'
import { TaskCard } from './TaskCard.jsx'
import { TaskDragPreview } from './TaskDragPreview.jsx'
import { TimeBlockingView } from '../timeblocks/TimeBlockingView.jsx'
import { getBoardTaskIdsForProject } from './boardNavigation.js'

function getDragPointerY(event) {
  const activator = event.activatorEvent
  const touch = activator?.touches?.[0] || activator?.changedTouches?.[0]
  const initialY = activator?.clientY ?? touch?.clientY
  if (Number.isFinite(initialY)) return initialY + (event.delta?.y || 0)
  const translatedRect = event.active.rect.current.translated
  return translatedRect ? translatedRect.top + translatedRect.height / 2 : null
}

function boardCollisionDetection(args) {
  const pointerCollisions = pointerWithin(args)
  if (pointerCollisions.length) return pointerCollisions
  return rectIntersection(args)
}

export function BoardView({
  tasks,
  setTasks,
  projects,
  projectContexts,
  boardProjectId,
  boardDirectoryId = '',
  onBoardProjectIdChange,
  onBoardDirectoryIdChange,
  boardViewMode: controlledBoardViewMode,
  onBoardViewModeChange,
  onOpenRoutine,
  newlyCreatedBoardTaskIds,
  completedCheckTaskId,
  onRefresh,
  onMoveError,
  pageWillChange,
}) {
  const shouldReduceMotion = usePrefersReducedMotion()
  const isMobile = useIsMobileViewport()
  const { completeTask, moveTaskStatus } = useTaskActions()
  const [localBoardViewMode, setLocalBoardViewMode] = useState('kanban')
  const boardViewMode = controlledBoardViewMode ?? localBoardViewMode
  const setBoardViewMode = onBoardViewModeChange ?? setLocalBoardViewMode
  const [matrixTypeFilter, setMatrixTypeFilter] = useState('all')
  const [boardSortMode, setBoardSortMode] = useState('priority')
  const [boardScope, setBoardScope] = useState('relevant')
  const [activeDraggedTask, setActiveDraggedTask] = useState(null)
  const [boardDropIndicator, setBoardDropIndicator] = useState(null)
  const [recentlyDroppedTaskId, setRecentlyDroppedTaskId] = useState(null)
  const [quickActionTaskId, setQuickActionTaskId] = useState(null)
  const [boardStaggerActive, setBoardStaggerActive] = useState(true)
  const [completedHistoryColumnId, setCompletedHistoryColumnId] = useState(null)
  const completedHistoryTriggerRef = useRef(null)
  const completedHistorySearchRef = useRef(null)

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  useEffect(() => {
    setBoardStaggerActive(true)
    const timer = window.setTimeout(() => setBoardStaggerActive(false), 500)
    return () => window.clearTimeout(timer)
  }, [boardProjectId, boardScope])

  const appNow = getAppNow()
  const today = format(appNow, 'yyyy-MM-dd')
  const weekStart = format(startOfWeek(appNow, { weekStartsOn: 1 }), 'yyyy-MM-dd')
  const weekEnd = format(endOfWeek(appNow, { weekStartsOn: 1 }), 'yyyy-MM-dd')
  const isRemindersOnly = boardProjectId === BOARD_FILTER_REMINDERS
  const selectedBoardProject = isRemindersOnly
    ? null
    : projects.find((project) => String(project.id) === boardProjectId) || null
  const selectedBoardDirectories = selectedBoardProject?.directories || []
  const selectedBoardDirectory = selectedBoardDirectories.find(
    (directory) => String(directory.id) === boardDirectoryId,
  ) || null
  const selectedProjectTaskIds = selectedBoardProject
    ? getBoardTaskIdsForProject(selectedBoardProject, selectedBoardDirectory?.id ?? null)
    : null
  const boardTasks = filterBoardSourceTasks(tasks, { boardProjectId, selectedProjectTaskIds })
  const isFilteredBoard = !selectedProjectTaskIds && boardScope !== 'all'
  const effectiveMatrixTypeFilter = isRemindersOnly
    ? 'reminders'
    : selectedBoardProject
      ? 'tasks'
      : matrixTypeFilter
  const matrixInboxCount = filterMatrixTasks(tasks, {
    typeFilter: effectiveMatrixTypeFilter,
    selectedProjectTaskIds,
  })
    .filter((task) => !getEffectiveQuadrant(task))
    .length

  function isTaskVisible(task) {
    return isBoardTaskVisible(task, {
      scope: boardScope,
      isFilteredBoard,
      today,
      weekStart,
      weekEnd,
      newlyCreatedBoardTaskIds,
    })
  }

  const statusColumns = STATUSES.map((status) => {
    const statusTasks = boardTasks.filter((task) => task.status === status)
    const visibleTasks = sortBoardTasks(statusTasks.filter(isTaskVisible), boardSortMode)
    const historyTasks = status === 'Concluído'
      ? statusTasks.filter((task) => isCompletedTaskBeforeToday(task, today))
      : []
    const hiddenCount = status === 'Concluído' ? 0 : statusTasks.length - visibleTasks.length
    return {
      id: `status:${status}`,
      title: status,
      tasks: visibleTasks,
      historyTasks,
      hiddenCount,
      statusColor: status === 'A fazer' ? '#64748b' : status === 'Em andamento' ? '#6366f1' : '#22c55e',
      canAddTask: status === 'A fazer',
    }
  })

  const activeHistoryColumn = statusColumns.find((column) => column.id === completedHistoryColumnId)
  const activeSourceColumnId = activeDraggedTask?.sourceColumnId ?? null

  function getBoardDropDetails(event) {
    const taskId = Number(event.active.id)
    const targetId = String(event.over?.id || '')
    const task = tasks.find((candidate) => candidate.id === taskId)
    const dropResult = resolveBoardDrop({
      task,
      targetId,
      statuses: STATUSES,
      allowSameColumn: boardSortMode === 'manual',
    })
    const target = getBoardDropTarget(targetId, STATUSES)
    const column = statusColumns.find((candidate) => candidate.id === targetId)
    if (!task || !dropResult || !target || !column) return null
    if (boardSortMode !== 'manual' && !dropResult.statusChanged) return null

    const targetStatusChanged = target.status !== task.status
    const useVisibleNeighbors = boardSortMode === 'manual'
    const pointerY = getDragPointerY(event)
    const neighbors = useVisibleNeighbors
      ? getBoardDropNeighbors(column.tasks, taskId, pointerY, (id) => (
        document.querySelector(`[data-board-task-id="${id}"]`)?.getBoundingClientRect() || null
      ))
      : { antes_id: null, depois_id: null }

    const sourceColumn = statusColumns.find((candidate) => candidate.id === getBoardColumnId(task))
    const currentNeighbors = sourceColumn && getBoardTaskNeighbors(sourceColumn.tasks, taskId)
    const samePlace = sourceColumn?.id === targetId
      && currentNeighbors?.antes_id === neighbors.antes_id
      && currentNeighbors?.depois_id === neighbors.depois_id

    return {
      task,
      taskId,
      targetId,
      target,
      dropResult,
      neighbors,
      targetStatusChanged,
      samePlace,
    }
  }

  function updateBoardDropIndicator(event) {
    if (boardSortMode !== 'manual') {
      setBoardDropIndicator(null)
      return
    }
    const details = getBoardDropDetails(event)
    const nextIndicator = details
      ? { columnId: details.targetId, ...details.neighbors }
      : null
    setBoardDropIndicator((current) => (
      current?.columnId === nextIndicator?.columnId
      && current?.antes_id === nextIndicator?.antes_id
      && current?.depois_id === nextIndicator?.depois_id
        ? current
        : nextIndicator
    ))
  }

  async function handleDragEnd(event) {
    const details = getBoardDropDetails(event)
    setActiveDraggedTask(null)
    setBoardDropIndicator(null)
    if (!details || details.samePlace) return

    const {
      task,
      taskId,
      target,
      dropResult,
      neighbors,
      targetStatusChanged,
    } = details

    setBoardStaggerActive(false)
    setRecentlyDroppedTaskId(taskId)
    window.setTimeout(() => {
      setRecentlyDroppedTaskId((current) => current === taskId ? null : current)
    }, 240)

    const previousTasks = tasks
    setTasks((current) => reorderBoardTasks(
      current,
      dropResult.optimisticTask,
      neighbors.antes_id,
      neighbors.depois_id,
    ))

    try {
      const result = await api(`/api/v1/tasks/${taskId}/mover`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: target.status,
          antes_id: neighbors.antes_id,
          depois_id: neighbors.depois_id,
        }),
      })
      if (!Array.isArray(result.ids)) {
        throw new Error('A API não retornou a ordem atualizada da coluna.')
      }
      setTasks((current) => applyBoardColumnIds(current, target.status, result.ids))
      if (targetStatusChanged && findProjectForTask(projectContexts, task)) {
        void onRefresh()
      }
    } catch (requestError) {
      setTasks(previousTasks)
      onMoveError?.(task, requestError.message)
    }
  }

  function closeCompletedHistory() {
    setCompletedHistoryColumnId(null)
    const trigger = completedHistoryTriggerRef.current
    completedHistoryTriggerRef.current = null
    if (trigger?.isConnected) requestAnimationFrame(() => trigger.focus())
  }

  async function handleMobileQuickStatus(task, nextStatus) {
    if (!task || quickActionTaskId === task.id) return
    setQuickActionTaskId(task.id)
    try {
      if (nextStatus === 'Concluído') {
        await completeTask(task.id, true)
      } else {
        await moveTaskStatus(task.id, nextStatus)
      }
    } catch (requestError) {
      onMoveError?.(task, requestError.message)
    } finally {
      setQuickActionTaskId((current) => current === task.id ? null : current)
    }
  }

  return <>
    <main key="board" className="board-page page-container page-enter" style={pageWillChange}>
      <div className="board-toolbar">
        <div className="board-toolbar-primary">
          <h1><IconText icon={LayoutDashboard}> Quadro</IconText></h1>
          <div className="board-scope-segments" role="group" aria-label="Modo de visualização do Quadro">
            {[
              { value: 'kanban', label: 'Kanban' },
              { value: 'matrix', label: 'Matriz' },
              { value: 'day', label: 'Dia' },
            ].map((option) => <button
              key={option.value}
              type="button"
              aria-pressed={boardViewMode === option.value}
              aria-label={option.value === 'matrix' && matrixInboxCount > 0
                ? `Matriz (${matrixInboxCount} ${matrixInboxCount === 1 ? 'item' : 'itens'} na Caixa de entrada)`
                : undefined}
              title={option.value === 'matrix' && matrixInboxCount > 0
                ? `${matrixInboxCount} ${matrixInboxCount === 1 ? 'item aguardando' : 'itens aguardando'} na Caixa de entrada`
                : undefined}
              className={boardViewMode === option.value ? 'active' : ''}
              onClick={() => {
                if (option.value === 'day' && onOpenRoutine) {
                  onOpenRoutine()
                  return
                }
                setBoardViewMode(option.value)
              }}
            >
              <span>{option.label}</span>
              {option.value === 'matrix' && matrixInboxCount > 0 && <span className="board-view-badge" aria-hidden="true">{matrixInboxCount}</span>}
            </button>)}
          </div>
        </div>
        <div className="board-filters">
          {boardViewMode === 'kanban'
            ? <div className="board-scope-segments" role="group" aria-label="Filtrar tarefas no Kanban">
              {[
                { value: 'relevant', label: 'Foco', title: 'Em andamento, Q1 e prazos de hoje ou atrasados' },
                { value: 'week', label: 'Semana', title: 'Em andamento, Q1 e prazos da semana' },
                { value: 'all', label: 'Tudo', title: 'Todas as tarefas e lembretes' },
              ].map((option) => <button
                key={option.value}
                type="button"
                title={option.title}
                aria-pressed={boardScope === option.value}
                className={boardScope === option.value ? 'active' : ''}
                onClick={() => setBoardScope(option.value)}
              >{option.label}</button>)}
            </div>
            : boardViewMode === 'matrix' && !isRemindersOnly && !selectedBoardProject && <div className="board-scope-segments" role="group" aria-label="Filtrar matriz por tipo">
              {[
                { value: 'all', label: 'Tudo' },
                { value: 'tasks', label: 'Tarefas' },
                { value: 'reminders', label: 'Lembretes' },
              ].map((option) => <button
                key={option.value}
                type="button"
                aria-pressed={matrixTypeFilter === option.value}
                className={matrixTypeFilter === option.value ? 'active' : ''}
                onClick={() => setMatrixTypeFilter(option.value)}
              >{option.label}</button>)}
            </div>}
          <select
            className="board-filter-select"
            aria-label="Filtrar por origem ou projeto"
            value={boardProjectId}
            onChange={(event) => onBoardProjectIdChange(event.target.value)}
          >
            <option value={BOARD_FILTER_REMINDERS}>Apenas lembretes</option>
            <option value="">Todos (lembretes e projetos)</option>
            {projects.map((project) => <option key={project.id} value={project.id}>{project.title}</option>)}
          </select>
          {boardViewMode === 'kanban' && selectedBoardDirectories.length > 0 && <select
            className="board-filter-select"
            aria-label="Filtrar seção do projeto"
            value={selectedBoardDirectory?.id ?? ''}
            onChange={(event) => onBoardDirectoryIdChange(event.target.value)}
          >
            <option value="">Todas as tarefas do projeto</option>
            {selectedBoardDirectories.map((directory) => <option key={directory.id} value={directory.id}>
              {directory.name}
            </option>)}
          </select>}
          {boardViewMode === 'kanban' && <select
            className="board-filter-select board-order-select"
            aria-label="Ordenar tarefas do Quadro"
            title="Mude para Manual para reordenar cards dentro da mesma coluna"
            value={boardSortMode}
            onChange={(event) => setBoardSortMode(event.target.value)}
          >
            <option value="priority">Ordenar: Prioridade</option>
            <option value="deadline">Ordenar: Prazo</option>
            <option value="manual">Ordenar: Manual</option>
          </select>}
        </div>
      </div>
      {boardViewMode === 'day'
        ? <TimeBlockingView
          tasks={tasks}
          queueTasks={boardTasks}
          onMoveError={onMoveError}
        />
        : boardViewMode === 'matrix'
        ? <EisenhowerMatrix
          key={`matrix-${effectiveMatrixTypeFilter}-${boardProjectId}`}
          tasks={tasks}
          setTasks={setTasks}
          projectContexts={projectContexts}
          selectedBoardProject={selectedBoardProject}
          selectedProjectTaskIds={selectedProjectTaskIds}
          typeFilter={effectiveMatrixTypeFilter}
          hideReminderBadge={isRemindersOnly}
          completedCheckTaskId={completedCheckTaskId}
          onRefresh={onRefresh}
          onMoveError={onMoveError}
        />
        : <DndContext
        sensors={sensors}
        collisionDetection={boardCollisionDetection}
        onDragStart={(event) => {
          const draggedTask = event.active.data.current
          if (!draggedTask) return
          const sourceColumnId = getBoardColumnId(draggedTask)
          setBoardStaggerActive(false)
          setBoardDropIndicator(null)
          setActiveDraggedTask({
            task: draggedTask,
            rect: event.active.rect.current.initial,
            sourceColumnId,
          })
        }}
        onDragMove={updateBoardDropIndicator}
        onDragEnd={handleDragEnd}
        onDragCancel={() => {
          setActiveDraggedTask(null)
          setBoardDropIndicator(null)
        }}
      >
        <div key={`status-${boardScope}-${boardProjectId}`} className={`board board-view-enter${activeDraggedTask ? ' board-is-dragging' : ''}`}>
          {statusColumns.map((column) => <Column
            key={column.id}
            id={column.id}
            title={column.title}
            count={column.title === 'Concluído' ? `${column.tasks.length} hoje` : column.tasks.length}
            status
            statusColor={column.statusColor}
            hiddenCount={column.hiddenCount}
            wipWarning={column.title === 'Em andamento' && column.tasks.length > KANBAN_WIP_LIMIT
              ? `${column.tasks.length} itens em andamento — conclua um antes de puxar outro.`
              : ''}
            showDropHint={column.tasks.length === 0 && column.title !== 'Concluído'}
            emptyMessage={column.title === 'Concluído' && column.tasks.length === 0 ? 'Nada concluído ainda hoje.' : ''}
            historyCount={column.historyTasks.length}
            onShowHistory={(event) => {
              completedHistoryTriggerRef.current = event.currentTarget
              setCompletedHistoryColumnId(column.id)
            }}
            canAddTask={column.canAddTask}
            activeSourceColumnId={activeSourceColumnId}
            newTaskContext={{
              projectId: selectedBoardProject?.id ?? null,
              itemKind: isRemindersOnly ? 'reminder' : 'task',
              status: 'A fazer',
              source: 'board',
            }}
          >
            {column.tasks.map((task, index) => {
              const showMobileStatusActions = isMobile && task.status !== 'Concluído'
              return <Fragment key={task.id}>
                {boardDropIndicator?.columnId === column.id && boardDropIndicator.depois_id === task.id
                  && <div className="board-drop-indicator" aria-hidden="true" />}
                <div
                  data-board-task-id={task.id}
                  className={`task-card-layout${showMobileStatusActions ? ' has-mobile-status-actions' : ''}${boardStaggerActive ? ' stagger-item' : ''}${activeDraggedTask?.task?.id === task.id ? ' dragging-placeholder' : ''}${recentlyDroppedTaskId === task.id ? ' is-just-dropped' : ''}`}
                  style={boardStaggerActive ? getStaggerStyle(index) : undefined}
                >
                  <TaskCard
                    task={task}
                    projects={projectContexts}
                    showQuadrant
                    hideOriginBadge={isRemindersOnly && Boolean(task.is_reminder)}
                    compactCompleted={task.status === 'Concluído'}
                    animateCompletedCheck={task.id === completedCheckTaskId}
                  />
                  {showMobileStatusActions && <div className="kanban-mobile-actions" role="group" aria-label={`Ações rápidas de ${task.title}`}>
                    {task.status === 'A fazer'
                      ? <button
                        type="button"
                        className="kanban-mobile-action-btn is-start"
                        disabled={quickActionTaskId === task.id}
                        onClick={(event) => {
                          event.stopPropagation()
                          void handleMobileQuickStatus(task, 'Em andamento')
                        }}
                      >
                        <Play className="ui-icon" aria-hidden="true" /> Iniciar
                      </button>
                      : <button
                        type="button"
                        className="kanban-mobile-action-btn"
                        disabled={quickActionTaskId === task.id}
                        onClick={(event) => {
                          event.stopPropagation()
                          void handleMobileQuickStatus(task, 'A fazer')
                        }}
                      >
                        <RotateCcw className="ui-icon" aria-hidden="true" /> A fazer
                      </button>}
                    <button
                      type="button"
                      className="kanban-mobile-action-btn is-complete"
                      disabled={quickActionTaskId === task.id}
                      onClick={(event) => {
                        event.stopPropagation()
                        void handleMobileQuickStatus(task, 'Concluído')
                      }}
                    >
                      <Check className="ui-icon" aria-hidden="true" /> Concluir
                    </button>
                  </div>}
                </div>
              </Fragment>
            })}
            {boardDropIndicator?.columnId === column.id && boardDropIndicator.depois_id === null
              && <div className="board-drop-indicator" aria-hidden="true" />}
          </Column>)}
        </div>
        <DragOverlay dropAnimation={getDropAnimationConfig(shouldReduceMotion)}>
          {activeDraggedTask && <TaskDragPreview
            drag={activeDraggedTask}
            projects={projectContexts}
            showQuadrant
            hideOriginBadge={isRemindersOnly && Boolean(activeDraggedTask.task?.is_reminder)}
          />}
        </DragOverlay>
      </DndContext>}
    </main>
    <CompletedHistoryDrawer
      open={Boolean(activeHistoryColumn)}
      tasks={activeHistoryColumn?.historyTasks || []}
      projects={projectContexts}
      today={today}
      onClose={closeCompletedHistory}
      initialFocusRef={completedHistorySearchRef}
    />
  </>
}
