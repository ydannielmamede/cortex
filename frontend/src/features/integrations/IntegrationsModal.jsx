import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronRight,
  Copy,
  Eye,
  KeyRound,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from 'lucide-react'
import { Dialog } from '../../components/ui/Dialog.jsx'
import { IconText } from '../../components/ui/IconText.jsx'
import { api } from '../../services/api.js'
import { ProviderBrandBadge } from './ProviderIcons.jsx'

const SHORT_LABELS = {
  openai: 'ChatGPT',
  anthropic: 'Claude',
  gemini: 'Gemini',
  custom: 'Servidor IA',
  telegram: 'Telegram',
  calendar: 'Calendário (.ics)',
}

const SOURCE_LABELS = {
  ui: 'Cofre',
  env: '.env',
  none: 'Conectar',
}

export function getShortProviderLabel(providerId) {
  return SHORT_LABELS[providerId] || 'Conectar IA'
}

export function IntegrationsModal({ open, onClose, initialData = null, onUpdated, onOpenDataCleanup }) {
  const [data, setData] = useState(initialData)
  const [loading, setLoading] = useState(!initialData)
  const [loadError, setLoadError] = useState('')
  const [activeView, setActiveView] = useState('list') // 'list' | 'openai' | 'anthropic' | 'gemini' | 'custom' | 'telegram'

  const [aiModel, setAiModel] = useState('')
  const [aiBaseUrl, setAiBaseUrl] = useState('')
  const [aiApiKey, setAiApiKey] = useState('')
  const [aiTimeout, setAiTimeout] = useState('60')
  const [aiActivateOnSave, setAiActivateOnSave] = useState(true)

  const [tgEnabled, setTgEnabled] = useState(true)
  const [tgBotToken, setTgBotToken] = useState('')
  const [tgAllowedIds, setTgAllowedIds] = useState('')
  const [tgPollTimeout, setTgPollTimeout] = useState('25')
  const [tgMorningEnabled, setTgMorningEnabled] = useState(true)
  const [tgMorningTime, setTgMorningTime] = useState('08:00')
  const [tgAlertsEnabled, setTgAlertsEnabled] = useState(true)
  const [tgAlertMinutes, setTgAlertMinutes] = useState('15')
  const [sendingSummary, setSendingSummary] = useState(false)

  const [calEnabled, setCalEnabled] = useState(true)
  const [calIncludeReminders, setCalIncludeReminders] = useState(true)
  const [calIncludeBlocks, setCalIncludeBlocks] = useState(true)
  const [calIncludeTasks, setCalIncludeTasks] = useState(true)
  const [calIncludeCompleted, setCalIncludeCompleted] = useState(false)
  const [calAlarmMinutes, setCalAlarmMinutes] = useState('15')
  const [calFeedPath, setCalFeedPath] = useState('')
  const [calCopied, setCalCopied] = useState(false)

  const [confirmPassword, setConfirmPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [testing, setTesting] = useState(false)
  const [feedback, setFeedback] = useState(null)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const firstFocusRef = useRef(null)

  const loadOverview = useCallback(async () => {
    setLoading(true)
    setLoadError('')
    try {
      const overview = await api('/api/v1/integrations')
      setData(overview)
      onUpdated?.(overview)
    } catch (error) {
      setLoadError(error.message || 'Não foi possível carregar as integrações.')
    } finally {
      setLoading(false)
    }
  }, [onUpdated])

  useEffect(() => {
    if (!open) return
    setActiveView('list')
    setFeedback(null)
    setConfirmPassword('')
    setConfirmDelete(false)
    setCalFeedPath('')
    setCalCopied(false)
    void loadOverview()
  }, [open, loadOverview])

  function openProviderForm(viewId, overview = data) {
    setFeedback(null)
    setConfirmPassword('')
    setConfirmDelete(false)
    setActiveView(viewId)
    if (!overview) return

    if (viewId === 'calendar') {
      const cal = overview.calendar || {}
      setCalEnabled(cal.configured ? Boolean(cal.enabled) : true)
      setCalIncludeReminders(cal.include_reminders ?? true)
      setCalIncludeBlocks(cal.include_time_blocks ?? true)
      setCalIncludeTasks(cal.include_project_tasks ?? true)
      setCalIncludeCompleted(Boolean(cal.include_completed))
      setCalAlarmMinutes(cal.alarm_minutes_before != null ? String(cal.alarm_minutes_before) : '')
      setCalFeedPath('')
      setCalCopied(false)
      return
    }

    if (viewId === 'telegram') {
      setTgEnabled(overview.telegram.configured ? overview.telegram.enabled : true)
      setTgAllowedIds(overview.telegram.allowed_user_ids || '')
      setTgPollTimeout(String(overview.telegram.poll_timeout_seconds || 25))
      setTgMorningEnabled(overview.telegram.morning_summary_enabled ?? true)
      setTgMorningTime(overview.telegram.morning_summary_time || '08:00')
      setTgAlertsEnabled(overview.telegram.reminder_alerts_enabled ?? true)
      setTgAlertMinutes(String(overview.telegram.alert_minutes_before ?? 15))
      setTgBotToken('')
      return
    }

    const info = overview.ai.providers.find((item) => item.provider === viewId)
    if (!info) return
    setAiModel(info.model || '')
    setAiBaseUrl(info.base_url || '')
    setAiTimeout(String(Math.round(info.timeout_seconds || 60)))
    setAiApiKey('')
    setAiActivateOnSave(true)
  }

  function applyUpdatedOverview(updated, nextView = activeView, successText = '') {
    setData(updated)
    onUpdated?.(updated)
    setConfirmPassword('')
    setConfirmDelete(false)
    if (nextView === 'calendar') {
      const cal = updated.calendar || {}
      setCalEnabled(cal.configured ? Boolean(cal.enabled) : true)
      setCalIncludeReminders(cal.include_reminders ?? true)
      setCalIncludeBlocks(cal.include_time_blocks ?? true)
      setCalIncludeTasks(cal.include_project_tasks ?? true)
      setCalIncludeCompleted(Boolean(cal.include_completed))
      setCalAlarmMinutes(cal.alarm_minutes_before != null ? String(cal.alarm_minutes_before) : '')
    } else if (nextView === 'telegram') {
      setTgBotToken('')
      setTgEnabled(updated.telegram.configured ? updated.telegram.enabled : true)
      setTgAllowedIds(updated.telegram.allowed_user_ids || '')
      setTgPollTimeout(String(updated.telegram.poll_timeout_seconds || 25))
      setTgMorningEnabled(updated.telegram.morning_summary_enabled ?? true)
      setTgMorningTime(updated.telegram.morning_summary_time || '08:00')
      setTgAlertsEnabled(updated.telegram.reminder_alerts_enabled ?? true)
      setTgAlertMinutes(String(updated.telegram.alert_minutes_before ?? 15))
    } else if (nextView !== 'list') {
      const info = updated.ai.providers.find((item) => item.provider === nextView)
      if (info) {
        setAiApiKey('')
        setAiModel(info.model || '')
        setAiBaseUrl(info.base_url || '')
        setAiTimeout(String(Math.round(info.timeout_seconds || 60)))
      }
    }
    if (successText) {
      setFeedback({ type: 'success', text: successText })
    }
  }

  async function handleTestAi() {
    setTesting(true)
    setFeedback(null)
    try {
      const result = await api('/api/v1/integrations/ai/test', {
        method: 'POST',
        body: JSON.stringify({
          provider: activeView,
          model: aiModel.trim() || null,
          api_key: aiApiKey.trim() || null,
          base_url: aiBaseUrl.trim() || null,
          timeout_seconds: Number(aiTimeout) || null,
        }),
      })
      setFeedback({ type: result.ok ? 'success' : 'error', text: result.message })
    } catch (error) {
      setFeedback({ type: 'error', text: error.message || 'Falha ao testar a conexão.' })
    } finally {
      setTesting(false)
    }
  }

  async function handleSaveAi(event) {
    event.preventDefault()
    if (!data) return
    const info = data.ai.providers.find((item) => item.provider === activeView)
    if (!info) return

    if (!aiApiKey.trim() && info.source !== 'ui') {
      setFeedback({ type: 'error', text: 'Informe a chave de API para conectar este provedor.' })
      return
    }
    if (!confirmPassword.trim()) {
      setFeedback({ type: 'error', text: 'Digite sua senha atual do Cortex para confirmar.' })
      return
    }

    setBusy(true)
    setFeedback(null)
    try {
      const updated = await api(`/api/v1/integrations/ai/${activeView}`, {
        method: 'PUT',
        body: JSON.stringify({
          current_password: confirmPassword,
          model: aiModel.trim(),
          api_key: aiApiKey.trim() || null,
          base_url: info.requires_base_url ? aiBaseUrl.trim() : null,
          timeout_seconds: Number(aiTimeout) || 60,
          activate: aiActivateOnSave,
        }),
      })
      applyUpdatedOverview(updated, activeView, `${info.label} conectado com segurança no cofre.`)
    } catch (error) {
      setFeedback({ type: 'error', text: error.message || 'Não foi possível salvar a integração.' })
    } finally {
      setBusy(false)
    }
  }

  async function handleActivateAi(info) {
    if (!confirmPassword.trim()) {
      setFeedback({
        type: 'error',
        text: 'Digite sua senha atual do Cortex no campo abaixo e clique novamente para ativar.',
      })
      return
    }
    setBusy(true)
    setFeedback(null)
    try {
      const updated = await api('/api/v1/integrations/ai/active', {
        method: 'POST',
        body: JSON.stringify({
          current_password: confirmPassword,
          provider: info.provider,
        }),
      })
      applyUpdatedOverview(updated, info.provider, `${info.label} agora é a IA ativa.`)
    } catch (error) {
      setFeedback({ type: 'error', text: error.message || 'Não foi possível ativar o provedor.' })
    } finally {
      setBusy(false)
    }
  }

  async function handleDeleteAi(info) {
    if (!confirmPassword.trim()) {
      setFeedback({
        type: 'error',
        text: 'Digite sua senha atual do Cortex para remover a chave salva.',
      })
      return
    }
    setBusy(true)
    setFeedback(null)
    try {
      const updated = await api(`/api/v1/integrations/ai/${info.provider}/delete`, {
        method: 'POST',
        body: JSON.stringify({ current_password: confirmPassword }),
      })
      applyUpdatedOverview(updated, info.provider, `Chave salva de ${info.label} removida.`)
    } catch (error) {
      setFeedback({ type: 'error', text: error.message || 'Não foi possível remover a chave.' })
    } finally {
      setBusy(false)
    }
  }

  async function handleTestTelegram() {
    setTesting(true)
    setFeedback(null)
    try {
      const result = await api('/api/v1/integrations/telegram/test', {
        method: 'POST',
        body: JSON.stringify({ bot_token: tgBotToken.trim() || null }),
      })
      setFeedback({ type: result.ok ? 'success' : 'error', text: result.message })
    } catch (error) {
      setFeedback({ type: 'error', text: error.message || 'Falha ao testar o bot do Telegram.' })
    } finally {
      setTesting(false)
    }
  }

  async function handleSendTelegramSummaryNow() {
    setSendingSummary(true)
    setFeedback(null)
    try {
      const result = await api('/api/v1/integrations/telegram/send-summary', {
        method: 'POST',
      })
      setFeedback({ type: result.ok ? 'success' : 'error', text: result.message })
    } catch (error) {
      setFeedback({ type: 'error', text: error.message || 'Falha ao enviar o resumo no Telegram.' })
    } finally {
      setSendingSummary(false)
    }
  }

  async function handleSaveTelegram(event) {
    event.preventDefault()
    if (!confirmPassword.trim()) {
      setFeedback({ type: 'error', text: 'Digite sua senha atual do Cortex para confirmar.' })
      return
    }
    setBusy(true)
    setFeedback(null)
    try {
      const updated = await api('/api/v1/integrations/telegram', {
        method: 'PUT',
        body: JSON.stringify({
          current_password: confirmPassword,
          enabled: tgEnabled,
          bot_token: tgBotToken.trim() || null,
          allowed_user_ids: tgAllowedIds.trim(),
          poll_timeout_seconds: Number(tgPollTimeout) || 25,
          morning_summary_enabled: tgMorningEnabled,
          morning_summary_time: tgMorningTime || '08:00',
          reminder_alerts_enabled: tgAlertsEnabled,
          alert_minutes_before: Number(tgAlertMinutes),
        }),
      })
      applyUpdatedOverview(
        updated,
        'telegram',
        tgEnabled ? 'Bot do Telegram conectado e em execução.' : 'Bot do Telegram desativado.',
      )
    } catch (error) {
      setFeedback({ type: 'error', text: error.message || 'Não foi possível salvar o bot.' })
    } finally {
      setBusy(false)
    }
  }

  async function handleDeleteTelegram() {
    if (!confirmPassword.trim()) {
      setFeedback({ type: 'error', text: 'Digite sua senha atual do Cortex para remover a configuração.' })
      return
    }
    setBusy(true)
    setFeedback(null)
    try {
      const updated = await api('/api/v1/integrations/telegram/delete', {
        method: 'POST',
        body: JSON.stringify({ current_password: confirmPassword }),
      })
      applyUpdatedOverview(updated, 'telegram', 'Configuração salva do Telegram removida.')
    } catch (error) {
      setFeedback({ type: 'error', text: error.message || 'Não foi possível remover a configuração.' })
    } finally {
      setBusy(false)
    }
  }

  async function handleSaveCalendar(event) {
    event.preventDefault()
    if (!confirmPassword.trim()) {
      setFeedback({ type: 'error', text: 'Digite sua senha atual do Cortex para confirmar.' })
      return
    }
    setBusy(true)
    setFeedback(null)
    setCalCopied(false)
    try {
      const result = await api('/api/v1/integrations/calendar', {
        method: 'PUT',
        body: JSON.stringify({
          current_password: confirmPassword,
          enabled: calEnabled,
          include_reminders: calIncludeReminders,
          include_time_blocks: calIncludeBlocks,
          include_project_tasks: calIncludeTasks,
          include_completed: calIncludeCompleted,
          alarm_minutes_before: calAlarmMinutes ? Number(calAlarmMinutes) : null,
        }),
      })
      setCalFeedPath(result.feed_path || '')
      applyUpdatedOverview(
        result.overview,
        'calendar',
        calEnabled
          ? 'Feed de calendário (.ics) ativo. Copie o link abaixo para assinar no celular ou PC.'
          : 'Feed de calendário (.ics) desativado.',
      )
    } catch (error) {
      setFeedback({ type: 'error', text: error.message || 'Não foi possível salvar o calendário.' })
    } finally {
      setBusy(false)
    }
  }

  async function handleRevealCalendar() {
    if (!confirmPassword.trim()) {
      setFeedback({ type: 'error', text: 'Digite sua senha atual do Cortex abaixo para revelar o link.' })
      return
    }
    setBusy(true)
    setFeedback(null)
    setCalCopied(false)
    try {
      const result = await api('/api/v1/integrations/calendar/reveal', {
        method: 'POST',
        body: JSON.stringify({ current_password: confirmPassword }),
      })
      setCalFeedPath(result.feed_path || '')
      applyUpdatedOverview(result.overview, 'calendar', 'Link privado revelado abaixo. Trate-o como uma senha.')
    } catch (error) {
      setFeedback({ type: 'error', text: error.message || 'Não foi possível revelar o link.' })
    } finally {
      setBusy(false)
    }
  }

  async function handleRotateCalendar() {
    if (!confirmPassword.trim()) {
      setFeedback({ type: 'error', text: 'Digite sua senha atual do Cortex abaixo para rotacionar o link.' })
      return
    }
    setBusy(true)
    setFeedback(null)
    setCalCopied(false)
    try {
      const result = await api('/api/v1/integrations/calendar/rotate', {
        method: 'POST',
        body: JSON.stringify({ current_password: confirmPassword }),
      })
      setCalFeedPath(result.feed_path || '')
      applyUpdatedOverview(result.overview, 'calendar', 'Novo link gerado. O link anterior deixou de funcionar.')
    } catch (error) {
      setFeedback({ type: 'error', text: error.message || 'Não foi possível gerar um novo link.' })
    } finally {
      setBusy(false)
    }
  }

  async function handleDeleteCalendar() {
    if (!confirmPassword.trim()) {
      setFeedback({ type: 'error', text: 'Digite sua senha atual do Cortex para remover o calendário.' })
      return
    }
    setBusy(true)
    setFeedback(null)
    try {
      const updated = await api('/api/v1/integrations/calendar/delete', {
        method: 'POST',
        body: JSON.stringify({ current_password: confirmPassword }),
      })
      setCalFeedPath('')
      setCalCopied(false)
      applyUpdatedOverview(updated, 'calendar', 'Feed de calendário removido e token revogado.')
    } catch (error) {
      setFeedback({ type: 'error', text: error.message || 'Não foi possível remover o calendário.' })
    } finally {
      setBusy(false)
    }
  }

  async function handleCopyCalendarUrl() {
    if (!calFeedPath) return
    const fullUrl = `${window.location.origin}${calFeedPath}`
    try {
      await navigator.clipboard.writeText(fullUrl)
      setCalCopied(true)
      window.setTimeout(() => setCalCopied(false), 2200)
    } catch {
      setFeedback({ type: 'error', text: 'Não foi possível copiar automaticamente. Selecione e copie o link.' })
    }
  }

  const currentAiInfo = data && activeView !== 'list' && activeView !== 'telegram' && activeView !== 'calendar'
    ? data.ai.providers.find((item) => item.provider === activeView)
    : null

  const dialogTitle = activeView === 'list'
    ? 'Conectar provedores'
    : activeView === 'telegram'
      ? 'Bot do Telegram'
      : activeView === 'calendar'
        ? 'Calendário (.ics)'
        : currentAiInfo?.label || 'Conectar IA'

  const dialogSubtitle = activeView === 'list'
    ? 'Escolha uma IA, canal ou calendário para conectar ao Cortex com criptografia AES-256-GCM.'
    : activeView === 'telegram'
      ? 'Envie tarefas pelo Telegram sem abrir portas públicas (long polling).'
      : activeView === 'calendar'
        ? 'Assine seus lembretes, blocos de tempo e prazos no celular ou computador pela rede Tailscale.'
        : currentAiInfo?.docs_hint

  return (
    <Dialog
      open={open}
      onClose={() => { if (!busy) onClose() }}
      title={dialogTitle}
      subtitle={dialogSubtitle}
      initialFocusRef={firstFocusRef}
      className="integrations-auth-modal"
    >
      <div className="integrations-modal-body">
        {loading && !data ? (
          <div className="integrations-modal-loading">Carregando provedores…</div>
        ) : loadError && !data ? (
          <div className="integrations-modal-error-state">
            <p className="integrations-feedback is-error" role="alert">{loadError}</p>
            <button type="button" className="integrations-btn primary" onClick={() => void loadOverview()}>
              Tentar novamente
            </button>
          </div>
        ) : activeView === 'list' && data ? (
          <div className="integrations-login-list">
            <div className="integrations-provider-stack" role="list" aria-label="Provedores de inteligência artificial">
              {data.ai.providers.map((provider, index) => (
                <button
                  key={provider.provider}
                  ref={index === 0 ? firstFocusRef : undefined}
                  type="button"
                  className={`integrations-oauth-row${provider.active ? ' is-active' : ''}`}
                  onClick={() => openProviderForm(provider.provider)}
                >
                  <ProviderBrandBadge provider={provider.provider} size="md" />
                  <span className="integrations-oauth-copy">
                    <strong>{provider.label}</strong>
                    <small>
                      {provider.configured
                        ? `${provider.model}${provider.secret_hint ? ` · ${provider.secret_hint}` : ''}`
                        : provider.requires_base_url
                          ? '9router, Ollama, OpenRouter…'
                          : `Modelo padrão: ${provider.model}`}
                    </small>
                  </span>
                  <span className="integrations-oauth-right">
                    <span className={`integrations-pill ${provider.active ? 'is-active' : provider.configured ? 'is-configured' : ''}`}>
                      {provider.active ? 'Ativo' : SOURCE_LABELS[provider.source]}
                    </span>
                    <ChevronRight className="integrations-chevron" aria-hidden="true" />
                  </span>
                </button>
              ))}
            </div>

            <div className="integrations-divider" role="separator">
              <span>ou conectar canais e calendário</span>
            </div>

            <div className="integrations-provider-stack">
              <button
                type="button"
                className={`integrations-oauth-row${data.telegram.runtime?.state === 'running' ? ' is-active' : ''}`}
                onClick={() => openProviderForm('telegram')}
              >
                <ProviderBrandBadge provider="telegram" size="md" />
                <span className="integrations-oauth-copy">
                  <strong>Bot do Telegram</strong>
                  <small>
                    {data.telegram.configured
                      ? `Token ${data.telegram.secret_hint || '••••'} · ${data.telegram.allowed_user_ids ? 'ID autorizado' : 'defina seu ID'}`
                      : 'Crie lembretes e tarefas direto do Telegram'}
                  </small>
                </span>
                <span className="integrations-oauth-right">
                  <span className={`integrations-pill ${data.telegram.runtime?.state === 'running' ? 'is-active' : data.telegram.runtime?.state === 'error' ? 'is-error' : data.telegram.configured ? 'is-configured' : ''}`}>
                    {data.telegram.runtime?.state === 'running'
                      ? 'Em execução'
                      : data.telegram.runtime?.state === 'error'
                        ? 'Erro'
                        : data.telegram.configured
                          ? 'Parado'
                          : 'Conectar'}
                  </span>
                  <ChevronRight className="integrations-chevron" aria-hidden="true" />
                </span>
              </button>

              <button
                type="button"
                className={`integrations-oauth-row${data.calendar?.enabled ? ' is-active' : ''}`}
                onClick={() => openProviderForm('calendar')}
              >
                <ProviderBrandBadge provider="calendar" size="md" />
                <span className="integrations-oauth-copy">
                  <strong>Calendário (.ics)</strong>
                  <small>
                    {data.calendar?.configured
                      ? `${data.calendar.enabled ? 'Feed ativo' : 'Feed pausado'}${data.calendar.secret_hint ? ` · token ${data.calendar.secret_hint}` : ''}`
                      : 'Assine lembretes e blocos de tempo no celular ou PC'}
                  </small>
                </span>
                <span className="integrations-oauth-right">
                  <span className={`integrations-pill ${data.calendar?.enabled ? 'is-active' : data.calendar?.configured ? 'is-configured' : ''}`}>
                    {data.calendar?.enabled ? 'Ativo' : data.calendar?.configured ? 'Pausado' : 'Configurar'}
                  </span>
                  <ChevronRight className="integrations-chevron" aria-hidden="true" />
                </span>
              </button>
            </div>

            {onOpenDataCleanup && <>
              <div className="integrations-divider" role="separator">
                <span>manutenção de dados</span>
              </div>

              <div className="integrations-provider-stack">
                <button
                  type="button"
                  className="integrations-oauth-row integrations-danger-row"
                  onClick={() => {
                    onClose()
                    onOpenDataCleanup()
                  }}
                >
                  <span className="integrations-danger-badge" aria-hidden="true">
                    <Trash2 className="ui-icon" />
                  </span>
                  <span className="integrations-oauth-copy">
                    <strong>Limpar dados do Cortex</strong>
                    <small>Apagar lembretes, tarefas e blocos de tempo em lote mantendo configurações</small>
                  </span>
                  <span className="integrations-oauth-right">
                    <ChevronRight className="integrations-chevron" aria-hidden="true" />
                  </span>
                </button>
              </div>
            </>}

            <div className={`integrations-vault-footnote ${data.vault.dedicated_master_key ? 'is-strong' : 'is-warning'}`}>
              {data.vault.dedicated_master_key
                ? <ShieldCheck className="ui-icon" aria-hidden="true" />
                : <ShieldAlert className="ui-icon" aria-hidden="true" />}
              <span>
                {data.vault.dedicated_master_key
                  ? 'Cofre protegido com CORTEX_MASTER_KEY dedicada. Nenhuma chave volta em texto puro.'
                  : data.vault.warning}
              </span>
            </div>
          </div>
        ) : activeView === 'calendar' && data ? (
          <form className="integrations-detail-form" onSubmit={handleSaveCalendar}>
            <div className="integrations-detail-bar">
              <button
                type="button"
                className="integrations-back-btn"
                onClick={() => { setActiveView('list'); setFeedback(null); setCalFeedPath('') }}
                disabled={busy}
              >
                <IconText icon={ArrowLeft}> Todos os provedores</IconText>
              </button>
              <span className={`integrations-pill ${data.calendar?.enabled ? 'is-active' : data.calendar?.configured ? 'is-configured' : ''}`}>
                {data.calendar?.enabled ? 'Ativo' : data.calendar?.configured ? 'Pausado' : 'Inativo'}
              </span>
            </div>

            <div className="integrations-detail-hero">
              <ProviderBrandBadge provider="calendar" size="lg" />
              <div>
                <strong>Feed iCalendar (.ics)</strong>
                <span>
                  {data.calendar?.configured
                    ? `Token cifrado no cofre · ${data.calendar.secret_hint || '••••'}`
                    : 'Gera um link privado somente leitura (RFC 5545)'}
                </span>
              </div>
            </div>

            <label className="integrations-checkbox">
              <input
                ref={firstFocusRef}
                type="checkbox"
                checked={calEnabled}
                onChange={(event) => setCalEnabled(event.target.checked)}
                disabled={busy}
              />
              <span>Manter feed de calendário ativo</span>
            </label>

            <fieldset className="integrations-checkbox-group">
              <legend>Incluir no calendário</legend>
              <label className="integrations-checkbox">
                <input
                  type="checkbox"
                  checked={calIncludeReminders}
                  onChange={(event) => setCalIncludeReminders(event.target.checked)}
                  disabled={busy}
                />
                <span>Lembretes (avulsos e recorrentes)</span>
              </label>
              <label className="integrations-checkbox">
                <input
                  type="checkbox"
                  checked={calIncludeBlocks}
                  onChange={(event) => setCalIncludeBlocks(event.target.checked)}
                  disabled={busy}
                />
                <span>Blocos de tempo (Agenda do Dia)</span>
              </label>
              <label className="integrations-checkbox">
                <input
                  type="checkbox"
                  checked={calIncludeTasks}
                  onChange={(event) => setCalIncludeTasks(event.target.checked)}
                  disabled={busy}
                />
                <span>Tarefas de projeto com prazo</span>
              </label>
              <label className="integrations-checkbox">
                <input
                  type="checkbox"
                  checked={calIncludeCompleted}
                  onChange={(event) => setCalIncludeCompleted(event.target.checked)}
                  disabled={busy}
                />
                <span>Incluir itens já concluídos (com ✓)</span>
              </label>
            </fieldset>

            <label className="integrations-field">
              <span>Notificação antes de eventos com horário</span>
              <select
                value={calAlarmMinutes}
                onChange={(event) => setCalAlarmMinutes(event.target.value)}
                disabled={busy}
              >
                <option value="">Sem notificação automática</option>
                <option value="5">5 minutos antes</option>
                <option value="15">15 minutos antes</option>
                <option value="30">30 minutos antes</option>
                <option value="60">1 hora antes</option>
              </select>
            </label>

            {calFeedPath && (
              <div className="integrations-calendar-link-box">
                <div className="integrations-calendar-link-head">
                  <strong>Seu link privado (.ics)</strong>
                  <button
                    type="button"
                    className="integrations-btn-inline"
                    onClick={() => void handleCopyCalendarUrl()}
                  >
                    <IconText icon={calCopied ? Check : Copy}>
                      {calCopied ? ' Copiado!' : ' Copiar link'}
                    </IconText>
                  </button>
                </div>
                <input
                  type="text"
                  readOnly
                  value={`${window.location.origin}${calFeedPath}`}
                  aria-label="URL do feed iCalendar"
                  onFocus={(event) => event.target.select()}
                />
                <small className="integrations-hint">
                  Guarde este endereço com cuidado — quem tiver o link pode visualizar sua agenda dentro da rede Tailscale.
                </small>
              </div>
            )}

            <div className="integrations-calendar-guide">
              <strong>Como assinar pelo Tailscale:</strong>
              <ul>
                <li><strong>Android (Google Agenda):</strong> instale o app <code>ICSx⁵</code>, cole o link e escolha sincronização a cada 15 min — o calendário aparece no Google Agenda do celular.</li>
                <li><strong>iPhone / Mac:</strong> em <em>Calendário → Adicionar calendário por assinatura</em>, cole o link (use HTTPS via <code>tailscale serve</code>).</li>
                <li><strong>PC (Linux/Windows):</strong> assine em <em>Thunderbird</em>, <em>GNOME Calendar</em> ou <em>Outlook</em>.</li>
              </ul>
            </div>

            <label className="integrations-field integrations-password-confirm">
              <span><IconText icon={Lock}> Confirme sua senha do Cortex para salvar ou revelar o link</IconText></span>
              <input
                type="password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                autoComplete="current-password"
                placeholder="Sua senha de login no Cortex"
                disabled={busy}
              />
            </label>

            {feedback && (
              <div className={`integrations-feedback is-${feedback.type}`} role={feedback.type === 'error' ? 'alert' : 'status'}>
                {feedback.text}
              </div>
            )}

            <div className="integrations-actions">
              <button type="submit" className="integrations-btn primary" disabled={busy}>
                {busy ? 'Salvando…' : data.calendar?.configured ? 'Salvar preferências' : 'Ativar e gerar link'}
              </button>
              {data.calendar?.configured && (
                <>
                  <button type="button" className="integrations-btn" onClick={() => void handleRevealCalendar()} disabled={busy}>
                    <IconText icon={Eye}> Mostrar link</IconText>
                  </button>
                  <button type="button" className="integrations-btn" onClick={() => void handleRotateCalendar()} disabled={busy}>
                    <IconText icon={RefreshCw}> Novo link</IconText>
                  </button>
                  {confirmDelete ? (
                    <button type="button" className="integrations-btn danger" onClick={() => void handleDeleteCalendar()} disabled={busy}>
                      Confirmar remoção
                    </button>
                  ) : (
                    <button type="button" className="integrations-btn danger" onClick={() => setConfirmDelete(true)} disabled={busy}>
                      <IconText icon={Trash2}> Remover</IconText>
                    </button>
                  )}
                </>
              )}
            </div>
          </form>
        ) : activeView === 'telegram' && data ? (
          <form className="integrations-detail-form" onSubmit={handleSaveTelegram}>
            <div className="integrations-detail-bar">
              <button
                type="button"
                className="integrations-back-btn"
                onClick={() => { setActiveView('list'); setFeedback(null) }}
                disabled={busy}
              >
                <IconText icon={ArrowLeft}> Todos os provedores</IconText>
              </button>
              <span className={`integrations-pill ${data.telegram.runtime?.state === 'running' ? 'is-active' : data.telegram.runtime?.state === 'error' ? 'is-error' : ''}`}>
                {data.telegram.runtime?.state === 'running'
                  ? 'Em execução'
                  : data.telegram.runtime?.state === 'error'
                    ? 'Erro'
                    : 'Parado'}
              </span>
            </div>

            <div className="integrations-detail-hero">
              <ProviderBrandBadge provider="telegram" size="lg" />
              <div>
                <strong>Bot do Telegram</strong>
                <span>Origem: {SOURCE_LABELS[data.telegram.source]}{data.telegram.secret_hint ? ` · ${data.telegram.secret_hint}` : ''}</span>
              </div>
            </div>

            {data.telegram.runtime?.error && (
              <div className="integrations-feedback is-error" role="alert">
                {data.telegram.runtime.error}
              </div>
            )}

            <label className="integrations-checkbox">
              <input
                type="checkbox"
                checked={tgEnabled}
                onChange={(event) => setTgEnabled(event.target.checked)}
                disabled={busy}
              />
              <span>Manter bot ativo em segundo plano</span>
            </label>

            <label className="integrations-field">
              <span><IconText icon={KeyRound}> Token do @BotFather</IconText></span>
              <input
                ref={firstFocusRef}
                type="password"
                value={tgBotToken}
                onChange={(event) => setTgBotToken(event.target.value)}
                autoComplete="new-password"
                spellCheck={false}
                placeholder={data.telegram.configured ? `Manter token atual (${data.telegram.secret_hint})` : 'Cole o token do @BotFather'}
                disabled={busy}
                maxLength={512}
              />
            </label>

            <div className="integrations-field-grid">
              <label className="integrations-field">
                <span>IDs numéricos autorizados</span>
                <input
                  type="text"
                  value={tgAllowedIds}
                  onChange={(event) => setTgAllowedIds(event.target.value)}
                  placeholder="Ex.: 123456789"
                  disabled={busy}
                  maxLength={512}
                />
                <small className="integrations-hint">Descubra seu ID em <code>@userinfobot</code>.</small>
              </label>

              <label className="integrations-field">
                <span>Polling (s)</span>
                <input
                  type="number"
                  min={5}
                  max={60}
                  value={tgPollTimeout}
                  onChange={(event) => setTgPollTimeout(event.target.value)}
                  disabled={busy}
                  required
                />
              </label>
            </div>

            <fieldset className="integrations-checkbox-group">
              <legend>Notificações proativas</legend>
              <label className="integrations-checkbox">
                <input
                  type="checkbox"
                  checked={tgMorningEnabled}
                  onChange={(event) => setTgMorningEnabled(event.target.checked)}
                  disabled={busy}
                />
                <span>Enviar resumo matinal (atrasadas, lembretes e blocos do dia)</span>
              </label>
              {tgMorningEnabled && (
                <label className="integrations-field">
                  <span>Horário do resumo matinal</span>
                  <input
                    type="time"
                    value={tgMorningTime}
                    onChange={(event) => setTgMorningTime(event.target.value)}
                    disabled={busy}
                    required
                  />
                </label>
              )}
              <label className="integrations-checkbox">
                <input
                  type="checkbox"
                  checked={tgAlertsEnabled}
                  onChange={(event) => setTgAlertsEnabled(event.target.checked)}
                  disabled={busy}
                />
                <span>Avisar lembretes com horário e blocos de tempo (com botões Concluir / Adiar)</span>
              </label>
              {tgAlertsEnabled && (
                <label className="integrations-field">
                  <span>Antecedência do aviso</span>
                  <select
                    value={tgAlertMinutes}
                    onChange={(event) => setTgAlertMinutes(event.target.value)}
                    disabled={busy}
                  >
                    <option value="0">Na hora exata</option>
                    <option value="5">5 minutos antes</option>
                    <option value="10">10 minutos antes</option>
                    <option value="15">15 minutos antes</option>
                    <option value="30">30 minutos antes</option>
                    <option value="60">1 hora antes</option>
                  </select>
                </label>
              )}
            </fieldset>

            <label className="integrations-field integrations-password-confirm">
              <span><IconText icon={Lock}> Confirme sua senha do Cortex para salvar</IconText></span>
              <input
                type="password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                autoComplete="current-password"
                placeholder="Sua senha de login no Cortex"
                disabled={busy}
              />
            </label>

            {feedback && (
              <div className={`integrations-feedback is-${feedback.type}`} role={feedback.type === 'error' ? 'alert' : 'status'}>
                {feedback.text}
              </div>
            )}

            <div className="integrations-actions">
              <button type="submit" className="integrations-btn primary" disabled={busy}>
                {busy ? 'Salvando…' : 'Salvar e aplicar'}
              </button>
              <button type="button" className="integrations-btn" onClick={() => void handleTestTelegram()} disabled={testing || sendingSummary || busy}>
                {testing ? 'Testando…' : 'Testar conexão'}
              </button>
              {data.telegram.configured && (
                <button
                  type="button"
                  className="integrations-btn"
                  onClick={() => void handleSendTelegramSummaryNow()}
                  disabled={sendingSummary || testing || busy}
                >
                  {sendingSummary ? 'Enviando…' : 'Enviar resumo agora'}
                </button>
              )}
              {data.telegram.source === 'ui' && (
                confirmDelete ? (
                  <button type="button" className="integrations-btn danger" onClick={() => void handleDeleteTelegram()} disabled={busy}>
                    Confirmar remoção
                  </button>
                ) : (
                  <button type="button" className="integrations-btn danger" onClick={() => setConfirmDelete(true)} disabled={busy}>
                    <IconText icon={Trash2}> Remover</IconText>
                  </button>
                )
              )}
            </div>
          </form>
        ) : currentAiInfo ? (
          <form className="integrations-detail-form" onSubmit={handleSaveAi}>
            <div className="integrations-detail-bar">
              <button
                type="button"
                className="integrations-back-btn"
                onClick={() => { setActiveView('list'); setFeedback(null) }}
                disabled={busy}
              >
                <IconText icon={ArrowLeft}> Todos os provedores</IconText>
              </button>
              {currentAiInfo.configured && !currentAiInfo.active && (
                <button
                  type="button"
                  className="integrations-btn-inline"
                  onClick={() => void handleActivateAi(currentAiInfo)}
                  disabled={busy}
                >
                  <IconText icon={CheckCircle2}> Usar como ativo</IconText>
                </button>
              )}
            </div>

            <div className="integrations-detail-hero">
              <ProviderBrandBadge provider={currentAiInfo.provider} size="lg" />
              <div>
                <strong>{currentAiInfo.label}</strong>
                <span>
                  {currentAiInfo.active ? 'Provedor ativo' : SOURCE_LABELS[currentAiInfo.source]}
                  {currentAiInfo.secret_hint ? ` · ${currentAiInfo.secret_hint}` : ''}
                </span>
              </div>
            </div>

            <div className="integrations-field-grid">
              <label className="integrations-field">
                <span>Modelo</span>
                <input
                  ref={firstFocusRef}
                  type="text"
                  value={aiModel}
                  onChange={(event) => setAiModel(event.target.value)}
                  placeholder="Ex.: gpt-4o-mini"
                  disabled={busy}
                  required
                  maxLength={120}
                />
                {currentAiInfo.suggested_models.length > 0 && (
                  <div className="integrations-chips" aria-label="Modelos sugeridos">
                    {currentAiInfo.suggested_models.map((suggested) => (
                      <button
                        key={suggested}
                        type="button"
                        className={`integrations-chip${aiModel === suggested ? ' is-selected' : ''}`}
                        onClick={() => setAiModel(suggested)}
                        disabled={busy}
                      >
                        {suggested}
                      </button>
                    ))}
                  </div>
                )}
              </label>

              <label className="integrations-field">
                <span>Timeout (s)</span>
                <input
                  type="number"
                  min={5}
                  max={180}
                  value={aiTimeout}
                  onChange={(event) => setAiTimeout(event.target.value)}
                  disabled={busy}
                  required
                />
              </label>
            </div>

            {currentAiInfo.requires_base_url ? (
              <label className="integrations-field">
                <span>URL base (compatível com OpenAI /v1)</span>
                <input
                  type="url"
                  value={aiBaseUrl}
                  onChange={(event) => setAiBaseUrl(event.target.value)}
                  placeholder="Ex.: http://127.0.0.1:20128/v1"
                  disabled={busy}
                  required
                  maxLength={512}
                />
              </label>
            ) : (
              <div className="integrations-fixed-endpoint">
                <span>Endpoint oficial fixo:</span>
                <code>{currentAiInfo.base_url}</code>
              </div>
            )}

            <label className="integrations-field">
              <span><IconText icon={KeyRound}> Chave de API</IconText></span>
              <input
                type="password"
                value={aiApiKey}
                onChange={(event) => setAiApiKey(event.target.value)}
                autoComplete="new-password"
                spellCheck={false}
                placeholder={
                  currentAiInfo.source === 'ui'
                    ? `Deixe vazio para manter a chave atual (${currentAiInfo.secret_hint})`
                    : 'Cole sua chave de API aqui'
                }
                disabled={busy}
                maxLength={512}
              />
            </label>

            <label className="integrations-checkbox">
              <input
                type="checkbox"
                checked={aiActivateOnSave}
                onChange={(event) => setAiActivateOnSave(event.target.checked)}
                disabled={busy}
              />
              <span>Usar {SHORT_LABELS[currentAiInfo.provider]} como IA ativa ao salvar</span>
            </label>

            <label className="integrations-field integrations-password-confirm">
              <span><IconText icon={Lock}> Confirme sua senha do Cortex para salvar</IconText></span>
              <input
                type="password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                autoComplete="current-password"
                placeholder="Sua senha de login no Cortex"
                disabled={busy}
              />
            </label>

            {feedback && (
              <div className={`integrations-feedback is-${feedback.type}`} role={feedback.type === 'error' ? 'alert' : 'status'}>
                {feedback.text}
              </div>
            )}

            <div className="integrations-actions">
              <button type="submit" className="integrations-btn primary" disabled={busy}>
                {busy ? 'Salvando…' : 'Salvar e conectar'}
              </button>
              <button type="button" className="integrations-btn" onClick={() => void handleTestAi()} disabled={testing || busy}>
                {testing ? 'Testando…' : 'Testar conexão'}
              </button>
              {currentAiInfo.source === 'ui' && (
                confirmDelete ? (
                  <button type="button" className="integrations-btn danger" onClick={() => void handleDeleteAi(currentAiInfo)} disabled={busy}>
                    Confirmar remoção
                  </button>
                ) : (
                  <button type="button" className="integrations-btn danger" onClick={() => setConfirmDelete(true)} disabled={busy}>
                    <IconText icon={Trash2}> Remover</IconText>
                  </button>
                )
              )}
            </div>
          </form>
        ) : null}
      </div>
    </Dialog>
  )
}
