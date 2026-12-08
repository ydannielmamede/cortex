import { useEffect, useRef, useState } from 'react'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { Clock3, Sparkles, Trash2 } from 'lucide-react'
import { useTaskEditor } from '../../components/TaskEditor/TaskEditorProvider.jsx'
import { EISENHOWER_OPTIONS, PRIORITIES } from '../../components/TaskEditor/constants.js'
import { captureTaskToEditorDraft, editorDraftToCaptureTask } from '../../components/TaskEditor/draft.js'
import { IconText } from '../../components/ui/IconText.jsx'
import { SpinnerIcon } from '../../components/ui/SpinnerIcon.jsx'
import { getStaggerStyle, usePresence } from '../../motion.js'
import { api } from '../../services/api.js'
import { timeStringToMinutes } from '../timeblocks/timeBlocks.js'

export function Capture({ categories, projects, onSaved, inputRef, onPreviewVisibilityChange }) {
  const { openNewTask } = useTaskEditor()
  const [text, setText] = useState('')
  const [preview, setPreview] = useState([])
  const [directoryPreview, setDirectoryPreview] = useState([])
  const [timeBlockPreview, setTimeBlockPreview] = useState([])
  const [error, setError] = useState('')
  const [savedMessage, setSavedMessage] = useState('')
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const previewIdRef = useRef(0)
  const savingRef = useRef(false)
  const organizingRef = useRef(false)
  const textRef = useRef('')
  const organizeControllerRef = useRef(null)
  const [previewSource, setPreviewSource] = useState(null)
  const [canRetryOrganize, setCanRetryOrganize] = useState(false)
  const previewIsStale = (preview.length > 0 || directoryPreview.length > 0 || timeBlockPreview.length > 0)
    && previewSource !== null
    && text !== previewSource

  useEffect(() => () => organizeControllerRef.current?.abort(), [])

  const hasContent = Boolean(text || preview.length || directoryPreview.length || timeBlockPreview.length)
  const hasPreview = preview.length > 0 || directoryPreview.length > 0 || timeBlockPreview.length > 0
  const { mounted: saveBarMounted, phase: saveBarPhase, willChangeStyle: saveBarWillChange } = usePresence(hasPreview)

  useEffect(() => {
    onPreviewVisibilityChange?.(saveBarMounted)
    return () => onPreviewVisibilityChange?.(false)
  }, [onPreviewVisibilityChange, saveBarMounted])

  async function organize() {
    if (organizingRef.current) return
    setError('')
    setSavedMessage('')
    setCanRetryOrganize(false)
    const requestText = textRef.current
    if (!requestText.trim()) return setError('Escreva algo para organizar.')
    if (requestText.length > 4000) return setError('O texto excede 4.000 caracteres. Divida em partes menores.')
    const controller = new AbortController()
    organizeControllerRef.current = controller
    organizingRef.current = true
    setLoading(true)
    try {
      const result = await api('/api/v1/capture/preview', {
        method: 'POST',
        body: JSON.stringify({ text: requestText }),
        signal: controller.signal,
      })
      if (controller.signal.aborted) return
      const directories = result.directories || []
      const timeBlocks = result.time_blocks || []
      if (!result.tasks.length && !directories.length && !timeBlocks.length) {
        setPreview([])
        setDirectoryPreview([])
        setTimeBlockPreview([])
        setPreviewSource(null)
        setError('A IA não identificou tarefas, tópicos ou blocos de tempo nesse texto. Revise e tente novamente.')
        setCanRetryOrganize(true)
      } else if (result.tasks.length === 1 && directories.length === 0 && timeBlocks.length === 0 && textRef.current === requestText) {
        const sourceText = requestText
        const suggestedTask = result.tasks[0]
        const draft = captureTaskToEditorDraft(suggestedTask, categories, projects)
        if (draft.projectIsNew || draft.sectionIsNew) {
          setPreview([{
            id: previewIdRef.current++,
            draft,
            error: '',
          }])
          setDirectoryPreview([])
          setTimeBlockPreview([])
          setPreviewSource(requestText)
        } else {
          openNewTask({}, {
            draft,
            onPersistedCreated: (_, saveError) => {
              if (saveError) return
              setText((current) => {
                if (current !== sourceText) return current
                textRef.current = ''
                return ''
              })
              const dueLabel = draft.dueDate
                ? format(new Date(`${draft.dueDate}T12:00:00`), 'EEE, d MMM', { locale: ptBR })
                  .replace(/\./g, '')
                  .toLocaleLowerCase('pt-BR')
                : ''
              const message = draft.isProject
                ? 'Projeto criado'
                : draft.isReminder
                  ? dueLabel ? `Lembrete criado para ${dueLabel}` : 'Lembrete criado'
                  : draft.projectName
                    ? `1 tarefa criada no projeto ${draft.projectName}`
                    : '1 tarefa criada'
              setSavedMessage(message)
            },
          })
          setPreview([])
          setDirectoryPreview([])
          setTimeBlockPreview([])
          setPreviewSource(null)
        }
      } else {
        setPreview(result.tasks.map((task) => ({
          id: previewIdRef.current++,
          draft: captureTaskToEditorDraft(task, categories, projects),
          error: '',
        })))
        setDirectoryPreview(directories.map((directory) => ({ ...directory, error: '' })))
        setTimeBlockPreview(timeBlocks.map((block) => ({
          id: previewIdRef.current++,
          title: block.title || '',
          task_title: block.task_title || '',
          task_id: block.task_id ?? null,
          block_date: block.block_date || format(new Date(), 'yyyy-MM-dd'),
          start_time: block.start_time || '',
          end_time: block.end_time || '',
          notes: block.notes || '',
          invalid_time: block.invalid_time || '',
          error: '',
        })))
        setPreviewSource(requestText)
      }
      setError((current) => current && !result.tasks.length && !directories.length && !timeBlocks.length ? current : '')
    } catch (requestError) {
      if (requestError.name !== 'AbortError') {
        setError(requestError.message)
        setCanRetryOrganize(true)
      }
    } finally {
      if (organizeControllerRef.current === controller) {
        organizeControllerRef.current = null
        organizingRef.current = false
        setLoading(false)
      }
    }
  }

  function cancelOrganize() {
    organizeControllerRef.current?.abort()
    organizeControllerRef.current = null
    organizingRef.current = false
    setLoading(false)
  }

  async function confirm() {
    if (savingRef.current || (!preview.length && !directoryPreview.length && !timeBlockPreview.length)) return
    savingRef.current = true
    setSaving(true)
    setError('')
    try {
      const tasks = preview.map(({ draft }) => editorDraftToCaptureTask(draft, projects))
      const timeBlocks = timeBlockPreview.map((block) => {
        const startMinute = timeStringToMinutes(block.start_time)
        const endMinute = block.end_time === '24:00' ? 1440 : timeStringToMinutes(block.end_time)
        return {
          title: block.title.trim() || null,
          task_title: block.task_title.trim() || null,
          task_id: block.task_id ?? null,
          block_date: block.block_date || null,
          start_time: block.start_time || null,
          end_time: block.end_time || null,
          start_minute: startMinute,
          end_minute: endMinute,
          notes: block.notes.trim() || null,
        }
      })
      const result = await api('/api/v1/capture/confirm', {
        method: 'POST',
        body: JSON.stringify({ tasks, directories: directoryPreview, time_blocks: timeBlocks }),
      })
      const taskResults = result.tasks || preview.map((_, index) => ({ index, saved: true, error: null }))
      const directoryResults = result.directories || directoryPreview.map((_, index) => ({ index, saved: true, error: null }))
      const timeBlockResults = result.time_blocks || timeBlockPreview.map((_, index) => ({ index, saved: true, error: null }))
      const savedTaskCount = taskResults.filter((item) => item.saved).length
      const savedBlockCount = timeBlockResults.filter((item) => item.saved).length
      const failedTaskCount = taskResults.length - savedTaskCount
      const failedDirectoryCount = directoryResults.filter((item) => !item.saved).length
      const failedBlockCount = timeBlockResults.length - savedBlockCount
      const remainingTasks = preview
        .map((item, index) => ({ ...item, error: taskResults.find((resultItem) => resultItem.index === index)?.error || '' }))
        .filter((_, index) => !taskResults.find((resultItem) => resultItem.index === index)?.saved)
      const remainingDirectories = directoryPreview
        .map((item, index) => ({ ...item, error: directoryResults.find((resultItem) => resultItem.index === index)?.error || '' }))
        .filter((_, index) => !directoryResults.find((resultItem) => resultItem.index === index)?.saved)
      const remainingTimeBlocks = timeBlockPreview
        .map((item, index) => ({ ...item, error: timeBlockResults.find((resultItem) => resultItem.index === index)?.error || '' }))
        .filter((_, index) => !timeBlockResults.find((resultItem) => resultItem.index === index)?.saved)
      setPreview(remainingTasks)
      setDirectoryPreview(remainingDirectories)
      setTimeBlockPreview(remainingTimeBlocks)
      if (!remainingTasks.length && !remainingDirectories.length && !remainingTimeBlocks.length) {
        if (previewSource !== null && textRef.current === previewSource) {
          setText('')
          textRef.current = ''
        }
        setPreviewSource(null)
      }
      const savedCount = result.saved ?? (savedTaskCount + savedBlockCount)
      const messageParts = []
      if (savedTaskCount) messageParts.push(`${savedTaskCount} ${savedTaskCount === 1 ? 'tarefa' : 'tarefas'}`)
      if (savedBlockCount) messageParts.push(`${savedBlockCount} ${savedBlockCount === 1 ? 'bloco' : 'blocos'}`)
      let message = messageParts.length
        ? `${messageParts.join(' e ')} ${savedCount === 1 ? 'criado' : 'criados'}`
        : 'Sugestões de tópico processadas'
      const projectNames = [...new Set(tasks.map((task) => task.project_name).filter(Boolean))]
      const dueDates = [...new Set(tasks.filter((task) => !task.is_project && task.due_at).map((task) => task.due_at.slice(0, 10)))]
      if (savedTaskCount && !savedBlockCount && projectNames.length === 1) {
        message = `${savedTaskCount} ${savedTaskCount === 1 ? 'tarefa criada' : 'tarefas criadas'} no projeto ${projectNames[0]}`
      } else if (savedTaskCount && !savedBlockCount && dueDates.length === 1) {
        const dueLabel = format(new Date(`${dueDates[0]}T12:00:00`), 'EEE, d MMM', { locale: ptBR })
          .replace(/\./g, '')
          .toLocaleLowerCase('pt-BR')
        message = `${savedTaskCount} ${savedTaskCount === 1 ? 'tarefa criada' : 'tarefas criadas'} para ${dueLabel}`
      } else if (savedTaskCount && !savedBlockCount && tasks.length && tasks.every((task) => task.is_project || !task.due_at)) {
        message = `${savedTaskCount} ${savedTaskCount === 1 ? 'tarefa criada' : 'tarefas criadas'} sem prazo`
      }
      if (failedTaskCount || failedDirectoryCount || failedBlockCount) {
        const failures = failedTaskCount + failedDirectoryCount + failedBlockCount
        setSavedMessage(savedCount ? `${message}; ${failures} ${failures === 1 ? 'item permaneceu' : 'itens permaneceram'} para tentar novamente` : '')
        setError(savedCount
          ? 'Alguns itens não foram salvos. Veja o erro em cada linha e tente novamente.'
          : 'Nenhum item foi salvo. Veja os erros em cada linha e tente novamente.')
      } else {
        setSavedMessage(message)
        setError('')
      }
      try {
        await onSaved()
      } catch (refreshError) {
        setError(`Os itens salvos foram criados, mas não foi possível atualizar as listas: ${refreshError.message}`)
      }
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  function updatePreview(id, draft) {
    setPreview((current) => current.map((item) => item.id === id ? { ...item, draft, error: '' } : item))
  }

  function openPreviewTask(item) {
    openNewTask({}, {
      draft: item.draft,
      saveBehavior: 'return',
      onReturn: (draft) => updatePreview(item.id, draft),
    })
  }

  function removePreviewTask(id) {
    setPreview((current) => current.filter((item) => item.id !== id))
  }

  function discardPreview() {
    setPreview([])
    setDirectoryPreview([])
    setTimeBlockPreview([])
    setPreviewSource(null)
    setError('')
    setSavedMessage('')
  }

  return <section className={`capture${hasContent ? ' has-content' : ''}`}>
    <h2 className="capture-title">Despejo rápido</h2>
    <textarea
      ref={inputRef}
      rows={2}
      maxLength={4000}
      value={text}
      onChange={(event) => {
        setSavedMessage('')
        const value = event.target.value
        textRef.current = value
        setText(value)
      }}
      onKeyDown={(event) => {
        if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
          event.preventDefault()
          if (!organizingRef.current && textRef.current.trim()) organize()
        }
      }}
      placeholder="O que está na sua cabeça?"
    />
    <div className="capture-meta">
      <span className="capture-counter" aria-label={`${text.length} de 4000 caracteres`}>{text.length}/4000</span>
      <button type="button" className="organize-button" onClick={organize} disabled={loading || !text.trim()} aria-busy={loading}>
        {loading
          ? <span role="status"><SpinnerIcon tone="icon-tone-violet" /> Organizando...</span>
          : <IconText icon={Sparkles}> Organizar com IA</IconText>}
      </button>
      {loading && <button type="button" className="capture-cancel-organize" onClick={cancelOrganize}>Cancelar</button>}
    </div>
    {error && <p className="error" role="alert">{error} {canRetryOrganize && <button type="button" className="capture-retry-button" onClick={organize} disabled={loading}>Tentar novamente</button>}</p>}
    {savedMessage && <p className="capture-success" role="status" aria-live="polite">{savedMessage}</p>}
    {(preview.length > 0 || directoryPreview.length > 0 || timeBlockPreview.length > 0) && <div className="capture-preview">
      <div className="capture-preview-heading">
        <h2>Prévia — nada foi salvo</h2>
        {previewIsStale && <span className="capture-preview-stale" role="status">Prévia desatualizada</span>}
        {previewIsStale && <button type="button" className="capture-reorganize-button" onClick={organize} disabled={loading || saving}>
          {loading ? 'Reorganizando...' : 'Reorganizar'}
        </button>}
      </div>
      {preview.map((item, index) => {
        const { draft } = item
        const category = draft.category && typeof draft.category === 'object'
          ? draft.category
          : categories.find((candidate) => candidate.name === draft.category)
        const selectedProject = projects.find((project) => project.id === Number(draft.projectId))
        const dueDate = draft.dueDate
          ? format(new Date(`${draft.dueDate}T12:00:00`), 'EEE, d MMM', { locale: ptBR })
            .replace(/\./g, '')
            .replace(/^./, (letter) => letter.toLocaleUpperCase('pt-BR'))
          : ''
        const priority = PRIORITIES.find((candidate) => candidate.value === draft.priority)
        const quadrantOption = !draft.isProject && draft.eisenhowerQuadrant
          ? EISENHOWER_OPTIONS.find((candidate) => candidate.value === draft.eisenhowerQuadrant)
          : null
        const isNewProject = Boolean(!draft.isProject && !selectedProject && draft.projectName)
        const isNewSection = Boolean(!draft.isProject && draft.sectionName && (!selectedProject || !selectedProject.directories?.some((dir) => dir.name.toLocaleLowerCase('pt-BR') === draft.sectionName.toLocaleLowerCase('pt-BR'))))
        return <article className="capture-preview-row stagger-item" style={getStaggerStyle(index)} key={item.id}>
          <button type="button" className="capture-preview-edit" onClick={() => openPreviewTask(item)} aria-label={`Editar sugestão: ${draft.title}`} disabled={saving}>
            <strong>{draft.title || 'Sem título'}</strong>
            <span className="capture-preview-meta">
              {draft.isReminder && <span className="capture-preview-reminder">Lembrete</span>}
              {draft.isReminder && category && <span className={`category-badge capture-preview-category${category.type === 'new' ? ' is-new' : ''}`} style={{ '--category-color': category.color || '#4F46E5' }}>
                <span>{category.name || 'Nova categoria'}</span>
                {category.type === 'new' && <small>nova</small>}
              </span>}
              {priority && <span className="capture-preview-priority" style={{ '--priority-color': priority.color }}>{priority.label}</span>}
              {quadrantOption && <span className="capture-preview-quadrant" style={{ '--quadrant-color': quadrantOption.color }}>{quadrantOption.label}</span>}
              {!draft.isProject && draft.status === 'Em andamento' && <span className="capture-preview-status">Em andamento</span>}
              {dueDate && <span className="capture-preview-date">{dueDate}{draft.dueTime ? ` · ${draft.dueTime}` : ''}</span>}
              {!draft.isReminder && (selectedProject?.title || draft.projectName) && <span className={`capture-preview-project${isNewProject ? ' is-new' : ''}`}>
                <span>{selectedProject?.title || draft.projectName}</span>
                {isNewProject && <small>novo</small>}
              </span>}
              {!draft.isReminder && draft.sectionName && <span className={`capture-preview-project capture-preview-section${isNewSection ? ' is-new' : ''}`}>
                <span>› {draft.sectionName}</span>
                {isNewSection && <small>nova</small>}
              </span>}
              {draft.isProject && <span className="capture-preview-project is-new"><span className="capture-preview-color-dot" style={{ background: draft.projectColor || '#6366f1' }} aria-hidden="true" /><span>Projeto</span><small>novo</small></span>}
            </span>
            {draft.invalidDateWarning && <span className="capture-preview-date-warning" role="status">{draft.invalidDateWarning}</span>}
          </button>
          {item.error && <p className="capture-preview-error" role="alert">{item.error}</p>}
          <button type="button" className="capture-preview-remove" aria-label={`Remover ${draft.title || 'sugestão'}`} title="Remover" onClick={() => removePreviewTask(item.id)} disabled={saving}>
            <Trash2 className="ui-icon" aria-hidden="true" />
          </button>
        </article>
      })}
      {directoryPreview.map((directory, index) => <article className="capture-preview-directory stagger-item" style={getStaggerStyle(preview.length + index)} key={`directory-${index}`}>
        <input aria-label="Projeto da sugestão de tópico" value={directory.project_name} disabled={saving} onChange={(event) => setDirectoryPreview((current) => current.map((item, currentIndex) => currentIndex === index ? { ...item, project_name: event.target.value, error: '' } : item))} />
        <span aria-hidden="true">›</span>
        <input aria-label="Nome do tópico sugerido" value={directory.name} disabled={saving} onChange={(event) => setDirectoryPreview((current) => current.map((item, currentIndex) => currentIndex === index ? { ...item, name: event.target.value, error: '' } : item))} />
        {directory.error && <p className="capture-preview-error" role="alert">{directory.error}</p>}
        <button type="button" className="capture-preview-remove" aria-label={`Remover sugestão de tópico ${directory.name}`} title="Remover sugestão" onClick={() => setDirectoryPreview((current) => current.filter((_, currentIndex) => currentIndex !== index))} disabled={saving}>
          <Trash2 className="ui-icon" aria-hidden="true" />
        </button>
      </article>)}
      {timeBlockPreview.map((block, index) => <article className="capture-preview-time-block stagger-item" style={getStaggerStyle(preview.length + directoryPreview.length + index)} key={block.id}>
        <div className="capture-preview-time-block-main">
          <div className="capture-preview-time-block-head">
            <span className="capture-preview-time-block-badge">
              <Clock3 className="ui-icon" aria-hidden="true" /> Bloco de tempo
            </span>
            {block.task_title && <span className="capture-preview-project">Tarefa: {block.task_title}</span>}
          </div>
          <div className="capture-preview-time-block-fields">
            <input
              type="text"
              aria-label="Título do bloco de tempo"
              placeholder={block.task_title || 'Título do bloco'}
              value={block.title}
              disabled={saving}
              onChange={(event) => setTimeBlockPreview((current) => current.map((item) => item.id === block.id ? { ...item, title: event.target.value, error: '' } : item))}
            />
            <input
              type="date"
              aria-label="Data do bloco de tempo"
              value={block.block_date}
              disabled={saving}
              onChange={(event) => setTimeBlockPreview((current) => current.map((item) => item.id === block.id ? { ...item, block_date: event.target.value, invalid_time: '', error: '' } : item))}
            />
            <input
              type="time"
              aria-label="Início do bloco de tempo"
              value={block.start_time}
              disabled={saving}
              onChange={(event) => setTimeBlockPreview((current) => current.map((item) => item.id === block.id ? { ...item, start_time: event.target.value, invalid_time: '', error: '' } : item))}
            />
            <span className="capture-preview-time-sep" aria-hidden="true">–</span>
            <input
              type="time"
              aria-label="Fim do bloco de tempo"
              value={block.end_time}
              disabled={saving}
              onChange={(event) => setTimeBlockPreview((current) => current.map((item) => item.id === block.id ? { ...item, end_time: event.target.value, invalid_time: '', error: '' } : item))}
            />
          </div>
          {block.invalid_time && <span className="capture-preview-date-warning" role="status">Horário inválido ({block.invalid_time}); ajuste antes de salvar.</span>}
          {block.error && <p className="capture-preview-error" role="alert">{block.error}</p>}
        </div>
        <button
          type="button"
          className="capture-preview-remove"
          aria-label={`Remover bloco ${block.title || block.task_title || 'de tempo'}`}
          title="Remover bloco"
          onClick={() => setTimeBlockPreview((current) => current.filter((item) => item.id !== block.id))}
          disabled={saving}
        >
          <Trash2 className="ui-icon" aria-hidden="true" />
        </button>
      </article>)}
    </div>}
    {saveBarMounted && (() => {
      const projectCount = preview.filter(({ draft }) => draft.isProject).length
      const reminderCount = preview.filter(({ draft }) => !draft.isProject && draft.isReminder).length
      const taskCount = preview.length - projectCount - reminderCount
      const sectionCount = directoryPreview.length
      const blockCount = timeBlockPreview.length
      const parts = []
      if (reminderCount) parts.push(`${reminderCount} ${reminderCount === 1 ? 'lembrete' : 'lembretes'}`)
      if (projectCount) parts.push(`${projectCount} ${projectCount === 1 ? 'projeto' : 'projetos'}`)
      if (taskCount) parts.push(`${taskCount} ${taskCount === 1 ? 'tarefa' : 'tarefas'}`)
      if (sectionCount) parts.push(`${sectionCount} ${sectionCount === 1 ? 'tópico' : 'tópicos'}`)
      if (blockCount) parts.push(`${blockCount} ${blockCount === 1 ? 'bloco' : 'blocos'}`)
      const saveLabel = parts.length ? `Salvar ${parts.join(', ').replace(/, ([^,]*)$/, ' e $1')}` : 'Salvar sugestões'
      return <div className={`capture-save-bar is-${saveBarPhase}`} style={saveBarWillChange}>
        <button type="button" className="capture-discard-button" onClick={discardPreview} disabled={saving}>Descartar tudo</button>
        <button type="button" className="capture-save-button" onClick={confirm} disabled={saving || !hasPreview}>
          {saving ? <><SpinnerIcon tone="icon-tone-violet" /> Salvando...</> : saveLabel}
        </button>
      </div>
    })()}
  </section>
}
