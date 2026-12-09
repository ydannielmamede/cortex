import { useCallback, useEffect, useState } from 'react'
import { Check, CopyPlus, FolderKanban, Plus, Sparkles, Trash2 } from 'lucide-react'
import { Dialog } from '../../components/ui/Dialog.jsx'
import { IconText } from '../../components/ui/IconText.jsx'
import { api } from '../../services/api.js'
import { ProjectColorPicker } from './ProjectColorPicker.jsx'

const STARTER_SUGGESTIONS = [
  {
    name: 'Publicar versão',
    description: 'Checklist padrão para lançar uma atualização com segurança',
    project_color: '#4f46e5',
    outline: [
      '# Preparação',
      'Revisar testes automatizados e build',
      'Atualizar README e changelog',
      '# Deploy',
      'Gerar backup do banco de dados',
      'Aplicar migrações e subir container',
      'Validar rotas principais pós-deploy',
    ].join('\n'),
  },
  {
    name: 'Preparar viagem',
    description: 'Documentos, reservas e itens da mala',
    project_color: '#0ea5e9',
    outline: [
      '# Reservas e documentos',
      'Conferir passagem e hospedagem',
      'Separar documentos e cartões',
      '# Mala',
      'Separar roupas conforme previsão do tempo',
      'Carregadores, adaptadores e remédios',
    ].join('\n'),
  },
  {
    name: 'Fechamento mensal',
    description: 'Rotina financeira e organização do mês',
    project_color: '#10b981',
    outline: [
      'Conferir faturas e contas fixas',
      'Revisar assinaturas recorrentes',
      'Atualizar reserva e investimentos',
      'Definir prioridades do próximo mês',
    ].join('\n'),
  },
]

