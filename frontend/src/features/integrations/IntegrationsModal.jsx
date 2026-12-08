import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  CheckCircle2,
  ChevronRight,
  KeyRound,
  Lock,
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
}

const SOURCE_LABELS = {
  ui: 'Cofre',
  env: '.env',
  none: 'Conectar',
}

export function getShortProviderLabel(providerId) {
  return SHORT_LABELS[providerId] || 'Conectar IA'
}

export function IntegrationsModal({ open, onClose, initialData = null, onUpdated }) {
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
    void loadOverview()
  }, [open, loadOverview])

  function openProviderForm(viewId, overview = data) {
    setFeedback(null)
    setConfirmPassword('')
    setConfirmDelete(false)
    setActiveView(viewId)
    if (!overview) return

    if (viewId === 'telegram') {
      setTgEnabled(overview.telegram.configured ? overview.telegram.enabled : true)
      setTgAllowedIds(overview.telegram.allowed_user_ids || '')
      setTgPollTimeout(String(overview.telegram.poll_timeout_seconds || 25))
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
    if (nextView === 'telegram') {
      setTgBotToken('')
      setTgEnabled(updated.telegram.configured ? updated.telegram.enabled : true)
      setTgAllowedIds(updated.telegram.allowed_user_ids || '')
      setTgPollTimeout(String(updated.telegram.poll_timeout_seconds || 25))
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

  const currentAiInfo = data && activeView !== 'list' && activeView !== 'telegram'
    ? data.ai.providers.find((item) => item.provider === activeView)
    : null

  const dialogTitle = activeView === 'list'
    ? 'Conectar provedores'
    : activeView === 'telegram'
      ? 'Bot do Telegram'
      : currentAiInfo?.label || 'Conectar IA'

  const dialogSubtitle = activeView === 'list'
    ? 'Escolha uma IA ou canal para conectar ao Cortex com criptografia AES-256-GCM.'
    : activeView === 'telegram'
      ? 'Envie tarefas pelo Telegram sem abrir portas públicas (long polling).'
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
              <span>ou conectar canal de mensagens</span>
            </div>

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
              <button type="button" className="integrations-btn" onClick={() => void handleTestTelegram()} disabled={testing || busy}>
                {testing ? 'Testando…' : 'Testar conexão'}
              </button>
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
