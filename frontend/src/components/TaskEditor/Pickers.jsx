import { useEffect, useId, useRef, useState } from 'react'
import { ChevronDown, Inbox, Sparkles } from 'lucide-react'
import { usePresence } from '../../motion.js'
import { EISENHOWER_OPTIONS, STATUSES } from './constants.js'

export function SuggestedMarker({ suggested }) {
  return suggested
    ? <span className="project-task-ai-suggestion" role="img" title="Sugerido pela IA" aria-label="Sugerido pela IA">
      <Sparkles className="ui-icon" aria-hidden="true" />
    </span>
    : null
}

export function TaskStatusPicker({ value, onChange, suggestedFields, onEdit }) {
  const optionRefs = useRef([])

  function handleKeyDown(event, index) {
    let nextIndex = index
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') nextIndex = (index + 1) % STATUSES.length
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') nextIndex = (index - 1 + STATUSES.length) % STATUSES.length
    else if (event.key === 'Home') nextIndex = 0
    else if (event.key === 'End') nextIndex = STATUSES.length - 1
    else return
    event.preventDefault()
    onEdit('status')
    onChange(STATUSES[nextIndex])
    optionRefs.current[nextIndex]?.focus()
  }

  return <div className="project-task-editor-control">
    <span className="project-task-editor-label">Status<SuggestedMarker suggested={suggestedFields.has('status')} /></span>
    <div className="task-status-segmented" role="radiogroup" aria-label="Status">
      {STATUSES.map((status, index) => <button
        key={status}
        ref={(element) => { optionRefs.current[index] = element }}
        type="button"
        role="radio"
        aria-checked={value === status}
        tabIndex={value === status ? 0 : -1}
        className={value === status ? 'active' : ''}
        onClick={() => {
          onEdit('status')
          onChange(status)
        }}
        onKeyDown={(event) => handleKeyDown(event, index)}
      >{status}</button>)}
    </div>
  </div>
}

export function ChoiceChips({ label, value, options, onChange, allowEmpty = false, className = '', suggestedFields, suggestedField, onEdit }) {
  const optionRefs = useRef([])

  function handleKeyDown(event, index) {
    let nextIndex = index
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') nextIndex = (index + 1) % options.length
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') nextIndex = (index - 1 + options.length) % options.length
    else if (event.key === 'Home') nextIndex = 0
    else if (event.key === 'End') nextIndex = options.length - 1
    else return
    event.preventDefault()
    onEdit?.(suggestedField)
    onChange(options[nextIndex].value)
    optionRefs.current[nextIndex]?.focus()
  }

  return <div className={`project-task-editor-control ${className}`}>
    <span className="project-task-editor-label">{label}<SuggestedMarker suggested={suggestedFields?.has(suggestedField)} /></span>
    <div className="project-choice-chips" role="radiogroup" aria-label={label}>
      {options.map((option, index) => {
        const selected = value === option.value
        return <button
          key={option.value}
          ref={(element) => { optionRefs.current[index] = element }}
          type="button"
          role="radio"
          aria-checked={selected}
          tabIndex={selected || (!value && index === 0) ? 0 : -1}
          className={selected ? 'active' : ''}
          onClick={() => {
            onEdit?.(suggestedField)
            onChange(allowEmpty && selected ? '' : option.value)
          }}
          onKeyDown={(event) => handleKeyDown(event, index)}
        >
          {option.color && <span className="project-choice-dot" style={{ '--choice-color': option.color }} aria-hidden="true" />}
          {option.label}
        </button>
      })}
    </div>
  </div>
}

export function EisenhowerPicker({ value, onChange, suggestedFields, onEdit }) {
  const optionRefs = useRef([])

  function handleKeyDown(event, index) {
    let nextIndex = index
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') nextIndex = (index + 1) % EISENHOWER_OPTIONS.length
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') nextIndex = (index - 1 + EISENHOWER_OPTIONS.length) % EISENHOWER_OPTIONS.length
    else if (event.key === 'Home') nextIndex = 0
    else if (event.key === 'End') nextIndex = EISENHOWER_OPTIONS.length - 1
    else return
    event.preventDefault()
    onEdit?.('eisenhowerQuadrant')
    onChange(EISENHOWER_OPTIONS[nextIndex].value)
    optionRefs.current[nextIndex]?.focus()
  }

  return <div className="project-task-editor-control">
    <span className="project-task-editor-label">
      Matriz de Eisenhower<SuggestedMarker suggested={suggestedFields?.has('eisenhowerQuadrant')} />
    </span>
    <div className="eisenhower-picker-grid" role="radiogroup" aria-label="Matriz de Eisenhower">
      {EISENHOWER_OPTIONS.map((option, index) => {
        const selected = value === option.value
        const isInbox = option.value === ''
        return <button
          key={option.code}
          ref={(element) => { optionRefs.current[index] = element }}
          type="button"
          role="radio"
          aria-checked={selected}
          tabIndex={selected || (!value && index === 0) ? 0 : -1}
          className={`eisenhower-picker-option tone-${option.tone}${isInbox ? ' is-inbox' : ''}${selected ? ' active' : ''}`}
          onClick={() => {
            onEdit?.('eisenhowerQuadrant')
            onChange(option.value)
          }}
          onKeyDown={(event) => handleKeyDown(event, index)}
        >
          <span className="eisenhower-picker-top">
            {isInbox
              ? <span className="eisenhower-code-badge tone-inbox"><Inbox className="ui-icon" aria-hidden="true" /></span>
              : <span className={`eisenhower-code-badge tone-${option.tone}`}>{option.code}</span>}
            <strong>{option.shortTitle}</strong>
          </span>
          <small>{option.subtitle}</small>
        </button>
      })}
    </div>
  </div>
}

