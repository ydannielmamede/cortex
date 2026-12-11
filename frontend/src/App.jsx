import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Brain,
  CalendarClock,
  ChartColumn,
  FolderKanban,
  House,
  LayoutDashboard,
  Menu,
  Search,
  X,
} from 'lucide-react'
import { applyTaskUpdateInOrder } from './boardDropActions.js'
import TaskEditorProvider from './components/TaskEditor/TaskEditorProvider.jsx'
import { Dialog } from './components/ui/Dialog.jsx'
import { IconText } from './components/ui/IconText.jsx'
import { Login } from './features/auth/Login.jsx'
import { BoardView } from './features/board/BoardView.jsx'
import { navigateToProjectKanban } from './features/board/boardNavigation.js'
import { CalendarView } from './features/calendar/CalendarView.jsx'
import { Capture } from './features/capture/Capture.jsx'
import { useCaptureController } from './features/capture/useCaptureController.js'
import { CommandPalette } from './features/command/CommandPalette.jsx'
import { DevClockWidget } from './features/dev/DevClockWidget.jsx'
import { HomeProjectCarousel } from './features/home/HomeProjectCarousel.jsx'
import { HomeRoutineNow } from './features/home/HomeRoutineNow.jsx'
import { HomeToday } from './features/home/HomeToday.jsx'
import { DataCleanupModal } from './features/maintenance/DataCleanupModal.jsx'
import { PomodoroDialog } from './features/pomodoro/PomodoroDialog.jsx'
import { PomodoroHeaderButton } from './features/pomodoro/PomodoroHeaderButton.jsx'
import { PomodoroProvider } from './features/pomodoro/PomodoroProvider.jsx'
import { ProjectDetailPage, ProjectsView } from './features/projects/ProjectsView.jsx'
import { SummaryView } from './features/summary/SummaryView.jsx'
import { TimeBlockingView } from './features/timeblocks/TimeBlockingView.jsx'
import { useIsMobileViewport } from './hooks/useIsMobileViewport.js'
import { useTaskActionsController } from './hooks/useTaskActions.js'
import { BOARD_FILTER_REMINDERS } from './boardFilters.js'
import { prefersReducedMotion, usePresence, useTemporaryWillChange } from './motion.js'
import { api } from './services/api.js'

function routeFromPathname(pathname) {
  if (pathname === '/rotina' || pathname === '/rotina/' || pathname === '/dia' || pathname === '/dia/') {
    return { page: 'routine', projectId: null }
  }
  if (pathname === '/quadro') return { page: 'board', projectId: null }
  if (pathname === '/resumo' || pathname === '/resumo/') return { page: 'summary', projectId: null }
  if (pathname === '/projetos' || pathname === '/projetos/') return { page: 'projects', projectId: null }
  const projectMatch = pathname.match(/^\/projetos\/(\d+)\/?$/)
  if (projectMatch) return { page: 'project', projectId: Number(projectMatch[1]) }
  return { page: 'capture', projectId: null }
}