function parseOutlineText(rawText) {
  const directories = []
  const looseTasks = []
  let currentDir = null

  for (const rawLine of String(rawText || '').split('\n')) {
    const line = rawLine.trim()
    if (!line) continue
    if (line.startsWith('#')) {
      const dirName = line.replace(/^#+\s*/, '').trim()
      if (dirName) {
        currentDir = { name: dirName, tasks: [] }
        directories.push(currentDir)
      }
      continue
    }
    const cleanTask = line.replace(/^[-*•]\s*/, '').trim()
    if (!cleanTask) continue
    const taskObj = { title: cleanTask, priority: 'média', estimated_minutes: 0, subtasks: [] }
    if (currentDir) {
      currentDir.tasks.push(taskObj)
    } else {
      looseTasks.push(taskObj)
    }
  }
  return { directories, tasks: looseTasks }
}

export function ProjectTemplateDialog({ open, onClose, onProjectCreated }) {
  const [mode, setMode] = useState('list') // 'list' | 'create'
  const [templates, setTemplates] = useState([])
  const [loading, setLoading] = useState(false)
  const [busyId, setBusyId] = useState(null)
  const [error, setError] = useState('')
  const [customTitleById, setCustomTitleById] = useState({})

  // Campos do formulário de novo template
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [color, setColor] = useState('#6366f1')
  const [outline, setOutline] = useState('')
  const [saving, setSaving] = useState(false)

  const loadTemplates = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await api('/api/v1/projects/templates')
      setTemplates(Array.isArray(data) ? data : [])
    } catch (requestError) {
      setError(requestError.message || 'Não foi possível carregar os templates.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!open) return
    setMode('list')
    setError('')
    setCustomTitleById({})
    void loadTemplates()
  }, [open, loadTemplates])

  async function handleInstantiate(template) {
    setBusyId(template.id)
    setError('')
    try {
      const customTitle = (customTitleById[template.id] || '').trim()
      const created = await api(`/api/v1/projects/templates/${template.id}/instantiate`, {
        method: 'POST',
        body: JSON.stringify(customTitle ? { title: customTitle } : {}),
      })
      onClose()
      await onProjectCreated?.(created)
    } catch (requestError) {
      setError(requestError.message || 'Não foi possível criar o projeto a partir do template.')
    } finally {
      setBusyId(null)
    }
  }

  async function handleDelete(templateId) {
    setBusyId(`del-${templateId}`)
    setError('')
    try {
      await api(`/api/v1/projects/templates/${templateId}`, { method: 'DELETE' })
      setTemplates((current) => current.filter((item) => item.id !== templateId))
    } catch (requestError) {
      setError(requestError.message || 'Não foi possível remover o template.')
    } finally {
      setBusyId(null)
    }
  }

  async function handleCreateTemplate(event) {
    event.preventDefault()
    if (saving) return
    const { directories, tasks } = parseOutlineText(outline)
    if (!directories.length && !tasks.length) {
      setError('Adicione pelo menos uma tarefa no campo de estrutura.')
      return
    }
    setSaving(true)
    setError('')
    try {
      await api('/api/v1/projects/templates', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim() || null,
          project_color: color,
          directories,
          tasks,
        }),
      })
      setName('')
      setDescription('')
      setColor('#6366f1')
      setOutline('')
      setMode('list')
      await loadTemplates()
    } catch (requestError) {
      setError(requestError.message || 'Não foi possível salvar o template.')
    } finally {
      setSaving(false)
    }
  }

  function applySuggestion(suggestion) {
    setName(suggestion.name)
    setDescription(suggestion.description)
    setColor(suggestion.project_color)
    setOutline(suggestion.outline)
    setError('')
    setMode('create')
  }

  return <Dialog
    open={open}
    onClose={() => { if (!saving && !busyId) onClose() }}
    title={<IconText icon={CopyPlus}> Templates de projeto</IconText>}
    subtitle="Crie projetos inteiros com tópicos e tarefas pré-montados em 1 clique."
    className="project-templates-dialog"
  >
    <div className="project-templates-body">
      {error && <p className="error" role="alert">{error}</p>}

      {mode === 'list' ? (
        <>
          <div className="project-templates-toolbar">
            <button
              type="button"
              className="project-action-button primary"
              onClick={() => { setError(''); setMode('create') }}
            >
              <IconText icon={Plus}> Novo template</IconText>
            </button>
          </div>

          {loading ? (
            <p className="project-templates-empty" role="status">Carregando templates…</p>
          ) : templates.length === 0 ? (
            <div className="project-templates-empty-box">
              <p>Você ainda não salvou nenhum template. Crie um abaixo, use uma sugestão rápida ou abra qualquer projeto e clique em <strong>⋯ → Salvar como template</strong>.</p>
              <div className="project-template-suggestions">
                {STARTER_SUGGESTIONS.map((item) => (
                  <button
                    key={item.name}
                    type="button"
                    className="project-template-suggestion-chip"
                    onClick={() => applySuggestion(item)}
                  >
                    <Sparkles className="ui-icon" aria-hidden="true" /> {item.name}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <ul className="project-template-list">
              {templates.map((template) => (
                <li
                  key={template.id}
                  className="project-template-card"
                  style={{ '--template-color': template.project_color || '#6366f1' }}
                >
                  <div className="project-template-card-head">
                    <div className="project-template-card-title">
                      <span className="project-template-dot" aria-hidden="true" />
                      <strong>{template.name}</strong>
                      <small>
                        {template.total_tasks} {template.total_tasks === 1 ? 'tarefa' : 'tarefas'}
                        {template.directories?.length > 0 ? ` · ${template.directories.length} ${template.directories.length === 1 ? 'tópico' : 'tópicos'}` : ''}
                      </small>
                    </div>
                    <button
                      type="button"
                      className="project-template-delete-btn"
                      aria-label={`Excluir template ${template.name}`}
                      disabled={busyId === `del-${template.id}`}
                      onClick={() => void handleDelete(template.id)}
                    >
                      <Trash2 className="ui-icon" aria-hidden="true" />
                    </button>
                  </div>
                  {template.description && <p className="project-template-desc">{template.description}</p>}
                  <div className="project-template-instantiate-row">
                    <input
                      type="text"
                      maxLength={200}
                      placeholder={`Nome do projeto (padrão: ${template.name})`}
                      value={customTitleById[template.id] || ''}
                      onChange={(event) => setCustomTitleById((current) => ({
                        ...current,
                        [template.id]: event.target.value,
                      }))}
                    />
                    <button
                      type="button"
                      className="project-action-button primary"
                      disabled={busyId === template.id}
                      onClick={() => void handleInstantiate(template)}
                    >
                      <IconText icon={FolderKanban}>
                        {busyId === template.id ? ' Criando…' : ' Criar projeto'}
                      </IconText>
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>
      ) : (
        <form className="project-dialog-form" onSubmit={handleCreateTemplate}>
          <div className="project-template-suggestions">
            {STARTER_SUGGESTIONS.map((item) => (
              <button
                key={item.name}
                type="button"
                className="project-template-suggestion-chip"
                onClick={() => applySuggestion(item)}
              >
                <Sparkles className="ui-icon" aria-hidden="true" /> {item.name}
              </button>
            ))}
          </div>
          <label>
            Nome do template
            <input
              required
              maxLength={120}
              autoFocus
              disabled={saving}
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Ex.: Publicar versão"
            />
          </label>
          <label>
            Descrição (opcional)
            <input
              maxLength={300}
              disabled={saving}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Quando usar este modelo"
            />
          </label>
          <ProjectColorPicker value={color} onChange={setColor} disabled={saving} />
          <label>
            Estrutura (1 tarefa por linha; use <code># Nome do tópico</code> para agrupar)
            <textarea
              rows={7}
              required
              disabled={saving}
              value={outline}
              onChange={(event) => setOutline(event.target.value)}
              placeholder={'# Preparação\nRevisar testes\nAtualizar README\n# Entrega\nSubir build final'}
            />
          </label>
          <div className="project-dialog-footer project-template-form-footer">
            <button
              type="button"
              className="project-action-button secondary"
              disabled={saving}
              onClick={() => { setError(''); setMode('list') }}
            >
              Voltar
            </button>
            <button type="submit" disabled={saving}>
              <IconText icon={Check}>{saving ? ' Salvando…' : ' Salvar template'}</IconText>
            </button>
          </div>
        </form>
      )}
    </div>
  </Dialog>
}