export function ChoicePicker({ label, options, value, onChange, suggestedFields, suggestedField, onEdit }) {
  const labelId = useId()
  const valueId = useId()
  const pickerRef = useRef(null)
  const triggerRef = useRef(null)
  const optionRefs = useRef([])
  const [open, setOpen] = useState(false)
  const { mounted: menuMounted, phase: menuPhase, willChangeStyle: menuWillChange } = usePresence(open)
  const selectedIndex = options.findIndex((option) => String(option.id) === value)
  const activeIndex = selectedIndex < 0 ? 0 : selectedIndex
  const selectedOption = options[activeIndex]

  useEffect(() => {
    if (!open) return undefined
    function closePicker(event) {
      if (event.type === 'keydown' && event.key === 'Escape') {
        event.stopPropagation()
        setOpen(false)
        triggerRef.current?.focus()
      } else if (event.type === 'pointerdown' && !pickerRef.current?.contains(event.target)) {
        setOpen(false)
      }
    }
    document.addEventListener('pointerdown', closePicker)
    document.addEventListener('keydown', closePicker)
    return () => {
      document.removeEventListener('pointerdown', closePicker)
      document.removeEventListener('keydown', closePicker)
    }
  }, [open])

  function openPicker() {
    setOpen(true)
    requestAnimationFrame(() => optionRefs.current[activeIndex]?.focus())
  }

  function moveFocus(event, index) {
    let nextIndex = index
    if (event.key === 'ArrowDown') nextIndex = (index + 1) % options.length
    else if (event.key === 'ArrowUp') nextIndex = (index - 1 + options.length) % options.length
    else if (event.key === 'Home') nextIndex = 0
    else if (event.key === 'End') nextIndex = options.length - 1
    else return
    event.preventDefault()
    optionRefs.current[nextIndex]?.focus()
  }

  function selectOption(option) {
    onEdit?.(suggestedField)
    onChange(String(option.id))
    setOpen(false)
    triggerRef.current?.focus()
  }

  return <div
    className="project-task-editor-control section-picker"
    ref={pickerRef}
    onBlur={(event) => {
      if (!pickerRef.current?.contains(event.relatedTarget)) setOpen(false)
    }}
  >
    <span className="project-task-editor-label" id={labelId}>{label}<SuggestedMarker suggested={suggestedFields?.has(suggestedField)} /></span>
    <button
      ref={triggerRef}
      type="button"
      className="section-picker-trigger"
      aria-labelledby={`${labelId} ${valueId}`}
      aria-haspopup="listbox"
      aria-expanded={open}
      onClick={() => open ? setOpen(false) : openPicker()}
      onKeyDown={(event) => {
        if (event.key === 'ArrowDown' && !open) {
          event.preventDefault()
          openPicker()
        }
      }}
    >
      <span id={valueId} className="project-picker-value">
        {selectedOption?.color && <span className="project-choice-dot" style={{ '--choice-color': selectedOption.color }} aria-hidden="true" />}
        {selectedOption?.name}
      </span>
      <ChevronDown className="ui-icon" aria-hidden="true" />
    </button>
    {menuMounted && <div
      className={`section-picker-options is-${menuPhase}`}
      style={menuWillChange}
      role="listbox"
      aria-labelledby={labelId}
    >
      {options.map((option, index) => <button
        key={option.id || 'none'}
        ref={(element) => { optionRefs.current[index] = element }}
        type="button"
        role="option"
        aria-selected={value === String(option.id)}
        onClick={() => selectOption(option)}
        onKeyDown={(event) => moveFocus(event, index)}
      >
        {option.color && <span className="project-choice-dot" style={{ '--choice-color': option.color }} aria-hidden="true" />}
        {option.name}
      </button>)}
    </div>}
  </div>
}

export function SectionPicker({ directories, value, onChange, suggestedFields, onEdit }) {
  return <ChoicePicker
    label="Tópico"
    options={[{ id: '', name: 'Sem tópico' }, ...directories]}
    value={value}
    onChange={onChange}
    suggestedFields={suggestedFields}
    suggestedField="section"
    onEdit={onEdit}
  />
}
