import { useEffect, useMemo, useState } from 'react'
import { Check, Folder, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react'
import { Dialog } from '../../components/ui/Dialog.jsx'
import { api } from '../../services/api.js'
import {
  MIN_BLOCK_MINUTES,
  formatDurationLabel,
  formatWeekdaysSummary,
  minutesToTimeString,
  timeStringToMinutes,
} from './timeBlocks.js'

const WEEKDAYS = [
  { value: 1, short: 'Seg', full: 'Segunda-feira' },
  { value: 2, short: 'Ter', full: 'Terça-feira' },
  { value: 3, short: 'Qua', full: 'Quarta-feira' },
  { value: 4, short: 'Qui', full: 'Quinta-feira' },
  { value: 5, short: 'Sex', full: 'Sexta-feira' },
  { value: 6, short: 'Sáb', full: 'Sábado' },
  { value: 7, short: 'Dom', full: 'Domingo' },
]

const COLOR_PRESETS = [
  { value: '#6366F1', label: 'Projetos / Foco' },
  { value: '#0284C7', label: 'Estudos' },
  { value: '#EA580C', label: 'Treino' },
  { value: '#16A34A', label: 'Rotina / Saúde' },
  { value: '#14B8A6', label: 'Pausa / Margem' },
  { value: '#9333EA', label: 'Lazer / Descanso' },
  { value: '#CA8A04', label: 'Organização' },
  { value: '#64748B', label: 'Deslocamento' },
]

const GROUP_TABS = [
  { id: 'weekdays', label: 'Seg–Sex', days: [1, 2, 3, 4, 5], noteWeekday: 1 },
  { id: 'saturday', label: 'Sábado', days: [6], noteWeekday: 6 },
  { id: 'sunday', label: 'Domingo', days: [7], noteWeekday: 7 },
  { id: 'all', label: 'Todos', days: [1, 2, 3, 4, 5, 6, 7], noteWeekday: null },
]

function emptyBlockForm(defaultDays = [1, 2, 3, 4, 5]) {
  return {
    mode: 'create',
    id: null,
    title: '',
    startTime: '09:00',
    endTime: '10:00',
    weekdays: defaultDays,
    color: '#6366F1',
    notes: '',
    projectId: '',
    directoryId: '',
    isActive: true,
    saving: false,
    error: '',
  }
}

export function RoutineEditorDialog({
  open,
  mobile,
  routine,
  projects = [],
  selectedDate,
  onClose,
  onRoutineUpdated,
}) {
  const [activeTab, setActiveTab] = useState('weekdays')
  const [formState, setFormState] = useState(null)
  const [noteWeekday, setNoteWeekday] = useState(7)
  const [noteDraft, setNoteDraft] = useState('')
  const [noteSaving, setNoteSaving] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [busyId, setBusyId] = useState(null)
  const [feedback, setFeedback] = useState('')
  const [error, setError] = useState('')

  const currentTab = GROUP_TABS.find((tab) => tab.id === activeTab) || GROUP_TABS[0]

  useEffect(() => {
    if (!open) return
    setFeedback('')
    setError('')
  }, [open])

  useEffect(() => {
    if (currentTab.noteWeekday) {
      setNoteWeekday(currentTab.noteWeekday)
    }
  }, [currentTab.noteWeekday])

  const dayNoteByWeekday = useMemo(() => {
    const map = new Map()
    for (const item of routine?.day_notes || []) {
      map.set(item.weekday, item.note || '')
    }
    return map
  }, [routine?.day_notes])

  useEffect(() => {
    setNoteDraft(dayNoteByWeekday.get(noteWeekday) || '')
  }, [dayNoteByWeekday, noteWeekday])

  const visibleBlocks = useMemo(() => {
    const blocks = routine?.blocks || []
    if (activeTab === 'all') return blocks
    const allowed = new Set(currentTab.days)
    return blocks.filter((block) => block.weekdays.some((day) => allowed.has(day)))
  }, [routine?.blocks, activeTab, currentTab.days])

  const activeProjects = useMemo(
    () => projects.filter((project) => !project.is_archived),
    [projects],
  )
  const selectedFormProject = useMemo(
    () => activeProjects.find((project) => String(project.id) === String(formState?.projectId || '')) || null,
    [activeProjects, formState?.projectId],
  )

  if (!open) return null

  function openCreateForm() {
    setFeedback('')
    setError('')
    const defaultDays = activeTab === 'saturday'
      ? [6]
      : activeTab === 'sunday'
        ? [7]
        : [1, 2, 3, 4, 5]
    setFormState(emptyBlockForm(defaultDays))
  }

  function openEditForm(block) {
    setFeedback('')
    setError('')
    setFormState({
      mode: 'edit',
      id: block.id,
      title: block.title,
      startTime: minutesToTimeString(block.start_minute),
      endTime: minutesToTimeString(block.end_minute),
      weekdays: [...block.weekdays],
      color: block.color || '#6366F1',
      notes: block.notes || '',
      projectId: block.project_id ? String(block.project_id) : '',
      directoryId: block.directory_id ? String(block.directory_id) : '',
      isActive: Boolean(block.is_active),
      saving: false,
      error: '',
    })
  }

  function toggleWeekday(dayValue) {
    setFormState((current) => {
      if (!current) return current
      const exists = current.weekdays.includes(dayValue)
      const next = exists
        ? current.weekdays.filter((item) => item !== dayValue)
        : [...current.weekdays, dayValue].sort((a, b) => a - b)
      return { ...current, weekdays: next, error: '' }
    })
  }

  async function handleSaveBlock(event) {
    event.preventDefault()
    if (!formState || formState.saving) return
    const title = formState.title.trim()
    const startMinute = timeStringToMinutes(formState.startTime)
    const endMinute = timeStringToMinutes(formState.endTime)
    if (!title) {
      setFormState((current) => ({ ...current, error: 'Informe um título para o bloco.' }))
      return
    }
    if (!formState.weekdays.length) {
      setFormState((current) => ({ ...current, error: 'Selecione pelo menos um dia da semana.' }))
      return
    }
    if (startMinute === null || endMinute === null || endMinute - startMinute < MIN_BLOCK_MINUTES) {
      setFormState((current) => ({
        ...current,
        error: `Escolha um horário válido com pelo menos ${MIN_BLOCK_MINUTES} minutos.`,
      }))
      return
    }

    setFormState((current) => ({ ...current, saving: true, error: '' }))
    try {
      const payload = {
        title,
        weekdays: formState.weekdays,
        start_minute: startMinute,
        end_minute: endMinute,
        color: formState.color || null,
        notes: formState.notes.trim() || null,
        project_id: formState.projectId ? Number(formState.projectId) : null,
        directory_id: formState.directoryId ? Number(formState.directoryId) : null,
        is_active: formState.isActive,
      }
      if (formState.mode === 'create') {
        await api('/api/v1/routine/blocks', {
          method: 'POST',
          body: JSON.stringify(payload),
        })
        setFeedback('Bloco adicionado à rotina. Clique em "Atualizar próximos 14 dias" para aplicar na agenda.')
      } else {
        await api(`/api/v1/routine/blocks/${formState.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        })
        setFeedback('Bloco atualizado. Clique em "Atualizar próximos 14 dias" para sincronizar os dias futuros.')
      }
      setFormState(null)
      await onRoutineUpdated?.({ reloadBlocks: false })
    } catch (requestError) {
      setFormState((current) => ({ ...current, saving: false, error: requestError.message }))
    }
  }

  async function handleToggleActive(block) {
    setBusyId(block.id)
    setError('')
    try {
      await api(`/api/v1/routine/blocks/${block.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ is_active: !block.is_active }),
      })
      await onRoutineUpdated?.({ reloadBlocks: false })
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusyId(null)
    }
  }

  async function handleDeleteBlock(block) {
    setBusyId(block.id)
    setError('')
    try {
      await api(`/api/v1/routine/blocks/${block.id}?remove_future=true`, { method: 'DELETE' })
      if (formState?.id === block.id) setFormState(null)
      setFeedback(`Bloco "${block.title}" removido da rotina e dos dias futuros.`)
      await onRoutineUpdated?.({ reloadBlocks: true })
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusyId(null)
    }
  }

  async function handleSaveDayNote(event) {
    event.preventDefault()
    if (noteSaving) return
    setNoteSaving(true)
    setError('')
    try {
      await api(`/api/v1/routine/day-notes/${noteWeekday}`, {
        method: 'PUT',
        body: JSON.stringify({ note: noteDraft.trim() || null }),
      })
      const weekdayLabel = WEEKDAYS.find((item) => item.value === noteWeekday)?.full || 'Dia'
      setFeedback(`Orientação de ${weekdayLabel.toLowerCase()} salva.`)
      await onRoutineUpdated?.({ reloadBlocks: false })
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setNoteSaving(false)
    }
  }

  async function handleSyncFuture() {
    if (syncing) return
    setSyncing(true)
    setError('')
    try {
      const result = await api('/api/v1/routine/sync-future', {
        method: 'POST',
        body: JSON.stringify({ from_date: selectedDate, horizon_days: 14 }),
      })
      const parts = []
      if (result.created_blocks) parts.push(`${result.created_blocks} criados`)
      if (result.updated_blocks) parts.push(`${result.updated_blocks} atualizados`)
      if (result.removed_blocks) parts.push(`${result.removed_blocks} removidos`)
      setFeedback(
        parts.length
          ? `Agenda sincronizada para os próximos 14 dias (${parts.join(', ')}).`
          : 'A agenda dos próximos 14 dias já está sincronizada com sua rotina.',
      )
      await onRoutineUpdated?.({ reloadBlocks: true })
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setSyncing(false)
    }
  }

  return <Dialog
    open={open}
    mobile={mobile}
    title="Rotina semanal"
    subtitle="Blocos recorrentes por dia da semana aplicados automaticamente na aba Dia"
    onClose={onClose}
  >
    <div className="routine-dialog">
      <div className="routine-toolbar">
        <div className="routine-tabs" role="tablist" aria-label="Filtrar blocos da rotina">
          {GROUP_TABS.map((tab) => <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            className={`routine-tab${activeTab === tab.id ? ' is-active' : ''}`}
            onClick={() => setActiveTab(tab.id)}
          >{tab.label}</button>)}
        </div>
        <button type="button" className="tb-new-btn" onClick={openCreateForm}>
          <Plus className="ui-icon" aria-hidden="true" />
          <span>Novo bloco</span>
        </button>
      </div>

      {error && <div className="tb-error" role="alert">{error}</div>}
      {feedback && <div className="routine-feedback" role="status">{feedback}</div>}

      {formState && <form className="routine-block-form" onSubmit={(event) => void handleSaveBlock(event)}>
        <div className="routine-form-head">
          <strong>{formState.mode === 'create' ? 'Novo bloco da rotina' : 'Editar bloco da rotina'}</strong>
          <button
            type="button"
            className="project-task-cancel-button"
            disabled={formState.saving}
            onClick={() => setFormState(null)}
          >Fechar</button>
        </div>

        <label>
          <span>Atividade</span>
          <input
            type="text"
            maxLength={200}
            required
            placeholder="Ex.: Projetos pessoais, Academia, Faculdade EAD..."
            value={formState.title}
            onChange={(event) => setFormState((current) => ({ ...current, title: event.target.value, error: '' }))}
          />
        </label>

        <div className="tb-editor-time-row">
          <label>
            <span>Início</span>
            <input
              type="time"
              required
              value={formState.startTime}
              onChange={(event) => setFormState((current) => ({ ...current, startTime: event.target.value, error: '' }))}
            />
          </label>
          <label>
            <span>Fim</span>
            <input
              type="time"
              required
              value={formState.endTime}
              onChange={(event) => setFormState((current) => ({ ...current, endTime: event.target.value, error: '' }))}
            />
          </label>
        </div>

        <div className="routine-days-picker">
          <div className="routine-days-header">
            <span>Dias da semana</span>
            <div className="routine-day-presets">
              <button
                type="button"
                onClick={() => setFormState((current) => ({ ...current, weekdays: [1, 2, 3, 4, 5], error: '' }))}
              >Seg–Sex</button>
              <button
                type="button"
                onClick={() => setFormState((current) => ({ ...current, weekdays: [6], error: '' }))}
              >Sábado</button>
              <button
                type="button"
                onClick={() => setFormState((current) => ({ ...current, weekdays: [7], error: '' }))}
              >Domingo</button>
              <button
                type="button"
                onClick={() => setFormState((current) => ({ ...current, weekdays: [1, 2, 3, 4, 5, 6, 7], error: '' }))}
              >Todos</button>
            </div>
          </div>
          <div className="routine-weekday-chips">
            {WEEKDAYS.map((day) => {
              const selected = formState.weekdays.includes(day.value)
              return <button
                key={day.value}
                type="button"
                aria-pressed={selected}
                className={`routine-weekday-chip${selected ? ' is-selected' : ''}`}
                onClick={() => toggleWeekday(day.value)}
              >{day.short}</button>
            })}
          </div>
        </div>

        <div className="routine-color-row">
          <span>Cor do bloco</span>
          <div className="routine-color-swatches">
            {COLOR_PRESETS.map((preset) => <button
              key={preset.value}
              type="button"
              className={`routine-color-swatch${formState.color?.toUpperCase() === preset.value ? ' is-selected' : ''}`}
              style={{ '--swatch-color': preset.value }}
              title={preset.label}
              aria-label={`Cor ${preset.label}`}
              onClick={() => setFormState((current) => ({ ...current, color: preset.value }))}
            />)}
          </div>
        </div>

        {activeProjects.length > 0 && <div className="tb-editor-time-row">
          <label>
            <span>Projeto vinculado (opcional)</span>
            <select
              value={formState.projectId}
              onChange={(event) => setFormState((current) => ({
                ...current,
                projectId: event.target.value,
                directoryId: '',
                error: '',
              }))}
            >
              <option value="">Sem projeto vinculado</option>
              {activeProjects.map((project) => <option key={project.id} value={project.id}>
                {project.title}
              </option>)}
            </select>
          </label>
          {selectedFormProject?.directories?.length > 0 && <label>
            <span>Seção / tópico (opcional)</span>
            <select
              value={formState.directoryId}
              onChange={(event) => setFormState((current) => ({
                ...current,
                directoryId: event.target.value,
                error: '',
              }))}
            >
              <option value="">Todas as seções</option>
              {selectedFormProject.directories.map((directory) => <option key={directory.id} value={directory.id}>
                {directory.name}
              </option>)}
            </select>
          </label>}
        </div>}

        <label>
          <span>Notas (opcional)</span>
          <input
            type="text"
            maxLength={2000}
            placeholder="Ex.: 13h00 em diante, alongamento, revisão..."
            value={formState.notes}
            onChange={(event) => setFormState((current) => ({ ...current, notes: event.target.value }))}
          />
        </label>

        {formState.error && <p className="error" role="alert">{formState.error}</p>}

        <div className="routine-form-actions">
          <button
            type="submit"
            className="project-task-save-button"
            disabled={formState.saving}
          >
            <Check className="ui-icon" aria-hidden="true" />
            <span>{formState.saving ? 'Salvando…' : formState.mode === 'create' ? 'Adicionar bloco' : 'Salvar alterações'}</span>
          </button>
        </div>
      </form>}

      <div className="routine-list">
        {visibleBlocks.length === 0
          ? <p className="routine-empty">Nenhum bloco cadastrado neste filtro.</p>
          : visibleBlocks.map((block) => <div
            key={block.id}
            className={`routine-item${block.is_active ? '' : ' is-inactive'}`}
            style={{ '--routine-accent': block.color || '#6366F1' }}
          >
            <div className="routine-item-time">
              <strong>{minutesToTimeString(block.start_minute)}–{minutesToTimeString(block.end_minute)}</strong>
              <span>{formatDurationLabel(block.duration_minutes)}</span>
            </div>
            <div className="routine-item-body">
              <div className="routine-item-title-row">
                <span className="routine-item-title">{block.title}</span>
                <span className="routine-item-days">{formatWeekdaysSummary(block.weekdays)}</span>
                {block.project_title && <span
                  className="routine-project-pill is-static"
                  style={{ '--project-pill-color': block.project_color || '#6366F1' }}
                >
                  <Folder className="ui-icon" aria-hidden="true" />
                  <span>{block.project_title}{block.directory_name ? ` · ${block.directory_name}` : ''}</span>
                </span>}
              </div>
              {block.notes && <p className="routine-item-notes">{block.notes}</p>}
            </div>
            <div className="routine-item-actions">
              <button
                type="button"
                className="routine-toggle-btn"
                disabled={busyId === block.id}
                onClick={() => void handleToggleActive(block)}
                title={block.is_active ? 'Pausar bloco na rotina' : 'Reativar bloco na rotina'}
              >{block.is_active ? 'Ativo' : 'Pausado'}</button>
              <button
                type="button"
                className="tb-block-icon-btn"
                aria-label={`Editar ${block.title}`}
                disabled={busyId === block.id}
                onClick={() => openEditForm(block)}
              ><Pencil className="ui-icon" aria-hidden="true" /></button>
              <button
                type="button"
                className="tb-block-icon-btn is-danger"
                aria-label={`Remover ${block.title}`}
                disabled={busyId === block.id}
                onClick={() => void handleDeleteBlock(block)}
              ><Trash2 className="ui-icon" aria-hidden="true" /></button>
            </div>
          </div>)}
      </div>

      <form className="routine-note-editor" onSubmit={(event) => void handleSaveDayNote(event)}>
        <div className="routine-note-head">
          <label htmlFor="routine-note-weekday">Orientação do dia</label>
          <select
            id="routine-note-weekday"
            value={noteWeekday}
            onChange={(event) => setNoteWeekday(Number(event.target.value))}
          >
            {WEEKDAYS.map((day) => <option key={day.value} value={day.value}>{day.full}</option>)}
          </select>
        </div>
        <div className="routine-note-controls">
          <textarea
            rows={2}
            maxLength={2000}
            placeholder="Ex.: Dia livre para descanso, jogos, filmes e passeios. Sem academia e sem estudos obrigatórios."
            value={noteDraft}
            onChange={(event) => setNoteDraft(event.target.value)}
          />
          <button type="submit" className="routine-secondary-btn" disabled={noteSaving}>
            {noteSaving ? 'Salvando…' : 'Salvar orientação'}
          </button>
        </div>
      </form>

      <div className="routine-footer">
        <span className="routine-footer-hint">
          Sincroniza blocos livres futuros sem alterar dias passados nem blocos vinculados a tarefas.
        </span>
        <button
          type="button"
          className="routine-sync-btn"
          disabled={syncing}
          onClick={() => void handleSyncFuture()}
        >
          <RefreshCw className={`ui-icon${syncing ? ' is-spinning' : ''}`} aria-hidden="true" />
          <span>{syncing ? 'Sincronizando…' : 'Atualizar próximos 14 dias'}</span>
        </button>
      </div>
    </div>
  </Dialog>
}
