import { useCallback, useEffect, useRef, useState } from 'react'
import { Sparkles } from 'lucide-react'
import { useTaskEditor } from '../../components/TaskEditor/TaskEditorProvider.jsx'
import { IconText } from '../../components/ui/IconText.jsx'
import { SpinnerIcon } from '../../components/ui/SpinnerIcon.jsx'
import { getStaggerStyle, usePresence } from '../../motion.js'
import {
  CapturePreviewRow,
  InlineDirectoryEditor,
  InlineTaskEditor,
  InlineTimeBlockEditor,
} from './CapturePreviewRow.jsx'
import {
  buildTaskPreviewDetails,
  computeFirstNewCategoryIds,
  formatTimeBlockDetail,
} from './capturePreviewHelpers.js'

export function Capture({ categories, projects, capture, inputRef, onPreviewVisibilityChange }) {
  const { openNewTask } = useTaskEditor()
  const [expandedKey, setExpandedKey] = useState(null)
  const expandedRowRef = useRef(null)
  const expandedTriggerRef = useRef(null)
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

  const collapseExpandedRow = useCallback((restoreFocus = false) => {
    const trigger = expandedTriggerRef.current
    setExpandedKey(null)
    if (restoreFocus && trigger?.isConnected) {
      requestAnimationFrame(() => trigger.focus())
    }
  }, [])

  useEffect(() => {
    if (!expandedKey) return undefined

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        event.preventDefault()
        collapseExpandedRow(true)
      }
    }

    function handlePointerDown(event) {
      if (expandedRowRef.current?.contains(event.target)) return
      if (event.target instanceof Element && event.target.closest('.capture-preview-edit')) return
      setExpandedKey(null)
    }

    document.addEventListener('keydown', handleKeyDown)
    document.addEventListener('pointerdown', handlePointerDown)
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      document.removeEventListener('pointerdown', handlePointerDown)
    }
  }, [collapseExpandedRow, expandedKey])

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

  function toggleRow(key) {
    setExpandedKey((current) => (current === key ? null : key))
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
            const rowKey = `task:${item.id}`
            const isExpanded = expandedKey === rowKey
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
              expanded={isExpanded}
              disabled={saving}
              style={getStaggerStyle(index)}
              rowRef={isExpanded ? expandedRowRef : undefined}
              triggerRef={isExpanded ? expandedTriggerRef : undefined}
              onToggle={() => toggleRow(rowKey)}
              onRemove={() => {
                if (isExpanded) setExpandedKey(null)
                removePreviewTask(item.id)
              }}
              removeLabel={`Remover ${draft.title || 'sugestão'}`}
            >
              <InlineTaskEditor
                draft={draft}
                categories={categories}
                projects={projects}
                disabled={saving}
                onChange={(nextDraft) => updatePreview(item.id, nextDraft)}
                onClose={() => collapseExpandedRow(true)}
              />
            </CapturePreviewRow>
          })}
          {directoryPreview.map((directory, index) => {
            const rowKey = `dir:${index}`
            const isExpanded = expandedKey === rowKey
            return <CapturePreviewRow
              key={`directory-${index}`}
              kind="directory"
              title={directory.name}
              details={[
                ...(directory.project_name ? [{ text: directory.project_name, tone: 'muted' }] : []),
                { text: '+ novo tópico', tone: 'accent' },
              ]}
              error={directory.error}
              expanded={isExpanded}
              disabled={saving}
              style={getStaggerStyle(preview.length + index)}
              rowRef={isExpanded ? expandedRowRef : undefined}
              triggerRef={isExpanded ? expandedTriggerRef : undefined}
              onToggle={() => toggleRow(rowKey)}
              onRemove={() => {
                if (isExpanded) setExpandedKey(null)
                removeDirectoryPreview(index)
              }}
              removeLabel={`Remover sugestão de tópico ${directory.name}`}
            >
              <InlineDirectoryEditor
                directory={directory}
                disabled={saving}
                onChange={(patch) => updateDirectoryPreview(index, patch)}
                onClose={() => collapseExpandedRow(true)}
              />
            </CapturePreviewRow>
          })}
          {timeBlockPreview.map((block, index) => {
            const rowKey = `block:${block.id}`
            const isExpanded = expandedKey === rowKey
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
              expanded={isExpanded}
              disabled={saving}
              style={getStaggerStyle(preview.length + directoryPreview.length + index)}
              rowRef={isExpanded ? expandedRowRef : undefined}
              triggerRef={isExpanded ? expandedTriggerRef : undefined}
              onToggle={() => toggleRow(rowKey)}
              onRemove={() => {
                if (isExpanded) setExpandedKey(null)
                removeTimeBlockPreview(block.id)
              }}
              removeLabel={`Remover bloco ${displayTitle}`}
            >
              <InlineTimeBlockEditor
                block={block}
                disabled={saving}
                onChange={(patch) => updateTimeBlockPreview(block.id, patch)}
                onClose={() => collapseExpandedRow(true)}
              />
            </CapturePreviewRow>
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
