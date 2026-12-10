import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Plug, Sparkles } from 'lucide-react'
import { useTaskEditor } from '../../components/TaskEditor/TaskEditorProvider.jsx'
import { IconText } from '../../components/ui/IconText.jsx'
import { SpinnerIcon } from '../../components/ui/SpinnerIcon.jsx'
import { getStaggerStyle, usePresence } from '../../motion.js'
import { api } from '../../services/api.js'
import { getShortProviderLabel, IntegrationsModal } from '../integrations/IntegrationsModal.jsx'
import { ProviderBrandBadge } from '../integrations/ProviderIcons.jsx'
import {
  CapturePreviewRow,
  InlineDirectoryEditor,
  InlineTaskEditor,
  InlineTimeBlockEditor,
} from './CapturePreviewRow.jsx'
import {
  buildTaskPreviewDetails,
  CAPTURE_CHAR_LIMIT,
  computeFirstNewCategoryIds,
  formatSaveBarSummary,
  formatTimeBlockDetail,
  shouldShowCharCounter,
} from './capturePreviewHelpers.js'

function getShortcutLabel() {
  if (typeof navigator === 'undefined') return 'Ctrl+Enter'
  const platform = navigator.platform || navigator.userAgent || ''
  return /Mac|iPod|iPhone|iPad/i.test(platform) ? '⌘+Enter' : 'Ctrl+Enter'
}

export function Capture({ categories, projects, capture, inputRef, onPreviewVisibilityChange, onOpenDataCleanup }) {
  const { openNewTask } = useTaskEditor()
  const [expandedKey, setExpandedKey] = useState(null)
  const [integrationsOpen, setIntegrationsOpen] = useState(false)
  const [integrationsSummary, setIntegrationsSummary] = useState(null)
  const expandedRowRef = useRef(null)
  const expandedTriggerRef = useRef(null)
  const textareaRef = useRef(null)
  const shortcutLabel = getShortcutLabel()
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

  useEffect(() => {
    let active = true
    api('/api/v1/integrations')
      .then((overview) => {
        if (active) setIntegrationsSummary(overview)
      })
      .catch(() => {})
    return () => { active = false }
  }, [])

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

  const attachTextarea = useCallback((element) => {
    textareaRef.current = element
    if (typeof inputRef === 'function') {
      inputRef(element)
    } else if (inputRef && typeof inputRef === 'object') {
      inputRef.current = element
    }
  }, [inputRef])

  useLayoutEffect(() => {
    const el = textareaRef.current
    if (!el) return
    el.style.height = 'auto'
    const computed = window.getComputedStyle(el)
    const lineHeight = Number.parseFloat(computed.lineHeight) || 22
    const paddingY = (Number.parseFloat(computed.paddingTop) || 0) + (Number.parseFloat(computed.paddingBottom) || 0)
    const borderY = (Number.parseFloat(computed.borderTopWidth) || 0) + (Number.parseFloat(computed.borderBottomWidth) || 0)
    const minHeight = Math.ceil(lineHeight * 3 + paddingY + borderY)
    const maxHeight = Math.ceil(lineHeight * 8 + paddingY + borderY)
    const contentHeight = el.scrollHeight + borderY
    const nextHeight = Math.min(Math.max(contentHeight, minHeight), maxHeight)
    el.style.height = `${nextHeight}px`
    el.style.overflowY = contentHeight > maxHeight ? 'auto' : 'hidden'
  }, [text])

  function toggleRow(key) {
    setExpandedKey((current) => (current === key ? null : key))
  }

  const showCounter = shouldShowCharCounter(text.length, CAPTURE_CHAR_LIMIT)

  return <section className={`capture${hasContent ? ' has-content' : ''}`}>
    <h2 className="capture-title">Despejo rápido</h2>
    <textarea
      ref={attachTextarea}
      className="capture-input"
      rows={3}
      maxLength={CAPTURE_CHAR_LIMIT}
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
      {showCounter && (
        <span className="capture-counter" aria-label={`${text.length} de ${CAPTURE_CHAR_LIMIT} caracteres`}>
          {text.length}/{CAPTURE_CHAR_LIMIT}
        </span>
      )}
      <span className="capture-shortcut-hint" aria-hidden="true">{shortcutLabel}</span>
      <button
        type="button"
        className={`capture-connect-button${integrationsSummary?.ai?.active_provider ? ' is-connected' : ''}`}
        onClick={() => setIntegrationsOpen(true)}
        aria-label="Conectar provedores de IA e Bot do Telegram"
        title="Conectar provedores de IA e Bot do Telegram"
      >
        {integrationsSummary?.ai?.active_provider
          ? <ProviderBrandBadge provider={integrationsSummary.ai.active_provider} size="sm" />
          : <Plug className="ui-icon" aria-hidden="true" />}
        <span>{getShortProviderLabel(integrationsSummary?.ai?.active_provider)}</span>
        {integrationsSummary?.ai?.active_provider && <span className="capture-connect-dot" aria-hidden="true" />}
      </button>
      <button type="button" className="organize-button" onClick={() => void organize()} disabled={loading || !text.trim()} aria-busy={loading}>
        {loading
          ? <span role="status"><SpinnerIcon tone="icon-tone-violet" /> Organizando...</span>
          : <IconText icon={Sparkles}> Organizar com IA</IconText>}
      </button>
      {loading && <button type="button" className="capture-cancel-organize" onClick={cancelOrganize}>Cancelar</button>}
    </div>
    <IntegrationsModal
      open={integrationsOpen}
      onClose={() => setIntegrationsOpen(false)}
      initialData={integrationsSummary}
      onUpdated={setIntegrationsSummary}
      onOpenDataCleanup={onOpenDataCleanup}
    />
    {error && <p className="error" role="alert">{error} {canRetryOrganize && <button type="button" className="capture-retry-button" onClick={() => void organize()} disabled={loading}>Tentar novamente</button>}</p>}
    {savedMessage && <p className="capture-success" role="status" aria-live="polite">{savedMessage}</p>}
    {hasPreview && <div className="capture-preview">
      <div className="capture-preview-heading">
        <h2 className="capture-section-label">
          <span>Prévia</span>
          <span className="capture-preview-subtitle" aria-hidden="true"> · </span>
          <span className="capture-preview-subtitle">nada foi salvo ainda</span>
        </h2>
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
              needsClarification={draft.needsClarification}
              clarificationHint={draft.clarificationHint}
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
    {saveBarMounted && typeof document !== 'undefined' && (() => {
      const { buttonLabel, summaryText } = formatSaveBarSummary({
        preview,
        directoryPreview,
        timeBlockPreview,
      })
      return createPortal(
        <div className={`capture-save-bar is-${saveBarPhase}`} style={saveBarWillChange}>
          <div className="capture-save-bar-inner">
            <div className="capture-save-bar-actions">
              <button
                type="button"
                className="capture-discard-button"
                onClick={() => {
                  setExpandedKey(null)
                  discardPreview()
                }}
                disabled={saving}
              >
                Descartar
              </button>
              <button
                type="button"
                className="capture-save-button"
                onClick={() => void confirm()}
                title={summaryText || buttonLabel}
                disabled={saving || !hasPreview}
              >
                {saving ? <><SpinnerIcon tone="icon-tone-violet" /> Salvando...</> : buttonLabel}
              </button>
            </div>
            {summaryText && <p className="capture-save-bar-summary">{summaryText}</p>}
          </div>
        </div>,
        document.body,
      )
    })()}
  </section>
}
