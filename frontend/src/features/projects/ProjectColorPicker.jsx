import { Check, Folder, Plus } from 'lucide-react'

export const PROJECT_COLOR_PRESETS = [
  '#6366f1',
  '#0284c7',
  '#0d9488',
  '#16a34a',
  '#ca8a04',
  '#ea580c',
  '#dc2626',
  '#9333ea',
]

export function ProjectColorPicker({ value, onChange, disabled = false }) {
  const normalizedValue = (value || '#6366f1').toLowerCase()
  const isCustomColor = !PROJECT_COLOR_PRESETS.includes(normalizedValue)
  return <div className="project-color-picker">
    <div className="project-color-picker-header">
      <span className="project-color-picker-label">Cor do projeto</span>
      <span className="project-color-hex">{normalizedValue.toUpperCase()}</span>
    </div>
    <div className="project-color-swatches" role="group" aria-label="Cores sugeridas para o projeto">
      {PROJECT_COLOR_PRESETS.map((color) => {
        const isSelected = normalizedValue === color
        return <button
          key={color}
          type="button"
          disabled={disabled}
          className={`project-color-swatch${isSelected ? ' active' : ''}`}
          style={{ '--swatch-color': color }}
          aria-label={`Escolher cor ${color}`}
          aria-pressed={isSelected}
          onClick={() => onChange(color)}
        >
          {isSelected && <Check className="ui-icon" aria-hidden="true" />}
        </button>
      })}
      <label className={`project-color-custom${isCustomColor ? ' active' : ''}`} title="Escolher cor personalizada">
        <input type="color" disabled={disabled} value={value || '#6366f1'} onChange={(event) => onChange(event.target.value)} aria-label="Escolher cor personalizada" />
        <Plus className="ui-icon" aria-hidden="true" />
      </label>
    </div>
  </div>
}

export function ProjectCardPreview({ title, description, color }) {
  const trimmedTitle = title.trim()
  const trimmedDescription = description.trim()
  return <div className="project-form-preview" style={{ '--category-color': color || '#6366f1' }} aria-hidden="true">
    <span className="project-summary-category-icon">
      <Folder className="ui-icon" />
    </span>
    <span className="project-form-preview-text">
      <strong className={trimmedTitle ? '' : 'is-placeholder'}>{trimmedTitle || 'Nome do projeto'}</strong>
      <small>{trimmedDescription || 'Prévia do cartão na grade de projetos'}</small>
    </span>
  </div>
}
