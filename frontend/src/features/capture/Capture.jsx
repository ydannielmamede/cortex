import { useEffect } from 'react'
import { Sparkles } from 'lucide-react'
import { useTaskEditor } from '../../components/TaskEditor/TaskEditorProvider.jsx'
import { IconText } from '../../components/ui/IconText.jsx'
import { SpinnerIcon } from '../../components/ui/SpinnerIcon.jsx'
import { getStaggerStyle, usePresence } from '../../motion.js'
import { CapturePreviewRow } from './CapturePreviewRow.jsx'
import {
  buildTaskPreviewDetails,
  computeFirstNewCategoryIds,
  formatTimeBlockDetail,
} from './capturePreviewHelpers.js'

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
    removeDirectoryPreview,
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
      {(() => {
        const firstNewCategoryIds = computeFirstNewCategoryIds(preview)
        return <>
          {preview.map((item, index) => {
            const { draft } = item
            const kind = draft.isProject ? 'project' : draft.isReminder ? 'reminder' : 'task'
            const details = buildTaskPreviewDetails(draft, {
              projects,
              categories,
              isFirstNewCategory: firstNewCategoryIds.has(item.id),
            })
            return <CapturePreviewRow
              key={item.id}
              kind={kind}
              title={draft.title}
              details={details}
              warning={draft.invalidDateWarning}
              error={item.error}
              disabled={saving}
              style={getStaggerStyle(index)}
              onToggle={() => openPreviewTask(item)}
              onRemove={() => removePreviewTask(item.id)}
              removeLabel={`Remover ${draft.title || 'sugestão'}`}
            />
          })}
          {directoryPreview.map((directory, index) => <CapturePreviewRow
            key={`directory-${index}`}
            kind="directory"
            title={directory.name}
            details={[
              ...(directory.project_name ? [{ text: directory.project_name, tone: 'muted' }] : []),
              { text: '+ novo tópico', tone: 'accent' },
            ]}
            error={directory.error}
            disabled={saving}
            style={getStaggerStyle(preview.length + index)}
            onToggle={() => {}}
            onRemove={() => removeDirectoryPreview(index)}
            removeLabel={`Remover sugestão de tópico ${directory.name}`}
          />)}
          {timeBlockPreview.map((block, index) => {
            const displayTitle = block.title || block.task_title || 'Bloco de tempo'
            const detailText = formatTimeBlockDetail(block.block_date, block.start_time, block.end_time)
            const details = []
            if (block.task_title && block.title && block.title.toLocaleLowerCase('pt-BR') !== block.task_title.toLocaleLowerCase('pt-BR')) {
              details.push({ text: block.task_title, tone: 'muted' })
            }
            if (detailText) {
              details.push({ text: detailText, tone: 'muted' })
            }
            return <CapturePreviewRow
              key={block.id}
              kind="time_block"
              title={displayTitle}
              details={details}
              warning={block.invalid_time ? `Horário inválido (${block.invalid_time}); ajuste antes de salvar.` : ''}
              error={block.error}
              disabled={saving}
              style={getStaggerStyle(preview.length + directoryPreview.length + index)}
              onToggle={() => {}}
              onRemove={() => removeTimeBlockPreview(block.id)}
              removeLabel={`Remover bloco ${displayTitle}`}
            />
          })}
        </>
      })()}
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
