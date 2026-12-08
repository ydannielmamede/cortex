import { useEffect } from 'react'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { Clock3, Sparkles, Trash2 } from 'lucide-react'
import { useTaskEditor } from '../../components/TaskEditor/TaskEditorProvider.jsx'
import { EISENHOWER_OPTIONS, PRIORITIES } from '../../components/TaskEditor/constants.js'
import { IconText } from '../../components/ui/IconText.jsx'
import { SpinnerIcon } from '../../components/ui/SpinnerIcon.jsx'
import { getStaggerStyle, usePresence } from '../../motion.js'

export function Capture({ categories, projects, capture, inputRef, onPreviewVisibilityChange }) {
  const { openNewTask } = useTaskEditor()
  const {
    text,
    setText,
    preview,
    directoryPreview,
    timeBlockPreview,
    error,
    savedMessage,
    loading,
    saving,
    previewSource,
    canRetryOrganize,
    organize,
    cancelOrganize,
    confirm,
    updatePreview,
    removePreviewTask,
    updateDirectoryPreview,
    removeDirectoryPreview,
    updateTimeBlockPreview,
    removeTimeBlockPreview,
    discardPreview,
    registerOpenNewTask,
  } = capture

  useEffect(() => {
    registerOpenNewTask(openNewTask)
    return () => registerOpenNewTask(null)
  }, [openNewTask, registerOpenNewTask])

  const previewIsStale = (preview.length > 0 || directoryPreview.length > 0 || timeBlockPreview.length > 0)
    && previewSource !== null
    && text !== previewSource

  const hasContent = Boolean(text || preview.length || directoryPreview.length || timeBlockPreview.length)
  const hasPreview = preview.length > 0 || directoryPreview.length > 0 || timeBlockPreview.length > 0
  const { mounted: saveBarMounted, phase: saveBarPhase, willChangeStyle: saveBarWillChange } = usePresence(hasPreview)

  useEffect(() => {
    onPreviewVisibilityChange?.(saveBarMounted)
    return () => onPreviewVisibilityChange?.(false)
  }, [onPreviewVisibilityChange, saveBarMounted])

  function openPreviewTask(item) {
    openNewTask({}, {
      draft: item.draft,
      saveBehavior: 'return',
      onReturn: (draft) => updatePreview(item.id, draft),
    })
  }

  return <section className={`capture${hasContent ? ' has-content' : ''}`}>
    <h2 className="capture-title">Despejo rápido</h2>
    <textarea
      ref={inputRef}
      rows={2}
      maxLength={4000}
      value={text}
      onChange={(event) => setText(event.target.value)}
      onKeyDown={(event) => {
        if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
          event.preventDefault()
          if (!loading && text.trim()) void organize()
        }
      }}
      placeholder="O que está na sua cabeça?"
    />
    <div className="capture-meta">
      <span className="capture-counter" aria-label={`${text.length} de 4000 caracteres`}>{text.length}/4000</span>
      <button type="button" className="organize-button" onClick={() => void organize()} disabled={loading || !text.trim()} aria-busy={loading}>
        {loading
          ? <span role="status"><SpinnerIcon tone="icon-tone-violet" /> Organizando...</span>
          : <IconText icon={Sparkles}> Organizar com IA</IconText>}
      </button>
      {loading && <button type="button" className="capture-cancel-organize" onClick={cancelOrganize}>Cancelar</button>}
    </div>
    {error && <p className="error" role="alert">{error} {canRetryOrganize && <button type="button" className="capture-retry-button" onClick={() => void organize()} disabled={loading}>Tentar novamente</button>}</p>}
    {savedMessage && <p className="capture-success" role="status" aria-live="polite">{savedMessage}</p>}
    {hasPreview && <div className="capture-preview">
      <div className="capture-preview-heading">
        <h2>Prévia — nada foi salvo</h2>
        {previewIsStale && <span className="capture-preview-stale" role="status">Prévia desatualizada</span>}
        {previewIsStale && <button type="button" className="capture-reorganize-button" onClick={() => void organize()} disabled={loading || saving}>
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
        <input aria-label="Projeto da sugestão de tópico" value={directory.project_name} disabled={saving} onChange={(event) => updateDirectoryPreview(index, { project_name: event.target.value })} />
        <span aria-hidden="true">›</span>
        <input aria-label="Nome do tópico sugerido" value={directory.name} disabled={saving} onChange={(event) => updateDirectoryPreview(index, { name: event.target.value })} />
        {directory.error && <p className="capture-preview-error" role="alert">{directory.error}</p>}
        <button type="button" className="capture-preview-remove" aria-label={`Remover sugestão de tópico ${directory.name}`} title="Remover sugestão" onClick={() => removeDirectoryPreview(index)} disabled={saving}>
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
              onChange={(event) => updateTimeBlockPreview(block.id, { title: event.target.value })}
            />
            <input
              type="date"
              aria-label="Data do bloco de tempo"
              value={block.block_date}
              disabled={saving}
              onChange={(event) => updateTimeBlockPreview(block.id, { block_date: event.target.value, invalid_time: '' })}
            />
            <input
              type="time"
              aria-label="Início do bloco de tempo"
              value={block.start_time}
              disabled={saving}
              onChange={(event) => updateTimeBlockPreview(block.id, { start_time: event.target.value, invalid_time: '' })}
            />
            <span className="capture-preview-time-sep" aria-hidden="true">–</span>
            <input
              type="time"
              aria-label="Fim do bloco de tempo"
              value={block.end_time}
              disabled={saving}
              onChange={(event) => updateTimeBlockPreview(block.id, { end_time: event.target.value, invalid_time: '' })}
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
          onClick={() => removeTimeBlockPreview(block.id)}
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
        <button type="button" className="capture-save-button" onClick={() => void confirm()} disabled={saving || !hasPreview}>
          {saving ? <><SpinnerIcon tone="icon-tone-violet" /> Salvando...</> : saveLabel}
        </button>
      </div>
    })()}
  </section>
}
