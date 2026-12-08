import { Fragment } from 'react'
import { Bell, Check, Clock3, Folder, Trash2 } from 'lucide-react'

const KIND_ICONS = {
  project: Folder,
  task: Check,
  reminder: Bell,
  time_block: Clock3,
  directory: Folder,
}

export function CapturePreviewRow({
  kind = 'task',
  title,
  details = [],
  warning = '',
  error = '',
  expanded = false,
  disabled = false,
  style,
  rowRef,
  triggerRef,
  onToggle,
  onRemove,
  removeLabel,
  children,
}) {
  const Icon = KIND_ICONS[kind] || Check
  const displayTitle = title || 'Sem título'

  return (
    <article
      ref={rowRef}
      className={`capture-preview-row${expanded ? ' is-expanded' : ''} stagger-item`}
      style={style}
    >
      <div className="capture-preview-row-head">
        <button
          ref={triggerRef}
          type="button"
          className="capture-preview-edit"
          onClick={onToggle}
          aria-expanded={expanded}
          aria-label={`Editar item: ${displayTitle}`}
          disabled={disabled}
        >
          <span className="capture-preview-title-group">
            <Icon className="ui-icon capture-preview-type-icon" aria-hidden="true" />
            <span className="capture-preview-title">{displayTitle}</span>
          </span>
          {details.length > 0 && (
            <span className="capture-preview-details">
              {details.map((part, partIndex) => (
                <Fragment key={`${part.text}-${partIndex}`}>
                  {partIndex > 0 && <span className="capture-preview-sep" aria-hidden="true"> · </span>}
                  <span className={`capture-preview-detail-part${part.tone && part.tone !== 'muted' ? ` is-${part.tone}` : ''}`}>
                    {part.text}
                  </span>
                </Fragment>
              ))}
            </span>
          )}
        </button>
        <button
          type="button"
          className="capture-preview-remove"
          aria-label={removeLabel || `Remover ${displayTitle}`}
          title="Remover"
          onClick={onRemove}
          disabled={disabled}
        >
          <Trash2 className="ui-icon" aria-hidden="true" />
        </button>
      </div>
      {warning && !expanded && (
        <p className="capture-preview-date-warning" role="status">{warning}</p>
      )}
      {error && (
        <p className="capture-preview-error" role="alert">{error}</p>
      )}
      {children}
    </article>
  )
}
