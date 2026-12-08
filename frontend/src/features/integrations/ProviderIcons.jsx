export function OpenAIIcon({ className = 'provider-brand-icon' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M22.282 9.821a5.985 5.985 0 0 0-.516-4.91 6.046 6.046 0 0 0-6.51-2.9A6.065 6.065 0 0 0 4.981 4.18a5.985 5.985 0 0 0-3.998 2.9 6.046 6.046 0 0 0 .743 7.097 5.98 5.98 0 0 0 .51 4.911 6.051 6.051 0 0 0 6.515 2.9A5.985 5.985 0 0 0 13.26 24a6.056 6.056 0 0 0 5.772-4.206 5.99 5.99 0 0 0 3.997-2.9 6.056 6.056 0 0 0-.747-7.073zM13.26 22.43a4.476 4.476 0 0 1-2.876-1.04l.141-.081 4.779-2.758a.795.795 0 0 0 .392-.681v-6.737l2.02 1.168a.071.071 0 0 1 .038.052v5.583a4.504 4.504 0 0 1-4.494 4.494zM3.6 18.304a4.47 4.47 0 0 1-.535-3.014l.142.085 4.783 2.759a.771.771 0 0 0 .78 0l5.843-3.369v2.332a.08.08 0 0 1-.033.062L9.74 19.95a4.5 4.5 0 0 1-6.14-1.646zM2.34 7.896a4.485 4.485 0 0 1 2.366-1.973V11.6a.766.766 0 0 0 .388.676l5.815 3.355-2.02 1.168a.076.076 0 0 1-.071 0l-4.83-2.786A4.504 4.504 0 0 1 2.34 7.872zm16.597 3.855-5.833-3.387L15.119 7.2a.076.076 0 0 1 .071 0l4.83 2.791a4.494 4.494 0 0 1-.676 8.105v-5.678a.79.79 0 0 0-.407-.667zm2.01-3.023-.141-.085-4.774-2.782a.776.776 0 0 0-.785 0L9.409 9.23V6.897a.066.066 0 0 1 .028-.061l4.83-2.787a4.5 4.5 0 0 1 6.68 4.66zm-12.64 4.135-2.02-1.164a.08.08 0 0 1-.038-.057V6.075a4.5 4.5 0 0 1 7.375-3.453l-.142.08L8.704 5.46a.795.795 0 0 0-.393.681zm1.097-2.365 2.602-1.5 2.607 1.5v2.999l-2.597 1.5-2.607-1.5z" />
    </svg>
  )
}

export function ClaudeIcon({ className = 'provider-brand-icon' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 1.75a1.1 1.1 0 0 1 1.07.84l1.36 5.45 4.76-3.06a1.1 1.1 0 0 1 1.53 1.53l-3.06 4.76 5.45 1.36a1.1 1.1 0 0 1 0 2.14l-5.45 1.36 3.06 4.76a1.1 1.1 0 0 1-1.53 1.53l-4.76-3.06-1.36 5.45a1.1 1.1 0 0 1-2.14 0l-1.36-5.45-4.76 3.06a1.1 1.1 0 0 1-1.53-1.53l3.06-4.76-5.45-1.36a1.1 1.1 0 0 1 0-2.14l5.45-1.36-3.06-4.76a1.1 1.1 0 0 1 1.53-1.53l4.76 3.06 1.36-5.45A1.1 1.1 0 0 1 12 1.75z" />
    </svg>
  )
}

export function GeminiIcon({ className = 'provider-brand-icon' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="cortex-gemini-grad" x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#4285F4" />
          <stop offset="55%" stopColor="#8E6CEF" />
          <stop offset="100%" stopColor="#D96570" />
        </linearGradient>
      </defs>
      <path
        fill="url(#cortex-gemini-grad)"
        d="M12 2c.35 4.95 4.05 9.65 10 10-5.95.35-9.65 5.05-10 10-.35-4.95-4.05-9.65-10-10 5.95-.35 9.65-5.05 10-10Z"
      />
    </svg>
  )
}

export function CustomServerIcon({ className = 'provider-brand-icon' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="4" width="18" height="6" rx="2" />
      <rect x="3" y="14" width="18" height="6" rx="2" />
      <circle cx="7" cy="7" r="1" fill="currentColor" stroke="none" />
      <circle cx="7" cy="17" r="1" fill="currentColor" stroke="none" />
      <line x1="11" y1="7" x2="17" y2="7" />
      <line x1="11" y1="17" x2="17" y2="17" />
    </svg>
  )
}

export function TelegramIcon({ className = 'provider-brand-icon' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M21.94 4.66a1.1 1.1 0 0 0-1.18-.18L2.64 11.46a1.1 1.1 0 0 0 .06 2.08l4.53 1.52 1.73 5.29a1.05 1.05 0 0 0 1.77.38l2.53-2.55 4.41 3.24a1.18 1.18 0 0 0 1.85-.72l2.9-14.66a1.1 1.1 0 0 0-.48-1.38ZM9.66 15.1l-.57 3.19-1.08-3.32 9.48-6.44-7.83 6.57Z" />
    </svg>
  )
}

export function CalendarFeedIcon({ className = 'provider-brand-icon' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="4" width="18" height="17" rx="2.5" />
      <line x1="8" y1="2.5" x2="8" y2="6" />
      <line x1="16" y1="2.5" x2="16" y2="6" />
      <line x1="3" y1="9.5" x2="21" y2="9.5" />
      <circle cx="8.5" cy="14" r="1" fill="currentColor" stroke="none" />
      <circle cx="12" cy="14" r="1" fill="currentColor" stroke="none" />
      <circle cx="15.5" cy="14" r="1" fill="currentColor" stroke="none" />
      <circle cx="8.5" cy="17.5" r="1" fill="currentColor" stroke="none" />
      <circle cx="12" cy="17.5" r="1" fill="currentColor" stroke="none" />
    </svg>
  )
}

export function ProviderBrandBadge({ provider, size = 'md' }) {
  const iconClass = `provider-brand-icon is-${size}`
  const wrapClass = `provider-icon-wrap is-${provider} is-${size}`

  if (provider === 'openai') {
    return <span className={wrapClass}><OpenAIIcon className={iconClass} /></span>
  }
  if (provider === 'anthropic') {
    return <span className={wrapClass}><ClaudeIcon className={iconClass} /></span>
  }
  if (provider === 'gemini') {
    return <span className={wrapClass}><GeminiIcon className={iconClass} /></span>
  }
  if (provider === 'telegram') {
    return <span className={wrapClass}><TelegramIcon className={iconClass} /></span>
  }
  if (provider === 'calendar') {
    return <span className={wrapClass}><CalendarFeedIcon className={iconClass} /></span>
  }
  return <span className={wrapClass}><CustomServerIcon className={iconClass} /></span>
}
