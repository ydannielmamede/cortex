import { Fragment } from 'react'
import { Bell, Check, Clock3, Folder, Pencil, Trash2 } from 'lucide-react'
import {
  EISENHOWER_OPTIONS,
  PRIORITIES,
  Q2_PROMOTION_OPTIONS,
  REPEAT_MODE_OPTIONS,
  STATUSES,
} from '../../components/TaskEditor/constants.js'
import { NEW_CATEGORY_ID } from '../../components/TaskEditor/draft.js'
import { getPriorityForQuadrant } from '../board/eisenhower.js'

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
  needsClarification = false,
  clarificationHint = '',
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
  const clarifyTitle = needsClarification
    ? (clarificationHint || 'Edite o título com a próxima ação concreta.')
    : undefined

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
          title={clarifyTitle}
          aria-expanded={expanded}
          aria-label={`${expanded ? 'Recolher' : 'Editar'} item: ${displayTitle}${needsClarification ? ' (precisa definir a próxima ação)' : ''}`}
          disabled={disabled}
        >
          <span className="capture-preview-title-group">
            <Icon className={`ui-icon capture-preview-type-icon is-${kind}`} aria-hidden="true" />
            <span className="capture-preview-title">{displayTitle}</span>
            {needsClarification && (
              <Pencil className="ui-icon capture-preview-clarify-icon" aria-hidden="true" />
            )}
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
      <div className={`capture-preview-expand${expanded ? ' is-open' : ''}`} aria-hidden={!expanded}>
        <div className="capture-preview-expand-inner">
          {expanded && children}
        </div>
      </div>
    </article>
  )
}

