import { useEffect, useMemo, useRef, useState } from 'react'
import {
  CalendarClock,
  ChartColumn,
  Folder,
  FolderKanban,
  FolderTree,
  House,
  LayoutDashboard,
  LayoutGrid,
  MoonStar,
  Plus,
  Search,
  Sparkles,
  Timer,
  Trash2,
} from 'lucide-react'
import { useTaskEditor } from '../../components/TaskEditor/TaskEditorProvider.jsx'
import { Dialog } from '../../components/ui/Dialog.jsx'
import { localDateToday } from '../../utils/dates.js'
import { useOptionalPomodoro } from '../pomodoro/PomodoroProvider.jsx'
import { buildCommandPaletteItems } from './commandPalette.js'

function getItemIcon(item) {
  if (item.icon) {
    const CustomIcon = item.icon
    return <CustomIcon className="ui-icon" aria-hidden="true" />
  }
  if (item.kind === 'project') return <Folder className="ui-icon" aria-hidden="true" />
  if (item.kind === 'directory') return <FolderTree className="ui-icon" aria-hidden="true" />
  return <span className="cmd-palette-dot" style={{ background: item.color || 'var(--accent)' }} aria-hidden="true" />
}

export function CommandPalette({
  open,
  onClose,
  tasks = [],
  projects = [],
  onNavigate,
  onFocusCapture,
  onOpenBoardKanban,
  onOpenMatrix,
  onOpenTimeBlocks,
  onOpenProject,
  onOpenDailyShutdown,
  onOpenDataCleanup,
}) {
  const { openTask, openNewTask } = useTaskEditor()
  const pomodoro = useOptionalPomodoro()
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  const inputRef = useRef(null)
  const listRef = useRef(null)

  useEffect(() => {
    if (open) {
      setQuery('')
      setActiveIndex(0)
    }
  }, [open])

  const quickActions = useMemo(() => [
    {
      id: 'action:capture',
      title: 'Ir para Captura rápida',
      subtitle: 'Despejar ideias e organizar com IA',
      keywords: 'inicio captura ia despejo',
      icon: Sparkles,
      run: () => onFocusCapture?.(),
    },
    {
      id: 'action:new-reminder',
      title: 'Novo lembrete',
      subtitle: 'Criar lembrete para hoje',
      keywords: 'criar adicionar lembrete tarefa',
      icon: Plus,
      run: () => openNewTask({ source: 'home', dueDate: localDateToday() }),
    },
    {
      id: 'action:pomodoro',
      title: 'Abrir Pomodoro',
      subtitle: 'Iniciar ou controlar ciclos de foco',
      keywords: 'foco timer cronometro ciclo',
      icon: Timer,
      run: () => pomodoro?.openPanel?.(),
    },
    {
      id: 'action:day',
      title: 'Ir para Rotina / Agenda do Dia',
      subtitle: 'Acompanhar atividades de hoje em Lista ou Grade',
      keywords: 'rotina dia blocos horario agenda agora',
      icon: CalendarClock,
      run: () => onOpenTimeBlocks?.(),
    },
    {
      id: 'action:matrix',
      title: 'Ir para Matriz de Eisenhower',
      subtitle: 'Triagem Q1, Q2, Q3 e Q4',
      keywords: 'matriz eisenhower quadrantes caixa entrada',
      icon: LayoutGrid,
      run: () => onOpenMatrix?.(),
    },
    {
      id: 'action:kanban',
      title: 'Ir para Quadro Kanban',
      subtitle: 'A fazer, Em andamento e Concluído',
      keywords: 'quadro kanban tarefas',
      icon: LayoutDashboard,
      run: () => onOpenBoardKanban?.(),
    },
    {
      id: 'action:projects',
      title: 'Ir para Projetos',
      subtitle: 'Projetos ativos, tópicos e templates',
      keywords: 'projetos templates topicos',
      icon: FolderKanban,
      run: () => onNavigate?.('/projetos'),
    },
    {
      id: 'action:shutdown',
      title: 'Ritual de fechamento do dia',
      subtitle: 'Revisar pendências, zerar caixa de entrada e planejar amanhã',
      keywords: 'fechar dia ritual revisao encerramento blocos amanha',
      icon: MoonStar,
      run: () => onOpenDailyShutdown?.(),
    },
    {
      id: 'action:summary',
      title: 'Ir para Resumo',
      subtitle: 'Foco semanal, heatmap e calibração',
      keywords: 'resumo metricas estatisticas heatmap calibracao',
      icon: ChartColumn,
      run: () => onNavigate?.('/resumo'),
    },
    {
      id: 'action:home',
      title: 'Ir para Início',
      subtitle: 'Lembretes de hoje, captura e calendário',
      keywords: 'home inicio calendario',
      icon: House,
      run: () => onNavigate?.('/'),
    },
    ...(onOpenDataCleanup ? [{
      id: 'action:clear-data',
      title: 'Limpar dados do Cortex',
      subtitle: 'Apagar lembretes, tarefas e blocos de tempo de uma vez',
      keywords: 'limpar apagar zerar remover reset dados lembretes tarefas blocos manutencao',
      icon: Trash2,
      run: () => onOpenDataCleanup(),
    }] : []),
  ], [onFocusCapture, openNewTask, pomodoro, onOpenTimeBlocks, onOpenMatrix, onOpenBoardKanban, onNavigate, onOpenDailyShutdown, onOpenDataCleanup])

  const results = useMemo(
    () => buildCommandPaletteItems({ query, tasks, projects, actions: quickActions }),
    [query, tasks, projects, quickActions],
  )

  useEffect(() => {
    setActiveIndex(0)
  }, [query])

  useEffect(() => {
    const activeNode = listRef.current?.querySelector(`[data-cmd-index="${activeIndex}"]`)
    activeNode?.scrollIntoView?.({ block: 'nearest' })
  }, [activeIndex])

  function executeItem(item) {
    if (!item) return
    onClose()
    if (item.kind === 'action') {
      item.run?.()
    } else if (item.kind === 'project' || item.kind === 'directory') {
      onOpenProject?.(item.projectId)
    } else if (item.kind === 'task') {
      openTask(item.taskId)
    }
  }

  function focusItem(event, item) {
    event.stopPropagation()
    onClose()
    if (item.kind === 'task') {
      void pomodoro?.startFocusForTask?.(item.taskId, item.title)
    } else if (item.kind === 'project') {
      void pomodoro?.startFocusForProject?.(item.projectId, item.title)
    }
  }

  function handleKeyDown(event) {
    if (!results.length) return
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActiveIndex((current) => (current + 1) % results.length)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActiveIndex((current) => (current - 1 + results.length) % results.length)
    } else if (event.key === 'Enter') {
      event.preventDefault()
      executeItem(results[activeIndex] || results[0])
    }
  }

  return <Dialog
    open={open}
    onClose={onClose}
    initialFocusRef={inputRef}
    title="Busca rápida e comandos"
    subtitle="Encontre tarefas, lembretes, projetos ou execute ações pelo teclado"
    className="cmd-palette-dialog"
  >
    <div className="cmd-palette-body" onKeyDown={handleKeyDown}>
      <label className="cmd-palette-input-wrap">
        <Search className="ui-icon" aria-hidden="true" />
        <input
          ref={inputRef}
          autoFocus
          type="search"
          className="cmd-palette-input"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Buscar tarefa, projeto, tópico ou comando…"
          aria-label="Buscar tarefa, projeto, tópico ou comando"
        />
      </label>

      <div ref={listRef} className="cmd-palette-list" role="listbox" aria-label="Resultados da busca">
        {results.length === 0
          ? <p className="cmd-palette-empty">Nenhum resultado para &ldquo;{query.trim()}&rdquo;.</p>
          : results.map((item, index) => {
            const previousGroup = index > 0 ? results[index - 1].group : null
            const showGroupHeader = item.group !== previousGroup
            const isSelected = index === activeIndex
            return <div key={item.id}>
              {showGroupHeader && <div className="cmd-palette-group">{item.group}</div>}
              <div
                data-cmd-index={index}
                role="option"
                aria-selected={isSelected}
                className={`cmd-palette-item${isSelected ? ' is-selected' : ''}`}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => executeItem(item)}
              >
                <span className="cmd-palette-item-icon">{getItemIcon(item)}</span>
                <span className="cmd-palette-item-text">
                  <strong>{item.title}</strong>
                  {item.subtitle && <small>{item.subtitle}</small>}
                </span>
                {pomodoro && item.canFocus && <button
                  type="button"
                  className="cmd-palette-focus-btn"
                  title={`Abrir Pomodoro em ${item.title}`}
                  onClick={(event) => focusItem(event, item)}
                >
                  <Timer className="ui-icon" aria-hidden="true" /> Focar
                </button>}
              </div>
            </div>
          })}
      </div>

      <div className="cmd-palette-footer" aria-hidden="true">
        <span><kbd>↑</kbd> <kbd>↓</kbd> navegar</span>
        <span><kbd>Enter</kbd> abrir</span>
        <span><kbd>Esc</kbd> fechar</span>
        <span><kbd>Ctrl+K</kbd> abrir ou fechar</span>
      </div>
    </div>
  </Dialog>
}