export default function App() {
  const isMobileViewport = useIsMobileViewport()
  const [authenticated, setAuthenticated] = useState(null)
  const [authError, setAuthError] = useState('')
  const [loadError, setLoadError] = useState('')
  const [tasks, setTasks] = useState([])
  const [categories, setCategories] = useState([])
  const [projects, setProjects] = useState([])
  const [projectContexts, setProjectContexts] = useState([])
  const [projectDataLoaded, setProjectDataLoaded] = useState(false)
  const [showArchivedProjects, setShowArchivedProjects] = useState(false)
  const [newlyCreatedBoardTaskIds, setNewlyCreatedBoardTaskIds] = useState(() => new Set())
  const [completedCheckTaskId, setCompletedCheckTaskId] = useState(null)
  const [route, setRoute] = useState(() => routeFromPathname(window.location.pathname))
  const { page, projectId } = route
  const [boardProjectId, setBoardProjectId] = useState(BOARD_FILTER_REMINDERS)
  const [boardDirectoryId, setBoardDirectoryId] = useState('')
  const [boardViewMode, setBoardViewMode] = useState('kanban')
  const [taskStatusUndo, setTaskStatusUndo] = useState(null)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false)
  const [dataCleanupOpen, setDataCleanupOpen] = useState(false)
  const [dataRefreshKey, setDataRefreshKey] = useState(0)
  const [shutdownTrigger, setShutdownTrigger] = useState(0)
  const [captureSaveBarVisible, setCaptureSaveBarVisible] = useState(false)
  const headerRef = useRef(null)
  const mobileMenuTriggerRef = useRef(null)
  const pageWillChange = useTemporaryWillChange(`${page}-${projectId ?? ''}`, '--duracao-media', 250)
  const { mounted: mobileMenuMounted, phase: mobileMenuPhase, willChangeStyle: mobileMenuWillChange } = usePresence(mobileMenuOpen && isMobileViewport)
  const lastUndoRef = useRef(null)
  if (taskStatusUndo) lastUndoRef.current = taskStatusUndo
  const { mounted: undoMounted, phase: undoPhase, willChangeStyle: undoWillChange } = usePresence(Boolean(taskStatusUndo))
  const renderedUndo = taskStatusUndo || (undoMounted ? lastUndoRef.current : null)
  const taskCompletionHandlerRef = useRef(null)
  const captureInputRef = useRef(null)
  const captureFocusPendingRef = useRef(false)

  const attachCaptureInput = useCallback((element) => {
    captureInputRef.current = element
    if (!element || !captureFocusPendingRef.current) return
    requestAnimationFrame(() => {
      element.focus()
      captureFocusPendingRef.current = false
    })
  }, [])

  const navigateTo = useCallback((pathname) => {
    setMobileMenuOpen(false)
    window.history.pushState({}, '', pathname)
    setRoute(routeFromPathname(window.location.pathname))
  }, [])

  useEffect(() => {
    if (!isMobileViewport) setMobileMenuOpen(false)
  }, [isMobileViewport])

  useEffect(() => {
    if (!mobileMenuOpen) return undefined
    function handleMobileMenuClose(event) {
      if (event.type === 'keydown' && event.key === 'Escape') {
        event.preventDefault()
        setMobileMenuOpen(false)
        mobileMenuTriggerRef.current?.focus()
      } else if (event.type === 'pointerdown' && !headerRef.current?.contains(event.target)) {
        setMobileMenuOpen(false)
      }
    }
    document.addEventListener('pointerdown', handleMobileMenuClose)
    document.addEventListener('keydown', handleMobileMenuClose)
    return () => {
      document.removeEventListener('pointerdown', handleMobileMenuClose)
      document.removeEventListener('keydown', handleMobileMenuClose)
    }
  }, [mobileMenuOpen])

  useEffect(() => {
    function syncRouteWithHistory() {
      setRoute(routeFromPathname(window.location.pathname))
    }
    window.addEventListener('popstate', syncRouteWithHistory)
    return () => window.removeEventListener('popstate', syncRouteWithHistory)
  }, [])

  const focusCaptureInput = useCallback(() => {
    captureFocusPendingRef.current = true
    navigateTo('/')
    if (page === 'capture') {
      requestAnimationFrame(() => {
        captureInputRef.current?.focus()
        captureFocusPendingRef.current = false
      })
    }
  }, [navigateTo, page])

  useEffect(() => {
    function handleGlobalShortcut(event) {
      if (!(event.ctrlKey || event.metaKey) || event.altKey || event.key.toLowerCase() !== 'k') return
      event.preventDefault()
      setCommandPaletteOpen((open) => !open)
    }
    window.addEventListener('keydown', handleGlobalShortcut)
    return () => window.removeEventListener('keydown', handleGlobalShortcut)
  }, [])

  const load = useCallback(async () => {
    try {
      const [taskData, categoryData, projectData, archivedProjectData] = await Promise.all([
        api('/api/v1/tasks'),
        api('/api/v1/categories'),
        api('/api/v1/projects'),
        api('/api/v1/projects?archived=true'),
      ])
      setTasks(taskData)
      setCategories(categoryData)
      setProjects(projectData)
      setProjectContexts([...projectData, ...archivedProjectData])
      setProjectDataLoaded(true)
      setLoadError('')
    } catch (requestError) {
      setProjectDataLoaded(true)
      setLoadError(requestError.message || 'Não foi possível carregar os dados.')
    }
  }, [])

  const checkAuth = useCallback(() => {
    setAuthError('')
    api('/api/v1/auth/me')
      .then(() => {
        setAuthenticated(true)
        void load()
      })
      .catch((requestError) => {
        if (requestError.status === 401 || requestError.status === 403) {
          setAuthenticated(false)
        } else {
          setAuthError(requestError.message || 'Não foi possível conectar ao servidor.')
        }
      })
  }, [load])

  useEffect(() => {
    checkAuth()
  }, [checkAuth])

  useEffect(() => {
    if (!taskStatusUndo || taskStatusUndo.undoing) return undefined
    const timeout = window.setTimeout(
      () => setTaskStatusUndo(null),
      Math.max(0, taskStatusUndo.expiresAt - Date.now()),
    )
    return () => window.clearTimeout(timeout)
  }, [taskStatusUndo?.expiresAt, taskStatusUndo?.undoing])

  const applyTaskUpdate = useCallback((updated) => {
    setTasks((current) => applyTaskUpdateInOrder(current, updated))
  }, [])

  const showTaskStatusUndo = useCallback((task, action) => {
    setTaskStatusUndo({
      ...task,
      action,
      expiresAt: Date.now() + 5000,
      undoing: false,
      error: '',
    })
  }, [])

  const handleTaskCompleted = useCallback((completedTask) => {
    setCompletedCheckTaskId(completedTask.id)
    const resetMs = prefersReducedMotion() ? 150 : 280
    window.setTimeout(() => {
      setCompletedCheckTaskId((current) => current === completedTask.id ? null : current)
    }, resetMs)
    showTaskStatusUndo(completedTask, 'completed')
    taskCompletionHandlerRef.current?.(completedTask)
  }, [showTaskStatusUndo])

  const handleTaskReopened = useCallback((reopenedTask) => {
    showTaskStatusUndo(reopenedTask, 'reopened')
  }, [showTaskStatusUndo])

  const taskActions = useTaskActionsController({
    api,
    tasks,
    onRefresh: load,
    onTaskUpdated: applyTaskUpdate,
    onTaskCompleted: handleTaskCompleted,
    onTaskReopened: handleTaskReopened,
  })

  const captureController = useCaptureController({
    categories,
    projects: projectContexts,
    onSaved: load,
    authenticated,
  })

  async function undoTaskStatusChange() {
    if (!taskStatusUndo || taskStatusUndo.undoing) return
    const undoingTaskId = taskStatusUndo.id
    setTaskStatusUndo((current) => current?.id === undoingTaskId
      ? { ...current, undoing: true, error: '' }
      : current)
    try {
      await taskActions.saveTask(undoingTaskId, { status: taskStatusUndo.previousStatus })
      setTaskStatusUndo((current) => current?.id === undoingTaskId ? null : current)
    } catch (requestError) {
      setTaskStatusUndo((current) => current?.id === undoingTaskId
        ? {
          ...current,
          undoing: false,
          error: requestError.message,
          expiresAt: Date.now() + 5000,
        }
        : current)
    }
  }

  function openProject(targetProjectId) {
    navigateTo(`/projetos/${targetProjectId}`)
  }

  function openProjectOnBoard(targetProjectId, targetDirectoryId = null) {
    navigateToProjectKanban(targetProjectId, targetDirectoryId, {
      setBoardProjectId,
      setBoardDirectoryId,
      setBoardViewMode,
      navigateTo,
    })
  }

  function changeBoardProjectId(nextProjectId) {
    setBoardProjectId(nextProjectId)
    setBoardDirectoryId('')
  }

  function openEisenhowerMatrix() {
    setBoardProjectId('')
    setBoardViewMode('matrix')
    navigateTo('/quadro')
  }

  function openTimeBlockingDay() {
    navigateTo('/rotina')
  }

  if (authenticated === null) return <div className="app">
    <header>
      <div className="app-header-content page-container">
        <strong><IconText icon={Brain}> Cortex</IconText></strong>
      </div>
    </header>
    {authError
      ? <main className="page-container app-error-state" role="alert">
        <h1>Erro de conexão</h1>
        <p>{authError}</p>
        <button type="button" className="project-action-button primary" onClick={checkAuth}>Tentar novamente</button>
      </main>
      : <main className="page-container app-skeleton-page" aria-busy="true" aria-label="Carregando Cortex">
        <div className="skeleton-line skeleton-title" />
        <div className="skeleton-card skeleton-row" />
        <div className="skeleton-card skeleton-row" />
        <div className="skeleton-card skeleton-block" />
      </main>}
  </div>

  if (!authenticated) return <Login onLoggedIn={() => { setAuthenticated(true); void load() }} />

  const currentPageLabel = page === 'capture'
    ? 'Início'
    : page === 'routine'
      ? 'Rotina'
      : page === 'board'
        ? 'Quadro'
        : page === 'summary'
          ? 'Resumo'
          : 'Projetos'

  return <PomodoroProvider authenticated={authenticated} tasks={tasks} projects={projectContexts} onTasksChanged={load}>
    <TaskEditorProvider
      tasks={tasks}
      projects={projectContexts}
      categories={categories}
      api={api}
      DialogComponent={Dialog}
      IconText={IconText}
      onRefresh={load}
      actions={taskActions}
      completionHandlerRef={taskCompletionHandlerRef}
      onBoardTaskCreated={(taskId) => setNewlyCreatedBoardTaskIds((current) => new Set(current).add(taskId))}
    >
      <div className="app">
        <header ref={headerRef}>
          <div className="app-header-content page-container">
            <div className="app-header-brand">
              <button
                type="button"
                className="app-brand-button"
                aria-label="Cortex — Ir para Início"
                onClick={() => {
                  setBoardProjectId(BOARD_FILTER_REMINDERS)
                  navigateTo('/')
                }}
              >
                <IconText icon={Brain}> Cortex</IconText>
              </button>
              <span className="mobile-current-page" aria-hidden="true">{currentPageLabel}</span>
            </div>
            <div className="app-header-actions">
              <button
                type="button"
                className="cmd-header-trigger"
                aria-label="Busca rápida e comandos (Ctrl+K)"
                title="Busca rápida e comandos (Ctrl+K)"
                onClick={() => setCommandPaletteOpen(true)}
              >
                <Search className="ui-icon" aria-hidden="true" />
                <span className="cmd-header-trigger-label">Buscar</span>
                <kbd className="cmd-header-trigger-kbd">Ctrl K</kbd>
              </button>
              <PomodoroHeaderButton />
              <button
                ref={mobileMenuTriggerRef}
                type="button"
                className="mobile-menu-toggle"
                aria-expanded={mobileMenuOpen}
                aria-controls="mobile-nav-drawer"
                aria-label={mobileMenuOpen ? 'Fechar menu de navegação' : 'Abrir menu de navegação'}
                onClick={() => setMobileMenuOpen((open) => !open)}
              >
                {mobileMenuOpen ? <X className="ui-icon" aria-hidden="true" /> : <Menu className="ui-icon" aria-hidden="true" />}
              </button>
              <nav className="desktop-nav" aria-label="Navegação principal">
            <button type="button" className={page === 'capture' ? 'active' : ''} aria-current={page === 'capture' ? 'page' : undefined} onClick={() => { setBoardProjectId(BOARD_FILTER_REMINDERS); navigateTo('/') }}>
              {page === 'capture' && <span className="nav-active-indicator" aria-hidden="true" />}
              <span className="nav-button-content"><IconText icon={House}> Início</IconText></span>
            </button>
            <button type="button" className={page === 'routine' ? 'active' : ''} aria-current={page === 'routine' ? 'page' : undefined} onClick={() => navigateTo('/rotina')}>
              {page === 'routine' && <span className="nav-active-indicator" aria-hidden="true" />}
              <span className="nav-button-content"><IconText icon={CalendarClock}> Rotina</IconText></span>
            </button>
            <button type="button" className={page === 'board' ? 'active' : ''} aria-current={page === 'board' ? 'page' : undefined} onClick={() => { setBoardProjectId(BOARD_FILTER_REMINDERS); navigateTo('/quadro') }}>
              {page === 'board' && <span className="nav-active-indicator" aria-hidden="true" />}
              <span className="nav-button-content"><IconText icon={LayoutDashboard}> Quadro</IconText></span>
            </button>
            <button type="button" className={page === 'projects' || page === 'project' ? 'active' : ''} aria-current={page === 'projects' || page === 'project' ? 'page' : undefined} onClick={() => navigateTo('/projetos')}>
              {(page === 'projects' || page === 'project') && <span className="nav-active-indicator" aria-hidden="true" />}
              <span className="nav-button-content"><IconText icon={FolderKanban}> Projetos</IconText></span>
            </button>
            <button type="button" className={page === 'summary' ? 'active' : ''} aria-current={page === 'summary' ? 'page' : undefined} onClick={() => navigateTo('/resumo')}>
              {page === 'summary' && <span className="nav-active-indicator" aria-hidden="true" />}
              <span className="nav-button-content"><IconText icon={ChartColumn}> Resumo</IconText></span>
            </button>
          </nav>
            </div>
        </div>
        {mobileMenuMounted && <>
          <div
            className={`mobile-nav-backdrop is-${mobileMenuPhase}`}
            aria-hidden="true"
            onMouseDown={() => setMobileMenuOpen(false)}
          />
          <nav
            id="mobile-nav-drawer"
            className={`mobile-nav-panel is-${mobileMenuPhase}`}
            style={mobileMenuWillChange}
            aria-label="Navegação mobile"
          >
            <button type="button" className={page === 'capture' ? 'active' : ''} aria-current={page === 'capture' ? 'page' : undefined} onClick={() => { setBoardProjectId(BOARD_FILTER_REMINDERS); navigateTo('/') }}>
              <IconText icon={House}> Início</IconText>
            </button>
            <button type="button" className={page === 'routine' ? 'active' : ''} aria-current={page === 'routine' ? 'page' : undefined} onClick={() => navigateTo('/rotina')}>
              <IconText icon={CalendarClock}> Rotina</IconText>
            </button>
            <button type="button" className={page === 'board' ? 'active' : ''} aria-current={page === 'board' ? 'page' : undefined} onClick={() => { setBoardProjectId(BOARD_FILTER_REMINDERS); navigateTo('/quadro') }}>
              <IconText icon={LayoutDashboard}> Quadro</IconText>
            </button>
            <button type="button" className={page === 'projects' || page === 'project' ? 'active' : ''} aria-current={page === 'projects' || page === 'project' ? 'page' : undefined} onClick={() => navigateTo('/projetos')}>
              <IconText icon={FolderKanban}> Projetos</IconText>
            </button>
            <button type="button" className={page === 'summary' ? 'active' : ''} aria-current={page === 'summary' ? 'page' : undefined} onClick={() => navigateTo('/resumo')}>
              <IconText icon={ChartColumn}> Resumo</IconText>
            </button>
          </nav>
        </>}
      </header>
      {loadError && <div className="page-container app-error-banner" role="alert">
        <span>{loadError}</span>
        <div className="app-error-banner-actions">
          <button type="button" onClick={() => void load()}>Recarregar</button>
          <button type="button" onClick={() => setLoadError('')} aria-label="Fechar aviso">Fechar</button>
        </div>
      </div>}
      {page === 'project'
        ? <ProjectDetailPage key={`project-${projectId}`} project={projectContexts.find((project) => project.id === projectId)} onBack={() => navigateTo('/projetos')} onRefresh={load} loading={!projectDataLoaded} />
        : page === 'summary'
          ? <SummaryView
            key={`summary-${dataRefreshKey}`}
            tasks={tasks}
            projects={projectContexts}
            completedCheckTaskId={completedCheckTaskId}
            onNavigate={navigateTo}
            onOpenMatrix={openEisenhowerMatrix}
            onOpenTimeBlocks={openTimeBlockingDay}
            onOpenProject={openProject}
            onRefreshAll={load}
            pageWillChange={pageWillChange}
            shutdownTrigger={shutdownTrigger}
            onShutdownOpened={() => setShutdownTrigger(0)}
          />
          : page === 'routine'
            ? <main key={`routine-${dataRefreshKey}`} className="page-container routine-page page-enter" style={pageWillChange}>
              <TimeBlockingView
                tasks={tasks}
                queueTasks={tasks}
                projects={projectContexts}
                onOpenProject={openProject}
                onOpenProjectBoard={openProjectOnBoard}
                onBlocksChanged={load}
                onMoveError={(task, message) => {
                  setTaskStatusUndo({
                    id: task.id,
                    title: task.title,
                    action: 'error',
                    error: `Não foi possível agendar "${task.title}": ${message}`,
                    expiresAt: Date.now() + 5000,
                    undoing: false,
                  })
                }}
              />
            </main>
            : page === 'capture'
            ? <main key={`capture-${dataRefreshKey}`} className={`home-view page-container page-enter${captureSaveBarVisible ? ' has-capture-save-bar' : ''}`} style={pageWillChange}>
              <HomeRoutineNow
                tasks={tasks}
                projects={projectContexts}
                onOpenRoutine={openTimeBlockingDay}
                onOpenProject={openProject}
                onOpenProjectBoard={openProjectOnBoard}
                onTasksChanged={load}
              />
              <HomeToday tasks={tasks} projects={projectContexts} completedCheckTaskId={completedCheckTaskId} loading={!projectDataLoaded} />
              <Capture categories={categories} projects={projectContexts} capture={captureController} inputRef={attachCaptureInput} onPreviewVisibilityChange={setCaptureSaveBarVisible} onOpenDataCleanup={() => setDataCleanupOpen(true)} />
              <HomeProjectCarousel projects={projects} onOpenProject={openProjectOnBoard} onCreateProject={() => navigateTo('/projetos')} />
              <CalendarView tasks={tasks} />
            </main>
            : page === 'projects'
              ? <ProjectsView key="projects" projects={projectContexts} onTasksChanged={load} onOpenProject={openProject} showArchived={showArchivedProjects} onShowArchivedChange={setShowArchivedProjects} />
              : <BoardView
                key={`board-${dataRefreshKey}`}
                tasks={tasks}
                setTasks={setTasks}
                projects={projects}
                projectContexts={projectContexts}
                boardProjectId={boardProjectId}
                boardDirectoryId={boardDirectoryId}
                onBoardProjectIdChange={changeBoardProjectId}
                onBoardDirectoryIdChange={setBoardDirectoryId}
                boardViewMode={boardViewMode}
                onBoardViewModeChange={setBoardViewMode}
                onOpenRoutine={openTimeBlockingDay}
                newlyCreatedBoardTaskIds={newlyCreatedBoardTaskIds}
                completedCheckTaskId={completedCheckTaskId}
                onRefresh={load}
                pageWillChange={pageWillChange}
                onMoveError={(task, message) => {
                  setTaskStatusUndo({
                    id: task.id,
                    title: task.title,
                    action: 'error',
                    error: `Não foi possível mover "${task.title}": ${message}`,
                    expiresAt: Date.now() + 5000,
                    undoing: false,
                  })
                }}
              />}
      {renderedUndo && <div
        className={`home-today-toast is-${undoPhase}${captureSaveBarVisible ? ' above-capture-bar' : ''}`}
        style={undoWillChange}
        role="status"
        aria-live="polite"
      >
        <span>{renderedUndo.error || `Tarefa ${renderedUndo.action === 'reopened' ? 'reaberta' : 'concluída'}: ${renderedUndo.title}`}</span>
        {!renderedUndo.error && <button type="button" onClick={undoTaskStatusChange} disabled={renderedUndo.undoing}>
          {renderedUndo.undoing ? 'Desfazendo…' : 'Desfazer'}
        </button>}
      </div>}
        <PomodoroDialog />
        <CommandPalette
          open={commandPaletteOpen}
          onClose={() => setCommandPaletteOpen(false)}
          tasks={tasks}
          projects={projectContexts}
          onNavigate={navigateTo}
          onFocusCapture={focusCaptureInput}
          onOpenBoardKanban={() => {
            setBoardViewMode('kanban')
            navigateTo('/quadro')
          }}
          onOpenMatrix={openEisenhowerMatrix}
          onOpenTimeBlocks={openTimeBlockingDay}
          onOpenProject={openProject}
          onOpenDailyShutdown={() => {
            setShutdownTrigger((current) => current + 1)
            navigateTo('/resumo')
          }}
          onOpenDataCleanup={() => setDataCleanupOpen(true)}
        />
        <DataCleanupModal
          open={dataCleanupOpen}
          onClose={() => setDataCleanupOpen(false)}
          onDataCleared={async (result) => {
            await load()
            setDataRefreshKey((current) => current + 1)
            if (result?.deleted?.projects > 0 && page === 'project') {
              navigateTo('/projetos')
            }
          }}
        />
        <DevClockWidget
          authenticated={authenticated}
          onClockChanged={async () => {
            await load()
            setDataRefreshKey((current) => current + 1)
          }}
        />
      </div>
    </TaskEditorProvider>
  </PomodoroProvider>
}