export function InlineTaskEditor({
  draft,
  categories = [],
  projects = [],
  disabled = false,
  onChange,
  onClose,
}) {
  const activeProjects = projects.filter((project) => !project.is_archived)
  const selectedProject = activeProjects.find((project) => project.id === Number(draft.projectId))
  const categoryObj = draft.category && typeof draft.category === 'object' ? draft.category : null
  const isNewCategory = categoryObj?.type === 'new'
  const categorySelectValue = isNewCategory
    ? NEW_CATEGORY_ID
    : categoryObj?.id != null
      ? String(categoryObj.id)
      : ''

  const q2PromoteSelectValue = draft.q2PromoteDaysBefore == null || draft.q2PromoteDaysBefore === 1
    ? 'default'
    : String(draft.q2PromoteDaysBefore)

  const repeatMode = draft.recurrence?.mode || 'none'

  function patchDraft(patch) {
    onChange({ ...draft, ...patch })
  }

  function handleQuadrantChange(nextQuadrant) {
    const resolved = nextQuadrant || null
    const mappedPriority = getPriorityForQuadrant(resolved)
    patchDraft({
      eisenhowerQuadrant: resolved,
      ...(mappedPriority ? { priority: mappedPriority } : {}),
      ...(resolved !== 'Q2' ? { q2PromoteDaysBefore: null } : {}),
    })
  }

  function handleCategorySelect(value) {
    if (!value) {
      patchDraft({ category: null })
      return
    }
    if (value === NEW_CATEGORY_ID) {
      patchDraft({
        category: {
          type: 'new',
          name: isNewCategory ? categoryObj.name : '',
          color: isNewCategory ? (categoryObj.color || '#4F46E5') : '#4F46E5',
        },
      })
      return
    }
    const found = categories.find((candidate) => String(candidate.id) === value)
    patchDraft({
      category: found ? { id: found.id, name: found.name, color: found.color } : null,
    })
  }

  function handleProjectSelect(value) {
    if (!value) {
      patchDraft({
        projectId: null,
        projectName: '',
        projectIsNew: false,
        directoryId: null,
        sectionName: '',
        sectionIsNew: false,
      })
      return
    }
    if (value === '__new_project__') {
      patchDraft({
        projectId: null,
        projectIsNew: Boolean(draft.projectName),
        directoryId: null,
      })
      return
    }
    const found = activeProjects.find((candidate) => String(candidate.id) === value)
    patchDraft({
      projectId: found?.id ?? null,
      projectName: found?.title || '',
      projectIsNew: false,
      directoryId: null,
      sectionName: '',
      sectionIsNew: false,
    })
  }

  function handleRepeatModeChange(nextMode) {
    if (!nextMode || nextMode === 'none') {
      patchDraft({ recurrence: null })
      return
    }
    patchDraft({
      recurrence: {
        mode: nextMode,
        interval: draft.recurrence?.interval || '1',
        weekdays: draft.recurrence?.weekdays || [],
        startDate: draft.recurrence?.startDate || draft.dueDate || '',
        endDate: draft.recurrence?.endDate || '',
      },
    })
  }

  if (draft.isProject) {
    return (
      <div className="capture-inline-editor">
        <div className="capture-inline-grid">
          <label className="capture-inline-field is-wide">
            <span>Título do projeto</span>
            <input
              type="text"
              maxLength={200}
              value={draft.title}
              disabled={disabled}
              onChange={(event) => patchDraft({ title: event.target.value })}
            />
          </label>
          <label className="capture-inline-field is-color">
            <span>Cor</span>
            <input
              type="color"
              value={draft.projectColor || '#6366f1'}
              disabled={disabled}
              onChange={(event) => patchDraft({ projectColor: event.target.value })}
            />
          </label>
          <label className="capture-inline-field is-full">
            <span>Descrição</span>
            <textarea
              rows={2}
              value={draft.description || ''}
              disabled={disabled}
              placeholder="Objetivo do projeto (opcional)"
              onChange={(event) => patchDraft({ description: event.target.value })}
            />
          </label>
        </div>
        <div className="capture-inline-actions">
          <button type="button" className="capture-inline-done" onClick={onClose}>Recolher</button>
        </div>
      </div>
    )
  }

  return (
    <div className="capture-inline-editor">
      {draft.invalidDateWarning && (
        <p className="capture-inline-warning" role="status">{draft.invalidDateWarning}</p>
      )}
      <div className="capture-inline-grid">
        <label className={`capture-inline-field is-full${draft.needsClarification ? ' needs-clarification' : ''}`}>
          <span>
            Título
            {draft.needsClarification && (
              <Pencil className="ui-icon capture-preview-clarify-icon" aria-hidden="true" />
            )}
          </span>
          <input
            type="text"
            maxLength={200}
            value={draft.title}
            placeholder={draft.needsClarification ? (draft.clarificationHint || 'Edite o título com a próxima ação concreta.') : undefined}
            disabled={disabled}
            onChange={(event) => patchDraft({
              title: event.target.value,
              ...(draft.needsClarification ? { needsClarification: false, clarificationHint: '' } : {}),
            })}
          />
        </label>

        {draft.isReminder ? (
          <>
            <label className="capture-inline-field">
              <span>Categoria</span>
              <select
                value={categorySelectValue}
                disabled={disabled}
                onChange={(event) => handleCategorySelect(event.target.value)}
              >
                <option value="">Sem categoria</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>{cat.name}</option>
                ))}
                <option value={NEW_CATEGORY_ID}>
                  {isNewCategory && categoryObj.name ? `+ ${categoryObj.name} (nova)` : '+ Nova categoria'}
                </option>
              </select>
            </label>
            {isNewCategory && (
              <label className="capture-inline-field">
                <span>Nome da nova categoria</span>
                <div className="capture-inline-new-cat">
                  <input
                    type="text"
                    maxLength={100}
                    placeholder="Ex.: Saúde"
                    value={categoryObj.name || ''}
                    disabled={disabled}
                    onChange={(event) => patchDraft({
                      category: { ...categoryObj, name: event.target.value },
                    })}
                  />
                  <input
                    type="color"
                    aria-label="Cor da nova categoria"
                    value={categoryObj.color || '#4F46E5'}
                    disabled={disabled}
                    onChange={(event) => patchDraft({
                      category: { ...categoryObj, color: event.target.value },
                    })}
                  />
                </div>
              </label>
            )}
          </>
        ) : (
          <>
            <label className="capture-inline-field">
              <span>Projeto</span>
              <select
                value={selectedProject ? String(selectedProject.id) : draft.projectName ? '__new_project__' : ''}
                disabled={disabled}
                onChange={(event) => handleProjectSelect(event.target.value)}
              >
                <option value="">Selecionar projeto</option>
                {draft.projectName && !selectedProject && (
                  <option value="__new_project__">+ {draft.projectName} (novo)</option>
                )}
                {activeProjects.map((project) => (
                  <option key={project.id} value={project.id}>{project.title}</option>
                ))}
              </select>
            </label>
            <label className="capture-inline-field">
              <span>Seção</span>
              <input
                type="text"
                maxLength={100}
                placeholder="Opcional"
                value={draft.sectionName || ''}
                disabled={disabled}
                onChange={(event) => {
                  const nextName = event.target.value
                  const matchedDir = selectedProject?.directories?.find(
                    (dir) => dir.name.toLocaleLowerCase('pt-BR') === nextName.trim().toLocaleLowerCase('pt-BR'),
                  )
                  patchDraft({
                    sectionName: nextName,
                    directoryId: matchedDir?.id ?? null,
                    sectionIsNew: Boolean(nextName.trim() && !matchedDir),
                  })
                }}
              />
            </label>
          </>
        )}

        <label className="capture-inline-field">
          <span>Prioridade</span>
          <select
            value={draft.priority || 'média'}
            disabled={disabled}
            onChange={(event) => patchDraft({ priority: event.target.value })}
          >
            {PRIORITIES.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </label>

        <label className="capture-inline-field">
          <span>Quadrante</span>
          <select
            value={draft.eisenhowerQuadrant || ''}
            disabled={disabled}
            onChange={(event) => handleQuadrantChange(event.target.value)}
          >
            {EISENHOWER_OPTIONS.map((option) => (
              <option key={option.value || 'inbox'} value={option.value}>{option.label}</option>
            ))}
          </select>
        </label>

        {draft.eisenhowerQuadrant === 'Q2' && (
          <label className="capture-inline-field">
            <span>Subir para Q1</span>
            <select
              value={q2PromoteSelectValue}
              disabled={disabled}
              onChange={(event) => patchDraft({
                q2PromoteDaysBefore: event.target.value === 'default' ? null : Number(event.target.value),
              })}
            >
              {Q2_PROMOTION_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </label>
        )}

        <label className="capture-inline-field">
          <span>Status</span>
          <select
            value={draft.status || 'A fazer'}
            disabled={disabled}
            onChange={(event) => patchDraft({ status: event.target.value })}
          >
            {STATUSES.map((statusOption) => (
              <option key={statusOption} value={statusOption}>{statusOption}</option>
            ))}
          </select>
        </label>

        <label className="capture-inline-field">
          <span>Data</span>
          <input
            type="date"
            value={draft.dueDate || ''}
            disabled={disabled}
            onChange={(event) => patchDraft({
              dueDate: event.target.value,
              invalidDateExpression: '',
              invalidDateWarning: '',
            })}
          />
        </label>

        <label className="capture-inline-field">
          <span>Hora</span>
          <input
            type="time"
            value={draft.dueTime || ''}
            disabled={disabled}
            onChange={(event) => patchDraft({ dueTime: event.target.value })}
          />
        </label>

        {draft.isReminder ? (
          <label className="capture-inline-field">
            <span>Repetição</span>
            <select
              value={repeatMode}
              disabled={disabled}
              onChange={(event) => handleRepeatModeChange(event.target.value)}
            >
              {REPEAT_MODE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </label>
        ) : (
          <label className="capture-inline-field">
            <span>Estimativa (min)</span>
            <input
              type="number"
              min={0}
              max={10080}
              value={draft.estimatedMinutes || ''}
              placeholder="0"
              disabled={disabled}
              onChange={(event) => patchDraft({
                estimatedMinutes: Math.max(0, Number(event.target.value || 0)),
              })}
            />
          </label>
        )}

        <label className="capture-inline-field is-full">
          <span>Descrição</span>
          <textarea
            rows={2}
            value={draft.description || ''}
            disabled={disabled}
            placeholder="Detalhes adicionais (opcional)"
            onChange={(event) => patchDraft({ description: event.target.value })}
          />
        </label>
      </div>
      <div className="capture-inline-actions">
        <button type="button" className="capture-inline-done" onClick={onClose}>Recolher</button>
      </div>
    </div>
  )
}

export function InlineTimeBlockEditor({ block, disabled = false, onChange, onClose }) {
  return (
    <div className="capture-inline-editor">
      {block.invalid_time && (
        <p className="capture-inline-warning" role="status">
          Horário inválido ({block.invalid_time}); ajuste antes de salvar.
        </p>
      )}
      <div className="capture-inline-grid">
        <label className="capture-inline-field is-full">
          <span>Título do bloco</span>
          <input
            type="text"
            maxLength={200}
            placeholder={block.task_title || 'Ex.: Foco profundo'}
            value={block.title}
            disabled={disabled}
            onChange={(event) => onChange({ title: event.target.value })}
          />
        </label>
        {block.task_title && (
          <div className="capture-inline-linked">
            <span>Tarefa vinculada: <strong>{block.task_title}</strong></span>
            <button
              type="button"
              className="capture-inline-unlink"
              disabled={disabled}
              onClick={() => onChange({
                title: block.title || block.task_title,
                task_title: '',
                task_id: null,
              })}
            >
              Desvincular
            </button>
          </div>
        )}
        <label className="capture-inline-field">
          <span>Data</span>
          <input
            type="date"
            value={block.block_date}
            disabled={disabled}
            onChange={(event) => onChange({ block_date: event.target.value, invalid_time: '' })}
          />
        </label>
        <label className="capture-inline-field">
          <span>Início</span>
          <input
            type="time"
            value={block.start_time}
            disabled={disabled}
            onChange={(event) => onChange({ start_time: event.target.value, invalid_time: '' })}
          />
        </label>
        <label className="capture-inline-field">
          <span>Fim</span>
          <input
            type="time"
            value={block.end_time}
            disabled={disabled}
            onChange={(event) => onChange({ end_time: event.target.value, invalid_time: '' })}
          />
        </label>
        <label className="capture-inline-field is-full">
          <span>Notas</span>
          <textarea
            rows={2}
            maxLength={2000}
            placeholder="Objetivo desta sessão (opcional)"
            value={block.notes}
            disabled={disabled}
            onChange={(event) => onChange({ notes: event.target.value })}
          />
        </label>
      </div>
      <div className="capture-inline-actions">
        <button type="button" className="capture-inline-done" onClick={onClose}>Recolher</button>
      </div>
    </div>
  )
}

export function InlineDirectoryEditor({ directory, disabled = false, onChange, onClose }) {
  return (
    <div className="capture-inline-editor">
      <div className="capture-inline-grid">
        <label className="capture-inline-field">
          <span>Projeto</span>
          <input
            type="text"
            maxLength={200}
            value={directory.project_name}
            disabled={disabled}
            onChange={(event) => onChange({ project_name: event.target.value })}
          />
        </label>
        <label className="capture-inline-field">
          <span>Nome do tópico</span>
          <input
            type="text"
            maxLength={100}
            value={directory.name}
            disabled={disabled}
            onChange={(event) => onChange({ name: event.target.value })}
          />
        </label>
      </div>
      <div className="capture-inline-actions">
        <button type="button" className="capture-inline-done" onClick={onClose}>Recolher</button>
      </div>
    </div>
  )
}
